// Fire Breakout: rules + drawing. Shared menus, sound and the loop come from common.js.
import { $, createShell, createLoop, fitCanvas, sfx, clamp, bindTouch } from "./common.js";

const canvas = $("scene");
const ctx = canvas.getContext("2d");
let vw = innerWidth, vh = innerHeight;
fitCanvas(canvas, (w, h) => { vw = w; vh = h; });

// The world is always 800 x 600; we scale it to fit the window.
const W = 800, H = 600;
const PADDLE_Y = 556, PADDLE_H = 14, BASE_PADDLE_W = 112;
const BALL_R = 7;
const COLS = 12, BRICK_W = 56, BRICK_H = 20, GAP = 4, TOP = 76;
const LEFT = (W - (COLS * (BRICK_W + GAP) - GAP)) / 2;
const ROW_COLORS = ["#ff4d6d", "#ff8c1a", "#ffd23f", "#6be675", "#4cc9f0", "#9d7bff", "#ff7bd5"];
const POINTS = [70, 60, 50, 40, 30, 20, 10]; // top rows are worth more

// Wall layouts: return hit points (0 = no brick) for row r, column c.
const WALLS = [
  (r) => (r < 6 ? 1 : 0),
  (r, c) => (r < 7 && (r + c) % 2 === 0 ? 1 + (r === 0 ? 1 : 0) : 0),
  (r, c) => { const d = Math.abs(c - 5.5); return r < 7 && d < 6 - r * 0.8 ? 1 + (r < 2 ? 1 : 0) : 0; },
  (r, c) => (r < 7 && c % 3 !== 2 ? 1 + (r % 3 === 0 ? 1 : 0) : 0),
  (r, c) => (r < 7 ? (r === 0 || c === 0 || c === COLS - 1 ? 3 : 1 + (r % 2)) : 0),
];

const POWERS = {
  W: { color: "#4cc9f0", label: "W", seconds: 14 },
  M: { color: "#ff7bd5", label: "M", seconds: 0 },
  S: { color: "#6be675", label: "S", seconds: 10 },
  F: { color: "#ff8c1a", label: "F", seconds: 8 },
  L: { color: "#ffd23f", label: "+", seconds: 0 },
};

// ---- state ----
let mode = "classic";
let paddleX, paddleTarget, balls, bricks, drops, particles, trail;
let score, lives, level, seconds, alive, serving, timers, shake, bannerTime, pulse;
const held = {};
let scale = 1, ox = 0, oy = 0;

// ---- rules ----
function ballSpeed() {
  const base = mode === "hard" ? 430 : 350;
  const slow = timers.S > 0 ? 0.7 : 1;
  return Math.min(720, base + (level - 1) * 24) * slow;
}

function paddleW() { return timers.W > 0 ? BASE_PADDLE_W * 1.6 : BASE_PADDLE_W; }

function buildWall(n) {
  const layout = WALLS[(n - 1) % WALLS.length];
  const extra = Math.floor((n - 1) / WALLS.length); // later laps: tougher bricks
  const out = [];
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < COLS; c++) {
      const hp = layout(r, c);
      if (hp > 0) {
        out.push({
          x: LEFT + c * (BRICK_W + GAP), y: TOP + r * (BRICK_H + GAP), r, hp: Math.min(4, hp + extra), max: Math.min(4, hp + extra),
        });
      }
    }
  }
  return out;
}

function newBall(stuck) {
  return { x: paddleX, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: 0, stuck };
}

function startLevel(n) {
  level = n; bricks = buildWall(n); drops = []; balls = [newBall(true)]; serving = true;
  timers = { W: 0, S: 0, F: 0 };
  paddleX = W / 2; paddleTarget = paddleX; trail = [];
  bannerTime = 1.6; $("banner").textContent = `WALL ${n}`;
  updateHud();
}

function reset(m) {
  mode = m; score = 0; lives = m === "hard" ? 2 : 3; seconds = 0; alive = true; level = 1;
  particles = []; shake = 0; pulse = 0;
  startLevel(1);
}

function launch() {
  if (!alive || !serving) return;
  serving = false;
  for (const b of balls) if (b.stuck) {
    const a = (-90 + (Math.random() * 30 - 15)) * Math.PI / 180, sp = ballSpeed();
    b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; b.stuck = false;
  }
  sfx.beep(330, 0.08, "triangle", 0.05, 300);
}

function burst(x, y, color, n = 8) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 200;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.4 + Math.random() * 0.4, color });
  }
}

function applyPower(key) {
  score += 25;
  sfx.beep(660, 0.14, "triangle", 0.06, 400);
  if (key === "L") { lives = Math.min(9, lives + 1); }
  else if (key === "M") {
    const src = balls.find((b) => !b.stuck) || balls[0];
    const sp = Math.hypot(src.vx, src.vy) || ballSpeed();
    const base = Math.atan2(src.vy || -1, src.vx || 0);
    for (const d of [-0.5, 0.5]) {
      if (balls.length >= 8) break;
      balls.push({ x: src.x, y: src.y, vx: Math.cos(base + d) * sp, vy: Math.sin(base + d) * sp, stuck: false });
    }
  } else {
    timers[key] = POWERS[key].seconds;
    if (key === "S") for (const b of balls) { b.vx *= 0.7; b.vy *= 0.7; }
  }
  updateHud();
}

function hitBrick(b, ball) {
  const fire = timers.F > 0;
  b.hp = fire ? 0 : b.hp - 1;
  const color = ROW_COLORS[b.r % ROW_COLORS.length];
  if (b.hp <= 0) {
    score += POINTS[b.r % POINTS.length] * (fire ? 1 : 1);
    burst(b.x + BRICK_W / 2, b.y + BRICK_H / 2, color, 10);
    sfx.beep(300 + (6 - b.r) * 70, 0.06, "square", 0.04);
    if (Math.random() < 0.17) {
      const keys = Object.keys(POWERS);
      const key = keys[Math.floor(Math.random() * keys.length)];
      drops.push({ x: b.x + BRICK_W / 2, y: b.y + BRICK_H / 2, key });
    }
  } else {
    sfx.beep(200, 0.05, "square", 0.04);
    burst(ball.x, ball.y, "#fff", 3);
  }
}

function moveBall(ball, dt) {
  const dist = Math.hypot(ball.vx, ball.vy) * dt;
  const n = Math.max(1, Math.ceil(dist / 4));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    ball.x += ball.vx * h; ball.y += ball.vy * h;
    // walls and ceiling
    if (ball.x < BALL_R) { ball.x = BALL_R; ball.vx = Math.abs(ball.vx); sfx.beep(180, 0.03, "square", 0.03); }
    if (ball.x > W - BALL_R) { ball.x = W - BALL_R; ball.vx = -Math.abs(ball.vx); sfx.beep(180, 0.03, "square", 0.03); }
    if (ball.y < BALL_R + 38) { ball.y = BALL_R + 38; ball.vy = Math.abs(ball.vy); sfx.beep(220, 0.03, "square", 0.03); }
    // paddle
    const pw = paddleW();
    if (ball.vy > 0 && ball.y + BALL_R >= PADDLE_Y && ball.y - BALL_R <= PADDLE_Y + PADDLE_H
      && ball.x >= paddleX - pw / 2 - BALL_R && ball.x <= paddleX + pw / 2 + BALL_R) {
      const rel = clamp((ball.x - paddleX) / (pw / 2 + BALL_R), -1, 1);
      const sp = Math.max(Math.hypot(ball.vx, ball.vy), ballSpeed());
      const a = rel * 62 * Math.PI / 180;
      ball.vx = Math.sin(a) * sp; ball.vy = -Math.cos(a) * sp;
      ball.y = PADDLE_Y - BALL_R;
      sfx.beep(260, 0.05, "triangle", 0.05, 120);
    }
    // bricks
    for (const b of bricks) {
      if (b.hp <= 0) continue;
      const cx = clamp(ball.x, b.x, b.x + BRICK_W), cy = clamp(ball.y, b.y, b.y + BRICK_H);
      const dx = ball.x - cx, dy = ball.y - cy;
      if (dx * dx + dy * dy > BALL_R * BALL_R) continue;
      hitBrick(b, ball);
      if (timers.F <= 0) {
        // bounce off the side we hit (the smaller overlap)
        const ovl = Math.min(ball.x + BALL_R - b.x, b.x + BRICK_W - (ball.x - BALL_R));
        const ovt = Math.min(ball.y + BALL_R - b.y, b.y + BRICK_H - (ball.y - BALL_R));
        if (ovl < ovt) ball.vx = (ball.x < b.x + BRICK_W / 2 ? -1 : 1) * Math.abs(ball.vx);
        else ball.vy = (ball.y < b.y + BRICK_H / 2 ? -1 : 1) * Math.abs(ball.vy);
        break; // one brick per sub-step keeps bounces predictable
      }
    }
  }
}

function step(dt) {
  if (!alive) return;
  seconds += dt; pulse += dt;
  for (const k of Object.keys(timers)) if (timers[k] > 0) timers[k] = Math.max(0, timers[k] - dt);
  if (bannerTime > 0) { bannerTime -= dt; if (bannerTime <= 0) $("banner").textContent = ""; }

  // paddle
  const dir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  if (dir) paddleTarget = paddleX + dir * 40;
  const pw = paddleW();
  paddleTarget = clamp(paddleTarget, pw / 2, W - pw / 2);
  const speed = dir ? 720 : 1800; // keys move smoothly; the mouse follows quickly
  const diff = paddleTarget - paddleX;
  paddleX += Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);
  paddleX = clamp(paddleX, pw / 2, W - pw / 2);
  if (held.launch) launch();

  for (const ball of balls) {
    if (ball.stuck) { ball.x = paddleX; ball.y = PADDLE_Y - BALL_R - 1; continue; }
    moveBall(ball, dt);
  }
  trail.push(...balls.filter((b) => !b.stuck).map((b) => ({ x: b.x, y: b.y, life: 0.25, fire: timers.F > 0 })));
  for (const t of trail) t.life -= dt;
  trail = trail.filter((t) => t.life > 0);

  // lost balls
  const before = balls.length;
  balls = balls.filter((b) => b.y - BALL_R <= H + 10);
  if (balls.length === 0 && before > 0) return loseLife();

  // power-ups
  for (const d of drops) {
    d.y += 150 * dt;
    if (d.y + 10 >= PADDLE_Y && d.y - 10 <= PADDLE_Y + PADDLE_H && Math.abs(d.x - paddleX) <= pw / 2 + 12) { d.caught = true; applyPower(d.key); }
  }
  drops = drops.filter((d) => !d.caught && d.y < H + 20);

  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt; }
  particles = particles.filter((p) => p.life > 0);
  shake = Math.max(0, shake - dt);

  if (bricks.every((b) => b.hp <= 0)) {
    score += 100 * level;
    sfx.beep(520, 0.3, "triangle", 0.07, 500);
    startLevel(level + 1);
    return;
  }
  updateHud();
}

function loseLife() {
  lives--; shake = 0.35; sfx.beep(160, 0.4, "sawtooth", 0.07, -100);
  timers = { W: 0, S: 0, F: 0 }; drops = [];
  if (lives <= 0) return gameOver(); // "lives" counts the ball in play too
  balls = [newBall(true)]; serving = true;
  updateHud();
}

function gameOver() {
  alive = false; loop.stop(); draw();
  shell.end({
    score, seconds: Math.max(1, Math.round(seconds * 10) / 10), title: "Game over",
    detail: `Score ${score.toLocaleString("en-US")} · reached wall ${level}`,
  });
}

function updateHud() {
  $("score").textContent = score.toLocaleString("en-US");
  $("lives").textContent = Math.max(0, lives);
  $("level").textContent = level;
  const active = Object.entries(timers).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${Math.ceil(v)}s`);
  $("status").textContent = active.join("  ");
}

// ---- drawing ----
function draw() {
  scale = Math.min(vw / W, vh / H);
  ox = (vw - W * scale) / 2; oy = (vh - H * scale) / 2;
  ctx.fillStyle = "#06070c"; ctx.fillRect(0, 0, vw, vh);
  ctx.save();
  ctx.translate(ox, oy); ctx.scale(scale, scale);
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 20, (Math.random() - 0.5) * shake * 20);
  // arena
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0d1124"); g.addColorStop(1, "#080a14");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(76,201,240,0.55)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(1.5, H); ctx.lineTo(1.5, 38); ctx.lineTo(W - 1.5, 38); ctx.lineTo(W - 1.5, H); ctx.stroke();

  // bricks
  for (const b of bricks) {
    if (b.hp <= 0) continue;
    const color = ROW_COLORS[b.r % ROW_COLORS.length];
    ctx.shadowColor = color; ctx.shadowBlur = 8;
    ctx.fillStyle = color; ctx.globalAlpha = 0.45 + 0.55 * (b.hp / b.max);
    ctx.beginPath(); ctx.roundRect(b.x, b.y, BRICK_W, BRICK_H, 4); ctx.fill();
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    if (b.max > 1) { // armoured: bright frame, one pip per remaining hit
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = "#06070c";
      for (let i = 0; i < b.hp; i++) ctx.fillRect(b.x + BRICK_W / 2 - b.hp * 5 + i * 10 + 1, b.y + BRICK_H / 2 - 2, 6, 4);
    }
  }
  // power-up capsules
  for (const d of drops) {
    const p = POWERS[d.key];
    ctx.shadowColor = p.color; ctx.shadowBlur = 14; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.roundRect(d.x - 14, d.y - 10, 28, 20, 10); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = "#06070c"; ctx.font = "bold 14px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(p.label, d.x, d.y + 1);
  }
  // paddle
  const pw = paddleW();
  ctx.shadowColor = timers.W > 0 ? "#4cc9f0" : "#eef1ff"; ctx.shadowBlur = 14;
  const pg = ctx.createLinearGradient(0, PADDLE_Y, 0, PADDLE_Y + PADDLE_H);
  pg.addColorStop(0, "#ffffff"); pg.addColorStop(1, timers.W > 0 ? "#4cc9f0" : "#8c96c8");
  ctx.fillStyle = pg; ctx.beginPath(); ctx.roundRect(paddleX - pw / 2, PADDLE_Y, pw, PADDLE_H, 7); ctx.fill();
  ctx.shadowBlur = 0;
  // ball trails and balls
  for (const t of trail) {
    ctx.globalAlpha = t.life * 2.2; ctx.fillStyle = t.fire ? "#ff8c1a" : "#9fe6ff";
    ctx.beginPath(); ctx.arc(t.x, t.y, BALL_R * (0.4 + t.life * 2), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const b of balls) {
    const fire = timers.F > 0;
    ctx.shadowColor = fire ? "#ff8c1a" : "#ffffff"; ctx.shadowBlur = fire ? 24 : 12;
    ctx.fillStyle = fire ? "#ffb347" : "#ffffff";
    ctx.beginPath(); ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2); ctx.fill();
  }
  ctx.shadowBlur = 0;
  if (serving && alive) {
    ctx.fillStyle = "rgba(238,241,255,0.8)"; ctx.font = "16px system-ui"; ctx.textAlign = "center";
    ctx.fillText("Click, tap or press Space to launch", W / 2, PADDLE_Y - 60 + Math.sin(pulse * 4) * 3);
  }
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.color; ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ---- wiring ----
const loop = createLoop(step, draw);
const shell = createShell({
  order: "desc",
  onPlay(m) { reset(m); loop.start(); },
  onPause() { loop.stop(); },
  onResume() { loop.start(); },
  onMenu() { loop.stop(); reset("classic"); draw(); },
});

function toWorldX(clientX) { return (clientX - ox) / scale; }
canvas.addEventListener("pointermove", (e) => {
  if (shell.state === "playing") paddleTarget = toWorldX(e.clientX);
});
canvas.addEventListener("pointerdown", (e) => {
  if (shell.state !== "playing") return;
  paddleTarget = toWorldX(e.clientX);
  launch();
});
addEventListener("keydown", (e) => {
  if (shell.state !== "playing") return;
  if (e.code === "ArrowLeft" || e.code === "KeyA") { held.left = true; e.preventDefault(); }
  else if (e.code === "ArrowRight" || e.code === "KeyD") { held.right = true; e.preventDefault(); }
  else if (e.code === "Space") { launch(); e.preventDefault(); }
});
addEventListener("keyup", (e) => {
  if (e.code === "ArrowLeft" || e.code === "KeyA") held.left = false;
  else if (e.code === "ArrowRight" || e.code === "KeyD") held.right = false;
});
bindTouch(held, (key) => { if (key === "launch") launch(); });

reset("classic"); draw();

// Developer hook for testing the rules without a mouse: /?dev
if (new URLSearchParams(location.search).has("dev")) {
  window.firebreakout = {
    step, launch, reset,
    state: () => ({ balls, bricks, drops, score, lives, level, timers, alive }),
    give: applyPower,
    clearWall() { for (const b of bricks) b.hp = 0; },
  };
}
