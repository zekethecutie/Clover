import { ActionRowBuilder, ButtonBuilder, ButtonStyle, type TextBasedChannel } from 'discord.js';
import { all, get, run } from '../db.js';
import { C, embed, fmt } from '../lib/theme.js';

export interface PollRow {
  message_id: string;
  channel_id: string | null;
  question: string;
  options: string;
  created_at: number;
  closed: number;
}

export interface PollVoteRow {
  message_id: string;
  user_id: string;
  option_idx: number;
}

export const POLL_MIN_OPTIONS = 2;
export const POLL_MAX_OPTIONS = 6;

export function parsePollOptions(raw: string[]): string[] {
  // accepts tokens like: "Pizza | Sushi | Tacos" split across words
  const text = raw.join(' ').trim();
  return text
    .split('|')
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

export function createPoll(question: string, options: string[], channelId: string | null): { ok: boolean; error?: string; data?: { question: string; options: string[]; channelId: string | null } } {
  const q = question.trim();
  if (q.length < 3) return { ok: false, error: 'The question is too short. Give the valley something to argue about.' };
  if (q.length > 200) return { ok: false, error: 'Keep the question under 200 characters.' };
  const clean = options.map((o) => o.trim()).filter(Boolean);
  if (clean.length < POLL_MIN_OPTIONS) return { ok: false, error: 'A poll needs at least **2** options, separated by `|`. Example: `c?poll Best topping? | Pineapple | Pepperoni | Mushrooms`.' };
  if (clean.length > POLL_MAX_OPTIONS) return { ok: false, error: `A poll can have at most **${POLL_MAX_OPTIONS}** options. More than that and nobody can decide.` };
  if (clean.some((o) => o.length > 60)) return { ok: false, error: 'Keep each option under 60 characters.' };
  return { ok: true, data: { question: q, options: clean, channelId } };
}

export function pollButtons(messageId: string, options: string[]): ActionRowBuilder<ButtonBuilder>[] {
  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  let row = new ActionRowBuilder<ButtonBuilder>();
  const labels = ['🇦', '🇧', '🇨', '🇩', '🇪', '🇫'];
  options.forEach((opt, idx) => {
    if (idx > 0 && idx % 5 === 0) {
      rows.push(row);
      row = new ActionRowBuilder<ButtonBuilder>();
    }
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`poll:${messageId}:${idx}`)
        .setLabel(`${labels[idx] ?? '•'} ${opt}`.slice(0, 80))
        .setStyle(ButtonStyle.Secondary),
    );
  });
  if (row.components.length) rows.push(row);
  return rows;
}

export function pollCounts(messageId: string, options: string[]): { counts: number[]; total: number; voters: number } {
  const votes = all<PollVoteRow>('SELECT * FROM poll_votes WHERE message_id = ?', messageId);
  const counts = options.map(() => 0);
  for (const v of votes) {
    if (v.option_idx >= 0 && v.option_idx < counts.length) counts[v.option_idx]! += 1;
  }
  return { counts, total: counts.reduce((s, n) => s + n, 0), voters: votes.length };
}

export function buildPollEmbed(question: string, options: string[], messageId: string, footerNote?: string): import('discord.js').EmbedBuilder {
  const { counts, total, voters } = pollCounts(messageId, options);
  const medals = ['🥇', '🥈', '🥉'];
  const sorted = counts
    .map((c, i) => ({ c, i }))
    .sort((a, b) => b.c - a.c);
  const lines = options.map((opt, i) => {
    const pct = total > 0 ? Math.round((counts[i]! / total) * 100) : 0;
    const barLen = 14;
    const filled = total > 0 ? Math.round((counts[i]! / total) * barLen) : 0;
    const bar = `${'█'.repeat(filled)}${'░'.repeat(barLen - filled)}`;
    const place = sorted.findIndex((s) => s.i === i);
    const medal = total > 0 && place < 3 && sorted[place]!.c > 0 ? medals[place] : '▫️';
    return `${medal} **${opt}**\n\`${bar}\` ${counts[i]} vote${counts[i] === 1 ? '' : 's'} · ${pct}%`;
  });
  let tieNote = '';
  if (total > 0) {
    const top = sorted[0]!.c;
    const leaders = sorted.filter((s) => s.c === top && top > 0);
    if (leaders.length > 1) {
      tieNote = `\n\n⚖️ It is a tie between ${leaders.map((l) => `**${options[l.i]}**`).join(' and ')}. The valley remains divided.`;
    } else if (voters >= 5) {
      tieNote = `\n\nThe valley has spoken. Mostly.`;
    }
  }
  return embed({
    title: `📊 ${question}`,
    desc: `${lines.join('\n\n')}${tieNote}\n\n*${voters} voter${voters === 1 ? '' : 's'} · tap a button to vote or change your mind.*`,
    color: C.teal,
    footer: footerNote ?? 'One vote per player — vote again to switch or remove',
  });
}

export async function postPoll(channel: TextBasedChannel | null, question: string, options: string[]): Promise<{ ok: boolean; error?: string; messageId?: string }> {
  if (!channel || !('send' in channel)) return { ok: false, error: 'Polls need a text channel.' };
  const data = createPoll(question, options, (channel as any).id ?? null);
  if (!data.ok || !data.data) return { ok: false, error: data.error };
  const now = Date.now();
  const tempId = `pending_${now}`;
  const placeholder = embed({
    title: `📊 ${data.data.question}`,
    desc: data.data.options.map((o, i) => `**${String.fromCharCode(65 + i)}.** ${o}`).join('\n'),
    color: C.teal,
  });
  let msg: any;
  try {
    msg = await (channel as any).send({ embeds: [placeholder] });
  } catch (e) {
    return { ok: false, error: `Could not post the poll: ${e instanceof Error ? e.message : String(e)}` };
  }
  run('INSERT INTO polls (message_id, channel_id, question, options, created_at, closed) VALUES (?, ?, ?, ?, ?, 0)', msg.id, data.data.channelId, data.data.question, JSON.stringify(data.data.options), now);
  const finalEmbed = buildPollEmbed(data.data.question, data.data.options, msg.id);
  await msg.edit({ embeds: [finalEmbed], components: pollButtons(msg.id, data.data.options) }).catch(() => null);
  void tempId;
  return { ok: true, messageId: msg.id };
}

export interface VoteResult {
  ok: boolean;
  error?: string;
  question?: string;
  options?: string[];
  added?: boolean;
  removed?: boolean;
  changed?: boolean;
  choice?: number;
  counts?: number[];
  total?: number;
}

/** Toggle / change a user's vote on a stored poll. */
export function voteOnPoll(messageId: string, userId: string, optionIdx: number): VoteResult {
  const poll = get<PollRow>('SELECT * FROM polls WHERE message_id = ?', messageId);
  if (!poll) return { ok: false, error: 'This poll is no longer in the ledger. It may have been from before a restart.' };
  if (poll.closed) return { ok: false, error: 'This poll is closed.' };
  let options: string[];
  try {
    options = JSON.parse(poll.options);
  } catch {
    return { ok: false, error: 'This poll is malformed.' };
  }
  if (optionIdx < 0 || optionIdx >= options.length) return { ok: false, error: 'That is not one of the options.' };
  const existing = get<PollVoteRow>('SELECT * FROM poll_votes WHERE message_id = ? AND user_id = ?', messageId, userId);
  let added = false;
  let removed = false;
  let changed = false;
  if (existing && existing.option_idx === optionIdx) {
    run('DELETE FROM poll_votes WHERE message_id = ? AND user_id = ?', messageId, userId);
    removed = true;
  } else if (existing) {
    run('UPDATE poll_votes SET option_idx = ? WHERE message_id = ? AND user_id = ?', optionIdx, messageId, userId);
    changed = true;
  } else {
    run('INSERT INTO poll_votes (message_id, user_id, option_idx) VALUES (?, ?, ?)', messageId, userId, optionIdx);
    added = true;
  }
  const { counts, total } = pollCounts(messageId, options);
  return { ok: true, question: poll.question, options, added, removed, changed, choice: optionIdx, counts, total };
}

export function pollStats(): { totalPolls: number; totalVotes: number } {
  const p = get<{ c: number }>('SELECT COUNT(*) as c FROM polls')?.c ?? 0;
  const v = get<{ c: number }>('SELECT COUNT(*) as c FROM poll_votes')?.c ?? 0;
  return { totalPolls: p, totalVotes: v };
}

export function pollShare(counts: number[], idx: number, total: number): string {
  if (!total) return '0%';
  return `${Math.round((counts[idx]! / total) * 100)}%`;
}

export { fmt };
