# 04 · Plan and status

Update this file whenever work starts, changes direction, or finishes. Mark items `[x]` only when they are built **and** checked.

## Handoff to Claude (2026-12-24)

The user is moving development to Claude and asked for a **complete polish of everything**. Start with `docs/06-HANDOFF.md`; it is the full handoff (state, repo map, city layout facts, verification, traps).

Status at handoff: commit `a115039` on branch `freebuff/132bdd9c4fe8c7e7989da4a2`, PR #1 open, live on Render `clover` (free plan, auto-deploy), `npm run build` and `npm test` pass.

Working agenda for the polish phase (details and first steps in `06-HANDOFF.md` §8):
1. Clean 24/7: merge PR #1 to `main` (keep-alive schedule + production branch), enable the two privileged Discord intents, add the OAuth redirect, reset any leaked token.
2. Live Discord pass of every command and image.
3. Clover World polish: enterable shops and shop keepers, quests/story for the town cats, toon-soft fur and richer facades, Toro outfit detail, co-op/multiplayer, mobile HUD audit, minimap check.
4. Real room photo endpoint (`/api/me/photo`).
5. Tests in `test/` with `node:test` + CI.
6. Website onboarding wizard and deep links.
7. More cosmetics (glasses slot, ear shapes, tails, seasonal drops, respectful cultural series).

## Where we are (2026-12-24)

Version `2.0.0` — "Clover World" phase. The bot, the renderer, the website and the 3D city all build and run; the offline smoke test and browser checks for `/` and `/world` pass. The Render service has all Discord env vars and the bot comes online in limited mode (privileged intents still off). The city is the v14 street grid in `public/city.js` (`world.js?v=17`).

### Done in this phase
- [x] Collectibles with own live value curves + collection table + `collect` commands.
- [x] SlotBot-style live chat drops (`grab`), auto/scheduled treasure drops, `rain`, crew `heist` events, deploy on Render + Neon (2026-12-22).
- [x] Trading (`trade` with buttons), auctions with collectible/special lots.
- [x] Marry/divorce/adopt/disown/family/hug/pat (`life.ts`, `relations` table).
- [x] Offices/properties: 8 tiers including houses and mansions, 18 furniture items, 11 themes, bonus wired to company revenue and staff capacity.
- [x] Low-poly renderer (`src/lib/lowpoly.ts`): cat portraits, interiors, battle posters, family portraits, digicam overlay.
- [x] 60 wearables across 8 slots (hair, hat, headphones, outfit, shoe, face, accessory, back), 10 fur colours, faces drawn as 2D textures.
- [x] `look` interactive avatar viewer (select menu + buttons) posting re-rendered images.
- [x] `duel @user [bet]` with accept/decline buttons and versus image; `rizz @user` battler; `family` portrait image.
- [x] Website field guide rewritten (Y2K/aero/digicam style, responsive) with new art.
- [x] Playable 3D city `/world`: Three.js city, walkable cat, pickups, room interior, wardrobe/shop/room panels, Discord link + OAuth endpoints.
- [x] Website API (`/api/world/catalog`, `/api/me`, `/api/link`, `/api/logout`, `/api/avatar`, `/api/office`, `/api/office/upgrade`, `/api/shop/buy`, `/auth/login`, `/auth/callback`).
- [x] Build scripts for art (`npm run art`) and assets (`npm run assets`, now includes Silkscreen, DotGothic16 and Three.js vendor files).
- [x] Docs folder, `CLAUDE.md`, README, `.env.example`, `render.yaml` updated for new env vars.
- [x] Heist settlement fix (single-shot settle, only loot is new Clover, original `ends_at` kept) pushed and live on Render (2026-12-23).
- [x] 3D look upgrade (2026-12-23): Neutral tone mapping + sky environment map, sun glow, drifting clouds, better ground colours, animated fountain/canal, heart-shaped clover pickups with glow and sparkle burst, upgraded Toro cat model (bigger head, cheek fluff, pink nose, eye glints, whiskers, belly patch, stubby arms, wagging tail, contact shadow, animated limbs), room window sky/clouds, rug and baseboards, closer camera.
- [x] Bigger living city + full-screen world + login fixes (2026-12-23): ring-road city with 23 shops, 8 towers, 9 houses and the mansion on a hill; facade textures with awnings/glass/roof signs; cars, traffic lights, neon, flags, bus stop, pond with ducks; Toro face/body polish; 3D stage fills the page and the customise panel is a slide-over drawer with a full-screen button; OAuth `prompt=consent` and `res.append` cookie fixes.
- [x] 24/7 keep-alive (2026-12-24): `.github/workflows/keepalive.yml` pings `/api/health` every 5 minutes (GitHub Actions on the public repo; schedule runs from the default branch, so it starts once merged to `main`). Render service woken via API deploy; all Discord env vars present; bot online in limited mode.
- [x] Clover World v14 street-grid city (2026-12-24, `world.js?v=17`, new `public/city.js`, `world.css?v=5`): removed the plaza/fountain in the road crossing; 3×3 avenue grid (main 12 m at 0, side 10 m at ±42, 5 m sidewalks, 16 blocks); new `buildCityLayout()` module with seeded/ deterministic layout, 94 buildings, four inner quarters (Marunouchi City Hall block, Shibuya with CLOVER 109 tower, Chinatown with pagoda + lanterns, Akihabara with GAME TOWER) and an outer ring of towers, flats, Clover Park (pond, bridge, pavilion) and the walled Clover Hills Mansion; kanji vertical signs, plaques, billboards, vending machines, traffic lights at all 9 crossings, crosswalks, 10 cars on the ±42 side-avenue loop, minimap canvas, smooth Toro head/cheeks/body + 8 costumed town cats; door checked before NPCs.
- [x] Clover World layout accuracy + gameplay (2026-12-24, `world.js?v=13`): City Hall forecourt with no road through it, pond park moved to the NE outer corner, houses/mansion off the ring road, trees/bus stop/arch on sensible ground, cars loop the ring road only, rotated colliders + roof heights + camera collision, cat scale 0.82 with slimmer Toro proportions, clover pickups pay 5 🍀 via `POST /api/world/pickup` (rate limited), 4 walking town cats with `E` chat, `P` digicam photo download.

### Known gaps / next (in priority order)
1. **Discord credentials are set on Render** (2026-12-24 — `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID`, `SESSION_SECRET`, `PUBLIC_URL`, `DATABASE_URL`). Remaining: enable MESSAGE CONTENT INTENT and SERVER MEMBERS INTENT in the Discord Developer Portal → Bot (full features), add the OAuth redirect `https://clover-5s2o.onrender.com/auth/callback` in the Developer Portal → OAuth2 (Discord login button), and reset any token shared in chat/screenshots. Until the intents are on, the bot runs in limited mode (prefix commands, automod, drops, secret codes, autorole, welcome are skipped).
2. **Live Discord test not run** (no bot token in the dev VM): `look`/`office`/`duel`/`rizz`/`family` were verified by payload/renders/offline smoke test, not inside a real Discord client. Next: invite the bot, run `/start`, `look`, click buttons, `duel`, `rizz`, `office upgrade`, `family`.
3. **World co-op / multiplayer**: the city is single-player. A later step could show other players' cats (WebSocket or polling `/api/public/cats`), plaza emotes, house visits.
4. ~~**Clover pickups should maybe pay coins**~~ Done 2026-12-24: `POST /api/world/pickup` pays 5 🍀 (rate limit 1 per 2.5 s, 150/hour), logs `city_pickup`, updates `city_pickups`. Guests see a link prompt.
5. **Duel/rizz in the city**: meet at Clover Park, button duel in browser; reuse `systems/games.ts`.
6. **More cosmetic categories** ideas: glasses slot, ear shapes, tails, wings variants, seasonal drops, limited auction cosmetics, outfit patterns, couple items, cultural fashion series expanded with care (e.g. Ao Dai-inspired top, Kilt-inspired plaid, Dashiki-inspired tunic — described respectfully as inspired, never as costumes).
7. **More furniture spots** in the Three.js room (all 18 currently map to boxes; add details), better interior lighting (point light added), interactive furniture (TV screen, jukebox music toggle).
8. **Per-user room photo endpoint** on the website (`/api/me/photo` rendering `renderOfficePng` server-side) so the room card shows the player's real room instead of a static tier image.
9. **Automated tests**: add a real test runner (e.g. node:test) for systems + renderer smoke; keep offline smoke script in `scripts/` instead of ad hoc `data/`.
10. **Docs**: keep `09-CHANGELOG.md` and `04-PLAN.md` updated every session; add screenshots to `docs/screenshots/` when a real Discord run is available.

## Known issues & gaps (user-reported 2026-12-23; updated 2026-12-24)

These are observed problems and requested features. Items marked DONE were fixed on 2026-12-24.

### World layout and props
- DONE: trees on the road removed; benches/pond moved off roads and out of shops; pond park now at (44, 44).
- DONE: City Hall no longer sits on the N-S avenue (forecourt + service road added); houses off the ring road and south avenue; mansion hill moved to (-50, 50).
- DONE: colliders now use rotated footprints matching buildings/props; cat no longer walks through rotated corners.
- DONE: lamps/trees/bus stop/sidewalks/crosswalks aligned to roads; the YOUR ROOM arch is on the forecourt and walk-through.
- DONE: camera pulls in when a building is in the way; no more clipping inside buildings.
- DONE 2026-12-24 (v14): the plaza and fountain in the middle of the road crossing are gone; the city is a dense street grid based on Tokyo and Chinese city blocks (16 blocks, 4 themed inner quarters, outer towers/flats ring, park block, mansion estate); 94 buildings with signs, lanterns, vending machines, 36 traffic lights, crosswalks; minimap added; layout is deterministic.
- Still open: no enterable shop interiors yet; HUD overlap on very small screens not audited; full-screen toggle exists.

### Cat model (Toro Inoue look)
- DONE: scale 1.12 → 0.82; slimmer torso, bigger rounder head, taller ears with peach inner ear, wider-set sleepy eyes, shorter arms/legs, short upright tail; cat now fits doors and streets.
- Still open: fur shading is flat-shaded low-poly (not toon-soft); clothes lack folds/trim/layering.

### Fashion and cosmetics
- Still open: 60 wearables exist but styling is plain; more detail/folds/patterns wanted; need glasses, ear shapes, tails, wings variants, seasonal drops; wardrobe UI preview/saved outfits/sharing. Cultural pieces stay respectful, "inspired", unisex.

### Open world, story and lore
- DONE: 8 town cats (Mochi, Biscuit, Soba, Pepper, Udon, Tofu, Yuzu, Mikan) wander the sidewalks and park path and give 3 lore lines each with `E`.
- DONE: clover pickups pay 5 🍀 (rate limited, linked players); guests get a link prompt.
- DONE: digicam photo — press `P` for a framed PNG download.
- DONE 2026-12-24 (v14): minimap canvas in the top-right (blocks, park/pond, landmarks, arch, pickups, town cats, player arrow).
- Still open: no quests/story chain, no enterable shop interiors, no shop keepers, no fast travel, no website onboarding wizard beyond guest + link.

### Discord linking and onboarding
- Still open: guided first-run (name cat, pick fur, first outfit, first coins), OAuth redirect in Developer Portal, smarter deep links from Discord to `/world`.

### Discord bot startup
- Cause found: privileged intents (Message Content, Server Members) were not enabled in the Developer Portal → login failed with "Used disallowed intents".
- Fix applied (2026-12-23): the bot retries login without privileged intents and stays online; message-based features (prefix commands, automod, drops, secret codes, autorole, welcome) stay limited until the intents are enabled.
- To get full features: enable MESSAGE CONTENT INTENT and SERVER MEMBERS INTENT in the Developer Portal → Bot → Privileged Gateway Intents, then redeploy.
- Remaining: live Discord test of all commands (no token in dev VM).

### 24/7 deployment
- Render free plan sleeps after 15 minutes without HTTP traffic. Added GitHub Actions keep-alive ping every 5 minutes (`.github/workflows/keepalive.yml`) — schedule runs from the default branch, so merge the branch into `main` to turn it on. For guaranteed 24/7 without a pinger, switch Render to the Starter plan.

### Documentation and handoff
- Keep `docs/09-CHANGELOG.md` and `docs/04-PLAN.md` updated every session.
- Document every new feature and gap so nothing is forgotten.
- Handoff file must stay current for the next developer (Claude).

## How to reach each item ideally

| Item | First step | Check |
| --- | --- | --- |
| OAuth login in production | Set `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `SESSION_SECRET`, `PUBLIC_URL` on Render; add redirect `${PUBLIC_URL}/auth/callback` in the Discord Developer Portal → OAuth2 | Open `/auth/login`, finish, see `/world?welcome=1` and your name in the chip |
| Live Discord pass | Invite bot, run `c?help`, `look`, click the wardrobe menu and all buttons; `duel @friend 100`; `rizz @friend`; `office upgrade` | Images appear, buttons re-render, wallet changes once |
| City clover payout | Add rate-limited endpoint + wallet credit in `api.ts`; call it from `world.js` pickup loop | Pick 5 clovers, wallet +5 × rate, transaction logged |
| Real room photo on site | `GET /api/me/photo` with `sessionUser` → `renderOfficePng` PNG; point `<img>` to it with cache-busting query | Room card matches placed furniture/theme |
| Tests |  Keep `scripts/smoke.mjs` green; later move it into `test/` with `node:test` (the `npm test` script already runs it) | `npm test` green in CI |
| Multiplayer city | `GET /api/world/players` returns recent active cats (id, name, look, x, z); `world.js` renders ghosts | Two browsers see each other walk |
