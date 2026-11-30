// Fire Asteroids: spin, thrust, shoot. Space wraps round the edges.
import { $, createShell, createLoop, fitCanvas, sfx, clamp, bindTouch } from "./common.js";

const canvas = $("scene");
const ctx = canvas.getContext("2d");
let vw = innerWidth, vh = innerHeight;
fitCanvas(canvas, (w, h) => { vw = w; vh = h; });

const TAU = Math.PI * 2;
const SIZES = { 3: { r: 46, pts: 20 }, 2: { r: 26, pts: 50 }, 1: { r: 14, pts: 100 } };
const held = {};
const KEYS = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up", Space: "fire",
};
let mode = "classic";
let ship, rocks, bullets, bits, score, lives, wave, seconds, alive, fireCd, waveDelay, flash = 0;
let best = {};
try { best = JSON.parse(localStorage.getItem("fireasteroids-best")) || {}; } catch { best = {}; }

const rnd = (a, b) => a + Math.random() * (b - a);

function makeRock(size, x, y) {
  const n = 10, shape = [];
  for (let i = 0; i < n; i++) shape.push(rnd(0.72, 1.12));
  const a = rnd(0, TAU), sp = rnd(30, 70) * (4 - size) * 0.55 + 25 + wave * 4;
  return { size, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: rnd(0, TAU), spin: rnd(-1, 1), shape };
}

function spawnWave() {
  wave++;
  const count = Math.min(10, 3 + wave);
  for (let i = 0; i < count; i++) {
    // start on an edge, away from the ship
    let x, y;
    do { x = rnd(0, vw); y = rnd(0, vh); } while (Math.hypot(x - ship.x, y - ship.y) < 220);
    rocks.push(makeRock(3, x, y));
  }
  $("banner").textContent = `Wave ${wave}`;
  setTimeout(() => { if ($("banner").textContent === `Wave ${wave}`) $("banner").textContent = ""; }, 1400);
}

function newShip() {
  ship = { x: vw / 2, y: vh / 2, vx: 0, vy: 0, a: -Math.PI / 2, safe: 2.5, thrust: false };
}

function reset(m) {
  mode = m;
  rocks = []; bullets = []; bits = [];
  score = 0; lives = m === "hard" ? 1 : 3; wave = 0; seconds = 0; alive = true; fireCd = 0; waveDelay = 0; flash = 0;
  newShip(); spawnWave(); updateHud();
}

function boom(x, y, n, color) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), sp = rnd(40, 240);
    bits.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(0.4, 0.9), c: color });
  }
}

function shoot() {
  if (!alive) return;
  if (fireCd > 0 || bullets.length >= 5) return;
  fireCd = 0.2;
  bullets.push({ x: ship.x + Math.cos(ship.a) * 20, y: ship.y + Math.sin(ship.a) * 20, vx: ship.vx + Math.cos(ship.a) * 560, vy: ship.vy + Math.sin(ship.a) * 560, life: 1.1 });
  sfx.beep(900, 0.09, "square", 0.04, -600);
}

function hitRock(rock) {
  const s = SIZES[rock.size];
  score += s.pts;
  boom(rock.x, rock.y, 8 + rock.size * 4, "#ff8c1a");
  sfx.beep(160 + (3 - rock.size) * 80, 0.18, "sawtooth", 0.06, -80);
  rocks.splice(rocks.indexOf(rock), 1);
  if (rock.size > 1) for (let i = 0; i < 2; i++) rocks.push(makeRock(rock.size - 1, rock.x, rock.y));
  updateHud();
}

function shipDies() {
  boom(ship.x, ship.y, 40, "#ffd23f"); flash = 1;
  sfx.beep(130, 0.5, "sawtooth", 0.09, -90);
  lives--; updateHud();
  if (lives <= 0) {
    alive = false;
    const isBest = score > (best[mode] || 0);
    if (isBest) { best[mode] = score; try { localStorage.setItem("fireasteroids-best", JSON.stringify(best)); } catch { /* ok */ } }
    setTimeout(() => { loop.stop(); shell.end({
      score, seconds: Math.max(1, Math.round(seconds * 10) / 10),
      title: isBest && score > 0 ? "New best!" : "Game over", detail: `Score ${score} · reached wave ${wave}`,
    }); }, 900);
  } else newShip();
}

const wrap = (o) => { o.x = (o.x + vw) % vw; o.y = (o.y + vh) % vh; };

function step(dt) {
  for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  bits = bits.filter((p) => p.life > 0);
  flash = Math.max(0, flash - dt * 2);
  for (const r of rocks) { r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.spin * dt; wrap(r); }
  if (!alive) return;
  seconds += dt; fireCd -= dt;
  if (held.left) ship.a -= 4.2 * dt;
  if (held.right) ship.a += 4.2 * dt;
  ship.thrust = !!held.up;
  if (ship.thrust) { ship.vx += Math.cos(ship.a) * 340 * dt; ship.vy += Math.sin(ship.a) * 340 * dt; if (Math.random() < 0.6) bits.push({ x: ship.x - Math.cos(ship.a) * 14, y: ship.y - Math.sin(ship.a) * 14, vx: -Math.cos(ship.a) * 120 + rnd(-30, 30), vy: -Math.sin(ship.a) * 120 + rnd(-30, 30), life: 0.3, c: "#ff4d1a" }); }
  const drag = Math.pow(0.55, dt);
  ship.vx *= drag; ship.vy *= drag;
  const sp = Math.hypot(ship.vx, ship.vy);
  if (sp > 420) { ship.vx *= 420 / sp; ship.vy *= 420 / sp; }
  ship.x += ship.vx * dt; ship.y += ship.vy * dt; wrap(ship);
  ship.safe -= dt;
  if (held.fire) shoot();
  for (const b of bullets) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; wrap(b); }
  bullets = bullets.filter((b) => b.life > 0);
  for (const b of [...bullets]) {
    for (const r of rocks) {
      if (Math.hypot(b.x - r.x, b.y - r.y) < SIZES[r.size].r) { b.life = 0; hitRock(r); break; }
    }
  }
  bullets = bullets.filter((b) => b.life > 0);
  if (ship.safe <= 0) {
    for (const r of rocks) if (Math.hypot(ship.x - r.x, ship.y - r.y) < SIZES[r.size].r * 0.85 + 9) { shipDies(); break; }
  }
  if (alive && rocks.length === 0) {
    waveDelay += dt;
    if (waveDelay > 1.2) { waveDelay = 0; score += 100 * wave; spawnWave(); updateHud(); }
  }
}

function updateHud() {
  $("score").textContent = score;
  $("lives").textContent = Math.max(0, lives);
  $("wave").textContent = wave;
}

function draw() {
  ctx.fillStyle = "#06070c"; ctx.fillRect(0, 0, vw, vh);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  for (let i = 0; i < 60; i++) ctx.fillRect((i * 331) % vw, (i * 173) % vh, 2, 2);
  ctx.lineWidth = 2.5; ctx.lineJoin = "round";
  ctx.shadowColor = "#ff8c1a"; ctx.shadowBlur = 12; ctx.strokeStyle = "#ffae42";
  for (const r of rocks) {
    const R = SIZES[r.size].r;
    ctx.beginPath();
    r.shape.forEach((m, i) => {
      const a = r.rot + (i / r.shape.length) * TAU;
      const px = r.x + Math.cos(a) * R * m, py = r.y + Math.sin(a) * R * m;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    });
    ctx.closePath(); ctx.stroke();
  }
  ctx.shadowColor = "#ffd23f"; ctx.fillStyle = "#ffd23f";
  for (const b of bullets) { ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, TAU); ctx.fill(); }
  if (alive) {
    const blink = ship.safe > 0 && Math.floor(ship.safe * 10) % 2 === 0;
    if (!blink) {
      ctx.save(); ctx.translate(ship.x, ship.y); ctx.rotate(ship.a);
      ctx.strokeStyle = "#4cc9f0"; ctx.shadowColor = "#4cc9f0";
      ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-13, -11); ctx.lineTo(-7, 0); ctx.lineTo(-13, 11); ctx.closePath(); ctx.stroke();
      if (ship.thrust) {
        ctx.strokeStyle = "#ff4d1a"; ctx.shadowColor = "#ff4d1a";
        ctx.beginPath(); ctx.moveTo(-9, -5); ctx.lineTo(-20 - Math.random() * 8, 0); ctx.lineTo(-9, 5); ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.shadowBlur = 0;
  for (const p of bits) { ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 3, 3); }
  ctx.globalAlpha = 1;
  if (flash > 0) { ctx.fillStyle = `rgba(255,60,30,${flash * 0.3})`; ctx.fillRect(0, 0, vw, vh); }
}

const loop = createLoop(step, draw);
const shell = createShell({
  order: "desc",
  onPlay(m) { for (const k in held) held[k] = false; reset(m); loop.start(); },
  onPause() { loop.stop(); },
  onResume() { loop.start(); },
  onMenu() { loop.stop(); },
});

addEventListener("keydown", (e) => {
  const k = KEYS[e.code];
  if (!k || shell.state !== "playing") return;
  e.preventDefault(); held[k] = true;
});
addEventListener("keyup", (e) => { const k = KEYS[e.code]; if (k) held[k] = false; });
bindTouch(held);

reset("classic"); draw();

if (new URLSearchParams(location.search).has("dev")) {
  window.fireasteroids = {
    held, step, shoot, hitRock,
    state: () => ({ ship, rocks, bullets, score, lives, wave, alive }),
    clearShip() { ship.safe = 0; },
  };
}
