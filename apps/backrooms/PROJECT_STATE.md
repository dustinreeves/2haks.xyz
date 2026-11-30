# PROJECT_STATE: backrooms (Backrooms: Level 0)

**Last worked on by:** Tripp (with Claude), 2026-11-29

## Progress
- [x] Game in `web/public/game.js` (HTML canvas, no libraries): Endless yellow rooms, buzzing lights and something that only moves when you look away. Find the green exit.
- [x] API (FastAPI + SQLite): `/api/health`, `/api/info`, `/api/scores`, `/api/leaderboard`, with plausibility checks from `content/game.json`
- [x] CLI `backrooms` (info / leaderboard / validate)
- [x] Docker (9901/9902, hardened like firepong), RUNBOOK.md, tests
- [x] Caddy block (appended after a backup), PORTS.md rows, showcase card: live since 2026-11-29

## Next steps
- Hand play-test with keyboard, phone and controller, then tune speeds
- Sound effects are simple Web Audio beeps; better ones would be nice
- More modes (add a name to `modes` in `content/game.json`, then handle it in `game.js`)

## Known bugs / limits
- Not yet hand-played on every device.
- The play time sent to the API comes from the browser, so the API only checks that the score is plausible for that time.

## Notes for the other session (Dustin's Claude)
- Ports **9901 (web)** and **9902 (api)** are ours. `data/` is owned by uid 10001; don't chown it to a person.
- The Caddy block is appended after a timestamped backup, validated, then reloaded.
- All the arcade games share the same API/CLI/web code; they only differ in `game.js` and `content/game.json`.

## Game notes (written 2026-11-29 by Tripp's Claude)
- First-person horror maze on three.js r160 (vendored). Every run generates a new level (rooms + corridors, see `generate()` in web/public/game.js).
- All textures are painted in code (the yellow chevron wallpaper, carpet, ceiling tiles); all sounds are Web Audio. Nothing downloaded. Custom GLSL post shader: camcorder look + fear distortion.
- The stalker only moves while NOT in the player's view (view cone + line of sight). Touch = death. More stalkers spawn over time (hard mode: faster, up to 3).
- Score: 5 pts/second survived + 40 per new room + 100 per note + escape bonus. Limits in `content/game.json` (max_rate 60, slack 6500).
- Tested through `/?dev` (window.backrooms): level connectivity (exit and notes reachable), freeze rule, chase and death, notes, escape and scoring. NOT hand-played with a real mouse yet.
- Ideas: more levels (Level 1 car park, Level 2 pipes), almond water pickups, a second kind of entity, a minimap off by default.

## Level 1 added (2026-11-29)
- `LEVELS` in web/public/game.js now holds two levels: Level 0 (yellow rooms) and Level 1 "The Habitable Zone" (cold concrete warehouse, big pillar halls, many dead lights, flashlight on by default).
- Level 1 objective: flip 3 blue breakers (E) to power the exit door (red until powered). Stalkers are faster and more numerous (see `stalkerFirst`, `stalkerGap`, `maxStalkers`, `speed` per level, [normal, hard]).
- Escaping Level 0 moves straight to Level 1 and keeps the clock; each level escape adds a bonus. Escaping Level 1 ends the run.
- Score limits in `content/game.json` raised (slack 14000) because two escape bonuses can reach about 10,000 early.
- Tested through `/?dev` (window.backrooms.goLevel(1)): connectivity of exit and breakers, dead door, breaker flipping, level change, final score. Not hand-played with a real mouse yet.

## Level 2: The Pool Rooms (added 2026-11-30)
- Third level in `LEVELS` (game.js): canvas-painted white/teal tiles, shallow reflective water floor (map offset slowly scrolls), aqua fog, cool lamps.
- Same switch mechanic as Level 1 but 4 valves (`sw: ["valve","valves"]`); exit stays red until all are turned (E key).
- Faster stalkers (speed 4.3 to 5.1, up to 4 normal / 5 hard). 12 notes in total (NOTES_TOTAL).
- game.json slack raised 14000 -> 22000 for three-level scores; API restarted (it reads the config once at start).
- Not hand-played: tested through the ?dev hooks (connectivity over 25 generated layouts per level, door gating, hand-offs, final score).
