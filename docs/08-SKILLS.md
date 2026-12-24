# 08 · Skills and playbooks for Claude (Opus / Sonnet)

This file tells the next AI developer **how to work on Clover well**. Read `docs/05-ARCHITECTURE.md`, `docs/07-DESIGN.md` and `docs/04-PLAN.md` first.

## Mindset

- **This project was handed to Claude on 2026-12-24** for a complete polish pass. Read `docs/06-HANDOFF.md` first; it lists the open work in priority order.
- **Do not rush.** The user values craft, consistency and a soft, nostalgic look more than speed.
- **Work in batches:** read every relevant file in one go, make all known edits, run one combined check.
- **Small, verifiable steps:** compile → smoke test → browser check → docs update.
- **Never leak secrets.** Never echo `.env` values, tokens or connection strings. Never copy tokens from screenshots. Tell the user to set env vars in Render / `.env` instead.
- **Reply in simple English** (ASD-STE100 style), short, with what changed, what you checked, and what you could not check.
- **Keep docs alive:** every session updates `docs/09-CHANGELOG.md`; when the plan changes, update `docs/04-PLAN.md`; when the user speaks, paste the prompt verbatim into `docs/02-PROMPTS.md`.
- **Ask only when blocked** by information you cannot find. Otherwise pick the sensible option, say it, and continue.

## Skills checklist

### A. Adding a wearable cosmetic (most common task)
1. **Data:** add an entry to `src/data/items.ts` inside the cosmetics section:
   ```ts
   hair_example: { key: 'hair_example', name: 'Example Hair', desc: 'One or two sentences.', price: 1200, sell: 480, type: 'cosmetic', rarity: 'common', icon: '💇', slot: 'hair', shape: 'example', color: '#8a6a4d' },
   ```
   - `slot` must be one of `hair | hat | headphones | outfit | shoe | face | accessory | back` (see `WEAR_SLOTS` in `src/data/offices.ts`).
   - Unisex by default. Cultural pieces: "inspired", respectful description.
2. **Server renderer:** add the shape branch in `buildCat(equipped, …)` in `src/lib/lowpoly.ts` (use `addEllipsoid`, `addBox`, `addCone`, `addOcta`, `addCylinder`), or extend `drawCatFace` for `face` shapes. Make sure it reads from `ITEMS[key].color`.
3. **Browser renderer:** add the same shape to `buildCatModel()` in `public/world.js` (Three.js `part(...)` helper). For faces, add a drawing branch in `faceTexture(shape)`.
4. **Optional:** add a look to `src/scripts/buildArt.ts` if it should appear in `public/art/`.
5. **Check:** `npm run build && npm test` (renders every wearable at 128px; watch for failures), `npm run art`, then open `/world` → Dress up and try the item.
6. **Docs:** add a line to `docs/09-CHANGELOG.md`.

### B. Adding furniture / a property tier / a theme
- Furniture: add to `FURNITURE` in `src/data/offices.ts` (`spot` key) + add a shape in `items.ts` (a `furn_*` cosmetic item, `slot: 'office'`, `shape` = same as `spot`), then implement the spot in **both** `furnitureFaces()` (lowpoly) and `addRoomFurniture()` (world.js).
- House/mansion tiers: append to `OFFICE_TIERS` in `offices.ts` with `tier`, `name`, `icon`, `kind`, `cost`, `companyBonus`, `staffBonus`, `slots`, `desc`. `MAX_OFFICE_TIER` updates automatically. Check `cloudSync` / tests / docs mention counts.
- Theme: append to `OFFICE_THEMES` with wall/wallShade/floor/floorShade/accent; it appears in Discord, website and 3D room automatically.

### C. Adding a Discord command with buttons/images
1. Create `src/commands/<name>.ts`, build with `register(cmd)`; import it in `src/commands/index.ts`.
2. Use `embed()` + `AttachmentBuilder(png, { name: 'banner.png' })` + `banner: file` in the embed; send `{ embeds: [e], files: [file], components: [row] }`.
3. Button custom IDs follow `root:action:arg` and are routed in `src/lib/interactions.ts → handleComponent()` (check `root` before the generic session block). For per-message stateless controls, encode the owner user id in the customId and verify `i.user.id`.
4. Re-render + `i.update({ embeds, files, components })` for live avatar buttons.
5. Slash options via `opt.user`, `opt.str`, `opt.choices` from `src/lib/slash.ts`; mention targets with `resolveUserId(ctx.args[0])`.
6. Test the pure logic in a script against `dist/` (as `scripts/smoke.mjs` does) and the image with `npx tsx` calling the renderer.

### D. Editing the low-poly renderer (safe workflow)
- Build meshes from `Face[]` quads via helpers; keep face counts reasonable (one cat ≈ 600–1200 faces).
- Remember `transformFaces` and the painter sort: large overlapping shapes can z-fight visually; nudge z by a few hundredths.
- Faces must be closed objects or the sort order shows holes.
- Run `npm run art` and **look at the PNGs** (`read_files` on `public/art/*.png`) after every renderer change. Check hero-cat, cat-goth, cat-y2k, battle, family, office, house, mansion.
- Keep the digicam overlay (`digestOverlay`) on all exported images.

### E. Editing the 3D city / room (Three.js, no bundler)
- `public/world.js` imports `three` from `/static/vendor/three/three.module.js` and the city layout from `/static/city.js?v=17`. Do not add npm imports without vendoring.
- The city layout lives in `public/city.js` (`buildCityLayout(ctx)`), not in `world.js`. Use only seeded `rng()` there — never `Math.random`. `buildCityLegacy()` in `world.js` is dead code; do not add to it. `onAnyRoad` / `freeAt` keep new props and pickups off roads; every solid prop needs `addCollider`.
- Use the `part(geo, color, x, y, z, sx, sy, sz, opts)` helper and shared geometries `G.*`; add colliders with `addCollider(x, z, hw, hd)` when a new solid object is added.
- Keep performance: shadows only on real meshes, textures generated on small canvases, no per-frame allocations in `tick()`.
- When editing `public/world.js`, `public/city.js` or CSS, bump `?v=` in `src/web/pages.ts` and in the `city.js?v=` import inside `world.js` (currently `world.js?v=17`, `city.js?v=17`, `site.css?v=3`, `world.css?v=5`), then rebuild/restart before browser checks.
- The 3D stage fills the page; the customise panel is a slide-over drawer (`.world-shell.side-open`). `setMode()` opens it for dress/room/shop and closes it for explore. In the cloud browser, click via `page.evaluate(() => el.click())` — Playwright actionability checks can time out because software WebGL is slow. `window.__cloverWorld` exposes `renderer/scene/camera/state` for checks.
- Test with the browser preview: open `/world`, check the console for `pageerror`, walk with keys, click tabs/buttons, screenshot desktop (1440×900) and narrow (~500px) views.
- WebGL is required; if renderer construction fails, the loader shows a message.

### F. Website / API work
- Pages are server-rendered strings in `src/web/pages.ts`; escape all dynamic text with `esc()`, dynamic content comes from real data (counts, quotes) — never hard-code fake numbers.
- API rules stay in `src/systems/*`, not in routes; routes validate session/ownership and call systems.
- Website shop is cosmetics + furniture only; keep other purchases in Discord.
- OAuth: `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, redirect `${PUBLIC_URL}/auth/callback`; fallback link code path must keep working.

### G. Checking your work (minimum bar)
```bash
npm run build                    # tsc, must exit 0
npm test                           # offline systems + renderer smoke (fresh ./data/smoke.db each run)
npm run art                      # only if renderer/items changed — then view the PNGs
```
Browser check (when UI changed): start server with `DATABASE_URL= DB_PATH=./data/world-test.db PORT=3000 … node dist/index.js` in the background, call `cloud_show_dev_server` on port **3000**, open the returned preview hostname with preview browser mode, screenshot `/` and `/world`, click through the tab you changed, check console errors.
To test logged-in website flows locally, create a user + link code with a small node script importing `dist/lib/state.js` and `dist/db.js` (call `db.initSchema()` first), then type the code in the `/world` login card.
Report honestly: what you checked, what failed, what you could not check (e.g. real Discord without a token).

## Prompt-engineering notes (for the next model)

- The user writes quickly with typos and strong aesthetic words ("Toro Inoue", "Y2K", "Frutiger Aero", "goth or punk", "soft", "niche"). Treat these as **precise art direction** — check `docs/07-DESIGN.md` before choosing colours, shapes, names or copy.
- When they say "and stuff / whatever", they want initiative and abundance (more items, more polish, more places to play) inside the same aesthetic — not a minimal MVP.
- "Do not rush greatness" = go deep on quality, verify visually, write docs.
- Keep replies short and concrete; show what changed and how to try it.
- When they mention transferring to Claude, make sure docs are current, `CLAUDE.md` is accurate, and the repo is committed/pushed.

## Pitfalls to avoid

- Do not overwrite `src/commands/games.ts` (it holds `trivia`, `fish`, `quest`). `duel`/`rizz` live in `src/commands/duels.ts`.
- Do not pass the real `DATABASE_URL` to local tests — it mirrors SQLite to Neon. Always prefix `DATABASE_URL=`.
- Do not use emoji inside canvas-rendered labels (Poppins has no emoji glyphs → tofu boxes). UI emoji in embeds/HTML are fine.
- Do not hard-code fonts or vendor paths differently in CSS vs `public/` layout: URLs are `/static/...` (served from `public/`), fonts at `/fonts/...`.
- Do not put `DISCORD_CLIENT_SECRET` or any secret in code, docs, commit messages or chat.
- Remember `node_modules` is not kept in checkpoints; run `npm install` after a restore if `tsc: not found`.
- `npm run build` only compiles TypeScript — it does not run `assets` or `art`; run them explicitly when data/renderer changes.
