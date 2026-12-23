# 04 · Plan and status

Update this file whenever work starts, changes direction, or finishes. Mark items `[x]` only when they are built **and** checked.

## Where we are (2026-12-21)

Version `2.0.0` — "Clover World" phase. The bot, the renderer, the website and the 3D city all build and run; the offline smoke test and browser checks for `/` and `/world` pass.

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

### Known gaps / next (in priority order)
1. **Discord credentials still not set (blocks the bot and OAuth login)**: `SESSION_SECRET` and `PUBLIC_URL` are set on Render; the service env list still has no `DISCORD_TOKEN`, `DISCORD_CLIENT_ID` or `DISCORD_CLIENT_SECRET`. Reset the bot token shared in chat/screenshots, save the three as Freebuff project secrets (then the agent can set them on Render) or add them in Render → clover → Environment, and add the OAuth redirect `https://clover-5s2o.onrender.com/auth/callback` in the Discord Developer Portal → OAuth2. Until then the website login works only with a `link` code from the bot.
2. **Live Discord test not run** (no bot token in the dev VM): `look`/`office`/`duel`/`rizz`/`family` were verified by payload/renders/offline smoke test, not inside a real Discord client. Next: invite the bot, run `/start`, `look`, click buttons, `duel`, `rizz`, `office upgrade`, `family`.
3. **World co-op / multiplayer**: the city is single-player. A later step could show other players' cats (WebSocket or polling `/api/public/cats`), plaza emotes, house visits.
4. **Clover pickups should maybe pay coins**: decide with the user; if yes add `POST /api/world/pickup` with rate limit and credit `wallet`, log transaction `city_pickup`.
5. **Duel/rizz in the city**: meet at the fountain, button duel in browser; reuse `systems/games.ts`.
6. **More cosmetic categories** ideas: glasses slot, ear shapes, tails, wings variants, seasonal drops, limited auction cosmetics, outfit patterns, couple items, cultural fashion series expanded with care (e.g. Ao Dai-inspired top, Kilt-inspired plaid, Dashiki-inspired tunic — described respectfully as inspired, never as costumes).
7. **More furniture spots** in the Three.js room (all 18 currently map to boxes; add details), better interior lighting (point light added), interactive furniture (TV screen, jukebox music toggle).
8. **Per-user room photo endpoint** on the website (`/api/me/photo` rendering `renderOfficePng` server-side) so the room card shows the player's real room instead of a static tier image.
9. **Automated tests**: add a real test runner (e.g. node:test) for systems + renderer smoke; keep offline smoke script in `scripts/` instead of ad hoc `data/`.
10. **Docs**: keep `09-CHANGELOG.md` and `04-PLAN.md` updated every session; add screenshots to `docs/screenshots/` when a real Discord run is available.

## How to reach each item ideally

| Item | First step | Check |
| --- | --- | --- |
| OAuth login in production | Set `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `SESSION_SECRET`, `PUBLIC_URL` on Render; add redirect `${PUBLIC_URL}/auth/callback` in the Discord Developer Portal → OAuth2 | Open `/auth/login`, finish, see `/world?welcome=1` and your name in the chip |
| Live Discord pass | Invite bot, run `c?help`, `look`, click the wardrobe menu and all buttons; `duel @friend 100`; `rizz @friend`; `office upgrade` | Images appear, buttons re-render, wallet changes once |
| City clover payout | Add rate-limited endpoint + wallet credit in `api.ts`; call it from `world.js` pickup loop | Pick 5 clovers, wallet +5 × rate, transaction logged |
| Real room photo on site | `GET /api/me/photo` with `sessionUser` → `renderOfficePng` PNG; point `<img>` to it with cache-busting query | Room card matches placed furniture/theme |
| Tests |  Keep `scripts/smoke.mjs` green; later move it into `test/` with `node:test` (the `npm test` script already runs it) | `npm test` green in CI |
| Multiplayer city | `GET /api/world/players` returns recent active cats (id, name, look, x, z); `world.js` renders ghosts | Two browsers see each other walk |
