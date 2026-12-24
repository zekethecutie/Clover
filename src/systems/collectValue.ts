/**
 * Pure-ish collectible pricing. No writes, no state imports: safe for netWorth and web pages.
 */
import { all, get } from '../db.js';
import { COLLECTIBLES, findCollectible, type CollectibleDef } from '../data/collectibles.js';
import { STOCK_SEED } from '../data/stocks.js';

export const DAY_MS = 24 * 3600_000;
const EPOCH = Date.UTC(2026, 0, 1);

function noise01(key: string, day: number): number {
  const s = Math.sin(day * 12.9898 + key.length * 78.233 + key.charCodeAt(0) * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/** Relative value multiplier (≈1 around launch) for one collectible at time `at`. */
export function collectibleMultiplier(def: CollectibleDef, at: number): number {
  const years = (at - EPOCH) / (365 * DAY_MS);
  const days = (at - EPOCH) / DAY_MS;
  const growth = Math.exp(def.growth * years);
  const wave = 1 + def.wave * Math.sin((days / def.waveDays) * Math.PI * 2 + def.phase);
  const day = Math.floor(days);
  const wiggle = 1 + def.vol * (noise01(def.key, day) * 2 - 1);
  let track = 1;
  if (def.track) {
    try {
      const row = get<{ price: number }>('SELECT price FROM stocks WHERE symbol = ?', def.track);
      const seed = STOCK_SEED.find((s) => s.symbol === def.track)?.price ?? 1;
      if (row?.price && seed > 0) track = Math.max(0.3, Math.min(4, row.price / seed));
    } catch {
      track = 1;
    }
  }
  return Math.max(0.05, growth * wave * wiggle * track);
}

/** Current market value in Clovers (rounded to 10). */
export function collectibleValue(key: string, at = Date.now()): number {
  const def = findCollectible(key);
  if (!def) return 0;
  const raw = def.baseValue * collectibleMultiplier(def, at);
  return Math.max(10, Math.round(raw / 10) * 10);
}

export interface Quote {
  def: CollectibleDef;
  value: number;
  prev: number;
  change: number;
  pct: number;
}

export function collectibleQuote(key: string, at = Date.now()): Quote | null {
  const def = findCollectible(key);
  if (!def) return null;
  const value = collectibleValue(def.key, at);
  const prev = collectibleValue(def.key, at - DAY_MS);
  const change = value - prev;
  const pct = prev > 0 ? change / prev : 0;
  return { def, value, prev, change, pct };
}

export function allQuotes(at = Date.now()): Quote[] {
  return COLLECTIBLES.map((d) => collectibleQuote(d.key, at)!).filter(Boolean);
}

/** A 14-day mini series for sparklines, oldest first. */
export function collectibleSeries(key: string, at = Date.now(), days = 14): number[] {
  const out: number[] = [];
  for (let i = days - 1; i >= 0; i--) out.push(collectibleValue(key, at - i * DAY_MS));
  return out;
}

const BLOCKS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
export function sparkline(values: number[]): string {
  if (!values.length) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return '▄'.repeat(values.length);
  return values.map((v) => BLOCKS[Math.min(7, Math.max(0, Math.round(((v - min) / (max - min)) * 7)))]).join('');
}

/** Total current value of one player's collection. */
export function collectionValueOf(userId: string, at = Date.now()): number {
  const rows = all<{ item_key: string; qty: number }>('SELECT item_key, qty FROM collections WHERE user_id = ?', userId);
  let total = 0;
  for (const r of rows) total += collectibleValue(r.item_key, at) * r.qty;
  return Math.round(total);
}
