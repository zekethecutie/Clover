import { config } from '../config.js';
import { all, get, kvGet, kvSet, run } from '../db.js';
import type { UserRow } from '../types.js';
import { addMoney, addXP, incStat, logTx, saveUser } from '../lib/state.js';
import { rnd } from '../lib/rng.js';
import { fmt } from '../lib/theme.js';
import { HOUR, fmtDur } from '../lib/time.js';
import { announceEvent } from './events.js';

const POOL_KEY = 'lottery_pool';
const NEXT_KEY = 'lottery_next_draw';
const LAST_KEY = 'lottery_last_winner';
const SEED_POOL = 2500;

export interface LotteryInfo {
  pool: number;
  nextDrawAt: number;
  totalTickets: number;
  ticketPrice: number;
  houseCut: number;
  lastWinner: { userId: string; amount: number; at: number; tickets: number } | null;
}

export function lotteryPool(): number {
  const raw = kvGet(POOL_KEY);
  if (raw === null) {
    kvSet(POOL_KEY, String(SEED_POOL));
    return SEED_POOL;
  }
  return Math.max(0, Math.floor(Number(raw) || 0));
}

export function lotteryNextDraw(): number {
  const raw = Number(kvGet(NEXT_KEY) ?? 0);
  if (!raw || raw < Date.now() - 2 * HOUR) {
    const next = Date.now() + config.lotteryDrawHours * HOUR;
    kvSet(NEXT_KEY, String(next));
    return next;
  }
  return raw;
}

export function lastLotteryWinner(): LotteryInfo['lastWinner'] {
  try {
    return JSON.parse(kvGet(LAST_KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function userTickets(userId: string): number {
  return get<{ tickets: number }>('SELECT tickets FROM lottery_tickets WHERE user_id = ?', userId)?.tickets ?? 0;
}

export function lotteryInfo(): LotteryInfo {
  const total = get<{ t: number }>('SELECT COALESCE(SUM(tickets), 0) as t FROM lottery_tickets')?.t ?? 0;
  return {
    pool: lotteryPool(),
    nextDrawAt: lotteryNextDraw(),
    totalTickets: total,
    ticketPrice: config.lotteryTicketPrice,
    houseCut: 0.15,
    lastWinner: lastLotteryWinner(),
  };
}

export function buyTickets(u: UserRow, count: number): { ok: boolean; error?: string; cost?: number; tickets?: number } {
  if (!Number.isInteger(count) || count < 1) return { ok: false, error: 'Buy at least **1** ticket, and keep it a whole number.' };
  if (count > 100) return { ok: false, error: 'Easy there, high roller. A maximum of **100 tickets** per purchase.' };
  const cost = count * config.lotteryTicketPrice;
  if (u.wallet < cost) {
    return { ok: false, error: `**${count}** ticket${count > 1 ? 's cost' : ' costs'} **${fmt(cost)} 🍀**, but your wallet has **${fmt(u.wallet)} 🍀**.` };
  }
  addMoney(u, -cost, 'lottery', `Bought ${count} lottery ticket${count > 1 ? 's' : ''}`);
  saveUser(u);
  const pool = lotteryPool() + cost;
  kvSet(POOL_KEY, String(pool));
  run(
    `INSERT INTO lottery_tickets (user_id, tickets, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET tickets = tickets + excluded.tickets, updated_at = excluded.updated_at`,
    u.user_id,
    count,
    Date.now(),
  );
  return { ok: true, cost, tickets: userTickets(u.user_id) };
}

export interface DrawResult {
  drawn: boolean;
  winnerId?: string;
  winnerTickets?: number;
  totalTickets?: number;
  payout?: number;
  poolAtDraw?: number;
  nextDrawAt?: number;
  reason?: string;
}

/** Run the draw if it is due. Returns details when a draw happened. */
export async function lotteryTick(now = Date.now(), force = false): Promise<DrawResult> {
  const next = Number(kvGet(NEXT_KEY) ?? 0) || lotteryNextDraw();
  if (!force && now < next) return { drawn: false };
  const rows = all<{ user_id: string; tickets: number }>('SELECT user_id, tickets FROM lottery_tickets WHERE tickets > 0');
  const total = rows.reduce((s, r) => s + r.tickets, 0);
  const nextDraw = now + config.lotteryDrawHours * HOUR;
  kvSet(NEXT_KEY, String(nextDraw));
  if (!rows.length || total <= 0) {
    return { drawn: false, reason: 'no_tickets', nextDrawAt: nextDraw };
  }
  const pool = lotteryPool();
  // weighted pick
  let roll = Math.random() * total;
  let winner = rows[rows.length - 1]!;
  for (const r of rows) {
    roll -= r.tickets;
    if (roll <= 0) {
      winner = r;
      break;
    }
  }
  const payout = Math.max(1, Math.round(pool * (1 - 0.15)));
  const w = get<UserRow>('SELECT * FROM users WHERE user_id = ?', winner.user_id);
  if (w) {
    addMoney(w, payout, 'lottery_win', 'Lottery jackpot');
    incStat(w, 'lotteries_won');
    addXP(w, 50);
    saveUser(w);
  } else {
    logTx(winner.user_id, 'lottery_win', payout, 'Lottery jackpot (unclaimed profile)');
  }
  run('DELETE FROM lottery_tickets');
  const newPool = SEED_POOL + rnd(0, 1500);
  kvSet(POOL_KEY, String(newPool));
  kvSet(LAST_KEY, JSON.stringify({ userId: winner.user_id, amount: payout, at: now, tickets: winner.tickets }));
  await announceEvent(
    'LOTTERY DRAW!',
    `${fmt(payout)} 🍀 goes to one lucky ticket`,
    `<@${winner.user_id}> held **${winner.tickets}** of the **${fmt(total)}** tickets in the drum and won **${fmt(payout)} 🍀**!\n\nThe pool had **${fmt(pool)} 🍀**. The next drum already holds **${fmt(newPool)} 🍀** — tickets are **${fmt(config.lotteryTicketPrice)} 🍀** each with \`lottery buy <amount>\`.`,
    'purple',
    0x9b59b6,
    'WINNER',
  );
  return { drawn: true, winnerId: winner.user_id, winnerTickets: winner.tickets, totalTickets: total, payout, poolAtDraw: pool, nextDrawAt: nextDraw };
}

export function lotteryTimeLeft(now = Date.now()): string {
  return fmtDur(Math.max(0, lotteryNextDraw() - now));
}
