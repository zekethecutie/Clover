import { all, get, run } from '../db.js';
import type { CollectionRow, UserRow } from '../types.js';
import { addMoney, incStat, logTx } from '../lib/state.js';
import { fmt } from '../lib/theme.js';
import { COLLECTIBLES, findCollectible, type CollectibleDef } from '../data/collectibles.js';
import { collectibleValue, collectibleQuote } from './collectValue.js';

export const COLLECTIBLE_FEE = 0.02;
export const MAX_COLLECTIBLE_QTY = 99;

export function getHoldings(userId: string): CollectionRow[] {
  return all<CollectionRow>('SELECT * FROM collections WHERE user_id = ? AND qty > 0 ORDER BY acquired_at ASC', userId);
}

export function holdingOf(userId: string, key: string): CollectionRow | undefined {
  return get<CollectionRow>('SELECT * FROM collections WHERE user_id = ? AND item_key = ?', userId, key);
}

export function addCollectible(userId: string, key: string, qty = 1, unitCost?: number): void {
  if (!findCollectible(key) || qty <= 0) return;
  const existing = holdingOf(userId, key);
  const now = Date.now();
  if (existing) {
    const totalQty = existing.qty + qty;
    const basis = existing.cost_basis * existing.qty + (unitCost ?? 0) * qty;
    run('UPDATE collections SET qty = ?, cost_basis = ?, acquired_at = ? WHERE user_id = ? AND item_key = ?', totalQty, totalQty > 0 ? basis / totalQty : 0, existing.acquired_at || now, userId, key);
  } else {
    run(
      'INSERT INTO collections (user_id, item_key, qty, cost_basis, acquired_at) VALUES (?, ?, ?, ?, ?)',
      userId,
      key,
      qty,
      unitCost ?? 0,
      now,
    );
  }
}

export function removeCollectible(userId: string, key: string, qty = 1): boolean {
  const existing = holdingOf(userId, key);
  if (!existing || existing.qty < qty) return false;
  if (existing.qty === qty) run('DELETE FROM collections WHERE user_id = ? AND item_key = ?', userId, key);
  else run('UPDATE collections SET qty = ? WHERE user_id = ? AND item_key = ?', existing.qty - qty, userId, key);
  return true;
}

export interface CollectTradeResult {
  ok: boolean;
  error?: string;
  text?: string;
  total?: number;
}

/** Buy collectibles at the live market value + 2% marketplace fee. */
export function buyCollectible(u: UserRow, key: string, qty: number, now = Date.now()): CollectTradeResult {
  const def = findCollectible(key);
  if (!def) return { ok: false, error: 'No such collectible. Run `collect` to see the watchlist.' };
  if (!Number.isFinite(qty) || qty < 1 || qty > MAX_COLLECTIBLE_QTY) return { ok: false, error: `Quantity must be between 1 and ${MAX_COLLECTIBLE_QTY}.` };
  const unit = collectibleValue(def.key, now);
  const fee = Math.round(unit * qty * COLLECTIBLE_FEE);
  const total = unit * qty + fee;
  if (u.wallet < total) return { ok: false, error: `That costs **${fmt(total)} 🍀** (${qty} × ${fmt(unit)} + 2% fee). You have **${fmt(u.wallet)} 🍀** in your wallet.` };
  addMoney(u, -total, 'collectible_buy', `Bought ${qty}x ${def.name}`);
  addCollectible(u.user_id, def.key, qty, unit);
  incStat(u, 'collectibles_bought', qty);
  incStat(u, 'collectible_trades', 1);
  return {
    ok: true,
    total,
    text: `You bought ${def.icon} **${def.name} x${qty}** for **${fmt(total)} 🍀** (unit ${fmt(unit)} + ${fmt(fee)} fee). Current value: **${fmt(collectibleValue(def.key, now))} 🍀** each.`,
  };
}

/** Sell collectibles at the live market value minus 2% marketplace fee. */
export function sellCollectible(u: UserRow, key: string, qty: number, now = Date.now()): CollectTradeResult {
  const def = findCollectible(key);
  if (!def) return { ok: false, error: 'No such collectible.' };
  const row = holdingOf(u.user_id, def.key);
  if (!row || row.qty < 1) return { ok: false, error: `You do not own **${def.name}**.` };
  const count = Math.min(row.qty, Math.max(1, Math.floor(qty)));
  if (!removeCollectible(u.user_id, def.key, count)) return { ok: false, error: 'You do not own that many.' };
  const unit = collectibleValue(def.key, now);
  const gross = unit * count;
  const fee = Math.round(gross * COLLECTIBLE_FEE);
  const net = gross - fee;
  addMoney(u, net, 'collectible_sell', `Sold ${count}x ${def.name}`);
  incStat(u, 'collectibles_sold', count);
  incStat(u, 'collectible_trades', 1);
  return { ok: true, total: net, text: `You sold ${def.icon} **${def.name} x${count}** for **${fmt(net)} 🍀** (${fmt(gross)} − ${fmt(fee)} fee).` };
}

/** Profit/loss for one holding, used in the collectibles portfolio and web profile. */
export function holdingStats(row: CollectionRow, now = Date.now()): { value: number; pnl: number; pnlPct: number; def: CollectibleDef | undefined } {
  const value = collectibleValue(row.item_key, now) * row.qty;
  const basis = (row.cost_basis || 0) * row.qty;
  const pnl = basis > 0 ? value - basis : 0;
  const pnlPct = basis > 0 ? pnl / basis : 0;
  return { value, pnl, pnlPct, def: findCollectible(row.item_key) };
}

export { COLLECTIBLES, collectibleValue, collectibleQuote, logTx };
