import { ActionRowBuilder, ButtonBuilder, ButtonStyle, type ButtonInteraction } from 'discord.js';
import type { UserRow } from '../types.js';
import { addMoney, addXP, applyPassive, effectValue, effectiveLuck, getUser, incStat, itemBonuses, saveUser } from '../lib/state.js';
import { parseAmount, type CommandCtx } from '../lib/command.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { makeBanner } from '../lib/banner.js';
import { C, Tip, clv, embed, err, fmt } from '../lib/theme.js';
import { chance, pick, rfloat, rnd, shuffle, weighted } from '../lib/rng.js';
import { attachSession, closeSession, type ComponentInteraction } from '../lib/interactions.js';
import { globalMods } from '../systems/modifiers.js';

function payoutMult(u: UserRow): number {
  const luck = effectiveLuck(u);
  return 1 + effectValue(u, 'fortune') + itemBonuses(u).gamble + globalMods().gamble + Math.min(0.35, luck * 0.002);
}

function winChanceBonus(u: UserRow): number {
  return Math.min(0.12, effectiveLuck(u) * 0.0015);
}

async function getBet(ctx: CommandCtx, min = 10): Promise<number | null> {
  const amt = parseAmount(ctx.args[0], ctx.u.wallet);
  if (amt === null || amt === 'all') {
    await ctx.error('Place a bet first. Example: `' + ctx.cmd.name + ' 100' + (ctx.cmd.name === 'coinflip' ? ' heads' : ctx.cmd.name === 'roulette' ? ' red' : '') + '`. Minimum bet: ' + min + ' 🍀.');
    return null;
  }
  if (amt < min) {
    await ctx.error(`The minimum bet is **${min} 🍀**.`);
    return null;
  }
  if (amt > ctx.u.wallet) {
    await ctx.error(`You only have **${clv(ctx.u.wallet)}** in your wallet.`);
    return null;
  }
  return amt;
}

function placeBet(u: UserRow, bet: number, note: string): void {
  addMoney(u, -bet, 'gamble', note);
  incStat(u, 'gambles_played');
}

/** Payout total is returned to the player (0 = lost the bet). */
function settle(u: UserRow, bet: number, payout: number, note: string): void {
  if (payout > 0) addMoney(u, payout, 'gamble_win', note);
  const net = payout - bet;
  if (net > 0) {
    incStat(u, 'gambles_won');
    incStat(u, 'gambling_won', net);
  } else if (net < 0) {
    incStat(u, 'gambling_lost', -net);
  }
  addXP(u, net > 0 ? 8 : 4);
  saveUser(u);
}

// ---------------------------------------------------------------- slots
const SLOT_SYMBOLS = [
  { e: '☘️', weight: 2, mult: 18, label: 'Triple Shamrock' },
  { e: '7️⃣', weight: 3, mult: 40, label: 'Triple Sevens' },
  { e: '🍀', weight: 6, mult: 20, label: 'Triple Clover' },
  { e: '💎', weight: 4, mult: 15, label: 'Triple Diamond' },
  { e: '🔔', weight: 8, mult: 8, label: 'Triple Bell' },
  { e: '🍋', weight: 12, mult: 5, label: 'Triple Lemon' },
  { e: '🍒', weight: 12, mult: 4, label: 'Triple Cherry' },
];

const slots: CommandDef = {
  name: 'slots',
  category: 'Gambling',
  description: 'Spin the Clover slots. Match three symbols to win. Luck raises your odds.',
  usage: 'slots <bet>',
  slash: { options: [opt.str('bet', 'Amount to bet', true)] },
  async execute(ctx) {
    const u = ctx.u;
    const bet = await getBet(ctx);
    if (bet === null) return;
    placeBet(u, bet, 'Slots bet');
    const luck = effectiveLuck(u);
    const boost = 1 + Math.min(0.6, luck * 0.006);
    const reel = () =>
      weighted(SLOT_SYMBOLS.map((s) => [s, s.weight * (s.mult >= 15 ? boost : 1)] as [typeof s, number]));
    const r = [reel(), reel(), reel()];
    const e = r.map((x) => x.e);
    let mult = 0;
    let label = 'No match';
    if (e[0] === e[1] && e[1] === e[2]) {
      mult = r[0]!.mult;
      label = r[0]!.label;
    } else if (e[0] === e[1] || e[1] === e[2] || e[0] === e[2]) {
      mult = 1.5;
      label = 'Pair';
    } else if (e.includes('🍀') || e.includes('☘️')) {
      mult = 0.5;
      label = 'Lucky clover consolation';
    }
    const pm = payoutMult(u);
    const payout = mult > 0 ? Math.round(bet * mult * pm) : 0;
    settle(u, bet, payout, label);
    const net = payout - bet;
    const lines = `🎰 ┃ ${e[0]} ┃ ${e[1]} ┃ ${e[2]} ┃`;
    const resultText = payout > 0 ? `**${label}!** You won **${clv(payout)}** (${mult}x${pm > 1.005 ? ` × ${pm.toFixed(2)} luck bonus` : ''}).` : 'No win this spin. Try again!';
    if (mult >= 8) {
      const banner = makeBanner(mult >= 18 ? 'MEGA WIN!' : 'BIG WIN!', `${label} — ${mult}x`, 'gold', `+${fmt(payout)}`);
      await ctx.reply({
        embeds: [
          embed({
            title: '🎰 JACKPOT!',
            desc: `\`\`\`\n${lines}\n\`\`\`\n${resultText}\n\n**Bet:** ${clv(bet)} • **Net:** ${net >= 0 ? '+' : '-'}${fmt(Math.abs(net))} 🍀\n**Wallet:** ${clv(u.wallet)}`,
            color: C.gold,
            banner,
          }),
        ],
        files: [banner],
      });
      return;
    }
    await ctx.reply({
      embeds: [
        embed({
          title: payout > 0 ? '🎰 You won!' : '🎰 No luck',
          desc: `\`\`\`\n${lines}\n\`\`\`\n${resultText}\n\n**Bet:** ${clv(bet)} • **Net:** ${net >= 0 ? '+' : '-'}${fmt(Math.abs(net))} 🍀\n**Wallet:** ${clv(u.wallet)}`,
          color: payout > 0 ? C.green : C.gray,
          footer: `${Tip.gamble} • Your luck: ${luck}`,
        }),
      ],
    });
  },
};

// ---------------------------------------------------------------- coinflip
const coinflip: CommandDef = {
  name: 'coinflip',
  aliases: ['cf', 'flip'],
  category: 'Gambling',
  description: 'Flip a coin. Pick heads or tails. Pays 1.96x.',
  usage: 'coinflip <bet> <heads|tails>',
  slash: { options: [opt.str('bet', 'Amount to bet', true), opt.choices('side', 'Your call', ['heads', 'tails'], true)] },
  async execute(ctx) {
    const u = ctx.u;
    const bet = await getBet(ctx);
    if (bet === null) return;
    const raw = (ctx.args[1] ?? '').toLowerCase();
    const side = raw === 'h' || raw === 'heads' || raw === 'head' ? 'heads' : raw === 't' || raw === 'tails' || raw === 'tail' ? 'tails' : null;
    if (!side) return ctx.error('Pick a side: `coinflip <bet> heads` or `coinflip <bet> tails`.');
    placeBet(u, bet, 'Coinflip bet');
    const winProb = 0.5 + winChanceBonus(u);
    const landed = Math.random() < winProb ? side : side === 'heads' ? 'tails' : 'heads';
    const won = landed === side;
    const pm = payoutMult(u);
    const payout = won ? Math.round(bet * 1.96 * pm) : 0;
    settle(u, bet, payout, `Coinflip ${side}`);
    const net = payout - bet;
    await ctx.reply({
      embeds: [
        embed({
          title: `🪙 ${landed.toUpperCase()}!`,
          desc: `The coin spins in the air… and lands on **${landed}**.\n\nYou called **${side}** — ${won ? `you win **${clv(payout)}**!` : 'you lose the bet.'}\n**Net:** ${net >= 0 ? '+' : '-'}${fmt(Math.abs(net))} 🍀 • **Wallet:** ${clv(u.wallet)}`,
          color: won ? C.green : C.red,
          footer: won ? `Payout includes a luck bonus (x${pm.toFixed(2)}).` : Tip.gamble,
        }),
      ],
    });
  },
};

// ---------------------------------------------------------------- dice
const dice: CommandDef = {
  name: 'dice',
  category: 'Gambling',
  description: 'Roll a die and guess the number. 5x payout.',
  usage: 'dice <bet> <1-6>',
  slash: { options: [opt.str('bet', 'Amount to bet', true), opt.int('guess', 'Your guess from 1 to 6', true, { min_value: 1, max_value: 6 })] },
  async execute(ctx) {
    const u = ctx.u;
    const bet = await getBet(ctx);
    if (bet === null) return;
    const guess = Number(ctx.args[1]);
    if (!Number.isInteger(guess) || guess < 1 || guess > 6) return ctx.error('Guess a number from 1 to 6: `dice 100 4`.');
    placeBet(u, bet, 'Dice bet');
    let roll = rnd(1, 6);
    if (roll !== guess && chance(winChanceBonus(u) * 0.35)) roll = guess;
    const faces = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    const won = roll === guess;
    const pm = payoutMult(u);
    const payout = won ? Math.round(bet * 5 * pm) : 0;
    settle(u, bet, payout, `Dice guess ${guess}`);
    const net = payout - bet;
    await ctx.reply({
      embeds: [
        embed({
          title: `🎲 You rolled ${faces[roll]} ${roll}`,
          desc: `You guessed **${guess}**.\n\n${won ? `Exact hit! You win **${clv(payout)}** (5x${pm > 1.005 ? ` × ${pm.toFixed(2)}` : ''}).` : 'Not this time.'}\n**Net:** ${net >= 0 ? '+' : '-'}${fmt(Math.abs(net))} 🍀 • **Wallet:** ${clv(u.wallet)}`,
          color: won ? C.green : C.red,
          footer: Tip.gamble,
        }),
      ],
    });
  },
};

// ---------------------------------------------------------------- roulette
const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

function rouletteResult(r: number, choice: string): { win: boolean; mult: number; label: string } {
  if (r === 0) {
    if (choice === 'green') return { win: true, mult: 14, label: 'Green (0)' };
    if (choice === '0') return { win: true, mult: 36, label: 'Straight-up 0' };
    return { win: false, mult: 0, label: 'Green (0)' };
  }
  const color = RED_NUMBERS.has(r) ? 'red' : 'black';
  if (choice === color) return { win: true, mult: 2, label: color };
  if (choice === 'odd' && r % 2 === 1) return { win: true, mult: 2, label: 'Odd' };
  if (choice === 'even' && r % 2 === 0) return { win: true, mult: 2, label: 'Even' };
  if (choice === 'low' && r >= 1 && r <= 12) return { win: true, mult: 3, label: 'Low (1-12)' };
  if (choice === 'high' && r >= 25 && r <= 36) return { win: true, mult: 3, label: 'High (25-36)' };
  if (/^\d+$/.test(choice) && Number(choice) === r) return { win: true, mult: 36, label: `Number ${r}` };
  return { win: false, mult: 0, label: color };
}

const roulette: CommandDef = {
  name: 'roulette',
  aliases: ['rl'],
  category: 'Gambling',
  description: 'European roulette. Bet on red/black (2x), odd/even (2x), low/high (3x), green (14x) or a single number (36x).',
  usage: 'roulette <bet> <red|black|green|odd|even|low|high|0-36>',
  slash: { options: [opt.str('bet', 'Amount to bet', true), opt.str('choice', 'red, black, green, odd, even, low, high or 0-36', true)] },
  async execute(ctx) {
    const u = ctx.u;
    const bet = await getBet(ctx);
    if (bet === null) return;
    const choice = (ctx.args[1] ?? '').toLowerCase();
    const valid = ['red', 'black', 'green', 'odd', 'even', 'low', 'high'].includes(choice) || (/^\d+$/.test(choice) && Number(choice) >= 0 && Number(choice) <= 36);
    if (!valid) return ctx.error('Pick a bet: `red`, `black`, `green`, `odd`, `even`, `low`, `high`, or a number `0–36`.');
    placeBet(u, bet, `Roulette ${choice}`);
    const r = rnd(0, 36);
    const res = rouletteResult(r, choice);
    const pm = payoutMult(u);
    const payout = res.win ? Math.round(bet * res.mult * pm) : 0;
    settle(u, bet, payout, `Roulette ${choice}`);
    const net = payout - bet;
    const col = r === 0 || !RED_NUMBERS.has(r) ? '⚫' : '🔴';
    await ctx.reply({
      embeds: [
        embed({
          title: `🎡 ${r} ${col}`,
          desc: `The wheel spins… **${r}** ${r === 0 ? '🟢' : RED_NUMBERS.has(r) ? '🔴 Red' : '⚫ Black'}!\n\nYou bet **${choice}** — ${res.win ? `win **${clv(payout)}** (${res.mult}x${pm > 1.005 ? ` × ${pm.toFixed(2)}` : ''})!` : 'no win this round.'}\n**Net:** ${net >= 0 ? '+' : '-'}${fmt(Math.abs(net))} 🍀 • **Wallet:** ${clv(u.wallet)}`,
          color: res.win ? C.green : C.red,
          footer: 'Payouts: red/black/odd/even 2x • low/high 3x • green 14x • one number 36x',
        }),
      ],
    });
  },
};

// ---------------------------------------------------------------- blackjack
interface Card {
  rank: string;
  suit: string;
}
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♦', '♣'];

function buildShoe(): Card[] {
  const cards: Card[] = [];
  for (let d = 0; d < 4; d++) for (const s of SUITS) for (const r of RANKS) cards.push({ rank: r, suit: s });
  return shuffle(cards);
}

function drawCard(deck: Card[]): Card {
  if (deck.length < 10) deck.push(...buildShoe());
  return deck.pop()!;
}

function handTotal(cards: Card[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') {
      total += 11;
      aces++;
    } else if (['J', 'Q', 'K'].includes(c.rank)) total += 10;
    else total += Number(c.rank);
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 && total <= 21 };
}

function handStr(cards: Card[], hideSecond = false): string {
  return cards.map((c, i) => (hideSecond && i === 1 ? '🂠' : `${c.rank}${c.suit}`)).join(' ');
}

interface BjState {
  deck: Card[];
  player: Card[];
  dealer: Card[];
  bet: number;
  doubled: boolean;
  done: boolean;
}

function bjRender(state: BjState, note = ''): { embeds: ReturnType<typeof embed>[]; components: ActionRowBuilder<any>[] } {
  const p = handTotal(state.player);
  const d = handTotal(state.dealer);
  const dealerShown = state.done ? `${handStr(state.dealer)} (**${d.total}**)` : `${handStr(state.dealer, true)} (${handTotal([state.dealer[0]!]).total} + ?)`;
  const e = embed({
    title: state.done ? '🃏 Blackjack — Result' : '🃏 Blackjack',
    desc: `**Dealer:** ${dealerShown}\n**You:** ${handStr(state.player)} (**${p.total}**${p.soft ? ' soft' : ''})\n**Bet:** ${clv(state.bet)}${state.doubled ? ' (doubled)' : ''}\n\n${note || (state.done ? '' : 'Hit to take a card. Stand to hold. Double doubles your bet and takes one card.')}`,
    color: state.done ? C.blue : C.green,
    footer: 'Dealer stands on all 17s. Blackjack pays 3:2.',
  });
  const components: ActionRowBuilder<any>[] = [];
  if (!state.done) {
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId('bj:hit').setLabel('Hit').setEmoji('🃏').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('bj:stand').setLabel('Stand').setEmoji('✋').setStyle(ButtonStyle.Secondary),
    );
    if (state.player.length === 2 && !state.doubled) {
      row.addComponents(new ButtonBuilder().setCustomId('bj:double').setLabel('Double').setEmoji('💰').setStyle(ButtonStyle.Success));
    }
    components.push(row);
  }
  return { embeds: [e], components };
}

function bjFinish(state: BjState, u: UserRow, note = ''): { note: string; payout: number } {
  state.done = true;
  const p = handTotal(state.player);
  const d = handTotal(state.dealer);
  // Dealer draws to 17
  while (d.total < 17) {
    state.dealer.push(drawCard(state.deck));
    const nd = handTotal(state.dealer);
    d.total = nd.total;
    d.soft = nd.soft;
  }
  const playerBJ = state.player.length === 2 && p.total === 21;
  const dealerBJ = state.dealer.length === 2 && d.total === 21;
  const pm = payoutMult(u);
  let payout = 0;
  let text = note;
  if (p.total > 21) {
    text += `\n💥 **Bust!** You went over 21 with ${p.total}. You lose ${clv(state.bet)}.`;
  } else if (playerBJ && dealerBJ) {
    payout = state.bet;
    text += '\n🤝 **Push!** Both have blackjack. Your bet is returned.';
  } else if (playerBJ) {
    payout = Math.round(state.bet * 2.5 * pm);
    text += `\n🃏 **BLACKJACK!** You win **${clv(payout)}** (3:2).`;
  } else if (dealerBJ) {
    text += `\n🃏 Dealer has blackjack. You lose ${clv(state.bet)}.`;
  } else if (d.total > 21) {
    payout = Math.round(state.bet * 2 * pm);
    text += `\n🎉 **Dealer busts** with ${d.total}! You win **${clv(payout)}**.`;
  } else if (p.total > d.total) {
    payout = Math.round(state.bet * 2 * pm);
    text += `\n✅ **You win!** ${p.total} beats ${d.total}. You win **${clv(payout)}**.`;
  } else if (p.total === d.total) {
    payout = state.bet;
    text += `\n🤝 **Push.** Both have ${p.total}. Your bet is returned.`;
  } else {
    text += `\n❌ Dealer wins ${d.total} to ${p.total}. You lose ${clv(state.bet)}.`;
  }
  if (payout > 0) addMoney(u, payout, 'gamble_win', 'Blackjack');
  if (payout > state.bet) {
    incStat(u, 'gambles_won');
    incStat(u, 'gambling_won', payout - state.bet);
  } else if (payout < state.bet) {
    incStat(u, 'gambling_lost', state.bet - payout);
  }
  addXP(u, payout > state.bet ? 10 : 5);
  saveUser(u);
  return { note: text, payout };
}

const blackjack: CommandDef = {
  name: 'blackjack',
  aliases: ['bj', '21'],
  category: 'Gambling',
  description: 'Play blackjack against the dealer with interactive buttons.',
  usage: 'blackjack <bet>',
  slash: { options: [opt.str('bet', 'Amount to bet', true)] },
  async execute(ctx) {
    const u = ctx.u;
    const bet = await getBet(ctx);
    if (bet === null) return;
    placeBet(u, bet, 'Blackjack bet');
    saveUser(u);
    const state: BjState = { deck: buildShoe(), player: [], dealer: [], bet, doubled: false, done: false };
    state.player.push(drawCard(state.deck), drawCard(state.deck));
    state.dealer.push(drawCard(state.deck), drawCard(state.deck));

    const p = handTotal(state.player);
    const d = handTotal(state.dealer);
    const playerBJ = p.total === 21;
    const dealerBJ = d.total === 21;

    let note = '';
    let comps: ActionRowBuilder<any>[] = [];
    if (playerBJ || dealerBJ) {
      const fresh = getUser(ctx.invoker.id);
      applyPassive(fresh);
      const res = bjFinish(state, fresh, '');
      note = res.note;
    } else {
      const r = bjRender(state);
      note = 'Your move.';
      comps = r.components;
      void r;
    }
    const rendered = bjRender(state, note);
    const m = await ctx.reply({ embeds: rendered.embeds, components: state.done ? [] : comps });
    if (!m || state.done) return;

    attachSession(m.id, ctx.invoker.id, async (i: ComponentInteraction) => {
      const btn = i as ButtonInteraction;
      const action = btn.customId.split(':')[1];
      const fresh = getUser(btn.user.id);
      applyPassive(fresh);
      if (action === 'hit') {
        state.player.push(drawCard(state.deck));
        if (handTotal(state.player).total > 21) {
          const res = bjFinish(state, fresh);
          closeSession(m.id);
          await btn.update({ embeds: bjRender(state, res.note).embeds, components: [] });
        } else {
          await btn.update({ embeds: bjRender(state, 'You drew a card.').embeds, components: bjRender(state).components });
        }
        return;
      }
      if (action === 'double') {
        if (state.player.length !== 2 || state.doubled) {
          await btn.reply({ content: 'You can only double on your first two cards.', ephemeral: true });
          return;
        }
        if (fresh.wallet < state.bet) {
          await btn.reply({ content: `You need **${clv(state.bet)}** more in your wallet to double.`, ephemeral: true });
          return;
        }
        addMoney(fresh, -state.bet, 'gamble', 'Blackjack double');
        saveUser(fresh);
        state.bet *= 2;
        state.doubled = true;
        state.player.push(drawCard(state.deck));
        const res = bjFinish(state, fresh);
        closeSession(m.id);
        await btn.update({ embeds: bjRender(state, res.note).embeds, components: [] });
        return;
      }
      // stand
      const res = bjFinish(state, fresh);
      closeSession(m.id);
      await btn.update({ embeds: bjRender(state, res.note).embeds, components: [] });
    }, 5 * 60_000);
  },
};

// ---------------------------------------------------------------- highlow
interface HlState {
  bet: number;
  card: number;
  streak: number;
  pot: number;
  done: boolean;
}
const CARD_LABEL = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const CARD_SUIT = ['', '♠️', '♥️', '♦️', '♣️'];

function cardDisplay(n: number): string {
  return `${CARD_LABEL[n]}${pick(CARD_SUIT.slice(1))}`;
}

function hlRender(state: HlState, text = ''): { embeds: ReturnType<typeof embed>[]; components: ActionRowBuilder<any>[] } {
  const e = embed({
    title: '🃏 High or Low?',
    desc: `**Current card:** ${CARD_LABEL[state.card]} (${state.card})\n**Streak:** ${state.streak} • **Pot:** ${clv(state.pot)} (bet ${clv(state.bet)})\n\n${text || 'Will the next card be **higher** or **lower**? A tie is a free redraw. Each correct guess multiplies the pot by **1.85x**. You can cash out any time after one win.'}`,
    color: state.done ? C.blue : C.green,
    footer: 'Cash out before you lose it all!',
  });
  const components: ActionRowBuilder<any>[] = [];
  if (!state.done) {
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId('hl:hi').setLabel('Higher').setEmoji('⬆️').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('hl:lo').setLabel('Lower').setEmoji('⬇️').setStyle(ButtonStyle.Danger),
    );
    if (state.streak > 0) row.addComponents(new ButtonBuilder().setCustomId('hl:cash').setLabel(`Cash Out ${fmt(state.pot)}`).setEmoji('💰').setStyle(ButtonStyle.Primary));
    components.push(row);
  }
  return { embeds: [e], components };
}

const highlow: CommandDef = {
  name: 'highlow',
  aliases: ['hl', 'higher'],
  category: 'Gambling',
  description: 'Guess if the next card is higher or lower. Build a streak and cash out.',
  usage: 'highlow <bet>',
  slash: { options: [opt.str('bet', 'Amount to bet', true)] },
  async execute(ctx) {
    const u = ctx.u;
    const bet = await getBet(ctx);
    if (bet === null) return;
    placeBet(u, bet, 'Highlow bet');
    saveUser(u);
    const state: HlState = { bet, card: rnd(1, 13), streak: 0, pot: bet, done: false };
    const r = hlRender(state);
    const m = await ctx.reply({ embeds: r.embeds, components: r.components });
    if (!m) return;

    attachSession(m.id, ctx.invoker.id, async (i: ComponentInteraction) => {
      const btn = i as ButtonInteraction;
      const action = btn.customId.split(':')[1];
      const fresh = getUser(btn.user.id);
      applyPassive(fresh);

      if (action === 'cash') {
        if (state.streak < 1) {
          await btn.reply({ content: 'Win at least one round before cashing out.', ephemeral: true });
          return;
        }
        const pm = payoutMult(fresh);
        const payout = Math.round(state.pot * pm);
        state.done = true;
        closeSession(m.id);
        addMoney(fresh, payout, 'gamble_win', 'Highlow cash out');
        incStat(fresh, 'gambles_won');
        incStat(fresh, 'gambling_won', Math.max(0, payout - state.bet));
        addXP(fresh, 10);
        saveUser(fresh);
        const text = `💰 **Cashed out!** You take **${clv(payout)}** after a ${state.streak}-card streak${pm > 1.005 ? ` (luck bonus x${pm.toFixed(2)})` : ''}.`;
        await btn.update({ embeds: hlRender(state, text).embeds, components: [] });
        return;
      }

      const next = rnd(1, 13);
      if (next === state.card) {
        await btn.update({ embeds: hlRender(state, `🔁 Tie! ${CARD_LABEL[state.card]} again. Nothing lost — guess again.`).embeds, components: hlRender(state).components });
        return;
      }
      const correct = action === 'hi' ? next > state.card : next < state.card;
      const prev = state.card;
      state.card = next;
      if (correct) {
        state.streak += 1;
        state.pot = Math.round(state.bet * Math.pow(1.85, state.streak));
        if (state.streak >= 7) {
          state.done = true;
          closeSession(m.id);
          const pm = payoutMult(fresh);
          const payout = Math.round(state.pot * pm);
          addMoney(fresh, payout, 'gamble_win', 'Highlow perfection');
          incStat(fresh, 'gambles_won');
          incStat(fresh, 'gambling_won', Math.max(0, payout - state.bet));
          addXP(fresh, 15);
          saveUser(fresh);
          const text = `🔥 **7 in a row!** The table caps the streak and pays you **${clv(payout)}**!`;
          await btn.update({ embeds: hlRender(state, text).embeds, components: [] });
          return;
        }
        await btn.update({
          embeds: hlRender(state, `✅ ${CARD_LABEL[prev]} → ${CARD_LABEL[next]} — correct! Streak **${state.streak}**. Pot is now **${clv(state.pot)}**.`).embeds,
          components: hlRender(state).components,
        });
        return;
      }
      // wrong
      state.done = true;
      state.pot = 0;
      closeSession(m.id);
      incStat(fresh, 'gambling_lost', state.bet);
      addXP(fresh, 4);
      saveUser(fresh);
      await btn.update({
        embeds: hlRender(state, `❌ ${CARD_LABEL[prev]} → ${CARD_LABEL[next]} — wrong guess. You lose ${clv(state.bet)}.`).embeds,
        components: [],
      });
    }, 5 * 60_000);
  },
};

register(slots, coinflip, dice, roulette, blackjack, highlow);
export { rfloat, chance, err, fmt };
