import { all, get, run } from '../db.js';
import type { CompanyRow, EmployeeRow } from '../types.js';
import { INDUSTRIES, MAX_BRANCHES, MAX_LEVEL, branchCost, findIndustry, staffCost, upgradeCost } from '../data/industries.js';
import { addMoney, effectiveLuck, getCompany, getUser, incStat, itemBonuses, logTx, saveUser } from '../lib/state.js';
import { parseAmount, resolveUserId, type CommandCtx } from '../lib/command.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { makeBanner } from '../lib/banner.js';
import { C, Tip, bar, clv, embed, err, fmt, info, ok, pct, truncate } from '../lib/theme.js';
import { fmtDur, rel } from '../lib/time.js';
import { MARKETING, activeCampaign, collectCompany, companyEmployees, companyStats, companyValue, employeeOf, findMarketing, liquidate, setCampaign } from '../systems/business.js';
import { NARRATOR, pickLine } from '../lib/narrator.js';
import { officeStaffBonus } from '../systems/offices.js';

function requireCompany(ctx: CommandCtx): CompanyRow | null {
  const comp = getCompany(ctx.u.user_id);
  if (!comp) {
    ctx.reply({ embeds: [err('You do not own a company yet. Start one with `biz create <industry> <name>` — see `biz industries`.')] });
    return null;
  }
  return comp;
}

function staffCapacity(comp: CompanyRow): number {
  const ind = findIndustry(comp.industry)!;
  return ind.staffCapacity + (comp.branches - 1) * 2 + officeStaffBonus(comp.owner_id);
}

function realEmployeeCount(comp: CompanyRow): number {
  return companyEmployees(comp.id).length;
}

// ---------------------------------------------------------------- create
async function bizCreate(ctx: CommandCtx): Promise<unknown> {
  const u = ctx.u;
  const industryArg = ctx.args[1];
  const name = ctx.args.slice(2).join(' ').trim();
  if (!industryArg || !name) return ctx.error('Usage: `biz create <industry> <name>` — for example: `biz create food_truck "Clover Bites"`. See `biz industries`.');
  const ind = findIndustry(industryArg);
  if (!ind) return ctx.error(`Unknown industry **${industryArg}**. Use \`biz industries\` to see all options.`);
  if (ctx.u && getCompany(u.user_id)) return ctx.error('You already own a company. A focused owner runs one business well.');
  const emp = employeeOf(u.user_id);
  if (emp) return ctx.error(`You work for **${emp.company.name}**. Leave that job first with \`biz quit\`.`);
  if (name.length < 2 || name.length > 32) return ctx.error('Company name must be 2–32 characters long.');
  if (u.level < ind.reqLevel) return ctx.error(`**${ind.name}** needs player level **${ind.reqLevel}**. You are level ${u.level}.`);
  if (u.wallet < ind.startupCost) return ctx.error(`Starting a **${ind.name}** costs **${clv(ind.startupCost)}**. You have ${clv(u.wallet)}.`);
  addMoney(u, -ind.startupCost, 'business_start', `Founded ${name}`);
  const now = Date.now();
  const res = run(
    'INSERT INTO companies (owner_id, name, industry, level, branches, staff, cash, reputation, last_collect, founded_at) VALUES (?, ?, ?, 1, 1, 0, 0, 50, ?, ?)',
    u.user_id,
    name,
    ind.id,
    now,
    now,
  );
  incStat(u, 'companies_founded');
  saveUser(u);
  const comp = get<CompanyRow>('SELECT * FROM companies WHERE id = ?', res.lastId)!;
  const st = companyStats(comp, now);
  const banner = makeBanner('COMPANY FOUNDED', `${ind.icon} ${name} — ${ind.name}`, 'gold', 'OPEN');
  const e = embed({
    title: `🏢 ${name} is open for business!`,
    desc: `You founded a **${ind.name}** for **${clv(ind.startupCost)}**.\n\n${ind.desc}\n\n**Projected net profit:** ~**${fmt(st.netPerHour)} 🍀/hour** at level 1.\nRevenue starts now. Come back later and run \`biz collect\` to take your profit (up to 12 hours are stored).`,
    color: C.gold,
    fields: [
      { name: '📈 Revenue', value: `${fmt(st.revenuePerHour)}/h`, inline: true },
      { name: '🧾 Upkeep', value: `${fmt(st.upkeepPerHour)}/h`, inline: true },
      { name: '💵 Net profit', value: `${fmt(st.netPerHour)}/h`, inline: true },
      { name: '💡 Lesson', value: ind.lesson },
    ],
    footer: 'Manage with: `biz info`, `biz collect`, `biz upgrade`, `biz branch`, `biz hire`',
    banner,
  });
  await ctx.reply({ embeds: [e], files: [banner] });
}

// ---------------------------------------------------------------- info
async function bizInfo(ctx: CommandCtx): Promise<unknown> {
  const { getCompany } = await import('../lib/state.js');
  const targetId = resolveUserId(ctx.args[1]) ?? ctx.invoker.id;
  const comp = getCompany(targetId);
  if (!comp) return ctx.error(targetId === ctx.invoker.id ? 'You do not own a company. Start one with `biz create`.' : 'That player does not own a company.');
  const now = Date.now();
  const st = companyStats(comp, now);
  const ind = st.ind;
  const employees = companyEmployees(comp.id);
  const cap = staffCapacity(comp);
  const empLines = employees.length
    ? employees.map((e) => `<@${e.user_id}> — **${fmt(e.wage)} 🍀/h** • since ${rel(e.hired_at)}`).join('\n')
    : 'No player employees';
  const nextUp = comp.level >= MAX_LEVEL ? 'MAX' : clv(upgradeCost(ind, comp.level));
  const nextBr = comp.branches >= MAX_BRANCHES ? 'MAX' : clv(branchCost(ind, comp.branches));
  const nextStaff = comp.staff >= cap ? 'At capacity' : `${clv(staffCost(ind, comp.staff))} + ${fmt(ind.staffHireCost * 0.04)}/h`;
  const e = embed({
    title: `${ind.icon} ${comp.name} — ${ind.name}`,
    desc: `Owner: <@${comp.owner_id}> • Level **${comp.level}**/${MAX_LEVEL} • Branches **${comp.branches}**/${MAX_BRANCHES}\n**Reputation:** ${bar(comp.reputation, 100, 12)} ${comp.reputation}/100\n\n${ind.desc}`,
    color: C.gold,
    fields: [
      { name: '📈 Revenue', value: `${fmt(st.revenuePerHour)} 🍀/h`, inline: true },
      { name: '🧾 Upkeep', value: `${fmt(st.upkeepPerHour)} 🍀/h`, inline: true },
      { name: '💵 Net profit', value: `**${fmt(st.netPerHour)}** 🍀/h`, inline: true },
      { name: `💰 Ready to collect${st.capped ? ' (cap reached)' : ''}`, value: `**${clv(st.pending)}** from ${st.pendingHours >= 1 ? st.pendingHours.toFixed(1) : st.pendingHours.toFixed(2)}h`, inline: true },
      { name: '🏢 Company value', value: clv(companyValue(comp)), inline: true },
      { name: '👥 Staff', value: `${comp.staff} hired + ${employees.length} players / ${cap} slots`, inline: true },
      { name: '⬆️ Next upgrade', value: `${nextUp} → revenue +35%`, inline: true },
      { name: '🌿 Next branch', value: `${nextBr} → revenue +45%`, inline: true },
      { name: '🧑‍💼 Hire staff', value: nextStaff, inline: true },
      { name: '👥 Player employees', value: empLines },
      { name: '📣 Marketing', value: st.marketing ? `${st.marketing.icon} ${st.marketing.name} (+${Math.round(st.marketing.boost * 100)}%) until ${rel(st.marketing.until)}` : 'None — see `biz marketing`', inline: true },
      { name: '💡 Lesson', value: ind.lesson },
    ],
    footer: `Collect with: biz collect • Value grows with level and branches`,
  });
  await ctx.reply({ embeds: [e] });
}

// ---------------------------------------------------------------- collect
async function bizCollect(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  const now = Date.now();
  if (now - comp.last_collect < 60_000) {
    return ctx.error(`Nothing new to collect yet. Come back ${rel(comp.last_collect + 60_000)}.`);
  }
  // reload ctx.u to be safe and pass into collect
  const owner = ctx.u;
  const res = collectCompany(comp, now);
  const st = companyStats(comp, now);
  // Persist company changes
  run('UPDATE companies SET reputation = ?, last_collect = ? WHERE id = ?', comp.reputation, comp.last_collect, comp.id);

  const banner = makeBanner('REVENUE COLLECTED', `${st.ind.icon} ${comp.name}`, res.incident ? 'orange' : 'green', `+${fmt(res.net)}`);
  const fields: { name: string; value: string; inline?: boolean }[] = [
    { name: '⏱️ Period', value: `${res.hours.toFixed(1)}h${res.capped ? ' (12h cap reached — collect more often!)' : ''}`, inline: true },
    { name: '📈 Net rate', value: `${fmt(res.perHour)} 🍀/h`, inline: true },
    { name: '💰 Gross earned', value: clv(res.gross), inline: true },
  ];
  if (res.employeePaid > 0) fields.push({ name: '👥 Player wages paid', value: `-${fmt(res.employeePaid)} 🍀`, inline: true });
  fields.push({ name: '💵 You collected', value: `**${clv(res.net)}** — added to your wallet`, inline: true });
  if (res.incidentText) fields.push({ name: res.incident ? '⚠️ Incident' : '🛡️ Shield', value: res.incidentText });
  fields.push({ name: '💡 Lesson', value: st.ind.lesson });
  const e = embed({
    title: res.incident ? '⚠️ Collected with an incident' : '💵 Revenue collected',
    desc: `You collected **${clv(res.net)}** from **${comp.name}**. Your wallet is now **${clv(owner.wallet)}**.`,
    color: res.incident ? C.orange : C.green,
    fields,
    banner,
  });
  await ctx.reply({ embeds: [e], files: [banner] });
}

// ---------------------------------------------------------------- upgrade / branch / hire / fire
async function bizUpgrade(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  const ind = findIndustry(comp.industry)!;
  if (comp.level >= MAX_LEVEL) return ctx.error('Your company is already at the maximum level.');
  const cost = upgradeCost(ind, comp.level);
  if (ctx.u.wallet < cost) return ctx.error(`The next upgrade costs **${clv(cost)}**. You have ${clv(ctx.u.wallet)}.`);
  addMoney(ctx.u, -cost, 'business_upgrade', `${comp.name} upgrade to Lv ${comp.level + 1}`);
  comp.level += 1;
  comp.reputation = Math.min(100, comp.reputation + 3);
  run('UPDATE companies SET level = ?, reputation = ? WHERE id = ?', comp.level, comp.reputation, comp.id);
  saveUser(ctx.u);
  const st = companyStats(comp);
  await ctx.reply({ embeds: [ok('⬆️ Company upgraded!', `**${comp.name}** is now level **${comp.level}**.\nNet profit is now about **${fmt(st.netPerHour)} 🍀/hour**.`, st.ind.lesson)] });
}

async function bizBranch(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  const ind = findIndustry(comp.industry)!;
  if (comp.branches >= MAX_BRANCHES) return ctx.error('You already have the maximum number of branches.');
  const cost = branchCost(ind, comp.branches);
  if (ctx.u.wallet < cost) return ctx.error(`A new branch costs **${clv(cost)}**. You have ${clv(ctx.u.wallet)}.`);
  addMoney(ctx.u, -cost, 'business_branch', `${comp.name} new branch`);
  comp.branches += 1;
  run('UPDATE companies SET branches = ? WHERE id = ?', comp.branches, comp.id);
  saveUser(ctx.u);
  const st = companyStats(comp);
  await ctx.reply({ embeds: [ok('🌿 New branch opened!', `**${comp.name}** now has **${comp.branches} branches** (+2 staff slots, +45% base revenue each).\nNet profit is now about **${fmt(st.netPerHour)} 🍀/hour**.`, 'Branches raise revenue, upkeep and staff capacity together.')] });
}

async function bizHire(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  const ind = findIndustry(comp.industry)!;
  const cap = staffCapacity(comp);
  if (comp.staff + realEmployeeCount(comp) >= cap) {
    return ctx.error(`All staff slots are full (${cap}). Open a branch for more slots.`);
  }
  const cost = staffCost(ind, comp.staff);
  if (ctx.u.wallet < cost) return ctx.error(`Hiring this worker costs **${clv(cost)}** (signing fee). You have ${clv(ctx.u.wallet)}.`);
  addMoney(ctx.u, -cost, 'business_hire', `Hired staff at ${comp.name}`);
  comp.staff += 1;
  run('UPDATE companies SET staff = ? WHERE id = ?', comp.staff, comp.id);
  saveUser(ctx.u);
  const wage = ind.staffHireCost * 0.04;
  const st = companyStats(comp);
  await ctx.reply({ embeds: [ok('🧑‍💼 Staff hired', `A new worker joined **${comp.name}**.\nSigning fee: ${clv(cost)} • Wage: ${fmt(wage)} 🍀/h (paid from revenue)\nEach worker adds **+12% revenue**. Net profit is now about **${fmt(st.netPerHour)} 🍀/hour**.`, Tip.biz)] });
}

async function bizFire(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  if (comp.staff <= 0) return ctx.error('You have no hired staff to let go.');
  comp.staff -= 1;
  run('UPDATE companies SET staff = ? WHERE id = ?', comp.staff, comp.id);
  saveUser(ctx.u);
  await ctx.reply({ embeds: [ok('Staff let go', `**${comp.name}** now has **${comp.staff}** hired workers.`)] });
}

async function bizHireUser(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  const targetId = resolveUserId(ctx.args[1]);
  const wage = parseAmount(ctx.args[2]);
  if (!targetId || wage === null || wage === 'all') return ctx.error('Usage: `biz hireuser @player <wage per hour>` — for example `biz hireuser @Clover 250`.');
  if (targetId === ctx.u.user_id) return ctx.error('You cannot hire yourself.');
  if (!Number.isFinite(wage) || wage < 50) return ctx.error('The wage must be at least 50 🍀 per hour.');
  if (wage > 1_000_000) return ctx.error('That wage is unrealistically high. Keep it under 1,000,000 per hour.');
  const cap = staffCapacity(comp);
  if (comp.staff + realEmployeeCount(comp) >= cap) return ctx.error(`All staff slots are full (${cap}). Open a branch for more slots.`);
  const targetUser = get('SELECT user_id FROM users WHERE user_id = ?', targetId);
  if (!targetUser) return ctx.error('That player has not started playing Clover yet.');
  if (employeeOf(targetId)) return ctx.error('That player already works for another company.');
  const existing = get<EmployeeRow>('SELECT * FROM employees WHERE company_id = ? AND user_id = ?', comp.id, targetId);
  if (existing) return ctx.error('That player already works for you.');
  run('INSERT INTO employees (company_id, user_id, role, wage, hired_at) VALUES (?, ?, ?, ?, ?)', comp.id, targetId, 'Employee', wage, Date.now());
  await ctx.reply({
    embeds: [
      ok('🤝 Player hired!', `<@${targetId}> now works at **${comp.name}** for **${fmt(wage)} 🍀/hour**.\n\nThey earn their wage each time you run \`biz collect\`, for the hours they have worked. You can let them go with \`biz fireuser @player\`.`),
    ],
  });
}

async function bizFireUser(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  const targetId = resolveUserId(ctx.args[1]);
  if (!targetId) return ctx.error('Usage: `biz fireuser @player`');
  const r = run('DELETE FROM employees WHERE company_id = ? AND user_id = ?', comp.id, targetId);
  if (!r.changes) return ctx.error('That player does not work for your company.');
  await ctx.reply({ embeds: [ok('Player let go', `<@${targetId}> no longer works at **${comp.name}**.`)] });
}

async function bizStaff(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  const emp = companyEmployees(comp.id);
  const ind = findIndustry(comp.industry)!;
  const lines = emp.length ? emp.map((e) => `<@${e.user_id}> — **${fmt(e.wage)} 🍀/h** since ${rel(e.hired_at)}`).join('\n') : 'No player employees yet.';
  await ctx.reply({
    embeds: [
      embed({
        title: `👥 Staff — ${comp.name}`,
        desc: lines,
        color: C.blue,
        fields: [
          { name: 'Hired workers', value: `${comp.staff} (wage ${fmt(ind.staffHireCost * 0.04)}/h each)`, inline: true },
          { name: 'Player employees', value: `${emp.length}`, inline: true },
          { name: 'Capacity', value: `${comp.staff + emp.length} / ${staffCapacity(comp)}`, inline: true },
        ],
        footer: 'Hire players with `biz hireuser @player <wage>` — they get paid when you collect.',
      }),
    ],
  });
}

async function bizRename(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  const name = ctx.args.slice(1).join(' ').trim();
  if (name.length < 2 || name.length > 32) return ctx.error('Usage: `biz rename <new name>` (2–32 characters).');
  run('UPDATE companies SET name = ? WHERE id = ?', name, comp.id);
  await ctx.reply({ embeds: [ok('Renamed', `Your company is now called **${name}**.`)] });
}

async function bizSell(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  if (ctx.args[1]?.toLowerCase() !== 'confirm') {
    return ctx.error(`This sells **${comp.name}** for about **${clv(Math.round(companyValue(comp) * 0.7))}** and removes all employees. To confirm, run \`biz sell confirm\`.`);
  }
  const payout = liquidate(comp, ctx.u);
  await ctx.reply({ embeds: [ok('Company sold', `You sold **${comp.name}** for **${clv(payout)}**. Your wallet is now ${clv(ctx.u.wallet)}.`)] });
}

async function bizQuit(ctx: CommandCtx): Promise<unknown> {
  const emp = employeeOf(ctx.u.user_id);
  if (!emp) return ctx.error('You are not employed by another player\'s company.');
  run('DELETE FROM employees WHERE company_id = ? AND user_id = ?', emp.company_id, ctx.u.user_id);
  await ctx.reply({ embeds: [ok('Job left', `You no longer work at **${emp.company.name}**.`)] });
}

async function bizList(ctx: CommandCtx): Promise<unknown> {
  const comps = all<CompanyRow>('SELECT * FROM companies ORDER BY level DESC, branches DESC LIMIT 15');
  if (!comps.length) return ctx.reply({ embeds: [info('🏢 Companies', 'No companies yet. Be the first founder: `biz create <industry> <name>`.')] });
  const lines = comps.map((c, i) => {
    const st = companyStats(c);
    return `**${i + 1}.** ${st.ind.icon} **${c.name}** — <@${c.owner_id}>\n   ${st.ind.name} • Lv ${c.level} • ${c.branches} branch${c.branches > 1 ? 'es' : ''} • ~${fmt(st.netPerHour)} 🍀/h • value ${clv(companyValue(c))}`;
  });
  await ctx.reply({ embeds: [embed({ title: '🏢 Top Companies', desc: lines.join('\n'), color: C.gold, footer: 'Compete for the top spot!' })] });
}

async function bizIndustries(ctx: CommandCtx): Promise<unknown> {
  const lines = INDUSTRIES.map((ind) => {
    const net = ind.revenuePerHour - ind.upkeepPerHour;
    return `${ind.icon} **${ind.name}** (\`${ind.id}\`) — Lv ${ind.reqLevel}\n   Cost **${clv(ind.startupCost)}** • ~${fmt(net)} 🍀/h net • ${ind.staffCapacity} staff • risk ${Math.round(ind.risk * 100)}%`;
  });
  const half = Math.ceil(lines.length / 2);
  const e = embed({
    title: '🏭 Industries',
    desc: 'Pick an industry and found a company: `biz create <industry id> "Your Company Name"`.',
    color: C.gold,
    fields: [
      { name: 'Industries 1', value: lines.slice(0, half).join('\n') },
      { name: 'Industries 2', value: lines.slice(half).join('\n') },
    ],
  });
  if (ctx.args[1]) {
    const ind = findIndustry(ctx.args.slice(1).join(' '));
    if (!ind) return ctx.reply({ embeds: [e, err('No industry matches that name.')] });
    await ctx.reply({
      embeds: [
        embed({
          title: `${ind.icon} ${ind.name}`,
          desc: `${ind.desc}\n\n**Startup cost:** ${clv(ind.startupCost)}\n**Revenue:** ${fmt(ind.revenuePerHour)} 🍀/h\n**Upkeep:** ${fmt(ind.upkeepPerHour)} 🍀/h\n**Net:** ~${fmt(ind.revenuePerHour - ind.upkeepPerHour)} 🍀/h\n**Staff capacity:** ${ind.staffCapacity}\n**Incident risk:** ${Math.round(ind.risk * 100)}%\n**Required level:** ${ind.reqLevel}\n\n💡 **Lesson:** ${ind.lesson}`,
          color: C.gold,
        }),
      ],
    });
    return;
  }
  await ctx.reply({ embeds: [e] });
}

// ---------------------------------------------------------------- report
async function bizReport(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  const now = Date.now();
  const st = companyStats(comp, now);
  const margin = st.revenuePerHour > 0 ? (st.netPerHour / st.revenuePerHour) * 100 : 0;
  const baseUpkeep = st.upkeepPerHour - st.staffWagePerHour;
  const txs = all<{ type: string; amount: number; note: string; created_at: number }>(
    "SELECT type, amount, note, created_at FROM transactions WHERE user_id = ? AND type LIKE 'business%' ORDER BY id DESC LIMIT 6",
    comp.owner_id,
  );
  const txLines = txs.length
    ? txs.map((t) => `${t.amount >= 0 ? '＋' : '−'}**${fmt(Math.abs(t.amount))} 🍀** · ${t.note}`).join('\n')
    : 'No business transactions yet.';
  const revLine = st.marketing
    ? `${fmt(st.baseRevenuePerHour)} 🍀/h base + ${Math.round(st.marketing.boost * 100)}% campaign → **${fmt(st.revenuePerHour)} 🍀/h**`
    : `${fmt(st.revenuePerHour)} 🍀/h`;
  const e = embed({
    title: `${st.ind.icon} ${comp.name} — profit & loss`,
    desc: `*The books, opened to the page that matters. ${comp.name} is a level ${comp.level} ${st.ind.name} with ${comp.branches} branch${comp.branches > 1 ? 'es' : ''} and ${comp.staff} hired worker${comp.staff === 1 ? '' : 's'}.*`,
    color: C.gold,
    fields: [
      { name: '📈 Revenue', value: revLine, inline: false },
      { name: '🧾 Upkeep', value: `${fmt(baseUpkeep)} 🍀/h operations\n${fmt(st.staffWagePerHour)} 🍀/h staff wages\n**${fmt(st.upkeepPerHour)} 🍀/h total**`, inline: true },
      { name: '💵 Profit', value: `**${fmt(st.netPerHour)} 🍀/h net**\nMargin: ${margin.toFixed(1)}%`, inline: true },
      { name: '📊 Projection', value: `At the 12h cap: **${fmt(Math.round(st.netPerHour * 12))} 🍀**\nReady now: ${clv(st.pending)} from ${st.pendingHours.toFixed(1)}h`, inline: true },
      { name: '📣 Marketing', value: st.marketing ? `${st.marketing.icon} ${st.marketing.name} (+${Math.round(st.marketing.boost * 100)}%) until ${rel(st.marketing.until)}` : 'None — try `biz marketing radio`', inline: true },
      { name: '⭐ Reputation', value: `${comp.reputation}/100 (±10% revenue)`, inline: true },
      { name: '🏢 Company value', value: clv(companyValue(comp)), inline: true },
      { name: '🧾 Recent business transactions', value: txLines.slice(0, 1000) },
      { name: '💡 Lesson', value: st.ind.lesson },
    ],
    footer: 'biz report · revenue − upkeep = profit. Everything else is detail.',
  });
  await ctx.reply({ embeds: [e] });
}

// ---------------------------------------------------------------- marketing
async function bizMarketing(ctx: CommandCtx): Promise<unknown> {
  const comp = requireCompany(ctx);
  if (!comp) return;
  const now = Date.now();
  const active = activeCampaign(comp.id, now);
  const tierArg = ctx.args[1];
  if (!tierArg) {
    const lines = MARKETING.map((m) => `${m.icon} **${m.name}** (\`${m.id}\`) — ${clv(m.cost)}\n   +${Math.round(m.boost * 100)}% revenue for ${m.hours}h • reputation +${m.rep}\n   *${m.desc}*`);
    const e = embed({
      title: `📣 Marketing — ${comp.name}`,
      desc: `A campaign raises revenue — and reputation — for a set time. One campaign can run at a time.\n\n${lines.join('\n\n')}`,
      color: C.orange,
      fields: active ? [{ name: 'Running now', value: `${active.icon} ${active.name} (+${Math.round(active.boost * 100)}%) until ${rel(active.until)}` }] : [],
      footer: 'Run `biz marketing flyer`, `biz marketing radio` or `biz marketing billboard`.',
    });
    await ctx.reply({ embeds: [e] });
    return;
  }
  const offer = findMarketing(tierArg);
  if (!offer) return ctx.error('Unknown campaign. Choose `flyer`, `radio` or `billboard`.');
  if (active) return ctx.error(`**${active.name}** is already running (+${Math.round(active.boost * 100)}% revenue) until ${rel(active.until)}. Let it finish first.`);
  if (ctx.u.wallet < offer.cost) return ctx.error(`${offer.icon} **${offer.name}** costs **${clv(offer.cost)}**. You have ${clv(ctx.u.wallet)} in your wallet.`);
  addMoney(ctx.u, -offer.cost, 'business_marketing', `${offer.name} campaign for ${comp.name}`);
  comp.reputation = Math.min(100, comp.reputation + offer.rep);
  run('UPDATE companies SET reputation = ? WHERE id = ?', comp.reputation, comp.id);
  saveUser(ctx.u);
  const camp = setCampaign(comp.id, offer, now);
  const st = companyStats(comp, now);
  const banner = makeBanner('CAMPAIGN LIVE', `${offer.icon} ${offer.name} — ${comp.name}`, 'orange', `+${Math.round(offer.boost * 100)}%`);
  const e = embed({
    title: `${offer.icon} ${offer.name} is live!`,
    desc: `*${pickLine(NARRATOR.marketing)}*\n\n${offer.desc}\n\n**Revenue:** ${fmt(st.baseRevenuePerHour)} → **${fmt(st.revenuePerHour)} 🍀/hour** for the next ${offer.hours} hour${offer.hours === 1 ? '' : 's'}.\n**Reputation:** +${offer.rep} (now ${comp.reputation}/100)\n**Paid:** ${clv(offer.cost)}`,
    color: C.orange,
    fields: [
      { name: '⏳ Ends', value: rel(camp.until), inline: true },
      { name: '💵 New net', value: `${fmt(st.netPerHour)} 🍀/h`, inline: true },
      { name: '💡 Lesson', value: 'Marketing buys attention. It only pays back if the margin can carry the cost.', inline: false },
    ],
    footer: 'One campaign at a time. See the full picture with `biz report`.',
    banner,
  });
  await ctx.reply({ embeds: [e], files: [banner] });
}

const biz: CommandDef = {
  name: 'biz',
  aliases: ['business', 'company'],
  category: 'Business',
  description: 'Run your company: create, collect revenue, upgrade, open branches and hire staff.',
  usage: 'biz create|info|collect|report|marketing|upgrade|branch|hire|hireuser|fire|fireuser|staff|rename|sell|list|industries|quit',
  slash: {
    subcommands: [
      { name: 'create', description: 'Found a new company', options: [opt.str('industry', 'Industry id (see biz industries)', true), opt.str('name', 'Company name', true)] },
      { name: 'info', description: 'Show your company dashboard', options: [opt.user('user', 'Another owner')] },
      { name: 'collect', description: 'Collect pending revenue' },
      { name: 'report', description: 'Profit & loss breakdown with projections and recent transactions' },
      { name: 'marketing', description: 'Run a marketing campaign for a timed revenue boost', options: [opt.choices('campaign', 'flyer, radio or billboard', ['flyer', 'radio', 'billboard'])] },
      { name: 'upgrade', description: 'Upgrade your company level (+35% revenue)' },
      { name: 'branch', description: 'Open a new branch (+45% revenue, +2 staff slots)' },
      { name: 'hire', description: 'Hire a worker (+12% revenue)' },
      { name: 'fire', description: 'Let a hired worker go' },
      { name: 'hireuser', description: 'Hire another player with an hourly wage', options: [opt.user('user', 'Player to hire', true), opt.int('wage', 'Hourly wage in Clovers', true)] },
      { name: 'fireuser', description: 'Let a player employee go', options: [opt.user('user', 'Player to release', true)] },
      { name: 'staff', description: 'List your employees' },
      { name: 'rename', description: 'Rename your company', options: [opt.str('name', 'New company name', true)] },
      { name: 'sell', description: 'Sell your company for 70% of its value', options: [opt.str('confirm', 'Type "confirm" to sell', true)] },
      { name: 'list', description: 'Show the top companies' },
      { name: 'industries', description: 'List industries and costs', options: [opt.str('industry', 'Show details for one industry')] },
      { name: 'quit', description: 'Leave a company that employs you' },
    ],
  },
  async execute(ctx) {
    const sub = (ctx.args[0] ?? 'info').toLowerCase();
    switch (sub) {
      case 'create':
      case 'found':
      case 'start':
        return bizCreate(ctx);
      case 'info':
      case 'show':
        return bizInfo(ctx);
      case 'collect':
      case 'revenue':
        return bizCollect(ctx);
      case 'report':
      case 'books':
      case 'pl':
        return bizReport(ctx);
      case 'marketing':
      case 'promote':
      case 'campaign':
        return bizMarketing(ctx);
      case 'upgrade':
        return bizUpgrade(ctx);
      case 'branch':
      case 'expand':
        return bizBranch(ctx);
      case 'hire':
        return bizHire(ctx);
      case 'fire':
        return bizFire(ctx);
      case 'hireuser':
      case 'hire-user':
        return bizHireUser(ctx);
      case 'fireuser':
      case 'fire-user':
        return bizFireUser(ctx);
      case 'staff':
      case 'employees':
        return bizStaff(ctx);
      case 'rename':
        return bizRename(ctx);
      case 'sell':
      case 'liquidate':
        return bizSell(ctx);
      case 'list':
      case 'top':
        return bizList(ctx);
      case 'industries':
      case 'industry':
        return bizIndustries(ctx);
      case 'quit':
        return bizQuit(ctx);
      default:
        return ctx.error('Unknown business action. Use `biz create|info|collect|report|marketing|upgrade|branch|hire|fire|hireuser|fireuser|staff|rename|sell|list|industries|quit`.');
    }
  },
};

register(biz);
export { biz };
