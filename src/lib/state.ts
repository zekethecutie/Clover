import { config } from '../config.js';
import { all, get, jparse, run } from '../db.js';
import type { CompanyRow, Effect, GuildRow, UserRow } from '../types.js';
import { ITEMS, type ItemDef } from '../data/items.js';
import { findIndustry } from '../data/industries.js';
import { globalMods } from '../systems/modifiers.js';
import { collectionValueOf } from '../systems/collectValue.js';

export const ENERGY_REGEN_MS = 20_000;
export const INTEREST_PERIOD_MS = 6 * 3600_000;
export const INTEREST_RATE = 0.01;

export function xpNeeded(level: number): number {
  return 100 + (level - 1) * 80;
}

export function bankCap(u: UserRow): number {
  return 25_000 + u.level * 5_000;
}

export function maxEnergy(u: UserRow): number {
  return 100 + u.attr_stamina * 2;
}

export function getUser(userId: string): UserRow {
  let u = get<UserRow>('SELECT * FROM users WHERE user_id = ?', userId);
  if (!u) {
    const now = Date.now();
    run(
      `INSERT INTO users (user_id, energy_at, last_interest, created_at) VALUES (?, ?, ?, ?)`,
      userId,
      now,
      now,
      now,
    );
    u = get<UserRow>('SELECT * FROM users WHERE user_id = ?', userId)!;
  }
  return u;
}

export function saveUser(u: UserRow): void {
  run(
    `UPDATE users SET wallet=?, bank=?, level=?, xp=?, attr_luck=?, attr_charisma=?, attr_intellect=?, attr_stamina=?,
      attr_points=?, energy=?, energy_at=?, job_id=?, job_xp=?, job_level=?, shift_end=?, last_work=?, last_daily=?,
      daily_streak=?, last_rob=?, last_fish=?, inventory=?, effects=?, stats=?, title=?, credit_score=?,
      loan_principal=?, loan_due=?, last_interest=?, last_guild_id=? WHERE user_id=?`,
    u.wallet,
    u.bank,
    u.level,
    u.xp,
    u.attr_luck,
    u.attr_charisma,
    u.attr_intellect,
    u.attr_stamina,
    u.attr_points,
    u.energy,
    u.energy_at,
    u.job_id,
    u.job_xp,
    u.job_level,
    u.shift_end,
    u.last_work,
    u.last_daily,
    u.daily_streak,
    u.last_rob,
    u.last_fish,
    u.inventory,
    u.effects,
    u.stats,
    u.title,
    u.credit_score,
    u.loan_principal,
    u.loan_due,
    u.last_interest,
    u.last_guild_id,
    u.user_id,
  );
}

/** Remember that a user is part of a server, for local leaderboards. */
export function touchGuildMember(guildId: string, userId: string): void {
  run(
    `INSERT INTO guild_members (guild_id, user_id, last_seen) VALUES (?, ?, ?)
     ON CONFLICT(guild_id, user_id) DO UPDATE SET last_seen = excluded.last_seen`,
    guildId,
    userId,
    Date.now(),
  );
}

export function getGuild(guildId: string): GuildRow {
  let g = get<GuildRow>('SELECT * FROM guilds WHERE guild_id = ?', guildId);
  if (!g) {
    run('INSERT INTO guilds (guild_id, prefix, updated_at) VALUES (?, ?, ?)', guildId, config.defaultPrefix, Date.now());
    g = get<GuildRow>('SELECT * FROM guilds WHERE guild_id = ?', guildId)!;
  }
  return g;
}

export function saveGuild(g: GuildRow): void {
  run(
    `UPDATE guilds SET prefix=?, event_channel=?, log_channel=?, welcome_channel=?, welcome_text=?, autorole=?, automod=?, updated_at=? WHERE guild_id=?`,
    g.prefix,
    g.event_channel,
    g.log_channel,
    g.welcome_channel,
    g.welcome_text,
    g.autorole,
    g.automod,
    Date.now(),
    g.guild_id,
  );
}

// ---------------- Effects ----------------

export function parseEffects(u: UserRow): Effect[] {
  const list = jparse<Effect[]>(u.effects, []);
  const now = Date.now();
  const active = list.filter((e) => e && e.expiresAt > now);
  if (active.length !== list.length) u.effects = JSON.stringify(active);
  return active;
}

export function effectValue(u: UserRow, stat: string): number {
  return parseEffects(u)
    .filter((e) => e.stat === stat)
    .reduce((sum, e) => sum + e.value, 0);
}

export function hasShield(u: UserRow): boolean {
  return parseEffects(u).some((e) => e.stat === 'shield');
}

/** Consume one shield effect. Returns true if one was consumed. */
export function consumeShield(u: UserRow): boolean {
  const list = parseEffects(u);
  const idx = list.findIndex((e) => e.stat === 'shield');
  if (idx === -1) return false;
  list.splice(idx, 1);
  u.effects = JSON.stringify(list);
  return true;
}

export function addEffect(u: UserRow, effect: Omit<Effect, 'expiresAt'>, durationMs: number): Effect {
  const list = parseEffects(u);
  // Same stat + same name refreshes the timer instead of stacking forever
  const existing = list.find((e) => e.name === effect.name && e.stat === effect.stat);
  if (existing) {
    existing.expiresAt = Math.max(existing.expiresAt, Date.now() + durationMs);
    existing.value = Math.max(existing.value, effect.value);
  } else {
    list.push({ ...effect, expiresAt: Date.now() + durationMs });
  }
  u.effects = JSON.stringify(list);
  return { ...effect, expiresAt: Date.now() + durationMs };
}

// ---------------- Inventory ----------------

export function getInventory(u: UserRow): Record<string, number> {
  return jparse<Record<string, number>>(u.inventory, {});
}

export function setInventory(u: UserRow, inv: Record<string, number>): void {
  for (const k of Object.keys(inv)) if (!inv[k] || inv[k] <= 0) delete inv[k];
  u.inventory = JSON.stringify(inv);
}

export function itemCount(u: UserRow, key: string): number {
  return getInventory(u)[key] ?? 0;
}

export function addItem(u: UserRow, key: string, qty = 1): void {
  if (!ITEMS[key] || qty <= 0) return;
  const inv = getInventory(u);
  inv[key] = (inv[key] ?? 0) + qty;
  setInventory(u, inv);
}

export function removeItem(u: UserRow, key: string, qty = 1): boolean {
  const inv = getInventory(u);
  if ((inv[key] ?? 0) < qty) return false;
  inv[key] = (inv[key] ?? 0) - qty;
  setInventory(u, inv);
  return true;
}

export interface ItemBonuses {
  luck: number;
  pay: number;
  biz: number;
  fish: number;
  gamble: number;
  xp: number;
}

export function itemBonuses(u: UserRow): ItemBonuses {
  const inv = getInventory(u);
  const b: ItemBonuses = { luck: 0, pay: 0, biz: 0, fish: 0, gamble: 0, xp: 0 };
  for (const [key, count] of Object.entries(inv)) {
    if (count <= 0) continue;
    const def = ITEMS[key];
    if (!def?.passive) continue;
    if (def.passive.luck) b.luck += def.passive.luck;
    if (def.passive.pay) b.pay += def.passive.pay;
    if (def.passive.biz) b.biz += def.passive.biz;
    if (def.passive.fish) b.fish += def.passive.fish;
    if (def.passive.gamble) b.gamble += def.passive.gamble;
    if (def.passive.xp) b.xp += def.passive.xp;
  }
  return b;
}

// ---------------- Stats ----------------

export function getStats(u: UserRow): Record<string, number> {
  return jparse<Record<string, number>>(u.stats, {});
}

export function incStat(u: UserRow, key: string, amount = 1): void {
  const s = getStats(u);
  s[key] = (s[key] ?? 0) + amount;
  u.stats = JSON.stringify(s);
}

// ---------------- Attributes & luck ----------------

export function effectiveCharisma(u: UserRow): number {
  return u.attr_charisma + Math.round(effectValue(u, 'charisma'));
}

/**
 * Total luck = base attribute + passive items + potions + active world events + pet bonus.
 * Pet bonus is added by the caller-facing helper to avoid a circular import with systems/pets.
 */
export function effectiveLuck(u: UserRow): number {
  const mods = globalMods();
  return u.attr_luck + itemBonuses(u).luck + effectValue(u, 'luck') + mods.luck + petLuckBonus(u.user_id);
}

/** Small cached lookup so every luck calculation does not hit the pets table hard. */
const petLuckCache = new Map<string, { value: number; at: number }>();
export function petLuckBonus(userId: string): number {
  const cached = petLuckCache.get(userId);
  const now = Date.now();
  if (cached && now - cached.at < 30_000) return cached.value;
  const pet = get<{ level: number }>('SELECT level FROM pets WHERE user_id = ?', userId);
  const value = pet ? Math.min(15, Math.floor(pet.level / 2)) : 0;
  if (petLuckCache.size > 2000) petLuckCache.clear();
  petLuckCache.set(userId, { value, at: now });
  return value;
}
export function clearPetLuckCache(userId?: string): void {
  if (userId) petLuckCache.delete(userId);
  else petLuckCache.clear();
}

/** Passive income tax-free wallet change with a transaction log. */
export function addMoney(u: UserRow, amount: number, type = 'adjust', note = ''): void {
  u.wallet = Math.max(0, Math.round(u.wallet + amount));
  if (amount !== 0) logTx(u.user_id, type, Math.round(amount), note);
}

export function logTx(userId: string, type: string, amount: number, note = ''): void {
  run('INSERT INTO transactions (user_id, type, amount, note, created_at) VALUES (?, ?, ?, ?, ?)', userId, type, amount, note, Date.now());
}

export function addXP(u: UserRow, baseAmount: number): { gained: number; levels: number; bonus: number } {
  const mult = 1 + effectValue(u, 'xp') + itemBonuses(u).xp + globalMods().xp;
  const gained = Math.max(1, Math.round(baseAmount * mult));
  u.xp += gained;
  let levels = 0;
  let bonus = 0;
  while (u.xp >= xpNeeded(u.level)) {
    u.xp -= xpNeeded(u.level);
    u.level += 1;
    u.attr_points += 1;
    levels += 1;
    bonus += 50 * u.level;
  }
  if (bonus > 0) addMoney(u, bonus, 'level', `Level ${u.level} reward`);
  return { gained, levels, bonus };
}

/** Lazy passive updates: energy regen, bank interest, expired effects. Saves if anything changed. */
export function applyPassive(u: UserRow, now = Date.now()): boolean {
  let changed = false;
  const max = maxEnergy(u);

  if (!u.energy_at) {
    u.energy_at = now;
    changed = true;
  }
  if (u.energy < max) {
    const periods = Math.floor((now - u.energy_at) / ENERGY_REGEN_MS);
    if (periods > 0) {
      u.energy = Math.min(max, u.energy + periods);
      u.energy_at = u.energy >= max ? now : u.energy_at + periods * ENERGY_REGEN_MS;
      changed = true;
    }
  } else if (u.energy > max) {
    u.energy = max;
    changed = true;
  } else {
    u.energy_at = now;
  }

  if (u.bank > 0) {
    const periods = Math.min(4, Math.floor((now - u.last_interest) / INTEREST_PERIOD_MS));
    if (periods > 0) {
      const interest = Math.floor(u.bank * INTEREST_RATE * periods);
      if (interest > 0) {
        u.bank = Math.min(bankCap(u), u.bank + interest);
        logTx(u.user_id, 'interest', interest, `Bank interest (${periods} period${periods > 1 ? 's' : ''})`);
      }
      u.last_interest = now;
      changed = true;
    }
  } else if (now - u.last_interest > INTEREST_PERIOD_MS) {
    u.last_interest = now;
    changed = true;
  }

  const before = u.effects;
  parseEffects(u);
  if (before !== u.effects) changed = true;

  if (changed) saveUser(u);
  return changed;
}

// ---------------- Net worth ----------------

export function portfolioValue(userId: string): number {
  const rows = all<{ shares: number; price: number }>(
    `SELECT h.shares, s.price FROM holdings h JOIN stocks s ON s.symbol = h.symbol WHERE h.user_id = ?`,
    userId,
  );
  return rows.reduce((sum, r) => sum + r.shares * r.price, 0);
}

export function getCompany(ownerId: string): CompanyRow | undefined {
  return get<CompanyRow>('SELECT * FROM companies WHERE owner_id = ?', ownerId);
}

export function companyBookValue(comp: CompanyRow | undefined): number {
  if (!comp) return 0;
  const ind = findIndustry(comp.industry);
  if (!ind) return 0;
  return Math.round(ind.startupCost * (comp.level * 0.8 + (comp.branches - 1) * 0.55 + 0.45));
}

export function inventoryValue(u: UserRow): number {
  let total = 0;
  for (const [key, count] of Object.entries(getInventory(u))) {
    const def = ITEMS[key];
    if (def) total += def.sell * count;
  }
  return total;
}

export function netWorth(u: UserRow): number {
  return Math.round(
    u.wallet + u.bank + portfolioValue(u.user_id) + companyBookValue(getCompany(u.user_id)) + inventoryValue(u) + collectionValueOf(u.user_id),
  );
}

export function itemDef(key: string): ItemDef | undefined {
  return ITEMS[key];
}
