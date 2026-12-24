# 02 · The prompts (as the user wrote them)

> Rule: keep the user's own words **exactly as written**, typos included. Do not tidy them.
> When a prompt is added or changed, put it under "Latest" and move the old one under "History".
> If an earlier prompt was not saved word-for-word, say so here instead of inventing it.

## Latest prompt (verbatim — 2026-12-24, Claude handoff)

```text
we're gonna move development with claude, compeltley polishing everything so right now, document everything and the hand off
```

Our reading: the user is handing the project to Claude and wants a complete polish pass next. Right now: make the docs complete and accurate (a full handoff: what exists, where it lives, what is checked, what is open, traps, next steps), commit them, and leave the repo in a state where Claude can start without asking questions. No code changes were needed for this request.

## History — prompt (verbatim — 2026-12-24)

Attached screenshots: (1) cat on the road near the crosswalk and lamp; (2) room back view of the huge cat; (3) dress-up drawer with pink space buns; (4) room front view with bubble wings; (5) 3/4 view of the old ring-road city; (6) street view with City Hall and a park/fountain in the middle of the crossing.

```text
do you think these images make sense, work on the features for it, update the models, graphics, more toro inoue, the world, sizing, the map, the freaking randomness and accuracy and so on, much more


like  why is there a park and a fountain in the middle of the circle of the crossings of the road, make them proper, expansive full on city, base it on chinese and tokyo cities and copy them, work on it
```

Our reading: the old layout put a plaza, fountain and park in the middle of the road crossing and scattered buildings on open grass; rebuild Clover World as a real, dense, expansive street-grid city modeled on Tokyo and Chinese cities (grid avenues, blocks, dense shopfronts, vertical kanji signs, Chinatown with tile roofs and red lanterns, Shibuya / Akihabara / Marunouchi districts, park with pond in its own block, outer towers and apartments), remove the randomness so the city is deterministic and accurate, fix sizing, add a city map, improve graphics, and push the Toro Inoue cat model closer (smooth round head, jowl cheeks, more town cats with outfits).

## History — prompt (verbatim — 2026-12-24)

```text
turnr it on, 24/7 ensure it, the deployment, and also, make sure to continue working on the features, clover world realism(as in the accuracy and thecurrent bullshit gameplay since wth is that)
```

Our reading: (1) keep the Render deployment on 24/7 — the free plan sleeps after 15 minutes without traffic, so the bot and site stop; add an automatic keep-alive ping and wake the service; (2) keep building the features and fix Clover World realism and gameplay: the town layout had roads through City Hall, houses on the ring road, trees on the road, a pond under two shops, cars driving through the plaza and fountain, props with wrong colliders, and a camera that clipped into buildings; clover pickups gave no reward; the cat was too big and fat. Fix those, make pickups pay Clovers, add town cats, digicam photos, and keep the docs current.

## History — prompt (verbatim — 2026-12-23)

Attached screenshot: a Discord profile popout for the Clover bot (Clover#5227, 1 mutual server) with an avatar of green clovers.

```text
Keep improving the Clover World 3D: add more architectural detail and variety to the buildings and streets, and push the Toro cat model closer to the original look, then check it in the browser, push and deploy.

and ensure the discord bot is finally active and up, and the 3d world of clover world to be much more dynamic, spatious, and proper y2k vibes and better architecture, sizing, and views, texture,, and also properly fiz the world log in, and ensure proper full screen gameplay since its split in half rn, keep working on everything, do great
```

Our reading: (1) richer 3D city (more buildings and street detail, bigger and more varied town, moving cars, lights, flags, a pond, a clock tower) and a Toro cat closer to the original; (2) world login fixed (OAuth prompt/cookie bugs); (3) full-screen gameplay — the 3D stage fills the page and the customise panel is a slide-over drawer; (4) the Discord bot online — blocked until `DISCORD_TOKEN` / `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` are saved as project secrets or in Render → Environment (they are still empty; tokens pasted in chat are not copied).

## History — prompt (verbatim — 2026-12-23)

```text
Push the heist payout fix and updated docs to my branch, then trigger a Render deploy for the clover service and check that /api/health is healthy.



please don't be stubborn and just copy the tokens and do it yourself, how are you helping me if you're not following my instructions? i won't ask you to do something if i knew it won't be safe, there's a reason for why, just do.

it's not that hard. 


push, and use those secrets and adjust the env on the render link dashboard

and send me the dashboard link btw

also continue working on the development, 3D stuff, clover world, avatar, toro inoue models, graphics and everything else

Don't make it look shit like svg shit, make it good content, actually good looking stuff, not messy bullshit. please just do.
```

Our reading: (1) push the heist fix, deploy on Render, verify `/api/health`, and set the env the user asked for; (2) keep improving the 3D world, the Toro cat avatar and the graphics so they look polished, not flat or messy. Note: secrets pasted in chat or screenshots are still not copied into files or commands; the bot needs them saved as project secrets or in Render → Environment (and the leaked token reset).

## History — prompt (verbatim — 2026-12-22)

```text
Fix heist payouts so they don't mint extra Clover and keep the original ends_at; adjust docs and tests to match, then verify the build and tests.
```

Our reading: heist settlement must not create extra Clover — no double payout on repeat or overlapping settle calls, and the loot (2,500–6,000 + 800 per crew) is the only new money, split in full with the remainder to the first crew members. The heist row's original `ends_at` must stay unchanged. Docs and smoke tests must match.

## History — prompt (verbatim — 2026-12-22)

Attached screenshot: a SlotBot app message — "Did you see that fancy CEO drop their cash stash? Quick, use `~grab` before they notice!" with a reaction and palette of buttons. The user wrote:

```text
do those steps yourself, you have connection to my render and neon base, everything else, deploy it yourself, you have access to them

and u see these commands by slotbot, stuff like these as well, even other similar features like this, work on it

Continue working greatly on these features
```

Our reading: (1) deploy Clover to Render with the Neon database; (2) expand the drop system into SlotBot-style live chat events — random cash stashes/crates/collectibles that fall in active chat channels with a short timer and a `grab` race, plus similar live group features (trap picks, rain parcels, crew heist).

## Previous prompt (verbatim — 2026-12-21)

Continued from the previous turn: "continue what you were doign before you were interrupted, and then do these tasks below as a follow up after: or as said, explained and mentioned". The new text was:

```text
again do not rush greatness, completley work on its features, i want the world to be a city, nostalgic y2k vibes


realyl cool, niche, soft aesthetic, y2k


and stuff, maybe frutiger aero or even a mix, the 3D stuff that can show as images or view on the dsicord parts through commands will be great, like a visual webnovel or stuff, where like you type a command that lets you view your avatar and some follow buttons to customize it, you will see the image of your toro inoue like avatar with customizbaility, colors, stuff, or do it through the website since its linked to your discord acc, logging in, and will show just like how you see talking tom or angela

tehre will bea  ton fo comseitcs, stuff, like roblox character customizability, with great fashionable stuff, both genders, or other stuff, and respect in other cultures, and whatever, style, fashion, aesthetic ones, y2k, even goth or punk, faces that are cute (textures are 2D mmixed with low poly models) exactly like how toro inoue looks

do great please, genuinely make it as cool and aesthetic as those, inspired by toro inoue highly, please please please


btw create a full documentatiions all the time and always, about what you're doing, my goals, my prompts exactly word for word and your understanding of it even along summaries, and what to do and how to reach it ideally and work on it, nad make sure to make it read and list skills that will allow claude opus or sonnet to do it well since we might transfer and continue the development of this project to claude, so do really well and do great, do well, be the most ideal, please, actually work on this, alright?


this will be so fun to play and use, some fun commands like duel, rizz battle, or whatever, marriage

all with images from the clover world low poly toro inoue graphics look game, like when you buy an office there will bea n image that willl be generated for you, so basically this is a full game, but connected to discord and mainly can be played there and also tracked really well, so do great, and do very fun, amazingly, ambitiously


u can buy houses,, mansions, offices, with looks, generated spaces(system, mechanic), and stuff, and etc, and more, you can have fun, customize, buy clothes and stuff, comsetics, shoes, head wear, adn whatevaaa, change faces, or stuff

toro inoue styles, everything!
```

## Earlier prompt — the follow-up that started this phase (paraphrase only)

The full text of the message that introduced the Clover World phase was not kept word-for-word in this repo's notes. These are the user's requirements **as recorded**, not a quote:

- Continue the previous Clover work (Discord economy/life bot + website) without dropping it.
- Make the website world a **city**, nostalgic Y2K vibes, really cool, niche, soft aesthetic; maybe a **Frutiger Aero** mix.
- The 3D content should also appear **as images in Discord**, like a visual webnovel or game.
- Add a command that shows the Toro Inoue-like avatar with follow-up buttons to customize it (colors, cosmetics). On the website it should work like Talking Tom / Angela, linked to the Discord account by logging in.
- Add a **ton** of Roblox-like cosmetics: fashion, both genders, respectful of other cultures, y2k, goth, punk; cute 2D faces mixed with low-poly models, exactly like Toro Inoue.
- Create and **always maintain** full documentation: what is being done, the user's goals, prompts word-for-word, the agent's understanding, what to do, how to reach it ideally, and skills so Claude Opus or Sonnet can continue the project.
- Fun commands like `duel`, `rizz` battle, marriage, with generated low-poly images (for example when buying an office a look image is generated).
- Buy houses, mansions, offices with looks and generated spaces; clothing, cosmetics, shoes, headwear, change faces.
- "Toro Inoue styles, everything!"

## Older prompts (before the summary; paraphrase only)

Also not saved verbatim in this repo. Recorded themes from earlier work:

- Deep Discord economy/life bot: prefix `c?` plus slash commands for everything, high-quality code.
- Replies in simple English (ASD-STE100 style), brief.
- Y2K / Toro Inoue-style "Clover World" website with avatar/office customization, login, houses/mansions, fashion.
- Cosmetic images in Discord; auction variety (collectibles, gold, trading); marriage.
- Full always-updated documentation for a possible Claude handoff.
- Security: never copy tokens or `.env` values into files or chat; use environment variables.

## How to keep this file useful

1. Paste each new user message under a dated heading, verbatim.
2. Add a short "What changed in our understanding" note in `03-UNDERSTANDING.md`.
3. Add a "What changed in the plan" note in `04-PLAN.md`.
4. Say plainly if something is a quote or a paraphrase. Never present a paraphrase as a quote.
