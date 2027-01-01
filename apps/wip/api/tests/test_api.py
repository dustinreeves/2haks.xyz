"""Tests for the Works in Progress API (run with: python -m pytest -q)."""

from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from app import main as wip_main
from app.store import Store


class Clock:
    def __init__(self, t: float = 1_800_000_000.0) -> None:
        self.t = t

    def __call__(self) -> float:
        return self.t


@pytest.fixture()
def env(tmp_path):
    wip_file = tmp_path / "wip.json"
    wip_file.write_text(
        json.dumps({"name": "Mole Patrol", "version": "v0.1", "tagline": "Whack."}),
        encoding="utf-8",
    )
    sent: list[tuple[str, str]] = []
    clock = Clock()

    def fake_send(to_email: str, code: str, minutes: int) -> None:
        sent.append((to_email, code))

    store = Store(tmp_path / "wip.db")
    app = wip_main.create_app(
        store=store,
        send_code=fake_send,
        email_configured=lambda: True,
        now=clock,
    )
    wip_main.WIP_FILE = wip_file
    client = TestClient(app)
    return client, sent, clock, wip_file


def test_health_and_empty_comments(env):
    client, _, _, _ = env
    assert client.get("/api/wip/health").json()["email_configured"] is True
    body = client.get("/api/wip/comments").json()
    assert body == {"count": 0, "average_rating": None, "comments": []}


def test_full_playtest_flow(env):
    client, sent, clock, _ = env
    res = client.post("/api/wip/request", json={"email": "Friend@Example.com "})
    assert res.status_code == 200
    assert len(sent) == 1
    assert sent[0][0] == "friend@example.com"

    code = sent[0][1]
    assert len(code) == 6 and code.isdigit()
    assert "dev_code" not in res.json()

    # Wrong code is rejected, right code gives a ticket exactly once.
    assert client.post("/api/wip/verify", json={"email": "friend@example.com", "code": "000000"}).status_code == 400
    res = client.post("/api/wip/verify", json={"email": "friend@example.com", "code": code})
    assert res.status_code == 200
    ticket = res.json()["ticket"]
    assert client.post("/api/wip/verify", json={"email": "friend@example.com", "code": code}).status_code == 400

    # The ticket opens the game and reports the WIP details.
    res = client.post("/api/wip/start", json={"ticket": ticket})
    assert res.status_code == 200
    assert res.json()["wip"]["name"] == "Mole Patrol"

    # Rating needs a comment.
    assert client.post("/api/wip/rate", json={"ticket": ticket, "rating": 5}).status_code == 422
    res = client.post(
        "/api/wip/rate",
        json={"ticket": ticket, "rating": 5, "name": "Sam", "comment": "Great moles!"},
    )
    assert res.status_code == 200
    assert res.json()["count"] == 1
    assert res.json()["average_rating"] == 5.0

    comments = client.get("/api/wip/comments").json()
    assert comments["count"] == 1
    assert comments["comments"][0]["name"] == "Sam"
    assert comments["comments"][0]["comment"] == "Great moles!"
    assert "email" not in comments["comments"][0]

    # Done: the ticket is dead and the email cannot play again.
    assert client.post("/api/wip/start", json={"ticket": ticket}).status_code == 409
    assert client.post(
        "/api/wip/rate", json={"ticket": ticket, "rating": 4, "comment": "again"}
    ).status_code == 409
    assert client.post("/api/wip/request", json={"email": "friend@example.com"}).status_code == 409
    assert len(sent) == 1

    # A fresh email can still play.
    clock.t += 60
    assert client.post("/api/wip/request", json={"email": "other@example.com"}).status_code == 200
    assert len(sent) == 2


def test_request_validation_and_rate_limits(env):
    client, sent, clock, _ = env
    assert client.post("/api/wip/request", json={"email": "not an email"}).status_code == 422
    assert client.post("/api/wip/request", json={"email": ""}).status_code == 422
    assert len(sent) == 0

    assert client.post("/api/wip/request", json={"email": "a@example.com"}).status_code == 200
    # Too fast for the same email.
    assert client.post("/api/wip/request", json={"email": "a@example.com"}).status_code == 429
    assert len(sent) == 1

    # After the cooldown, a new code replaces the old one; 3 per hour max.
    for _ in range(2):
        clock.t += 30
        assert client.post("/api/wip/request", json={"email": "a@example.com"}).status_code == 200
    clock.t += 30
    res = client.post("/api/wip/request", json={"email": "a@example.com"})
    assert res.status_code == 429
    assert "too many" in res.json()["detail"].lower()

    # Only the newest code works.
    old_code = sent[0][1]
    new_code = sent[-1][1]
    if old_code != new_code:
        assert client.post("/api/wip/verify", json={"email": "a@example.com", "code": old_code}).status_code == 400
    assert client.post("/api/wip/verify", json={"email": "a@example.com", "code": new_code}).status_code == 200


def test_code_attempts_lock_out(env):
    client, sent, _, _ = env
    assert client.post("/api/wip/request", json={"email": "b@example.com"}).status_code == 200
    code = sent[0][1]
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(5):
        assert client.post("/api/wip/verify", json={"email": "b@example.com", "code": wrong}).status_code == 400
    assert client.post("/api/wip/verify", json={"email": "b@example.com", "code": code}).status_code == 400


def test_code_expires(env):
    client, sent, clock, _ = env
    assert client.post("/api/wip/request", json={"email": "c@example.com"}).status_code == 200
    code = sent[0][1]
    clock.t += 901
    assert client.post("/api/wip/verify", json={"email": "c@example.com", "code": code}).status_code == 400


def test_email_not_configured(tmp_path):
    store = Store(tmp_path / "wip.db")
    app = wip_main.create_app(store=store, email_configured=lambda: False)
    client = TestClient(app)
    res = client.post("/api/wip/request", json={"email": "d@example.com"})
    assert res.status_code == 503
    assert client.get("/api/wip/health").json()["email_configured"] is False


def test_email_send_failure_does_not_leave_a_code(env, tmp_path):
    client, _, _, _ = env
    # The fixture's fake sender succeeds; build another app with a broken sender.
    def broken(to_email: str, code: str, minutes: int) -> None:
        raise RuntimeError("smtp down")

    app = wip_main.create_app(
        store=Store(tmp_path / "broken.db"),
        send_code=broken,
        email_configured=lambda: True,
    )
    broken_client = TestClient(app)
    res = broken_client.post("/api/wip/request", json={"email": "e@example.com"})
    assert res.status_code == 502
    assert "smtp" not in res.json()["detail"].lower()
    # No code was left behind, so a second try is not rate-limited and still has no valid code.
    assert broken_client.post("/api/wip/verify", json={"email": "e@example.com", "code": "123456"}).status_code == 400


def test_bad_ticket(env):
    client, _, _, _ = env
    assert client.post("/api/wip/start", json={"ticket": "nope"}).status_code == 404
    assert client.post("/api/wip/rate", json={"ticket": "nope", "rating": 3, "comment": "hi"}).status_code == 404
