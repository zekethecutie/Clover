import crypto from 'node:crypto';
import { kvGet, kvSet } from '../db.js';
import type { UserRow } from '../types.js';
import { ITEMS, findItem } from '../data/items.js';
import { findCollectible, type CollectibleDef } from '../data/collectibles.js';
import { addMoney, getUser, incStat, itemCount, addItem, removeItem, saveUser } from '../lib/state.js';
import { collectibleValue } from './collectValue.js';
import { addCollectible, holdingOf, removeCollectible } from './collectibles.js';
import { fmt } from '../lib/theme.js';

export type TradeAsset =
  | { kind: 'cash'; amount: number }
  | { kind: 'item'; key: string; qty: number }
  | { kind: 'collectible'; key: string; qty: number };

export interface TradeOffer {
  id: string;
  from: string;
  to: string;
  give: TradeAsset;
  want: TradeAsset;
  createdAt: number;
  expiresAt: number;
  status: 'pending' | 'accepted' | 'declined';
  messageId?: string;
  channelId?: string;
}

export const TRADE_TTL_MS = 15 * 60_000;
const KEY = (id: string) => `trade_offer_${id}`;

export function saveOffer(offer: TradeOffer): void {
  kvSet(KEY(offer.id), JSON.stringify(offer));
}

export function loadOffer(id: string): TradeOffer | null {
  try {
    const raw = kvGet(KEY(id));
    if (!raw) return null;
    return JSON.parse(raw) as TradeOffer;
  } catch {
    return null;
  }
}

export function newOfferId(): string {
  return crypto.randomBytes(4).toString('hex');
}

/** Parse "500", "gold_bar", "digicam x2", "Navy Headphones" into an asset. */
export function parseAsset(tokens: string[]): { ok: boolean; asset?: TradeAsset; error?: string } {
  const raw = tokens.map((t) => t.trim()).filter(Boolean);
  if (!raw.length) return { ok: false, error: 'Nothing to trade.' };
  let qty = 1;
  if (raw.length >= 2) {
    const last = raw[raw.length - 1]!.toLowerCase();
    const m = last.match(/^x?(\d+)$/);
    if (m) {
      qty = Math.max(1, Math.min(999, Number(m[1])));
      raw.pop();
    }
  }
  const query = raw.join(' ').trim();
  const lower = query.toLowerCase().replace(/,/g, '');
  if (/^\d+(\.\d+)?[kmb]?$/.test(lower)) {
    let n = Number(lower.replace(/[kmb]$/, ''));
    if (lower.endsWith('k')) n *= 1e3;
    if (lower.endsWith('m')) n *= 1e6;
    if (lower.endsWith('b')) n *= 1e9;
    const amount = Math.floor(n);
    if (amount < 1) return { ok: false, error: 'Cash amount must be at least 1 🍀.' };
    return { ok: true, asset: { kind: 'cash', amount } };
  }
  const item = findItem(query) ?? findItem(query.replace(/\s+/g, '_')) ?? findItem(lower.replace(/\s+/g, '_'));
  if (item && item.type !== 'cosmetic') {
    if (item.type === 'crate') return { ok: false, error: 'Crates cannot be traded. Open them first.' };
    return { ok: true, asset: { kind: 'item', key: item.key, qty } };
  }
  const col = findCollectible(query) ?? findCollectible(query.replace(/\s+/g, '_'));
  if (col) return { ok: true, asset: { kind: 'collectible', key: col.key, qty } };
  if (item && item.type === 'cosmetic') {
    return { ok: true, asset: { kind: 'item', key: item.key, qty } };
  }
  return { ok: false, error: `Cannot find anything called **${query}**. Use an item name, a collectible name, or a Clover amount.` };
}

export function assetLabel(asset: TradeAsset): string {
  if (asset.kind === 'cash') return `**${fmt(asset.amount)} 🍀**`;
  if (asset.kind === 'item') {
    const def = ITEMS[asset.key];
    return `${def?.icon ?? '🎁'} **${def?.name ?? asset.key}** x${asset.qty}`;
  }
  const def: CollectibleDef | undefined = findCollectible(asset.key);
  return `${def?.icon ?? '🗃️'} **${def?.name ?? asset.key}** x${asset.qty} (worth ${fmt(collectibleValue(asset.key) * asset.qty)} 🍀)`;
}

/** Returns null if the user can deliver the asset right now, else the reason. */
export function canDeliver(userId: string, asset: TradeAsset): string | null {
  const u = getUser(userId);
  if (asset.kind === 'cash') return u.wallet >= asset.amount ? null : `needs ${fmt(asset.amount)} 🍀 in wallet`;
  if (asset.kind === 'item') return itemCount(u, asset.key) >= asset.qty ? null : `does not own ${ITEMS[asset.key]?.name ?? asset.key} x${asset.qty}`;
  const held = holdingOf(userId, asset.key);
  return (held?.qty ?? 0) >= asset.qty ? null : `does not own ${findCollectible(asset.key)?.name ?? asset.key} x${asset.qty}`;
}

function transfer(from: UserRow, to: UserRow, asset: TradeAsset): void {
  if (asset.kind === 'cash') {
    addMoney(from, -asset.amount, 'trade_out', `Trade to ${to.user_id}`);
    addMoney(to, asset.amount, 'trade_in', `Trade from ${from.user_id}`);
    return;
  }
  if (asset.kind === 'item') {
    removeItem(from, asset.key, asset.qty);
    addItem(to, asset.key, asset.qty);
    return;
  }
  removeCollectible(from.user_id, asset.key, asset.qty);
  addCollectible(to.user_id, asset.key, asset.qty, collectibleValue(asset.key));
}

export function executeTrade(offer: TradeOffer): { ok: boolean; error?: string } {
  if (offer.status !== 'pending') return { ok: false, error: 'This trade is already finished.' };
  if (offer.expiresAt < Date.now()) return { ok: false, error: 'This trade offer has expired.' };
  const from = getUser(offer.from);
  const to = getUser(offer.to);
  const e1 = canDeliver(from.user_id, offer.give) ?? canDeliver(to.user_id, offer.want);
  if (e1) return { ok: false, error: `The trade cannot complete: ${e1}.` };
  // Transfer both sides, then persist both users
  transfer(from, to, offer.give);
  transfer(to, from, offer.want);
  incStat(from, 'player_trades', 1);
  incStat(to, 'player_trades', 1);
  saveUser(from);
  saveUser(to);
  offer.status = 'accepted';
  saveOffer(offer);
  return { ok: true };
}
