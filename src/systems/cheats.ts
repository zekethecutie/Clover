import type { Message } from 'discord.js';
import { all, get, run } from '../db.js';
import { SECRET_CODES, type SecretCodeDef } from '../data/secrets.js';
import { ITEMS } from '../data/items.js';
import { addEffect, addItem, addMoney, addXP, getUser, incStat, saveUser } from '../lib/state.js';
import { makeBanner } from '../lib/banner.js';
import { C, embed, fmt } from '../lib/theme.js';
import { announceEvent } from './events.js';

function wordRegex(code: string): RegExp {
  // lookarounds so consecutive words on one line all count ("stonks stonks stonks" = 3)
  return new RegExp(`(?<![a-z0-9_])${code}(?![a-z0-9_])`, 'gi');
}

export interface SecretProgress {
  def: SecretCodeDef;
  count: number;
  claimed: boolean;
}

export function secretProgress(userId: string): SecretProgress[] {
  const rows = all<{ code: string; count: number; claimed_at: number }>('SELECT code, count, claimed_at FROM secret_codes WHERE user_id = ?', userId);
  const byCode = new Map(rows.map((r) => [r.code, r]));
  return SECRET_CODES.map((def) => {
    const row = byCode.get(def.code);
    return { def, count: Math.min(def.needed, row?.count ?? 0), claimed: !!row?.claimed_at };
  });
}

/**
 * Listen to every guild message. If a secret word is typed 3 times in total (anywhere),
 * it unlocks a one-time reward for that user.
 */
export async function trackSecretCodes(message: Message): Promise<void> {
  if (message.author.bot) return;
  const content = (message.content ?? '').toLowerCase();
  if (!content || content.length > 500) return;
  if (!SECRET_CODES.some((c) => content.includes(c.code))) return;

  for (const def of SECRET_CODES) {
    if (!content.includes(def.code)) continue;
    const matches = content.match(wordRegex(def.code));
    const hits = matches ? Math.min(def.needed, matches.length) : 0;
    if (!hits) continue;
    const row = get<{ count: number; claimed_at: number }>('SELECT count, claimed_at FROM secret_codes WHERE user_id = ? AND code = ?', message.author.id, def.code);
    if (row?.claimed_at) continue; // already unlocked — stay quiet
    const newCount = (row?.count ?? 0) + hits;
    if (newCount < def.needed) {
      run(
        `INSERT INTO secret_codes (user_id, code, count, claimed_at) VALUES (?, ?, ?, 0)
         ON CONFLICT(user_id, code) DO UPDATE SET count = excluded.count`,
        message.author.id,
        def.code,
        newCount,
      );
      continue;
    }
    run(
      `INSERT INTO secret_codes (user_id, code, count, claimed_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, code) DO UPDATE SET count = excluded.count, claimed_at = excluded.claimed_at`,
      message.author.id,
      def.code,
      newCount,
      Date.now(),
    );
    await grantSecret(message, def);
  }
}

async function grantSecret(message: Message, def: SecretCodeDef): Promise<void> {
  const u = getUser(message.author.id);
  const r = def.reward;
  const parts: string[] = [];
  if (r.cash) {
    addMoney(u, r.cash, 'secret_code', `Secret code: ${def.code}`);
    parts.push(`**${fmt(r.cash)} 🍀**`);
  }
  for (const [key, qty] of r.items ?? []) {
    addItem(u, key, qty);
    parts.push(`${ITEMS[key]?.icon ?? '🎁'} **${ITEMS[key]?.name ?? key}** x${qty}`);
  }
  for (const eff of r.effects ?? []) {
    addEffect(u, { id: def.code, name: eff.name, stat: eff.stat, value: eff.value, icon: eff.icon }, eff.durationMs);
    parts.push(`${eff.icon} ${eff.label}`);
  }
  if (r.permanentLuck) {
    u.attr_luck += r.permanentLuck;
    parts.push(`🍀 **+${r.permanentLuck} permanent Luck**`);
  }
  if (r.title) {
    u.title = r.title;
    parts.push(`🏷️ Title: **${r.title}**`);
  }
  if (r.xp) {
    const res = addXP(u, r.xp);
    parts.push(`+${fmt(res.gained)} XP`);
  }
  incStat(u, 'secret_codes_found');
  saveUser(u);

  const banner = makeBanner(def.big ? 'THE VAULT OPENS' : 'SECRET UNLOCKED', def.name, def.big ? 'gold' : 'purple', def.big ? `+${fmt(r.cash ?? 0)}` : 'x3 WHISPERED');
  const e = embed({
    title: `${def.big ? '👑' : '🤫'} ${def.name} — secret code unlocked!`,
    desc: `${def.reveal}\n\n<@${message.author.id}> said the word three times. The valley listened.\n\n**Rewards:** ${parts.join(' • ')}\n\n*You: "Wait, that actually worked?" The narrator: "It always does, on the third time."*`,
    color: def.big ? C.gold : C.purple,
    footer: def.big ? 'The biggest secret in Clover Valley' : 'Your secret words are listed in `codes`',
    banner,
  });
  if (message.channel.isTextBased() && 'send' in message.channel) {
    await (message.channel as any).send({ embeds: [e], files: [banner] }).catch(() => null);
  }
  if (def.big) {
    await announceEvent(
      'THE VAULT WORD WAS SPOKEN',
      `${message.author.username} opened the vault`,
      `${def.reveal}\n\nSomewhere in the valley, <@${message.author.id}> just unlocked **${def.name}**. The legend is real.`,
      'gold',
      C.gold,
      'LEGEND',
    );
  }
}
