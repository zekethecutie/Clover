import { all, get, kvGet, kvSet, run } from '../db.js';
import type { CompanyRow, EmployeeRow, UserRow } from '../types.js';
import { COLLECT_CAP_HOURS, MAX_BRANCHES, MAX_LEVEL, branchCost, findIndustry, staffCost, upgradeCost, type IndustryDef } from '../data/industries.js';
import { chance, rfloat, rnd } from '../lib/rng.js';
import { HOUR } from '../lib/time.js';
import { addMoney, addXP, consumeShield, effectiveCharisma, getUser, hasShield, incStat, itemBonuses, logTx, saveUser } from '../lib/state.js';
import { globalMods } from './modifiers.js';
import { officeBonus } from './offices.js';

// ---------------- Marketing campaigns ----------------

export type MarketingTier = 'flyer' | 'radio' | 'billboard';

export interface MarketingOffer {
  id: MarketingTier;
  name: string;
  icon: string;
  cost: number;
  boost: number;
  hours: number;
  rep: number;
  desc: string;
}

export const MARKETING: MarketingOffer[] = [
  { id: 'flyer', name: 'Flyer run', icon: '📄', cost: 1200, boost: 0.08, hours: 2, rep: 1, desc: 'Cheap and local. A small lift for a couple of hours.' },
  { id: 'radio', name: 'Radio spot', icon: '📻', cost: 4500, boost: 0.15, hours: 4, rep: 2, desc: 'The afternoon host says your name. Foot traffic follows.' },
  { id: 'billboard', name: 'Billboard', icon: '🪧', cost: 12000, boost: 0.25, hours: 8, rep: 4, desc: 'Impossible to miss on the road into town.' },
];

export function findMarketing(id: string): MarketingOffer | undefined {
  return MARKETING.find((m) => m.id === id.toLowerCase() || m.name.toLowerCase() === id.toLowerCase());
}

export interface ActiveCampaign {
  offer: MarketingTier;
  name: string;
  icon: string;
  boost: number;
  cost: number;
  startedAt: number;
  until: number;
}

export function activeCampaign(companyId: number, now = Date.now()): ActiveCampaign | null {
  const raw = kvGet(`marketing_${companyId}`);
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as ActiveCampaign;
    return c.until > now ? c : null;
  } catch {
    return null;
  }
}

export function setCampaign(companyId: number, offer: MarketingOffer, now = Date.now()): ActiveCampaign {
  const camp: ActiveCampaign = {
    offer: offer.id,
    name: offer.name,
    icon: offer.icon,
    boost: offer.boost,
    cost: offer.cost,
    startedAt: now,
    until: now + offer.hours * HOUR,
  };
  kvSet(`marketing_${companyId}`, JSON.stringify(camp));
  return camp;
}

export interface CompanyStats {
  ind: IndustryDef;
  revenuePerHour: number;
  /** Revenue before an active marketing campaign. */
  baseRevenuePerHour: number;
  upkeepPerHour: number;
  netPerHour: number;
  pending: number;
  pendingHours: number;
  capped: boolean;
  staffWagePerHour: number;
  marketing: ActiveCampaign | null;
  officeBonus: number;
}

export function companyStats(comp: CompanyRow, now = Date.now()): CompanyStats {
  const ind = findIndustry(comp.industry)!;
  const mods = globalMods(now);
  const owner = getUser(comp.owner_id);
  const ib = itemBonuses(owner);
  const repBonus = 1 + (comp.reputation - 50) * 0.002; // 0.9 .. 1.1
  const office = officeBonus(comp.owner_id);
  const baseRevenuePerHour =
    ind.revenuePerHour *
    (1 + 0.35 * (comp.level - 1)) *
    (1 + 0.45 * (comp.branches - 1)) *
    (1 + 0.12 * comp.staff) *
    repBonus *
    (1 + ib.biz) *
    (1 + mods.biz) *
    (1 + office) *
    (1 + Math.max(0, effectiveCharisma(owner) - 10) * 0.004);
  const camp = activeCampaign(comp.id, now);
  const rev = baseRevenuePerHour * (1 + (camp?.boost ?? 0));

  const staffWagePerHour = comp.staff * ind.staffHireCost * 0.04;
  const upkeep =
    ind.upkeepPerHour * (1 + 0.25 * (comp.level - 1)) * (1 + 0.3 * (comp.branches - 1)) + staffWagePerHour;

  const rawHours = Math.max(0, (now - comp.last_collect) / HOUR);
  const pendingHours = Math.min(COLLECT_CAP_HOURS, rawHours);
  const netPerHour = rev - upkeep;
  const pending = Math.max(0, Math.round(netPerHour * pendingHours));
  return { ind, revenuePerHour: rev, baseRevenuePerHour, upkeepPerHour: upkeep, netPerHour, pending, pendingHours, capped: rawHours >= COLLECT_CAP_HOURS, staffWagePerHour, marketing: camp, officeBonus: office };
}

export function companyEmployees(companyId: number): EmployeeRow[] {
  return all<EmployeeRow>('SELECT * FROM employees WHERE company_id = ? ORDER BY wage DESC', companyId);
}

export function companyValue(comp: CompanyRow): number {
  const ind = findIndustry(comp.industry);
  if (!ind) return 0;
  return Math.round((ind.startupCost * (comp.level * 0.8 + (comp.branches - 1) * 0.55 + 0.45)) / 1.6);
}

export interface CollectResult {
  gross: number;
  employeePaid: number;
  incident: boolean;
  incidentText: string | null;
  shielded: boolean;
  net: number;
  hours: number;
  capped: boolean;
  perHour: number;
}

/** Collect pending revenue. Pays employee wages first, then applies random incidents. */
export function collectCompany(comp: CompanyRow, now = Date.now()): CollectResult {
  const stats = companyStats(comp, now);
  const hours = stats.pendingHours;
  let gross = stats.pending;
  let incident = false;
  let incidentText: string | null = null;
  let shielded = false;

  const owner = getUser(comp.owner_id);
  const incidentChance = stats.ind.risk * Math.min(1, Math.max(0.15, hours));
  if (gross > 0 && chance(incidentChance)) {
    if (consumeShield(owner)) {
      shielded = true;
      incidentText = 'Your Guardian Shield absorbed a business incident.';
    } else {
      incident = true;
      const loss = rfloat(0.2, 0.4);
      const lost = Math.round(gross * loss);
      gross -= lost;
      incidentText = `${stats.ind.icon} An incident at your business cost you **${lost.toLocaleString()} 🍀** in repairs and lost sales.`;
      comp.reputation = Math.max(0, comp.reputation - rnd(1, 3));
    }
  }

  // Pay real-user employees for the hours since the last collection
  const employees = companyEmployees(comp.id);
  let employeePaid = 0;
  let remaining = gross;
  for (const emp of employees) {
    const workedHours = Math.min(hours, Math.max(0, (now - emp.hired_at) / HOUR));
    const owed = Math.round(emp.wage * workedHours);
    const pay = Math.min(owed, remaining);
    if (pay <= 0) continue;
    remaining -= pay;
    employeePaid += pay;
    const staffUser = getUser(emp.user_id);
    addMoney(staffUser, pay, 'salary', `Wage from ${comp.name}`);
    saveUser(staffUser);
  }

  const net = Math.max(0, remaining);
  if (net > 0) addMoney(owner, net, 'business', `Revenue from ${comp.name}`);
  // Collecting builds a little reputation and the owner earns XP
  comp.reputation = Math.min(100, comp.reputation + 1);
  comp.last_collect = now;

  const xpRes = addXP(owner, Math.max(5, Math.min(80, Math.round(hours * 12))));
  incStat(owner, 'business_collects');
  saveUser(owner);

  return {
    gross: Math.round(stats.pending),
    employeePaid,
    incident,
    incidentText,
    shielded,
    net,
    hours,
    capped: stats.capped,
    perHour: Math.round(stats.netPerHour),
  };
}

export function ownedCompany(ownerId: string): CompanyRow | undefined {
  return get<CompanyRow>('SELECT * FROM companies WHERE owner_id = ?', ownerId);
}

export { upgradeCost, branchCost, staffCost, MAX_LEVEL, MAX_BRANCHES };

/** Add reputation helper used by events. */
export function bumpReputation(comp: CompanyRow, delta: number): void {
  comp.reputation = Math.max(0, Math.min(100, comp.reputation + delta));
}

export function employeeOf(userId: string): (EmployeeRow & { company: CompanyRow }) | undefined {
  const row = get<EmployeeRow>('SELECT * FROM employees WHERE user_id = ? LIMIT 1', userId);
  if (!row) return undefined;
  const company = get<CompanyRow>('SELECT * FROM companies WHERE id = ?', row.company_id);
  if (!company) return undefined;
  return { ...row, company };
}

/** Log a company salary payment already handled in collect. */
export function noteCompanyTx(ownerId: string, amount: number, note: string): void {
  logTx(ownerId, 'business', amount, note);
}

/** Used when an owner sells their company. */
export function liquidate(comp: CompanyRow, owner: UserRow): number {
  const payout = Math.round(companyValue(comp) * 0.7);
  const employees = companyEmployees(comp.id);
  for (const e of employees) {
    run('DELETE FROM employees WHERE company_id = ? AND user_id = ?', comp.id, e.user_id);
  }
  run('DELETE FROM companies WHERE id = ?', comp.id);
  addMoney(owner, payout, 'business_sale', `Sold ${comp.name}`);
  saveUser(owner);
  return payout;
}
