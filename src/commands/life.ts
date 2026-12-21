import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } from 'discord.js';
import { kvGet, kvSet } from '../db.js';
import { resolveUserId, type CommandCtx } from '../lib/command.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { C, clv, embed, err, fmt, ok } from '../lib/theme.js';
import { addMoney, getUser, incStat, saveUser } from '../lib/state.js';
import { ce, ceBtn } from '../lib/emojis.js';
import {
  DIVORCE_COST,
  MARRIAGE_COST,
  adoptionBlocker,
  disown,
  divorce,
  familyLines,
  familyOf,
  getSpouse,
  marriageBlocker,
  marry,
} from '../systems/relations.js';

async function nameOf(ctx: CommandCtx, id: string): Promise<string> {
  const cached = ctx.client.users.cache.get(id);
  if (cached) return cached.displayName ?? cached.username;
  const fetched = await ctx.client.users.fetch(id).catch(() => null);
  return fetched ? fetched.displayName ?? fetched.username : `User ${id.slice(-4)}`;
}

const marryCmd: CommandDef = {
  name: 'marry',
  aliases: ['propose'],
  category: 'Fun',
  description: 'Propose to another player. They accept, and the valley throws a tiny wedding.',
  usage: 'marry @user',
  slash: { options: [opt.user('user', 'Who do you want to marry?', true)] },
  async execute(ctx) {
    const targetId = resolveUserId(ctx.args[0]);
    if (!targetId) return ctx.error('Usage: `marry @user` — mention the player you want to marry.');
    const blocker = marriageBlocker(ctx.invoker.id, targetId);
    if (blocker) return ctx.error(blocker);
    if (ctx.u.wallet < MARRIAGE_COST) return ctx.error(`A wedding costs **${clv(MARRIAGE_COST)}** (ring, cake, tiny chairs). You have **${clv(ctx.u.wallet)}**.`);
    kvSet(`marry_prop_${targetId}`, JSON.stringify({ from: ctx.invoker.id, at: Date.now() }));
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`life:accept_marry:${ctx.invoker.id}`).setLabel('Say yes').setEmoji(ceBtn('heart')).setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`life:decline_marry:${ctx.invoker.id}`).setLabel('Not ready').setStyle(ButtonStyle.Secondary),
    );
    const msg = await ctx.reply({
      embeds: [
        embed({
          title: `${ce('heart')} A proposal in Clover Valley`,
          desc: `<@${ctx.invoker.id}> got down on one knee and asked <@${targetId}>:\n\n**“Will you build a strange little life with me?”**\n\n<@${targetId}>, press **Say yes** to accept. The ceremony costs **${clv(MARRIAGE_COST)}** and the ring is refundable if you say no.`,
          color: C.pink,
        }),
      ],
      components: [row],
    });
    void msg;
  },
};

const divorceCmd: CommandDef = {
  name: 'divorce',
  category: 'Fun',
  description: 'End your marriage. Costs a small fee for the paperwork.',
  slash: {},
  async execute(ctx) {
    const spouse = getSpouse(ctx.u.user_id);
    if (!spouse) return ctx.error('You are not married.');
    if (ctx.u.wallet < DIVORCE_COST) return ctx.error(`The paperwork fee is **${clv(DIVORCE_COST)}**. You have **${clv(ctx.u.wallet)}**.`);
    const res = divorce(ctx.u.user_id);
    if (!res.ok) return ctx.error(res.error ?? 'That did not work.');
    addMoney(ctx.u, -DIVORCE_COST, 'divorce', 'Paperwork fee');
    saveUser(ctx.u);
    const partner = await nameOf(ctx, res.ex ?? spouse);
    await ctx.reply({
      embeds: [
        embed({
          title: '💔 Divorce finalised',
          desc: `You and **${partner}** signed the papers. The tiny chairs are flat-packed and returned to the valley. It costs **${clv(DIVORCE_COST)}** to cry in a lawyer's office, apparently.`,
          color: C.slate,
        }),
      ],
    });
  },
};

const adoptCmd: CommandDef = {
  name: 'adopt',
  category: 'Fun',
  description: 'Adopt another player into your family tree as your child.',
  usage: 'adopt @user',
  slash: { options: [opt.user('user', 'Who do you want to adopt?', true)] },
  async execute(ctx) {
    const childId = resolveUserId(ctx.args[0]);
    if (!childId) return ctx.error('Usage: `adopt @user`');
    if (ctx.u.level < 5) return ctx.error('You need to be at least **level 5** and a bit settled before adopting someone. Keep working shifts and level up.');
    const blocker = adoptionBlocker(ctx.invoker.id, childId);
    if (blocker) return ctx.error(blocker);
    const { adopt } = await import('../systems/relations.js');
    adopt(ctx.invoker.id, childId);
    const child = await nameOf(ctx, childId);
    const spouse = getSpouse(ctx.invoker.id);
    await ctx.reply({
      embeds: [
        embed({
          title: '👪 Family grew',
          desc: `**${child}** is now part of <@${ctx.invoker.id}>'s family${spouse ? ` (with <@${spouse}>)` : ''}! The family tree just gained a branch. Check it with \`family\`.`,
          color: C.green,
        }),
      ],
    });
  },
};

const disownCmd: CommandDef = {
  name: 'disown',
  category: 'Fun',
  description: 'Remove someone from your family tree (parent only).',
  usage: 'disown @user',
  slash: { options: [opt.user('user', 'Who to remove from your family', true)] },
  async execute(ctx) {
    const childId = resolveUserId(ctx.args[0]);
    if (!childId) return ctx.error('Usage: `disown @user`');
    if (!disown(ctx.invoker.id, childId)) return ctx.error('That player is not in your family tree as your child.');
    await ctx.reply({ embeds: [ok('Family tree trimmed', `**${await nameOf(ctx, childId)}** is no longer listed as your child.`)] });
  },
};

const familyCmd: CommandDef = {
  name: 'family',
  aliases: ['fam', 'famtree', 'tree'],
  category: 'Fun',
  description: 'Show your family tree: spouse, parents, children and siblings.',
  usage: 'family [@user]',
  slash: { options: [opt.user('user', 'Whose family to view (default you)', false)] },
  async execute(ctx) {
    const targetId = resolveUserId(ctx.args[0]) ?? ctx.invoker.id;
    const tree = familyOf(targetId);
    const ids = new Set<string>([targetId, ...(tree.spouse ? [tree.spouse] : []), ...tree.parents, ...tree.children, ...tree.siblings]);
    for (const c of tree.children) for (const p of familyOf(c).parents) ids.add(p);
    const names = new Map<string, string>();
    for (const id of ids) names.set(id, id === ctx.invoker.id ? 'you' : await nameOf(ctx, id));
    const nameOfId = (id: string) => names.get(id) ?? `User ${id.slice(-4)}`;
    const lines = familyLines(targetId, nameOfId, targetId === ctx.invoker.id ? `${ctx.invoker.displayName ?? ctx.invoker.username} (you)` : nameOfId(targetId));
    const selfName = targetId === ctx.invoker.id ? ctx.invoker.username : nameOfId(targetId);
    const single = !tree.spouse && !tree.parents.length && !tree.children.length;
    // low-poly family portrait: you, spouse and children
    const { renderFamilyPng } = await import('../lib/lowpoly.js');
    const { getEquipped } = await import('../systems/offices.js');
    const { AttachmentBuilder } = await import('discord.js');
    const members: { name: string; role?: string; equipped: ReturnType<typeof getEquipped> }[] = [
      { name: selfName, role: targetId === ctx.invoker.id ? 'you' : 'the family tree', equipped: getEquipped(getUser(targetId)) },
    ];
    if (tree.spouse) {
      members.push({ name: nameOfId(tree.spouse), role: 'spouse', equipped: getEquipped(getUser(tree.spouse)) });
    }
    for (const c of tree.children.slice(0, 3)) {
      members.push({ name: nameOfId(c), role: 'child', equipped: getEquipped(getUser(c)) });
    }
    let file: InstanceType<typeof AttachmentBuilder> | undefined;
    try {
      const png = await renderFamilyPng({ title: `${selfName}'s family portrait`, members });
      file = new AttachmentBuilder(png, { name: 'banner.png' });
    } catch (err) {
      console.warn('[family] portrait failed:', err instanceof Error ? err.message : err);
    }
    const e = embed({
      title: `🌳 ${selfName}'s family tree`,
      desc: `${lines.join('\n')}${single ? '\n\nThe tree is just a seed right now. Try `marry @someone` or `adopt @someone` (level 5+).' : ''}`,
      color: C.pink,
      banner: file,
      footer: 'Marry 5,000 🍀 · Divorce 2,500 🍀 · Adopt needs level 5 · Family is shared across servers',
    });
    await ctx.reply(file ? { embeds: [e], files: [file] } : { embeds: [e] });
  },
};

const hugCmd: CommandDef = {
  name: 'hug',
  aliases: ['pat', 'headpat', 'cuddle'],
  category: 'Fun',
  description: 'Hug or pat another player. Small, free, surprisingly effective.',
  usage: 'hug @user',
  slash: { options: [opt.user('user', 'Who to hug', true)] },
  async execute(ctx) {
    const targetId = resolveUserId(ctx.args[0]);
    if (!targetId) return ctx.error('Usage: `hug @user`');
    if (targetId === ctx.invoker.id) {
      await ctx.reply({ embeds: [embed({ title: '🫂 Self-hug', desc: 'You give yourself a small hug. Honestly? Deserved. Run `daily` and get some water.', color: C.pink })] });
      return;
    }
    const verb = ctx.cmd.name === 'hug' || ctx.cmd.name === 'cuddle' ? 'hug' : 'pat';
    const them = await nameOf(ctx, targetId);
    incStat(ctx.u, 'hugs', 1);
    saveUser(ctx.u);
    await ctx.reply({
      embeds: [
        embed({
          title: verb === 'hug' ? '🫂 A warm hug' : '🐾 Headpats',
          desc: `<@${ctx.invoker.id}> ${verb === 'hug' ? 'gives' : 'pats'} **${them}**${verb === 'hug' ? ' a big soft hug.' : ' gently on the head. Good cat.'} The valley feels a little warmer.`,
          color: C.pink,
          footer: 'No cooldown. No cost. Be nice.',
        }),
      ],
    });
    void getUser;
    void MessageFlags;
  },
};

register(marryCmd, divorceCmd, adoptCmd, disownCmd, familyCmd, hugCmd);
export { marry };
