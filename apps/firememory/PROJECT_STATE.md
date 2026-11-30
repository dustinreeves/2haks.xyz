# PROJECT_STATE: firememory (Fire Memory)

**Last worked on by:** Tripp (with Claude), 2026-11-29

## Progress
- [x] Game in `web/public/game.js` (HTML canvas, no libraries): Flip the cards, match every pair and race the clock. Wrong guesses cost you 2 seconds.
- [x] API (FastAPI + SQLite): `/api/health`, `/api/info`, `/api/scores`, `/api/leaderboard`, with plausibility checks from `content/game.json`
- [x] CLI `firememory` (info / leaderboard / validate)
- [x] Docker (9601/9602, hardened like firepong), RUNBOOK.md, tests
- [ ] Caddy block, PORTS.md rows, showcase card (see `deploy/Caddyfile.snippet`); check this box once deployed

## Next steps
- Hand play-test with keyboard, phone and controller, then tune speeds
- Sound effects are simple Web Audio beeps; better ones would be nice
- More modes (add a name to `modes` in `content/game.json`, then handle it in `game.js`)

## Known bugs / limits
- Not yet hand-played on every device.
- The play time sent to the API comes from the browser, so the API only checks that the score is plausible for that time.

## Notes for the other session (Dustin's Claude)
- Ports **9601 (web)** and **9602 (api)** are ours. `data/` is owned by uid 10001; don't chown it to a person.
- The Caddy block is appended after a timestamped backup, validated, then reloaded.
- All the arcade games share the same API/CLI/web code; they only differ in `game.js` and `content/game.json`.
