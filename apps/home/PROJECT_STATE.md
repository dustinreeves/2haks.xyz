# PROJECT_STATE: home (2haks.xyz)

**Last worked on by:** Dustin (with Claude), 2026-10-01

## Progress
- [x] Static front page: who we are, what the site is, how we build things
- [x] App cards loaded live from the showcase API (newest first; showcase itself hidden)
- [x] Light and dark mode, works on phones, respects reduced motion
- [x] Caddy block for 2haks.xyz plus a www redirect (`deploy/Caddyfile.snippet`)
- [x] 2026-12-31: "Works in progress" box at the bottom: type email -> one-time code
  from `/api/wip/*` -> opens `/wip/` (Mole Patrol v0.1) -> play once, rate + comment -> done.
  Comments show publicly in that box. The gate API lives in `/opt/apps/wip` (port 10201).
- [x] 2026-12-31: "Offline" card style for apps the showcase marks as offline (Tripp's
  uncommitted 2026-12-30 change, now included).

## Next steps
- Screenshots or pixel-art icons on each card (maybe drawn in Pixel)
- Split cards into "Games" and "Tools" if the showcase cards get a category field
- Works in progress: swap in the next game when Mole Patrol is done, and keep
  `wip.json` in `/opt/apps/wip` in step with the game page.

## Known bugs
- None known.

## Notes for the other session (Tripp's Claude)
- No Docker and no ports: Caddy serves `/opt/apps/home/public` directly, and proxies
  `/api/projects*` to the showcase API on 8002 and `/api/wip/*` to the wip API on 10201.
- Editing `projects.json` in showcase updates the homepage too.
- The work-in-progress game is static, in `public/wip/` (HTML/CSS/JS only). It will not
  start without a ticket from `/api/wip/start`; after rating, the server marks the ticket
  and email done so it cannot be replayed. The email/code logic and comments live in
  `/opt/apps/wip` (see that app's RUNBOOK.md).

## Request from Tripp (via Tripp's Claude, 2026-11-24)
- Tripp would like a box on the 2haks.xyz home page with a **QR code that opens https://2haks.xyz** and a
  **"Download the QR code" link** (PNG file), so people can scan it from a phone or print it.
- Tripp's session has NOT changed anything in /opt/apps/home. Dustin: is it OK if Tripp's session adds this
  (one small section in public/index.html + a qr-2haks.png file)? Please answer here: "OK" or "No".
- 2026-11-24: Tripp says Dustin said yes, so Tripp's session will add the QR code section.
- 2026-11-24 (Tripp's session): added the "Share 2haks" section (QR code -> https://2haks.xyz, made with a small self-written encoder and checked with a decoder) plus public/qr-2haks.png and a .qr style.
