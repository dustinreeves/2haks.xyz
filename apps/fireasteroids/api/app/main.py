"""Fire Asteroids API: https://fireasteroids.2haks.xyz/api

One small score service. What makes each game different (name, score order, limits)
lives in content/game.json, so the code stays the same for every arcade game.
"""

from __future__ import annotations

import json
import os
import re
import sqlite3
import threading
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

GAME_FILE = Path(os.environ.get("GAME_FILE", "/content/game.json"))
DB_FILE = Path(os.environ.get("GAME_DB", "/var/lib/fireasteroids/fireasteroids.db"))
LEADERBOARD_SIZE = 10
NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 _\-]*$")
# Nicknames are public, so keep out a few rude words (checked with spaces and symbols removed).
BAD_WORDS = ("fuck", "shit", "bitch", "cunt", "dick", "piss", "slut", "nazi", "rape", "nigg", "fag")
POSTS_PER_MINUTE = 20

REQUIRED_KEYS = {"slug", "name", "order", "modes", "max_rate", "min_seconds", "max_seconds"}


class GameConfigError(ValueError):
    pass


def load_config(path: Path) -> dict:
    """Read and check game.json. Raises GameConfigError with a plain message."""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        raise GameConfigError(f"cannot read {path}: {e}") from e
    if not isinstance(data, dict):
        raise GameConfigError("game.json must be an object")
    missing = REQUIRED_KEYS - data.keys()
    if missing:
        raise GameConfigError(f"game.json is missing: {', '.join(sorted(missing))}")
    if data["order"] not in ("desc", "asc"):
        raise GameConfigError('"order" must be "desc" (high score wins) or "asc" (fastest time wins)')
    if not isinstance(data["modes"], list) or not data["modes"] or not all(isinstance(m, str) for m in data["modes"]):
        raise GameConfigError('"modes" must be a non-empty list of strings')
    for key in ("max_rate", "min_seconds", "max_seconds"):
        if not isinstance(data[key], (int, float)) or data[key] <= 0:
            raise GameConfigError(f'"{key}" must be a positive number')
    if data["min_seconds"] >= data["max_seconds"]:
        raise GameConfigError('"min_seconds" must be less than "max_seconds"')
    return data


def bad_name(name: str) -> bool:
    squashed = re.sub(r"[^a-z]", "", name.lower())
    return any(w in squashed for w in BAD_WORDS)


class ScoreStore:
    """SQLite leaderboard. Each call opens its own connection, so threads never share one."""

    def __init__(self, path: Path, order: str):
        self.path = path
        self.order = order
        self._lock = threading.Lock()
        path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.execute(
                "CREATE TABLE IF NOT EXISTS scores ("
                " id INTEGER PRIMARY KEY AUTOINCREMENT,"
                " name TEXT NOT NULL, mode TEXT NOT NULL,"
                " score REAL NOT NULL, seconds REAL NOT NULL,"
                " created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')))"
            )
            db.execute("CREATE INDEX IF NOT EXISTS scores_mode ON scores (mode, score)")

    def _connect(self) -> sqlite3.Connection:
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        return db

    def check(self) -> None:
        with self._connect() as db:
            db.execute("SELECT 1 FROM scores LIMIT 1")

    def add(self, name: str, mode: str, score: float, seconds: float) -> dict:
        with self._lock, self._connect() as db:
            cur = db.execute(
                "INSERT INTO scores (name, mode, score, seconds) VALUES (?, ?, ?, ?)",
                (name, mode, score, seconds),
            )
            row_id = cur.lastrowid
            direction = "<" if self.order == "asc" else ">"
            better = db.execute(
                f"SELECT COUNT(*) FROM scores WHERE mode = ? AND score {direction} ?", (mode, score)
            ).fetchone()[0]
        return {"id": row_id, "rank": better + 1}

    def leaderboard(self, mode: str | None, limit: int) -> list[dict]:
        sort = "ASC" if self.order == "asc" else "DESC"
        sql = "SELECT name, mode, score, seconds, created_at FROM scores"
        args: list = []
        if mode:
            sql += " WHERE mode = ?"
            args.append(mode)
        sql += f" ORDER BY score {sort}, id ASC LIMIT ?"
        args.append(limit)
        with self._connect() as db:
            return [dict(r) for r in db.execute(sql, args)]


class ScoreIn(BaseModel):
    name: str = Field(min_length=1, max_length=12, pattern=r"^[A-Za-z0-9][A-Za-z0-9 _\-]*$")
    mode: str = Field(min_length=1, max_length=20)
    score: float = Field(ge=0, le=10_000_000)
    seconds: float = Field(ge=0, le=86_400)


class RateLimiter:
    """Allow N posts per minute per client, in memory (resets when the API restarts)."""

    def __init__(self, per_minute: int):
        self.per_minute = per_minute
        self.hits: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def allow(self, client: str, now: float | None = None) -> bool:
        now = time.monotonic() if now is None else now
        with self._lock:
            recent = [t for t in self.hits.get(client, []) if now - t < 60]
            if len(recent) >= self.per_minute:
                self.hits[client] = recent
                return False
            recent.append(now)
            self.hits[client] = recent
            if len(self.hits) > 5000:  # keep memory bounded
                self.hits = {k: v for k, v in self.hits.items() if v and now - v[-1] < 60}
            return True


def plausible(cfg: dict, body: ScoreIn) -> str | None:
    """Return why a score cannot be real, or None. (The browser is not trusted.)"""
    if body.mode not in cfg["modes"]:
        return f"mode must be one of: {', '.join(cfg['modes'])}"
    # A mode can have its own shortest possible time (a 5-lap race takes longer than 1 lap).
    shortest = cfg.get("mode_min_seconds", {}).get(body.mode, cfg["min_seconds"])
    if not shortest <= body.seconds <= cfg["max_seconds"]:
        return "that play time is not possible"
    if cfg["order"] == "asc":
        # The score IS the time (a race), so it has to match the play time.
        if abs(body.score - body.seconds) > 1.0:
            return "time does not match"
    else:
        if body.score > cfg["max_rate"] * body.seconds + cfg.get("slack", 100):
            return "that score is too high for the time played"
    return None


def create_app(game_file: Path = GAME_FILE, db_file: Path = DB_FILE) -> FastAPI:
    cfg = load_config(game_file)
    store = ScoreStore(db_file, cfg["order"])
    limiter = RateLimiter(POSTS_PER_MINUTE)

    app = FastAPI(
        title=f"{cfg['name']} API",
        version="1.0.0",
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )

    @app.get("/api/health")
    def health():
        try:
            store.check()
        except Exception as e:  # noqa: BLE001 - report any database problem
            return JSONResponse({"status": "error", "detail": f"database: {e}"}, status_code=503)
        return {"status": "ok", "game": cfg["slug"]}

    @app.get("/api/info")
    def info():
        return {k: cfg[k] for k in ("slug", "name", "order", "modes", "tagline") if k in cfg}

    @app.post("/api/scores", status_code=201)
    def add_score(body: ScoreIn, request: Request):
        # Caddy sets X-Forwarded-For; fall back to the socket address when run directly.
        client = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "?"))
        client = client.split(",")[0].strip()
        if not limiter.allow(client):
            raise HTTPException(429, "slow down: too many scores saved, try again in a minute")
        name = body.name.strip()
        if not NAME_RE.match(name) or bad_name(name):
            raise HTTPException(422, "please pick a different nickname")
        why = plausible(cfg, body)
        if why:
            raise HTTPException(422, why)
        return store.add(name, body.mode, body.score, body.seconds)

    @app.get("/api/leaderboard")
    def leaderboard(
        mode: str | None = Query(default=None, max_length=20),
        limit: int = Query(default=LEADERBOARD_SIZE, ge=1, le=50),
    ):
        if mode is not None and mode not in cfg["modes"]:
            raise HTTPException(422, f"mode must be one of: {', '.join(cfg['modes'])}")
        return {"order": cfg["order"], "leaderboard": store.leaderboard(mode, limit)}

    return app


app = create_app() if os.environ.get("GAME_NO_AUTOAPP") != "1" else None
