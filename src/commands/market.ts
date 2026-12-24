import { get } from '../db.js';
import { STOCK_SEED, SECTOR_ICON, SECTORS } from '../data/stocks.js';
import { effectValue, effectiveLuck, getInventory, incStat, saveUser } from '../lib/state.js';
import { parseAmount, type CommandCtx } from '../lib/command.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { makeBanner } from '../lib/banner.js';
import { C, Tip, clv, embed, err, fmt, info, ok, pct } from '../lib/theme.js';
import { fmtDur, rel } from '../lib/time.js';
import { allStocks, buyAsset, changePct, forecast, getStock, holdingRow, portfolioRows, recentNews, sellAsset, stockHistory, tickMarket, TRADE_FEE } from '../systems/market.js';
import { activeEvents } from '../systems/modifiers.js';

function sparkline(history: number[], width = 18): string {
  if (history.length < 2) return '';
  const data = history.slice(-width);
  const min = Math.min(...data);
  const max = Math.max(...data);
  const chars = '▁▂▃▄▅▆▇█';
  if (max === min) return chars[3]!.repeat(data.length);
  return data.map((v) => chars[Math.round(((v - min) / (max - min)) * (chars.length - 1))]).join('');
}

function priceFmt(price: number): string {
  return price < 10 ? price.toFixed(3) : fmt(price, 2);
}

function parseQty(raw: string | undefined): number | 'all' | null {
  if (!raw) return null;
  const s = raw.toLowerCase().replace(/,/g, '');
  if (s === 'all' || s === 'max') return 'all';
  const m = s.match(/^(\d+(?:\.\d+)?)([km])?$/);
  if (!m) return null;
  let n = Number(m[1]);
  if (m[2] === 'k') n *= 1e3;
  if (m[2] === 'm') n *= 1e6;
  return n;
}

// ---------------------------------------------------------------- market
const market: CommandDef = {
  name: 'market',
  aliases: ['stocks', 'exchange'],
  category: 'Market',
  description: 'Show the whole market: stocks, commodities and crypto with live prices.',
  slash: {},
  async execute(ctx) {
    tickMarket(false);
    const stocks = allStocks();
    const bySector = new Map<string, string[]>();
    for (const s of stocks) {
      const chg = changePct(s);
      const arrow = chg > 0.05 ? '📈' : chg < -0.05 ? '📉' : '➖';
      const line = `${arrow} **${s.symbol}** ${priceFmt(s.price)} 🍀 ${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`;
      if (!bySector.has(s.sector)) bySector.set(s.sector, []);
      bySector.get(s.sector)!.push(line);
    }
    const fields = [...bySector.entries()].map(([sector, lines]) => ({
      name: `${SECTOR_ICON[sector] ?? '📊'} ${sector}`,
      value: lines.join('\n'),
      inline: true,
    }));
    const events = activeEvents().filter((e) => e.row.type === 'market');
    const eventText = events.length ? '\n\n📰 **Market events:** ' + events.map((e) => `${e.row.title} (ends ${rel(e.row.ends_at)})`).join(' • ') : '';
    const last = stocks[0]?.updated_at ?? Date.now();
    const banner = makeBanner('CLOVER EXCHANGE', `${stocks.length} assets • prices update every ${Math.round(30 / 1)} ticks`, 'blue', 'LIVE');
    const e = embed({
      title: '📊 Clover Exchange',
      desc: `Buy and sell with \`invest buy <symbol> <qty>\` and \`invest sell <symbol> <qty|all>\`. Fractional shares are allowed. Trading fee: 1%.${eventText}`,
      color: C.blue,
      fields,
      footer: `Last tick: ${rel(last)} • Lesson: ${Tip.invest}`,
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

// ---------------------------------------------------------------- stock
const stock: CommandDef = {
  name: 'stock',
  aliases: ['quote', 'chart'],
  category: 'Market',
  description: 'Show a detailed quote, chart and forecast for one asset.',
  usage: 'stock <symbol>',
  slash: { options: [opt.str('symbol', 'Ticker symbol, e.g. BYTC or GOLD', true)] },
  async execute(ctx) {
    tickMarket(false);
    const sym = ctx.args[0];
    if (!sym) return ctx.error('Usage: `stock <symbol>` — see `market` for symbols.');
    const s = getStock(sym);
    if (!s) return ctx.error(`No asset with symbol **${sym.toUpperCase()}**. See \`market\`.`);
    const hist = stockHistory(s);
    const chg = changePct(s);
    const seed = STOCK_SEED.find((x) => x.symbol === s.symbol);
    const low = Math.min(...hist);
    const high = Math.max(...hist);
    const h = holdingRow(ctx.u.user_id, s.symbol);
    const fields: { name: string; value: string; inline?: boolean }[] = [
      { name: 'Price', value: `**${priceFmt(s.price)} 🍀**`, inline: true },
      { name: 'Last move', value: `${chg >= 0 ? '📈' : '📉'} ${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`, inline: true },
      { name: 'Today open', value: `${priceFmt(s.open)} 🍀`, inline: true },
      { name: 'Recent range', value: `${priceFmt(low)} – ${priceFmt(high)} 🍀`, inline: true },
      { name: 'Type', value: `${s.kind === 'stock' ? 'Stock' : s.kind === 'commodity' ? 'Commodity' : 'Crypto'} • ${s.sector}`, inline: true },
      { name: 'Volatility', value: `${(s.volatility * 100).toFixed(1)}% per tick`, inline: true },
    ];
    if (h) {
      const value = h.shares * s.price;
      const pnl = value - h.shares * h.avg_price;
      fields.push({ name: 'Your position', value: `${fmt(h.shares, h.shares < 1 ? 4 : 2)} shares • avg ${priceFmt(h.avg_price)}\nValue **${clv(Math.round(value))}** • P&L ${pnl >= 0 ? '🟢 +' : '🔴 -'}${fmt(Math.abs(Math.round(pnl)))}`, inline: false });
    }
    if (effectValue(ctx.u, 'insight') > 0) {
      const f = forecast(s);
      fields.push({ name: '🦉 Insight forecast', value: `${f.direction === 'up' ? '📈' : f.direction === 'down' ? '📉' : '➖'} **${f.label}** (confidence ${f.confidence}%)\n${f.text}`, inline: false });
    } else {
      fields.push({ name: '🦉 Forecast', value: 'Hidden. Use an **Owl\'s Insight** potion (`use insight_potion`) to reveal the forecast.' });
    }
    const e = embed({
      title: `${SECTOR_ICON[s.sector] ?? '📊'} ${s.symbol} — ${s.name}`,
      desc: `${seed?.blurb ?? ''}\n\n\`${sparkline(hist) || 'no chart data yet'}\``,
      color: chg >= 0 ? C.green : C.red,
      fields,
      footer: `Buy: invest buy ${s.symbol} <qty> • Sell: invest sell ${s.symbol} <qty|all>`,
    });
    await ctx.reply({ embeds: [e] });
  },
};

// ---------------------------------------------------------------- invest
const invest: CommandDef = {
  name: 'invest',
  aliases: ['trade'],
  category: 'Market',
  description: 'Buy or sell shares. Fractional shares allowed. 1% fee per trade.',
  usage: 'invest buy <symbol> <qty> | invest sell <symbol> <qty|all>',
  slash: {
    subcommands: [
      { name: 'buy', description: 'Buy shares of an asset', options: [opt.str('symbol', 'Ticker symbol', true), opt.str('quantity', 'Amount of shares (decimals allowed)', true)] },
      { name: 'sell', description: 'Sell shares of an asset', options: [opt.str('symbol', 'Ticker symbol', true), opt.str('quantity', 'Amount of shares, or "all"', true)] },
    ],
  },
  async execute(ctx) {
    tickMarket(false);
    const u = ctx.u;
    let side = (ctx.args[0] ?? '').toLowerCase();
    let symbol: string | undefined;
    let qtyRaw: string | undefined;
    if (side === 'buy' || side === 'b' || side === 'sell' || side === 's') {
      symbol = ctx.args[1];
      qtyRaw = ctx.args[2];
    } else {
      // shorthand: invest <symbol> <qty> means buy
      side = 'buy';
      symbol = ctx.args[0];
      qtyRaw = ctx.args[1];
    }
    if (!symbol || !qtyRaw) return ctx.error('Usage: `invest buy <symbol> <qty>` or `invest sell <symbol> <qty|all>`.');
    const s = getStock(symbol);
    if (!s) return ctx.error(`No asset with symbol **${symbol.toUpperCase()}**. See \`market\`.`);

    if (side === 'buy' || side === 'b') {
      const qty = parseQty(qtyRaw);
      if (qty === null || qty === 'all') return ctx.error('Give a quantity, e.g. `invest buy BYTC 2` or `invest buy GOLD 0.25`.');
      const before = holdingRow(u.user_id, s.symbol);
      const res = buyAsset(u, s.symbol, qty);
      if (!res.ok) return ctx.error(res.error ?? 'Trade failed.');
      const nowH = holdingRow(u.user_id, s.symbol);
      const fee = (res.total ?? 0) - s.price * qty;
      await ctx.reply({
        embeds: [
          embed({
            title: '🟢 Purchase filled',
            desc: `You bought **${fmt(qty, qty < 1 ? 4 : 2)} ${s.symbol}** at **${priceFmt(s.price)} 🍀**.\n\n**Total paid:** ${clv(res.total ?? 0)} (includes 1% fee of ${fmt(Math.round(fee))} 🍀)\n**Position:** ${fmt(nowH?.shares ?? qty, 4)} shares • avg price ${priceFmt(nowH?.avg_price ?? s.price)}\n**Wallet:** ${clv(u.wallet)}${before ? '' : '\n\n*New position opened.*'}`,
            color: C.green,
            footer: Tip.fees,
          }),
        ],
      });
      return;
    }

    // sell
    const qty = parseQty(qtyRaw);
    if (qty === null) return ctx.error('Usage: `invest sell <symbol> <qty|all>`.');
    const before = holdingRow(u.user_id, s.symbol);
    if (!before) return ctx.error(`You do not own any **${s.symbol}**.`);
    const sellQty = qty === 'all' ? before.shares : Math.min(before.shares, qty);
    const costBasis = before.avg_price * sellQty;
    const res = sellAsset(u, s.symbol, qty);
    if (!res.ok) return ctx.error(res.error ?? 'Trade failed.');
    const proceeds = res.net ?? 0;
    const realized = proceeds - costBasis;
    const pctPnl = costBasis > 0 ? (realized / costBasis) * 100 : 0;
    await ctx.reply({
      embeds: [
        embed({
          title: realized >= 0 ? '🔵 Sale filled — profit!' : '🔴 Sale filled — loss',
          desc: `You sold **${fmt(res.qty ?? sellQty, 4)} ${s.symbol}** at **${priceFmt(res.price ?? s.price)} 🍀**.\n\n**Received:** ${clv(proceeds)} (after 1% fee)\n**Cost basis:** ${clv(Math.round(costBasis))}\n**Realized P&L:** ${realized >= 0 ? '🟢 +' : '🔴 -'}${fmt(Math.abs(Math.round(realized)))} 🍀 (${pct(realized >= 0 ? pctPnl : pctPnl)}) \n**Wallet:** ${clv(u.wallet)}`.replace('(' + pct(pctPnl) + ') ', `(${pct(pctPnl)}) `).replace('🟢 +', '🟢 +'),
          color: realized >= 0 ? C.green : C.red,
          footer: realized >= 0 ? 'Profits are not guaranteed. Plan your exits.' : Tip.invest,
        }),
      ],
    });
  },
};

// ---------------------------------------------------------------- portfolio
const portfolio: CommandDef = {
  name: 'portfolio',
  aliases: ['pf', 'holdings'],
  category: 'Market',
  description: 'Show your investments and profit/loss.',
  slash: {},
  async execute(ctx) {
    tickMarket(false);
    const rows = portfolioRows(ctx.u.user_id);
    if (!rows.length) {
      return ctx.reply({ embeds: [info('📈 Portfolio', 'You have no investments yet. Browse `market` and buy with `invest buy <symbol> <qty>`.')] });
    }
    const total = rows.reduce((s, r) => s + r.value, 0);
    const cost = rows.reduce((s, r) => s + r.shares * r.avg_price, 0);
    const pnl = total - cost;
    const fields = rows.map((r) => {
      const arrow = r.pnl >= 0 ? '🟢' : '🔴';
      return {
        name: `${r.symbol} — ${clv(Math.round(r.value))}`,
        value: `${fmt(r.shares, r.shares < 1 ? 4 : 2)} shares @ avg ${priceFmt(r.avg_price)} → now ${priceFmt(r.price)}\n${arrow} P&L ${r.pnl >= 0 ? '+' : '-'}${fmt(Math.abs(Math.round(r.pnl)))} 🍀 (${pct(r.pnlPct)})`,
        inline: true,
      };
    });
    const banner = makeBanner('PORTFOLIO', `${rows.length} position${rows.length > 1 ? 's' : ''} • value ${fmt(Math.round(total))}`, pnl >= 0 ? 'green' : 'red', `${pnl >= 0 ? '+' : '-'}${fmt(Math.abs(Math.round(pnl)))}`);
    const e = embed({
      title: '📈 Your Portfolio',
      desc: `**Total value:** ${clv(Math.round(total))}\n**Total cost:** ${clv(Math.round(cost))}\n**Unrealized P&L:** ${pnl >= 0 ? '🟢 +' : '🔴 -'}${fmt(Math.abs(Math.round(pnl)))} 🍀 (${pct(cost > 0 ? (pnl / cost) * 100 : 0)})`,
      color: pnl >= 0 ? C.green : C.red,
      fields,
      footer: Tip.invest,
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

// ---------------------------------------------------------------- news
const news: CommandDef = {
  name: 'news',
  aliases: ['marketnews'],
  category: 'Market',
  description: 'Show the latest market headlines.',
  slash: {},
  async execute(ctx) {
    tickMarket(false);
    const items = recentNews(8);
    if (!items.length) return ctx.reply({ embeds: [info('📰 Market News', 'No news yet. The market is quiet.')] });
    const lines = items.map((n) => `${n.impact >= 0 ? '📈' : '📉'} **${n.headline}**\n   ${n.sector === 'ALL' ? 'Whole market' : n.sector} • ${n.impact >= 0 ? '+' : ''}${(n.impact * 100).toFixed(1)}% • ${rel(n.created_at)}`);
    await ctx.reply({
      embeds: [embed({ title: '📰 Market News', desc: lines.join('\n'), color: C.blue, footer: 'News moves prices. Read it before you trade.' })],
    });
  },
};

register(market, stock, invest, portfolio, news);
export {};
