import { get, run } from '../db.js';
import type { CompanyRow, EmployeeRow, UserRow } from '../types.js';
import { JOBS, findJob, jobLevelLabel } from '../data/jobs.js';
import { INDUSTRIES, MAX_BRANCHES, MAX_LEVEL, branchCost, findIndustry, staffCost, upgradeCost } from '../data/industries.js';
import { WORK_DROPS } from '../data/items.js';
import {
  addItem,
  addMoney,
  addXP,
  applyPassive,
  effectiveCharisma,
  effectiveLuck,
  getCompany,
  getStats,
  getUser,
  incStat,
  itemBonuses,
  maxEnergy,
  saveUser,
} from '../lib/state.js';
import { parseAmount, resolveUserId, type CommandCtx } from '../lib/command.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { makeBanner } from '../lib/banner.js';
import { C, Tip, bar, clv, embed, err, fmt, info, ok, pct, titleCase } from '../lib/theme.js';
import { MINUTE, fmtDur, rel } from '../lib/time.js';
import { chance, pick, rfloat, rnd, weighted } from '../lib/rng.js';
import { globalMods } from '../systems/modifiers.js';
import { bumpReputation, collectCompany, companyEmployees, companyStats, companyValue, employeeOf, liquidate, ownedCompany } from '../systems/business.js';
import { ITEMS } from '../data/items.js';
import { shiftPay } from './economy.js';
import { NARRATOR, pickLine } from '../lib/narrator.js';

const JOB_XP_NEED = 100;

function attrLabel(attr: string): string {
  return titleCase(attr);
}

// ---------------------------------------------------------------- work
const work: CommandDef = {
  name: 'work',
  category: 'Work',
  description: 'Clock in at your job. Finish the shift, then run work again to collect pay.',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    const now = Date.now();
    if (!u.job_id) {
      return ctx.reply({ embeds: [err('You do not have a job yet. Browse `jobs`, then `apply <job>` to start.')] });
    }
    const job = findJob(u.job_id);
    if (!job) {
      u.job_id = null;
      saveUser(u);
      return ctx.reply({ embeds: [err('Your old job no longer exists. Apply for a new one with `jobs`.')] });
    }
    const { effectValue } = await import('../lib/state.js');

    // Shift in progress?
    if (u.shift_end > 0) {
      if (now < u.shift_end) {
        return ctx.reply({
          embeds: [
            embed({
              title: `${job.icon} Still on shift`,
              desc: `You are working at **${job.company}**. Your shift ends ${rel(u.shift_end)} (${fmtDur(u.shift_end - now)}).\nCome back and run \`work\` again to clock out and collect your pay.`,
              color: C.blue,
            }),
          ],
          ephemeral: true,
        });
      }
      // Complete the shift
      const mods = globalMods(now);
      const basePay = shiftPay(job.id, u.job_level, u);
      const charisma = effectiveCharisma(u);
      const luck = effectiveLuck(u);

      // Shift grade: Stamina, Charisma and Luck roll into a performance score.
      const roll = rnd(0, 60) + Math.round((u.attr_stamina - 10) * 1.6) + Math.round((charisma - 10) * 1.2) + Math.round(luck * 0.8);
      const grade: 'S' | 'A' | 'B' | 'C' = roll >= 115 ? 'S' : roll >= 90 ? 'A' : roll >= 62 ? 'B' : 'C';
      const gradeMult = grade === 'S' ? 1.2 : grade === 'A' ? 1.1 : grade === 'B' ? 1 : 0.95;

      // Reliability: finish shifts without long gaps and earn up to +15%.
      const sStats = getStats(u);
      const prevFinish = sStats.last_shift_finish ?? 0;
      const promptWindow = job.cooldownSec * 1000 + job.shiftSec * 1000 + 15 * 60_000;
      const reliability = prevFinish && now - prevFinish <= promptWindow ? (sStats.work_reliability ?? 1) + 1 : 1;
      const reliabilityBonus = Math.min(0.15, Math.max(0, reliability - 1) * 0.02);
      sStats.last_shift_finish = now;
      sStats.work_reliability = reliability;
      u.stats = JSON.stringify(sStats);

      // Tips come from Charisma and are a little better on an S-grade shift.
      const tips = Math.round(basePay * Math.min(0.15, Math.max(0, charisma - 10) * 0.006) * (grade === 'S' ? 1.25 : 1));

      const pay = Math.round(basePay * gradeMult * (1 + mods.pay) * (1 + reliabilityBonus)) + tips;
      addMoney(u, pay, 'work', `${job.name} shift at ${job.company} (grade ${grade})`);

      // Job XP and promotion
      const jobXpGain = rnd(22, 34) + (grade === 'S' ? 8 : grade === 'A' ? 4 : 0);
      u.job_xp += jobXpGain;
      let promoted = 0;
      let xpNeed = JOB_XP_NEED + (u.job_level - 1) * 60;
      while (u.job_xp >= xpNeed && u.job_level < 20) {
        u.job_xp -= xpNeed;
        u.job_level += 1;
        promoted += 1;
        xpNeed = JOB_XP_NEED + (u.job_level - 1) * 60;
      }
      let promoBonus = 0;
      if (promoted > 0) {
        promoBonus = 250 * u.job_level;
        addMoney(u, promoBonus, 'promotion', `Promoted to ${job.name} Lv ${u.job_level}`);
      }

      const xpRes = addXP(u, 14 + job.reqLevel * 2);
      incStat(u, 'work_shifts');
      incStat(u, 'total_earned', pay);

      // Bonus drop chance
      let dropText = '';
      const dropChance = 0.1 + Math.min(0.2, effectiveLuck(u) * 0.002);
      if (chance(dropChance)) {
        const drop = weighted(WORK_DROPS.map((d) => [d, d.weight] as [typeof d, number]));
        addItem(u, drop.key, 1);
        dropText = `\n🎁 Bonus find: ${ITEMS[drop.key]!.icon} **${ITEMS[drop.key]!.name}**!`;
      }

      u.shift_end = 0;
      u.last_work = now;
      saveUser(u);

      const banner = makeBanner('SHIFT COMPLETE', `${job.icon} ${job.name} at ${job.company}`, grade === 'C' ? 'orange' : 'green', `+${fmt(pay)}`);
      const e = embed({
        title: `${job.icon} Shift complete!`,
        desc: `*${pickLine(NARRATOR.workOut)}*\nYou clocked out at **${job.company}** and earned **${clv(pay)}**.${dropText}\n\n*${pickLine(NARRATOR.workGrade[grade])}*`,
        color: grade === 'C' ? C.orange : C.green,
        fields: [
          { name: '📋 Shift grade', value: `**${grade}** • pay ×${gradeMult.toFixed(2)}`, inline: true },
          { name: '💁 Tips', value: `+${fmt(tips)} 🍀`, inline: true },
          { name: '📆 Reliability', value: `${reliability} shift${reliability > 1 ? 's' : ''} (+${Math.round(reliabilityBonus * 100)}%)`, inline: true },
          { name: 'Job XP', value: `+${jobXpGain} (${fmt(u.job_xp)}/${fmt(xpNeed)})`, inline: true },
          { name: 'Level XP', value: `+${fmt(xpRes.gained)}${xpRes.levels ? ` • ⬆️ Level ${u.level}!` : ''}`, inline: true },
          { name: 'Job rank', value: `${jobLevelLabel(u.job_level)} • Lv ${u.job_level}`, inline: true },
          ...(promoBonus ? [{ name: '⬆️ Promotion!', value: `*${pickLine(NARRATOR.workPromoted)}*\nNew job level **${u.job_level}** — bonus ${clv(promoBonus)}` }] : []),
          ...(ctx.u.level >= 1 && xpRes.bonus ? [{ name: '🎉 Level up reward', value: clv(xpRes.bonus) }] : []),
          ...(promoted > 0 ? [] : [{ name: 'Next shift', value: `Rest for ${fmtDur(job.cooldownSec * 1000)} before clocking in again.`, inline: false }]),
        ],
        footer: Tip.work,
        banner,
      });
      await ctx.reply({ embeds: [e], files: [banner] });
      return;
    }

    // On break?
    const breakUntil = u.last_work + job.cooldownSec * 1000;
    if (now < breakUntil) {
      return ctx.reply({
        embeds: [
          embed({
            title: '☕ On break',
            desc: `You are resting after your last shift. You can clock in again ${rel(breakUntil)} (${fmtDur(breakUntil - now)}).\nUse the time to check the \`market\` or play a quick game.`,
            color: C.gray,
          }),
        ],
        ephemeral: true,
      });
    }

    // Energy check
    if (u.energy < job.energy) {
      return ctx.reply({
        embeds: [err(`You are too tired to start a shift. You need **${job.energy} energy** but have **${u.energy}**.\nRest, or eat something: \`use coffee\`.` )],
      });
    }

    // Start the shift
    const speedMult = 1 + effectValue(u, 'speed');
    const durationMs = Math.max(5, Math.round((job.shiftSec * 1000) / speedMult));
    u.energy -= job.energy;
    u.shift_end = now + durationMs;
    incStat(u, 'shifts_started');
    saveUser(u);
    const e = embed({
      title: `${job.icon} Clocked in!`,
      desc: `*${pickLine(NARRATOR.workIn)}*\nYou started a shift as **${job.name}** at **${job.company}**.\n\n⏱️ Your shift ends ${rel(u.shift_end)} (${fmtDur(durationMs)}).\nCome back and run \`work\` again to clock out and collect **${fmt(job.payMin)}–${fmt(job.payMax)} 🍀**.\n\n⚡ Energy: ${u.energy}/${maxEnergy(u)} (used ${job.energy})${speedMult > 1 ? `\n⚡ Haste active: shift is ${Math.round((speedMult - 1) * 100)}% faster!` : ''}`,
      color: C.blue,
      footer: 'Shifts run in real time. You can play games and trade while you work.',
    });
    await ctx.reply({ embeds: [e] });
  },
};

// ---------------------------------------------------------------- jobs
function meetsReq(u: UserRow, job: (typeof JOBS)[number]): { ok: boolean; reason?: string } {
  if (u.level < job.reqLevel) return { ok: false, reason: `needs level ${job.reqLevel}` };
  if (job.reqAttr) {
    const v = u[`attr_${job.reqAttr.attr}` as 'attr_luck' | 'attr_charisma' | 'attr_intellect' | 'attr_stamina'];
    if (v < job.reqAttr.value) return { ok: false, reason: `needs ${job.reqAttr.value} ${attrLabel(job.reqAttr.attr)}` };
  }
  return { ok: true };
}

const jobs: CommandDef = {
  name: 'jobs',
  aliases: ['joblist', 'careers'],
  category: 'Work',
  description: 'List all jobs, pay, requirements and shift times.',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    const lines = JOBS.map((job) => {
      const req = meetsReq(u, job);
      const current = u.job_id === job.id ? ' 👈 **current**' : '';
      const lock = req.ok ? '✅' : '🔒';
      return `${lock} ${job.icon} **${job.name}** — ${job.company}\n   ${fmt(job.payMin)}–${fmt(job.payMax)} 🍀 • shift ${job.shiftSec}s • rest ${job.cooldownSec}s • Lv ${job.reqLevel}${job.reqAttr ? ` • ${job.reqAttr.value} ${attrLabel(job.reqAttr.attr)}` : ''}${current}${req.ok ? '' : `\n   *${req.reason}*`}`;
    });
    const half = Math.ceil(lines.length / 2);
    const e = embed({
      title: '💼 Job Board',
      desc: `Apply with \`apply <job name or id>\`, e.g. \`apply dishwasher\`. Each shift costs energy and pays more as you promote.`,
      color: C.blue,
      fields: [
        { name: 'Entry & Service', value: lines.slice(0, half).join('\n') },
        { name: 'Skilled & Professional', value: lines.slice(half).join('\n') },
      ],
      footer: 'Use `jobs all` to see detailed descriptions',
    });
    if (ctx.args[0]?.toLowerCase() === 'all' || ctx.args[0]?.toLowerCase() === 'detail') {
      const detail = JOBS.map((j) => `${j.icon} **${j.name}** (\`${j.id}\`) — ${j.desc}\n   *${j.tip}*`).join('\n\n');
      const chunks: string[] = [];
      for (let i = 0; i < detail.length; i += 950) chunks.push(detail.slice(i, i + 950));
      await ctx.reply({ embeds: [embed({ title: '💼 Job Details', color: C.blue, fields: chunks.map((c, i) => ({ name: i === 0 ? 'Details' : `Details ${i + 1}`, value: c })) })] });
      return;
    }
    await ctx.reply({ embeds: [e] });
  },
};

const apply: CommandDef = {
  name: 'apply',
  category: 'Work',
  description: 'Apply for a job from the job board.',
  usage: 'apply <job name or id>',
  slash: { options: [opt.str('job', 'Job name or id (see jobs)', true)] },
  async execute(ctx) {
    const u = ctx.u;
    const query = ctx.args.join(' ').toLowerCase();
    if (!query) return ctx.error('Usage: `apply <job name or id>` — see `jobs`.');
    const job = findJob(query.replace(/\s+/g, '_')) ?? findJob(query) ?? JOBS.find((j) => j.name.toLowerCase().includes(query));
    if (!job) return ctx.error(`No job matches **${query}**. See \`jobs\` for the full list.`);
    if (u.job_id === job.id) return ctx.error(`You already work as a **${job.name}**.`);
    const req = meetsReq(u, job);
    if (!req.ok) return ctx.error(`You cannot apply for **${job.name}** yet: it ${req.reason}.`);
    u.job_id = job.id;
    u.job_level = 1;
    u.job_xp = 0;
    u.shift_end = 0;
    saveUser(u);
    const banner = makeBanner('NEW JOB', `${job.icon} ${job.name} at ${job.company}`, 'blue', 'HIRED');
    const e = embed({
      title: `🎉 You got the job!`,
      desc: `You were hired as a **${job.name}** at **${job.company}**.\n\n${job.desc}\n\n**How to work:**\n1. Run \`work\` to clock in.\n2. Wait for the shift timer (${job.shiftSec}s, less with Haste).\n3. Run \`work\` again to clock out and collect ${fmt(job.payMin)}–${fmt(job.payMax)} 🍀.\n4. Rest ${job.cooldownSec}s, then repeat.`,
      color: C.blue,
      footer: `💡 ${job.tip}`,
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

const quit: CommandDef = {
  name: 'quit',
  category: 'Work',
  description: 'Quit your current job.',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    if (!u.job_id) return ctx.error('You do not have a job to quit.');
    const old = findJob(u.job_id);
    if (u.shift_end > Date.now()) return ctx.error('Finish your current shift first (run `work` after it ends).');
    u.job_id = null;
    u.job_level = 1;
    u.job_xp = 0;
    saveUser(u);
    await ctx.reply({ embeds: [ok('Job left', `You quit your job as **${old?.name ?? 'Employee'}**. Browse \`jobs\` to find a new one.`)] });
  },
};

register(work, jobs, apply, quit);
export {};
