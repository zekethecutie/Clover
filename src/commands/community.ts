import { config } from '../config.js';
import { all } from '../db.js';
import { SECRET_CODES, SECRET_TEASERS } from '../data/secrets.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { allCommands } from '../lib/registry.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { makeBanner } from '../lib/banner.js';
import { C, embed, fmt, info } from '../lib/theme.js';
import { pickLine, NARRATOR, FORTUNES, WYR_QUESTIONS, ABOUT_LINES } from '../lib/narrator.js';
import { secretProgress } from '../systems/cheats.js';
import { parsePollOptions, postPoll, pollStats, POLL_MAX_OPTIONS, POLL_MIN_OPTIONS } from '../systems/polls.js';
import { pick } from '../lib/rng.js';
import { fmtDur } from '../lib/time.js';

// ---------------------------------------------------------------- codes
const codes: CommandDef = {
  name: 'codes',
  aliases: ['secrets', 'whispers'],
  category: 'Fun',
  description: 'Track the secret words of Clover Valley and your progress.',
  usage: 'codes',
  slash: {},
  async execute(ctx) {
    const prog = secretProgress(ctx.invoker.id);
    const claimed = prog.filter((p) => p.claimed).length;
    const lines = prog.map((p) => {
      if (p.claimed) {
        return `✅ **${p.def.name}** — unlocked. *${p.def.big ? 'The big one. You know what you did.' : p.def.reveal.split('.')[0] + '.'}*`;
      }
      const dots = `${'●'.repeat(Math.min(p.count, p.def.needed))}${'○'.repeat(Math.max(0, p.def.needed - p.count))}`;
      return `🔒 **${p.def.name}** \`${dots}\` ${p.count}/${p.def.needed}\n   *Hint:* ${p.def.hint}`;
    });
    // split into 2 fields for readability
    const half = Math.ceil(lines.length / 2);
    const banner = makeBanner('SECRET WORDS', `${claimed}/${prog.length} secrets found in the valley`, 'purple', `${claimed}/${prog.length}`);
    const e = embed({
      title: '🤫 Secret Words',
      desc: `${pick(SECRET_TEASERS)}\n\nSay a secret word **3 times** anywhere in chat (any channel, any server) and it unlocks a one-time prize. There are **${SECRET_CODES.length}** secrets, including one very big one.`,
      color: C.purple,
      fields: [
        { name: `Your whispers (${claimed} found)`, value: lines.slice(0, half).join('\n\n'), inline: false },
        ...(lines.length > half ? [{ name: '\u200b', value: lines.slice(half).join('\n\n'), inline: false }] : []),
      ],
      footer: 'Words are not case sensitive. Whole words count, so "cloverluck" counts but "cloverlucky" does not.',
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

// ---------------------------------------------------------------- about
const about: CommandDef = {
  name: 'about',
  aliases: ['info', 'botinfo'],
  category: 'Utility',
  description: 'What Clover is, what it does, and why the narrator keeps talking.',
  usage: 'about',
  slash: {},
  async execute(ctx) {
    const players = all('SELECT user_id FROM users').length;
    const cmds = allCommands().filter((c) => !c.hidden).length;
    const ps = pollStats();
    const banner = makeBanner('CLOVER', 'An economy with a valley, a narrator and a few secrets', 'green', `v${config.version}`);
    const e = embed({
      title: '🍀 About Clover',
      desc: `${pick(ABOUT_LINES)}\n\n> *"${pick(NARRATOR.quest)}"* — the narrator, probably`,
      color: C.green,
      fields: [
        { name: '📦 What is inside', value: `**${cmds} commands** • Jobs • Companies • Stock market • Auctions • Treasure drops • Games • Fishing • Quests • Pets • Lottery • Polls • Moderation • Secret words`, inline: false },
        { name: '🌍 The valley right now', value: `**${fmt(players)}** registered players • **${SECRET_CODES.length}** secret words • **${fmt(ps.totalPolls)}** polls • **${ACHIEVEMENTS.length}** achievements`, inline: true },
        { name: '🧭 Prefix & slash', value: `Prefix \`${ctx.prefix}\` (change with \`setprefix\`) plus slash commands. Try \`${ctx.prefix}help\`.`, inline: true },
        { name: '🖥️ Dashboard', value: `${ctx.guildRow?.prefix ?? 'c?'} — this server's prefix\n${config.publicUrl}`, inline: false },
        { name: '🤫 A rumour', value: pick(SECRET_TEASERS), inline: false },
      ],
      footer: `v${config.version} • Made for people who like spreadsheets and jokes about spreadsheets`,
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

// ---------------------------------------------------------------- fortune
const fortune: CommandDef = {
  name: 'fortune',
  aliases: ['fortunecookie', 'cookie'],
  category: 'Fun',
  description: 'Open a fortune cookie from the valley bakery.',
  usage: 'fortune',
  slash: {},
  async execute(ctx) {
    const line = pick(FORTUNES);
    const lucky = pick(['7', '3', '13', '21', '42', '88', '108', '256']);
    const banner = makeBanner('FORTUNE COOKIE', 'Fresh from the Clover Valley bakery', 'orange', '🥠');
    const e = embed({
      title: '🥠 Your fortune cookie',
      desc: `> *${line}*\n\n**Lucky number:** ${lucky}\n*The cookie was stale. The advice was not.*`,
      color: C.orange,
      footer: 'Crumbs are not refundable.',
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

// ---------------------------------------------------------------- poll
function splitPollArgs(args: string[], slash: boolean): { question: string; options: string[] } {
  if (slash && args.length >= 2 && !args[0]!.includes('|')) {
    return { question: args[0]!.trim(), options: parsePollOptions([args.slice(1).join(' ')]) };
  }
  const parts = args.join(' ').split('|');
  return { question: (parts[0] ?? '').trim(), options: parsePollOptions([parts.slice(1).join('|')]) };
}

const poll: CommandDef = {
  name: 'poll',
  category: 'Fun',
  description: 'Ask the server a question with up to 6 button options.',
  usage: 'poll <question> | <option 1> | <option 2> | ...',
  examples: ['poll Best fry topping? | Gravy | Cheese curds | Just salt'],
  slash: {
    options: [
      opt.str('question', 'The question to ask', true),
      opt.str('options', `Options separated by | (${POLL_MIN_OPTIONS}-${POLL_MAX_OPTIONS})`, true),
    ],
  },
  async execute(ctx) {
    const { question, options } = splitPollArgs(ctx.args, ctx.isSlash);
    if (!question) {
      return ctx.error(`Ask a question, then list the options separated by \`|\`.\nExample: \`${ctx.prefix}poll Best topping? | Pineapple | Pepperoni | Mushrooms\``);
    }
    const res = await postPoll(ctx.channel, question, options);
    if (!res.ok) return ctx.error(res.error ?? 'Could not post the poll.');
    if (ctx.isSlash) {
      await ctx.reply({ embeds: [info('📊 Poll posted', `*${pickLine(NARRATOR.poll)}*`)], ephemeral: true });
    }
  },
};

// ---------------------------------------------------------------- wyr
const wyr: CommandDef = {
  name: 'wyr',
  aliases: ['wouldyourather'],
  category: 'Fun',
  description: 'Would you rather…? A question the whole server can vote on.',
  usage: 'wyr',
  slash: {},
  async execute(ctx) {
    const q = pick(WYR_QUESTIONS);
    const res = await postPoll(ctx.channel, 'Would you rather…', [q.a, q.b]);
    if (!res.ok) return ctx.error(res.error ?? 'Could not post the question.');
    if (ctx.isSlash) {
      await ctx.reply({ embeds: [info('🤔 Question posted', `*${pickLine(NARRATOR.poll)}*`)], ephemeral: true });
    }
  },
};

// ---------------------------------------------------------------- streak (per-player daily reminder)
const uptime: CommandDef = {
  name: 'uptime',
  category: 'Utility',
  description: 'How long Clover has been awake.',
  usage: 'uptime',
  slash: {},
  async execute(ctx) {
    const e = embed({
      title: '⏱️ Clover has been awake for',
      desc: `**${fmtDur(process.uptime() * 1000)}**\n\n*${pickLine(NARRATOR.daily)}*`,
      color: C.blue,
      footer: 'Sleep is optional. The market is not.',
    });
    await ctx.reply({ embeds: [e] });
  },
};

register(codes, about, fortune, poll, wyr, uptime);
