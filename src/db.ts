import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

const dbFile = path.resolve(process.cwd(), config.dbPath);
fs.mkdirSync(path.dirname(dbFile), { recursive: true });

export const db = new DatabaseSync(dbFile);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 4000;');

export function all<T = any>(sql: string, ...params: unknown[]): T[] {
  return db.prepare(sql).all(...(params as any[])) as unknown as T[];
}

export function get<T = any>(sql: string, ...params: unknown[]): T | undefined {
  return db.prepare(sql).get(...(params as any[])) as unknown as T | undefined;
}

export function run(sql: string, ...params: unknown[]): { changes: number; lastId: number } {
  const r = db.prepare(sql).run(...(params as any[]));
  return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
}

export function jparse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function kvGet(key: string): string | null {
  const row = get<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  return row?.value ?? null;
}

export function kvSet(key: string, value: string): void {
  run(
    'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = all<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initSchema(): void {
  db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    wallet INTEGER NOT NULL DEFAULT 300,
    bank INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 1,
    xp INTEGER NOT NULL DEFAULT 0,
    attr_luck INTEGER NOT NULL DEFAULT 10,
    attr_charisma INTEGER NOT NULL DEFAULT 10,
    attr_intellect INTEGER NOT NULL DEFAULT 10,
    attr_stamina INTEGER NOT NULL DEFAULT 10,
    attr_points INTEGER NOT NULL DEFAULT 0,
    energy INTEGER NOT NULL DEFAULT 100,
    energy_at INTEGER NOT NULL DEFAULT 0,
    job_id TEXT,
    job_xp INTEGER NOT NULL DEFAULT 0,
    job_level INTEGER NOT NULL DEFAULT 1,
    shift_end INTEGER NOT NULL DEFAULT 0,
    last_work INTEGER NOT NULL DEFAULT 0,
    last_daily INTEGER NOT NULL DEFAULT 0,
    daily_streak INTEGER NOT NULL DEFAULT 0,
    last_rob INTEGER NOT NULL DEFAULT 0,
    last_fish INTEGER NOT NULL DEFAULT 0,
    inventory TEXT NOT NULL DEFAULT '{}',
    effects TEXT NOT NULL DEFAULT '[]',
    stats TEXT NOT NULL DEFAULT '{}',
    title TEXT,
    credit_score INTEGER NOT NULL DEFAULT 650,
    loan_principal INTEGER NOT NULL DEFAULT 0,
    loan_due INTEGER NOT NULL DEFAULT 0,
    last_interest INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    last_guild_id TEXT
  );

  CREATE TABLE IF NOT EXISTS guilds (
    guild_id TEXT PRIMARY KEY,
    prefix TEXT NOT NULL DEFAULT 'c?',
    event_channel TEXT,
    log_channel TEXT,
    welcome_channel TEXT,
    welcome_text TEXT,
    autorole TEXT,
    automod TEXT NOT NULL DEFAULT '{"invites":true,"links":false,"spam":true,"badwords":true,"caps":false,"maxMentions":6}',
    updated_at INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS warnings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    mod_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_warnings_guild_user ON warnings (guild_id, user_id);

  CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    industry TEXT NOT NULL,
    level INTEGER NOT NULL DEFAULT 1,
    branches INTEGER NOT NULL DEFAULT 1,
    staff INTEGER NOT NULL DEFAULT 0,
    cash INTEGER NOT NULL DEFAULT 0,
    reputation INTEGER NOT NULL DEFAULT 50,
    last_collect INTEGER NOT NULL,
    founded_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS employees (
    company_id INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'Employee',
    wage INTEGER NOT NULL,
    hired_at INTEGER NOT NULL,
    PRIMARY KEY (company_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS stocks (
    symbol TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    sector TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'stock',
    price REAL NOT NULL,
    open REAL NOT NULL,
    prev REAL NOT NULL,
    volatility REAL NOT NULL DEFAULT 0.02,
    drift REAL NOT NULL DEFAULT 0.0002,
    history TEXT NOT NULL DEFAULT '[]',
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS holdings (
    user_id TEXT NOT NULL,
    symbol TEXT NOT NULL,
    shares REAL NOT NULL,
    avg_price REAL NOT NULL,
    PRIMARY KEY (user_id, symbol)
  );

  CREATE TABLE IF NOT EXISTS world_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    starts_at INTEGER NOT NULL,
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS auctions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    item_key TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    kind TEXT NOT NULL,
    value INTEGER NOT NULL,
    current_bid INTEGER NOT NULL,
    current_bidder TEXT,
    end_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    qty INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS market_news (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    headline TEXT NOT NULL,
    sector TEXT NOT NULL,
    impact REAL NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    amount INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions (user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS guild_members (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    last_seen INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_guild_members_guild ON guild_members (guild_id);

  CREATE TABLE IF NOT EXISTS secret_codes (
    user_id TEXT NOT NULL,
    code TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    claimed_at INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, code)
  );

  CREATE TABLE IF NOT EXISTS pets (
    user_id TEXT PRIMARY KEY,
    species TEXT NOT NULL,
    name TEXT NOT NULL,
    level INTEGER NOT NULL DEFAULT 1,
    xp INTEGER NOT NULL DEFAULT 0,
    hunger INTEGER NOT NULL DEFAULT 70,
    last_fed INTEGER NOT NULL DEFAULT 0,
    last_play INTEGER NOT NULL DEFAULT 0,
    adopted_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS lottery_tickets (
    user_id TEXT PRIMARY KEY,
    tickets INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS polls (
    message_id TEXT PRIMARY KEY,
    channel_id TEXT,
    question TEXT NOT NULL,
    options TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    closed INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS poll_votes (
    message_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    option_idx INTEGER NOT NULL,
    PRIMARY KEY (message_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS collections (
    user_id TEXT NOT NULL,
    item_key TEXT NOT NULL,
    qty INTEGER NOT NULL DEFAULT 0,
    cost_basis REAL NOT NULL DEFAULT 0,
    acquired_at INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, item_key)
  );

  CREATE TABLE IF NOT EXISTS relationships (
    user_id TEXT NOT NULL,
    other_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    since INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, other_id, kind)
  );
  CREATE INDEX IF NOT EXISTS idx_relationships_other ON relationships (other_id, kind, status);

  CREATE TABLE IF NOT EXISTS offices (
    user_id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT 'My Room',
    tier INTEGER NOT NULL DEFAULT 0,
    wall TEXT NOT NULL DEFAULT 'mint_tile',
    floor TEXT NOT NULL DEFAULT 'mint_tile',
    furniture TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS link_codes (
    code TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    used INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS web_sessions (
    sid TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  `);

  // migrations for databases created by older versions
  ensureColumn('users', 'last_guild_id', 'TEXT');
  ensureColumn('auctions', 'qty', 'INTEGER NOT NULL DEFAULT 1');
  db.exec('CREATE INDEX IF NOT EXISTS idx_users_last_guild ON users (last_guild_id)');
}
