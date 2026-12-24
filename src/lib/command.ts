import {
  MessageFlags,
  type ActionRowBuilder,
  type AttachmentBuilder,
  type ChatInputCommandInteraction,
  type Client,
  type EmbedBuilder,
  type Guild,
  type GuildMember,
  type Message,
  type PermissionResolvable,
  type TextBasedChannel,
  type User as DiscordUser,
} from 'discord.js';
import { getGuild, getUser, saveUser, touchGuildMember } from './state.js';
import { applyPassive } from './state.js';
import type { GuildRow, UserRow } from '../types.js';
import { err } from './theme.js';
import { maybeSendOnboardPrompt } from '../systems/onboarding.js';
import { getCommand, interactionArgs, type CommandDef } from './registry.js';

export interface ReplyOptions {
  content?: string;
  embeds?: EmbedBuilder[];
  components?: ActionRowBuilder<any>[];
  files?: AttachmentBuilder[];
  ephemeral?: boolean;
}

export class CommandCtx {
  public mainMessage: Message | null = null;
  public replied = false;
  public u: UserRow;
  public guildRow: GuildRow | null;

  constructor(
    public client: Client,
    public cmd: CommandDef,
    public invoker: DiscordUser,
    public member: GuildMember | null,
    public guild: Guild | null,
    public channel: TextBasedChannel | null,
    public args: string[],
    public prefix: string,
    public isSlash: boolean,
    public msg?: Message,
    public interaction?: ChatInputCommandInteraction,
  ) {
    this.u = getUser(invoker.id);
    applyPassive(this.u);
    if (guild) {
      // remember which servers each player is active in (for server leaderboards)
      touchGuildMember(guild.id, invoker.id);
      if (this.u.last_guild_id !== guild.id) {
        this.u.last_guild_id = guild.id;
        saveUser(this.u);
      }
    }
    this.guildRow = guild ? getGuild(guild.id) : null;
  }

  hasPerm(perm: PermissionResolvable): boolean {
    return !!this.member?.permissions.has(perm);
  }

  async reply(opts: ReplyOptions): Promise<Message | null> {
    if (this.replied) return this.send(opts);
    this.replied = true;
    const payload: any = {
      content: opts.content,
      embeds: opts.embeds,
      components: opts.components,
      files: opts.files,
      allowedMentions: { repliedUser: false, parse: ['users'] },
    };
    try {
      if (this.interaction) {
        if (opts.ephemeral) payload.flags = MessageFlags.Ephemeral;
        const m = (await this.interaction.reply({ ...payload, fetchReply: true })) as unknown as Message;
        this.mainMessage = m;
        return m;
      }
      if (this.msg) {
        const m = await this.msg.reply(payload);
        this.mainMessage = m;
        return m;
      }
    } catch (e) {
      console.error('[ctx.reply]', e);
      return null;
    }
    return null;
  }

  async edit(opts: ReplyOptions): Promise<void> {
    const payload: any = {
      content: opts.content ?? null,
      embeds: opts.embeds ?? [],
      components: opts.components ?? [],
      files: opts.files,
    };
    try {
      if (this.interaction) {
        const { files: _f, ...rest } = payload;
        await this.interaction.editReply(rest);
        return;
      }
      if (this.mainMessage) {
        await this.mainMessage.edit(payload);
        return;
      }
    } catch (e) {
      console.error('[ctx.edit]', e);
    }
  }

  /** Send a new message in the same channel, or a slash follow-up. */
  async send(opts: ReplyOptions): Promise<Message | null> {
    const payload: any = {
      content: opts.content,
      embeds: opts.embeds,
      components: opts.components,
      files: opts.files,
      allowedMentions: { repliedUser: false, parse: ['users'] },
    };
    try {
      if (this.interaction) {
        const { ephemeral: _e, ...rest } = payload;
        return (await this.interaction.followUp({ ...rest, fetchReply: true } as any)) as Message;
      }
      if (this.channel && 'send' in this.channel) {
        return (await (this.channel as any).send(payload)) as Message;
      }
    } catch (e) {
      console.error('[ctx.send]', e);
    }
    return null;
  }

  async error(text: string): Promise<Message | null> {
    return this.reply({ embeds: [err(text)], ephemeral: true });
  }

  /** Resolve a user id token from an argument (mention or raw id) into a guild member when possible. */
  async resolveMember(token: string | undefined): Promise<GuildMember | null> {
    const id = resolveUserId(token);
    if (!id || !this.guild) return null;
    return this.guild.members.fetch(id).catch(() => null);
  }
}

export function resolveUserId(token: string | undefined): string | null {
  if (!token) return null;
  const m = token.match(/^<@!?(\d+)>$/);
  if (m) return m[1]!;
  if (/^\d{15,25}$/.test(token)) return token;
  return null;
}

/** Parse a prefix command string. Supports "quoted tokens" (quotes only open at token start). */
export function tokenize(input: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: string | null = null;
  for (const ch of input) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if ((ch === '"' || ch === "'") && cur === '') {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) {
        out.push(cur);
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

const looseNumbers = new Set(['k', 'm', 'b']);

/** Parse "500", "1.5k", "2m", "all", or "half". */
export function parseAmount(raw: string | undefined, max?: number): number | 'all' | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase().replace(/,/g, '').replace(/^🍀/, '').replace(/🍀$/, '');
  if (s === 'all' || s === 'max') return 'all';
  if (s === 'half') return max !== undefined ? Math.floor(max / 2) : null;
  const m = s.match(/^(\d+(?:\.\d+)?)([kmb])?$/);
  if (!m) return null;
  let n = Number(m[1]);
  const suffix = m[2];
  if (suffix && looseNumbers.has(suffix)) {
    n *= suffix === 'k' ? 1e3 : suffix === 'm' ? 1e6 : 1e9;
  }
  return Math.floor(n);
}

export async function runSlash(client: Client, interaction: ChatInputCommandInteraction): Promise<void> {
  const cmd = getCommand(interaction.commandName);
  if (!cmd) {
    await interaction.reply({ embeds: [err('Unknown command.')], flags: MessageFlags.Ephemeral });
    return;
  }
  const args = interactionArgs(interaction, cmd);
  const guild = interaction.guild as Guild | null;
  const ctx = new CommandCtx(
    client,
    cmd,
    interaction.user,
    interaction.member as GuildMember | null,
    guild,
    interaction.channel as any,
    args,
    '/',
    true,
    undefined,
    interaction,
  );
  try {
    await cmd.execute(ctx);
    await maybeSendOnboardPrompt(ctx);
  } catch (e) {
    console.error(`[command /${cmd.name}]`, e);
    const text = e instanceof Error ? e.message : String(e);
    if (!ctx.replied) await ctx.reply({ embeds: [err(`Something went wrong: ${text}`)], ephemeral: true });
    else await ctx.send({ embeds: [err(`Something went wrong: ${text}`)] });
  }
}

export async function runPrefix(client: Client, message: Message): Promise<void> {
  if (message.author.bot || !message.guild) return;
  const guildRow = getGuild(message.guild.id);
  const prefix = guildRow.prefix || 'c?';
  if (!message.content.toLowerCase().startsWith(prefix.toLowerCase())) return;
  const rest = message.content.slice(prefix.length).trim();
  if (!rest) return;
  const tokens = tokenize(rest);
  const name = tokens[0]?.toLowerCase();
  if (!name) return;
  const cmd = getCommand(name);
  if (!cmd) return;
  const ctx = new CommandCtx(
    client,
    cmd,
    message.author,
    message.member,
    message.guild,
    message.channel as any,
    tokens.slice(1),
    prefix,
    false,
    message,
  );
  try {
    await cmd.execute(ctx);
    await maybeSendOnboardPrompt(ctx);
  } catch (e) {
    console.error(`[command ${prefix}${cmd.name}]`, e);
    const text = e instanceof Error ? e.message : String(e);
    if (!ctx.replied) await ctx.reply({ embeds: [err(`Something went wrong: ${text}`)] });
    else await ctx.send({ embeds: [err(`Something went wrong: ${text}`)] });
  }
}
