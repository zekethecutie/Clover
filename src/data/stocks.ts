export interface StockSeed {
  symbol: string;
  name: string;
  sector: string;
  kind: 'stock' | 'commodity' | 'crypto';
  price: number;
  volatility: number;
  drift: number;
  blurb: string;
}

export const SECTORS = [
  'Technology',
  'Consumer',
  'Finance',
  'Healthcare',
  'Industrial',
  'Energy',
  'Real Estate',
  'Commodities',
  'Crypto',
] as const;

export const SECTOR_ICON: Record<string, string> = {
  Technology: '💻',
  Consumer: '🛒',
  Finance: '🏦',
  Healthcare: '🏥',
  Industrial: '🏭',
  Energy: '⚡',
  'Real Estate': '🏘️',
  Commodities: '🪨',
  Crypto: '🪙',
};

export const STOCK_SEED: StockSeed[] = [
  { symbol: 'BYTC', name: 'ByteClover Corp', sector: 'Technology', kind: 'stock', price: 148, volatility: 0.022, drift: 0.0022, blurb: 'Cloud software and developer tools.' },
  { symbol: 'NOVA', name: 'NovaWorks Aerospace', sector: 'Technology', kind: 'stock', price: 86, volatility: 0.03, drift: 0.0018, blurb: 'Rockets, satellites and launch services.' },
  { symbol: 'QLEF', name: 'QuantumLeaf Labs', sector: 'Technology', kind: 'stock', price: 54, volatility: 0.036, drift: 0.0025, blurb: 'Early-stage quantum computing research firm.' },
  { symbol: 'MCLV', name: "McClover's Restaurants", sector: 'Consumer', kind: 'stock', price: 72, volatility: 0.011, drift: 0.0009, blurb: 'Global fast-food franchise chain.' },
  { symbol: 'MGMT', name: 'MegaMart Stores', sector: 'Consumer', kind: 'stock', price: 39, volatility: 0.012, drift: 0.0007, blurb: 'Discount retail chain with 1,200 stores.' },
  { symbol: 'BNCL', name: 'Bean & Clover', sector: 'Consumer', kind: 'stock', price: 26, volatility: 0.015, drift: 0.0011, blurb: 'Specialty coffee houses and packaged roasts.' },
  { symbol: 'MNTV', name: 'Mint & Vault Bank', sector: 'Finance', kind: 'stock', price: 112, volatility: 0.014, drift: 0.0012, blurb: 'Investment bank and wealth manager.' },
  { symbol: 'SCH', name: 'St. Clover Health', sector: 'Healthcare', kind: 'stock', price: 64, volatility: 0.013, drift: 0.001, blurb: 'Hospitals and community clinics.' },
  { symbol: 'TRQA', name: 'TorqueAuto Motors', sector: 'Industrial', kind: 'stock', price: 47, volatility: 0.018, drift: 0.0008, blurb: 'Electric vehicles and robotics.' },
  { symbol: 'LOGC', name: 'LogiCore Freight', sector: 'Industrial', kind: 'stock', price: 58, volatility: 0.015, drift: 0.0009, blurb: 'Global freight and warehousing network.' },
  { symbol: 'SKYA', name: 'SkyHigh Airlines', sector: 'Industrial', kind: 'stock', price: 31, volatility: 0.021, drift: 0.0005, blurb: 'Budget airline with a growing route map.' },
  { symbol: 'GRRT', name: 'GreenRoot Farms', sector: 'Industrial', kind: 'stock', price: 22, volatility: 0.019, drift: 0.0006, blurb: 'AgriTech farms with automated irrigation.' },
  { symbol: 'VLTG', name: 'VoltGrid Energy', sector: 'Energy', kind: 'stock', price: 77, volatility: 0.017, drift: 0.001, blurb: 'Power plants and battery storage.' },
  { symbol: 'CLHM', name: 'Clover Homes REIT', sector: 'Real Estate', kind: 'stock', price: 45, volatility: 0.011, drift: 0.0008, blurb: 'Residential and office property fund.' },
  { symbol: 'GOLD', name: 'Gold (troy oz)', sector: 'Commodities', kind: 'commodity', price: 2400, volatility: 0.01, drift: 0.0006, blurb: 'Safe-haven metal. Rises in a crisis.' },
  { symbol: 'OIL', name: 'Crude Oil (barrel)', sector: 'Commodities', kind: 'commodity', price: 78, volatility: 0.023, drift: 0.0003, blurb: 'Benchmark crude oil.' },
  { symbol: 'WHEAT', name: 'Wheat (bushel)', sector: 'Commodities', kind: 'commodity', price: 6.4, volatility: 0.02, drift: 0.0004, blurb: 'Soft red winter wheat.' },
  { symbol: 'COPPER', name: 'Copper (lb)', sector: 'Commodities', kind: 'commodity', price: 4.3, volatility: 0.018, drift: 0.0005, blurb: 'The metal of electrification.' },
  { symbol: 'LITH', name: 'Lithium (kg)', sector: 'Commodities', kind: 'commodity', price: 19, volatility: 0.032, drift: 0.0008, blurb: 'Battery-grade lithium carbonate.' },
  { symbol: 'CLVC', name: 'CloverCoin', sector: 'Crypto', kind: 'crypto', price: 320, volatility: 0.055, drift: 0.0008, blurb: 'The valley\'s favourite digital token. Very volatile.' },
  { symbol: 'MOON', name: 'MoonToken', sector: 'Crypto', kind: 'crypto', price: 2.4, volatility: 0.085, drift: 0.0005, blurb: 'A memecoin with big promises. Hold tight.' },
];

export interface NewsTemplate {
  sector: string; // sector name or 'ALL' or symbol
  headline: string;
  impact: number;
}

export const NEWS_TEMPLATES: NewsTemplate[] = [
  { sector: 'ALL', headline: 'Central bank holds interest rates steady', impact: 0.008 },
  { sector: 'ALL', headline: 'Central bank signals a rate cut on the horizon', impact: 0.022 },
  { sector: 'ALL', headline: 'Central bank hikes rates to cool inflation', impact: -0.022 },
  { sector: 'ALL', headline: 'Consumer confidence hits a 3-year high', impact: 0.014 },
  { sector: 'ALL', headline: 'Recession fears grow after weak jobs report', impact: -0.026 },
  { sector: 'ALL', headline: 'Global trade deal lifts market mood', impact: 0.016 },
  { sector: 'ALL', headline: 'Inflation cools faster than expected', impact: 0.018 },
  { sector: 'Technology', headline: 'ByteClover unveils a faster AI chip; tech rallies', impact: 0.03 },
  { sector: 'Technology', headline: 'Regulators propose new rules for big tech', impact: -0.024 },
  { sector: 'Technology', headline: 'QuantumLeaf reports a breakthrough in qubit stability', impact: 0.04 },
  { sector: 'Technology', headline: 'Tech layoffs continue as firms cut costs', impact: -0.02 },
  { sector: 'Consumer', headline: "McClover's launches a spicy new menu and sales jump", impact: 0.024 },
  { sector: 'Consumer', headline: 'Bad weather hurts restaurant foot traffic', impact: -0.018 },
  { sector: 'Consumer', headline: 'MegaMart wins a big grocery contract', impact: 0.018 },
  { sector: 'Finance', headline: 'Mint & Vault beats earnings forecasts', impact: 0.022 },
  { sector: 'Finance', headline: 'Rising loan defaults worry bank investors', impact: -0.02 },
  { sector: 'Finance', headline: 'Mergers boom: deal flow hits record high', impact: 0.02 },
  { sector: 'Healthcare', headline: 'St. Clover Health opens three new clinics', impact: 0.02 },
  { sector: 'Healthcare', headline: 'Drug pricing reform passes; health stocks slide', impact: -0.022 },
  { sector: 'Industrial', headline: 'TorqueAuto deliveries smash expectations', impact: 0.028 },
  { sector: 'Industrial', headline: 'Port strike delays freight across the coast', impact: -0.022 },
  { sector: 'Industrial', headline: 'SkyHigh Airlines adds ten new routes', impact: 0.016 },
  { sector: 'Energy', headline: 'VoltGrid starts a giant solar farm', impact: 0.022 },
  { sector: 'Energy', headline: 'Mild weather trims electricity demand', impact: -0.014 },
  { sector: 'Real Estate', headline: 'Clover Homes reports record occupancy', impact: 0.02 },
  { sector: 'Real Estate', headline: 'Mortgage rates jump; housing demand slows', impact: -0.02 },
  { sector: 'Commodities', headline: 'A huge gold deposit is found in the hills near town', impact: 0.045 },
  { sector: 'Commodities', headline: 'OPEC cuts oil output, prices jump', impact: 0.032 },
  { sector: 'Commodities', headline: 'Bumper harvest pushes wheat prices down', impact: -0.028 },
  { sector: 'Commodities', headline: 'Copper demand surges for power grids', impact: 0.03 },
  { sector: 'Crypto', headline: 'CloverCoin rallies after a big exchange listing', impact: 0.05 },
  { sector: 'Crypto', headline: 'Regulators tighten crypto exchange rules', impact: -0.045 },
  { sector: 'Crypto', headline: 'MoonToken surges on viral social buzz', impact: 0.08 },
  { sector: 'GOLD', headline: 'Investors rush to gold as a safe haven', impact: 0.035 },
  { sector: 'OIL', headline: 'A tanker bottleneck lifts crude prices', impact: 0.03 },
];
