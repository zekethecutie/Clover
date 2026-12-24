import { parseAmount, type CommandCtx } from '../lib/command.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { C, embed, err, fmt, ok, pct, clv } from '../lib/theme.js';
import { saveUser } from '../lib/state.js';
import { CATEGORY_LABEL, COLLECTIBLES, TREND_LABEL, findCollectible } from '../data/collectibles.js';
import {
  allQuotes,
  collectibleQuote,
  collectibleSeries,
  collectibleValue,
  collectionValueOf,
  sparkline,
} from '../systems/collectValue.js';
import {
  COLLECTIBLE_FEE,
  buyCollectible,
  getHoldings,
  holdingStats,
  sellCollectible,
} from '../systems/collectibles.js';
import { reactAlias } from '../lib/emojis.js';

function parseItemQty(args: string[]): { def: ReturnType<typeof findCollectible>; qty: number } {
  const raw = [...args];
  let qty = 1;
  if (raw.length >= 2) {
    const last = raw[raw.length - 1]!;
    const n = parseAmount(last);
    if (typeof n === 'number' && n > 0) {
      qty = n;
      raw.pop();
    }
  }
  const query = raw.join(' ').trim() || (raw[0] ?? '');
  return { def: findCollectible(query) ?? findCollectible(query.replace(/\s+/g, '_')), qty };
}

function fmtMoney(n: number): string {
  return `${fmt(Math.round(n))} 🍀`;
}

async function collectView(ctx: CommandCtx): Promise<void> {
  const now = Date.now();
  const holdings = getHoldings(ctx.u.user_id);
  const totalValue = collectionValueOf(ctx.u.user_id, now);
  const fields: { name: string; value: string; inline?: boolean }[] = [];

  if (holdings.length) {
    const lines = holdings.slice(0, 12).map((row) => {
      const st = holdingStats(row, now);
      const q = collectibleQuote(row.item_key, now);
      if (!st.def || !q) return '';
      const ch = q.pct >= 0 ? `📈 +${(q.pct * 100).toFixed(1)}%` : `📉 ${(q.pct * 100).toFixed(1)}%`;
      const pnl = st.pnl !== 0 ? ` · P&L ${st.pnl >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(st.pnl)))} 🍀` : '';
      return `${st.def.icon} **${st.def.name}** x${row.qty} — ${fmtMoney(st.value)}\n   ${ch} today${pnl} · \`${sparkline(collectibleSeries(row.item_key, now, 10))}\``;
    });
    fields.push({ name: `💼 Your collection — ${fmtMoney(totalValue)}`, value: lines.filter(Boolean).join('\n') });
  } else {
    fields.push({
      name: '💼 Your collection',
      value: 'Empty for now. Collectibles are real things with moving prices — cameras, plush cats, chips, vinyl, gold. Buy one with `collect buy digicam` and watch its value change every day.',
    });
  }

  // Watchlist: biggest 24h movers first
  const quotes = allQuotes(now).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
  const watch = quotes.slice(0, 8).map((q) => {
    const arrow = q.pct >= 0.0005 ? '▲' : q.pct <= -0.0005 ? '▼' : '■';
    const sign = q.pct >= 0 ? '+' : '';
    return `${q.def.icon} **${q.def.name}** — ${fmtMoney(q.value)}  ${arrow} ${sign}${(q.pct * 100).toFixed(1)}%  ${TREND_LABEL[q.def.trend]}`;
  });
  fields.push({ name: `📊 Market watch — ${COLLECTIBLES.length} collectibles`, value: watch.join('\n') });

  const e = embed({
    title: '🗃️ Clover Collectibles Exchange',
    desc: `Things you can hold — and prices that move. Values rise and fall every day on their own trend curve, and the market takes a **${Math.round(COLLECTIBLE_FEE * 100)}% fee** on buys and sells. Gold bullion follows the live **GOLD** price.\n\nBuy: \`collect buy <item> [qty]\` · Sell: \`collect sell <item> [qty]\` · Details: \`collect info <item>\``,
    color: C.gold,
    fields,
    footer: 'Collectibles count toward your net worth, can be auctioned live, and can be traded with other players using `trade`.',
  });
  await ctx.reply({ embeds: [e] });
}

const collect: CommandDef = {
  name: 'collect',
  aliases: ['collection', 'collectibles', 'col'],
  category: 'Economy',
  description: 'Browse, buy and sell collectibles with live values that rise and fall over time.',
  usage: 'collect | collect buy <item> [qty] | collect sell <item> [qty] | collect info <item>',
  examples: ['collect', 'collect buy digicam', 'collect sell gold_bullion 1', 'collect info toro_plush'],
  slash: {
    subcommands: [
      { name: 'watch', description: 'Show your collection and the collectibles market' },
      { name: 'buy', description: 'Buy a collectible at the live market value (+2% fee)', options: [opt.str('item', 'Collectible name or key', true), opt.str('quantity', 'How many (default 1)')] },
      { name: 'sell', description: 'Sell a collectible at the live market value (−2% fee)', options: [opt.str('item', 'Collectible name or key', true), opt.str('quantity', 'How many (default 1)')] },
      { name: 'info', description: 'Inspect one collectible: trend, value, 14-day chart', options: [opt.str('item', 'Collectible name or key', true)] },
    ],
  },
  async execute(ctx) {
    const u = ctx.u;
    const sub = (ctx.args[0] ?? '').toLowerCase();
    const rest = ctx.args.slice(1);

    if (['buy', 'sell'].includes(sub)) {
      const { def, qty } = parseItemQty(rest);
      if (!def) return ctx.error('No such collectible. Run `collect` to see the watchlist.');
      const res = sub === 'buy' ? buyCollectible(u, def.key, qty) : sellCollectible(u, def.key, qty);
      if (!res.ok) return ctx.error(res.error ?? 'That trade did not work.');
      saveUser(u);
      const quote = collectibleQuote(def.key)!;
      const title = sub === 'buy' ? `Bought ${def.icon} ${def.name}` : `Sold ${def.icon} ${def.name}`;
      const e = embed({
        title,
        desc: `${res.text}\n\n**Market price:** ${fmtMoney(quote.value)}  ·  **24h:** ${pct(quote.pct * 100)}  ·  ${TREND_LABEL[def.trend]}\n👛 Wallet: ${clv(u.wallet)}`,
        color: sub === 'buy' ? C.green : C.gold,
        footer: 'Tip: values move every day. Check `collect info` before a big buy.',
      });
      const msg = await ctx.reply({ embeds: [e] });
      void reactAlias(msg as any, sub === 'buy' ? 'coin' : 'market');
      return;
    }

    if (sub === 'info') {
      const { def } = parseItemQty(rest);
      if (!def) return ctx.error('No such collectible. Try `collect info toro_plush` or see `collect`.');
      const now = Date.now();
      const q = collectibleQuote(def.key, now)!;
      const series = collectibleSeries(def.key, now, 14);
      const held = getHoldings(u.user_id).find((h) => h.item_key === def.key);
      const trendNote =
        def.trend === 'up'
          ? 'This one tends to appreciate over time, with small daily wiggles.'
          : def.trend === 'down'
            ? 'This one loses value over time. Own it because you like it, not as a savings account.'
            : def.trend === 'wave'
              ? 'This one swings in slow cycles. Buying near the bottom of the wave is the whole game.'
              : def.trend === 'hype'
                ? 'Hype moves fast in both directions. Prices can double and cool off just as quickly.'
                : 'Slow, steady, boring in a good way.';
      const e = embed({
        title: `${def.icon} ${def.name}`,
        desc: `${def.desc}\n\n*${def.lore}*`,
        color: def.rarity === 'legendary' ? C.gold : def.rarity === 'epic' ? C.purple : C.blue,
        fields: [
          { name: 'Market value', value: `**${fmtMoney(q.value)}**\n24h: ${q.change >= 0 ? '+' : '−'}${fmt(Math.abs(q.change))} 🍀 (${pct(q.pct * 100)})`, inline: true },
          { name: 'Trend', value: `${TREND_LABEL[def.trend]}\n${CATEGORY_LABEL[def.category]} · ${def.rarity}`, inline: true },
          { name: '14-day chart', value: `\`${sparkline(series)}\`\n${fmtMoney(series[0]!)} → ${fmtMoney(series[series.length - 1]!)}`, inline: false },
          { name: 'What moves it', value: `${trendNote}${def.track ? ` It tracks the live **${def.track}** commodity price on the stock market.` : ''}`, inline: false },
          { name: 'You own', value: held ? `**x${held.qty}** — worth ${fmtMoney(held.qty * q.value)}` : 'None yet', inline: true },
          { name: 'Fees', value: `Buy: +${Math.round(COLLECTIBLE_FEE * 100)}% · Sell: −${Math.round(COLLECTIBLE_FEE * 100)}%`, inline: true },
        ],
        footer: `Buy: collect buy ${def.key} 1 · Sell: collect sell ${def.key} 1`,
      });
      await ctx.reply({ embeds: [e] });
      return;
    }

    if (sub === 'watch' || !sub) {
      await collectView(ctx);
      return;
    }

    // Shortcut: `collect <item>` opens info
    const { def } = parseItemQty(ctx.args);
    if (def) {
      const now = Date.now();
      const q = collectibleQuote(def.key, now)!;
      if (q) {
        const e = embed({
          title: `${def.icon} ${def.name} — ${fmtMoney(q.value)}`,
          desc: `${def.desc}\n${TREND_LABEL[def.trend]} · 24h ${pct(q.pct * 100)}\n\`${sparkline(collectibleSeries(def.key, now, 14))}\``,
          color: C.blue,
          footer: `collect info ${def.key} · collect buy ${def.key} 1`,
        });
        await ctx.reply({ embeds: [e] });
        return;
      }
    }
    return ctx.error('Usage: `collect`, `collect buy <item> [qty]`, `collect sell <item> [qty]`, `collect info <item>`.');
  },
};

register(collect);
export { collectibleValue };
