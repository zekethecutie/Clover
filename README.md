# 🍀 Clover — Economy, Business, Market, Life & Clover World

Clover is a deep, dryly narrated economy and life game for Discord, with a playable website called **Clover World**. Clock into real jobs with shift timers, build a company and an office, trade live collectibles and 21 market assets, raise a companion, play table games and branching stories, hunt secret words, marry and adopt, and dress a low-poly Toro Inoue-style cat that lives in a nostalgic Y2K city.

- **106 commands**, each available as a prefix command (default `c?`, changeable per server) and a slash command.
- **Clover World:** a soft Y2K + Frutiger Aero 3D city at `/world` (Three.js) where you walk, collect clovers, enter your own room, dress your cat and shop — linked to your Discord account by one-time code or Discord login.
- **Low-poly art everywhere:** a server-side software 3D renderer posts digicam-style PNGs in Discord (`look`, `office`, `duel`, `rizz`, `family`) with 2D cute faces over low-poly models.
- **Wardrobe:** 60 wearables across 8 slots (hair, hat, headphones, outfit, shoe, face, accessory, back), 10 fur colours, y2k / goth / punk / cute / aero / respectful cultural fashion.
- **Homes & offices:** 8 property tiers from a Studio Nook to the Clover Hills Mansion, 18 furniture pieces, 11 themes, company revenue bonuses.
- **Life & fun:** collectibles with live value curves, auctions, player trading, marriage, adoption, family portraits, cat duels and rizz battles.
- **Onboarding built in:** `start` gives a 6-card tour with buttons and a free starter kit (600 🍀 and a black tee for your cat).
- **Rewards on three clocks:** `daily`, `weekly` and `monthly`, each with its own streak.
- **Neon Postgres mirror:** SQLite is the fast working store; Neon keeps a durable cloud copy and restores it when the local file is empty.
- **Full documentation for continuing the project** (including with Claude): see [`docs/`](docs/README.md) and [`CLAUDE.md`](CLAUDE.md).

---

## Quick start (local)

Requirements: **Node.js 22.13+ (Node 24 recommended)** and npm.

```bash
npm install
cp .env.example .env      # fill in DISCORD_TOKEN and DISCORD_CLIENT_ID
npm run build
npm start                 # starts the field guide site + the Discord bot
```

For auto-reload in development: `npm run dev`.

- The field guide runs at `http://localhost:3000` and Clover World at `http://localhost:3000/world`.
- Without `DISCORD_TOKEN`, the site still runs and the bot stays offline — useful for UI work. Use `DATABASE_URL=` when running locally so the Neon mirror stays clean.
- `npm run assets` rebuilds the pixel icon SVG/PNG files, emoji PNGs, fonts (Fraunces, DM Sans, JetBrains Mono, Silkscreen, DotGothic16) and the Three.js vendor files. The generated files are committed, so you do not need to run it to deploy.
- `npm run art` regenerates the low-poly art in `public/art/` (cat looks, office, house, mansion, duel poster, family portrait). Run it after changing items or the renderer.

### Discord Developer Portal setup

1. Create an application at <https://discord.com/developers/applications> and add a Bot.
2. On the **Bot** page:
   - Enable **Message Content Intent** (prefix commands, AutoMod, secret words in chat).
   - Enable **Server Members Intent** (welcome messages and autorole).
   - Copy the bot token into `DISCORD_TOKEN` (never commit it).
3. Copy the **Application ID** into `DISCORD_CLIENT_ID` (used for the invite link and Discord login).
4. Optional but recommended — enable Discord login for the website: in **OAuth2**, copy the Client Secret into `DISCORD_CLIENT_SECRET` and add the redirect `${PUBLIC_URL}/auth/callback`. Without this, players link with the one-time `link` code instead.
5. Generate a long random `SESSION_SECRET` (for example `openssl rand -hex 32`) and set it in the environment.
6. Invite the bot with the button on the site (`/invite` redirects there).
7. Slash commands register automatically on startup. Set `DEV_GUILD_ID` for instant updates in one test server.
8. On first login, Clover uploads its `clv_*` pixel emojis as application emojis. No extra setup needed.

---

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DISCORD_TOKEN` | yes | Bot token (Bot page → Reset Token). |
| `DISCORD_CLIENT_ID` | yes | Application / Client ID (invite link and Discord OAuth login). |
| `DISCORD_CLIENT_SECRET` | for Discord login | OAuth2 client secret. Add `${PUBLIC_URL}/auth/callback` as a redirect URL in the Developer Portal. If empty, the site uses one-time `link` codes only. |
| `SESSION_SECRET` | yes on Render | Long random string that signs website login sessions. |
| `PUBLIC_URL` | yes on Render | Public URL of the site, e.g. `https://clover.onrender.com`. Used for invite/about links, `link` codes and the OAuth redirect. |
| `PORT` | no | Web server port (Render sets this). Default `3000`. |
| `DEV_GUILD_ID` | no | Register slash commands in this guild instantly (development only). |
| `ADMIN_IDS` | no | Comma-separated Discord user IDs (reserved). |
| `DATABASE_URL` | recommended | Neon Postgres connection string (project **clover**, Singapore). Enables the cloud mirror and boot restore. Direct host + `?sslmode=require`. |
| `CLOUD_SYNC_SECONDS` | no | Seconds between automatic pushes to Neon. Default `20`. |
| `DEFAULT_PREFIX` | no | Default command prefix. Default `c?`. |
| `MARKET_TICK_MINUTES` | no | Minutes between market price ticks. Default `10`. |
| `EVENT_TICK_MINUTES` | no | Minutes between random live world events. Default `7`. |
| `LOTTERY_DRAW_HOURS` | no | Hours between lottery draws. Default `6`. |
| `LOTTERY_TICKET_PRICE` | no | Price of one lottery ticket. Default `250`. |
| `DB_PATH` | no | SQLite file path. Default `./data/clover.db`. |

---

## Deploy on Render

The repo includes a [`render.yaml`](render.yaml) Blueprint: one Web Service runs the field guide site **and** the Discord bot in the same process.

1. Merge this work into `main` and push to GitHub.
2. In Render: **New → Blueprint**, pick the repository, apply.
3. Fill in the variables marked `sync: false`: `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `SESSION_SECRET`, `PUBLIC_URL` (the service URL Render gives you) and `DATABASE_URL` (Neon → project **clover** → Connect → direct connection string with `sslmode=require`).
4. In the Discord Developer Portal → OAuth2 → Redirects, add `${PUBLIC_URL}/auth/callback` so "Log in with Discord" works.
5. After the first deploy, open `PUBLIC_URL` for the field guide and `PUBLIC_URL/world` for Clover World; `/api/health` shows the cloud sync status.
6. In your server, optionally set an event channel: `c?setevents #events` and a mod log: `c?setlogs #mod-logs`.

**Render notes**
- **Free plan:** the service sleeps after ~15 minutes without HTTP traffic (the bot sleeps too) and the disk is ephemeral. With `DATABASE_URL` set, Clover restores its database from Neon on boot, so players, companies, stocks and secrets survive deploys. A graceful stop flushes the latest data.
- **24/7 play:** switch to the Starter plan (or higher) and uncomment the disk block in `render.yaml`, then set `DB_PATH=/var/data/clover.db`.

---

## What is in the bot

### 🚀 Onboarding — `start`
- A 6-card interactive tour with buttons: welcome + starter kit, money day by day, work & build, market & auctions, Clover World (cat, room, family), play/pets/secrets, then done.
- **Starter kit (once per player):** 600 🍀, a Clover Coffee, a Lucky Clover Brew, a Clover Crate and a black tee (`fit_black`) for your cat.
- A player's first command also gets a one-time small prompt with a "Start the 30-second tour" button.
- Finishing or skipping marks the player as onboarded.

### 🎁 Rewards — `daily`, `weekly`, `monthly`
- **`daily`** (20h): base + streak + Luck + a small surprise roll. Refills energy. Day 7 of a streak gives a Clover Crate; day 1 gives a coffee.
- **`weekly`** (7 days): ~2,500+ 🍀 (scales with level and streak) plus a Clover Crate; every 4-week streak adds a Mystery Box.
- **`monthly`** (30 days): 12,000+ 🍀 plus 2 Clover Crates, a Mystery Box, a Four-Leaf Elixir and a Fortune Tonic; every 3-month streak adds a Golden Clover.
- Each reward keeps its own streak and timer. Missing the grace window resets that streak.

### 💼 Work & careers — `work`, `jobs`, `apply`, `quit`
- **45 jobs** across 7 career tracks and 25 workplaces — from Paper Round at Clover Post to Low-Poly 3D Artist, ML Engineer and Surgeon.
- **Real-time shifts:** clock in, wait 20–220 real seconds, clock in again to collect, then rest for the job's break. Shifts cost energy.
- **Shift grade (S/A/B/C):** Luck, Charisma and Stamina roll into a performance score. S pays ×1.20, A ×1.10, B ×1.00, C ×0.95.
- **Tips** come from Charisma (up to +15%, better on an S grade).
- **Reliability streak:** finish shifts regularly to earn up to +15% pay.
- **Promotions:** job XP raises your job level (+22% pay each) with badges and bonuses.
- **Small finds:** every shift can drop coffee, a crate, potions or a gold bar. Your pet can also bring a small gift.

### 🏢 Business — `biz`
- **25 industries** from Street Food Truck and Vintage Tech Repair to Streetwear Label, AI Research Lab and Aerospace Corporation. Revenue accrues in real time, stored up to 12 hours; upkeep, staff wages and incidents are settled when you collect. Your property tier adds a company revenue bonus of up to +15%.
- **Upgrades** up to level 10 (+35% revenue each), **branches** up to 8 (+45% revenue, +2 staff slots each), **hired staff** (+12% revenue each) and **real player employees** on an hourly wage paid at collect time.
- **Reputation** (0–100) moves revenue by up to ±10%. Collecting raises it; incidents drop it.
- **Marketing — `biz marketing flyer|radio|billboard`:** pay once for +8% / +15% / +25% revenue for 2 / 4 / 8 hours plus reputation. One campaign at a time.
- **Profit & loss — `biz report`:** revenue (base + campaign), upkeep split into operations and wages, net and margin, 12-hour projection, campaign status, recent business transactions and the industry lesson.
- **Incidents** can cut a collection by 20–40% unless a Guardian Shield absorbs them.

### 📈 Market — `market`, `stock`, `invest buy|sell`, `portfolio`, `news`
- **21 assets:** 14 stocks, 5 commodities (GOLD, OIL, WHEAT, COPPER, LITH) and 2 tokens (CLVC, MOON).
- Prices tick every 10 minutes with volatility, drift, headlines and world-event trends.
- Fractional shares, 1% fee, average-price tracking, unrealised and realised P&L. Owl's Insight potion reveals momentum.

### 🧪 Store, potions & attributes
- Timed potions: Lucky Clover Brew (+15 Luck), Four-Leaf Elixir (+35 Luck), Fortune Tonic (+25% gambling payouts), Haste Draught (faster shifts), Scholar's Tea (+50% XP), Owl's Insight, Silver Tongue Serum (+20 Charisma), Overtime Oil (+30% work pay), Greater Luck, Guardian Shield.
- Food restores energy. Tools give passive bonuses while owned. Crates and Mystery Boxes have weighted loot tables.
- Four attributes — Luck, Charisma, Intellect, Stamina — with 1 point per level (`train`). 25 achievements with rewards and equippable titles.

### 🎮 Games
- **Blackjack** (buttons: Hit, Stand, Double; 3:2 blackjack), **High-Low** with cash-out, **Roulette** (European wheel), **Slots**, **Coinflip**, **Dice**.
- **Trivia** (39 questions, 7 categories, speed bonus, a fact after each answer), **Fishing** at Clover Lake (9 catches, rare loot, rod bonus), **Clover Quest** (3 branching stories with multiple endings).

### 🐾 Companions, lottery, polls & small things
- **`pet`** — adopt a Clover Cat, Lucky Dog, Valley Fox or Pocket Dragon; feed and play (cooldowns, hunger decay) to level up. Each level pair gives passive Luck (+1 per 2 levels, max +15) and playing brings back cash or items.
- **`lottery`** — tickets at 250 🍀 grow the pool; a draw every 6 hours picks one ticket at random and pays 85% of the pool. If nobody bought a ticket, the draw waits.
- **`poll` / `wyr`** — button polls with up to 6 options, live bars, medals, vote changes and toggles stored in the database; 20 Would You Rather questions.
- **`fortune`**, **`8ball`**, `choose`, `rps`, `ship`, `roast`, `compliment`, `joke`, `avatar`, `roll`.

### 🤫 Secret words & narrator
- **7 secret words** are tracked per player. Say one **three times anywhere in chat** (whole words, any channel, even in one message) and it unlocks a one-time prize with a banner.
- Six are small prizes (cash, potions, crates, food). **The Vault Word** gives 5,000,000 🍀, a Golden Clover, 2 Gold Mine Claims, 3 Mystery Boxes, 2 Greater Luck potions, 500 XP, +10 permanent Luck and the title **The Chosen Clover**, plus a server-wide announcement.
- `codes` shows hints and your progress (`● ● ○ 2/3`). The words are listed in `src/data/secrets.ts`.
- **Narrator:** dry, sincere lines on rewards, shifts, bank trips, purchases, auctions, drops, pets, lottery, polls and fortune cookies. **20 rotating bot statuses** change every 50 seconds.

### 🏆 Leaderboards
- **8 categories:** `networth`, `level`, `workers`, `gamblers`, `traders`, `anglers`, `explorers`, `pets`.
- **2 scopes:** `global` and `server` (players active in this server, tracked in `guild_members`).
- Use `leaderboard`, `leaderboard traders server`, `leaderboard pets global`. Shows your own rank even below the top 10.
- API: `/api/public/leaderboard?category=traders&scope=server&guild=<id>&limit=10`.

### 🌍 Live world events
- Auctions (6-minute timer, Quick Bid button, NPC mystery bidder, refunds when outbid), **live chat drops** (cash stashes, crates, collectibles, golden clovers and traps fall in active channels — race with `grab` or the Grab button), `rain [count]` for admins, crew `heist` (start, join, split the loot), Flash Sale (-30% store), Clover Festival, Gold Rush, Sector Boom, Market Panic, Pickpocket (bank is safe).
- Announcements go to the channel set with `setevents`; event embeds get a matching pixel emoji reaction.

### 🛡️ Moderation
- `kick`, `ban`, `unban`, `timeout`, `warn`, `warnings`, `clearwarn`, `purge`, `slowmode`, `lock`, `unlock`, `addrole`, `removerole`, `nick`.
- **AutoMod** per server: invites, links, spam, bad words, ALL CAPS, mention limits — deletes, warns in channel and logs to the mod log.
- `welcome` (banner with `{user}`, `{server}`, `{count}`), `autorole`, `setlogs`, `setevents`, per-server prefix.

---

## Clover World

### The low-poly cat & wardrobe
- `look` (aliases `cat`, `character`, `customize`, `wardrobe`) posts a rendered digicam portrait of your cat **with live controls**: a select menu of your owned cosmetics, Fur ◀ ▶, Mood, Surprise me, Take all off, and a link to the website. Every click re-renders the image in the channel.
- 8 slots — `hair`, `hat`, `headphones`, `outfit`, `shoe`, `face`, `accessory`, `back` — and **60 wearables**: y2k, goth, punk, cute, Frutiger Aero, unisex everyday and respectful cultural pieces (Festival Happi Coat, Hanbok-Inspired Day Dress). Faces are 2D drawings on low-poly models (smile, starry, wink, shy, smug). 10 fur colours are free to switch.
- `equip <item>` / `unequip <slot>` (aliases `wear`, `dress`, `takeoff`) or the website wardrobe.
- `shop cosmetics` sells clothes and furniture.

### Homes, offices & mansions
- `office` (aliases `room`, `desk`, `home`, `house`, `mansion`, `property`) renders your space with your cat inside and shows bonuses, placed furniture and the next upgrade.
- **8 tiers:** Studio Nook → Clover Loft → Old Town Office → High Street Studio → Clover Tower Floor → Clover Suburb House → Aero Glass Villa → Clover Hills Mansion. Each adds company revenue (up to +15%), staff slots and furniture slots; `office upgrade` charges and immediately posts a photo of the new place. Houses and mansions come with a sofa and kitchen, and big tiers show a city skyline through the window.
- **18 furniture pieces**, **11 themes** (Mint Tile, Cream & Paper, Digicam Green, Butter Evening, Lavender Dusk, Midnight Blue, Aero Gloss, Y2K Chrome, Goth Noir, Punk Concrete, Sakura Soft). Commands: `office place <item>`, `office remove <item>`, `office theme <id>`, `office name <name>`.

### Life, love & battles
- `marry @user` (5,000 🍀, button to accept), `divorce` (2,500 🍀), `adopt @user` (level 5+, up to 3 children), `disown`, `family [@user]` (shows the tree and a rendered **family portrait**), `hug` / `pat` / `cuddle`.
- `duel @user [bet]` — a friendly cat duel; the other player accepts with a button, both cats fight for honour and an optional zero-sum bet (50–25,000 🍀); a versus poster is posted with the result. Your outfit adds style power.
- `rizz @user` — instant rizz battle poster in pink and sky blue; charm, luck and style decide who wins the room.

### Collectibles & trading
- 18 collectibles with their own live value curves (`collect`, `collect buy`, `collect sell`, `collect info`) — gold bullion follows the live GOLD price, plus vintage digicams, AI chips, plush prototypes and more. 2% marketplace fee.
- `trade @user give <amount|item|collectible> want <...>` — the other player accepts with a button. Auctions also sell collectibles and special lots.

### The playable city on the website — `/world`
- A Three.js city: central plaza with a clover fountain, ten named shops around it (Clover Cafe, Digicam, Pixel Arcade, Oddities, Wardrobe, Clover Bank, Aero Cola, Y2K Mart, Music Box, Bakery), City Hall clock tower, outer houses, a mansion on the hill, trees, lamps, benches, floating aero bubbles and spinning clover pickups.
- Walk with **WASD / arrow keys / on-screen D-pad**, drag to look, scroll to zoom. Enter the green **YOUR ROOM** arch at City Hall (or press `E`) to step into your own 3D room.
- Tabs: **Explore**, **Dress up** (slots, fur swatches, owned items), **Room** (themes, furniture placement, rename, upgrade), **Shop** (wearables and furniture).
- **Discord linking:** `link` in Discord gives a one-time 6-character code to enter on `/world`; or use **Log in with Discord** when OAuth is configured. Linked changes save straight to your Discord account. Guests can walk the city and preview looks locally.
- The 3D cat is built from low-poly shapes in the browser with the same 2D face textures, outfits and colours as the Discord renders.

### The field guide site — `/`
- Soft Y2K × Frutiger Aero design: warm paper, glossy gradient window bars, pixel labels (Silkscreen), DotGothic16 card titles, Fraunces display type, digicam hero frame, ticker, polaroid galleries, live collectibles table, and the full command book built from the live registry.
- 30 pixel icons, a pixel clover mark and favicons; a live strip of real counts appears only when players exist.
- `GET /dashboard` redirects to the field guide. API: `/api/health`, `/api/public/stats`, `/api/public/leaderboard`, and the Clover World API in `src/web/api.ts`.

### Documentation
- [`docs/`](docs/README.md) holds the goals, the user's prompts verbatim, our understanding, the live plan, architecture, handoff guide, design guide, skills playbooks for Claude, and the changelog.
- [`CLAUDE.md`](CLAUDE.md) is the short entry point for Claude Opus/Sonnet.

### Icon & font credits
- **Pixel icons:** [Pixelarticons](https://pixelarticons.com) by Gerrit Halfmann, MIT licence (`public/icons/LICENSE-pixelarticons.txt`).
- **Emoji PNGs:** rendered from the same icons at 128px into `assets/icons/emoji/`; uploaded on startup as Discord application emojis `clv_<name>` (fallback to Unicode when unavailable).
- **Fonts:** Fraunces, DM Sans, JetBrains Mono, Silkscreen, DotGothic16 — SIL Open Font License (via `@fontsource` packages).
- **3D:** Three.js (MIT) for the browser world.

---

## Command cheat sheet

| Area | Commands |
| --- | --- |
| Economy | `balance` `daily` `weekly` `monthly` `profile` `bank` `deposit` `withdraw` `pay` `rob` `loan` `credit` `shop` `buy` `sell` `inventory` `use` `effects` `attributes` `train` `achievements` `title` `stats` `leaderboard` |
| Collect & trade | `collect view` `collect buy` `collect sell` `collect info` `trade` |
| World & life | `look` `equip` `unequip` `office view` `office upgrade` `office place` `office remove` `office theme` `office name` `link` `marry` `divorce` `adopt` `disown` `family` `hug` `duel` `rizz` |
| Work | `work` `jobs` `apply` `quit` |
| Business | `biz create` `biz info` `biz collect` `biz report` `biz marketing` `biz upgrade` `biz branch` `biz hire` `biz fire` `biz hireuser` `biz fireuser` `biz staff` `biz rename` `biz sell` `biz list` `biz industries` `biz quit` |
| Market | `market` `stock` `invest buy` `invest sell` `portfolio` `news` |
| Gambling | `slots` `coinflip` `dice` `roulette` `blackjack` `highlow` `lottery` |
| Games | `trivia` `fish` `quest` |
| Events | `events` `auction` `bid` `grab` `rain` `heist` |
| Valley life | `pet` `lottery` `poll` `wyr` `fortune` `codes` `8ball` `choose` `rps` `ship` `roast` `compliment` `joke` `avatar` `roll` |
| Utility | `start` `help` `ping` `prefix` `setprefix` `invite` `serverinfo` `userinfo` `about` `uptime` |
| Moderation | `kick` `ban` `unban` `timeout` `warn` `warnings` `clearwarn` `purge` `slowmode` `lock` `unlock` `addrole` `removerole` `nick` `automod` `welcome` `autorole` `setlogs` `setevents` |

Run `c?help` or `/help` in Discord for the full generated list (with pixel category icons) and `c?help <command>` for usage.

---

## Project structure

```
src/
  index.ts              Bot + scheduler + field guide entry point
  config.ts             Environment configuration
  db.ts                 SQLite schema and helpers (node:sqlite)
  types.ts              Row types
  lib/                  Embed theme, banner/card canvas art, command framework, registry, interactions,
                        state helpers, narrator lines, app emoji helper (emojis.ts)
  data/                 Items, jobs, industries, stocks, trivia, quests, achievements, pets, secret codes,
                        pixelIcons.ts (icon registry)
  systems/              Market simulation, business math + marketing, live events/auctions, AutoMod,
                        leaderboards, modifiers, cheats, pets, lottery, polls, onboarding, cloudSync
  commands/             All command modules (economy, work, business, market, events, gamble, games, fun,
                        utility, moderation, community, pets, lottery, onboarding, collect, trade, life,
                        world, duels)
  data/offices.ts       wear slots, fur colours, 8 property tiers, 11 themes, 18 furniture pieces
  systems/avatarView.ts interactive `look` payload + button/select handlers
  systems/games.ts      duel scoring, style points, duel payout
  systems/offices.ts    offices, equip/unequip, furniture placement
  lib/lowpoly.ts        software 3D renderer: cat, room, battle poster, family portrait
  scripts/              buildAssets.ts (icons/fonts/three vendor/favicons), buildArt.ts (public/art), deployCommands.ts
  web/                  Express server, API + OAuth (api.ts, auth.ts), field guide + world page (pages.ts)
public/                 site.css, world.css, world.js, art/ (low-poly PNGs), vendor/three/, icons/, fonts/, favicons
docs/                   goals, prompts, understanding, plan, architecture, handoff, design, skills, changelog
CLAUDE.md               entry point for Claude Opus/Sonnet
assets/icons/emoji/     19 rendered PNGs uploaded as Discord application emojis
assets/fonts/           Poppins fonts for generated PNG banners and profile cards (SIL OFL)
render.yaml             Render Blueprint
```

## Notes

- **Security:** never commit `.env`, tokens or secrets. If a token was shared in a screenshot or chat, reset it in the Discord Developer Portal and update the Render environment variable.
- **Economy data** is shared per Discord user across servers; prefix, AutoMod, welcome and channel settings are per server.
- **Neon sync:** when `DATABASE_URL` is set, Clover creates the mirrored tables in Neon on boot, restores from Neon if local SQLite is empty, pushes changed tables every `CLOUD_SYNC_SECONDS` in one transaction, and flushes on `SIGTERM`/`SIGINT`. Sync status and errors appear in `/api/health` under `cloud`. If Neon is unreachable at boot, the bot keeps running on local SQLite.
- **Application emojis:** uploaded once per application from `assets/icons/emoji/`. If upload fails (for example missing permissions), every command falls back to its Unicode emoji automatically.
- **Slash commands** are global by default and can take a while to appear the first time; set `DEV_GUILD_ID` for instant updates.
