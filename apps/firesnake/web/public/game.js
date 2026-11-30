// Fire Snake: rules + drawing. Shared menus, sound and the loop come from common.js.
import { $, createShell, createLoop, fitCanvas, sfx, clamp } from "./common.js";

const canvas = $("scene");
const ctx = canvas.getContext("2d");
let vw = innerWidth, vh = innerHeight;

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYS = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
};
const APPLE = 10, GOLD = 50;
const GOLD_LIFE = 6, POTION_LIFE = 8, SLOW_TIME = 6;

// ---- state ----
let cols = 30, rows = 20;
let mode = "classic";
let snake, dir, queue, apple, gold, potion, score, seconds, tickTimer, tps, slowLeft, alive, eaten;
let particles = [], shake = 0, flash = 0, pulse = 0;
let best = {};
try { best = JSON.parse(localStorage.getItem("firesnake-best")) || {}; } catch { best = {}; }

fitCanvas(canvas, (w, h) => { vw = w; vh = h; });

// ---- rules ----
function cellFree(x, y) {
  return !snake.some((s) => s.x === x && s.y === y)
    && !(apple && apple.x === x && apple.y === y)
    && !(gold && gold.x === x && gold.y === y)
    && !(potion && potion.x === x && potion.y === y);
}

function randomFreeCell() {
  for (let i = 0; i < 200; i++) {
    const x = Math.floor(Math.random() * cols), y = Math.floor(Math.random() * rows);
    if (cellFree(x, y)) return { x, y };
  }
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (cellFree(x, y)) return { x, y };
  return null; // the board is full: you win!
}

function baseSpeed() {
  const growth = mode === "speed" ? 0.45 : 0.15;
  const cap = mode === "speed" ? 24 : 15;
  return Math.min(cap, 9 + eaten * growth);
}

function reset(m) {
  mode = m;
  // Fit the grid to the screen shape: wide screens get 30x20, tall ones 20x30.
  [cols, rows] = vw >= vh ? [30, 20] : [20, 30];
  const sx = Math.floor(cols / 2), sy = Math.floor(rows / 2);
  snake = [{ x: sx, y: sy }, { x: sx - 1, y: sy }, { x: sx - 2, y: sy }];
  dir = "right"; queue = [];
  apple = null; gold = null; potion = null;
  apple = randomFreeCell();
  score = 0; seconds = 0; tickTimer = 0; eaten = 0; slowLeft = 0; alive = true;
  tps = baseSpeed();
  particles = []; shake = 0; flash = 0;
  $("banner").textContent = "";
  updateHud();
}

function turn(name) {
  if (!alive) return;
  const last = queue.length ? queue[queue.length - 1] : dir;
  const [lx, ly] = DIRS[last], [nx, ny] = DIRS[name];
  if (lx + nx === 0 && ly + ny === 0) return; // no 180-degree turns (and no pointless repeats)
  if (name === last) return;
  if (queue.length < 2) queue.push(name);
}

function burst(cx, cy, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 4;
    particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6 + Math.random() * 0.4, color });
  }
}

function tick() {
  if (queue.length) dir = queue.shift();
  const [dx, dy] = DIRS[dir];
  let nx = snake[0].x + dx, ny = snake[0].y + dy;
  if (mode === "wrap") {
    nx = (nx + cols) % cols; ny = (ny + rows) % rows;
  } else if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) {
    return die();
  }
  // The tail cell is about to move away, so stepping onto it is safe unless we just ate.
  const willEat = apple && apple.x === nx && apple.y === ny;
  const willGold = gold && gold.x === nx && gold.y === ny;
  const body = willEat || willGold ? snake : snake.slice(0, -1);
  if (body.some((s) => s.x === nx && s.y === ny)) return die();

  snake.unshift({ x: nx, y: ny });
  let grew = false;
  const cx = (nx + 0.5), cy = (ny + 0.5);
  if (willEat) {
    grew = true; eaten++; score += APPLE;
    burst(cx, cy, "#ff4d4d"); sfx.beep(520, 0.07, "square", 0.05, 200);
    apple = null;
    apple = randomFreeCell();
    if (!gold && Math.random() < 0.14) { const c = randomFreeCell(); if (c) gold = { ...c, life: GOLD_LIFE }; }
    if (!potion && slowLeft <= 0 && Math.random() < 0.09) { const c = randomFreeCell(); if (c) potion = { ...c, life: POTION_LIFE }; }
    if (!apple) return win();
  }
  if (willGold) {
    grew = true; eaten++; score += GOLD;
    burst(cx, cy, "#ffd23f", 26); sfx.beep(740, 0.12, "triangle", 0.06, 500);
    gold = null;
  }
  if (potion && potion.x === nx && potion.y === ny) {
    slowLeft = SLOW_TIME; potion = null;
    burst(cx, cy, "#4cc9f0", 20); sfx.beep(300, 0.25, "sine", 0.07, 400);
  }
  if (!grew) snake.pop();
  tps = baseSpeed();
  updateHud();
}

function die() {
  alive = false; shake = 0.5; flash = 1;
  sfx.beep(180, 0.35, "sawtooth", 0.08, -120);
  for (const s of snake) burst(s.x + 0.5, s.y + 0.5, "#ff8c1a", 3);
  loop.stop(); drawNow();
  const isBest = score > (best[mode] || 0);
  if (isBest) { best[mode] = score; try { localStorage.setItem("firesnake-best", JSON.stringify(best)); } catch { /* ok */ } }
  setTimeout(() => shell.end({
    score, seconds: Math.max(1, Math.round(seconds * 10) / 10),
    title: isBest && score > 0 ? "New best!" : "Game over",
    detail: `Score ${score} · length ${snake.length}`,
  }), 700);
}

function win() {
  alive = false; loop.stop();
  shell.end({ score, seconds: Math.max(1, seconds), title: "You filled the board!", detail: `Score ${score}. Wow.` });
}

function step(dt) {
  if (!alive) return;
  seconds += dt;
  pulse += dt;
  if (slowLeft > 0) slowLeft -= dt;
  for (const item of [gold, potion]) if (item) item.life -= dt;
  if (gold && gold.life <= 0) gold = null;
  if (potion && potion.life <= 0) potion = null;
  const speed = tps * (slowLeft > 0 ? 0.5 : 1);
  tickTimer += dt * speed;
  while (tickTimer >= 1 && alive) { tickTimer -= 1; tick(); }
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; p.life -= dt; }
  particles = particles.filter((p) => p.life > 0);
  shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt * 2);
  if (Math.floor(seconds * 4) !== Math.floor((seconds - dt) * 4)) updateStatus();
}

function updateHud() {
  $("score").textContent = score;
  $("length").textContent = snake.length;
  $("best").textContent = Math.max(score, best[mode] || 0);
}
function updateStatus() {
  $("status").textContent = slowLeft > 0 ? `SLOW-MO ${Math.ceil(slowLeft)}s` : "";
}

// ---- drawing ----
function layout() {
  const margin = 56;
  const cell = Math.max(6, Math.floor(Math.min((vw - 24) / cols, (vh - margin - 36) / rows))); // never <= 0 in tiny windows
  const w = cell * cols, h = cell * rows;
  return { cell, ox: Math.floor((vw - w) / 2), oy: Math.floor((vh - h) / 2 + 8), w, h };
}

function glowDot(x, y, r, color, blur) {
  ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
}

function draw() {
  const { cell, ox, oy, w, h } = layout();
  ctx.fillStyle = "#06070c"; ctx.fillRect(0, 0, vw, vh);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 18, (Math.random() - 0.5) * shake * 18);
  // board
  ctx.fillStyle = "#0b0e1a"; ctx.fillRect(ox, oy, w, h);
  ctx.strokeStyle = "rgba(255,255,255,0.04)"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= cols; x++) { ctx.moveTo(ox + x * cell + 0.5, oy); ctx.lineTo(ox + x * cell + 0.5, oy + h); }
  for (let y = 0; y <= rows; y++) { ctx.moveTo(ox, oy + y * cell + 0.5); ctx.lineTo(ox + w, oy + y * cell + 0.5); }
  ctx.stroke();
  ctx.strokeStyle = mode === "wrap" ? "rgba(76,201,240,0.6)" : "rgba(255,140,26,0.8)";
  ctx.lineWidth = 3; ctx.setLineDash(mode === "wrap" ? [8, 8] : []);
  ctx.strokeRect(ox - 1.5, oy - 1.5, w + 3, h + 3); ctx.setLineDash([]);

  const px = (x) => ox + x * cell, py = (y) => oy + y * cell;
  // apples
  if (apple) glowDot(px(apple.x + 0.5), py(apple.y + 0.5), cell * (0.36 + 0.04 * Math.sin(pulse * 6)), "#ff4d4d", 16);
  if (gold) {
    const fade = gold.life < 2 ? (Math.floor(gold.life * 6) % 2 ? 0.35 : 1) : 1;
    ctx.globalAlpha = fade;
    glowDot(px(gold.x + 0.5), py(gold.y + 0.5), cell * (0.4 + 0.06 * Math.sin(pulse * 9)), "#ffd23f", 22);
    ctx.globalAlpha = 1;
  }
  if (potion) {
    ctx.globalAlpha = potion.life < 2 ? (Math.floor(potion.life * 6) % 2 ? 0.35 : 1) : 1;
    glowDot(px(potion.x + 0.5), py(potion.y + 0.5), cell * 0.32, "#4cc9f0", 18);
    ctx.fillStyle = "#06070c"; ctx.fillRect(px(potion.x + 0.44), py(potion.y + 0.28), cell * 0.12, cell * 0.44);
    ctx.globalAlpha = 1;
  }
  // snake: head is bright yellow-orange, tail fades to deep red, with a glow
  const n = snake.length;
  for (let i = n - 1; i >= 0; i--) {
    const t = i / Math.max(1, n - 1);
    const hue = 40 - t * 38, light = 62 - t * 16;
    const col = slowLeft > 0 ? `hsl(${195 - t * 20} 90% ${light}%)` : `hsl(${hue} 100% ${light}%)`;
    ctx.shadowColor = col; ctx.shadowBlur = i === 0 ? 20 : 10; ctx.fillStyle = col;
    const pad = i === 0 ? 1 : 2 + t * 2;
    const r = Math.max(2, cell * 0.28);
    roundRect(px(snake[i].x) + pad, py(snake[i].y) + pad, cell - pad * 2, cell - pad * 2, r);
  }
  ctx.shadowBlur = 0;
  if (alive) { // eyes
    const hd = snake[0], [dx, dy] = DIRS[dir];
    ctx.fillStyle = "#06070c";
    for (const s of [-1, 1]) {
      const ex = px(hd.x + 0.5) + dx * cell * 0.18 + (dy !== 0 ? s * cell * 0.2 : 0);
      const ey = py(hd.y + 0.5) + dy * cell * 0.18 + (dx !== 0 ? s * cell * 0.2 : 0);
      ctx.beginPath(); ctx.arc(ex, ey, cell * 0.07, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life * 1.6, 0, 1);
    ctx.fillStyle = p.color; ctx.fillRect(px(p.x) - 2, py(p.y) - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (flash > 0) { ctx.fillStyle = `rgba(255,60,30,${flash * 0.35})`; ctx.fillRect(0, 0, vw, vh); }
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
}

function drawNow() { draw(); }

// ---- wiring ----
const loop = createLoop(step, draw);
const shell = createShell({
  order: "desc",
  onPlay(m) { reset(m); loop.start(); },
  onPause() { loop.stop(); },
  onResume() { loop.start(); },
  onMenu() { loop.stop(); },
});

addEventListener("keydown", (e) => {
  const name = KEYS[e.code];
  if (!name || shell.state !== "playing") return;
  e.preventDefault();
  turn(name);
});

// swipe to steer
let touch = null;
canvas.addEventListener("pointerdown", (e) => { touch = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener("pointermove", (e) => {
  if (!touch || shell.state !== "playing") return;
  const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  touch = { x: e.clientX, y: e.clientY };
});
addEventListener("pointerup", () => { touch = null; });
addEventListener("pointercancel", () => { touch = null; });

// Draw an idle board behind the menu.
reset("classic"); draw();

// Developer hook for testing the rules without a keyboard: /?dev
if (new URLSearchParams(location.search).has("dev")) {
  window.firesnake = { turn, tick, state: () => ({ snake, dir, apple, gold, potion, score, alive, cols, rows }), reset, setApple: (x, y) => { apple = { x, y }; } };
}
