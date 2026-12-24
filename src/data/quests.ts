export interface QuestReward {
  cash?: [number, number];
  xp?: number;
  item?: string;
  energy?: number;
}

export interface QuestChoice {
  label: string;
  next: string;
  reward?: QuestReward;
  risk?: { chance: number; failText: string; cashLoss?: [number, number]; next?: string };
}

export interface QuestNode {
  id: string;
  text: string;
  ending?: boolean;
  choices?: QuestChoice[];
}

export interface QuestDef {
  id: string;
  title: string;
  icon: string;
  intro: string;
  theme: 'green' | 'gold' | 'purple' | 'blue' | 'red' | 'teal';
  nodes: Record<string, QuestNode>;
  start: string;
}

export const QUESTS: QuestDef[] = [
  {
    id: 'gold_mine',
    title: 'The Lost Gold Mine',
    icon: '⛏️',
    theme: 'gold',
    intro: 'A dusty map falls out of an old library book. Someone marked a mine in the hills behind Clover Valley. You have one day off and a backpack.',
    start: 'trail',
    nodes: {
      trail: {
        id: 'trail',
        text: 'The trail splits at an old oak tree. A wooden sign points left: **"OLD MINE — 2 HOURS"**. To the right, fresh boot prints lead into thick bushes.',
        choices: [
          { label: 'Take the marked left path', next: 'cave' },
          { label: 'Follow the fresh boot prints', next: 'camp', risk: { chance: 0.3, failText: 'You trip over a root and lose your lunch money.', cashLoss: [40, 120] } },
        ],
      },
      camp: {
        id: 'camp',
        text: 'You find an abandoned prospector camp. A rusty pan, half a map and a locked tin box sit by the cold fire.',
        choices: [
          { label: 'Pry open the tin box', next: 'box', risk: { chance: 0.25, failText: 'A spring trap snaps your fingers. You drop some coins in the chaos.', cashLoss: [80, 200] } },
          { label: 'Take the map and head to the mine', next: 'cave' },
        ],
      },
      box: {
        id: 'box',
        text: 'Inside the box: a pouch of gold dust and a note. *"The real vein is behind the waterfall."*',
        choices: [
          { label: 'Pocket the gold and continue to the mine', next: 'cave', reward: { cash: [300, 600], xp: 25 } },
        ],
      },
      cave: {
        id: 'cave',
        text: 'The mine entrance is dark and damp. Three tunnels stretch ahead. One has fresh air blowing out. One glitters. One is silent.',
        choices: [
          { label: 'Follow the fresh air', next: 'river', risk: { chance: 0.2, failText: 'You slip on wet stone and bruise your ribs.', cashLoss: [0, 60] } },
          { label: 'Follow the glitter', next: 'trap' },
          { label: 'Walk into the silent tunnel', next: 'vein' },
        ],
      },
      trap: {
        id: 'trap',
        text: 'The glitter was fool\'s gold on a pressure plate. Rocks shift overhead. You must move fast.',
        choices: [
          { label: 'Grab what you can and run', next: 'vein', risk: { chance: 0.45, failText: 'Falling rocks knock your pack loose; some coins spill out.', cashLoss: [100, 300], next: 'hospital' } },
          { label: 'Leave it and back out slowly', next: 'cave' },
        ],
      },
      river: {
        id: 'river',
        text: 'A waterfall pours through a crack in the mountain into a clear pool. Gold flakes shimmer in the pool bed.',
        choices: [
          { label: 'Pan for gold in the pool', next: 'vein', reward: { cash: [250, 500], xp: 30 } },
          { label: 'Climb behind the waterfall', next: 'vein' },
        ],
      },
      vein: {
        id: 'vein',
        text: 'A narrow chamber opens up. A thick quartz vein runs across the wall. Your hammer is ready.',
        choices: [
          { label: 'Mine carefully around the quartz', next: 'haul', risk: { chance: 0.2, failText: 'The ceiling cracks. Dust fills the air.', cashLoss: [0, 150] } },
          { label: 'Hit the vein as hard as you can', next: 'haul', risk: { chance: 0.4, failText: 'The tunnel collapses behind you. You escape with scratches and an empty pocket.', cashLoss: [200, 500], next: 'hospital' } },
        ],
      },
      haul: {
        id: 'haul',
        text: 'You fill your pack with gleaming gold ore. The sun is setting. A path winds back to town.',
        choices: [
          { label: 'Walk home calmly', next: 'end_rich', reward: { cash: [900, 1800], xp: 60 } },
          { label: 'Sprint home to save time', next: 'end_sprint', reward: { cash: [700, 1500], xp: 40 }, risk: { chance: 0.35, failText: 'You trip and some ore tumbles into a stream.', cashLoss: [150, 350] } },
        ],
      },
      hospital: {
        id: 'hospital',
        text: 'You wake up in St. Clover Hospital. A nurse tells you a hiker found you outside the mine. Your pack is lighter, but you are alive.',
        ending: true,
        choices: [{ label: 'Go home and rest', next: 'end_hurt', reward: { cash: [50, 150], xp: 20 } }],
      },
      end_rich: {
        id: 'end_rich',
        text: 'The assayer weighs your ore and whistles. You walk out of the mining office with a heavy purse and a story for the pub. **ENDING: The Lucky Prospector**',
        ending: true,
      },
      end_sprint: {
        id: 'end_sprint',
        text: 'You burst through your front door with gold ore and a grin. The neighbors are talking. **ENDING: The Golden Runner**',
        ending: true,
      },
      end_hurt: {
        id: 'end_hurt',
        text: 'You survived the Lost Gold Mine. The hills still hide a bigger vein. Maybe next time. **ENDING: The Survivor**',
        ending: true,
      },
    },
  },
  {
    id: 'midnight_mcclovers',
    title: "Midnight at McClover's",
    icon: '🍔',
    theme: 'red',
    intro: 'You take a closing shift at McClover\'s. At 11:58 PM the lights flicker, the fryers shut down, and the manager leaves a note: "Lock up. Do NOT check the walk-in freezer."',
    start: 'counter',
    nodes: {
      counter: {
        id: 'counter',
        text: 'The restaurant is empty. The register is open. A cold draft comes from the freezer door. Your manager\'s note sits on the counter.',
        choices: [
          { label: 'Count the register like a good employee', next: 'register' },
          { label: 'Investigate the freezer', next: 'freezer' },
        ],
      },
      register: {
        id: 'register',
        text: 'The register balances perfectly. A regular customer walks in just before close and orders a large meal with a smile.',
        choices: [
          { label: 'Cook one last meal with care', next: 'regular', reward: { cash: [120, 240], xp: 20 } },
          { label: 'Say you are closed', next: 'freezer', risk: { chance: 0.15, failText: 'The customer leaves a weird review. Your manager docks some pay.', cashLoss: [30, 80] } },
        ],
      },
      regular: {
        id: 'regular',
        text: 'The customer turns out to be a food critic doing a late-night review. She tips big and leaves her card.',
        choices: [
          { label: 'Finish closing and go home', next: 'end_good', reward: { cash: [300, 700], xp: 45 } },
          { label: 'Check the freezer before leaving', next: 'freezer' },
        ],
      },
      freezer: {
        id: 'freezer',
        text: 'The walk-in freezer is freezing cold. In the back, a glowing crate sits on a pallet. It was not there a minute ago.',
        choices: [
          { label: 'Open the glowing crate', next: 'crate' },
          { label: 'Tape the note back up and leave', next: 'end_safe' },
        ],
      },
      crate: {
        id: 'crate',
        text: 'Inside the crate: a burger wrapped in golden paper, and a small sticker that reads **"Property of the Clover Guild"**.',
        choices: [
          { label: 'Eat the golden burger', next: 'golden', risk: { chance: 0.25, failText: 'It is... very expired. You feel awful and lose some coins on medicine.', cashLoss: [60, 180] } },
          { label: 'Keep the crate and sell it', next: 'end_guild', reward: { cash: [600, 1100], xp: 50 } },
        ],
      },
      golden: {
        id: 'golden',
        text: 'It tastes like victory. Your luck feels different... and you find a crisp note in the wrapper: *"You are hired. Ask for the Guild."* **ENDING: The Guild Initiate**',
        ending: true,
        choices: [{ label: 'Leave with a full stomach', next: 'end_good', reward: { cash: [200, 450], xp: 60 } }],
      },
      end_good: {
        id: 'end_good',
        text: 'You lock the doors at 12:30 AM. The lights stop flickering. Tomorrow will be a better shift. **ENDING: Employee of the Month**',
        ending: true,
      },
      end_safe: {
        id: 'end_safe',
        text: 'You do exactly what the note says. Nothing weird happens. You keep your job. **ENDING: The Safe Closer**',
        ending: true,
        choices: [{ label: 'Clock out', next: 'end_good', reward: { cash: [80, 200], xp: 15 } }],
      },
      end_guild: {
        id: 'end_guild',
        text: 'You sell the crate to a strange man in a green coat. He pays in cash and leaves a clover pin on the counter. **ENDING: The Crate Smuggler**',
        ending: true,
      },
    },
  },
  {
    id: 'market_whale',
    title: 'The Market Whale',
    icon: '🐋',
    theme: 'blue',
    intro: 'A rumor spreads through Clover Valley: a mysterious investor is making huge trades on ByteClover. You have a small account and a big idea.',
    start: 'tip',
    nodes: {
      tip: {
        id: 'tip',
        text: 'Your cousin\'s roommate says the whale will pump BYTC before the close. Your gut says: research first.',
        choices: [
          { label: 'Read the filings and do the research', next: 'research' },
          { label: 'Go all-in on the rumor', next: 'allin' },
        ],
      },
      research: {
        id: 'research',
        text: 'The filings show ByteClover\'s revenue is growing 40% a year. The whale is not the story — the business is.',
        choices: [
          { label: 'Buy a small, careful position', next: 'gain', risk: { chance: 0.2, failText: 'The market dips briefly and you sell early at a small loss.', cashLoss: [50, 160] } },
          { label: 'Wait for a pullback and set a limit order', next: 'limit' },
        ],
      },
      limit: {
        id: 'limit',
        text: 'Two days later the price dips exactly to your limit. You buy with discipline. A week later, earnings beat expectations.',
        choices: [{ label: 'Take profit and learn the lesson', next: 'end_smart', reward: { cash: [700, 1400], xp: 60 } }],
      },
      gain: {
        id: 'gain',
        text: 'Your position is up. The whale\'s trades hit the tape and the stock jumps. Everyone is buying now.',
        choices: [
          { label: 'Hold your plan, sell into strength', next: 'end_smart', reward: { cash: [450, 900], xp: 40 } },
          { label: 'Buy more at the top', next: 'bagholder', risk: { chance: 0.55, failText: 'The pump ends. You are left holding the bag.', cashLoss: [200, 600] } },
        ],
      },
      allin: {
        id: 'allin',
        text: 'You dump your whole wallet into BYTC calls. For one hour, you are a genius.',
        choices: [
          { label: 'Take the quick profit', next: 'end_lucky', reward: { cash: [300, 800], xp: 25 }, risk: { chance: 0.5, failText: 'The rumor was fake. The price crashes and you lose big.', cashLoss: [200, 700] } },
          { label: 'Hold for even more', next: 'bagholder', risk: { chance: 0.7, failText: 'The whale sells everything. The price drops 30% in a minute.', cashLoss: [250, 800] } },
        ],
      },
      bagholder: {
        id: 'bagholder',
        text: 'The chart turns red. The whale is gone. Your cousin\'s roommate stopped answering texts.',
        choices: [{ label: 'Accept the loss and study up', next: 'end_lesson', reward: { xp: 35 } }],
      },
      end_smart: {
        id: 'end_smart',
        text: 'You made money on research, not on a rumor. That is the difference between investing and gambling. **ENDING: The Disciplined Investor**',
        ending: true,
      },
      end_lucky: {
        id: 'end_lucky',
        text: 'You got lucky this time. Luck is not a strategy. **ENDING: The Lucky Gambler**',
        ending: true,
      },
      end_lesson: {
        id: 'end_lesson',
        text: 'You lost money on a rumor. The lesson cost less than a degree. **ENDING: The Bagholder Who Learned**',
        ending: true,
      },
    },
  },
];

export function findQuest(id: string): QuestDef | undefined {
  const q = id.trim().toLowerCase();
  return QUESTS.find((x) => x.id === q || x.title.toLowerCase().includes(q));
}
