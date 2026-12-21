import { fmtDur } from '../lib/time.js';
import type { LeaderRow } from '../systems/leaderboard.js';

export interface LandingData {
  playerCount: number;
  companyCount: number;
  tradeCount: number;
  eventCount: number;
  commandCount: number;
  botsOnline: boolean;
  movers: { symbol: string; name: string; sector: string; price: number; change: number; kind: string }[];
  stocks: { symbol: string; name: string; sector: string; price: number; change: number; kind: string }[];
  news: { headline: string; sector: string; impact: number; created_at: number }[];
  leaderboard: LeaderRow[];
  inviteUrl: string;
  clientId: string;
  publicUrl: string;
  eventsLive: { title: string; desc: string; endsAt: number }[];
}

export interface DashboardData {
  user: { id: string; username: string; avatar: string | null };
  botOnline: boolean;
  publicUrl: string;
  now: number;
  profile: {
    level: number;
    xp: number;
    xpNeeded: number;
    wallet: number;
    bank: number;
    bankCap: number;
    netWorth: number;
    energy: number;
    maxEnergy: number;
    streak: number;
    credit: number;
    title: string | null;
    luck: number;
    charisma: number;
    intellect: number;
    stamina: number;
    attrPoints: number;
    job: { name: string; company: string; icon: string; level: number } | null;
    employeeAt: string | null;
    company: {
      id: number;
      name: string;
      industry: string;
      icon: string;
      level: number;
      branches: number;
      staff: number;
      employees: number;
      reputation: number;
      pending: number;
      netPerHour: number;
      value: number;
      lesson: string;
    } | null;
  };
  effects: { name: string; icon: string; desc: string; expiresAt: number }[];
  items: { name: string; icon: string; qty: number; rarity: string }[];
  achievements: { icon: string; name: string; desc: string }[];
  holdings: { symbol: string; name: string; shares: number; avg: number; price: number; value: number; pnl: number; pnlPct: number }[];
  holdingsValue: number;
  transactions: { type: string; amount: number; note: string; created_at: number }[];
  leaderboard: LeaderRow[];
  leaderboardMeta: {
    categoryId: string;
    scope: string;
    yourRank: number | null;
    totalPlayers: number;
    serverAvailable: boolean;
    categories: { id: string; label: string; icon: string }[];
  };
  market: {
    stocks: { symbol: string; name: string; sector: string; price: number; change: number; kind: string }[];
    news: { headline: string; sector: string; impact: number; created_at: number }[];
    events: { type: string; title: string; desc: string; endsAt: number }[];
    auctions: { id: number; title: string; desc: string; bid: number; bidder: string | null; endsAt: number; kind: string }[];
    drop: { desc: string; endsAt: number } | null;
    mods: { pay: number; luck: number; xp: number; biz: number; sale: number };
  };
  checklist: { label: string; done: boolean; cmd: string }[];
}

function esc(s: unknown): string {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function nfmt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function priceFmt(p: number): string {
  return p < 10 ? p.toFixed(3) : p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function chgClass(c: number): string {
  return c > 0.005 ? 'up' : c < -0.005 ? 'down' : 'flat';
}

function chgText(c: number): string {
  return `${c >= 0 ? '+' : ''}${c.toFixed(2)}%`;
}

function avatarUrl(id: string, hash: string | null): string {
  if (hash) return `https://cdn.discordapp.com/avatars/${id}/${hash}.png?size=128`;
  let idx = 0;
  try {
    idx = Number((BigInt(id) >> 22n) % 6n);
  } catch {
    idx = 0;
  }
  return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
}

const LOGO = `<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><g fill="currentColor"><circle cx="32" cy="17" r="10"/><circle cx="47" cy="32" r="10"/><circle cx="32" cy="47" r="10"/><circle cx="17" cy="32" r="10"/><circle cx="32" cy="32" r="7"/></g><path d="M32 36c3 6 1 13 6 18" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>`;

function layout(opts: { title: string; desc: string; body: string; user?: { id: string; username: string } | null; auth?: boolean; script?: string }): string {
  const { title, desc, body, user, auth = true, script = '' } = opts;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#07130c">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(LOGO)}">
<link rel="stylesheet" href="/static/style.css?v=2">
</head>
<body>
<div class="bg-glow bg-glow-a"></div><div class="bg-glow bg-glow-b"></div>
<nav class="nav">
  <div class="nav-inner">
    <a class="brand" href="/"><span class="brand-mark">${LOGO}</span><span class="brand-name">Clover</span></a>
    <div class="nav-links">
      <a href="/#features">Features</a>
      <a href="/#market">Markets</a>
      <a href="/#commands">Commands</a>
      <a href="/#how">How it works</a>
    </div>
    <div class="nav-actions">
      ${user
        ? `<a class="btn btn-ghost" href="/dashboard">Dashboard</a>
           <div class="user-chip"><img src="${avatarUrl(user.id, null)}" alt="" onerror="this.style.display='none'"><span>${esc(user.username)}</span><a href="/auth/logout" class="logout">Log out</a></div>`
        : auth
          ? `<a class="btn btn-ghost" href="/dashboard">Sign in</a><a class="btn btn-primary" href="/invite" target="_blank" rel="noopener">Add to Discord</a>`
          : `<a class="btn btn-primary" href="/invite" target="_blank" rel="noopener">Add to Discord</a>`
      }
    </div>
  </div>
</nav>
${body}
<footer class="footer">
  <div class="container footer-inner">
    <div class="brand"><span class="brand-mark small">${LOGO}</span><span class="brand-name">Clover</span></div>
    <p>An economy, business, market and story bot for Discord. Learn finance by playing.</p>
    <p class="muted">Clover v1.0 • Built for Clover Valley</p>
  </div>
</footer>
${script ? `<script>${script}</script>` : ''}
</body>
</html>`;
}

function changeBadge(c: number): string {
  return `<span class="chg ${chgClass(c)}">${chgText(c)}</span>`;
}

// ---------------- landing page ----------------

export function landingPage(d: LandingData, user: { id: string; username: string } | null): string {
  const moverRows = d.movers
    .map(
      (s) => `<div class="ticker-row">
        <div class="ticker-sym"><span class="sym">${esc(s.symbol)}</span><span class="ticker-name">${esc(s.name)}</span></div>
        <div class="ticker-price">${priceFmt(s.price)} 🍀</div>
        <div>${changeBadge(s.change)}</div>
      </div>`,
    )
    .join('');

  const stockRows = d.stocks
    .map(
      (s) => `<tr>
        <td><span class="sym">${esc(s.symbol)}</span> <span class="muted">${esc(s.name)}</span></td>
        <td><span class="tag">${esc(s.sector)}</span></td>
        <td class="num">${priceFmt(s.price)} 🍀</td>
        <td class="num">${changeBadge(s.change)}</td>
      </tr>`,
    )
    .join('');

  const leaderRows = d.leaderboard
    .map((r, i) => `<div class="lb-row"><span class="lb-rank">${['🥇', '🥈', '🥉'][i] ?? `#${i + 1}`}</span><span class="lb-name">${esc(r.name)}</span><span class="lb-val">${nfmt(r.netWorth)} 🍀</span></div>`)
    .join('');

  const newsItems = d.news.length
    ? d.news
        .map((n) => `<div class="news-row"><span class="chg ${n.impact >= 0 ? 'up' : 'down'}">${n.impact >= 0 ? '📈' : '📉'}</span><div><strong>${esc(n.headline)}</strong><div class="muted small">${esc(n.sector === 'ALL' ? 'Whole market' : n.sector)} • ${(n.impact * 100).toFixed(1)}%</div></div></div>`)
        .join('')
    : '<p class="muted">The market is quiet. News breaks every few minutes in the live bot.</p>';

  const features = [
    { icon: '💼', title: 'Real jobs with real shifts', text: 'Clock in at McClover\'s, ByteClover, St. Clover Hospital and 16 more workplaces. Shifts run on real timers, cost energy, promote you with job XP and pay more as you grow.' },
    { icon: '🏢', title: 'Build a business empire', text: 'Found one of 15 realistic companies, from a street food truck to an aerospace corporation. Upgrade, open branches, hire workers and sign other players as employees.' },
    { icon: '📈', title: 'A living stock market', text: '21 stocks, commodities and crypto assets move every 10 minutes. News, gold rushes, sector booms and crashes move prices. Trade with fractional shares and learn about fees and diversification.' },
    { icon: '🧪', title: 'Potions, luck and attributes', text: 'Brew Minecraft-style potions: +35 Luck, +25% payouts, faster shifts, market insight forecasts and a Guardian Shield. Train Luck, Charisma, Intellect and Stamina on every level up.' },
    { icon: '🌍', title: 'Live world events', text: 'Gold mine auctions, treasure drops you can grab, flash sales, festivals, market panics and pickpockets happen in real time. Bid against other players and mystery bidders.' },
    { icon: '🎮', title: 'Games with real content', text: 'Interactive blackjack, High-Low cash-out streaks, roulette, slots, trivia with 40 questions, fishing with rare loot and three branching Clover Quest stories with multiple endings.' },
    { icon: '🏦', title: 'Finance you can feel', text: 'Bank interest, 12% loans, credit scores, 2% transfer fees, 1% trading fees, salaries and payroll. Every mechanic teaches a real money lesson in the footer.' },
    { icon: '🤫', title: 'Secret words in chat', text: 'The valley listens. Say any of seven secret words three times anywhere in chat and it unlocks a one-time prize: cash, potions, crates and titles. One very big word opens a vault with 5,000,000 clovers, a Golden Clover and permanent Luck. Hints live in c?codes.' }, { icon: '🏆', title: 'Local & global leaderboards', text: 'Eight boards — richest, highest level, hardest workers, luckiest gamblers, top traders, master anglers, explorers and best companions — each with a global board and a local server board. The dashboard shows them with clickable tabs.' }, { icon: '🐾', title: 'Companions, lottery & polls', text: 'Adopt a cat, dog, fox or pocket dragon that grows, gives passive Luck and finds treasures. Buy lottery tickets for the 6-hour draw that one ticket holder wins. Settle any argument with button polls and Would You Rather.' }, { icon: '🛡️', title: 'Smart moderation', text: 'Kick, ban, timeouts, warnings with records, purge, slowmode, lock, roles, welcome banners and AutoMod for invites, links, spam, caps and mention storms — all with an audit log channel.' },
  ];

  const featureCards = features
    .map((f) => `<div class="card feature"><div class="feature-icon">${f.icon}</div><h3>${f.title}</h3><p>${f.text}</p></div>`)
    .join('');

  const commandGroups: { label: string; cmds: string[] }[] = [
    { label: 'Economy', cmds: ['daily', 'balance', 'work', 'jobs', 'apply', 'bank', 'deposit', 'pay', 'shop', 'buy', 'use', 'inventory', 'loan', 'credit', 'leaderboard'] },
    { label: 'Business', cmds: ['biz create', 'biz collect', 'biz upgrade', 'biz branch', 'biz hire', 'biz hireuser', 'biz staff', 'biz industries'] },
    { label: 'Market', cmds: ['market', 'stock BYTC', 'invest buy', 'invest sell', 'portfolio', 'news'] },
    { label: 'Games & Events', cmds: ['slots', 'blackjack', 'highlow', 'roulette', 'trivia', 'fish', 'quest', 'events', 'auction', 'bid', 'grab'] },
    { label: 'Fun & Community', cmds: ['pet', 'pet adopt', 'pet feed', 'pet play', 'lottery', 'lottery buy', 'poll', 'wyr', 'fortune', 'codes', 'about', 'uptime'] },
    { label: 'Moderation', cmds: ['kick', 'ban', 'timeout', 'warn', 'warnings', 'purge', 'slowmode', 'lock', 'automod', 'welcome', 'setlogs', 'setevents'] },
  ];
  const cmdHtml = commandGroups
    .map((g) => `<div class="cmd-group"><h4>${g.label}</h4><div class="cmd-pills">${g.cmds.map((c) => `<code class="cmd-pill">c?${esc(c)}</code>`).join('')}</div></div>`)
    .join('');

  const body = `
<header class="hero container">
  <div class="hero-copy">
    <span class="pill"><span class="dot"></span> Economy • Business • Markets • Story</span>
    <h1>Build an empire in <span class="grad">Clover Valley</span>.</h1>
    <p class="lead">A powerful Discord economy bot with real jobs and shift timers, 15 industries to build, a living stock market, potions and stats, live auctions you can grab, and genuinely fun games — with a dashboard that runs right alongside the bot.</p>
    <div class="cta">
      <a class="btn btn-primary btn-lg" href="/invite" target="_blank" rel="noopener">🍀 Add Clover to Discord</a>
      <a class="btn btn-ghost btn-lg" href="/dashboard">Open the dashboard →</a>
    </div>
    <div class="hero-points">
      <span>⚡ Prefix <code>c?</code> + full slash commands</span>
      <span>⏱️ Real-time shifts</span>
      <span>🏆 Daily streaks</span>
    </div>
  </div>
  <div class="hero-art">
    <div class="ticker-card">
      <div class="ticker-head"><div><strong>Clover Exchange</strong><div class="muted small">Live market snapshots</div></div><span class="live"><span class="dot"></span> LIVE</span></div>
      ${moverRows || '<p class="muted" style="padding:16px">The market opens when the bot starts.</p>'}
      <div class="ticker-foot">Every price updates every 10 minutes and reacts to news.</div>
    </div>
    <div class="float-card float-a"><span class="float-emoji">🃏</span><div><strong>Blackjack</strong><div class="small muted">Hit • Stand • Double</div></div></div>
    <div class="float-card float-b"><span class="float-emoji">🔨</span><div><strong>Gold Mine Auction</strong><div class="small muted">Bid before the clock ends</div></div></div>
    <div class="float-card float-c"><span class="float-emoji">🧪</span><div><strong>Lucky Clover Brew</strong><div class="small muted">+15 Luck for 30 minutes</div></div></div>
  </div>
</header>

<section class="stats-band">
  <div class="container stats-grid">
    <div class="stat"><div class="stat-num">${nfmt(d.playerCount)}</div><div class="stat-label">Players in the valley</div></div>
    <div class="stat"><div class="stat-num">${nfmt(d.companyCount)}</div><div class="stat-label">Companies founded</div></div>
    <div class="stat"><div class="stat-num">${nfmt(d.tradeCount)}</div><div class="stat-label">Market trades</div></div>
    <div class="stat"><div class="stat-num">${nfmt(d.commandCount)}</div><div class="stat-label">Commands and counting</div></div>
  </div>
</section>

<section id="features" class="section container">
  <div class="section-head">
    <span class="eyebrow">Everything in one bot</span>
    <h2>More than an economy bot. A whole valley to play in.</h2>
    <p>Every system connects: your job pays for your first business, your business funds your portfolio, your potions change your odds, and live events can make or break your day.</p>
  </div>
  <div class="grid-4">${featureCards}</div>
</section>

<section id="market" class="section container">
  <div class="section-head">
    <span class="eyebrow">The Clover Exchange</span>
    <h2>A market that moves while you play.</h2>
    <p>Prices tick every 10 minutes, jump on breaking news and react to world events like gold rushes and sector booms.</p>
  </div>
  <div class="grid-2 market-grid">
    <div class="panel">
      <div class="panel-head"><h3>Market board</h3><a href="/dashboard" class="muted small">Open in dashboard →</a></div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Asset</th><th>Sector</th><th class="num">Price</th><th class="num">Move</th></tr></thead>
        <tbody>${stockRows || '<tr><td colspan="4" class="muted">No market data yet.</td></tr>'}</tbody>
      </table></div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h3>📰 Latest headlines</h3></div>
        <div class="news-list">${newsItems}</div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>🏆 Richest players</h3></div>
        <div class="lb-list">${leaderRows || '<p class="muted" style="padding:8px 0">No players yet. Be the first!</p>'}</div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>🌍 Live in the valley</h3></div>
        <div class="news-list">${
          d.eventsLive.length
            ? d.eventsLive.slice(0, 3).map((e) => `<div class="news-row"><span>📣</span><div><strong>${esc(e.title)}</strong><div class="muted small">${esc(e.desc.slice(0, 110))}</div></div></div>`).join('')
            : '<p class="muted">Quiet right now. Auctions and drops appear every few minutes.</p>'
        }</div>
      </div>
    </div>
  </div>
</section>

<section id="commands" class="section container">
  <div class="section-head">
    <span class="eyebrow">${d.commandCount}+ commands, prefix and slash</span>
    <h2>Type it your way.</h2>
    <p>The default prefix is <code>c?</code> and every server can change it. Every command also works as a slash command with options and buttons.</p>
  </div>
  <div class="panel">
    <div class="cmd-groups">${cmdHtml}</div>
    <p class="muted small" style="margin-top:18px">And many more: profile cards, achievements, titles, loans, credit reports, market forecasts, robbing, high-low, 8ball, roasts, server info and a full moderation suite.</p>
  </div>
</section>

<section id="how" class="section container">
  <div class="section-head">
    <span class="eyebrow">How it works</span>
    <h2>Take a job. Build a company. Own the valley.</h2>
  </div>
  <div class="grid-3 steps">
    <div class="card step"><div class="step-num">1</div><h3>Start working</h3><p>Claim your <code>c?daily</code>, pick a job with <code>c?jobs</code> and <code>c?apply</code>, then clock in with <code>c?work</code>. Wait for your shift to end and collect your pay, XP and maybe a lucky drop.</p></div>
    <div class="card step"><div class="step-num">2</div><h3>Grow your money</h3><p>Bank your savings for interest, invest in stocks with <code>c?invest</code>, brew potions in the <code>c?shop</code>, and take on <code>c?quest</code> adventures for big rewards.</p></div>
    <div class="card step"><div class="step-num">3</div><h3>Build your empire</h3><p>Found a company with <code>c?biz create</code>, collect its profit, upgrade it, hire staff and players, win auctions and climb the <code>c?leaderboard</code>.</p></div>
  </div>
</section>

<section class="cta-band">
  <div class="container cta-inner">
    <div>
      <h2>Ready to claim your clover?</h2>
      <p>Invite Clover to your server, set an event channel with <code>c?setevents #events</code>, and let the valley come alive.</p>
    </div>
    <div class="cta">
      <a class="btn btn-primary btn-lg" href="/invite" target="_blank" rel="noopener">Add to Discord</a>
      <a class="btn btn-ghost btn-lg" href="/dashboard">Dashboard</a>
    </div>
  </div>
</section>`;
  return layout({ title: 'Clover — Economy, Business, Market & Story Discord Bot', desc: 'Clover is a deep Discord economy bot: jobs with real shifts, 15 industries, a live stock market, potions, auctions, games, moderation and a full dashboard.', body, user, script: '' });
}

// ---------------- dashboard ----------------

function barHtml(value: number, max: number): string {
  const pct = Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));
  return `<div class="bar"><span style="width:${pct.toFixed(1)}%"></span></div>`;
}

function timeLeft(endsAt: number, now: number): string {
  return fmtDur(Math.max(0, endsAt - now));
}

export function dashboardPage(d: DashboardData): string {
  const p = d.profile;
  const av = avatarUrl(d.user.id, d.user.avatar);
  const inv = p.company;
  const checklistDone = d.checklist.filter((c) => c.done).length;

  const holdingsRows = d.holdings
    .map(
      (h) => `<tr>
        <td><span class="sym">${esc(h.symbol)}</span> <span class="muted small">${esc(h.name)}</span></td>
        <td class="num">${h.shares.toLocaleString('en-US', { maximumFractionDigits: 4 })}</td>
        <td class="num">${priceFmt(h.avg)}</td>
        <td class="num">${priceFmt(h.price)}</td>
        <td class="num">${nfmt(h.value)} 🍀</td>
        <td class="num"><span class="chg ${h.pnl >= 0 ? 'up' : 'down'}">${h.pnl >= 0 ? '+' : '-'}${nfmt(Math.abs(h.pnl))} (${h.pnlPct >= 0 ? '+' : ''}${h.pnlPct.toFixed(1)}%)</span></td>
      </tr>`,
    )
    .join('');

  const marketRows = d.market.stocks
    .map(
      (s) => `<tr>
        <td><span class="sym">${esc(s.symbol)}</span> <span class="muted small">${esc(s.name)}</span></td>
        <td class="num">${priceFmt(s.price)}</td>
        <td class="num">${changeBadge(s.change)}</td>
      </tr>`,
    )
    .join('');

  const meta = d.leaderboardMeta;
  const lbRows = d.leaderboard
    .map((r, i) => `<div class="lb-row${r.userId === d.user.id ? ' me' : ''}"><span class="lb-rank">${['🥇', '🥈', '🥉'][i] ?? `#${i + 1}`}</span><span class="lb-name">${esc(r.name)}<span class="muted small lb-sub">${esc(r.sub)}</span></span><span class="lb-val">${esc(r.valueLabel)}</span></div>`)
    .join('');
  const lbCatTabs = meta.categories
    .map((c) => `<a class="lb-tab${c.id === meta.categoryId ? ' active' : ''}" href="/dashboard?lb=${c.id}&scope=${meta.scope}">${c.icon} ${esc(c.label)}</a>`)
    .join('');
  const lbScopeTabs = [
    `<a class="lb-tab${meta.scope === 'global' ? ' active' : ''}" href="/dashboard?lb=${meta.categoryId}&scope=global">🌍 Global</a>`,
    meta.serverAvailable ? `<a class="lb-tab${meta.scope === 'server' ? ' active' : ''}" href="/dashboard?lb=${meta.categoryId}&scope=server">🏠 This server</a>` : '',
  ].join('');
  const lbYourRank = meta.yourRank ? `Your rank: <strong>#${meta.yourRank}</strong> of ${nfmt(meta.totalPlayers)}` : 'Not ranked on this board yet.';

  const eventItems = [
    ...(d.market.drop ? [`<div class="event-row"><span>🎁</span><div><strong>Treasure Drop</strong><div class="muted small">${esc(d.market.drop.desc.slice(0, 120))}</div><div class="small">Ends in ${timeLeft(d.market.drop.endsAt, d.now)} — run <code>grab</code></div></div></div>`] : []),
    ...d.market.auctions.map((a) => `<div class="event-row"><span>🔨</span><div><strong>Auction: ${esc(a.title)}</strong><div class="muted small">${esc(a.desc.slice(0, 110))}</div><div class="small">Current bid <strong>${nfmt(a.bid)} 🍀</strong>${a.bidder ? ` by ${esc(a.bidder)}` : ' • no bids yet'} • ends in ${timeLeft(a.endsAt, d.now)}</div></div></div>`),
    ...d.market.events.filter((e) => e.type !== 'auction').slice(0, 5).map((e) => `<div class="event-row"><span>${e.type === 'festival' ? '🎉' : e.type === 'flash_sale' ? '🛍️' : e.type === 'drop' ? '🎁' : e.type === 'market' ? '📰' : '📣'}</span><div><strong>${esc(e.title)}</strong><div class="muted small">${esc(e.desc.slice(0, 130))}</div><div class="small">Ends in ${timeLeft(e.endsAt, d.now)}</div></div></div>`),
  ].join('');

  const txRows = d.transactions.length
    ? d.transactions
        .map((t) => `<div class="tx-row"><span class="tx-type">${esc(t.type.replaceAll('_', ' '))}</span><span class="tx-note muted small">${esc(t.note)}</span><span class="tx-amt ${t.amount >= 0 ? 'up' : 'down'}">${t.amount >= 0 ? '+' : ''}${nfmt(t.amount)} 🍀</span></div>`)
        .join('')
    : '<p class="muted">No transactions yet. Start with your <code>daily</code> reward!</p>';

  const effects = d.effects.length
    ? d.effects.map((f) => `<div class="effect"><span>${f.icon}</span><div><strong>${esc(f.name)}</strong><div class="small muted">${esc(f.desc)} • ends in ${timeLeft(f.expiresAt, d.now)}</div></div></div>`).join('')
    : '<p class="muted">No active potions. Visit the shop in Discord to brew some.</p>';

  const items = d.items.length
    ? `<div class="items">${d.items.map((i) => `<span class="item-pill r-${esc(i.rarity)}">${i.icon} ${esc(i.name)} <b>x${i.qty}</b></span>`).join('')}</div>`
    : '<p class="muted">Empty bag.</p>';

  const ach = d.achievements.length
    ? `<div class="items">${d.achievements.map((a) => `<span class="item-pill" title="${esc(a.desc)}">${a.icon} ${esc(a.name)}</span>`).join('')}</div>`
    : '<p class="muted">No achievements yet. Your first shift, trade or gamble unlocks one.</p>';

  const checklist = d.checklist
    .map((c) => `<div class="check-row ${c.done ? 'done' : ''}"><span class="check-box">${c.done ? '✅' : '⬜'}</span><span>${esc(c.label)}</span><code class="mini-cmd">c?${esc(c.cmd)}</code></div>`)
    .join('');

  const news = d.market.news.length
    ? d.market.news.map((n) => `<div class="news-row"><span>${n.impact >= 0 ? '📈' : '📉'}</span><div><strong>${esc(n.headline)}</strong><div class="muted small">${esc(n.sector === 'ALL' ? 'Whole market' : n.sector)} • ${(n.impact * 100).toFixed(1)}%</div></div></div>`).join('')
    : '<p class="muted">No news yet.</p>';

  const modTags = [
    d.market.mods.pay ? `💼 Work pay +${Math.round(d.market.mods.pay * 100)}%` : '',
    d.market.mods.luck ? `🍀 Luck +${d.market.mods.luck}` : '',
    d.market.mods.xp ? `⭐ XP +${Math.round(d.market.mods.xp * 100)}%` : '',
    d.market.mods.biz ? `🏢 Business +${Math.round(d.market.mods.biz * 100)}%` : '',
    d.market.mods.sale ? `🛍️ Store -${Math.round(d.market.mods.sale * 100)}%` : '',
  ].filter(Boolean);

  const body = `
<main class="container dashboard">
  <div class="dash-head">
    <div>
      <span class="eyebrow">Dashboard</span>
      <h1>Welcome back, <span class="grad">${esc(d.user.username)}</span>.</h1>
      <p class="muted">Live snapshot of your Clover life. Everything updates as you play in Discord.</p>
    </div>
    <div class="dash-head-right">
      <span class="status-pill ${d.botOnline ? 'online' : 'offline'}"><span class="dot"></span>${d.botOnline ? 'Bot online' : 'Bot offline'}</span>
      <a class="btn btn-primary" href="/invite" target="_blank" rel="noopener">Invite Clover</a>
    </div>
  </div>
  ${modTags.length ? `<div class="banner-strip">🌍 <strong>Live world effects:</strong> ${modTags.map((m) => `<span class="pill small-pill">${esc(m)}</span>`).join(' ')}</div>` : ''}

  <section class="grid-3 dash-top">
    <div class="panel profile-panel">
      <div class="profile-head">
        <img class="avatar" src="${av}" alt="${esc(d.user.username)}'s avatar">
        <div>
          <h2>${esc(d.user.username)}</h2>
          <div class="muted small">${p.title ? `${esc(p.title)} • ` : ''}Level ${p.level} • 🔥 ${p.streak} day streak</div>
        </div>
      </div>
      <div class="xp-line"><span class="muted small">XP</span>${barHtml(p.xp, p.xpNeeded)}<span class="small">${nfmt(p.xp)} / ${nfmt(p.xpNeeded)}</span></div>
      <div class="xp-line"><span class="muted small">Energy</span>${barHtml(p.energy, p.maxEnergy)}<span class="small">${p.energy} / ${p.maxEnergy}</span></div>
      <div class="money-grid">
        <div class="money-box"><div class="muted small">👛 Wallet</div><div class="money-val">${nfmt(p.wallet)} 🍀</div></div>
        <div class="money-box"><div class="muted small">🏦 Bank</div><div class="money-val">${nfmt(p.bank)} 🍀</div><div class="small muted">cap ${nfmt(p.bankCap)}</div></div>
        <div class="money-box gold"><div class="muted small">👑 Net worth</div><div class="money-val">${nfmt(p.netWorth)} 🍀</div></div>
      </div>
      <div class="mini-meta">
        <span>💳 Credit <strong>${p.credit}</strong></span>
        <span>🎯 <strong>${p.attrPoints}</strong> unspent points</span>
        <span>💼 ${p.job ? `${p.job.icon} ${esc(p.job.name)} <span class="muted">at ${esc(p.job.company)}</span>` : p.employeeAt ? `Works at ${esc(p.employeeAt)}` : 'Unemployed'}</span>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>🧬 Attributes</h3></div>
      <div class="attr"><div class="attr-top"><span>🍀 Luck</span><strong>${p.luck}</strong></div>${barHtml(p.luck, 100)}</div>
      <div class="attr"><div class="attr-top"><span>🗣️ Charisma</span><strong>${p.charisma}</strong></div>${barHtml(p.charisma, 100)}</div>
      <div class="attr"><div class="attr-top"><span>🧠 Intellect</span><strong>${p.intellect}</strong></div>${barHtml(p.intellect, 100)}</div>
      <div class="attr"><div class="attr-top"><span>⚡ Stamina</span><strong>${p.stamina}</strong></div>${barHtml(p.stamina, 100)}</div>
      <div class="panel-head" style="margin-top:20px"><h3>✨ Active effects</h3></div>
      <div class="effects">${effects}</div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>✅ Getting started</h3><span class="muted small">${checklistDone}/${d.checklist.length}</span></div>
      <div class="checklist">${checklist}</div>
    </div>
  </section>

  <section class="grid-2">
    <div class="panel">
      <div class="panel-head"><h3>🏢 Your business</h3></div>
      ${inv
        ? `<div class="biz-head"><div class="biz-icon">${inv.icon}</div><div><h2>${esc(inv.name)}</h2><div class="muted small">${esc(inv.industry)} • Level ${inv.level} • ${inv.branches} branch${inv.branches > 1 ? 'es' : ''} • ${inv.staff} hired + ${inv.employees} player${inv.employees === 1 ? '' : 's'}</div></div></div>
           <div class="money-grid three">
             <div class="money-box"><div class="muted small">💵 Net profit</div><div class="money-val">${nfmt(inv.netPerHour)} 🍀/h</div></div>
             <div class="money-box"><div class="muted small">💰 Ready to collect</div><div class="money-val">${nfmt(inv.pending)} 🍀</div></div>
             <div class="money-box"><div class="muted small">🏢 Value</div><div class="money-val">${nfmt(inv.value)} 🍀</div></div>
           </div>
           <div class="xp-line" style="margin-top:14px"><span class="muted small">Reputation</span>${barHtml(inv.reputation, 100)}<span class="small">${inv.reputation}/100</span></div>
           <p class="lesson">💡 ${esc(inv.lesson)}</p>
           <p class="muted small">Run <code>c?biz collect</code> in Discord to take your profit. Revenue keeps building for up to 12 hours.</p>`
        : `<div class="empty-state"><div class="empty-icon">🏗️</div><h3>You do not own a company yet</h3><p class="muted">Found a street food truck for 3,500 🍀 and grow it into an aerospace corporation. 15 industries are waiting.</p><p><code>c?biz industries</code> to browse • <code>c?biz create food_truck "Clover Bites"</code> to start.</p></div>`}
    </div>

    <div class="panel">
      <div class="panel-head"><h3>📈 Portfolio</h3><span class="muted small">Value ${nfmt(d.holdingsValue)} 🍀</span></div>
      ${d.holdings.length
        ? `<div class="table-wrap"><table class="table"><thead><tr><th>Asset</th><th class="num">Shares</th><th class="num">Avg</th><th class="num">Price</th><th class="num">Value</th><th class="num">P&amp;L</th></tr></thead><tbody>${holdingsRows}</tbody></table></div>`
        : '<div class="empty-state"><div class="empty-icon">📊</div><h3>No investments yet</h3><p class="muted">Buy stocks, gold, oil, lithium or crypto with fractional shares. Try <code>c?market</code> then <code>c?invest buy BYTC 2</code>.</p></div>'}
    </div>
  </section>

  <section class="grid-2">
    <div class="panel">
      <div class="panel-head"><h3>📊 Clover Exchange</h3><span class="muted small">${d.market.stocks.length} assets</span></div>
      <div class="table-wrap scroll"><table class="table"><thead><tr><th>Asset</th><th class="num">Price</th><th class="num">Move</th></tr></thead><tbody>${marketRows}</tbody></table></div>
      <div class="panel-head" style="margin-top:18px"><h3>📰 News</h3></div>
      <div class="news-list">${news}</div>
    </div>

    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h3>🌍 Live events &amp; auctions</h3></div>
        <div class="events">${eventItems || '<p class="muted">It is quiet in the valley right now. Events start every few minutes — watch <code>c?events</code>.</p>'}</div>
      </div>
      <div class="panel" id="leaderboard">
        <div class="panel-head"><h3>🏆 Leaderboard</h3><span class="muted small">${lbYourRank}</span></div>
        <div class="lb-scope">${lbScopeTabs}</div>
        <div class="lb-tabs">${lbCatTabs}</div>
        <div class="lb-list">${lbRows || '<p class="muted">No players on this board yet. Play a few rounds and check again.</p>'}</div>
      </div>
    </div>
  </section>

  <section class="grid-2">
    <div class="panel">
      <div class="panel-head"><h3>🧾 Recent activity</h3></div>
      <div class="tx-list">${txRows}</div>
    </div>
    <div class="panel">
      <div class="panel-head"><h3>🎒 Inventory &amp; 🏅 Achievements</h3></div>
      ${items}
      <div class="panel-head" style="margin-top:16px"><h3>Achievements</h3></div>
      ${ach}
    </div>
  </section>

  <p class="dash-foot muted small">Tip: keep Clover online 24/7 on a paid Render instance with a persistent disk so the market, auctions and your company revenue keep running.</p>
</main>`;
  return layout({ title: `Dashboard — ${d.user.username} • Clover`, desc: 'Your Clover economy dashboard: wallet, business, portfolio, market and live events.', body, user: { id: d.user.id, username: d.user.username } });
}
