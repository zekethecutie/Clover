import { PermissionFlagsBits, type Message, type TextChannel } from 'discord.js';
import { getGuild } from '../lib/state.js';
import { C, embed } from '../lib/theme.js';

interface AutoModConfig {
  invites: boolean;
  links: boolean;
  spam: boolean;
  badwords: boolean;
  caps: boolean;
  maxMentions: number;
}

const BAD_WORDS = ['fuck', 'shit', 'bitch', 'asshole', 'bastard', 'slut', 'whore', 'retard', 'nigger', 'nigga', 'faggot'];
const INVITE_RE = /(discord\.gg|discord\.com\/invite|discordapp\.com\/invite|discord\.me)\/[a-z0-9-]+/i;
const LINK_RE = /https?:\/\/[^\s]+/i;

// In-memory recent message timestamps for spam detection: `${guild}:${user}` -> number[]
const recent = new Map<string, number[]>();

function parseConfig(raw: string): AutoModConfig {
  try {
    return { invites: true, links: false, spam: true, badwords: true, caps: false, maxMentions: 6, ...JSON.parse(raw) };
  } catch {
    return { invites: true, links: false, spam: true, badwords: true, caps: false, maxMentions: 6 };
  }
}

function hasBadWord(content: string): boolean {
  const lower = content.toLowerCase().replace(/[^a-z\s]/g, ' ');
  return BAD_WORDS.some((w) => lower.includes(w));
}

/**
 * Check a guild message against AutoMod. Returns true if the message was actioned (deleted).
 */
export async function checkAutomod(message: Message): Promise<boolean> {
  if (!message.guild || message.author.bot || !message.member) return false;
  if (!message.channel.isTextBased() || !('permissionsFor' in message.channel)) return false;
  if (message.member.permissions.has(PermissionFlagsBits.ManageMessages)) return false;

  const guildRow = getGuild(message.guild.id);
  const cfg = parseConfig(guildRow.automod);
  const content = message.content ?? '';
  const reasons: string[] = [];

  if (cfg.invites && INVITE_RE.test(content)) reasons.push('Discord invite link');
  if (cfg.links && LINK_RE.test(content)) reasons.push('link');
  if (cfg.badwords && hasBadWord(content)) reasons.push('banned word');
  if (cfg.caps && content.length >= 10) {
    const letters = content.replace(/[^a-zA-Z]/g, '');
    if (letters.length >= 8) {
      const upper = letters.replace(/[^A-Z]/g, '').length;
      if (upper / letters.length > 0.7) reasons.push('ALL CAPS shouting');
    }
  }
  if (cfg.maxMentions > 0) {
    const mentions = message.mentions.users.size + message.mentions.roles.size;
    if (mentions > cfg.maxMentions) reasons.push(`too many mentions (${mentions}/${cfg.maxMentions})`);
  }
  if (cfg.spam) {
    const key = `${message.guild.id}:${message.author.id}`;
    const now = Date.now();
    const list = (recent.get(key) ?? []).filter((t) => now - t < 4000);
    list.push(now);
    recent.set(key, list);
    if (list.length >= 5) {
      reasons.push('spam (5 messages in 4 seconds)');
      recent.set(key, []);
    }
    if (recent.size > 5000) recent.clear();
  }

  if (!reasons.length) return false;

  const me = message.guild.members.me;
  if (!me || !message.channel.permissionsFor(me)?.has(PermissionFlagsBits.ManageMessages)) return false;

  try {
    await message.delete();
  } catch {
    return false;
  }

  const notice = await (message.channel as TextChannel)
    .send({
      embeds: [
        embed({
          title: '🛡️ AutoMod',
          desc: `<@${message.author.id}>, your message was removed: **${reasons.join(', ')}**.`,
          color: C.orange,
          footer: 'Server rules apply. Contact a moderator if you think this is a mistake.',
        }),
      ],
    })
    .catch(() => null);
  if (notice) setTimeout(() => notice.delete().catch(() => null), 6000);

  if (guildRow.log_channel) {
    const log = await message.guild.channels.fetch(guildRow.log_channel).catch(() => null);
    if (log && log.isTextBased()) {
      const snippet = content.length > 300 ? `${content.slice(0, 299)}…` : content || '*no text*';
      await (log as TextChannel)
        .send({
          embeds: [
            embed({
              title: '🛡️ AutoMod action',
              desc: `**User:** ${message.author.tag} (\`${message.author.id}\`)\n**Channel:** <#${message.channel.id}>\n**Reason:** ${reasons.join(', ')}\n**Message:** ${snippet}`,
              color: C.orange,
            }),
          ],
        })
        .catch(() => null);
    }
  }
  return true;
}
