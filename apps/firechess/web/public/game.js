// Fire Chess: you are White, the computer is Black. Win to climb the leaderboard.
// The rules and the computer player live in chess-engine.js.
import { $, createShell, createLoop, fitCanvas, sfx } from "./common.js";
import { startState, legal, make, inCheck, status, key, pickMove, VAL, sqName } from "./chess-engine.js";

const canvas = $("scene");
const ctx = canvas.getContext("2d");
let vw = innerWidth, vh = innerHeight;
fitCanvas(canvas, (w, h) => { vw = w; vh = h; });

// The status line sits above the board (the usual big centred banner would cover the pieces)
Object.assign($("banner").style, { top: "38px", fontSize: "1.05rem", fontWeight: "700", pointerEvents: "none" });
$("hint").style.display = "none";

const LEVEL = { easy: 1, medium: 2, hard: 3 };
const BASE = { easy: 1000, medium: 2000, hard: 3000 }; // points for a win; captures and speed add more
const GLYPH = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
const MAX_CAPTURE_POINTS = 39; // all of Black's pieces except the king

let mode = "easy", s, selected, targets, lastMove, history, seen, elapsed, alive, thinking, over, whiteTook, blackTook, t = 0, pending = null, shake = 0, flash = 0;
let best = {};
try { best = JSON.parse(localStorage.getItem("firechess-best")) || {}; } catch { best = {}; }

const pts = (list) => list.reduce((a, p) => a + Math.round(VAL[p.toLowerCase()] / 100), 0);

function reset(m) {
  mode = m; s = startState(); selected = -1; targets = []; lastMove = null; history = []; elapsed = 0; alive = true; thinking = false; over = false;
  whiteTook = []; blackTook = []; seen = new Map([[key(s), 1]]); pending = null; shake = 0; flash = 0;
  say("Your move. You are White (the bottom).");
  updateHud();
}
const say = (text) => { $("banner").textContent = text; };
const fmt = (v) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`;

function updateHud() {
  const lead = pts(whiteTook) - pts(blackTook);
  $("time").textContent = fmt(elapsed);
  $("moves").textContent = Math.floor(history.length / 2) + (history.length % 2);
  $("mat").textContent = (lead > 0 ? "+" : "") + lead;
  $("best").textContent = best[mode] ? Math.round(best[mode]).toLocaleString("en-US") : "--";
}

function describeEnd(st, loserIsWhite) {
  if (st === "checkmate") return loserIsWhite ? "Checkmate. The computer wins." : "Checkmate! You win!";
  if (st === "stalemate") return "Stalemate: no legal moves, so it is a draw.";
  if (st === "insufficient") return "Draw: neither side has enough pieces to checkmate.";
  if (st === "fifty") return "Draw: 50 moves with no capture or pawn move.";
  return "Draw by repetition: the same position three times.";
}

function apply(m) {
  const mover = s.turn;
  const n = make(s, m);
  if (n.captured) (mover === "w" ? whiteTook : blackTook).push(n.captured);
  history.push({ m, san: `${sqName(m.f)}${m.cap ? "x" : "-"}${sqName(m.t)}` });
  lastMove = m; s = n; selected = -1; targets = [];
  const k = key(s); seen.set(k, (seen.get(k) || 0) + 1);
  sfx.beep(m.cap ? 200 : 330, m.cap ? 0.12 : 0.06, m.cap ? "sawtooth" : "triangle", 0.06);
  if (m.cap) shake = 0.18;
  let st = status(s);
  if (st === "ongoing" && seen.get(k) >= 3) st = "repetition";
  updateHud();
  if (st !== "ongoing") return finish(st, s.turn === "w");
  if (inCheck(s)) { say(s.turn === "w" ? "Check! Protect your king." : "Check!"); sfx.beep(660, 0.15, "square", 0.05); flash = 0.4; }
  else say(s.turn === "w" ? "Your move." : "The computer is thinking...");
  if (s.turn === "b") { thinking = true; pending = setTimeout(computerMove, 350); }
}

function computerMove() {
  pending = null;
  if (!alive || s.turn !== "b") return;
  const m = pickMove(s, LEVEL[mode]);
  thinking = false;
  if (m) apply(m);
}

function finish(st, loserIsWhite) {
  alive = false; over = true; thinking = false;
  const won = st === "checkmate" && !loserIsWhite;
  const draw = st !== "checkmate";
  const took = pts(whiteTook);
  const speed = Math.max(0, Math.floor(600 - elapsed));
  const score = won ? BASE[mode] + took * 20 + speed : draw ? Math.floor(BASE[mode] / 2) + took * 10 : took * 10;
  const isBest = score > (best[mode] || 0);
  if (isBest) { best[mode] = score; try { localStorage.setItem("firechess-best", JSON.stringify(best)); } catch { /* ok */ } }
  say(describeEnd(st, loserIsWhite));
  sfx.beep(won ? 660 : 220, 0.4, "triangle", 0.07, won ? 500 : -100);
  setTimeout(() => {
    loop.stop();
    shell.end({
      score, seconds: Math.max(1, Math.round(elapsed * 10) / 10),
      title: won ? (isBest ? "Checkmate! New best!" : "Checkmate! You win!") : draw ? "A draw" : "The computer won this one",
      detail: `${describeEnd(st, loserIsWhite)} ${Math.ceil(history.length / 2)} moves, you took ${took} points of pieces. Score ${score}.`,
    });
  }, 1400);
}

function resign() { if (alive && !thinking) finish("checkmate", true); }

// ---------------------------------------------------------------- board layout and drawing
function layout() {
  const top = 70, pad = 12;
  const size = Math.max(160, Math.min(vw - pad * 2, vh - top - pad));
  return { size, cell: size / 8, ox: (vw - size) / 2, oy: top + (vh - top - pad - size) / 2 };
}
const sqXY = (i, L) => ({ x: L.ox + (i % 8) * L.cell, y: L.oy + ((i / 8) | 0) * L.cell });

function step(dt) {
  t += dt;
  if (alive) elapsed += dt;
  shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt);
  if (Math.floor(elapsed) !== Math.floor(elapsed - dt)) updateHud();
}

function draw() {
  const L = layout(), { cell } = L;
  ctx.fillStyle = "#06070c"; ctx.fillRect(0, 0, vw, vh);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * 6 * shake * 5, (Math.random() - 0.5) * 6 * shake * 5);
  // glow behind the board
  ctx.shadowColor = "#ff8c1a"; ctx.shadowBlur = 30; ctx.fillStyle = "#2a1408"; ctx.fillRect(L.ox - 6, L.oy - 6, L.size + 12, L.size + 12); ctx.shadowBlur = 0;
  const kingInCheck = alive || over ? (inCheck(s) ? s.b.indexOf(s.turn === "w" ? "K" : "k") : -1) : -1;
  for (let i = 0; i < 64; i++) {
    const { x, y } = sqXY(i, L), light = ((i % 8) + ((i / 8) | 0)) % 2 === 0;
    ctx.fillStyle = light ? "#e8c89a" : "#a8643a"; ctx.fillRect(x, y, cell, cell);
    if (lastMove && (i === lastMove.f || i === lastMove.t)) { ctx.fillStyle = "rgba(255,210,63,0.35)"; ctx.fillRect(x, y, cell, cell); }
    if (i === kingInCheck) { ctx.fillStyle = `rgba(255,40,20,${0.45 + Math.sin(t * 8) * 0.15})`; ctx.fillRect(x, y, cell, cell); }
    if (i === selected) { ctx.fillStyle = "rgba(80,200,255,0.45)"; ctx.fillRect(x, y, cell, cell); }
    // little coordinates in the corners
    ctx.font = `${Math.max(9, cell * 0.16)}px system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillStyle = light ? "#a8643a" : "#e8c89a";
    if (i % 8 === 0) ctx.fillText(String(8 - ((i / 8) | 0)), x + 3, y + 2);
    if (i >= 56) { ctx.textAlign = "right"; ctx.textBaseline = "bottom"; ctx.fillText("abcdefgh"[i % 8], x + cell - 3, y + cell - 2); }
  }
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `${Math.floor(cell * 0.78)}px "Segoe UI Symbol", "Noto Sans Symbols 2", "Apple Symbols", "DejaVu Sans", sans-serif`;
  for (let i = 0; i < 64; i++) {
    const ch = s.b[i];
    if (!ch) continue;
    const { x, y } = sqXY(i, L), white = ch === ch.toUpperCase();
    const g = GLYPH[ch.toLowerCase()] + "︎";
    ctx.lineWidth = Math.max(2, cell * 0.04); ctx.lineJoin = "round";
    ctx.strokeStyle = white ? "#3a1c06" : "#fff2d8"; ctx.fillStyle = white ? "#fffaf0" : "#1b1210";
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
    ctx.strokeText(g, x + cell / 2, y + cell * 0.55); ctx.fillText(g, x + cell / 2, y + cell * 0.55); ctx.restore();
  }
  for (const m of targets) { // dots for quiet moves, rings for captures
    const { x, y } = sqXY(m.t, L);
    ctx.fillStyle = ctx.strokeStyle = "rgba(40,220,120,0.8)";
    if (m.cap) { ctx.lineWidth = cell * 0.07; ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, cell * 0.42, 0, 6.28); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, cell * 0.14, 0, 6.28); ctx.fill(); }
  }
  ctx.restore();
  if (flash > 0) { ctx.fillStyle = `rgba(255,40,20,${flash * 0.25})`; ctx.fillRect(0, 0, vw, vh); }
}

// ---------------------------------------------------------------- input
function clickSquare(i) {
  if (!alive || thinking || s.turn !== "w") return;
  const mine = s.b[i] && s.b[i] === s.b[i].toUpperCase();
  const go = targets.find((m) => m.t === i);
  if (go) return apply(go);
  if (mine) {
    selected = i; targets = legal(s).filter((m) => m.f === i);
    sfx.beep(520, 0.04, "triangle", 0.03);
    if (!targets.length) say("That piece has no legal moves right now.");
  } else { selected = -1; targets = []; }
}
canvas.addEventListener("pointerdown", (e) => {
  if (shell.state !== "playing") return;
  const L = layout(), c = Math.floor((e.clientX - L.ox) / L.cell), r = Math.floor((e.clientY - L.oy) / L.cell);
  if (c >= 0 && c < 8 && r >= 0 && r < 8) clickSquare(r * 8 + c);
});
addEventListener("keydown", (e) => { if (e.key === "r" || e.key === "R") { if (shell.state === "playing" && confirm("Give up this game?")) resign(); } });

const loop = createLoop(step, draw);
const shell = createShell({
  order: "desc",
  onPlay(m) { clearTimeout(pending); reset(m); loop.start(); },
  onPause() { loop.stop(); },
  onResume() { loop.start(); },
  onMenu() { clearTimeout(pending); loop.stop(); },
});

reset("easy"); draw();

if (new URLSearchParams(location.search).has("dev")) {
  window.firechess = {
    clickSquare, step, resign, MAX_CAPTURE_POINTS,
    state: () => ({ turn: s.turn, alive, thinking, over, moves: history.length, whiteTook, blackTook, elapsed, board: s.b.join("") }),
    play: (m) => apply(m), legal: () => legal(s), pickMove: (lv) => pickMove(s, lv),
  };
}
