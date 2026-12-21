/**
 * Neon Postgres mirror for the local SQLite working database.
 *
 * SQLite stays the fast synchronous store that every command reads and writes.
 * When DATABASE_URL is set, Clover mirrors the tables to Neon Postgres:
 *  - on boot, if the local database is empty, the latest Neon snapshot is restored;
 *  - every CLOUD_SYNC_SECONDS, changed tables are pushed in one transaction;
 *  - on shutdown (SIGTERM/SIGINT) a final push is attempted.
 *
 * This keeps data safe on hosts with an ephemeral filesystem (like Render's free plan).
 */
import crypto from 'node:crypto';
import { Pool } from 'pg';
import { config } from '../config.js';
import { all, db, get, run } from '../db.js';

interface TableDef {
  name: string;
  pk: string[];
  cols: string[];
  nums?: string[];
  reals?: string[];
  mode: 'upsert' | 'upsert_keep' | 'replace';
}

const TABLES: TableDef[] = [
  {
    name: 'users',
    pk: ['user_id'],
    mode: 'upsert',
    cols: ['user_id', 'wallet', 'bank', 'level', 'xp', 'attr_luck', 'attr_charisma', 'attr_intellect', 'attr_stamina', 'attr_points', 'energy', 'energy_at', 'job_id', 'job_xp', 'job_level', 'shift_end', 'last_work', 'last_daily', 'daily_streak', 'last_rob', 'last_fish', 'inventory', 'effects', 'stats', 'title', 'credit_score', 'loan_principal', 'loan_due', 'last_interest', 'created_at', 'last_guild_id'],
    nums: ['wallet', 'bank', 'level', 'xp', 'attr_luck', 'attr_charisma', 'attr_intellect', 'attr_stamina', 'attr_points', 'energy', 'energy_at', 'job_xp', 'job_level', 'shift_end', 'last_work', 'last_daily', 'daily_streak', 'last_rob', 'last_fish', 'credit_score', 'loan_principal', 'loan_due', 'last_interest', 'created_at'],
  },
  {
    name: 'guilds',
    pk: ['guild_id'],
    mode: 'upsert',
    cols: ['guild_id', 'prefix', 'event_channel', 'log_channel', 'welcome_channel', 'welcome_text', 'autorole', 'automod', 'updated_at'],
    nums: ['updated_at'],
  },
  {
    name: 'warnings',
    pk: ['id'],
    mode: 'replace',
    cols: ['id', 'guild_id', 'user_id', 'mod_id', 'reason', 'created_at'],
    nums: ['id', 'created_at'],
  },
  {
    name: 'companies',
    pk: ['id'],
    mode: 'replace',
    cols: ['id', 'owner_id', 'name', 'industry', 'level', 'branches', 'staff', 'cash', 'reputation', 'last_collect', 'founded_at'],
    nums: ['id', 'level', 'branches', 'staff', 'cash', 'reputation', 'last_collect', 'founded_at'],
  },
  {
    name: 'employees',
    pk: ['company_id', 'user_id'],
    mode: 'replace',
    cols: ['company_id', 'user_id', 'role', 'wage', 'hired_at'],
    nums: ['company_id', 'wage', 'hired_at'],
  },
  {
    name: 'stocks',
    pk: ['symbol'],
    mode: 'upsert',
    cols: ['symbol', 'name', 'sector', 'kind', 'price', 'open', 'prev', 'volatility', 'drift', 'history', 'updated_at'],
    nums: ['updated_at'],
    reals: ['price', 'open', 'prev', 'volatility', 'drift'],
  },
  {
    name: 'holdings',
    pk: ['user_id', 'symbol'],
    mode: 'replace',
    cols: ['user_id', 'symbol', 'shares', 'avg_price'],
    reals: ['shares', 'avg_price'],
  },
  {
    name: 'world_events',
    pk: ['id'],
    mode: 'replace',
    cols: ['id', 'type', 'title', 'description', 'data', 'starts_at', 'ends_at', 'created_at'],
    nums: ['id', 'starts_at', 'ends_at', 'created_at'],
  },
  {
    name: 'auctions',
    pk: ['id'],
    mode: 'replace',
    cols: ['id', 'event_id', 'item_key', 'title', 'description', 'kind', 'value', 'current_bid', 'current_bidder', 'end_at', 'status', 'qty', 'created_at'],
    nums: ['id', 'event_id', 'value', 'current_bid', 'end_at', 'qty', 'created_at'],
  },
  {
    name: 'market_news',
    pk: ['id'],
    mode: 'upsert_keep',
    cols: ['id', 'headline', 'sector', 'impact', 'created_at'],
    nums: ['id', 'created_at'],
    reals: ['impact'],
  },
  {
    name: 'transactions',
    pk: ['id'],
    mode: 'upsert_keep',
    cols: ['id', 'user_id', 'type', 'amount', 'note', 'created_at'],
    nums: ['id', 'amount', 'created_at'],
  },
  {
    name: 'guild_members',
    pk: ['guild_id', 'user_id'],
    mode: 'replace',
    cols: ['guild_id', 'user_id', 'last_seen'],
    nums: ['last_seen'],
  },
  {
    name: 'secret_codes',
    pk: ['user_id', 'code'],
    mode: 'replace',
    cols: ['user_id', 'code', 'count', 'claimed_at'],
    nums: ['count', 'claimed_at'],
  },
  {
    name: 'pets',
    pk: ['user_id'],
    mode: 'replace',
    cols: ['user_id', 'species', 'name', 'level', 'xp', 'hunger', 'last_fed', 'last_play', 'adopted_at'],
    nums: ['level', 'xp', 'hunger', 'last_fed', 'last_play', 'adopted_at'],
  },
  {
    name: 'lottery_tickets',
    pk: ['user_id'],
    mode: 'replace',
    cols: ['user_id', 'tickets', 'updated_at'],
    nums: ['tickets', 'updated_at'],
  },
  {
    name: 'polls',
    pk: ['message_id'],
    mode: 'replace',
    cols: ['message_id', 'channel_id', 'question', 'options', 'created_at', 'closed'],
    nums: ['created_at', 'closed'],
  },
  {
    name: 'poll_votes',
    pk: ['message_id', 'user_id'],
    mode: 'replace',
    cols: ['message_id', 'user_id', 'option_idx'],
    nums: ['option_idx'],
  },
  {
    name: 'kv',
    pk: ['key'],
    mode: 'upsert',
    cols: ['key', 'value'],
  },
  {
    name: 'collections',
    pk: ['user_id', 'item_key'],
    mode: 'replace',
    cols: ['user_id', 'item_key', 'qty', 'cost_basis', 'acquired_at'],
    nums: ['qty', 'acquired_at'],
    reals: ['cost_basis'],
  },
  {
    name: 'relationships',
    pk: ['user_id', 'other_id', 'kind'],
    mode: 'replace',
    cols: ['user_id', 'other_id', 'kind', 'status', 'since'],
    nums: ['since'],
  },
  {
    name: 'offices',
    pk: ['user_id'],
    mode: 'replace',
    cols: ['user_id', 'name', 'tier', 'wall', 'floor', 'furniture', 'created_at', 'updated_at'],
    nums: ['tier', 'created_at', 'updated_at'],
  },
];

const TABLE_MAP = new Map(TABLES.map((t) => [t.name, t]));

export interface CloudStatus {
  enabled: boolean;
  ready: boolean;
  lastPushAt: number | null;
  lastPullAt: number | null;
  lastError: string | null;
  message: string;
  tables: number;
}

const status: CloudStatus = {
  enabled: !!config.databaseUrl,
  ready: false,
  lastPushAt: null,
  lastPullAt: null,
  lastError: null,
  message: config.databaseUrl ? 'Waiting for first sync' : 'Neon not configured (local SQLite only)',
  tables: TABLES.length,
};

let pool: Pool | null = null;
let syncing = false;
let pushTimer: NodeJS.Timeout | null = null;
const hashes = new Map<string, string>();
const syncedMax = new Map<string, number>();

export function cloudStatus(): CloudStatus {
  return { ...status };
}

function hashJson(value: unknown): string {
  return crypto.createHash('sha1').update(JSON.stringify(value)).digest('hex');
}

function colList(def: TableDef): string {
  return def.cols.map((c) => `"${c}"`).join(', ');
}

function pkList(def: TableDef): string {
  return def.pk.map((c) => `"${c}"`).join(', ');
}

function pgType(def: TableDef, col: string): string {
  if (def.reals?.includes(col)) return 'DOUBLE PRECISION';
  if (def.nums?.includes(col)) return 'BIGINT';
  return 'TEXT';
}

function pgCreateSql(def: TableDef): string {
  const cols = def.cols.map((c) => `"${c}" ${pgType(def, c)}`).join(', ');
  return `CREATE TABLE IF NOT EXISTS "${def.name}" (${cols}, PRIMARY KEY (${pkList(def)}))`;
}

async function ensurePgSchema(client: { query: (sql: string, params?: unknown[]) => Promise<any> }): Promise<void> {
  for (const def of TABLES) {
    await client.query(pgCreateSql(def));
    // make sure tables created by older versions get new columns (e.g. users.last_guild_id)
    for (const col of def.cols) {
      await client.query(`ALTER TABLE "${def.name}" ADD COLUMN IF NOT EXISTS "${col}" ${pgType(def, col)}`);
    }
  }
}

function localCount(table: string): number {
  return Number((get<{ c: number }>(`SELECT COUNT(*) as c FROM "${table}"`) ?? { c: 0 }).c);
}

function convertRow(def: TableDef, row: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const col of def.cols) {
    const v = row[col];
    if (v === null || v === undefined) {
      out[col] = null;
    } else if (def.nums?.includes(col)) {
      out[col] = Math.round(Number(v));
    } else if (def.reals?.includes(col)) {
      out[col] = Number(v);
    } else {
      out[col] = typeof v === 'string' ? v : JSON.stringify(v);
    }
  }
  return out;
}

/** Restore the whole database from Neon (used when the local database is empty). */
async function pullAll(client: { query: (sql: string, params?: unknown[]) => Promise<any> }): Promise<number> {
  let total = 0;
  db.exec('BEGIN');
  try {
    for (const def of TABLES) {
      const res = await client.query(`SELECT ${colList(def)} FROM "${def.name}"`);
      const rows = (res.rows as Record<string, any>[]).map((r) => convertRow(def, r));
      run(`DELETE FROM "${def.name}"`);
      if (rows.length) {
        const placeholders = def.cols.map(() => '?').join(', ');
        const stmt = db.prepare(`INSERT OR REPLACE INTO "${def.name}" (${colList(def)}) VALUES (${placeholders})`);
        for (const row of rows) stmt.run(...def.cols.map((c) => row[c] ?? null));
      }
      if (def.mode === 'upsert_keep') {
        syncedMax.set(def.name, rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0));
      }
      hashes.set(def.name, hashJson(rows));
      total += rows.length;
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return total;
}

/** Connect to Neon, create the schema, and restore local data if the local DB is empty. */
export async function initCloud(): Promise<CloudStatus> {
  if (!config.databaseUrl) {
    status.enabled = false;
    status.ready = false;
    return cloudStatus();
  }
  status.enabled = true;
  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      pool = new Pool({
        connectionString: config.databaseUrl,
        ssl: { rejectUnauthorized: false },
        max: 2,
        connectionTimeoutMillis: 20_000,
        idleTimeoutMillis: 30_000,
      });
      pool.on('error', (e) => {
        console.error('[cloudSync] pool error:', e.message);
      });
      await ensurePgSchema(pool);
      const localUsers = localCount('users');
      const remoteUsers = Number((await pool.query('SELECT COUNT(*)::int AS c FROM "users"')).rows[0]?.c ?? 0);
      if (localUsers === 0 && remoteUsers > 0) {
        const restored = await pullAll(pool);
        status.lastPullAt = Date.now();
        status.message = `Restored ${restored} rows from Neon (${remoteUsers} players)`;
        console.log(`☁️  ${status.message}`);
      } else {
        status.message = remoteUsers === 0 && localUsers > 0 ? 'Local data will be pushed to Neon' : 'Connected to Neon';
        console.log(`☁️  Neon connected (${status.message})`);
      }
      status.ready = true;
      status.lastError = null;
      // force a full comparison on the next push
      hashes.clear();
      return cloudStatus();
    } catch (e) {
      lastErr = e;
      status.lastError = e instanceof Error ? e.message : String(e);
      try {
        await pool?.end();
      } catch {
        /* ignore */
      }
      pool = null;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  status.ready = false;
  status.message = 'Neon unreachable — running on local SQLite only';
  console.error(`☁️  Neon init failed (${status.lastError ?? String(lastErr)}). Continuing with local SQLite.`);
  return cloudStatus();
}

interface Snapshot {
  def: TableDef;
  rows: Record<string, any>[];
  changed: boolean;
  hash?: string;
  newMaxId?: number;
}

function takeSnapshots(): Snapshot[] {
  const out: Snapshot[] = [];
  for (const def of TABLES) {
    if (def.mode === 'upsert_keep') {
      const maxId = syncedMax.get(def.name) ?? 0;
      const rows = all<Record<string, any>>(`SELECT ${colList(def)} FROM "${def.name}" WHERE id > ? ORDER BY id`, maxId);
      const newMaxId = rows.length ? Number(rows[rows.length - 1]!.id) : maxId;
      out.push({ def, rows, changed: rows.length > 0, newMaxId });
      continue;
    }
    const rows = all<Record<string, any>>(`SELECT ${colList(def)} FROM "${def.name}"`);
    const h = hashJson(rows);
    out.push({ def, rows, changed: hashes.get(def.name) !== h, hash: h });
  }
  return out;
}

/** Push all locally changed tables to Neon in one transaction. */
export async function syncToCloud(force = false): Promise<CloudStatus> {
  if (!pool || !status.ready) return cloudStatus();
  if (syncing) return cloudStatus();
  syncing = true;
  try {
    let snaps = takeSnapshots();
    if (force) {
      hashes.clear();
      syncedMax.clear();
      snaps = takeSnapshots();
      for (const s of snaps) if (s.def.mode !== 'upsert_keep') s.changed = true;
    }
    const changed = snaps.filter((s) => s.changed);
    if (!changed.length) {
      status.message = 'In sync with Neon';
      return cloudStatus();
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const snap of changed) {
        const def = snap.def;
        if (def.mode !== 'upsert_keep') {
          await client.query(`DELETE FROM "${def.name}"`);
        }
        if (snap.rows.length) {
          const cols = colList(def);
          let sql: string;
          if (def.mode === 'upsert') {
            const updates = def.cols.filter((c) => !def.pk.includes(c)).map((c) => `"${c}" = EXCLUDED."${c}"`).join(', ');
            sql = `INSERT INTO "${def.name}" (${cols}) SELECT ${cols} FROM jsonb_populate_recordset(null::"${def.name}", $1::jsonb) ON CONFLICT (${pkList(def)}) DO UPDATE SET ${updates}`;
          } else {
            sql = `INSERT INTO "${def.name}" (${cols}) SELECT ${cols} FROM jsonb_populate_recordset(null::"${def.name}", $1::jsonb) ON CONFLICT (${pkList(def)}) DO NOTHING`;
          }
          await client.query(sql, [JSON.stringify(snap.rows)]);
        }
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
    for (const snap of changed) {
      if (snap.def.mode === 'upsert_keep') {
        if (snap.newMaxId !== undefined) syncedMax.set(snap.def.name, snap.newMaxId);
      } else if (snap.hash) {
        hashes.set(snap.def.name, snap.hash);
      }
    }
    status.lastPushAt = Date.now();
    status.lastError = null;
    status.message = `Synced ${changed.length} table${changed.length === 1 ? '' : 's'} to Neon`;
  } catch (e) {
    status.lastError = e instanceof Error ? e.message : String(e);
    status.message = 'Sync failed — will retry';
    console.error('[cloudSync] push failed:', status.lastError);
  } finally {
    syncing = false;
  }
  return cloudStatus();
}

/** Start the periodic mirror. */
export function startCloudSync(): void {
  if (!config.databaseUrl) return;
  if (pushTimer) return;
  pushTimer = setInterval(() => void syncToCloud(), config.cloudSyncSeconds * 1000);
  // first push shortly after boot
  setTimeout(() => void syncToCloud(), 4000);
}

let shuttingDown = false;
/** Flush the last changes to Neon on shutdown. */
export async function flushCloudOnExit(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    await syncToCloud();
  } catch {
    /* ignore */
  }
}

/** Optional manual restore: wipe local tables and load from Neon. */
export async function restoreFromCloud(): Promise<{ ok: boolean; rows?: number; error?: string }> {
  if (!pool || !status.ready) return { ok: false, error: 'Neon is not configured or not reachable' };
  try {
    const rows = await pullAll(pool);
    status.lastPullAt = Date.now();
    status.message = `Restored ${rows} rows from Neon`;
    return { ok: true, rows };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export { TABLE_MAP };
