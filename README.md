# 🍀 Clover — Economy, Business, Market & Story Discord Bot

Clover is a deep economy simulation bot for Discord, told by a warm, dry narrator who lives in Clover Valley. You can work real jobs with shift timers, found and run one of 15 companies, trade 21 market assets, brew potions, train attributes, join live auctions, grab treasure drops, adopt a companion, buy lottery tickets, vote in polls, hunt secret words in chat, play interactive games with real content, and moderate your server with a smart AutoMod — all with a built-in dashboard website that runs in the same process as the bot.

- **Prefix commands** default to `c?` (changeable per server with `setprefix`) and every command also works as a **slash command** (`/balance`, `/biz create`, …).
- **Nearly 90 commands** across Economy, Work, Business, Market, Gambling, Games, Events, Fun, Utility and Moderation.
- **Secret words:** say one of 7 hidden words 3 times anywhere in chat and it unlocks a one-time prize. One of them opens a vault with 5,000,000 clovers.
- **Local + global leaderboards** across 8 categories, in Discord (`leaderboard`) and on the dashboard.
- **Narrator voice:** dry, sincere lines on daily rewards, shifts, bank trips, auctions, drops, pets, lottery, polls and fortune cookies, plus **20 rotating bot statuses**.
- **Neon Postgres mirror:** SQLite is the fast working database; Neon keeps a durable cloud copy and restores it automatically when the local file is empty.
- **Custom embed banners and profile cards** are drawn server-side as PNG images with `@napi-rs/canvas`.
- **No native build tools needed**: the database uses Node's built-in `node:sqlite` plus `pg` for Neon.

---

## Quick start (local)

Requirements: **Node.js 22.13+ (Node 24 recommended)** and npm.

```bash
npm install
cp .env.example .env      # fill in the values described below
npm run build
npm start                 # starts the dashboard + the Discord bot
```

For development with auto-reload: `npm run dev`.

The dashboard runs at `http://localhost:3000`. If `DISCORD_TOKEN` is not set, the dashboard still starts and the bot simply stays offline — useful for UI work.

### Discord Developer Portal setup

1. Create an application at <https://discord.com/developers/applications> and add a Bot.
2. On the **Bot** page:
   - Enable **Message Content Intent** (needed for prefix commands and AutoMod).
   - Enable **Server Members Intent** (needed for welcome messages and autorole).
   - Copy the bot token into `DISCORD_TOKEN` (never commit it).
3. On **OAuth2**:
   - Copy the Client ID into `DISCORD_CLIENT_ID` and the Client Secret into `DISCORD_CLIENT_SECRET`.
   - Add a redirect URL: `${PUBLIC_URL}/auth/callback` (for local dev: `http://localhost:3000/auth/callback`).
4. Invite the bot with `/invite` (or the **Add to Discord** button on the dashboard landing page).
5. Slash commands register automatically when the bot starts. For instant registration while developing, set `DEV_GUILD_ID` to your test server ID.

---

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DISCORD_TOKEN` | yes | Bot token (Bot page → Reset Token). |
| `DISCORD_CLIENT_ID` | yes | Application / Client ID. |
| `DISCORD_CLIENT_SECRET` | for dashboard login | OAuth2 client secret. |
| `PUBLIC_URL` | yes on Render | Public URL of the dashboard, e.g. `https://clover.onrender.com`. Must match the OAuth redirect URL. |
| `PORT` | no | Web server port (Render sets this automatically). Default `3000`. |
| `SESSION_SECRET` | yes | Long random string that signs dashboard session cookies. Render Blueprint generates one. |
| `DEFAULT_PREFIX` | no | Default command prefix. Default `c?`. |
| `ADMIN_IDS` | no | Comma-separated Discord user IDs (reserved for admin features). |
| `DEV_GUILD_ID` | no | Register slash commands in this guild instantly (development only). |
| `MARKET_TICK_MINUTES` | no | Minutes between market price ticks. Default `10`. |
| `EVENT_TICK_MINUTES` | no | Minutes between random live world events. Default `7`. |
| `DATABASE_URL` | recommended | Neon Postgres connection string (project **clover**, region Singapore). Enables the cloud mirror + boot restore. Use the direct host with `?sslmode=require`. |
| `CLOUD_SYNC_SECONDS` | no | Seconds between automatic pushes to Neon. Default `20`. |
| `LOTTERY_DRAW_HOURS` | no | Hours between lottery draws. Default `6`. |
| `LOTTERY_TICKET_PRICE` | no | Price of one lottery ticket. Default `250`. |
| `DB_PATH` | no | SQLite file path. Default `./data/clover.db`. |

---

## Deploy on Render

The repo includes a [`render.yaml`](render.yaml) Blueprint that creates one Web Service which serves the dashboard **and** runs the Discord bot in the same process.

### Option A — Blueprint (recommended)

1. Push this repo to GitHub (branch `main`).
2. In Render: **New → Blueprint**, pick the repository, and apply.
3. Fill in the environment variables marked `sync: false`: `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `PUBLIC_URL` (use the service URL Render gives you, e.g. `https://clover-xxxx.onrender.com`) and `DATABASE_URL` (the Neon connection string for the **clover** project, from Neon → Connect → Node.js / psql, direct host, with `sslmode=require`).
4. After the first deploy, add `${PUBLIC_URL}/auth/callback` as the OAuth2 redirect URL in the Discord Developer Portal.
5. Set an event channel in your server: `c?setevents #events` (and optionally `c?setlogs #mod-logs`).

### Option B — Manual Web Service

- **Runtime:** Node
- **Build command:** `npm ci --include=dev && npm run build`
- **Start command:** `npm start`
- **Health check path:** `/api/health`
- Add the environment variables from the table above (set `NODE_VERSION=24`).

### Important Render notes

- **Free plan:** web services sleep after ~15 minutes without HTTP traffic, which stops the bot and its timers, and the filesystem is ephemeral. With `DATABASE_URL` set, though, Clover restores its whole database from Neon on boot, so players, companies, stocks and secrets survive deploys and restarts even without a disk (the last few seconds of activity during a hard kill may be lost; graceful shutdowns flush everything).
- **For 24/7 play and saved data:** switch the service to a paid instance type (Starter or higher) and attach a persistent disk, for example `mountPath: /var/data`, then set `DB_PATH=/var/data/clover.db`. The commented block in `render.yaml` shows the exact YAML.
- The bot shares the public web port, so Render's health check keeps a paid instance awake and the dashboard is reachable at `PUBLIC_URL`.

---

## Feature overview

### 💼 Work & careers
- **19 jobs** from Paper Round and Dishwasher at **McClover's** up to Surgeon and Aerospace Engineer.
- **Real-time shifts:** clock in with `work`, wait for the shift timer (20–220 seconds, shorter with Haste), then run `work` again to clock out and collect pay. Then rest for the job's break cooldown.
- Shifts cost **energy**, which regenerates over time and is refilled by food and daily rewards.
- **Job XP and promotions** raise pay by 22% per job level. Requirements use player level and attributes (Luck, Charisma, Intellect, Stamina), and every job includes a finance tip.

### 🏢 Business & industries
- **15 industries**: Street Food Truck, Coffee Shop, Fast Food Franchise (McClover's-style), Retail, E-Commerce, Construction, Farm & AgriTech, Tech Startup, Logistics, Real Estate, Renewable Energy, Private Clinic, Investment Bank, Mining Conglomerate and Aerospace Corporation.
- **Revenue accrues in real time** (up to 12 hours stored). `biz collect` takes profit after paying staff wages; random incidents can cut into revenue unless a Guardian Shield absorbs them.
- **Upgrades** (+35% revenue per level, max 10), **branches** (+45% revenue, +2 staff slots, max 8) and **hired workers** (+12% revenue each).
- **Hire real players** with an hourly wage (`biz hireuser @player 250`). They get paid automatically when you collect, for the hours they worked; they can leave with `biz quit`.
- Every industry shows a real finance lesson (margins, fixed costs, leverage, cash cushions).

### 📈 Market
- **21 assets**: 14 stocks, 5 commodities (GOLD, OIL, WHEAT, COPPER, LITH) and 2 crypto tokens (CLVC, MOON).
- Prices tick every 10 minutes with volatility, drift, random news shocks and world-event trends (gold rush, sector booms, market panic).
- **Fractional shares**, a **1% trading fee** on buys and sells, average-price tracking, unrealized and realized P&L.
- **Owl's Insight potion** reveals a momentum forecast (`stock <symbol>`); headlines are stored in `news` and shown on the dashboard.

### 🧪 Store, potions, attributes & status effects
- **Potions** (timed effects): Lucky Clover Brew (+15 Luck), Four-Leaf Elixir (+35 Luck), Fortune Tonic (+25% gambling payouts), Haste Draught (shifts 40% faster), Scholar's Tea (+50% XP), Owl's Insight (market forecasts), Silver Tongue Serum (+20 Charisma), Overtime Oil (+30% work pay), Guardian Shield (blocks the next robbery or business incident).
- **Food** restores energy; **tools** give passive bonuses while owned (fishing rod, laptop, lucky coin, calculator, briefcase, Golden Clover).
- **Collectibles and crates** (Clover Crate, Mystery Box) with weighted loot tables.
- **Attributes:** Luck, Charisma, Intellect and Stamina. Gain 1 point per level and spend it with `train <attr>` (max 100).
- **Status effects** are stored per user and keep counting down while offline.

### 🌍 Live world events
- The scheduler runs every 15 seconds in the bot process:
  - **Auctions** (every few minutes, 6-minute timer): bid with `bid <amount>` or the **Quick Bid** button. A mystery NPC bidder raises the price up to a hidden cap. Outbid players are refunded automatically. Lots include the Clover Relic, Gold Bar bundles, a Gold Mine Claim, a Treasure Chest and a permanent +2 Luck charm.
  - **Treasure drops:** a crate appears in the valley. The first player to run `grab` (or press the Grab button) wins.
  - **Flash Sale** (30% off the store), **Clover Festival** (+25% pay, +8 Luck, +25% XP, +15% business revenue), **Gold Rush**, **Sector Boom**, **Market Panic** and **Pickpocket** events (banked money is safe).
- Announcements go to the channel set with `setevents #channel`; the live list is in `events` and on the dashboard.

### 🏦 Finance systems
- Bank with capacity by level and **1% interest every 6 hours** (compounds up to 4 periods while away). Banked money cannot be robbed.
- **Loans**: borrow at 12% interest, due in 3 days. Late payments add a 10% penalty and cut your **credit score**, which controls your loan limit.
- **2% transfer fee** on `pay @user`, **1% trading fee**, **2% payroll via real employees**, salaries, upkeep and taxes on profits — each with a short lesson in the embed footer.

### 🎮 Games
- **Blackjack** with buttons: Hit, Stand, Double, 3:2 blackjack, dealer stands on 17.
- **High-Low** streak game with multipliers, ties and a Cash Out button.
- **Slots** (7 symbols, big-win banners), **Roulette** (European wheel: red/black, odd/even, low/high, green, straight numbers), **Coinflip**, **Dice**.
- **Trivia** with 40 questions across 7 categories, speed bonus and facts.
- **Fishing** with 9 catches, rare loot, rod bonus and Luck scaling.
- **Clover Quest:** three branching interactive stories (The Lost Gold Mine, Midnight at McClover's, The Market Whale) with risky choices, rewards, HP-free fail states and multiple endings.
- Luck and the Fortune potion affect gambling payouts; all stats feed achievements.

### 🛡️ Moderation
- `kick`, `ban`, `unban`, `timeout` (5s–28d), `warn`, `warnings`, `clearwarn`, `purge`, `slowmode`, `lock`, `unlock`, `addrole`, `removerole`, `nick`.
- **AutoMod** (per server): invite links, all links, spam (5 messages in 4 seconds), bad words, ALL CAPS and mention limits. Deletes the message, warns in channel and logs to the mod log channel.
- `welcome` (banner embed with `{user}`, `{server}`, `{count}`), `autorole`, `setlogs`, `setevents`.
- All moderation commands check permissions and role hierarchy, and log actions to the channel set with `setlogs`.

### 🗣️ Narrator voice & rotating statuses
- Every major moment opens with a line from the valley's narrator: daily rewards (`NARRATOR.daily`, `dailyStreak`), work clock-in and clock-out (`workIn`, `workOut`, `workPromoted`), deposits and withdrawals, purchases, auctions, drops, treasury grabs, businesses, pets, lottery, polls and fortune cookies.
- The narrator is warm and dry, not a hype machine: *"A streak is just a habit that learned to count."* *"The market will fall and rise. Your job is to still be there, calm and invested."*
- **20 rotating bot statuses** change every 50 seconds ("Watching the fries at McClover's", "Listening to the auction gavel", "Watching a very suspicious capybara", …).

### 🤫 Secret words (cheat codes)
- Say a secret word **3 times anywhere in chat** (any channel, any server, whole words, case-insensitive, even in one message) and it unlocks a **one-time reward** with a generated banner and a narrator reveal. Progress is tracked per player, per word.
- `codes` shows all 7 secrets with hints and your progress (`● ● ○ 2/3`). Nothing is printed until you whisper it.
- The 6 regular words give cash, potions, crates and food, and a few of them give timed effects. Hints:
  - the green word with luck stuck to the end
  - the happiest thing a fry cook can say at one word
  - a word from the old internet, typed by people who are definitely not financial advisors
  - what the roulette wheel calls anyone who bets big and laughs anyway
  - what McClover's serves when the lights flicker after midnight
  - two words the whole valley heard from the hills, stuck together
- **The Vault Word** is the big one: **5,000,000 🍀**, a Golden Clover, 2 Gold Mine Claims, 3 Mystery Boxes, 2 Four-Leaf Elixirs, 500 XP, **+10 permanent Luck** and the title **"The Chosen Clover"** — plus a valley-wide announcement.
- Unlocking secrets also feeds achievements (Whisperer, Keeper of the Vault) and is counted in your stats.

### 🏆 Leaderboards (local + global)
- **8 categories:** `networth`, `level`, `workers`, `gamblers`, `traders`, `anglers`, `explorers`, `pets`.
- **2 scopes:** `global` (everyone in every server) and `server` (only players active in this server, tracked in `guild_members`).
- In Discord: `leaderboard`, `leaderboard traders`, `leaderboard anglers server`, `leaderboard pets global` (plus slash choices and a limit option). Shows your own rank and value even if you are below the top 10.
- On the dashboard: clickable category tabs and a Global / This server toggle, right in the Leaderboard panel.
- API: `/api/public/leaderboard?category=traders&scope=server&guild=<id>&limit=10`.

### 🐾 Companions
- **4 species:** Clover Cat (5,000), Lucky Dog (8,000), Valley Fox (14,000) and Pocket Dragon (50,000), each with its own personality and find table.
- `pet`, `pet species`, `pet adopt <species> <name>`, `pet feed`, `pet play`, `pet rename <name>`, `pet release confirm`.
- Hunger decays over time (1 point per 6 minutes). Feeding costs a little and gives XP (more if the pet was very hungry). Playing has a 20-minute cooldown and brings back a find: cash or an item, scaled with level — Pocket Dragons can even bring Golden Clovers.
- Each pet level gives passive **Luck** (+1 per 2 levels, up to +15) that stacks with attributes, items, potions and world events.
- Pets appear on the `pets` leaderboard and in the dashboard.

### 🎟️ Clover Lottery
- `lottery` shows the growing jackpot pool, draw timer, ticket odds, last winner and biggest stacks.
- `lottery buy <1–100>` (or `lottery 5`) buys tickets at 250 🍀 each; every purchase grows the pool.
- A draw runs automatically every 6 hours (`LOTTERY_DRAW_HOURS`): one ticket is picked at random (weighted by tickets) and its owner wins **85%** of the pool, with a banner announcement. The other 15% keeps the lottery office lights on. If nobody bought a ticket, the draw waits.

### 📊 Polls & Would You Rather
- `poll Best topping? | Gravy | Cheese curds | Salt` posts a button poll with up to 6 options; `wyr` posts a random Would You Rather question from 20 hand-written dilemmas.
- Anyone can vote once; click again to remove your vote, or click another option to change it. Results show live bars, percentages, medals and tie notes. Votes are stored in SQLite/Neon, so polls survive restarts.
- `fortune` opens a fortune cookie, `about` explains the bot, `uptime` says how long the valley has been awake.

### 📖 Story & fun
- Achievements with rewards and equippable **titles** (`achievements`, `title`) — 24 in total, including secret words, pets, lottery wins and drops.
- `8ball`, `choose`, `rps`, `ship`, `roast`, `compliment`, `joke`, `avatar`, `roll` (NdN dice), `profile` (generated card image), `leaderboard`, `codes`, `fortune`, `poll`, `wyr`, `about`, `uptime`, `serverinfo`, `userinfo`, `invite`, `help`.

### 🌐 Dashboard
- **Landing page** with live stats, top movers, headlines, leaderboard and live events.
- **Discord OAuth2 login** (identify scope only) and a private dashboard showing your wallet, bank, net worth, level, energy, attributes, active effects, company status, portfolio with P&L, full market board, news, live events and auctions, **leaderboard with 8 category tabs and a Global / This server switch**, recent transactions, inventory and achievements.
- JSON API: `/api/health` (now includes Neon sync status), `/api/public/stats`, `/api/public/market`, `/api/public/leaderboard?category=&scope=&guild=&limit=`, `/api/public/events`, `/api/me`.
- Sessions use an HMAC-signed HTTP-only cookie; no extra session dependency.

---

## Command cheat sheet

| Area | Commands |
| --- | --- |
| Economy | `balance` `daily` `profile` `bank` `deposit` `withdraw` `pay` `rob` `loan` `credit` `shop` `buy` `sell` `inventory` `use` `effects` `attributes` `train` `achievements` `title` `stats` `leaderboard` |
| Work | `work` `jobs` `apply` `quit` |
| Business | `biz create` `biz info` `biz collect` `biz upgrade` `biz branch` `biz hire` `biz fire` `biz hireuser` `biz fireuser` `biz staff` `biz rename` `biz sell` `biz list` `biz industries` `biz quit` |
| Market | `market` `stock` `invest buy` `invest sell` `portfolio` `news` |
| Gambling | `slots` `coinflip` `dice` `roulette` `blackjack` `highlow` |
| Games | `trivia` `fish` `quest` |
| Events | `events` `auction` `bid` `grab` |
| Fun | `8ball` `choose` `rps` `ship` `roast` `compliment` `joke` `avatar` `roll` `poll` `wyr` `fortune` `pet` `pet species` `pet adopt` `pet feed` `pet play` `pet rename` `pet release` `codes` `about` |
| Lottery | `lottery` `lottery buy <1-100>` |
| Utility | `help` `ping` `prefix` `setprefix` `invite` `serverinfo` `userinfo` `uptime` `about` |
| Moderation | `kick` `ban` `unban` `timeout` `warn` `warnings` `clearwarn` `purge` `slowmode` `lock` `unlock` `addrole` `removerole` `nick` `automod` `welcome` `autorole` `setlogs` `setevents` |

Run `c?help` or `/help` in Discord for the full generated list, and `c?help <command>` for usage and examples.

---

## Project structure

```
src/
  index.ts              Bot + scheduler + dashboard entry point
  config.ts             Environment configuration
  db.ts                 SQLite schema and helpers (node:sqlite)
  types.ts              Row types
  lib/                  Embed theme, banner/card canvas art, command framework, registry, interactions, state helpers, narrator voice lines
  data/                 Items, jobs, industries, stocks, trivia, quests, achievements, pets, secret codes, fun data
  systems/              Market simulation, business math, live events/auctions, AutoMod, leaderboards, modifiers, cheats, pets, lottery, polls, cloudSync
  commands/             All command modules (economy, work, business, market, events, gamble, games, fun, utility, moderation, community, pets, lottery)
  web/                  Express server, OAuth, API, HTML pages
  scripts/              deployCommands (optional manual slash registration)
public/style.css        Dashboard styling
assets/fonts/           Poppins fonts for generated PNG banners and cards (SIL OFL)
render.yaml             Render Blueprint
```

## Notes

- **Security:** never commit `.env`, tokens or client secrets. If a token was ever shared in a screenshot or chat, reset it in the Discord Developer Portal and update the Render environment variable.
- **Economy data** is global per Discord user (shared across servers) while prefix, AutoMod, welcome and channel settings are per server.
- **Slash commands** are global by default and can take a while to appear the first time. Set `DEV_GUILD_ID` for instant updates in one server.
- **Neon sync:** when `DATABASE_URL` is set, Clover creates the mirrored tables in Neon on boot, restores from Neon if the local SQLite file is empty, pushes changed tables every `CLOUD_SYNC_SECONDS` (one transaction, only changed tables), and flushes on `SIGTERM`/`SIGINT`. Sync status and errors are visible in `/api/health` under `cloud`. If Neon is unreachable at boot, the bot keeps running on local SQLite and retries the push later.
- **Fonts:** Poppins (SIL Open Font License) is used for generated banner and profile card images.
