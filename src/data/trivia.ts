export interface TriviaQuestion {
  q: string;
  choices: [string, string, string, string];
  answer: number;
  category: 'Finance' | 'Science' | 'History' | 'Gaming' | 'Geography' | 'Food' | 'Random';
  fact: string;
}

export const TRIVIA: TriviaQuestion[] = [
  { q: 'What is the rule of 72 used for?', choices: ['Estimating doubling time of an investment', 'Pricing a bond', 'Counting inventory', 'Setting tax rates'], answer: 0, category: 'Finance', fact: 'Divide 72 by the yearly return to estimate how many years until your money doubles.' },
  { q: 'What does diversification mean in investing?', choices: ['Putting all money in one stock', 'Spreading money across many assets', 'Borrowing to invest', 'Selling everything at once'], answer: 1, category: 'Finance', fact: 'Spreading money lowers the risk from any single asset.' },
  { q: 'A company pays you a share of its profits. What is that called?', choices: ['Interest', 'A dividend', 'A premium', 'A fee'], answer: 1, category: 'Finance', fact: 'Dividends are profit paid to shareholders.' },
  { q: 'What is the difference between revenue and profit?', choices: ['Nothing', 'Profit is revenue minus costs', 'Revenue is profit minus costs', 'Profit is always bigger'], answer: 1, category: 'Finance', fact: 'Revenue is total sales. Profit is what remains after costs.' },
  { q: 'What happens to bond prices when interest rates rise?', choices: ['They rise', 'They fall', 'They never change', 'They double'], answer: 1, category: 'Finance', fact: 'Existing bonds pay less than new ones, so their price falls.' },
  { q: 'What is inflation?', choices: ['Falling prices', 'A general rise in prices over time', 'A stock market crash', 'A type of tax'], answer: 1, category: 'Finance', fact: 'Inflation reduces what each unit of money can buy.' },
  { q: 'What is an emergency fund for?', choices: ['Buying luxury items', 'Covering surprise costs', 'Gambling on stocks', 'Paying off no debts'], answer: 1, category: 'Finance', fact: 'Experts often suggest 3 to 6 months of expenses.' },
  { q: 'What does APR stand for?', choices: ['Annual Percentage Rate', 'Average Price Return', 'Applied Profit Ratio', 'Automatic Payment Rule'], answer: 0, category: 'Finance', fact: 'APR shows the true yearly cost of a loan.' },
  { q: 'Compound interest means you earn interest on...', choices: ['Only your original money', 'Your money and past interest', 'Only new deposits', 'Nothing'], answer: 1, category: 'Finance', fact: 'Compounding lets savings grow faster over time.' },
  { q: 'What is a recession?', choices: ['A rise in GDP', 'A significant decline in economic activity', 'A single bad trade', 'A high savings rate'], answer: 1, category: 'Finance', fact: 'Many economists define it as two quarters of falling GDP.' },

  { q: 'What planet is known as the Red Planet?', choices: ['Venus', 'Mars', 'Jupiter', 'Mercury'], answer: 1, category: 'Science', fact: 'Iron oxide on its surface makes Mars look red.' },
  { q: 'What is the chemical symbol for gold?', choices: ['Go', 'Gd', 'Au', 'Ag'], answer: 2, category: 'Science', fact: 'Au comes from the Latin word aurum.' },
  { q: 'How many bones are in an adult human body?', choices: ['186', '206', '236', '256'], answer: 1, category: 'Science', fact: 'Babies are born with around 270 bones; some fuse together.' },
  { q: 'What force keeps the planets in orbit around the Sun?', choices: ['Magnetism', 'Gravity', 'Friction', 'Electricity'], answer: 1, category: 'Science', fact: 'Gravity pulls planets toward the Sun, while their speed keeps them moving forward.' },
  { q: 'What gas do plants absorb for photosynthesis?', choices: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'], answer: 2, category: 'Science', fact: 'Plants turn CO2 and water into sugar using sunlight.' },
  { q: 'What is the speed of light in a vacuum, roughly?', choices: ['300 km/s', '3,000 km/s', '300,000 km/s', '3,000,000 km/s'], answer: 2, category: 'Science', fact: 'About 299,792 kilometres per second.' },
  { q: 'Which part of the cell is called the powerhouse?', choices: ['Nucleus', 'Ribosome', 'Mitochondria', 'Vacuole'], answer: 2, category: 'Science', fact: 'Mitochondria produce most of the cell\'s energy.' },

  { q: 'In which year did World War II end?', choices: ['1918', '1939', '1945', '1949'], answer: 2, category: 'History', fact: 'It ended in 1945 after the surrender of Germany and Japan.' },
  { q: 'Who built the first practical printing press in Europe?', choices: ['Leonardo da Vinci', 'Johannes Gutenberg', 'Isaac Newton', 'Galileo Galilei'], answer: 1, category: 'History', fact: 'Gutenberg\'s press made books widely available.' },
  { q: 'The ancient city of Pompeii was buried by which volcano?', choices: ['Etna', 'Vesuvius', 'Krakatoa', 'Fuji'], answer: 1, category: 'History', fact: 'Mount Vesuvius buried Pompeii in 79 AD.' },
  { q: 'Which empire built the Colosseum?', choices: ['Greek', 'Roman', 'Ottoman', 'Persian'], answer: 1, category: 'History', fact: 'The Flavian Amphitheatre was finished in 80 AD.' },

  { q: 'What is the best-selling video game of all time?', choices: ['Tetris', 'Minecraft', 'Grand Theft Auto V', 'Super Mario Bros.'], answer: 1, category: 'Gaming', fact: 'Minecraft has sold over 300 million copies.' },
  { q: 'In Minecraft, what do you get when you combine gold ingots in a crafting table?', choices: ['A sword', 'A gold block', 'A compass', 'A clock'], answer: 1, category: 'Gaming', fact: 'Nine gold ingots make one gold block.' },
  { q: 'What does NPC stand for in games?', choices: ['New Player Character', 'Non-Player Character', 'Network Protocol Client', 'Next Party Cutscene'], answer: 1, category: 'Gaming', fact: 'NPCs are characters controlled by the game, not a player.' },
  { q: 'In chess, which piece can move in an L-shape?', choices: ['Bishop', 'Rook', 'Knight', 'Queen'], answer: 2, category: 'Gaming', fact: 'The knight moves two squares one way and one square sideways.' },

  { q: 'What is the capital of Japan?', choices: ['Osaka', 'Kyoto', 'Tokyo', 'Seoul'], answer: 2, category: 'Geography', fact: 'Tokyo became the capital in 1868.' },
  { q: 'Which is the longest river in the world?', choices: ['Amazon', 'Nile', 'Yangtze', 'Mississippi'], answer: 1, category: 'Geography', fact: 'The Nile is about 6,650 km long.' },
  { q: 'How many continents are there on Earth?', choices: ['5', '6', '7', '8'], answer: 2, category: 'Geography', fact: 'Africa, Antarctica, Asia, Europe, North America, Oceania and South America.' },
  { q: 'Which ocean is the largest?', choices: ['Atlantic', 'Indian', 'Arctic', 'Pacific'], answer: 3, category: 'Geography', fact: 'The Pacific covers about a third of Earth\'s surface.' },

  { q: 'Which country invented fries that are served with mayo and called "frites"?', choices: ['Belgium', 'Italy', 'Spain', 'Greece'], answer: 0, category: 'Food', fact: 'Belgians claim fries as their national snack.' },
  { q: 'What spice comes from the crocus flower?', choices: ['Cumin', 'Saffron', 'Paprika', 'Turmeric'], answer: 1, category: 'Food', fact: 'Saffron is the most expensive spice by weight.' },
  { q: 'What is the main ingredient in guacamole?', choices: ['Tomato', 'Avocado', 'Cucumber', 'Zucchini'], answer: 1, category: 'Food', fact: 'Avocados are technically berries.' },
  { q: 'A classic burger bun has how many parts?', choices: ['One', 'Two', 'Three', 'Four'], answer: 1, category: 'Food', fact: 'A bun is usually cut into a top and a bottom.' },

  { q: 'How many sides does a heptagon have?', choices: ['5', '6', '7', '8'], answer: 2, category: 'Random', fact: 'Hepta means seven in Greek.' },
  { q: 'What is the most spoken language by native speakers?', choices: ['English', 'Mandarin Chinese', 'Spanish', 'Hindi'], answer: 1, category: 'Random', fact: 'Mandarin has over 900 million native speakers.' },
  { q: 'What is the smallest prime number?', choices: ['0', '1', '2', '3'], answer: 2, category: 'Random', fact: '2 is the only even prime number.' },
  { q: 'What do bees make that humans eat?', choices: ['Silk', 'Honey', 'Wax only', 'Nectar'], answer: 1, category: 'Random', fact: 'A single bee makes about a twelfth of a teaspoon of honey in its life.' },
  { q: 'How many minutes are in a full day?', choices: ['1,200', '1,440', '1,600', '2,400'], answer: 1, category: 'Random', fact: '24 hours × 60 minutes = 1,440 minutes.' },
  { q: 'Which shape has all sides equal and all angles 90 degrees?', choices: ['Rectangle', 'Rhombus', 'Square', 'Trapezoid'], answer: 2, category: 'Random', fact: 'A square is both a rectangle and a rhombus.' },
];

export const TRIVIA_CATEGORIES = ['Finance', 'Science', 'History', 'Gaming', 'Geography', 'Food', 'Random'] as const;
