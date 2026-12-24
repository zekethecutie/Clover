import { ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { config } from '../config.js';
import { NARRATOR, pickLine } from '../lib/narrator.js';
import { opt } from '../lib/slash.js';
import { parseAmount, type CommandCtx } from '../lib/command.js';
import { register, type CommandDef } from '../lib/registry.js';
import { C, Tip, clv, embed, err, fmt, info } from '../lib/theme.js';
import { fmtDur, rel } from '../lib/time.js';
import { activeAuctions, activeDrop, bidStep, claimDrop, listEvents, placeBid, recordGrace } from '../systems/events.js';
import { activeHeist, HEIST_MAX_STAKE, HEIST_MIN_STAKE, joinHeist, spawnRain, startHeist } from '../systems/drops.js';

const EVENT_ICON: Record<string, string> = {
  auction: '🔨',
  drop: '🎁',
  festival: '🎉',
  flash_sale: '🛍️',
  market: '📰',
  robbery: '🕵️',
  heist: '🕶️',
};

const events: CommandDef = {
  name: 'events',
  aliases: ['world', 'live'],
  category: 'Events',
  description: 'Show all live world events: auctions, drops, heists, rain, festivals, sales and market shocks.',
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
      footer: `Auction: bid <amount> • Drop: grab • Heist: heist join • ${Tip.gamble}`,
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
  description: 'Grab the drop in this channel. First player wins!',
  usage: 'grab',
  slash: {},
  async execute(ctx) {
    const res = claimDrop(ctx.u, { channelId: ctx.channel?.id ?? null, guildId: ctx.guild?.id ?? null });
    if (!res.ok) {
      return ctx.reply({ embeds: [embed({ title: res.title, desc: res.text, color: res.color })], ephemeral: true });
    }
    await ctx.reply({ embeds: [embed({ title: res.title, desc: res.text, color: res.color })] });
  },
};

const rain: CommandDef = {
  name: 'rain',
  category: 'Events',
  description: 'Make it rain in this channel: drop grab parcels for your server (Manage Server).',
  usage: 'rain [count]',
  slash: { options: [opt.int('count', 'How many parcels (1-10, default 5)')] },
  async execute(ctx) {
    if (!ctx.hasPerm(PermissionFlagsBits.ManageGuild)) return ctx.error('You need the **Manage Server** permission to use `rain`.');
    if (!ctx.guild || !ctx.channel) return ctx.error('Use `rain` inside a server text channel.');
    const parsed = parseAmount(ctx.args[0]);
    const count = typeof parsed === 'number' && parsed > 0 ? Math.max(1, Math.min(10, Math.round(parsed))) : 5;
    const prefix = ctx.guildRow?.prefix || config.defaultPrefix;
    const posted = await spawnRain({ guildId: ctx.guild.id, channelId: ctx.channel.id, prefix, count });
    if (!posted) return ctx.error('I could not post the rain here. Check that I can send messages in this channel.');
    await ctx.reply({
      embeds: [
        embed({
          title: '☔ Clover rain!',
          desc: `*${pickLine(NARRATOR.drop)}*\n\n**${posted} cash parcels** are falling in this channel. Each player can grab **one**. Quick, use \`${prefix}grab\`!`,
          color: C.blue,
        }),
      ],
    });
  },
};

const heist: CommandDef = {
  name: 'heist',
  aliases: ['bankjob'],
  category: 'Events',
  description: 'Start or join a crew heist on the Clover Bank vault.',
  usage: 'heist [start [stake] | join | info]',
  slash: {
    subcommands: [
      { name: 'info', description: 'Show the open heist' },
      { name: 'start', description: 'Start a heist with your stake', options: [opt.int('stake', 'Stake per player (250-20000), default 500')] },
      { name: 'join', description: 'Join the open heist' },
    ],
  },
  async execute(ctx) {
    if (!ctx.guild || !ctx.channel) return ctx.error('Use `heist` inside a server text channel.');
    const prefix = ctx.guildRow?.prefix || config.defaultPrefix;
    const sub = (ctx.args[0] ?? 'info').toLowerCase();
    const guildId = ctx.guild.id;
    const channelId = ctx.channel.id;
    if (['start', 'create', 'host', 'new'].includes(sub)) {
      const stakeArg = parseAmount(ctx.args[1]);
      const stake = typeof stakeArg === 'number' && stakeArg > 0 ? stakeArg : 500;
      if (stake < HEIST_MIN_STAKE || stake > HEIST_MAX_STAKE) {
        return ctx.error(`The stake must be between **${fmt(HEIST_MIN_STAKE)}** and **${fmt(HEIST_MAX_STAKE)}** 🍀.`);
      }
      const res = await startHeist(ctx.u, guildId, channelId, stake);
      if (!res.ok) return ctx.error(res.error ?? 'Could not start the heist.');
      await ctx.reply({
        embeds: [
          embed({
            title: '🕶️ Heist started!',
            desc: `You put in **${clv(stake)}** and posted the plan in this channel.\nThe crew needs at least **2** players. Others can join with \`${prefix}heist join\` or the button on the announcement.\n\n**Your wallet:** ${clv(ctx.u.wallet)}`,
            color: C.gold,
            footer: 'If the job works, the crew splits the loot. If it fails, stakes stay in the bank.',
          }),
        ],
      });
      return;
    }
    if (['join', 'in'].includes(sub)) {
      const res = await joinHeist(ctx.u, guildId);
      if (!res.ok) return ctx.error(res.error ?? 'Could not join the heist.');
      await ctx.reply({ embeds: [embed({ title: '🕶️ You are in!', desc: res.text ?? '', color: C.gold })] });
      return;
    }
    const h = activeHeist(guildId);
    if (!h) {
      return ctx.reply({
        embeds: [
          info(
            '🕶️ Clover Bank Heist',
            `No heist is open right now.\n\nStart one with \`${prefix}heist start [stake]\` (default 500 🍀). Every crew member pays the stake. If the job works, the crew splits the loot and gets their stake back. If it fails, stakes stay in the bank.\n\n**Odds:** 42% with 2 crew, +11% per extra member (max 88%).\n**Time to join:** 90 seconds.`,
          ),
        ],
      });
    }
    const d = h.data;
    const crew = d.players.map((p, i) => `${i + 1}. <@${p.id}> — ${clv(p.stake)}`).join('\n') || '*No crew yet*';
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`heist:join:${h.id}`).setLabel('Join the Heist').setEmoji('🕶️').setStyle(ButtonStyle.Primary),
    );
    await ctx.reply({
      embeds: [
        embed({
          title: '🕶️ Clover Bank Heist',
          desc: `**Crew (${d.players.length}):**\n${crew}\n\n**Stake:** ${clv(d.stake)} • **Pot:** ${clv(d.pot)}\n**Ends:** <t:${Math.floor(h.endsAt / 1000)}:R>\n\nJoin with \`${prefix}heist join\` or the button below.`,
          color: C.gold,
        }),
      ],
      components: [row],
    });
  },
};

register(events, auction, bid, grab, rain, heist);
export {};
