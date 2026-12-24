import express from 'express';
import path from 'node:path';
import type { Client } from 'discord.js';
import { config } from '../config.js';
import { get } from '../db.js';
import { allCommands } from '../lib/registry.js';
import { cloudStatus } from '../systems/cloudSync.js';
import { leaderboardData } from '../systems/leaderboard.js';
import { sitePage, worldPage, type SiteData } from './pages.js';
import { registerApi } from './api.js';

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

function buildSite(): SiteData {
  const players = Number(get<{ c: number }>('SELECT COUNT(*) as c FROM users')?.c ?? 0);
  const companies = Number(get<{ c: number }>('SELECT COUNT(*) as c FROM companies')?.c ?? 0);
  const trades = Number(
    get<{ c: number }>("SELECT COUNT(*) as c FROM transactions WHERE type IN ('invest_buy','invest_sell')")?.c ?? 0,
  );
  return {
    version: config.version,
    commandCount: allCommands().filter((c) => !c.hidden).length,
    inviteUrl: inviteUrl(),
    publicUrl: config.publicUrl,
    githubUrl: 'https://github.com/zekethecutie/Clover',
    stats: { players, companies, trades },
  };
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use('/static', express.static(path.join(process.cwd(), 'public'), { maxAge: '1h' }));
app.use('/fonts', express.static(path.join(process.cwd(), 'public', 'fonts'), { maxAge: '7d' }));

app.get('/', (_req, res) => {
  try {
    res.type('html').send(sitePage(buildSite()));
  } catch (e) {
    console.error('[web /]', e);
    res.status(500).type('text').send('Something went wrong while loading the field guide.');
  }
});

app.get('/world', (_req, res) => {
  try {
    res.type('html').send(worldPage(buildSite()));
  } catch (e) {
    console.error('[web /world]', e);
    res.status(500).type('text').send('Something went wrong while loading Clover World.');
  }
});

// API + Discord OAuth login (registered before the 404s)
registerApi(app);

app.get('/invite', (_req, res) => res.redirect(inviteUrl()));

// The old dashboard URL now points at the field guide.
app.get(['/dashboard', '/dashboard/*splat'], (_req, res) => res.redirect('/#top'));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    bot: botOnline(),
    uptime: Math.round(process.uptime()),
    version: config.version,
    cloud: cloudStatus(),
  });
});

app.get('/api/public/stats', (_req, res) => {
  const data = buildSite();
  res.json({
    players: data.stats.players,
    companies: data.stats.companies,
    trades: data.stats.trades,
    commands: data.commandCount,
    botOnline: botOnline(),
    version: data.version,
  });
});

app.get('/api/public/leaderboard', async (req, res) => {
  try {
    const q = req.query;
    const resolveName = botClient?.isReady()
      ? async (id: string) => {
          const u = await botClient!.users.fetch(id).catch(() => null);
          return u?.username ?? null;
        }
      : undefined;
    const data = await leaderboardData({
      category: typeof q.category === 'string' ? q.category : 'networth',
      scope: typeof q.scope === 'string' ? q.scope : 'global',
      guildId: typeof q.guild === 'string' ? q.guild : null,
      limit: Number(q.limit) || 10,
      resolveName,
    });
    res.json({
      category: data.category.id,
      scope: data.scope,
      totalPlayers: data.totalPlayers,
      rows: data.rows.map((r) => ({ rank: r.rank, name: r.name, value: r.value, valueLabel: r.valueLabel, sub: r.sub })),
    });
  } catch (e) {
    console.error('[web leaderboard]', e);
    res.status(500).json({ error: 'Could not build the leaderboard.' });
  }
});

export function startWebServer(): void {
  app.listen(config.port, '0.0.0.0', () => {
    console.log(`🌐 Field guide + Clover World running on http://localhost:${config.port} (public: ${config.publicUrl})`);
  });
}

export { app };
