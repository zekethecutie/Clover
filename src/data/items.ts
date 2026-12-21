export type ItemType = 'potion' | 'food' | 'tool' | 'collectible' | 'crate';

export interface ItemDef {
  key: string;
  name: string;
  desc: string;
  price: number;
  sell: number;
  type: ItemType;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
  icon: string;
  usable?: boolean;
  /** Applied when used. `instant` effects run once, others add a timed Effect. */
  effect?: {
    stat: 'luck' | 'fortune' | 'speed' | 'xp' | 'insight' | 'shield' | 'pay' | 'gamble' | 'charisma' | 'energy' | 'crate';
    value: number;
    durationMs?: number;
    label: string;
  };
  /** Passive bonus while at least one is owned. */
  passive?: { luck?: number; pay?: number; biz?: number; fish?: number; gamble?: number; xp?: number };
  /** For crates: loot table of [itemKey|cash, weight, min, max] */
  loot?: { kind: 'item' | 'cash' | 'nothing'; key?: string; weight: number; min?: number; max?: number }[];
  lore?: string;
}

export const ITEMS: Record<string, ItemDef> = {
  // ---------------- Potions ----------------
  luck_potion: {
    key: 'luck_potion',
    name: 'Lucky Clover Brew',
    desc: 'A fizzy green potion. +15 Luck for 30 minutes. Better odds at the slots, fishing and rare finds.',
    price: 850,
    sell: 380,
    type: 'potion',
    rarity: 'uncommon',
    icon: '🧪',
    usable: true,
    effect: { stat: 'luck', value: 15, durationMs: 30 * 60_000, label: '+15 Luck' },
  },
  greater_luck: {
    key: 'greater_luck',
    name: 'Four-Leaf Elixir',
    desc: 'Brewed under a full moon. +35 Luck for 20 minutes.',
    price: 2400,
    sell: 1100,
    type: 'potion',
    rarity: 'epic',
    icon: '🍀',
    usable: true,
    effect: { stat: 'luck', value: 35, durationMs: 20 * 60_000, label: '+35 Luck' },
  },
  fortune_potion: {
    key: 'fortune_potion',
    name: 'Fortune Tonic',
    desc: 'Turns every win sweeter. +25% gambling payouts for 20 minutes.',
    price: 1500,
    sell: 680,
    type: 'potion',
    rarity: 'rare',
    icon: '💰',
    usable: true,
    effect: { stat: 'fortune', value: 0.25, durationMs: 20 * 60_000, label: '+25% gambling payouts' },
  },
  speed_potion: {
    key: 'speed_potion',
    name: 'Haste Draught',
    desc: 'Minecraft-style speed. Work shifts finish 40% faster for 30 minutes.',
    price: 900,
    sell: 400,
    type: 'potion',
    rarity: 'uncommon',
    icon: '⚡',
    usable: true,
    effect: { stat: 'speed', value: 0.4, durationMs: 30 * 60_000, label: 'Shifts 40% faster' },
  },
  xp_potion: {
    key: 'xp_potion',
    name: "Scholar's Tea",
    desc: 'Warm, sharp and motivating. +50% XP from work and games for 30 minutes.',
    price: 1100,
    sell: 500,
    type: 'potion',
    rarity: 'rare',
    icon: '🍵',
    usable: true,
    effect: { stat: 'xp', value: 0.5, durationMs: 30 * 60_000, label: '+50% XP' },
  },
  insight_potion: {
    key: 'insight_potion',
    name: "Owl's Insight",
    desc: 'See what the market hides. Reveals stock forecasts for 1 hour.',
    price: 1350,
    sell: 620,
    type: 'potion',
    rarity: 'rare',
    icon: '🦉',
    usable: true,
    effect: { stat: 'insight', value: 1, durationMs: 60 * 60_000, label: 'Stock forecasts revealed' },
  },
  charisma_potion: {
    key: 'charisma_potion',
    name: 'Silver Tongue Serum',
    desc: 'Confidence in a bottle. +20 Charisma for 30 minutes. Better pay and business revenue.',
    price: 1200,
    sell: 540,
    type: 'potion',
    rarity: 'rare',
    icon: '🗣️',
    usable: true,
    effect: { stat: 'charisma', value: 20, durationMs: 30 * 60_000, label: '+20 Charisma' },
  },
  pay_potion: {
    key: 'pay_potion',
    name: 'Overtime Oil',
    desc: 'Smells like espresso and ambition. +30% work pay for 30 minutes.',
    price: 1300,
    sell: 600,
    type: 'potion',
    rarity: 'rare',
    icon: '💼',
    usable: true,
    effect: { stat: 'pay', value: 0.3, durationMs: 30 * 60_000, label: '+30% work pay' },
  },
  shield_potion: {
    key: 'shield_potion',
    name: 'Guardian Shield',
    desc: 'A shimmering ward. Blocks the next robbery or business incident for 2 hours.',
    price: 1000,
    sell: 450,
    type: 'potion',
    rarity: 'uncommon',
    icon: '🛡️',
    usable: true,
    effect: { stat: 'shield', value: 1, durationMs: 2 * 60 * 60_000, label: 'Blocks next bad event' },
  },

  // ---------------- Food / Energy ----------------
  coffee: {
    key: 'coffee',
    name: 'Clover Coffee',
    desc: 'Restores 30 energy. The fuel of every shift.',
    price: 150,
    sell: 60,
    type: 'food',
    rarity: 'common',
    icon: '☕',
    usable: true,
    effect: { stat: 'energy', value: 30, label: '+30 Energy' },
  },
  energy_bar: {
    key: 'energy_bar',
    name: 'Energy Bar',
    desc: 'Restores 55 energy.',
    price: 280,
    sell: 120,
    type: 'food',
    rarity: 'common',
    icon: '🍫',
    usable: true,
    effect: { stat: 'energy', value: 55, label: '+55 Energy' },
  },
  mcclovers_meal: {
    key: 'mcclovers_meal',
    name: "McClover's Combo Meal",
    desc: 'A burger, fries and a shake. Restores 100 energy.',
    price: 420,
    sell: 150,
    type: 'food',
    rarity: 'uncommon',
    icon: '🍔',
    usable: true,
    effect: { stat: 'energy', value: 100, label: '+100 Energy' },
  },

  // ---------------- Tools (passive while owned) ----------------
  fishing_rod: {
    key: 'fishing_rod',
    name: 'Fishing Rod',
    desc: 'Required to fish. Improves your catch value by 20% while owned.',
    price: 700,
    sell: 320,
    type: 'tool',
    rarity: 'common',
    icon: '🎣',
    passive: { fish: 0.2 },
  },
  used_laptop: {
    key: 'used_laptop',
    name: 'Used Laptop',
    desc: 'A sturdy hand-me-down. Work pay +8% while owned.',
    price: 2200,
    sell: 1000,
    type: 'tool',
    rarity: 'uncommon',
    icon: '💻',
    passive: { pay: 0.08 },
  },
  lucky_coin: {
    key: 'lucky_coin',
    name: 'Lucky Coin',
    desc: 'A worn copper coin. +3 Luck and +3% gambling payouts while owned.',
    price: 3500,
    sell: 1500,
    type: 'tool',
    rarity: 'rare',
    icon: '🪙',
    passive: { luck: 3, gamble: 0.03 },
  },
  calculator: {
    key: 'calculator',
    name: 'Market Calculator',
    desc: 'Gives you a feel for the numbers. Business revenue +6% while owned.',
    price: 4800,
    sell: 2100,
    type: 'tool',
    rarity: 'rare',
    icon: '🧮',
    passive: { biz: 0.06 },
  },
  briefcase: {
    key: 'briefcase',
    name: 'Executive Briefcase',
    desc: 'Look the part. Business revenue +12% and work pay +6% while owned.',
    price: 18000,
    sell: 8000,
    type: 'tool',
    rarity: 'epic',
    icon: '💼',
    passive: { biz: 0.12, pay: 0.06 },
  },
  golden_clover: {
    key: 'golden_clover',
    name: 'Golden Clover',
    desc: 'A legendary charm of solid gold. +8 Luck, +5% gambling payouts, +5% work pay while owned.',
    price: 90000,
    sell: 40000,
    type: 'tool',
    rarity: 'legendary',
    icon: '🌟',
    passive: { luck: 8, gamble: 0.05, pay: 0.05 },
  },

  // ---------------- Collectibles ----------------
  founders_pin: {
    key: 'founders_pin',
    name: "Founder's Pin",
    desc: 'A polished enamel pin from the first Clover Bank. A collector piece.',
    price: 4000,
    sell: 2200,
    type: 'collectible',
    rarity: 'rare',
    icon: '📍',
    lore: 'Only 100 were ever made.',
  },
  gold_bar: {
    key: 'gold_bar',
    name: 'Gold Bar',
    desc: 'A 1kg bar of .999 fine gold. A safe store of value.',
    price: 12000,
    sell: 10500,
    type: 'collectible',
    rarity: 'epic',
    icon: '🧱',
  },
  clover_relic: {
    key: 'clover_relic',
    name: 'Clover Relic',
    desc: 'An ancient carved stone clover. Museum-grade.',
    price: 45000,
    sell: 30000,
    type: 'collectible',
    rarity: 'legendary',
    icon: '🏺',
  },
  land_deed: {
    key: 'land_deed',
    name: 'Land Deed',
    desc: 'A deed for a plot of land in Clover Valley. A collector piece with solid resale value.',
    price: 25000,
    sell: 18000,
    type: 'collectible',
    rarity: 'epic',
    icon: '📜',
  },

  // ---------------- Crates ----------------
  clover_crate: {
    key: 'clover_crate',
    name: 'Clover Crate',
    desc: 'A sealed crate from the docks. Open it for a random prize.',
    price: 1200,
    sell: 500,
    type: 'crate',
    rarity: 'rare',
    icon: '📦',
    usable: true,
    effect: { stat: 'crate', value: 1, label: 'Open the crate' },
    loot: [
      { kind: 'nothing', weight: 8 },
      { kind: 'cash', weight: 34, min: 200, max: 2400 },
      { kind: 'item', key: 'coffee', weight: 16, min: 1, max: 3 },
      { kind: 'item', key: 'luck_potion', weight: 14, min: 1, max: 1 },
      { kind: 'item', key: 'energy_bar', weight: 10, min: 1, max: 2 },
      { kind: 'item', key: 'speed_potion', weight: 8, min: 1, max: 1 },
      { kind: 'item', key: 'fortune_potion', weight: 5, min: 1, max: 1 },
      { kind: 'item', key: 'gold_bar', weight: 2, min: 1, max: 1 },
      { kind: 'item', key: 'golden_clover', weight: 0.4, min: 1, max: 1 },
    ],
  },
  mystery_box: {
    key: 'mystery_box',
    name: 'Mystery Box',
    desc: 'A velvet box with a question mark. Open it for a random prize.',
    price: 3000,
    sell: 1200,
    type: 'crate',
    rarity: 'epic',
    icon: '🎁',
    usable: true,
    effect: { stat: 'crate', value: 1, label: 'Open the box' },
    loot: [
      { kind: 'cash', weight: 28, min: 800, max: 7000 },
      { kind: 'item', key: 'luck_potion', weight: 14, min: 1, max: 2 },
      { kind: 'item', key: 'greater_luck', weight: 6, min: 1, max: 1 },
      { kind: 'item', key: 'fortune_potion', weight: 12, min: 1, max: 2 },
      { kind: 'item', key: 'insight_potion', weight: 12, min: 1, max: 1 },
      { kind: 'item', key: 'pay_potion', weight: 10, min: 1, max: 1 },
      { kind: 'item', key: 'xp_potion', weight: 10, min: 1, max: 1 },
      { kind: 'item', key: 'used_laptop', weight: 6, min: 1, max: 1 },
      { kind: 'item', key: 'gold_bar', weight: 5, min: 1, max: 1 },
      { kind: 'item', key: 'clover_relic', weight: 1, min: 1, max: 1 },
    ],
  },
  gold_mine_claim: {
    key: 'gold_mine_claim',
    name: 'Gold Mine Claim',
    desc: 'A deed to a working gold mine. Use it to collect 45,000 🍀 in gold ore.',
    price: 45000,
    sell: 30000,
    type: 'collectible',
    rarity: 'epic',
    icon: '⛏️',
  },
};

export const SHOP_CATEGORIES: { id: string; label: string; types: ItemType[] }[] = [
  { id: 'potions', label: '🧪 Potions', types: ['potion'] },
  { id: 'food', label: '🍔 Food & Energy', types: ['food'] },
  { id: 'tools', label: '🛠️ Tools (passive)', types: ['tool'] },
  { id: 'collectibles', label: '🏺 Collectibles', types: ['collectible'] },
  { id: 'crates', label: '📦 Crates', types: ['crate'] },
];

export function findItem(query: string): ItemDef | undefined {
  const q = query.trim().toLowerCase();
  if (ITEMS[q]) return ITEMS[q];
  return Object.values(ITEMS).find((i) => i.name.toLowerCase() === q || i.key.replace(/_/g, ' ') === q);
}

export function itemsByType(type: ItemType): ItemDef[] {
  return Object.values(ITEMS).filter((i) => i.type === type);
}

/** Items that drop sometimes as a bonus when finishing work. */
export const WORK_DROPS: { key: string; weight: number }[] = [
  { key: 'coffee', weight: 30 },
  { key: 'energy_bar', weight: 18 },
  { key: 'clover_crate', weight: 10 },
  { key: 'luck_potion', weight: 8 },
  { key: 'gold_bar', weight: 2 },
];
