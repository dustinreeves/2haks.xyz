"""SQLite store for the Works in Progress playtest gate.

Tables:
  codes   one-time email codes (only a salted hash is stored)
  tickets short-lived play tickets handed out after a valid code
  reviews rating + comment from a finished playtest (one per email)
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
import sqlite3
from pathlib import Path

CODE_TTL_SECONDS = 15 * 60
MAX_CODE_ATTEMPTS = 5
MIN_REQUEST_GAP_SECONDS = 20
CODES_PER_EMAIL_PER_HOUR = 3
CODES_PER_IP_PER_HOUR = 10


class StoreError(Exception):
    """Base class for mistakes the API should turn into HTTP errors."""


class TicketNotFound(StoreError):
    pass


class TicketDone(StoreError):
    pass


class AlreadyReviewed(StoreError):
    pass


def _hash_code(salt: str, email: str, code: str) -> str:
    return hashlib.sha256(f"{salt}:{email}:{code}".encode("utf-8")).hexdigest()


class Store:
    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._init()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.path, timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout = 5000")
        return conn

    def _init(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS codes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    email TEXT NOT NULL,
                    ip TEXT NOT NULL,
                    salt TEXT NOT NULL,
                    code_hash TEXT NOT NULL,
                    created_at REAL NOT NULL,
                    expires_at REAL NOT NULL,
                    attempts INTEGER NOT NULL DEFAULT 0,
                    used_at REAL
                );
                CREATE INDEX IF NOT EXISTS idx_codes_email ON codes(email, id);
                CREATE INDEX IF NOT EXISTS idx_codes_ip ON codes(ip, created_at);

                CREATE TABLE IF NOT EXISTS tickets (
                    token TEXT PRIMARY KEY,
                    email TEXT NOT NULL,
                    created_at REAL NOT NULL,
                    started_at REAL,
                    completed_at REAL
                );
                CREATE INDEX IF NOT EXISTS idx_tickets_email ON tickets(email);

                CREATE TABLE IF NOT EXISTS reviews (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    email TEXT NOT NULL UNIQUE,
                    ticket TEXT NOT NULL,
                    rating INTEGER NOT NULL,
                    name TEXT,
                    comment TEXT NOT NULL,
                    created_at REAL NOT NULL
                );
                """
            )

    def has_reviewed(self, email: str) -> bool:
        with self._connect() as conn:
            row = conn.execute("SELECT 1 FROM reviews WHERE email = ?", (email,)).fetchone()
        return row is not None

    def code_counts(self, email: str, ip: str, now: float) -> tuple[int, int, float | None]:
        """(codes sent to email in the last hour, codes from ip in the last hour,
        seconds since the last code for this email or None)."""
        since = now - 3600
        with self._connect() as conn:
            by_email = conn.execute(
                "SELECT COUNT(*) FROM codes WHERE email = ? AND created_at >= ?", (email, since)
            ).fetchone()[0]
            by_ip = conn.execute(
                "SELECT COUNT(*) FROM codes WHERE ip = ? AND created_at >= ?", (ip, since)
            ).fetchone()[0]
            last = conn.execute(
                "SELECT MAX(created_at) FROM codes WHERE email = ?", (email,)
            ).fetchone()[0]
        gap = None if last is None else now - float(last)
        return int(by_email), int(by_ip), gap

    def create_code(self, email: str, ip: str, code: str, now: float, ttl: int = CODE_TTL_SECONDS) -> int:
        salt = secrets.token_hex(8)
        with self._connect() as conn:
            # A new code replaces any older unused code for the same email.
            conn.execute(
                "UPDATE codes SET used_at = ? WHERE email = ? AND used_at IS NULL", (now, email)
            )
            cur = conn.execute(
                "INSERT INTO codes (email, ip, salt, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
                (email, ip, salt, _hash_code(salt, email, code), now, now + ttl),
            )
            # Keep the table small.
            conn.execute("DELETE FROM codes WHERE created_at < ?", (now - 2 * 86400,))
            return int(cur.lastrowid)

    def delete_code(self, code_id: int) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM codes WHERE id = ?", (code_id,))

    def verify_code(self, email: str, code: str, now: float) -> bool:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT id, salt, code_hash, expires_at, attempts FROM codes "
                "WHERE email = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1",
                (email,),
            ).fetchone()
            if row is None:
                return False
            if now > row["expires_at"]:
                conn.execute("UPDATE codes SET used_at = ? WHERE id = ?", (now, row["id"]))
                return False
            if hmac.compare_digest(row["code_hash"], _hash_code(row["salt"], email, code)):
                conn.execute("UPDATE codes SET used_at = ? WHERE id = ?", (now, row["id"]))
                return True
            attempts = row["attempts"] + 1
            if attempts >= MAX_CODE_ATTEMPTS:
                conn.execute(
                    "UPDATE codes SET attempts = ?, used_at = ? WHERE id = ?",
                    (attempts, now, row["id"]),
                )
            else:
                conn.execute("UPDATE codes SET attempts = ? WHERE id = ?", (attempts, row["id"]))
            return False

    def create_ticket(self, email: str, now: float) -> str:
        token = secrets.token_urlsafe(24)
        with self._connect() as conn:
            conn.execute(
                "UPDATE tickets SET completed_at = ? WHERE email = ? AND completed_at IS NULL",
                (now, email),
            )
            conn.execute(
                "INSERT INTO tickets (token, email, created_at) VALUES (?, ?, ?)", (token, email, now)
            )
        return token

    def get_ticket(self, token: str) -> sqlite3.Row | None:
        with self._connect() as conn:
            return conn.execute("SELECT * FROM tickets WHERE token = ?", (token,)).fetchone()

    def start_ticket(self, token: str, now: float) -> None:
        with self._connect() as conn:
            conn.execute(
                "UPDATE tickets SET started_at = COALESCE(started_at, ?) WHERE token = ?", (now, token)
            )

    def complete_review(self, token: str, rating: int, name: str | None, comment: str, now: float) -> None:
        with self._connect() as conn:
            ticket = conn.execute("SELECT * FROM tickets WHERE token = ?", (token,)).fetchone()
            if ticket is None:
                raise TicketNotFound("That play ticket is not valid.")
            if ticket["completed_at"] is not None:
                raise TicketDone("You already finished this playtest.")
            email = ticket["email"]
            existing = conn.execute("SELECT 1 FROM reviews WHERE email = ?", (email,)).fetchone()
            if existing is not None:
                raise AlreadyReviewed("You already finished this playtest.")
            try:
                conn.execute(
                    "INSERT INTO reviews (email, ticket, rating, name, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (email, token, rating, name, comment, now),
                )
            except sqlite3.IntegrityError as exc:
                raise AlreadyReviewed("You already finished this playtest.") from exc
            conn.execute(
                "UPDATE tickets SET completed_at = ? WHERE email = ? AND completed_at IS NULL",
                (now, email),
            )
            conn.execute(
                "UPDATE codes SET used_at = ? WHERE email = ? AND used_at IS NULL", (now, email)
            )

    def comments(self, limit: int = 100) -> dict:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT name, rating, comment, created_at FROM reviews ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            stats = conn.execute(
                "SELECT COUNT(*) AS count, AVG(rating) AS average FROM reviews"
            ).fetchone()
        return {
            "count": int(stats["count"]),
            "average_rating": round(float(stats["average"]), 2) if stats["average"] is not None else None,
            "comments": [
                {
                    "name": row["name"],
                    "rating": row["rating"],
                    "comment": row["comment"],
                    "created_at": row["created_at"],
                }
                for row in rows
            ],
        }

    def review_count(self) -> int:
        with self._connect() as conn:
            return int(conn.execute("SELECT COUNT(*) FROM reviews").fetchone()[0])
