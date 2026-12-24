import { MessageFlags, type AnySelectMenuInteraction, type ButtonInteraction, type Interaction } from 'discord.js';
import { formatDuration } from './format.js';

export type ComponentInteraction = ButtonInteraction | AnySelectMenuInteraction;
export type ComponentHandler = (i: ComponentInteraction) => Promise<void>;

interface Session {
  userId: string;
  handler: ComponentHandler;
  expiresAt: number;
}

const sessions = new Map<string, Session>();

/** Attach an interactive session (buttons / menus) to a bot message for one user. */
export function attachSession(messageId: string, userId: string, handler: ComponentHandler, ttlMs = 10 * 60_000): void {
  sessions.set(messageId, { userId, handler, expiresAt: Date.now() + ttlMs });
  // opportunistic cleanup
  if (sessions.size > 200) {
    const now = Date.now();
    for (const [id, s] of sessions) if (s.expiresAt < now) sessions.delete(id);
  }
}

export function closeSession(messageId: string): void {
  sessions.delete(messageId);
}

/** Global router for button and select-menu interactions. */
export async function handleComponent(i: ComponentInteraction): Promise<void> {
  const parts = i.customId.split(':');
  const root = parts[0];
  try {
    if (root === 'auction' && parts[1] === 'quick') {
      const { quickBid } = await import('./componentActions.js');
      await quickBid(i as any, Number(parts[2]));
      return;
    }
    if (root === 'drop' && parts[1] === 'grab') {
      const { buttonGrab } = await import('./componentActions.js');
      const id = parts[2] ? Number(parts[2]) : undefined;
      await buttonGrab(i as any, Number.isFinite(id) ? id : undefined);
      return;
    }
    if (root === 'heist' && parts[1] === 'join') {
      const { buttonHeistJoin } = await import('./componentActions.js');
      await buttonHeistJoin(i as any, Number(parts[2]));
      return;
    }
    if (root === 'onboard' && i.isButton()) {
      const { handleOnboardButton } = await import('../systems/onboarding.js');
      await handleOnboardButton(i);
      return;
    }
    if (root === 'trade' && i.isButton()) {
      const id = parts[2] ?? '';
      const acts = await import('./componentActions.js');
      if (parts[1] === 'accept') await acts.tradeAccept(i, id);
      else if (parts[1] === 'decline') await acts.tradeDecline(i, id);
      return;
    }
    if (root === 'look') {
      const { handleLook } = await import('../systems/avatarView.js');
      await handleLook(i as any);
      return;
    }
    if (root === 'game' && i.isButton()) {
      const fromId = parts[2] ?? '';
      const duels = await import('../commands/duels.js');
      if (parts[1] === 'accept_duel') await duels.acceptDuel(i, fromId);
      else if (parts[1] === 'decline_duel') await duels.declineDuel(i, fromId);
      return;
    }
    if (root === 'life' && i.isButton()) {
      const fromId = parts[2] ?? '';
      const acts = await import('./componentActions.js');
      if (parts[1] === 'accept_marry') await acts.marryAccept(i, fromId);
      else if (parts[1] === 'decline_marry') await acts.marryDecline(i, fromId);
      return;
    }
    if (root === 'poll' && i.isButton()) {
      const messageId = parts[1] ?? '';
      const idx = Number(parts[2]);
      const polls = await import('../systems/polls.js');
      const res = polls.voteOnPoll(messageId, i.user.id, idx);
      if (!res.ok || !res.question || !res.options) {
        await i.reply({ content: res.error ?? 'Could not record that vote.', flags: MessageFlags.Ephemeral });
        return;
      }
      const e = polls.buildPollEmbed(res.question, res.options, messageId);
      await i.update({ embeds: [e], components: polls.pollButtons(messageId, res.options) });
      const choice = res.options[idx] ?? 'that option';
      const note = res.removed
        ? `Your vote for **${choice}** was removed. The valley pretends not to judge.`
        : res.changed
          ? `Vote changed to **${choice}**. Second thoughts are allowed here.`
          : `Voted for **${choice}**. The valley is listening.`;
      await i.followUp({ content: note, flags: MessageFlags.Ephemeral }).catch(() => null);
      return;
    }
    const s = sessions.get(i.message?.id ?? '');
    if (!s || s.expiresAt < Date.now()) {
      await i.reply({ content: 'This interaction has expired. Start a new one.', flags: MessageFlags.Ephemeral });
      return;
    }
    if (i.user.id !== s.userId) {
      await i.reply({ content: 'This is not your session. Start your own with the command.', flags: MessageFlags.Ephemeral });
      return;
    }
    await s.handler(i);
  } catch (e) {
    console.error('[component]', e);
    const text = `Something went wrong: ${e instanceof Error ? e.message : String(e)}`;
    try {
      if (i.replied) await i.followUp({ content: text, flags: MessageFlags.Ephemeral });
      else await i.reply({ content: text, flags: MessageFlags.Ephemeral });
    } catch {
      /* ignore */
    }
  }
}

/** Small re-export so games can format session expiry text. */
export function sessionExpiry(minutes = 10): string {
  return `This session closes in ${formatDuration(minutes * 60_000)}.`;
}
