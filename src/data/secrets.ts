export interface SecretEffect {
  stat: string;
  value: number;
  durationMs: number;
  label: string;
  icon: string;
  name: string;
}

export interface SecretReward {
  cash?: number;
  items?: [string, number][];
  effects?: SecretEffect[];
  xp?: number;
  permanentLuck?: number;
  title?: string;
}

export interface SecretCodeDef {
  code: string;
  name: string;
  hint: string;
  /** Number of times the word must be said in chat (anywhere). */
  needed: number;
  big?: boolean;
  reward: SecretReward;
  /** Narrator lines shown when the code unlocks. */
  reveal: string;
}

export const SECRET_CODES: SecretCodeDef[] = [
  {
    code: 'cloverluck',
    name: 'The Luck Whisper',
    hint: 'The green word, with luck stuck to the end. Say it like you mean it.',
    needed: 3,
    reward: {
      cash: 1000,
      items: [['luck_potion', 2]],
      xp: 25,
    },
    reveal: 'Three times spoken, and the valley answers. A little luck settles on your shoulders like pollen.',
  },
  {
    code: 'mclovinit',
    name: 'The Fry Cook\'s Phrase',
    hint: 'The happiest thing a fry cook can say at McClover\'s. One word, all heart.',
    needed: 3,
    reward: {
      cash: 750,
      items: [['mcclovers_meal', 3], ['clover_crate', 1]],
      xp: 20,
    },
    reveal: 'The fryer hums its approval. Somewhere, a combo meal is wrapped with extra care.',
  },
  {
    code: 'stonks',
    name: 'The Trader\'s Chant',
    hint: 'A word from the old internet, typed by people who are definitely not financial advisors.',
    needed: 3,
    reward: {
      cash: 2500,
      items: [['insight_potion', 1], ['fortune_potion', 1]],
      xp: 30,
    },
    reveal: 'The chart turns green for a second. Do not tell anyone it was you.',
  },
  {
    code: 'highroller',
    name: 'The Table\'s Toast',
    hint: 'What the roulette wheel calls anyone who bets big and laughs anyway.',
    needed: 3,
    reward: {
      cash: 1500,
      items: [['fortune_potion', 2], ['shield_potion', 1]],
      xp: 25,
    },
    reveal: 'The dealer nods once. That is the highest honour the table gives.',
  },
  {
    code: 'midnightfries',
    name: 'The Closing Shift Secret',
    hint: 'What they serve at McClover\'s when the lights flicker after midnight.',
    needed: 3,
    reward: {
      cash: 1200,
      items: [['speed_potion', 2], ['coffee', 2], ['energy_bar', 1]],
      xp: 25,
    },
    reveal: 'The walk-in freezer glows faintly. The fries are somehow still warm.',
  },
  {
    code: 'goldrush',
    name: 'The Prospector\'s Shout',
    hint: 'Two words the whole valley heard from the hills, stuck together without a space.',
    needed: 3,
    reward: {
      cash: 3000,
      items: [['gold_bar', 1], ['luck_potion', 1]],
      xp: 35,
    },
    reveal: 'A pickaxe rings somewhere in the hills. The claim is yours, officially and dramatically.',
  },
  {
    code: 'cloverjackpot',
    name: 'The Vault Word',
    hint: 'The biggest rumour in the valley. One word. Say it three times and the vault opens. (It is not a small word, and it is not a small reward.)',
    needed: 3,
    big: true,
    reward: {
      cash: 5_000_000,
      items: [['golden_clover', 1], ['gold_mine_claim', 2], ['mystery_box', 3], ['greater_luck', 2]],
      xp: 500,
      permanentLuck: 10,
      title: 'The Chosen Clover',
    },
    reveal: 'The vault doors swing open, the lights flicker across the whole valley, and the narrator stands up and applauds. The legend was true.',
  },
];

export function findSecretCode(word: string): SecretCodeDef | undefined {
  return SECRET_CODES.find((c) => c.code === word.toLowerCase());
}

/** Fun hints that point at the secret words without giving them away. */
export const SECRET_TEASERS: string[] = [
  'They say the valley listens to the words you repeat. Three times, they whisper, is the magic number.',
  'An old prospector swears he once said a word three times and a vault opened. He also swears he saw a capybara in a suit.',
  'Words have power in Clover Valley. Some words more than others. Some words a whole lot more.',
];
