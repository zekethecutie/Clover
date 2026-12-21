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
import { COLLECTIBLES } from '../data/collectibles.js';
import { FURNITURE, OFFICE_TIERS } from '../data/offices.js';
import { config } from '../config.js';

export const ONBOARD_LAST_PAGE = 5;

export const STARTER_KIT = {
  cash: 600,
  items: [
    ['coffee', 1],
    ['luck_potion', 1],
    ['clover_crate', 1],
    ['fit_black', 1],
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
      new ButtonBuilder().setCustomId(`onboard:goto:${page - 1}`).setLabel('Back').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('onboard:skip').setLabel('Skip tour').setStyle(ButtonStyle.Secondary),
    );
    rows.push(bottom);
  } else {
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
  const footer = `Card ${p + 1} of ${total} • Every command works with ${prefix} and as a slash command`;
  const site = config.publicUrl.replace(/\/+$/, '');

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
      desc: `*${pickLine(NARRATOR.onboarding)}*\n\nClover is a whole little life that lives in Discord: a currency, real jobs, companies, a market, collectibles, a low-poly cat you can dress, an office you can build, a family tree and a town that keeps ticking while you sleep.\n\n**First, the starter kit:** ${fmt(STARTER_KIT.cash)} 🍀, a coffee, a Luck potion, a Clover Crate and a **Minimal Black Tee** for your cat. ${claimed ? `✅ Already in your bag. You are holding **${clv(u.wallet)}**.` : 'One per player, free, no catch.'}`,
      color: C.green,
      fields: [
        { name: 'The tour: 5 short cards', value: `1. The Clover — your money\n2. Work & career tracks\n3. Business, offices & the market\n4. Your cat, your room, your family\n5. Day one checklist`, inline: false },
      ],
      footer,
    });
    return { embed: e, components: navRow(0, claimed ? undefined : kitButton) };
  }

  if (p === 1) {
    const e = embed({
      title: `${ce('coin')} The Clover — your money`,
      desc: `Clovers (🍀) are the only currency in the valley. You earn them, save them, spend them, invest them and sometimes drop them on the pavement. Every number in Clover is in Clovers.\n\n**Three free clocks feed your wallet:**`,
      color: C.green,
      fields: [
        { name: `${ce('calendar', '📅')} \`daily\` — every 20 hours`, value: 'A few hundred clovers, more with streaks and Luck. Also refills your energy to full. Day 7 of a streak brings a Clover Crate.' },
        { name: `${ce('gift', '🎁')} \`weekly\` — every 7 days`, value: 'Several thousand clovers, a crate and a potion. Show up once a week to keep the streak alive.' },
        { name: `${ce('crown', '👑')} \`monthly\` — every 30 days`, value: 'The big envelope: a large payout, a Mystery Box, Elixirs and a title for the patient.' },
        { name: `${ce('bank', '🏦')} Bank & wallet`, value: `\`deposit\` money to keep it safe from pickpockets and earn **1% interest every 6 hours**. \`balance\` shows everything. \`pay @user <amount>\` sends Clovers. \`loan\` borrows at 12% if you can repay.` },
        { name: `${ce('market', '📈')} Other ways Clovers move`, value: 'Jobs pay wages, companies pay profit, stocks and collectibles rise and fall, auctions sell rare things, and the lottery pays one winner 85% of the pool.' },
      ],
      footer,
    });
    return { embed: e, components: navRow(1) };
  }

  if (p === 2) {
    const tracks = [...new Set(JOBS.map((j) => j.track).filter(Boolean))];
    const e = embed({
      title: `${ce('work', '💼')} Work & career tracks`,
      desc: `Pick a job with \`${prefix}jobs\` and \`${prefix}apply <job>\`. Run \`${prefix}work\` to clock in. The shift runs on a real timer (20–220 seconds). Run \`${prefix}work\` again when it ends to collect your pay.`,
      color: C.blue,
      fields: [
        { name: `${JOBS.length} jobs across ${new Set(JOBS.map((j) => j.company)).size} workplaces`, value: `Tracks: ${['Service', 'Trades', 'Care', 'Finance', ...tracks].join(' · ')}.\nFrom Paper Round at Clover Post to Ramen Chef, Live2D Rigger, ML Engineer and Surgeon.` },
        { name: 'Shift grades & tips', value: 'Luck, Charisma and Stamina decide your grade (S–C). S pays ×1.20. Charisma earns tips, and finishing shifts on time builds a reliability bonus up to +15%.' },
        { name: 'Promotions', value: 'Job XP raises your job level (+22% pay each) and unlocks a better title. Higher jobs ask for player levels and attributes.' },
        { name: 'A good first hour', value: `\`${prefix}daily\` → \`${prefix}jobs\` → \`${prefix}apply paper_round\` → \`${prefix}work\` → wait → \`${prefix}work\` → \`${prefix}collect\` to see the market of things.` },
      ],
      footer,
    });
    return { embed: e, components: navRow(2) };
  }

  if (p === 3) {
    const e = embed({
      title: `${ce('business', '🏢')} Business, offices & the market`,
      desc: `Turn Clovers into systems. A company earns while you sleep, an office makes it worth more, and a collection of real things can rise in value without you touching it.`,
      color: C.gold,
      fields: [
        { name: `${ce('business', '🏢')} Your own company`, value: `${INDUSTRIES.length} industries, from a food truck to an AI lab and an aerospace corporation. \`${prefix}biz create <industry> <name>\`, then \`${prefix}biz collect\`. Upgrade, open branches, hire staff and players, run \`${prefix}biz marketing\`, read \`${prefix}biz report\`.` },
        { name: `${ce('store', '🏠')} Offices & rooms`, value: `Everyone gets a free **${OFFICE_TIERS[0]!.name}**. Upgrade up to **${OFFICE_TIERS[OFFICE_TIERS.length - 1]!.name}** for a company revenue bonus, more furniture slots and extra staff slots. Buy ${FURNITURE.length} furniture pieces and place them with \`${prefix}office place <item>\`. \`${prefix}office\` renders your room with you in it.` },
        { name: `${ce('market', '📈')} Market & collectibles`, value: `${STOCK_SEED.length} stocks, commodities and tokens tick every 10 minutes (\`${prefix}market\`). Separately, **${COLLECTIBLES.length} collectibles** (vintage digicams, AI chips, plush cats, gold bullion, vinyl, sneakers) have their own live value curves — some rise, some fall, some swing. \`${prefix}collect\` to browse, \`${prefix}collect buy digicam\` to own one.` },
        { name: 'Auctions, trades & world events', value: `Live auctions sell collectibles and rare lots every few minutes (\`${prefix}bid <amount>\` or the **Quick Bid** button). Trade your things with other players: \`${prefix}trade @user give 5000 want digicam\`. Watch for treasure drops, festivals and flash sales with \`${prefix}events\`.` },
      ],
      footer,
    });
    return { embed: e, components: navRow(3) };
  }

  if (p === 4) {
    const e = embed({
      title: `${ce('pet', '🐾')} Your cat, your room, your family`,
      desc: `Clover World is the softer side of the valley. A small white low-poly cat, a room to fill, people to love.`,
      color: C.pink,
      fields: [
        { name: `${ce('heart', '🐱')} Your Clover Cat`, value: `\`${prefix}look\` renders your cat. Buy outfits, hats, headphones and charms in \`${prefix}shop cosmetics\`, then \`${prefix}equip <item>\`. You can also dress it and design your office in 3D on the website: **${site}/world** — type \`${prefix}link\` for a one-time login code.` },
        { name: `${ce('business', '🛋️')} Office designer`, value: `Pick wall and floor themes, place furniture, upgrade the building. Changes made on the website show up in Discord right away.` },
        { name: `${ce('heart', '💍')} Relationships`, value: `\`${prefix}marry @user\` (5,000 🍀 wedding), \`${prefix}adopt @user\` at level 5, \`${prefix}family\` to see your tree, \`${prefix}divorce\` if it ends. \`${prefix}hug\` and \`${prefix}pat\` are free.` },
        { name: `${ce('pet', '🐾')} Pets & games`, value: `Adopt a ${PET_SPECIES.map((s) => s.name).join(', ')} with \`${prefix}pet adopt\`. Play \`${prefix}blackjack\`, \`${prefix}highlow\`, \`${prefix}roulette\`, \`${prefix}trivia\`, \`${prefix}fish\` and branching \`${prefix}quest\` stories.` },
        { name: `${ce('secret', '🤫')} Secret words`, value: `There are ${SECRET_CODES.length} hidden words. Say one **three times anywhere in chat** to unlock a prize. \`${prefix}codes\` shows hints and your progress.` },
      ],
      footer,
    });
    return { embed: e, components: navRow(4) };
  }

  // last page
  const e = embed({
    title: `${ce('leaf')} You're set`,
    desc: `*${pickLine(NARRATOR.onboarding)}*\n\nEverything else lives in \`${prefix}help\` and the field guide at ${site}. The valley remembers what you do — so go and do something small first.\n\n**Day one checklist:**`,
    color: C.gold,
    fields: [
      { name: 'Get paid', value: `\`${prefix}daily\`\n\`${prefix}jobs\`\n\`${prefix}apply paper_round\`\n\`${prefix}work\``, inline: true },
      { name: 'Get cute', value: `\`${prefix}equip fit_black\`\n\`${prefix}look\`\n\`${prefix}link\`\n\`${prefix}office\``, inline: true },
      { name: 'Get stuff', value: `\`${prefix}collect\`\n\`${prefix}events\`\n\`${prefix}shop cosmetics\`\n\`${prefix}family\``, inline: true },
    ],
    footer: 'Reopen this tour any time with start.',
  });
  return { embed: e, components: navRow(5) };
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
      new ButtonBuilder().setCustomId('onboard:skip').setLabel('Not now').setStyle(ButtonStyle.Secondary),
    );
    const e = embed({
      title: `${ce('leaf')} New here?`,
      desc: `Type \`${prefix}start\` (or press the button) to learn how Clover works and claim a free starter kit: **${fmt(STARTER_KIT.cash)} 🍀**, a coffee, a Luck potion, a Clover Crate and a Black Tee for your cat.`,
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
