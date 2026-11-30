import json
import os
import sys
from pathlib import Path

os.environ["GAME_NO_AUTOAPP"] = "1"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import GameConfigError, RateLimiter, bad_name, create_app, load_config  # noqa: E402

GAME_JSON = Path(__file__).resolve().parents[2] / "content" / "game.json"


def make_client(tmp_path):
    return TestClient(create_app(GAME_JSON, tmp_path / "t.db"))


@pytest.fixture()
def cfg():
    return load_config(GAME_JSON)


def good_body(cfg, **over):
    mode = cfg["modes"][0]
    if cfg["order"] == "asc":
        body = {"name": "Tripp", "mode": mode, "score": 60.0, "seconds": 60.0}
    else:
        body = {"name": "Tripp", "mode": mode, "score": min(100, top_score(cfg) // 2), "seconds": 60.0}
    body.update(over)
    return body


def top_score(cfg):
    """The highest score that is still believable in 60 seconds for this game."""
    return int(cfg["max_rate"] * 60 + cfg.get("slack", 100)) - 1


def test_health_and_info(tmp_path, cfg):
    c = make_client(tmp_path)
    assert c.get("/api/health").json()["status"] == "ok"
    assert c.get("/api/info").json()["slug"] == cfg["slug"]


def test_save_and_rank(tmp_path, cfg):
    c = make_client(tmp_path)
    r = c.post("/api/scores", json=good_body(cfg))
    assert r.status_code == 201 and r.json()["rank"] == 1
    better = good_body(cfg, name="Dustin", score=50.0, seconds=50.0) if cfg["order"] == "asc" else good_body(cfg, name="Dustin", score=min(200, top_score(cfg)))
    assert c.post("/api/scores", json=better).json()["rank"] == 1
    rows = c.get("/api/leaderboard").json()["leaderboard"]
    assert [r["name"] for r in rows] == ["Dustin", "Tripp"]


def test_impossible_scores_are_refused(tmp_path, cfg):
    c = make_client(tmp_path)
    if cfg["order"] == "asc":
        bad = good_body(cfg, seconds=cfg["min_seconds"] - 1, score=cfg["min_seconds"] - 1)
        mismatch = good_body(cfg, score=10.0)
        assert c.post("/api/scores", json=mismatch).status_code == 422
    else:
        bad = good_body(cfg, score=cfg["max_rate"] * 60 + 100_000)
    assert c.post("/api/scores", json=bad).status_code == 422


def test_bad_mode_and_names(tmp_path, cfg):
    c = make_client(tmp_path)
    assert c.post("/api/scores", json=good_body(cfg, mode="nope")).status_code == 422
    assert c.post("/api/scores", json=good_body(cfg, name="<script>")).status_code == 422
    assert c.post("/api/scores", json=good_body(cfg, name="sh1t")).status_code in (201, 422)
    assert c.post("/api/scores", json=good_body(cfg, name="sh it")).status_code == 422
    assert c.get("/api/leaderboard?mode=nope").status_code == 422


def test_bad_name_filter():
    assert bad_name("F u-c k")
    assert not bad_name("Tripp")


def test_rate_limit():
    rl = RateLimiter(2)
    assert rl.allow("a", 0) and rl.allow("a", 1)
    assert not rl.allow("a", 2)
    assert rl.allow("b", 2)
    assert rl.allow("a", 100)


def test_config_errors(tmp_path):
    p = tmp_path / "g.json"
    p.write_text("{}")
    with pytest.raises(GameConfigError):
        load_config(p)
    p.write_text(json.dumps({"slug": "x", "name": "X", "order": "up", "modes": ["a"],
                             "max_rate": 1, "min_seconds": 1, "max_seconds": 2}))
    with pytest.raises(GameConfigError):
        load_config(p)
