/**
 * Clover Valley collectibles: a live, miniature market of "stuff".
 *
 * Unlike store items, collectibles do not have a fixed sell price. Each one follows its own
 * trend curve (up, down, hype, wave, steady) plus a little daily noise, so values rise and
 * fall over time. Gold bullion is also linked to the GOLD commodity price.
 *
 * The value curve itself lives in systems/collectibles.ts.
 */

export type CollectibleTrend = 'up' | 'down' | 'wave' | 'hype' | 'steady';
export type CollectibleCategory = 'nostalgia' | 'tech' | 'food' | 'art' | 'fashion' | 'luxury' | 'toys' | 'gold';

export interface CollectibleDef {
  key: string;
  name: string;
  icon: string;
  category: CollectibleCategory;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
  /** Fair value at the start of 2026, in Clovers. */
  baseValue: number;
  /** Annual growth. Positive means it appreciates over time, negative means it loses value. */
  growth: number;
  /** How strongly the value swings around its trend (0.05 = ±5%). */
  wave: number;
  /** Length of the slow cycle in days. */
  waveDays: number;
  phase: number;
  /** Daily random wiggle (0.02 = ±2%). */
  vol: number;
  trend: CollectibleTrend;
  desc: string;
  lore: string;
  /** Optional stock-market link: value scales with this symbol's live price. */
  track?: string;
}

export const COLLECTIBLES: CollectibleDef[] = [
  {
    key: 'digicam_dx7',
    name: 'Vintage Digicam DX-7',
    icon: '📷',
    category: 'nostalgia',
    rarity: 'rare',
    baseValue: 9000,
    growth: 0.34,
    wave: 0.12,
    waveDays: 45,
    phase: 0.4,
    vol: 0.025,
    trend: 'up',
    desc: 'A 2003 compact camera with a tiny screen and a big flash. Everyone wants one again.',
    lore: 'Nostalgia is a real asset class. It just takes ten years to mature.',
  },
  {
    key: 'crt_monitor',
    name: 'Pixel CRT Monitor',
    icon: '🖥️',
    category: 'nostalgia',
    rarity: 'uncommon',
    baseValue: 6200,
    growth: 0.24,
    wave: 0.1,
    waveDays: 60,
    phase: 1.2,
    vol: 0.03,
    trend: 'up',
    desc: 'Heavy, warm and slightly curved. Retro gamers pay more for one every season.',
    lore: 'Old screens are heavy, and heavy things that people want get expensive.',
  },
  {
    key: 'flip_phone',
    name: 'Y2K Flip Phone',
    icon: '📱',
    category: 'nostalgia',
    rarity: 'uncommon',
    baseValue: 5200,
    growth: 0.1,
    wave: 0.22,
    waveDays: 38,
    phase: 2.1,
    vol: 0.035,
    trend: 'wave',
    desc: 'It snaps shut. It has a tiny antenna. Trends come back for it every few weeks.',
    lore: 'Fashion moves in cycles; so do the prices of things that were cool ten years ago.',
  },
  {
    key: 'toro_plush',
    name: 'Prototype White Cat Plush',
    icon: '🐱',
    category: 'toys',
    rarity: 'legendary',
    baseValue: 15000,
    growth: 0.42,
    wave: 0.2,
    waveDays: 30,
    phase: 0.8,
    vol: 0.05,
    trend: 'hype',
    desc: 'A small, sleepy white cat from a cancelled toy line. Collectors talk about it a lot.',
    lore: 'Hype is fast and loud. It can fall as quickly as it climbs.',
  },
  {
    key: 'robo_cat',
    name: 'Robo-Cat Companion Figure',
    icon: '🤖',
    category: 'toys',
    rarity: 'rare',
    baseValue: 8600,
    growth: 0.18,
    wave: 0.24,
    waveDays: 26,
    phase: 1.7,
    vol: 0.045,
    trend: 'hype',
    desc: 'A palm-sized low-poly robot cat with one blinking LED eye.',
    lore: 'Every robot toy is priced on a promise. Promises are volatile.',
  },
  {
    key: 'ai_chip',
    name: 'AI Accelerator Chip',
    icon: '🧠',
    category: 'tech',
    rarity: 'epic',
    baseValue: 21000,
    growth: 0.58,
    wave: 0.18,
    waveDays: 22,
    phase: 0.2,
    vol: 0.05,
    trend: 'up',
    desc: 'A tiny slab of silicon that every tech company claims to need.',
    lore: 'When a whole industry needs one part, that part becomes a kind of currency.',
  },
  {
    key: 'lithium_pack',
    name: 'Solid-State Battery Pack',
    icon: '🔋',
    category: 'tech',
    rarity: 'rare',
    baseValue: 16500,
    growth: 0.3,
    wave: 0.16,
    waveDays: 30,
    phase: 2.4,
    vol: 0.04,
    trend: 'up',
    desc: 'Twice the energy, half the weight. The next step for phones and cars.',
    lore: 'Energy storage is the quiet engine of every new gadget.',
  },
  {
    key: 'retro_gpu',
    name: 'Retro GPU (2003)',
    icon: '🎮',
    category: 'tech',
    rarity: 'uncommon',
    baseValue: 6000,
    growth: -0.22,
    wave: 0.08,
    waveDays: 50,
    phase: 1.1,
    vol: 0.03,
    trend: 'down',
    desc: 'A once-flagship graphics card. Still works. Losing value every month.',
    lore: 'Old technology rusts fast. Know when to let an asset go.',
  },
  {
    key: 'gold_bullion',
    name: '1kg Gold Bullion',
    icon: '🧱',
    category: 'gold',
    rarity: 'epic',
    baseValue: 12000,
    growth: 0.06,
    wave: 0.1,
    waveDays: 55,
    phase: 0.6,
    vol: 0.018,
    trend: 'steady',
    track: 'GOLD',
    desc: 'A 1kg bar of .999 fine gold. Its value follows the live GOLD price on the market.',
    lore: 'Gold is not exciting. That is the point of gold.',
  },
  {
    key: 'coffee_reserve',
    name: 'Valley Geisha Coffee Reserve',
    icon: '☕',
    category: 'food',
    rarity: 'rare',
    baseValue: 6200,
    growth: 0.2,
    wave: 0.15,
    waveDays: 35,
    phase: 0.9,
    vol: 0.03,
    trend: 'up',
    desc: 'A sealed tin of single-origin beans. It gets rarer every month — and better with age.',
    lore: 'Scarcity, not calories, is what makes food expensive.',
  },
  {
    key: 'matcha_tin',
    name: 'Limited Matcha Tin',
    icon: '🍵',
    category: 'food',
    rarity: 'uncommon',
    baseValue: 3800,
    growth: -0.18,
    wave: 0.18,
    waveDays: 24,
    phase: 1.5,
    vol: 0.04,
    trend: 'down',
    desc: 'A viral flavour from last season. The shelf is still full and the craze is fading.',
    lore: 'Food fads have a shelf life. Literally.',
  },
  {
    key: 'lofi_vinyl',
    name: 'Lo-Fi Clover Vinyl LP',
    icon: '💿',
    category: 'art',
    rarity: 'rare',
    baseValue: 4400,
    growth: 0.16,
    wave: 0.1,
    waveDays: 70,
    phase: 2.0,
    vol: 0.02,
    trend: 'up',
    desc: 'Rainy study beats pressed on green vinyl. Small pressing, steady fans.',
    lore: 'Art you can hold tends to hold its value.',
  },
  {
    key: 'cat_train_print',
    name: '“Cat on the Train” Art Print',
    icon: '🖼️',
    category: 'art',
    rarity: 'epic',
    baseValue: 10500,
    growth: 0.26,
    wave: 0.14,
    waveDays: 50,
    phase: 0.1,
    vol: 0.03,
    trend: 'up',
    desc: 'A grainy, green-tinted photo of a sleepy white cat on the last train home.',
    lore: 'A print is worth whatever someone else feels when they look at it.',
  },
  {
    key: 'first_edition',
    name: 'First-Edition Comic: Clover Heroes',
    icon: '📚',
    category: 'art',
    rarity: 'rare',
    baseValue: 7000,
    growth: 0.12,
    wave: 0.07,
    waveDays: 90,
    phase: 1.3,
    vol: 0.02,
    trend: 'steady',
    desc: 'Issue #1, bagged and boarded. It only ever moves up, slowly and politely.',
    lore: 'Boring, steady assets are the ones you forget you own.',
  },
  {
    key: 'y2k_bag',
    name: 'Y2K Mini Shoulder Bag',
    icon: '👛',
    category: 'fashion',
    rarity: 'rare',
    baseValue: 8200,
    growth: -0.02,
    wave: 0.3,
    waveDays: 20,
    phase: 0.5,
    vol: 0.05,
    trend: 'wave',
    desc: 'Small enough to hold a phone and one lip balm. Big in the clubs, big on resale.',
    lore: 'Fashion runs in cycles. Buy the dip, not the peak.',
  },
  {
    key: 'runner_sneakers',
    name: 'Clover Runner Sneakers (Mint)',
    icon: '👟',
    category: 'fashion',
    rarity: 'uncommon',
    baseValue: 5600,
    growth: -0.2,
    wave: 0.2,
    waveDays: 28,
    phase: 2.6,
    vol: 0.045,
    trend: 'down',
    desc: 'A sold-out colourway that is now everywhere. Prices are cooling off.',
    lore: 'When everybody owns a pair, the resale price starts to fall.',
  },
  {
    key: 'crystal_clover',
    name: 'Quartz Clover Sculpture',
    icon: '💎',
    category: 'luxury',
    rarity: 'legendary',
    baseValue: 32000,
    growth: 0.08,
    wave: 0.2,
    waveDays: 42,
    phase: 1.9,
    vol: 0.04,
    trend: 'wave',
    desc: 'A palm-sized clover carved from clear quartz. Gallery pieces move in slow swells.',
    lore: 'Luxury is not about utility. It is about a story everyone agrees on.',
  },
  {
    key: 'arcade_cart',
    name: '“Clover Fighter” Arcade Cart',
    icon: '🕹️',
    category: 'toys',
    rarity: 'epic',
    baseValue: 11500,
    growth: 0.14,
    wave: 0.1,
    waveDays: 65,
    phase: 2.2,
    vol: 0.03,
    trend: 'up',
    desc: 'Only 300 cartridges were made for the last Clover Arcade cabinet.',
    lore: 'Limited supply plus growing demand is the oldest recipe for a rising price.',
  },
];

export function findCollectible(query: string): CollectibleDef | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  return COLLECTIBLES.find(
    (c) =>
      c.key === q ||
      c.name.toLowerCase() === q ||
      c.name.toLowerCase().replace(/[^a-z0-9]+/g, '') === q.replace(/[^a-z0-9]+/g, '') ||
      c.key.replace(/_/g, ' ') === q,
  );
}

export const TREND_LABEL: Record<CollectibleTrend, string> = {
  up: '📈 Appreciating',
  down: '📉 Cooling off',
  wave: '🌊 Cyclical',
  hype: '🚀 Hype',
  steady: '➖ Steady',
};

export const CATEGORY_LABEL: Record<CollectibleCategory, string> = {
  nostalgia: '📼 Nostalgia',
  tech: '💻 Tech',
  food: '🍵 Food & drink',
  art: '🎨 Art & music',
  fashion: '👟 Fashion',
  luxury: '💎 Luxury',
  toys: '🧸 Toys',
  gold: '🪙 Gold',
};
