# CLAUDE.md — Clover

Clover is a Discord economy and life game (TypeScript, discord.js v14, SQLite via `node:sqlite`, Express website, optional Neon Postgres mirror) with a playable website called **Clover World**: a nostalgic Y2K + Frutiger Aero 3D city with a Toro Inoue-style low-poly cat.

**Before you change anything, read (in order):**
1. `docs/06-HANDOFF.md` — fastest way to be useful.
2. `docs/01-GOALS.md`, `docs/02-PROMPTS.md`, `docs/03-UNDERSTANDING.md` — the user's goals, their words verbatim, and our interpretation.
3. `docs/07-DESIGN.md` — the art direction (Toro Inoue × Y2K × Frutiger Aero).
4. `docs/08-SKILLS.md` — how to add cosmetics, furniture, commands, renderer/3D edits, and how to test.
5. `docs/05-ARCHITECTURE.md` — architecture, API, env vars, deploy, pitfalls.
6. `docs/04-PLAN.md` — what is done and what is next.

## Non-negotiable rules
- **Never echo, copy or commit secrets** (`DISCORD_TOKEN`, `DISCORD_CLIENT_SECRET`, `DATABASE_URL`, `SESSION_SECRET`). Use env vars; ask the user to set them in Render or `.env`. Tokens shared in screenshots should be reset.
- Local tests always run with `DATABASE_URL=` so Neon stays clean; use `DB_PATH=./data/world-test.db` or similar.
- Check with `npm run build`; use `npm run art` after renderer/item changes and **look at the PNGs**; browser-check UI changes on port **3000** (`cloud_show_dev_server`).
- Keep docs current: update `docs/09-CHANGELOG.md` and, if scope changes, `docs/04-PLAN.md`. Paste new user prompts verbatim into `docs/02-PROMPTS.md`.
- Reply to the user in simple English (ASD-STE100 style), short: what changed, what you checked, what you could not check.
- Do not overwrite `src/commands/games.ts` (trivia/fish/quest). Duel/rizz live in `src/commands/duels.ts`.
- Bump `?v=` in `src/web/pages.ts` when changing `public/*.css` or `public/world.js` (currently `world.js?v=17`, `site.css?v=3`, `world.css?v=5`). The city layout lives in `public/city.js`; its import in `world.js` carries its own `?v=` — bump both together.
- Do not use emoji in canvas-rendered labels (Poppins has no emoji glyphs).
- Cultural fashion pieces must be respectful, named "inspired", and unisex like everything else.

## Key commands
```bash
npm install
npm run build                 # tsc → dist/
npm start                     # bot + site (PORT, default 3000)
npm run art                   # regenerate public/art/*.png
npm run assets                # regenerate icons, emoji PNGs, fonts, Three.js vendor
npm test   # offline systems + renderer smoke
```

## Known state (see docs/04-PLAN.md for the live list)
- Development is handed to Claude (2026-12-24) for a complete polish pass. `docs/06-HANDOFF.md` is the full handoff; start there.
- Version 2.0.0: Clover World phase built (full-screen 3D city, interactive `look`, 60 wearables, 8 property tiers, duel/rizz/family images, docs).
- Clover World v14 (now v17 cache tag; replaces the old ring-road city): dense Tokyo/Chinese street-grid city in `public/city.js` (3×3 avenue grid, 16 blocks, 94 buildings, Marunouchi/Shibuya/Chinatown/Akihabara quarters, Clover Park, walled mansion, deterministic seeded layout, kanji vertical signs, minimap), 10 cars on the ±42 side-avenue loop, 38 pickups paying 5 🍀 via `POST /api/world/pickup`, 8 costumed town cats (`E` chat), digicam photo (`P`), smooth 0.82-scale Toro cat.
- Live chat events live in `src/systems/drops.ts`: SlotBot-style `grab` drops in active channels, world drops, `rain`, crew `heist`.
- Deployed on Render (`clover` service, branch `freebuff/132bdd9c4fe8c7e7989da4a2`) with Neon `clover`. Discord env vars are set on Render; the bot is online in limited mode until MESSAGE CONTENT INTENT and SERVER MEMBERS INTENT are enabled in the Developer Portal. Keep-alive: `.github/workflows/keepalive.yml` pings `/api/health` every 5 minutes once merged to `main` (Render free plan sleeps after 15 min without traffic).
