# 09 · Changelog

## 2026-12-24 — Documentation pass and Claude handoff

No code changes. The user is moving development to Claude for a complete polish pass and asked to document everything and write the handoff.

### Docs
- `docs/06-HANDOFF.md` rewritten as the complete handoff: live status (commit `a115039`, branch, PR #1, Render/Neon, keep-alive), read order, first commands, repo map, Clover World v14 facts (grid coordinates, quarters, park, mansion, door/spawn, cars, pickups, town cats, minimap, cat model, collider audit), cache-busting rule, wiring (routes, API, auth, tables, env var names), open work in priority order, checked vs not checked, traps, git notes, definition of done.
- `docs/05-ARCHITECTURE.md`: browser-world section updated for the v14 split (`buildCity()` → `city.js`, dead `buildCityLegacy()`), smooth cat model, 8 town cats, room-door-first `interact()`, new `tick()` items, and a new "City layout module" subsection with the layout numbers and `window.__cloverCityStats` shape.
- `docs/07-DESIGN.md`: city section updated to the v14 grid (quarters, park, mansion, street detail, 10 side-avenue cars, 8 town cats, 38 pickups, minimap, road/sidewalk/water colours).
- `docs/03-UNDERSTANDING.md`: "city" section and clover-pickup assumption updated; added a handoff note (grid city, parks never on road crossings, deterministic layout, polish agenda).
- `docs/02-PROMPTS.md`: added the handoff request verbatim as Latest; the v14 prompt moved to History.
- `docs/04-PLAN.md`: added "Handoff to Claude" section at the top with the working agenda; refreshed the "Where we are" line, the park duel idea and the town-cat list.
- `CLAUDE.md`, `docs/08-SKILLS.md`: corrected the old ring-road wording and pointed at the handoff and `city.js` rules (`rng()` only, no `Math.random`, `onAnyRoad`/`freeAt`, `addCollider`).

### Checked
- `npm run build` and `npm test` pass (no code changed since `a115039`).
- Counts (60 wearables, 10 furs, 8 tiers, 18 furniture, 11 themes) re-checked from source; version tags, Render branch and keep-alive workflow re-read.
- Not checked: nothing else changed; the new docs commit itself was not deployed to Render.

## 2026-12-24 — Clover World v14: dense street-grid city (Tokyo / China districts), map, Toro polish

### City layout (`public/city.js` NEW + `public/world.js`, now `world.js?v=17`, `city.js?v=17`, `world.css?v=5`)
- The plaza/fountain in the middle of the road crossing is gone. The city is now a real street grid: main avenues 12 m wide at x/z = 0, side avenues 10 m wide at ±42, 5 m sidewalks on every block edge, 16 blocks (4 × 4) inside a 134 m × 134 m city with a tree belt around the edge.
- New `public/city.js` exports `buildCityLayout(ctx)` and builds all blocks, buildings, landmarks, street props, cars, pickups and bubbles with seeded RNG only (no `Math.random` in the layout, so every reload is identical).
- Four inner quarters: North-east civic **Marunouchi** block (City Hall with clock tower, CLOVER BANK, FLOWER, offices, courtyard), South-east **Shibuya** block (CLOVER CAFE, WARDROBE, PIXEL ARCADE, AERO COLA, MUSIC BOX, KARAOKE, PURIKURA + round silver department tower "CLOVER 109"), South-west **Chinatown** block (TEA HOUSE, DUMPLING, HERBS, JADE, LANTERN, BOOKS, SILK, MARKET + four-tier pagoda), North-west **Akihabara** block (Y2K MART, ODDITIES, TECH REPAIR, GADGET, STUDIO, CAMERA, ANIME, MANGA, PC SHOP + 22 m GAME TOWER with stacked neon signs and spinning star).
- Outer ring: 10 mixed blocks of apartments, offices, shops and towers (CLOVER TOWER 27 m + star, PIXEL HEIGHTS, SKY OFFICES, AERO TOWER, BROADCAST, Y2K PLAZA, HARBOR HOTEL, KITA HOTEL, ...), **Clover Park** north of City Hall (pond, arched red bridge, hexagonal pavilion, cherry trees, stone lanterns, benches, 3 ducks) and the walled **Clover Hills Mansion** estate in the south-west corner.
- Dense street detail: 94 buildings with facade-cached textures, vertical kanji signboards (DotGothic16: ラーメン, カラオケ, 電気, 珈琲, 薬, 本 ...), gold-on-red Chinese plaques, red lanterns, upturned tile eaves, noren curtains, neon front billboards, air-conditioner units, apartment balconies, vending machines, ~50 lamp posts, sidewalk trees, 36 traffic lights on all 9 intersections, crosswalks on every approach, lane dashes, manhole covers, 2 bus stops, City Hall flags.
- `YOUR ROOM` arch moved to the City Hall sidewalk at (21.5, -8.0); the player spawns on the sidewalk in front of City Hall facing east; `E` checks the door before a walking cat so the door always works. Mochi walks at z = -7.2 so she does not pass through the arch.
- Cars (10) loop the two lanes of the ±42 side avenues (inner lane 39.5 clockwise, outer lane 44.5 anti-clockwise) and never drive the main avenues or sidewalks.
- NEW **minimap** canvas (`#minimap`, top-right): blocks, avenues, park + pond, 5 landmark dots, room arch, clover pickups, the 8 town cats and a rotating player arrow with "N".
- Toro cat model: smooth-shaded sphere head (0.88 × 0.76 × 0.78), bigger jowl cheeks, smooth torso/limbs/tail/paws, resized ears, whiskers, face plane and every hat/hair/headphone piece to fit the bigger head.
- Town cats: 8 now (Mochi, Biscuit, Soba, Pepper, Udon, Tofu, Yuzu, Mikan) with hats/headphones/accessories from the catalog, new lore lines for the districts, routed along the new sidewalks and park path.
- Sidebar Explore copy and hint bar updated; `window.__cloverWorld.cityStats` exposes the layout stats for checks.

### Checked
- `node --check public/city.js public/world.js`, `npm run build`, `npm test` pass.
- Cloud browser `/world` at `world.js?v=17`: zero page errors; 94 buildings, 10 cars, 38 pickups, 285 colliders, 8 NPCs, minimap rendered; 529 draw calls / 21.6k triangles.
- Layout audit in the browser: 0 colliders on roads, 0 pickups on roads, 0 pickups inside colliders, 0 NPCs on roads, spawn point free.
- Gameplay in the browser: teleport pickup → `localPicked: 1` + link toast; `E` near Mochi → Mochi lore toast; `E` at the arch → room enters, `E` again → back outside; `W` walks the cat; minimap arrow moves.
- Screenshots: `shots/world-v14-spawn.png`, `world-v14-west.png`, `world-v14-east.png`, `world-v14-south.png`, `world-v14-china.png`, `world-v14-park.png`, `world-v14-room.png`.
- Not checked: logged-in pickup in the browser, digicam download, mobile layout, real Discord client.

## 2026-12-24 — 24/7 keep-alive, accurate city layout, real city gameplay

### Deployment
- Render deploy `dep-dcm9bs8ae00c73cjf1l0` live (triggered with the API to wake the sleeping free service). Render env now has `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID`, `PUBLIC_URL`, `SESSION_SECRET`, `DATABASE_URL` (values not copied anywhere).
- **24/7 keep-alive:** added `.github/workflows/keepalive.yml` — a public-repo GitHub Actions schedule pings `https://clover-5s2o.onrender.com/api/health` every 5 minutes, so the free Render web service (which sleeps after 15 minutes without HTTP traffic) stays awake with the bot. Scheduled workflows only run from the default branch, so merge this file into `main` to switch the schedule on. Alternative for guaranteed 24/7: switch Render to the Starter plan.

### Clover World layout accuracy (`public/world.js`, now `world.js?v=13`)
- **City Hall no longer sits on a road:** the N-S avenue now runs south from the plaza and stops at a paved City Hall forecourt; a short service road sits behind City Hall. Lane dashes, crosswalks and the sidewalks were redrawn to match (crosswalks now span the full road width).
- **Pond park moved** from the NE shop block (where it overlapped Flower and Tech Repair) to the NE outer corner at (44, 44), with hand-placed trees, two benches and the ducks.
- **Houses moved off the ring road and the south avenue** (now at ±44,±24 and ±24,±44); the mansion hill moved to (-50, 50) clear of the ring road; trees that stood on the road were removed.
- **Bus stop** now sits on the south avenue sidewalk; **YOUR ROOM arch** moved onto the City Hall forecourt and is walk-through (its blocking collider was removed).
- **Cars only drive the ring road**: 4 inner-lane cars one way, 4 outer-lane cars the other way, turning the square loop with smooth yaw; the plaza, fountain and avenues stay car-free. Cars leave the baked sun shadow map and carry a soft blob shadow instead.
- **Colliders now match rotated buildings/props** (rotated-box test) and carry a roof height, so the follow camera pulls in when a building is in the way instead of clipping inside it (verified at yaw 1.57 / pitch 0.5: camera stays outside).

### Clover World gameplay
- **Clover pickups now pay 5 🍀** for linked players via new `POST /api/world/pickup` (rate limit: 1 per 2.5 s, 150 per hour per user; writes a `city_pickup` transaction and `city_pickups` stat). Guests still see the local counter plus a prompt to link; wallet and header update instantly.
- **Town cats (NPCs):** Mochi, Biscuit, Soba and Pepper stroll the sidewalks with name tags and swing limbs; walk up and press `E` to chat (each has 3 lore lines). `E` also enters your room at the arch; the mobile `E` button uses the same logic.
- **Digicam photos:** press `P` to save the current view as a 1280px PNG with REC / ISO / date bracket frame and `CLOVER WORLD` watermark.
- **Toro cat model:** scale 1.12 → 0.82 (now fits the doors and streets), slimmer torso, bigger rounder head, taller ears with peach inner ear, wider-set sleepy eyes, shorter arms/legs, short upright tail, face plane forward.
- Side panel copy and hint bar updated; `window.__cloverWorld` now also exposes `npcs`, `cars`, `colliders`, `pickups` for checks.

### Checked
- `node --check public/world.js`, `npm run build`, `npm test` all pass.
- Local API test: seeded a session, `POST /api/world/pickup` → `{ok:true, reward:5}` with wallet 300 → 305; immediate second call → 429; no cookie → 401.
- Cloud browser (`/world`, 1440×900): zero page errors; loaded `world.js?v=13`; 4 NPCs, 8 ring cars (inner 32.6 / outer 35.4 lanes), 130 colliders, 18 pickups; teleport pickup → `localPicked: 1` with link prompt toast; `E` near Mochi → lore toast; camera at yaw 1.57 / pitch 0.5 stays out of all colliders. Screenshots: `shots/world-v12-desktop.png`, `shots/world-v12-cityhall.png`, `shots/world-v12-cat-front.png`.
- Not checked: logged-in pickup inside the browser UI, digicam download in a real browser, mobile layout, Discord bot message features (privileged intents still off).

## 2026-12-23 — Discord bot startup fix
- Cause: the bot requested privileged intents (Message Content, Server Members) that were not enabled in the Discord Developer Portal, so `client.login` failed with "Used disallowed intents" and the bot stayed offline even though `DISCORD_TOKEN` was set.
- Fix: `src/index.ts` now tries login with the full intent set and, on a disallowed-intents error, retries with only `Guilds` + `GuildMessages`, so the bot and the web dashboard come online. Message-based features (prefix commands, automod, drops, secret codes, autorole, welcome) are skipped while the privileged intents are off.
- Clear log message added telling how to enable the two privileged intents for full features.
- Docs: added a "Known issues & gaps" section to `docs/04-PLAN.md` listing world layout bugs, cat model, fashion, lore/onboarding, linking and bot items. No other code changes. / work log

Newest at the top. One entry per session or meaningful change: what was done, what was checked, what remains.

## 2026-12-23 — Bigger living city, full-screen world, Toro polish, login fix

### Changed
- **Bigger, livelier Clover World** (`public/world.js`, now `world.js?v=11`):
  - Town grew from one plaza to a ring-road city: two main avenues, an outer ring road, sidewalks, lane dashes and crosswalks, centre plaza with compass star, and a pond block (lily pads, rocks, three bobbing ducks). Walking area radius 41 → 70.
  - **Buildings:** 23 shops (10 inner landmarks + 8 middle-ring shops such as Ramen, Flower, Books, Vinyl, Studio, Gym) + City Hall with a clock tower whose hand turns + 8 outer towers (glass, stepped towers with beacon lights and rooftop signs, civic) + 9 houses with shutters, chimneys, porches, hedges + the Clover Hills Mansion on a grassy hill. New facade textures with window rows, lit windows, flower boxes, shop glass, awnings and sign boards; roof signs; plinths, roof lips, chrome corner fins; neon trims on Pixel Arcade, Music Box, Vinyl and towers.
  - **Street life:** 8 pastel cars driving the avenues, cycling traffic lights at the plaza, waving flags, a bus stop, more lamps/trees (incl. pink blossom trees), flowers, bubbles and 30 clover pickups over the bigger map.
  - **Toro cat:** larger round head (0.78 × 0.61 × 0.65), chubby cheeks, bigger ears with peach inner ear, wider-set bigger sleepy eyes, smaller pink nose, smaller ω mouth, shorter arms/legs with paws, shorter upright tail, face plane moved forward so it never clips.
  - **Performance:** static sun shadow baked once (`shadowMap.autoUpdate = false`, 1536 map, ±36 area), lighter bubbles with shared geometry, fewer lamps/trees/flowers/dashes, pixel ratio cap 1.75. `window.__cloverWorld` debug handle for checks.
- **Full-screen world UI** (`src/web/pages.ts`, `public/world.css?v=4`): the 3D stage now fills the whole page under the top bar; the customise panel is a slide-over drawer (opens with ☰ Customize or Dress up/Room/Shop tabs, closes with ✕, backdrop, Esc or Explore). Added a full-screen button. Removed the old 50/50 split and mobile stacked layout.
- **Login fixes** (`src/web/auth.ts`): Discord OAuth now sends `prompt=consent` instead of `prompt=none` (no more `consent_required` failures), and cookies use `res.append` so the state cookie is cleared instead of being overwritten by the session cookie; malformed cookies no longer throw.

### Deployed
- Commit `8cb97e6` pushed to `freebuff/132bdd9c4fe8c7e7989da4a2`; Render deploy `dep-dclt0i8u01pc73eflut0` live on `https://clover-5s2o.onrender.com`. `/api/health` → `ok:true`, cloud ready ("In sync with Neon"), `bot:false` (still no Discord env vars). `/world` serves `world.js?v=11` and `world.css?v=4`.

### Checked
- `npm run build` passes; `npm test` passes.
- Login: seeded a link code on the local DB, `POST /api/link` returned 200 with a `clv_sid` cookie and `GET /api/me` returned the logged-in profile; `/auth/login` without Discord creds redirects to `/world?login=link`. OAuth itself was not tried (no Discord creds).
- Cloud browser on `/world` (1440×900): no JS errors; stage fills 1440×838, drawer starts closed, opens on Customize/Dress up, Explore closes it; screenshots in `shots/world-v11-*.png`. Draw calls ≈440, ≈13k triangles. The cloud browser runs software WebGL (~3 fps there), so smoothness on a real GPU was not measured.
- Bot activation and OAuth login were **not** tested end to end: Render still has no Discord env vars (checked the service env list: only `PUBLIC_URL`, `SESSION_SECRET`, `DATABASE_URL` and misc settings).

## 2026-12-23 — 3D look upgrade, heist fix pushed and deployed

### Changed
- **Heist fix pushed and live:** commit `e7d3a2e` on `freebuff/132bdd9c4fe8c7e7989da4a2`; Render service `clover` (`srv-dcl4qhnavr4c73ehtdf0`) deployed it (deploy `dep-dclkjkhbfp9c739moh7g`, status `live`).
- **Render env:** `PUBLIC_URL` set to `https://clover-5s2o.onrender.com` and a Render-generated `SESSION_SECRET` added. `DISCORD_TOKEN`, `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` are still empty. Secrets pasted in chat/screenshots were not used: save them in Freebuff → Settings → Project settings → Secrets (or Render → clover → Environment) and reset the leaked bot token first.
- **Clover World 3D graphics** (`public/world.js`, now `world.js?v=8`):
  - Neutral tone mapping and a procedural sky environment map for glossy glass, water and aero gear. Deeper sky gradient, sun glow sprite, 12 drifting cloud sprites, retuned lights and fog.
  - Richer ground colours; animated fountain spouts and canal shimmer. Clover pickups have heart-shaped lobes, a glow halo and pulse, and a sparkle burst when collected.
  - **Toro cat model:** bigger round head, cheek fluff, pink nose, eye glints and ω mouth on the 2D face, thin whiskers, egg-shaped body with belly patch, stubby arms with paws, two-segment wagging tail and a soft contact shadow. Arms, legs and tail swing while walking and idle.
  - **Room:** window shows a gradient sky with clouds; round rug with ring and baseboards added.
  - Default camera distance 9.2 → 7.6, dress-up zoom 6.4 → 5.4, so the cat fills more of the view.

### Checked
- `npm run build` passes; `npm test` passes.
- Local site on port 3000: `/` and `/world` return 200; walked the city and the room in the cloud browser (preview tab, 1280×800) with no JS errors. Screenshots saved in `shots/` (not committed).
- Render `/api/health` returned 200: `ok:true`, `cloud.ready:true` ("In sync with Neon"), `bot:false` (no Discord credentials).

## 2026-12-22 — Heist settlement fix

### Changed
- **`processHeists`** (`src/systems/drops.ts`) now re-reads each expired heist inside the settle loop and marks it `done` (JSON data update only; the original `ends_at` is not touched) **before** any payout or channel send. A repeat or overlapping settle call skips it, so a heist can never pay twice and mint extra Clover.
- **Success payout** pays each crew member their stake back from the pot plus an equal share of the loot; the loot remainder goes to the first crew members, so total new Clover equals the loot exactly (2,500–6,000 + 800 per crew). The result embed shows the loot actually paid out.
- Docs updated to match (`docs/05-ARCHITECTURE.md`, `docs/02-PROMPTS.md`).

### Checked
- `scripts/smoke.mjs` heist tests now force a win and assert: stake + equal loot share paid, total minted = 4,100 (2 crew) and 4,900 (3 crew, remainder split), original `ends_at` kept (parsed value and DB row), repeat settle pays nothing, and two overlapping `processHeists` calls over two expired heists pay each heist once.
- `npm run build` and `npm test` pass.

## 2026-12-22 — SlotBot-style grab drops, rain, heists + deploy

### Added
- **Live chat drops** (`src/systems/drops.ts`, called from `index.ts` MessageCreate): every human message in a text channel can roll a drop (default 1 in 130, configurable `CHAT_DROP_CHANCE`, min gap `CHAT_DROP_MIN_SECONDS` = 75s per guild, max one open drop per channel). Drop kinds: **cash stash** ("Did you see that fancy CEO drop their cash stash? Quick, use `c?grab` before they notice!" — SlotBot-style), **crate** (random item), **collectible** (weighted by rarity), **golden clover** (6k–15k 🍀), **trap** (tax bill, small fine). Each drop posts an embed + **Grab!** button `drop:grab:<id>`, lasts 45–60s, first claim wins. On claim the original message is edited to show the winner.
- **Channel-aware `grab`**: finds the drop in the current channel first, then guild, then a single global drop. Rain parcels allow **one per person** across the whole rain (checked against recent drop rows).
- **`rain [count]`** (Manage Server): drops 1–10 cash parcels (default 5) in the channel, 2-minute timer, one per person. Auto **Clover Rain** world event (5 parcels in the most recently active chat channel) added to the scheduler; active channels are remembered in memory + kv (`active_channels`).
- **`heist [start [stake] | join | info]`** (alias `bankjob`): crew bank heist. Host stakes 250–20,000 🍀 (default 500), 90-second join window, Join button `heist:join:<id>`. Odds 42% with 2 crew, +11% per extra (max 88%). Success: stake back + share of loot (2,500–6,000 + 800 per crew). Fail: stakes stay in bank. Under 2 crew: refunded/cancelled. Settled in `eventsTick` via `processHeists`; auto heists (no host) added to random events.
- **World drops** (`spawnWorldDrops`): scheduled treasure drops now post directly into each guild's event channel (max 5) or the most recent active channel, with Grab button; legacy `activeDrop`/`claimDrop`/`spawnDrop` exports kept from `events.ts`.
- Narrator lines for heists (`heist`, `heistWon`, `heistFail`).
- **Smoke tests** extended: cash drop claim/duplicate rejection, trap fine, rain one-per-person, heist create/join/settle.
- **Deploy**: Render web service `clover` created from this branch (free plan, Singapore, Node 24, health check `/api/health`) with Neon project `clover` (branch main, `neondb_owner`) as `DATABASE_URL`, generated `SESSION_SECRET`, and `PUBLIC_URL` set to the Render URL. `DISCORD_TOKEN`, `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` were empty in the local `.env`, so the bot cannot log in until the user adds them in Render → Environment.

### Checked
- `npm run build` passes; `npm test` passes (all previous checks + new drop/trap/rain/heist assertions).
- Render deploy `dep-dcl4qi7avr4c73ehtf1g` live at https://clover-5s2o.onrender.com — `/api/health` returns 200 with `cloud.ready: true` ("In sync with Neon"), `/` and `/world` return 200. `bot: false` because Discord credentials were not available.

## 2026-12-21 — Version 2.0.0 "Clover World" phase

### Added
- **Collectibles economy:** `src/data/collectibles.ts` (18 collectibles with up/down/wave/hype/steady trends), `systems/collectValue.ts` (live value curves, quotes, sparklines, collection value), `systems/collectibles.ts` (buy/sell with 2% fee, holdings), `commands/collect.ts` (view/buy/sell/info), `collections` table + cloud mirror. Gold bullion tracks the live GOLD price.
- **Trading:** `systems/trading.ts` (asset parsing incl. cash/items/collectibles, offer kv store, `executeTrade`), `commands/trade.ts` (give/want with Accept/Decline buttons), button handlers in `componentActions.ts`.
- **Auctions:** `systems/events.ts` now spawns collectible/special lots + qty delivery; `auctions.qty` column.
- **Family & relationships:** `relationships` table, `systems/relations.ts`, `commands/life.ts` (`marry` 5,000 🍀, `divorce` 2,500 🍀, `adopt` level 5+, max 3 children, `disown`, `family`, `hug`/`pat`), proposal buttons in `componentActions.ts`, **family portrait image** in `family`.
- **Properties:** `offices` table, `systems/offices.ts`, `OFFICE_TIERS` expanded to 8 (… Clover Tower Floor → Clover Suburb House → Aero Glass Villa → Clover Hills Mansion; kinds room/office/house/mansion), 11 themes (incl. Aero Gloss, Y2K Chrome, Goth Noir, Punk Concrete, Sakura Soft), 18 furniture pieces, `office` command (aliases room/desk/home/house/mansion/property), company revenue + staff bonuses wired, furniture placement limits.
- **Wardrobe & cosmetics:** slots expanded to 8 (`hair`, `hat`, `headphones`, `outfit`, `shoe`, `face`, `accessory`, `back`); 10 fur colours; **60 wearables** total (Y2K, goth, punk, cute, aero, preppy, everyday, respectful Festival Happi Coat and Hanbok-Inspired Day Dress); new faces as 2D drawings (smile, star, wink, shy, smug).
- **Low-poly renderer** `src/lib/lowpoly.ts` rewritten/extended: `renderCatPng`, `renderOfficePng` (skyline for big tiers, default sofa+kitchen for houses/mansions, badge without emoji), **`renderBattlePng`**, **`renderFamilyPng`**; digicam overlay shared by all.
- **Interactive avatar viewer:** `systems/avatarView.ts` (`buildLookPayload`, `handleLook`) — `look` now posts the cat portrait with a StringSelectMenu of owned cosmetics + Fur ◀ ▶ / Mood / Surprise me / Take all off buttons + website link, and updates the image live. Routed via `look:*` in `lib/interactions.ts`.
- **Fun commands:** `commands/duels.ts` — `duel @user [bet]` (50–25,000 🍀, zero-sum, accept/decline buttons, versus poster, stats), `rizz @user` (instant rizz battle poster, pink/sky palette, win/loss stats); `systems/games.ts` (`stylePoints`, `runDuel`, `settleDuel`).
- **Website:** `src/web/pages.ts` rewritten — new Y2K field guide (`sitePage`) and 3D city page (`worldPage`); `public/site.css` rewritten (soft Y2K + Frutiger Aero design system, responsive, reduced motion); new `public/world.css` and `public/world.js` (Three.js city, low-poly cat with 2D faces, walkable controls, clover pickups, room interior, wardrobe/shop/room panels, login card, OSD clock).
- **Web API & auth:** `src/web/auth.ts`, `src/web/api.ts` (catalog, me, link code redeem, logout, Discord OAuth2 login/callback, avatar save, office design, upgrade, shop buy), registered in `src/web/server.ts`; `/world` route.
- **Assets:** `src/scripts/buildArt.ts` (`npm run art`) generating `public/art/*.png` (7 cat looks, office, house, mansion, battle, family); `buildAssets.ts` now copies Silkscreen + DotGothic16 fonts and Three.js vendor files (`public/vendor/three/three.module.js`, `three.core.js`).
- **Onboarding:** 6-card tour, starter kit includes `fit_black`; achievement contexts cover collectibles, properties, marriage.
- **Docs:** `docs/` (goals, prompts, understanding, plan, architecture, handoff, design, skills, changelog) + root `CLAUDE.md`; README, `.env.example`, `render.yaml` refreshed.

### Changed / fixed
- Removed stray duplicate `/api/link` 405 route in `api.ts`; cleaned OAuth callback.
- Office OSD badge no longer uses emoji (Poppins lacks emoji glyphs).
- Battle poster score pills moved inside card corners so they no longer overlap the subtitle.
- `upgradeOffice` max-tier message now references Clover Hills Mansion.
- Hero cam OSD duplicates removed (the rendered PNG already has its own OSD); family polaroid now uses the real `family.png` render instead of emoji art; polaroid image height fixed (`height:auto`).
- World: spawn moved off the lamp line, initial facing toward the camera, room point light added, static cache-busting `?v=` in `pages.ts` (now `world.js?v=6`), room light tuned from 34 to 30 with higher forward position.
- `src/data/offices.ts` rewritten; `src/data/items.ts` cosmetics expanded; `src/systems/offices.ts` slot validation reads `WEAR_SLOTS`.

### Checked
- `npm run build` — passes (tsc).
- Offline smoke (`scripts/smoke.mjs`, temp `data/smoke.db`): collectible buy/sell, collection value, trade execution (cash for item), marriage/adoption/family/disown/divorce, equip hair/face/shoes, 7 office upgrades to mansion tier (bonus 15%, staff +3), theme/name/furniture placement, `look` payload has 3 component rows, `settleDuel`, **all 60 wearable previews render at 128px** — all pass.
- `npm run art` — 12 PNGs generated and visually inspected (hero cat, goth, y2k, punk, off/mansion/house interiors, battle poster, family portrait).
- Browser (preview browser, 1440×900 and narrow): field guide sections render; `/world` loads the 3D city with no page errors; guest walk works; link code `WORLD1` logged in (250,300 🍀 test wallet); wardrobe equip/fur changes saved via API; room tab entered the 3D room, placed CRT desk, applied Aero Gloss theme, renamed to "Aero Nook"; shop lists 60 wearables + 18 furniture.

### Not checked / left open
- Real Discord client run (no bot token in VM): `look` buttons/menu, `duel` accept flow, `rizz`, `family` portrait delivery, `office upgrade` delivery, `/start` tour text.
- Discord OAuth end-to-end (no client secret configured locally).
- Deployment on Render with real env vars.

### Earlier work (before this phase, summarized)
- Base bot: economy, jobs, businesses, market, gambling, trivia/fishing/quests, pets, lottery, polls, secrets, achievements, moderation, onboarding, leaderboard, narration, cloud sync, field guide site (commit `0845149`; PR #1 open).
- Earlier in this phase (uncommitted until now): collectibles/trading/family/office systems and initial look/interactive work.
