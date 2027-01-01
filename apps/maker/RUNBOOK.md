# 2haks Game Maker runbook

**URL:** https://maker.2haks.xyz
**Folder:** `/opt/apps/maker` (a Git repo on the server; mirrored at `apps/maker/` on GitHub)
**What it does:** a free game maker you download from the web. Draw a level by hand (no AI), playtest it,
download your own game as one offline HTML file. The whole app is also downloadable as one HTML file.

## How it fits together

```
Browser ─► Caddy (host, systemd) ─► static files in /opt/apps/maker/public
```

- No Docker and no ports (like `chemoquiz` and `home`). Caddy serves `public/` directly.
- `public/index.html`, `public/style.css`, `public/maker.js` are the hosted app (strict CSP).
- `public/download/2haks-game-maker.html` is the single-file downloadable app: `build.py` inlines
  `style.css` and `maker.js` into `index.html`. The "Download the app" link points at it.
- Everything runs in the browser: no API, no database, no accounts, no network calls, no AI.
  Projects autosave in `localStorage`; "Save file"/"Load file" use `.json`; "Download game" writes
  a standalone `.html` containing the `GameRuntime` class and the level data.

## Game format (v1)

```json
{
  "version": 1,
  "title": "My First Game",
  "theme": "sunny | night | candy",
  "playerColor": "#12b5a6",
  "physics": { "speed": 230, "jump": 560, "gravity": 1600, "enemySpeed": 65 },
  "levels": [{ "tiles": [[0, 1, ... 20 columns ...], ... 12 rows ...] }]
}
```

Tiles: `0` empty, `1` ground, `2` coin, `3` spike, `4` enemy, `5` flag, `6` player start.
Grid is always 20 × 12 (40 px tiles, canvas 800 × 480). Up to 5 levels in the editor.

## Editing and deploying

```bash
cd /opt/apps/maker
# edit public/index.html / public/style.css / public/maker.js
python3 build.py            # rebuild public/download/2haks-game-maker.html
python3 build.py --check    # fails if the download copy is out of date
git add -A && git commit -m "..."   # that's it; no build or restart
```

The mirror cron (every 5 minutes) pushes commits to `apps/maker/` in the public GitHub repo.
A hard refresh in the browser shows the change.

## Caddy

The site block is in `deploy/Caddyfile.snippet` and lives in `/etc/caddy/Caddyfile`.
To re-add it if it ever goes missing (append, never replace the whole file):

```bash
sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak-$(date +%F-%H%M%S)
cat deploy/Caddyfile.snippet | sudo tee -a /etc/caddy/Caddyfile >/dev/null
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

CSP note: the hosted page loads `maker.js` from 'self' and injects the runtime CSS as a `<style>`
tag, so `style-src` includes `'unsafe-inline'`. Scripts stay `script-src 'self'`. Do not add
external scripts/fonts.

## Checks

```bash
curl -fsSI https://maker.2haks.xyz/                                        # 200
curl -fsSI https://maker.2haks.xyz/download/2haks-game-maker.html          # 200, 63 KB-ish
curl -fsS https://maker.2haks.xyz/maker.js | node --check /dev/stdin       # syntax (if node exists)
python3 /opt/apps/maker/build.py --check                                   # download copy current
```

Manual smoke test (in a browser): open https://maker.2haks.xyz/, drag some ground/coins, click
Play (arrows/WASD, Space/Up), back to editor, click Download game, open the downloaded HTML
offline, click Start, finish the level (flag), check level complete/win. Click Download the app
and open that offline too.

## Showcase card

Added with `showcase add --slug maker ...`; it appears on 2haks.xyz "The stuff" automatically.
No API/CLI examples (the app has none).

## Troubleshooting

- **Downloaded app looks unstyled** → `build.py` wasn't run after editing `style.css`; run it and commit.
- **"Refused to apply inline style" in console** → the Caddy CSP lost `'unsafe-inline'` from
  `style-src`; restore it from `deploy/Caddyfile.snippet` and reload Caddy.
- **Changes don't show** → hard refresh (Caddy sends `Cache-Control no-cache` but browsers may
  still keep the page); confirm the commit is in `/opt/apps/maker` and the mirror synced.
- **Autosave didn't restore** → browsers can disable `localStorage` on `file://`; use Save file /
  Load file in the downloaded app.
