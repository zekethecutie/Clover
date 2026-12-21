import { EIGHTBALL, JOKES, ROASTS, COMPLIMENTS, CHOICES_FALLBACK } from '../data/fun.js';
import { opt } from '../lib/slash.js';
import { resolveUserId } from '../lib/command.js';
import { register, type CommandDef } from '../lib/registry.js';
import { C, embed, err } from '../lib/theme.js';
import { pick, rnd } from '../lib/rng.js';

const eightball: CommandDef = {
  name: '8ball',
  aliases: ['eightball', 'ask'],
  category: 'Fun',
  description: 'Ask the magic 8-ball a yes/no question.',
  usage: '8ball <question>',
  slash: { options: [opt.str('question', 'Your question', true)] },
  async execute(ctx) {
    const q = ctx.args.join(' ').trim();
    if (!q) return ctx.error('Ask a question: `8ball Will I get rich?`');
    const a = pick(EIGHTBALL);
    const color = a.includes('yes') || a.includes('certain') || a.includes('definitely') || a.includes('good') ? C.green : a.includes('no') || a.includes('doubtful') || a.includes('not') ? C.red : C.gray;
    await ctx.reply({ embeds: [embed({ title: '🎱 Magic 8-Ball', desc: `**Question:** ${q}\n\n**Answer:** ${a}`, color })] });
  },
};

const choose: CommandDef = {
  name: 'choose',
  aliases: ['pick'],
  category: 'Fun',
  description: 'Let Clover choose between options. Separate options with | or commas.',
  usage: 'choose option 1 | option 2 | option 3',
  slash: { options: [opt.str('options', 'Options separated by | or commas', true)] },
  async execute(ctx) {
    const raw = ctx.args.join(' ');
    const options = raw
      .split(/\s*\|\s*|\s*,\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (options.length < 2) return ctx.error('Give at least two options: `choose pizza | burger | sushi`.');
    await ctx.reply({ embeds: [embed({ title: '🤔 Clover chooses…', desc: `**${pick(options)}**`, color: C.teal, footer: `Out of ${options.length} options` })] });
  },
};

const rps: CommandDef = {
  name: 'rps',
  aliases: ['rockpaperscissors'],
  category: 'Fun',
  description: 'Play rock-paper-scissors against Clover.',
  usage: 'rps <rock|paper|scissors>',
  slash: { options: [opt.choices('move', 'Your move', ['rock', 'paper', 'scissors'], true)] },
  async execute(ctx) {
    const raw = (ctx.args[0] ?? '').toLowerCase();
    const move = raw === 'r' || raw === 'rock' ? 'rock' : raw === 'p' || raw === 'paper' ? 'paper' : raw === 's' || raw === 'scissors' ? 'scissors' : null;
    if (!move) return ctx.error('Pick rock, paper or scissors: `rps rock`.');
    const bot = pick(['rock', 'paper', 'scissors']);
    const win = (move === 'rock' && bot === 'scissors') || (move === 'paper' && bot === 'rock') || (move === 'scissors' && bot === 'paper');
    const tie = move === bot;
    const icons: Record<string, string> = { rock: '🪨', paper: '📄', scissors: '✂️' };
    await ctx.reply({
      embeds: [
        embed({
          title: tie ? '🤝 Tie!' : win ? '🎉 You win!' : '🤖 Clover wins!',
          desc: `${icons[move]} **You:** ${move}\n${icons[bot]} **Clover:** ${bot}`,
          color: tie ? C.gray : win ? C.green : C.red,
        }),
      ],
    });
  },
};

const ship: CommandDef = {
  name: 'ship',
  aliases: ['love'],
  category: 'Fun',
  description: 'Check the compatibility of two players.',
  usage: 'ship @user1 [@user2]',
  slash: { options: [opt.user('first', 'First player', true), opt.user('second', 'Second player')] },
  async execute(ctx) {
    const a = resolveUserId(ctx.args[0]) ?? ctx.invoker.id;
    const b = resolveUserId(ctx.args[1]) ?? (ctx.args[0] ? ctx.invoker.id : null);
    if (!a || !b) return ctx.error('Mention two players: `ship @Clover @Lucky`.');
    const key = [a, b].sort().join('-');
    let hash = 0;
    for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const score = 20 + (hash % 81);
    const filled = Math.round(score / 10);
    const hearts = '💚'.repeat(filled) + '🤍'.repeat(10 - filled);
    const verdict = score >= 85 ? 'A match made in Clover Valley! 💍' : score >= 65 ? 'Very compatible! 💘' : score >= 45 ? 'There is potential. 🌱' : score >= 30 ? 'Maybe just friends. 🤝' : 'Better as business partners. 💼';
    await ctx.reply({
      embeds: [embed({ title: '💘 Compatibility', desc: `<@${a}> + <@${b}>\n\n${hearts}\n\n**${score}%** — ${verdict}`, color: C.pink })],
    });
  },
};

const roast: CommandDef = {
  name: 'roast',
  category: 'Fun',
  description: 'Roast a player (gently, with love).',
  usage: 'roast [@user]',
  slash: { options: [opt.user('user', 'Who to roast')] },
  async execute(ctx) {
    const id = resolveUserId(ctx.args[0]);
    const text = pick(ROASTS);
    await ctx.reply({ embeds: [embed({ title: '🔥 Roast', desc: id ? `<@${id}>, ${text}` : text, color: C.orange })] });
  },
};

const compliment: CommandDef = {
  name: 'compliment',
  aliases: ['comp'],
  category: 'Fun',
  description: 'Give a player a compliment.',
  usage: 'compliment [@user]',
  slash: { options: [opt.user('user', 'Who to compliment')] },
  async execute(ctx) {
    const id = resolveUserId(ctx.args[0]) ?? ctx.invoker.id;
    await ctx.reply({ embeds: [embed({ title: '💚 Compliment', desc: `<@${id}>, ${pick(COMPLIMENTS)}`, color: C.green })] });
  },
};

const joke: CommandDef = {
  name: 'joke',
  category: 'Fun',
  description: 'Tell a random joke.',
  slash: {},
  async execute(ctx) {
    const extra = ctx.args[0]?.toLowerCase() === 'finance' ? 'Finance tip: laughing is free and reduces stress.' : undefined;
    await ctx.reply({ embeds: [embed({ title: '😂 Joke of the day', desc: pick(JOKES), color: C.gold, footer: extra })] });
  },
};

const avatar: CommandDef = {
  name: 'avatar',
  aliases: ['av', 'pfp'],
  category: 'Fun',
  description: 'Show a player\'s avatar.',
  usage: 'avatar [@user]',
  slash: { options: [opt.user('user', 'Whose avatar to show')] },
  async execute(ctx) {
    const id = resolveUserId(ctx.args[0]) ?? ctx.invoker.id;
    const user = await ctx.client.users.fetch(id).catch(() => null);
    if (!user) return ctx.error('Could not find that user.');
    const url = user.displayAvatarURL({ size: 1024 });
    await ctx.reply({ embeds: [embed({ title: `🖼️ ${user.username}'s avatar`, image: url, color: C.purple })] });
  },
};

const roll: CommandDef = {
  name: 'roll',
  category: 'Fun',
  description: 'Roll a number, or dice in NdN format (like 2d6).',
  usage: 'roll [XdY]',
  slash: { options: [opt.str('dice', 'Dice notation like 2d6 or d20')] },
  async execute(ctx) {
    const raw = (ctx.args[0] ?? ctx.args.join('')).toLowerCase().trim();
    if (!raw || raw === '100') {
      const n = rnd(1, 100);
      return ctx.reply({ embeds: [embed({ title: '🎲 Roll', desc: `You rolled **${n}** (1–100).`, color: C.teal })] });
    }
    const m = raw.match(/^(\d{0,2})d(\d{1,4})$/);
    if (!m) return ctx.error('Use `roll`, `roll 100` or dice notation like `roll 2d6`.');
    const count = Math.min(20, Math.max(1, Number(m[1] || 1)));
    const sides = Math.min(1000, Math.max(2, Number(m[2])));
    const rolls = Array.from({ length: count }, () => rnd(1, sides));
    await ctx.reply({ embeds: [embed({ title: `🎲 ${count}d${sides}`, desc: `Rolls: ${rolls.join(', ')}\n**Total: ${rolls.reduce((a, b) => a + b, 0)}**`, color: C.teal, footer: pick(CHOICES_FALLBACK) })] });
  },
};

register(eightball, choose, rps, ship, roast, compliment, joke, avatar, roll);
export {};
