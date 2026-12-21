import { PermissionFlagsBits, PermissionsBitField, type GuildMember, type TextChannel } from 'discord.js';
import { config } from '../config.js';
import { getStats } from '../lib/state.js';
import { opt } from '../lib/slash.js';
import { resolveUserId } from '../lib/command.js';
import { allCommands, register, getCommand, type CommandDef } from '../lib/registry.js';
import { C, embed, err, fmt, info, ok } from '../lib/theme.js';
import { saveGuild } from '../lib/state.js';
import { rel } from '../lib/time.js';
import { ce } from '../lib/emojis.js';

const CATEGORY_ORDER = ['Economy', 'Work', 'Business', 'Market', 'Gambling', 'Games', 'Events', 'Fun', 'Utility', 'Moderation'];
const CATEGORY_ICON: Record<string, string> = {
  Economy: 'coin',
  Work: 'work',
  Business: 'business',
  Market: 'market',
  Gambling: 'crown',
  Games: 'play',
  Events: 'gift',
  Fun: 'heart',
  Utility: 'bot',
  Moderation: 'shield',
};
function catLabel(cat: string): string {
  const icon = CATEGORY_ICON[cat];
  return icon ? `${ce(icon)} ${cat}` : cat;
}

function helpEmbeds(prefix: string) {
  const cmds = allCommands().filter((c) => !c.hidden);
  const categories = [...new Set([...CATEGORY_ORDER, ...cmds.map((c) => c.category)])];
  const embeds = [];
  let fields: { name: string; value: string; inline?: boolean }[] = [];
  for (const cat of categories) {
    const list = cmds.filter((c) => c.category === cat);
    if (!list.length) continue;
    const lines = list.map((c) => `**${c.name}** — ${c.description}`);
    // split long categories into chunks under 1000 chars
    let chunk = '';
    let part = 0;
    for (const line of lines) {
      if (chunk.length + line.length + 1 > 1000) {
        fields.push({ name: part === 0 ? catLabel(cat) : `${catLabel(cat)} (cont.)`, value: chunk.trim() });
        chunk = '';
        part++;
        if (fields.length >= 22) {
          embeds.push(embed({ title: `${ce('bot', '🤖')} Clover Help`, desc: `Prefix: **${prefix}** • Slash commands also work: type \`/\` and pick a command. Use \`help <command>\` for details. New here? Run \`${prefix}start\` for the tour.`, color: C.green, fields }));
          fields = [];
        }
      }
      chunk += line + '\n';
    }
    if (chunk.trim()) fields.push({ name: part === 0 ? catLabel(cat) : `${catLabel(cat)} (cont.)`, value: chunk.trim() });
  }
  embeds.push(embed({ title: `${ce('bot', '🤖')} Clover Help`, desc: `Prefix: **${prefix}** • Slash commands work too. Use \`help <command>\` for usage and examples. New here? Run \`${prefix}start\`.\n**Field guide:** ${config.publicUrl}`, color: C.green, fields }));
  return embeds;
}

const help: CommandDef = {
  name: 'help',
  aliases: ['h', 'commands'],
  category: 'Utility',
  description: 'List all commands, or show details for one command.',
  usage: 'help [command]',
  slash: { options: [opt.str('command', 'Command name for details')] },
  async execute(ctx) {
    const prefix = ctx.prefix;
    const query = ctx.args[0]?.toLowerCase();
    if (query) {
      const cmd = getCommand(query);
      if (!cmd) return ctx.error(`No command called **${query}**. Use \`help\` to list all commands.`);
      await ctx.reply({
        embeds: [
          embed({
            title: `📖 ${cmd.name}`,
            desc: `${cmd.description}\n\n**Category:** ${cmd.category}\n**Usage:** \`${prefix}${cmd.usage ?? cmd.name}\`\n**Slash:** \`/${cmd.name}\`${cmd.slash?.subcommands?.length ? ' ' + cmd.slash.subcommands.map((s) => s.name).join('|') : ''}${cmd.aliases?.length ? `\n**Aliases:** ${cmd.aliases.map((a) => `\`${a}\``).join(', ')}` : ''}`,
            color: C.green,
          }),
        ],
      });
      return;
    }
    const embeds = helpEmbeds(prefix);
    await ctx.reply({ embeds: embeds.slice(0, 10) });
    for (const extra of embeds.slice(10)) await ctx.send({ embeds: [extra] });
  },
};

const ping: CommandDef = {
  name: 'ping',
  category: 'Utility',
  description: 'Check bot latency and status.',
  slash: {},
  async execute(ctx) {
    const ws = ctx.client.ws.ping;
    const start = Date.now();
    const m = await ctx.reply({ embeds: [info('🏓 Pinging…')] });
    const rtt = Date.now() - start;
    const e = embed({
      title: '🏓 Pong!',
      color: C.green,
      fields: [
        { name: 'Gateway', value: `${ws} ms`, inline: true },
        { name: 'Round trip', value: `${rtt} ms`, inline: true },
        { name: 'Uptime', value: `<t:${Math.floor((Date.now() - (ctx.client.uptime ?? Date.now())) / 1000)}:R>`, inline: true },
      ],
      footer: `Clover v${config.version}`,
    });
    if (ctx.isSlash) await ctx.edit({ embeds: [e] });
    else if (m) await m.edit({ embeds: [e] });
  },
};

const prefixCmd: CommandDef = {
  name: 'prefix',
  category: 'Utility',
  description: 'Show the server prefix and how to change it.',
  slash: {},
  async execute(ctx) {
    const p = ctx.guildRow?.prefix ?? config.defaultPrefix;
    await ctx.reply({
      embeds: [embed({ title: '🔤 Server Prefix', desc: `Current prefix: **\`${p}\`**\nExample: \`${p}balance\`\n\nChange it with \`${p}setprefix <new prefix>\` (needs Manage Server permission).\nSlash commands like \`/balance\` always work.`, color: C.blue })],
    });
  },
};

const setprefix: CommandDef = {
  name: 'setprefix',
  category: 'Utility',
  description: 'Change the server prefix (Manage Server permission).',
  usage: 'setprefix <new prefix>',
  slash: { options: [opt.str('prefix', 'New prefix (1-5 characters)', true)] },
  async execute(ctx) {
    if (!ctx.guild || !ctx.member) return ctx.error('This command only works in a server.');
    if (!ctx.hasPerm(PermissionFlagsBits.ManageGuild)) return ctx.error('You need the **Manage Server** permission to change the prefix.');
    const p = ctx.args.join(' ').trim();
    if (!p || p.length > 5 || /\s/.test(p)) return ctx.error('The prefix must be 1–5 characters and contain no spaces.');
    const g = ctx.guildRow!;
    const old = g.prefix;
    g.prefix = p;
    saveGuild(g);
    await ctx.reply({ embeds: [ok('Prefix updated', `The server prefix changed from **\`${old}\`** to **\`${p}\`**.\nTry \`${p}help\`.`)] });
  },
};

const invite: CommandDef = {
  name: 'invite',
  category: 'Utility',
  description: 'Get the link to add Clover to your server and open the dashboard.',
  slash: {},
  async execute(ctx) {
    const perms = new PermissionsBitField([
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.EmbedLinks,
      PermissionFlagsBits.AttachFiles,
      PermissionFlagsBits.ReadMessageHistory,
      PermissionFlagsBits.AddReactions,
      PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.KickMembers,
      PermissionFlagsBits.BanMembers,
      PermissionFlagsBits.ModerateMembers,
      PermissionFlagsBits.ManageRoles,
      PermissionFlagsBits.ManageNicknames,
    ]).bitfield.toString();
    const url = `https://discord.com/oauth2/authorize?client_id=${config.clientId || 'YOUR_CLIENT_ID'}&permissions=${perms}&scope=bot%20applications.commands`;
    await ctx.reply({
      embeds: [
        embed({
          title: '🔗 Invite Clover',
          desc: `**Add to server:** [Invite link](${url})\n**Dashboard:** ${config.publicUrl}`,
          color: C.green,
          footer: 'Share Clover with other servers!',
        }),
      ],
    });
  },
};

const serverinfo: CommandDef = {
  name: 'serverinfo',
  aliases: ['si', 'guildinfo'],
  category: 'Utility',
  description: 'Show information about this server.',
  slash: {},
  async execute(ctx) {
    if (!ctx.guild) return ctx.error('This command only works in a server.');
    const g = await ctx.guild.fetch();
    const owner = await g.fetchOwner().catch(() => null);
    const channels = g.channels.cache;
    const e = embed({
      title: `🏰 ${g.name}`,
      color: C.blue,
      thumbnail: g.iconURL({ size: 256 }) ?? undefined,
      fields: [
        { name: 'Owner', value: owner ? `<@${owner.id}>` : 'Unknown', inline: true },
        { name: 'Members', value: `${fmt(g.memberCount)}`, inline: true },
        { name: 'Created', value: rel(g.createdTimestamp), inline: true },
        { name: 'Channels', value: `${channels.filter((c) => c.isTextBased()).size} text • ${channels.filter((c) => c.isVoiceBased()).size} voice`, inline: true },
        { name: 'Roles', value: `${g.roles.cache.size}`, inline: true },
        { name: 'Boost level', value: `${g.premiumTier} (${g.premiumSubscriptionCount ?? 0} boosts)`, inline: true },
        { name: 'Server ID', value: g.id },
      ],
    });
    await ctx.reply({ embeds: [e] });
  },
};

const userinfo: CommandDef = {
  name: 'userinfo',
  aliases: ['ui', 'whois'],
  category: 'Utility',
  description: 'Show information about a player.',
  usage: 'userinfo [@user]',
  slash: { options: [opt.user('user', 'Whose info to show')] },
  async execute(ctx) {
    const id = resolveUserId(ctx.args[0]) ?? ctx.invoker.id;
    const user = await ctx.client.users.fetch(id).catch(() => null);
    if (!user) return ctx.error('Could not find that user.');
    const member: GuildMember | null = ctx.guild ? await ctx.guild.members.fetch(id).catch(() => null) : null;
    const fields: { name: string; value: string; inline?: boolean }[] = [
      { name: 'Username', value: user.username, inline: true },
      { name: 'User ID', value: user.id, inline: true },
      { name: 'Account created', value: rel(user.createdTimestamp), inline: true },
    ];
    if (member) {
      fields.push({ name: 'Joined server', value: rel(member.joinedTimestamp ?? Date.now()), inline: true });
      fields.push({ name: 'Top role', value: member.roles.highest ? `<@&${member.roles.highest.id}>` : 'None', inline: true });
      fields.push({ name: 'Roles', value: `${Math.max(0, member.roles.cache.size - 1)}`, inline: true });
    }
    const dbUser = ctx.client ? await import('../lib/state.js').then((m) => m.getUser(id)) : null;
    if (dbUser && getStats(dbUser)) {
      const s = getStats(dbUser);
      fields.push({ name: 'Clover level', value: `${dbUser.level} • net worth ${fmt(dbUser.wallet + dbUser.bank)} 🍀`, inline: false });
      if (dbUser.title) fields.push({ name: 'Title', value: dbUser.title, inline: true });
      if (s.work_shifts) fields.push({ name: 'Shifts worked', value: fmt(s.work_shifts), inline: true });
    }
    await ctx.reply({ embeds: [embed({ title: `👤 ${user.username}`, color: C.purple, thumbnail: user.displayAvatarURL({ size: 256 }), fields })] });
  },
};

register(help, ping, prefixCmd, setprefix, invite, serverinfo, userinfo);
export { TextChannel, err };
