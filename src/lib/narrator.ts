/**
 * The voice of Clover Valley.
 * Short, warm, narrator-style lines. Sincere jokes only — no filler, no hype.
 */

export function pickLine(lines: readonly string[]): string {
  return lines[Math.floor(Math.random() * lines.length)]!;
}

export const NARRATOR = {
  daily: [
    'The mail slot clatters. Another day in Clover Valley begins.',
    'Morning light hits the vault, and the ledger opens to a fresh page.',
    'Somewhere a kettle whistles. Your daily package is waiting on the step.',
    'The valley wakes up. The clover counter ticks over.',
    'Another sunrise, another chance to make the ledger look kind.',
  ],
  dailyStreak: [
    'Showing up is half of compounding. The other half is showing up tomorrow.',
    'A streak is just a habit that learned to count.',
    'Consistency pays interest here, and not only at the bank.',
  ],
  workIn: [
    'The apron goes on. The clock starts.',
    'Somewhere in the valley, a till is waiting for you.',
    'You roll up your sleeves. The shift is short; the habit lasts.',
    'The time clock clicks. Work has officially begun.',
  ],
  workOut: [
    'The shift ends. The till opens, and honest money changes hands.',
    'You hang up the apron. The pay lands in your wallet.',
    'The clock punches out. Another shift is in the books.',
    'You step out into the valley air, a little richer than you walked in.',
  ],
  workCrit: [
    'Your boss noticed. So did the regulars.',
    'A customer slipped you a tip and said you earned it.',
    'Everything clicked today. Even the fryer behaved.',
  ],
  workPromoted: [
    'The manager taps the notice board. Your name is on it.',
    'Hard work does not stay hidden for long around here.',
    'A promotion. The badge is small; the raise is not.',
  ],
  workTired: [
    'The body says rest. The ledger says: eat something first.',
    'Even the toughest worker runs on energy, not willpower.',
    'A coffee costs less than a missed shift.',
  ],
  deposit: [
    'You slide the money under the glass. The teller stamps the passbook.',
    'The vault door closes with a very satisfying clunk.',
    'Into the bank it goes. The pickpockets sigh.',
  ],
  withdraw: [
    'The teller counts it twice, then hands it over.',
    'You step out of the bank with a heavier wallet and a lighter account.',
    'Cash in hand. Spend it wisely, or at least memorably.',
  ],
  shop: [
    'The shelves glow. The shopkeeper nods.',
    'A bell rings over the door. Everything is in stock, for a price.',
    'Potions on the left, tools on the right, crates in the back. Choose well.',
  ],
  buy: [
    'The shopkeeper wraps it with care.',
    'Paid in full. No refunds on potions that are already bubbling.',
    'A fair trade. The shopkeeper smiles; you smile back.',
  ],
  collect: [
    'The till drawer slides open. Business is business.',
    'The books balance, and the difference is yours.',
    'Your company did the work while you were away. Time to collect.',
  ],
  collectNone: [
    'The till is quiet for now. Give it a little time.',
    'Nothing to collect yet. Good businesses are patient businesses.',
    'The ledger is still filling in the numbers.',
  ],
  newCompany: [
    'A sign goes up. A door opens. That is how every empire starts.',
    'The paperwork is filed. The valley has a new name on the register.',
    'Day one of a company is always the smallest and the loudest.',
  ],
  auction: [
    'The gavel waits. The room quiets down.',
    'The auction board lights up. Every bid is a promise.',
    'A rare thing is on the block. Bidders, steady your wallets.',
    'The clock starts. Fortune favours the decisive.',
  ],
  outbid: [
    'A quiet voice from the back raises the number.',
    'The mystery bidder strikes again. Deep pockets, no name.',
    'Your bid holds for a moment. Only a moment.',
  ],
  auctionWon: [
    'The gavel falls. The room exhales.',
    'Sold, to the highest bidder with the steadiest nerve.',
    'The lot is yours. Take good care of it.',
  ],
  drop: [
    'A crate appears in the valley. The race is on.',
    'Word travels fast when something is up for grabs.',
    'Blink and it is gone. Go!',
  ],
  grabWon: [
    'First to the crate. The valley rewards quick feet.',
    'You got there first. Inside, a small surprise.',
    'A lucky find, grabbed fair and square.',
  ],
  heist: [
    'Word is the Clover Bank vault has a soft hinge and a hard guard.',
    'A crew is forming in the back room of the cafe. Bring your stake.',
    'The blueprint is on the table. Somebody has to go first.',
  ],
  heistWon: [
    'The vault door opens like a polite guest.',
    'Clean in, clean out, and nobody tripped the alarm.',
    'The crew splits the haul and walks away whistling.',
  ],
  heistFail: [
    'The alarm went off before the vault even blinked.',
    'Somebody stepped on a creaky floorboard. Classic.',
    'The getaway van was parked in the wrong alley.',
  ],
  grabLost: [
    'Someone else got there first. Next time.',
    'The crate is already gone. The rumour mill moves fast.',
    'Too slow by a heartbeat. Better luck on the next drop.',
  ],
  marketUp: [
    'The tape turns green. Buyers are in a good mood.',
    'Prices drift upward. Somebody is smiling.',
    'The market likes what it heard this morning.',
  ],
  marketDown: [
    'The tape turns red. Time to remember why you diversify.',
    'Prices slip. Panic selling is a great way to buy high and sell low — in reverse.',
    'A red day. The valley has seen worse, and will see better.',
  ],
  bigWin: [
    'The table goes quiet, then loud. You did not blink.',
    'Fortune leaned in and whispered your name.',
    'A rare thing happened, and you were holding the ticket.',
  ],
  loss: [
    'The house takes its share. It always does, a little at a time.',
    'A loss is just tuition for the next lesson. Keep it small.',
    'The cards fell the other way. The odds did not change.',
  ],
  fish: [
    'The line goes tight. Something is down there.',
    'Clover Lake gives, if you know how to ask.',
    'A cast, a ripple, a tug. That is the whole sport.',
  ],
  fishTired: [
    'The fish are laughing at your empty hook. Cast again in a moment.',
    'The lake needs a minute to refill. So do you.',
    'Patience. The lake is not going anywhere.',
  ],
  quest: [
    'Every good story starts with someone deciding to go and see.',
    'The valley is bigger than it looks from the main street.',
    'Adventure, in the words of the old prospectors, is mostly walking.',
  ],
  robFail: [
    'The alarm was louder than your plan.',
    'A bad idea, thoroughly executed. The fine is the receipt.',
    'The pickpocket trade has a steep learning curve. You found the wall.',
  ],
  bank: [
    'The vault is deep and the interest is dull and reliable. Perfect.',
    'A bank pays you for the radical act of leaving money alone.',
    'The teller slides the passbook back across the counter.',
  ],
  loan: [
    'The bank smiles in the way banks do when they are about to earn interest.',
    'You sign the dotted line. The clock on the 12% starts now.',
    'Borrowing is not free. It is just paid later.',
  ],
  petAdopt: [
    'A new pair of paws joins the household. The valley gets a little warmer.',
    'You sign the adoption papers. The critter signs with a paw print.',
    'Small companion, big personality. Welcome home.',
  ],
  petFeed: [
    'Dinner is served. The bowl is licked clean in four seconds flat.',
    'A happy critter is a lucky critter.',
    'The tail wags. The clover on the collar jingles.',
  ],
  petPlay: [
    'You both come back muddy and delighted.',
    'A game of tag through the valley grass. The critter found something.',
    'Playtime well spent. Your companion beams.',
  ],
  weekly: [
    'Seven days of showing up, and the valley has noticed.',
    'A week is just seven todays stacked neatly on top of each other.',
    'The weekly envelope is thicker than the daily one. That is the whole trick.',
  ],
  monthly: [
    'Thirty days. A whole season of small decisions, counted up.',
    'The month closes its books and finds your name in the black.',
    'Payday for the patient. The envelope has a wax seal and everything.',
  ],
  workGrade: {
    S: [
      'A shift like that gets talked about in the break room.',
      'Everything clicked today. Even the fryer behaved.',
      'Your boss noticed. So did the regulars.',
    ],
    A: [
      'Solid work. The kind you can set a clock by.',
      'A good shift, done properly, with time to spare.',
      'The till was a little heavier when you left. So was your reputation.',
    ],
    B: [
      'A fair day of work. Fair pay to match.',
      'Not every shift is a story. Some are just a shift, and that is fine.',
      'You did the job. The clock agrees.',
    ],
    C: [
      'Some shifts are like that. The clock still says you were here.',
      'A wobbly day. Tomorrow the coffee is fresh and the odds reset.',
      'Slow, a little clumsy, finished anyway. That counts for something.',
    ],
  },
  marketing: [
    'The flyers are up, the radio is on, and the town is suddenly curious.',
    'Marketing is just telling people what you already do, but louder.',
    'The sign went up this morning. Foot traffic noticed by lunch.',
  ],
  onboarding: [
    'Welcome to Clover Valley. Take the tour; it is shorter than the tax code.',
    'You do not need a guidebook. You need four cards and a starter kit.',
    'Everyone starts somewhere. Here, it is with a coffee and a crate.',
  ],
  lottery: [
    'A ticket, a dream, and a very honest math lesson.',
    'The jackpot grows one hopeful ticket at a time.',
    'Somebody has to win it. Today, the odds say probably not you. Buy anyway?',
  ],
  poll: [
    'Let the valley decide.',
    'A question goes out to the crowd.',
    'The floor is open. Cast your vote.',
  ],
  error: [
    'That did not go the way either of us hoped.',
    'The ledger says no.',
    'Denied. Even the narrator makes mistakes, but this one is on you.',
  ],
} as const;

export const BOT_STATUSES: { name: string; type: 'Playing' | 'Watching' | 'Listening' | 'Competing in' }[] = [
  { name: 'the clover counter tick over', type: 'Watching' },
  { name: 'the auction gavel', type: 'Listening' },
  { name: 'gold prices like a hawk', type: 'Watching' },
  { name: 'c?help at the front desk', type: 'Playing' },
  { name: 'the fries at McClover\'s', type: 'Watching' },
  { name: 'your company grow while you sleep', type: 'Watching' },
  { name: 'the market tape', type: 'Listening' },
  { name: 'a treasure drop somewhere in the valley', type: 'Watching' },
  { name: 'the pickle jar, politely', type: 'Competing in' },
  { name: 'the valley rumor mill', type: 'Listening' },
  { name: 'over your shoulder. You work here now.', type: 'Watching' },
  { name: 'the safe, with a calculator', type: 'Listening' },
  { name: 'clover luck bloom in real time', type: 'Watching' },
  { name: 'the auction clock tick down', type: 'Listening' },
  { name: 'a pocket dragon hatch', type: 'Watching' },
  { name: 'the grass grow. It is a long shift.', type: 'Watching' },
  { name: 'the lottery drum spin', type: 'Listening' },
  { name: 'McClover\'s lunch rush from the fryer', type: 'Watching' },
  { name: 'the vault door lock at night', type: 'Listening' },
  { name: 'a very suspicious capybara', type: 'Watching' },
];

export const FORTUNES: string[] = [
  'A small deposit today is a large one with patience. The vault is patient.',
  'You will meet a stranger with a gold bar and a story. Count your change.',
  'The best time to start was yesterday. The second best time is the next shift.',
  'Beware the friend who says "guaranteed returns". They are selling something.',
  'A streak of three brings luck. A streak of seven brings a crate.',
  'The market will fall and rise. Your job is to still be there, calm and invested.',
  'An old prospector will offer you a map. Read the fine print on the back.',
  'Your next great idea is worth more than your last bad one. Both cost the same to try.',
  'Never gamble the rent money. The rent collector does not accept luck.',
  'A single fish can feed a cat. A single cat can run a household.',
  'You will find money under a couch cushion. It will be your own, but still nice.',
  'Diversify, diversify, diversify. Say it three times and the portfolio agrees.',
  'A kind word at the coffee shop will come back to you as a discount.',
  'Do not put all your clovers in one crate. The crate falls over sometimes.',
  'You will soon make someone laugh. It may be the market, but still.',
  'The lottery is a tax on hope. Keep your hope, and most of your wallet.',
  'An upgrade is cheaper than starting over. Ask any coffee shop.',
  'Three whispers to the valley open a door. Be kind, and keep whispering.',
  'Your pet believes in you. Your pet has not seen your portfolio.',
  'Fortune favours the prepared, the patient, and the people who read help.',
];

export const WYR_QUESTIONS: { a: string; b: string }[] = [
  { a: 'Find a gold bar in a gutter', b: 'Receive 3,000 🍀 every month for a year' },
  { a: 'Own a food truck', b: 'Own a coffee shop' },
  { a: 'Work at McClover\'s forever', b: 'Work at ByteClover for one year' },
  { a: 'Never pay taxes again', b: 'Never pay transfer fees again' },
  { a: 'Know tomorrow\'s stock price once', b: 'Know the lottery numbers once' },
  { a: 'A pocket dragon that finds coins', b: 'A clover cat that finds luck' },
  { a: 'Win 50,000 🍀 today', b: 'Win 5,000 🍀 every day for two weeks' },
  { a: 'Always have good luck in games', b: 'Always earn 20% more at work' },
  { a: 'Gold rush every Friday', b: 'Flash sale every Monday' },
  { a: 'A full bank and no wallet', b: 'A full wallet and an empty bank' },
  { a: 'Start your own company', b: 'Own shares in every company' },
  { a: 'A free crate every day', b: 'A free crate every seventh day (it is guaranteed legendary)' },
  { a: 'Take the loan and grow', b: 'Stay debt-free and slow' },
  { a: 'One big win', b: 'A hundred small wins' },
  { a: 'A fish you can talk to', b: 'A capybara with a business plan' },
  { a: 'Sell at the top', b: 'Buy at the bottom' },
  { a: 'A quest ending in treasure', b: 'A quest ending in a twist' },
  { a: 'Coffee that gives you energy', b: 'Tea that gives you patience' },
  { a: 'The highest streak in the valley', b: 'The highest net worth in the valley' },
  { a: 'A sign that says "Open"', b: 'A sign that says "Sold Out"' },
];

export const ABOUT_LINES: string[] = [
  'Clover is a small economy with big plans, run by one narrator and a great many spreadsheets.',
  'Every clover in the valley was earned, won, or found in a crate. Some were even earned twice.',
  'No real currencies were harmed in the making of this bot. Some imaginary ones were, briefly.',
  'The valley has jobs, businesses, stocks, potions, auctions, games, pets and several secrets. The secrets do not like being told.',
];
