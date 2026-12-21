import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, TextChannel, type Client, type MessageActionRowComponentBuilder } from 'discord.js';
import { config } from '../config.js';
import { all, get, jparse, kvGet, kvSet, run } from '../db.js';
import type { AuctionRow, GuildRow, UserRow, WorldEventRow } from '../types.js';
import { ITEMS } from '../data/items.js';
import { COLLECTIBLES, TREND_LABEL } from '../data/collectibles.js';
import { collectibleValue } from './collectValue.js';
import { addCollectible } from './collectibles.js';
import { pick, rfloat, rnd, weighted } from '../lib/rng.js';
import { fmtDur, HOUR, MINUTE } from '../lib/time.js';
import { addItem, addMoney, addXP, consumeShield, incStat, saveUser } from '../lib/state.js';
import { C, clv, embed, fmt } from '../lib/theme.js';
import { makeBanner, type BannerTheme } from '../lib/banner.js';
import { tickMarket } from './market.js';
import { activeEvents } from './modifiers.js';
import { NARRATOR, pickLine } from '../lib/narrator.js';
import { reactAlias } from '../lib/emojis.js';

let client: Client | null = null;
export function setEventsClient(c: Client): void {
  client = c;
}

type Payload = { embeds: EmbedBuilder[]; files?: any[]; components?: ActionRowBuilder<MessageActionRowComponentBuilder>[] };

/** Send a payload to every guild that configured an event channel. */
export async function announce(payload: Payload): Promise<number> {
  if (!client) return 0;
  const guilds = all<GuildRow>("SELECT * FROM guilds WHERE event_channel IS NOT NULL AND event_channel != ''");
  let sent = 0;
  for (const g of guilds) {
    try {
      const ch = await client.channels.fetch(g.event_channel!).catch(() => null);
      if (!ch || !(ch instanceof TextChannel)) continue;
      const msg = await ch.send(payload as any);
      sent++;
      // A quick reaction with the matching pixel emoji, when available
      const title = String((payload.embeds?.[0] as any)?.data?.title ?? '');
      const alias = title.includes('AUCTION')
        ? 'coin'
        : title.includes('TREASURE DROP')
          ? 'gift'
          : title.includes('LOTTERY')
            ? 'crown'
            : title.includes('GOLD RUSH')
              ? 'market'
              : title.includes('Festival')
                ? 'sparkle'
                : title.includes('Flash Sale')
                  ? 'store'
                  : null;
      if (alias) void reactAlias(msg as any, alias);
    } catch {
      /* channel deleted or missing permissions */
    }
  }
  return sent;
}

export async function announceEvent(title: string, subtitle: string, description: string, theme: BannerTheme, color: number, badge?: string, components?: Payload['components']): Promise<void> {
  const banner = makeBanner(title, subtitle, theme, badge);
  const e = embed({ title: `📣 ${title}`, desc: description, color, banner });
  await announce({ embeds: [e], files: [banner], components });
}

// ---------------- Active queries ----------------

export function activeAuctions(now = Date.now()): AuctionRow[] {
  return all<AuctionRow>("SELECT * FROM auctions WHERE status = 'active' AND end_at > ? ORDER BY end_at ASC", now);
}

export function getAuction(id: number): AuctionRow | undefined {
  return get<AuctionRow>('SELECT * FROM auctions WHERE id = ?', id);
}

export function activeDrop(now = Date.now()): (Omit<WorldEventRow, 'data'> & { data: Record<string, any> }) | undefined {
  const ev = activeEvents(now).find((e) => e.row.type === 'drop' && !e.data.claimed);
  return ev ? { ...ev.row, data: ev.data } : undefined;
}

/** Upcoming / active event list for the events command and dashboard. */
export function listEvents(now = Date.now()): { id: number; type: string; title: string; description: string; ends_at: number; data: Record<string, any> }[] {
  return activeEvents(now).map((ev) => ({
    id: ev.row.id,
    type: ev.row.type,
    title: ev.row.title,
    description: ev.row.description,
    ends_at: ev.row.ends_at,
    data: ev.data,
  }));
}

// ---------------- Auction logic ----------------

interface AuctionLot {
  key: string;
  title: string;
  kind: 'item' | 'cash' | 'luck' | 'item_bundle' | 'collectible';
  desc: string;
  value: number;
  start: number;
  qty: number;
  theme: BannerTheme;
}

/** Special lots that are not collectibles: deeds, bundles, cash and permanent upgrades. */
const AUCTION_POOL: AuctionLot[] = [
  { key: 'gold_mine_claim', title: 'Gold Mine Claim', kind: 'item', qty: 1, desc: 'A gold mine was found in the hills! The claim rights go to the highest bidder. Use the deed to collect 45,000 🍀 of ore.', value: 45000, start: 10000, theme: 'gold' },
  { key: 'land_deed', title: 'Clover Valley Land Deed', kind: 'item', qty: 1, desc: 'A real plot of valley land. A collector piece with a solid floor under its value.', value: 25000, start: 6000, theme: 'green' },
  { key: 'gold_bar', title: 'Gold Bar Bundle (x5)', kind: 'item_bundle', qty: 5, desc: 'Five 1kg bars of .999 fine gold from a vault in Clover Valley.', value: 60000, start: 15000, theme: 'gold' },
  { key: 'mystery_box', title: 'Mystery Box Crate (x3)', kind: 'item_bundle', qty: 3, desc: 'Three velvet mystery boxes. Each one holds a random prize.', value: 9000, start: 2200, theme: 'purple' },
  { key: 'clover_relic', title: 'Clover Relic', kind: 'item', qty: 1, desc: 'An ancient carved stone clover, pulled from a tomb in the hills. Museum-grade.', value: 45000, start: 12000, theme: 'gold' },
  { key: 'cash', title: 'Treasure Chest of Clovers', kind: 'cash', qty: 1, desc: 'A chest of 30,000 🍀 pulled from a sunken ship. Highest bid takes it all.', value: 30000, start: 8000, theme: 'green' },
  { key: 'luck', title: 'Permanent Lucky Charm', kind: 'luck', qty: 1, desc: 'A charm that permanently raises your Luck by +2. A rare, lasting upgrade.', value: 40000, start: 10000, theme: 'teal' },
  { key: 'greater_luck', title: 'Four-Leaf Elixir Set', kind: 'item_bundle', qty: 3, desc: 'Three bottles of Four-Leaf Elixir. +35 Luck each.', value: 7200, start: 1800, theme: 'green' },
  { key: 'hp_silver', title: 'Silver Star Headphones (cosmetic)', kind: 'item', qty: 1, desc: 'A wearable cosmetic for your low-poly cat: grey headphones with floating silver stars.', value: 3200, start: 700, theme: 'blue' },
  { key: 'back_umbrella', title: 'Leaf Umbrella (cosmetic)', kind: 'item', qty: 1, desc: 'A tall curved leaf umbrella for your low-poly cat. Extremely chill.', value: 3600, start: 800, theme: 'green' },
];

/** Pick a collectible lot: real stuff whose value rises and falls on its own trend curve. */
function collectibleLot(now: number): AuctionLot {
  const def = pick(COLLECTIBLES);
  const value = collectibleValue(def.key, now);
  const theme: BannerTheme = def.category === 'gold' ? 'gold' : def.category === 'luxury' || def.rarity === 'legendary' ? 'purple' : def.category === 'fashion' ? 'orange' : def.category === 'tech' ? 'blue' : 'teal';
  return {
    key: def.key,
    title: def.name,
    kind: 'collectible',
    qty: 1,
    desc: `${def.desc}\n\n*${TREND_LABEL[def.trend]} · live market value ${fmt(value)} 🍀. ${def.lore}*`,
    value,
    start: Math.max(100, Math.round(value * rfloat(0.5, 0.65) / 10) * 10),
    theme,
  };
}

export async function spawnAuction(now = Date.now()): Promise<AuctionRow | null> {
  if (activeAuctions(now).length >= 2) return null;
  // Most lots are collectibles (digicams, plush cats, AI chips, gold, vinyl, sneakers...),
  // with special deeds, bundles and upgrades mixed in.
  const a: AuctionLot = Math.random() < 0.62 ? collectibleLot(now) : pick(AUCTION_POOL);
  const endAt = now + 6 * MINUTE;
  const ev = run(
    'INSERT INTO world_events (type, title, description, data, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    'auction',
    `Auction: ${a.title}`,
    a.desc,
    JSON.stringify({ value: a.value, market: undefined }),
    now,
    endAt,
    now,
  );
  const res = run(
    `INSERT INTO auctions (event_id, item_key, title, description, kind, value, current_bid, current_bidder, end_at, status, qty, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, 'active', ?, ?)`,
    ev.lastId,
    a.key,
    a.title,
    a.desc,
    a.kind,
    a.value,
    a.start,
    endAt,
    a.qty,
    now,
  );
  const id = res.lastId;
  const npcMax = Math.round(a.start * rfloat(1.9, 2.9));
  kvSet(`auction_npc_${id}`, JSON.stringify({ max: Math.min(npcMax, Math.round(a.value * 0.85)), nextAt: now + rnd(18, 28) * 1000 }));
  const auction = getAuction(id)!;

  const row = new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`auction:quick:${id}`).setLabel('Quick Bid').setEmoji('🔨').setStyle(ButtonStyle.Success),
  );
  const banner = makeBanner('LIVE AUCTION', `${a.title} — starting at ${fmt(a.start)} 🍀`, a.theme, 'BID NOW');
  const e = embed({
    title: `🔨 LIVE AUCTION: ${a.title}`,
    desc: `*${pickLine(NARRATOR.auction)}*\n\n${a.desc}\n\n**Starting bid:** ${clv(a.start)}\n**Ends:** <t:${Math.floor(endAt / 1000)}:R>\n\nUse \`bid <amount>\` or press **Quick Bid** to bid the next step. The previous bidder is refunded when outbid.`,
    color: C.gold,
    banner,
  });
  await announce({ embeds: [e], files: [banner], components: [row] });
  return auction;
}

export interface BidResult {
  ok: boolean;
  error?: string;
  outbid?: string | null;
  amount?: number;
  auction?: AuctionRow;
}

export function bidStep(auction: AuctionRow): number {
  return Math.max(50, Math.round(auction.current_bid * 0.05));
}

export function placeBid(bidder: UserRow, auctionId: number, amount: number, now = Date.now()): BidResult {
  const a = getAuction(auctionId);
  if (!a || a.status !== 'active' || a.end_at <= now) return { ok: false, error: 'That auction is over.' };
  const min = a.current_bid + bidStep(a);
  if (!Number.isFinite(amount) || amount < min) {
    return { ok: false, error: `The minimum bid is **${fmt(min)} 🍀** (current bid ${fmt(a.current_bid)} + step ${fmt(bidStep(a))}).` };
  }
  if (amount > bidder.wallet) return { ok: false, error: `You only have **${fmt(bidder.wallet)} 🍀** in your wallet.` };

  let outbid: string | null = null;
  if (a.current_bidder && a.current_bidder !== bidder.user_id) {
    outbid = a.current_bidder;
    const prev = get<UserRow>('SELECT * FROM users WHERE user_id = ?', a.current_bidder);
    if (prev) {
      addMoney(prev, a.current_bid, 'auction_refund', `Refund for outbid auction #${a.id}`);
      saveUser(prev);
    }
  }
  addMoney(bidder, -amount, 'auction_bid', `Bid on auction #${a.id}: ${a.title}`);
  saveUser(bidder);
  run('UPDATE auctions SET current_bid = ?, current_bidder = ? WHERE id = ?', amount, bidder.user_id, a.id);
  return { ok: true, outbid, amount, auction: getAuction(a.id)! };
}

function deliverAuctionReward(a: AuctionRow, winner: UserRow): string {
  const qty = Math.max(1, a.qty ?? 1);
  if (a.kind === 'collectible') {
    addCollectible(winner.user_id, a.item_key, qty, a.current_bid);
    incStat(winner, 'auctions_won');
    const def = COLLECTIBLES.find((c) => c.key === a.item_key);
    return `${def?.icon ?? '🗃️'} **${def?.name ?? a.title}** x${qty} — added to your collection (live value **${fmt(collectibleValue(a.item_key))} 🍀**). See \`collect\`.`;
  }
  if (a.kind === 'item') {
    addItem(winner, a.item_key, qty);
    return `${ITEMS[a.item_key]?.icon ?? '🎁'} **${ITEMS[a.item_key]?.name ?? a.item_key}**${qty > 1 ? ` x${qty}` : ''}`;
  }
  if (a.kind === 'item_bundle') {
    addItem(winner, a.item_key, qty);
    return `**${ITEMS[a.item_key]?.name ?? a.item_key}** x${qty}`;
  }
  if (a.kind === 'cash') {
    addMoney(winner, a.value, 'auction_win', `Auction win: ${a.title}`);
    return `**${fmt(a.value)} 🍀**`;
  }
  if (a.kind === 'luck') {
    winner.attr_luck += 2;
    return '**+2 permanent Luck**';
  }
  return 'a prize';
}

export async function settleAuction(a: AuctionRow, now = Date.now()): Promise<void> {
  run("UPDATE auctions SET status = 'ended' WHERE id = ?", a.id);
  run('UPDATE world_events SET ends_at = ? WHERE id = ?', now, a.event_id);
  if (!a.current_bidder) {
    await announceEvent('Auction ended', `${a.title} — no bids`, 'Nobody placed a bid. The item goes back to the vault.', 'slate', C.gray, 'NO SALE');
    return;
  }
  const winner = get<UserRow>('SELECT * FROM users WHERE user_id = ?', a.current_bidder);
  if (!winner) return;
  const reward = deliverAuctionReward(a, winner);
  if (a.kind !== 'collectible') incStat(winner, 'auctions_won');
  addXP(winner, 60);
  saveUser(winner);
  await announceEvent(
    'Auction won!',
    `${a.title} sold for ${fmt(a.current_bid)} 🍀`,
    `*${pickLine(NARRATOR.auctionWon)}*\n\n<@${winner.user_id}> won **${a.title}** for **${clv(a.current_bid)}** and received ${reward}.`,
    'gold',
    C.gold,
    'SOLD',
  );
}

/** NPC bidders raise the price over time. Called on every scheduler tick. */
export async function processAuctions(now = Date.now()): Promise<void> {
  const live = activeAuctions(now);
  for (const a of live) {
    if (a.end_at <= now) {
      await settleAuction(a, now);
      continue;
    }
    const state = jparse<{ max: number; nextAt: number }>(kvGet(`auction_npc_${a.id}`), { max: 0, nextAt: 0 });
    if (!state.max || now < state.nextAt) continue;
    const step = Math.max(50, Math.round(a.current_bid * rfloat(0.06, 0.13)));
    const target = a.current_bid + step;
    // Don't outbid the human right away: only bid if nobody holds it, or the human bid is older than 25 seconds
    if (a.current_bidder && now - (a.end_at - 6 * MINUTE) < 0) continue;
    if (a.current_bidder) {
      // give humans a 25s grace window after their latest bid
      const graceUntil = Number(kvGet(`auction_grace_${a.id}`) ?? 0);
      if (now < graceUntil) {
        state.nextAt = graceUntil + 2000;
        kvSet(`auction_npc_${a.id}`, JSON.stringify(state));
        continue;
      }
    }
    if (target > state.max) {
      state.nextAt = now + 3600_000;
      kvSet(`auction_npc_${a.id}`, JSON.stringify(state));
      continue;
    }
    if (a.current_bidder) {
      const prev = get<UserRow>('SELECT * FROM users WHERE user_id = ?', a.current_bidder);
      if (prev) {
        addMoney(prev, a.current_bid, 'auction_refund', `Refund: outbid by a mystery bidder on auction #${a.id}`);
        saveUser(prev);
      }
    }
    run('UPDATE auctions SET current_bid = ?, current_bidder = NULL WHERE id = ?', target, a.id);
    state.nextAt = now + rnd(20, 32) * 1000;
    kvSet(`auction_npc_${a.id}`, JSON.stringify(state));
    if (a.current_bidder) {
      await announce({
        embeds: [
          embed({
            title: '🔨 You have been outbid!',
            desc: `<@${a.current_bidder}> A mystery bidder raised **${a.title}** to **${clv(target)}**. Bid again before <t:${Math.floor(a.end_at / 1000)}:R>.`,
            color: C.orange,
          }),
        ],
      });
    }
  }
}

export function recordGrace(auctionId: number, now = Date.now()): void {
  kvSet(`auction_grace_${auctionId}`, String(now + 25_000));
}

// ---------------- Drops (grab) ----------------

const DROP_ITEMS = ['clover_crate', 'mystery_box', 'luck_potion', 'fortune_potion', 'speed_potion', 'gold_bar'];
const DROP_SPOTS = ['washed up on the shore of Clover Lake', 'left on the steps of the bank', 'dropped outside McClover\'s', 'hidden under the old oak tree', 'sitting in the middle of the town square', 'fallen off the back of a delivery truck'];

export async function spawnDrop(now = Date.now()): Promise<void> {
  if (activeDrop(now)) return;
  const cash = rnd(900, 5200);
  const itemKey = pick(DROP_ITEMS);
  const hasItem = Math.random() < 0.45;
  const reward = hasItem ? { kind: 'item', key: itemKey, amount: 1 } : { kind: 'cash', amount: cash };
  const label = hasItem ? `${ITEMS[itemKey]!.icon} **${ITEMS[itemKey]!.name}**` : `${fmt(cash)} 🍀`;
  const endAt = now + rnd(2, 4) * MINUTE;
  const spot = pick(DROP_SPOTS);
  const desc = `A crate containing ${label} was ${spot}! The first player to run **\`grab\`** takes it.`;
  run(
    'INSERT INTO world_events (type, title, description, data, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    'drop',
    'Treasure Drop!',
    desc,
    JSON.stringify({ reward, claimed: false }),
    now,
    endAt,
    now,
  );
  await announceEvent('TREASURE DROP!', 'First to grab wins the crate', `*${pickLine(NARRATOR.drop)}*\n\n${desc}\n\nEnds <t:${Math.floor(endAt / 1000)}:R>. Use \`${config.defaultPrefix}grab\` or the **Grab** button.`, 'teal', C.teal, 'GRAB IT',
    [
      new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(
        new ButtonBuilder().setCustomId('drop:grab').setLabel('Grab!').setEmoji('🎁').setStyle(ButtonStyle.Success),
      ),
    ],
  );
}

export function claimDrop(u: UserRow, now = Date.now()): { ok: boolean; text: string } {
  const drop = activeDrop(now);
  if (!drop) return { ok: false, text: 'There is no active drop right now. Keep an eye on `events`!' };
  const reward = drop.data.reward as { kind: 'cash' | 'item'; amount: number; key?: string };
  const d = drop.data;
  d.claimed = true;
  d.claimedBy = u.user_id;
  run('UPDATE world_events SET data = ?, ends_at = ? WHERE id = ?', JSON.stringify(d), now, drop.id);

  if (reward.kind === 'cash') {
    addMoney(u, reward.amount, 'drop', 'Treasure drop');
    incStat(u, 'drops_claimed');
    addXP(u, 30);
    saveUser(u);
    return { ok: true, text: `*${pickLine(NARRATOR.grabWon)}*\nYou grabbed the crate and found **${clv(reward.amount)}**! 🎉` };
  }
  const key = reward.key ?? 'clover_crate';
  addItem(u, key, reward.amount);
  incStat(u, 'drops_claimed');
  addXP(u, 30);
  saveUser(u);
  return { ok: true, text: `*${pickLine(NARRATOR.grabWon)}*\nYou grabbed the crate and found ${ITEMS[key]?.icon ?? '🎁'} **${ITEMS[key]?.name ?? key}**! 🎉` };
}

// ---------------- Other world events ----------------

export async function spawnFestival(now = Date.now()): Promise<void> {
  const endAt = now + 30 * MINUTE;
  const title = 'Clover Festival';
  const desc = 'Music, food stalls and lucky lanterns across the valley. **Work pay +25%**, **Luck +8**, **XP +25%** and **business revenue +15%** while it lasts!';
  run(
    'INSERT INTO world_events (type, title, description, data, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    'festival',
    title,
    desc,
    JSON.stringify({ mods: { pay: 0.25, luck: 8, xp: 0.25, biz: 0.15 } }),
    now,
    endAt,
    now,
  );
  await announceEvent(title, 'A valley-wide celebration', `${desc}\n\nEnds <t:${Math.floor(endAt / 1000)}:R>.`, 'green', C.green, 'LIVE');
}

export async function spawnFlashSale(now = Date.now()): Promise<void> {
  const endAt = now + 12 * MINUTE;
  const title = 'Flash Sale';
  const desc = 'The Clover Store has a **30% off flash sale** on everything! Use `shop` and `buy` before the shelves are restocked.';
  run(
    'INSERT INTO world_events (type, title, description, data, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    'flash_sale',
    title,
    desc,
    JSON.stringify({ mods: { sale: 0.3 } }),
    now,
    endAt,
    now,
  );
  await announceEvent(title, '30% off everything in the store', `${desc}\n\nEnds <t:${Math.floor(endAt / 1000)}:R>.`, 'orange', C.orange, '-30%');
}

export async function spawnMarketShock(now = Date.now()): Promise<void> {
  const kind = weighted<'gold' | 'boom' | 'crash'>([
    ['gold', 34],
    ['boom', 33],
    ['crash', 33],
  ]);
  if (kind === 'gold') {
    const endAt = now + 20 * MINUTE;
    const title = 'Gold Rush!';
    const desc = 'Prospectors struck a huge gold deposit in the hills! **GOLD** and mining stocks are attracting heavy buying. Commodities may run hot for a while.';
    run('INSERT INTO world_events (type, title, description, data, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', 'market', title, desc, JSON.stringify({ market: { symbol: 'GOLD', drift: 0.012 } }), now, endAt, now);
    await announceEvent('GOLD RUSH!', 'A giant gold deposit was discovered', `${desc}\n\nEnds <t:${Math.floor(endAt / 1000)}:R>. Check \`stock GOLD\` and \`market\`.`, 'gold', C.gold, 'GOLD');
  } else if (kind === 'boom') {
    const sector = pick(['Technology', 'Consumer', 'Finance', 'Industrial', 'Energy', 'Healthcare']);
    const endAt = now + 18 * MINUTE;
    const title = `${sector} Boom`;
    const desc = `Investors are pouring money into **${sector}** stocks. The sector is gaining momentum.`;
    run('INSERT INTO world_events (type, title, description, data, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', 'market', title, desc, JSON.stringify({ market: { sector, drift: 0.008 } }), now, endAt, now);
    await announceEvent(title, `${sector} stocks are surging`, `${desc}\n\nEnds <t:${Math.floor(endAt / 1000)}:R>.`, 'green', C.green, 'BULL');
  } else {
    const endAt = now + 12 * MINUTE;
    const title = 'Market Panic';
    const desc = 'A wave of selling hits the market. Prices are dropping fast. **Do not panic-sell** — or buy the dip if you dare.';
    run('INSERT INTO world_events (type, title, description, data, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', 'market', title, desc, JSON.stringify({ market: { drift: -0.011 } }), now, endAt, now);
    await announceEvent(title, 'Stocks slide across the board', `${desc}\n\nEnds <t:${Math.floor(endAt / 1000)}:R>.`, 'red', C.red, 'BEAR');
  }
}

export async function spawnRobbery(now = Date.now()): Promise<void> {
  const targets = all<UserRow>('SELECT * FROM users WHERE wallet >= 800 ORDER BY RANDOM() LIMIT 1');
  const t = targets[0];
  if (!t) return;
  const steal = Math.min(3000, Math.round(t.wallet * rfloat(0.04, 0.09)));
  if (consumeShield(t)) {
    saveUser(t);
    run('INSERT INTO world_events (type, title, description, data, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', 'robbery', 'Burglar caught!', 'A pickpocket tried to rob a player, but their Guardian Shield blocked it.', JSON.stringify({ userId: t.user_id, blocked: true }), now, now + 5 * MINUTE, now);
    return;
  }
  addMoney(t, -steal, 'robbed', 'Pickpocket');
  incStat(t, 'times_robbed');
  saveUser(t);
  const desc = `A sneaky pickpocket slipped through town and took **${fmt(steal)} 🍀** from <@${t.user_id}>'s wallet. Keep your money in the bank!`;
  run('INSERT INTO world_events (type, title, description, data, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', 'robbery', 'Pickpocket on the loose', desc, JSON.stringify({ userId: t.user_id, amount: steal }), now, now + 10 * MINUTE, now);
  await announce({ embeds: [embed({ title: '🕵️ Pickpocket on the loose', desc, color: C.orange, footer: 'Tip: money in the bank cannot be stolen.' })] });
}

// ---------------- Scheduler ----------------

let busy = false;

export async function eventsTick(now = Date.now()): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    // 1. Market tick and big news
    const market = tickMarket(false, now);
    if (market?.bigNews.length) {
      for (const n of market.bigNews) {
        await announce({
          embeds: [
            embed({
              title: '📰 Market News',
              desc: `**${n.headline}**\nImpact: ${n.impact >= 0 ? '📈' : '📉'} ${(n.impact * 100).toFixed(1)}% on ${n.sector === 'ALL' ? 'the whole market' : n.sector}`,
              color: n.impact >= 0 ? C.green : C.red,
              footer: 'Market news moves prices. Check `market`.',
            }),
          ],
        });
      }
    }

    // 2. Auctions: NPC bids and settlement
    await processAuctions(now);

    // 3. Spawn a new world event on the schedule
    const last = Number(kvGet('last_event_tick') ?? 0);
    if (now - last >= config.eventTickMs) {
      kvSet('last_event_tick', String(now));
      await spawnRandomEvent(now);
    }

    // 4. Cleanup old events
    run('DELETE FROM world_events WHERE ends_at < ?', now - 2 * 24 * HOUR);
    run("DELETE FROM auctions WHERE status = 'ended' AND end_at < ?", now - 7 * 24 * HOUR);
  } catch (e) {
    console.error('[events] tick failed:', e);
  } finally {
    busy = false;
  }
}

async function spawnRandomEvent(now: number): Promise<void> {
  const hasAuction = activeAuctions(now).length >= 2;
  const hasDrop = !!activeDrop(now);
  const hasSale = activeEvents(now).some((e) => e.row.type === 'flash_sale');
  const hasFestival = activeEvents(now).some((e) => e.row.type === 'festival');
  const options: [() => Promise<unknown>, number][] = [];
  if (!hasAuction) options.push([() => spawnAuction(now), 30]);
  if (!hasDrop) options.push([() => spawnDrop(now), 24]);
  options.push([() => spawnMarketShock(now), 14]);
  if (!hasFestival) options.push([() => spawnFestival(now), 10]);
  if (!hasSale) options.push([() => spawnFlashSale(now), 10]);
  options.push([() => spawnRobbery(now), 10]);
  if (!options.length) return;
  const fn = weighted(options);
  await fn();
}

export function eventTimeLeft(endsAt: number, now = Date.now()): string {
  return fmtDur(Math.max(0, endsAt - now));
}
