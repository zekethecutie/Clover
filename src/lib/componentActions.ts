import { MessageFlags, type ButtonInteraction } from 'discord.js';
import { applyPassive, getUser, saveUser } from './state.js';
import { clv, embed, C } from './theme.js';
import { bidStep, claimDrop, getAuction, placeBid, recordGrace } from '../systems/events.js';

/** "Quick Bid" button on auction announcements. Any user may press it. */
export async function quickBid(i: ButtonInteraction, auctionId: number): Promise<void> {
  const now = Date.now();
  const a = getAuction(auctionId);
  if (!a || a.status !== 'active' || a.end_at <= now) {
    await i.reply({ content: 'This auction is already over.', flags: MessageFlags.Ephemeral });
    return;
  }
  const u = getUser(i.user.id);
  applyPassive(u);
  const amount = a.current_bid + bidStep(a);
  const res = placeBid(u, auctionId, amount, now);
  if (!res.ok) {
    await i.reply({ content: res.error ?? 'Bid failed.', flags: MessageFlags.Ephemeral });
    return;
  }
  recordGrace(auctionId, now);
  await i.reply({
    embeds: [
      embed({
        title: '🔨 Bid placed!',
        desc: `<@${i.user.id}> bid **${clv(amount)}** on **${a.title}**.\nEnds <t:${Math.floor(a.end_at / 1000)}:R>. You are the current top bidder.`,
        color: C.gold,
      }),
    ],
  });
}

/** "Grab!" button on treasure drops. First press wins. */
export async function buttonGrab(i: ButtonInteraction): Promise<void> {
  const u = getUser(i.user.id);
  applyPassive(u);
  const res = claimDrop(u);
  if (!res.ok) {
    await i.reply({ content: res.text, flags: MessageFlags.Ephemeral });
    return;
  }
  await i.reply({
    embeds: [embed({ title: '🎁 Treasure grabbed!', desc: `<@${i.user.id}> ${res.text}`, color: C.teal })],
  });
}
