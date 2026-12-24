import { JOBS } from '../data/jobs.js';
import { INDUSTRIES } from '../data/industries.js';
import { STOCK_SEED } from '../data/stocks.js';
import { ITEMS } from '../data/items.js';
import { FURNITURE, OFFICE_THEMES, OFFICE_TIERS } from '../data/offices.js';
import { COLLECTIBLES } from '../data/collectibles.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { PET_SPECIES } from '../data/pets.js';
import { SECRET_CODES } from '../data/secrets.js';
import { BOT_STATUSES } from '../lib/narrator.js';
import { allCommands } from '../lib/registry.js';
import { allQuotes } from '../systems/collectValue.js';

export interface SiteData {
  version: string;
  commandCount: number;
  inviteUrl: string;
  publicUrl: string;
  githubUrl: string;
  stats: { players: number; companies: number; trades: number };
}

const GITHUB_URL = 'https://github.com/zekethecutie/Clover';

function esc(text: string): string {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** Pixel icon rendered as a CSS mask so it takes the colour of its container. */
function icon(alias: string, cls = ''): string {
  return `<span class="px ${cls}" style="--px:url(/static/icons/${alias}.svg)" aria-hidden="true"></span>`;
}

function fmt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

// ---------------------------------------------------------------- content from the real game data

const JOB_TRACKS = (() => {
  const map = new Map<string, number>();
  for (const j of JOBS) {
    const t = j.track ?? 'Valley classics';
    map.set(t, (map.get(t) ?? 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
})();

const BOOK_META: Record<string, { alias: string; blurb: string }> = {
  Economy: { alias: 'coin', blurb: 'Clovers, rewards, the bank, store, collectibles, trading and your profile.' },
  Work: { alias: 'work', blurb: 'Real shift timers, grades, tips, promotions and career tracks.' },
  Business: { alias: 'business', blurb: 'Companies, offices, furniture, staff and marketing.' },
  Market: { alias: 'market', blurb: 'Stocks, commodities, tokens, news and forecasts.' },
  Gambling: { alias: 'crown', blurb: 'Slots, cards, roulette, dice and the lottery.' },
  Games: { alias: 'play', blurb: 'Trivia, fishing at Clover Lake and branching quests.' },
  Events: { alias: 'gift', blurb: 'Live auctions, drops, festivals and flash sales.' },
  Fun: { alias: 'heart', blurb: 'Cats, pets, marriage, family, polls, fortunes and secret words.' },
  Utility: { alias: 'bot', blurb: 'Onboarding, help, server settings and the website link.' },
  Moderation: { alias: 'shield', blurb: 'Mod tools, AutoMod, welcome banners and logs.' },
};
const BOOK_ORDER = ['Economy', 'Work', 'Business', 'Market', 'Gambling', 'Games', 'Events', 'Fun', 'Utility', 'Moderation'];

function buildCommandBook(): string {
  const groups = new Map<string, { name: string; subs: string[] }[]>();
  for (const cmd of allCommands()) {
    if (cmd.hidden) continue;
    const arr = groups.get(cmd.category) ?? [];
    arr.push({ name: cmd.name, subs: cmd.slash?.subcommands?.map((s) => s.name) ?? [] });
    groups.set(cmd.category, arr);
  }
  return BOOK_ORDER.map((cat) => {
    const cmds = groups.get(cat);
    if (!cmds?.length) return '';
    const meta = BOOK_META[cat] ?? { alias: 'leaf', blurb: '' };
    const rows = cmds.map((c) => {
      if (c.subs.length >= 3) {
        return `<div class="cmd-row cmd-row--many"><code>${esc(c.name)}</code><span>${c.subs.map((s) => `<code>${esc(s)}</code>`).join(' ')}</span></div>`;
      }
      return `<div class="cmd-row"><code>${esc(c.name)}</code>${c.subs.length ? `<span>${c.subs.map((s) => `<code>${esc(s)}</code>`).join(' ')}</span>` : ''}</div>`;
    });
    return `
      <article class="book-card">
        <header class="book-head">
          <span class="chip">${icon(meta.alias)}</span>
          <div><h3>${esc(cat)}</h3><p>${esc(meta.blurb)}</p></div>
        </header>
        <div class="cmd-grid">${rows.join('')}</div>
      </article>`;
  }).join('');
}

// ---------------------------------------------------------------- field guide page

export function sitePage(d: SiteData): string {
  const year = new Date().getFullYear();
  const statuses = BOT_STATUSES.map((s) => `${s.type} ${s.name}`);
  const cafeNet = INDUSTRIES[1]?.revenuePerHour ?? 560;
  const quotes = allQuotes().sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
  const liveStrip =
    d.stats.players > 0
      ? `<p class="live-strip"><span class="dot"></span>Live in the valley: <strong>${fmt(d.stats.players)}</strong> player${d.stats.players === 1 ? '' : 's'} · <strong>${fmt(d.stats.companies)}</strong> compan${d.stats.companies === 1 ? 'y' : 'ies'} · <strong>${fmt(d.stats.trades)}</strong> market trades</p>`
      : '';

  const body = `
<a class="skip" href="#main">Skip to content</a>

<header class="topbar">
  <div class="wrap topbar-in">
    <a class="brand" href="/" aria-label="Clover home">
      <img src="/static/icons/clover-mark.svg" alt="" width="26" height="26">
      <span class="brand-name">Clover</span>
      <span class="brand-tag">World</span>
    </a>
    <nav class="nav" aria-label="Sections">
      <a href="#world">World</a>
      <a href="#clover">Clover</a>
      <a href="#work">Work</a>
      <a href="#market">Market</a>
      <a href="#play">Play</a>
      <a href="#commands">Commands</a>
    </nav>
    <div class="nav-cta">
      <a class="btn btn-sm btn-ghost" href="/world">Enter World</a>
      <a class="btn btn-sm" href="${esc(d.inviteUrl)}" target="_blank" rel="noopener">Add to Discord</a>
    </div>
  </div>
</header>

<main id="main">
  <section class="hero wrap" id="top">
    <div class="hero-copy">
      <p class="eyebrow"><span class="rec-dot"></span> Clover World · Discord economy bot</p>
      <h1>A tiny town, a white cat, and an economy that <em>keeps ticking.</em></h1>
      <p class="lead">Clover is a world that lives inside Discord. Earn <strong>Clovers</strong> at real jobs. Build a company and an office. Collect real things whose prices rise and fall. Marry someone. Adopt a cat (or a person). Then come home to a low-poly room you designed yourself.</p>
      <div class="cta-row">
        <a class="btn btn-lg" href="${esc(d.inviteUrl)}" target="_blank" rel="noopener">${icon('leaf')} Add Clover to Discord</a>
        <a class="btn btn-lg btn-ghost" href="/world">${icon('play')} Enter Clover World</a>
      </div>
      <dl class="facts">
        <div><dt>Commands</dt><dd>${d.commandCount}<small>c? prefix + slash</small></dd></div>
        <div><dt>Jobs</dt><dd>${JOBS.length}<small>${JOB_TRACKS.length} career tracks</small></dd></div>
        <div><dt>Industries</dt><dd>${INDUSTRIES.length}<small>from food truck to AI lab</small></dd></div>
        <div><dt>Collectibles</dt><dd>${COLLECTIBLES.length}<small>with live values</small></dd></div>
      </dl>
      ${liveStrip}
    </div>
    <div class="hero-art">
      <figure class="cam">
        <div class="cam-frame">
          <img src="/static/art/hero-cat.png" alt="A happy low-poly white cat with twin tails, aero headphones and bubble wings" width="820" height="820">
          <span class="cam-corner tl"></span><span class="cam-corner tr"></span><span class="cam-corner bl"></span><span class="cam-corner br"></span>
        </div>
        <figcaption class="cam-cap">
          <span class="mono-label">Live from Clover Valley</span>
          <span id="statusLine">${esc(statuses[0] ?? 'Watching the clover counter tick over')}</span>
        </figcaption>
      </figure>
      <span class="sticker sticker-a">LOW-POLY<br><b>CAT</b></span>
      <span class="sticker sticker-b">Y2K<br><b>VIBES</b></span>
    </div>
  </section>

  <div class="ticker" aria-hidden="true">
    <div class="ticker-track">
      ${[0, 1].map(() => `<span>DAILY PAYDAY</span><span>WEEKLY</span><span>MONTHLY</span><span>${JOBS.length} JOBS</span><span>${INDUSTRIES.length} INDUSTRIES</span><span>${COLLECTIBLES.length} COLLECTIBLES</span><span>LIVE AUCTIONS</span><span>MARRIAGE &amp; FAMILY</span><span>OFFICE DESIGNER</span><span>${SECRET_CODES.length} SECRET WORDS</span><span>LOW-POLY CAT</span><span>CUTE BUT REAL</span>`).join('')}
    </div>
  </div>

  <section class="band" id="start">
    <div class="wrap">
      <header class="sec-head">
        <p class="chapter">01 · Start here</p>
        <h2>Ten seconds in, you already have a cat and some cash.</h2>
        <p>No forms, no setup wizard. Add Clover, type <code>c?start</code>, and the valley walks you through six short cards.</p>
      </header>
      <div class="start-grid">
        <article class="win">
          <div class="win-bar"><span class="win-dots"><i></i><i></i><i></i></span><span>step 1 — invite</span></div>
          <div class="win-body">
            <span class="win-num">01</span>
            <h3>Add Clover to your server</h3>
            <p>One click. Clover asks for the permissions it needs for commands, welcome messages and AutoMod. That is all.</p>
          </div>
        </article>
        <article class="win win-mint">
          <div class="win-bar"><span class="win-dots"><i></i><i></i><i></i></span><span>step 2 — c?start</span></div>
          <div class="win-body">
            <span class="win-num">02</span>
            <h3>Take the tour, claim your kit</h3>
            <p>Run <code>start</code> in Discord. You get <strong>600 🍀</strong>, a coffee, a Luck potion, a Clover Crate and a black tee for your cat. The tour explains money, work, business, the world and your family tree.</p>
          </div>
        </article>
        <article class="win win-warm">
          <div class="win-bar"><span class="win-dots"><i></i><i></i><i></i></span><span>step 3 — first day</span></div>
          <div class="win-body">
            <span class="win-num">03</span>
            <h3>Get paid, get cute</h3>
            <p><code>daily</code> keeps a streak. <code>jobs</code> and <code>work</code> pay wages. <code>equip fit_black</code> then <code>look</code> renders your cat. <code>collect</code> shows what things are worth today.</p>
          </div>
        </article>
      </div>
    </div>
  </section>

  <section class="band band-mint" id="clover">
    <div class="wrap split">
      <div class="split-head">
        <p class="chapter">02 · The Clover</p>
        <h2>One currency. Three free clocks. A bank that pays you.</h2>
        <p>The Clover (🍀) is the only money in the valley. You earn it, save it, spend it, invest it and sometimes drop it on the pavement. Every number in Clover is in Clovers.</p>
        <div class="bills" aria-label="Clover banknotes">
          <div class="bill bill-1"><span class="bill-num">1</span><span class="bill-sym">🍀</span><span class="bill-word">CLOVER</span></div>
          <div class="bill bill-25"><span class="bill-num">25</span><span class="bill-sym">🍀</span><span class="bill-word">CLOVER</span></div>
          <div class="bill bill-100"><span class="bill-num">100</span><span class="bill-sym">🍀</span><span class="bill-word">CLOVER</span></div>
          <div class="bill bill-1000"><span class="bill-num">1K</span><span class="bill-sym">🍀</span><span class="bill-word">CLOVER</span></div>
        </div>
      </div>
      <div class="split-body">
        <div class="ledger">
          <div class="ledger-row"><span><code>daily</code> · every 20 hours</span><b>hundreds + streak</b></div>
          <div class="ledger-row"><span><code>weekly</code> · every 7 days</span><b>thousands + crate</b></div>
          <div class="ledger-row"><span><code>monthly</code> · every 30 days</span><b>big envelope</b></div>
          <div class="ledger-row"><span><code>bank</code> interest</span><b>1% every 6 hours</b></div>
          <div class="ledger-row"><span>Pickpocket risk</span><b>wallet only</b></div>
          <div class="ledger-row ledger-total"><span>Where it goes</span><b>jobs · shops · market · auctions</b></div>
        </div>
        <ul class="ticks">
          <li><strong>Streaks matter.</strong> Each reward keeps its own streak. Day 7 of <code>daily</code> brings a Clover Crate. <code>weekly</code> every 4 weeks adds a Mystery Box. <code>monthly</code> every 3 months adds a Golden Clover.</li>
          <li><strong>The bank is safe money.</strong> Deposit with <code>deposit</code> to earn 1% every 6 hours and keep pickpockets out. <code>loan</code> lends at 12% if you can repay.</li>
          <li><strong>Send and trade.</strong> <code>pay @user 500</code> sends Clovers. <code>trade @user give 5000 want digicam</code> swaps cash, items or collectibles with another player — accepted with one button.</li>
        </ul>
      </div>
    </div>
  </section>

  <section class="band" id="world">
    <div class="wrap">
      <header class="sec-head">
        <p class="chapter">03 · Clover World</p>
        <h2>A white cat, a room to fill, people to love.</h2>
        <p>The soft side of the valley. A low-poly cat you can dress, an office you can design and upgrade, and a family tree that grows with every ring. All of it works in Discord — and in a playable 3D world on this website.</p>
      </header>
      <div class="world-grid">
        <article class="polaroid tilt-l">
          <img src="/static/art/cat-bamboo.png" alt="Low-poly cream cat in an indigo festival happi coat and bamboo hat" width="820" height="820">
          <div class="polaroid-cap">
            <h3>Dress your cat</h3>
            <p>${Object.values(ITEMS).filter((i) => i.type === 'cosmetic' && i.slot !== 'office').length} wearables across eight slots: hair, hats, headphones, outfits, shoes, faces, accessories and back charms. <code>look</code> renders a digicam portrait with live buttons to change fur, mood and outfits. The website shows your cat in live 3D.</p>
          </div>
        </article>
        <article class="polaroid tilt-r">
          <img src="/static/art/office.png" alt="A low-poly studio room with a CRT desk, vinyl shelf, plant and futon" width="1040" height="760">
          <div class="polaroid-cap">
            <h3>Build your office</h3>
            <p>Start with a free Studio Nook, then climb ${OFFICE_TIERS.length} tiers: offices, a suburb house, an Aero glass villa and the Clover Hills Mansion. Each step adds company revenue, staff slots and furniture space. ${FURNITURE.length} furniture pieces, ${OFFICE_THEMES.length} themes. <code>office</code> renders the room with you inside it.</p>
          </div>
        </article>
        <article class="polaroid tilt-l world-family">
          <img class="family-img" src="/static/art/family.png" alt="A low-poly family portrait of three dressed cats in photo cards" width="1260" height="640" loading="lazy">
          <div class="polaroid-cap">
            <h3>Grow a family</h3>
            <p><code>marry @user</code> throws a tiny wedding for 5,000 🍀. At level 5 you can <code>adopt @user</code> (up to 3 children). <code>family</code> draws the tree: spouse, parents, siblings, children and grandchildren. <code>hug</code> and <code>pat</code> are free.</p>
          </div>
        </article>
      </div>
      <div class="world-cta">
        <a class="btn btn-lg" href="/world">${icon('sparkle')} Enter Clover World — playable 3D</a>
        <span>Walk the town, collect clovers for Clovers, chat with town cats, take digicam photos, enter your room, design it live and save it to your Discord account. Type <code>link</code> in Discord or log in with Discord.</span>
      </div>
    </div>
  </section>

  <section class="band band-mint" id="work">
    <div class="wrap split">
      <div class="split-head">
        <p class="chapter">04 · Work &amp; business</p>
        <h2>${JOBS.length} jobs. ${INDUSTRIES.length} industries. One real ladder.</h2>
        <p>Work pays for your time. A company pays for the system you build. An office makes that system worth more.</p>
        <dl class="count-list">
          <div><dt>Career tracks</dt><dd>${JOB_TRACKS.length}</dd></div>
          <div><dt>Workplaces</dt><dd>${new Set(JOBS.map((j) => j.company)).size}</dd></div>
          <div><dt>Industries</dt><dd>${INDUSTRIES.length}</dd></div>
          <div><dt>Office tiers</dt><dd>${OFFICE_TIERS.length}</dd></div>
        </dl>
      </div>
      <div class="split-body stack">
        <div class="track-list">
          ${JOB_TRACKS.map(([t, n]) => `<span class="pill">${esc(t)} <b>${n}</b></span>`).join('')}
        </div>
        <article class="sheet">
          <h3>${icon('work')} Shift work that respects your time</h3>
          <p>Run <code>work</code> to clock in, wait 20–220 real seconds, run it again to collect. Luck, Charisma and Stamina roll a grade from <strong>S</strong> (×1.20 pay) to <strong>C</strong> (×0.95). Charisma earns tips, and finishing shifts on time builds a reliability bonus up to +15%. Job XP buys promotions worth +22% pay each.</p>
          <p class="fine">Examples: Paper Round → Barista → Live2D Rigger → Ramen Chef → Prompt Engineer → Robotics Technician → ML Engineer → Low-Poly 3D Artist → AI Product Lead → Surgeon.</p>
        </article>
        <article class="sheet">
          <h3>${icon('business')} A business with real books</h3>
          <p>Found a company and it earns in real time for up to 12 hours. Upkeep, staff wages and incidents are settled when you collect. Upgrade to level 10, open up to 8 branches, hire NPC staff and real players, run <code>biz marketing flyer|radio|billboard</code> (+8/15/25% revenue) and read <code>biz report</code> for profit and loss.</p>
          <p class="fine">New trend industries: Vintage Tech Repair · Ramen Shop · Ghost Kitchen · Content Studio · Indie Game Studio · Community Solar Co-op · Livestream Agency · Streetwear Label · Robotics Workshop · AI Research Lab. A level-1 Coffee Shop earns about ${fmt(cafeNet)} 🍀/h before staff and marketing.</p>
        </article>
        <article class="sheet">
          <h3>${icon('store')} Offices, houses and mansions</h3>
          <p>Studio Nook → Clover Loft → Old Town Office → High Street Studio → Clover Tower Floor → Clover Suburb House → Aero Glass Villa → Clover Hills Mansion. Each tier adds company revenue (+2% to +15%), more furniture slots and extra staff slots. Design your place on the website; <code>office</code> in Discord renders a photo of it with your cat inside.</p>
        </article>
      </div>
    </div>
  </section>

  <section class="band" id="market">
    <div class="wrap">
      <header class="sec-head">
        <p class="chapter">05 · Market, collectibles &amp; auctions</p>
        <h2>Stuff you can hold. Prices that move without you.</h2>
        <p>${STOCK_SEED.length} stocks, commodities and tokens tick every 10 minutes. Separately, ${COLLECTIBLES.length} real-world-feeling collectibles have their own live value curves: some appreciate, some cool off, some swing in waves. Auctions sell them to the highest bidder every few minutes.</p>
      </header>
      <div class="collect-table" role="table" aria-label="Collectibles market">
        <div class="collect-row collect-head" role="row"><span>Item</span><span>Value</span><span>24h</span><span>Trend</span></div>
        ${quotes
          .slice(0, 8)
          .map(
            (q) =>
              `<div class="collect-row" role="row"><span>${q.def.icon} <strong>${esc(q.def.name)}</strong></span><span>${fmt(q.value)} 🍀</span><span class="${q.pct >= 0 ? 'up' : 'down'}">${q.pct >= 0 ? '▲' : '▼'} ${(Math.abs(q.pct) * 100).toFixed(1)}%</span><span>${esc(TREND_TEXT[q.def.trend])}</span></div>`,
          )
          .join('')}
      </div>
      <div class="mkt-grid">
        <article class="sheet"><h3>${icon('market')} Collect</h3><p><code>collect</code> shows your collection and the whole watchlist. <code>collect info toro_plush</code> shows the trend, a 14-day sparkline and what moves it. Buy and sell at live value with a 2% marketplace fee. Gold bullion follows the live GOLD price.</p></article>
        <article class="sheet"><h3>🔨 Auctions</h3><p>Every few minutes a new lot goes live for six minutes: a vintage digicam, an AI chip, a prototype plush, gold, a gold mine claim or a cosmetic. <code>bid &lt;amount&gt;</code> or press <strong>Quick Bid</strong>. Outbid players are refunded instantly.</p></article>
        <article class="sheet"><h3>${icon('wallet')} Trade</h3><p><code>trade @user give 5000 want digicam</code> offers a swap of Clovers, items or collectibles. The other player accepts with a button. Both sides are re-checked the moment they accept.</p></article>
      </div>
    </div>
  </section>

  <section class="band band-dark" id="play">
    <div class="wrap">
      <header class="sec-head">
        <p class="chapter">06 · Play &amp; valley life</p>
        <h2>The valley listens.</h2>
      </header>
      <div class="play-grid">
        <article class="play-card"><span class="chip chip-dark">${icon('play')}</span><h3>Table games</h3><p>Blackjack with Hit, Stand and Double. High-Low with cash-out. European roulette, slots, coinflip and dice.</p></article>
        <article class="play-card"><span class="chip chip-dark">${icon('fish')}</span><h3>Trivia &amp; fishing</h3><p>Speed-bonus trivia across 7 categories, and 9 catches at Clover Lake with a rod that tilts the odds.</p></article>
        <article class="play-card"><span class="chip chip-dark">${icon('quest')}</span><h3>Clover Quest</h3><p>Branching stories with real choices and several endings. A lost mine, midnight at McClover's, a whale in the market.</p></article>
        <article class="play-card"><span class="chip chip-dark">${icon('pet')}</span><h3>Companions</h3><p>${PET_SPECIES.length} pet species: feed, play, level up. Each one gives passive Luck and brings small finds.</p></article>
        <article class="play-card"><span class="chip chip-dark">${icon('crown')}</span><h3>Lottery &amp; polls</h3><p>Tickets grow the jackpot; every 6 hours one ticket takes 85%. Button polls and ${BOT_STATUSES.length} rotating statuses keep chat alive.</p></article>
        <article class="play-card"><span class="chip chip-dark">${icon('secret')}</span><h3>${SECRET_CODES.length} secret words</h3><p>Say one three times anywhere in chat to unlock a one-time prize. Hints and progress live in <code>codes</code>.</p></article>
        <article class="play-card"><span class="chip chip-dark">${icon('trophy')}</span><h3>Leaderboards</h3><p>Eight boards — richest, level, workers, gamblers, traders, anglers, explorers, pets — each in global and server flavours.</p></article>
        <article class="play-card"><span class="chip chip-dark">${icon('shield')}</span><h3>Moderation</h3><p>AutoMod, warnings, timeouts, purge, welcome banners, autorole and a mod log channel. A polite guest in your server.</p></article>
      </div>
    </div>
  </section>

  <section class="band band-mint" id="commands">
    <div class="wrap">
      <header class="sec-head">
        <p class="chapter">07 · The command book</p>
        <h2>${d.commandCount} commands, filed where you can find them.</h2>
        <p>Every command works with the prefix <code>c?</code> and as a slash command. In Discord, <code>c?help</code> lists everything and <code>c?help &lt;command&gt;</code> explains one.</p>
      </header>
      <div class="book">${buildCommandBook()}</div>
      <div class="note-row">
        <span>${icon('leaf')} ${d.commandCount} commands</span>
        <span>${icon('gift')} ${ACHIEVEMENTS.length} achievements with titles</span>
        <span>${icon('store')} ${Object.keys(ITEMS).length} store items, outfits and furniture</span>
        <span>${icon('users')} Clovers, stats and titles are shared across servers</span>
      </div>
    </div>
  </section>

  <section class="finale">
    <div class="wrap finale-in">
      <div>
        <p class="chapter">08 · Open the door</p>
        <h2>The valley is open.<br>Bring a spreadsheet and a small coat.</h2>
        <div class="cta-row">
          <a class="btn btn-lg" href="${esc(d.inviteUrl)}" target="_blank" rel="noopener">Add Clover to Discord →</a>
          <a class="btn btn-lg btn-ghost" href="/world">Enter Clover World</a>
        </div>
      </div>
      <aside class="colophon">
        <span class="mono-label">Under the hood</span>
        <p>One Node 24 process runs the bot, the 3D website and this guide. Data lives in SQLite with an optional Neon Postgres mirror. The cat and office art are rendered by a tiny software 3D renderer on the server and a Three.js world in your browser.</p>
        <p class="fine">Open source on <a href="${GITHUB_URL}" target="_blank" rel="noopener">GitHub</a> · v${esc(d.version)} · <a href="/api/health">health</a> · <a href="/api/public/stats">stats</a></p>
      </aside>
    </div>
  </section>
</main>

<footer class="footer">
  <div class="wrap footer-in">
    <div class="footer-brand">
      <img src="/static/icons/clover-mark.svg" alt="" width="32" height="32">
      <div>
        <p class="footer-name">Clover Valley</p>
        <p class="footer-line">Low-poly cats. Real prices. Tiny chairs.</p>
      </div>
    </div>
    <div class="footer-links">
      <a href="/world">Clover World</a>
      <a href="${esc(d.inviteUrl)}" target="_blank" rel="noopener">Add to Discord</a>
      <a href="${GITHUB_URL}" target="_blank" rel="noopener">GitHub</a>
      <a href="#top">Back to top ↑</a>
    </div>
    <p class="footer-fine">Pixel icons by Pixelarticons (MIT) · Typefaces Fraunces, DM Sans, JetBrains Mono, Silkscreen and DotGothic16 (OFL) · Three.js (MIT) · © ${year} Clover</p>
  </div>
</footer>

<script>
(function () {
  var statuses = ${JSON.stringify(statuses)};
  var el = document.getElementById('statusLine');
  if (el && statuses.length > 1) {
    var i = 0;
    setInterval(function () {
      i = (i + 1) % statuses.length;
      el.classList.add('swap');
      setTimeout(function () { el.textContent = statuses[i]; el.classList.remove('swap'); }, 220);
    }, 3200);
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function tickClock() {
    var now = new Date();
    var dEl = document.getElementById('camDate');
    var tEl = document.getElementById('camTime');
    if (dEl) dEl.textContent = pad(now.getMonth() + 1) + ' ' + pad(now.getDate()) + ' ' + now.getFullYear();
    if (tEl) tEl.textContent = pad(now.getHours()) + ':' + pad(now.getMinutes());
  }
  tickClock();
  setInterval(tickClock, 15000);
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var items = document.querySelectorAll('.sheet, .play-card, .book-card, .win, .polaroid, .collect-row');
    for (var k = 0; k < items.length; k++) items[k].classList.add('reveal');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });
    for (var j = 0; j < items.length; j++) io.observe(items[j]);
  }
})();
</script>
`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Clover World — a tiny town, a white cat, and an economy that ticks</title>
  <meta name="description" content="Clover is a Discord economy and life bot with real jobs, 25 industries, live collectibles, auctions, trading, a low-poly cat and office designer, marriage and family, and a playable 3D world.">
  <meta name="theme-color" content="#dfe7dc">
  <link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/static/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="/static/apple-touch-icon.png">
  <meta property="og:title" content="Clover World — a tiny town, a white cat, and an economy that ticks">
  <meta property="og:description" content="Real jobs, live collectibles, auctions, a low-poly cat you can dress, an office you can design, and a family tree.">
  <meta property="og:image" content="/static/art/hero-cat.png">
  <link rel="preload" href="/fonts/Fraunces-900.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/DMSans-400.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/static/site.css?v=3">
</head>
<body>
${body}
</body>
</html>`;
}

const TREND_TEXT: Record<string, string> = {
  up: '📈 Appreciating',
  down: '📉 Cooling off',
  wave: '🌊 Cyclical',
  hype: '🚀 Hype',
  steady: '➖ Steady',
};

// ---------------------------------------------------------------- Clover World page (3D)

export function worldPage(d: SiteData): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
  <title>Clover World — play, dress, decorate</title>
  <meta name="theme-color" content="#dfe7dc">
  <link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
  <link rel="preload" href="/fonts/DMSans-400.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/static/site.css?v=3">
  <link rel="stylesheet" href="/static/world.css?v=5">
</head>
<body class="world-body">
<header class="world-top">
  <a class="brand" href="/" aria-label="Back to the field guide">
    <img src="/static/icons/clover-mark.svg" alt="" width="26" height="26">
    <span class="brand-name">Clover World</span>
    <span class="brand-tag">3D</span>
  </a>
  <div class="world-top-right">
    <a class="btn btn-sm btn-ghost" href="/">Field guide</a>
    <a class="btn btn-sm" href="${esc(d.inviteUrl)}" target="_blank" rel="noopener">Add to Discord</a>
    <span class="user-chip" id="userChip"><span class="rec-dot"></span> Not linked</span>
  </div>
</header>

<main class="world-shell" id="worldShell">
  <section class="world-stage" aria-label="Clover World 3D scene">
    <canvas id="worldCanvas"></canvas>
    <div class="osd">
      <span class="osd-rec"><i></i> REC</span>
      <span class="osd-iso">SP 1600 ISO</span>
      <span class="osd-date" id="osdDate">12 21 2026</span>
      <span class="osd-time" id="osdTime">14:32</span>
      <span class="osd-clovers" id="osdClovers">🍀 0</span>
      <canvas id="minimap" class="minimap" width="320" height="320" aria-label="City minimap"></canvas>
    </div>
    <div class="world-tabs" role="tablist" aria-label="World modes">
      <button class="wtab is-on" data-mode="explore" role="tab"><span>Explore</span></button>
      <button class="wtab" data-mode="dress" role="tab"><span>Dress up</span></button>
      <button class="wtab" data-mode="room" role="tab"><span>Room</span></button>
      <button class="wtab" data-mode="shop" role="tab"><span>Shop</span></button>
    </div>
    <div class="dpad" id="dpad" aria-label="Walk controls">
      <button data-dir="up" aria-label="Walk forward">▲</button>
      <button data-dir="left" aria-label="Walk left">◀</button>
      <button data-dir="down" aria-label="Walk backward">▼</button>
      <button data-dir="right" aria-label="Walk right">▶</button>
      <button class="dpad-act" id="dpadAct" aria-label="Enter your room or go outside">E</button>
    </div>
    <div class="world-tools">
      <button class="wtool" id="fsBtn" type="button" aria-label="Toggle full screen" title="Full screen">⛶</button>
      <button class="wtool wtool-main" id="sideToggle" type="button" aria-controls="worldSide" aria-expanded="false" title="Customize your cat, room and wardrobe">☰ Customize</button>
    </div>
    <div class="world-hint" id="worldHint">Loading Clover Valley…</div>
    <div class="world-toast" id="worldToast" role="status"></div>
    <div class="world-loading" id="worldLoading"><span class="loader-cat">🐱</span><span>Loading the city…</span></div>
  </section>
  <div class="world-scrim" id="worldScrim" aria-hidden="true"></div>
  <aside class="world-side" id="worldSide" aria-label="Customize your cat, room and wardrobe">
    <div class="side-head">
      <span class="side-head-title">Customize</span>
      <button class="side-close" id="sideClose" type="button" aria-label="Close panel">✕</button>
    </div>
    <div class="side-scroll" id="sideContent">
      <div class="side-card">
        <h2>Clover World</h2>
        <p class="muted">Loading your profile… If nothing loads, refresh the page or check that WebGL is enabled in your browser.</p>
      </div>
    </div>
  </aside>
</main>

<script type="module" src="/static/world.js?v=17"></script>
</body>
</html>`;
}
