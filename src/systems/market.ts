import { all, get, jparse, kvGet, kvSet, run } from '../db.js';
import { config } from '../config.js';
import type { StockRow, UserRow } from '../types.js';
import { NEWS_TEMPLATES, STOCK_SEED, type NewsTemplate } from '../data/stocks.js';
import { chance, gauss, pick, rfloat } from '../lib/rng.js';
import { addMoney, incStat, logTx, saveUser } from '../lib/state.js';
import { eventMarketDrift } from './modifiers.js';

export const TRADE_FEE = 0.01;

export interface NewsItem {
  id: number;
  headline: string;
  sector: string;
  impact: number;
  created_at: number;
}

export interface MarketTickResult {
  moved: number;
  news: NewsItem[];
  bigNews: NewsItem[];
}

export function ensureMarketInit(): void {
  const now = Date.now();
  const existing = new Set(all<{ symbol: string }>('SELECT symbol FROM stocks').map((r) => r.symbol));
  for (const s of STOCK_SEED) {
    if (existing.has(s.symbol)) continue;
    run(
      `INSERT INTO stocks (symbol, name, sector, kind, price, open, prev, volatility, drift, history, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      s.symbol,
      s.name,
      s.sector,
      s.kind,
      s.price,
      s.price,
      s.price,
      s.volatility,
      s.drift,
      JSON.stringify([s.price]),
      now,
    );
  }
  if (!kvGet('last_market_tick')) kvSet('last_market_tick', String(now));
  if (!kvGet('market_day')) kvSet('market_day', new Date(now).toISOString().slice(0, 10));
}

export function allStocks(): StockRow[] {
  return all<StockRow>('SELECT * FROM stocks ORDER BY sector, symbol');
}

export function getStock(symbol: string): StockRow | undefined {
  return get<StockRow>('SELECT * FROM stocks WHERE UPPER(symbol) = UPPER(?)', symbol.trim());
}

export function stockHistory(s: StockRow): number[] {
  return jparse<number[]>(s.history, []);
}

export function changePct(s: StockRow): number {
  if (!s.prev) return 0;
  return ((s.price - s.prev) / s.prev) * 100;
}

/** Run a market tick if enough time has passed (or when forced). Applies news shocks too. */
export function tickMarket(force = false, now = Date.now()): MarketTickResult | null {
  ensureMarketInit();
  const last = Number(kvGet('last_market_tick') ?? 0);
  if (!force && now - last < config.marketTickMs) return null;
  kvSet('last_market_tick', String(now));

  // Reset daily open prices
  const today = new Date(now).toISOString().slice(0, 10);
  const dayReset = kvGet('market_day') !== today;
  if (dayReset) kvSet('market_day', today);

  const stocks = allStocks();
  const drifts = eventMarketDrift(now);

  // Generate possible news for this tick
  const newsList: NewsItem[] = [];
  if (chance(0.45)) {
    const n = pick(NEWS_TEMPLATES);
    newsList.push(applyNews(n, stocks, now));
  }
  if (chance(0.12)) {
    const n = pick(NEWS_TEMPLATES);
    newsList.push(applyNews(n, stocks, now));
  }

  for (const s of stocks) {
    const extra = drifts.filter((d) => (d.symbol && d.symbol === s.symbol) || (d.sector && d.sector === s.sector)).reduce((a, d) => a + d.drift, 0);
    const shock = s.volatility * gauss() + s.drift + extra;
    let price = s.price * (1 + shock);
    // news impact already applied in applyNews if it matched; clamp
    price = Math.max(0.25, price);
    const history = stockHistory(s);
    history.push(Number(price.toFixed(price < 10 ? 4 : 2)));
    if (history.length > 36) history.splice(0, history.length - 36);
    const rounded = Number(price.toFixed(price < 10 ? 4 : 2));
    run(
      'UPDATE stocks SET prev = ?, price = ?, open = ?, history = ?, updated_at = ? WHERE symbol = ?',
      s.price,
      rounded,
      dayReset ? rounded : s.open,
      JSON.stringify(history),
      now,
      s.symbol,
    );
  }

  const bigNews = newsList.filter((n) => Math.abs(n.impact) >= 0.025);
  return { moved: stocks.length, news: newsList, bigNews };
}

function applyNews(t: NewsTemplate, stocks: StockRow[], now: number): NewsItem {
  const scale = rfloat(0.7, 1.3);
  const impact = Number((t.impact * scale).toFixed(4));
  // Apply instant shock to matching stocks
  for (const s of stocks) {
    const match = t.sector === 'ALL' || t.sector === s.sector || t.sector === s.symbol;
    if (!match) continue;
    const price = Math.max(0.25, s.price * (1 + impact));
    const rounded = Number(price.toFixed(price < 10 ? 4 : 2));
    run('UPDATE stocks SET prev = ?, price = ?, updated_at = ? WHERE symbol = ?', s.price, rounded, now, s.symbol);
    s.price = rounded;
  }
  const r = run('INSERT INTO market_news (headline, sector, impact, created_at) VALUES (?, ?, ?, ?)', t.headline, t.sector, impact, now);
  return { id: r.lastId, headline: t.headline, sector: t.sector, impact, created_at: now };
}

export function recentNews(limit = 8): NewsItem[] {
  return all<NewsItem>('SELECT * FROM market_news ORDER BY id DESC LIMIT ?', limit);
}

export interface Forecast {
  label: string;
  direction: 'up' | 'down' | 'flat';
  confidence: number;
  text: string;
}

/** A simple momentum + drift forecast used by the Insight potion and dashboard. */
export function forecast(s: StockRow): Forecast {
  const hist = stockHistory(s);
  const momentum = hist.length >= 6 ? (s.price - hist[hist.length - 6]!) / hist[hist.length - 6]! : 0;
  const score = s.drift * 40 + momentum * 0.8;
  const confidence = Math.min(92, Math.round(45 + Math.abs(score) * 500));
  if (score > 0.01) return { label: 'Bullish', direction: 'up', confidence, text: 'Analysts see upward momentum. Buyers are in control.' };
  if (score < -0.01) return { label: 'Bearish', direction: 'down', confidence, text: 'Pressure is on the downside. Sellers are in control.' };
  return { label: 'Neutral', direction: 'flat', confidence, text: 'No clear trend. Price is likely to move sideways.' };
}

export function holdingRow(userId: string, symbol: string): { shares: number; avg_price: number } | undefined {
  return get('SELECT shares, avg_price FROM holdings WHERE user_id = ? AND symbol = ?', userId, symbol.toUpperCase());
}

export function sellPreview(userId: string, symbol: string, qty: number): { price: number; gross: number; fee: number; net: number } | null {
  const s = getStock(symbol);
  if (!s) return null;
  const gross = s.price * qty;
  const fee = gross * TRADE_FEE;
  return { price: s.price, gross, fee, net: gross - fee };
}

export function buyAsset(u: UserRow, symbol: string, qty: number): { ok: boolean; error?: string; total?: number; price?: number } {
  const s = getStock(symbol);
  if (!s) return { ok: false, error: `No asset with symbol **${symbol.toUpperCase()}**.` };
  if (!Number.isFinite(qty) || qty <= 0) return { ok: false, error: 'Quantity must be more than zero.' };
  const roundedQty = Math.floor(qty * 10000) / 10000;
  const gross = s.price * roundedQty;
  if (gross < 10) return { ok: false, error: 'The smallest trade is worth 10 🍀. Buy a larger quantity.' };
  const fee = gross * TRADE_FEE;
  const total = Math.round(gross + fee);
  if (u.wallet < total) return { ok: false, error: `That costs **${total.toLocaleString()} 🍀** including the 1% fee. You have **${u.wallet.toLocaleString()} 🍀** in your wallet.` };

  const old = holdingRow(u.user_id, s.symbol);
  if (old) {
    const newShares = old.shares + roundedQty;
    const newAvg = (old.avg_price * old.shares + gross) / newShares;
    run('UPDATE holdings SET shares = ?, avg_price = ? WHERE user_id = ? AND symbol = ?', newShares, newAvg, u.user_id, s.symbol);
  } else {
    run('INSERT INTO holdings (user_id, symbol, shares, avg_price) VALUES (?, ?, ?, ?)', u.user_id, s.symbol, roundedQty, s.price);
  }
  addMoney(u, -total, 'invest_buy', `Bought ${roundedQty} ${s.symbol} @ ${s.price}`);
  incStat(u, 'trades');
  saveUser(u);
  return { ok: true, total, price: s.price };
}

export function sellAsset(u: UserRow, symbol: string, qtyOrAll: number | 'all'): { ok: boolean; error?: string; net?: number; qty?: number; price?: number } {
  const s = getStock(symbol);
  if (!s) return { ok: false, error: `No asset with symbol **${symbol.toUpperCase()}**.` };
  const h = holdingRow(u.user_id, s.symbol);
  if (!h || h.shares <= 0) return { ok: false, error: `You do not own any **${s.symbol}**.` };
  const qty = qtyOrAll === 'all' ? h.shares : Math.min(h.shares, Math.floor(qtyOrAll * 10000) / 10000);
  if (!Number.isFinite(qty) || qty <= 0) return { ok: false, error: 'Quantity must be more than zero.' };
  const gross = s.price * qty;
  const fee = gross * TRADE_FEE;
  const net = Math.round(gross - fee);
  const remaining = h.shares - qty;
  if (remaining <= 0.00005) {
    run('DELETE FROM holdings WHERE user_id = ? AND symbol = ?', u.user_id, s.symbol);
  } else {
    run('UPDATE holdings SET shares = ? WHERE user_id = ? AND symbol = ?', remaining, u.user_id, s.symbol);
  }
  addMoney(u, net, 'invest_sell', `Sold ${qty} ${s.symbol} @ ${s.price}`);
  incStat(u, 'trades');
  saveUser(u);
  return { ok: true, net, qty, price: s.price };
}

export function portfolioRows(userId: string): { symbol: string; name: string; shares: number; avg_price: number; price: number; value: number; pnl: number; pnlPct: number }[] {
  const rows = all<{ symbol: string; name: string; shares: number; avg_price: number; price: number }>(
    `SELECT h.symbol, s.name, h.shares, h.avg_price, s.price FROM holdings h JOIN stocks s ON s.symbol = h.symbol WHERE h.user_id = ? ORDER BY h.shares * s.price DESC`,
    userId,
  );
  return rows.map((r) => {
    const value = r.shares * r.price;
    const cost = r.shares * r.avg_price;
    return { ...r, value, pnl: value - cost, pnlPct: cost > 0 ? ((value - cost) / cost) * 100 : 0 };
  });
}
