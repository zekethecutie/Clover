# 01 · Goals

This file is the "why". It changes only when the user changes direction. Every other doc points back here.

## The product in one line

**Clover** is a deep Discord economy and life game with a playable website called **Clover World**: a nostalgic Y2K city where your Toro Inoue-style low-poly cat lives, dresses, works, gets rich, falls in love and owns a home — and everything you do in Discord shows up as soft low-poly digicam images.

## The user's goals

### 1. A real, deep Discord game (already the base of the repo)
- One currency (🍀 Clovers), prefix `c?` **and** a slash command for every command.
- Jobs with real shift timers, grades, tips, promotions, many career tracks.
- Companies, industries, staff, marketing, offices with real revenue bonuses.
- Market (stocks/commodities/tokens), **collectibles with their own live value curves**, gold bullion tied to the live GOLD price, auctions with varied lots, player trading.
- Daily/weekly/monthly rewards with streaks, bank interest, loans, gambling, trivia, fishing, quests, pets, lottery, polls, achievements, moderation.
- Social life: marriage, divorce, adoption, family tree, hugs/pats.

### 2. Clover World: the look and feeling
- **Toro Inoue-inspired**: a soft white, round low-poly cat; 2D cute face textures on low-poly 3D models; sleepy half-lidded eyes, tiny ω mouth, soft blush.
- **Nostalgic Y2K** and a **Frutiger Aero** mix: digicam OSD frames (REC, ISO, date/time, grain, scanlines), glossy blue-green glass, bubbles, early-2000s city aesthetics, soft pastel palettes, pixel display fonts with warm editorial serif.
- **Niche, soft aesthetic** — cosy and stylish, never harsh, never generic "tech dark mode".
- The website world is a **city**: walk around a real 3D town with shops, plaza, fountain, houses, City Hall, a mansion on the hill; enter your own room; collect clovers.

### 3. The 3D work shows up in Discord as images
- "Visual webnovel" feel: commands post generated PNGs framed like old digicam photos.
- Every cosmetic can be rendered on the cat in Discord.
- Buying/upgrading an office/house/mansion posts a rendered photo of the new space with your cat inside.
- Fun image commands: `duel @user [bet]` (accept → versus poster), `rizz @user` (rizz battle poster), `family` (family portrait), `look` (avatar portrait).

### 4. Avatar customisation in Discord and on the website
- `look` posts the cat portrait **with follow-up controls**: a select menu of your owned cosmetics across slots, buttons for fur colour, mood, "Surprise me", "Take all off", plus a link button to the website. Every click re-renders the image in place.
- Website is linked to Discord:
  - Discord OAuth (`/auth/login` → `/auth/callback`) when `DISCORD_CLIENT_ID` + `DISCORD_CLIENT_SECRET` are set.
  - Fallback: `link` command gives a 6-character one-time code, entered on `/world` (works everywhere, no OAuth required).
- On `/world` you see and change your cat live in 3D, like Talking Tom/Angela: fur, outfits, shoes, hair, hats, headphones, faces, accessories, back items; changes save instantly to the same account the bot uses.

### 5. A ton of Roblox-like cosmetics
- Many wearable slots: `hair`, `hat`, `headphones`, `outfit`, `shoe`, `face`, `accessory`, `back`.
- ~60 wearables at the time of writing (plus 18 furniture pieces), covering:
  - Y2K (trucker cap, pink headphones, lilac zip hoodie, silver star chain, shoulder bag, starry eyes),
  - Goth (beret, slip dress, choker, platform boots, tiny crown, smug face),
  - Punk (lime spikes, plaid set, boots, star earrings, mini skateboard),
  - Cute/kawaii (space buns, bunny ears, twin tails, shy blush, warm smile),
  - Frutiger Aero (aero headphones, shell jacket, bubble wings, halo, runners),
  - Unisex everyday (bob, long hair, messy hair, bucket hat, overalls, sweater, jersey, sneakers, scarf),
  - Respectful cultural fashion (Festival Happi Coat, Hanbok-Inspired Day Dress) — inspiration, not costume.
- All fur colours are free to switch (10 soft palettes, diverse and cute).
- Faces are **2D canvas/canvas-texture drawings on low-poly models** (both in the server renderer and in the browser Three.js cat).

### 6. Homes, offices, mansions with generated spaces
- 8 property tiers: Studio Nook → Clover Loft → Old Town Office → High Street Studio → Clover Tower Floor → Clover Suburb House → Aero Glass Villa → Clover Hills Mansion.
- Each tier has a company revenue bonus, staff bonus, furniture slots, wall/floor look and default decor (houses/mansions come with a sofa and kitchen; bigger places get a city skyline view).
- 18 furniture pieces, 11 themes (including Aero Gloss, Y2K Chrome, Goth Noir, Punk Concrete, Sakura Soft).
- `office` (aliases `room`, `desk`, `home`, `house`, `mansion`, `property`) shows the rendered room, bonuses, placed furniture; `office upgrade` charges and renders the new place.

### 7. Documentation, always current
- Explain what we are doing, the user's goals, the prompts verbatim, our understanding, the ideal plan, and the skills needed for Claude Opus/Sonnet to continue.
- Update the changelog and plan on every meaningful change.

## Non-goals / guardrails
- Do **not** print, copy or commit secrets (Discord token, Neon URL, session secret). Use environment variables; tell the user to set them in Render or `.env`.
- Do not add pay-to-win, real-money trading, loot gambling with real currency, or dark patterns.
- Do not copy Toro Inoue assets, logos or characters: only take inspiration (soft white round cat, sleepy face on low-poly body).
- Keep cultural fashion respectful: pieces are named "inspired" and described with care.
- Keep the bot safe and polite: no insults, no harassment mechanics; duels and rizz battles are light-hearted.
