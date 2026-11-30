// Fire Dodge: slip between the fireballs, grab the gold coins, last as long as you can.
import { $, createShell, createLoop, fitCanvas, sfx, clamp, bindTouch } from "./common.js";

const canvas = $("scene");
const ctx = canvas.getContext("2d");
let vw = innerWidth, vh = innerHeight;
fitCanvas(canvas, (w, h) => { vw = w; vh = h; });

const held = {};
const KEYS = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
};
const COIN_POINTS = 50;
let mode = "classic";
let me, balls, coins, bits, seconds, coinCount, spawnT, coinT, alive, target = null, flash = 0;
let best = {};
try { best = JSON.parse(localStorage.getItem("firedodge-best")) || {}; } catch { best = {}; }

const rnd = (a, b) => a + Math.random() * (b - a);
const score = () => Math.floor(seconds * 10) + coinCount * COIN_POINTS;
const unit = () => Math.min(vw, vh) / 700;

function reset(m) {
  mode = m;
  me = { x: vw / 2, y: vh * 0.75 };
  balls = []; coins = []; bits = [];
  seconds = 0; coinCount = 0; alive = true; flash = 0; target = null;
  spawnT = 0.5; coinT = 2;
  updateHud();
}

function spawnBall() {
  const k = unit();
  const hot = mode === "chaos" ? 1.35 : 1;
  const speed = (150 + Math.min(seconds, 90) * 3.2) * hot * k;
  const r = rnd(9, 16) * k;
  const side = Math.random();
  let x, y, vx, vy;
  if (side < 0.7) { x = rnd(0, vw); y = -r; vx = rnd(-0.35, 0.35) * speed; vy = speed * rnd(0.8, 1.2); }
  else if (side < 0.85) { x = -r; y = rnd(0, vh * 0.7); vx = speed * rnd(0.7, 1.1); vy = rnd(0.1, 0.5) * speed; }
  else { x = vw + r; y = rnd(0, vh * 0.7); vx = -speed * rnd(0.7, 1.1); vy = rnd(0.1, 0.5) * speed; }
  balls.push({ x, y, vx, vy, r });
}

function die() {
  alive = false; flash = 1;
  sfx.beep(150, 0.5, "sawtooth", 0.09, -100);
  for (let i = 0; i < 40; i++) {
    const a = rnd(0, 6.28), sp = rnd(50, 280);
    bits.push({ x: me.x, y: me.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(0.4, 0.9), c: i % 2 ? "#4cc9f0" : "#fff" });
  }
  const s = score();
  const isBest = s > (best[mode] || 0);
  if (isBest) { best[mode] = s; try { localStorage.setItem("firedodge-best", JSON.stringify(best)); } catch { /* ok */ } }
  setTimeout(() => { loop.stop(); shell.end({
    score: s, seconds: Math.max(1, Math.round(seconds * 10) / 10),
    title: isBest && s > 0 ? "New best!" : "Burned!",
    detail: `Score ${s} · survived ${seconds.toFixed(1)}s · ${coinCount} coin${coinCount === 1 ? "" : "s"}`,
  }); }, 700);
}

function step(dt) {
  for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  bits = bits.filter((p) => p.life > 0);
  flash = Math.max(0, flash - dt * 2);
  if (!alive) return;
  const k = unit();
  seconds += dt;
  // move: keys, or glide toward the finger/mouse
  const sp = 330 * k;
  let dx = (held.right ? 1 : 0) - (held.left ? 1 : 0), dy = (held.down ? 1 : 0) - (held.up ? 1 : 0);
  if (dx || dy) { const n = Math.hypot(dx, dy); me.x += (dx / n) * sp * dt; me.y += (dy / n) * sp * dt; target = null; }
  else if (target) {
    const ddx = target.x - me.x, ddy = target.y - me.y, d = Math.hypot(ddx, ddy);
    if (d > 4) { const m = Math.min(d, sp * 1.5 * dt); me.x += (ddx / d) * m; me.y += (ddy / d) * m; }
  }
  me.x = clamp(me.x, 14 * k, vw - 14 * k); me.y = clamp(me.y, 14 * k, vh - 14 * k);
  spawnT -= dt;
  if (spawnT <= 0) {
    spawnBall();
    const base = Math.max(0.16, 0.7 - seconds * 0.007) / (mode === "chaos" ? 1.5 : 1);
    spawnT = base;
  }
  coinT -= dt;
  if (coinT <= 0 && coins.length < 2) { coins.push({ x: rnd(40, vw - 40), y: rnd(vh * 0.2, vh - 40), life: 6 }); coinT = rnd(2.5, 4); }
  const hr = 8 * k; // your hitbox is a little smaller than you look: fair!
  for (const b of balls) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (Math.hypot(b.x - me.x, b.y - me.y) < b.r + hr) { die(); return; }
  }
  balls = balls.filter((b) => b.x > -60 && b.x < vw + 60 && b.y < vh + 60);
  for (const c of coins) {
    c.life -= dt;
    if (Math.hypot(c.x - me.x, c.y - me.y) < 22 * k) {
      c.life = 0; coinCount++; sfx.beep(900, 0.1, "triangle", 0.06, 500);
      for (let i = 0; i < 12; i++) bits.push({ x: c.x, y: c.y, vx: rnd(-120, 120), vy: rnd(-120, 120), life: 0.5, c: "#ffd23f" });
    }
  }
  coins = coins.filter((c) => c.life > 0);
  if (Math.floor(seconds * 10) !== Math.floor((seconds - dt) * 10)) updateHud();
}

function updateHud() {
  $("score").textContent = score();
  $("time").textContent = `${seconds.toFixed(1)}s`;
  $("best").textContent = Math.max(score(), best[mode] || 0);
}

function draw() {
  const k = unit();
  ctx.fillStyle = "#06070c"; ctx.fillRect(0, 0, vw, vh);
  const g = ctx.createRadialGradient(vw / 2, vh, 10, vw / 2, vh, vh);
  g.addColorStop(0, "rgba(255,80,20,0.18)"); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
  for (const c of coins) {
    ctx.globalAlpha = c.life < 2 && Math.floor(c.life * 6) % 2 ? 0.35 : 1;
    ctx.shadowColor = "#ffd23f"; ctx.shadowBlur = 20; ctx.fillStyle = "#ffd23f";
    ctx.beginPath(); ctx.arc(c.x, c.y, 11 * k, 0, 6.28); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = "#b8860b"; ctx.font = `bold ${Math.round(13 * k)}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("$", c.x, c.y + 1); ctx.globalAlpha = 1;
  }
  for (const b of balls) {
    ctx.shadowColor = "#ff4d1a"; ctx.shadowBlur = 22;
    const gr = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r);
    gr.addColorStop(0, "#fff3b0"); gr.addColorStop(0.5, "#ff8c1a"); gr.addColorStop(1, "#d92b0b");
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.28); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255,120,30,0.35)"; ctx.lineWidth = b.r * 0.8; // little flame trail
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.06, b.y - b.vy * 0.06); ctx.stroke();
  }
  if (alive) {
    ctx.shadowColor = "#4cc9f0"; ctx.shadowBlur = 20; ctx.fillStyle = "#4cc9f0";
    ctx.beginPath(); ctx.arc(me.x, me.y, 12 * k, 0, 6.28); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = "#06070c";
    ctx.beginPath(); ctx.arc(me.x - 4 * k, me.y - 2 * k, 2 * k, 0, 6.28); ctx.arc(me.x + 4 * k, me.y - 2 * k, 2 * k, 0, 6.28); ctx.fill();
  }
  for (const p of bits) { ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 4, 4); }
  ctx.globalAlpha = 1;
  if (flash > 0) { ctx.fillStyle = `rgba(255,60,30,${flash * 0.35})`; ctx.fillRect(0, 0, vw, vh); }
}

const loop = createLoop(step, draw);
const shell = createShell({
  order: "desc",
  onPlay(m) { for (const key in held) held[key] = false; reset(m); loop.start(); },
  onPause() { loop.stop(); },
  onResume() { loop.start(); },
  onMenu() { loop.stop(); },
});

addEventListener("keydown", (e) => {
  const key = KEYS[e.code];
  if (!key || shell.state !== "playing") return;
  e.preventDefault(); held[key] = true;
});
addEventListener("keyup", (e) => { const key = KEYS[e.code]; if (key) held[key] = false; });
const aim = (e) => { if (shell.state === "playing" && (e.buttons || e.pointerType === "touch")) target = { x: e.clientX, y: e.clientY }; };
canvas.addEventListener("pointerdown", aim);
canvas.addEventListener("pointermove", aim);
bindTouch(held);

reset("classic"); draw();

if (new URLSearchParams(location.search).has("dev")) {
  window.firedodge = {
    held, step, spawnBall, die, score,
    state: () => ({ me, balls, coins, seconds, coinCount, alive }),
  };
}
