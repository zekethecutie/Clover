# 07 · Design guide — Toro Inoue × Y2K × Frutiger Aero

Read this before drawing anything new for Clover World. The goal is a single recognisable look across three surfaces: **Discord image renders**, **the field guide site**, and **the 3D city**.

## 1. The cat (Toro Inoue-inspired, original design)

- **Body:** low-poly flat-shaded white/cream cat. Big round head (ellipsoid/icosahedron), slim small round torso, stubby cone ears (taller, with soft peach inner ear), short arms/legs, short upright tail. In the 3D city the cat root scale is 0.82 (ear tips ≈ 1.8 m) so it fits doors and streets.
- **Face (the soul):**
  - Default: sleepy half-lidded dark eyes, tiny `ω` mouth, soft radial pink blush.
  - Variations via the `face` slot: `Warm Smile` (happy arcs), `Starry Eyes`, `Playful Wink`, `Shy Blush` (bigger blush, dot eyes), `Smug Grin`.
  - Drawn as 2D strokes/canvas textures, never modelled in 3D.
- **Ears:** hidden under beanies/caps/buckets; visible with other headwear.
- **Fur:** 10 pastel palettes: Cloud White, Oat Cream, Mochi Pink, Ash Grey, Baby Sky, Mint Soda, Cocoa Brown, Charcoal Goth, Lavender Haze, Butter Gold. Default `white`.
- **Silhouette first:** with clothes on, the ears/head/face must still read as the same cat.
- **Expression in images:** `happy` when hugging/winning; otherwise calm sleepy.

## 2. Wardrobe language

Eight slots: `hair`, `hat`, `headphones`, `outfit`, `shoe`, `face`, `accessory`, `back`.

| Style | Examples |
| --- | --- |
| Y2K | Trucker Cap, Pink Y2K Headphones, Y2K Zip Hoodie, Silver Star Chain, Y2K Shoulder Bag, Starry Eyes, Space Buns |
| Goth | Goth Beret, Midnight Slip Dress, Goth Choker, Platform Boots, Tiny Goth Crown, Smug Grin, Little Black Blazer |
| Punk | Punk Spikes (Lime), Punk Plaid Set, Platform Boots, Star Earrings, Mini Skateboard, Playful Wink |
| Cute / kawaii | Bunny Ears Headband, Cocoa Twin Tails, Space Buns, Shy Blush, Warm Smile, Mary Janes, Soft Clogs |
| Frutiger Aero | Aero Gloss Headphones, Aero Shell Jacket, Aero Bubble Wings, Aero Halo, Aero Runners |
| Everyday / unisex | Classic Bob, Long Soft Hair, Bedhead, Curtain Bangs, Soft Bucket Hat, Cozy Knit Sweater, Denim Overalls, Clover Sport Jersey, Chunky White Sneakers, Knit Scarf, Sailor Collar Top |
| Respectful cultural fashion | **Festival Happi Coat** (short indigo festival coat with clover crest), **Hanbok-Inspired Day Dress** (pastel jeogori top + full skirt, described as a respectful everyday cut) |

Rules for new cultural pieces:
- Name them **"X-inspired"** or with a clear cultural name; describe them with respect as clothing people wear, not as costumes.
- Keep the silhouette simple and modest; avoid sacred symbols, caricature, or mixing unrelated cultures.
- Prefer everyday/celebratory clothing over religious attire.
- Make all body types / genders able to wear every item — there is no "male/female" split in the code.

## 3. Colour tokens (site & UI)

| Token | Hex | Use |
| --- | --- | --- |
| `--paper` | `#f2eee4` | Page background |
| `--cream` | `#fbf8f0` | Cards, windows |
| `--ink` | `#22302a` | Text |
| `--ink-soft` | `#4c5a53` | Body copy |
| `--green` | `#3aa268` | Primary buttons, accents |
| `--green-deep` | `#1f6b48` | Borders, links, labels |
| `--green-soft` | `#d9efdf` | Pills, chips |
| `--mint` | `#dcefe6` | Alternate band |
| `--sky` | `#cfe8f2` | Aero highlights |
| `--sky-deep` | `#7fc3da` | Aero frames |
| `--pink` | `#f2a9c4` | Stickers, highlights, rizz |
| `--butter` | `#f3dfa6` | Warm accents, dark-band text |
| `--lilac` | `#cfc3e6` | Minimal use |
| `--gold` | `#f1c40f` | Winners, coins |
| `--red` | `#e0554f` | REC dot, alerts |
| `--dark` / `--dark-2` | `#1b2a29` / `#243634` | Dark band, footer |

Room themes in `src/data/offices.ts → OFFICE_THEMES` follow the same soft palette (Mint Tile, Cream & Paper, Digicam Green, Butter Evening, Lavender Dusk, Midnight Blue, Aero Gloss, Y2K Chrome, Goth Noir, Punk Concrete, Sakura Soft).

## 4. Typography

| Role | Font |
| --- | --- |
| Editorial display (hero, h2) | **Fraunces** 900 / 700 italic |
| Body & buttons | **DM Sans** 400/500/700 |
| Pixel labels, window titlebars, OSD, badges | **Silkscreen** 400/700 |
| Cute card headings | **DotGothic16** 400 |
| Code, numbers in tables | **JetBrains Mono** 500/700 |

## 5. Y2K + Frutiger Aero surface rules

- **Digicam frame (images):** top-left `● REC`, top-right `SP 1600 ISO`, bottom date/time in amber pixel text, 4 corner brackets, light grain + scanlines + soft green/warm tint. Implemented in `digestOverlay()`.
- **Windows UI (site):** glossy gradient title bar (sky blue / mint / butter), traffic-light dots, rounded 18px cards, `inset 0 2px 0 #fff` highlight, chunky pill buttons with a darker bottom lip (`box-shadow: 0 4px 0`), pressed-down `:active` state.
- **Stickers:** rotated pixel-font badges ("LOW-POLY CAT", "Y2K VIBES") with white border + drop shadow.
- **Ticker:** dark strip with marquee, butter pixel text, ✦ separators; pauses on hover; disabled for `prefers-reduced-motion`.
- **Polaroids:** cream photo cards with slight rotation, hover straightens; shadow warm, never pure black.
- **Aero cues:** sky gradients at the top of the page, glossy translucent blues/greens, bubbles in the 3D city, rounded glassy window bars, soft sun + high hemisphere light.
- **No:** hard black backgrounds (except dark band/footer), neon magenta/cyan cyberpunk, glassmorphism blur overload, generic purple gradient SaaS hero, emoji as primary art (emoji only as small item icons / OSD clover in UI).
- **Accessibility:** keep contrast strong on cream/paper (ink on cream ≥ 7:1); all controls are real `<button>`/`<a>`/`<select>`; focus-visible outline 3px green; `prefers-reduced-motion` disables ticker/animation; images have `alt` text.

## 6. The city (browser)

- **Sky:** Y2K gradient `#8fcbe4 → #bfe4f0 → #e6f4ee → #f7efdd`.
- **Ground:** pale grass `#b9d9b0`, grey-blue roads `#8c989c`, cream sidewalks `#eae4d5`, plaza `#f0ead9` with ring.
- **Landmarks and colours:**
  - Clover Cafe — warm cream/apricot
  - Digicam — cool silver/glass blue
  - Pixel Arcade — lilac/deep purple
  - Oddities — pale green/clover
  - Wardrobe — baby pink gable
  - Clover Bank — cream/gold
  - Aero Cola — glassy sky blue
  - Y2K Mart — pink/cream gable
  - Music Box — lavender
  - Bakery — butter gable
  - City Hall — cream with green roof + clock tower (north)
  - Clover Hills Mansion — cream + terracotta roof on the far hill (north-west)
- **Props:** faceted and cherry trees, dark green lamps with warm glowing globes, wooden benches, stone lanterns, pastel flowers, translucent bubbles floating up, 38 spinning clover pickups, vending machines, red lanterns, vertical kanji signboards, plaques and neon billboards.
- **Signs:** generated canvas textures with Silkscreen text, windows, awning, door — plus vertical DotGothic16 kanji signboards, gold-on-red Chinese plaques and neon front billboards — keeps the 3D scene readable at a glance without texture files.
- **City layout (v14, `public/city.js`):** a dense Tokyo/Chinese street grid, not a ring road. Main avenues 12 m wide at x/z = 0, side avenues 10 m wide at ±42, 5 m sidewalks on every block edge, 16 blocks in a 134 m city. Four inner quarters: Marunouchi/City Hall (NE: clock tower, CLOVER BANK, FLOWER, offices), Shibuya (SE: round silver CLOVER 109 tower, cafe, wardrobe, arcade, karaoke), Chinatown (SW: four-tier pagoda, red lanterns, gold plaques, tea house, silk, market), Akihabara (NW: 22 m GAME TOWER with stacked neon signs, electronics and manga shops). Outer ring: flats, offices, shops and towers (CLOVER TOWER 27 m); **Clover Park** in the north block (pond, red arched bridge, hexagonal pavilion, cherry trees, stone lanterns, ducks); walled **Clover Hills Mansion** in the SW corner. The green `YOUR ROOM` arch is on the City Hall sidewalk; the cat spawns on the sidewalk facing east. Colours: roads `#8c989c`, sidewalks `#eae4d5`, park green `#4f9a72`, pond blue `#7fd0e2`, minimap dark green `#274b40`.
- **Street life:** 10 pastel cars loop the two lanes of the ±42 side avenues (never the main avenues or sidewalks), 36 traffic lights on all 9 intersections, crosswalks on every approach, lane dashes, manholes, 2 bus stops, City Hall flags, neon trims on towers/arcade, beacons on tower roofs, drifting clouds and aero bubbles, and 8 walking town cats (Mochi, Biscuit, Soba, Pepper, Udon, Tofu, Yuzu, Mikan) with name tags, catalogue hats/headphones/accessories and `E` chat lines about their district.
- **Minimap:** a rounded dark-green canvas in the top-right OSD (320 px, hidden/smaller on narrow screens) showing blocks, avenues, park + pond, 5 landmark dots, the room door, visible pickups, town cats and the rotating player arrow with "N".
- **Camera:** 3/4 follow, default distance 8.0, pitch shift by drag, zoom 4.2–24; dress-up zoom 5.4; collides against building colliders (with roof heights) and pulls in so it never clips inside; room camera fixed at `(0, 2.05, 5.9)`.
- **Page layout:** the 3D stage fills the whole viewport under the top bar. The customise panel is a slide-over drawer on the right (400px, full width on phones) opened by the Customize button or the Dress up / Room / Shop tabs; Explore, Esc, the ✕ button or the backdrop closes it. A ⛶ button toggles browser full screen.
- **Cat walk:** body bob `|sin(phase)| * 0.08`, slight roll, head nod; idle breathing; arms, legs and tail swing; soft blob contact shadow; the sun shadow map is baked once.

## 7. Image renderer look

- Flat shading with light direction `[-0.35, 0.82, 0.5]`; colours shifted in shadow, never pure black.
- Backdrops: `bath` (grey-green tile vibe), `street` (warm grey), `studio` (cream paper); room themes from `OFFICE_THEMES`.
- Interiors: checker floor, tiled wainscot, window with clouds (city skyline for tier ≥ 4, sun for tier ≥ 6), wall poster (clover motif), room badge, owner name + tier line.
- Caption plate on cat portraits: dark green pill, uppercase name in `CloverLP`, small title text.
- Battle poster: diagonal split gradient (teal vs pink by default; pink vs sky for rizz), sunburst rings, tilted 460px cat cards with white border and score circles, centre VS badge, bottom ribbon ("WINNER: …" or "DRAW! REMATCH?").
- Family portrait: warm paper, centred title + green rule, tilted photo cards (up to 5), name + role below each card.

## 8. Voice and copy

- Warm, dry, gently funny narrator. Short sentences. Never mean.
- Examples: "The cake was tiny. The chairs were tinier." · "A draw! Both cats keep their clovers." · "Dentistry pays for the boat. The boat does not pay for dentistry."
- User-facing replies: simple English, short, always end with a next step (`look`, `link`, `office`, …).
- Item names: evocative and playful ("Goth Beret", "Aero Gloss Headphones", "Clover Hills Mansion"), descriptions 1–2 sentences.
