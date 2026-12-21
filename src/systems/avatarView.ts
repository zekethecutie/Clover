import crypto from 'node:crypto';
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  type ButtonInteraction,
  type StringSelectMenuInteraction,
} from 'discord.js';
import { ITEMS } from '../data/items.js';
import { FUR_COLORS, WEAR_SLOTS, officeTheme, furColor } from '../data/offices.js';
import { config } from '../config.js';
import { renderCatPng, type EquippedLook } from '../lib/lowpoly.js';
import { ce } from '../lib/emojis.js';
import { C, embed } from '../lib/theme.js';
import { getInventory, getStats, getUser, saveUser } from '../lib/state.js';
import { getEquipped, setEquipped } from './offices.js';

function siteUrl(path = ''): string {
  return `${config.publicUrl.replace(/\/+$/, '')}${path}`;
}

function isHappy(u: { stats: string }): boolean {
  const st = getStats(u as any) as Record<string, unknown>;
  return Number(st.cat_happy ?? 0) === 1;
}

/** Build the interactive "Clover Cat" message: image + wardrobe menu + quick buttons. */
export function buildLookPayload(u: any, name: string, note?: string) {
  const eq = getEquipped(u);
  const inv = getInventory(u);
  const uid = u.user_id as string;
  const png = renderCatPng({
    equipped: eq,
    name: name.slice(0, 16),
    title: `${furColor(eq.fur).replace('#', '')} · clover world`,
    happy: isHappy(u),
    bg: 'bath',
  });
  const file = new AttachmentBuilder(png, { name: 'banner.png' });

  const owned = Object.values(ITEMS)
    .filter((i) => i.type === 'cosmetic' && i.slot && i.slot !== 'office' && (inv[i.key] ?? 0) > 0)
    .sort((a, b) => WEAR_SLOTS.findIndex((s) => s.id === a.slot) - WEAR_SLOTS.findIndex((s) => s.id === b.slot));
  const options = owned.slice(0, 25).map((item) => ({
    label: `${WEAR_SLOTS.find((s) => s.id === item.slot)?.label ?? item.slot}: ${item.name}`.slice(0, 100),
    value: item.key,
    description: (item.desc ?? '').replace(/\s+/g, ' ').slice(0, 60),
    default: eq[item.slot as keyof EquippedLook] === item.key,
  }));

  const components: any[] = [];
  if (options.length) {
    components.push(
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`look:wear:${uid}`)
          .setPlaceholder('Dress up: pick a cosmetic to wear or take off')
          .setMinValues(1)
          .setMaxValues(1)
          .addOptions(options),
      ),
    );
  }
  components.push(
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`look:fur:${uid}:-1`).setLabel('Fur ◀').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`look:fur:${uid}:1`).setLabel('Fur ▶').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`look:mood:${uid}`).setLabel(isHappy(u) ? 'Calm mood' : 'Happy mood').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`look:random:${uid}`).setLabel('Surprise me').setEmoji('🎲').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`look:clear:${uid}`).setLabel('Take all off').setStyle(ButtonStyle.Danger),
    ),
  );
  components.push(
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setLabel('Open Clover World').setStyle(ButtonStyle.Link).setURL(siteUrl('/world')),
    ),
  );

  const eqLines = WEAR_SLOTS.map((s) => {
    const it = eq[s.id] ? ITEMS[eq[s.id]!] : undefined;
    return `${it ? it.icon : '▫️'} **${s.label}:** ${it ? it.name : '—'}`;
  }).join(' · ');
  const furLabel = FUR_COLORS.find((f) => f.id === (eq.fur ?? 'white'))?.label ?? 'Cloud White';

  const e = embed({
    title: `${ce('pet', '🐾')} ${name}'s Clover Cat`,
    desc:
      (note ? `${note}\n\n` : '') +
      `This is your Toro-style low-poly companion. Use the **menu** to dress up, the **buttons** to change fur and mood, or **Surprise me** for a random look.\n\n` +
      `**Fur:** ${furLabel} · **Mood:** ${isHappy(u) ? 'Happy' : 'Sleepy calm'}\n${eqLines}`,
    color: C.pink,
    banner: file,
    footer: 'Clover World · team up on the website with `link`',
  });
  return { embeds: [e], files: [file], components };
}

function rerender(u: any, name: string, note: string) {
  return buildLookPayload(u, name, note);
}

async function respond(i: ButtonInteraction | StringSelectMenuInteraction, payload: any): Promise<void> {
  await i.update({ embeds: payload.embeds, files: payload.files, components: payload.components });
}

/** Handle buttons and the wardrobe select menu attached to the `look` message. */
export async function handleLook(i: ButtonInteraction | StringSelectMenuInteraction): Promise<void> {
  const parts = i.customId.split(':');
  const action = parts[1];
  const ownerId = parts[2] ?? '';
  if (i.user.id !== ownerId) {
    await i.reply({ content: 'This is not your cat. Run `look` to open your own wardrobe.', ephemeral: true });
    return;
  }
  const u = getUser(ownerId);
  const name = (i.user.displayName ?? i.user.username ?? 'Player').slice(0, 16);
  const eq = { ...getEquipped(u) };
  let note = '';

  if (action === 'wear' && i.isStringSelectMenu()) {
    const key = i.values[0] ?? '';
    const item = ITEMS[key];
    if (!item || item.type !== 'cosmetic' || !item.slot) {
      await i.reply({ content: 'That item is not a wearable.', ephemeral: true });
      return;
    }
    if (eq[item.slot as keyof EquippedLook] === key) {
      delete eq[item.slot as keyof EquippedLook];
      note = `Took off **${item.name}**.`;
    } else {
      eq[item.slot as keyof EquippedLook] = key;
      note = `Wearing **${item.icon} ${item.name}** (${WEAR_SLOTS.find((s) => s.id === item.slot)?.label}).`;
    }
  } else if (action === 'fur') {
    const dir = Number(parts[3] ?? 1) || 1;
    const idx = Math.max(0, FUR_COLORS.findIndex((f) => f.id === (eq.fur ?? 'white')));
    const next = FUR_COLORS[(idx + dir + FUR_COLORS.length) % FUR_COLORS.length]!;
    eq.fur = next.id;
    note = `Fur changed to **${next.label}**.`;
  } else if (action === 'mood') {
    const st = getStats(u) as Record<string, unknown>;
    const now = Number(st.cat_happy ?? 0) === 1;
    st.cat_happy = now ? 0 : 1;
    u.stats = JSON.stringify(st);
    note = now ? 'Your cat calms down and gets sleepy.' : 'Your cat is happy to see you!';
  } else if (action === 'random') {
    const inv = getInventory(u);
    const furs = FUR_COLORS.map((f) => f.id);
    eq.fur = furs[crypto.randomInt(furs.length)]!;
    const bySlot = new Map<string, string[]>();
    for (const item of Object.values(ITEMS)) {
      if (item.type !== 'cosmetic' || !item.slot || item.slot === 'office') continue;
      if ((inv[item.key] ?? 0) < 1) continue;
      const arr = bySlot.get(item.slot) ?? [];
      arr.push(item.key);
      bySlot.set(item.slot, arr);
    }
    for (const s of WEAR_SLOTS) {
      const arr = bySlot.get(s.id);
      if (arr && arr.length && crypto.randomInt(100) < 65) {
        eq[s.id] = arr[crypto.randomInt(arr.length)]!;
      } else {
        delete eq[s.id];
      }
    }
    note = 'Surprise look! New fur, new fits, new main-character energy.';
  } else if (action === 'clear') {
    for (const s of WEAR_SLOTS) delete eq[s.id];
    note = 'Everything taken off. Just a cat and their own fur.';
  } else {
    await i.reply({ content: 'Unknown action.', ephemeral: true });
    return;
  }

  setEquipped(u, eq as any);
  saveUser(u);
  const payload = rerender(u, name, note);
  await respond(i, payload);
}

/** Exported for tests and the website preview. */
export function lookPreviewEquipped(u: any): EquippedLook {
  return getEquipped(u);
}

export { officeTheme };
