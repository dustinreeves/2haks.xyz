# Backrooms runbook

**URL:** https://backrooms.2haks.xyz
**Folder:** `/opt/apps/backrooms` (a Git repo on the server)
**What it does:** Three levels of endless rooms, dead lights, warm water and something that only moves when you look away. Find the exit. Scores go on a leaderboard (highest score wins).

## How it fits together

```
Browser ─► Caddy (host, systemd) ─┬─ /api/* ─► backrooms-api  127.0.0.1:9902 → container :8000  (FastAPI + SQLite)
                                  └─ /*     ─► backrooms-web  127.0.0.1:9901 → container :8080  (nginx, static files)
```

- The game runs entirely in the browser (HTML canvas, no libraries, no downloads). The API only keeps the leaderboard.
- `content/game.json` tells the API the game's modes and score limits. The API checks every submitted score against those limits (a score that is impossible for the time played is refused). The browser is never trusted.
- Scores live in `data/backrooms.db` (SQLite). `data/` is owned by uid 10001 (the container user) and is not in Git.
- Nicknames: 1-12 letters/numbers/space/-/_, with a small bad-word filter. 20 saves per minute per player.

## Ports

| Service | Host (127.0.0.1 only) | Container |
|---|---|---|
| web | 9901 | 8080 |
| api | 9902 | 8000 |

Registered in `/opt/apps/PORTS.md`.

## Environment variables

| Where | Name | Default | Meaning |
|---|---|---|---|
| api container | `GAME_FILE` | `/content/game.json` | Set in `docker-compose.yml` |
| api container | `GAME_DB` | `/var/lib/backrooms/backrooms.db` | SQLite file (host: `data/backrooms.db`) |
| CLI | `BACKROOMS_API` | `https://backrooms.2haks.xyz` | API the CLI talks to |
| CLI | `BACKROOMS_GAME` | `<repo>/content/game.json` | File `validate` checks |

No secrets are needed.

## Build and start / stop

```bash
cd /opt/apps/backrooms
docker compose up -d --build     # build and start (or update after a code change)
docker compose ps                # status + health
docker compose restart           # restart both
docker compose down              # stop (the database in data/ is kept)
```

First-time setup only: `sudo install -d -o 10001 -g 2haks -m 2775 data`.
A change to `web/public/` needs a rebuild of `web`; a change to `content/game.json` needs `docker compose restart api`.

## Health checks

```bash
curl -fsS https://backrooms.2haks.xyz/api/health   # {"status":"ok","game":"backrooms"}
curl -fsS http://127.0.0.1:9902/api/health     # API without Caddy
curl -fsS http://127.0.0.1:9901/healthz        # web without Caddy
docker compose ps                                  # both should say (healthy)
```

## Logs

```bash
docker compose logs -f api       # API requests and errors
docker compose logs -f web       # nginx access log
journalctl -u caddy -f           # Caddy (TLS, proxy errors)
```

Logs rotate at 10 MB × 3 files per container.

## API

| Method | Path | What it does |
|---|---|---|
| GET | `/api/health` | ok / error |
| GET | `/api/info` | name, modes, score order |
| POST | `/api/scores` `{"name":"Tripp","mode":"normal","score":0,"seconds":60}` | save a finished game |
| GET | `/api/leaderboard?mode=&limit=10` | top scores |
| GET | `/api/docs` | interactive docs |

## CLI

Run it from the repo: `python3 cli/backrooms leaderboard` (standard library only).

```bash
backrooms info
backrooms leaderboard -m normal
backrooms validate
```

## Tests

```bash
cd /opt/apps/backrooms
docker run --rm -v "$PWD":/app:ro -w /app/api -e PYTHONDONTWRITEBYTECODE=1 python:3.12-slim \
  sh -c "pip install -q -r requirements.txt -r requirements-dev.txt && python -m pytest -q -p no:cacheprovider"
```

## Resetting the leaderboard

```bash
docker compose stop api
sudo mkdir -p data-backups && sudo cp -a data/backrooms.db "data-backups/backrooms-$(date +%Y%m%d-%H%M%S).db"
sudo rm data/backrooms.db data/backrooms.db-wal data/backrooms.db-shm 2>/dev/null   # a fresh, empty database is made on start
docker compose start api
```
