import { ActionRowBuilder, ButtonBuilder, ButtonStyle, type ButtonInteraction } from 'discord.js';
import type { UserRow } from '../types.js';
import { TRIVIA, TRIVIA_CATEGORIES, type TriviaQuestion } from '../data/trivia.js';
import { QUESTS, findQuest, type QuestDef } from '../data/quests.js';
import { ITEMS } from '../data/items.js';
import { addItem, addMoney, addXP, applyPassive, effectValue, effectiveLuck, getUser, incStat, itemBonuses, itemCount, maxEnergy, saveUser } from '../lib/state.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { makeBanner } from '../lib/banner.js';
import { C, Tip, bar, clv, embed, err, fmt, info } from '../lib/theme.js';
import { MINUTE, fmtDur, rel } from '../lib/time.js';
import { chance, pick, rfloat, rnd, shuffle, weighted } from '../lib/rng.js';
import { attachSession, closeSession, type ComponentInteraction } from '../lib/interactions.js';

// ---------------------------------------------------------------- trivia
const trivia: CommandDef = {
  name: 'trivia',
  category: 'Games',
  description: 'Answer a trivia question with buttons. Faster and smarter answers pay more.',
  usage: 'trivia [category]',
  slash: { options: [opt.str('category', `Category: ${TRIVIA_CATEGORIES.join(', ')}`)] },
  async execute(ctx) {
    const catArg = ctx.args[0]?.toLowerCase();
    let pool = [...TRIVIA];
    if (catArg) {
      const found = TRIVIA_CATEGORIES.find((c) => c.toLowerCase() === catArg || c.toLowerCase().startsWith(catArg));
      if (!found) return ctx.error(`Unknown category. Pick one of: ${TRIVIA_CATEGORIES.join(', ')}.`);
      pool = TRIVIA.filter((q) => q.category === found);
    }
    const q: TriviaQuestion = pick(pool);
    const startedAt = Date.now();
    const u = ctx.u;
    const base = 110 + rnd(0, 40) + u.attr_intellect * 3;
    const category = q.category;
    const e = embed({
      title: `🧠 Trivia — ${q.category}`,
      desc: `**${q.q}**\n\n${q.choices.map((c, i) => `**${'ABCD'[i]}.** ${c}`).join('\n')}\n\n*Answer within 15 seconds for a 25% speed bonus.*`,
      color: C.purple,
      footer: `Reward: ~${fmt(base)} 🍀 • You have 60 seconds`,
    });
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      ...q.choices.map((c, i) =>
        new ButtonBuilder().setCustomId(`triv:${i}`).setLabel(`${'ABCD'[i]}. ${c}`.slice(0, 78)).setStyle(ButtonStyle.Secondary),
      ),
    );
    const m = await ctx.reply({ embeds: [e], components: [row] });
    if (!m) return;

    attachSession(m.id, ctx.invoker.id, async (i: ComponentInteraction) => {
      const btn = i as ButtonInteraction;
      const chosen = Number(btn.customId.split(':')[1]);
      const fresh = getUser(btn.user.id);
      applyPassive(fresh);
      const correct = chosen === q.answer;
      let reward = 0;
      let xpGain = 3;
      if (correct) {
        const elapsed = Date.now() - startedAt;
        const speedBonus = elapsed <= 15_000 ? 1.25 : 1;
        const luckBonus = 1 + Math.min(0.5, effectiveLuck(fresh) * 0.004);
        reward = Math.round(base * speedBonus * luckBonus);
        addMoney(fresh, reward, 'trivia', `Trivia (${category})`);
        incStat(fresh, 'trivia_correct');
        xpGain = 16;
        addXP(fresh, xpGain);
      } else {
        addXP(fresh, xpGain);
      }
      incStat(fresh, 'trivia_played');
      saveUser(fresh);
      closeSession(m.id);
      const result = embed({
        title: correct ? '✅ Correct!' : '❌ Not quite',
        desc: `**${q.q}**\n\n${q.choices.map((c, idx) => `${idx === q.answer ? '✅' : idx === chosen ? '❌' : '▫️'} **${'ABCD'[idx]}.** ${c}`).join('\n')}\n\n💡 **Did you know?** ${q.fact}\n\n${correct ? `You earned **${clv(reward)}** (+${xpGain} XP).` : `The answer was **${'ABCD'[q.answer]}. ${q.choices[q.answer]}**. (+${xpGain} XP for trying)`}`,
        color: correct ? C.green : C.red,
        footer: 'Tip: Intellect raises trivia rewards. Train it with `train intellect`.',
      });
      await btn.update({ embeds: [result], components: [] });
    }, 60_000);
  },
};

// ---------------------------------------------------------------- fishing
interface Catch {
  name: string;
  icon: string;
  weight: number;
  cash?: [number, number];
  item?: string;
  rare?: boolean;
}
const CATCHES: Catch[] = [
  { name: 'Old Boot', icon: '🥾', weight: 10, cash: [4, 10] },
  { name: 'Seaweed', icon: '🌿', weight: 9, cash: [6, 14] },
  { name: 'Sardine', icon: '🐟', weight: 30, cash: [45, 80] },
  { name: 'Clover Trout', icon: '🐠', weight: 22, cash: [100, 170] },
  { name: 'Golden Carp', icon: '🐡', weight: 10, cash: [240, 400] },
  { name: 'Valley Salmon', icon: '🦈', weight: 5, cash: [480, 750], rare: true },
  { name: 'Treasure Chest', icon: '🧰', weight: 4, cash: [900, 2600], rare: true },
  { name: 'Ancient Relic', icon: '🏺', weight: 1.1, item: 'clover_relic', rare: true },
  { name: 'Golden Clover', icon: '🌟', weight: 0.35, item: 'golden_clover', rare: true },
];

const fish: CommandDef = {
  name: 'fish',
  category: 'Games',
  description: 'Go fishing at Clover Lake. Needs a Fishing Rod. Luck helps you catch rare fish.',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    const now = Date.now();
    if (itemCount(u, 'fishing_rod') < 1) {
      return ctx.reply({ embeds: [err('You need a **Fishing Rod** first. Buy one in `shop tools` (`buy fishing_rod`).')] });
    }
    if (now - u.last_fish < 30_000) {
      return ctx.reply({ embeds: [err(`The fish are still hiding. Cast again ${rel(u.last_fish + 30_000)} (${fmtDur(30_000 - (now - u.last_fish))}).`)], ephemeral: true });
    }
    if (u.energy < 6) return ctx.reply({ embeds: [err('You are too tired to fish. Rest or drink a `coffee`.')] });
    u.last_fish = now;
    u.energy -= 6;
    const luck = effectiveLuck(u);
    const boost = 1 + Math.min(1.2, luck * 0.01);
    const caught = weighted(CATCHES.map((c) => [c, c.weight * (c.rare ? boost : 1)] as [Catch, number]));
    const ib = itemBonuses(u);
    incStat(u, 'fish_caught');
    addXP(u, 6);
    let resultLine = '';
    let banner = null as ReturnType<typeof makeBanner> | null;
    if (caught.item) {
      addItem(u, caught.item, 1);
      const def = ITEMS[caught.item]!;
      resultLine = `You pulled up ${def.icon} **${def.name}**! It is in your inventory.`;
      banner = makeBanner('RARE CATCH!', `${def.icon} ${def.name}`, 'gold', 'LEGENDARY');
    } else {
      const [min, max] = caught.cash!;
      const value = Math.max(1, Math.round(rfloat(min, max) * (1 + ib.fish) * (1 + Math.min(0.5, luck * 0.002))));
      addMoney(u, value, 'fish', `Caught ${caught.name}`);
      resultLine = `You caught ${caught.icon} **${caught.name}** and sold it for **${clv(value)}**.`;
      if (caught.rare) banner = makeBanner('RARE CATCH!', `${caught.icon} ${caught.name}`, 'blue', `+${fmt(value)}`);
    }
    saveUser(u);
    const e = embed({
      title: banner ? '🎣 Rare catch!' : '🎣 Nice cast!',
      desc: `${resultLine}\n\n**Wallet:** ${clv(u.wallet)} • **Energy:** ${u.energy}/${maxEnergy(u)}\n**Luck:** ${luck}${luck > 10 ? ' (rare fish boosted)' : ''}`,
      color: banner ? C.gold : C.teal,
      footer: 'Fishing rod bonus: +20% value • Cooldown: 30s',
      ...(banner ? { banner } : {}),
    });
    await ctx.reply({ embeds: [e], files: banner ? [banner] : [] });
  },
};

// ---------------------------------------------------------------- quest
const THEME_COLOR: Record<string, number> = { green: C.green, gold: C.gold, purple: C.purple, blue: C.blue, red: C.red, teal: C.teal };

interface QuestState {
  quest: QuestDef;
  nodeId: string;
  cash: number;
  xp: number;
  items: string[];
  log: string[];
  done: boolean;
}

function questEmbed(state: QuestState, extra = '') {
  const node = state.quest.nodes[state.nodeId]!;
  const e = embed({
    title: `${state.quest.icon} ${state.quest.title}`,
    desc: `${node.text}${extra ? `\n\n${extra}` : ''}`,
    color: THEME_COLOR[state.quest.theme] ?? C.green,
    footer: state.done ? 'Quest complete! Run `quest` to play again.' : `Earned so far: ${fmt(state.cash)} 🍀 • ${state.xp} XP`,
  });
  const components: ActionRowBuilder<any>[] = [];
  if (!state.done && node.choices?.length) {
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      ...node.choices.map((c, idx) => new ButtonBuilder().setCustomId(`quest:${idx}`).setLabel(c.label.slice(0, 78)).setStyle(idx === 0 ? ButtonStyle.Success : ButtonStyle.Secondary)),
    );
    components.push(row);
  }
  return { embeds: [e], components };
}

const quest: CommandDef = {
  name: 'quest',
  aliases: ['adventure', 'story'],
  category: 'Games',
  description: 'Play an interactive Clover Quest story with real choices and endings.',
  usage: 'quest [quest name|list]',
  slash: { options: [opt.str('name', 'Quest name, or "list"')] },
  async execute(ctx) {
    const arg = ctx.args.join(' ').trim();
    if (arg.toLowerCase() === 'list') {
      const lines = QUESTS.map((q) => `${q.icon} **${q.title}** — ${q.intro.slice(0, 110)}…\n   \`quest ${q.id}\``);
      await ctx.reply({ embeds: [embed({ title: '📚 Clover Quests', desc: `${lines.join('\n\n')}\n\nEach quest has real choices, risks, rewards and multiple endings.`, color: C.purple })] });
      return;
    }
    const chosen = arg ? findQuest(arg) : pick(QUESTS);
    if (!chosen) return ctx.error(`No quest matches **${arg}**. Try \`quest list\`.`);
    const state: QuestState = { quest: chosen, nodeId: chosen.start, cash: 0, xp: 0, items: [], log: [], done: false };
    const u = ctx.u;
    if (u.energy < 10) return ctx.reply({ embeds: [err('Quests are tiring. You need at least 10 energy. Rest or eat something first.')] });
    u.energy -= 10;
    saveUser(u);
    const intro = `📖 *${chosen.intro}*`;
    const r = questEmbed(state, intro);
    const m = await ctx.reply({ embeds: r.embeds, components: r.components });
    if (!m) return;

    attachSession(m.id, ctx.invoker.id, async (i: ComponentInteraction) => {
      const btn = i as ButtonInteraction;
      const idx = Number(btn.customId.split(':')[1]);
      const node = state.quest.nodes[state.nodeId]!;
      const choice = node.choices?.[idx];
      if (!choice) {
        await btn.reply({ content: 'That choice is no longer available.', ephemeral: true });
        return;
      }
      const fresh = getUser(btn.user.id);
      applyPassive(fresh);
      let resultNote = '';
      let nextId = choice.next;

      // Risk check
      if (choice.risk && chance(choice.risk.chance)) {
        let loss = 0;
        if (choice.risk.cashLoss) {
          loss = Math.min(fresh.wallet, rnd(choice.risk.cashLoss[0], choice.risk.cashLoss[1]));
          if (loss > 0) addMoney(fresh, -loss, 'quest', `Quest setback: ${state.quest.title}`);
        }
        resultNote = `⚠️ ${choice.risk.failText}${loss > 0 ? ` (-${fmt(loss)} 🍀)` : ''}`;
        if (choice.risk.next) nextId = choice.risk.next;
      } else if (choice.reward) {
        const parts: string[] = [];
        if (choice.reward.cash) {
          const amount = rnd(choice.reward.cash[0], choice.reward.cash[1]);
          addMoney(fresh, amount, 'quest', `Quest reward: ${state.quest.title}`);
          state.cash += amount;
          parts.push(`+${fmt(amount)} 🍀`);
        }
        if (choice.reward.xp) {
          state.xp += choice.reward.xp;
          parts.push(`+${choice.reward.xp} XP`);
        }
        if (choice.reward.item) {
          addItem(fresh, choice.reward.item, 1);
          state.items.push(choice.reward.item);
          parts.push(`+${ITEMS[choice.reward.item]?.icon ?? '🎁'} ${ITEMS[choice.reward.item]?.name ?? choice.reward.item}`);
        }
        if (parts.length) resultNote = `🎁 ${parts.join(' • ')}`;
      }

      state.log.push(`• ${choice.label}`);
      state.nodeId = nextId;
      const nextNode = state.quest.nodes[nextId];
      if (!nextNode) {
        state.done = true;
      } else if (!nextNode.choices?.length) {
        state.done = true;
      }

      if (state.done) {
        closeSession(m.id);
        addXP(fresh, (state.xp > 0 ? state.xp : 25));
        incStat(fresh, 'quests_done');
        saveUser(fresh);
        const banner = makeBanner('QUEST COMPLETE', `${state.quest.icon} ${state.quest.title}`, state.quest.theme === 'red' ? 'orange' : state.quest.theme as any, state.cash > 0 ? `+${fmt(state.cash)}` : 'END');
        const summary = `🗺️ **Path taken:**\n${state.log.join('\n')}\n\n**Total earned:** ${fmt(state.cash)} 🍀 • ${state.xp} XP${state.items.length ? ` • Items: ${state.items.map((k) => ITEMS[k]?.name ?? k).join(', ')}` : ''}`;
        const finalEmbed = questEmbed(state, [resultNote, summary].filter(Boolean).join('\n\n'));
        finalEmbed.embeds[0]!.setImage('attachment://banner.png');
        await btn.update({ embeds: finalEmbed.embeds, components: [], files: [banner] });
        return;
      }
      saveUser(fresh);
      const rendered = questEmbed(state, resultNote);
      await btn.update({ embeds: rendered.embeds, components: rendered.components });
    }, 10 * 60_000);
  },
};

register(trivia, fish, quest);
export { shuffle, chance, rfloat, Tip, info, bar, effectValue, UserRow };
