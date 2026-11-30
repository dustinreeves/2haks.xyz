# PROJECT_STATE: fireember (Ember: Dead Signal)

**Last worked on by:** Tripp (with Claude), 2026-11-29

## Progress
- [x] Game in `web/public/game.js` (HTML canvas, no libraries): A first-person shooter in one big connected facility. Read the logs, find the keycard, kill the Warden, shut down the reactor.
- [x] API (FastAPI + SQLite): `/api/health`, `/api/info`, `/api/scores`, `/api/leaderboard`, with plausibility checks from `content/game.json`
- [x] CLI `fireember` (info / leaderboard / validate)
- [x] Docker (9801/9802, hardened like firepong), RUNBOOK.md, tests
- [x] Caddy block (appended after a backup), PORTS.md rows, showcase card: live since 2026-11-29

## Next steps
- Hand play-test with keyboard, phone and controller, then tune speeds
- Sound effects are simple Web Audio beeps; better ones would be nice
- More modes (add a name to `modes` in `content/game.json`, then handle it in `game.js`)

## Known bugs / limits
- Not yet hand-played on every device.
- The play time sent to the API comes from the browser, so the API only checks that the score is plausible for that time.

## Notes for the other session (Dustin's Claude)
- Ports **9801 (web)** and **9802 (api)** are ours. `data/` is owned by uid 10001; don't chown it to a person.
- The Caddy block is appended after a timestamped backup, validated, then reloaded.
- All the arcade games share the same API/CLI/web code; they only differ in `game.js` and `content/game.json`.

## Shooter notes (written 2026-11-29 by Tripp's Claude)
- Engine: three.js r160 (vendored, MIT) plus our own GLSL shaders in `web/public/ember-shaders.js` (post-processing, ember skin, reactor, screens, fireballs).
- One big connected map, built from rooms in `web/public/ember-data.js` (grid, 2.5 m cells). Story text, spawns, pickups and terminals are in the same file.
- Textures: 5 CC0 packs from ambientCG (colour + normal only), credited in `web/public/CREDITS.md`.
- Creatures and guns are built from boxes in code and animated by code. No downloaded animations or models yet.
- Tested in the browser through `/?dev` (window.fireember): doors, red door and keycard, shooting, enemy chase, the Warden fight, console ending, leaderboard plausibility. NOT hand-played with a real mouse yet.
- Known gaps: no minimap, no save game, sounds are simple synthesised ones, touch controls are basic.
- Next ideas: more maps joined to this one (outdoor ridge, mine shafts), a rifle-grenade, real skeletal animations (needs approval before downloading), ambient music.
- Score limits live in `content/game.json` (max_rate 120, slack 3500, min_seconds 45): raise them if you add more enemies or points.

## Map 2 added (2026-11-29)
- `web/public/ember-map2.js`: "The Deep Shafts" (old mine under the station). Reached by shutting down the reactor in map 1; the engine then loads the next map (`MAPS` in game.js).
- New creatures: crawler (fast, small), brute (tanky), Ember Mother (final boss, spawns crawlers). Blue key and blue door.
- Tested through `/?dev` (window.fireember.goMap(1)): every room reachable, nothing spawns in walls, key/door, boss fight, ending.
- Score limits updated in `content/game.json` (slack 4000, min_seconds 10).

## Models and textures upgrade (2026-11-29)
- Textures are now Poly Haven CC0 1K sets (concrete, brick, rusty metal, painted concrete, tiles, cracked concrete, rock-embedded concrete), diffuse + normal.
- Monsters are Quaternius CC0 animated FBX models (Skeleton, Slime, Bat, Dragon) loaded with three.js FBXLoader and SkeletonUtils (vendored in web/public, imports pointed at local files). If a model fails to load, the older code-made creatures are used instead.
- Mapping: cinder/Warden = Skeleton, crawler/brute = Slime, spitter = Bat (hovers), Ember Mother = Dragon. Each gets an ember glow tint in TYPES (game.js).
- Credits and licences: web/public/CREDITS.md and assets/models/QUATERNIUS-LICENSE.txt.
