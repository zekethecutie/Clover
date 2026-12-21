import { all, jparse } from '../db.js';
import type { WorldEventRow } from '../types.js';

export interface GlobalMods {
  luck: number;
  pay: number;
  biz: number;
  xp: number;
  sale: number;
  gamble: number;
  labels: string[];
}

export interface ActiveEvent {
  row: WorldEventRow;
  data: Record<string, any>;
}

/** World events that are active right now. */
export function activeEvents(now = Date.now()): ActiveEvent[] {
  const rows = all<WorldEventRow>(
    'SELECT * FROM world_events WHERE starts_at <= ? AND ends_at > ? ORDER BY id DESC',
    now,
    now,
  );
  return rows.map((row) => ({ row, data: jparse<Record<string, any>>(row.data, {}) }));
}

/** Modifiers that active world events apply to the whole economy. */
export function globalMods(now = Date.now()): GlobalMods {
  const mods: GlobalMods = { luck: 0, pay: 0, biz: 0, xp: 0, sale: 0, gamble: 0, labels: [] };
  for (const ev of activeEvents(now)) {
    const m = ev.data.mods;
    if (!m) continue;
    if (typeof m.luck === 'number') mods.luck += m.luck;
    if (typeof m.pay === 'number') mods.pay += m.pay;
    if (typeof m.biz === 'number') mods.biz += m.biz;
    if (typeof m.xp === 'number') mods.xp += m.xp;
    if (typeof m.sale === 'number') mods.sale = Math.max(mods.sale, m.sale);
    if (typeof m.gamble === 'number') mods.gamble += m.gamble;
    mods.labels.push(ev.row.title);
  }
  return mods;
}

/** Extra per-tick market drift from active events (e.g. gold rush, market crash). */
export function eventMarketDrift(now = Date.now()): { sector?: string; symbol?: string; drift: number }[] {
  const out: { sector?: string; symbol?: string; drift: number }[] = [];
  for (const ev of activeEvents(now)) {
    const m = ev.data.market;
    if (m && typeof m.drift === 'number') {
      out.push({ sector: m.sector, symbol: m.symbol, drift: m.drift });
    }
  }
  return out;
}

/** Store discount factor: 0.7 means 30% off. */
export function storeSale(now = Date.now()): { factor: number; label: string | null } {
  for (const ev of activeEvents(now)) {
    const sale = ev.data.mods?.sale;
    if (typeof sale === 'number' && sale > 0) {
      return { factor: Math.max(0.1, 1 - sale), label: ev.row.title };
    }
  }
  return { factor: 1, label: null };
}
