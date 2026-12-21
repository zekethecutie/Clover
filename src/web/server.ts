import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import type { Client, TextChannel } from 'discord.js';
import { config } from '../config.js';
import { all, get } from '../db.js';
import type { CompanyRow, EmployeeRow, UserRow } from '../types.js';
import {
  applyPassive,
  bankCap,
  effectiveCharisma,
  effectiveLuck,
  getCompany,
  getUser,
  maxEnergy,
  netWorth,
  parseEffects,
  portfolioValue,
  xpNeeded,
} from '../lib/state.js';
import { allCommands } from '../lib/registry.js';
import { findIndustry } from '../data/industries.js';
import { findJob } from '../data/jobs.js';
import { ITEMS } from '../data/items.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { allStocks, changePct, portfolioRows, recentNews, tickMarket } from '../systems/market.js';
import { activeAuctions, activeDrop, listEvents } from '../systems/events.js';
import { companyStats, employeeOf } from '../systems/business.js';
import { LB_CATEGORIES, findCategory, leaderboardData, leaderboardRows } from '../systems/leaderboard.js';
import { cloudStatus } from '../systems/cloudSync.js';
import { globalMods } from '../systems/modifiers.js';
import { clv, fmt, pct } from '../lib/theme.js';
import { fmtDur } from '../lib/time.js';
import { dashboardPage, landingPage, type DashboardData, type LandingData } from './pages.js';

let botClient: Client | null = null;
export function setWebClient(c: Client | null): void {
  botClient = c;
}

function botOnline(): boolean {
  return !!botClient?.isReady();
}

function inviteUrl(): string {
  return `https://discord.com/oauth2/authorize?client_id=${config.clientId || 'YOUR_CLIENT_ID'}&permissions=1099512676622&scope=bot%20applications.commands`;
}

// ---------------- sessions (signed cookie, no extra dependencies) ----------------

interface SessionUser {
  id: string;
  username: string;
  avatar: string | null;
  exp: number;
}

function sign(value: string): string {
  return crypto.createHmac('sha256', config.sessionSecret).update(value).digest('base64url');
}

function makeToken(user: Omit<SessionUser, 'exp'>): string {
  const body = Buffer.from(JSON.stringify({ ...user, exp: Date.now() + 7 * 86400_000 })).toString('base64url');
  return `${body}.${sign(body)}`;
}

function readCookies(req: express.Request): Record<string, string> {
  const out: Record<string, string> = {};
  const raw = req.headers.cookie;
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function readSession(req: express.Request): SessionUser | null {
  const token = readCookies(req)['clover_session'];
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionUser;
    if (!parsed.id || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function setCookie(res: express.Response, name: string, value: string, maxAgeSec: number): void {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
  if (config.publicUrl.startsWith('https://')) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

// ---------------- data builders ----------------

async function resolveNames(ids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const id of ids) {
    const cached = botClient?.users.cache.get(id);
    if (cached) {
      map.set(id, cached.username);
      continue;
    }
    if (botClient) {
      try {
        const u = await botClient.users.fetch(id);
        map.set(id, u.username);
      } catch {
        /* ignore */
      }
    }
  }
  return map;
}

async function buildLanding(): Promise<LandingData> {
  tickMarket(false);
  const players = Number((get<{ c: number }>('SELECT COUNT(*) as c FROM users') ?? { c: 0 }).c);
  const companies = Number((get<{ c: number }>('SELECT COUNT(*) as c FROM companies') ?? { c: 0 }).c);
  const trades = Number((get<{ c: number }>("SELECT COUNT(*) as c FROM transactions WHERE type IN ('invest_buy','invest_sell')") ?? { c: 0 }).c);
  const events = listEvents();
  const auctions = activeAuctions();
  const stocks = allStocks()
    .map((s) => ({ symbol: s.symbol, name: s.name, sector: s.sector, price: s.price, change: changePct(s), kind: s.kind }))
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const news = recentNews(3);
  const lb = await leaderboardRows(5, async (id) => (await botClient?.users.fetch(id).catch(() => null))?.username ?? null);
  return {
    playerCount: players,
    companyCount: companies,
    tradeCount: trades,
    eventCount: events.length + auctions.length,
    commandCount: allCommands().length,
    botsOnline: botOnline(),
    movers: stocks.slice(0, 6),
    stocks: stocks.slice(0, 12),
    news,
    leaderboard: lb,
    inviteUrl: inviteUrl(),
    clientId: config.clientId,
    publicUrl: config.publicUrl,
    eventsLive: [...auctions.map((a) => ({ title: `Auction: ${a.title}`, desc: `Current bid ${clv(a.current_bid)}`, endsAt: a.end_at })), ...events.slice(0, 3).map((e) => ({ title: e.title, desc: e.description, endsAt: e.ends_at }))],
  };
}

export async function buildDashboard(user: SessionUser, lb?: { category?: string | null; scope?: string | null }): Promise<DashboardData> {
  tickMarket(false);
  const u = getUser(user.id);
  applyPassive(u);
  const comp = getCompany(user.id);
  const ind = comp ? findIndustry(comp.industry) : null;
  const job = u.job_id ? findJob(u.job_id) : null;
  const emp = employeeOf(user.id);
  const rows = portfolioRows(user.id);
  const holdings = rows.map((r) => ({ symbol: r.symbol, name: r.name, shares: r.shares, avg: r.avg_price, price: r.price, value: r.value, pnl: r.pnl, pnlPct: r.pnlPct }));
  const holdingsValue = portfolioValue(user.id);
  const effects = parseEffects(u);
  const itemLines = Object.entries(JSON.parse(u.inventory || '{}') as Record<string, number>)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => ({ name: ITEMS[k]?.name ?? k, icon: ITEMS[k]?.icon ?? '📦', qty: n, rarity: ITEMS[k]?.rarity ?? 'common' }));
  const achStats = JSON.parse(u.stats || '{}') as Record<string, number>;
  const achievements = ACHIEVEMENTS.filter((a) => achStats[`ach_${a.id}`]).map((a) => ({ icon: a.icon, name: a.name, desc: a.desc }));
  const txRows = all<{ type: string; amount: number; note: string; created_at: number }>(
    'SELECT type, amount, note, created_at FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 10',
    user.id,
  );
  const lbCat = findCategory(typeof lb?.category === 'string' ? lb.category : null);
  const serverAvailable = !!u.last_guild_id;
  const lbScope: 'global' | 'server' = lb?.scope === 'server' && serverAvailable ? 'server' : 'global';
  const lbData = await leaderboardData({
    category: lbCat.id,
    scope: lbScope,
    guildId: u.last_guild_id,
    limit: 10,
    userId: user.id,
    resolveName: async (id) => (await botClient?.users.fetch(id).catch(() => null))?.username ?? null,
  });
  const stocks = allStocks().map((s) => ({ symbol: s.symbol, name: s.name, sector: s.sector, price: s.price, change: changePct(s), kind: s.kind }));
  const auctionList = activeAuctions().map((a) => ({ id: a.id, title: a.title, desc: a.description, bid: a.current_bid, bidder: a.current_bidder, endsAt: a.end_at, kind: a.kind }));
  const events = listEvents().map((e) => ({ type: e.type, title: e.title, desc: e.description, endsAt: e.ends_at }));
  const drop = activeDrop();
  const mods = globalMods();
  const news = recentNews(5);
  const employees = comp ? all<EmployeeRow>('SELECT * FROM employees WHERE company_id = ?', comp.id) : [];
  const dashboard: DashboardData = {
    user: { id: user.id, username: user.username, avatar: user.avatar },
    botOnline: botOnline(),
    publicUrl: config.publicUrl,
    now: Date.now(),
    profile: {
      level: u.level,
      xp: u.xp,
      xpNeeded: xpNeeded(u.level),
      wallet: u.wallet,
      bank: u.bank,
      bankCap: bankCap(u),
      netWorth: netWorth(u),
      energy: u.energy,
      maxEnergy: maxEnergy(u),
      streak: u.daily_streak,
      credit: u.credit_score,
      title: u.title,
      luck: effectiveLuck(u),
      charisma: effectiveCharisma(u),
      intellect: u.attr_intellect,
      stamina: u.attr_stamina,
      attrPoints: u.attr_points,
      job: job ? { name: job.name, company: job.company, icon: job.icon, level: u.job_level } : null,
      employeeAt: emp ? emp.company.name : null,
      company: comp && ind ? {
        id: comp.id,
        name: comp.name,
        industry: ind.name,
        icon: ind.icon,
        level: comp.level,
        branches: comp.branches,
        staff: comp.staff,
        employees: employees.length,
        reputation: comp.reputation,
        pending: companyStats(comp).pending,
        netPerHour: Math.round(companyStats(comp).netPerHour),
        value: Math.round(ind.startupCost * (comp.level * 0.8 + (comp.branches - 1) * 0.55 + 0.45)),
        lesson: ind.lesson,
      } : null,
    },
    effects: effects.map((f) => ({ name: f.name, icon: f.icon ?? '✨', desc: f.stat === 'luck' ? `+${f.value} Luck` : f.stat === 'shield' ? 'Shield active' : f.stat === 'insight' ? 'Forecasts on' : `+${Math.round(f.value * 100)}% ${f.stat}`, expiresAt: f.expiresAt })),
    items: itemLines,
    achievements,
    holdings,
    holdingsValue,
    transactions: txRows,
    leaderboard: lbData.rows,
    leaderboardMeta: {
      categoryId: lbCat.id,
      scope: lbScope,
      yourRank: lbData.yourRank,
      totalPlayers: lbData.totalPlayers,
      serverAvailable,
      categories: LB_CATEGORIES.map((c) => ({ id: c.id, label: c.label, icon: c.icon })),
    },
    market: {
      stocks,
      news,
      events,
      auctions: auctionList,
      drop: drop ? { desc: drop.description, endsAt: drop.ends_at } : null,
      mods: { pay: mods.pay, luck: mods.luck, xp: mods.xp, biz: mods.biz, sale: mods.sale },
    },
    checklist: buildChecklist(u, comp ? comp.level : 0, holdings.length, job ? true : false),
  };
  return dashboard;
}

function buildChecklist(u: UserRow, companyLevel: number, holdings: number, hasJob: boolean): { label: string; done: boolean; cmd: string }[] {
  const stats = JSON.parse(u.stats || '{}') as Record<string, number>;
  return [
    { label: 'Claim your first daily reward', done: u.last_daily > 0, cmd: 'daily' },
    { label: 'Get a job and finish a shift', done: (stats.work_shifts ?? 0) >= 1, cmd: 'jobs' },
    { label: 'Make your first investment', done: holdings > 0 || (stats.trades ?? 0) > 0, cmd: 'market' },
    { label: 'Use a potion', done: parseEffects(u).length > 0 || (stats.crates_opened ?? 0) > 0, cmd: 'shop' },
    { label: 'Play a game', done: (stats.gambles_played ?? 0) + (stats.trivia_played ?? 0) + (stats.fish_caught ?? 0) + (stats.quests_done ?? 0) > 0, cmd: 'slots' },
    { label: 'Join an auction or grab a drop', done: (stats.auctions_won ?? 0) + (stats.drops_claimed ?? 0) > 0, cmd: 'events' },
    { label: 'Found your own company', done: companyLevel > 0, cmd: 'biz industries' },
    { label: 'Finish a Clover Quest', done: (stats.quests_done ?? 0) > 0, cmd: 'quest' },
  ];
}

// ---------------- express app ----------------

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use('/static', express.static(path.join(process.cwd(), 'public'), { maxAge: '1h' }));
app.use('/fonts', express.static(path.join(process.cwd(), 'assets', 'fonts'), { maxAge: '7d' }));

app.get('/', async (req, res) => {
  try {
    const data = await buildLanding();
    const session = readSession(req);
    res.type('html').send(landingPage(data, session ? { id: session.id, username: session.username } : null));
  } catch (e) {
    console.error('[web /]', e);
    res.status(500).send('Something went wrong.');
  }
});

app.get('/invite', (_req, res) => res.redirect(inviteUrl()));

app.get('/auth/login', (req, res) => {
  if (!config.clientId || !config.clientSecret) {
    res.status(500).type('html').send(`<body style="background:#07110c;color:#e5f5ea;font-family:sans-serif;padding:40px"><h2>Discord login is not configured</h2><p>Set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET on the server, then restart.</p><a style="color:#4ade80" href="/">Back to home</a></body>`);
    return;
  }
  const state = crypto.randomBytes(16).toString('hex');
  setCookie(res, 'clover_state', state, 600);
  const params = new URLSearchParams({
    client_id: config.clientId,
    response_type: 'code',
    redirect_uri: `${config.publicUrl}/auth/callback`,
    scope: 'identify',
    state,
    prompt: 'none',
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
});

app.get('/auth/callback', async (req, res) => {
  try {
    const { code, state } = req.query as { code?: string; state?: string };
    const expected = readCookies(req)['clover_state'];
    if (!code || !state || !expected || state !== expected) {
      res.status(400).send('Login failed: invalid state. Please try again.');
      return;
    }
    const body = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: `${config.publicUrl}/auth/callback`,
    });
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!tokenRes.ok) {
      res.status(400).send('Discord rejected the login. Please try again.');
      return;
    }
    const token = (await tokenRes.json()) as { access_token: string };
    const meRes = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${token.access_token}` } });
    if (!meRes.ok) {
      res.status(400).send('Could not load your Discord profile.');
      return;
    }
    const me = (await meRes.json()) as { id: string; username: string; avatar: string | null };
    const sessionToken = makeToken({ id: me.id, username: me.username, avatar: me.avatar });
    setCookie(res, 'clover_session', sessionToken, 7 * 86400);
    res.redirect('/dashboard');
  } catch (e) {
    console.error('[auth callback]', e);
    res.status(500).send('Login failed. Please try again.');
  }
});

app.get('/auth/logout', (_req, res) => {
  setCookie(res, 'clover_session', '', 0);
  res.redirect('/');
});

app.get('/dashboard', async (req, res) => {
  const session = readSession(req);
  if (!session) {
    res.redirect('/auth/login');
    return;
  }
  try {
    const data = await buildDashboard(session, {
      category: typeof req.query.lb === 'string' ? req.query.lb : undefined,
      scope: typeof req.query.scope === 'string' ? req.query.scope : undefined,
    });
    res.type('html').send(dashboardPage(data));
  } catch (e) {
    console.error('[web /dashboard]', e);
    res.status(500).send('Something went wrong while loading your dashboard.');
  }
});

// ---------------- API ----------------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, bot: botOnline(), uptime: Math.round(process.uptime()), version: config.version, cloud: cloudStatus() });
});

app.get('/api/public/stats', async (_req, res) => {
  const data = await buildLanding();
  res.json({
    players: data.playerCount,
    companies: data.companyCount,
    trades: data.tradeCount,
    events: data.eventCount,
    commands: data.commandCount,
    botOnline: data.botsOnline,
  });
});

app.get('/api/public/market', (_req, res) => {
  tickMarket(false);
  res.json({ stocks: allStocks().map((s) => ({ symbol: s.symbol, name: s.name, sector: s.sector, kind: s.kind, price: s.price, change: changePct(s) })), news: recentNews(8) });
});

app.get('/api/public/leaderboard', async (req, res) => {
  const category = findCategory(typeof req.query.category === 'string' ? req.query.category : null);
  const guildId = typeof req.query.guild === 'string' ? req.query.guild : null;
  const scope = req.query.scope === 'server' && guildId ? 'server' : 'global';
  const limit = Math.max(1, Math.min(25, Number(req.query.limit ?? 10) || 10));
  const data = await leaderboardData({
    category: category.id,
    scope,
    guildId,
    limit,
    resolveName: async (id) => (await botClient?.users.fetch(id).catch(() => null))?.username ?? null,
  });
  res.json({ category: category.id, categoryLabel: category.label, scope, leaderboard: data.rows, totalPlayers: data.totalPlayers, categories: LB_CATEGORIES.map((c) => ({ id: c.id, label: c.label, icon: c.icon })) });
});

app.get('/api/public/events', (_req, res) => {
  res.json({ events: listEvents(), auctions: activeAuctions() });
});

app.get('/api/me', async (req, res) => {
  const session = readSession(req);
  if (!session) {
    res.status(401).json({ error: 'Not logged in' });
    return;
  }
  res.json(await buildDashboard(session, { category: typeof req.query.lb === 'string' ? req.query.lb : undefined, scope: typeof req.query.scope === 'string' ? req.query.scope : undefined }));
});

export function startWebServer(): void {
  app.listen(config.port, '0.0.0.0', () => {
    console.log(`🌐 Dashboard running on http://localhost:${config.port} (public: ${config.publicUrl})`);
  });
}

export { app };
// keep TextChannel import used for type-only environments
export type _WebChannel = TextChannel;
