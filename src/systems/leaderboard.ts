import { all } from '../db.js';
import type { CompanyRow, UserRow } from '../types.js';
import { companyBookValue, inventoryValue, portfolioValue } from '../lib/state.js';

export interface LeaderRow {
  userId: string;
  name: string;
  netWorth: number;
  wallet: number;
  bank: number;
  level: number;
  company: string | null;
}

/**
 * Top players by net worth. `resolveName` is optional; fallback shows a masked user id.
 */
export async function leaderboardRows(limit = 10, resolveName?: (id: string) => Promise<string | null>): Promise<LeaderRow[]> {
  const candidates = all<UserRow>('SELECT * FROM users ORDER BY (wallet + bank) DESC LIMIT 250');
  const companies = new Map(all<CompanyRow>('SELECT * FROM companies').map((c) => [c.owner_id, c]));
  const rows: LeaderRow[] = candidates.map((u) => {
    const comp = companies.get(u.user_id);
    const nw = Math.round(u.wallet + u.bank + portfolioValue(u.user_id) + companyBookValue(comp) + inventoryValue(u));
    return {
      userId: u.user_id,
      name: `User ${u.user_id.slice(-4)}`,
      netWorth: nw,
      wallet: u.wallet,
      bank: u.bank,
      level: u.level,
      company: comp?.name ?? null,
    };
  });
  rows.sort((a, b) => b.netWorth - a.netWorth);
  const top = rows.slice(0, limit);
  if (resolveName) {
    for (const r of top) {
      try {
        const n = await resolveName(r.userId);
        if (n) r.name = n;
      } catch {
        /* keep fallback */
      }
    }
  }
  return top;
}
