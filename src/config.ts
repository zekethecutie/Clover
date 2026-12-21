import 'dotenv/config';

const port = Number(process.env.PORT ?? 3000);

export const config = {
  token: (process.env.DISCORD_TOKEN ?? '').trim(),
  clientId: (process.env.DISCORD_CLIENT_ID ?? '').trim(),
  clientSecret: (process.env.DISCORD_CLIENT_SECRET ?? '').trim(),
  publicUrl: (process.env.PUBLIC_URL ?? `http://localhost:${port}`).replace(/\/+$/, ''),
  port,
  sessionSecret: process.env.SESSION_SECRET ?? 'clover-development-secret-change-me',
  adminIds: (process.env.ADMIN_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  defaultPrefix: (process.env.DEFAULT_PREFIX ?? 'c?').trim() || 'c?',
  devGuildId: (process.env.DEV_GUILD_ID ?? '').trim(),
  marketTickMs: Math.max(1, Number(process.env.MARKET_TICK_MINUTES ?? 10)) * 60_000,
  eventTickMs: Math.max(1, Number(process.env.EVENT_TICK_MINUTES ?? 7)) * 60_000,
  tickSeconds: 15,
  dbPath: process.env.DB_PATH ?? './data/clover.db',
  currency: '🍀',
  currencyName: 'Clovers',
  botName: 'Clover',
  version: '1.0.0',
};
