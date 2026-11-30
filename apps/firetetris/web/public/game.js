// Fire Tetris: rules + drawing. Shared menus, sound and the loop come from common.js.
import { $, createShell, createLoop, fitCanvas, sfx, clamp, bindTouch } from "./common.js";

const canvas = $("scene");
const ctx = canvas.getContext("2d");
let vw = innerWidth, vh = innerHeight;
fitCanvas(canvas, (w, h) => { vw = w; vh = h; });

const COLS = 10, ROWS = 22, VISIBLE = 20; // two hidden rows above the board
const DAS = 0.16, ARR = 0.04, LOCK_DELAY = 0.5, MAX_LOCK_RESETS = 15;
const SCORE_CAP_LEVEL = 10;
const ULTRA_SECONDS = 120;
const CLEAR_POINTS = [0, 100, 300, 500, 800];

const SHAPES = {
  I: { color: "#4cc9f0", m: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
  O: { color: "#ffd23f", m: [[1, 1], [1, 1]] },
  T: { color: "#9d7bff", m: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
  S: { color: "#6be675", m: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
  Z: { color: "#ff4d6d", m: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
  J: { color: "#4d79ff", m: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
  L: { color: "#ff8c1a", m: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] },
};
const NAMES = Object.keys(SHAPES);
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]];

let mode = "marathon";
let board, piece, queue, bag, hold, canHold, score, lines, level, seconds, alive;
let gravAcc, lockT, lockResets, dasDir, dasT, arrT, clearing, particles, shake, bannerT;
const held = {};
let best = 0;
try { best = Number(localStorage.getItem("firetetris-best")) || 0; } catch { best = 0; }

// ---- rules ----
const rotateCW = (m) => m[0].map((_, c) => m.map((row) => row[c]).reverse());
const rotateCCW = (m) => m[0].map((_, c) => m.map((row) => row[row.length - 1 - c]));

function nextFromBag() {
  if (!bag.length) {
    bag = [...NAMES];
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  }
  return bag.pop();
}

function makePiece(name) {
  const m = SHAPES[name].m.map((r) => [...r]);
  return { name, m, x: Math.floor((COLS - m[0].length) / 2), y: 0 };
}

function collides(m, x, y) {
  for (let r = 0; r < m.length; r++) for (let c = 0; c < m[r].length; c++) {
    if (!m[r][c]) continue;
    const bx = x + c, by = y + r;
    if (bx < 0 || bx >= COLS || by >= ROWS) return true;
    if (by >= 0 && board[by][bx]) return true;
  }
  return false;
}

function spawn(name) {
  piece = makePiece(name || queue.shift());
  while (queue.length < 5) queue.push(nextFromBag());
  gravAcc = 0; lockT = 0; lockResets = 0; canHold = name ? canHold : true;
  if (collides(piece.m, piece.x, piece.y)) { piece.y = -1; if (collides(piece.m, piece.x, piece.y)) return gameOver("Blocked out"); }
  // Pieces start one step down already, like the guideline games.
  if (!collides(piece.m, piece.x, piece.y + 1)) piece.y += 1;
}

function reset(m) {
  mode = m;
  board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  bag = []; queue = []; hold = null; canHold = true;
  score = 0; lines = 0; level = m === "hard" ? 8 : 1; seconds = 0; alive = true;
  dasDir = 0; dasT = 0; arrT = 0; clearing = null; particles = []; shake = 0; bannerT = 0;
  while (queue.length < 5) queue.push(nextFromBag());
  spawn();
  $("banner").textContent = "";
  updateHud();
}

function fallInterval() {
  const l = level - 1;
  return Math.max(0.012, Math.pow(0.8 - l * 0.007, l));
}

function tryMove(dx, dy) {
  if (collides(piece.m, piece.x + dx, piece.y + dy)) return false;
  piece.x += dx; piece.y += dy;
  if (dy === 0 && onFloor()) bumpLock();
  return true;
}

const onFloor = () => collides(piece.m, piece.x, piece.y + 1);

function bumpLock() {
  if (lockResets < MAX_LOCK_RESETS) { lockT = 0; lockResets++; }
}

function rotate(cw) {
  if (piece.name === "O") return;
  const m = cw ? rotateCW(piece.m) : rotateCCW(piece.m);
  for (const [kx, ky] of KICKS) {
    if (!collides(m, piece.x + kx, piece.y + ky)) {
      piece.m = m; piece.x += kx; piece.y += ky;
      sfx.beep(420, 0.03, "square", 0.03);
      if (onFloor()) bumpLock();
      return;
    }
  }
}

function ghostY() {
  let y = piece.y;
  while (!collides(piece.m, piece.x, y + 1)) y++;
  return y;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - piece.y) * 2;
  // streak of sparks along the drop
  for (let r = 0; r < piece.m.length; r++) for (let c = 0; c < piece.m[r].length; c++) {
    if (piece.m[r][c]) for (let k = 0; k < 2; k++) particles.push({ x: piece.x + c + 0.5, y: piece.y + r + (gy - piece.y) * Math.random(), vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2, life: 0.35, color: SHAPES[piece.name].color });
  }
  piece.y = gy; shake = 0.12;
  sfx.beep(140, 0.08, "square", 0.06, -60);
  lockPiece();
}

function doHold() {
  if (!canHold || !alive || clearing) return;
  const cur = piece.name;
  if (hold) { const h = hold; hold = cur; spawn(h); } else { hold = cur; spawn(); }
  canHold = false;
  sfx.beep(520, 0.05, "triangle", 0.04);
}

function lockPiece() {
  let above = true;
  for (let r = 0; r < piece.m.length; r++) for (let c = 0; c < piece.m[r].length; c++) {
    if (!piece.m[r][c]) continue;
    const by = piece.y + r;
    if (by >= ROWS - VISIBLE) above = false;
    if (by >= 0) board[by][piece.x + c] = SHAPES[piece.name].color;
  }
  if (above) return gameOver("Locked out");
  const full = [];
  for (let r = 0; r < ROWS; r++) if (board[r].every(Boolean)) full.push(r);
  if (full.length) {
    clearing = { rows: full, t: 0.28 };
    const gained = CLEAR_POINTS[full.length] * Math.min(level, SCORE_CAP_LEVEL);
    score += gained;
    lines += full.length;
    for (const r of full) for (let c = 0; c < COLS; c++) for (let k = 0; k < 3; k++) {
      particles.push({ x: c + 0.5, y: r + 0.5, vx: (Math.random() - 0.5) * 6, vy: -Math.random() * 5, life: 0.5 + Math.random() * 0.4, color: board[r][c] });
    }
    const label = ["", "", "DOUBLE", "TRIPLE", "TETRIS!"][full.length];
    if (label) { $("banner").textContent = label; bannerT = 1; }
    sfx.beep(full.length === 4 ? 880 : 600, 0.2, "triangle", 0.07, full.length * 150);
    const newLevel = (mode === "hard" ? 8 : 1) + Math.floor(lines / 10);
    if (newLevel > level) { level = newLevel; sfx.beep(990, 0.25, "square", 0.05, 300); }
    piece = null;
  } else {
    sfx.beep(200, 0.04, "square", 0.04);
    spawn();
  }
  updateHud();
}

function finishClear() {
  const rows = new Set(clearing.rows);
  const kept = board.filter((_, r) => !rows.has(r));
  while (kept.length < ROWS) kept.unshift(Array(COLS).fill(null));
  board = kept; clearing = null;
  spawn();
}

function gameOver(title) {
  if (!alive) return;
  alive = false; loop.stop(); draw();
  sfx.beep(150, 0.5, "sawtooth", 0.08, -100);
  const isBest = score > best;
  if (isBest) { best = score; try { localStorage.setItem("firetetris-best", String(best)); } catch { /* ok */ } }
  shell.end({
    score, seconds: Math.max(1, Math.round(seconds * 10) / 10),
    title: isBest && score > 0 ? "New best!" : title,
    detail: `Score ${score.toLocaleString("en-US")} · ${lines} lines · level ${level}`,
  });
}

function sideMove(dt) {
  const dir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  if (dir === 0) { dasDir = 0; return; }
  if (dir !== dasDir) { dasDir = dir; dasT = 0; arrT = 0; tryMove(dir, 0); return; }
  dasT += dt;
  if (dasT >= DAS) {
    arrT += dt;
    while (arrT >= ARR) { arrT -= ARR; if (!tryMove(dir, 0)) break; }
  }
}

function step(dt) {
  if (!alive) return;
  seconds += dt;
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 12 * dt; p.life -= dt; }
  particles = particles.filter((p) => p.life > 0);
  shake = Math.max(0, shake - dt);
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $("banner").textContent = ""; }

  if (mode === "ultra" && seconds >= ULTRA_SECONDS) { seconds = ULTRA_SECONDS; return gameOver("Time!"); }
  if (clearing) { clearing.t -= dt; if (clearing.t <= 0) finishClear(); updateHud(); return; }

  sideMove(dt);
  const soft = held.down;
  const interval = soft ? Math.min(fallInterval(), 0.035) : fallInterval();
  gravAcc += dt / interval;
  while (gravAcc >= 1) {
    gravAcc -= 1;
    if (!tryMove(0, 1)) { gravAcc = 0; break; }
    if (soft) score += 1;
  }
  if (onFloor()) {
    lockT += dt;
    if (lockT >= LOCK_DELAY) lockPiece();
  } else {
    lockT = 0;
  }
  updateHud();
}

function updateHud() {
  $("score").textContent = score.toLocaleString("en-US");
  $("lines").textContent = lines;
  $("level").textContent = level;
  $("status").textContent = mode === "ultra" ? `TIME ${Math.max(0, Math.ceil(ULTRA_SECONDS - seconds))}s` : `BEST ${Math.max(best, score).toLocaleString("en-US")}`;
}

// ---- drawing ----
function block(x, y, size, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.shadowColor = color; ctx.shadowBlur = size * 0.5;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x + 1, y + 1, size - 2, size - 2, size * 0.18); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(x + 4, y + 4, size - 8, Math.max(2, size * 0.12));
  ctx.globalAlpha = 1;
}

function miniPiece(name, cx, cy, size) {
  const m = SHAPES[name].m;
  const w = m[0].length * size, h = m.length * size;
  // Trim empty rows for centering
  const rows = m.map((r, i) => (r.some(Boolean) ? i : -1)).filter((i) => i >= 0);
  const top = rows[0], bottom = rows[rows.length - 1];
  const hh = (bottom - top + 1) * size;
  for (let r = top; r <= bottom; r++) for (let c = 0; c < m[r].length; c++) {
    if (m[r][c]) block(cx - w / 2 + c * size, cy - hh / 2 + (r - top) * size, size, SHAPES[name].color);
  }
}

function draw() {
  ctx.fillStyle = "#06070c"; ctx.fillRect(0, 0, vw, vh);
  const cell = Math.max(6, Math.floor(Math.min((vh - 70) / VISIBLE, (vw - 20) / (COLS + 9)))); // never <= 0 in tiny windows
  const bw = cell * COLS, bh = cell * VISIBLE;
  const ox = Math.floor((vw - bw) / 2), oy = Math.floor((vh - bh) / 2 + 14);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 24, (Math.random() - 0.5) * shake * 24);

  // well
  ctx.fillStyle = "#0b0e1a"; ctx.fillRect(ox, oy, bw, bh);
  ctx.strokeStyle = "rgba(255,255,255,0.05)"; ctx.lineWidth = 1; ctx.beginPath();
  for (let c = 0; c <= COLS; c++) { ctx.moveTo(ox + c * cell + 0.5, oy); ctx.lineTo(ox + c * cell + 0.5, oy + bh); }
  for (let r = 0; r <= VISIBLE; r++) { ctx.moveTo(ox, oy + r * cell + 0.5); ctx.lineTo(ox + bw, oy + r * cell + 0.5); }
  ctx.stroke();
  ctx.strokeStyle = "rgba(157,123,255,0.8)"; ctx.lineWidth = 3; ctx.strokeRect(ox - 1.5, oy - 1.5, bw + 3, bh + 3);

  const off = ROWS - VISIBLE;
  for (let r = off; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const col = board[r][c];
    if (!col) continue;
    if (clearing && clearing.rows.includes(r)) {
      const f = 1 - clearing.t / 0.28;
      block(ox + c * cell, oy + (r - off) * cell, cell, f < 0.5 ? "#ffffff" : "#ffb347", 1 - f * 0.9);
    } else block(ox + c * cell, oy + (r - off) * cell, cell, col);
  }
  if (piece && alive) {
    const gy = ghostY();
    for (let r = 0; r < piece.m.length; r++) for (let c = 0; c < piece.m[r].length; c++) {
      if (!piece.m[r][c]) continue;
      if (gy + r >= off) {
        ctx.strokeStyle = SHAPES[piece.name].color; ctx.globalAlpha = 0.5; ctx.lineWidth = 2;
        ctx.strokeRect(ox + (piece.x + c) * cell + 3, oy + (gy + r - off) * cell + 3, cell - 6, cell - 6);
        ctx.globalAlpha = 1;
      }
    }
    for (let r = 0; r < piece.m.length; r++) for (let c = 0; c < piece.m[r].length; c++) {
      if (piece.m[r][c] && piece.y + r >= off) block(ox + (piece.x + c) * cell, oy + (piece.y + r - off) * cell, cell, SHAPES[piece.name].color);
    }
  }
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life * 2.5, 0, 1); ctx.fillStyle = p.color;
    ctx.fillRect(ox + p.x * cell - 2, oy + (p.y - off) * cell - 2, 4, 4);
  }
  ctx.globalAlpha = 1;

  // side panels: hold on the left, next three on the right
  const side = cell * 4.2;
  ctx.fillStyle = "#9aa3c7"; ctx.font = `bold ${Math.max(11, cell * 0.5)}px system-ui`; ctx.textAlign = "center";
  if (ox > side + 16) {
    const hx = ox - side / 2 - 12;
    ctx.fillText("HOLD", hx, oy + cell * 0.7);
    ctx.fillStyle = "#0b0e1a"; ctx.fillRect(hx - side / 2, oy + cell, side, cell * 3.4);
    if (hold) { ctx.globalAlpha = canHold ? 1 : 0.4; miniPiece(hold, hx, oy + cell * 2.7, cell * 0.8); ctx.globalAlpha = 1; }
  }
  if (vw - (ox + bw) > side + 16) {
    const nx = ox + bw + side / 2 + 12;
    ctx.fillStyle = "#9aa3c7"; ctx.fillText("NEXT", nx, oy + cell * 0.7);
    ctx.fillStyle = "#0b0e1a"; ctx.fillRect(nx - side / 2, oy + cell, side, cell * 3.4 * 3 - cell * 1.2);
    for (let i = 0; i < 3; i++) miniPiece(queue[i], nx, oy + cell * (2.7 + i * 2.8), cell * 0.8);
  }
  ctx.restore();
}

// ---- wiring ----
const loop = createLoop(step, draw);
const shell = createShell({
  order: "desc",
  onPlay(m) { reset(m); loop.start(); },
  onPause() { loop.stop(); },
  onResume() { loop.start(); },
  onMenu() { loop.stop(); reset("marathon"); draw(); },
});

function act(name) {
  if (shell.state !== "playing" || !piece || clearing) return;
  if (name === "rotate") rotate(true);
  else if (name === "rotateBack") rotate(false);
  else if (name === "drop") hardDrop();
  else if (name === "hold") doHold();
}

const KEYMAP = {
  ArrowLeft: "left", ArrowRight: "right", ArrowDown: "down",
  KeyA: "left", KeyD: "right", KeyS: "down",
};
const ACTIONS = {
  ArrowUp: "rotate", KeyX: "rotate", KeyW: "rotate", KeyZ: "rotateBack",
  Space: "drop", KeyC: "hold", ShiftLeft: "hold", ShiftRight: "hold",
};
addEventListener("keydown", (e) => {
  if (shell.state !== "playing") return;
  if (KEYMAP[e.code]) { held[KEYMAP[e.code]] = true; e.preventDefault(); }
  else if (ACTIONS[e.code]) { e.preventDefault(); if (!e.repeat) act(ACTIONS[e.code]); }
});
addEventListener("keyup", (e) => { if (KEYMAP[e.code]) held[KEYMAP[e.code]] = false; });
addEventListener("blur", () => { for (const k of Object.keys(held)) held[k] = false; });
bindTouch(held, (key) => { if (key === "rotate" || key === "drop" || key === "hold") act(key); });

reset("marathon"); draw();

// Developer hook for testing the rules without a keyboard: /?dev
if (new URLSearchParams(location.search).has("dev")) {
  window.firetetris = {
    step, act, reset, held,
    state: () => ({ board, piece, queue: [...queue], hold, score, lines, level, alive, clearing }),
    setPiece(name) { piece = makePiece(name); },
    fillRows(n) { for (let r = ROWS - n; r < ROWS; r++) board[r] = Array(COLS - 1).fill("#888").concat([null]); },
  };
}
