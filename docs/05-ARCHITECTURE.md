# 05 · Architecture and operations

## Live drops, rain and heists (`src/systems/drops.ts`)

- `noteMessageForDrops(message)` runs on every human message in `index.ts` before command parsing. It records the channel in `activeChannels` (flushed to kv `active_channels` by `eventsTick`), then rolls a drop with probability `1/CHAT_DROP_CHANCE` (default 130), minimum `CHAT_DROP_MIN_SECONDS` (75s) per guild and only when the channel has no open drop.
- Drop kinds: `stash` (cash 1,200–5,200), `crate` (random item), `collectible` (rarity-weighted), `clover` (cash 6,000–15,000), `trap` (fine 350–1,400). Rows live in `world_events` with `type='drop'` and JSON `data` (`kind`, `reward`, `guildId`, `channelId`, `messageId`, `slots`, `claims[]`, `rainId?`, `world`). Buttons use `drop:grab:<id>` (legacy `drop:grab` still works).
- `claimDrop(user, {channelId, guildId, dropId})` picks the drop in the user's channel first, then guild, then a single global drop; rain drops (`rainId`) allow one parcel per user across the rain. `spawnRain` posts 1–10 parcels (command `rain` needs Manage Server; auto rain uses the most recent active channel).
- **Heists**: `world_events` rows `type='heist'` with JSON (`guildId`, `channelId`, `hostId`, `stake`, `pot`, `players[]`, `status`, `messageId`). `startHeist`/`createHeist` charges the host, `joinHeist` charges each joiner (button `heist:join:<id>` or `heist join`), `processHeists` settles in `eventsTick` (refund if <2 crew; odds 42% + 11% per extra member up to 88%; success pays each stake back from the pot + an equal share of the loot, with the remainder to the first crew members). Each heist is re-read inside the settle loop and marked `done` before any payout or await, so overlapping settle calls cannot pay it twice; the only new Clover is the loot (2,500–6,000 + 800 per crew) and the row's original `ends_at` is left untouched.
- Scheduler: `spawnRandomEvent` now picks auctions, world drops, auto rain, auto heist, market shocks, festival, flash sale, robbery (weights in `events.ts`).

## Stack

- **Runtime:** Node.js 24 (`>=22.13`), TypeScript, ESM (`"type": "module"`), `tsc` build to `dist/`.
- **Discord:** discord.js v14. One process runs both the bot gateway client and the Express website.
- **Database:** SQLite via built-in `node:sqlite` (`DB_PATH`, default `./data/clover.db`); schema in `src/db.ts → initSchema()`, additive migrations via `ensureColumn`. Optional **Neon Postgres** mirror (`DATABASE_URL`) via `src/systems/cloudSync.ts`.
- **Website:** Express 5, server-rendered HTML from `src/web/pages.ts`, static files from `public/` under `/static`, fonts under `/fonts` (also `public/fonts`).
- **Images (server):** `@napi-rs/canvas` + custom software 3D renderer `src/lib/lowpoly.ts` (no WebGL).
- **Images (browser):** Three.js `0.188.0`, vendored at `public/vendor/three/three.module.js` + `three.core.js`, imported as an ES module by `public/world.js`.
- **Fonts:** Fraunces, DM Sans, JetBrains Mono, Silkscreen, DotGothic16 (all OFL, copied into `public/fonts/`). Pixel icons: Pixelarticons (MIT) in `public/icons/`.

## Process layout

```
src/index.ts
  ├─ init DB, cloud sync, market, event loops
  ├─ Discord client (commands, buttons, select menus → lib/interactions.ts)
  └─ startWebServer()  (src/web/server.ts → Express app)
src/web/server.ts
  ├─ GET /            → sitePage()      (field guide, src/web/pages.ts)
  ├─ GET /world       → worldPage()     (3D city shell)
  ├─ registerApi(app) (src/web/api.ts: JSON API + /auth/*)
  ├─ /static → public/, /fonts → public/fonts
  └─ /invite, /api/health, /api/public/stats, /api/public/leaderboard
```

Without `DISCORD_TOKEN` the bot stays offline and the website still runs (used for local UI work).

## Key files

| Area | Files |
| --- | --- |
| Commands | `src/commands/*.ts` (registered via `register()`; all imported in `src/commands/index.ts`). New this phase: `world.ts` (`look`, `equip`, `unequip`, `office`, `link`), `duels.ts` (`duel`, `rizz`), `life.ts` (`marry`, `divorce`, `adopt`, `disown`, `family`, `hug`), `collect.ts`, `trade.ts`. |
| Command plumbing | `src/lib/registry.ts` (prefix + slash generation), `src/lib/command.ts` (`CommandCtx`, `resolveUserId`), `src/lib/interactions.ts` (button/select router), `src/lib/componentActions.ts` (trade/marry buttons), `src/lib/theme.ts` (`embed`, `C`, `fmt`), `src/lib/emojis.ts` (`ce`, `ceBtn`). |
| Game data | `src/data/items.ts` (items, cosmetics, furniture-as-items), `src/data/offices.ts` (wear slots, fur colours, property tiers, themes, furniture defs), `src/data/collectibles.ts`, `jobs.ts`, `industries.ts`, `achievements.ts`, `pets.ts`, … |
| Systems | `systems/offices.ts` (offices, equip/unequip, furniture), `systems/avatarView.ts` (`buildLookPayload`, `handleLook`), `systems/games.ts` (`stylePoints`, `runDuel`, `settleDuel`, `duelQuip`), `systems/relations.ts`, `systems/collectibles.ts`, `systems/collectValue.ts`, `systems/trading.ts`, `systems/events.ts` (auctions/drops), `systems/business.ts` (office bonus wired in), `systems/onboarding.ts` (6-card tour + starter kit incl. `fit_black`), `systems/state.ts` (users, inventory, money, stats, netWorth). |
| Renderer | `src/lib/lowpoly.ts`: `renderCatPng`, `renderOfficePng`, `renderBattlePng`, `renderFamilyPng`, `renderCatTest`. |
| Website server | `src/web/server.ts`, `src/web/pages.ts`, `src/web/api.ts`, `src/web/auth.ts`. |
| Browser world | `public/world.js`, `public/city.js` (city layout module, v14+), `public/world.css`, `public/site.css`, art in `public/art/`. |
| Art / asset build | `src/scripts/buildArt.ts` (`npm run art`), `src/scripts/buildAssets.ts` (`npm run assets`). |

## Database tables (SQLite)

`users`, `guilds`, `warnings`, `companies`, `employees`, `stocks`, `holdings`, `world_events`, `auctions`, `market_news`, `transactions`, `guild_members`, `secret_codes`, `pets`, `lottery_tickets`, `polls`, `poll_votes`, `kv` — plus new: `collections` (collectible holdings), `relationships` (directional spouse/parent rows), `offices` (tier, name, wall, floor, furniture JSON), `link_codes` (one-time 6-char web login codes), `web_sessions` (hashed session tokens). `auctions` got a `qty` column. `cloudSync.ts` mirrors the new tables too.

User state worth knowing:
- `users.inventory` JSON: `{ itemKey: qty }` for all items, cosmetics, furniture.
- `users.stats` JSON: counters + `web_name`, `cat_happy` (0/1 mood flag), etc.
- `offices` row is created lazily by `ensureOffice(userId)` (default Studio Nook, theme `mint_tile`).

## Discord command mechanics

- Every command has prefix (`c?`, per-guild) and slash support. `slash: { options | subcommands }` builds the slash payload.
- `look` posts `buildLookPayload()` (embed with `attachment://banner.png` + select menu + buttons + link button). Custom IDs:
  - `look:wear:<uid>` — StringSelectMenu, value = item key; toggles that item in its slot.
  - `look:fur:<uid>:-1|1` — cycle fur palette.
  - `look:mood:<uid>` — toggle `cat_happy`.
  - `look:random:<uid>` — random fur + random owned items per slot.
  - `look:clear:<uid>` — remove all wearables.
  - All handlers verify `i.user.id === uid`, re-render and `i.update(...)` the same message (10-minute interaction token limit applies to the message buttons).
- `duel` stores `kv['duel_prop_<targetId>'] = { from, bet, at }` (15 min TTL). Accept button `game:accept_duel:<fromId>` → `acceptDuel()` in `commands/duels.ts` → `runDuel` → `settleDuel` → edits message with poster. Declining `game:decline_duel:<fromId>` clears the offer.
- `rizz @user` resolves instantly, generates a poster with `runDuel({ colors: pink/blue })`, updates stats (`rizz_wins`, `rizz_losses`, `rizz_battles`).
- `family [@user]` renders tree lines + `renderFamilyPng` (self, spouse, up to 3 children).
- `office` aliases: `room`, `desk`, `home`, `house`, `mansion`, `property`. `upgradeOffice` charges wallet, updates tier, then `showOffice` renders the new room image.
- `link` writes a one-time code to `link_codes` (10 min) and replies ephemerally with the code + buttons to `/world` and (if OAuth configured) `/auth/login`.

## Website API (`src/web/api.ts`)

| Method & path | Auth | What it does |
| --- | --- | --- |
| `GET /api/world/catalog` | none | Wearables, furniture, themes, tiers, furs, slots (from data files). |
| `GET /api/me` | cookie optional | `{ loggedIn, oauth }` or profile: user (name, wallet, bank, level, title, fur, furColor, equipped, inventory), office (name, tier, wall, floor, furniture, slots, bonus, next), family counts, collection value. |
| `POST /api/link` | none | `{ code }` → redeem one-time code, set `clv_sid` httpOnly cookie, return `mePayload`. |
| `POST /api/logout` | cookie | Clear session + cookie. |
| `GET /auth/login` | none | Redirect to Discord OAuth2 authorize (needs `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`) or `/world?login=link`. |
| `GET /auth/callback` | none | Validate state cookie, exchange code, create/fetch user, set web name, create session → `/world?welcome=1`. |
| `POST /api/avatar` | session | `{ fur?, equipped: { slot: key|null } }`; fur free; items must be owned and fit slot. |
| `POST /api/office` | session | `{ wall?, floor?, name?, furniture?: string[] }` → `setOfficeDesign` (validates themes, slots limit, owned furniture). |
| `POST /api/office/upgrade` | session | `upgradeOffice(u)`. |
| `POST /api/shop/buy` | session | `{ key, qty }` for `item.type === 'cosmetic'` only; charges wallet, adds item. |
| `POST /api/world/pickup` | session | City clover pickup: pays 5 🍀, logs `city_pickup`, increments `city_pickups`. In-memory rate limit: 1 per 2.5 s and 150 per hour per user (429 otherwise). Returns `{ ok, reward, ...mePayload }`. |

Auth (`src/web/auth.ts`): cookie `clv_sid`, session token hashed (scrypt/sha) into `web_sessions`; OAuth state stored in a short-lived cookie. Cookies are added with `res.append` (never `setHeader`, which would overwrite the state cookie). The OAuth URL uses `prompt=consent`, because `prompt=none` fails with `consent_required` for first-time logins. `SESSION_SECRET` signs/peppers cookies.

## Browser world (`public/world.js`)

Single ES module, no bundler. Sections:
1. State + helpers (`api`, `toast`, `currentLook`, `esc`).
2. Three.js setup: renderer (shadows PCFSoft, Neutral tone mapping), scene + fog, perspective camera, hemisphere + sun + fill light, gradient sky dome with sun glow and drifting clouds, and a sky environment map (`PMREMGenerator`) for reflections.
3. City builder: `buildCity()` calls `buildCityLayout(ctx)` from `public/city.js` (all blocks, buildings, landmarks, street props, cars, pickups, bubbles; seeded RNG only — see the "City layout module" below) and then `addNpcs()`. The v14 grid replaced the old ring-road city; `buildCityLegacy()` is dead code kept in the file. Shared helpers used by the layout live in `world.js`: `part`, `mat` (`opts.smooth` toggle), `shade`, `rng`, `G.sph/sphLow/cyl16`, cached `makeFacadeTexture`, `addBuilding` (accepts `seed`), `addTree`, `addLamp`, `addBench`, `addTrafficLight`, `addBusStop`, `addFlag`, `makeCar`, `ringPoint`, `addCollider`, `makeGlowTexture`, `doorPos`, `setWater`. Colliders carry `{ hw, hd, ry, hy }` (rotation + roof height); cars loop the two lanes of the ±42 side avenues (`ringPoint(h, s)` at h = 39.5 and 44.5).
4. Canvas-textured **signs** via `makeSignTexture()` (Silkscreen text, windows, awning, door) and **2D faces** via `faceTexture(shape)` (sleepy, smile, star, wink, shy, smug — with eye glints, pink nose and ω mouth) drawn on a transparent 512×420 canvas, mapped onto a plane in front of the low-poly head (`MeshBasicMaterial`, `depthWrite:false`).
5. `buildCatModel(look, opts)`: procedural Toro-style cat (smooth-shaded sphere head 0.88 × 0.76 × 0.78 with jowl cheeks, cone ears with peach inner ear, thin whiskers, smooth torso with belly patch, pivoted arms/legs, smooth tail, paws, shoes, outfits, hair shapes, hats, headphones, glasses, accessories, back items, soft contact shadow). Root scale is 0.82 (town cats pass their own `opts.scale`). Returns group with `userData.body`, `userData.head` and `userData.limbs` (`arms`, `legs`, `tail`) for walk/idle animation (`animateCatLimbs`).
6. Town cats (`addNpcs`): 8 cats (Mochi, Biscuit, Soba, Pepper, Udon, Tofu, Yuzu, Mikan) with seeded fur + catalog hat/headphones/accessory; each walks a sidewalk or park path segment (`a` ↔ `b`) and has 3 lore lines. `nearestNpc()` finds the cat within 2.8 m; `interact()` checks the room door (< 1.5 m) first, then the nearest cat, then the door within 3 m.
7. Room: `buildRoomShell(theme)` (checker floor, walls, window with sky and clouds, poster, pendant lamp, round rug, baseboards), `buildRoomFurniture()` (all 18 furniture spots + default sofa/kitchen for tier ≥ 5), `refreshRoom()`, point light `roomLight`.
8. Game loop `tick()`: bubbles, drifting clouds, pond water bobbing (`waterMesh.userData.baseY ?? 0.035`), pickup spin/pulse, side-avenue cars (smooth yaw), town cats strolling + limb swing, sparkle particles (`burstSparkles` on pickup), movement (WASD/arrows/dpad, room bounds vs rotated city colliders), cat facing + walk bob + limb swing, pickup collection (`claimClover()` → `POST /api/world/pickup` for linked players; guests get a link prompt; respawn 26s), `E` interaction, `P` digicam photo (`takePhoto()` download), camera follow/orbit/zoom with building avoidance (`cameraBlocked()`), `drawMini()` every 0.12 s, render.
9. Side panel renderers: `explorePanel`, `dressPanel`, `roomPanel`, `shopPanel`, `loginCard`; event delegation `bindSideEvents`; actions (`doLink`, `setFur`, `setEquip`, `buy`, `setTheme`, `toggleFurn`, `saveRoomName`, `upgradeOffice`, `logout`) call the API and re-render.
10. Boot: fetch catalog + `/api/me`, wait for fonts (`document.fonts.load`), `buildCity()`, `drawMini()`, resize observer, URL params (`welcome`, `login=link|error`), OSD clock, hide loader, expose `window.__cloverWorld` (includes `cityStats: window.__cloverCityStats`).

URL params: `/world?welcome=1`, `/world?login=link|error`. Assets: `/static/art/*.png`, `/static/world.js?v=17` (imports `/static/city.js?v=17`), `/static/world.css?v=5`, `/static/site.css?v=3`. **Bump `?v=` in `pages.ts` (and the `city.js?v=` import in `world.js`) when editing css/js so browsers reload them.**

### City layout module (`public/city.js`)

`buildCityLayout(ctx)` is the v14 street-grid city. It uses **only seeded RNG** (`rng(seed)`; no `Math.random`), so the city is identical on every load. It returns `{ blocks, park: [11,-64.5,32,-52], pond: [17.5,-57.6,5.2,3.1], landmarks: [[x,z,color]×5], door: [21.5,-8.0], buildings, cars, pickups, colliders }`; `buildCity()` stores this in `window.__cloverCityStats`, and `drawMini()` reads it.

Layout numbers: main avenues 12 m wide at x/z = 0; side avenues 10 m wide at ±42; 5 m sidewalks on every block edge; blocks from `XS = [[-67,-49.5],[-34.5,-8.5],[8.5,34.5],[49.5,67]]` (16 blocks); buildings sit in the 6..11 / 32..37 / 47..52 m bands. Inner quarters: Marunouchi/City Hall (NE, clock tower, bank, flower, offices), Shibuya (SE, CLOVER 109 round tower, cafe, wardrobe, arcade), Chinatown (SW, pagoda, lanterns, plaques, tea house), Akihabara (NW, 22 m GAME TOWER, electronics shops). Outer ring: flats, offices, shops, towers (CLOVER TOWER 27 m), Clover Park in the north block (pond, red bridge, pavilion, cherry trees, ducks) and the walled Clover Hills Mansion in the SW corner. `decorate`, `fillRow`, `fillOuter`, `vsign`, `plaqueTex`, `billboardTex`, `vendingTex` add the street detail; `onAnyRoad` / `freeAt` keep colliders, pickups and paths off roads. The minimap canvas lives in the `/world` page (`#minimap` in `src/web/pages.ts`).

## 24/7 keep-alive

Render's free web service sleeps after 15 minutes without HTTP traffic (which also stops the bot). `.github/workflows/keepalive.yml` is a GitHub Actions scheduled workflow (`*/5 * * * *`) that curls `https://clover-5s2o.onrender.com/api/health`; the repo is public so this costs no Actions minutes. Scheduled workflows only run from the default branch, so merge the branch into `main` for the ping to start. Switching the Render service to the Starter plan (and attaching the disk) is the paid alternative for guaranteed 24/7.

## Renderer (`src/lib/lowpoly.ts`) notes

- Geometry primitives push flat-shaded faces (`addBox`, `addEllipsoid`, `addCylinder`, `addCone`, `addOcta`, `addQuad`), transformed by cat `Base {pos, scale, yaw}` and drawn with painter's sort via `makeProject`.
- `buildCat(equipped, base, happy)` builds body + cosmetics from `ITEMS[key].shape/color`; `drawCatFace` draws eyes/mouth/blush/glasses/shades as 2D vector strokes, aware of `face` slot shape (`smile`, `star`, `wink`, `shy`, `smug`).
- `renderCatPng` → square digicam portrait (820px default; accepts `size`, `bg`, `name`, `title`, `happy`).
- `renderOfficePng` → wide interior (1040×760) with theme walls/floor, window + skyline for tier ≥ 4, default sofa/kitchen for tier ≥ 5, furniture spots, cat, room badge without emoji, digicam overlay.
- `renderBattlePng` → 1100×780 versus poster (two tilted cat cards from `renderCatPng(size:520)`, VS badge, score pills, winner ribbon).
- `renderFamilyPng` → row of up to 5 cat cards on warm paper (W ≥ 960, H 640).
- Fonts for canvas: `assets/fonts/Poppins-*.ttf` registered as `CloverLP`, `CloverLPSemi`, `CloverLPBody` in `ensureFonts()`.
- `npm run art` regenerates `public/art/` (hero-cat, cat-bamboo, cat-goth, cat-punk, cat-y2k, cat-kawaii, cat-street, office, house, mansion, battle, family). Run it after changing items/renderer defaults.

## Build and run

```bash
npm install                 # dependencies needed for build/run
npm run build               # tsc → dist/
npm start                   # bot + site on PORT (default 3000)
npm run dev                 # tsx watch
npm run assets              # icons, emoji PNGs, fonts (incl. Silkscreen/DotGothic16), three vendor
npm run art                 # regenerate public/art/*.png
```

Local website test without touching Neon or Discord:

```bash
DATABASE_URL= DB_PATH=./data/world-test.db PORT=3000 PUBLIC_URL=http://localhost:3000 \
DISCORD_TOKEN= CLIENT_ID= CLIENT_SECRET= SESSION_SECRET=devsecretdevsecret1234 \
node dist/index.js
```

(The reserved preview port for this chat is **3000**; `cloud_show_dev_server` rejects other ports.)

## Environment variables

| Variable | Needed for | Notes |
| --- | --- | --- |
| `DISCORD_TOKEN` | bot online | Never commit. Reset if leaked. |
| `DISCORD_CLIENT_ID` | invite link, OAuth | Application ID. |
| `DISCORD_CLIENT_SECRET` | OAuth login | Add redirect `${PUBLIC_URL}/auth/callback` in the Developer Portal. |
| `PUBLIC_URL` | links, invite, OAuth redirect | Public https URL on Render; `http://localhost:3000` locally. |
| `SESSION_SECRET` | web session/cookie signing | Long random string in production. |
| `DATABASE_URL` | Neon mirror | Leave empty for local tests. |
| `DB_PATH` | SQLite file | `./data/clover.db` default. |
| `PORT` | website port | Default 3000. |
| `CLOUD_SYNC_SECONDS`, `DEFAULT_PREFIX`, `MARKET_TICK_MINUTES`, `EVENT_TICK_MINUTES`, `LOTTERY_DRAW_HOURS`, `LOTTERY_TICKET_PRICE`, `DEV_GUILD_ID`, `ADMIN_IDS` | tuning / dev | See `.env.example`. |

## Deployment (Render + Neon)

- `render.yaml` blueprint builds with `npm ci --include=dev && npm run build`, starts `npm start`, health check `/api/health`.
- Set secret env vars in Render dashboard (marked `sync: false`): `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `SESSION_SECRET`, `PUBLIC_URL`, `DATABASE_URL`.
- Free plan sleeps; attach the disk block for persistence or rely on Neon restore-on-boot.
- Generated static files (`public/art`, `public/vendor`, `public/fonts`, `public/icons`) are committed, so Render does not need `npm run art` at build time.

## Known limitations / gotchas

- `GET /api/me` returns static tier art in the room panel instead of the player's rendered room (planned `/api/me/photo`).
- `public/world.js` is a large single module with no build step; keep functions small and rerun a browser check after edits.
- Browser caching: `public/` is served with `maxAge: '1h'`; bump `?v=` in `pages.ts` when you change CSS/JS.
- Collectible quotes depend on `Date.now()` (time-based curves); prices in tests vary by the hour.
- `look` message controls stop working after 10 minutes (Discord interaction token lifetime); rerun `look`.
- World guest mode shows all cosmetics for preview but cannot save; the preview look is local only.
- `data/world-test.db`, `data/smoke.db`, `data/mkuser.mjs` and screenshots in `data/` are local dev artifacts (gitignored). `scripts/smoke.mjs` is the committed offline smoke test (`npm test`).
