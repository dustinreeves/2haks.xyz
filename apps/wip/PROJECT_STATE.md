# PROJECT_STATE: wip

**Last worked on by:** Dustin's agent, 2026-12-31

## Progress
- [x] API (FastAPI + SQLite): email code request, verify, ticket start, rating + comment, public comments, health
- [x] One-time codes (15 min, 5 tries), one play/rating per email, per-email and per-IP rate limits
- [x] SMTP mailer (stdlib smtplib) with optional env config; `deploy/set-smtp.sh` for Gmail/Outlook
- [x] docker-compose (hardened, one container on 127.0.0.1:10201)
- [x] `wip.json` with the current work in progress: Mole Patrol v0.1 (Tripp)
- [x] Home page bottom section: email -> code -> open game; public comment list
- [x] Game page `/wip/` in the home repo: 30-second whack-a-mole, then rate + comment, then done
- [x] Caddy `/api/wip/*` handle, PORTS.md row 10201, RUNBOOK.md, unit tests
- [ ] SMTP app password added on the server (run `deploy/set-smtp.sh` in a real terminal)

## Next steps
- Add more works in progress later (one at a time): update `wip.json` and swap the game files
- Show the comments/rating on the game's thank-you screen too (currently links back to 2haks.xyz)
- Maybe a results page for the makers (`/api/wip/reviews` behind a token) if the comments grow

## Known bugs
- None known.

## Notes for the other session
- The home page repo has the game in `public/wip/`; this repo owns the gate API and `wip.json`.
- The email flow needs SMTP configured in `/opt/apps/wip/.env`; until then the API answers 503.
- Comments are public, emails are never returned by the API.
