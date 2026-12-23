import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  TextChannel,
  type Client,
  type Message,
  type MessageActionRowComponentBuilder,
} from 'discord.js';
import { config } from '../config.js';
import { all, get, kvGet, kvSet, run } from '../db.js';
import type { GuildRow, UserRow, WorldEventRow } from '../types.js';
import { ITEMS } from '../data/items.js';
import { COLLECTIBLES, findCollectible } from '../data/collectibles.js';
import { collectibleValue } from './collectValue.js';
import { addCollectible } from './collectibles.js';
import { pick, rfloat, rnd, weighted } from '../lib/rng.js';
import { MINUTE } from '../lib/time.js';
import { addItem, addMoney, addXP, getGuild, incStat, saveUser } from '../lib/state.js';
import { C, clv, embed, fmt } from '../lib/theme.js';
import { NARRATOR, pickLine } from '../lib/narrator.js';

let client: Client | null = null;
export function setDropsClient(c: Client | null): void {
  client = c;
}

// ---------------------------------------------------------------- types

export type DropKind = 'stash' | 'crate' | 'collectible' | 'clover' | 'trap';

export interface DropReward {
  kind: 'cash' | 'item' | 'collectible' | 'trap';
  amount: number;
  key?: string;
}

export interface DropData {
  kind: DropKind;
  reward: DropReward;
  title: string;
  text: string;
  color: number;
  guildId: string | null;
  channelId: string | null;
  messageId: string | null;
  prefix: string;
  world: boolean;
  rainId?: string;
  slots: number;
  claims: { userId: string; at: number }[];
  claimed: boolean;
}

export interface DropEvent {
  id: number;
  endsAt: number;
  data: DropData;
}

type Payload = { embeds: any[]; components?: any[] };

const DROP_ITEMS = ['clover_crate', 'mystery_box', 'luck_potion', 'fortune_potion', 'speed_potion', 'gold_bar'];
const DROP_SPOTS = [
  'washed up on the shore of Clover Lake',
  'left on the steps of the bank',
  "dropped outside McClover's",
  'hidden under the old oak tree',
  'sitting in the middle of the town square',
  'fallen off the back of a delivery truck',
];

function parseDrop(row: WorldEventRow): DropEvent {
  let data: Partial<DropData> = {};
  try {
    data = JSON.parse(row.data);
  } catch {
    /* old or broken row */
  }
  return {
    id: row.id,
    endsAt: row.ends_at,
    data: {
      kind: data.kind ?? 'stash',
      reward: data.reward ?? { kind: 'cash', amount: 1500 },
      title: data.title ?? 'Treasure Drop!',
      text: data.text ?? row.description,
      color: data.color ?? C.teal,
      guildId: data.guildId ?? null,
      channelId: data.channelId ?? null,
      messageId: data.messageId ?? null,
      prefix: data.prefix ?? config.defaultPrefix,
      world: !!data.world,
      rainId: data.rainId,
      slots: Math.max(1, Number(data.slots ?? 1)),
      claims: Array.isArray(data.claims) ? data.claims : (data as any).claimedBy ? [{ userId: String((data as any).claimedBy), at: row.ends_at }] : [],
      claimed: !!data.claimed,
    },
  };
}

function isOpen(d: DropEvent, now: number): boolean {
  if (d.endsAt <= now) return false;
  if (d.data.claims.length >= d.data.slots) return false;
  return true;
}

/** All grab drops that can still be claimed. */
export function listActiveDrops(now = Date.now()): DropEvent[] {
  const rows = all<WorldEventRow>("SELECT * FROM world_events WHERE type = 'drop' AND ends_at > ? ORDER BY id DESC", now);
  return rows.map(parseDrop).filter((d) => isOpen(d, now));
}

/** Latest unclaimed drop (compat helper used by `events` and the old button). */
export function activeDrop(now = Date.now(), channelId?: string | null): DropEvent | undefined {
  const drops = listActiveDrops(now);
  if (channelId) {
    const here = drops.find((d) => d.data.channelId === channelId);
    if (here) return here;
  }
  return drops[0];
}

export function hasActiveWorldDrop(now = Date.now()): boolean {
  return listActiveDrops(now).some((d) => d.data.world);
}

/** Latest world drop per guild for tests / diagnostics. */
export function createDropRow(opts: {
  guildId: string | null;
  channelId: string | null;
  prefix?: string;
  kind?: DropKind;
  world?: boolean;
  slots?: number;
  rainId?: string;
  rewardOverride?: DropReward;
  now?: number;
  expiresInMs?: number;
}): DropEvent {
  const now = opts.now ?? Date.now();
  const kind = opts.kind ?? 'stash';
  const prefix = opts.prefix ?? config.defaultPrefix;
  const template = rollDrop(kind, prefix);
  const reward = opts.rewardOverride ?? template.reward;
  const text = opts.rewardOverride && kind !== 'trap'
    ? `A drop containing **${rewardLabel(reward)}** landed here! Quick, use \`${prefix}grab\` before someone else takes it!`
    : template.text;
  const data: DropData = {
    kind,
    reward,
    title: template.title,
    text,
    color: template.color,
    guildId: opts.guildId,
    channelId: opts.channelId,
    messageId: null,
    prefix,
    world: !!opts.world,
    rainId: opts.rainId,
    slots: Math.max(1, opts.slots ?? 1),
    claims: [],
    claimed: false,
  };
  const expires = now + (opts.expiresInMs ?? (kind === 'trap' ? 45_000 : 60_000));
  const res = run(
    'INSERT INTO world_events (type, title, description, data, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    'drop',
    template.title,
    text,
    JSON.stringify(data),
    now,
    expires,
    now,
  );
  return { id: res.lastId, endsAt: expires, data };
}

function rewardLabel(r: DropReward): string {
  if (r.kind === 'cash') return `${fmt(r.amount)} 🍀`;
  if (r.kind === 'item') return `${ITEMS[r.key ?? '']?.icon ?? '🎁'} **${ITEMS[r.key ?? '']?.name ?? r.key}**`;
  if (r.kind === 'collectible') {
    const def = findCollectible(r.key ?? '');
    return `${def?.icon ?? '🗃️'} **${def?.name ?? r.key}**`;
  }
  return 'a little trouble';
}

// ---------------------------------------------------------------- drop templates

interface DropTemplate {
  title: string;
  text: string;
  reward: DropReward;
  color: number;
}

function randomCollectibleKey(): string {
  const weightOf = (rarity: string) => (rarity === 'common' ? 55 : rarity === 'uncommon' ? 25 : rarity === 'rare' ? 12 : rarity === 'epic' ? 5 : 2);
  return weighted(COLLECTIBLES.map((c) => [c.key, weightOf(c.rarity)] as [string, number]));
}

export function rollDrop(kind: DropKind, prefix: string): DropTemplate {
  const cmd = `\`${prefix}grab\``;
  if (kind === 'crate') {
    const key = weighted([
      ['clover_crate', 45],
      ['mystery_box', 25],
      ['luck_potion', 15],
      ['fortune_potion', 10],
      ['speed_potion', 10],
      ['gold_bar', 4],
    ] as [string, number][]);
    const item = ITEMS[key]!;
    return {
      title: '📦 Crate on the loose!',
      text: `A delivery truck hit a pothole outside McClover's and a crate bounced out — ${item.icon} **${item.name}**! Quick, use ${cmd} before someone snags it!`,
      reward: { kind: 'item', key, amount: 1 },
      color: C.teal,
    };
  }
  if (kind === 'collectible') {
    const key = randomCollectibleKey();
    const def = findCollectible(key)!;
    return {
      title: '🗃️ Rare find!',
      text: `Someone left a ${def.icon} **${def.name}** on a bench! Quick, use ${cmd} before the pigeons get it!`,
      reward: { kind: 'collectible', key, amount: 1 },
      color: C.purple,
    };
  }
  if (kind === 'clover') {
    return {
      title: '🌟 Golden Clover!',
      text: `A **Golden Clover** is spinning on the pavement! Quick, use ${cmd} before it blows away!`,
      reward: { kind: 'cash', amount: rnd(6000, 15000) },
      color: C.gold,
    };
  }
  if (kind === 'trap') {
    return {
      title: '💣 Suspicious bag…',
      text: `A suspicious briefcase is ticking on the ground... use ${cmd} if you dare!`,
      reward: { kind: 'trap', amount: rnd(350, 1400) },
      color: C.red,
    };
  }
  return {
    title: '💸 Cash stash!',
    text: `Did you see that fancy CEO drop their cash stash? Quick, use ${cmd} before they notice!`,
    reward: { kind: 'cash', amount: rnd(1200, 5200) },
    color: C.green,
  };
}

function randomKind(): DropKind {
  return weighted<DropKind>([
    ['stash', 36],
    ['crate', 26],
    ['collectible', 10],
    ['clover', 4],
    ['trap', 11],
  ]);
}

// ---------------------------------------------------------------- posting

function grabButton(id: number): ActionRowBuilder<MessageActionRowComponentBuilder> {
  return new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`drop:grab:${id}`).setLabel('Grab!').setEmoji('🎁').setStyle(ButtonStyle.Success),
  );
}

function dropEmbed(d: DropData, endsAt: number, extra?: string): any {
  const left = Math.max(1, Math.round((endsAt - Date.now()) / 1000));
  const seconds = left > 0 ? `<t:${Math.floor(endsAt / 1000)}:R>` : 'soon';
  return embed({
    title: d.title,
    desc: `${d.text}${extra ? `\n\n${extra}` : ''}`,
    color: d.color,
    footer: d.slots > 1 ? `Several prizes up for grabs • ends ${seconds}` : `First to grab wins • ends ${seconds}`,
  });
}

async function sendToChannel(channelId: string, payload: Payload): Promise<Message | null> {
  if (!client) return null;
  try {
    const ch: any = await client.channels.fetch(channelId).catch(() => null);
    if (!ch || typeof ch.send !== 'function') return null;
    return (await ch.send(payload)) as Message;
  } catch {
    return null;
  }
}

async function postDrop(drop: DropEvent): Promise<void> {
  if (drop.data.channelId) {
    const msg = await sendToChannel(drop.data.channelId, {
      embeds: [dropEmbed(drop.data, drop.endsAt)],
      components: [grabButton(drop.id)],
    });
    if (msg) {
      drop.data.messageId = msg.id;
      run('UPDATE world_events SET data = ? WHERE id = ?', JSON.stringify(drop.data), drop.id);
    }
  }
}

async function editClaimed(drop: DropEvent): Promise<void> {
  if (!client || !drop.data.channelId || !drop.data.messageId) return;
  try {
    const ch: any = await client.channels.fetch(drop.data.channelId).catch(() => null);
    if (!ch || typeof ch.messages?.fetch !== 'function') return;
    const msg: Message | undefined = await ch.messages.fetch(drop.data.messageId).catch(() => undefined);
    if (!msg) return;
    const winners = [...new Set(drop.data.claims.map((c) => c.userId))];
    const names = winners.map((id) => `<@${id}>`).join(', ');
    await msg.edit({
      embeds: [
        embed({
          title: `${drop.data.title} — grabbed!`,
          desc: `${drop.data.text}\n\n**Claimed by** ${names}. Better luck on the next one!`,
          color: C.slate,
        }),
      ],
      components: [],
    });
  } catch {
    /* message deleted or no permission */
  }
}

// ---------------------------------------------------------------- claiming

/** True when this user already caught a parcel from the same rain (including parcels that are now closed). */
function rainClaimedBy(rainId: string, userId: string, now: number): boolean {
  const rows = all<WorldEventRow>("SELECT * FROM world_events WHERE type = 'drop' AND starts_at > ?", now - 10 * MINUTE);
  for (const row of rows) {
    const ev = parseDrop(row);
    if (ev.data.rainId === rainId && ev.data.claims.some((c) => c.userId === userId)) return true;
  }
  return false;
}

export interface ClaimResult {
  ok: boolean;
  title: string;
  text: string;
  color: number;
  trap?: boolean;
  drop?: DropEvent;
}

export function claimDrop(
  u: UserRow,
  opts: { channelId?: string | null; guildId?: string | null; dropId?: number; now?: number } = {},
): ClaimResult {
  const now = opts.now ?? Date.now();
  const drops = listActiveDrops(now);
  let drop: DropEvent | undefined;
  if (opts.dropId) {
    drop = drops.find((d) => d.id === opts.dropId);
  } else {
    if (opts.channelId) drop = drops.find((d) => d.data.channelId === opts.channelId);
    if (!drop && opts.guildId) drop = drops.find((d) => d.data.guildId === opts.guildId);
    if (!drop && drops.length === 1) drop = drops[0];
  }
  if (!drop) {
    return {
      ok: false,
      title: '🎁 Nothing to grab',
      text: 'No drop is here right now. Keep chatting — cash stashes and crates fall in active channels every few minutes! Watch `events`.',
      color: C.gray,
    };
  }
  const d = drop.data;
  if (d.rainId && rainClaimedBy(d.rainId, u.user_id, now)) {
    return { ok: false, title: '☔ One parcel per person', text: 'You already caught a parcel from this rain!', color: C.gray };
  }
  if (d.claims.some((c) => c.userId === u.user_id)) {
    return { ok: false, title: '🎁 Already grabbed', text: 'You already grabbed this drop.', color: C.gray };
  }

  const reward = d.reward;
  d.claims.push({ userId: u.user_id, at: now });
  const full = d.claims.length >= d.slots;
  if (full) {
    d.claimed = true;
    drop.endsAt = now;
    run('UPDATE world_events SET data = ?, ends_at = ? WHERE id = ?', JSON.stringify(d), now, drop.id);
    void editClaimed(drop);
  } else {
    run('UPDATE world_events SET data = ? WHERE id = ?', JSON.stringify(d), drop.id);
  }

  if (reward.kind === 'trap') {
    const fine = Math.min(u.wallet, Math.max(0, reward.amount));
    if (fine > 0) addMoney(u, -fine, 'drop_trap', 'Grabbed a suspicious briefcase');
    incStat(u, 'traps_grabbed');
    saveUser(u);
    return {
      ok: true,
      trap: true,
      title: '💸 Ouch!',
      text: `It was a tax bill! You paid **${clv(fine)}** for "mysterious fees". Better luck next time.`,
      color: C.red,
      drop,
    };
  }

  incStat(u, 'drops_claimed');
  addXP(u, 30);

  if (reward.kind === 'cash') {
    addMoney(u, reward.amount, 'drop', `Grabbed a ${d.kind} drop`);
    saveUser(u);
    return {
      ok: true,
      title: '🎁 You grabbed it!',
      text: `*${pickLine(NARRATOR.grabWon)}*\nYou grabbed the ${d.kind === 'clover' ? 'Golden Clover' : 'cash stash'} and found **${clv(reward.amount)}**! 🎉`,
      color: C.teal,
      drop,
    };
  }

  if (reward.kind === 'collectible') {
    const key = reward.key ?? COLLECTIBLES[0]!.key;
    addCollectible(u.user_id, key, 1, collectibleValue(key, now));
    saveUser(u);
    const def = findCollectible(key);
    return {
      ok: true,
      title: '🗃️ You grabbed it!',
      text: `*${pickLine(NARRATOR.grabWon)}*\nYou grabbed ${def?.icon ?? '🗃️'} **${def?.name ?? key}** and added it to your collection! See \`collect\`.`,
      color: C.purple,
      drop,
    };
  }

  const key = reward.key ?? 'clover_crate';
  addItem(u, key, reward.amount || 1);
  saveUser(u);
  return {
    ok: true,
    title: '📦 You grabbed it!',
    text: `*${pickLine(NARRATOR.grabWon)}*\nYou grabbed the crate and found ${ITEMS[key]?.icon ?? '🎁'} **${ITEMS[key]?.name ?? key}**! 🎉`,
    color: C.teal,
    drop,
  };
}

// ---------------------------------------------------------------- active channel memory

const activeChannels = new Map<string, { channelId: string; at: number }>();

export function noteActiveChannel(guildId: string, channelId: string): void {
  activeChannels.set(guildId, { channelId, at: Date.now() });
  if (activeChannels.size > 500) {
    const oldest = [...activeChannels.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) activeChannels.delete(oldest[0]);
  }
}

export function pickActiveChannel(): { guildId: string; channelId: string } | null {
  let best: [string, { channelId: string; at: number }] | null = null;
  for (const entry of activeChannels.entries()) {
    if (!best || entry[1].at > best[1].at) best = entry;
  }
  if (best) return { guildId: best[0], channelId: best[1].channelId };
  try {
    const saved = JSON.parse(kvGet('active_channels') ?? '{}') as Record<string, { channelId: string; at: number }>;
    const entries = Object.entries(saved);
    if (!entries.length) return null;
    entries.sort((a, b) => b[1].at - a[1].at);
    return { guildId: entries[0]![0], channelId: entries[0]![1].channelId };
  } catch {
    return null;
  }
}

export function flushActiveChannels(): void {
  if (!activeChannels.size) return;
  try {
    const saved = JSON.parse(kvGet('active_channels') ?? '{}') as Record<string, { channelId: string; at: number }>;
    for (const [gid, v] of activeChannels) {
      if (!saved[gid] || v.at > saved[gid]!.at) saved[gid] = v;
    }
    const entries = Object.entries(saved).sort((a, b) => b[1].at - a[1].at).slice(0, 200);
    kvSet('active_channels', JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------- chat drops (SlotBot style)

const lastChatDrop = new Map<string, number>();

function isCommandMessage(content: string): boolean {
  const t = content.trim().toLowerCase();
  if (!t) return false;
  if (t.startsWith('/')) return true;
  return t.startsWith(config.defaultPrefix.toLowerCase());
}

/** Called for each human message. May drop a cash stash / crate into this channel. */
export async function noteMessageForDrops(message: Message): Promise<boolean> {
  if (!message.guild || message.author.bot) return false;
  const guildId = message.guild.id;
  noteActiveChannel(guildId, message.channelId);

  const chance = Number(process.env.CHAT_DROP_CHANCE ?? 130);
  if (!Number.isFinite(chance) || chance <= 0) return false;
  if (!(message.channel instanceof TextChannel)) return false;

  const guildRow: GuildRow = getGuild(guildId);
  const prefix = guildRow.prefix || config.defaultPrefix;
  if (message.content.trim().toLowerCase().startsWith(prefix.toLowerCase())) return false;
  if (isCommandMessage(message.content)) return false;

  const now = Date.now();
  const minMs = Math.max(5, Number(process.env.CHAT_DROP_MIN_SECONDS ?? 75)) * 1000;
  if (now - (lastChatDrop.get(guildId) ?? 0) < minMs) return false;
  if (listActiveDrops(now).some((d) => d.data.channelId === message.channelId)) return false;
  // Slow down drops on weak guilds/abandoned channels: require a little recent chatter.
  if (Math.random() > 1 / chance) return false;

  lastChatDrop.set(guildId, now);
  const kind = randomKind();
  const drop = createDropRow({ guildId, channelId: message.channelId, prefix, kind, now });
  await postDrop(drop);
  return true;
}

/** Scheduled world drop: posts into event channels, or the most recently active chat channel. */
export async function spawnWorldDrops(now = Date.now()): Promise<number> {
  if (!client) return 0;
  if (hasActiveWorldDrop(now)) return 0;
  const targets: { guildId: string; channelId: string; prefix: string }[] = [];
  const guilds = all<GuildRow>("SELECT * FROM guilds WHERE event_channel IS NOT NULL AND event_channel != ''");
  for (const g of guilds.slice(0, 5)) {
    targets.push({ guildId: g.guild_id, channelId: g.event_channel!, prefix: g.prefix || config.defaultPrefix });
  }
  if (!targets.length) {
    const active = pickActiveChannel();
    if (active) {
      const g = getGuild(active.guildId);
      targets.push({ ...active, prefix: g.prefix || config.defaultPrefix });
    }
  }
  let posted = 0;
  for (const t of targets) {
    const kind = randomKind();
    const drop = createDropRow({ guildId: t.guildId, channelId: t.channelId, prefix: t.prefix, kind, world: true, now });
    await postDrop(drop);
    posted++;
  }
  return posted;
}

/** Backwards-compatible name used by the event scheduler. */
export async function spawnDrop(now = Date.now()): Promise<void> {
  await spawnWorldDrops(now);
}

// ---------------------------------------------------------------- rain

export async function spawnRain(opts: {
  guildId: string;
  channelId: string;
  prefix?: string;
  count?: number;
  rainId?: string;
  now?: number;
  world?: boolean;
}): Promise<number> {
  const now = opts.now ?? Date.now();
  const prefix = opts.prefix ?? config.defaultPrefix;
  const count = Math.max(1, Math.min(10, Math.round(opts.count ?? 5)));
  const rainId = opts.rainId ?? `rain_${opts.guildId}_${now}`;
  let posted = 0;
  for (let i = 0; i < count; i++) {
    const amount = rnd(350, 1600);
    const drop = createDropRow({
      guildId: opts.guildId,
      channelId: opts.channelId,
      prefix,
      kind: 'stash',
      world: !!opts.world,
      slots: 1,
      rainId,
      rewardOverride: { kind: 'cash', amount },
      now,
      expiresInMs: 2 * MINUTE,
    });
    drop.data.text = `☔ Clover rain! A parcel with **${fmt(amount)} 🍀** splashes down — one per person! Quick, use \`${prefix}grab\`!`;
    drop.data.title = '☔ Clover Rain!';
    run('UPDATE world_events SET description = ?, data = ? WHERE id = ?', drop.data.text, JSON.stringify(drop.data), drop.id);
    await postDrop(drop);
    posted++;
  }
  return posted;
}

// ---------------------------------------------------------------- heist

export interface HeistPlayer {
  id: string;
  stake: number;
}

export interface HeistData {
  guildId: string;
  channelId: string;
  hostId: string | null;
  stake: number;
  pot: number;
  players: HeistPlayer[];
  status: 'open' | 'done';
  result?: 'success' | 'fail' | 'cancelled';
  messageId?: string | null;
}

export interface HeistEvent {
  id: number;
  endsAt: number;
  data: HeistData;
}

export const HEIST_MIN_STAKE = 250;
export const HEIST_MAX_STAKE = 20_000;
export const HEIST_JOIN_MS = 90_000;

function parseHeist(row: WorldEventRow): HeistEvent {
  let data: Partial<HeistData> = {};
  try {
    data = JSON.parse(row.data);
  } catch {
    /* ignore */
  }
  return {
    id: row.id,
    endsAt: row.ends_at,
    data: {
      guildId: data.guildId ?? '',
      channelId: data.channelId ?? '',
      hostId: data.hostId ?? null,
      stake: data.stake ?? 500,
      pot: data.pot ?? 0,
      players: data.players ?? [],
      status: data.status ?? 'open',
      result: data.result,
      messageId: data.messageId ?? null,
    },
  };
}

export function activeHeist(guildId: string, now = Date.now()): HeistEvent | undefined {
  const rows = all<WorldEventRow>("SELECT * FROM world_events WHERE type = 'heist' AND ends_at > ? ORDER BY id DESC", now);
  return rows.map(parseHeist).find((h) => h.data.guildId === guildId && h.data.status === 'open');
}

export function getHeist(id: number): HeistEvent | undefined {
  const row = get<WorldEventRow>("SELECT * FROM world_events WHERE id = ? AND type = 'heist'", id);
  return row ? parseHeist(row) : undefined;
}

function heistEmbed(h: HeistEvent): any {
  const d = h.data;
  const crew = d.players.length
    ? d.players.map((p, i) => `${i + 1}. <@${p.id}> — ${clv(p.stake)}`).join('\n')
    : '*No crew yet — be the first to join!*';
  const chance = Math.min(88, Math.round((0.42 + Math.max(0, d.players.length - 2) * 0.11) * 100));
  return embed({
    title: '🕶️ HEIST: The Clover Bank Job',
    desc: `*${pickLine(NARRATOR.heist)}*\n\nA crew is being assembled to crack the Clover Bank vault. Everyone puts in **${clv(d.stake)}**. More crew = better odds.\n\n**Crew (${d.players.length}):**\n${crew}\n\n**Crew pot:** ${clv(d.pot)}\n**Success odds:** ${d.players.length < 2 ? 'need at least 2 crew' : `${chance}%`}\n**Ends:** <t:${Math.floor(h.endsAt / 1000)}:R>`,
    color: C.gold,
    footer: `Join with ${d.stake ? '`heist join` or the button' : 'the button'} • if the job fails, stakes are lost`,
  });
}

function heistButton(id: number): ActionRowBuilder<MessageActionRowComponentBuilder> {
  return new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`heist:join:${id}`).setLabel('Join the Heist').setEmoji('🕶️').setStyle(ButtonStyle.Primary),
  );
}

/** Create a heist row and charge the host (if given). Does not post a message. */
export function createHeist(opts: {
  guildId: string;
  channelId: string;
  host?: UserRow | null;
  stake?: number;
  now?: number;
  joinMs?: number;
}): { ok: true; heist: HeistEvent } | { ok: false; error: string } {
  const now = opts.now ?? Date.now();
  if (activeHeist(opts.guildId, now)) return { ok: false, error: 'A heist is already being planned in this server. Use `heist info`.' };
  const stake = Math.round(opts.stake ?? 500);
  if (!Number.isFinite(stake) || stake < HEIST_MIN_STAKE || stake > HEIST_MAX_STAKE) {
    return { ok: false, error: `The stake must be between **${fmt(HEIST_MIN_STAKE)}** and **${fmt(HEIST_MAX_STAKE)}** 🍀.` };
  }
  const players: HeistPlayer[] = [];
  if (opts.host) {
    if (opts.host.wallet < stake) return { ok: false, error: `You need **${clv(stake)}** in your wallet to start a heist.` };
    addMoney(opts.host, -stake, 'heist', 'Started a bank heist');
    saveUser(opts.host);
    players.push({ id: opts.host.user_id, stake });
  }
  const data: HeistData = {
    guildId: opts.guildId,
    channelId: opts.channelId,
    hostId: opts.host?.user_id ?? null,
    stake,
    pot: stake * players.length,
    players,
    status: 'open',
  };
  const endsAt = now + (opts.joinMs ?? HEIST_JOIN_MS);
  const res = run(
    'INSERT INTO world_events (type, title, description, data, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    'heist',
    'Clover Bank Heist',
    `A crew is forming to rob the Clover Bank. Stake ${clv(stake)}. Use heist join.`,
    JSON.stringify(data),
    now,
    endsAt,
    now,
  );
  return { ok: true, heist: { id: res.lastId, endsAt, data } };
}

export async function postHeist(heist: HeistEvent): Promise<boolean> {
  if (!client || !heist.data.channelId) return false;
  const msg = await sendToChannel(heist.data.channelId, {
    embeds: [heistEmbed(heist)],
    components: [heistButton(heist.id)],
  });
  if (msg) {
    heist.data.messageId = msg.id;
    run('UPDATE world_events SET data = ? WHERE id = ?', JSON.stringify(heist.data), heist.id);
    return true;
  }
  return false;
}

/** Start a heist hosted by a player, deduct their stake, and post the announcement. */
export async function startHeist(
  host: UserRow,
  guildId: string,
  channelId: string,
  stake: number,
  now = Date.now(),
): Promise<{ ok: boolean; error?: string; heist?: HeistEvent }> {
  const made = createHeist({ guildId, channelId, host, stake, now });
  if (!made.ok) return { ok: false, error: made.error };
  await postHeist(made.heist);
  return { ok: true, heist: made.heist };
}

/** Auto world heist with no host. */
export async function spawnAutoHeist(opts: { guildId: string; channelId: string; stake?: number; now?: number }): Promise<HeistEvent | null> {
  if (!client) return null;
  const made = createHeist({ guildId: opts.guildId, channelId: opts.channelId, host: null, stake: opts.stake ?? 500, now: opts.now, joinMs: 80_000 });
  if (!made.ok) return null;
  await postHeist(made.heist);
  return made.heist;
}

async function editHeistMessage(h: HeistEvent): Promise<void> {
  if (!client || !h.data.messageId || !h.data.channelId) return;
  try {
    const ch: any = await client.channels.fetch(h.data.channelId).catch(() => null);
    const msg: Message | undefined = await ch?.messages?.fetch(h.data.messageId).catch(() => undefined);
    if (msg) await msg.edit({ embeds: [heistEmbed(h)] });
  } catch {
    /* ignore */
  }
}

export async function joinHeist(
  u: UserRow,
  guildId: string,
  eventId?: number,
  now = Date.now(),
): Promise<{ ok: boolean; error?: string; text?: string; heist?: HeistEvent }> {
  const heist = eventId ? getHeist(eventId) : activeHeist(guildId, now);
  if (!heist || heist.data.status !== 'open' || heist.endsAt <= now) return { ok: false, error: 'There is no open heist to join right now.' };
  if (heist.data.guildId !== guildId && eventId) return { ok: false, error: 'That heist is in another server.' };
  if (heist.data.players.some((p) => p.id === u.user_id)) return { ok: false, error: 'You are already in this heist crew.' };
  const stake = heist.data.stake;
  if (u.wallet < stake) return { ok: false, error: `Joining needs **${clv(stake)}** in your wallet.` };
  addMoney(u, -stake, 'heist', `Joined bank heist #${heist.id}`);
  saveUser(u);
  heist.data.players.push({ id: u.user_id, stake });
  heist.data.pot += stake;
  run('UPDATE world_events SET data = ? WHERE id = ?', JSON.stringify(heist.data), heist.id);
  await editHeistMessage(heist);
  const chance = Math.min(88, Math.round((0.42 + Math.max(0, heist.data.players.length - 2) * 0.11) * 100));
  return {
    ok: true,
    heist,
    text: `You joined the heist crew with **${clv(stake)}**! Crew: **${heist.data.players.length}** • Pot: **${clv(heist.data.pot)}** • Odds: ${heist.data.players.length < 2 ? 'need one more' : `${chance}%`}.`,
  };
}

/** Settle finished heists. Called on every scheduler tick. */
export async function processHeists(now = Date.now()): Promise<void> {
  const rows = all<WorldEventRow>("SELECT * FROM world_events WHERE type = 'heist' AND ends_at <= ? ORDER BY id ASC", now);
  const candidates = rows.map(parseHeist).filter((h) => h.data.status === 'open');
  for (const candidate of candidates) {
    // Re-read inside the loop: another settle call may have finished this heist while we awaited a channel send.
    const h = getHeist(candidate.id);
    if (!h || h.data.status !== 'open' || h.endsAt > now) continue;
    const d = h.data;
    const n = d.players.length;
    // Mark done (in memory and in the DB) before any payout or await, so a heist can never settle twice.
    // Only the JSON data changes: the original ends_at stays as it is.
    const finish = (result: HeistData['result']): void => {
      d.status = 'done';
      d.result = result;
      run('UPDATE world_events SET data = ? WHERE id = ?', JSON.stringify(d), h.id);
    };
    if (n < 2) {
      finish('cancelled');
      for (const p of d.players) {
        const u = get<UserRow>('SELECT * FROM users WHERE user_id = ?', p.id);
        if (!u) continue;
        addMoney(u, p.stake, 'heist_refund', `Heist #${h.id} cancelled — not enough crew`);
        saveUser(u);
      }
      await sendToChannel(d.channelId, {
        embeds: [
          embed({
            title: '🕶️ Heist called off',
            desc: `<@${d.hostId ?? d.players[0]?.id ?? ''}> The crew never came together (need at least 2). Every stake was refunded.`,
            color: C.slate,
          }),
        ],
      });
      continue;
    }
    const chance = Math.min(0.88, 0.42 + Math.max(0, n - 2) * 0.11);
    const success = Math.random() < chance;
    if (success) {
      // The loot is the only new Clover. Stakes come back from the crew pot.
      // Split the whole loot: the remainder goes to the first crew members, so nothing extra is minted.
      const loot = rnd(2500, 6000) + 800 * n;
      const base = Math.floor(loot / n);
      const remainder = loot - base * n;
      finish('success');
      const lines: string[] = [];
      let paidLoot = 0;
      d.players.forEach((p, i) => {
        const u = get<UserRow>('SELECT * FROM users WHERE user_id = ?', p.id);
        if (!u) return;
        const share = base + (i < remainder ? 1 : 0);
        const payout = p.stake + share;
        paidLoot += share;
        addMoney(u, payout, 'heist_win', `Heist #${h.id} payout`);
        incStat(u, 'heists_won');
        incStat(u, 'heists_joined');
        addXP(u, 120);
        saveUser(u);
        lines.push(`<@${p.id}> +${clv(payout)}`);
      });
      await sendToChannel(d.channelId, {
        embeds: [
          embed({
            title: '🕶️ The heist worked!',
            desc: `*${pickLine(NARRATOR.heistWon)}*\n\nThe vault door swings open. The crew slips out with **${clv(paidLoot)}** in loot and everyone gets their stake back.\n\n${lines.join('\n')}`,
            color: C.green,
            footer: `Crew of ${n} • ${Math.round(chance * 100)}% odds`,
          }),
        ],
      });
    } else {
      finish('fail');
      for (const p of d.players) {
        const u = get<UserRow>('SELECT * FROM users WHERE user_id = ?', p.id);
        if (!u) continue;
        incStat(u, 'heists_joined');
        incStat(u, 'heists_failed');
        saveUser(u);
      }
      await sendToChannel(d.channelId, {
        embeds: [
          embed({
            title: '🚨 The heist failed!',
            desc: `*${pickLine(NARRATOR.heistFail)}*\n\nThe alarm tripped and the crew scattered into the night. Stakes of **${clv(d.pot)}** stay in the bank.\n\n${d.players.map((p) => `<@${p.id}>`).join(', ')} — better luck next time.`,
            color: C.red,
            footer: `Crew of ${n} • ${Math.round(chance * 100)}% odds`,
          }),
        ],
      });
    }
  }
}
