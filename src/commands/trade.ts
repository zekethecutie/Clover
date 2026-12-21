import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { resolveUserId } from '../lib/command.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { C, embed, fmt } from '../lib/theme.js';
import { ce, ceBtn } from '../lib/emojis.js';
import { assetLabel, newOfferId, parseAsset, saveOffer, TRADE_TTL_MS, type TradeOffer } from '../systems/trading.js';

const trade: CommandDef = {
  name: 'trade',
  category: 'Economy',
  description: 'Offer another player a trade: Clovers, items or collectibles for something of theirs.',
  usage: 'trade @user give <amount|item> want <amount|item>',
  examples: ['trade @Mika give 5000 want digicam', 'trade @Mika give gold_bar want 12000', 'trade @Mika give furn_crt_desk x1 want 2000'],
  slash: {
    options: [
      opt.user('user', 'Who to trade with', true),
      opt.str('give', 'What you offer: an amount of clovers, an item or a collectible', true),
      opt.str('want', 'What you want back', true),
    ],
  },
  async execute(ctx) {
    const targetId = resolveUserId(ctx.args[0]);
    if (!targetId) return ctx.error('Usage: `trade @user give <amount|item> want <amount|item>`');
    if (targetId === ctx.invoker.id) return ctx.error('Trading with yourself is just moving things to another pocket.');
    const rest = ctx.args.slice(1);
    let split = rest.findIndex((t) => ['want', 'for', 'swap'].includes(t.toLowerCase()));
    let giveTokens: string[];
    let wantTokens: string[];
    if (split === -1) {
      // Slash form: give <...> want <...>
      if (ctx.isSlash) {
        giveTokens = [rest[0] ?? ''];
        wantTokens = [rest[1] ?? ''];
      } else return ctx.error('Usage: `trade @user give <amount|item> want <amount|item>` — for example `trade @Mika give 2500 want gold_bar`.');
    } else {
      // For slash, arguments are already split into two options; detect them.
      if (ctx.isSlash) {
        giveTokens = [rest[0] ?? ''];
        wantTokens = [rest[1] ?? ''];
      } else {
        giveTokens = rest.slice(0, split);
        wantTokens = rest.slice(split + 1);
      }
    }
    const give = parseAsset(giveTokens);
    if (!give.ok || !give.asset) return ctx.error(give.error ?? 'Invalid offer.');
    const want = parseAsset(wantTokens);
    if (!want.ok || !want.asset) return ctx.error(want.error ?? 'Invalid request.');
    if (give.asset.kind === 'cash' && want.asset.kind === 'cash') return ctx.error('Cash for cash? Just use `pay`.');

    const id = newOfferId();
    const offer: TradeOffer = {
      id,
      from: ctx.invoker.id,
      to: targetId,
      give: give.asset,
      want: want.asset,
      createdAt: Date.now(),
      expiresAt: Date.now() + TRADE_TTL_MS,
      status: 'pending',
    };
    saveOffer(offer);
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`trade:accept:${id}`).setLabel('Accept trade').setEmoji(ceBtn('coin')).setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`trade:decline:${id}`).setLabel('Decline').setStyle(ButtonStyle.Secondary),
    );
    const fromName = ctx.invoker.displayName ?? ctx.invoker.username;
    await ctx.reply({
      embeds: [
        embed({
          title: `${ce('market')} Trade offer`,
          desc: `<@${ctx.invoker.id}> (**${fromName}**) offers:\n\n**Gives:** ${assetLabel(offer.give)}\n**Wants:** ${assetLabel(offer.want)}\n\n<@${targetId}>, press **Accept trade** to swap. Both sides are checked again when you accept. Offer expires <t:${Math.floor(offer.expiresAt / 1000)}:R>.`,
          color: C.teal,
          footer: 'Neither side is locked until the trade is accepted. Items, collectibles and cash all work.',
        }),
      ],
      components: [row],
    });
    void fmt;
  },
};

register(trade);
