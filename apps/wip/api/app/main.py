"""2haks Works in Progress API.

Flow: type an email -> get a one-time code -> type the code -> play the work in
progress once -> rate it and leave a comment -> done.
"""

from __future__ import annotations

import json
import logging
import os
import re
import secrets
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, Field

from . import mailer
from .store import (
    CODE_TTL_SECONDS,
    CODES_PER_EMAIL_PER_HOUR,
    CODES_PER_IP_PER_HOUR,
    MIN_REQUEST_GAP_SECONDS,
    AlreadyReviewed,
    Store,
    StoreError,
    TicketDone,
    TicketNotFound,
)

log = logging.getLogger("wip")

DB_FILE = Path(os.environ.get("WIP_DB", "/var/lib/wip/wip.db"))
WIP_FILE = Path(os.environ.get("WIP_FILE", "/data/wip.json"))
EMAIL_RE = re.compile(
    r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
    r"(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$"
)
CONTROL_RE = re.compile(r"[\x00-\x1f\x7f]")


class EmailIn(BaseModel):
    email: str = Field(default="", max_length=254)


class VerifyIn(BaseModel):
    email: str = Field(default="", max_length=254)
    code: str = Field(default="", max_length=20)


class TicketIn(BaseModel):
    ticket: str = Field(default="", max_length=200)


class RateIn(BaseModel):
    ticket: str = Field(default="", max_length=200)
    rating: int = Field(ge=1, le=5)
    name: str = Field(default="", max_length=60)
    comment: str = Field(default="", max_length=1000)


def normalize_email(raw: str) -> str:
    email = CONTROL_RE.sub("", raw).strip().lower()
    if len(email) > 254 or not EMAIL_RE.fullmatch(email):
        raise HTTPException(422, "Please type a real email address.")
    return email


def clean_text(raw: str, max_len: int) -> str:
    text = CONTROL_RE.sub("", raw).strip()
    text = re.sub(r"[ \t]+", " ", text)
    if len(text) > max_len:
        raise HTTPException(422, "That text is too long.")
    return text


def load_wip() -> dict:
    try:
        data = json.loads(WIP_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        log.error("could not read %s: %s", WIP_FILE, exc)
        raise HTTPException(500, "The work in progress is not available right now.") from exc
    if not isinstance(data, dict) or not isinstance(data.get("name"), str):
        raise HTTPException(500, "The work in progress is not available right now.")
    return data


def client_ip(request: Request) -> str:
    # Caddy runs on the host and sets X-Forwarded-For; the last entry is the one Caddy saw.
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[-1].strip() or (request.client.host if request.client else "?")


def create_app(store=None, send_code=None, email_configured=None, now=None):
    store = store or Store(DB_FILE)
    send_code = send_code or mailer.send_code
    email_configured = email_configured or mailer.configured
    now = now or time.time
    dev_mode = os.environ.get("WIP_DEV_MODE", "") == "1"

    app = FastAPI(
        title="2haks Works in Progress API",
        description="One-time email codes for a playtest of the 2haks work in progress.",
        version="1.0.0",
        docs_url="/api/wip/docs",
        redoc_url=None,
        openapi_url="/api/wip/openapi.json",
    )

    @app.get("/api/wip/health")
    def health() -> dict:
        return {
            "status": "ok",
            "email_configured": bool(email_configured()),
            "dev_mode": dev_mode,
            "reviews": store.review_count(),
        }

    @app.get("/api/wip/comments")
    def comments() -> dict:
        return store.comments()

    @app.post("/api/wip/request")
    def request_code(body: EmailIn, request: Request) -> dict:
        email = normalize_email(body.email)
        if store.has_reviewed(email):
            raise HTTPException(409, "You already played this work in progress. Thanks!")
        t = now()
        ip = client_ip(request)
        by_email, by_ip, gap = store.code_counts(email, ip, t)
        if gap is not None and gap < MIN_REQUEST_GAP_SECONDS:
            raise HTTPException(429, "Wait a few seconds before asking for another code.")
        if by_email >= CODES_PER_EMAIL_PER_HOUR:
            raise HTTPException(429, "That email has asked for too many codes. Try again in an hour.")
        if by_ip >= CODES_PER_IP_PER_HOUR:
            raise HTTPException(429, "Too many codes asked for from here. Try again in an hour.")

        code = f"{secrets.randbelow(1_000_000):06d}"
        code_id = store.create_code(email, ip, code, t)
        if dev_mode and not email_configured():
            log.info("dev mode: code for %s is %s", email, code)
            return {"ok": True, "expires_in": CODE_TTL_SECONDS, "dev_code": code}
        if not email_configured():
            store.delete_code(code_id)
            raise HTTPException(503, "Email is not set up yet, so we can't send a code right now.")
        try:
            send_code(email, code, CODE_TTL_SECONDS // 60)
        except Exception as exc:  # noqa: BLE001 - never expose SMTP details to the visitor
            store.delete_code(code_id)
            log.warning("could not email code to %s: %s", email, exc)
            raise HTTPException(
                502, "Could not send the email right now. Please try again in a minute."
            ) from None
        return {"ok": True, "expires_in": CODE_TTL_SECONDS}

    @app.post("/api/wip/verify")
    def verify_code(body: VerifyIn) -> dict:
        email = normalize_email(body.email)
        if store.has_reviewed(email):
            raise HTTPException(409, "You already played this work in progress. Thanks!")
        code = re.sub(r"\D", "", body.code)
        if len(code) != 6:
            raise HTTPException(400, "Type the 6-digit code from the email.")
        if not store.verify_code(email, code, now()):
            raise HTTPException(400, "That code is not right, or it expired. You can ask for a new one.")
        ticket = store.create_ticket(email, now())
        return {"ok": True, "ticket": ticket}

    @app.post("/api/wip/start")
    def start(body: TicketIn) -> dict:
        ticket = body.ticket.strip()
        row = store.get_ticket(ticket) if ticket else None
        if row is None:
            raise HTTPException(404, "That play ticket is not valid. Get a new code from 2haks.xyz.")
        if row["completed_at"] is not None or store.has_reviewed(row["email"]):
            raise HTTPException(409, "You already finished this playtest. Thanks!")
        store.start_ticket(ticket, now())
        return {"ok": True, "wip": load_wip()}

    @app.post("/api/wip/rate")
    def rate(body: RateIn) -> dict:
        ticket = body.ticket.strip()
        name = clean_text(body.name, 30) or None
        comment = clean_text(body.comment, 400)
        if not comment:
            raise HTTPException(422, "Add a comment so the makers know what to fix.")
        try:
            store.complete_review(ticket, body.rating, name, comment, now())
        except TicketNotFound as exc:
            raise HTTPException(404, str(exc)) from None
        except (TicketDone, AlreadyReviewed) as exc:
            raise HTTPException(409, str(exc)) from None
        except StoreError as exc:
            raise HTTPException(400, str(exc)) from None
        return {"ok": True, **store.comments()}

    return app


app = create_app()
