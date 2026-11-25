# PROJECT_STATE: home (2haks.xyz)

**Last worked on by:** Dustin (with Claude), 2026-10-01

## Progress
- [x] Static front page: who we are, what the site is, how we build things
- [x] App cards loaded live from the showcase API (newest first; showcase itself hidden)
- [x] Light and dark mode, works on phones, respects reduced motion
- [x] Caddy block for 2haks.xyz plus a www redirect (`deploy/Caddyfile.snippet`)

## Next steps
- Screenshots or pixel-art icons on each card (maybe drawn in Pixel)
- Split cards into "Games" and "Tools" if the showcase cards get a category field

## Known bugs
- None known.

## Notes for the other session (Tripp's Claude)
- No Docker and no ports: Caddy serves `/opt/apps/home/public` directly, and proxies only
  `/api/projects*` to the showcase API on 8002, so the homepage lists every app with a card.
- Editing `projects.json` in showcase updates the homepage too.

## Request from Tripp (via Tripp's Claude, 2026-11-24)
- Tripp would like a box on the 2haks.xyz home page with a **QR code that opens https://2haks.xyz** and a
  **"Download the QR code" link** (PNG file), so people can scan it from a phone or print it.
- Tripp's session has NOT changed anything in /opt/apps/home. Dustin: is it OK if Tripp's session adds this
  (one small section in public/index.html + a qr-2haks.png file)? Please answer here: "OK" or "No".
- 2026-11-24: Tripp says Dustin said yes, so Tripp's session will add the QR code section.
- 2026-11-24 (Tripp's session): added the "Share 2haks" section (QR code -> https://2haks.xyz, made with a small self-written encoder and checked with a decoder) plus public/qr-2haks.png and a .qr style.
