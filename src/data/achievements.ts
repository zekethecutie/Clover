import type { UserRow } from '../types.js';

export interface AchContext {
  netWorth: number;
  companyLevel: number;
  holdings: number;
  collectibles?: number;
  collectionValue?: number;
  married?: boolean;
  officeTier?: number;
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  reward: number;
  title?: string;
  check: (u: UserRow, ctx: AchContext, stats: Record<string, number>) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_steps', name: 'First Steps', desc: 'Complete your first work shift.', icon: '👣', reward: 150, check: (_u, _c, s) => (s.work_shifts ?? 0) >= 1 },
  { id: 'hard_worker', name: 'Hard Worker', desc: 'Complete 25 work shifts.', icon: '💪', reward: 800, check: (_u, _c, s) => (s.work_shifts ?? 0) >= 25 },
  { id: 'workaholic', name: 'Workaholic', desc: 'Complete 100 work shifts.', icon: '🔥', reward: 3000, title: 'Workaholic', check: (_u, _c, s) => (s.work_shifts ?? 0) >= 100 },
  { id: 'saver', name: 'Piggy Bank', desc: 'Save 10,000 in the bank.', icon: '🐷', reward: 500, check: (u) => u.bank >= 10_000 },
  { id: 'rich_1', name: 'Clover Collector', desc: 'Reach a net worth of 100,000.', icon: '💰', reward: 2500, title: 'Collector', check: (_u, c) => c.netWorth >= 100_000 },
  { id: 'rich_2', name: 'Valley Tycoon', desc: 'Reach a net worth of 1,000,000.', icon: '👑', reward: 25_000, title: 'Tycoon', check: (_u, c) => c.netWorth >= 1_000_000 },
  { id: 'landlord', name: 'Boss', desc: 'Found your own company.', icon: '🏢', reward: 600, title: 'Founder', check: (_u, c) => c.companyLevel >= 1 },
  { id: 'konglomerate', name: 'Empire Builder', desc: 'Raise a company to level 5.', icon: '🏗️', reward: 5000, title: 'Magnate', check: (_u, c) => c.companyLevel >= 5 },
  { id: 'gambler', name: 'High Roller', desc: 'Win 25 gambles.', icon: '🎰', reward: 1000, check: (_u, _c, s) => (s.gambles_won ?? 0) >= 25 },
  { id: 'investor', name: 'Shareholder', desc: 'Own shares in 5 different assets.', icon: '📈', reward: 900, check: (_u, c) => c.holdings >= 5 },
  { id: 'trader', name: 'Day Trader', desc: 'Make 50 market trades.', icon: '💹', reward: 1800, title: 'Trader', check: (_u, _c, s) => (s.trades ?? 0) >= 50 },
  { id: 'angler', name: 'Angler', desc: 'Catch 30 fish.', icon: '🎣', reward: 800, check: (_u, _c, s) => (s.fish_caught ?? 0) >= 30 },
  { id: 'explorer', name: 'Explorer', desc: 'Finish 5 quests.', icon: '🗺️', reward: 1500, title: 'Explorer', check: (_u, _c, s) => (s.quests_done ?? 0) >= 5 },
  { id: 'brainiac', name: 'Brainiac', desc: 'Answer 20 trivia questions correctly.', icon: '🧠', reward: 1200, title: 'Scholar', check: (_u, _c, s) => (s.trivia_correct ?? 0) >= 20 },
  { id: 'streak_7', name: 'Loyal Regular', desc: 'Reach a 7-day daily streak.', icon: '📅', reward: 1000, title: 'Regular', check: (_u, _c, s) => (s.best_streak ?? 0) >= 7 },
  { id: 'streak_30', name: 'Mailbox Legend', desc: 'Reach a 30-day daily streak.', icon: '🏆', reward: 8000, title: 'Legend', check: (_u, _c, s) => (s.best_streak ?? 0) >= 30 },
  { id: 'auctioneer', name: 'Auctioneer', desc: 'Win an auction.', icon: '🔨', reward: 1000, check: (_u, _c, s) => (s.auctions_won ?? 0) >= 1 },
  { id: 'lucky_one', name: 'Born Lucky', desc: 'Reach 40 Luck.', icon: '🍀', reward: 1500, title: 'Lucky', check: (u, _c, s) => (u.attr_luck + (s.item_luck ?? 0)) >= 40 },
  { id: 'level_10', name: 'Rising Star', desc: 'Reach level 10.', icon: '⭐', reward: 1000, check: (u) => u.level >= 10 },
  { id: 'level_25', name: 'Valley Legend', desc: 'Reach level 25.', icon: '🌟', reward: 6000, title: 'Legend of the Valley', check: (u) => u.level >= 25 },
  { id: 'whisperer', name: 'Whisperer', desc: 'Unlock a secret word in chat.', icon: '🤫', reward: 500, check: (_u, _c, s) => (s.secret_codes_found ?? 0) >= 1 },
  { id: 'vaultkeeper', name: 'Keeper of the Vault', desc: 'Find all 7 secret words.', icon: '👑', reward: 15000, title: 'Vault Keeper', check: (_u, _c, s) => (s.secret_codes_found ?? 0) >= 7 },
  { id: 'pet_lover', name: 'Pet Parent', desc: 'Play with a companion 25 times.', icon: '🐾', reward: 900, check: (_u, _c, s) => (s.pet_plays ?? 0) >= 25 },
  { id: 'lottery_winner', name: 'Lucky Ticket', desc: 'Win a Clover Lottery draw.', icon: '🎟️', reward: 2000, title: 'Lucky Ticket', check: (_u, _c, s) => (s.lotteries_won ?? 0) >= 1 },
  { id: 'auction_flipper', name: 'Crate Runner', desc: 'Grab 5 treasure drops.', icon: '🎁', reward: 800, check: (_u, _c, s) => (s.drops_claimed ?? 0) >= 5 },
  { id: 'curator', name: 'Curator', desc: 'Own 3 different collectibles.', icon: '🗃️', reward: 1200, check: (_u, c) => (c.collectibles ?? 0) >= 3 },
  { id: 'art_dealer', name: 'Art Dealer', desc: 'Hold a collection worth 50,000 clovers.', icon: '🖼️', reward: 3000, title: 'Collector', check: (_u, c) => (c.collectionValue ?? 0) >= 50000 },
  { id: 'newlyweds', name: 'Newlyweds', desc: 'Get married in Clover Valley.', icon: '💍', reward: 1500, title: 'Partner', check: (_u, c) => !!c.married },
  { id: 'homeowner', name: 'Homeowner', desc: 'Upgrade your room to a real office.', icon: '🏠', reward: 1500, title: 'Landlord', check: (_u, c) => (c.officeTier ?? 0) >= 1 },
  { id: 'stylist', name: 'Stylist', desc: 'Wear at least one cosmetic item.', icon: '🎀', reward: 600, check: (_u, _c, s) => (s.cosmetics_equipped ?? 0) >= 1 },
  { id: 'negotiator', name: 'Deal Maker', desc: 'Complete a player-to-player trade.', icon: '🤝', reward: 900, title: 'Trader', check: (_u, _c, s) => (s.player_trades ?? 0) >= 1 },
];
