// The chess brain: rules (every move, castling, en passant, promotion, check, mate, draws) and a small computer player.
// Pure code with no page stuff in it, so it can be tested on its own.
// Board: 64 squares, index = row * 8 + col, row 0 is rank 8 (Black's side). Capital letters are White, small are Black.

export const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const isWhite = (ch) => ch !== "" && ch === ch.toUpperCase();
const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export function startState() {
  const back = "rnbqkbnr";
  const b = [];
  for (let c = 0; c < 8; c++) b[c] = back[c];
  for (let c = 0; c < 8; c++) b[8 + c] = "p";
  for (let i = 16; i < 48; i++) b[i] = "";
  for (let c = 0; c < 8; c++) b[48 + c] = "P";
  for (let c = 0; c < 8; c++) b[56 + c] = back[c].toUpperCase();
  return { b, turn: "w", c: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0 };
}

// Read a position from FEN text (used by the tests)
export function fromFen(fen) {
  const [place, turn, cas, ep, half] = fen.split(" ");
  const b = [];
  for (const row of place.split("/")) for (const ch of row) { if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push(""); else b.push(ch); }
  return {
    b, turn, c: { K: cas.includes("K"), Q: cas.includes("Q"), k: cas.includes("k"), q: cas.includes("q") },
    ep: ep === "-" ? -1 : (8 - +ep[1]) * 8 + "abcdefgh".indexOf(ep[0]), half: +half || 0,
  };
}

export function attacked(b, sq, byWhite) {
  const r = (sq / 8) | 0, c = sq % 8, at = (rr, cc) => (rr < 0 || cc < 0 || rr > 7 || cc > 7 ? null : b[rr * 8 + cc]);
  const pr = byWhite ? r + 1 : r - 1, pawn = byWhite ? "P" : "p";
  if (at(pr, c - 1) === pawn || at(pr, c + 1) === pawn) return true;
  const kn = byWhite ? "N" : "n", kg = byWhite ? "K" : "k";
  for (const [dr, dc] of KN) if (at(r + dr, c + dc) === kn) return true;
  for (const [dr, dc] of KG) if (at(r + dr, c + dc) === kg) return true;
  const bq = byWhite ? "BQ" : "bq", rq = byWhite ? "RQ" : "rq";
  for (const [dirs, set] of [[DIAG, bq], [ORTH, rq]]) {
    for (const [dr, dc] of dirs) {
      let rr = r + dr, cc = c + dc;
      while (rr >= 0 && cc >= 0 && rr < 8 && cc < 8) {
        const p = b[rr * 8 + cc];
        if (p) { if (set.includes(p)) return true; break; }
        rr += dr; cc += dc;
      }
    }
  }
  return false;
}

const kingSq = (b, white) => b.indexOf(white ? "K" : "k");
export const inCheck = (s) => attacked(s.b, kingSq(s.b, s.turn === "w"), s.turn !== "w");

function pseudo(s) {
  const { b } = s, white = s.turn === "w", out = [];
  const add = (f, t, extra) => out.push({ f, t, ...extra });
  for (let f = 0; f < 64; f++) {
    const ch = b[f];
    if (!ch || isWhite(ch) !== white) continue;
    const r = (f / 8) | 0, c = f % 8, kind = ch.toLowerCase();
    if (kind === "p") {
      const dir = white ? -1 : 1, start = white ? 6 : 1, last = white ? 0 : 7, one = f + dir * 8;
      const push = (t, extra) => add(f, t, (t / 8 | 0) === last ? { ...extra, promo: "q" } : extra);
      if (!b[one]) { push(one); if (r === start && !b[one + dir * 8]) add(f, one + dir * 8, { dbl: true }); }
      for (const dc of [-1, 1]) {
        if (c + dc < 0 || c + dc > 7) continue;
        const t = one + dc;
        if (b[t] && isWhite(b[t]) !== white) push(t, { cap: true });
        else if (t === s.ep) add(f, t, { ep: true, cap: true });
      }
    } else if (kind === "n" || kind === "k") {
      for (const [dr, dc] of kind === "n" ? KN : KG) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr > 7 || cc > 7) continue;
        const t = rr * 8 + cc;
        if (!b[t]) add(f, t); else if (isWhite(b[t]) !== white) add(f, t, { cap: true });
      }
      if (kind === "k") {
        const row = white ? 7 : 0, k = white ? "K" : "k", q = white ? "Q" : "q", rook = white ? "R" : "r";
        if (f === row * 8 + 4 && !attacked(b, f, !white)) {
          if (s.c[k] && b[row * 8 + 7] === rook && !b[row * 8 + 5] && !b[row * 8 + 6] && !attacked(b, row * 8 + 5, !white) && !attacked(b, row * 8 + 6, !white)) add(f, row * 8 + 6, { castle: "k" });
          if (s.c[q] && b[row * 8] === rook && !b[row * 8 + 1] && !b[row * 8 + 2] && !b[row * 8 + 3] && !attacked(b, row * 8 + 3, !white) && !attacked(b, row * 8 + 2, !white)) add(f, row * 8 + 2, { castle: "q" });
        }
      }
    } else {
      for (const [dr, dc] of kind === "b" ? DIAG : kind === "r" ? ORTH : [...DIAG, ...ORTH]) {
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && cc >= 0 && rr < 8 && cc < 8) {
          const t = rr * 8 + cc;
          if (!b[t]) add(f, t);
          else { if (isWhite(b[t]) !== white) add(f, t, { cap: true }); break; }
          rr += dr; cc += dc;
        }
      }
    }
  }
  return out;
}

export function make(s, m) {
  const b = s.b.slice(), c = { ...s.c }, white = s.turn === "w", piece = b[m.f];
  const captured = m.ep ? b[m.t + (white ? 8 : -8)] : b[m.t];
  b[m.t] = m.promo ? (white ? m.promo.toUpperCase() : m.promo) : piece;
  b[m.f] = "";
  if (m.ep) b[m.t + (white ? 8 : -8)] = "";
  if (m.castle) { const row = white ? 56 : 0; if (m.castle === "k") { b[row + 5] = b[row + 7]; b[row + 7] = ""; } else { b[row + 3] = b[row]; b[row] = ""; } }
  if (piece === "K") c.K = c.Q = false;
  if (piece === "k") c.k = c.q = false;
  for (const [sq, key] of [[63, "K"], [56, "Q"], [7, "k"], [0, "q"]]) if (m.f === sq || m.t === sq) c[key] = false;
  const isPawn = piece === "P" || piece === "p";
  return {
    b, turn: white ? "b" : "w", c, ep: m.dbl ? (m.f + m.t) / 2 : -1,
    half: isPawn || captured ? 0 : s.half + 1, captured: captured || "",
  };
}

export function legal(s) {
  const white = s.turn === "w";
  return pseudo(s).filter((m) => { const n = make(s, m); return !attacked(n.b, kingSq(n.b, white), !white); });
}

export function insufficient(b) {
  const rest = b.filter((p) => p && p.toLowerCase() !== "k");
  if (!rest.length) return true;
  return rest.length === 1 && "nb".includes(rest[0].toLowerCase());
}
export const key = (s) => s.b.join(",") + s.turn + (s.c.K ? "K" : "") + (s.c.Q ? "Q" : "") + (s.c.k ? "k" : "") + (s.c.q ? "q" : "") + s.ep;

// "ongoing" | "checkmate" (side to move lost) | "stalemate" | "insufficient" | "fifty"
export function status(s) {
  const moves = legal(s);
  if (!moves.length) return inCheck(s) ? "checkmate" : "stalemate";
  if (insufficient(s.b)) return "insufficient";
  if (s.half >= 100) return "fifty";
  return "ongoing";
}

export function perft(s, depth) {
  if (!depth) return 1;
  let n = 0;
  for (const m of legal(s)) n += depth === 1 ? 1 : perft(make(s, m), depth - 1);
  return n;
}

// ---------------------------------------------------------------- the computer player
function evaluate(s) { // score for the side to move, in centipawns
  let sum = 0;
  for (let i = 0; i < 64; i++) {
    const ch = s.b[i];
    if (!ch) continue;
    const white = isWhite(ch), kind = ch.toLowerCase(), r = (i / 8) | 0, c = i % 8;
    const centre = 3 - Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5)) + 0.5; // 0..3 (3 = the middle)
    let v = VAL[kind];
    if (kind === "p") v += (white ? 6 - r : r - 1) * 8 + centre * 4;
    else if (kind === "n" || kind === "b") v += centre * 9;
    else if (kind === "q") v += centre * 2;
    else if (kind === "r") v += (white ? 6 - r : r - 1) === 5 ? 15 : 0;
    else if (kind === "k") v += (white ? r === 7 : r === 0) ? 14 : -centre * 6;
    sum += white ? v : -v;
  }
  return s.turn === "w" ? sum : -sum;
}

const order = (s, ms) => ms.map((m) => ({ m, k: (m.cap ? 10 * VAL[(m.ep ? "p" : s.b[m.t]).toLowerCase()] - VAL[s.b[m.f].toLowerCase()] / 10 : 0) + (m.promo ? 800 : 0) })).sort((a, b) => b.k - a.k).map((x) => x.m);

function quiesce(s, alpha, beta, depth) {
  const stand = evaluate(s);
  if (depth <= 0 || stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  for (const m of order(s, legal(s).filter((x) => x.cap || x.promo))) {
    const v = -quiesce(make(s, m), -beta, -alpha, depth - 1);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}

function search(s, depth, alpha, beta, ply) {
  const ms = legal(s);
  if (!ms.length) return inCheck(s) ? -99000 + ply : 0;
  if (s.half >= 100 || insufficient(s.b)) return 0;
  if (depth <= 0) return quiesce(s, alpha, beta, 3);
  for (const m of order(s, ms)) {
    const v = -search(make(s, m), depth - 1, -beta, -alpha, ply + 1);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}

// level 1 = easy (looks one move ahead and sometimes blunders), 2 = medium, 3 = hard
export function pickMove(s, level, rand = Math.random) {
  const ms = legal(s);
  if (!ms.length) return null;
  if (level === 1 && rand() < 0.25) return ms[Math.floor(rand() * ms.length)];
  const depth = level === 1 ? 1 : level === 2 ? 2 : 3;
  let best = [], bestV = -Infinity;
  for (const m of order(s, ms)) {
    const v = -search(make(s, m), depth - 1, -Infinity, Infinity, 1) + (level === 1 ? rand() * 60 : rand() * 6);
    if (v > bestV + 0.01) { bestV = v; best = [m]; } else if (Math.abs(v - bestV) <= 0.01) best.push(m);
  }
  return best[Math.floor(rand() * best.length)];
}

export const sqName = (i) => "abcdefgh"[i % 8] + (8 - ((i / 8) | 0));
