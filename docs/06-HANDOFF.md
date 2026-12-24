# 06 · Handoff — continuing Clover as Claude

Welcome. You are picking up **Clover** (`zekethecutie/Clover`), a Discord economy/life game + website called **Clover World**. This page is the shortest path to being useful.

## Read in this order (about 15 minutes)

1. `docs/01-GOALS.md` — why the project exists and what the user wants.
2. `docs/02-PROMPTS.md` — the user's own words (latest prompt is verbatim).
3. `docs/03-UNDERSTANDING.md` — the shared interpretation and assumptions.
4. `docs/04-PLAN.md` — what is done and what is next.
5. `docs/05-ARCHITECTURE.md` — how everything is wired, API, env vars, deploy.
6. `docs/07-DESIGN.md` — the look: Toro Inoue × Y2K × Frutiger Aero.
7. `docs/08-SKILLS.md` — playbooks for adding cosmetics, furniture, commands, renderer/3D edits, and how to test.
8. `docs/09-CHANGELOG.md` — what the last session actually did.

## First commands to run

```bash
npm install
npm run build
# quick offline check of systems + renderer
npm test
# run only the website locally (no Discord, no Neon)
DATABASE_URL= DB_PATH=./data/world-test.db PORT=3000 PUBLIC_URL=http://localhost:3000 \
DISCORD_TOKEN= CLIENT_ID= CLIENT_SECRET= SESSION_SECRET=devsecretdevsecret1234 \
node dist/index.js
```

Then open `http://localhost:3000/` (field guide) and `http://localhost:3000/world` (3D city). In this Freebuff workspace use `cloud_show_dev_server` on port **3000** and the preview browser.

## What exists right now (2.0.0)

- **Discord bot** with ~106 commands (prefix `c?` + slash), including the new `collect`, `trade`, `marry/divorce/adopt/disown/family/hug`, `look/equip/unequip`, `office` (aliases `room`, `desk`, `home`, `house`, `mansion`, `property`), `link`, `duel`, `rizz`.
- **Server-side low-poly renderer** producing digicam-framed PNGs for portraits, rooms/houses/mansions, duels, rizz battles and family portraits.
- **Clover World website**: redesigned field guide (`/`) and playable 3D city (`/world`) with wardrobe, shop, room designer, guest mode and Discord linking (OAuth + one-time code).
- **60 wearables**, **10 fur colours**, **8 property tiers** up to Clover Hills Mansion, **18 furniture pieces**, **11 room themes**.
- **Docs** in `docs/` and root `CLAUDE.md`.

## What is NOT finished (start here)

1. **Live Discord verification.** No bot token was available in the dev VM. Every Discord feature was verified by compiling, payload tests, offline system tests and inspecting rendered PNGs — but not clicked inside a real Discord client. When a token is available: invite the bot, run `/start` and `c?help`, then `look` (try the select menu and every button), `duel @user 100` (accept button), `rizz @user`, `office upgrade` (image of the new space), `family` (portrait), `collect`/`trade`. Fix anything that looks off.
2. **Deployment secrets.** All Discord env vars are now set on Render (`DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DATABASE_URL`, `PUBLIC_URL`, `SESSION_SECRET`). Remaining: enable MESSAGE CONTENT INTENT + SERVER MEMBERS INTENT in the Developer Portal → Bot (full features), add redirect `${PUBLIC_URL}/auth/callback` in the Developer Portal → OAuth2, and remind the user to reset any token shared in chat/screenshots. For 24/7 on the free plan, merge `.github/workflows/keepalive.yml` into `main` (pings `/api/health` every 5 minutes).
3. **Website room preview** shows generic tier art. A `/api/me/photo` endpoint rendering the real room PNG is a good early win.
4. **City clover pickups** now pay 5 🍀 via `POST /api/world/pickup` (rate limited; guests only see a link prompt).
5. **Tests** are an offline script in `scripts/smoke.mjs`, not a committed node:test suite. Move into `test/` with `node:test` when convenient.
6. **Multiplayer in the city** is not built. Ideas are in `docs/04-PLAN.md`.
7. **Open world depth**: town cats have chat lines, but there are no quests, shop interiors or shop keepers yet. Town cats and pickups live in `public/world.js` (`addNpcs`, `claimClover`, `takePhoto`, `interact`).

## Conventions that matter

- Never echo or commit secrets. Use env vars. If the user pastes a token, ask them to put it in `.env` / Render secrets.
- Local tests always run with `DATABASE_URL=` so Neon stays clean.
- `node_modules` may be missing after a checkpoint restore: `npm install`.
- Port **3000** is the reserved preview port in this workspace.
- Fixes and features come with: `npm run build`, relevant smoke/browser checks, changelog entry.
- Reply to the user in simple English, short. Say what you checked and what you could not.
- Do not overwrite `src/commands/games.ts` (trivia/fish/quest); duel/rizz are in `duels.ts`.
- Bump `?v=` in `src/web/pages.ts` when changing `public/*.css` / `public/world.js`.

## Git / branch notes

- Branch in the Freebuff workspace: `freebuff/132bdd9c4fe8c7e7989da4a2`; PR #1 is open against `main`.
- Previous commit before this phase: `0845149`. This phase's changes were committed after verification (check `git log`).
- Commit style: 1–2 sentence "why" message + Freebuff footer:
  `🤖 Generated with Freebuff` / `Co-Authored-By: Freebuff <noreply@freebuff.com>`.
- Push through `cloud_git` in Freebuff; never ask for a GitHub token.

## Useful facts and traps

- Prices of collectibles move with `Date.now()` (time-based curves) — test numbers vary.
- `link` codes live in `link_codes` (10 min, single use); web sessions in `web_sessions`; cookie `clv_sid`.
- `look` buttons stop working after ~10 min (Discord interaction token); the user reruns `look`.
- World guest previews are local only; only linked accounts save.
- The Three.js cat faces use canvas textures (`faceTexture`) — add new faces in both `lowpoly.ts` and `world.js`.
- `npm run art` rewrites `public/art/*.png` (committed).
- `npm run assets` rewrites icons, emoji PNGs, fonts (incl. Silkscreen/DotGothic16) and `public/vendor/three/*`.

## Definition of done for a change

- [ ] It matches the Y2K / Toro Inoue / Frutiger Aero art direction.
- [ ] It works in Discord **and** (if visual) renders correctly; or in the site/3D and saves correctly.
- [ ] It is respectful (unisex, cultural pieces as "inspired") and has a clear error path.
- [ ] `npm run build` passes; smoke/browser checks done; images inspected if changed.
- [ ] `docs/09-CHANGELOG.md` updated; `docs/04-PLAN.md` updated if scope changed.
- [ ] No secrets added anywhere.
