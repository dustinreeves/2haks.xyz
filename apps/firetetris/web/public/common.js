// Shared bits for the 2haks arcade games: menus, leaderboard, sound, fixed-step loop.
// Each game imports this and only writes its own rules and drawing.

export const $ = (id) => document.getElementById(id);

const STORAGE = "2haks-arcade";
function readStore() {
  try { return JSON.parse(localStorage.getItem(STORAGE)) || {}; } catch { return {}; }
}
function writeStore(obj) {
  try { localStorage.setItem(STORAGE, JSON.stringify(obj)); } catch { /* private mode: fine */ }
}

// ---------- sound (Web Audio, made in code, nothing downloaded) ----------
let audio = null;
let muted = !!readStore().muted;

export const sfx = {
  get muted() { return muted; },
  toggle() { muted = !muted; writeStore({ ...readStore(), muted }); return muted; },
  beep(freq = 440, dur = 0.08, type = "square", vol = 0.05, slide = 0) {
    if (muted) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const t = audio.currentTime;
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* no audio available: fine */ }
  },
};

// ---------- API ----------
export async function api(path, options) {
  const res = await fetch(`/api${path}`, options);
  let body = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const detail = body && typeof body.detail === "string" ? body.detail : `error ${res.status}`;
    throw new Error(detail);
  }
  return body;
}

export function formatScore(order, value) {
  if (order === "asc") {
    const m = Math.floor(value / 60);
    const s = (value - m * 60).toFixed(2).padStart(5, "0");
    return `${m}:${s}`;
  }
  return Math.round(value).toLocaleString("en-US");
}

function fillBoard(list, rows, order) {
  list.textContent = "";
  if (!rows.length) {
    const li = document.createElement("li");
    li.textContent = "Nobody yet. Be the first!";
    list.append(li);
    return;
  }
  for (const r of rows) {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.className = "lb-name";
    name.textContent = r.name; // textContent: nicknames are never treated as HTML
    const score = document.createElement("span");
    score.className = "lb-score";
    score.textContent = formatScore(order, r.score);
    li.append(name, score);
    list.append(li);
  }
}

// ---------- shell: start / pause / end screens around a game ----------
// game = { order, onPlay(mode), onPause(), onResume(), onMenu() }
export function createShell(game) {
  const els = {
    hud: $("hud"), start: $("start"), pause: $("pause"), end: $("end"),
    mode: $("mode"), board: $("leaderboard"), endBoard: $("end-leaderboard"),
    form: $("name-form"), name: $("name"), nameError: $("name-error"),
    endTitle: $("end-title"), endScore: $("end-score"), saveBtn: $("save-btn"),
  };
  let last = null; // the finished run waiting to be saved
  let state = "menu"; // menu | playing | paused | ended

  const show = (which) => {
    for (const k of ["start", "pause", "end"]) els[k].hidden = k !== which;
    els.hud.hidden = which === "start";
  };

  async function refreshBoards() {
    const mode = els.mode.value;
    try {
      const data = await api(`/leaderboard?mode=${encodeURIComponent(mode)}`);
      fillBoard(els.board, data.leaderboard, game.order);
      fillBoard(els.endBoard, data.leaderboard, game.order);
    } catch (e) {
      els.board.textContent = "";
      const li = document.createElement("li");
      li.textContent = "Leaderboard is asleep right now.";
      els.board.append(li);
    }
  }

  function play() {
    state = "playing";
    show(null);
    els.hud.hidden = false;
    game.onPlay(els.mode.value);
  }

  function pause() {
    if (state !== "playing") return;
    state = "paused";
    game.onPause();
    show("pause");
    els.hud.hidden = false;
  }

  function resume() {
    if (state !== "paused") return;
    state = "playing";
    show(null);
    els.hud.hidden = false;
    game.onResume();
  }

  function menu() {
    state = "menu";
    game.onMenu();
    show("start");
    refreshBoards();
  }

  function end({ score, seconds, title, detail }) {
    state = "ended";
    last = { score, seconds, mode: els.mode.value, saved: false };
    els.endTitle.textContent = title;
    els.endScore.textContent = detail;
    els.nameError.textContent = "";
    els.saveBtn.disabled = false;
    els.saveBtn.textContent = "Save my score";
    try { els.name.value = readStore().name || els.name.value; } catch { /* ignore */ }
    show("end");
    refreshBoards();
  }

  els.form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!last || last.saved) return;
    els.saveBtn.disabled = true;
    els.nameError.textContent = "";
    try {
      const name = els.name.value.trim();
      const res = await api("/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, mode: last.mode, score: last.score, seconds: last.seconds }),
      });
      last.saved = true;
      writeStore({ ...readStore(), name });
      els.saveBtn.textContent = `Saved! You are #${res.rank}`;
      refreshBoards();
    } catch (e) {
      els.nameError.textContent = e.message;
      els.saveBtn.disabled = false;
    }
  });

  $("play-btn").addEventListener("click", play);
  $("again-btn").addEventListener("click", play);
  $("resume-btn").addEventListener("click", resume);
  $("menu-btn").addEventListener("click", menu);
  $("end-menu-btn").addEventListener("click", menu);
  els.mode.addEventListener("change", refreshBoards);

  window.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      if (state === "playing") pause(); else if (state === "paused") resume();
    } else if (e.key === "m" || e.key === "M") {
      sfx.toggle();
    }
  });
  // Pause by itself when the tab is hidden, so nobody dies in the background.
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

  show("start");
  refreshBoards();
  return { end, get state() { return state; }, pause, resume };
}

// ---------- fixed-step loop: rules always run at the same speed on any screen ----------
export function createLoop(step, draw, hz = 60) {
  const dt = 1 / hz;
  let running = false, raf = 0, prev = 0, acc = 0;
  function frame(now) {
    if (!running) return;
    acc += Math.min(0.1, (now - prev) / 1000);
    prev = now;
    while (acc >= dt) { step(dt); acc -= dt; if (!running) return; }
    draw(acc / dt);
    raf = requestAnimationFrame(frame);
  }
  return {
    start() { if (running) return; running = true; prev = performance.now(); acc = 0; raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    get running() { return running; },
  };
}

// Make the canvas fill the window and stay sharp on high-DPI screens.
export function fitCanvas(canvas, onResize) {
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (onResize) onResize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener("resize", resize);
  resize();
}

// Small seeded random numbers: handy for steady-looking stars/bricks.
export function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// On-screen buttons: <button data-key="left"> hold/press sets held[left] and calls onPress("left").
// Shown only on touch screens (see #touch in style.css).
export function bindTouch(held, onPress) {
  const box = $("touch");
  if (!box || !box.querySelector("button")) return;
  box.classList.add("on");
  for (const b of box.querySelectorAll("button[data-key]")) {
    const key = b.dataset.key;
    const down = (e) => { e.preventDefault(); held[key] = true; if (onPress) onPress(key); };
    const up = (e) => { e.preventDefault(); held[key] = false; };
    b.addEventListener("pointerdown", down);
    b.addEventListener("pointerup", up);
    b.addEventListener("pointercancel", up);
    b.addEventListener("pointerleave", up);
    b.addEventListener("contextmenu", (e) => e.preventDefault());
  }
}
