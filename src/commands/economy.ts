import { get, all } from '../db.js';
import type { CompanyRow, EmployeeRow, UserRow } from '../types.js';
import { ITEMS, SHOP_CATEGORIES, findItem, type ItemDef } from '../data/items.js';
import { JOBS, findJob } from '../data/jobs.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { findIndustry } from '../data/industries.js';
import { collectionValueOf } from '../systems/collectValue.js';
import { getHoldings } from '../systems/collectibles.js';
import { getSpouse } from '../systems/relations.js';
import { getOfficeRow } from '../systems/offices.js';
import {
  addEffect,
  addItem,
  addMoney,
  addXP,
  applyPassive,
  bankCap,
  companyBookValue,
  effectiveCharisma,
  effectiveLuck,
  getCompany,
  getUser,
  getInventory,
  getStats,
  hasShield,
  incStat,
  itemBonuses,
  itemCount,
  logTx,
  maxEnergy,
  netWorth,
  parseEffects,
  portfolioValue,
  removeItem,
  saveUser,
} from '../lib/state.js';
import { parseAmount, resolveUserId, type CommandCtx } from '../lib/command.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { makeBanner, makeProfileCard } from '../lib/banner.js';
import { C, RARITY_COLOR, RARITY_LABEL, Tip, bar, clv, embed, err, fmt, info, ok, pct, signed, titleCase } from '../lib/theme.js';
import { DAY, HOUR, MINUTE, fmtDur, rel } from '../lib/time.js';
import { chance, pick, rfloat, rnd, weighted } from '../lib/rng.js';
import { storeSale } from '../systems/modifiers.js';
import { LB_CATEGORIES, MEDALS, leaderboardData } from '../systems/leaderboard.js';
import { NARRATOR, pickLine } from '../lib/narrator.js';
import { ce } from '../lib/emojis.js';
import { getStock, holdingRow } from '../systems/market.js';
import { employeeOf } from '../systems/business.js';
import { itemBonuses as bonuses } from '../lib/state.js';

// ---------------------------------------------------------------- balance
const balance: CommandDef = {
  name: 'balance',
  aliases: ['bal', 'money', 'wallet'],
  category: 'Economy',
  description: 'Show your wallet, bank and net worth.',
  usage: 'balance [@user]',
  slash: { options: [opt.user('user', 'Whose balance to show')] },
  async execute(ctx) {
    const targetId = resolveUserId(ctx.args[0]) ?? ctx.invoker.id;
    const u = targetId === ctx.invoker.id ? ctx.u : getUser(targetId);
    applyPassive(u);
    const comp = getCompany(targetId);
    const e = embed({
      title: `💰 Balance — ${targetId === ctx.invoker.id ? 'You' : `<@${targetId}>`}`,
      color: C.green,
      fields: [
        { name: '👛 Wallet', value: clv(u.wallet), inline: true },
        { name: '🏦 Bank', value: `${clv(u.bank)} / ${fmt(bankCap(u))}`, inline: true },
        { name: '👑 Net worth', value: clv(netWorth(u)), inline: true },
        { name: '📈 Investments', value: clv(Math.round(portfolioValue(targetId))), inline: true },
        { name: '🏢 Company', value: comp ? `${findIndustry(comp.industry)?.icon ?? '🏢'} ${comp.name}` : 'None', inline: true },
        { name: '⭐ Level', value: `${u.level}`, inline: true },
      ],
      footer: Tip.bank,
    });
    await ctx.reply({ embeds: [e] });
  },
};

// ---------------------------------------------------------------- daily
const daily: CommandDef = {
  name: 'daily',
  category: 'Economy',
  description: 'Claim your daily reward. Streaks raise the payout.',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    const now = Date.now();
    const since = now - u.last_daily;
    if (u.last_daily && since < 20 * HOUR) {
      await ctx.reply({ embeds: [err(`You already claimed your daily. Come back in **${fmtDur(20 * HOUR - since)}**.`)], ephemeral: true });
      return;
    }
    u.daily_streak = since < 48 * HOUR ? u.daily_streak + 1 : 1;
    u.last_daily = now;
    const streak = u.daily_streak;
    const luck = effectiveLuck(u);
    const base = 400 + Math.min(streak, 30) * 60 + u.level * 15;
    const luckBonus = Math.round(base * Math.min(0.5, luck * 0.005));
    const roll = rnd(0, 60);
    const total = base + luckBonus + roll;
    addMoney(u, total, 'daily', `Daily reward (streak ${streak})`);
    u.energy = maxEnergy(u);
    u.energy_at = now;
    let crateText = '';
    if (streak % 7 === 0) {
      addItem(u, 'clover_crate', 1);
      crateText = '\n📦 **7-day streak bonus:** +1 Clover Crate!';
    } else if (streak === 1) {
      addItem(u, 'coffee', 1);
      crateText = '\n☕ **Welcome back gift:** +1 Clover Coffee!';
    }
    incStat(u, 'dailies');
    incStat(u, 'best_streak', Math.max(0, streak - (getStats(u).best_streak ?? 0)));
    addXP(u, 30);
    saveUser(u);

    const banner = makeBanner('DAILY REWARD', `Day ${streak} streak — keep it alive!`, 'green', `+${fmt(total)}`);
    const e = embed({
      title: `${ce('calendar', '📅')} Daily Reward`,
      desc: `*${pickLine(NARRATOR.daily)}*${streak > 1 ? `\n*${pickLine(NARRATOR.dailyStreak)}*` : ''}\n\nYou open your daily package and find **${clv(total)}**.${crateText}\n\n**Streak:** 🔥 ${streak} day${streak > 1 ? 's' : ''} (next reward in 20h)\n**Energy:** fully restored ⚡ ${maxEnergy(u)}/${maxEnergy(u)}`,
      color: C.green,
      fields: [
        { name: 'Base', value: clv(base), inline: true },
        { name: 'Luck bonus', value: `+${fmt(luckBonus)}`, inline: true },
        { name: 'Surprise bonus', value: `+${fmt(roll)}`, inline: true },
      ],
      footer: 'Streaks reset if you miss 2 days in a row.',
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

// ---------------------------------------------------------------- weekly
const WEEK_MS = 7 * DAY;

const weekly: CommandDef = {
  name: 'weekly',
  aliases: ['week'],
  category: 'Economy',
  description: 'Claim your weekly payday — a bigger reward on a 7-day timer with its own streak.',
  usage: 'weekly',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    const now = Date.now();
    const s = getStats(u);
    const last = s.last_weekly ?? 0;
    const since = now - last;
    if (last && since < WEEK_MS) {
      await ctx.reply({
        embeds: [err(`Your weekly payday is not ready yet. Come back in **${fmtDur(WEEK_MS - since)}** (${rel(last + WEEK_MS)}).`)],
        ephemeral: true,
      });
      return;
    }
    const streak = last && since < 10 * DAY ? (s.weekly_streak ?? 1) + 1 : 1;
    s.last_weekly = now;
    s.weekly_streak = streak;
    u.stats = JSON.stringify(s);
    const luck = effectiveLuck(u);
    const base = 2500 + u.level * 120 + Math.min(streak, 12) * 200;
    const luckBonus = Math.round(base * Math.min(0.5, luck * 0.005));
    const total = base + luckBonus;
    addMoney(u, total, 'weekly', `Weekly reward (streak ${streak})`);
    addItem(u, 'clover_crate', 1);
    const items = ['📦 Clover Crate x1'];
    let streakGift = '';
    if (streak % 4 === 0) {
      addItem(u, 'mystery_box', 1);
      items.push('🎁 Mystery Box x1');
      streakGift = `\n${ce('gift', '🎁')} **${streak}-week streak bonus:** +1 Mystery Box!`;
    }
    incStat(u, 'weeklies');
    const prevBest = s.best_week_streak ?? 0;
    incStat(u, 'best_week_streak', Math.max(0, streak - prevBest));
    const xp = addXP(u, 80);
    saveUser(u);

    const banner = makeBanner('WEEKLY PAYDAY', `Week ${streak} — the envelope is thicker`, 'green', `+${fmt(total)}`);
    const e = embed({
      title: `${ce('gift', '🎁')} Weekly Payday`,
      desc: `*${pickLine(NARRATOR.weekly)}*${streak > 1 ? `\n*${pickLine(NARRATOR.dailyStreak)}*` : ''}\n\nThe weekly envelope holds **${clv(total)}** and a few extras.${streakGift}\n\n**Streak:** 🔥 ${streak} week${streak > 1 ? 's' : ''} (claim again in 7 days; miss 10+ days and it resets)\n**In the envelope:** ${items.join(' • ')}`,
      color: C.green,
      fields: [
        { name: 'Base', value: clv(base), inline: true },
        { name: 'Luck bonus', value: `+${fmt(luckBonus)}`, inline: true },
        { name: 'XP', value: `+${fmt(xp.gained)}`, inline: true },
      ],
      footer: 'Weekly, daily and monthly rewards each keep their own timer.',
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

// ---------------------------------------------------------------- monthly
const MONTH_MS = 30 * DAY;

const monthly: CommandDef = {
  name: 'monthly',
  aliases: ['month'],
  category: 'Economy',
  description: 'Claim your monthly payday — the big envelope, on a 30-day timer.',
  usage: 'monthly',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    const now = Date.now();
    const s = getStats(u);
    const last = s.last_monthly ?? 0;
    const since = now - last;
    if (last && since < MONTH_MS) {
      await ctx.reply({
        embeds: [err(`Your monthly payday is not ready yet. Come back in **${fmtDur(MONTH_MS - since)}** (${rel(last + MONTH_MS)}).`)],
        ephemeral: true,
      });
      return;
    }
    const streak = last && since < 45 * DAY ? (s.monthly_streak ?? 1) + 1 : 1;
    s.last_monthly = now;
    s.monthly_streak = streak;
    u.stats = JSON.stringify(s);
    const luck = effectiveLuck(u);
    const base = 12000 + u.level * 300 + Math.min(streak, 12) * 500;
    const luckBonus = Math.round(base * Math.min(0.5, luck * 0.005));
    const total = base + luckBonus;
    addMoney(u, total, 'monthly', `Monthly reward (streak ${streak})`);
    addItem(u, 'clover_crate', 2);
    addItem(u, 'mystery_box', 1);
    addItem(u, 'greater_luck', 1);
    addItem(u, 'fortune_potion', 1);
    const items = ['📦 Clover Crate x2', '🎁 Mystery Box x1', '🍀 Four-Leaf Elixir x1', '🔮 Fortune Tonic x1'];
    let streakGift = '';
    if (streak % 3 === 0) {
      addItem(u, 'golden_clover', 1);
      items.push('🌟 Golden Clover x1');
      streakGift = `\n${ce('crown', '👑')} **${streak}-month streak bonus:** a Golden Clover! The valley is impressed, quietly.`;
    }
    incStat(u, 'monthlies');
    const prevBest = s.best_month_streak ?? 0;
    incStat(u, 'best_month_streak', Math.max(0, streak - prevBest));
    const xp = addXP(u, 220);
    saveUser(u);

    const banner = makeBanner('MONTHLY PAYDAY', `Month ${streak} — the books close in your favour`, 'gold', `+${fmt(total)}`);
    const e = embed({
      title: `${ce('crown', '👑')} Monthly Payday`,
      desc: `*${pickLine(NARRATOR.monthly)}*\n\nThirty days of small decisions, counted up: **${clv(total)}** and a proper hamper of extras.${streakGift}\n\n**Streak:** 🔥 ${streak} month${streak > 1 ? 's' : ''} (claim again in 30 days; miss 45+ days and it resets)\n**In the hamper:** ${items.join(' · ')}`,
      color: C.gold,
      fields: [
        { name: 'Base', value: clv(base), inline: true },
        { name: 'Luck bonus', value: `+${fmt(luckBonus)}`, inline: true },
        { name: 'XP', value: `+${fmt(xp.gained)}`, inline: true },
      ],
      footer: 'Monthly, weekly and daily rewards each keep their own timer.',
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

// ---------------------------------------------------------------- profile
function effectsText(u: UserRow): string {
  const fx = parseEffects(u);
  if (!fx.length) return 'None';
  return fx.map((f) => `${f.icon ?? '✨'} ${f.name} (${f.stat} +${f.value % 1 === 0 ? f.value : Math.round(f.value * 100) + '%'}) ${rel(f.expiresAt)}`).join('\n');
}

const profile: CommandDef = {
  name: 'profile',
  aliases: ['p', 'card'],
  category: 'Economy',
  description: 'Show your full profile card with stats, job, company and effects.',
  usage: 'profile [@user]',
  slash: { options: [opt.user('user', 'Whose profile to show')] },
  async execute(ctx) {
    const targetId = resolveUserId(ctx.args[0]) ?? ctx.invoker.id;
    const u = targetId === ctx.invoker.id ? ctx.u : getUser(targetId);
    applyPassive(u);
    applyPassive(u);
    const job = u.job_id ? findJob(u.job_id) : null;
    const comp = getCompany(targetId);
    const ind = comp ? findIndustry(comp.industry) : null;
    const emp = employeeOf(targetId);
    const luck = effectiveLuck(u);
    const user = await ctx.client.users.fetch(targetId).catch(() => null);
    const title = u.title ?? (u.level >= 25 ? 'Valley Legend' : u.level >= 10 ? 'Rising Star' : 'Clover Citizen');
    const card = makeProfileCard(
      {
        name: user?.username ?? `User ${targetId.slice(-4)}`,
        title,
        level: u.level,
        xp: u.xp,
        xpNeeded: 100 + (u.level - 1) * 80,
        wallet: u.wallet,
        bank: u.bank,
        luck,
        charisma: effectiveCharisma(u),
        intellect: u.attr_intellect,
        stamina: u.attr_stamina,
        energy: u.energy,
        maxEnergy: maxEnergy(u),
        job: job ? `${job.icon} ${job.name}` : 'Unemployed',
        company: comp ? `${ind?.icon ?? '🏢'} ${comp.name}` : emp ? `Employed at ${emp.company.name}` : 'No company',
        netWorth: netWorth(u),
        streak: u.daily_streak,
      },
      job ? (['gold', 'green', 'teal', 'blue'] as const)[job.shiftSec % 4]! : 'green',
    );
    const nw = netWorth(u);
    const e = embed({
      title: `🍀 ${user?.username ?? 'Profile'}`,
      desc: `${u.title ? `**Title:** ${u.title}\n` : ''}**Energy:** ${bar(u.energy, maxEnergy(u), 10)} ${u.energy}/${maxEnergy(u)}\n**XP:** ${bar(u.xp, 100 + (u.level - 1) * 80, 10)} ${u.xp}/${100 + (u.level - 1) * 80}`,
      color: C.green,
      fields: [
        { name: '💼 Job', value: job ? `${job.icon} **${job.name}** at ${job.company} • Lv ${u.job_level}` : 'Unemployed — use `jobs`', inline: true },
        { name: '🏢 Business', value: comp ? `${ind?.icon ?? '🏢'} **${comp.name}** • Lv ${comp.level} • ${comp.branches} branch${comp.branches > 1 ? 'es' : ''}` : emp ? `Works at **${emp.company.name}** (${fmt(emp.wage)}/h)` : 'None — use `biz create`', inline: true },
        { name: '🎯 Attribute points', value: `${u.attr_points} unspent — use \`train <attr>\``, inline: true },
        { name: '💰 Net worth', value: clv(nw), inline: true },
        { name: '📈 Shares value', value: clv(Math.round(portfolioValue(targetId))), inline: true },
        { name: '🏦 Credit score', value: `${u.credit_score}`, inline: true },
        { name: '✨ Active effects', value: effectsText(u) },
      ],
      image: card ? undefined : undefined,
      footer: `Level ${u.level} • ${fmt(u.xp)}/${fmt(100 + (u.level - 1) * 80)} XP`,
    });
    // Use the card as the main image
    const e2 = embed({
      title: `🍀 ${user?.username ?? 'Profile'}`,
      desc: `${u.title ? `**Title:** ${u.title}\n` : ''}**Energy:** ${bar(u.energy, maxEnergy(u), 10)} ${u.energy}/${maxEnergy(u)} • **XP:** ${bar(u.xp, 100 + (u.level - 1) * 80, 10)} ${u.xp}/${100 + (u.level - 1) * 80}`,
      color: C.green,
      fields: [
        { name: '💼 Job', value: job ? `${job.icon} **${job.name}** at ${job.company} • Lv ${u.job_level}` : 'Unemployed — use `jobs`', inline: true },
        { name: '🏢 Business', value: comp ? `${ind?.icon ?? '🏢'} **${comp.name}** • Lv ${comp.level}` : emp ? `Works at **${emp.company.name}**` : 'None — use `biz create`', inline: true },
        { name: '🎯 Attribute points', value: `${u.attr_points} unspent`, inline: true },
        { name: '✨ Effects', value: effectsText(u) },
      ],
      image: 'attachment://card.png',
      footer: Tip.luck,
    });
    void e;
    await ctx.reply({ embeds: [e2], files: [card] });
  },
};

// ---------------------------------------------------------------- bank / deposit / withdraw
const bank: CommandDef = {
  name: 'bank',
  category: 'Economy',
  description: 'Show your bank account, interest and capacity.',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    const cap = bankCap(u);
    const perPeriod = Math.floor(u.bank * 0.01);
    const e = embed({
      title: '🏦 Clover Bank',
      desc: `**Balance:** ${clv(u.bank)} / ${fmt(cap)}\n${bar(u.bank, cap, 16)}\n\nInterest: **1% every 6 hours** (up to 4 periods while away). Next interest in ${rel(u.last_interest + 6 * HOUR)}.\nBanked money **cannot be robbed**.`,
      color: C.blue,
      fields: [
        { name: 'Next interest (est.)', value: `+${fmt(perPeriod)} 🍀`, inline: true },
        { name: 'Wallet', value: clv(u.wallet), inline: true },
        { name: 'Loan owed', value: u.loan_principal > 0 ? clv(Math.round(u.loan_principal * 1.12)) + ` • due ${rel(u.loan_due)}` : 'None', inline: true },
      ],
      footer: Tip.bank,
    });
    await ctx.reply({ embeds: [e] });
  },
};

const deposit: CommandDef = {
  name: 'deposit',
  aliases: ['dep'],
  category: 'Economy',
  description: 'Move money from your wallet into the bank.',
  usage: 'deposit <amount|all>',
  slash: { options: [opt.str('amount', 'Amount to deposit, or "all"', true)] },
  async execute(ctx) {
    const u = ctx.u;
    const amt = parseAmount(ctx.args[0], u.wallet);
    if (amt === null) return ctx.error('Usage: `deposit <amount|all>`');
    const room = bankCap(u) - u.bank;
    const amount = amt === 'all' ? Math.min(u.wallet, room) : amt;
    if (room <= 0) return ctx.error(`Your bank is full (${fmt(bankCap(u))}). Upgrade your level to raise the limit.`);
    if (amount <= 0) return ctx.error('You have nothing to deposit.');
    if (amount > u.wallet) return ctx.error(`You only have ${clv(u.wallet)} in your wallet.`);
    if (amount > room) return ctx.error(`Your bank has room for only ${clv(room)}.`);
    u.wallet -= amount;
    u.bank += amount;
    logTx(u.user_id, 'deposit', -amount, 'Deposit to bank');
    saveUser(u);
    await ctx.reply({ embeds: [ok('Deposited', `*${pickLine(NARRATOR.deposit)}*\nYou moved **${clv(amount)}** into the bank.\n🏦 Bank: ${clv(u.bank)} / ${fmt(bankCap(u))}`)] });
  },
};

const withdraw: CommandDef = {
  name: 'withdraw',
  aliases: ['wd'],
  category: 'Economy',
  description: 'Move money from your bank into your wallet.',
  usage: 'withdraw <amount|all>',
  slash: { options: [opt.str('amount', 'Amount to withdraw, or "all"', true)] },
  async execute(ctx) {
    const u = ctx.u;
    const amt = parseAmount(ctx.args[0], u.bank);
    if (amt === null) return ctx.error('Usage: `withdraw <amount|all>`');
    const amount = amt === 'all' ? u.bank : amt;
    if (amount <= 0) return ctx.error('You have nothing in the bank.');
    if (amount > u.bank) return ctx.error(`You only have ${clv(u.bank)} in the bank.`);
    u.bank -= amount;
    u.wallet += amount;
    logTx(u.user_id, 'withdraw', amount, 'Withdraw from bank');
    saveUser(u);
    await ctx.reply({ embeds: [ok('Withdrawn', `*${pickLine(NARRATOR.withdraw)}*\nYou took **${clv(amount)}** out of the bank.\n👛 Wallet: ${clv(u.wallet)}`)] });
  },
};

// ---------------------------------------------------------------- pay
const pay: CommandDef = {
  name: 'pay',
  aliases: ['transfer'],
  category: 'Economy',
  description: 'Send money to another player (2% transfer fee).',
  usage: 'pay @user <amount>',
  slash: { options: [opt.user('user', 'Who to pay', true), opt.str('amount', 'Amount to send', true)] },
  async execute(ctx) {
    const targetId = resolveUserId(ctx.args[0]);
    const amt = parseAmount(ctx.args[1], ctx.u.wallet);
    if (!targetId) return ctx.error('Mention a player to pay. Example: `pay @Clover 500`');
    if (targetId === ctx.invoker.id) return ctx.error('You cannot pay yourself.');
    if (amt === null || amt === 'all') return ctx.error('Give a real amount. Example: `pay @Clover 500`');
    const amount = amt;
    if (amount < 10) return ctx.error('The minimum transfer is 10 🍀.');
    const fee = Math.max(1, Math.round(amount * 0.02));
    const total = amount + fee;
    if (ctx.u.wallet < total) return ctx.error(`You need ${clv(total)} (includes the 2% fee of ${fmt(fee)}).`);
    const target = get<UserRow>('SELECT * FROM users WHERE user_id = ?', targetId) ?? getUser(targetId);
    ctx.u.wallet -= total;
    target.wallet += amount;
    logTx(ctx.u.user_id, 'pay', -total, `Paid <@${targetId}> (fee ${fee})`);
    logTx(targetId, 'received', amount, `Payment from <@${ctx.invoker.id}>`);
    saveUser(ctx.u);
    saveUser(target);
    await ctx.reply({
      embeds: [
        ok('Payment sent', `You sent **${clv(amount)}** to <@${targetId}>.\nFee (2%): ${fmt(fee)} 🍀 • Total: ${clv(total)}`, Tip.fees),
      ],
    });
  },
};

// ---------------------------------------------------------------- rob
const rob: CommandDef = {
  name: 'rob',
  aliases: ['steal'],
  category: 'Economy',
  description: 'Try to steal from another player\'s wallet. Risky!',
  usage: 'rob @user',
  slash: { options: [opt.user('user', 'Who to rob', true)] },
  async execute(ctx) {
    const u = ctx.u;
    const now = Date.now();
    const targetId = resolveUserId(ctx.args[0]);
    if (!targetId) return ctx.error('Mention a player to rob.');
    if (targetId === u.user_id) return ctx.error('You cannot rob yourself.');
    if (now - u.last_rob < 10 * MINUTE) return ctx.error(`Lay low for **${fmtDur(10 * MINUTE - (now - u.last_rob))}** before trying again.`);
    const target = get<UserRow>('SELECT * FROM users WHERE user_id = ?', targetId);
    if (!target) return ctx.error('That player has not started playing Clover yet.');
    applyPassive(target);
    if (target.wallet < 200) return ctx.error('That player has almost nothing in their wallet. Not worth the risk.');
    u.last_rob = now;
    if (hasShield(target)) {
      const { consumeShield } = await import('../lib/state.js');
      consumeShield(target);
      saveUser(target);
      incStat(u, 'rob_fails');
      saveUser(u);
      return ctx.reply({ embeds: [embed({ title: '🛡️ Blocked!', desc: `<@${targetId}> had a **Guardian Shield** active. Your attempt failed and you lie low for 10 minutes.`, color: C.orange })] });
    }
    const luck = effectiveLuck(u);
    const targetLuck = effectiveLuck(target);
    const successChance = Math.max(0.15, Math.min(0.8, 0.4 + (luck - targetLuck) * 0.003));
    if (chance(successChance)) {
      const stolen = Math.max(50, Math.min(5000, Math.round(target.wallet * rfloat(0.08, 0.18))));
      target.wallet -= stolen;
      u.wallet += stolen;
      logTx(targetId, 'robbed', -stolen, `Robbed by <@${u.user_id}>`);
      logTx(u.user_id, 'rob', stolen, `Robbed <@${targetId}>`);
      incStat(u, 'robs');
      saveUser(target);
      saveUser(u);
      return ctx.reply({ embeds: [embed({ title: '🕶️ Clean getaway!', desc: `You slipped away with **${clv(stolen)}** from <@${targetId}>'s wallet.`, color: C.orange, footer: Tip.bank })] });
    }
    const fine = Math.max(25, Math.min(700, Math.round(u.wallet * rfloat(0.05, 0.1))));
    const payFine = Math.min(fine, u.wallet);
    u.wallet -= payFine;
    target.wallet += payFine;
    logTx(u.user_id, 'rob_fail', -payFine, `Caught robbing <@${targetId}>`);
    logTx(targetId, 'rob_comp', payFine, `Compensation from <@${u.user_id}>`);
    incStat(u, 'rob_fails');
    saveUser(target);
    saveUser(u);
    await ctx.reply({ embeds: [embed({ title: '🚨 Caught!', desc: `You tripped the alarm and had to pay **${clv(payFine)}** to <@${targetId}> as compensation.\nYour Luck was ${luck}. Better luck next time.`, color: C.red })] });
  },
};

// ---------------------------------------------------------------- shop / buy / sell
function saleInfo() {
  return storeSale();
}

const shop: CommandDef = {
  name: 'shop',
  aliases: ['store'],
  category: 'Economy',
  description: 'Browse the Clover Store: potions, tools, food, collectibles and crates.',
  usage: 'shop [category|item]',
  slash: { options: [opt.str('query', 'Category or item name')] },
  async execute(ctx) {
    const sale = saleInfo();
    const query = ctx.args.join(' ').trim();
    const saleTag = sale.factor < 1 ? `\n\n🔥 **${sale.label}:** ${Math.round((1 - sale.factor) * 100)}% off everything right now!` : '';
    if (!query) {
      const fields = SHOP_CATEGORIES.map((cat) => {
        const items = Object.values(ITEMS).filter((i) => cat.types.includes(i.type));
        const names = items.slice(0, 6).map((i) => `${i.icon} ${i.name}`).join(' • ');
        return { name: `${cat.label} (${items.length})`, value: `${names}${items.length > 6 ? ' • …' : ''}\n\`shop ${cat.id}\` to browse` };
      });
      const e = embed({
        title: '🛒 Clover Store',
        desc: `Welcome to the store! Use \`buy <item> [qty]\` to buy and \`sell <item> [qty]\` to sell.${saleTag}`,
        color: C.gold,
        fields: [...fields, { name: '💡 Did you know?', value: 'Tools give passive bonuses for as long as you own them. Potions give timed effects. Crates hold random prizes.' }],
      });
      await ctx.reply({ embeds: [e] });
      return;
    }
    const cat = SHOP_CATEGORIES.find((c) => c.id === query.toLowerCase() || c.label.toLowerCase().includes(query.toLowerCase()));
    if (cat) {
      const items = Object.values(ITEMS).filter((i) => cat.types.includes(i.type));
      const fields = items.map((i) => {
        const price = Math.max(1, Math.round(i.price * sale.factor));
        const priceText = sale.factor < 1 ? `~~${fmt(i.price)}~~ **${fmt(price)}** 🍀` : `${fmt(price)} 🍀`;
        const extra = i.effect ? (i.effect.stat === 'crate' ? '📦 Contains random loot' : i.effect.durationMs ? `${i.effect.label} • ${fmtDur(i.effect.durationMs)}` : i.effect.label) : i.passive ? `Passive: ${Object.entries(i.passive).map(([k, v]) => `+${Math.round(v * 100)}% ${k}`).join(', ')}` : i.slot ? (i.slot === 'office' ? '🪑 Office furniture' : `👕 Wearable · ${titleCase(i.slot)} slot`) : '';
        return { name: `${i.icon} ${i.name} — ${priceText}`, value: `${i.desc}${extra ? `\n*${extra}*` : ''}` };
      });
      await ctx.reply({ embeds: [embed({ title: `🛒 Store — ${cat.label}`, desc: `Use \`buy <item> [qty]\` to purchase.${saleTag}`, color: C.gold, fields })] });
      return;
    }
    const item = findItem(query);
    if (!item) return ctx.error('No such item or category. Use `shop` to see everything.');
    const price = Math.max(1, Math.round(item.price * sale.factor));
    const owned = itemCount(ctx.u, item.key);
    const e = embed({
      title: `${item.icon} ${item.name}`,
      desc: item.desc + (item.lore ? `\n\n*${item.lore}*` : ''),
      color: RARITY_COLOR[item.rarity],
      fields: [
        { name: 'Price', value: sale.factor < 1 ? `~~${fmt(item.price)}~~ **${fmt(price)} 🍀**` : `${fmt(price)} 🍀`, inline: true },
        { name: 'Sell value', value: `${fmt(item.sell)} 🍀`, inline: true },
        { name: 'Rarity', value: `${RARITY_LABEL[item.rarity]} • ${titleCase(item.type)}`, inline: true },
        ...(item.effect ? [{ name: 'Effect', value: item.effect.stat === 'crate' ? 'Open for random loot' : `${item.effect.label}${item.effect.durationMs ? ` for ${fmtDur(item.effect.durationMs)}` : ''}`, inline: false }] : []),
        ...(item.passive ? [{ name: 'Passive (while owned)', value: Object.entries(item.passive).map(([k, v]) => `+${v < 1 ? Math.round(v * 100) + '%' : v} ${titleCase(k)}`).join(' • '), inline: false }] : []),
        ...(item.slot ? [{ name: item.slot === 'office' ? 'Room furniture' : `Wearable · ${titleCase(item.slot)} slot`, value: item.slot === 'office' ? `Place it in your room with \`office place ${item.key}\`.` : `Equip it on your cat with \`equip ${item.key}\`.`, inline: false }] : []),
        { name: 'You own', value: `${owned}`, inline: true },
      ],
      footer: `Buy with: buy ${item.key} 1`,
    });
    await ctx.reply({ embeds: [e] });
  },
};

function splitItemAndQty(ctx: CommandCtx): { item: ItemDef | undefined; rawName: string; qty: number | 'all' } {
  const args = [...ctx.args];
  let qty: number | 'all' = 1;
  if (args.length >= 2) {
    const last = args[args.length - 1]!;
    const parsed = parseAmount(last);
    if (parsed !== null) {
      qty = parsed;
      args.pop();
    } else if (last.toLowerCase() === 'all') {
      qty = 'all';
      args.pop();
    }
  }
  const rawName = args.join(' ').trim();
  const item = findItem(rawName) ?? findItem(args[0] ?? '');
  return { item, rawName, qty };
}

const buy: CommandDef = {
  name: 'buy',
  category: 'Economy',
  description: 'Buy an item from the Clover Store.',
  usage: 'buy <item> [quantity]',
  slash: { options: [opt.str('item', 'Item name or key', true), opt.str('quantity', 'How many (default 1)')] },
  async execute(ctx) {
    const { item, qty } = splitItemAndQty(ctx);
    if (!item) return ctx.error('No such item. Use `shop` to see the item list.');
    const sale = saleInfo();
    const unit = Math.max(1, Math.round(item.price * sale.factor));
    const count = qty === 'all' ? Math.floor(ctx.u.wallet / unit) : qty;
    if (!Number.isFinite(count) || count < 1) return ctx.error('Quantity must be at least 1.');
    const total = unit * count;
    if (ctx.u.wallet < total) return ctx.error(`That costs **${clv(total)}**. You have ${clv(ctx.u.wallet)} in your wallet.`);
    addMoney(ctx.u, -total, 'shop', `Bought ${count}x ${item.name}`);
    addItem(ctx.u, item.key, count);
    incStat(ctx.u, 'items_bought', count);
    saveUser(ctx.u);
    await ctx.reply({
      embeds: [
        ok(`Bought ${item.icon} ${item.name} x${count}`, `*${pickLine(NARRATOR.buy)}*\nYou paid **${clv(total)}**${sale.factor < 1 ? ` (${Math.round((1 - sale.factor) * 100)}% flash sale!)` : ''}.\n👛 Wallet: ${clv(ctx.u.wallet)}\n\n${item.usable ? `Use it with \`use ${item.key}\`.` : item.passive ? 'Its passive bonus is active right away.' : item.slot === 'office' ? `Place it in your room with \`office place ${item.key}\`.` : item.slot ? `Wear it with \`equip ${item.key}\`, then run \`look\` to see your cat.` : 'Added to your inventory.'}`),
      ],
    });
  },
};

const sell: CommandDef = {
  name: 'sell',
  category: 'Economy',
  description: 'Sell an item from your inventory for Clovers.',
  usage: 'sell <item> [quantity|all]',
  slash: { options: [opt.str('item', 'Item name or key', true), opt.str('quantity', 'How many, or "all"')] },
  async execute(ctx) {
    const { item, qty } = splitItemAndQty(ctx);
    if (!item) return ctx.error('No such item. Check `inventory`.');
    const owned = itemCount(ctx.u, item.key);
    if (owned < 1) return ctx.error(`You do not own **${item.name}**.`);
    const count = qty === 'all' ? owned : Math.min(owned, qty);
    if (count < 1) return ctx.error('Quantity must be at least 1.');
    const total = item.sell * count;
    removeItem(ctx.u, item.key, count);
    addMoney(ctx.u, total, 'shop_sell', `Sold ${count}x ${item.name}`);
    saveUser(ctx.u);
    await ctx.reply({ embeds: [ok('Sold', `You sold ${item.icon} **${item.name}** x${count} for **${clv(total)}**.\n👛 Wallet: ${clv(ctx.u.wallet)}`)] });
  },
};

// ---------------------------------------------------------------- inventory
const inventory: CommandDef = {
  name: 'inventory',
  aliases: ['inv', 'bag'],
  category: 'Economy',
  description: 'Show everything you own.',
  slash: {},
  async execute(ctx) {
    const inv = getInventory(ctx.u);
    const entries = Object.entries(inv).filter(([, n]) => n > 0);
    if (!entries.length) {
      await ctx.reply({ embeds: [info('🎒 Inventory', 'Your bag is empty. Visit `shop` to buy potions, tools and crates.')] });
      return;
    }
    const lines = entries.map(([key, n]) => {
      const def = ITEMS[key];
      if (!def) return `• ${key} x${n}`;
      return `${def.icon} **${def.name}** x${n} — *${RARITY_LABEL[def.rarity]}*${def.usable ? ' • usable' : ''}${def.passive ? ' • passive' : ''}${def.slot ? (def.slot === 'office' ? ' • furniture' : ` • ${def.slot}`) : ''}`;
    });
    // chunk lines into fields of ~12
    const chunks: string[] = [];
    for (let i = 0; i < lines.length; i += 12) chunks.push(lines.slice(i, i + 12).join('\n'));
    const total = entries.reduce((sum, [k, n]) => sum + (ITEMS[k]?.sell ?? 0) * n, 0);
    const b = bonuses(ctx.u);
    const e = embed({
      title: '🎒 Inventory',
      desc: `Total sell value: **${clv(total)}**`,
      color: C.purple,
      fields: chunks.map((c, i) => ({ name: i === 0 ? 'Items' : 'Items (cont.)', value: c })),
      footer: `Passive bonuses: +${b.luck} Luck • +${Math.round(b.pay * 100)}% pay • +${Math.round(b.biz * 100)}% business • +${Math.round(b.gamble * 100)}% gambling`,
    });
    await ctx.reply({ embeds: [e] });
  },
};

// ---------------------------------------------------------------- use
function rollCrate(def: ItemDef, u: UserRow): string {
  const loot = def.loot ?? [];
  const entry = weighted(loot.map((l) => [l, l.weight] as [typeof l, number]));
  if (entry.kind === 'nothing') return '…nothing. Empty! Try again.';
  if (entry.kind === 'cash') {
    const amount = rnd(entry.min ?? 100, entry.max ?? 100);
    addMoney(u, amount, 'crate', `Opened ${def.name}`);
    return `**${clv(amount)}**`;
  }
  const key = entry.key ?? 'coffee';
  const qty = rnd(entry.min ?? 1, entry.max ?? 1);
  addItem(u, key, qty);
  return `${ITEMS[key]?.icon ?? '🎁'} **${ITEMS[key]?.name ?? key}** x${qty}`;
}

const use: CommandDef = {
  name: 'use',
  category: 'Economy',
  description: 'Use a potion, food, crate or deed from your inventory.',
  usage: 'use <item> [quantity]',
  slash: { options: [opt.str('item', 'Item name or key', true), opt.str('quantity', 'How many crates to open (default 1)')] },
  async execute(ctx) {
    const u = ctx.u;
    const { item, qty } = splitItemAndQty(ctx);
    if (!item) return ctx.error('No such item. Check `inventory`.');
    const owned = itemCount(u, item.key);
    if (owned < 1) return ctx.error(`You do not own **${item.name}**.`);

    // Gold mine claim: instant cash
    if (item.key === 'gold_mine_claim') {
      removeItem(u, item.key, 1);
      addMoney(u, 45000, 'claim', 'Redeemed gold mine claim');
      saveUser(u);
      await ctx.reply({ embeds: [ok('⛏️ Gold Mine Claim Redeemed', `You sold the ore from your mine for **${clv(45000)}**!`)] });
      return;
    }

    if (item.slot && item.slot !== 'office') return ctx.error(`**${item.name}** is a wearable. Put it on with \`equip ${item.key}\`, then run \`look\` to see your cat.`);
    if (item.slot === 'office') return ctx.error(`**${item.name}** is furniture. Place it in your room with \`office place ${item.key}\`, then run \`office\`.`);
    if (!item.usable) return ctx.error(`**${item.name}** cannot be used directly.${item.passive ? ' Its bonus is passive while you own it.' : ' Sell it or keep it as a collectible.'}`);
    const eff = item.effect!;

    if (eff.stat === 'crate') {
      const count = qty === 'all' ? Math.min(owned, 10) : Math.min(owned, Math.max(1, Math.floor(qty)), 10);
      const results: string[] = [];
      let cashTotal = 0;
      for (let i = 0; i < count; i++) {
        const text = rollCrate(item, u);
        if (text.startsWith('**')) {
          const m = text.match(/[\d,]+/);
          if (m) cashTotal += Number(m[0].replace(/,/g, ''));
        }
        results.push(`${i + 1}. ${text}`);
      }
      removeItem(u, item.key, count);
      addXP(u, 15 * count);
      incStat(u, 'crates_opened', count);
      saveUser(u);
      const banner = makeBanner('CRATE OPENED', `${item.icon} ${item.name} x${count}`, 'purple', cashTotal > 0 ? `+${fmt(cashTotal)}` : undefined);
      const e = embed({
        title: `${item.icon} You open ${item.name}${count > 1 ? ` x${count}` : ''}`,
        desc: results.join('\n') + (cashTotal > 0 ? `\n\n💰 Cash found: **${clv(cashTotal)}**` : ''),
        color: RARITY_COLOR[item.rarity],
        banner,
      });
      await ctx.reply({ embeds: [e], files: [banner] });
      return;
    }

    if (eff.stat === 'energy') {
      const count = Math.min(owned, qty === 'all' ? 10 : Math.floor(qty));
      let restored = 0;
      let used = 0;
      const max = maxEnergy(u);
      for (let i = 0; i < count; i++) {
        if (u.energy >= max) break;
        u.energy = Math.min(max, u.energy + eff.value);
        restored += eff.value;
        used++;
        removeItem(u, item.key, 1);
      }
      if (used === 0) return ctx.error('Your energy is already full.');
      saveUser(u);
      await ctx.reply({ embeds: [ok(`${item.icon} ${item.name} consumed`, `You feel refreshed! Energy: **${u.energy}/${max}**${eff.value >= 100 ? '' : ''}.\nUsed ${used}.`)] });
      return;
    }

    // Timed effect potion
    removeItem(u, item.key, 1);
    const duration = eff.durationMs ?? 30 * MINUTE;
    addEffect(u, { id: item.key, name: item.name, stat: eff.stat, value: eff.value, icon: item.icon }, duration);
    saveUser(u);
    const banner = makeBanner('POTION USED', `${item.icon} ${eff.label}`, eff.stat === 'luck' ? 'green' : eff.stat === 'shield' ? 'teal' : 'purple', fmtDur(duration));
    const e = embed({
      title: `${item.icon} ${item.name} activated!`,
      desc: `**${eff.label}** for **${fmtDur(duration)}**.\nEnds ${rel(Date.now() + duration)}.`,
      color: RARITY_COLOR[item.rarity],
      footer: eff.stat === 'luck' ? Tip.luck : eff.stat === 'insight' ? 'Now run `stock <symbol>` to see forecasts.' : undefined,
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

// ---------------------------------------------------------------- leaderboard
const leaderboard: CommandDef = {
  name: 'leaderboard',
  aliases: ['lb', 'top', 'richest'],
  category: 'Economy',
  description: 'Local and global leaderboards across eight categories.',
  usage: 'leaderboard [category] [global|server]',
  examples: ['leaderboard', 'leaderboard traders server', 'leaderboard anglers', 'leaderboard pets server'],
  slash: {
    options: [
      opt.choices('category', 'What to rank (default: networth)', ['networth', 'level', 'workers', 'gamblers', 'traders', 'anglers', 'explorers', 'pets']),
      opt.choices('scope', 'Global (all servers) or this server only', ['global', 'server']),
      opt.int('limit', 'How many players to show (5–25)', false, { min_value: 5, max_value: 25 }),
    ],
  },
  async execute(ctx) {
    const rawCat = (ctx.args[0] ?? 'networth').toLowerCase();
    let scopeArg = (ctx.args[1] ?? '').toLowerCase();
    let limitArg = ctx.args[2];
    // allow `leaderboard server` or `leaderboard traders 15`
    if (['global', 'server', 'local'].includes(rawCat)) {
      scopeArg = rawCat;
    } else if (limitArg === undefined && scopeArg && /^\d+$/.test(scopeArg)) {
      limitArg = scopeArg;
      scopeArg = '';
    }
    const cat = LB_CATEGORIES.find((c) => c.id === rawCat || c.label.toLowerCase() === rawCat) ?? LB_CATEGORIES[0]!;
    const scope = scopeArg === 'server' || scopeArg === 'local' ? 'server' : 'global';
    if (scope === 'server' && !ctx.guild) {
      return ctx.error('Server leaderboards only work inside a server. Use `leaderboard <category>` for the global board.');
    }
    const limit = Math.max(5, Math.min(25, Number(limitArg ?? 10) || 10));
    const res = await leaderboardData({
      category: cat.id,
      scope,
      guildId: ctx.guild?.id ?? null,
      limit,
      userId: ctx.invoker.id,
      resolveName: async (id) => (await ctx.client.users.fetch(id).catch(() => null))?.username ?? null,
    });
    if (!res.rows.length) {
      const empty = scope === 'server'
        ? 'Nobody in this server is on this board yet. Play a few commands here and the valley will remember you.'
        : 'No players yet. Be the first name in the ledger.';
      return ctx.reply({ embeds: [info(`${cat.icon} ${cat.label}`, empty)] });
    }
    const lines = res.rows.map((r, i) => `${MEDALS[i] ?? `**${i + 1}.**`} <@${r.userId}> — **${r.valueLabel}**\n   *${r.sub}*`);
    const banner = makeBanner(scope === 'server' ? 'SERVER LEADERBOARD' : 'GLOBAL LEADERBOARD', `${cat.label} • ${scope === 'server' ? (ctx.guild?.name ?? 'This server') : 'All of Clover Valley'}`, 'gold', res.rows[0] ? `#1 ${res.rows[0].name}`.slice(0, 26) : undefined);
    const yourStanding = res.yourRank
      ? `**Your rank:** #${res.yourRank} of ${fmt(res.totalPlayers)} — ${res.yourValueLabel ?? ''}`
      : scope === 'server'
        ? 'You are not on this server board yet. Play a round here to join it.'
        : 'You are not on this board yet. Time to change that.';
    const e = embed({
      title: `${cat.icon} ${cat.label} — ${scope === 'server' ? `Local: ${ctx.guild?.name ?? 'this server'}` : 'Global'}`,
      desc: `${pickLeaderLine()}\n\n${lines.join('\n')}`,
      color: C.gold,
      fields: [
        { name: '📍 Your standing', value: yourStanding, inline: false },
        { name: '🧭 Other boards', value: LB_CATEGORIES.filter((c) => c.id !== cat.id).map((c) => `\`${c.id}\``).join(' · ') + '\nTry `leaderboard <category> server` for the local board, or `leaderboard <category> global` for everyone.', inline: false },
      ],
      footer: `${cat.desc} • Players ranked: ${fmt(res.totalPlayers)}`,
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

function pickLeaderLine(): string {
  const lines = [
    'The board is wiped clean every time somebody new earns a spot. That is the whole fun of it.',
    'Numbers on a board are just stories with better bookkeeping.',
    'Local boards are settled in the server. Global boards are settled by everyone, everywhere, at once.',
    'The valley keeps score. The valley is polite about it, mostly.',
  ];
  return `*${pick(lines)}*`;
}

// ---------------------------------------------------------------- achievements & titles
function achContext(ctx: CommandCtx) {
  const u = ctx.u;
  const comp = getCompany(u.user_id);
  const holdings = get<UserRow & { c: number }>('SELECT COUNT(*) as c FROM holdings WHERE user_id = ?', u.user_id)?.c ?? 0;
  return {
    netWorth: netWorth(u),
    companyLevel: comp?.level ?? 0,
    holdings: Number(holdings),
    collectibles: getHoldings(u.user_id).length,
    collectionValue: collectionValueOf(u.user_id),
    married: !!getSpouse(u.user_id),
    officeTier: getOfficeRow(u.user_id).tier,
  };
}

const achievements: CommandDef = {
  name: 'achievements',
  aliases: ['ach', 'achievement'],
  category: 'Economy',
  description: 'View your achievements and claim rewards for new ones.',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    const stats = getStats(u);
    const itemLuck = itemBonuses(u).luck;
    stats.item_luck = itemLuck;
    const actx = achContext(ctx);
    const newly: typeof ACHIEVEMENTS = [];
    for (const a of ACHIEVEMENTS) {
      if (stats[`ach_${a.id}`]) continue;
      if (a.check(u, actx, stats)) {
        stats[`ach_${a.id}`] = 1;
        newly.push(a);
        addMoney(u, a.reward, 'achievement', `Achievement: ${a.name}`);
      }
    }
    delete stats.item_luck;
    if (newly.length) {
      u.stats = JSON.stringify(stats);
      saveUser(u);
      await ctx.send({
        embeds: [
          embed({
            title: '🎉 Achievement unlocked!',
            desc: newly.map((a) => `${a.icon} **${a.name}** — ${a.desc}\n   Reward: **${clv(a.reward)}**${a.title ? ` • Title: \`${a.title}\`` : ''}`).join('\n'),
            color: C.gold,
            footer: 'Equip a title with `title <name>`',
          }),
        ],
      });
    }
    const lines = ACHIEVEMENTS.map((a) => `${stats[`ach_${a.id}`] ? '✅' : '🔒'} ${a.icon} **${a.name}** — ${a.desc} *(+${fmt(a.reward)} 🍀)*`);
    const done = ACHIEVEMENTS.filter((a) => stats[`ach_${a.id}`]).length;
    const half = Math.ceil(lines.length / 2);
    const e = embed({
      title: '🏅 Achievements',
      desc: `**${done} / ${ACHIEVEMENTS.length}** unlocked. ${newly.length ? `New: **${newly.length}**.` : ''}`,
      color: C.gold,
      fields: [
        { name: 'Progress', value: lines.slice(0, half).join('\n') },
        { name: '​', value: lines.slice(half).join('\n') },
      ],
    });
    await ctx.reply({ embeds: [e] });
  },
};

const title: CommandDef = {
  name: 'title',
  category: 'Economy',
  description: 'Equip a title you earned from achievements.',
  usage: 'title <name|list|none>',
  slash: { options: [opt.str('title', 'Title to equip, or "list" / "none"', true)] },
  async execute(ctx) {
    const u = ctx.u;
    const stats = getStats(u);
    const earned = ACHIEVEMENTS.filter((a) => a.title && stats[`ach_${a.id}`]);
    const query = ctx.args.join(' ').trim();
    if (!query || query.toLowerCase() === 'list') {
      const e = embed({
        title: '🏷️ Titles',
        desc: earned.length ? earned.map((a) => `${a.icon} **${a.title}**`).join('\n') : 'No titles yet. Complete achievements to earn titles.',
        color: C.purple,
        footer: u.title ? `Equipped: ${u.title}` : 'Equip with: title <name>',
      });
      await ctx.reply({ embeds: [e] });
      return;
    }
    if (['none', 'off', 'clear', 'remove'].includes(query.toLowerCase())) {
      u.title = null;
      saveUser(u);
      return ctx.reply({ embeds: [ok('Title removed', 'You now have no title equipped.')] });
    }
    const match = earned.find((a) => a.title!.toLowerCase() === query.toLowerCase());
    if (!match) return ctx.error(`You have not earned a title called **${query}**. Use \`title list\` to see your titles.`);
    u.title = match.title!;
    saveUser(u);
    await ctx.reply({ embeds: [ok('Title equipped', `Your title is now **${match.title}** ${match.icon}`)] });
  },
};

// ---------------------------------------------------------------- stats & attributes
const statsCmd: CommandDef = {
  name: 'stats',
  category: 'Economy',
  description: 'Show your detailed game statistics.',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    const s = getStats(u);
    const rows: [string, string][] = [
      ['Work shifts completed', fmt(s.work_shifts ?? 0)],
      ['Gambles won', fmt(s.gambles_won ?? 0)],
      ['Gambles played', fmt(s.gambles_played ?? 0)],
      ['Market trades', fmt(s.trades ?? 0)],
      ['Fish caught', fmt(s.fish_caught ?? 0)],
      ['Quests finished', fmt(s.quests_done ?? 0)],
      ['Trivia correct', fmt(s.trivia_correct ?? 0)],
      ['Drops grabbed', fmt(s.drops_claimed ?? 0)],
      ['Auctions won', fmt(s.auctions_won ?? 0)],
      ['Times robbed', fmt(s.times_robbed ?? 0)],
      ['Best daily streak', `${fmt(s.best_streak ?? 0)} days`],
    ];
    const half = Math.ceil(rows.length / 2);
    const e = embed({
      title: `📊 Stats — ${ctx.invoker.username}`,
      color: C.blue,
      fields: [
        { name: 'Career', value: rows.slice(0, half).map(([k, v]) => `${k}: **${v}**`).join('\n'), inline: true },
        { name: 'More', value: rows.slice(half).map(([k, v]) => `${k}: **${v}**`).join('\n'), inline: true },
      ],
    });
    await ctx.reply({ embeds: [e] });
  },
};

const attributes: CommandDef = {
  name: 'attributes',
  aliases: ['attrs'],
  category: 'Economy',
  description: 'Show your attributes and what they do.',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    const e = embed({
      title: '🧬 Attributes',
      desc: `You have **${u.attr_points}** unspent point${u.attr_points === 1 ? '' : 's'}. Use \`train <attr>\` to spend one.`,
      color: C.teal,
      fields: [
        { name: `🍀 Luck — ${u.attr_luck}`, value: `${bar(u.attr_luck, 100, 12)}\nGambling odds, fishing, rare work drops, auction luck.` },
        { name: `🗣️ Charisma — ${u.attr_charisma}`, value: `${bar(u.attr_charisma, 100, 12)}\nWork pay, business revenue and social games.` },
        { name: `🧠 Intellect — ${u.attr_intellect}`, value: `${bar(u.attr_intellect, 100, 12)}\nUnlocks skilled jobs. Also boosts trivia rewards.` },
        { name: `⚡ Stamina — ${u.attr_stamina}`, value: `${bar(u.attr_stamina, 100, 12)}\nMaximum energy = ${maxEnergy(u)} (100 + Stamina x 2).` },
      ],
      footer: 'You earn 1 attribute point each time you level up.',
    });
    await ctx.reply({ embeds: [e] });
  },
};

const train: CommandDef = {
  name: 'train',
  category: 'Economy',
  description: 'Spend an attribute point to raise Luck, Charisma, Intellect or Stamina.',
  usage: 'train <luck|charisma|intellect|stamina>',
  slash: { options: [opt.choices('attribute', 'Attribute to train', ['luck', 'charisma', 'intellect', 'stamina'], true)] },
  async execute(ctx) {
    const u = ctx.u;
    const attr = ctx.args[0]?.toLowerCase();
    if (!['luck', 'charisma', 'intellect', 'stamina'].includes(attr ?? '')) return ctx.error('Usage: `train <luck|charisma|intellect|stamina>`');
    if (u.attr_points < 1) return ctx.error('You have no attribute points. Level up by working and playing to earn more.');
    const col = `attr_${attr}` as 'attr_luck' | 'attr_charisma' | 'attr_intellect' | 'attr_stamina';
    if (u[col] >= 100) return ctx.error(`Your ${attr} is already at the maximum of 100.`);
    u[col] += 1;
    u.attr_points -= 1;
    saveUser(u);
    await ctx.reply({ embeds: [ok(`✨ ${titleCase(attr!)} +1`, `Your **${titleCase(attr!)}** is now **${u[col]}**.\nUnspent points: **${u.attr_points}**`)] });
  },
};

const effects: CommandDef = {
  name: 'effects',
  aliases: ['buffs'],
  category: 'Economy',
  description: 'Show your active potion effects.',
  slash: {},
  async execute(ctx) {
    const fx = parseEffects(ctx.u);
    if (!fx.length) return ctx.reply({ embeds: [info('✨ Active effects', 'You have no active effects. Buy potions in `shop` and use them with `use <item>`.')] });
    const e = embed({
      title: '✨ Active Effects',
      desc: fx
        .map((f) => `${f.icon ?? '✨'} **${f.name}** — ${f.stat === 'luck' ? `+${f.value} Luck` : f.stat === 'shield' ? 'Shield active' : f.stat === 'insight' ? 'Market forecasts on' : `+${Math.round(f.value * 100)}% ${f.stat}`}\nEnds ${rel(f.expiresAt)}`)
        .join('\n\n'),
      color: C.purple,
      footer: 'Effects are saved and keep counting down while you are offline.',
    });
    await ctx.reply({ embeds: [e] });
  },
};

// ---------------------------------------------------------------- loans & credit
function syncLoan(u: UserRow): string | null {
  if (u.loan_principal > 0 && u.loan_due < Date.now()) {
    const penalty = Math.round(u.loan_principal * 0.1);
    u.loan_principal += penalty;
    u.loan_due = Date.now() + 2 * DAY;
    u.credit_score = Math.max(300, u.credit_score - 20);
    logTx(u.user_id, 'loan_penalty', -penalty, 'Late loan penalty (+10%)');
    return `⚠️ Your loan was overdue. A **10% late penalty** (+${fmt(penalty)} 🍀) was added and your credit score dropped by 20.`;
  }
  return null;
}

function maxLoan(u: UserRow): number {
  if (u.loan_principal > 0) return 0;
  const base = 3000 + Math.max(0, u.credit_score - 300) * 120 + u.level * 400;
  return Math.round(base / 100) * 100;
}

function creditRating(score: number): string {
  if (score >= 800) return 'Excellent 🌟';
  if (score >= 740) return 'Very Good 💚';
  if (score >= 670) return 'Good 👍';
  if (score >= 580) return 'Fair 😐';
  return 'Poor 🔻';
}

const credit: CommandDef = {
  name: 'credit',
  aliases: ['creditscore'],
  category: 'Economy',
  description: 'Show your credit score and what it unlocks.',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    const note = syncLoan(u);
    if (note) saveUser(u);
    const e = embed({
      title: '💳 Credit Report',
      desc: `**Score:** ${u.credit_score} — ${creditRating(u.credit_score)}\n${bar(u.credit_score - 300, 550, 16)} (300 → 850)\n\nCredit score rises when you repay loans on time and falls when you pay late. A higher score unlocks bigger loans.`,
      color: u.credit_score >= 670 ? C.green : u.credit_score >= 580 ? C.gold : C.red,
      fields: [
        { name: 'Loan limit', value: u.loan_principal > 0 ? 'You already have an active loan' : clv(maxLoan(u)), inline: true },
        { name: 'Active loan', value: u.loan_principal > 0 ? `${clv(Math.round(u.loan_principal * 1.12))} total • due ${rel(u.loan_due)}` : 'None', inline: true },
      ],
      footer: Tip.loan,
    });
    await ctx.reply({ embeds: [e] });
  },
};

const loan: CommandDef = {
  name: 'loan',
  category: 'Economy',
  description: 'Take a loan or repay it. Loans charge 12% interest.',
  usage: 'loan take <amount> | repay <amount|all> | info',
  slash: {
    subcommands: [
      { name: 'take', description: 'Take a loan (12% interest, due in 3 days)', options: [opt.str('amount', 'How much to borrow', true)] },
      { name: 'repay', description: 'Repay part or all of your loan', options: [opt.str('amount', 'Amount to repay, or "all"', true)] },
      { name: 'info', description: 'Show your loan details' },
    ],
  },
  async execute(ctx) {
    const u = ctx.u;
    const sub = (ctx.args[0] ?? 'info').toLowerCase();
    const note = syncLoan(u);
    if (note) saveUser(u);
    if (sub === 'take') {
      const amt = parseAmount(ctx.args[1]);
      if (amt === null || amt === 'all') return ctx.error('Usage: `loan take <amount>`');
      if (u.loan_principal > 0) return ctx.error(`Repay your current loan first. Owed: ${clv(Math.round(u.loan_principal * 1.12))}.`);
      const limit = maxLoan(u);
      if (amt < 100) return ctx.error('The smallest loan is 100 🍀.');
      if (amt > limit) return ctx.error(`Your credit score allows a maximum loan of **${clv(limit)}**.`);
      u.wallet += amt;
      u.loan_principal = amt;
      u.loan_due = Date.now() + 3 * DAY;
      logTx(u.user_id, 'loan', amt, 'Loan taken');
      saveUser(u);
      const owed = Math.round(amt * 1.12);
      await ctx.reply({
        embeds: [
          ok('🏦 Loan approved', `You borrowed **${clv(amt)}**.\n**Total to repay:** ${clv(owed)} (12% interest) by ${rel(u.loan_due)}.\n\nRepay early with \`loan repay <amount>\` to protect your credit score.`, Tip.loan),
        ],
      });
      return;
    }
    if (sub === 'repay') {
      if (u.loan_principal <= 0) return ctx.error('You do not have an active loan.');
      const owed = Math.round(u.loan_principal * 1.12);
      const amt = parseAmount(ctx.args[1], Math.min(u.wallet, owed));
      if (amt === null) return ctx.error('Usage: `loan repay <amount|all>`');
      const pay = amt === 'all' ? Math.min(u.wallet, owed) : amt;
      if (pay <= 0) return ctx.error('You have no money in your wallet to repay with.');
      if (pay > u.wallet) return ctx.error(`You only have ${clv(u.wallet)} in your wallet.`);
      const remaining = owed - pay;
      if (remaining <= 0) {
        const change = -remaining;
        u.wallet -= pay;
        u.wallet += change; // refund overpayment
        u.loan_principal = 0;
        u.loan_due = 0;
        u.credit_score = Math.min(850, u.credit_score + 12);
        logTx(u.user_id, 'loan_repay', -pay + change, 'Loan repaid in full');
        saveUser(u);
        await ctx.reply({ embeds: [ok('💳 Loan repaid!', `Your loan is fully repaid. Credit score: **${u.credit_score}** (+12).\n👛 Wallet: ${clv(u.wallet)}`)] });
        return;
      }
      u.wallet -= pay;
      u.loan_principal = Math.ceil(remaining / 1.12);
      logTx(u.user_id, 'loan_repay', -pay, 'Partial loan repayment');
      u.credit_score = Math.min(850, u.credit_score + 2);
      saveUser(u);
      await ctx.reply({ embeds: [ok('💳 Payment received', `You repaid **${clv(pay)}**. Remaining: **${clv(remaining)}**.\nCredit score: **${u.credit_score}** (+2).`)] });
      return;
    }
    // info
    const e = embed({
      title: '🏦 Loan Details',
      color: C.blue,
      desc: u.loan_principal > 0 ? `**Owed:** ${clv(Math.round(u.loan_principal * 1.12))} (principal ${clv(u.loan_principal)} + 12% interest)\n**Due:** ${rel(u.loan_due)}\n\nPay with \`loan repay <amount|all>\`.` : `You have no active loan.\n**Your limit:** ${clv(maxLoan(u))}\nStart one with \`loan take <amount>\`.`,
      fields: [{ name: '💳 Credit score', value: `${u.credit_score} — ${creditRating(u.credit_score)}`, inline: true }],
      footer: Tip.loan,
    });
    await ctx.reply({ embeds: [e] });
  },
};

// ---------------------------------------------------------------- work-related job helpers exported
export function shiftPay(jobId: string, jobLevel: number, u: UserRow): number {
  const job = findJob(jobId);
  if (!job) return 0;
  const base = rfloat(job.payMin, job.payMax) * (1 + 0.22 * (jobLevel - 1));
  const luck = effectiveLuck(u);
  const charisma = effectiveCharisma(u);
  const ib = itemBonuses(u);
  const crit = chance(Math.min(0.35, 0.04 + luck * 0.003)) ? 1.5 : 1;
  return Math.round(base * (1 + (charisma - 10) * 0.006) * (1 + ib.pay) * crit);
}

register(
  balance,
  daily,
  weekly,
  monthly,
  profile,
  bank,
  deposit,
  withdraw,
  pay,
  rob,
  shop,
  buy,
  sell,
  inventory,
  use,
  leaderboard,
  achievements,
  title,
  statsCmd,
  attributes,
  train,
  effects,
  credit,
  loan,
);

export { JOBS, employeeOf, companyBookValue, addItem, addXP, incStat, signed, pct, DAY, getStock, holdingRow };
