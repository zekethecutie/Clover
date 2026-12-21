import { EmbedBuilder } from 'discord.js';
import type { AttachmentBuilder } from 'discord.js';
import { config } from '../config.js';

export const C = {
  green: 0x2ecc71,
  darkGreen: 0x14532d,
  gold: 0xf1c40f,
  red: 0xe74c3c,
  blue: 0x3498db,
  purple: 0x9b59b6,
  slate: 0x23272a,
  teal: 0x1abc9c,
  orange: 0xe67e22,
  pink: 0xeb459e,
  gray: 0x95a5a6,
} as const;

export const RARITY_COLOR: Record<string, number> = {
  common: C.gray,
  uncommon: C.green,
  rare: C.blue,
  epic: C.purple,
  legendary: C.gold,
};

export const RARITY_LABEL: Record<string, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

export function fmt(n: number, decimals = 0): string {
  return Number(n).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function clv(n: number): string {
  return `${fmt(n)} ${config.currency}`;
}

export function signed(n: number): string {
  return `${n >= 0 ? '+' : ''}${fmt(n)}`;
}

export function pct(n: number, decimals = 1): string {
  return `${n >= 0 ? '+' : ''}${n.toFixed(decimals)}%`;
}

export function bar(value: number, max: number, size = 12): string {
  const ratio = max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));
  const filled = Math.round(ratio * size);
  return `${'█'.repeat(filled)}${'░'.repeat(size - filled)}`;
}

export function truncate(text: string, max = 100): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function titleCase(text: string): string {
  return text
    .split(/[_ -]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ');
}

export interface EmbedOpts {
  title?: string;
  desc?: string;
  color?: number;
  fields?: { name: string; value: string; inline?: boolean }[];
  footer?: string;
  thumbnail?: string;
  image?: string;
  author?: { name: string; iconURL?: string };
  banner?: AttachmentBuilder;
}

export function embed(opts: EmbedOpts): EmbedBuilder {
  const e = new EmbedBuilder();
  if (opts.title) e.setTitle(opts.title);
  if (opts.desc) e.setDescription(opts.desc);
  e.setColor(opts.color ?? C.green);
  if (opts.fields?.length) e.addFields(opts.fields);
  e.setFooter({ text: `🍀 ${config.botName}${opts.footer ? ` • ${opts.footer}` : ''}` });
  e.setTimestamp(new Date());
  if (opts.thumbnail) e.setThumbnail(opts.thumbnail);
  if (opts.author) e.setAuthor(opts.author);
  if (opts.banner) {
    e.setImage('attachment://banner.png');
  } else if (opts.image) {
    e.setImage(opts.image);
  }
  return e;
}

export const ok = (title: string, desc?: string, footer?: string) =>
  embed({ title: `✅ ${title}`, desc, color: C.green, footer });

export const err = (text: string) =>
  embed({ title: '❌ Nope', desc: text, color: C.red });

export const info = (title: string, desc?: string) =>
  embed({ title, desc, color: C.blue });

export const Tip = {
  work: 'Each shift pays more as you level up your job. Never skip a shift you already started.',
  bank: 'Money in the bank earns interest and cannot be stolen. Keep your wallet light.',
  invest: 'Diversify. One stock is a gamble; ten stocks is a portfolio.',
  fees: 'Every trade has a 1% fee. Trade less, think more.',
  biz: 'Revenue minus costs is profit. Upgrade only when your business runs at a profit.',
  luck: 'Luck improves your odds in gambling, fishing and rare finds at work.',
  loan: 'Loans charge daily interest. Miss a payment and your credit score drops.',
  daily: 'Your daily streak raises your reward. Log in every day to keep it alive.',
  gamble: 'Only gamble what you can afford to lose. Set a limit before you start.',
};
