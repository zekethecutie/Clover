import { PermissionFlagsBits, type GuildMember, type TextChannel, type NewsChannel } from 'discord.js';
import { get, run, all } from '../db.js';
import { opt } from '../lib/slash.js';
import { parseAmount, resolveUserId, type CommandCtx } from '../lib/command.js';
import { register, type CommandDef } from '../lib/registry.js';
import { saveGuild, getGuild } from '../lib/state.js';
import { C, embed, err, fmt, info, ok } from '../lib/theme.js';
import { DAY, fmtDur, parseDur, rel } from '../lib/time.js';
import { makeBanner } from '../lib/banner.js';

interface WarnRow {
  id: number;
  guild_id: string;
  user_id: string;
  mod_id: string;
  reason: string;
  created_at: number;
}

const MOD_ROLE = 'Moderator';

async function deny(ctx: CommandCtx, perm: bigint, label: string): Promise<boolean> {
  if (!ctx.guild || !ctx.member) {
    await ctx.error('This command only works in a server.');
    return true;
  }
  if (!ctx.hasPerm(perm)) {
    await ctx.error(`You need the **${label}** permission to use this command.`);
    return true;
  }
  return false;
}

async function sendLog(ctx: CommandCtx, e: ReturnType<typeof embed>): Promise<void> {
  if (!ctx.guild) return;
  const g = getGuild(ctx.guild.id);
  if (!g.log_channel) return;
  const ch = await ctx.guild.channels.fetch(g.log_channel).catch(() => null);
  if (ch && ch.isTextBased()) await (ch as TextChannel).send({ embeds: [e] }).catch(() => null);
}

function hierarchyError(ctx: CommandCtx, target: GuildMember): string | null {
  if (target.id === ctx.invoker.id) return 'You cannot do that to yourself.';
  if (target.id === ctx.client.user?.id) return 'You cannot do that to Clover.';
  if (!ctx.guild || !ctx.member) return 'Missing context.';
  if (target.id === ctx.guild.ownerId) return 'You cannot do that to the server owner.';
  if (ctx.invoker.id !== ctx.guild.ownerId && target.roles.highest.position >= ctx.member.roles.highest.position) {
    return 'That member has an equal or higher role than you.';
  }
  return null;
}

async function resolveTarget(ctx: CommandCtx, token?: string): Promise<GuildMember | null> {
  const m = await ctx.resolveMember(token);
  if (!m) await ctx.error('Mention a valid member of this server.');
  return m;
}

// ---------------------------------------------------------------- kick / ban / unban
const kick: CommandDef = {
  name: 'kick',
  category: 'Moderation',
  description: 'Kick a member from the server.',
  usage: 'kick @user [reason]',
  slash: { options: [opt.user('user', 'Member to kick', true), opt.str('reason', 'Reason')] },
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.KickMembers, 'Kick Members')) return;
    const target = await resolveTarget(ctx, ctx.args[0]);
    if (!target) return;
    const bad = hierarchyError(ctx, target);
    if (bad) return ctx.error(bad);
    const reason = ctx.args.slice(1).join(' ') || 'No reason given';
    if (!target.kickable) return ctx.error('I cannot kick that member. My role may be too low.');
    await target.send({ embeds: [embed({ title: `👢 You were kicked from ${ctx.guild!.name}`, desc: `**Reason:** ${reason}`, color: C.red })] }).catch(() => null);
    try {
      await target.kick(reason);
    } catch (e) {
      return ctx.error(`Kick failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    const e = embed({ title: '👢 Member kicked', desc: `**${target.user.tag}** was kicked.\n**Reason:** ${reason}`, color: C.orange, thumbnail: target.user.displayAvatarURL() });
    await ctx.reply({ embeds: [e] });
    await sendLog(ctx, embed({ title: '👢 Kick', desc: `**User:** ${target.user.tag} (\`${target.id}\`)\n**Mod:** ${ctx.invoker.tag}\n**Reason:** ${reason}`, color: C.orange }));
  },
};

const ban: CommandDef = {
  name: 'ban',
  category: 'Moderation',
  description: 'Ban a user from the server.',
  usage: 'ban @user [reason]',
  slash: { options: [opt.user('user', 'User to ban', true), opt.str('reason', 'Reason')] },
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.BanMembers, 'Ban Members')) return;
    const id = resolveUserId(ctx.args[0]);
    if (!id) return ctx.error('Mention a user or give their user ID.');
    const target = await ctx.resolveMember(ctx.args[0]);
    if (target) {
      const bad = hierarchyError(ctx, target);
      if (bad) return ctx.error(bad);
      if (!target.bannable) return ctx.error('I cannot ban that member. My role may be too low.');
    }
    if (id === ctx.invoker.id) return ctx.error('You cannot ban yourself.');
    const reason = ctx.args.slice(1).join(' ') || 'No reason given';
    const user = target?.user ?? (await ctx.client.users.fetch(id).catch(() => null));
    try {
      await ctx.guild!.bans.create(id, { reason });
    } catch (e) {
      return ctx.error(`Ban failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    await user?.send({ embeds: [embed({ title: `🔨 You were banned from ${ctx.guild!.name}`, desc: `**Reason:** ${reason}`, color: C.red })] }).catch(() => null);
    await ctx.reply({ embeds: [embed({ title: '🔨 User banned', desc: `**${user?.tag ?? id}** was banned.\n**Reason:** ${reason}`, color: C.red, thumbnail: user?.displayAvatarURL() })] });
    await sendLog(ctx, embed({ title: '🔨 Ban', desc: `**User:** ${user?.tag ?? 'Unknown'} (\`${id}\`)\n**Mod:** ${ctx.invoker.tag}\n**Reason:** ${reason}`, color: C.red }));
  },
};

const unban: CommandDef = {
  name: 'unban',
  category: 'Moderation',
  description: 'Unban a user by ID.',
  usage: 'unban <user id> [reason]',
  slash: { options: [opt.str('user_id', 'The user ID to unban', true), opt.str('reason', 'Reason')] },
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.BanMembers, 'Ban Members')) return;
    const id = resolveUserId(ctx.args[0]);
    if (!id) return ctx.error('Give the user ID to unban.');
    const reason = ctx.args.slice(1).join(' ') || 'No reason given';
    try {
      const banInfo = await ctx.guild!.bans.fetch(id);
      await ctx.guild!.bans.remove(banInfo.user, reason);
      await ctx.reply({ embeds: [ok('User unbanned', `**${banInfo.user.tag}** is unbanned.\n**Reason:** ${reason}`)] });
      await sendLog(ctx, embed({ title: '🕊️ Unban', desc: `**User:** ${banInfo.user.tag} (\`${id}\`)\n**Mod:** ${ctx.invoker.tag}\n**Reason:** ${reason}`, color: C.green }));
    } catch {
      await ctx.error('That user is not banned (or the ID is wrong).');
    }
  },
};

// ---------------------------------------------------------------- timeout
const timeout: CommandDef = {
  name: 'timeout',
  aliases: ['mute'],
  category: 'Moderation',
  description: 'Timeout a member for a length of time (10m, 2h, 1d, max 28 days).',
  usage: 'timeout @user [duration] [reason]',
  slash: { options: [opt.user('user', 'Member to timeout', true), opt.str('duration', 'Duration like 10m, 2h, 1d (default 10m)'), opt.str('reason', 'Reason')] },
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.ModerateMembers, 'Moderate Members')) return;
    const target = await resolveTarget(ctx, ctx.args[0]);
    if (!target) return;
    const bad = hierarchyError(ctx, target);
    if (bad) return ctx.error(bad);
    let durationMs = 10 * 60_000;
    let reasonStart = 1;
    if (ctx.args[1]) {
      const parsed = parseDur(ctx.args[1]);
      if (parsed !== null) {
        durationMs = parsed;
        reasonStart = 2;
      }
    }
    durationMs = Math.min(Math.max(durationMs, 5000), 28 * DAY);
    const reason = ctx.args.slice(reasonStart).join(' ') || 'No reason given';
    try {
      await target.timeout(durationMs, reason);
    } catch (e) {
      return ctx.error(`Timeout failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    await target.send({ embeds: [embed({ title: `🔇 You were timed out in ${ctx.guild!.name}`, desc: `**Length:** ${fmtDur(durationMs)}\n**Reason:** ${reason}`, color: C.red })] }).catch(() => null);
    await ctx.reply({ embeds: [embed({ title: '🔇 Member timed out', desc: `**${target.user.tag}** is muted for **${fmtDur(durationMs)}**.\n**Reason:** ${reason}`, color: C.orange })] });
    await sendLog(ctx, embed({ title: '🔇 Timeout', desc: `**User:** ${target.user.tag} (\`${target.id}\`)\n**Length:** ${fmtDur(durationMs)}\n**Mod:** ${ctx.invoker.tag}\n**Reason:** ${reason}`, color: C.orange }));
  },
};

// ---------------------------------------------------------------- warnings
const warn: CommandDef = {
  name: 'warn',
  category: 'Moderation',
  description: 'Warn a member and save the warning to their record.',
  usage: 'warn @user <reason>',
  slash: { options: [opt.user('user', 'Member to warn', true), opt.str('reason', 'Reason for the warning', true)] },
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.ManageMessages, 'Manage Messages')) return;
    const target = await resolveTarget(ctx, ctx.args[0]);
    if (!target) return;
    const reason = ctx.args.slice(1).join(' ').trim() || 'No reason given';
    const res = run('INSERT INTO warnings (guild_id, user_id, mod_id, reason, created_at) VALUES (?, ?, ?, ?, ?)', ctx.guild!.id, target.id, ctx.invoker.id, reason, Date.now());
    const count = (get<{ c: number }>('SELECT COUNT(*) as c FROM warnings WHERE guild_id = ? AND user_id = ?', ctx.guild!.id, target.id) as { c: number }).c;
    await target.send({ embeds: [embed({ title: `⚠️ Warning in ${ctx.guild!.name}`, desc: `**Reason:** ${reason}\n**Warning #${res.lastId}** • You now have ${count} warning${count === 1 ? '' : 's'}.`, color: C.gold })] }).catch(() => null);
    await ctx.reply({ embeds: [embed({ title: '⚠️ Warning issued', desc: `**${target.user.tag}** was warned (#${res.lastId}).\n**Reason:** ${reason}\nThey now have **${count}** warning${count === 1 ? '' : 's'}.`, color: C.gold })] });
    await sendLog(ctx, embed({ title: '⚠️ Warning', desc: `**User:** ${target.user.tag} (\`${target.id}\`)\n**Warning ID:** ${res.lastId}\n**Mod:** ${ctx.invoker.tag}\n**Reason:** ${reason}`, color: C.gold }));
  },
};

const warnings: CommandDef = {
  name: 'warnings',
  aliases: ['warns'],
  category: 'Moderation',
  description: 'List the warnings of a member.',
  usage: 'warnings @user',
  slash: { options: [opt.user('user', 'Member to check', true)] },
  async execute(ctx) {
    if (!ctx.guild) return ctx.error('This command only works in a server.');
    const id = resolveUserId(ctx.args[0]);
    if (!id) return ctx.error('Mention a member to check their warnings.');
    const rows = all<WarnRow>('SELECT * FROM warnings WHERE guild_id = ? AND user_id = ? ORDER BY id DESC LIMIT 15', ctx.guild.id, id);
    if (!rows.length) return ctx.reply({ embeds: [info('⚠️ Warnings', `<@${id}> has no warnings. Clean record! ✅`)] });
    const lines = rows.map((w) => `**#${w.id}** • ${rel(w.created_at)} • by <@${w.mod_id}>\n${w.reason.slice(0, 180)}`);
    await ctx.reply({ embeds: [embed({ title: `⚠️ Warnings for ${id}`, desc: lines.join('\n\n'), color: C.gold, footer: 'Remove a warning with: clearwarn <id>' })] });
  },
};

const clearwarn: CommandDef = {
  name: 'clearwarn',
  aliases: ['delwarn', 'unwarn'],
  category: 'Moderation',
  description: 'Remove a warning by its ID.',
  usage: 'clearwarn <warning id>',
  slash: { options: [opt.int('id', 'Warning ID', true)] },
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.ManageMessages, 'Manage Messages')) return;
    const id = Number(ctx.args[0]);
    if (!Number.isInteger(id)) return ctx.error('Usage: `clearwarn <warning id>`. See IDs with `warnings @user`.');
    const r = run('DELETE FROM warnings WHERE id = ? AND guild_id = ?', id, ctx.guild!.id);
    if (!r.changes) return ctx.error(`No warning with ID **${id}** on this server.`);
    await ctx.reply({ embeds: [ok('Warning removed', `Warning **#${id}** was deleted.`)] });
  },
};

// ---------------------------------------------------------------- purge / slowmode / lock
const purge: CommandDef = {
  name: 'purge',
  aliases: ['clear'],
  category: 'Moderation',
  description: 'Delete up to 100 recent messages, optionally from one user.',
  usage: 'purge <count> [@user]',
  slash: { options: [opt.int('count', 'How many messages (1-100)', true, { min_value: 1, max_value: 100 }), opt.user('user', 'Only delete messages from this user')] },
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.ManageMessages, 'Manage Messages')) return;
    const count = parseAmount(ctx.args[0]);
    if (count === null || count === 'all' || count < 1 || count > 100) return ctx.error('Give a number from 1 to 100: `purge 20`.');
    const targetId = resolveUserId(ctx.args[1]);
    const ch = ctx.channel;
    if (!ch || !('bulkDelete' in ch)) return ctx.error('This command only works in a text channel.');
    if (!ctx.guild) return ctx.error('Server only.');
    const me = ctx.guild.members.me;
    if (!me || !('permissionsIn' in ch && ch.permissionsFor(me)?.has(PermissionFlagsBits.ManageMessages))) {
      return ctx.error('I need the **Manage Messages** permission in this channel.');
    }
    const fetched = await ch.messages.fetch({ limit: count });
    let toDelete = [...fetched.values()];
    if (targetId) toDelete = toDelete.filter((m) => m.author.id === targetId);
    toDelete = toDelete.filter((m) => Date.now() - m.createdTimestamp < 14 * DAY);
    if (!toDelete.length) return ctx.error('No messages found to delete.');
    await (ch as TextChannel | NewsChannel).bulkDelete(toDelete, true).catch(() => null);
    const confirm = await ctx.reply({ embeds: [ok('🧹 Messages purged', `Deleted **${toDelete.length}** message${toDelete.length === 1 ? '' : 's'}${targetId ? ` from <@${targetId}>` : ''}.`)] });
    if (ctx.isSlash) {
      setTimeout(() => ctx.edit({ embeds: [info('🧹 Messages purged', `Deleted **${toDelete.length}** message${toDelete.length === 1 ? '' : 's'}.`)] }).catch(() => null), 4000);
    } else if (confirm) {
      setTimeout(() => confirm.delete().catch(() => null), 5000);
    }
  },
};

const slowmode: CommandDef = {
  name: 'slowmode',
  category: 'Moderation',
  description: 'Set channel slowmode in seconds (0 or off disables it).',
  usage: 'slowmode <seconds|off>',
  slash: { options: [opt.str('seconds', 'Seconds (0-21600) or "off"', true)] },
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.ManageChannels, 'Manage Channels')) return;
    const ch = ctx.channel;
    if (!ch || !('setRateLimitPerUser' in ch)) return ctx.error('This command only works in a text channel.');
    const raw = (ctx.args[0] ?? '').toLowerCase();
    const secs = raw === 'off' || raw === '0' ? 0 : Number(raw);
    if (!Number.isInteger(secs) || secs < 0 || secs > 21600) return ctx.error('Give a number of seconds from 0 to 21600, or `off`.');
    await (ch as TextChannel).setRateLimitPerUser(secs, `${ctx.invoker.tag}: slowmode`).catch((e) => ctx.error(String(e)));
    await ctx.reply({ embeds: [ok('🐌 Slowmode updated', secs === 0 ? 'Slowmode is now **off**.' : `Members can send one message every **${secs}s**.`)] });
  },
};

const lock: CommandDef = {
  name: 'lock',
  category: 'Moderation',
  description: 'Lock the current channel so members cannot send messages.',
  slash: {},
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.ManageChannels, 'Manage Channels')) return;
    const ch = ctx.channel;
    if (!ch || !('permissionOverwrites' in ch)) return ctx.error('This command only works in a guild channel.');
    await ch.permissionOverwrites.edit(ctx.guild!.roles.everyone, { SendMessages: false }, { reason: `${ctx.invoker.tag}: lock` }).catch(() => null);
    await ctx.reply({ embeds: [embed({ title: '🔒 Channel locked', desc: 'Members can no longer send messages here. Use `unlock` to reopen.', color: C.orange })] });
  },
};

const unlock: CommandDef = {
  name: 'unlock',
  category: 'Moderation',
  description: 'Unlock the current channel.',
  slash: {},
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.ManageChannels, 'Manage Channels')) return;
    const ch = ctx.channel;
    if (!ch || !('permissionOverwrites' in ch)) return ctx.error('This command only works in a guild channel.');
    await ch.permissionOverwrites.edit(ctx.guild!.roles.everyone, { SendMessages: null }, { reason: `${ctx.invoker.tag}: unlock` }).catch(() => null);
    await ctx.reply({ embeds: [embed({ title: '🔓 Channel unlocked', desc: 'Members can send messages again.', color: C.green })] });
  },
};

// ---------------------------------------------------------------- roles / nick
const addrole: CommandDef = {
  name: 'addrole',
  aliases: ['giverole'],
  category: 'Moderation',
  description: 'Give a role to a member.',
  usage: 'addrole @user @role',
  slash: { options: [opt.user('user', 'Member', true), opt.role('role', 'Role to add', true)] },
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.ManageRoles, 'Manage Roles')) return;
    const target = await resolveTarget(ctx, ctx.args[0]);
    if (!target) return;
    const roleId = ctx.args[1]?.match(/^<@&(\d+)>$/)?.[1] ?? ctx.args[1];
    const role = roleId ? await ctx.guild!.roles.fetch(roleId).catch(() => null) : null;
    if (!role) return ctx.error('Mention a role to add: `addrole @user @role`.');
    const me = ctx.guild!.members.me;
    if (role.position >= (me?.roles.highest.position ?? 0)) return ctx.error('That role is higher than my highest role. Move my role above it first.');
    if (!ctx.member!.permissions.has(PermissionFlagsBits.Administrator) && role.position >= ctx.member!.roles.highest.position) return ctx.error('You cannot give a role that is equal to or higher than your own.');
    if (target.roles.cache.has(role.id)) return ctx.error('That member already has this role.');
    await target.roles.add(role, `${ctx.invoker.tag}: addrole`).catch((e) => ctx.error(String(e)));
    await ctx.reply({ embeds: [ok('Role added', `Gave **${role.name}** to <@${target.id}>.`)] });
  },
};

const removerole: CommandDef = {
  name: 'removerole',
  aliases: ['delrole'],
  category: 'Moderation',
  description: 'Remove a role from a member.',
  usage: 'removerole @user @role',
  slash: { options: [opt.user('user', 'Member', true), opt.role('role', 'Role to remove', true)] },
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.ManageRoles, 'Manage Roles')) return;
    const target = await resolveTarget(ctx, ctx.args[0]);
    if (!target) return;
    const roleId = ctx.args[1]?.match(/^<@&(\d+)>$/)?.[1] ?? ctx.args[1];
    const role = roleId ? await ctx.guild!.roles.fetch(roleId).catch(() => null) : null;
    if (!role) return ctx.error('Mention a role to remove: `removerole @user @role`.');
    const me = ctx.guild!.members.me;
    if (role.position >= (me?.roles.highest.position ?? 0)) return ctx.error('That role is higher than my highest role.');
    if (!target.roles.cache.has(role.id)) return ctx.error('That member does not have this role.');
    await target.roles.remove(role, `${ctx.invoker.tag}: removerole`).catch((e) => ctx.error(String(e)));
    await ctx.reply({ embeds: [ok('Role removed', `Removed **${role.name}** from <@${target.id}>.`)] });
  },
};

const nick: CommandDef = {
  name: 'nick',
  aliases: ['nickname'],
  category: 'Moderation',
  description: 'Change a member\'s nickname (or reset it).',
  usage: 'nick @user <nickname|reset>',
  slash: { options: [opt.user('user', 'Member', true), opt.str('nickname', 'New nickname, or "reset"', true)] },
  async execute(ctx) {
    if (await deny(ctx, PermissionFlagsBits.ManageNicknames, 'Manage Nicknames')) return;
    const target = await resolveTarget(ctx, ctx.args[0]);
    if (!target) return;
    const bad = hierarchyError(ctx, target);
    if (bad) return ctx.error(bad);
    const name = ctx.args.slice(1).join(' ').trim();
    if (!name) return ctx.error('Usage: `nick @user <nickname|reset>`.');
    const value = ['reset', 'clear', 'off'].includes(name.toLowerCase()) ? null : name;
    if (value && value.length > 32) return ctx.error('Nicknames can be at most 32 characters.');
    try {
      await target.setNickname(value, `${ctx.invoker.tag}: nick`);
    } catch (e) {
      return ctx.error(`Could not change nickname: ${e instanceof Error ? e.message : String(e)}`);
    }
    await ctx.reply({ embeds: [ok('Nickname changed', value ? `**${target.user.username}** is now **${value}**.` : `Reset the nickname of **${target.user.username}**.`)] });
  },
};

// ---------------------------------------------------------------- server config
interface AutoModConfig {
  invites: boolean;
  links: boolean;
  spam: boolean;
  badwords: boolean;
  caps: boolean;
  maxMentions: number;
}

function parseAutomod(raw: string): AutoModConfig {
  try {
    return { invites: true, links: false, spam: true, badwords: true, caps: false, maxMentions: 6, ...JSON.parse(raw) };
  } catch {
    return { invites: true, links: false, spam: true, badwords: true, caps: false, maxMentions: 6 };
  }
}

const automod: CommandDef = {
  name: 'automod',
  category: 'Moderation',
  description: 'View or change automatic moderation: invites, links, spam, badwords, caps, mentions.',
  usage: 'automod [invites|links|spam|badwords|caps on/off | mentions <number>]',
  slash: { options: [opt.str('feature', 'invites, links, spam, badwords, caps, mentions'), opt.str('value', 'on, off, or a number')] },
  async execute(ctx) {
    if (!ctx.guild || !ctx.member) return ctx.error('This command only works in a server.');
    const g = getGuild(ctx.guild.id);
    const cfg = parseAutomod(g.automod);
    const feature = (ctx.args[0] ?? '').toLowerCase();
    const value = (ctx.args[1] ?? '').toLowerCase();
    if (!feature) {
      const e = embed({
        title: '🛡️ AutoMod Settings',
        desc: `**invites:** ${cfg.invites ? '✅ on' : '❌ off'} — delete Discord invite links\n**links:** ${cfg.links ? '✅ on' : '❌ off'} — delete all links\n**spam:** ${cfg.spam ? '✅ on' : '❌ off'} — 5+ messages in 4 seconds\n**badwords:** ${cfg.badwords ? '✅ on' : '❌ off'} — delete messages with banned words\n**caps:** ${cfg.caps ? '✅ on' : '❌ off'} — delete ALL CAPS shouting\n**maxMentions:** ${cfg.maxMentions} mentions in one message`,
        color: C.blue,
        footer: 'Change: automod invites off • automod mentions 4',
      });
      await ctx.reply({ embeds: [e] });
      return;
    }
    if (!ctx.hasPerm(PermissionFlagsBits.ManageGuild)) return ctx.error('You need the **Manage Server** permission to change AutoMod settings.');
    if (['invites', 'links', 'spam', 'badwords', 'caps'].includes(feature)) {
      if (value !== 'on' && value !== 'off') return ctx.error(`Use \`automod ${feature} on\` or \`automod ${feature} off\`.`);
      (cfg as unknown as Record<string, boolean>)[feature] = value === 'on';
    } else if (feature === 'mentions') {
      const n = Number(value);
      if (!Number.isInteger(n) || n < 1 || n > 20) return ctx.error('Mention limit must be a number from 1 to 20.');
      cfg.maxMentions = n;
    } else {
      return ctx.error('Unknown AutoMod feature. Use: invites, links, spam, badwords, caps, mentions.');
    }
    g.automod = JSON.stringify(cfg);
    saveGuild(g);
    await ctx.reply({ embeds: [ok('AutoMod updated', `\`${feature}\` is now \`${value}\`.`)] });
  },
};

const welcome: CommandDef = {
  name: 'welcome',
  category: 'Moderation',
  description: 'Set the welcome channel and message. Variables: {user} {server} {count}.',
  usage: 'welcome [#channel message...] | welcome off',
  slash: { options: [opt.channel('channel', 'Channel for welcome messages'), opt.str('message', 'Welcome text, or "off"')] },
  async execute(ctx) {
    if (!ctx.guild || !ctx.member) return ctx.error('This command only works in a server.');
    const g = getGuild(ctx.guild.id);
    const first = ctx.args[0];
    if (!first) {
      await ctx.reply({
        embeds: [
          embed({
            title: '👋 Welcome System',
            desc: g.welcome_channel ? `**Channel:** <#${g.welcome_channel}>\n**Message:** ${g.welcome_text ?? 'Welcome {user} to {server}! You are member #{count}.'}` : 'Welcome messages are **off**.',
            color: C.blue,
            footer: 'Set: welcome #general Welcome {user} to {server}! • Disable: welcome off',
          }),
        ],
      });
      return;
    }
    if (!ctx.hasPerm(PermissionFlagsBits.ManageGuild)) return ctx.error('You need the **Manage Server** permission to change the welcome settings.');
    if (first.toLowerCase() === 'off' || first.toLowerCase() === 'disable') {
      g.welcome_channel = null;
      saveGuild(g);
      await ctx.reply({ embeds: [ok('Welcome disabled', 'Welcome messages are now off.')] });
      return;
    }
    const chId = first.match(/^<#(\d+)>$/)?.[1] ?? first;
    const ch = await ctx.guild.channels.fetch(chId).catch(() => null);
    if (!ch || !ch.isTextBased()) return ctx.error('Mention a valid text channel: `welcome #general Welcome {user}!`');
    const text = ctx.args.slice(1).join(' ').trim() || 'Welcome {user} to **{server}**! You are member **#{count}**.';
    g.welcome_channel = ch.id;
    g.welcome_text = text.slice(0, 500);
    saveGuild(g);
    const preview = text.replace('{user}', `<@${ctx.invoker.id}>`).replace('{server}', ctx.guild.name).replace('{count}', String(ctx.guild.memberCount));
    await ctx.reply({ embeds: [ok('Welcome updated', `Welcome messages will go to <#${ch.id}>.\n**Preview:** ${preview}`)] });
  },
};

const autorole: CommandDef = {
  name: 'autorole',
  category: 'Moderation',
  description: 'Give a role automatically to every new member.',
  usage: 'autorole @role | autorole off',
  slash: { options: [opt.role('role', 'Role to give new members')] },
  async execute(ctx) {
    if (!ctx.guild || !ctx.member) return ctx.error('This command only works in a server.');
    if (!ctx.hasPerm(PermissionFlagsBits.ManageRoles)) return ctx.error('You need the **Manage Roles** permission to use this command.');
    const g = getGuild(ctx.guild.id);
    const first = ctx.args[0];
    if (!first) {
      await ctx.reply({ embeds: [info('🎭 Auto Role', g.autorole ? `New members get <@&${g.autorole}>.` : 'Auto role is **off**. Use `autorole @role`.')] });
      return;
    }
    if (first.toLowerCase() === 'off') {
      g.autorole = null;
      saveGuild(g);
      await ctx.reply({ embeds: [ok('Auto role disabled', 'New members will not get a role automatically.')] });
      return;
    }
    const id = first.match(/^<@&(\d+)>$/)?.[1] ?? first;
    const role = await ctx.guild.roles.fetch(id).catch(() => null);
    if (!role) return ctx.error('Mention a valid role: `autorole @Member`.');
    const me = ctx.guild.members.me;
    if (role.position >= (me?.roles.highest.position ?? 0)) return ctx.error('That role is higher than my highest role. Move my role above it first.');
    g.autorole = role.id;
    saveGuild(g);
    await ctx.reply({ embeds: [ok('Auto role set', `New members will receive **${role.name}**.`)] });
  },
};

async function setChannelSetting(ctx: CommandCtx, field: 'log_channel' | 'event_channel', label: string): Promise<unknown> {
  if (!ctx.guild || !ctx.member) return ctx.error('This command only works in a server.');
  if (!ctx.hasPerm(PermissionFlagsBits.ManageGuild)) return ctx.error('You need the **Manage Server** permission to use this command.');
  const g = getGuild(ctx.guild.id);
  const first = ctx.args[0];
  if (!first) {
    await ctx.reply({ embeds: [info(label, g[field] ? `Currently set to <#${g[field]}>.` : 'Currently **off**.')] });
    return;
  }
  if (first.toLowerCase() === 'off') {
    g[field] = null;
    saveGuild(g);
    await ctx.reply({ embeds: [ok(`${label} disabled`, 'This channel setting is now off.')] });
    return;
  }
  const id = first.match(/^<#(\d+)>$/)?.[1] ?? first;
  const ch = await ctx.guild.channels.fetch(id).catch(() => null);
  if (!ch || !ch.isTextBased()) return ctx.error('Mention a valid text channel.');
  g[field] = ch.id;
  saveGuild(g);
  await ctx.reply({ embeds: [ok(`${label} set`, `Messages will now go to <#${ch.id}>.`)] });
}

const setlogs: CommandDef = {
  name: 'setlogs',
  category: 'Moderation',
  description: 'Set the channel where moderation actions are logged.',
  usage: 'setlogs #channel | setlogs off',
  slash: { options: [opt.channel('channel', 'Log channel')] },
  async execute(ctx) {
    return setChannelSetting(ctx, 'log_channel', '📋 Mod Logs');
  },
};

const setevents: CommandDef = {
  name: 'setevents',
  category: 'Moderation',
  description: 'Set the channel for live event announcements (auctions, drops, news).',
  usage: 'setevents #channel | setevents off',
  slash: { options: [opt.channel('channel', 'Event channel')] },
  async execute(ctx) {
    return setChannelSetting(ctx, 'event_channel', '🌍 Event Announcements');
  },
};

register(kick, ban, unban, timeout, warn, warnings, clearwarn, purge, slowmode, lock, unlock, addrole, removerole, nick, automod, welcome, autorole, setlogs, setevents);
export { makeBanner, MOD_ROLE };
