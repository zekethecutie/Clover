import crypto from 'node:crypto';
import { ITEMS } from '../data/items.js';
import { WEAR_SLOTS } from '../data/offices.js';
import { renderBattlePng } from '../lib/lowpoly.js';
import type { UserRow } from '../types.js';
import { addMoney, incStat, saveUser } from '../lib/state.js';
import { getEquipped } from './offices.js';

/** Fashion flair: every equipped cosmetic adds a little style power. */
export function stylePoints(u: UserRow): number {
  const eq = getEquipped(u);
  let n = 0;
  for (const s of WEAR_SLOTS) if (s.id === 'face' || s.id === 'hair' || s.id === 'hat' || s.id === 'headphones' || s.id === 'outfit' || s.id === 'shoe' || s.id === 'accessory' || s.id === 'back') {
    if (eq[s.id]) n += ITEMS[eq[s.id]!]?.slot ? 1 : 0;
  }
  return n * 3;
}

export interface FightResult {
  leftScore: number;
  rightScore: number;
  winner: 'left' | 'right' | 'tie';
  image: Buffer;
}

function score(u: UserRow, extra: number): number {
  return u.level * 2 + u.attr_charisma * 3 + u.attr_luck * 2 + stylePoints(u) + crypto.randomInt(1, extra + 1);
}

const DUEL_QUIPS = [
  'opened with a dramatic tail swish',
  'landed a very soft paw slap',
  'deployed the forbidden triple fluff combo',
  'stared until the other cat got shy',
  'did a perfectly timed roleplay monologue',
  'brought a tiny folding chair to the fight',
];

export function duelQuip(): string {
  return DUEL_QUIPS[crypto.randomInt(DUEL_QUIPS.length)]!;
}

export async function runDuel(
  a: { u: UserRow; name: string },
  b: { u: UserRow; name: string },
  o: { title?: string; subtitle?: string; colors?: [string, string, string, string] } = {},
): Promise<FightResult> {
  const leftScore = score(a.u, 20);
  const rightScore = score(b.u, 20);
  const winner: 'left' | 'right' | 'tie' = leftScore === rightScore ? 'tie' : leftScore > rightScore ? 'left' : 'right';
  const image = await renderBattlePng({
    title: o.title ?? 'CAT DUEL',
    subtitle: o.subtitle ?? 'a friendly fight under the clover tree',
    left: { name: a.name, equipped: getEquipped(a.u), score: leftScore },
    right: { name: b.name, equipped: getEquipped(b.u), score: rightScore },
    winner,
    colors: o.colors,
  });
  return { leftScore, rightScore, winner, image };
}

/** Pay out a zero-sum duel. Caller has already checked both wallets. */
export function settleDuel(from: UserRow, to: UserRow, bet: number, winner: 'left' | 'right' | 'tie'): { text: string } {
  incStat(from, 'duels', 1);
  incStat(to, 'duels', 1);
  if (winner === 'tie' || bet <= 0) {
    saveUser(from);
    saveUser(to);
    return { text: 'A draw! Both cats keep their clovers.' };
  }
  const winnerRow = winner === 'left' ? from : to;
  const loserRow = winner === 'left' ? to : from;
  addMoney(loserRow, -bet, 'duel', 'Lost a cat duel');
  addMoney(winnerRow, bet, 'duel', 'Won a cat duel');
  incStat(winnerRow, 'duel_wins', 1);
  saveUser(from);
  saveUser(to);
  return { text: `${winnerRow === from ? 'the challenger' : 'the defender'} takes the pot of ${bet} clovers.` };
}
