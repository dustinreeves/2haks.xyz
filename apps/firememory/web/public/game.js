// Fire Memory: flip cards, find the pairs, beat the clock. Score is your time (lower wins).
import { $, createShell, createLoop, fitCanvas, sfx } from "./common.js";

const canvas = $("scene");
const ctx = canvas.getContext("2d");
let vw = innerWidth, vh = innerHeight;
fitCanvas(canvas, (w, h) => { vw = w; vh = h; });

const SYMBOLS = ["🔥", "💧", "⚡", "🌙", "⭐", "🍎", "🐍", "🚀", "🎲", "🍀", "🎈", "🦊", "🐙", "🎃", "🍕", "🎸", "🌈", "🐢"];
const SIZES = { easy: 16, medium: 24, hard: 36 };
const PENALTY = 2; // seconds added for every wrong guess
let mode = "easy";
let cards, picks, elapsed, misses, pairsLeft, alive, lock, cols, rows, t = 0, particles = [];
let best = {};
try { best = JSON.parse(localStorage.getItem("firememory-best")) || {}; } catch { best = {}; }

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function gridFor(n) {
  const wide = vw >= vh;
  if (n === 16) return [4, 4];
  if (n === 24) return wide ? [6, 4] : [4, 6];
  return [6, 6];
}

function reset(m) {
  mode = m;
  const n = SIZES[m];
  [cols, rows] = gridFor(n);
  const syms = shuffle([...SYMBOLS]).slice(0, n / 2);
  cards = shuffle([...syms, ...syms]).map((s) => ({ s, flip: 0, face: false, done: false }));
  picks = []; elapsed = 0; misses = 0; pairsLeft = n / 2; alive = true; lock = 0; particles = [];
  $("banner").textContent = "";
  updateHud();
}

function total() { return elapsed + misses * PENALTY; }
const fmt = (v) => `${Math.floor(v / 60)}:${(v % 60).toFixed(1).padStart(4, "0")}`;

function flipCard(i) {
  const c = cards[i];
  if (!alive || lock > 0 || !c || c.face || c.done || picks.length >= 2) return;
  c.face = true; picks.push(i);
  sfx.beep(500 + picks.length * 120, 0.06, "triangle", 0.05);
  if (picks.length === 2) {
    const [a, b] = picks.map((k) => cards[k]);
    if (a.s === b.s) {
      a.done = b.done = true; pairsLeft--;
      sfx.beep(880, 0.15, "square", 0.05, 400);
      for (const k of picks) sparkle(k);
      picks = [];
      if (pairsLeft === 0) win();
    } else {
      misses++; lock = 0.8; sfx.beep(180, 0.2, "sawtooth", 0.05, -60);
    }
    updateHud();
  }
}

function sparkle(i) {
  const r = rect(i);
  for (let k = 0; k < 14; k++) {
    const a = Math.random() * 6.28, sp = 40 + Math.random() * 160;
    particles.push({ x: r.x + r.w / 2, y: r.y + r.h / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.7 });
  }
}

function win() {
  alive = false;
  const score = Math.round(total() * 100) / 100;
  const isBest = !best[mode] || score < best[mode];
  if (isBest) { best[mode] = score; try { localStorage.setItem("firememory-best", JSON.stringify(best)); } catch { /* ok */ } }
  sfx.beep(660, 0.3, "triangle", 0.07, 500);
  setTimeout(() => { loop.stop(); shell.end({
    score, seconds: score,
    title: isBest ? "New best time!" : "You found them all!",
    detail: `${fmt(score)} (${misses} wrong guess${misses === 1 ? "" : "es"}, +${PENALTY}s each)`,
  }); }, 700);
}

function step(dt) {
  t += dt;
  if (alive) elapsed += dt;
  if (lock > 0) {
    lock -= dt;
    if (lock <= 0) { for (const k of picks) cards[k].face = false; picks = []; }
  }
  for (const c of cards) c.flip += ((c.face || c.done ? 1 : 0) - c.flip) * Math.min(1, dt * 14);
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  particles = particles.filter((p) => p.life > 0);
  if (Math.floor(elapsed * 10) !== Math.floor((elapsed - dt) * 10)) updateHud();
}

function updateHud() {
  $("time").textContent = fmt(total());
  $("pairs").textContent = `${SIZES[mode] / 2 - pairsLeft}/${SIZES[mode] / 2}`;
  $("misses").textContent = misses;
  $("best").textContent = best[mode] ? fmt(best[mode]) : "--";
}

function layout() {
  const top = 70, pad = 14;
  const cell = Math.max(24, Math.min((vw - pad * 2) / cols, (vh - top - pad) / rows));
  const gw = cell * cols, gh = cell * rows;
  return { cell, ox: (vw - gw) / 2, oy: top + (vh - top - pad - gh) / 2 };
}
function rect(i) {
  const { cell, ox, oy } = layout();
  const gap = Math.max(3, cell * 0.06);
  return { x: ox + (i % cols) * cell + gap, y: oy + Math.floor(i / cols) * cell + gap, w: cell - gap * 2, h: cell - gap * 2 };
}

function draw() {
  ctx.fillStyle = "#06070c"; ctx.fillRect(0, 0, vw, vh);
  cards.forEach((c, i) => {
    const r = rect(i);
    const sx = Math.abs(Math.cos(c.flip * Math.PI)); // 1 = back showing, 0 = edge-on
    const showFace = c.flip > 0.5;
    const w = Math.max(2, r.w * (showFace ? Math.abs(Math.cos((1 - c.flip) * Math.PI)) : sx));
    const x = r.x + (r.w - w) / 2;
    ctx.save();
    ctx.shadowColor = c.done ? "#ffd23f" : "#ff8c1a"; ctx.shadowBlur = c.done ? 18 : 6;
    ctx.fillStyle = showFace ? (c.done ? "#3a2a08" : "#1a1630") : "#2a0f0a";
    ctx.strokeStyle = showFace ? (c.done ? "#ffd23f" : "#9d7bff") : "#ff8c1a";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, r.y, w, r.h, r.w * 0.12); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (showFace) {
      ctx.save(); ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.scale(w / r.w, 1);
      ctx.font = `${Math.floor(r.h * 0.55)}px system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.fillText(c.s, 0, 2);
      ctx.restore();
    } else if (w > r.w * 0.4) {
      ctx.fillStyle = "#ff8c1a"; ctx.font = `bold ${Math.floor(r.h * 0.4)}px system-ui, sans-serif`;
      ctx.fillText("?", r.x + r.w / 2, r.y + r.h / 2 + 2);
    }
  });
  for (const p of particles) { ctx.globalAlpha = Math.max(0, p.life * 1.4); ctx.fillStyle = "#ffd23f"; ctx.fillRect(p.x, p.y, 4, 4); }
  ctx.globalAlpha = 1;
}

canvas.addEventListener("pointerdown", (e) => {
  if (shell.state !== "playing") return;
  for (let i = 0; i < cards.length; i++) {
    const r = rect(i);
    if (e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h) { flipCard(i); break; }
  }
});

const loop = createLoop(step, draw);
const shell = createShell({
  order: "asc",
  onPlay(m) { reset(m); loop.start(); },
  onPause() { loop.stop(); },
  onResume() { loop.start(); },
  onMenu() { loop.stop(); },
});

reset("easy"); draw();

if (new URLSearchParams(location.search).has("dev")) {
  window.firememory = {
    flipCard, step,
    state: () => ({ cards: cards.map((c) => ({ s: c.s, face: c.face, done: c.done })), misses, pairsLeft, alive, elapsed }),
  };
}
