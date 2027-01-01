"use strict";

// 2haks Game Maker — a tiny offline game maker. No AI, no accounts, no internet.
// The game runtime is a self-contained class: when you click "Download game",
// GameRuntime.toString() + the level data are embedded into one HTML file.

/* ------------------------------------------------------------------ */
/* Runtime CSS (also embedded into exported games)                     */
/* ------------------------------------------------------------------ */

const RUNTIME_CSS = `
.rt { max-width: 860px; margin: 0 auto; font-family: Inter, system-ui, -apple-system, "Segoe UI", sans-serif; color: #1d1530; }
.rt-hud { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
.rt-title { font-size: 20px; font-weight: 800; overflow-wrap: anywhere; }
.rt-stats { display: flex; flex-wrap: wrap; gap: 8px; }
.rt-pill { padding: 4px 10px; background: #fff; border: 3px solid #1d1530; box-shadow: 3px 3px 0 #ffd23f; font-size: 14px; font-weight: 700; white-space: nowrap; }
.rt-hearts { color: #ff4f9a; letter-spacing: 2px; }
.rt-screen { position: relative; border: 4px solid #1d1530; box-shadow: 6px 6px 0 #12b5a6; background: #bfe9ff; line-height: 0; }
.rt-canvas { display: block; width: 100%; height: auto; background: #bfe9ff; }
.rt-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(21, 17, 31, .72); line-height: 1.5; }
.rt-overlay[hidden] { display: none; }
.rt-overlay-box { max-width: 420px; padding: 18px 20px; background: #fff8ef; border: 4px solid #1d1530; box-shadow: 8px 8px 0 #ff4f9a; text-align: center; color: #1d1530; }
.rt-overlay-title { margin: 0 0 6px; font-size: 24px; font-weight: 800; }
.rt-overlay-text { margin: 0 0 14px; font-size: 15px; }
.rt-controls { display: flex; justify-content: center; gap: 10px; margin-top: 14px; }
.rt-btn { padding: 10px 18px; background: #ffd23f; color: #1d1530; font: inherit; font-weight: 800; font-size: 18px; border: 3px solid #1d1530; box-shadow: 4px 4px 0 #1d1530; cursor: pointer; min-width: 64px; user-select: none; -webkit-user-select: none; touch-action: none; }
.rt-btn:hover { transform: translate(2px, 2px); box-shadow: 2px 2px 0 #1d1530; }
.rt-btn:active { transform: translate(4px, 4px); box-shadow: 0 0 0 #1d1530; }
.rt-btn:focus-visible { outline: 3px solid #12b5a6; outline-offset: 2px; }
.rt-overlay-btn { margin-top: 2px; }
@media (max-width: 560px) {
  .rt-title { font-size: 17px; }
  .rt-overlay-title { font-size: 20px; }
  .rt-overlay-box { padding: 14px; }
  .rt-btn { padding: 8px 14px; }
}
`;

/* ------------------------------------------------------------------ */
/* Game runtime: used in the playtest and copied into exported games    */
/* ------------------------------------------------------------------ */

class GameRuntime {
  static TILE = 40;
  static COLS = 20;
  static ROWS = 12;
  static W = 800;
  static H = 480;
  static EMPTY = 0;
  static GROUND = 1;
  static COIN = 2;
  static SPIKE = 3;
  static ENEMY = 4;
  static GOAL = 5;
  static START = 6;

  static THEMES = {
    sunny: {
      name: "Sunny",
      sky: "#9ad9ff", sky2: "#e7f7ff", hill: "#8fd6a5", hill2: "#6fc48c",
      cloud: "rgba(255,255,255,.85)", stars: false,
      ground: "#9b6b43", groundDark: "#7a5232", grass: "#63b35b",
      ink: "#1d1530", coin: "#ffd23f", coinDark: "#e0a800",
      spike: "#9a97b3", enemy: "#7b5cff", flag: "#ff4f9a",
    },
    night: {
      name: "Night",
      sky: "#171334", sky2: "#3a2a6a", hill: "#3b2f6b", hill2: "#2a2152",
      cloud: "rgba(255,255,255,.10)", stars: true,
      ground: "#4b3f72", groundDark: "#342b54", grass: "#7b5cff",
      ink: "#100c1f", coin: "#ffd23f", coinDark: "#e0a800",
      spike: "#b3a9c9", enemy: "#ff4f9a", flag: "#12b5a6",
    },
    candy: {
      name: "Candy",
      sky: "#ffd6ec", sky2: "#fff1f8", hill: "#ff8fb8", hill2: "#ff6fa5",
      cloud: "rgba(255,255,255,.85)", stars: false,
      ground: "#b56576", groundDark: "#8e4a59", grass: "#ffd23f",
      ink: "#3a1730", coin: "#ffd23f", coinDark: "#e0a800",
      spike: "#9a97b3", enemy: "#12b5a6", flag: "#7b5cff",
    },
  };

  static COLORS = ["#12b5a6", "#ff4f9a", "#ffd23f", "#7b5cff", "#ff8a3d", "#4f8cff"];

  static theme(name) {
    return GameRuntime.THEMES[name] || GameRuntime.THEMES.sunny;
  }

  static rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  static drawBackground(ctx, themeName, time = 0) {
    const t = GameRuntime.theme(themeName);
    const W = GameRuntime.W, H = GameRuntime.H;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, t.sky);
    g.addColorStop(1, t.sky2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    if (t.stars) {
      ctx.fillStyle = "rgba(255,255,255,.8)";
      for (let i = 0; i < 26; i++) {
        const sx = (i * 149 + 53) % W;
        const sy = (i * 71 + 19) % 230;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.7 + i));
        ctx.globalAlpha = 0.35 + tw * 0.55;
        ctx.fillRect(sx, sy, 3, 3);
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = t.cloud;
      const drift = (time * 8) % (W + 200);
      for (const [cx0, cy0, s] of [[120, 80, 1], [430, 50, 0.8], [690, 110, 1.1]]) {
        const cx = ((cx0 + drift) % (W + 200)) - 100;
        ctx.beginPath();
        ctx.arc(cx, cy0, 22 * s, 0, Math.PI * 2);
        ctx.arc(cx + 26 * s, cy0 - 10 * s, 28 * s, 0, Math.PI * 2);
        ctx.arc(cx + 58 * s, cy0, 22 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = t.hill2;
    ctx.beginPath();
    ctx.ellipse(170, H + 30, 290, 170, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = t.hill;
    ctx.beginPath();
    ctx.ellipse(640, H + 40, 330, 190, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  static drawCoin(ctx, cx, cy, themeName, time = 0) {
    const t = GameRuntime.theme(themeName);
    const squash = 0.55 + 0.45 * Math.abs(Math.cos(time * 3));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(squash, 1);
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fillStyle = t.coin;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = t.ink;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-2.5, -2.5, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.fill();
    ctx.restore();
  }

  static drawGroundTile(ctx, px, py, t, topOpen) {
    const T = GameRuntime.TILE;
    ctx.fillStyle = t.ground;
    ctx.fillRect(px, py, T, T);
    ctx.strokeStyle = t.groundDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py + 21);
    ctx.lineTo(px + T, py + 21);
    ctx.moveTo(px + 12, py + 21);
    ctx.lineTo(px + 12, py + T);
    ctx.moveTo(px + 28, py + 21);
    ctx.lineTo(px + 28, py + T);
    ctx.stroke();
    if (topOpen) {
      ctx.fillStyle = t.grass;
      ctx.fillRect(px, py, T, 11);
      ctx.beginPath();
      ctx.arc(px + 9, py + 4, 5, 0, Math.PI * 2);
      ctx.arc(px + 27, py + 6, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 1.5, py + 1.5, T - 3, T - 3);
  }

  static drawSpike(ctx, px, py, t) {
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 3;
    ctx.fillStyle = t.spike;
    for (let i = 0; i < 3; i++) {
      const x = px + 3 + i * 12;
      ctx.beginPath();
      ctx.moveTo(x, py + 37);
      ctx.lineTo(x + 6, py + 17);
      ctx.lineTo(x + 12, py + 37);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  static drawFlag(ctx, px, py, t, time = 0) {
    const T = GameRuntime.TILE;
    const wave = Math.sin(time * 5) * 3;
    const poleX = px + 13;
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(poleX, py + T - 5);
    ctx.lineTo(poleX, py + 4);
    ctx.lineTo(poleX + 19, py + 12 + wave);
    ctx.lineTo(poleX, py + 21);
    ctx.closePath();
    ctx.fillStyle = t.flag;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = t.ink;
    ctx.beginPath();
    ctx.ellipse(poleX, py + T - 4, 9, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  static drawEnemy(ctx, x, y, w, h, themeName, time = 0) {
    const t = GameRuntime.theme(themeName);
    const bob = Math.sin(time * 7) * 2;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.fillStyle = t.enemy;
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 3;
    GameRuntime.rr(ctx, 0, 0, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(w * 0.33, h * 0.4, 5, 0, Math.PI * 2);
    ctx.arc(w * 0.67, h * 0.4, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = t.ink;
    ctx.beginPath();
    ctx.arc(w * 0.37, h * 0.42, 2.3, 0, Math.PI * 2);
    ctx.arc(w * 0.71, h * 0.42, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.68, 5, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = t.ink;
    ctx.stroke();
    ctx.restore();
  }

  static drawPlayerSprite(ctx, x, y, w, h, color, themeName, facing = 1, time = 0) {
    const t = GameRuntime.theme(themeName);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 3;
    GameRuntime.rr(ctx, 0, 0, w, h, 9);
    ctx.fill();
    ctx.stroke();
    const look = facing * 2;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(w * 0.33, h * 0.36, 5, 0, Math.PI * 2);
    ctx.arc(w * 0.67, h * 0.36, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = t.ink;
    ctx.beginPath();
    ctx.arc(w * 0.33 + look, h * 0.37, 2.3, 0, Math.PI * 2);
    ctx.arc(w * 0.67 + look, h * 0.37, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.62, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  static drawStartMarker(ctx, px, py, themeName, color) {
    const t = GameRuntime.theme(themeName);
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,.62)";
    GameRuntime.rr(ctx, px + 4, py + 5, 32, 32, 8);
    ctx.fill();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color || GameRuntime.COLORS[0];
    GameRuntime.rr(ctx, px + 12, py + 10, 16, 22, 5);
    ctx.fill();
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(px + 17, py + 18, 1.8, 0, Math.PI * 2);
    ctx.arc(px + 23, py + 18, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  static drawWorld(ctx, level, themeName, opts = {}) {
    const T = GameRuntime.TILE;
    const t = GameRuntime.theme(themeName);
    const time = opts.time || 0;
    const collected = opts.collected || null;
    const editor = Boolean(opts.editor);
    const playerColor = opts.playerColor || GameRuntime.COLORS[0];
    for (let y = 0; y < GameRuntime.ROWS; y++) {
      for (let x = 0; x < GameRuntime.COLS; x++) {
        const kind = level[y][x];
        if (!kind) continue;
        const px = x * T, py = y * T;
        if (kind === GameRuntime.GROUND) {
          const above = y > 0 ? level[y - 1][x] : 0;
          GameRuntime.drawGroundTile(ctx, px, py, t, above !== GameRuntime.GROUND);
        } else if (kind === GameRuntime.COIN) {
          if (!editor && collected && collected.has(x + "," + y)) continue;
          GameRuntime.drawCoin(ctx, px + 20, py + 20, themeName, editor ? 0 : time);
        } else if (kind === GameRuntime.SPIKE) {
          GameRuntime.drawSpike(ctx, px, py, t);
        } else if (kind === GameRuntime.GOAL) {
          GameRuntime.drawFlag(ctx, px, py, t, editor ? 0 : time);
        } else if (kind === GameRuntime.ENEMY) {
          if (editor) GameRuntime.drawEnemy(ctx, px + 6, py + 12, 28, 28, themeName, 0);
        } else if (kind === GameRuntime.START) {
          if (editor) GameRuntime.drawStartMarker(ctx, px, py, themeName, playerColor);
        }
      }
    }
  }

  static drawIcon(ctx, kind, themeName, playerColor) {
    const t = GameRuntime.theme(themeName);
    if (kind === -1) {
      ctx.strokeStyle = t.ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(9, 9);
      ctx.lineTo(31, 31);
      ctx.moveTo(31, 9);
      ctx.lineTo(9, 31);
      ctx.stroke();
    } else if (kind === GameRuntime.START) {
      GameRuntime.drawStartMarker(ctx, 0, 0, themeName, playerColor);
    } else if (kind === GameRuntime.GROUND) {
      GameRuntime.drawGroundTile(ctx, 0, 0, t, true);
    } else if (kind === GameRuntime.COIN) {
      GameRuntime.drawCoin(ctx, 20, 20, themeName, 0);
    } else if (kind === GameRuntime.SPIKE) {
      GameRuntime.drawSpike(ctx, 0, 0, t);
    } else if (kind === GameRuntime.ENEMY) {
      GameRuntime.drawEnemy(ctx, 6, 8, 28, 28, themeName, 0);
    } else if (kind === GameRuntime.GOAL) {
      GameRuntime.drawFlag(ctx, 0, 0, t, 0);
    }
  }

  constructor(root, data, opts = {}) {
    this.root = root;
    this.data = this.normalize(data);
    this.autoStart = opts.autoStart !== false;
    this.onExit = typeof opts.onExit === "function" ? opts.onExit : null;
    this.TILE = GameRuntime.TILE;
    this.COLS = GameRuntime.COLS;
    this.ROWS = GameRuntime.ROWS;
    this.W = GameRuntime.W;
    this.H = GameRuntime.H;
    this.pw = 26;
    this.ph = 34;
    this.ew = 28;
    this.eh = 28;
    this.keys = { left: false, right: false, jump: false };
    this.jumpBuffer = 0;
    this.coyote = 0;
    this.onGround = false;
    this.player = { x: 0, y: 0, vx: 0, vy: 0, w: this.pw, h: this.ph, facing: 1, color: this.data.playerColor };
    this.hearts = 3;
    this.levelIndex = 0;
    this.coins = 0;
    this.coinTotal = 0;
    this.collected = new Set();
    this.enemies = [];
    this.deadEnemies = [];
    this.time = 0;
    this.acc = 0;
    this.lastTime = 0;
    this.raf = 0;
    this.running = false;
    this.hurtFlash = 0;
    this.invuln = 0;
    this.audio = null;
    this.overlayOpen = false;
    this.overlayAction = null;
    this.boundFrame = (now) => this.frame(now);
    this.keyDownHandler = (e) => this.onKeyDown(e);
    this.keyUpHandler = (e) => this.onKeyUp(e);
    this.blurHandler = () => this.releaseKeys();
    this.buildDom();
    this.bindEvents();
    this.loadLevel(0);
    this.draw();
    this.updateHud();
    if (this.autoStart) {
      this.start();
    } else {
      this.showStartOverlay();
    }
  }

  normalize(raw) {
    const R = GameRuntime;
    const src = raw && typeof raw === "object" ? raw : {};
    const out = {
      version: 1,
      title: "My Game",
      theme: "sunny",
      playerColor: R.COLORS[0],
      physics: { speed: 230, jump: 560, gravity: 1600, enemySpeed: 65 },
      levels: [],
    };
    if (typeof src.title === "string" && src.title.trim()) out.title = src.title.trim().slice(0, 40);
    if (R.THEMES[src.theme]) out.theme = src.theme;
    if (typeof src.playerColor === "string" && /^#[0-9a-fA-F]{6}$/.test(src.playerColor)) out.playerColor = src.playerColor;
    const p = src.physics && typeof src.physics === "object" ? src.physics : {};
    const num = (v, lo, hi, fb) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb;
    };
    out.physics = {
      speed: num(p.speed, 150, 340, 230),
      jump: num(p.jump, 380, 700, 560),
      gravity: num(p.gravity, 900, 2200, 1600),
      enemySpeed: num(p.enemySpeed, 30, 140, 65),
    };
    const levels = Array.isArray(src.levels) ? src.levels.slice(0, 8) : [];
    for (const lv of levels) {
      const tilesIn = lv && Array.isArray(lv.tiles) ? lv.tiles : null;
      if (!tilesIn) continue;
      const tiles = [];
      for (let y = 0; y < R.ROWS; y++) {
        const row = [];
        for (let x = 0; x < R.COLS; x++) {
          const v = Array.isArray(tilesIn[y]) ? Number(tilesIn[y][x]) : 0;
          row.push(Number.isInteger(v) && v >= 0 && v <= 6 ? v : 0);
        }
        tiles.push(row);
      }
      out.levels.push({ tiles });
    }
    if (!out.levels.length) {
      const tiles = Array.from({ length: R.ROWS }, () => Array(R.COLS).fill(0));
      for (let x = 0; x < R.COLS; x++) tiles[R.ROWS - 1][x] = R.GROUND;
      tiles[R.ROWS - 2][2] = R.START;
      out.levels.push({ tiles });
    }
    return out;
  }

  buildDom() {
    const root = this.root;
    root.innerHTML = "";
    root.classList.add("rt");

    const hud = document.createElement("div");
    hud.className = "rt-hud";
    const title = document.createElement("strong");
    title.className = "rt-title";
    title.textContent = this.data.title;
    const stats = document.createElement("div");
    stats.className = "rt-stats";
    this.coinsEl = document.createElement("span");
    this.coinsEl.className = "rt-pill";
    this.levelEl = document.createElement("span");
    this.levelEl.className = "rt-pill";
    this.heartsEl = document.createElement("span");
    this.heartsEl.className = "rt-pill rt-hearts";
    stats.append(this.coinsEl, this.levelEl, this.heartsEl);
    hud.append(title, stats);

    const screen = document.createElement("div");
    screen.className = "rt-screen";
    this.canvas = document.createElement("canvas");
    this.canvas.className = "rt-canvas";
    this.canvas.width = GameRuntime.W;
    this.canvas.height = GameRuntime.H;
    this.canvas.setAttribute("aria-label", this.data.title + " game");
    this.ctx = this.canvas.getContext("2d");
    this.overlay = document.createElement("div");
    this.overlay.className = "rt-overlay";
    this.overlay.hidden = true;
    const box = document.createElement("div");
    box.className = "rt-overlay-box";
    this.overlayTitle = document.createElement("h2");
    this.overlayTitle.className = "rt-overlay-title";
    this.overlayText = document.createElement("p");
    this.overlayText.className = "rt-overlay-text";
    this.overlayBtn = document.createElement("button");
    this.overlayBtn.className = "rt-btn rt-overlay-btn";
    this.overlayBtn.type = "button";
    this.overlayBtn.addEventListener("click", () => this.onOverlayClick());
    box.append(this.overlayTitle, this.overlayText, this.overlayBtn);
    this.overlay.append(box);
    screen.append(this.canvas, this.overlay);

    const controls = document.createElement("div");
    controls.className = "rt-controls";
    const leftBtn = document.createElement("button");
    leftBtn.type = "button";
    leftBtn.className = "rt-btn";
    leftBtn.textContent = "◀";
    leftBtn.setAttribute("aria-label", "Move left");
    const jumpBtn = document.createElement("button");
    jumpBtn.type = "button";
    jumpBtn.className = "rt-btn";
    jumpBtn.textContent = "▲";
    jumpBtn.setAttribute("aria-label", "Jump");
    const rightBtn = document.createElement("button");
    rightBtn.type = "button";
    rightBtn.className = "rt-btn";
    rightBtn.textContent = "▶";
    rightBtn.setAttribute("aria-label", "Move right");
    this.bindHold(leftBtn, "left");
    this.bindHold(jumpBtn, "jump");
    this.bindHold(rightBtn, "right");
    controls.append(leftBtn, jumpBtn, rightBtn);

    root.append(hud, screen, controls);
  }

  bindHold(el, key) {
    const press = (e) => {
      e.preventDefault();
      this.keys[key] = true;
      if (key === "jump") this.jumpBuffer = 0.14;
      this.ensureAudio();
    };
    const release = (e) => {
      if (e) e.preventDefault();
      this.keys[key] = false;
    };
    el.addEventListener("pointerdown", press);
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("pointerleave", release);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        press(e);
      }
    });
    el.addEventListener("keyup", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        release(e);
      }
    });
  }

  bindEvents() {
    window.addEventListener("keydown", this.keyDownHandler);
    window.addEventListener("keyup", this.keyUpHandler);
    window.addEventListener("blur", this.blurHandler);
  }

  onKeyDown(e) {
    const k = e.key ? e.key.toLowerCase() : "";
    if (k === "arrowleft" || k === "a") {
      this.keys.left = true;
      e.preventDefault();
    } else if (k === "arrowright" || k === "d") {
      this.keys.right = true;
      e.preventDefault();
    } else if (k === "arrowup" || k === "w" || k === " " || e.code === "Space") {
      e.preventDefault();
      if (!this.keys.jump) this.jumpBuffer = 0.14;
      this.keys.jump = true;
    } else if (k === "enter" && this.overlayOpen) {
      e.preventDefault();
      this.onOverlayClick();
    }
    this.ensureAudio();
  }

  onKeyUp(e) {
    const k = e.key ? e.key.toLowerCase() : "";
    if (k === "arrowleft" || k === "a") this.keys.left = false;
    else if (k === "arrowright" || k === "d") this.keys.right = false;
    else if (k === "arrowup" || k === "w" || k === " " || e.code === "Space") this.keys.jump = false;
  }

  releaseKeys() {
    this.keys.left = false;
    this.keys.right = false;
    this.keys.jump = false;
  }

  ensureAudio() {
    if (this.audio) {
      if (this.audio.state === "suspended" && this.audio.resume) {
        try { this.audio.resume(); } catch { /* ignore */ }
      }
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.audio = new AC();
    } catch {
      this.audio = null;
    }
  }

  blip(kind) {
    if (!this.audio) return;
    try {
      const ctx = this.audio;
      const notes = {
        jump: [[520, 0.08]],
        coin: [[880, 0.06], [1320, 0.08]],
        stomp: [[300, 0.05], [500, 0.07]],
        hurt: [[190, 0.14], [110, 0.2]],
        win: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.18]],
      }[kind];
      if (!notes) return;
      let t = ctx.currentTime;
      for (const [freq, dur] of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === "hurt" ? "sawtooth" : "square";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.06, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
        t += dur * 0.85;
      }
    } catch {
      /* sound is optional */
    }
  }

  loadLevel(index) {
    const R = GameRuntime;
    const T = this.TILE;
    this.levelIndex = Math.max(0, Math.min(index, this.data.levels.length - 1));
    const raw = this.data.levels[this.levelIndex].tiles;
    this.level = raw.map((row) => row.slice());
    this.collected = new Set();
    this.enemies = [];
    this.deadEnemies = [];
    this.coins = 0;
    this.coinTotal = 0;
    let spawn = null;
    for (let y = 0; y < this.ROWS; y++) {
      for (let x = 0; x < this.COLS; x++) {
        const kind = this.level[y][x];
        if (kind === R.COIN) {
          this.coinTotal++;
        } else if (kind === R.ENEMY) {
          this.level[y][x] = R.EMPTY;
          this.enemies.push({ x: x * T + 6, y: y * T + 12, w: this.ew, h: this.eh, dir: -1, alive: true });
        } else if (kind === R.START) {
          this.level[y][x] = R.EMPTY;
          if (!spawn) spawn = { x: x * T + (T - this.pw) / 2, y: y * T + T - this.ph };
        }
      }
    }
    if (!spawn) spawn = { x: T + (T - this.pw) / 2, y: (this.ROWS - 2) * T + T - this.ph };
    this.spawn = spawn;
    const p = this.player;
    p.x = spawn.x;
    p.y = spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.facing = 1;
    p.color = this.data.playerColor;
    this.jumpBuffer = 0;
    this.coyote = 0;
    this.onGround = false;
    this.time = 0;
    this.hurtFlash = 0;
    this.invuln = 0;
    this.updateHud();
  }

  solidTile(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.COLS || ty >= this.ROWS) return false;
    return this.level[ty][tx] === GameRuntime.GROUND;
  }

  solidAtPixel(px, py) {
    return this.solidTile(Math.floor(px / this.TILE), Math.floor(py / this.TILE));
  }

  overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  updateHud() {
    if (!this.coinsEl) return;
    this.coinsEl.textContent = "Coins " + this.coins + "/" + this.coinTotal;
    this.levelEl.textContent = "Level " + (this.levelIndex + 1) + "/" + this.data.levels.length;
    const full = Math.max(0, Math.min(3, this.hearts));
    this.heartsEl.textContent = "♥".repeat(full) + "♡".repeat(3 - full);
    this.heartsEl.setAttribute("aria-label", this.hearts + " hearts left");
  }

  frame(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.acc += dt;
    const step = 1 / 120;
    let guard = 0;
    while (this.acc >= step && guard < 10) {
      this.update(step);
      this.acc -= step;
      guard++;
      if (!this.running) break;
    }
    this.draw();
    if (this.running) this.raf = requestAnimationFrame(this.boundFrame);
  }

  resume() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.acc = 0;
    this.raf = requestAnimationFrame(this.boundFrame);
  }

  start() {
    this.hearts = 3;
    this.hideOverlay();
    this.loadLevel(0);
    this.updateHud();
    this.resume();
  }

  showOverlay(title, text, buttonLabel, action) {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.overlayOpen = true;
    this.overlayTitle.textContent = title;
    this.overlayText.textContent = text;
    this.overlayBtn.textContent = buttonLabel;
    this.overlayAction = action;
    this.overlay.hidden = false;
    this.releaseKeys();
  }

  hideOverlay() {
    this.overlay.hidden = true;
    this.overlayOpen = false;
    this.overlayAction = null;
  }

  onOverlayClick() {
    const action = this.overlayAction;
    if (!action) return;
    this.ensureAudio();
    this.hideOverlay();
    action();
  }

  showStartOverlay() {
    this.draw();
    this.showOverlay(
      this.data.title,
      "Use the arrow keys or WASD to move and jump. Grab coins, dodge spikes and enemies, and reach the flag!",
      "▶ Start",
      () => this.start()
    );
  }

  update(dt) {
    if (!this.running || this.overlayOpen) return;
    const R = GameRuntime;
    const T = this.TILE;
    const p = this.player;
    const ph = this.data.physics;
    this.time += dt;
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);

    const dir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    if (dir !== 0) p.facing = dir;
    p.vx = dir * ph.speed;

    if (this.onGround) this.coyote = 0.09;
    else this.coyote = Math.max(0, this.coyote - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      p.vy = -ph.jump;
      this.onGround = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.blip("jump");
    }
    if (!this.keys.jump && p.vy < -ph.jump * 0.45) p.vy = -ph.jump * 0.45;
    p.vy = Math.min(p.vy + ph.gravity * dt, 1000);

    // Move horizontally, then resolve against ground tiles.
    p.x += p.vx * dt;
    {
      const top = Math.floor(p.y / T);
      const bottom = Math.floor((p.y + p.h - 1) / T);
      if (p.vx > 0) {
        const tx = Math.floor((p.x + p.w - 1) / T);
        for (let ty = top; ty <= bottom; ty++) {
          if (this.solidTile(tx, ty)) {
            p.x = tx * T - p.w;
            p.vx = 0;
            break;
          }
        }
      } else if (p.vx < 0) {
        const tx = Math.floor(p.x / T);
        for (let ty = top; ty <= bottom; ty++) {
          if (this.solidTile(tx, ty)) {
            p.x = (tx + 1) * T;
            p.vx = 0;
            break;
          }
        }
      }
    }
    if (p.x < 0) p.x = 0;
    if (p.x > this.W - p.w) p.x = this.W - p.w;

    // Move vertically, then resolve.
    p.y += p.vy * dt;
    this.onGround = false;
    {
      const left = Math.floor(p.x / T);
      const right = Math.floor((p.x + p.w - 1) / T);
      if (p.vy > 0) {
        const ty = Math.floor((p.y + p.h) / T);
        for (let tx = left; tx <= right; tx++) {
          if (this.solidTile(tx, ty)) {
            p.y = ty * T - p.h;
            p.vy = 0;
            this.onGround = true;
            break;
          }
        }
      } else if (p.vy < 0) {
        const ty = Math.floor(p.y / T);
        for (let tx = left; tx <= right; tx++) {
          if (this.solidTile(tx, ty)) {
            p.y = (ty + 1) * T;
            p.vy = 0;
            break;
          }
        }
      }
    }
    if (p.y < 0) {
      p.y = 0;
      if (p.vy < 0) p.vy = 0;
    }
    if (p.y > this.H + 80) {
      this.hurt();
      return;
    }

    // Coins, spikes and the goal flag use simple box overlap.
    const left = Math.floor(p.x / T);
    const right = Math.floor((p.x + p.w - 1) / T);
    const top = Math.floor(p.y / T);
    const bottom = Math.floor((p.y + p.h - 1) / T);
    for (let ty = top; ty <= bottom; ty++) {
      for (let tx = left; tx <= right; tx++) {
        if (tx < 0 || ty < 0 || tx >= this.COLS || ty >= this.ROWS) continue;
        const kind = this.level[ty][tx];
        if (kind === R.COIN) {
          const key = tx + "," + ty;
          if (!this.collected.has(key) && this.overlap(p, { x: tx * T + 8, y: ty * T + 8, w: 24, h: 24 })) {
            this.collected.add(key);
            this.coins++;
            this.blip("coin");
            this.updateHud();
          }
        } else if (kind === R.SPIKE) {
          if (this.overlap(p, { x: tx * T + 8, y: ty * T + 20, w: 24, h: 20 })) {
            this.hurt();
            return;
          }
        } else if (kind === R.GOAL) {
          if (this.overlap(p, { x: tx * T + 8, y: ty * T + 4, w: 24, h: 36 })) {
            this.completeLevel();
            return;
          }
        }
      }
    }

    // Enemies patrol left and right on their platform.
    const speed = ph.enemySpeed;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const nx = e.x + e.dir * speed * dt;
      const probeX = e.dir > 0 ? nx + e.w + 1 : nx - 1;
      const wall = this.solidAtPixel(probeX, e.y + e.h / 2);
      const floor = this.solidAtPixel(probeX, e.y + e.h + 2);
      if (wall || !floor) {
        e.dir = -e.dir;
      } else {
        e.x = nx;
      }
    }
    for (const e of this.enemies) {
      if (!e.alive || !this.overlap(p, e)) continue;
      const stomping = p.vy > 60 && (p.y + p.h - e.y) < 24;
      if (stomping) {
        e.alive = false;
        p.vy = -ph.jump * 0.55;
        this.deadEnemies.push({ x: e.x, y: e.y, t: 0 });
        this.blip("stomp");
      } else {
        this.hurt();
        return;
      }
    }
    for (const d of this.deadEnemies) d.t += dt;
    if (this.deadEnemies.length) this.deadEnemies = this.deadEnemies.filter((d) => d.t < 0.35);
  }

  hurt() {
    if (this.invuln > 0 || this.overlayOpen) return;
    this.hearts -= 1;
    this.blip("hurt");
    if (this.hearts <= 0) {
      this.hearts = 0;
      this.updateHud();
      this.showOverlay("Game over", "Ouch! You ran out of hearts.", "Try again", () => this.start());
      return;
    }
    this.updateHud();
    this.loadLevel(this.levelIndex);
    this.hurtFlash = 0.4;
    this.invuln = 1.2;
    this.updateHud();
  }

  completeLevel() {
    this.blip("win");
    if (this.levelIndex >= this.data.levels.length - 1) {
      this.showOverlay("You win!", "You beat every level. Nice work!", "Play again", () => this.start());
    } else {
      const next = this.levelIndex + 1;
      this.showOverlay("Level complete!", "Ready for the next one?", "Next level →", () => {
        this.loadLevel(next);
        this.resume();
      });
    }
  }

  draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    GameRuntime.drawBackground(ctx, this.data.theme, this.time);
    GameRuntime.drawWorld(ctx, this.level, this.data.theme, { time: this.time, collected: this.collected });
    for (const d of this.deadEnemies) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - d.t / 0.35);
      GameRuntime.drawEnemy(ctx, d.x, d.y, this.ew, this.eh, this.data.theme, this.time);
      ctx.restore();
    }
    for (const e of this.enemies) {
      if (e.alive) GameRuntime.drawEnemy(ctx, e.x, e.y, e.w, e.h, this.data.theme, this.time);
    }
    const p = this.player;
    const blinking = this.hurtFlash > 0 || (this.invuln > 0 && Math.floor(this.time * 20) % 2 === 0);
    if (!blinking) {
      GameRuntime.drawPlayerSprite(ctx, p.x, p.y, p.w, p.h, p.color, this.data.theme, p.facing, this.time);
    }
    if (this.hurtFlash > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(255,79,154," + Math.min(0.35, this.hurtFlash) + ")";
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.restore();
    }
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    window.removeEventListener("keydown", this.keyDownHandler);
    window.removeEventListener("keyup", this.keyUpHandler);
    window.removeEventListener("blur", this.blurHandler);
    if (this.audio) {
      try { this.audio.close(); } catch { /* ignore */ }
      this.audio = null;
    }
    this.root.innerHTML = "";
    this.root.classList.remove("rt");
  }
}

/* ------------------------------------------------------------------ */
/* Editor                                                              */
/* ------------------------------------------------------------------ */

(function editorApp() {
  const R = GameRuntime;
  const T = R.TILE;
  const COLS = R.COLS;
  const ROWS = R.ROWS;
  const ERASE = -1;
  const TOOLS = [
    { id: R.START, name: "Player" },
    { id: R.GROUND, name: "Ground" },
    { id: R.COIN, name: "Coin" },
    { id: R.SPIKE, name: "Spike" },
    { id: R.ENEMY, name: "Enemy" },
    { id: R.GOAL, name: "Flag" },
    { id: ERASE, name: "Erase" },
  ];
  const DEMO_ROWS = [
    "....................",
    "....................",
    "..............o.o...",
    ".............#####..",
    ".....o.o............",
    "....#####...........",
    "....................",
    "..P.................",
    "....................",
    "....................",
    ".....^.....e...o...F",
    "####################",
  ];
  const DEMO_CHARS = { ".": R.EMPTY, "#": R.GROUND, "o": R.COIN, "^": R.SPIKE, "e": R.ENEMY, "F": R.GOAL, "P": R.START };

  const state = {
    game: null,
    levelIndex: 0,
    tool: R.GROUND,
    hover: null,
    painting: false,
    erasing: false,
    runtime: null,
    autosaveTimer: 0,
  };

  function blankLevel() {
    const tiles = Array.from({ length: ROWS }, () => Array(COLS).fill(R.EMPTY));
    for (let x = 0; x < COLS; x++) tiles[ROWS - 1][x] = R.GROUND;
    tiles[ROWS - 2][2] = R.START;
    return { tiles };
  }

  function parseRows(rows) {
    const tiles = [];
    for (let y = 0; y < ROWS; y++) {
      const row = [];
      const line = rows[y] || "";
      for (let x = 0; x < COLS; x++) {
        row.push(DEMO_CHARS[line[x]] !== undefined ? DEMO_CHARS[line[x]] : R.EMPTY);
      }
      tiles.push(row);
    }
    return { tiles };
  }

  function demoGame() {
    return sanitizeGame({
      title: "Mole Patrol Demo",
      theme: "sunny",
      playerColor: R.COLORS[0],
      physics: { speed: 230, jump: 560, gravity: 1600, enemySpeed: 65 },
      levels: [parseRows(DEMO_ROWS)],
    });
  }

  function blankGame() {
    return sanitizeGame({
      title: "My First Game",
      theme: "sunny",
      playerColor: R.COLORS[0],
      physics: { speed: 230, jump: 560, gravity: 1600, enemySpeed: 65 },
      levels: [blankLevel()],
    });
  }

  function sanitizeGame(raw) {
    if (!raw || typeof raw !== "object") throw new Error("That is not a game file.");
    const levelsIn = Array.isArray(raw.levels) ? raw.levels.slice(0, 5) : [];
    const levels = [];
    for (const lv of levelsIn) {
      const src = lv && Array.isArray(lv.tiles) ? lv.tiles : null;
      if (!src) continue;
      const tiles = [];
      for (let y = 0; y < ROWS; y++) {
        const row = [];
        for (let x = 0; x < COLS; x++) {
          const v = Array.isArray(src[y]) ? Number(src[y][x]) : 0;
          row.push(Number.isInteger(v) && v >= 0 && v <= 6 ? v : 0);
        }
        tiles.push(row);
      }
      levels.push({ tiles });
    }
    if (!levels.length) throw new Error("That file has no levels in it.");
    const phys = raw.physics && typeof raw.physics === "object" ? raw.physics : {};
    const clamp = (v, lo, hi, fb) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb;
    };
    const title = typeof raw.title === "string" && raw.title.trim() ? raw.title.trim().slice(0, 40) : "My Game";
    return {
      version: 1,
      title,
      theme: R.THEMES[raw.theme] ? raw.theme : "sunny",
      playerColor: /^#[0-9a-fA-F]{6}$/.test(String(raw.playerColor)) ? String(raw.playerColor) : R.COLORS[0],
      physics: {
        speed: clamp(phys.speed, 150, 340, 230),
        jump: clamp(phys.jump, 380, 700, 560),
        gravity: clamp(phys.gravity, 900, 2200, 1600),
        enemySpeed: clamp(phys.enemySpeed, 30, 140, 65),
      },
      levels,
    };
  }

  const $ = (id) => document.getElementById(id);
  const canvas = $("editor-canvas");
  const ctx = canvas.getContext("2d");

  // Inject the runtime CSS once so the playtest looks like an exported game.
  function ensureRuntimeCss() {
    if ($("rt-style")) return;
    const style = document.createElement("style");
    style.id = "rt-style";
    style.textContent = RUNTIME_CSS;
    document.head.append(style);
  }

  function scheduleSave() {
    clearTimeout(state.autosaveTimer);
    state.autosaveTimer = setTimeout(() => {
      try {
        localStorage.setItem("2haks-maker-autosave", JSON.stringify(state.game));
      } catch {
        /* saving locally is optional */
      }
    }, 250);
  }

  function currentLevel() {
    return state.game.levels[state.levelIndex];
  }

  function levelHas(kind) {
    const tiles = currentLevel().tiles;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (tiles[y][x] === kind) return true;
      }
    }
    return false;
  }

  function renderPalette() {
    const wrap = $("palette");
    wrap.replaceChildren();
    for (const tool of TOOLS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tool" + (state.tool === tool.id ? " active" : "");
      btn.setAttribute("aria-pressed", state.tool === tool.id ? "true" : "false");
      btn.title = tool.name;
      const icon = document.createElement("canvas");
      icon.width = 40;
      icon.height = 40;
      const ictx = icon.getContext("2d");
      if (ictx) R.drawIcon(ictx, tool.id, state.game.theme, state.game.playerColor);
      const label = document.createElement("span");
      label.textContent = tool.name;
      btn.append(icon, label);
      btn.addEventListener("click", () => {
        state.tool = tool.id;
        renderPalette();
      });
      wrap.append(btn);
    }
  }

  function renderLevelTabs() {
    const wrap = $("level-tabs");
    wrap.replaceChildren();
    state.game.levels.forEach((_, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tab" + (i === state.levelIndex ? " active" : "");
      btn.textContent = "Level " + (i + 1);
      btn.setAttribute("aria-pressed", i === state.levelIndex ? "true" : "false");
      btn.addEventListener("click", () => {
        if (state.levelIndex === i) return;
        state.levelIndex = i;
        renderLevelTabs();
        renderEditor();
      });
      wrap.append(btn);
    });
    $("add-level").disabled = state.game.levels.length >= 5;
    $("del-level").disabled = state.game.levels.length <= 1;
  }

  function renderEditor() {
    if (!ctx) return;
    const theme = state.game.theme;
    R.drawBackground(ctx, theme, 0);
    R.drawWorld(ctx, currentLevel().tiles, theme, {
      editor: true,
      playerColor: state.game.playerColor,
    });

    ctx.save();
    ctx.strokeStyle = "rgba(29, 21, 48, .14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= COLS; x++) {
      ctx.moveTo(x * T + 0.5, 0);
      ctx.lineTo(x * T + 0.5, R.H);
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.moveTo(0, y * T + 0.5);
      ctx.lineTo(R.W, y * T + 0.5);
    }
    ctx.stroke();

    if (state.hover) {
      const px = state.hover.x * T;
      const py = state.hover.y * T;
      ctx.fillStyle = "rgba(255, 255, 255, .25)";
      ctx.fillRect(px, py, T, T);
      ctx.strokeStyle = state.tool === ERASE ? "#ff4f9a" : "#12b5a6";
      ctx.lineWidth = 4;
      ctx.strokeRect(px + 2, py + 2, T - 4, T - 4);
    }
    ctx.restore();

    const hint = $("editor-hint");
    if (!levelHas(R.START)) hint.textContent = "This level needs a Player start — pick Player and click a spot.";
    else if (!levelHas(R.GOAL)) hint.textContent = "Tip: add a Flag so this level can be won.";
    else hint.textContent = "Click or drag to draw. Right-click to erase. Click Play to test your game.";
  }

  function syncSettings() {
    const g = state.game;
    $("game-title").value = g.title;
    const themeSelect = $("theme-select");
    themeSelect.replaceChildren();
    for (const [id, theme] of Object.entries(R.THEMES)) {
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = theme.name;
      themeSelect.append(opt);
    }
    themeSelect.value = g.theme;
    const colorRow = $("color-row");
    colorRow.replaceChildren();
    for (const color of R.COLORS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "swatch" + (g.playerColor === color ? " active" : "");
      btn.style.background = color;
      btn.setAttribute("aria-label", "Character colour " + color);
      btn.setAttribute("aria-pressed", g.playerColor === color ? "true" : "false");
      btn.addEventListener("click", () => {
        state.game.playerColor = color;
        syncSettings();
        renderPalette();
        renderEditor();
        scheduleSave();
      });
      colorRow.append(btn);
    }
    const ranges = [
      ["speed", "speed", "speed-out"],
      ["jump", "jump", "jump-out"],
      ["gravity", "gravity", "gravity-out"],
      ["enemy", "enemySpeed", "enemy-out"],
    ];
    for (const [inputId, key, outId] of ranges) {
      const input = $(inputId);
      input.value = g.physics[key];
      $(outId).textContent = String(g.physics[key]);
    }
  }

  function setGame(game, keepLevel) {
    state.game = sanitizeGame(game);
    if (!keepLevel) state.levelIndex = 0;
    state.levelIndex = Math.min(state.levelIndex, state.game.levels.length - 1);
    state.hover = null;
    state.painting = false;
    syncSettings();
    renderPalette();
    renderLevelTabs();
    renderEditor();
    scheduleSave();
  }

  function cellFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * COLS);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * ROWS);
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
    return { x, y };
  }

  function paintCell(cell, erase) {
    if (!cell) return;
    const tiles = currentLevel().tiles;
    const current = tiles[cell.y][cell.x];
    if (erase || state.tool === ERASE) {
      if (current === R.EMPTY) return;
      tiles[cell.y][cell.x] = R.EMPTY;
    } else {
      const tool = state.tool;
      if (current === tool) return;
      if (tool === R.START) {
        for (let y = 0; y < ROWS; y++) {
          for (let x = 0; x < COLS; x++) {
            if (tiles[y][x] === R.START) tiles[y][x] = R.EMPTY;
          }
        }
      }
      tiles[cell.y][cell.x] = tool;
    }
    scheduleSave();
  }

  function bindCanvas() {
    canvas.addEventListener("pointerdown", (e) => {
      const erase = e.button === 2;
      state.painting = true;
      state.erasing = erase;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      const cell = cellFromEvent(e);
      state.hover = cell;
      paintCell(cell, erase);
      renderEditor();
    });
    canvas.addEventListener("pointermove", (e) => {
      const cell = cellFromEvent(e);
      state.hover = cell;
      if (state.painting) paintCell(cell, state.erasing);
      renderEditor();
    });
    const endPaint = () => {
      state.painting = false;
      state.erasing = false;
    };
    canvas.addEventListener("pointerup", endPaint);
    canvas.addEventListener("pointercancel", endPaint);
    canvas.addEventListener("pointerleave", () => {
      if (!state.painting) {
        state.hover = null;
        renderEditor();
      }
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  function download(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function escapeHtml(text) {
    return String(text)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function slugify(text) {
    const slug = String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
    return slug || "my-game";
  }

  function buildStandaloneHtml(game) {
    const data = sanitizeGame(game);
    const json = JSON.stringify(data).replace(/</g, "\\u003c");
    const title = escapeHtml(data.title);
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
${RUNTIME_CSS}
html, body { background: #fff8ef; }
body { margin: 0; color: #1d1530; font-family: Inter, system-ui, -apple-system, "Segoe UI", sans-serif; }
.rt-page { max-width: 900px; margin: 0 auto; padding: 24px 16px 56px; }
.rt-page h1 { margin: 0 0 16px; font-size: clamp(28px, 6vw, 42px); font-weight: 800; overflow-wrap: anywhere; }
.rt-credit { margin-top: 20px; font-size: 14px; color: #5d5470; }
.rt-credit a { color: #1d1530; }
<\/style>
</head>
<body>
<main class="rt-page">
  <h1>${title}</h1>
  <div id="game"></div>
  <p class="rt-credit">Made with <a href="https://maker.2haks.xyz">2haks Game Maker</a> — no AI needed.</p>
</main>
<script>
const GAME = ${json};
${GameRuntime.toString()}
new GameRuntime(document.getElementById("game"), GAME, { autoStart: false });
<\/script>
</body>
</html>
`;
  }

  function stopPlaytest() {
    if (state.runtime) {
      state.runtime.destroy();
      state.runtime = null;
    }
    $("playtest-section").hidden = true;
    $("editor-section").hidden = false;
    renderEditor();
  }

  function startPlaytest() {
    ensureRuntimeCss();
    const game = sanitizeGame(state.game);
    $("editor-section").hidden = true;
    $("playtest-section").hidden = false;
    const root = $("playtest-root");
    if (state.runtime) state.runtime.destroy();
    state.runtime = new GameRuntime(root, game, { autoStart: true });
    $("playtest-section").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function bindControls() {
    $("game-title").addEventListener("input", (e) => {
      state.game.title = e.target.value.slice(0, 40);
      scheduleSave();
    });
    $("theme-select").addEventListener("change", (e) => {
      state.game.theme = e.target.value;
      renderPalette();
      renderEditor();
      scheduleSave();
    });
    const ranges = [
      ["speed", "speed", "speed-out"],
      ["jump", "jump", "jump-out"],
      ["gravity", "gravity", "gravity-out"],
      ["enemy", "enemySpeed", "enemy-out"],
    ];
    for (const [inputId, key, outId] of ranges) {
      $(inputId).addEventListener("input", (e) => {
        state.game.physics[key] = Number(e.target.value);
        $(outId).textContent = String(e.target.value);
        scheduleSave();
      });
    }
    $("add-level").addEventListener("click", () => {
      if (state.game.levels.length >= 5) return;
      state.game.levels.push(blankLevel());
      state.levelIndex = state.game.levels.length - 1;
      renderLevelTabs();
      renderEditor();
      scheduleSave();
    });
    $("del-level").addEventListener("click", () => {
      if (state.game.levels.length <= 1) return;
      if (!confirm("Delete this level?")) return;
      state.game.levels.splice(state.levelIndex, 1);
      state.levelIndex = Math.min(state.levelIndex, state.game.levels.length - 1);
      renderLevelTabs();
      renderEditor();
      scheduleSave();
    });
    $("play-btn").addEventListener("click", startPlaytest);
    $("stop-play-btn").addEventListener("click", stopPlaytest);
    $("export-btn").addEventListener("click", () => {
      const html = buildStandaloneHtml(state.game);
      download(slugify(state.game.title) + ".html", html, "text/html");
    });
    $("save-btn").addEventListener("click", () => {
      download(slugify(state.game.title) + ".json", JSON.stringify(sanitizeGame(state.game), null, 2) + "\n", "application/json");
    });
    $("load-file").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const game = sanitizeGame(JSON.parse(String(reader.result)));
          setGame(game);
        } catch (err) {
          alert("Could not load that file: " + (err && err.message ? err.message : "not a game file"));
        }
      };
      reader.onerror = () => alert("Could not read that file.");
      reader.readAsText(file);
    });
    $("new-btn").addEventListener("click", () => {
      if (!confirm("Start a new blank game? Your current game will be replaced.")) return;
      setGame(blankGame());
    });
    $("demo-btn").addEventListener("click", () => {
      if (!confirm("Load the demo game? Your current game will be replaced.")) return;
      setGame(demoGame());
    });
  }

  function init() {
    ensureRuntimeCss();
    const themeSelect = $("theme-select");
    themeSelect.replaceChildren();
    for (const [id, theme] of Object.entries(R.THEMES)) {
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = theme.name;
      themeSelect.append(opt);
    }
    bindCanvas();
    bindControls();
    let initial = null;
    try {
      const saved = localStorage.getItem("2haks-maker-autosave");
      if (saved) initial = sanitizeGame(JSON.parse(saved));
    } catch {
      initial = null;
    }
    setGame(initial || demoGame());
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
