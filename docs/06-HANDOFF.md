# 06 · Handoff — continuing Clover with Claude

Last updated: **2026-12-24**, at commit `a115039` (Clover World v14).
This is the complete handoff. It tells you what exists, where it lives, what is checked, what is open, and how to keep going.

## 1. What Clover is

**Clover** is one Node process that runs a Discord economy/life bot **and** a website:

- **Discord bot** (discord.js v14, TypeScript, ESM): ~106 commands (prefix `c?` + slash), jobs, companies, market, collectibles, live chat drops/rain/heists, auctions, trading, marriage/family, homes/offices, duels, rizz battles.
- **Server-side image renderer** (`src/lib/lowpoly.ts`, no GPU): digicam-framed PNGs of the Toro Inoue-style cat (portraits, rooms/houses/mansions, duel/rizz posters, family portraits).
- **Website** (Express 5, server-rendered): field guide at `/` and **Clover World** at `/world` — a walkable Three.js 3D city with a dense Tokyo/Chinese street grid, your cat in 3D, wardrobe, shop, your room, clovers, 8 town cats and a minimap. Linked to Discord by OAuth or a one-time `link` code.
- **Data:** SQLite (`node:sqlite`) as the working store; Neon Postgres (`DATABASE_URL`) as the durable mirror and boot restore.

The user's goals are in `docs/01-GOALS.md`. Their words are in `docs/02-PROMPTS.md`. Art direction is `docs/07-DESIGN.md`.

## 2. Status at handoff (2026-12-24)

| Item | Value |
| --- | --- |
| Repo | `zekethecutie/Clover` (public GitHub) |
| Working branch | `freebuff/132bdd9c4fe8c7e7989da4a2` |
| Latest commit | `a115039` — "Rebuild Clover World as a dense Tokyo/Chinese street-grid city with minimap and Toro polish." |
| Open PR | PR #1 against `main` (https://github.com/zekethecutie/Clover/pull/1) — not merged |
| Live site | https://clover-5s2o.onrender.com (`/`, `/world`, `/api/health`) |
| Render service | `clover` (id `srv-dcl4qhnavr4c73ehtdf0`), free plan, Singapore, auto-deploys this branch |
| Cloud mirror | Neon Postgres project `clover` |
| Build / smoke | `npm run build` and `npm test` pass (checked again at handoff) |
| Bot | Online on Render in **limited mode** (privileged intents still off) |
| 24/7 keep-alive | `.github/workflows/keepalive.yml` exists; the `*/5` schedule only runs after it is merged to `main` |

The user's latest direction: **move development to Claude and completely polish everything.** See §8 for the open list in priority order.

## 3. Read these, in this order (~15 minutes)

1. `docs/01-GOALS.md` — why the project exists.
2. `docs/02-PROMPTS.md` — the user's words, verbatim.
3. `docs/03-UNDERSTANDING.md` — the shared reading and assumptions.
4. `docs/04-PLAN.md` — done / gaps / how to reach each item.
5. `docs/05-ARCHITECTURE.md` — stack, files, DB, API, env vars, deploy, pitfalls.
6. `docs/07-DESIGN.md` — Toro Inoue × Y2K × Frutiger Aero tokens and rules.
7. `docs/08-SKILLS.md` — playbooks: add a cosmetic, furniture, command, renderer/3D edits, checks.
8. `docs/09-CHANGELOG.md` — what each session did and checked.
9. This file — orientation, city facts, traps, next steps.

## 4. First commands

```bash
npm install                    # node_modules is not kept in checkpoints
npm run build                  # tsc -> dist/
npm test                       # offline systems + renderer smoke (uses ./data/smoke.db)
```

Run the site locally **without** Discord or Neon (always clear `DATABASE_URL` so local tests never touch Neon):

```bash
DATABASE_URL= DB_PATH=./data/world-test.db PORT=3000 PUBLIC_URL=http://localhost:3000 \
DISCORD_TOKEN= CLIENT_ID= CLIENT_SECRET= SESSION_SECRET=devsecretdevsecret1234 \
node dist/index.js
```

- Open `http://localhost:3000/` (field guide) and `http://localhost:3000/world` (3D city).
- WebGL is required. If renderer creation fails, the loader shows a message.
- `window.__cloverWorld` exposes `{ renderer, scene, camera, state, player, npcs, cars, colliders, pickups, cityStats }` for browser checks.
- To test logged-in flows locally, seed a user + `link` code with a small node script importing `dist/db.js` and `dist/lib/state.js` (`db.initSchema()` first), then type the code in the `/world` login card.

## 5. Repository map

```
docs/                      handoff, goals, prompts, plan, architecture, design, skills, changelog
CLAUDE.md                  rules for AI assistants (read before editing)
README.md                  user-facing readme
render.yaml                Render blueprint (free plan, health check /api/health)
.github/workflows/         keepalive.yml (cron ping to /api/health)
src/
  index.ts                 boot: DB, cloud sync, market/events loops, Discord client, web server
  config.ts                env parsing
  db.ts                    SQLite schema (additive migrations via ensureColumn)
  commands/                19 modules, registered in commands/index.ts
    world.ts               look, equip, unequip, office, link
    duels.ts               duel, rizz          |  games.ts: trivia, fish, quest (DO NOT overwrite games.ts)
    life.ts                marry, divorce, adopt, disown, family, hug, pat
    collect.ts, trade.ts, business.ts, economy.ts, events.ts, fun.ts, gamble.ts, lottery.ts,
    market.ts, moderation.ts, onboarding.ts, pets.ts, utility.ts, work.ts, community.ts
  systems/                 game rules: state, offices, avatarView, games, relations, collectibles,
                           collectValue, trading, events, drops, business, market, lottery, polls,
                           leaderboard, onboarding, pets, automod, modifiers, cloudSync, cheats
  data/                    items.ts (all items + 60 wearables + furniture items), offices.ts
                           (WEAR_SLOTS, FURS, OFFICE_TIERS, OFFICE_THEMES, FURNITURE), collectibles,
                           jobs, industries, achievements, pets, quests, secrets, stocks, trivia, fun
  lib/                     lowpoly.ts (software 3D renderer), registry.ts (prefix+slash), command.ts,
                           interactions.ts + componentActions.ts (buttons/selects), theme.ts, emojis.ts,
                           narrator.ts, format.ts, banner.ts, rng.ts, slash.ts, state.ts, time.ts
  web/                     server.ts (Express), pages.ts (HTML for / and /world), api.ts (JSON API +
                           /auth/*), auth.ts (cookies, sessions, OAuth)
  scripts/                 buildArt.ts (npm run art), buildAssets.ts (npm run assets), deployCommands.ts
public/
  world.js                 browser world (Three.js, no bundler, ~2540 lines) — imports city.js
  city.js                  v14 city layout module, exports buildCityLayout(ctx) (~800 lines)
  world.css, site.css      styles (cache-busted with ?v= in pages.ts)
  art/, icons/, fonts/, vendor/three/   committed generated assets
scripts/smoke.mjs          offline smoke test (npm test)
assets/fonts/              Poppins TTFs for the server canvas renderer
```

Counts (verified from source on 2026-12-24): 60 wearables across 8 slots (hair 8, hat 10, headphones 5, outfit 14, shoe 5, face 5, accessory 7, back 6), 10 fur colours, 8 property tiers, 18 furniture pieces, 11 themes, 5 collectibles, 45 jobs, 25 industries.

## 6. Clover World v14 — city facts

All layout lives in `public/city.js → buildCityLayout(ctx)`. `world.js → buildCity()` passes helper functions in `ctx` and stores the returned stats in `window.__cloverCityStats`. **The layout uses only seeded RNG — no `Math.random` — so every reload is identical.** The old ring-road builder is dead code kept as `buildCityLegacy()` in `world.js`; do not add to it.

- **Grid, in world units = metres.** x = east, z = south. Main avenues are 12 m wide at x = 0 and z = 0; side avenues are 10 m wide at x = ±42 and z = ±42. Sidewalks are 5 m wide on every block edge. The walkable city is 134 m × 134 m (±67) with a tree belt outside; `collides()` rejects `|x| > 67.5 || |z| > 67.5`, `cameraBlocked()` uses `> 95`.
- **Blocks:** `XS = [[-67,-49.5],[-34.5,-8.5],[8.5,34.5],[49.5,67]]` on both axes → 4 × 4 = 16 blocks. Outer blocks have lot inset 2.5; inner blocks have 21 × 21 lots (11..32). Building fronts sit at the 6..11 / 32..37 / 47..52 bands, so every building has a sidewalk in front.
- **Four inner quarters:**
  - NE / Marunouchi (21.5, −15.1): City Hall + clock tower, CLOVER BANK, FLOWER, offices, courtyard. Landmark dot `#f3dfa6`.
  - SE / Shibuya (21.5, 21.5): round silver "CLOVER 109" tower (15.5 m), CLOVER CAFE, WARDROBE, PIXEL ARCADE, AERO COLA, MUSIC BOX, KARAOKE, PURIKURA. Dot `#f2a9c4`.
  - SW / Chinatown (−21.5, 21.5): four-tier pagoda, red lanterns, gold-on-red plaques, TEA HOUSE, DUMPLING, HERBS, JADE, LANTERN, BOOKS, SILK, MARKET. Dot `#e0554f`.
  - NW / Akihabara (−21.5, −21.5): GAME TOWER (22 m, stacked neon signs, spinning star), Y2K MART, ODDITIES, TECH REPAIR, GADGET, STUDIO, CAMERA, ANIME, MANGA, PC SHOP. Dot `#8fd0e6`.
- **Outer ring:** 10 mixed blocks of flats, offices, shops and towers (CLOVER TOWER 27 m, PIXEL HEIGHTS, SKY OFFICES, AERO TOWER, BROADCAST, Y2K PLAZA, HARBOR HOTEL, KITA HOTEL, ...).
- **Clover Park** sits in the north block (2,0): lot x 11..32, z −64.5..−52; pond at (17.5, −57.6) rx 5.2 rz 3.1, red arched bridge, hexagonal pavilion at (28.1, −57.6), cherry trees, stone lanterns, benches, 3 ducks. `stats.park = [11,-64.5,32,-52]`, `stats.pond = [17.5,-57.6,5.2,3.1]`.
- **Clover Hills Mansion** is a walled estate in the SW outer corner at (−59.2, 58.25). Dot `#c9b6e4`.
- **Your room door:** the green `YOUR ROOM` arch is at `(21.5, 0, −8.0)` on the City Hall sidewalk. The player spawns at `(17.8, 0, −8.0)` facing east (π/2). `interact()` (`E`) checks the door (< 1.5 m) **before** the nearest cat so the door always works; Mochi walks at z = −7.2 so she does not pass through the arch.
- **Street detail:** 94 buildings (cached facade textures), vertical kanji signboards (DotGothic16), plaques, red lanterns, tile eaves, noren, neon front billboards, AC units, balconies, vending machines, ~50 lamps, sidewalk trees, 36 traffic lights (4 per intersection × 9 intersections), crosswalks on every approach, lane dashes, manholes, 2 bus stops, City Hall flags.
- **Cars:** 10 cars loop the two lanes of the ±42 side avenues using `ringPoint(h, s)` (inner lane h = 39.5 clockwise, outer lane h = 44.5 counter-clockwise). They never drive the main avenues or sidewalks.
- **Clover pickups:** 38. Linked players get 5 🍀 per pickup via `POST /api/world/pickup` (rate limit 1 per 2.5 s, 150/hour); guests get the local counter plus a link prompt. Respawn 26 s.
- **Town cats:** 8, built by `addNpcs()` in `world.js` with fur + catalog hat/headphones/accessory, each with 3 lore lines (`E` to talk): Mochi (cream, City Hall sidewalk z = −7.2), Biscuit (butter, Shibuya z = 8.0), Soba (ash, Akihabara z = −8.0), Pepper (mochi, Chinatown z = 8.0), Udon (sky, Shibuya x = 8.0), Tofu (white, x = −8.0 west), Yuzu (lavender, park path z = −62.6), Mikan (cocoa, x = 35.0).
- **Minimap:** `<canvas id="minimap" class="minimap" width="320">` in the OSD (top-right), drawn by `drawMini()` every 0.12 s and on boot: blocks, avenues, park + pond, the 5 landmark dots, door, visible pickups, town cats, player arrow + "N".
- **Cat:** `buildCatModel()` root scale 0.82; smooth sphere head (0.88 × 0.76 × 0.78), jowl cheeks, hips, smooth torso/limbs/tail/paws, resized ears/whiskers/face plane, hats, hair and headphones. `G.sph` (22×16 sphere), `G.sphLow`, `G.cyl16`; `mat(color, opts)` supports `opts.smooth`.
- **Colliders:** carry `{ hw, hd, ry, hy }` (half width/depth, rotation, roof height). `world.js` debug stats from the last browser check: 94 buildings, 10 cars, 38 pickups, 285 colliders, 8 NPCs; audit found 0 colliders on roads, 0 pickups on roads or in colliders, 0 NPCs on roads, spawn free.

### Cache-busting rule (important)

`public/` is served with `maxAge: 1h`. When you edit `world.js`, `city.js` or a CSS file:

- Bump `world.js?v=17`, `world.css?v=5`, `site.css?v=3` in `src/web/pages.ts` as needed.
- Bump the `city.js?v=17` import at the top of `public/world.js` **together** with `world.js?v=`.
- Rebuild, restart the server, and load `/world` with the new URL so the browser does not use cached modules.

## 7. How it is wired

- **One process:** `src/index.ts` starts DB, cloud sync, market/event loops, the Discord client and `startWebServer()`. Without `DISCORD_TOKEN` the bot stays offline and the website still runs.
- **Website routes** (`src/web/server.ts`): `GET /` → field guide, `GET /world` → world shell, API + `/auth/*` from `api.ts`, `/static` → `public/`, `/fonts` → `public/fonts`, `/invite`, `/api/health`, `/api/public/stats`, `/api/public/leaderboard`.
- **API highlights:** `GET /api/world/catalog`, `GET /api/me`, `POST /api/link`, `POST /api/logout`, `POST /api/avatar`, `POST /api/office`, `POST /api/office/upgrade`, `POST /api/shop/buy`, `POST /api/world/pickup`, `GET /auth/login`, `GET /auth/callback`. Full table in `docs/05-ARCHITECTURE.md`.
- **Auth:** cookie `clv_sid`; session tokens hashed into `web_sessions`; `link` codes in `link_codes` (10 min, single use); OAuth state cookie. Cookies use `res.append`; OAuth uses `prompt=consent`.
- **DB tables:** `users`, `guilds`, `warnings`, `companies`, `employees`, `stocks`, `holdings`, `world_events`, `auctions`, `market_news`, `transactions`, `guild_members`, `secret_codes`, `pets`, `lottery_tickets`, `polls`, `poll_votes`, `kv`, `collections`, `relationships`, `offices`, `link_codes`, `web_sessions`. Neon mirror in `systems/cloudSync.ts`.
- **Env vars (names only, never values):** `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID`, `PUBLIC_URL`, `SESSION_SECRET`, `DATABASE_URL`, `DB_PATH`, `PORT`, `CLOUD_SYNC_SECONDS`, `DEFAULT_PREFIX`, `MARKET_TICK_MINUTES`, `EVENT_TICK_MINUTES`, `LOTTERY_DRAW_HOURS`, `LOTTERY_TICKET_PRICE`, `DEV_GUILD_ID`, `ADMIN_IDS`. All Discord/Neon values are already set in Render → Environment. `.env` exists locally (gitignored) — never print or commit it.

## 8. Open work, in priority order

The user asked for a **complete polish** with Claude. Nothing here is done yet unless marked.

1. **Turn the deployment into clean 24/7.**
   - Merge PR #1 into `main` so the keep-alive schedule runs and Render can deploy from `main` (`render.yaml` says `branch: main`, but the live service currently deploys the freebuff branch). Check `/api/health` stays `ok:true` over 24 h.
   - Remind the user: enable **MESSAGE CONTENT INTENT** and **SERVER MEMBERS INTENT** in the Discord Developer Portal → Bot (full features: prefix commands, automod, drops, secret codes, autorole, welcome). Add the OAuth redirect `https://clover-5s2o.onrender.com/auth/callback` in Developer Portal → OAuth2. Reset any token ever shared in chat/screenshots.
2. **Live Discord pass (never done — no token was available in the dev VM).** Invite the bot, run `/start`, `c?help`, `look` (select menu + every button), `duel @user 100` (accept), `rizz @user`, `office upgrade` (image), `family` (portrait), `collect`, `trade`, `grab`/drop, `rain`, `heist`. Fix what looks off.
3. **Clover World polish (the user's main ask).**
   - *City depth:* enterable shop interiors, shop keepers, a small quest/story chain for the town cats, fast travel, visible day/night or lighting mood, more landmark fidelity (e.g. Shibuya crossing details, Chinatown gate, mansion gates/garden).
   - *Graphics:* toon-soft fur shading instead of flat-shaded low-poly, richer building facades and shopfront detail, better sky/clouds, ambient details (signals cycling, pedestrians, pigeons, window lights).
   - *Toro cat:* closer to the original look — softer fur, clothes with folds/trim/layering, more faces; check the smooth head does not clip hats/hair.
   - *Gameplay:* co-op / multiplayer (see other players' cats), duels at the park, daily errands, collectible hunt; review pickup placement and reward pacing; mobile HUD overlap audit (screen widths down to ~360 px).
   - *Map:* verify the minimap matches the city after any layout change; consider zoom/full map.
4. **Website room photo.** `GET /api/me/photo` (session → `renderOfficePng`) so the room panel and site show the player's real room, not tier art.
5. **Real tests.** Move the offline checks in `scripts/smoke.mjs` into `test/` with `node:test`, keep `npm test` green, add CI.
6. **Onboarding wizard** on `/world` (name cat, pick fur, first outfit, first coins); smarter deep links from Discord to `/world`.
7. **Cosmetics growth:** glasses slot, ear shapes, tails, wings variants, seasonal drops, limited auction cosmetics, outfit patterns, couple items; expand respectful "inspired" cultural fashion (Ao Dai-inspired top, Kilt-inspired plaid, Dashiki-inspired tunic — described as inspired, never as costumes).
8. **Docs:** keep `09-CHANGELOG.md` and `04-PLAN.md` current every session; paste new user prompts verbatim into `02-PROMPTS.md`.

## 9. What was checked and what was not

Checked before handoff (see `docs/09-CHANGELOG.md` for details):

- `npm run build` and `npm test` pass.
- Cloud-browser check of `/world` at `world.js?v=17`: 0 page errors; 94 buildings, 10 cars, 38 pickups, 285 colliders, 8 NPCs, minimap rendered; layout audit clean; pickup, `E` chat, room enter/exit, walking work; screenshots in `shots/world-v14-*.png` (local only, `shots/` is gitignored).
- Render prod: `/api/health` → `ok:true`, `bot:true`, cloud ready; `/world` serves `world.js?v=17` and `world.css?v=5`; `/static/city.js` returns 200.

Not checked:

- Brand-new render state after the docs commit (docs only — no code changed).
- Logged-in pickup inside the browser UI, digicam download (`P`) in a real browser, mobile layout, real Discord client, real GPU smoothness (the cloud browser uses software WebGL at ~3 fps).
- OAuth end-to-end in production (the redirect is not yet registered in the Developer Portal).

## 10. Traps and gotchas

- **Never echo, copy or commit secrets.** Ask the user to set env vars in Render or `.env`. Tokens from screenshots/chat are not used and should be reset.
- **Always prefix local tests with `DATABASE_URL=`** so Neon stays clean.
- **`node_modules` is not kept in checkpoints** — run `npm install` after a restore.
- **Do not overwrite `src/commands/games.ts`** (trivia/fish/quest). Duel/rizz live in `duels.ts`.
- **No emoji in canvas-rendered labels** (Poppins has no emoji glyphs → tofu boxes). UI emoji in embeds/HTML are fine.
- **Cache-bust both version tags** (`pages.ts` and the `city.js?v=` import in `world.js`) when editing world files; browsers hold `/static` files for 1 h.
- **`city.js` must stay deterministic** — use the seeded `rng(seed)` helper, never `Math.random`.
- **`buildCityLegacy` in `world.js` is dead code.** Edit `city.js` and the helpers in `world.js` instead.
- **`collides()` bounds are ±67.5 and `cameraBlocked()` 95.** New buildings/props need `addCollider` calls; pickups and NPC paths must stay off roads and out of colliders (the layout has `onAnyRoad` and `freeAt` helpers for that).
- **Room door wins over town cats** in `interact()`; keep the door check first.
- **`look` buttons expire after ~10 min** (Discord interaction token); the user reruns `look`.
- **Collectible prices depend on `Date.now()`** — test numbers vary by the hour.
- **Guest mode** on `/world` previews all cosmetics locally but cannot save until linked.
- **Fonts/vendor:** `/static/...` for `public/`, `/fonts/...` for fonts. Fonts are Fraunces, DM Sans, JetBrains Mono, Silkscreen, DotGothic16.
- **`npm run art`** rewrites committed `public/art/*.png` — run it after renderer/item changes and look at the PNGs. **`npm run assets`** rewrites icons, emoji PNGs, fonts and Three.js vendor files.
- **Render free plan sleeps after 15 min without HTTP traffic** (bot sleeps too); keep-alive needs the merge to `main`, or use the Starter plan + disk (`render.yaml` has the commented disk block).
- `data/` and `shots/` are local, gitignored dev artifacts.

## 11. Git and ship notes

- Commit style: 1–2 sentence "why" message, then:
  `🤖 Generated with Freebuff` / `Co-Authored-By: Freebuff <noreply@freebuff.com>`
- Any push to `freebuff/132bdd9c4fe8c7e7989da4a2` triggers a Render auto-deploy. Watch `/api/health` after pushing.
- Previous milestone before this phase: `0845149`. This phase's commits: `8cb97e6` → `337e912` → `86ec151` → `a115039`.
- For GitHub work from the Freebuff client use `cloud_git`; never ask for a GitHub token.

## 12. Definition of done

- [ ] It matches the Y2K / Toro Inoue / Frutiger Aero direction in `docs/07-DESIGN.md`.
- [ ] It works in Discord (renders / buttons / wallet changes once) **or** in the site/3D and saves correctly.
- [ ] It is respectful (unisex; cultural pieces "inspired") and has clear error paths.
- [ ] `npm run build` passes; `npm test` passes; browser checks done on port 3000 for UI; PNGs inspected when art changed.
- [ ] `docs/09-CHANGELOG.md` updated; `docs/04-PLAN.md` updated when scope changes; new prompts pasted verbatim into `docs/02-PROMPTS.md`.
- [ ] No secrets in files, commits or chat.
