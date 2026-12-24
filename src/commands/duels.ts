import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { kvGet, kvSet } from '../db.js';
import { resolveUserId, type CommandCtx } from '../lib/command.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { C, clv, embed } from '../lib/theme.js';
import { ce } from '../lib/emojis.js';
import { getUser, incStat, saveUser } from '../lib/state.js';
import { duelQuip, runDuel, settleDuel, stylePoints } from '../systems/games.js';

async function nameOf(ctx: CommandCtx, id: string): Promise<string> {
  const cached = ctx.client.users.cache.get(id);
  if (cached) return (cached.displayName ?? cached.username).slice(0, 18);
  const fetched = await ctx.client.users.fetch(id).catch(() => null);
  return fetched ? (fetched.globalName ?? fetched.username).slice(0, 18) : `Cat ${id.slice(-4)}`;
}

function parseBet(raw: string | undefined, wallet: number): { ok: true; bet: number } | { ok: false; error: string } {
  if (!raw) return { ok: true, bet: 0 };
  const cleaned = raw.replace(/[, _]/g, '').toLowerCase();
  const bet = Number(cleaned);
  if (!Number.isFinite(bet) || bet < 0) return { ok: false, error: 'The bet must be a number, like `duel @Mika 500`.' };
  if (bet === 0) return { ok: true, bet: 0 };
  if (bet < 50) return { ok: false, error: 'The smallest bet is **50** 🍀. Or duel for free with no bet.' };
  if (bet > 25000) return { ok: false, error: 'The biggest bet is **25,000** 🍀. Keep it friendly.' };
  if (bet > wallet) return { ok: false, error: `You only have **${clv(wallet)}** in your wallet.` };
  return { ok: true, bet: Math.floor(bet) };
}

// ---------------------------------------------------------------- duel
const duel: CommandDef = {
  name: 'duel',
  aliases: ['catfight', 'catduel'],
  category: 'Fun',
  description: 'Challenge another player to a friendly low-poly cat duel. They accept, and both cats fight for glory (and an optional bet).',
  usage: 'duel @user [bet]',
  examples: ['duel @Mika', 'duel @Mika 500'],
  slash: {
    options: [
      opt.user('user', 'Who you want to duel', true),
      opt.str('bet', 'Optional friendly bet in clovers (50–25000)', false),
    ],
  },
  async execute(ctx) {
    const targetId = resolveUserId(ctx.args[0]);
    if (!targetId) return ctx.error('Usage: `duel @user [bet]` — challenge someone to a cat duel.');
    if (targetId === ctx.invoker.id) return ctx.error('You cannot duel yourself. (Your cat would win and lose at once.)');
    const betRes = parseBet(ctx.args[1], ctx.u.wallet);
    if (!betRes.ok) return ctx.error(betRes.error);
    const target = getUser(targetId);
    if (betRes.bet > 0 && target.wallet < betRes.bet) {
      return ctx.error(`<@${targetId}> only has **${clv(target.wallet)}**, which is not enough for a **${clv(betRes.bet)}** bet. Try a smaller bet or a free duel.`);
    }
    kvSet(`duel_prop_${targetId}`, JSON.stringify({ from: ctx.invoker.id, bet: betRes.bet, at: Date.now() }));
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`game:accept_duel:${ctx.invoker.id}`).setLabel('Accept duel').setEmoji('⚔️').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`game:decline_duel:${ctx.invoker.id}`).setLabel('Walk away').setStyle(ButtonStyle.Secondary),
    );
    await ctx.reply({
      embeds: [
        embed({
          title: `${ce('swords', '⚔️')} A cat duel challenge!`,
          desc:
            `<@${ctx.invoker.id}> steps into the plaza and points a tiny paw at <@${targetId}>.\n\n` +
            `**Bet:** ${betRes.bet > 0 ? `${clv(betRes.bet)} 🍀 each — winner takes the pot` : 'just honour and bragging rights'}\n` +
            `**Style power:** ${stylePoints(ctx.u)} from your outfit · your level and charm matter too.\n\n` +
            `<@${targetId}>, press **Accept duel** to fight. The low-poly battle poster gets posted right here.`,
          color: C.red,
          footer: 'Duel cards expire after 15 minutes.',
        }),
      ],
      components: [row],
    });
  },
};

// ---------------------------------------------------------------- rizz
const rizz: CommandDef = {
  name: 'rizz',
  aliases: ['rizzbattle', 'rizzoff'],
  category: 'Fun',
  description: 'Start a rizz battle with another player. Charm, luck and style decide who wins the room.',
  usage: 'rizz @user',
  slash: { options: [opt.user('user', 'Who you want to rizz-off against', true)] },
  async execute(ctx) {
    const targetId = resolveUserId(ctx.args[0]);
    if (!targetId) return ctx.error('Usage: `rizz @user` — test your charm against someone else.');
    if (targetId === ctx.invoker.id) return ctx.error('You cannot rizz-battle yourself. You would just flirt with a mirror.');
    const me = ctx.u;
    const them = getUser(targetId);
    const myName = (ctx.invoker.displayName ?? ctx.invoker.username).slice(0, 18);
    const theirName = await nameOf(ctx, targetId);
    const res = await runDuel(
      { u: me, name: myName },
      { u: them, name: theirName },
      {
        title: 'RIZZ BATTLE',
        subtitle: 'who wins the room? charm · luck · style',
        colors: ['#f6b8cf', '#fbe6ef', '#9fd3e0', '#dff1f4'],
      },
    );
    incStat(me, 'rizz_battles', 1);
    incStat(them, 'rizz_battles', 1);
    let text: string;
    if (res.winner === 'tie') {
      text = `A perfect draw! Both <@${ctx.invoker.id}> and <@${targetId}> are equally charming. The room is confused and flattered.`;
    } else if (res.winner === 'left') {
      text = `<@${ctx.invoker.id}> wins the rizz battle **${res.leftScore}–${res.rightScore}**! Your cat ${duelQuip()}, and the room folded immediately. <@${targetId}> owes a rematch.`;
      incStat(me, 'rizz_wins', 1);
      incStat(them, 'rizz_losses', 1);
    } else {
      text = `<@${targetId}> wins the rizz battle **${res.rightScore}–${res.leftScore}**! Their cat ${duelQuip()}, and <@${ctx.invoker.id}> needs a moment. Rematch?`;
      incStat(them, 'rizz_wins', 1);
      incStat(me, 'rizz_losses', 1);
    }
    saveUser(me);
    saveUser(them);
    const file = new AttachmentBuilder(res.image, { name: 'banner.png' });
    await ctx.reply({
      embeds: [
        embed({
          title: '💘 Rizz Battle',
          desc: text,
          color: C.pink,
          banner: file,
          footer: `Style: ${stylePoints(me)} vs ${stylePoints(them)} · run \`look\` to dress for your next battle`,
        }),
      ],
      files: [file],
    });
  },
};

/** Accept a duel challenge (called from the button router). */
export async function acceptDuel(i: any, fromId: string): Promise<void> {
  const raw = kvGet(`duel_prop_${i.user.id}`);
  let prop: { from?: string; bet?: number; at?: number } | null = null;
  try {
    prop = raw ? JSON.parse(raw) : null;
  } catch {
    prop = null;
  }
  if (!prop || prop.from !== fromId || Date.now() - (prop.at ?? 0) > 15 * 60_000) {
    await i.reply({ content: 'That duel challenge has expired. Start a new one with `duel @user`.', ephemeral: true });
    return;
  }
  if (fromId === i.user.id) {
    await i.reply({ content: 'You cannot accept your own duel.', ephemeral: true });
    return;
  }
  const bet = Math.max(0, Math.floor(Number(prop.bet ?? 0)));
  const a = getUser(fromId);
  const b = getUser(i.user.id);
  if (bet > 0 && (a.wallet < bet || b.wallet < bet)) {
    await i.reply({ content: `One of you no longer has the **${clv(bet)}** bet. Run \`duel\` again with a smaller bet.`, ephemeral: true });
    return;
  }
  await i.deferUpdate().catch(() => null);
  const aFetch = await i.client.users.fetch(fromId).catch(() => null);
  const aName = (i.message?.mentions?.users?.get?.(fromId)?.displayName ?? aFetch?.displayName ?? aFetch?.username ?? 'Challenger').slice(0, 18);
  const bName = (i.user.displayName ?? i.user.username ?? 'Defender').slice(0, 18);
  const res = await runDuel({ u: a, name: aName }, { u: b, name: bName });
  const settled = settleDuel(a, b, bet, res.winner);
  const file = new AttachmentBuilder(res.image, { name: 'banner.png' });
  let line: string;
  if (res.winner === 'tie') line = `A draw at **${res.leftScore}–${res.rightScore}**! Both cats sit down and share a snack.`;
  else if (res.winner === 'left') line = `<@${fromId}>'s cat ${duelQuip()} and wins **${res.leftScore}–${res.rightScore}**!`;
  else line = `<@${i.user.id}>'s cat ${duelQuip()} and wins **${res.rightScore}–${res.leftScore}**!`;
  await i.editReply({
    embeds: [
      embed({
        title: '⚔️ Cat Duel — result',
        desc: `${line}\n\n${settled.text}`,
        color: C.green,
        banner: file,
        footer: 'Dress up with `look` · bet with `duel @user <amount>`',
      }),
    ],
    files: [file],
    components: [],
  });
}

export async function declineDuel(i: any, fromId: string): Promise<void> {
  const raw = kvGet(`duel_prop_${i.user.id}`);
  let prop: { from?: string } | null = null;
  try {
    prop = raw ? JSON.parse(raw) : null;
  } catch {
    prop = null;
  }
  if (prop?.from === fromId) kvSet(`duel_prop_${i.user.id}`, '');
  await i.update({
    embeds: [
      embed({
        title: 'Duel declined',
        desc: `<@${i.user.id}> walks away calmly. <@${fromId}>'s cat sheathes its claws. No clovers changed hands.`,
        color: C.slate,
      }),
    ],
    components: [],
  });
}

register(duel, rizz);
