# Works in Progress runbook

**URL:** https://2haks.xyz (the "Works in progress" box at the bottom of the home page)
**Folder:** `/opt/apps/wip` (a Git repo on the server)
**What it does:** lets one person play the current work in progress (Mole Patrol) once.
They type their email, get a one-time code by email, type the code into the box, play the
game once, rate it and leave a comment. After that they are done: the ticket is used up
and the email cannot play again. Comments are shown publicly at the bottom of 2haks.xyz.

## How it fits together

```
Browser (2haks.xyz) ─► Caddy (host) ─┬─ /api/wip/* ─► wip-api 127.0.0.1:10201 → container :8000 (FastAPI + SQLite)
                                     ├─ /api/projects* ─► showcase-api 127.0.0.1:8002
                                     └─ everything else ─► static files in /opt/apps/home/public
                                                            (the game itself is /opt/apps/home/public/wip/)
```

- The home page's bottom box and the game page (`https://2haks.xyz/wip/`) call `/api/wip/*`.
- The game is not "secret" in the cryptographic sense: it is a static page, but it asks the
  API for a valid ticket before it will start. Tickets are single-use after rating.
- `wip.json` holds the title, tagline, version, notes and author shown in the game.
- Data lives in `data/wip.db` (SQLite): codes (salted hashes only), tickets and reviews.
  It is owned by uid 10001 on the host and is not in Git.

## Ports

| Service | Host (127.0.0.1 only) | Container |
|---|---|---|
| api | 10201 | 8000 |

## Flow and API

| Endpoint | Meaning |
|---|---|
| `GET /api/wip/health` | `{"status":"ok","email_configured":true/false,"reviews":N}` |
| `GET /api/wip/comments` | Public average rating + comments (names, ratings, text, times; never emails) |
| `POST /api/wip/request` | `{"email": "..."}` sends a 6-digit code (15 min, one use). 409 if that email already played |
| `POST /api/wip/verify` | `{"email": "...", "code": "123456"}` → `{"ok": true, "ticket": "..."}` |
| `POST /api/wip/start` | `{"ticket": "..."}` checks the ticket and returns the `wip` details for the game page |
| `POST /api/wip/rate` | `{"ticket": "...", "rating": 1-5, "name": "", "comment": "..."}` finishes the playtest and stores the review |

Limits: 3 codes per email per hour, 10 codes per IP per hour, 20-second gap between codes,
5 wrong tries per code, 15-minute code expiry. Codes are stored as salted SHA-256 hashes.
Review names are optional (shown as "Playtester" if blank); comments are required, up to 400 chars.

## Environment variables

Set in `/opt/apps/wip/.env` (not in Git, mode 600). Compose passes them into the container.

| Name | Default | Meaning |
|---|---|---|
| `SMTP_HOST` | unset | SMTP server. Set together with the next two to turn email on |
| `SMTP_PORT` | `587` | STARTTLS port (465 uses SSL) |
| `SMTP_USER`, `SMTP_PASSWORD` | unset | SMTP login (use an app password) |
| `SMTP_FROM` | `SMTP_USER` | From address |
| `WIP_DEV_MODE` | `0` | `1` returns `dev_code` in the request response and logs it, for local testing only |

## Email setup (needed for the code to be sent)

Until SMTP is configured, `/api/wip/request` answers 503 "Email is not set up yet" and the
home page shows that message. To turn it on, from your own terminal (not chat):

```bash
ssh -t 2haks /opt/apps/wip/deploy/set-smtp.sh
```

It asks for a Gmail/Outlook address and an **app password** (Gmail: myaccount.google.com →
Security → 2-Step Verification → App passwords; Outlook: account.microsoft.com → Security →
Advanced security options → App passwords), writes `.env`, recreates the API and sends a test
email. Never commit `.env` (the public mirror skips secret-looking files anyway).

## Edit the work in progress text

Edit `/opt/apps/wip/wip.json` (name, version, tagline, about, notes, author), commit.
No rebuild is needed: the API reads the file on each `/start`.

The game itself is in the homepage repo: `/opt/apps/home/public/wip/` (`index.html`,
`game.js`, `style.css`). Edit, commit; a hard refresh shows the change.

## Build and start / stop

```bash
cd /opt/apps/wip
docker compose up -d --build     # build and start (or update after a code change)
docker compose ps                # status + health
docker compose up -d --force-recreate api   # reload after editing .env
docker compose down              # stop and remove
```

## Tests

```bash
cd /opt/apps/wip/api && python3 -m venv /tmp/wipvenv && . /tmp/wipvenv/bin/activate \
  && pip install -r requirements-dev.txt && python -m pytest -q
```

(On the server you can also run them in a throwaway container; see the app's git history.)

## Health checks and troubleshooting

```bash
curl -fsS https://2haks.xyz/api/wip/health
curl -fsS http://127.0.0.1:10201/api/wip/health
curl -fsS https://2haks.xyz/api/wip/comments
curl -fsSI https://2haks.xyz/wip/
```

- **Health says `"email_configured": false`** → run `deploy/set-smtp.sh`.
- **`502` on `/api/wip/request`** → the SMTP login was refused. Check `docker compose logs api`;
  make sure the app password is right and 2FA is on (Gmail/Outlook reject normal passwords).
- **Gmail/Outlook refusing personal accounts** → use any other SMTP provider by editing
  `SMTP_HOST`/`SMTP_PORT` in `.env`; the code only needs STARTTLS + login.
- **"Already played"** → that email has a review; each email plays once. To reset a tester,
  delete their row from `reviews` and `tickets` in `data/wip.db` (or delete the DB to reset
  everything; comments would be lost).
- **Reset everything** → `docker compose down && sudo rm -rf data && sudo mkdir data &&
  sudo chown 10001:2haks data && docker compose up -d`.

## Notes for the other session

- The public mirror skips any app with a committed file named `.env*` or a secret-looking
  string. Do not commit `.env` or `.env.example`; document variables here instead.
- Caddy is on the host. Add the `/api/wip/*` handle inside the existing `2haks.xyz` block
  (append/edit carefully; back up first), validate, reload.
- The home page has no Docker; edits in `/opt/apps/home/public` are live on commit/refresh.
