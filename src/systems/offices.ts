import { all, get, jparse, run } from '../db.js';
import type { OfficeRow, UserRow } from '../types.js';
import {
  MAX_OFFICE_TIER,
  OFFICE_THEMES,
  OFFICE_TIERS,
  WEAR_SLOTS,
  findFurniture,
  officeTier,
  officeTheme,
  type FurnitureDef,
  type WearSlot,
} from '../data/offices.js';
import { ITEMS } from '../data/items.js';
import { addMoney, getInventory, incStat, itemCount, saveUser, setInventory } from '../lib/state.js';
import { fmt } from '../lib/theme.js';

export function defaultOffice(userId: string): OfficeRow {
  return {
    user_id: userId,
    name: 'My Room',
    tier: 0,
    wall: 'mint_tile',
    floor: 'mint_tile',
    furniture: '[]',
    created_at: 0,
    updated_at: 0,
  };
}

export function getOfficeRow(userId: string): OfficeRow {
  return get<OfficeRow>('SELECT * FROM offices WHERE user_id = ?', userId) ?? defaultOffice(userId);
}

export function ensureOffice(userId: string): OfficeRow {
  const existing = get<OfficeRow>('SELECT * FROM offices WHERE user_id = ?', userId);
  if (existing) return existing;
  const now = Date.now();
  const d = defaultOffice(userId);
  run('INSERT INTO offices (user_id, name, tier, wall, floor, furniture, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', userId, d.name, 0, d.wall, d.floor, '[]', now, now);
  return { ...d, created_at: now, updated_at: now };
}

export function officeFurnitureKeys(office: OfficeRow): string[] {
  const list = jparse<string[]>(office.furniture, []);
  const slots = officeTier(office.tier).slots;
  return list.filter((k) => !!findFurniture(k)).slice(0, slots);
}

export function placedFurniture(office: OfficeRow): FurnitureDef[] {
  return officeFurnitureKeys(office).map((k) => findFurniture(k)!).filter(Boolean);
}

/** Company bonus from owning a nicer office (0 … 0.08). */
export function officeBonus(userId: string): number {
  const row = get<{ tier: number }>('SELECT tier FROM offices WHERE user_id = ?', userId);
  return officeTier(row?.tier ?? 0).companyBonus;
}

/** Extra employee slots from the office. */
export function officeStaffBonus(userId: string): number {
  const row = get<{ tier: number }>('SELECT tier FROM offices WHERE user_id = ?', userId);
  return officeTier(row?.tier ?? 0).staffBonus;
}

export function nextOfficeTier(office: OfficeRow) {
  return office.tier >= MAX_OFFICE_TIER ? null : officeTier(office.tier + 1);
}

export function upgradeOffice(u: UserRow): { ok: boolean; error?: string; text?: string; tier?: number } {
  const office = ensureOffice(u.user_id);
  const next = nextOfficeTier(office);
  if (!next) return { ok: false, error: 'You already own the Clover Hills Mansion. There is nothing bigger in Clover City.' };
  if (u.wallet < next.cost) return { ok: false, error: `Upgrading to **${next.name}** costs **${fmt(next.cost)} 🍀**. You have **${fmt(u.wallet)} 🍀** in your wallet.` };
  addMoney(u, -next.cost, 'office_upgrade', `Office upgrade: ${next.name}`);
  run('UPDATE offices SET tier = ?, updated_at = ? WHERE user_id = ?', next.tier, Date.now(), u.user_id);
  incStat(u, 'office_upgrades', 1);
  saveUser(u);
  return {
    ok: true,
    tier: next.tier,
    text: `You moved into **${next.icon} ${next.name}**! Company revenue bonus: **+${Math.round(next.companyBonus * 100)}%**${next.staffBonus ? `, employee slots +${next.staffBonus}` : ''}. You can now place **${next.slots}** furniture pieces.\n\nDesign it from Discord with \`office place <item>\` or on the website in Clover World.`,
  };
}

export interface OfficeDesignInput {
  wall?: string;
  floor?: string;
  furniture?: string[];
  name?: string;
}

export function setOfficeDesign(u: UserRow, input: OfficeDesignInput): { ok: boolean; error?: string } {
  const office = ensureOffice(u.user_id);
  const themeIds = OFFICE_THEMES.map((t) => t.id);
  const wall = input.wall ?? office.wall;
  const floor = input.floor ?? office.floor;
  if (!themeIds.includes(wall) || !themeIds.includes(floor)) return { ok: false, error: 'Unknown wall or floor theme.' };
  const slots = officeTier(office.tier).slots;
  const wanted = (input.furniture ?? officeFurnitureKeys(office)).filter((k) => !!findFurniture(k));
  const unique = [...new Set(wanted)];
  if (unique.length > slots) return { ok: false, error: `Your office has room for **${slots}** furniture pieces. Upgrade to place more.` };
  const inv = getInventory(u);
  for (const k of unique) {
    if ((inv[k] ?? 0) < 1) return { ok: false, error: `You do not own **${findFurniture(k)?.name ?? k}**. Buy it in the Clover Store first.` };
  }
  let name = (input.name ?? office.name).trim().slice(0, 32) || 'My Room';
  run('UPDATE offices SET wall = ?, floor = ?, furniture = ?, name = ?, updated_at = ? WHERE user_id = ?', wall, floor, JSON.stringify(unique), name, Date.now(), u.user_id);
  return { ok: true };
}

// ---------------- Wardrobe (cosmetics) ----------------

export type EquippedMap = Partial<Record<WearSlot, string>> & { fur?: string };

export function getEquipped(u: UserRow): EquippedMap {
  try {
    const parsed = JSON.parse(u.stats || '{}') as { equipped?: EquippedMap };
    return parsed.equipped && typeof parsed.equipped === 'object' ? parsed.equipped : {};
  } catch {
    return {};
  }
}

export function setEquipped(u: UserRow, eq: EquippedMap): void {
  let parsed: Record<string, any> = {};
  try {
    parsed = JSON.parse(u.stats || '{}');
  } catch {
    parsed = {};
  }
  const clean: EquippedMap = {};
  for (const slot of WEAR_SLOTS.map((s) => s.id)) {
    const key = eq[slot];
    if (key && ITEMS[key]?.slot === slot) clean[slot] = key;
  }
  if (eq.fur) clean.fur = String(eq.fur).slice(0, 20);
  parsed.equipped = clean;
  parsed.cosmetics_equipped = Object.keys(clean).filter((k) => k !== 'fur').length;
  u.stats = JSON.stringify(parsed);
}

/** Equip a cosmetic item from the inventory. */
export function equipItem(u: UserRow, query: string): { ok: boolean; error?: string; text?: string } {
  const q = query.trim().toLowerCase();
  const def = Object.values(ITEMS).find(
    (i) => i.type === 'cosmetic' && i.slot && i.slot !== 'office' && (i.key === q || i.name.toLowerCase().includes(q) || i.key.replace(/_/g, ' ') === q),
  );
  if (!def) return { ok: false, error: 'No wearable cosmetic matches that. Run `look` or `shop cosmetics` to see your wardrobe.' };
  if (itemCount(u, def.key) < 1) return { ok: false, error: `You do not own **${def.name}**. Buy it with \`buy ${def.key}\`.` };
  const eq = getEquipped(u);
  eq[def.slot as WearSlot] = def.key;
  setEquipped(u, eq);
  saveUser(u);
  return { ok: true, text: `Equipped ${def.icon} **${def.name}** on ${def.slot}. Run \`look\` to see your cat.` };
}

export function unequipSlot(u: UserRow, slot: string): { ok: boolean; error?: string; text?: string } {
  const s = slot.trim().toLowerCase() as WearSlot;
  if (!WEAR_SLOTS.some((w) => w.id === s)) return { ok: false, error: `Slots: ${WEAR_SLOTS.map((w) => '`' + w.id + '`').join(', ')}.` };
  const eq = getEquipped(u);
  if (!eq[s]) return { ok: false, error: `Nothing is equipped in the **${s}** slot.` };
  const old = ITEMS[eq[s]!]?.name ?? eq[s];
  delete eq[s];
  setEquipped(u, eq);
  saveUser(u);
  return { ok: true, text: `Took off **${old}**. The **${s}** slot is empty.` };
}

/** Place or remove a furniture item from the room. */
export function placeFurniture(u: UserRow, query: string, remove = false): { ok: boolean; error?: string; text?: string } {
  const q = query.trim().toLowerCase();
  const furn = Object.values(ITEMS).find(
    (i) => i.slot === 'office' && (i.key === q || i.name.toLowerCase().includes(q) || i.key.replace(/_/g, ' ') === q),
  );
  if (!furn) return { ok: false, error: 'No furniture matches that. See `shop cosmetics` for room items.' };
  const office = ensureOffice(u.user_id);
  const current = officeFurnitureKeys(office);
  if (remove) {
    if (!current.includes(furn.key)) return { ok: false, error: `**${furn.name}** is not placed in your room.` };
    const next = current.filter((k) => k !== furn.key);
    run('UPDATE offices SET furniture = ?, updated_at = ? WHERE user_id = ?', JSON.stringify(next), Date.now(), u.user_id);
    return { ok: true, text: `Removed ${furn.icon} **${furn.name}** from your room.` };
  }
  if (itemCount(u, furn.key) < 1) return { ok: false, error: `You do not own **${furn.name}**. Buy it with \`buy ${furn.key}\`.` };
  if (current.includes(furn.key)) return { ok: false, error: `**${furn.name}** is already in your room.` };
  const limit = officeTier(office.tier).slots;
  if (current.length >= limit) return { ok: false, error: `Your room holds **${limit}** furniture pieces. Remove one or upgrade your office with \`office upgrade\`.` };
  const next = [...current, furn.key];
  run('UPDATE offices SET furniture = ?, updated_at = ? WHERE user_id = ?', JSON.stringify(next), Date.now(), u.user_id);
  return { ok: true, text: `Placed ${furn.icon} **${furn.name}** in **${office.name}**. Run \`office\` to see the room.` };
}

export { OFFICE_TIERS, OFFICE_THEMES, officeTier, officeTheme, MAX_OFFICE_TIER };
