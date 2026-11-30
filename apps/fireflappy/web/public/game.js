// Fire Flappy: flap through the gaps. Shared menus, sound and the loop come from common.js.
import { $, createShell, createLoop, fitCanvas, sfx, clamp } from "./common.js";

const canvas = $("scene");
const ctx = canvas.getContext("2d");
let vw = innerWidth, vh = innerHeight;
fitCanvas(canvas, (w, h) => { vw = w; vh = h; });

const SETTINGS = {
  classic: { gap: 200, speed: 230, every: 1.5 },
  hard: { gap: 150, speed: 280, every: 1.25 },
};
let mode = "classic";
let bird, pipes, score, seconds, alive, ready, spawnT, particles = [], flash = 0, t = 0;
let best = {};
try { best = JSON.parse(localStorage.getItem("fireflappy-best")) || {}; } catch { best = {}; }

const u = () => vh / 720; // one "unit" scales everything to the screen height
const groundY = () => vh - 40 * u();
const birdX = () => Math.max(80, vw * 0.28);

function reset(m) {
  mode = m;
  bird = { y: vh * 0.45, vy: 0, rot: 0 };
  pipes = []; particles = [];
  score = 0; seconds = 0; alive = true; ready = true; spawnT = 0.6; flash = 0;
  $("banner").textContent = "Tap, click or press Space to flap";
  updateHud();
}

function flap() {
  if (!alive) return;
  if (ready) { ready = false; $("banner").textContent = ""; }
  bird.vy = -520 * u();
  sfx.beep(520, 0.07, "triangle", 0.05, 260);
  for (let i = 0; i < 5; i++) particles.push({ x: birdX() - 10, y: bird.y + 8, vx: -60 - Math.random() * 80, vy: 40 + Math.random() * 80, life: 0.4, c: "#ff8c1a" });
}

function spawnPipe() {
  const s = SETTINGS[mode];
  const margin = 70 * u() + (s.gap * u()) / 2;
  const lo = margin / vh, hi = (groundY() - margin) / vh;
  pipes.push({ x: vw + 40, f: lo + Math.random() * (hi - lo), passed: false });
}

function die() {
  alive = false; flash = 1;
  sfx.beep(170, 0.4, "sawtooth", 0.08, -110);
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * 6.28, sp = 60 + Math.random() * 260;
    particles.push({ x: birdX(), y: bird.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.8, c: i % 2 ? "#ffd23f" : "#ff4d4d" });
  }
  const isBest = score > (best[mode] || 0);
  if (isBest) { best[mode] = score; try { localStorage.setItem("fireflappy-best", JSON.stringify(best)); } catch { /* ok */ } }
  setTimeout(() => { loop.stop(); shell.end({
    score, seconds: Math.max(1, Math.round(seconds * 10) / 10),
    title: isBest && score > 0 ? "New best!" : "Game over",
    detail: `You flew through ${score} gap${score === 1 ? "" : "s"}`,
  }); }, 600);
}

function step(dt) {
  t += dt;
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  particles = particles.filter((p) => p.life > 0);
  flash = Math.max(0, flash - dt * 2);
  if (!alive) { bird.vy += 1800 * u() * dt; bird.y = Math.min(bird.y + bird.vy * dt, groundY() - 14 * u()); return; }
  seconds += dt;
  if (ready) { bird.y = vh * 0.45 + Math.sin(t * 5) * 8 * u(); bird.rot = 0; return; }
  const s = SETTINGS[mode];
  bird.vy += 1700 * u() * dt;
  bird.y += bird.vy * dt;
  bird.rot = clamp(bird.vy / (700 * u()), -0.5, 1.2);
  spawnT -= dt;
  if (spawnT <= 0) { spawnPipe(); spawnT = s.every; }
  const pw = 72 * u(), gap = s.gap * u(), r = 14 * u(), bx = birdX();
  for (const p of pipes) {
    p.x -= s.speed * u() * dt;
    const top = p.f * vh - gap / 2, bot = p.f * vh + gap / 2;
    if (bx + r > p.x && bx - r < p.x + pw && (bird.y - r < top || bird.y + r > bot)) return die();
    if (!p.passed && p.x + pw < bx - r) {
      p.passed = true; score++; sfx.beep(880, 0.08, "square", 0.05, 300); updateHud();
    }
  }
  pipes = pipes.filter((p) => p.x > -120);
  if (bird.y + r > groundY() || bird.y - r < 0) die();
}

function updateHud() {
  $("score").textContent = score;
  $("best").textContent = Math.max(score, best[mode] || 0);
}

function draw() {
  const k = u();
  const g = ctx.createLinearGradient(0, 0, 0, vh);
  g.addColorStop(0, "#0b0e24"); g.addColorStop(0.7, "#2a1233"); g.addColorStop(1, "#5a1a22");
  ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (let i = 0; i < 40; i++) { // a few fixed stars
    const x = (i * 197) % vw, y = ((i * 89) % Math.max(1, groundY() * 0.7));
    ctx.fillRect(x, y, 2, 2);
  }
  const s = SETTINGS[mode], pw = 72 * k, gap = s.gap * k;
  for (const p of pipes) {
    const top = p.f * vh - gap / 2, bot = p.f * vh + gap / 2;
    ctx.shadowColor = "#ff8c1a"; ctx.shadowBlur = 14;
    ctx.fillStyle = "#c2410c";
    ctx.fillRect(p.x, 0, pw, top); ctx.fillRect(p.x, bot, pw, groundY() - bot);
    ctx.fillStyle = "#ff8c1a";
    ctx.fillRect(p.x - 5, top - 22 * k, pw + 10, 22 * k); ctx.fillRect(p.x - 5, bot, pw + 10, 22 * k);
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = "#1c0b10"; ctx.fillRect(0, groundY(), vw, vh - groundY());
  ctx.fillStyle = "#ff4d1a"; ctx.fillRect(0, groundY(), vw, 4);
  // the fire bird
  ctx.save();
  ctx.translate(birdX(), bird.y); ctx.rotate(bird.rot);
  ctx.shadowColor = "#ffb020"; ctx.shadowBlur = 24;
  ctx.fillStyle = "#ffb020"; ctx.beginPath(); ctx.arc(0, 0, 15 * k, 0, 6.28); ctx.fill();
  ctx.fillStyle = "#ff4d1a"; ctx.beginPath(); ctx.ellipse(-4 * k, 4 * k + Math.sin(t * 30) * 2, 9 * k, 6 * k, 0, 0, 6.28); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(6 * k, -5 * k, 4.5 * k, 0, 6.28); ctx.fill();
  ctx.fillStyle = "#06070c"; ctx.beginPath(); ctx.arc(7.5 * k, -5 * k, 2 * k, 0, 6.28); ctx.fill();
  ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.moveTo(13 * k, -1 * k); ctx.lineTo(24 * k, 3 * k); ctx.lineTo(13 * k, 7 * k); ctx.fill();
  ctx.restore();
  for (const p of particles) { ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 4, 4); }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#fff"; ctx.font = `bold ${Math.round(56 * k)}px system-ui, sans-serif`; ctx.textAlign = "center";
  ctx.globalAlpha = 0.85; ctx.fillText(String(score), vw / 2, 110 * k); ctx.globalAlpha = 1;
  if (flash > 0) { ctx.fillStyle = `rgba(255,60,30,${flash * 0.35})`; ctx.fillRect(0, 0, vw, vh); }
}

const loop = createLoop(step, draw);
const shell = createShell({
  order: "desc",
  onPlay(m) { reset(m); loop.start(); },
  onPause() { loop.stop(); },
  onResume() { loop.start(); },
  onMenu() { loop.stop(); },
});

addEventListener("keydown", (e) => {
  if (!["Space", "ArrowUp", "KeyW"].includes(e.code) || shell.state !== "playing") return;
  e.preventDefault();
  if (!e.repeat) flap();
});
canvas.addEventListener("pointerdown", (e) => { if (shell.state === "playing") { e.preventDefault(); flap(); } });

reset("classic"); draw();

if (new URLSearchParams(location.search).has("dev")) {
  window.fireflappy = {
    flap, step, state: () => ({ bird, pipes, score, alive, ready }),
    // Stay level in the middle of the next gap: lets a test check scoring.
    autopilot() {
      const nxt = pipes.find((p) => p.x + 72 * u() > birdX() - 14);
      const target = nxt ? nxt.f * vh : vh * 0.45;
      if (bird.y > target + 10 * u() && bird.vy > -50) flap();
    },
  };
}
