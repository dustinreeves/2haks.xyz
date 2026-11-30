// Ember: Dead Signal. A first-person shooter set in one big connected facility.
// Engine: three.js (MIT, vendored in this folder) plus our own GLSL shaders (ember-shaders.js).
// Textures: CC0 photo scans from ambientCG.com. Creatures, guns and sounds are made in code.
import * as THREE from "./three.module.min.js";
import { $, createShell, createLoop, sfx, clamp, bindTouch } from "./common.js";
import { W, H, CELL, WALL_H, MAP1 } from "./ember-data.js";
import { MAP2 } from "./ember-map2.js";
import * as SH from "./ember-shaders.js";
import { FBXLoader } from "./FBXLoader.js";
import * as SkeletonUtils from "./SkeletonUtils.js";

const canvas = $("scene");
const playBtn = $("play-btn");
playBtn.disabled = true;
playBtn.textContent = "Loading…";

// ---------------------------------------------------------------- renderer
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
} catch (e) {
  playBtn.textContent = "Needs WebGL";
  $("banner").textContent = "This game needs WebGL 2. Try a newer browser or turn on hardware acceleration.";
  throw e;
}
const PR = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(PR);
renderer.setSize(innerWidth, innerHeight);
const rt = new THREE.WebGLRenderTarget(Math.floor(innerWidth * PR), Math.floor(innerHeight * PR), { samples: 4, type: THREE.HalfFloatType });

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050407);
scene.fog = new THREE.FogExp2(0x0b0707, 0.028);
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 140);
camera.rotation.order = "YXZ";
scene.add(camera);

// post-processing pass (our shader)
const postUniforms = {
  tDiffuse: { value: rt.texture }, time: { value: 0 }, hurt: { value: 0 }, health: { value: 1 },
  aspect: { value: innerWidth / innerHeight }, fade: { value: 1 }, flash: { value: 0 },
  res: { value: new THREE.Vector2(innerWidth * PR, innerHeight * PR) },
};
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: postUniforms, vertexShader: SH.post.vertex, fragmentShader: SH.post.fragment, depthTest: false }));
postQuad.frustumCulled = false;
postScene.add(postQuad);

addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight);
  rt.setSize(Math.floor(innerWidth * PR), Math.floor(innerHeight * PR));
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  postUniforms.aspect.value = innerWidth / innerHeight;
  postUniforms.res.value.set(innerWidth * PR, innerHeight * PR);
});

// ---------------------------------------------------------------- textures and materials
const loader = new THREE.TextureLoader();
const texNames = ["concrete_wall_008", "brick_wall_005", "rusty_metal_03", "painted_concrete_02", "concrete_tiles", "cracked_concrete", "rock_embedded_concrete_wall"];
const tex = {};
await Promise.all(texNames.map(async (n) => {
  const [c, nm] = await Promise.all([loader.loadAsync(`assets/tex/${n}_diff.jpg`), loader.loadAsync(`assets/tex/${n}_nor_gl.jpg`)]);
  c.colorSpace = THREE.SRGBColorSpace;
  for (const t of [c, nm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  tex[n] = { c, n: nm };
}));

const models = {};
await Promise.all(["Skeleton", "Slime", "Bat", "Dragon"].map(async (n) => {
  try { models[n] = await new FBXLoader().loadAsync(`assets/models/${n}.fbx`); } catch (err) { console.warn("model failed, using built-in creature:", n, err); }
}));

const matCache = new Map();
function surface(name, tint) {
  const key = `${name}|${tint}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ map: tex[name].c, normalMap: tex[name].n, normalScale: new THREE.Vector2(1.1, 1.1), color: tint, roughness: 0.85, metalness: 0.12 }));
  }
  return matCache.get(key);
}
const WALL = { "#": ["concrete_wall_008", 0xc8c4be], B: ["brick_wall_005", 0xd8c8c0], M: ["painted_concrete_02", 0xc0c0c8], N: ["rusty_metal_03", 0x9a9692], T: ["concrete_tiles", 0xd8dce0] };
const FLOOR = { ".": ["cracked_concrete", 0xa09a94], ",": ["rusty_metal_03", 0x8a8682], ":": ["concrete_tiles", 0xc0c4c8], ";": ["rock_embedded_concrete_wall", 0xa8a49e] };

// ---------------------------------------------------------------- world geometry (rebuilt for each map)
const MAPS = [MAP1, MAP2];
let def = MAPS[0], grid, doors, world, lamps = [], terminals = [], consoleObj, reactorMesh = null, reactorLight = null;
const screenMats = [];
const reactorU = { time: { value: 0 }, power: { value: 1 } };
const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && grid[y][x].k !== "w";

scene.add(new THREE.HemisphereLight(0x8a80a8, 0x40281c, 2.6));
const flashlight = new THREE.SpotLight(0xfff2dc, 140, 36, 0.55, 0.5, 1.3);
flashlight.position.set(0.15, -0.1, 0);
flashlight.target.position.set(0, 0, -5);
camera.add(flashlight, flashlight.target);
const muzzleLight = new THREE.PointLight(0xffa040, 0, 14, 2);
camera.add(muzzleLight);
muzzleLight.position.set(0.2, -0.1, -1);

// terminals and the shutdown console
function makeTerminal(spot, big) {
  const g = new THREE.Group();
  const w = big ? 2.4 : 0.8, h = big ? 1.5 : 1.3;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.5), new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.5, metalness: 0.6 }));
  body.position.y = h / 2;
  const u = { time: { value: 0 }, read: { value: 0 }, colour: { value: new THREE.Color(big ? 0xff6030 : 0x38ff8a) } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SH.screen.vertex, fragmentShader: SH.screen.fragment });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.82, h * 0.5), mat);
  scr.position.set(0, h * 0.62, 0.26);
  g.add(body, scr);
  g.position.set(spot.x * CELL, 0, spot.y * CELL);
  if (spot.face === -1) g.rotation.y = Math.PI;
  world.add(g);
  screenMats.push(u);
  return u;
}

function buildWorld(d) {
  if (world) { scene.remove(world); world.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  def = d; world = new THREE.Group(); scene.add(world);
  screenMats.length = 0; grid = d.buildMap(); doors = new Map();
  const buckets = new Map();
  const bucket = (name, tint) => {
    const key = `${name}|${tint}`;
    if (!buckets.has(key)) buckets.set(key, { name, tint, pos: [], nrm: [], uv: [], idx: [] });
    return buckets.get(key);
  };
  const quad = (b, a, bb, c, dd, n, ur, vr) => {
    const base = b.pos.length / 3;
    for (const p of [a, bb, c, dd]) { b.pos.push(...p); b.nrm.push(...n); }
    b.uv.push(0, 0, ur, 0, ur, vr, 0, vr);
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const cell = grid[y][x];
      const x0 = x * CELL, x1 = x0 + CELL, z0 = y * CELL, z1 = z0 + CELL;
      if (cell.k === "w") {
        if (cell.mat === "none") continue;
        const [name, tint] = WALL[cell.mat];
        const b = bucket(name, tint), v = 1.6 * WALL_H / CELL;
        if (open(x, y - 1)) quad(b, [x1, 0, z0], [x0, 0, z0], [x0, WALL_H, z0], [x1, WALL_H, z0], [0, 0, -1], 1.6, v);
        if (open(x, y + 1)) quad(b, [x0, 0, z1], [x1, 0, z1], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, 0, 1], 1.6, v);
        if (open(x - 1, y)) quad(b, [x0, 0, z0], [x0, 0, z1], [x0, WALL_H, z1], [x0, WALL_H, z0], [-1, 0, 0], 1.6, v);
        if (open(x + 1, y)) quad(b, [x1, 0, z1], [x1, 0, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [1, 0, 0], 1.6, v);
      } else {
        const [fname, ftint] = FLOOR[cell.floor || "."];
        quad(bucket(fname, ftint), [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0], 1.6, 1.6);
        quad(bucket("concrete_wall_008", 0x686460), [x0, WALL_H, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, -1, 0], 1.6, 1.6);
        if (cell.k === "d") {
          const eastWest = open(x - 1, y) && open(x + 1, y); // passage runs east-west: the slab faces across it
          const geo = new THREE.BoxGeometry(eastWest ? 0.35 : CELL, WALL_H, eastWest ? CELL : 0.35);
          const mesh = new THREE.Mesh(geo, cell.kind === "R" ? surface("painted_concrete_02", d.keyHex) : surface("rusty_metal_03", 0xb8b0a8));
          mesh.position.set(x0 + CELL / 2, WALL_H / 2, z0 + CELL / 2);
          world.add(mesh);
          doors.set(y * W + x, { x, y, kind: cell.kind, mesh, open: 0, baseY: WALL_H / 2 });
        }
      }
    }
  }
  for (const b of buckets.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(b.nrm, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
    g.setIndex(b.idx);
    world.add(new THREE.Mesh(g, surface(b.name, b.tint)));
  }

  // lights and lamps
  lamps = [];
  for (const L of d.LIGHTS) {
    const p = new THREE.PointLight(L.c, L.i * 2.6, L.d * 0.8, 1.4);
    p.position.set(L.x * CELL, WALL_H - 0.5, L.y * CELL);
    world.add(p);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.35), new THREE.MeshBasicMaterial({ color: L.c }));
    lamp.position.set(L.x * CELL, WALL_H - 0.08, L.y * CELL);
    world.add(lamp);
    lamps.push({ p, base: L.i * 2.6, phase: Math.random() * 10 });
  }

  // the glowing column in the middle of the big room (shader)
  reactorMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.25, WALL_H, 40, 1, true),
    new THREE.ShaderMaterial({ uniforms: reactorU, vertexShader: SH.reactor.vertex, fragmentShader: SH.reactor.fragment, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  reactorMesh.position.set((d.REACTOR.x + 0.5) * CELL, WALL_H / 2, (d.REACTOR.y + 0.5) * CELL);
  world.add(reactorMesh);
  reactorLight = new THREE.PointLight(0xff5a1a, 20, 30, 1.4);
  reactorLight.position.set(reactorMesh.position.x, 2, reactorMesh.position.z);
  world.add(reactorLight);

  terminals = d.TERMINALS.map((t) => ({ ...t, u: makeTerminal(t, false), read: false }));
  consoleObj = { ...d.CONSOLE, u: makeTerminal(d.CONSOLE, true) };
}
buildWorld(MAPS[0]);

// ---------------------------------------------------------------- pickups
const PICK = {
  health: { color: 0xff3040, size: [0.4, 0.4, 0.4] }, ammo: { color: 0xe0b040, size: [0.45, 0.28, 0.3] },
  shotgun: { color: 0x9aa0a8, size: [0.9, 0.18, 0.2] }, rifle: { color: 0xff7a20, size: [0.8, 0.2, 0.22] },
  keycard: { color: 0xff2020, size: [0.5, 0.05, 0.32] },
};
let pickups = [];
function addPickup(t, x, y) {
  const spec = { ...PICK[t] };
  if (t === "keycard") spec.color = def.keyHex;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...spec.size), new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.9, roughness: 0.4 }));
  mesh.position.set(x * CELL, 0.7, y * CELL);
  const lamp = new THREE.PointLight(spec.color, 1.4, 5, 2);
  mesh.add(lamp);
  scene.add(mesh);
  const p = { t, x: x * CELL, z: y * CELL, mesh, phase: Math.random() * 6 };
  pickups.push(p);
  return p;
}

// ---------------------------------------------------------------- creatures (built from boxes, skinned by our shader)
const TYPES = {
  cinder: { hp: 45, speed: 3.5, dmg: 10, range: 1.5, cd: 0.9, pts: 100, scale: 1, r: 0.42, tint: [0.55, 0.5, 0.48], heat: 0.4,
    model: "Skeleton", ms: 0.0038, glow: 0.12, emissive: 0xff4a10, color: 0x3a2a22, clips: { idle: "idle", walk: "running", attack: "attack", death: "death" } },
  spitter: { hp: 32, speed: 2.3, dmg: 12, range: 0, cd: 1.9, pts: 150, scale: 0.95, r: 0.4, tint: [0.4, 0.42, 0.5], heat: 0.8, hunch: true,
    model: "Bat", ms: 0.0034, hover: 1.0, hitLo: 0.5, hitHi: 1.9, glow: 0.18, emissive: 0xff3000, color: 0x3a1a10, clips: { idle: "flying", walk: "flying", attack: "attack", death: "death" } },
  warden: { hp: 2600, speed: 2.7, dmg: 28, range: 3.4, cd: 1.3, pts: 2000, scale: 1.7, r: 0.9, tint: [0.3, 0.24, 0.24], heat: 1.6, horns: true, boss: true, fan: 3,
    model: "Skeleton", ms: 0.0064, glow: 0.3, emissive: 0xff2200, color: 0x4a1c12, clips: { idle: "idle", walk: "running", attack: "attack", death: "death" } },
  crawler: { hp: 18, speed: 5.6, dmg: 6, range: 1.2, cd: 0.6, pts: 60, scale: 0.62, r: 0.3, tint: [0.36, 0.32, 0.3], heat: 0.9, hunch: true,
    model: "Slime", ms: 0.0032, hitHi: 0.9, glow: 0.22, emissive: 0xff5a10, color: 0xe05a14, clips: { idle: "idle", walk: "walk", attack: "attack", death: "death" } },
  brute: { hp: 240, speed: 2.9, dmg: 24, range: 2.0, cd: 1.1, pts: 350, scale: 1.3, r: 0.7, tint: [0.46, 0.34, 0.3], heat: 0.7,
    model: "Slime", ms: 0.0068, hitHi: 1.9, glow: 0.22, emissive: 0xff3a00, color: 0xa03010, clips: { idle: "idle", walk: "walk", attack: "attack", death: "death" } },
  mother: { hp: 3400, speed: 2.2, dmg: 30, range: 3.0, cd: 1.2, pts: 3500, scale: 1.5, r: 1.15, tint: [0.22, 0.2, 0.3], heat: 2.0, horns: true, boss: true, fan: 5, spawns: true,
    model: "Dragon", ms: 0.0125, hover: 1.6, hitLo: 0.3, hitHi: 3.4, glow: 0.4, emissive: 0x7a20ff, color: 0x3a2050, clips: { idle: "flying", walk: "flying", attack: "attack", death: "death" } },
};
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
function limb(mat, w, h, d, px, py, pz) {
  const pivot = new THREE.Group();
  const m = new THREE.Mesh(boxGeo, mat);
  m.scale.set(w, h, d); m.position.y = -h / 2;
  pivot.add(m); pivot.position.set(px, py, pz);
  return pivot;
}
function makeBoxCreature(type) {
  const T = TYPES[type];
  const u = { time: { value: Math.random() * 10 }, heat: { value: T.heat }, hit: { value: 0 }, tint: { value: new THREE.Vector3(...T.tint) } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SH.skin.vertex, fragmentShader: SH.skin.fragment });
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const torso = new THREE.Mesh(boxGeo, mat); torso.scale.set(0.64, 0.78, 0.36); torso.position.y = 1.24;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), mat); head.position.set(0, 1.78, T.hunch ? 0.12 : 0);
  const legL = limb(mat, 0.23, 0.85, 0.26, -0.17, 0.85, 0), legR = limb(mat, 0.23, 0.85, 0.26, 0.17, 0.85, 0);
  const armL = limb(mat, 0.17, 0.74, 0.17, -0.42, 1.56, 0), armR = limb(mat, 0.17, 0.74, 0.17, 0.42, 1.56, 0);
  body.add(torso, head, legL, legR, armL, armR);
  const eye = new THREE.MeshBasicMaterial({ color: 0xff7a18 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), eye); e.position.set(s * 0.08, head.position.y + 0.02, head.position.z + 0.17); body.add(e); }
  if (T.hunch) body.rotation.x = 0.35;
  if (T.horns) for (const s of [-1, 1]) { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.45, 8), mat); horn.position.set(s * 0.14, head.position.y + 0.28, head.position.z); horn.rotation.z = -s * 0.45; body.add(horn); }
  g.scale.setScalar(T.scale);
  scene.add(g);
  return { g, body, u, parts: { legL, legR, armL, armR } };
}

// Animated model creature (Quaternius CC0 monsters), tinted with an ember glow.
function makeModelCreature(type) {
  const T = TYPES[type], src = models[T.model];
  if (!src) return null;
  const obj = SkeletonUtils.clone(src);
  obj.scale.setScalar(T.ms);
  obj.rotation.y = T.yawOff || 0;
  const mats = [];
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    const list = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => {
      const c = m.clone();
      if (T.color) c.color.lerp(new THREE.Color(T.color), 0.65);
      if (c.specular) c.specular.set(0x1a1a1a);
      c.emissive = new THREE.Color(T.emissive); c.emissiveIntensity = T.glow; c.userData.base = T.glow;
      mats.push(c); return c;
    });
    o.material = Array.isArray(o.material) ? list : list[0];
  });
  const g = new THREE.Group(); g.add(obj);
  const mixer = new THREE.AnimationMixer(obj), actions = {};
  for (const [key, frag] of Object.entries(T.clips)) {
    const clip = src.animations.find((a) => a.name.toLowerCase().endsWith(`_${frag}`));
    if (clip) actions[key] = mixer.clipAction(clip);
  }
  scene.add(g);
  const u = { time: { value: Math.random() * 10 }, heat: { value: T.heat }, hit: { value: 0 } };
  return { g, body: obj, u, mixer, actions, mats, parts: null, cur: null };
}
function makeCreature(type) { return makeModelCreature(type) || makeBoxCreature(type); }
function playClip(e, key, opts = {}) {
  const a = e.actions[key] || e.actions.idle;
  if (!a) return;
  if (e.cur === a) { if (opts.speed) a.timeScale = opts.speed; return; }
  if (e.cur) e.cur.fadeOut(0.15);
  a.reset(); a.enabled = true; a.setLoop(opts.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
  a.clampWhenFinished = !!opts.once; a.timeScale = opts.speed || 1; a.fadeIn(0.15).play();
  e.cur = a;
}

let enemies = [];
function spawnEnemy(def, mult) {
  const T = TYPES[def.t], m = makeCreature(def.t);
  const e = {
    type: def.t, T, ...m, x: def.x * CELL, z: def.y * CELL, hp: T.hp * mult, maxHp: T.hp * mult, dmg: T.dmg * mult,
    state: "idle", cd: 0.5 + Math.random(), yaw: Math.random() * 6.28, walk: 0, think: Math.random() * 0.3, fall: 0, wind: 0, fireN: 0, spawnT: 5, atk: 0, dead: false,
  };
  e.g.position.set(e.x, T.hover || 0, e.z);
  enemies.push(e);
}

// fireballs
let balls = [];
const ballGeo = new THREE.PlaneGeometry(1.1, 1.1);
function spawnBall(x, y, z, tx, ty, tz, dmg, speed = 10) {
  const dx = tx - x, dy = ty - y, dz = tz - z, L = Math.hypot(dx, dy, dz) || 1;
  const u = { time: { value: Math.random() * 5 } };
  const mesh = new THREE.Mesh(ballGeo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: SH.fireball.vertex, fragmentShader: SH.fireball.fragment, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  mesh.position.set(x, y, z);
  const light = new THREE.PointLight(0xff6a1a, 4, 8, 2);
  mesh.add(light);
  scene.add(mesh);
  balls.push({ mesh, u, x, y, z, vx: dx / L * speed, vy: dy / L * speed, vz: dz / L * speed, life: 4, dmg });
  noise(0.2, 0.12, 700); sfx.beep(220, 0.2, "sawtooth", 0.03, 200);
}

// ---------------------------------------------------------------- weapons (first-person models)
const gunMat = new THREE.MeshStandardMaterial({ color: 0x2c2d33, metalness: 0.75, roughness: 0.38, depthTest: false });
const gunGlow = new THREE.MeshStandardMaterial({ color: 0xff7a20, emissive: 0xff5a10, emissiveIntensity: 1.6, depthTest: false });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.8, depthTest: false });
function gunBox(parent, mat, w, h, d, x, y, z, rx = 0) {
  const m = new THREE.Mesh(boxGeo, mat); m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.x = rx; m.renderOrder = 20; parent.add(m); return m;
}
function makeGun(kind) {
  const g = new THREE.Group();
  if (kind === "pistol") {
    gunBox(g, gunMat, 0.07, 0.09, 0.32, 0, 0, -0.1); gunBox(g, gunMat, 0.06, 0.16, 0.08, 0, -0.12, 0.02, 0.25); gunBox(g, gunGlow, 0.075, 0.015, 0.04, 0, 0.05, -0.2);
  } else if (kind === "shotgun") {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 12), gunMat); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0, -0.3); barrel.renderOrder = 20; g.add(barrel);
    gunBox(g, woodMat, 0.09, 0.1, 0.3, 0, -0.05, -0.25); gunBox(g, woodMat, 0.08, 0.14, 0.4, 0, -0.06, 0.28, -0.15); gunBox(g, gunMat, 0.07, 0.1, 0.22, 0, -0.02, 0.0);
  } else {
    gunBox(g, gunMat, 0.1, 0.13, 0.7, 0, 0, -0.2); gunBox(g, gunGlow, 0.04, 0.035, 0.55, 0, 0.08, -0.2); gunBox(g, gunMat, 0.07, 0.17, 0.1, 0, -0.14, 0.05, 0.2); gunBox(g, gunGlow, 0.05, 0.05, 0.1, 0, 0, -0.62);
  }
  g.position.set(0.26, -0.26, -0.55);
  g.visible = false;
  camera.add(g);
  return g;
}
const WEAPONS = {
  pistol: { name: "PISTOL", ammo: "bullets", cost: 1, dmg: 20, pellets: 1, spread: 0.008, cd: 0.32, auto: false, kick: 0.08 },
  shotgun: { name: "SCATTERGUN", ammo: "shells", cost: 1, dmg: 11, pellets: 9, spread: 0.075, cd: 0.85, auto: false, kick: 0.2 },
  rifle: { name: "EMBER RIFLE", ammo: "bullets", cost: 1, dmg: 13, pellets: 1, spread: 0.022, cd: 0.095, auto: true, kick: 0.04 },
};
const guns = { pistol: makeGun("pistol"), shotgun: makeGun("shotgun"), rifle: makeGun("rifle") };
const flashSprite = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, vertexShader: SH.fireball.vertex, fragmentShader: SH.fireball.fragment, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
flashSprite.position.set(0.26, -0.2, -1.05); flashSprite.renderOrder = 30; flashSprite.visible = false;
camera.add(flashSprite);

// ---------------------------------------------------------------- audio (made in code)
let actx = null, hum = null;
function audio() { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); return actx; }
function noise(dur, vol, freq = 1500) {
  if (sfx.muted) return;
  try {
    const a = audio(), n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = buf; f.type = "lowpass"; f.frequency.value = freq; g.gain.value = vol;
    src.connect(f).connect(g).connect(a.destination); src.start();
  } catch { /* no audio: fine */ }
}
function startHum() {
  if (sfx.muted || hum) return;
  try {
    const a = audio(), g = a.createGain(), f = a.createBiquadFilter();
    g.gain.value = 0.035; f.type = "lowpass"; f.frequency.value = 160;
    const o1 = a.createOscillator(), o2 = a.createOscillator();
    o1.type = o2.type = "sawtooth"; o1.frequency.value = 43; o2.frequency.value = 45.3;
    o1.connect(f); o2.connect(f); f.connect(g).connect(a.destination); o1.start(); o2.start();
    hum = { stop() { try { o1.stop(); o2.stop(); } catch { /* already stopped */ } } };
  } catch { /* fine */ }
}
function stopHum() { if (hum) { hum.stop(); hum = null; } }

// ---------------------------------------------------------------- game state
const held = {};
let mode = "story", mult = 1;
let px, pz, yaw, pitch, hp, bullets, shells, owned, weapon, fireCd, kick, bobT, seconds, kills, intel, score, hasKey, bossDead, ending, hurt, flash;
let msgT = 0, zonesSeen = {}, hintCd = 0, flowT = 0, alive = false, locked = false, bossAwake = false;
let best = {};
try { best = JSON.parse(localStorage.getItem("fireember-best")) || {}; } catch { best = {}; }
const flow = new Int16Array(W * H);

const say = (text, secs = 5) => { $("banner").textContent = text; msgT = secs; };

function doorBlocks(d) { return d.open < 0.65; }
function solidAt(cx, cy) {
  if (cx < 0 || cy < 0 || cx >= W || cy >= H) return true;
  const c = grid[cy][cx];
  if (c.k === "w") return true;
  if (c.k === "d") return doorBlocks(doors.get(cy * W + cx));
  return false;
}
function blocked(x, z, r) {
  for (const [ox, oz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) if (solidAt(Math.floor((x + ox) / CELL), Math.floor((z + oz) / CELL))) return true;
  return false;
}
function slide(b, dx, dz, r) {
  if (!blocked(b.x + dx, b.z, r)) b.x += dx;
  if (!blocked(b.x, b.z + dz, r)) b.z += dz;
}
function los(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), n = Math.ceil(L / 0.5);
  for (let i = 1; i < n; i++) if (solidAt(Math.floor((ax + dx * i / n) / CELL), Math.floor((az + dz * i / n) / CELL))) return false;
  return true;
}

let mapIndex = 0;
function clearActors() {
  for (const e of enemies) scene.remove(e.g);
  for (const p of pickups) scene.remove(p.mesh);
  for (const b of balls) scene.remove(b.mesh);
  enemies = []; pickups = []; balls = [];
}
function enterMap(i) {
  mapIndex = i; buildWorld(MAPS[i]); clearActors();
  px = def.START.x * CELL; pz = def.START.y * CELL; yaw = def.START.yaw; pitch = 0;
  hasKey = false; bossDead = false; bossAwake = false; ending = 0; zonesSeen = {}; msgT = 0; flowT = 0;
  consoleObj.u.colour.value.set(0xff6030);
  reactorU.power.value = 1; if (reactorLight) reactorLight.intensity = 20;
  for (const e of def.ENEMIES) spawnEnemy(e, mult);
  for (const p of def.PICKUPS) addPickup(p.t, p.x, p.y);
  updateHud();
  say(def.intro.join("  \u00b7  "), 11);
}
function reset(m) {
  mode = m; mult = m === "hard" ? 1.5 : 1;
  hp = 100; bullets = 48; shells = 0; owned = { pistol: true, shotgun: false, rifle: false }; weapon = "pistol";
  fireCd = 0; kick = 0; bobT = 0; seconds = 0; kills = 0; intel = 0; score = 0; hurt = 0; flash = 0; alive = true;
  enterMap(0);
  selectWeapon("pistol");
  postUniforms.fade.value = 1;
}
function advanceMap() { hp = Math.min(100, hp + 40); bullets += 20; shells += 4; enterMap(mapIndex + 1); }

function selectWeapon(w) {
  if (!owned[w]) return;
  weapon = w;
  for (const k in guns) guns[k].visible = k === w;
  updateHud();
}

function updateHud() {
  const W_ = WEAPONS[weapon];
  $("hp").textContent = Math.max(0, Math.ceil(hp));
  $("ammo").textContent = W_.ammo === "bullets" ? bullets : shells;
  $("wpn").textContent = W_.name;
  $("kills").textContent = kills;
  $("obj").textContent = objective();
}
function objective() {
  if (ending) return mapIndex < MAPS.length - 1 ? "Reactor offline. The floor is opening..." : "The Heart is dark.";
  const b = boss();
  return def.objective({ zonesSeen, hasKey, bossAwake, bossDead, pct: b ? Math.max(0, Math.ceil(100 * b.hp / b.maxHp)) : 0 });
}
const boss = () => enemies.find((e) => e.T.boss);

// ---------------------------------------------------------------- shooting
function wallDistance(ox, oy, oz, dx, dy, dz, maxd) {
  for (let t = 0.2; t < maxd; t += 0.15) {
    const y = oy + dy * t;
    if (y < 0 || y > WALL_H) return t;
    if (solidAt(Math.floor((ox + dx * t) / CELL), Math.floor((oz + dz * t) / CELL))) return t;
  }
  return maxd;
}
function castShot(ox, oy, oz, dx, dy, dz, dmg) {
  const wd = wallDistance(ox, oy, oz, dx, dy, dz, 60);
  let best = null;
  const L = Math.hypot(dx, dz) || 1e-6;
  for (const e of enemies) {
    if (e.dead) continue;
    const ex = e.x - ox, ez = e.z - oz;
    const t = (ex * dx + ez * dz) / (L * L);
    if (t <= 0 || t >= wd) continue;
    const off = Math.abs(ex * dz - ez * dx) / L;
    const lo = e.T.hitLo ?? 0, height = e.T.hitHi ?? 1.95 * e.T.scale, y = oy + dy * t;
    if (off < e.T.r * 0.95 && y >= lo && y <= height && (!best || t < best.t)) best = { e, t, head: y > height * 0.8 };
  }
  if (best) hurtEnemy(best.e, best.head ? dmg * 2 : dmg);
  return best ? best.t : wd;
}
function hurtEnemy(e, dmg) {
  if (e.dead) return;
  e.hp -= dmg; e.u.hit.value = 0.9;
  if (e.state === "idle") e.state = "chase";
  if (e.T.boss) bossAwake = true;
  sfx.beep(e.T.boss ? 90 : 300, 0.06, "square", 0.04);
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  e.dead = true; e.state = "dead"; e.u.heat.value = 0.05;
  kills++; score += e.T.pts;
  noise(0.35, 0.18, 500);
  if (e.T.boss) { bossDead = true; consoleObj.u.colour.value.set(0x38ff8a); say(def.bossDownText, 8); }
  else if (Math.random() < 0.28) addPickup(Math.random() < 0.6 ? "ammo" : "health", e.x / CELL, e.z / CELL);
  updateHud();
}
function fire() {
  const w = WEAPONS[weapon];
  if (fireCd > 0 || !alive || ending) return;
  const pool = w.ammo;
  const have = pool === "bullets" ? bullets : shells;
  if (have < w.cost) { sfx.beep(120, 0.05, "square", 0.04); fireCd = 0.25; if (weapon !== "pistol" && bullets > 0) selectWeapon("pistol"); return; }
  if (pool === "bullets") bullets -= w.cost; else shells -= w.cost;
  fireCd = w.cd; kick = w.kick; flash = 0.06; muzzleLight.intensity = 8; flashSprite.visible = true; postUniforms.flash.value = 0.05;
  flashSprite.rotation.z = Math.random() * 6;
  noise(weapon === "shotgun" ? 0.3 : 0.16, weapon === "shotgun" ? 0.4 : 0.26, weapon === "rifle" ? 4200 : 2600);
  sfx.beep(weapon === "rifle" ? 260 : 150, 0.1, "sawtooth", 0.05, -80);
  const cp = Math.cos(pitch), dir = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  for (let i = 0; i < w.pellets; i++) {
    const sx = (Math.random() - 0.5) * 2 * w.spread, sy = (Math.random() - 0.5) * 2 * w.spread;
    const d = [dir[0] + right[0] * sx, dir[1] + sy, dir[2] + right[2] * sx];
    const l = Math.hypot(...d);
    castShot(px, 1.62, pz, d[0] / l, d[1] / l, d[2] / l, w.dmg);
  }
  for (const e of enemies) if (!e.dead && e.state === "idle" && Math.hypot(e.x - px, e.z - pz) < 22 && (Math.hypot(e.x - px, e.z - pz) < 14 || los(px, pz, e.x, e.z))) e.state = "chase";
  updateHud();
}

// ---------------------------------------------------------------- AI
function computeFlow() {
  flow.fill(-1);
  const sx = clamp(Math.floor(px / CELL), 0, W - 1), sy = clamp(Math.floor(pz / CELL), 0, H - 1);
  const q = [sy * W + sx]; flow[q[0]] = 0;
  const pass = (x, y) => x >= 0 && y >= 0 && x < W && y < H && grid[y][x].k !== "w" && !(grid[y][x].k === "d" && grid[y][x].kind === "R" && !hasKey);
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % W, cy = (c / W) | 0, nd = flow[c] + 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (pass(nx, ny) && flow[ny * W + nx] < 0) { flow[ny * W + nx] = nd; q.push(ny * W + nx); }
    }
  }
}
function nextStep(e) {
  const cx = Math.floor(e.x / CELL), cy = Math.floor(e.z / CELL);
  const here = flow[cy * W + cx];
  if (here <= 0) return null;
  let bestV = here, tx = null;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = cx + dx, ny = cy + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const v = flow[ny * W + nx];
    if (v < 0 || v >= bestV) continue;
    if (dx && dy && (flow[cy * W + nx] < 0 || flow[ny * W + cx] < 0)) continue; // no cutting corners
    bestV = v; tx = [(nx + 0.5) * CELL, (ny + 0.5) * CELL];
  }
  return tx;
}
function damagePlayer(n) {
  if (!alive || ending) return;
  hp -= n; hurt = Math.min(1, hurt + 0.5 + n / 40);
  sfx.beep(110, 0.15, "sawtooth", 0.07, -40);
  updateHud();
  if (hp <= 0) die();
}

function updateEnemy(e, dt) {
  e.u.time.value += dt; e.u.hit.value = Math.max(0, e.u.hit.value - dt * 4);
  if (e.mats) for (const m of e.mats) m.emissiveIntensity = m.userData.base * (0.85 + 0.15 * Math.sin(e.u.time.value * 3)) + e.u.hit.value * 2.2;
  if (e.dead) {
    e.fall = Math.min(1, e.fall + dt * 2.2);
    if (e.mixer) {
      if (!e.dying) { e.dying = true; playClip(e, "death", { once: true }); }
      e.mixer.update(dt); e.g.position.y = (e.T.hover || 0) * (1 - e.fall);
    } else { e.body.rotation.x = -e.fall * 1.5; e.g.position.y = -0.05 * e.fall; }
    return;
  }
  const dx = px - e.x, dz = pz - e.z, dist = Math.hypot(dx, dz);
  e.cd -= dt; e.think -= dt;
  if (e.state === "idle") {
    if (e.think <= 0) { e.think = 0.25; if ((dist < 5 || (dist < 13 && los(e.x, e.z, px, pz))) && !(e.T.boss && !zonesSeen[def.bossZone])) e.state = "chase"; }
    if (e.mixer) { playClip(e, "idle"); e.mixer.update(dt); } else {
      e.body.rotation.y = Math.sin(e.u.time.value * 0.6) * 0.15;
      e.parts.armL.rotation.x = e.parts.armR.rotation.x = Math.sin(e.u.time.value) * 0.1;
    }
    return;
  }
  if (e.T.boss) bossAwake = true;
  const sees = los(e.x, e.z, px, pz);
  let mx = 0, mz = 0, speed = e.T.speed * (mode === "hard" ? 1.1 : 1);
  const toward = () => {
    if (sees && dist < 9) return [dx / dist, dz / dist];
    const s = nextStep(e); if (!s) return [dx / (dist || 1), dz / (dist || 1)];
    const sx = s[0] - e.x, sz = s[1] - e.z, l = Math.hypot(sx, sz) || 1; return [sx / l, sz / l];
  };
  if (e.type === "spitter") {
    if (dist > 11 || !sees) { [mx, mz] = toward(); }
    else if (dist < 6.5) { mx = -dx / dist; mz = -dz / dist; speed *= 0.9; }
    else { mx = -dz / dist * Math.sin(e.u.time.value * 0.7); mz = dx / dist * Math.sin(e.u.time.value * 0.7); speed *= 0.6; }
    if (sees && dist < 18 && e.cd <= 0) { e.cd = e.T.cd + Math.random() * 0.8; e.atk = 0.6; spawnBall(e.x, 1.4, e.z, px, 1.1, pz, e.dmg); }
  } else if (e.T.boss) {
    if (dist > e.T.range * 0.8) [mx, mz] = toward();
    if (sees && dist > 6 && e.cd <= 0 && e.fireN <= 0) {
      e.fireN = 3.2;
      for (const a of Array.from({ length: e.T.fan || 3 }, (_, k) => (k - ((e.T.fan || 3) - 1) / 2) * 0.28)) { const c = Math.cos(a), s = Math.sin(a); spawnBall(e.x, 2.6, e.z, e.x + (dx * c - dz * s), 2.0, e.z + (dx * s + dz * c), e.dmg * 0.55, 9); }
      e.cd = 0.8; e.atk = 0.9;
    }
    e.fireN -= dt; e.spawnT -= dt;
    if (e.T.spawns && e.spawnT <= 0 && enemies.filter((o) => !o.dead && o.type === "crawler").length < 8) {
      e.spawnT = 6;
      const ang = Math.random() * 6.28, sx = e.x + Math.cos(ang) * 2.4, sz = e.z + Math.sin(ang) * 2.4;
      if (!blocked(sx, sz, 0.3)) { spawnEnemy({ t: "crawler", x: sx / CELL, y: sz / CELL }, mult); enemies[enemies.length - 1].state = "chase"; }
    }
    if (dist < e.T.range && e.cd <= 0) { e.wind = 0.45; e.cd = e.T.cd; e.atk = 0.9; }
  } else {
    if (dist > e.T.range * 0.85) [mx, mz] = toward();
    if (dist < e.T.range && e.cd <= 0) { e.wind = 0.35; e.cd = e.T.cd; e.atk = 0.9; }
  }
  if (e.wind > 0) { e.wind -= dt; if (e.wind <= 0 && Math.hypot(px - e.x, pz - e.z) < e.T.range * 1.25) { damagePlayer(e.dmg); noise(0.1, 0.2, 800); } mx = mz = 0; }
  // keep a little apart from friends
  for (const o of enemies) if (o !== e && !o.dead) {
    const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz);
    if (od > 0 && od < 1.1 * e.T.scale) { mx += ox / od * 0.8; mz += oz / od * 0.8; }
  }
  const ml = Math.hypot(mx, mz);
  if (ml > 0.01) {
    slide(e, mx / ml * speed * dt, mz / ml * speed * dt, e.T.r);
    e.yaw = Math.atan2(mx, mz); e.walk += dt * speed * 2.4;
  }
  const faceYaw = (sees ? Math.atan2(dx, dz) : e.yaw);
  e.g.rotation.y += Math.atan2(Math.sin(faceYaw - e.g.rotation.y), Math.cos(faceYaw - e.g.rotation.y)) * Math.min(1, dt * 8);
  e.g.position.x = e.x; e.g.position.z = e.z;
  e.atk -= dt;
  if (e.mixer) {
    e.g.position.y = e.T.hover || 0;
    if (e.atk > 0) playClip(e, "attack");
    else if (ml > 0.01) playClip(e, "walk", { speed: clamp(speed / 3.2, 0.7, 1.8) });
    else playClip(e, "idle");
    e.mixer.update(dt);
  } else {
    const sw = Math.sin(e.walk) * 0.8;
    e.parts.legL.rotation.x = sw; e.parts.legR.rotation.x = -sw;
    const lift = e.wind > 0 ? -2.2 * (1 - e.wind / 0.45) : 0;
    e.parts.armL.rotation.x = e.wind > 0 ? lift : -sw * 0.7; e.parts.armR.rotation.x = e.wind > 0 ? lift : sw * 0.7;
  }
}

// ---------------------------------------------------------------- main loop
function die() {
  if (!alive) return;
  alive = false; document.exitPointerLock?.();
  stopHum(); noise(0.6, 0.3, 300);
  finish(false);
}
function finish(won) {
  const total = score + intel * 50 + (won ? 1500 : 0);
  const isBest = total > (best[mode] || 0);
  if (isBest) { best[mode] = total; try { localStorage.setItem("fireember-best", JSON.stringify(best)); } catch { /* ok */ } }
  setTimeout(() => {
    loop.stop(); stopHum(); document.exitPointerLock?.();
    shell.end({
      score: total, seconds: Math.max(2, Math.round(seconds * 10) / 10),
      title: won ? "The signal is silent" : "You were overrun",
      detail: won ? `${MAPS[MAPS.length - 1].outro} Score ${total}: ${kills} kills, ${intel}/5 terminals read.` : `Score ${total}: ${kills} kills, ${intel}/5 terminals read.`,
    });
  }, won ? 600 : 1200);
}

function step(dt) {
  if (!alive && !ending) return;
  seconds += dt; fireCd -= dt; msgT -= dt; hurt = Math.max(0, hurt - dt * 1.4); flash = Math.max(0, flash - dt);
  kick = Math.max(0, kick - dt * 0.9);
  if (flash <= 0) { muzzleLight.intensity = 0; flashSprite.visible = false; }
  if (ending) {
    ending -= dt; reactorU.power.value = Math.max(0, ending / 3); if (reactorLight) reactorLight.intensity = 20 * reactorU.power.value;
    if (ending <= 0) { ending = 0; if (mapIndex < MAPS.length - 1) advanceMap(); else { alive = false; finish(true); } }
  }
  if (alive) {
    // look (keyboard / touch turning)
    yaw += ((held.turnL ? 1 : 0) - (held.turnR ? 1 : 0)) * 2.2 * dt;
    // move
    const fw = (held.forward ? 1 : 0) - (held.back ? 1 : 0), st = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    const sp = (held.sprint ? 7.6 : 5.0) * (fw || st ? 1 : 0), n = Math.hypot(fw, st) || 1;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const body = { x: px, z: pz };
    slide(body, (fx * fw + rx * st) / n * sp * dt, (fz * fw + rz * st) / n * sp * dt, 0.38);
    px = body.x; pz = body.z;
    if (sp) bobT += dt * (held.sprint ? 11 : 8);
    if (held.fire && (WEAPONS[weapon].auto || !held._fired)) { fire(); if (!WEAPONS[weapon].auto) held._fired = true; }
    if (!held.fire) held._fired = false;
  }
  // doors
  for (const d of doors.values()) {
    const cx = (d.x + 0.5) * CELL, cz = (d.y + 0.5) * CELL;
    const isLocked = d.kind === "R" && !hasKey;
    let want = 0;
    if (!isLocked) {
      if (Math.hypot(px - cx, pz - cz) < 3.4) want = 1;
      else for (const e of enemies) if (!e.dead && e.state !== "idle" && Math.hypot(e.x - cx, e.z - cz) < 2.6) { want = 1; break; }
    } else if (Math.hypot(px - cx, pz - cz) < 3 && hintCd <= 0) { say(`LOCKED. This door needs the ${def.keyName.toLowerCase()}.`, 3); hintCd = 4; }
    const prev = d.open;
    d.open += clamp(want - d.open, -dt * 1.6, dt * 1.6);
    if (Math.abs(prev - d.open) > 0.001) d.mesh.position.y = d.baseY + d.open * (WALL_H - 0.1);
    if (prev === 0 && d.open > 0) { noise(0.2, 0.1, 500); sfx.beep(90, 0.2, "square", 0.03, 40); }
  }
  hintCd -= dt;
  // pickups
  for (const p of pickups) {
    p.phase += dt * 2; p.mesh.rotation.y += dt * 1.5; p.mesh.position.y = 0.7 + Math.sin(p.phase) * 0.08;
    if (p.taken || Math.hypot(p.x - px, p.z - pz) > 1.4) continue;
    if (p.t === "health" && hp >= 100) continue;
    p.taken = true; scene.remove(p.mesh); flash = Math.max(flash, 0.0); pickupFx(p.t);
  }
  pickups = pickups.filter((p) => !p.taken);
  // zones and the story
  const z = def.zoneAt(Math.floor(px / CELL), Math.floor(pz / CELL));
  if (def.zones[z] && !zonesSeen[z]) { zonesSeen[z] = true; say(def.zones[z].join("  ·  "), 7); updateHud(); }
  // terminals and the console
  let prompt = "";
  for (const t of terminals) if (Math.hypot(t.x * CELL - px, t.y * CELL - pz) < 2.4) prompt = t.read ? "E: read again" : "E: read terminal";
  if (Math.hypot(def.CONSOLE.x * CELL - px, def.CONSOLE.y * CELL - pz) < 3.2) prompt = bossDead ? def.consoleText : `Console locked: ${def.bossName} is online`;
  if (prompt && msgT <= 0) $("banner").textContent = prompt; else if (!prompt && msgT <= 0 && $("banner").textContent) $("banner").textContent = "";
  // enemies, fireballs
  flowT -= dt;
  if (flowT <= 0) { flowT = 0.35; computeFlow(); }
  for (const e of enemies) updateEnemy(e, dt);
  for (const b of balls) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.life -= dt; b.u.time.value += dt;
    b.mesh.position.set(b.x, b.y, b.z); b.mesh.lookAt(camera.getWorldPosition(new THREE.Vector3()));
    if (alive && Math.hypot(b.x - px, b.z - pz) < 0.75 && b.y > 0 && b.y < 2.1) { damagePlayer(b.dmg); b.life = 0; }
    else if (solidAt(Math.floor(b.x / CELL), Math.floor(b.z / CELL)) || b.y < 0 || b.y > WALL_H) b.life = 0;
    if (b.life <= 0) scene.remove(b.mesh);
  }
  balls = balls.filter((b) => b.life > 0);
  if (Math.floor(seconds * 4) !== Math.floor((seconds - dt) * 4)) updateHud();
}

function pickupFx(t) {
  flash = 0.001; postUniforms.flash.value = 0.12;
  if (t === "health") { hp = Math.min(100, hp + 35); say("Medkit +35", 1.5); }
  else if (t === "ammo") { bullets += 24; shells += 4; say("Ammo +24 bullets, +4 shells", 1.5); }
  else if (t === "shotgun") { owned.shotgun = true; shells += 8; selectWeapon("shotgun"); say("SCATTERGUN. Close range, huge damage. (key 2)", 4); }
  else if (t === "rifle") { owned.rifle = true; bullets += 30; selectWeapon("rifle"); say("EMBER RIFLE. Hold fire. (key 3)", 4); }
  else if (t === "keycard") { hasKey = true; say(`${def.keyName}. ${def.keyHint}`, 6); }
  sfx.beep(700, 0.12, "triangle", 0.06, 500);
  updateHud();
}

function useKey() {
  if (!alive || ending) return;
  for (const t of terminals) if (Math.hypot(t.x * CELL - px, t.y * CELL - pz) < 2.4) {
    if (!t.read) { t.read = true; t.u.read.value = 1; intel++; }
    say(`${t.title}: ${t.text}`, 13); sfx.beep(520, 0.1, "triangle", 0.05, 300); return;
  }
  if (Math.hypot(def.CONSOLE.x * CELL - px, def.CONSOLE.y * CELL - pz) < 3.2) {
    if (!bossDead) { say(`Console locked: ${def.bossName} is still online.`, 3); return; }
    ending = 3.5; say(def.outro, 6); noise(0.8, 0.3, 400); updateHud();
  }
}

// ---------------------------------------------------------------- drawing
const clock = new THREE.Clock();
function draw() {
  const t = clock.getElapsedTime();
  camera.position.set(px, 1.65 + Math.sin(bobT) * 0.045, pz);
  camera.rotation.set(pitch, yaw, Math.sin(bobT * 0.5) * 0.004);
  const g = guns[weapon];
  g.position.set(0.26 + Math.sin(bobT * 0.5) * 0.012, -0.26 + Math.abs(Math.sin(bobT)) * 0.012 - kick * 0.1, -0.55 + kick * 0.9);
  g.rotation.x = kick * 1.2;
  reactorU.time.value = t; flashSprite.material.uniforms.time.value = t;
  for (const u of screenMats) u.time.value = t;
  for (const l of lamps) l.p.intensity = l.base * (0.88 + 0.12 * Math.sin(t * 7 + l.phase) * Math.sin(t * 3.1 + l.phase * 2));
  if (!ending && reactorLight) reactorLight.intensity = 19 + Math.sin(t * 4) * 2.5;
  postUniforms.time.value = t; postUniforms.hurt.value = hurt; postUniforms.health.value = clamp(hp / 100, 0, 1);
  postUniforms.flash.value = Math.max(0, postUniforms.flash.value - 0.01);
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
}

// ---------------------------------------------------------------- wiring
const loop = createLoop(step, draw);
const shell = createShell({
  order: "desc",
  onPlay(m) {
    for (const k in held) held[k] = false;
    reset(m); startHum(); loop.start();
    lockPointer();
  },
  onPause() { loop.stop(); stopHum(); },
  onResume() { loop.start(); startHum(); say("Click the screen to look around with the mouse.", 4); },
  onMenu() { loop.stop(); stopHum(); document.exitPointerLock?.(); },
});

function lockPointer() {
  try { const r = canvas.requestPointerLock?.(); if (r && r.catch) r.catch(() => {}); } catch { /* no mouse capture here: arrow keys still work */ }
}
const KEYS = {
  KeyW: "forward", ArrowUp: "forward", KeyS: "back", ArrowDown: "back", KeyA: "left", KeyD: "right",
  ArrowLeft: "turnL", ArrowRight: "turnR", ShiftLeft: "sprint", ShiftRight: "sprint", Space: "fire",
};
addEventListener("keydown", (e) => {
  if (shell.state !== "playing") return;
  const k = KEYS[e.code];
  if (k) { e.preventDefault(); held[k] = true; return; }
  if (e.repeat) return;
  if (e.code === "KeyE") useKey();
  else if (e.code === "KeyF") { flashlight.visible = !flashlight.visible; sfx.beep(1200, 0.03, "square", 0.03); }
  else if (e.code === "Digit1") selectWeapon("pistol");
  else if (e.code === "Digit2") selectWeapon("shotgun");
  else if (e.code === "Digit3") selectWeapon("rifle");
  else if (e.code === "KeyQ") { const order = ["pistol", "shotgun", "rifle"].filter((w) => owned[w]); selectWeapon(order[(order.indexOf(weapon) + 1) % order.length]); }
});
addEventListener("keyup", (e) => { const k = KEYS[e.code]; if (k) held[k] = false; });
document.addEventListener("pointerlockchange", () => {
  locked = document.pointerLockElement === canvas;
  if (!locked && shell.state === "playing" && alive && !ending) shell.pause();
});
document.addEventListener("mousemove", (e) => {
  if (!locked || shell.state !== "playing") return;
  yaw -= e.movementX * 0.0022; pitch = clamp(pitch - e.movementY * 0.0022, -1.35, 1.35);
});
canvas.addEventListener("pointerdown", (e) => {
  if (shell.state !== "playing") return;
  if (e.pointerType === "mouse") {
    if (!locked) { lockPointer(); return; }
    if (e.button === 0) held.fire = true;
  } else { touchLook = { x: e.clientX, y: e.clientY }; }
});
let touchLook = null;
addEventListener("pointerup", (e) => { if (e.button === 0) held.fire = false; touchLook = null; });
canvas.addEventListener("pointermove", (e) => {
  if (!touchLook || e.pointerType === "mouse") return;
  yaw -= (e.clientX - touchLook.x) * 0.006; pitch = clamp(pitch - (e.clientY - touchLook.y) * 0.006, -1.35, 1.35);
  touchLook = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
bindTouch(held, (k) => { if (k === "use") useKey(); });

// A first frame behind the menu: stand at the dock and look east.
px = def.START.x * CELL; pz = def.START.y * CELL; yaw = def.START.yaw; pitch = 0; hp = 100; bobT = 0; kick = 0; weapon = "pistol"; hurt = 0; flash = 0; owned = { pistol: true };
selectWeapon("pistol");
draw();
playBtn.disabled = false;
playBtn.textContent = "Play";

if (new URLSearchParams(location.search).has("dev")) {
  window.fireember = {
    held, step, draw, fire, useKey, solidAt, get grid() { return grid; }, goMap: (i) => enterMap(i), THREE, renderer, scene, camera,
    state: () => ({ px, pz, yaw, pitch, hp, bullets, shells, owned: { ...owned }, weapon, kills, intel, score, hasKey, bossDead, ending, alive, enemies: enemies.length, alive_enemies: enemies.filter((e) => !e.dead).length, doors: [...doors.values()].map((d) => d.open) }),
    tp(x, y, ang) { px = x * CELL; pz = y * CELL; if (ang !== undefined) yaw = ang; },
    look(y, p = 0) { yaw = y; pitch = p; },
    enemies: () => enemies, pickups: () => pickups,
    give() { owned.shotgun = owned.rifle = true; bullets = 999; shells = 99; updateHud(); },
    god() { hp = 1e9; },
  };
}
