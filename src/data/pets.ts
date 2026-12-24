export interface PetSpeciesDef {
  id: string;
  name: string;
  icon: string;
  cost: number;
  desc: string;
  /** Flavour line shown when playing. */
  playLine: string;
  /** Extra finds while playing. */
  finds: { kind: 'cash' | 'item'; key?: string; weight: number; min?: number; max?: number; label: string }[];
}

export const PET_SPECIES: PetSpeciesDef[] = [
  {
    id: 'cat',
    name: 'Clover Cat',
    icon: '🐈',
    cost: 5000,
    desc: 'A calm cat with a clover-shaped patch. Naps in sunbeams, guards your wallet from moths.',
    playLine: 'The cat pounces on a drifting leaf and pretends that was the plan all along.',
    finds: [
      { kind: 'cash', weight: 70, min: 40, max: 140, label: 'a few coins batted out from under the sofa' },
      { kind: 'item', key: 'coffee', weight: 20, label: 'a spare coffee sachet' },
      { kind: 'item', key: 'luck_potion', weight: 6, label: 'a tiny bottle it was definitely not saving for you' },
      { kind: 'cash', weight: 4, min: 400, max: 900, label: 'a crumpled note from its secret stash' },
    ],
  },
  {
    id: 'dog',
    name: 'Lucky Dog',
    icon: '🐕',
    cost: 8000,
    desc: 'A cheerful dog who thinks every day is the best day. Digs up things people lost.',
    playLine: 'The dog digs three holes, finds one ball, and looks proud of all four.',
    finds: [
      { kind: 'cash', weight: 55, min: 60, max: 180, label: 'coins dug up from the garden' },
      { kind: 'item', key: 'energy_bar', weight: 25, label: 'a slightly muddy energy bar' },
      { kind: 'item', key: 'clover_crate', weight: 12, label: 'a small crate buried under the oak tree' },
      { kind: 'item', key: 'luck_potion', weight: 6, label: 'a potion someone dropped on the trail' },
      { kind: 'item', key: 'gold_bar', weight: 2, label: 'a gold bar. Do not ask where it was buried.' },
    ],
  },
  {
    id: 'fox',
    name: 'Valley Fox',
    icon: '🦊',
    cost: 14000,
    desc: 'Clever, quick, and always one step ahead of the market. Finds the strangest bargains.',
    playLine: 'The fox trots back with something shiny and an expression that says "you are welcome".',
    finds: [
      { kind: 'cash', weight: 45, min: 90, max: 260, label: 'a purse of clovers it "found"' },
      { kind: 'item', key: 'clover_crate', weight: 18, label: 'a crate from a shortcut through the market' },
      { kind: 'item', key: 'fortune_potion', weight: 14, label: 'a bottle of Fortune Tonic' },
      { kind: 'item', key: 'insight_potion', weight: 12, label: 'a bottle of Owl\'s Insight' },
      { kind: 'item', key: 'mystery_box', weight: 8, label: 'a mystery box with a fox-shaped ribbon' },
      { kind: 'item', key: 'gold_bar', weight: 3, label: 'a gold bar from a very good trade' },
    ],
  },
  {
    id: 'dragon',
    name: 'Pocket Dragon',
    icon: '🐉',
    cost: 50000,
    desc: 'A palm-sized dragon with expensive taste. Hoards treasure, warms your pockets, and judges your portfolio.',
    playLine: 'The dragon stretches, sneezes a tiny spark, and nudges a treasure toward you.',
    finds: [
      { kind: 'cash', weight: 34, min: 220, max: 700, label: 'a handful of gems from the hoard' },
      { kind: 'item', key: 'gold_bar', weight: 22, label: 'a gold bar, warm from the hoard' },
      { kind: 'item', key: 'mystery_box', weight: 16, label: 'a mystery box from the back of the cave' },
      { kind: 'item', key: 'fortune_potion', weight: 12, label: 'a Fortune Tonic that tastes faintly of smoke' },
      { kind: 'item', key: 'golden_clover', weight: 2, label: 'a Golden Clover. The dragon is still sulking about it.' },
      { kind: 'item', key: 'clover_relic', weight: 4, label: 'a Clover Relic from a very old hoard' },
      { kind: 'item', key: 'clover_crate', weight: 10, label: 'a crate that fell off a very high cart' },
    ],
  },
];

export function findSpecies(id: string): PetSpeciesDef | undefined {
  const q = id.trim().toLowerCase();
  return PET_SPECIES.find((s) => s.id === q || s.name.toLowerCase() === q || s.name.toLowerCase().replace(/\s+/g, '') === q.replace(/\s+/g, ''));
}

export const PET_MAX_LEVEL = 20;
export const PET_FEED_COOLDOWN_MS = 30 * 60_000;
export const PET_PLAY_COOLDOWN_MS = 20 * 60_000;

export function petXpNeeded(level: number): number {
  return 60 + (level - 1) * 40;
}

export function petFeedCost(level: number): number {
  return 50 + level * 25;
}
