// Fire Raze 3D abilities: data-driven player powers for the Fire Raze engine.
// Made by Remix Workbench. Works with THREE.Vector3 or plain {x, y, z} objects (no imports needed).
//
// Abilities are DATA (name, effect, key, params). Only the effects listed below exist, and every
// number is range-checked, so an ability file from someone else cannot run any code.
//
// Units: Fire Raze is in metres. Workbench numbers are "studs"; 1 stud = 0.28 m, so a Workbench
// walk speed of 16 equals Fire Raze's WALK_SPEED of 4.5 m/s.

export const STUD = 0.28;

// effect -> { supported, params: { name: [default, min, max] } }
export const EFFECTS = {
  dash:        { supported: true,  params: { power: [80, 1, 300], cooldown: [2, 0, 60] } },
  jump_boost:  { supported: true,  params: { power: [100, 1, 400], duration: [5, 1, 60], cooldown: [10, 0, 120] } },
  speed_boost: { supported: true,  params: { speed: [32, 1, 150], duration: [5, 1, 60], cooldown: [10, 0, 120] } },
  shield:      { supported: true,  params: { duration: [5, 1, 60], cooldown: [20, 0, 300] } },
  teleport:    { supported: true,  params: { distance: [30, 1, 200], cooldown: [5, 0, 120] } },
  invisible:   { supported: true,  params: { duration: [5, 1, 60], cooldown: [15, 0, 300] } },
  low_gravity: { supported: true,  params: { gravity: [60, 1, 196], duration: [6, 1, 60], cooldown: [15, 0, 300] } },
  super_jump:  { supported: true,  params: { power: [9, 1, 30], cooldown: [3, 0, 60] } },
  glide:       { supported: true,  params: { fall_speed: [2, 0.5, 10], duration: [6, 1, 60], cooldown: [10, 0, 120] } },
  slow_mo:     { supported: true,  params: { scale: [0.4, 0.1, 1], duration: [4, 1, 30], cooldown: [15, 0, 300] } },
  double_jump: { supported: true,  params: { jumps: [1, 1, 3], duration: [10, 1, 120], cooldown: [15, 0, 300] } },
  // Fire Raze has no health yet, so these do nothing here (they work in other games).
  heal:        { supported: false, params: { amount: [25, 1, 100], cooldown: [15, 0, 300] } },
  regen:       { supported: false, params: { amount: [5, 1, 50], duration: [5, 1, 60], cooldown: [20, 0, 300] } },
};

const KEY_ALIASES = { Zero: "Digit0", One: "Digit1", Two: "Digit2", Three: "Digit3", Four: "Digit4", Five: "Digit5" };
const NAME_RE = /^[A-Za-z0-9_-]{1,40}$/;

/** Turn a Workbench key ("Q", "F5", "One") into a KeyboardEvent.code ("KeyQ", "F5", "Digit1"). */
export function keyToCode(key) {
  if (KEY_ALIASES[key]) return KEY_ALIASES[key];
  return /^[A-Z]$/.test(key) ? "Key" + key : key;
}

/** Returns a list of problems with an ability object (empty list = fine). */
export function validateAbility(a) {
  const errs = [];
  if (!a || typeof a !== "object") return ["not an object"];
  if (!NAME_RE.test(String(a.name))) errs.push("bad name");
  const def = Object.prototype.hasOwnProperty.call(EFFECTS, a.effect) ? EFFECTS[a.effect] : null;
  if (!def) return errs.concat("unknown effect: " + String(a.effect).slice(0, 30));
  if (!/^([A-Z]|F[1-9]|F1[0-2]|Zero|One|Two|Three|Four|Five)$/.test(String(a.key))) errs.push("bad key");
  const p = a.params && typeof a.params === "object" ? a.params : {};
  for (const [k, [, lo, hi]] of Object.entries(def.params)) {
    const v = p[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi) errs.push(`param ${k} must be ${lo}-${hi}`);
  }
  for (const k of Object.keys(p)) if (!(k in def.params)) errs.push("unknown param " + k.slice(0, 20));
  return errs;
}

const flat = (d) => {
  const l = Math.hypot(d.x, d.z) || 1;
  return { x: d.x / l, y: 0, z: d.z / l };
};

export class AbilitySystem {
  /**
   * @param {object} o
   * @param {{center, vel, onGround:boolean}} o.player     the player body
   * @param {() => {x,y,z}} o.look                          unit view direction
   * @param {(origin, dir, maxDist:number) => number|null} [o.raycast]  distance to first wall, or null
   * @param {{gravity:number}} [o.physics]                  Fire Raze's `physicsSettings`
   * @param {number} [o.jumpSpeed=5.5]                      the game's JUMP_SPEED (for double jump)
   * @param {(e:{type:string, ability:object, reason?:string}) => void} [o.onEvent]
   */
  constructor(o) {
    this.player = o.player;
    this.look = o.look;
    this.raycast = o.raycast || (() => null);
    this.physics = o.physics || null;
    this.jumpSpeed = o.jumpSpeed ?? 5.5;
    this.onEvent = o.onEvent || (() => {});
    this.abilities = new Map(); // name -> ability
    this.cooldowns = new Map(); // name -> seconds left
    this.active = new Map();    // effect -> { t, a, ... }
    this.prevJump = false;
    this.airJumpsLeft = 0;
    this.baseGravity = null;
  }

  /** Add an ability. Returns { ok, reason? }. Unsupported or invalid abilities are refused. */
  add(a) {
    const errs = validateAbility(a);
    if (errs.length) return { ok: false, reason: errs.join("; ") };
    if (!EFFECTS[a.effect].supported) return { ok: false, reason: `'${a.effect}' is not supported in Fire Raze yet` };
    this.abilities.set(a.name, JSON.parse(JSON.stringify(a)));
    return { ok: true };
  }
  /** Add many (e.g. the contents of abilities.json). Returns an array of { name, ok, reason? }. */
  addAll(list) { return (Array.isArray(list) ? list : []).map((a) => ({ name: a && a.name, ...this.add(a) })); }
  remove(name) { this.abilities.delete(name); this.cooldowns.delete(name); }
  list() { return [...this.abilities.values()]; }

  // ----- multipliers the game reads each frame -----
  get speedMul() { const a = this.active.get("speed_boost"); return a ? Math.min(4, a.a.params.speed / 16) : 1; }
  get jumpMul() { const a = this.active.get("jump_boost"); return a ? Math.pow(Math.min(2.5, Math.max(0.2, a.a.params.power / 50)), 0.7) : 1; }
  get invulnerable() { return this.active.has("shield"); }
  get invisible() { return this.active.has("invisible"); }
  get timeScale() { const a = this.active.get("slow_mo"); return a ? a.a.params.scale : 1; }

  /** Key press (KeyboardEvent.code). Returns true if it triggered an ability. */
  press(code) {
    let used = false;
    for (const a of this.abilities.values()) if (keyToCode(a.key) === code) used = this.trigger(a.name) || used;
    return used;
  }

  trigger(name) {
    const a = this.abilities.get(name);
    if (!a) return false;
    if ((this.cooldowns.get(name) || 0) > 0) { this.onEvent({ type: "cooldown", ability: a }); return false; }
    const p = a.params, pl = this.player;
    switch (a.effect) {
      case "dash": {
        const d = flat(this.look());
        this.active.set("dash", { t: 0.18, a, d });
        break;
      }
      case "teleport": {
        const d = flat(this.look()), want = p.distance * STUD;
        const hit = this.raycast(pl.center, d, want + 0.5);
        const dist = hit == null ? want : Math.max(0, Math.min(want, hit - 0.5));
        pl.center.x += d.x * dist; pl.center.z += d.z * dist;
        break;
      }
      case "super_jump":
        pl.vel.y = Math.max(pl.vel.y, p.power);
        break;
      case "low_gravity":
        if (this.physics && this.baseGravity == null) this.baseGravity = this.physics.gravity;
        if (this.physics) this.physics.gravity = this.baseGravity * Math.min(1, p.gravity / 196.2);
        this.active.set("low_gravity", { t: p.duration, a });
        break;
      case "double_jump":
        this.airJumpsLeft = p.jumps;
        this.active.set("double_jump", { t: p.duration, a });
        break;
      default:
        this.active.set(a.effect, { t: p.duration, a });
    }
    this.cooldowns.set(name, p.cooldown);
    this.onEvent({ type: "activate", ability: a });
    return true;
  }

  /**
   * Call once per frame with the REAL frame time, after the game has worked out walking/jumping
   * and just before gravity + moveBody. `jumpHeld` is whether jump is down right now.
   */
  update(dt, jumpHeld = false) {
    for (const [n, t] of this.cooldowns) {
      if (t - dt <= 0) this.cooldowns.delete(n); else this.cooldowns.set(n, t - dt);
    }
    const pl = this.player;
    for (const [eff, st] of [...this.active]) {
      st.t -= dt;
      if (eff === "dash") { pl.vel.x = st.d.x * st.a.params.power * STUD; pl.vel.z = st.d.z * st.a.params.power * STUD; }
      else if (eff === "glide" && pl.vel.y < -st.a.params.fall_speed) pl.vel.y = -st.a.params.fall_speed;
      if (st.t <= 0) this._end(eff, st.a);
    }
    if (pl.onGround) {
      const dj = this.active.get("double_jump");
      this.airJumpsLeft = dj ? dj.a.params.jumps : 0;
    } else if (jumpHeld && !this.prevJump && this.airJumpsLeft > 0 && this.active.has("double_jump")) {
      this.airJumpsLeft--;
      pl.vel.y = this.jumpSpeed * this.jumpMul;
    }
    this.prevJump = jumpHeld;
  }

  _end(eff, a) {
    this.active.delete(eff);
    if (eff === "low_gravity" && this.physics && this.baseGravity != null) { this.physics.gravity = this.baseGravity; this.baseGravity = null; }
    this.onEvent({ type: "end", ability: a });
  }

  /** Clear everything (call when a chamber restarts or you die). */
  reset() {
    for (const [eff, st] of [...this.active]) this._end(eff, st.a);
    this.cooldowns.clear();
    this.airJumpsLeft = 0;
  }

  /** For drawing a HUD: [{ name, key, effect, cooldown, active }] */
  status() {
    return this.list().map((a) => ({
      name: a.name, key: a.key, effect: a.effect,
      cooldown: this.cooldowns.get(a.name) || 0, active: this.active.has(a.effect),
    }));
  }
}
