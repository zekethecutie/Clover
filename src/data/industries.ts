export interface IndustryDef {
  id: string;
  name: string;
  icon: string;
  sector: string;
  desc: string;
  startupCost: number;
  /** Gross revenue per hour at level 1, 1 branch, 0 staff. */
  revenuePerHour: number;
  upkeepPerHour: number;
  staffCapacity: number;
  staffHireCost: number;
  risk: number;
  reqLevel: number;
  lesson: string;
}

export const INDUSTRIES: IndustryDef[] = [
  {
    id: 'food_truck',
    name: 'Street Food Truck',
    icon: '🌭',
    sector: 'Consumer',
    desc: 'Low cost, low risk. Park near the office crowd and sell lunch.',
    startupCost: 3500,
    revenuePerHour: 280,
    upkeepPerHour: 45,
    staffCapacity: 1,
    staffHireCost: 600,
    risk: 0.05,
    reqLevel: 1,
    lesson: 'Start small. Low fixed costs keep you alive while you learn the market.',
  },
  {
    id: 'coffee_shop',
    name: 'Coffee Shop',
    icon: '☕',
    sector: 'Consumer',
    desc: 'High margins, loyal regulars, steady foot traffic.',
    startupCost: 9000,
    revenuePerHour: 560,
    upkeepPerHour: 120,
    staffCapacity: 2,
    staffHireCost: 1100,
    risk: 0.06,
    reqLevel: 2,
    lesson: 'Recurring customers are worth more than one-time buyers.',
  },
  {
    id: 'fast_food',
    name: 'Fast Food Franchise',
    icon: '🍔',
    sector: 'Consumer',
    desc: 'A McClover\'s-style franchise. Big volume, thin margins, real brand power.',
    startupCost: 22000,
    revenuePerHour: 1150,
    upkeepPerHour: 270,
    staffCapacity: 4,
    staffHireCost: 1600,
    risk: 0.07,
    reqLevel: 4,
    lesson: 'Franchises trade margin for systems. Volume makes it work.',
  },
  {
    id: 'retail',
    name: 'Retail Store',
    icon: '🛍️',
    sector: 'Consumer',
    desc: 'Clothes, gadgets and home goods under one roof.',
    startupCost: 16000,
    revenuePerHour: 820,
    upkeepPerHour: 190,
    staffCapacity: 3,
    staffHireCost: 1400,
    risk: 0.07,
    reqLevel: 3,
    lesson: 'Inventory is cash sitting on a shelf. Do not overstock.',
  },
  {
    id: 'ecommerce',
    name: 'E-Commerce Brand',
    icon: '📱',
    sector: 'Technology',
    desc: 'Sell to the whole country from one warehouse.',
    startupCost: 30000,
    revenuePerHour: 1550,
    upkeepPerHour: 310,
    staffCapacity: 3,
    staffHireCost: 1800,
    risk: 0.09,
    reqLevel: 5,
    lesson: 'Scale comes from systems, not from working more hours.',
  },
  {
    id: 'construction',
    name: 'Construction Firm',
    icon: '🏗️',
    sector: 'Industrial',
    desc: 'Build homes, offices and roads on contract.',
    startupCost: 45000,
    revenuePerHour: 2100,
    upkeepPerHour: 660,
    staffCapacity: 5,
    staffHireCost: 2600,
    risk: 0.1,
    reqLevel: 7,
    lesson: 'Fixed costs are heavy. Keep cash for slow months.',
  },
  {
    id: 'agriculture',
    name: 'Farm & AgriTech',
    icon: '🌾',
    sector: 'Industrial',
    desc: 'Grow crops with sensors, drones and good soil.',
    startupCost: 70000,
    revenuePerHour: 3000,
    upkeepPerHour: 800,
    staffCapacity: 5,
    staffHireCost: 2400,
    risk: 0.1,
    reqLevel: 9,
    lesson: 'Seasonal businesses need a cash cushion for the off-season.',
  },
  {
    id: 'tech_startup',
    name: 'Tech Startup',
    icon: '🚀',
    sector: 'Technology',
    desc: 'Build software, raise money, move fast. High risk, high reward.',
    startupCost: 60000,
    revenuePerHour: 2950,
    upkeepPerHour: 920,
    staffCapacity: 5,
    staffHireCost: 3200,
    risk: 0.14,
    reqLevel: 8,
    lesson: 'High growth and high failure come from the same source: uncertainty.',
  },
  {
    id: 'logistics',
    name: 'Logistics Company',
    icon: '🚛',
    sector: 'Industrial',
    desc: 'Move goods for other companies that do not own trucks.',
    startupCost: 80000,
    revenuePerHour: 3650,
    upkeepPerHour: 1150,
    staffCapacity: 6,
    staffHireCost: 2800,
    risk: 0.1,
    reqLevel: 10,
    lesson: 'Sell picks and shovels: serve other businesses, not only consumers.',
  },
  {
    id: 'real_estate',
    name: 'Real Estate Agency',
    icon: '🏘️',
    sector: 'Real Estate',
    desc: 'Buy, sell and rent property in Clover Valley.',
    startupCost: 120000,
    revenuePerHour: 4800,
    upkeepPerHour: 1050,
    staffCapacity: 4,
    staffHireCost: 3400,
    risk: 0.09,
    reqLevel: 11,
    lesson: 'Leverage magnifies returns and losses alike. Use it with care.',
  },
  {
    id: 'renewable',
    name: 'Renewable Energy',
    icon: '🌍',
    sector: 'Energy',
    desc: 'Solar and wind farms selling power to the grid.',
    startupCost: 150000,
    revenuePerHour: 5600,
    upkeepPerHour: 1650,
    staffCapacity: 6,
    staffHireCost: 3800,
    risk: 0.08,
    reqLevel: 12,
    lesson: 'Infrastructure pays slowly and steadily. Patience is a return driver.',
  },
  {
    id: 'healthcare',
    name: 'Private Clinic',
    icon: '🏥',
    sector: 'Healthcare',
    desc: 'A modern clinic with expert staff and long waiting lists.',
    startupCost: 200000,
    revenuePerHour: 7200,
    upkeepPerHour: 2450,
    staffCapacity: 6,
    staffHireCost: 4500,
    risk: 0.08,
    reqLevel: 14,
    lesson: 'Reputation is an asset that grows when you deliver quality.',
  },
  {
    id: 'bank',
    name: 'Investment Bank',
    icon: '🏦',
    sector: 'Finance',
    desc: 'Advise firms, manage funds and take companies public.',
    startupCost: 350000,
    revenuePerHour: 12000,
    upkeepPerHour: 4300,
    staffCapacity: 8,
    staffHireCost: 6500,
    risk: 0.11,
    reqLevel: 17,
    lesson: 'Banks earn on the spread: borrow low, lend high, manage the risk.',
  },
  {
    id: 'mining',
    name: 'Mining Conglomerate',
    icon: '⛏️',
    sector: 'Energy',
    desc: 'Dig for gold, copper and lithium across three continents.',
    startupCost: 500000,
    revenuePerHour: 17000,
    upkeepPerHour: 6300,
    staffCapacity: 8,
    staffHireCost: 7200,
    risk: 0.18,
    reqLevel: 20,
    lesson: 'Commodity prices swing hard. Booms end; keep costs low in the bust.',
  },
  {
    id: 'aerospace',
    name: 'Aerospace Corporation',
    icon: '🛰️',
    sector: 'Technology',
    desc: 'Build rockets and satellites. The hardest business in the valley.',
    startupCost: 900000,
    revenuePerHour: 30000,
    upkeepPerHour: 10200,
    staffCapacity: 10,
    staffHireCost: 11000,
    risk: 0.13,
    reqLevel: 24,
    lesson: 'Long projects need patient capital. Never fund them with short-term debt.',
  },
];

export function findIndustry(id: string): IndustryDef | undefined {
  const q = id.trim().toLowerCase();
  return INDUSTRIES.find((i) => i.id === q || i.name.toLowerCase() === q || i.name.toLowerCase().replace(/\s+/g, '') === q.replace(/\s+/g, ''));
}

/** Maximum level and branches per company. */
export const MAX_LEVEL = 10;
export const MAX_BRANCHES = 8;
export const COLLECT_CAP_HOURS = 12;

export function upgradeCost(ind: IndustryDef, level: number): number {
  return Math.round(ind.startupCost * 0.65 * Math.pow(level, 1.35));
}

export function branchCost(ind: IndustryDef, branches: number): number {
  return Math.round(ind.startupCost * 1.35 * Math.pow(branches, 1.25));
}

export function staffCost(ind: IndustryDef, staff: number): number {
  return Math.round(ind.staffHireCost * (1 + staff * 0.35));
}
