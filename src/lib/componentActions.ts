import { MessageFlags, type ButtonInteraction } from 'discord.js';
import { kvGet, run } from '../db.js';
import { addMoney, applyPassive, getUser, incStat, saveUser } from './state.js';
import { clv, embed, C, fmt } from './theme.js';
import { bidStep, getAuction, placeBid, recordGrace } from '../systems/events.js';
import { claimDrop, joinHeist } from '../systems/drops.js';
import { assetLabel, executeTrade, loadOffer, saveOffer } from '../systems/trading.js';
import { MARRIAGE_COST, marriageBlocker, marry } from '../systems/relations.js';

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

/** Accept a player trade offer. Only the target can accept. */
export async function tradeAccept(i: ButtonInteraction, offerId: string): Promise<void> {
  const offer = loadOffer(offerId);
  if (!offer) {
    await i.reply({ content: 'This trade offer has expired or was already removed.', flags: MessageFlags.Ephemeral });
    return;
  }
  if (offer.status !== 'pending') {
    await i.reply({ content: `This trade was already **${offer.status}**.`, flags: MessageFlags.Ephemeral });
    return;
  }
  if (i.user.id !== offer.to) {
    await i.reply({ content: 'Only the player who received this offer can accept it.', flags: MessageFlags.Ephemeral });
    return;
  }
  const res = executeTrade(offer);
  if (!res.ok) {
    await i.reply({ content: res.error ?? 'The trade could not complete.', flags: MessageFlags.Ephemeral });
    return;
  }
  await i.update({
    embeds: [
      embed({
        title: '🤝 Trade complete',
        desc: `<@${offer.from}> gave ${assetLabel(offer.give)} and <@${offer.to}> gave ${assetLabel(offer.want)}.\n\nBoth sides checked, both sides happy. The valley keeps a receipt.`,
        color: C.green,
      }),
    ],
    components: [],
  });
}

/** Decline a player trade offer. Either side can cancel it. */
export async function tradeDecline(i: ButtonInteraction, offerId: string): Promise<void> {
  const offer = loadOffer(offerId);
  if (!offer || offer.status !== 'pending') {
    await i.reply({ content: 'This trade offer is already finished.', flags: MessageFlags.Ephemeral });
    return;
  }
  if (i.user.id !== offer.to && i.user.id !== offer.from) {
    await i.reply({ content: 'Only the two players in this offer can decline it.', flags: MessageFlags.Ephemeral });
    return;
  }
  offer.status = 'declined';
  saveOffer(offer);
  await i.update({
    embeds: [
      embed({
        title: 'Trade declined',
        desc: `<@${offer.from}> and <@${offer.to}> did not make a deal this time. No assets moved.`,
        color: C.slate,
      }),
    ],
    components: [],
  });
}

/** Accept a marriage proposal. */
export async function marryAccept(i: ButtonInteraction, fromId: string): Promise<void> {
  if (fromId === i.user.id) {
    await i.reply({ content: 'You cannot accept your own proposal.', flags: MessageFlags.Ephemeral });
    return;
  }
  const raw = kvGet(`marry_prop_${i.user.id}`);
  let prop: { from?: string; at?: number } | null = null;
  try {
    prop = raw ? JSON.parse(raw) : null;
  } catch {
    prop = null;
  }
  if (!prop || prop.from !== fromId || Date.now() - (prop.at ?? 0) > 30 * 60_000) {
    await i.reply({ content: 'That proposal is no longer valid. Ask them to propose again.', flags: MessageFlags.Ephemeral });
    return;
  }
  const blocker = marriageBlocker(fromId, i.user.id);
  if (blocker) {
    await i.reply({ content: blocker, flags: MessageFlags.Ephemeral });
    return;
  }
  const proposer = getUser(fromId);
  const target = getUser(i.user.id);
  applyPassive(proposer);
  if (proposer.wallet < MARRIAGE_COST) {
    await i.reply({ content: `The proposer needs **${fmt(MARRIAGE_COST)} 🍀** for the wedding, but only has **${fmt(proposer.wallet)} 🍀**.`, flags: MessageFlags.Ephemeral });
    return;
  }
  addMoney(proposer, -MARRIAGE_COST, 'wedding', 'Wedding in Clover Valley');
  incStat(proposer, 'marriages', 1);
  incStat(target, 'marriages', 1);
  marry(fromId, i.user.id);
  saveUser(proposer);
  saveUser(target);
  run('DELETE FROM kv WHERE key = ?', `marry_prop_${i.user.id}`);
  await i.update({
    embeds: [
      embed({
        title: '💍 Just married!',
        desc: `<@${fromId}> and <@${i.user.id}> got married under the big clover tree in the town square.\n\nThe cake was tiny. The chairs were tinier. The narrator cried a little and pretended it was pollen.\n\nCheck your family tree with \`family\` — and maybe adopt a cat (or a player) next.`,
        color: C.pink,
        footer: `Wedding cost: ${fmt(MARRIAGE_COST)} 🍀 · Divorce: 2,500 🍀`,
      }),
    ],
    components: [],
  });
}

/** Decline a marriage proposal. */
export async function marryDecline(i: ButtonInteraction, fromId: string): Promise<void> {
  const raw = kvGet(`marry_prop_${i.user.id}`);
  let prop: { from?: string } | null = null;
  try {
    prop = raw ? JSON.parse(raw) : null;
  } catch {
    prop = null;
  }
  if (prop?.from === fromId) run('DELETE FROM kv WHERE key = ?', `marry_prop_${i.user.id}`);
  await i.update({
    embeds: [
      embed({
        title: 'Not this time',
        desc: `<@${i.user.id}> gently said no. <@${fromId}> keeps their clovers and their dignity.`,
        color: C.slate,
      }),
    ],
    components: [],
  });
}

/** "Grab!" button on treasure drops. First press wins (rain parcels: one per person). */
export async function buttonGrab(i: ButtonInteraction, dropId?: number): Promise<void> {
  const u = getUser(i.user.id);
  applyPassive(u);
  const res = claimDrop(u, { dropId, channelId: i.channelId, guildId: i.guildId });
  if (!res.ok) {
    await i.reply({ content: res.text, flags: MessageFlags.Ephemeral });
    return;
  }
  await i.reply({
    embeds: [embed({ title: res.title, desc: `<@${i.user.id}> ${res.text}`, color: res.color })],
  });
}

/** "Join the Heist" button. */
export async function buttonHeistJoin(i: ButtonInteraction, eventId: number): Promise<void> {
  const u = getUser(i.user.id);
  applyPassive(u);
  const res = await joinHeist(u, i.guildId ?? '', eventId);
  if (!res.ok) {
    await i.reply({ content: res.error ?? 'Could not join the heist.', flags: MessageFlags.Ephemeral });
    return;
  }
  await i.reply({
    embeds: [embed({ title: '🕶️ You are in!', desc: `<@${i.user.id}> ${res.text}`, color: C.gold })],
  });
}
