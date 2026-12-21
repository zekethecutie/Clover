# 🍀 Clover — Economy, Business, Market & Story Discord Bot

Clover is a deep economy simulation bot for Discord. You can work real jobs with shift timers, found and run one of 15 companies, trade 21 market assets, brew potions, train attributes, join live auctions, grab treasure drops, play interactive games with real content, and moderate your server with a smart AutoMod — all with a built-in dashboard website that runs in the same process as the bot.

- **Prefix commands** default to `c?` (changeable per server with `setprefix`) and every command also works as a **slash command** (`/balance`, `/biz create`, …).
- **80 commands** across Economy, Work, Business, Market, Gambling, Games, Events, Fun, Utility and Moderation.
- **Custom embed banners and profile cards** are drawn server-side as PNG images with `@napi-rs/canvas`.
- **No native build tools needed**: the database uses Node's built-in `node:sqlite`.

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
| `DB_PATH` | no | SQLite file path. Default `./data/clover.db`. |

---

## Deploy on Render

The repo includes a [`render.yaml`](render.yaml) Blueprint that creates one Web Service which serves the dashboard **and** runs the Discord bot in the same process.

### Option A — Blueprint (recommended)

1. Push this repo to GitHub (branch `main`).
2. In Render: **New → Blueprint**, pick the repository, and apply.
3. Fill in the environment variables marked `sync: false`: `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, and `PUBLIC_URL` (use the service URL Render gives you, e.g. `https://clover-xxxx.onrender.com`).
4. After the first deploy, add `${PUBLIC_URL}/auth/callback` as the OAuth2 redirect URL in the Discord Developer Portal.
5. Set an event channel in your server: `c?setevents #events` (and optionally `c?setlogs #mod-logs`).

### Option B — Manual Web Service

- **Runtime:** Node
- **Build command:** `npm ci --include=dev && npm run build`
- **Start command:** `npm start`
- **Health check path:** `/api/health`
- Add the environment variables from the table above (set `NODE_VERSION=24`).

### Important Render notes

- **Free plan:** web services sleep after ~15 minutes without HTTP traffic, which stops the bot and its timers, and the filesystem is ephemeral (the SQLite database resets on every deploy or restart). Good for testing.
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

### 📖 Story & fun
- Achievements with rewards and equippable **titles** (`achievements`, `title`).
- `8ball`, `choose`, `rps`, `ship`, `roast`, `compliment`, `joke`, `avatar`, `roll` (NdN dice), `profile` (generated card image), `leaderboard`, `serverinfo`, `userinfo`, `invite`, `help`.

### 🌐 Dashboard
- **Landing page** with live stats, top movers, headlines, leaderboard and live events.
- **Discord OAuth2 login** (identify scope only) and a private dashboard showing your wallet, bank, net worth, level, energy, attributes, active effects, company status, portfolio with P&L, full market board, news, live events and auctions, leaderboard, recent transactions, inventory and achievements.
- JSON API: `/api/health`, `/api/public/stats`, `/api/public/market`, `/api/public/leaderboard`, `/api/public/events`, `/api/me`.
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
| Fun | `8ball` `choose` `rps` `ship` `roast` `compliment` `joke` `avatar` `roll` |
| Utility | `help` `ping` `prefix` `setprefix` `invite` `serverinfo` `userinfo` |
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
  lib/                  Embed theme, banner/card canvas art, command framework, registry, interactions, state helpers
  data/                 Items, jobs, industries, stocks, trivia, quests, achievements, fun data
  systems/              Market simulation, business math, live events/auctions, AutoMod, leaderboard, modifiers
  commands/             All command modules (economy, work, business, market, events, gamble, games, fun, utility, moderation)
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
- **Fonts:** Poppins (SIL Open Font License) is used for generated banner and profile card images.
