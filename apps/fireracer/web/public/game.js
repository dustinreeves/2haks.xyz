// Fire Racer: rules + drawing. Shared menus, sound and the loop come from common.js.
import { $, createShell, createLoop, fitCanvas, sfx, clamp, bindTouch } from "./common.js";

const canvas = $("scene");
const ctx = canvas.getContext("2d");
let vw = innerWidth, vh = innerHeight;
fitCanvas(canvas, (w, h) => { vw = w; vh = h; });

const LAPS = { sprint: 1, race: 3, long: 5 };
const ROAD_W = 140;
const WORLD = { w: 2100, h: 1300 };

// ---- the track: a closed smooth curve through these points ----
const CONTROL = [[1000, 1050], [1500, 1050], [1800, 900], [1850, 600], [1600, 420], [1300, 520],
  [1150, 350], [850, 250], [500, 300], [250, 500], [300, 800], [550, 950]];
const SAMPLES_PER = 40;

function buildCenterline() {
  const n = CONTROL.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i], p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER; s++) {
      const t = s / SAMPLES_PER;
      const f = (k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
        + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t);
      out.push({ x: f(0), y: f(1) });
    }
  }
  return out;
}
const CENTER = buildCenterline();
const N = CENTER.length;
// Boost pads sit on the road at these centerline positions.
const PADS = [60, 150, 230, 330, 400].map((i) => ({ i: i % N, x: CENTER[i % N].x, y: CENTER[i % N].y }));

let mode = "race";
let car, laps, state, countdown, seconds, total, lastIdx, lapStart, bestLap, lapTimes, marks, particles, shake, cooldown;
const held = {};

// ---- rules ----
function heading(i) {
  const a = CENTER[i], b = CENTER[(i + 1) % N];
  return Math.atan2(b.y - a.y, b.x - a.x);
}

function reset(m) {
  mode = m; laps = LAPS[m];
  // Start a little behind the line so the first lap is a full lap.
  const startIdx = N - 6;
  const p = CENTER[startIdx];
  car = { x: p.x, y: p.y, a: heading(startIdx), vx: 0, vy: 0, steer: 0, slide: 0, boost: 0, onRoad: true };
  lastIdx = startIdx; total = -6; // progress along the track in centerline steps
  state = "countdown"; countdown = 3.2; seconds = 0; lapStart = 0; bestLap = null; lapTimes = [];
  marks = []; particles = []; shake = 0; cooldown = [];
  $("banner").textContent = "3";
  updateHud();
}

// Find the nearest centerline point, searching only near where we were (no shortcuts across the map).
function nearest() {
  let best = lastIdx, bd = Infinity;
  for (let k = -25; k <= 25; k++) {
    const i = (lastIdx + k + N * 4) % N;
    const dx = car.x - CENTER[i].x, dy = car.y - CENTER[i].y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  return { idx: best, dist: Math.sqrt(bd) };
}

function stepCar(dt) {
  const gas = held.up ? 1 : 0, brake = held.down ? 1 : 0;
  const steerIn = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  car.steer += (steerIn - car.steer) * Math.min(1, dt * 9); // smooth steering
  const fx = Math.cos(car.a), fy = Math.sin(car.a);
  let vf = car.vx * fx + car.vy * fy; // speed forward
  let vl = -car.vx * fy + car.vy * fx; // speed sideways
  const onRoad = car.onRoad;
  const top = (onRoad ? 560 : 230) + (car.boost > 0 ? 220 : 0);

  if (gas && vf < top) vf += (onRoad ? 560 : 300) * dt * (car.boost > 0 ? 1.8 : 1);
  if (brake) vf -= (vf > 0 ? 1000 : 320) * dt;
  vf = Math.max(-170, vf);
  vf *= Math.exp(-(onRoad ? 0.28 : 2.1) * dt); // rolling drag; grass drags much more
  if (vf > top) vf -= (vf - top) * Math.min(1, dt * 3);
  const grip = held.space ? 1.6 : (onRoad ? 7.5 : 4);
  vl *= Math.exp(-grip * dt);
  // Steering works better the faster you go, up to a point; reversing flips it.
  const turn = car.steer * 2.5 * clamp(Math.abs(vf) / 160, 0, 1) * (vf >= 0 ? 1 : -1) * (held.space ? 1.35 : 1);
  car.a += turn * dt;

  const nfx = Math.cos(car.a), nfy = Math.sin(car.a);
  car.vx = nfx * vf - nfy * vl; car.vy = nfy * vf + nfx * vl;
  car.x = clamp(car.x + car.vx * dt, 20, WORLD.w - 20);
  car.y = clamp(car.y + car.vy * dt, 20, WORLD.h - 20);
  car.slide = Math.abs(vl);
  car.speed = Math.hypot(car.vx, car.vy);
  if (car.boost > 0) car.boost -= dt;

  if (car.slide > 90 && car.speed > 120) {
    marks.push({ x: car.x - nfx * 12, y: car.y - nfy * 12, a: car.a, life: 4 });
    if (marks.length > 500) marks.shift();
  }
  if (!onRoad && car.speed > 80 && Math.random() < 0.6) {
    particles.push({ x: car.x, y: car.y, vx: -car.vx * 0.2 + (Math.random() - 0.5) * 80, vy: -car.vy * 0.2 + (Math.random() - 0.5) * 80, life: 0.5, color: "#5b8a3c" });
  }
}

function step(dt) {
  pulse += dt;
  if (state === "countdown") {
    const before = Math.ceil(countdown);
    countdown -= dt;
    const now = Math.ceil(countdown);
    if (now !== before && now > 0) { $("banner").textContent = String(now); sfx.beep(440, 0.12, "square", 0.05); }
    if (countdown <= 0) { state = "racing"; $("banner").textContent = "GO!"; sfx.beep(880, 0.35, "square", 0.06); setTimeout(() => { if (state === "racing") $("banner").textContent = ""; }, 700); }
    stepCar(dt * 0); // keep the car still
    return;
  }
  if (state !== "racing") return;
  seconds += dt;
  stepCar(dt);

  const { idx, dist } = nearest();
  car.onRoad = dist <= ROAD_W / 2 + 6;
  let d = idx - lastIdx;
  if (d < -N / 2) d += N; else if (d > N / 2) d -= N;
  total += d; lastIdx = idx;

  // boost pads
  for (const p of PADS) {
    if (Math.hypot(car.x - p.x, car.y - p.y) < 46 && !(cooldown[p.i] > seconds)) {
      cooldown[p.i] = seconds + 1.5; car.boost = 1.4;
      const fx = Math.cos(car.a), fy = Math.sin(car.a);
      car.vx += fx * 160; car.vy += fy * 160;
      sfx.beep(300, 0.3, "sawtooth", 0.05, 700);
      for (let i = 0; i < 16; i++) particles.push({ x: car.x, y: car.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, life: 0.5, color: "#ff8c1a" });
    }
  }
  // laps
  const done = Math.floor(total / N);
  if (done >= 1 && lapTimes.length < done) {
    const lt = seconds - lapStart; lapStart = seconds; lapTimes.push(lt);
    bestLap = bestLap === null ? lt : Math.min(bestLap, lt);
    sfx.beep(660, 0.2, "triangle", 0.06, 300);
    if (lapTimes.length >= laps) return finish();
    $("banner").textContent = `LAP ${lapTimes.length + 1}`;
    setTimeout(() => { if (state === "racing") $("banner").textContent = ""; }, 900);
  }
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  particles = particles.filter((p) => p.life > 0);
  for (const m of marks) m.life -= dt;
  while (marks.length && marks[0].life <= 0) marks.shift();
  updateHud();
}

function finish() {
  state = "done"; loop.stop(); draw(); updateHud();
  const t = Math.round(seconds * 100) / 100;
  shell.end({
    score: t, seconds: t, title: "Finished!",
    detail: `${laps} lap${laps > 1 ? "s" : ""} in ${fmt(t)} · best lap ${fmt(bestLap)}`,
  });
}

const fmt = (t) => { const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(2).padStart(5, "0")}`; };

function updateHud() {
  $("time").textContent = fmt(seconds);
  $("lap").textContent = `${Math.min(laps, lapTimes.length + 1)}/${laps}`;
  $("speed").textContent = Math.round((car.speed || 0) / 4);
  $("bestlap").textContent = bestLap === null ? "--" : fmt(bestLap);
}

// ---- drawing ----
let pulse = 0;

function trackPath() {
  ctx.beginPath();
  ctx.moveTo(CENTER[0].x, CENTER[0].y);
  for (let i = 1; i < N; i++) ctx.lineTo(CENTER[i].x, CENTER[i].y);
  ctx.closePath();
}

function draw() {
  const scale = Math.min(vw, vh) / 620;
  ctx.fillStyle = "#16301c"; ctx.fillRect(0, 0, vw, vh);
  ctx.save();
  // camera follows the car and looks a little ahead
  const look = 0.25;
  const cx = car.x + car.vx * look, cy = car.y + car.vy * look;
  ctx.translate(vw / 2, vh / 2); ctx.scale(scale, scale); ctx.translate(-cx, -cy);

  // grass texture: faint stripes
  ctx.fillStyle = "#1a3a21";
  for (let x = 0; x < WORLD.w; x += 120) ctx.fillRect(x, 0, 60, WORLD.h);
  ctx.strokeStyle = "#0b1a0e"; ctx.lineWidth = 8; ctx.strokeRect(0, 0, WORLD.w, WORLD.h);

  ctx.lineJoin = "round"; ctx.lineCap = "round";
  // kerbs, road, centre line
  trackPath(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = ROAD_W + 22; ctx.stroke();
  trackPath(); ctx.strokeStyle = "#e0243e"; ctx.lineWidth = ROAD_W + 22; ctx.setLineDash([26, 26]); ctx.stroke(); ctx.setLineDash([]);
  trackPath(); ctx.strokeStyle = "#2a2d3c"; ctx.lineWidth = ROAD_W; ctx.stroke();
  trackPath(); ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 4; ctx.setLineDash([30, 40]); ctx.stroke(); ctx.setLineDash([]);

  // start / finish line
  const s0 = CENTER[0], sa = heading(0);
  ctx.save(); ctx.translate(s0.x, s0.y); ctx.rotate(sa);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 2; c++) {
    ctx.fillStyle = (r + c) % 2 ? "#fff" : "#111";
    ctx.fillRect(c * 12 - 12, -ROAD_W / 2 + r * (ROAD_W / 8), 12, ROAD_W / 8);
  }
  ctx.restore();

  // boost pads
  for (const p of PADS) {
    const a = heading(p.i);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
    ctx.shadowColor = "#ff8c1a"; ctx.shadowBlur = 18;
    ctx.fillStyle = `rgba(255,140,26,${0.55 + 0.25 * Math.sin(pulse * 8)})`;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath(); ctx.moveTo(-26 + k * 18, -22); ctx.lineTo(-8 + k * 18, 0); ctx.lineTo(-26 + k * 18, 22); ctx.lineTo(-18 + k * 18, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // skid marks
  ctx.lineWidth = 3; ctx.lineCap = "butt";
  for (const m of marks) {
    ctx.strokeStyle = `rgba(0,0,0,${clamp(m.life / 4, 0, 1) * 0.5})`;
    const sx = Math.cos(m.a + Math.PI / 2) * 7, sy = Math.sin(m.a + Math.PI / 2) * 7;
    ctx.beginPath(); ctx.moveTo(m.x + sx, m.y + sy); ctx.lineTo(m.x + sx + 1, m.y + sy + 1); ctx.moveTo(m.x - sx, m.y - sy); ctx.lineTo(m.x - sx + 1, m.y - sy + 1); ctx.stroke();
  }
  for (const p of particles) { ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.color; ctx.fillRect(p.x - 3, p.y - 3, 6, 6); }
  ctx.globalAlpha = 1;

  // the car
  ctx.save(); ctx.translate(car.x, car.y); ctx.rotate(car.a);
  if (car.boost > 0) { // flame
    ctx.fillStyle = "#ffb347"; ctx.shadowColor = "#ff8c1a"; ctx.shadowBlur = 20;
    ctx.beginPath(); ctx.moveTo(-18, -6); ctx.lineTo(-18 - 22 - Math.random() * 12, 0); ctx.lineTo(-18, 6); ctx.fill();
  }
  ctx.shadowColor = "#ff4d6d"; ctx.shadowBlur = 16;
  ctx.fillStyle = "#ff4d6d"; ctx.beginPath(); ctx.roundRect(-20, -11, 40, 22, 6); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#1b1e2e"; ctx.beginPath(); ctx.roundRect(-6, -8, 16, 16, 4); ctx.fill();
  ctx.fillStyle = "#fff6c8"; ctx.fillRect(16, -9, 4, 5); ctx.fillRect(16, 4, 4, 5);
  ctx.restore();
  ctx.restore();

  // off-road warning
  if (state === "racing" && !car.onRoad) {
    ctx.fillStyle = "rgba(255,200,60,0.9)"; ctx.font = "bold 16px system-ui"; ctx.textAlign = "center";
    ctx.fillText("GRASS: slow!", vw / 2, vh - 60);
  }
  // minimap
  drawMinimap();
}

function drawMinimap() {
  const w = Math.min(150, vw * 0.28), h = w * (WORLD.h / WORLD.w);
  const x0 = vw - w - 14, y0 = 56;
  ctx.save(); ctx.translate(x0, y0); ctx.scale(w / WORLD.w, w / WORLD.w);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = "rgba(6,7,12,0.7)"; ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  ctx.strokeStyle = "#8c96c8"; ctx.lineWidth = 40; ctx.lineJoin = "round";
  trackPath(); ctx.stroke();
  ctx.fillStyle = "#ff4d6d"; ctx.beginPath(); ctx.arc(car.x, car.y, 55, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  void h;
}

// ---- wiring ----
const loop = createLoop(step, draw);
const shell = createShell({
  order: "asc",
  onPlay(m) { reset(m); loop.start(); },
  onPause() { loop.stop(); },
  onResume() { loop.start(); },
  onMenu() { loop.stop(); reset("race"); draw(); },
});

const KEYMAP = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Space: "space",
};
addEventListener("keydown", (e) => {
  const k = KEYMAP[e.code];
  if (!k) return;
  if (shell.state === "playing") e.preventDefault();
  held[k] = true;
});
addEventListener("keyup", (e) => { const k = KEYMAP[e.code]; if (k) held[k] = false; });
addEventListener("blur", () => { for (const k of Object.keys(held)) held[k] = false; });
bindTouch(held);

reset("race"); draw();

// Developer hook for testing without a keyboard: /?dev
if (new URLSearchParams(location.search).has("dev")) {
  window.fireracer = {
    step, reset, held, CENTER, N,
    state: () => ({ car, state, total, laps: lapTimes.length, seconds, bestLap }),
    skipCountdown() { countdown = 0.01; },
  };
}
