import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { opt } from '../lib/slash.js';
import { parseAmount, type CommandCtx } from '../lib/command.js';
import { register, type CommandDef } from '../lib/registry.js';
import { C, Tip, clv, embed, err, fmt, info } from '../lib/theme.js';
import { fmtDur, rel } from '../lib/time.js';
import { activeAuctions, activeDrop, bidStep, claimDrop, listEvents, placeBid, recordGrace } from '../systems/events.js';

const EVENT_ICON: Record<string, string> = {
  auction: '🔨',
  drop: '🎁',
  festival: '🎉',
  flash_sale: '🛍️',
  market: '📰',
  robbery: '🕵️',
};

const events: CommandDef = {
  name: 'events',
  aliases: ['world', 'live'],
  category: 'Events',
  description: 'Show all live world events: auctions, drops, festivals, sales and market shocks.',
  slash: {},
  async execute(ctx) {
    const now = Date.now();
    const list = listEvents(now);
    const auctions = activeAuctions(now);
    const drop = activeDrop(now);
    const fields: { name: string; value: string }[] = [];
    for (const ev of list.filter((e) => e.type !== 'auction')) {
      fields.push({
        name: `${EVENT_ICON[ev.type] ?? '📣'} ${ev.title} — ends in ${fmtDur(ev.ends_at - now)}`,
        value: `${ev.description.slice(0, 240)}\n*Ends ${rel(ev.ends_at)}*`,
      });
    }
    for (const a of auctions) {
      fields.push({
        name: `🔨 AUCTION: ${a.title} — ends in ${fmtDur(a.end_at - now)}`,
        value: `Current bid **${clv(a.current_bid)}** • ${a.current_bidder ? `top bidder <@${a.current_bidder}>` : 'no player bid yet'}\nNext bid: ${clv(a.current_bid + bidStep(a))} • use \`bid <amount>\` or \`auction\``,
      });
    }
    if (!fields.length) {
      await ctx.reply({
        embeds: [
          info('🌍 World Events', `It is quiet in Clover Valley right now. New events appear every few minutes: auctions, treasure drops, festivals, flash sales and market news.\n\n${drop ? '' : ''}Tip: ask an admin to set an event channel with \`setevents #channel\` to get live announcements.`),
        ],
      });
      return;
    }
    const e = embed({
      title: '🌍 Live World Events',
      desc: 'Events are real time. Act fast — they end on the clock!',
      color: C.purple,
      fields: fields.slice(0, 20),
      footer: `Auction: bid <amount> • Drop: grab • ${Tip.gamble}`,
    });
    await ctx.reply({ embeds: [e] });
  },
};

const auction: CommandDef = {
  name: 'auction',
  aliases: ['auctions'],
  category: 'Events',
  description: 'Show live auctions and place bids.',
  slash: {},
  async execute(ctx) {
    const now = Date.now();
    const list = activeAuctions(now);
    if (!list.length) {
      return ctx.reply({ embeds: [info('🔨 Auctions', 'No live auctions right now. Auctions appear every few minutes and last 6 minutes. Watch `events`!')] });
    }
    const fields = list.map((a) => ({
      name: `🔨 ${a.title} — ends in ${fmtDur(a.end_at - now)}`,
      value: `${a.description}\n**Current bid:** ${clv(a.current_bid)} ${a.current_bidder ? `by <@${a.current_bidder}>` : a.current_bidder === null && a.current_bid > 0 ? '(no bids yet — starting price)' : ''}\n**Min next bid:** ${clv(a.current_bid + bidStep(a))} • Auction #${a.id}\nBid with \`bid <amount> ${a.id}\` or the **Quick Bid** button.`,
    }));
    const components: ActionRowBuilder<any>[] = [];
    for (const a of list.slice(0, 5)) {
      components.push(
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(`auction:quick:${a.id}`).setLabel(`Quick Bid: ${a.title}`.slice(0, 80)).setEmoji('🔨').setStyle(ButtonStyle.Success),
        ),
      );
    }
    await ctx.reply({
      embeds: [embed({ title: '🔨 Live Auctions', desc: 'The highest bidder when the clock hits zero wins. When you are outbid, your bid is refunded to your wallet.', color: C.gold, fields })],
      components,
    });
  },
};

const bid: CommandDef = {
  name: 'bid',
  category: 'Events',
  description: 'Bid on a live auction.',
  usage: 'bid <amount> [auction id]',
  slash: { options: [opt.str('amount', 'Your bid in Clovers', true), opt.int('auction', 'Auction id (optional if only one is live)')] },
  async execute(ctx) {
    const u = ctx.u;
    const amount = parseAmount(ctx.args[0]);
    if (amount === null || amount === 'all') return ctx.error('Usage: `bid <amount> [auction id]`. Check `auction` for live auctions.');
    const list = activeAuctions();
    if (!list.length) return ctx.error('There are no live auctions right now. Watch `events` for the next one.');
    let target = list[0]!;
    const idArg = ctx.args[1];
    if (idArg) {
      const found = list.find((a) => String(a.id) === idArg || a.title.toLowerCase().includes(ctx.args.slice(1).join(' ').toLowerCase()));
      if (!found) return ctx.error(`No live auction with id **${idArg}**. See \`auction\`.`);
      target = found;
    } else if (list.length > 1) {
      return ctx.error(`There are ${list.length} live auctions. Add the auction id: \`bid <amount> <id>\`. Use \`auction\` to see ids.`);
    }
    const res = placeBid(u, target.id, amount);
    if (!res.ok) return ctx.error(res.error ?? 'Bid failed.');
    recordGrace(target.id);
    const a = res.auction!;
    const outbidText = res.outbid ? `\nYou outbid <@${res.outbid}> — their bid was refunded.` : '';
    await ctx.reply({
      embeds: [
        embed({
          title: '🔨 Bid placed!',
          desc: `You bid **${clv(amount)}** on **${a.title}**.${outbidText}\n\n**Top bid:** ${clv(a.current_bid)} (yours)\n**Ends:** ${rel(a.end_at)} (${fmtDur(a.end_at - Date.now())})\n**Wallet:** ${clv(u.wallet)}\n\nIf someone outbids you, your bid is refunded automatically.`,
          color: C.gold,
          footer: 'A mystery bidder may raise the price. Stay alert!',
        }),
      ],
    });
  },
};

const grab: CommandDef = {
  name: 'grab',
  category: 'Events',
  description: 'Grab the active treasure drop. First player wins!',
  slash: {},
  async execute(ctx) {
    const res = claimDrop(ctx.u);
    if (!res.ok) return ctx.reply({ embeds: [embed({ title: '🎁 Nothing to grab', desc: res.text, color: C.gray })], ephemeral: true });
    await ctx.reply({
      embeds: [embed({ title: '🎁 You grabbed it!', desc: `${res.text}\n\nThe drop was claimed by <@${ctx.u.user_id}>.`, color: C.teal })],
    });
  },
};

register(events, auction, bid, grab);
export {};
