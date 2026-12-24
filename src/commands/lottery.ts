import { config } from '../config.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { makeBanner } from '../lib/banner.js';
import { C, clv, embed, fmt } from '../lib/theme.js';
import { rel } from '../lib/time.js';
import { pickLine, NARRATOR } from '../lib/narrator.js';
import { buyTickets, lastLotteryWinner, lotteryInfo, userTickets } from '../systems/lottery.js';
import { parseAmount } from '../lib/command.js';
import { get } from '../db.js';

const lottery: CommandDef = {
  name: 'lottery',
  aliases: ['lotto'],
  category: 'Gambling',
  description: 'Buy lottery tickets for the Clover Valley draw. One winner takes the pool.',
  usage: 'lottery [info | buy <tickets>]',
  slash: {
    subcommands: [
      { name: 'info', description: 'See the jackpot pool, ticket odds and last winner' },
      { name: 'buy', description: 'Buy tickets for the next draw', options: [opt.int('tickets', 'How many tickets to buy', true, { min_value: 1, max_value: 100 })] },
    ],
  },
  async execute(ctx) {
    const info = lotteryInfo();
    const prefix = ctx.guildRow?.prefix ?? 'c?';
    // shorthand: `lottery 5` buys 5 tickets
    let sub = (ctx.args[0] ?? 'info').toLowerCase();
    let amountToken = ctx.args[1];
    if (/^\d+$/.test(sub)) {
      amountToken = sub;
      sub = 'buy';
    }

    if (sub === 'buy' || sub === 'ticket' || sub === 'tickets') {
      const parsed = parseAmount(amountToken ?? '1');
      const count = typeof parsed === 'number' ? parsed : 1;
      const res = buyTickets(ctx.u, count);
      if (!res.ok) return ctx.error(res.error ?? 'Could not buy tickets right now.');
      const fresh = lotteryInfo();
      const mine = res.tickets ?? count;
      const chance = fresh.totalTickets > 0 ? (mine / fresh.totalTickets) * 100 : 0;
      const banner = makeBanner('LOTTERY TICKET', `${count} ticket${count > 1 ? 's' : ''} in the drum`, 'purple', `#${fmt(mine)}`);
      const e = embed({
        title: `🎟️ ${count} ticket${count > 1 ? 's' : ''} bought!`,
        desc: `${pickLine(NARRATOR.lottery)}\n\nYou paid **${clv(res.cost ?? 0)}**. The drum now holds **${fmt(fresh.totalTickets)}** ticket${fresh.totalTickets === 1 ? '' : 's'} and a jackpot of **${clv(fresh.pool)}**.\n\n**Your tickets:** ${fmt(mine)} (${chance.toFixed(1)}% of the drum)\n**Draw:** ${rel(fresh.nextDrawAt)}`,
        color: C.purple,
        fields: [
          { name: 'Ticket price', value: clv(fresh.ticketPrice), inline: true },
          { name: 'House cut', value: `${Math.round(fresh.houseCut * 100)}% of the pool`, inline: true },
          { name: 'Tip', value: 'More tickets = better odds, same as every lottery ever. Play within your budget.', inline: false },
        ],
        footer: 'Tickets are non-refundable once they are in the drum.',
        banner,
      });
      await ctx.reply({ embeds: [e], files: [banner] });
      return;
    }

    const mine = userTickets(ctx.invoker.id);
    const total = info.totalTickets;
    const chance = mine > 0 && total > 0 ? `${((mine / total) * 100).toFixed(1)}%` : '—';
    const last = lastLotteryWinner();
    let lastLine = 'No draw has happened yet. The drum is waiting.';
    if (last) {
      const nameRow = get<{ user_id: string }>('SELECT user_id FROM users WHERE user_id = ?', last.userId);
      lastLine = `${nameRow ? `<@${last.userId}>` : `User ${last.userId.slice(-4)}`} won **${clv(last.amount)}** with ${fmt(last.tickets)} ticket${last.tickets === 1 ? '' : 's'} ${rel(last.at)}`;
    }
    const topHolders = (await import('../db.js')).all<{ user_id: string; tickets: number }>('SELECT user_id, tickets FROM lottery_tickets ORDER BY tickets DESC LIMIT 5');
    const banner = makeBanner('CLOVER LOTTERY', `Jackpot: ${fmt(info.pool)} 🍀`, 'purple', 'DRAW SOON');
    const e = embed({
      title: '🎟️ Clover Valley Lottery',
      desc: `${pickLine(NARRATOR.lottery)}\n\n> **Jackpot pool:** ${clv(info.pool)}\n> **Draw:** ${rel(info.nextDrawAt)}\n> **Tickets sold:** ${fmt(total)}\n\n**How it works:** each ticket costs **${clv(info.ticketPrice)}**. Every purchase grows the pool. At the draw, one ticket is picked at random and its owner wins **85%** of the pool. The other 15% keeps the lights on at the lottery office.`,
      color: C.purple,
      fields: [
        { name: 'Your tickets', value: mine > 0 ? `**${fmt(mine)}** (${chance} chance to win)` : `None yet — buy with \`${prefix}lottery buy 1\``, inline: true },
        { name: 'Last winner', value: lastLine, inline: false },
        { name: 'Biggest stacks', value: topHolders.length ? topHolders.map((h, i) => `**${i + 1}.** <@${h.user_id}> — ${fmt(h.tickets)} ticket${h.tickets === 1 ? '' : 's'}`).join('\n') : 'Nobody has bought a ticket yet. Be brave, or at least be first.', inline: false },
      ],
      footer: `One draw every ${config.lotteryDrawHours}h • Buy with ${prefix}lottery buy <tickets>`,
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

register(lottery);
