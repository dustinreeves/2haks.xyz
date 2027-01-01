# 2haks.xyz

Apps that Dustin and Tripp build and run on **2haks.xyz**, a small shared server.
Each app has its own subdomain, and [projects.2haks.xyz](https://projects.2haks.xyz) has a card for every one.

This repo is a read-only mirror. The real code lives in Git repos on the server
and is copied here automatically, about every 5 minutes, after each commit
(see [docs/mirror.md](docs/mirror.md)). Please don't edit `apps/` or `server/` here,
because the next sync will overwrite your changes.

## Apps

<!-- apps:start -->
| App | Live at | By | What it is | Last commit |
|---|---|---|---|---|
| [Backrooms](apps/backrooms/) | [backrooms.2haks.xyz](https://backrooms.2haks.xyz) | Tripp | A first-person horror maze with three levels: yellow rooms, a cold concrete warehouse and the flooded Pool Rooms. Every run is a new random layout, with flickering lights, a camcorder screen shader and a tall black stalker that only moves when you look away. Find the exit. | `0b97f75` 2026-11-30, Tripp: Add Level 2: The Pool Rooms |
| [Boss Builder](apps/bossbuilder/) | [bossbuilder.2haks.xyz](https://bossbuilder.2haks.xyz) | Co-authored | A 2D platformer where you play the boss! Build a trap-filled level, then stop the horde of AI heroes racing for the flag and earn golden coins for new traps, bosses and upgrades. | `9945c81` 2026-10-01, Tripp: Explain squish recovery in help |
| [Chemo Crew Quiz](apps/chemoquiz/) | [chemoquiz.2haks.xyz](https://chemoquiz.2haks.xyz) | Dustin | A chemotherapy quiz made for Courtney's nurse friends: Diedra, Jessica, Jennifer, Austina, Jody, Lisa, Laura, Wendy and Elizabeth. Pick your name, answer 12 random questions (extravasations, nadirs, antidotes, hazardous-drug safety), and learn something from every explanation. | `2717f4a` 2026-10-01, Dustin Reeves: Add Chemo Crew Quiz for Courtney's nurse friends |
| [Fire Asteroids](apps/fireasteroids/) | [fireasteroids.2haks.xyz](https://fireasteroids.2haks.xyz) | Tripp | Pilot a little ship through a field of burning asteroids. Spin, thrust and shoot: big rocks split into smaller ones, and every wave is harder. Classic has 3 lives, hard has one. | `b0d6d94` 2026-11-29, Tripp: Mark deployed |
| [Fire Breakout](apps/firebreakout/) | [firebreakout.2haks.xyz](https://firebreakout.2haks.xyz) | Tripp | Brick-breaker with neon bricks, armoured blocks and falling power-ups: wide paddle, multiball, slow ball, fireball and extra lives. Clear five different walls, then do it faster. | `ca00cae` 2026-11-29, Tripp: Mark deployed |
| [Fire Chess](apps/firechess/) | [firechess.2haks.xyz](https://firechess.2haks.xyz) | Tripp | Real chess against the computer: every rule including castling, en passant and promotion. Pick easy, medium or hard, checkmate it to win, and score bonus points for captured pieces and speed. | `09334d3` 2026-11-30, Tripp: Mark deployed |
| [Fire Dodge](apps/firedodge/) | [firedodge.2haks.xyz](https://firedodge.2haks.xyz) | Tripp | Fireballs rain down faster and faster. Weave between them, grab gold coins for bonus points and see how long you can survive. Classic or chaos mode. | `7117bae` 2026-11-29, Tripp: Mark deployed |
| [Ember: Dead Signal](apps/fireember/) | [fireember.2haks.xyz](https://fireember.2haks.xyz) | Tripp | A 3D first-person shooter with a story. Explore two big connected maps (a research station and the mine beneath it), read the terminals, fight ash-skinned creatures and two bosses, and shut it all down. Real photo textures and custom shaders, built with three.js. | `353f55f` 2026-11-29, Tripp: Poly Haven textures and animated Quaternius monster models |
| [Fire Flappy](apps/fireflappy/) | [fireflappy.2haks.xyz](https://fireflappy.2haks.xyz) | Tripp | Tap to flap a glowing fire bird through gaps in fiery pillars. Classic or hard mode: how many gaps can you thread before you crash? | `86e024b` 2026-11-29, Tripp: Mark deployed |
| [Fire Memory](apps/firememory/) | [firememory.2haks.xyz](https://firememory.2haks.xyz) | Tripp | A fast memory card game: flip cards, find every matching pair and beat the clock. Easy 4x4, medium 6x4 or hard 6x6, with a 2-second penalty for each wrong guess. Fastest time wins. | `8957426` 2026-11-29, Tripp: Mark deployed |
| [Fire Pong](apps/firepong/) | [firepong.2haks.xyz](https://firepong.2haks.xyz) | Tripp | Pong with power-ups on Tripp's own Fire Raze engine: bigger paddles, multiball, shields, magnets and portals pop up on the table. Play the computer or a friend, and put your wins on the leaderboard. | `79449a5` 2026-11-10, Tripp: Everybody can tilt: own tilt keys per player, on-screen tilt buttons on touch screens |
| [Fire Racer](apps/fireracer/) | [fireracer.2haks.xyz](https://fireracer.2haks.xyz) | Tripp | A top-down time trial round a glowing circuit: drift the corners, hit boost pads and chase the fastest time. Race 1, 3 or 5 laps and put your time on the leaderboard. | `b85a1f8` 2026-11-29, Tripp: Mark deployed |
| [Fire Snake](apps/firesnake/) | [firesnake.2haks.xyz](https://firesnake.2haks.xyz) | Tripp | Snake with a glowing fire trail: eat apples, grab golden ones for big points and potions to slow time. Play classic walls, wrap-around or speed mode, and put your score on the leaderboard. | `bebbdda` 2026-11-29, Tripp: Mark deployed |
| [Fire Tetris](apps/firetetris/) | [firetetris.2haks.xyz](https://firetetris.2haks.xyz) | Tripp | Falling-block puzzle with a hold box, ghost piece, fair 7-piece bag and fiery line clears. Play marathon, a 2-minute ultra sprint or hard mode and chase the high score. | `7601303` 2026-11-29, Tripp: Mark deployed |
| [Gun Designer](apps/gundesigner/) | [gundesigner.2haks.xyz](https://gundesigner.2haks.xyz) | Dustin | Pick a base gun (pistol, SMG, rifle, shotgun or ray gun), bolt on barrels, muzzles, grips, stocks, sights and magazines (rubber duck and actual banana included), paint it, and spin it around in 3D. Save it to the gallery and share the link. | `11a5814` 2026-10-01, Dustin Reeves: Frame the gun a little tighter |
| [home](apps/home/) | not listed yet | Dustin Reeves | No showcase card yet. | `847e3e9` 2026-12-31, Dustin Reeves: Add Works in Progress playtest at the bottom (Mole Patrol, email code, comments) |
| [2haks Game Maker](apps/maker/) | [maker.2haks.xyz](https://maker.2haks.xyz) | Dustin | Make your own games by hand: draw a level, playtest it, save it, and download your game as one offline HTML file. The whole maker is a free download too — no AI, no accounts, no internet needed. | `4abb244` 2026-12-31, Dustin Reeves: Add 2haks Game Maker: make and download your own games offline, no AI |
| [Pixel](apps/pixel/) | [pixel.2haks.xyz](https://pixel.2haks.xyz) | Dustin | Draw pixel art on a 20×20 or 40×40 grid with pencil, fill, colour picker and select-and-move tools, then save it to a shared gallery or download it as a PNG. | `edd8ed8` 2026-10-01, Dustin Reeves: Note showcase listing in project state |
| [Pod Pile](apps/podcasts/) | [podcasts.2haks.xyz](https://podcasts.2haks.xyz) | Dustin | A podcast player for the biggest shows: Apple's top 100 (overall or by genre), search for anything else, follow shows, queue episodes and pick up where you left off. Every episode streams straight from the creator's own feed, so nothing is copied here. | `d9d78bd` 2026-10-02, Dustin Reeves: Add Pod Pile: podcast player for the biggest shows, streamed from creators |
| [Portal Fan Lab](apps/portal/) | [portal.2haks.xyz](https://portal.2haks.xyz) | Tripp | An unofficial Portal fan game on Tripp's own Fire Raze engine: solve test chambers with a portal gun, cubes, buttons and flings, while GLaDOS judges you and Jim the tiny silent core floats along. | `41c6cb5` 2026-11-23, Tripp: Abilities: data-driven 3D player powers from Remix Workbench |
| [Portal Quiz](apps/quiz/) | [quiz.2haks.xyz](https://quiz.2haks.xyz) | Tripp | An unofficial Portal fan game quiz: shoot a blue portal onto the right answer, then jump into the orange one. GLaDOS judges you, and Jim the tiny silent core floats along. | `6a7a628` 2026-10-02, Tripp: Keep API idle connections open longer than Caddy to avoid 502s on POST |
| [2haks Projects](apps/showcase/) | [projects.2haks.xyz](https://projects.2haks.xyz) | Co-authored | The home page for every app Dustin and Tripp build on 2haks.xyz. Each app gets a card showing what it does and how to use its API and CLI. | `371af82` 2026-12-31, Dustin Reeves: Add 2haks Game Maker card |
| [Tripp's Delivery](apps/trippsdelivery/) | [trippsdelivery.2haks.xyz](https://trippsdelivery.2haks.xyz) | Tripp | An order page for friends: pick water ($2 each, shared stock), dog sitting ($95 for 2 days) or lawn mowing ($39), and Tripp gets the order. Desktop computers only. | `7f33957` 2026-10-12, Tripp: Add ntfy order notifications |
| [wip](apps/wip/) | not listed yet | Dustin Reeves | No showcase card yet. | `3688404` 2026-12-31, Dustin Reeves: Add Works in Progress playtest gate: email code, one play, rating + comments |
<!-- apps:end -->

## What's in this repo

| Path | What it is |
|---|---|
| [`apps/<name>/`](apps/) | Each app's code, as committed on the server. Each one has its own `RUNBOOK.md` and `PROJECT_STATE.md`. |
| [`server/Caddyfile`](server/Caddyfile) | The live web server config: one block per subdomain. |
| [`server/PORTS.md`](server/PORTS.md) | Which local port each app uses. |
| [`docs/server.md`](docs/server.md) | How the server is set up. |
| [`docs/new-app.md`](docs/new-app.md) | Checklist for launching a new app. |
| [`docs/mirror.md`](docs/mirror.md) | How this repo is kept up to date. |
| [`scripts/sync.py`](scripts/sync.py) | The mirror script. |
