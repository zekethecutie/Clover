import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, type ButtonInteraction, type EmbedBuilder } from 'discord.js';
import type { UserRow } from '../types.js';
import type { CommandCtx } from '../lib/command.js';
import { addItem, addMoney, getStats, getUser, incStat, saveUser } from '../lib/state.js';
import { C, clv, embed, fmt } from '../lib/theme.js';
import { NARRATOR, pickLine } from '../lib/narrator.js';
import { ce, ceBtn } from '../lib/emojis.js';
import { ITEMS } from '../data/items.js';
import { JOBS } from '../data/jobs.js';
import { INDUSTRIES } from '../data/industries.js';
import { STOCK_SEED } from '../data/stocks.js';
import { PET_SPECIES } from '../data/pets.js';
import { SECRET_CODES } from '../data/secrets.js';
import { config } from '../config.js';

export const ONBOARD_LAST_PAGE = 4;

export const STARTER_KIT = {
  cash: 600,
  items: [
    ['coffee', 1],
    ['luck_potion', 1],
    ['clover_crate', 1],
  ] as [string, number][],
};

export interface OnboardView {
  embed: EmbedBuilder;
  components: ActionRowBuilder<ButtonBuilder>[];
}

export function isOnboarded(u: UserRow): boolean {
  return (getStats(u).onboarded ?? 0) >= 1;
}

export function hasStarterKit(u: UserRow): boolean {
  return (getStats(u).starter_claimed ?? 0) >= 1;
}

export function claimStarterKit(u: UserRow): { ok: boolean; error?: string; text?: string } {
  if (hasStarterKit(u)) return { ok: false, error: 'You already claimed your starter kit. It is in your inventory.' };
  addMoney(u, STARTER_KIT.cash, 'starter_kit', 'Starter kit');
  for (const [key, qty] of STARTER_KIT.items) addItem(u, key, qty);
  incStat(u, 'starter_claimed', 1);
  saveUser(u);
  const list = STARTER_KIT.items.map(([k, n]) => `${ITEMS[k]?.icon ?? '🎁'} ${ITEMS[k]?.name ?? k} x${n}`).join(', ');
  return { ok: true, text: `**${fmt(STARTER_KIT.cash)} 🍀**, ${list}` };
}

export function markOnboarded(u: UserRow): void {
  if (isOnboarded(u)) return;
  incStat(u, 'onboarded', 1);
  saveUser(u);
}

function navRow(page: number, extra?: ButtonBuilder): ActionRowBuilder<ButtonBuilder>[] {
  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  const top = new ActionRowBuilder<ButtonBuilder>();
  if (extra) top.addComponents(extra);
  if (page < ONBOARD_LAST_PAGE) {
    top.addComponents(
      new ButtonBuilder()
        .setCustomId(`onboard:goto:${page + 1}`)
        .setLabel(page === 0 ? 'Start the tour' : 'Next')
        .setEmoji(ceBtn(page === 0 ? 'sparkle' : 'leaf'))
        .setStyle(ButtonStyle.Success),
    );
  } else {
    top.addComponents(
      new ButtonBuilder()
        .setCustomId('onboard:done')
        .setLabel("I'm done — let me play")
        .setEmoji(ceBtn('leaf'))
        .setStyle(ButtonStyle.Success),
    );
  }
  if (top.components.length) rows.push(top);
  if (page > 0) {
    const bottom = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`onboard:goto:${page - 1}`)
        .setLabel('Back')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('onboard:skip').setLabel('Skip tour').setStyle(ButtonStyle.Secondary),
    );
    rows.push(bottom);
  } else if (page === 0) {
    const bottom = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId('onboard:skip').setLabel('I know my way around').setStyle(ButtonStyle.Secondary),
    );
    rows.push(bottom);
  }
  return rows;
}

/** Build one page of the onboarding tour with its buttons. */
export function onboardingView(page: number, u: UserRow): OnboardView {
  const p = Math.max(0, Math.min(ONBOARD_LAST_PAGE, Math.floor(page)));
  const prefix = 'c?';
  const total = ONBOARD_LAST_PAGE + 1;
  const footer = `Card ${p + 1} of ${total} • Every command also works as a slash command`;

  if (p === 0) {
    const claimed = hasStarterKit(u);
    const kitButton = new ButtonBuilder()
      .setCustomId('onboard:claim')
      .setLabel(claimed ? 'Starter kit claimed' : 'Claim starter kit — free')
      .setEmoji(ceBtn('gift'))
      .setStyle(claimed ? ButtonStyle.Secondary : ButtonStyle.Primary)
      .setDisabled(claimed);
    const e = embed({
      title: `${ce('leaf')} Welcome to Clover Valley`,
      desc: `*${pickLine(NARRATOR.onboarding)}*\n\nClover is an economy that lives in Discord. You work shifts, build a company, trade on a moving market, play a few games, and collect a little something every day.\n\n**First, the starter kit:** ${fmt(STARTER_KIT.cash)} 🍀, a coffee, a Luck potion and a Clover Crate. ${claimed ? `✅ Already in your bag. You are holding **${clv(u.wallet)}**.` : 'One per player, free, no catch.'}`,
      color: C.green,
      fields: [
        { name: "What you'll learn in 4 cards", value: `1. Your money, day by day\n2. Work & build something\n3. Play, pets & secrets\n4. Where to find everything`, inline: false },
      ],
      footer,
    });
    return { embed: e, components: navRow(0, claimed ? undefined : kitButton) };
  }

  if (p === 1) {
    const e = embed({
      title: `${ce('calendar')} Your money, day by day`,
      desc: 'Three rewards sit on different clocks. None of them cost anything, and each one keeps its own streak.',
      color: C.green,
      fields: [
        { name: `${ce('calendar', '📅')} \`daily\` — every 20 hours`, value: 'A few hundred clovers, more with streaks and Luck. Also refills your energy to full. Day 7 of a streak brings a Clover Crate.' },
        { name: `${ce('gift', '🎁')} \`weekly\` — every 7 days`, value: 'Several thousand clovers, a crate and a potion. Show up once a week to keep the streak alive.' },
        { name: `${ce('crown', '👑')} \`monthly\` — every 30 days`, value: 'The big envelope: a large payout, a Mystery Box, Elixirs and a title for the patient.' },
        { name: `${ce('bank', '🏦')} The bank`, value: '`deposit` money to keep it safe from pickpockets and earn 1% interest every 6 hours. `balance` shows everything.' },
      ],
      footer,
    });
    return { embed: e, components: navRow(1) };
  }

  if (p === 2) {
    const e = embed({
      title: `${ce('work', '💼')} Work & build something`,
      desc: `Pick a job with \`${prefix}jobs\` and \`${prefix}apply <job>\`. Run \`${prefix}work\` to clock in. The shift runs on a real timer (20–220 seconds). Run \`${prefix}work\` again when it ends to collect your pay.`,
      color: C.green,
      fields: [
        { name: 'Shift grades & tips', value: 'Luck, Charisma and Stamina decide your grade (S–C). Charisma earns tips, and finishing shifts on time builds a reliability bonus up to +15%.' },
        { name: `${ce('business', '🏢')} Your own company`, value: `${INDUSTRIES.length} industries, from a food truck to aerospace. \`${prefix}biz create <industry> <name>\`, then collect profit with \`${prefix}biz collect\`. Upgrade, open branches, hire staff and players, run \`${prefix}biz marketing\`, read the books with \`${prefix}biz report\`.` },
        { name: `${ce('market', '📈')} The market`, value: `${STOCK_SEED.length} stocks, commodities and tokens. Prices tick every 10 minutes. Try \`${prefix}market\` and \`${prefix}invest buy BYTC 1\`.` },
        { name: 'A good first hour', value: `\`${prefix}daily\` → \`${prefix}jobs\` → \`${prefix}apply paper_round\` → \`${prefix}work\` → wait → \`${prefix}work\`. More jobs unlock as you level.` },
      ],
      footer,
    });
    return { embed: e, components: navRow(2) };
  }

  if (p === 3) {
    const e = embed({
      title: `${ce('play', '🎮')} Play, pets & secrets`,
      desc: 'None of this is required. All of it is more fun than it needs to be.',
      color: C.green,
      fields: [
        { name: `${ce('play', '🎮')} Games`, value: '`blackjack`, `highlow`, `roulette`, `slots`, `trivia`, `fish` and three branching stories with `quest`.' },
        { name: `${ce('pet', '🐾')} Companions`, value: `Adopt a ${PET_SPECIES.map((s) => s.name).join(', ')} with \`${prefix}pet adopt <species> <name>\`. Feed and play to level them up; they give passive Luck and bring back finds.` },
        { name: `${ce('trophy', '🏆')} Lottery & polls`, value: `\`${prefix}lottery buy 1\` enters the 6-hour draw for the growing jackpot. \`${prefix}poll\` and \`${prefix}wyr\` let the server argue properly.` },
        { name: `${ce('secret', '🤫')} Secret words`, value: `There are ${SECRET_CODES.length} hidden words in the valley. Say one three times anywhere in chat to unlock a prize. \`${prefix}codes\` shows hints and your progress.` },
        { name: `${ce('trophy', '🏆')} Leaderboards`, value: `\`${prefix}leaderboard\` for the global board; \`${prefix}leaderboard traders server\` for your server only.` },
      ],
      footer,
    });
    return { embed: e, components: navRow(3) };
  }

  // last page
  const e = embed({
    title: `${ce('leaf')} You're set`,
    desc: `*${pickLine(NARRATOR.onboarding)}*\n\nEverything else lives in \`${prefix}help\` (all ${JOBS.length} jobs, every command) and the field guide at ${config.publicUrl}.\n\n**A short checklist for day one:**`,
    color: C.gold,
    fields: [
      { name: 'Start', value: `\`${prefix}start\` — this tour, any time\n\`${prefix}codes\` — secret word hints and progress\n\`${prefix}events\` — live auctions and drops`, inline: true },
      { name: 'Earn', value: `\`${prefix}daily\` · \`${prefix}weekly\` · \`${prefix}monthly\`\n\`${prefix}work\` — clock in and out\n\`${prefix}biz\` — company`, inline: true },
      { name: 'First steps in Discord', value: `\`${prefix}daily\`\n\`${prefix}jobs\`\n\`${prefix}apply paper_round\`\n\`${prefix}work\``, inline: true },
    ],
    footer: 'The tour closes after this card. You can reopen it with start.',
  });
  return { embed: e, components: navRow(4) };
}

/** Send a one-time little prompt to players who have never seen the tour. */
export async function maybeSendOnboardPrompt(ctx: CommandCtx): Promise<void> {
  try {
    if (ctx.cmd.name === 'start' || ctx.cmd.category === 'Moderation') return;
    const st = getStats(ctx.u);
    if (st.onboarded || st.onboard_prompted || st.starter_claimed) return;
    incStat(ctx.u, 'onboard_prompted', 1);
    saveUser(ctx.u);
    const prefix = ctx.guildRow?.prefix ?? ctx.prefix ?? 'c?';
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId('onboard:goto:0')
        .setLabel('Start the 30-second tour')
        .setEmoji(ceBtn('bot'))
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('onboard:skip')
        .setLabel('Not now')
        .setStyle(ButtonStyle.Secondary),
    );
    const e = embed({
      title: `${ce('leaf')} New here?`,
      desc: `Type \`${prefix}start\` (or press the button) to see how the valley works and claim a free starter kit: **${fmt(STARTER_KIT.cash)} 🍀**, a coffee, a Luck potion and a Clover Crate.`,
      color: C.green,
      footer: 'This note only appears once.',
    });
    await ctx.send({ embeds: [e], components: [row] });
  } catch (e) {
    console.error('[onboarding prompt]', e);
  }
}

/** Button router for the onboarding tour (customId: onboard:<action>[:page]). */
export async function handleOnboardButton(i: ButtonInteraction): Promise<void> {
  const parts = i.customId.split(':');
  const action = parts[1] ?? 'goto';
  if (action === 'claim') {
    const u = getUser(i.user.id);
    const res = claimStarterKit(u);
    const view = onboardingView(0, getUser(i.user.id));
    await i.update({ embeds: [view.embed], components: view.components });
    if (res.ok) {
      await i
        .followUp({ content: `${ce('gift')} Starter kit claimed: ${res.text}. Next: open \`daily\` to top up your energy.`, flags: MessageFlags.Ephemeral })
        .catch(() => null);
    }
    return;
  }
  const u = getUser(i.user.id);
  if (action === 'skip') {
    markOnboarded(u);
    await i.update({
      embeds: [
        embed({
          title: `${ce('leaf')} The valley is yours`,
          desc: 'Tour skipped. Run `start` for the cards, or `help` for the full command book.\n\n*First move: `daily`, then `jobs`.*',
          color: C.green,
        }),
      ],
      components: [],
    });
    return;
  }
  if (action === 'done') {
    markOnboarded(u);
    const view = onboardingView(ONBOARD_LAST_PAGE, u);
    await i.update({ embeds: [view.embed], components: [] });
    return;
  }
  const page = Number(parts[2] ?? 0) || 0;
  const view = onboardingView(page, u);
  await i.update({ embeds: [view.embed], components: view.components });
}
