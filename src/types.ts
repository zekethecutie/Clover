export interface Effect {
  id: string;
  name: string;
  stat: string;
  value: number;
  expiresAt: number;
  icon?: string;
}

export interface UserRow {
  user_id: string;
  wallet: number;
  bank: number;
  level: number;
  xp: number;
  attr_luck: number;
  attr_charisma: number;
  attr_intellect: number;
  attr_stamina: number;
  attr_points: number;
  energy: number;
  energy_at: number;
  job_id: string | null;
  job_xp: number;
  job_level: number;
  shift_end: number;
  last_work: number;
  last_daily: number;
  daily_streak: number;
  last_rob: number;
  last_fish: number;
  inventory: string;
  effects: string;
  stats: string;
  title: string | null;
  credit_score: number;
  loan_principal: number;
  loan_due: number;
  last_interest: number;
  created_at: number;
  last_guild_id: string | null;
}

export interface GuildRow {
  guild_id: string;
  prefix: string;
  event_channel: string | null;
  log_channel: string | null;
  welcome_channel: string | null;
  welcome_text: string | null;
  autorole: string | null;
  automod: string;
  updated_at: number;
}

export interface CompanyRow {
  id: number;
  owner_id: string;
  name: string;
  industry: string;
  level: number;
  branches: number;
  staff: number;
  cash: number;
  reputation: number;
  last_collect: number;
  founded_at: number;
}

export interface StockRow {
  symbol: string;
  name: string;
  sector: string;
  kind: string;
  price: number;
  open: number;
  prev: number;
  volatility: number;
  drift: number;
  history: string;
  updated_at: number;
}

export interface WorldEventRow {
  id: number;
  type: string;
  title: string;
  description: string;
  data: string;
  starts_at: number;
  ends_at: number;
  created_at: number;
}

export interface AuctionRow {
  id: number;
  event_id: number;
  item_key: string;
  title: string;
  description: string;
  kind: string;
  value: number;
  current_bid: number;
  current_bidder: string | null;
  end_at: number;
  status: string;
  qty: number;
  created_at: number;
}

export interface EmployeeRow {
  company_id: number;
  user_id: string;
  role: string;
  wage: number;
  hired_at: number;
}

export interface PetRow {
  user_id: string;
  species: string;
  name: string;
  level: number;
  xp: number;
  hunger: number;
  last_fed: number;
  last_play: number;
  adopted_at: number;
}

export interface CollectionRow {
  user_id: string;
  item_key: string;
  qty: number;
  cost_basis: number;
  acquired_at: number;
}

export interface RelationshipRow {
  user_id: string;
  other_id: string;
  kind: 'spouse' | 'parent' | string;
  status: 'active' | 'ended' | string;
  since: number;
}

export interface OfficeRow {
  user_id: string;
  name: string;
  tier: number;
  wall: string;
  floor: string;
  furniture: string;
  created_at: number;
  updated_at: number;
}
