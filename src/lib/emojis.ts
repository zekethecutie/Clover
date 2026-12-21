/**
 * Custom pixel emojis for Discord.
 *
 * Clover's pixel icon set (Pixelarticons, MIT) is uploaded once as Discord application
 * emojis named clv_<alias>. Commands use ce('coin', '🪙') to get <:clv_coin:123…>, or the
 * unicode fallback if the emojis have not been registered (for example before login).
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Client } from 'discord.js';
import { APP_EMOJI_PREFIX, PIXEL_ICONS, findPixelIcon } from '../data/pixelIcons.js';

interface EmojiEntry {
  /** <:clv_coin:123456> — for message text and embeds */
  ref: string;
  /** clv_coin:123456 — for message.react() and button setEmoji() */
  nameId: string;
  fallback: string;
}

const map = new Map<string, EmojiEntry>();

/** Register any missing application emojis. Called once when the bot is ready. */
export async function ensureAppEmojis(client: Client): Promise<number> {
  const app = client.application;
  if (!app) return 0;
  let existing: Map<string, { id: string; name: string | null }>;
  try {
    existing = (await app.emojis.fetch()) as unknown as Map<string, { id: string; name: string | null }>;
  } catch (e) {
    console.warn('[emojis] could not list application emojis:', e instanceof Error ? e.message : e);
    return 0;
  }
  const byName = new Map<string, { id: string; name: string | null }>();
  for (const e of existing.values()) if (e.name) byName.set(e.name, e);

  let registered = 0;
  let created = 0;
  for (const icon of PIXEL_ICONS) {
    if (!icon.appEmoji) continue;
    const name = `${APP_EMOJI_PREFIX}${icon.alias}`;
    let emoji = byName.get(name);
    if (!emoji) {
      const file = path.join(process.cwd(), 'assets', 'icons', 'emoji', `${icon.alias}.png`);
      if (!fs.existsSync(file)) continue;
      try {
        const made = await app.emojis.create({ attachment: file, name });
        emoji = { id: made.id, name: made.name };
        created++;
      } catch (e) {
        console.warn(`[emojis] could not create ${name}:`, e instanceof Error ? e.message : e);
        continue;
      }
    }
    if (emoji) {
      map.set(icon.alias, { ref: `<:${emoji.name}:${emoji.id}>`, nameId: `${emoji.name}:${emoji.id}`, fallback: icon.fallback });
      registered++;
    }
  }
  if (created > 0) console.log(`🎨 Registered ${created} new pixel emojis (${registered} ready)`);
  return registered;
}

/** Inline emoji for embed text and messages, e.g. ce('coin'). */
export function ce(alias: string, fallback?: string): string {
  const hit = map.get(alias);
  if (hit) return hit.ref;
  return fallback ?? findPixelIcon(alias)?.fallback ?? '';
}

/** Emoji for button setEmoji() and message.react(). */
export function ceBtn(alias: string): string {
  const hit = map.get(alias);
  if (hit) return hit.nameId;
  return findPixelIcon(alias)?.fallback ?? '';
}

/** Emoji-aware reaction helper: reacts with the custom emoji when it exists, else the unicode one. */
export async function reactAlias(message: { react: (emoji: string) => Promise<unknown> } | null | undefined, alias: string): Promise<void> {
  if (!message) return;
  try {
    await message.react(ceBtn(alias));
  } catch {
    /* missing permissions or already reacted */
  }
}

export function hasAppEmojis(): boolean {
  return map.size > 0;
}
