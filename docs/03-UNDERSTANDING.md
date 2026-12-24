# 03 · Our understanding of what the user wants

Short version: **make Clover feel like a cult-classic 2003 low-poly pet game that happens to live inside Discord.** One shared world, one cat, one economy, with the same renders on Discord and in the browser.

## What "Toro Inoue style" means for us
- White/cream round cat; large simple head; small body; simple limbs.
- Face: sleepy half-lidded dark eyes, tiny `ω` cat mouth, soft pink blush circles. No nose needed.
- Everything else is low-poly flat-shaded geometry with gentle pastel colours.
- Faces and small details (jacket stripes, eyes) are **2D textures/drawings on top of 3D low-poly meshes**.
- Wearing clothes changes the silhouette and colour, but the cat stays recognisable.

## What "Y2K + Frutiger Aero mix" means for us
- **Y2K**: early-digital nostalgia — pixel/Silkscreen labels, digicam frames, CD-case gloss, chrome, baby pink, lilac, lime, "REC / ISO / date/time", stickers, JPEG grain, scanlines.
- **Frutiger Aero**: 2004–2010 optimism — clear blue sky, glossy translucent cyan glass, bubbles, green grass, soft sun, rounded pill buttons, gradient highlights.
- Mix: warm paper background + glossy aero panels + pixel labels; the city is a sunny pastel town with hovering bubbles and a clover fountain; digicam frame overlays tie everything together.
- Not "cyberpunk neon", not "corporate SaaS", not "minimal brutalist".

## What "city" means
- A real, explorable 3D city (Three.js) on `/world`, not just a single room. Since v14 the user asked for a **proper, expansive, dense city based on Tokyo and Chinese cities** — so the central plaza/fountain in the road crossing is gone and the city is a street grid:
  - main avenues at the centre, side avenues at ±42, 5 m sidewalks, 16 blocks, 94 buildings;
  - four themed inner quarters: Marunouchi/City Hall, Shibuya (CLOVER 109 tower), Chinatown (pagoda, lanterns), Akihabara (GAME TOWER);
  - outer ring of towers/flats/shops, Clover Park with pond, bridge, pavilion and ducks in its own block, walled Clover Hills Mansion in the south-west corner;
  - a **YOUR ROOM** arch on the City Hall sidewalk that enters your own room interior;
  - 38 spinning clovers that respawn and pay 5 🍀 to linked players, 8 walking town cats with `E` chat, digicam photo with `P`, minimap in the top-right;
  - **deterministic** layout (seeded random only) so every load is the same city.
- Walking with WASD / arrows / on-screen D-pad; drag to look around; wheel to zoom.
- The user's direction for the Claude phase: **polish everything** — accuracy, density, graphics, the Toro cat, sizing, the map, gameplay and the general finish.

## What "the 3D stuff shows as images in Discord" means
- A server-side software renderer (`src/lib/lowpoly.ts`) draws PNGs with no GPU: cat portraits, interiors, battle posters, family portraits.
- All images share the digicam treatment (OSD, grain, soft tint) so they read as photos from the same world.
- Commands generate a fresh image from the player's current look whenever something visual happens.

## What "customise like Talking Tom/Angela, in Discord and on the site" means
- Discord: `look` → portrait + follow-up menu/buttons; click → new portrait in the same message.
- Site: live 3D cat + wardrobe UI + shop + room designer; edits are saved to the same user row (`users.inventory`, `users.stats`, `offices`), so Discord images reflect website changes and vice versa.

## What "Roblox character customizability" means here
- Many slots, many items, lots of free mixing; most items are unisex.
- Fur colours are free so players can make the cat their own.
- Fashion styles are grouped loosely (Y2K, goth, punk, cute/kawaii, aero, preppy, everyday, respectful cultural festival pieces).

## What "full documentation for Claude" means
- The docs are not a sales pitch. They are a working manual: goals, prompts, understanding, plan, architecture, design tokens, how to test, how to keep going, and what is unfinished.
- Future agents should update docs when they change code; `docs/09-CHANGELOG.md` and `docs/04-PLAN.md` must stay current.

## What changed in our understanding (2026-12-24, handoff)
- The city is a street grid modeled on Tokyo and Chinese cities, built in a separate deterministic layout module (`public/city.js`). Parks belong in their own block, never on a road crossing. Randomness in the layout is a bug; gameplay variety comes from the town cats, traffic and the player.
- Development moves to Claude. The user wants a complete polish pass, so the open list in `04-PLAN.md` and `06-HANDOFF.md` §8 is the working agenda.

## Assumptions we made (check with the user if it matters)
1. Discord login uses OAuth2 `identify` only (no email, no guilds) with scrypt-hashed session tokens in SQLite.
2. Website shop sells only cosmetics and furniture (`type === 'cosmetic'`); everything else (stocks, collectibles, companies) stays in Discord to avoid duplicating game rules.
3. Guest visitors on `/world` can walk the city and preview looks locally but cannot save until they link.
4. Collected city clovers pay 5 🍀 each to linked players (rate-limited `POST /api/world/pickup`; 38 pickups, respawn 26 s). Guests only see the local counter and a link prompt. Keep the payout small and rate-limited.
5. Clover Bay/pond is decorative; no fishing there (fishing stays in Discord).
6. Duel bets are zero-sum between players, 50–25,000 🍀 cap, free duels allowed; rizz battles are free and instant.
7. Families are chosen names from Discord (players), not NPCs; portraits show up to 5 members.
8. Public URL and secrets come from env vars only. We never copy secrets from screenshots or `.env` into code or chat.
