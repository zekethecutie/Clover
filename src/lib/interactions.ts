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
      await buttonGrab(i as any);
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
