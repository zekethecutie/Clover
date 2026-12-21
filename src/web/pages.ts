import { JOBS } from '../data/jobs.js';
import { INDUSTRIES, findIndustry } from '../data/industries.js';
import { STOCK_SEED } from '../data/stocks.js';
import { ITEMS } from '../data/items.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { TRIVIA } from '../data/trivia.js';
import { QUESTS } from '../data/quests.js';
import { PET_SPECIES } from '../data/pets.js';
import { SECRET_CODES } from '../data/secrets.js';
import { FORTUNES, WYR_QUESTIONS, BOT_STATUSES } from '../lib/narrator.js';
import { allCommands } from '../lib/registry.js';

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
  return n.toLocaleString('en-US');
}

// ---------------------------------------------------------------- content from the real game data

const jobs = JOBS;
const industries = INDUSTRIES;
const assets = STOCK_SEED;
const cafe = findIndustry('coffee_shop')!;
const itemCount = Object.keys(ITEMS).length;
const firstJobs = [jobs[0]!, jobs[1]!, jobs[3] ?? jobs[2]!, jobs[5] ?? jobs[4]!].filter(Boolean);
const lastJob = jobs[jobs.length - 1]!;
const jobLadder = [...firstJobs.map((j) => j.name), lastJob.name];

interface BookGroup {
  title: string;
  alias: string;
  blurb: string;
  names: string[];
}

const BOOK: BookGroup[] = [
  {
    title: 'Money & rewards',
    alias: 'coin',
    blurb: 'Daily, weekly and monthly rewards, the bank, store, potions, loans and your profile.',
    names: ['balance', 'daily', 'weekly', 'monthly', 'bank', 'deposit', 'withdraw', 'pay', 'rob', 'loan', 'credit', 'shop', 'buy', 'sell', 'inventory', 'use', 'effects', 'attributes', 'train', 'achievements', 'title', 'stats', 'leaderboard', 'profile'],
  },
  {
    title: 'Work & business',
    alias: 'work',
    blurb: 'Real shift timers, promotions, and 15 industries to build into an empire.',
    names: ['work', 'jobs', 'apply', 'quit', 'biz'],
  },
  {
    title: 'Market',
    alias: 'market',
    blurb: 'A living tape of stocks, commodities and tokens with fees, forecasts and P&L.',
    names: ['market', 'stock', 'invest', 'portfolio', 'news'],
  },
  {
    title: 'Games',
    alias: 'play',
    blurb: 'Cards, wheels, slots, trivia, fishing and three branching Clover Quests.',
    names: ['slots', 'coinflip', 'dice', 'roulette', 'blackjack', 'highlow', 'trivia', 'fish', 'quest'],
  },
  {
    title: 'Valley life',
    alias: 'heart',
    blurb: 'Companions, lottery, polls, fortune cookies, secret words and small games.',
    names: ['pet', 'lottery', 'poll', 'wyr', 'fortune', 'codes', '8ball', 'choose', 'rps', 'ship', 'roast', 'compliment', 'joke', 'avatar', 'roll'],
  },
  {
    title: 'Live events',
    alias: 'gift',
    blurb: 'Auctions, treasure drops, festivals and flash sales that run in real time.',
    names: ['events', 'auction', 'bid', 'grab'],
  },
  {
    title: 'Moderation',
    alias: 'shield',
    blurb: 'A full mod kit with AutoMod, audit logs, welcome banners and autoroles.',
    names: ['kick', 'ban', 'unban', 'timeout', 'warn', 'warnings', 'clearwarn', 'purge', 'slowmode', 'lock', 'unlock', 'addrole', 'removerole', 'nick', 'automod', 'welcome', 'autorole', 'setlogs', 'setevents'],
  },
  {
    title: 'Utility & help',
    alias: 'bot',
    blurb: 'Onboarding, help, server settings and the quiet plumbing.',
    names: ['start', 'help', 'ping', 'prefix', 'setprefix', 'invite', 'serverinfo', 'userinfo', 'about', 'uptime'],
  },
];

function buildCommandBook(): string {
  const cmds = new Map(allCommands().map((c) => [c.name, c]));
  return BOOK.map((group) => {
    const rows: string[] = [];
    for (const name of group.names) {
      const cmd = cmds.get(name);
      if (!cmd) continue;
      const subs = cmd.slash?.subcommands?.map((s) => s.name) ?? [];
      if (subs.length >= 3) {
        rows.push(
          `<div class="cmd-row cmd-row--many"><code>${esc(name)}</code><span>${subs.map((s) => `<code>${esc(s)}</code>`).join(' ')}</span></div>`,
        );
      } else {
        rows.push(`<div class="cmd-row"><code>${esc(name)}</code></div>`);
      }
    }
    return `
      <article class="book-card">
        <header class="book-head">
          <span class="chip">${icon(group.alias)}</span>
          <div><h3>${esc(group.title)}</h3><p>${esc(group.blurb)}</p></div>
        </header>
        <div class="cmd-grid">${rows.join('')}</div>
      </article>`;
  }).join('');
}

// ---------------------------------------------------------------- page

export function sitePage(d: SiteData): string {
  const year = new Date().getFullYear();
  const statuses = BOT_STATUSES.map((s) => `${s.type} ${s.name}`);
  const cafeNet = cafe.revenuePerHour - cafe.upkeepPerHour;
  const liveStrip =
    d.stats.players > 0
      ? `<p class="live-strip"><span class="dot"></span>Live in the valley right now: <strong>${fmt(d.stats.players)}</strong> player${d.stats.players === 1 ? '' : 's'} · <strong>${fmt(d.stats.companies)}</strong> compan${d.stats.companies === 1 ? 'y' : 'ies'} · <strong>${fmt(d.stats.trades)}</strong> market trades</p>`
      : '';

  const body = `
<a class="skip" href="#main">Skip to content</a>

<header class="topbar">
  <div class="wrap topbar-in">
    <a class="brand" href="#top" aria-label="Clover home">
      <img src="/static/icons/clover-mark.svg" alt="" width="26" height="26">
      <span class="brand-name">Clover</span>
      <span class="brand-tag">Field guide</span>
    </a>
    <nav class="nav" aria-label="Sections">
      <a href="#work">Work</a>
      <a href="#market">Market</a>
      <a href="#play">Play</a>
      <a href="#secrets">Secrets</a>
      <a href="#commands">Commands</a>
    </nav>
    <a class="btn btn-sm" href="${esc(d.inviteUrl)}" target="_blank" rel="noopener">Add to Discord</a>
  </div>
</header>

<main id="main">
  <section class="hero wrap" id="top">
    <div class="hero-copy">
      <p class="eyebrow">${icon('leaf')} Discord economy bot · Field guide</p>
      <h1>A small town economy, with a <em>long memory.</em></h1>
      <p class="lead">Clover is a Discord bot about ordinary work and the odd things money does over time. Clock in at McClover's, open a coffee shop, trade on a living market, adopt a pocket dragon — and try not to tell anyone about the vault.</p>
      <div class="cta-row">
        <a class="btn btn-lg" href="${esc(d.inviteUrl)}" target="_blank" rel="noopener">Add Clover to Discord <span aria-hidden="true">→</span></a>
        <a class="text-link" href="#what">Read the field guide <span aria-hidden="true">↓</span></a>
      </div>
      <dl class="facts">
        <div><dt>Commands</dt><dd>${d.commandCount}<small>prefix c? + slash</small></dd></div>
        <div><dt>On the job</dt><dd>${jobs.length}<small>jobs · ${industries.length} industries</small></dd></div>
        <div><dt>On the market</dt><dd>${assets.length}<small>stocks, commodities, tokens</small></dd></div>
        <div><dt>Hidden</dt><dd>${SECRET_CODES.length}<small>secret words in chat</small></dd></div>
      </dl>
      ${liveStrip}
    </div>
    <div class="hero-art" aria-label="Clover specimen sheet">
      <figure class="specimen">
        <div class="specimen-top"><span>Specimen no. 001</span><span>Clover Valley</span></div>
        <div class="specimen-art">
          <img src="/static/icons/clover-mark.svg" alt="A pixel clover" width="176" height="176">
        </div>
        <figcaption>
          <p class="specimen-quote">“A streak is just a habit that learned to count.”</p>
          <p class="specimen-by">— The Narrator, on daily rewards</p>
        </figcaption>
        <div class="specimen-foot">
          <span>${icon('zap')} Real-time shifts</span>
          <span>${icon('shield')} AutoMod built in</span>
          <span>${icon('heart')} No pay-to-win</span>
        </div>
      </figure>
      <aside class="now-card" aria-label="Rotating bot status example">
        <span class="now-label"><span class="dot"></span>Bot status, right now</span>
        <p id="statusLine">${esc(statuses[0] ?? 'Watching the clover counter tick over')}</p>
        <span class="now-foot">Changes every 50 seconds · ${BOT_STATUSES.length} in rotation</span>
      </aside>
    </div>
  </section>

  <section class="band band-paper" id="what">
    <div class="wrap split">
      <div class="split-head">
        <p class="chapter">00 · What it is</p>
        <h2>A game about earning, spending, and letting time do some of the work.</h2>
      </div>
      <div class="split-body">
        <p class="big-p">Most economy bots count numbers. Clover gives the numbers somewhere to live: a valley with a job board, a bank, a stock tape, a lottery drum and a narrator who keeps notes.</p>
        <p>You start with a few hundred clovers and a starter kit. Shifts take real seconds. Companies earn while you sleep. Prices move every ten minutes, whether or not you are watching. Nothing needs a subscription, and nothing is designed to make you panic.</p>
        <ul class="principles">
          <li><span class="chip chip-sm">${icon('clock')}</span><div><strong>Everything runs on timers.</strong> Shifts finish in real time, businesses accrue for up to 12 hours, auctions and drops end when the clock says so.</div></li>
          <li><span class="chip chip-sm">${icon('potion')}</span><div><strong>Nothing is a dead end.</strong> Every potion, promotion and crate has a number behind it — and a short money lesson in the footer.</div></li>
          <li><span class="chip chip-sm">${icon('sparkle')}</span><div><strong>It has a voice.</strong> A dry narrator tells you what happened, in about one sentence, and then gets out of the way.</div></li>
        </ul>
      </div>
    </div>
  </section>

  <section class="band" id="work">
    <div class="wrap split">
      <div class="split-head">
        <p class="chapter">01 · Work &amp; business</p>
        <h2>Two ways to earn: your own hands, and a business that keeps working after you log off.</h2>
        <p>Both sides are built on plain accounting. Work pays for your time. A company pays for the system you build — and charges rent for it.</p>
      </div>
      <div class="split-body stack">
        <article class="sheet">
          <header class="sheet-head">
            <span class="chip">${icon('work')}</span>
            <div><h3>Clock in. Come back. Get paid.</h3><p>${jobs.length} jobs, from a Paper Round at Clover Post to Surgeon at St. Clover Hospital.</p></div>
          </header>
          <p>A shift costs energy and takes 20 to 220 real seconds. Run <code>work</code> to clock in, then run it again when the timer ends to collect. Between shifts there is a short break — enough time to check the market or cast a line.</p>
          <ul class="ticks">
            <li><strong>Shift grades, S to C.</strong> Luck, Charisma and Stamina roll into your rating, and the grade moves your pay.</li>
            <li><strong>Tips and reliability.</strong> Charisma earns tips from customers. Showing up on time builds a streak worth up to +15%.</li>
            <li><strong>Promotions that mean something.</strong> Job XP earns badges and +22% pay per level. Higher jobs ask for player levels and attributes.</li>
            <li><strong>Small finds.</strong> A good shift can turn up coffee, a crate, or — rarely — a gold bar.</li>
          </ul>
          <div class="specimen-box">
            <span class="mono-label">The ladder</span>
            <ol class="ladder">
              ${jobLadder.slice(0, -1).map((n) => `<li>${esc(n)}</li>`).join('')}
              <li class="ladder-end">${esc(jobLadder[jobLadder.length - 1]!)}</li>
            </ol>
            <p class="fine">Shifts from ${Math.min(...jobs.map((j) => j.shiftSec))}s to ${Math.max(...jobs.map((j) => j.shiftSec))}s · ${jobs.length} jobs across ${new Set(jobs.map((j) => j.company)).size} workplaces</p>
          </div>
        </article>

        <article class="sheet">
          <header class="sheet-head">
            <span class="chip">${icon('business')}</span>
            <div><h3>A business that keeps the books.</h3><p>${industries.length} industries, from a street food truck to an aerospace corporation.</p></div>
          </header>
          <p>Found a company and it starts earning immediately. Revenue accrues in real time for up to 12 hours. Upkeep and staff wages are taken out before you collect, and the odd incident can cut into a period unless a Guardian Shield is up.</p>
          <ul class="ticks">
            <li><strong>Upgrade up to level 10</strong> — +35% revenue per level, with a little more upkeep each time.</li>
            <li><strong>Open up to 8 branches</strong> — +45% revenue and +2 staff slots each.</li>
            <li><strong>Hire workers and real players.</strong> Staff add +12% revenue. Players earn an hourly wage for every hour they work, paid when you collect.</li>
            <li><strong>Marketing campaigns</strong> — flyers, radio or a billboard: a real cost for a timed revenue boost and a little reputation.</li>
            <li><strong>Books you can read.</strong> <code>biz report</code> breaks revenue, wages, upkeep, margin and recent transactions into one page.</li>
          </ul>
          <div class="specimen-box ledger">
            <span class="mono-label">Worked example · ${esc(cafe.name)} at level 1</span>
            <div class="ledger-row"><span>Revenue</span><b>${fmt(cafe.revenuePerHour)} 🍀 / h</b></div>
            <div class="ledger-row"><span>Upkeep</span><b>−${fmt(cafe.upkeepPerHour)} 🍀 / h</b></div>
            <div class="ledger-row ledger-total"><span>Net profit</span><b>${fmt(cafeNet)} 🍀 / h</b></div>
            <div class="ledger-row"><span>Startup cost</span><b>${fmt(cafe.startupCost)} 🍀</b></div>
            <div class="ledger-row"><span>Staff slots</span><b>${cafe.staffCapacity}</b></div>
            <p class="fine">Real numbers from the Coffee Shop in the game code. Reputation moves revenue by up to ±10%.</p>
          </div>
        </article>
      </div>
    </div>
  </section>

  <section class="band band-tint" id="market">
    <div class="wrap split">
      <div class="split-head">
        <p class="chapter">02 · Market</p>
        <h2>The tape moves every ten minutes, whether you watch it or not.</h2>
        <p>Dividends are not promised here. Prices drift, news lands, and the whole market occasionally has a strong opinion.</p>
        <dl class="count-list">
          <div><dt>Stocks</dt><dd>${assets.filter((a) => a.kind === 'stock').length}</dd></div>
          <div><dt>Commodities</dt><dd>${assets.filter((a) => a.kind === 'commodity').length}</dd></div>
          <div><dt>Tokens</dt><dd>${assets.filter((a) => a.kind === 'crypto').length}</dd></div>
          <div><dt>News events</dt><dd>20+</dd></div>
        </dl>
      </div>
      <div class="split-body stack">
        <div class="tape" aria-label="Market symbols">
          <div class="tape-track">
            ${[0, 1].map(() => assets.map((a) => `<span><b>${esc(a.symbol)}</b> ${esc(a.name)}</span>`).join('')).join('')}
          </div>
        </div>
        <article class="sheet sheet-flat">
          <header class="sheet-head">
            <span class="chip">${icon('market')}</span>
            <div><h3>Fractional shares. Honest fees.</h3><p>Buy a slice of a share if that is all you can afford.</p></div>
          </header>
          <ul class="ticks">
            <li><strong>A real order book in miniature:</strong> average price, unrealised P&amp;L, and a flat 1% fee on every trade.</li>
            <li><strong>Prices react to the world.</strong> News headlines, gold rushes, sector booms and market panics all move the tape.</li>
            <li><strong>Owl's Insight potion</strong> shows a short momentum forecast on any symbol, so research costs something too.</li>
            <li><strong>Charts, not hype.</strong> <code>market</code> shows movers and sectors; <code>portfolio</code> shows what you actually own.</li>
          </ul>
        </article>
      </div>
    </div>
  </section>

  <section class="band" id="play">
    <div class="wrap">
      <div class="section-head">
        <p class="chapter">03 · Play</p>
        <h2>A pile of games that respect your time.</h2>
        <p>Short rounds, real rules, and a reason to come back that is not a countdown timer with a credit card attached.</p>
      </div>
      <div class="play-grid">
        <article class="play-card"><span class="chip">${icon('play')}</span><h3>Table games</h3><p>Blackjack with Hit, Stand and Double. High-Low with a cash-out button. European roulette, slots, coinflip and dice.</p></article>
        <article class="play-card"><span class="chip">${icon('sparkle')}</span><h3>Trivia</h3><p>${TRIVIA.length} questions across ${new Set(TRIVIA.map((q) => q.category)).size} categories. A speed bonus for quick answers and a fact after every one.</p></article>
        <article class="play-card"><span class="chip">${icon('fish')}</span><h3>Fishing at Clover Lake</h3><p>Nine catches, a few rare finds, a rod that gives you better odds and Luck that tilts the whole lake your way.</p></article>
        <article class="play-card"><span class="chip">${icon('quest')}</span><h3>Clover Quest</h3><p>${QUESTS.length} branching stories — a lost gold mine, midnight at McClover's, and a whale in the market — with real choices and several endings.</p></article>
        <article class="play-card"><span class="chip">${icon('crown')}</span><h3>Clover Lottery</h3><p>Tickets cost 250 clovers and grow the pool. Every 6 hours one ticket is drawn and its owner takes 85%. If nobody plays, the draw waits.</p></article>
        <article class="play-card"><span class="chip">${icon('pet')}</span><h3>Companions</h3><p>${PET_SPECIES.length} species: cat, dog, fox and pocket dragon. Feed them, play with them, level them up and see what they drag home.</p></article>
        <article class="play-card"><span class="chip">${icon('poll')}</span><h3>Polls &amp; Would You Rather</h3><p>Button polls with live bars. Change your vote, remove it, or settle a server argument with one of ${WYR_QUESTIONS.length} dilemmas.</p></article>
        <article class="play-card"><span class="chip">${icon('coffee')}</span><h3>Fortune cookies</h3><p>${FORTUNES.length} fortunes from the valley bakery. Each one comes with a lucky number. The cookie is stale; the advice is not.</p></article>
      </div>
    </div>
  </section>

  <section class="band band-dark" id="secrets">
    <div class="wrap">
      <div class="section-head">
        <p class="chapter">04 · Secrets, narrator &amp; scoreboards</p>
        <h2>The valley listens.</h2>
      </div>
      <div class="dark-grid">
        <article class="dark-card">
          <span class="chip chip-dark">${icon('secret')}</span>
          <h3>Seven hidden words</h3>
          <p>Seven words are hidden around the valley. Type one <strong>three times anywhere in chat</strong> and the valley answers with a one-time prize: cash, potions, crates or a title.</p>
          <p>Six are small jokes. One is the vault: <strong>5,000,000 clovers</strong>, a Golden Clover, two Gold Mine Claims, and the title <em>The Chosen Clover</em>.</p>
          <p class="dark-fine">Hints and your progress live in <code>c?codes</code>. The words are not printed on this page.</p>
        </article>
        <article class="dark-card">
          <span class="chip chip-dark">${icon('bot')}</span>
          <h3>A narrator with a dry streak</h3>
          <p>Every daily package, shift, bank trip, auction and potion opens with one line from the valley's narrator. Warm, plain, never oversold.</p>
          <blockquote class="dark-quote">“The market will fall and rise. Your job is to still be there, calm and invested.”</blockquote>
          <p class="dark-fine">${BOT_STATUSES.length} rotating bot statuses, because “Playing Clover” gets old.</p>
        </article>
        <article class="dark-card">
          <span class="chip chip-dark">${icon('trophy')}</span>
          <h3>Scoreboards for every kind of player</h3>
          <p>Eight boards: richest, highest level, hardest workers, luckiest gamblers, top traders, master anglers, explorers and best companions.</p>
          <p>Each one comes in two flavours — a <strong>global</strong> board for everyone, and a <strong>local</strong> board for players in your server.</p>
          <p class="dark-fine">Try <code>c?leaderboard anglers server</code>.</p>
        </article>
      </div>
    </div>
  </section>

  <section class="band band-paper" id="order">
    <div class="wrap split">
      <div class="split-head">
        <p class="chapter">05 · Keeping order</p>
        <h2>A firm hand for the parts that are not a game.</h2>
        <p>Clover lives in your server, so it behaves like a guest. Moderation tools are built in and every action can be logged.</p>
      </div>
      <div class="split-body">
        <div class="order-grid">
          <div class="order-item"><strong>Moderation kit</strong><span>kick · ban · unban · timeout · warn · warnings · clearwarn · purge · slowmode · lock</span></div>
          <div class="order-item"><strong>Roles &amp; names</strong><span>addrole · removerole · nick · autorole on join</span></div>
          <div class="order-item"><strong>AutoMod</strong><span>invites · links · spam · bad words · ALL CAPS · mention storms</span></div>
          <div class="order-item"><strong>Server touches</strong><span>welcome banners · mod log channel · event channel · per-server prefix</span></div>
        </div>
        <p class="fine">Every mod command checks permissions and role hierarchy before it acts. AutoMod deletes the message, says why, and writes it to the log channel you choose.</p>
      </div>
    </div>
  </section>

  <section class="band" id="commands">
    <div class="wrap">
      <div class="section-head">
        <p class="chapter">06 · The command book</p>
        <h2>${d.commandCount} commands, filed where you can find them.</h2>
        <p>Every command works with the prefix <code>c?</code> and as a slash command. In Discord, <code>c?help</code> lists everything and <code>c?help &lt;command&gt;</code> explains one.</p>
      </div>
      <div class="book">${buildCommandBook()}</div>
      <div class="note-row">
        <span>${icon('leaf')} ${d.commandCount} commands</span>
        <span>${icon('gift')} ${ACHIEVEMENTS.length} achievements with titles</span>
        <span>${icon('store')} ${itemCount} items, potions and crates</span>
        <span>${icon('users')} Coins, stats and titles are shared across servers</span>
      </div>
    </div>
  </section>

  <section class="band band-tint" id="start">
    <div class="wrap split">
      <div class="split-head">
        <p class="chapter">07 · Getting started</p>
        <h2>Three steps, then the valley is yours.</h2>
        <p>No forms, no accounts, no setup wizard. Add the bot and start typing.</p>
      </div>
      <div class="split-body stack">
        <ol class="steps">
          <li><span class="step-n">1</span><div><h3>Invite Clover</h3><p>Use the Add to Discord button. Clover asks for the permissions it needs for commands, welcome messages and AutoMod — nothing else.</p></div></li>
          <li><span class="step-n">2</span><div><h3>Say hello</h3><p>Run <code>c?start</code> or <code>/start</code>. The tour gives you a starter kit — 600 clovers, a coffee, a Luck potion and a Clover Crate — and shows you around in four short cards.</p></div></li>
          <li><span class="step-n">3</span><div><h3>Come back tomorrow</h3><p><code>daily</code> keeps a streak. <code>weekly</code> and <code>monthly</code> pay out on longer timers with bigger prizes. The first daily also fills your energy.</p></div></li>
        </ol>
        <aside class="colophon">
          <span class="mono-label">Under the hood</span>
          <p>One Node 24 process runs the bot and this site. Data lives in SQLite with an optional Neon Postgres mirror, prices are simulated in code, and banners are drawn on a canvas.</p>
          <p class="fine">Open source on <a href="${GITHUB_URL}" target="_blank" rel="noopener">GitHub</a> · v${esc(d.version)} · ${
            d.publicUrl.startsWith('https://') ? `<a href="${esc(d.publicUrl)}/api/health">health</a>` : 'health'
          }</p>
        </aside>
      </div>
    </div>
  </section>
</main>

<footer class="footer">
  <div class="wrap footer-in">
    <div class="footer-brand">
      <img src="/static/icons/clover-mark.svg" alt="" width="34" height="34">
      <div>
        <p class="footer-name">Clover Valley</p>
        <p class="footer-line">The valley is open. Bring a spreadsheet.</p>
      </div>
    </div>
    <div class="footer-links">
      <a href="${esc(d.inviteUrl)}" target="_blank" rel="noopener">Add to Discord</a>
      <a href="${GITHUB_URL}" target="_blank" rel="noopener">GitHub</a>
      <a href="#top">Back to top ↑</a>
    </div>
    <p class="footer-fine">Pixel icons by Pixelarticons (MIT) · Typefaces Fraunces, DM Sans and JetBrains Mono (OFL) · © ${year} Clover</p>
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
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var items = document.querySelectorAll('.sheet, .play-card, .book-card, .dark-card, .specimen, .now-card, .order-item, .steps li');
    for (var k = 0; k < items.length; k++) items[k].classList.add('reveal');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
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
  <title>Clover — a small town economy for Discord</title>
  <meta name="description" content="Clover is a Discord economy bot with real-time jobs, 15 industries, a living stock market, games, companions, secret words and a dry narrator. 90 commands, prefix c? and slash.">
  <meta name="theme-color" content="#f4f0e4">
  <link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/static/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="/static/apple-touch-icon.png">
  <meta property="og:title" content="Clover — a small town economy for Discord">
  <meta property="og:description" content="Real-time jobs, 15 industries, a living market, games, companions and seven hidden words.">
  <meta property="og:image" content="/static/clover-512.png">
  <link rel="preload" href="/fonts/Fraunces-900.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/DMSans-400.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/static/site.css?v=1">
</head>
<body>
${body}
</body>
</html>`;
}
