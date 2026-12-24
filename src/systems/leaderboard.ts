import { all } from '../db.js';
import type { CompanyRow, PetRow, UserRow } from '../types.js';
import { companyBookValue, getStats, inventoryValue, netWorth, portfolioValue } from '../lib/state.js';
import { findSpecies } from '../data/pets.js';
import { PET_SPECIES } from '../data/pets.js';
import { fmt } from '../lib/theme.js';

export type LbCategory = 'networth' | 'level' | 'workers' | 'gamblers' | 'traders' | 'anglers' | 'explorers' | 'pets';
export type LbScope = 'global' | 'server';

export interface LbCategoryDef {
  id: LbCategory;
  label: string;
  icon: string;
  desc: string;
  unit: string;
}

export const LB_CATEGORIES: LbCategoryDef[] = [
  { id: 'networth', label: 'Richest', icon: '💰', desc: 'Total net worth: wallet, bank, stocks, company and items', unit: 'net worth' },
  { id: 'level', label: 'Highest Level', icon: '⭐', desc: 'The most experienced players in the valley', unit: 'level' },
  { id: 'workers', label: 'Hardest Workers', icon: '🛠️', desc: 'Most work shifts completed', unit: 'shifts' },
  { id: 'gamblers', label: 'Luckiest Gamblers', icon: '🎲', desc: 'Most total clovers won from gambling games', unit: 'won' },
  { id: 'traders', label: 'Top Traders', icon: '📈', desc: 'Most stock market trades executed', unit: 'trades' },
  { id: 'anglers', label: 'Master Anglers', icon: '🎣', desc: 'Most fish caught at Clover Lake', unit: 'fish' },
  { id: 'explorers', label: 'Valley Explorers', icon: '🧭', desc: 'Most quests and adventures completed', unit: 'quests' },
  { id: 'pets', label: 'Best Companions', icon: '🐾', desc: 'Highest-level pet in the valley', unit: 'pet level' },
];

export function findCategory(id: string | null | undefined): LbCategoryDef {
  return LB_CATEGORIES.find((c) => c.id === id) ?? LB_CATEGORIES[0]!;
}

export interface LeaderRow {
  userId: string;
  name: string;
  rank: number;
  value: number;
  /** Formatted main value, e.g. "12,340 🍀" */
  valueLabel: string;
  /** Secondary line, e.g. "Lv 12 · McClover's" */
  sub: string;
  netWorth: number;
  wallet: number;
  bank: number;
  level: number;
  company: string | null;
}

export interface LeaderboardResult {
  category: LbCategoryDef;
  scope: LbScope;
  guildId: string | null;
  rows: LeaderRow[];
  totalPlayers: number;
  yourRank: number | null;
  yourValue: number | null;
  yourValueLabel: string | null;
}

interface Candidate {
  u: UserRow;
  value: number;
  sub: string;
  valueLabel: string;
  pet?: PetRow;
}

function statOf(u: UserRow, key: string): number {
  return getStats(u)[key] ?? 0;
}

function candidateList(category: LbCategory, scope: LbScope, guildId: string | null): { users: UserRow[]; pets: Map<string, PetRow> } {
  let users: UserRow[];
  if (scope === 'server' && guildId) {
    users = all<UserRow>('SELECT u.* FROM users u JOIN guild_members gm ON gm.user_id = u.user_id WHERE gm.guild_id = ?', guildId);
  } else {
    users = all<UserRow>('SELECT * FROM users');
  }
  const pets = new Map<string, PetRow>();
  if (category === 'pets') {
    for (const p of all<PetRow>('SELECT * FROM pets')) pets.set(p.user_id, p);
  }
  return { users, pets };
}

function buildCandidates(category: LbCategory, scope: LbScope, guildId: string | null, resolveName?: (id: string) => Promise<string | null>): Candidate[] {
  const { users, pets } = candidateList(category, scope, guildId);
  const companies = new Map(all<CompanyRow>('SELECT * FROM companies').map((c) => [c.owner_id, c]));
  const out: Candidate[] = [];
  for (const u of users) {
    const lvl = `Lv ${u.level}`;
    const comp = companies.get(u.user_id);
    try {
      if (category === 'networth') {
        const nw = netWorth(u);
        out.push({ u, value: nw, valueLabel: `${fmt(nw)} 🍀`, sub: `${lvl}${comp ? ` · ${comp.name}` : ''}` });
      } else if (category === 'level') {
        out.push({ u, value: u.level * 1_000_000 + u.xp, valueLabel: `Lv ${u.level}`, sub: `${fmt(u.xp)} XP earned toward the next level` });
      } else if (category === 'workers') {
        const n = statOf(u, 'work_shifts');
        out.push({ u, value: n, valueLabel: `${fmt(n)} shift${n === 1 ? '' : 's'}`, sub: `${lvl} · ${u.job_id ?? 'Freelancer'}` });
      } else if (category === 'gamblers') {
        const n = statOf(u, 'gambling_won');
        out.push({ u, value: n, valueLabel: `${fmt(n)} 🍀 won`, sub: `${lvl} · ${fmt(statOf(u, 'gambles_won'))} winning rounds` });
      } else if (category === 'traders') {
        const n = statOf(u, 'trades');
        out.push({ u, value: n, valueLabel: `${fmt(n)} trade${n === 1 ? '' : 's'}`, sub: `${lvl} · portfolio ${fmt(portfolioValue(u.user_id))} 🍀` });
      } else if (category === 'anglers') {
        const n = statOf(u, 'fish_caught');
        out.push({ u, value: n, valueLabel: `${fmt(n)} fish`, sub: `${lvl} · Clover Lake regular` });
      } else if (category === 'explorers') {
        const n = statOf(u, 'quests_done');
        out.push({ u, value: n, valueLabel: `${fmt(n)} quest${n === 1 ? '' : 's'}`, sub: `${lvl} · ${fmt(statOf(u, 'drops_claimed'))} drops grabbed` });
      } else if (category === 'pets') {
        const pet = pets.get(u.user_id);
        if (!pet) continue;
        const sp = findSpecies(pet.species) ?? PET_SPECIES[0]!;
        out.push({ u, value: pet.level, valueLabel: `Lv ${pet.level}`, sub: `${sp.icon} ${pet.name} the ${sp.name}` });
      }
    } catch {
      /* skip malformed user */
    }
  }
  out.sort((a, b) => b.value - a.value || b.u.level - a.u.level || a.u.user_id.localeCompare(b.u.user_id));
  void resolveName;
  return out;
}

/** Full leaderboard query with scope + category. Names resolve through Discord when possible. */
export async function leaderboardData(opts: {
  category?: LbCategory | string | null;
  scope?: LbScope | string | null;
  guildId?: string | null;
  limit?: number;
  userId?: string | null;
  resolveName?: (id: string) => Promise<string | null>;
}): Promise<LeaderboardResult> {
  const category = findCategory(opts.category);
  const scope: LbScope = opts.scope === 'server' ? 'server' : 'global';
  const guildId = scope === 'server' ? opts.guildId ?? null : null;
  const limit = Math.max(1, Math.min(50, opts.limit ?? 10));
  const cands = buildCandidates(category.id, scope, guildId, opts.resolveName);
  const totalPlayers = cands.length;
  const top = cands.slice(0, limit);
  const nameOf = async (c: Candidate): Promise<string> => {
    const fallback = `User ${c.u.user_id.slice(-4)}`;
    if (!opts.resolveName) return fallback;
    try {
      return (await opts.resolveName(c.u.user_id)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const rows: LeaderRow[] = [];
  for (let i = 0; i < top.length; i++) {
    const c = top[i]!;
    const comp = all<{ name: string }>('SELECT name FROM companies WHERE owner_id = ?', c.u.user_id)[0];
    rows.push({
      userId: c.u.user_id,
      name: await nameOf(c),
      rank: i + 1,
      value: c.value,
      valueLabel: c.valueLabel,
      sub: c.sub,
      netWorth: netWorth(c.u),
      wallet: c.u.wallet,
      bank: c.u.bank,
      level: c.u.level,
      company: comp?.name ?? null,
    });
  }
  let yourRank: number | null = null;
  let yourValue: number | null = null;
  let yourValueLabel: string | null = null;
  if (opts.userId) {
    const idx = cands.findIndex((c) => c.u.user_id === opts.userId);
    if (idx !== -1) {
      yourRank = idx + 1;
      yourValue = cands[idx]!.value;
      yourValueLabel = cands[idx]!.valueLabel;
    }
  }
  return { category, scope, guildId, rows, totalPlayers, yourRank, yourValue, yourValueLabel };
}

/** Backwards-compatible helper: top players by net worth. */
export async function leaderboardRows(limit = 10, resolveName?: (id: string) => Promise<string | null>, category: LbCategory = 'networth', scope: LbScope = 'global', guildId?: string): Promise<LeaderRow[]> {
  const res = await leaderboardData({ category, scope, guildId: guildId ?? null, limit, resolveName });
  return res.rows;
}

export const MEDALS = ['🥇', '🥈', '🥉'];
