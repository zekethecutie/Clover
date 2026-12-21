import { get, run } from '../db.js';
import type { PetRow, UserRow } from '../types.js';
import { ITEMS } from '../data/items.js';
import {
  PET_FEED_COOLDOWN_MS,
  PET_MAX_LEVEL,
  PET_PLAY_COOLDOWN_MS,
  PET_SPECIES,
  findSpecies,
  petFeedCost,
  petXpNeeded,
  type PetSpeciesDef,
} from '../data/pets.js';
import { addItem, addMoney, clearPetLuckCache, incStat, logTx, saveUser } from '../lib/state.js';
import { chance, pick, rfloat, rnd, weighted } from '../lib/rng.js';
import { fmtDur } from '../lib/time.js';

export function getPet(userId: string): PetRow | undefined {
  return get<PetRow>('SELECT * FROM pets WHERE user_id = ?', userId);
}

export function petSpecies(pet: PetRow): PetSpeciesDef {
  return findSpecies(pet.species) ?? PET_SPECIES[0]!;
}

/** Hunger decays by 1 point every 6 minutes since the last feeding. */
export function currentHunger(pet: PetRow, now = Date.now()): number {
  const decay = Math.floor(Math.max(0, now - pet.last_fed) / (6 * 60_000));
  return Math.max(0, Math.min(100, pet.hunger - decay));
}

export function petLuck(pet: PetRow): number {
  return Math.min(15, Math.floor(pet.level / 2));
}

export function petMood(pet: PetRow, now = Date.now()): string {
  const h = currentHunger(pet, now);
  if (h >= 80) return 'Happy and full of beans 😸';
  if (h >= 50) return 'Content, keeping an eye on the fridge 😌';
  if (h >= 25) return 'A little peckish, staring at you meaningfully 🥺';
  return 'Very hungry. The bowl is right there. 🫠';
}

export function adoptPet(u: UserRow, speciesId: string, name: string): { ok: boolean; error?: string; pet?: PetRow } {
  if (getPet(u.user_id)) return { ok: false, error: 'You already have a companion. One critter per player is plenty of personality for one household.' };
  const species = findSpecies(speciesId);
  if (!species) return { ok: false, error: `Unknown species. Pick one of: ${PET_SPECIES.map((s) => s.id).join(', ')}.` };
  const cleanName = name.trim();
  if (cleanName.length < 2 || cleanName.length > 20) return { ok: false, error: 'The name must be 2–20 characters long.' };
  if (u.wallet < species.cost) return { ok: false, error: `Adopting a **${species.name}** costs **${species.cost.toLocaleString()} 🍀**. You have ${u.wallet.toLocaleString()} 🍀.` };
  addMoney(u, -species.cost, 'pet_adopt', `Adopted ${cleanName} the ${species.name}`);
  const now = Date.now();
  run(
    'INSERT INTO pets (user_id, species, name, level, xp, hunger, last_fed, last_play, adopted_at) VALUES (?, ?, ?, 1, 0, 80, ?, 0, ?)',
    u.user_id,
    species.id,
    cleanName,
    now - PET_FEED_COOLDOWN_MS, // a newly adopted companion can be fed right away
    now,
  );
  incStat(u, 'pets_adopted');
  saveUser(u);
  clearPetLuckCache(u.user_id);
  return { ok: true, pet: getPet(u.user_id) };
}

export interface PetActionResult {
  ok: boolean;
  error?: string;
  text?: string;
  pet?: PetRow;
  levelUp?: boolean;
  cash?: number;
  itemKey?: string;
  itemQty?: number;
  xp?: number;
}

function addPetXp(pet: PetRow, amount: number): boolean {
  pet.xp += amount;
  let leveled = false;
  while (pet.level < PET_MAX_LEVEL && pet.xp >= petXpNeeded(pet.level)) {
    pet.xp -= petXpNeeded(pet.level);
    pet.level += 1;
    leveled = true;
  }
  if (pet.level >= PET_MAX_LEVEL) pet.xp = Math.min(pet.xp, petXpNeeded(PET_MAX_LEVEL) - 1);
  return leveled;
}

export function feedPet(u: UserRow, now = Date.now()): PetActionResult {
  const pet = getPet(u.user_id);
  if (!pet) return { ok: false, error: 'You do not have a companion yet. Adopt one with `pet adopt <species> <name>`.' };
  if (pet.last_fed && now - pet.last_fed < PET_FEED_COOLDOWN_MS) {
    return { ok: false, error: `Your pet is still full. Try again in **${fmtDur(PET_FEED_COOLDOWN_MS - (now - pet.last_fed))}**.` };
  }
  const hungerBefore = currentHunger(pet, now);
  const cost = petFeedCost(pet.level);
  if (u.wallet < cost) return { ok: false, error: `A good meal costs **${cost} 🍀**. You have ${u.wallet} 🍀.` };
  u.wallet -= cost;
  logTx(u.user_id, 'pet_feed', -cost, `Fed ${pet.name}`);
  const wasHungry = hungerBefore < 30;
  const xpGain = 28 + (wasHungry ? 12 : 0);
  pet.hunger = Math.min(100, hungerBefore + 50);
  pet.last_fed = now;
  const leveled = addPetXp(pet, xpGain);
  run('UPDATE pets SET level = ?, xp = ?, hunger = ?, last_fed = ? WHERE user_id = ?', pet.level, pet.xp, pet.hunger, pet.last_fed, u.user_id);
  saveUser(u);
  if (leveled) clearPetLuckCache(u.user_id);
  return {
    ok: true,
    pet,
    xp: xpGain,
    levelUp: leveled,
    text: wasHungry
      ? `${pet.name} was very hungry and cleaned the bowl in record time. Extra XP for a happy rescue!`
      : `${pet.name} enjoyed a proper meal and is now in a great mood.`,
  };
}

export function playPet(u: UserRow, now = Date.now()): PetActionResult {
  const pet = getPet(u.user_id);
  if (!pet) return { ok: false, error: 'You do not have a companion yet. Adopt one with `pet adopt <species> <name>`.' };
  if (pet.last_play && now - pet.last_play < PET_PLAY_COOLDOWN_MS) {
    return { ok: false, error: `Your pet needs a little rest. Play again in **${fmtDur(PET_PLAY_COOLDOWN_MS - (now - pet.last_play))}**.` };
  }
  if (currentHunger(pet, now) < 10) {
    return { ok: false, error: `${pet.name} is too hungry to play. Feed them first.` };
  }
  const species = petSpecies(pet);
  pet.last_play = now;
  pet.hunger = Math.max(0, currentHunger(pet, now) - 5);
  const xpGain = 16 + rnd(0, 6);
  const leveled = addPetXp(pet, xpGain);

  const find = weighted(species.finds.map((f) => [f, f.weight] as [typeof f, number]));
  let cash = 0;
  let itemKey: string | undefined;
  let itemQty = 0;
  if (find.kind === 'cash') {
    cash = Math.round(rfloat(find.min ?? 30, find.max ?? 100) * (1 + pet.level * 0.12));
    addMoney(u, cash, 'pet_play', `${pet.name} found ${find.label}`);
  } else if (find.key && ITEMS[find.key]) {
    itemQty = 1;
    itemKey = find.key;
    addItem(u, find.key, 1);
  }
  incStat(u, 'pet_plays');
  run('UPDATE pets SET level = ?, xp = ?, hunger = ?, last_play = ? WHERE user_id = ?', pet.level, pet.xp, pet.hunger, pet.last_play, u.user_id);
  saveUser(u);
  if (leveled) clearPetLuckCache(u.user_id);
  return {
    ok: true,
    pet,
    xp: xpGain,
    levelUp: leveled,
    cash,
    itemKey,
    itemQty,
    text: `${species.playLine} ${pet.name} ${find.kind === 'cash' ? `brought back ${find.label}: **${cash.toLocaleString()} 🍀**` : `brought back ${find.label}: ${ITEMS[find.key!]?.icon ?? '🎁'} **${ITEMS[find.key!]?.name ?? find.key}**`}.`,
  };
}

export function renamePet(u: UserRow, name: string): { ok: boolean; error?: string; pet?: PetRow } {
  const pet = getPet(u.user_id);
  if (!pet) return { ok: false, error: 'You do not have a companion yet.' };
  const clean = name.trim();
  if (clean.length < 2 || clean.length > 20) return { ok: false, error: 'The name must be 2–20 characters long.' };
  pet.name = clean;
  run('UPDATE pets SET name = ? WHERE user_id = ?', clean, u.user_id);
  return { ok: true, pet };
}

export function releasePet(u: UserRow): boolean {
  const pet = getPet(u.user_id);
  if (!pet) return false;
  run('DELETE FROM pets WHERE user_id = ?', u.user_id);
  clearPetLuckCache(u.user_id);
  return true;
}

/** Random chance for a pet to bring a tiny gift on work completion. */
export function petWorkGift(userId: string): { cash: number } | null {
  const pet = getPet(userId);
  if (!pet) return null;
  if (!chance(0.08 + Math.min(0.1, pet.level * 0.005))) return null;
  return { cash: rnd(10, 20) + pet.level * rnd(2, 5) };
}

export function randomPetName(speciesId?: string): string {
  const names = ['Clover', 'Biscuit', 'Mochi', 'Peanut', 'Lucky', 'Sprout', 'Waffle', 'Pebble', 'Noodle', 'Juniper', 'Bean', 'Pickle'];
  void speciesId;
  return pick(names);
}
