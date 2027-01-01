"use strict";

// Mole Patrol v0.1 — the 2haks work in progress.
// Flow: the home page sends the player here with #t=<ticket> after the email code.
// The API checks the ticket once; after the round the player rates + comments and is done.

const $ = (id) => document.getElementById(id);

const ROUND_SECONDS = 30;
const BOMB_PENALTY = 3;
const GOLD_BONUS = 5;

const state = {
  ticket: "",
  wip: null,
  mode: "boot", // boot | ready | playing | rating | done
  score: 0,
  rating: 0,
  roundEndsAt: 0,
  frame: 0,
  spawnTimer: 0,
  hideTimers: new Map(),
};

const KIND_LABEL = {
  mole: "Mole — whack it!",
  gold: "Golden mole — whack it!",
  bomb: "Bomb — don't hit it!",
};

function readTicket() {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const fromHash = hash.get("t");
  if (fromHash) return fromHash;
  return new URLSearchParams(location.search).get("t") || "";
}

async function api(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify(body),
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const detail = data && typeof data.detail === "string" ? data.detail : "";
    const err = new Error(
      detail || (res.status === 422 ? "Please check what you typed." : "Something went wrong. Please try again.")
    );
    err.status = res.status;
    throw err;
  }
  return data;
}

function setStatus(message, isError = false) {
  const el = $("status");
  el.textContent = message || "";
  el.classList.toggle("error", Boolean(isError));
}

function showPanel(which) {
  for (const name of ["start", "rate", "done"]) {
    $(`${name}-panel`).hidden = which !== name;
  }
}

function showLocked(message) {
  $("loading").hidden = true;
  $("game").hidden = true;
  $("locked").hidden = false;
  $("locked-msg").textContent = message;
  setStatus("");
}

function buildBoard() {
  const board = $("board");
  board.replaceChildren();
  for (let i = 0; i < 9; i += 1) {
    const hole = document.createElement("button");
    hole.type = "button";
    hole.className = "hole";
    hole.dataset.index = String(i);
    hole.setAttribute("aria-label", "Empty hole");
    const mole = document.createElement("span");
    mole.className = "mole";
    mole.setAttribute("aria-hidden", "true");
    // Static markup only; nothing from the API is put in HTML.
    mole.innerHTML =
      '<span class="ear l"></span><span class="ear r"></span>' +
      '<span class="eye l"></span><span class="eye r"></span><span class="nose"></span>';
    hole.append(mole);
    hole.addEventListener("click", () => whack(hole));
    board.append(hole);
  }
  board.classList.add("idle");
}

function clearHole(hole) {
  const timer = state.hideTimers.get(hole);
  if (timer) clearTimeout(timer);
  state.hideTimers.delete(hole);
  hole.classList.remove("up", "gold", "bomb", "bonk");
  delete hole.dataset.kind;
  hole.setAttribute("aria-label", "Empty hole");
}

function popHole(progress) {
  const holes = [...document.querySelectorAll(".hole")];
  const free = holes.filter((h) => !h.classList.contains("up"));
  if (!free.length) return;
  const hole = free[Math.floor(Math.random() * free.length)];
  const roll = Math.random();
  const bombChance = 0.08 + 0.12 * progress;
  let kind = "mole";
  if (roll < bombChance) kind = "bomb";
  else if (roll < bombChance + 0.11) kind = "gold";
  clearHole(hole);
  hole.dataset.kind = kind;
  hole.classList.add("up", kind);
  hole.setAttribute("aria-label", KIND_LABEL[kind]);
  const upMs = Math.max(480, 900 - 380 * progress + Math.random() * 180);
  const timer = setTimeout(() => {
    state.hideTimers.delete(hole);
    if (hole.classList.contains("up")) clearHole(hole);
  }, upMs);
  state.hideTimers.set(hole, timer);
}

function scheduleSpawns() {
  const spawn = () => {
    if (state.mode !== "playing") return;
    const remaining = Math.max(0, state.roundEndsAt - performance.now());
    const progress = Math.min(1, 1 - remaining / (ROUND_SECONDS * 1000));
    popHole(progress);
    if (Math.random() < 0.25) popHole(progress);
    const delay = Math.max(300, 680 - 330 * progress + Math.random() * 160);
    state.spawnTimer = setTimeout(spawn, delay);
  };
  state.spawnTimer = setTimeout(spawn, 350);
}

function whack(hole) {
  if (state.mode !== "playing" || !hole.classList.contains("up")) return;
  const kind = hole.dataset.kind;
  clearHole(hole);
  if (kind === "bomb") {
    state.score = Math.max(0, state.score - BOMB_PENALTY);
    setStatus(`Bomb! −${BOMB_PENALTY} points`, true);
  } else {
    const points = kind === "gold" ? GOLD_BONUS : 1;
    state.score += points;
    setStatus(kind === "gold" ? `Golden mole! +${GOLD_BONUS}` : "");
  }
  $("score").textContent = String(state.score);
}

function tick() {
  if (state.mode !== "playing") return;
  const remaining = Math.max(0, state.roundEndsAt - performance.now());
  $("time").textContent = String(Math.ceil(remaining / 1000));
  if (remaining <= 0) {
    endRound();
    return;
  }
  state.frame = requestAnimationFrame(tick);
}

function startRound() {
  if (state.mode !== "ready") return;
  state.mode = "playing";
  state.score = 0;
  $("score").textContent = "0";
  $("time").textContent = String(ROUND_SECONDS);
  setStatus("");
  showPanel(null);
  const board = $("board");
  board.classList.remove("idle");
  [...board.children].forEach(clearHole);
  state.roundEndsAt = performance.now() + ROUND_SECONDS * 1000;
  scheduleSpawns();
  tick();
}

function endRound() {
  state.mode = "rating";
  cancelAnimationFrame(state.frame);
  clearTimeout(state.spawnTimer);
  document.querySelectorAll(".hole").forEach(clearHole);
  $("board").classList.add("idle");
  $("time").textContent = "0";
  setStatus("");
  $("final-score").textContent = `Time! You scored ${state.score}`;
  showPanel("rate");
}

function setRating(value) {
  state.rating = value;
  for (const star of document.querySelectorAll(".star")) {
    const n = Number(star.dataset.rating);
    star.classList.toggle("on", n <= value);
    star.setAttribute("aria-pressed", n === value ? "true" : "false");
  }
}

function finish(message) {
  state.mode = "done";
  setStatus("");
  showPanel("done");
  $("done-msg").textContent = message;
}

async function submitRating(event) {
  event.preventDefault();
  if (state.mode !== "rating") return;
  if (state.rating < 1) {
    setStatus("Pick a star rating first.", true);
    return;
  }
  const comment = $("rate-comment").value.trim();
  if (!comment) {
    setStatus("Add a comment so the makers know what to fix.", true);
    return;
  }
  const name = $("rate-name").value.trim();
  const button = $("rate-submit");
  button.disabled = true;
  setStatus("Sending…");
  try {
    await api("/api/wip/rate", {
      ticket: state.ticket,
      rating: state.rating,
      name,
      comment,
    });
    const gameName = state.wip && state.wip.name ? state.wip.name : "it";
    finish(
      `Thanks for playing ${gameName}! You scored ${state.score} and gave it ${state.rating}/5. ` +
        "Your rating and comment are posted at the bottom of 2haks.xyz."
    );
  } catch (err) {
    button.disabled = false;
    if (err.status === 409) finish("You already finished this playtest — thanks!");
    else if (err.status === 404) {
      showLocked("That play ticket isn't valid anymore. Get a fresh code at the bottom of 2haks.xyz.");
    } else setStatus(err.message || "Could not send your rating. Please try again.", true);
  }
}

function renderWip() {
  const wip = state.wip || {};
  $("game-name").textContent = wip.name || "Work in progress";
  document.title = `${wip.name || "Work in progress"} — 2haks work in progress`;
  const bits = [wip.version, wip.author ? `by ${wip.author}` : ""].filter(Boolean);
  $("game-version").textContent = bits.join(" · ");
  $("game-tagline").textContent = wip.tagline || "";
  $("game-about").textContent = wip.about || "";
  const notes = $("game-notes");
  notes.replaceChildren();
  for (const note of Array.isArray(wip.notes) ? wip.notes : []) {
    const li = document.createElement("li");
    li.textContent = String(note);
    notes.append(li);
  }
  notes.hidden = !notes.childElementCount;
}

async function boot() {
  buildBoard();
  $("start-btn").addEventListener("click", startRound);
  $("rate-form").addEventListener("submit", submitRating);
  for (const star of document.querySelectorAll(".star")) {
    star.addEventListener("click", () => setRating(Number(star.dataset.rating)));
  }

  const ticket = readTicket();
  if (!ticket) {
    showLocked("Playtests need a one-time code. Get yours at the bottom of 2haks.xyz.");
    return;
  }
  try {
    const data = await api("/api/wip/start", { ticket });
    state.ticket = ticket;
    state.wip = data.wip || {};
    state.mode = "ready";
    renderWip();
    $("loading").hidden = true;
    $("locked").hidden = true;
    $("game").hidden = false;
    showPanel("start");
  } catch (err) {
    if (err.status === 409) {
      showLocked("You already finished this playtest — thanks! Each email gets one play.");
    } else if (err.status === 404) {
      showLocked("That play ticket isn't valid anymore. Get a fresh code at the bottom of 2haks.xyz.");
    } else {
      showLocked(err.message || "Could not open the work in progress right now.");
    }
  }
}

boot();
