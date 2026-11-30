// Backrooms: Level 0. A procedurally generated maze of yellow rooms. Find the green EXIT light.
// Something is in here with you: it only moves when you are not looking at it.
// three.js (MIT, vendored). Every texture is painted in code, nothing is downloaded. Custom GLSL shaders below.
import * as THREE from "./three.module.min.js";
import { $, createShell, createLoop, sfx, clamp, bindTouch } from "./common.js";

const canvas = $("scene");
const playBtn = $("play-btn");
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
scene.background = new THREE.Color(0x1a1608);
scene.fog = new THREE.FogExp2(0x2a2410, 0.032);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 90);
camera.rotation.order = "YXZ";
scene.add(camera);

// ---------------------------------------------------------------- our screen shader: old-camcorder look
const post = {
  vertex: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragment: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float time, fear, aspect, fade, lights;
    uniform vec2 res;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    void main() {
      vec2 c = vUv - 0.5;
      vec2 uv = vUv;
      // tracking wobble that gets worse when the thing is near
      float band = smoothstep(0.97, 1.0, sin(uv.y * 3.0 + time * 0.7) * 0.5 + 0.5);
      uv.x += band * (0.006 + fear * 0.03) * sin(uv.y * 80.0 + time * 20.0);
      uv += c * dot(c, c) * (0.05 + fear * 0.12);               // lens bend
      vec2 off = c * (0.004 + fear * 0.018);
      vec3 col = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
      col *= 0.92 + 0.08 * sin(vUv.y * res.y * 1.2);            // scanlines
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(lum), col, 0.78 - fear * 0.4);             // washed out colour
      col *= vec3(1.06, 1.0, 0.82);                              // sickly yellow grade
      col *= smoothstep(1.1, 0.25, length(c * vec2(aspect, 1.0)) * 1.2);
      col += (hash(vUv * res + fract(time) * 97.0) - 0.5) * (0.04 + fear * 0.1);
      col = mix(col, vec3(lum * 0.25, 0.0, 0.0), clamp(fear * fear * 0.6, 0.0, 0.6));
      col *= fade * lights;
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
};
const postUniforms = {
  tDiffuse: { value: rt.texture }, time: { value: 0 }, fear: { value: 0 }, lights: { value: 1 }, fade: { value: 1 },
  aspect: { value: innerWidth / innerHeight }, res: { value: new THREE.Vector2(innerWidth * PR, innerHeight * PR) },
};
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: postUniforms, vertexShader: post.vertex, fragmentShader: post.fragment, depthTest: false }));
postQuad.frustumCulled = false;
postScene.add(postQuad);
addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight);
  rt.setSize(Math.floor(innerWidth * PR), Math.floor(innerHeight * PR));
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  postUniforms.aspect.value = innerWidth / innerHeight;
  postUniforms.res.value.set(innerWidth * PR, innerHeight * PR);
});

// ---------------------------------------------------------------- textures painted in code
function rand(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
function canvasTex(size, paint) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"); paint(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function stains(g, n, size, r, dark) {
  for (let i = 0; i < n; i++) {
    const x = r() * size, y = r() * size, rad = 8 + r() * 50;
    const gr = g.createRadialGradient(x, y, 1, x, y, rad);
    gr.addColorStop(0, `rgba(${dark},${(0.05 + r() * 0.12).toFixed(2)})`); gr.addColorStop(1, `rgba(${dark},0)`);
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}
// the famous wallpaper: pale yellow with columns of stacked chevrons
const wallTex = canvasTex(512, (g, s) => {
  const r = rand(7);
  g.fillStyle = "#b9aa5c"; g.fillRect(0, 0, s, s);
  const colW = s / 8;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? "rgba(255,245,170,0.14)" : "rgba(60,50,10,0.10)"; g.fillRect(i * colW, 0, colW, s);
    g.strokeStyle = "rgba(112,98,36,0.75)"; g.lineWidth = 5; g.lineJoin = "miter";
    for (let y = 14; y < s; y += 30) {
      const cx = i * colW + colW / 2;
      g.beginPath(); g.moveTo(cx - 17, y + 12); g.lineTo(cx, y - 4); g.lineTo(cx + 17, y + 12); g.stroke();
    }
  }
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,250,200"},${(r() * 0.07).toFixed(3)})`; g.fillRect(r() * s, r() * s, 2, 2); }
  stains(g, 14, s, r, "70,50,10");
});
const carpetTex = canvasTex(256, (g, s) => {
  const r = rand(11);
  g.fillStyle = "#74663a"; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 26000; i++) { const v = 80 + r() * 60; g.fillStyle = `rgba(${v + 30},${v + 18},${v - 20},${(0.12 + r() * 0.2).toFixed(2)})`; g.fillRect(r() * s, r() * s, 2, 1 + r() * 3); }
  stains(g, 10, s, r, "30,20,5");
});
const ceilTex = canvasTex(256, (g, s) => {
  const r = rand(13);
  g.fillStyle = "#cdc59d"; g.fillRect(0, 0, s, s);
  g.strokeStyle = "rgba(90,80,50,0.55)"; g.lineWidth = 3; g.strokeRect(0, 0, s, s);
  g.strokeStyle = "rgba(90,80,50,0.25)"; g.lineWidth = 1; g.beginPath(); g.moveTo(s / 2, 0); g.lineTo(s / 2, s); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(80,70,40,${(r() * 0.35).toFixed(2)})`; g.fillRect(r() * s, r() * s, 2, 2); }
  stains(g, 6, s, r, "90,60,10");
});
const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, bumpMap: wallTex, bumpScale: 0.5, roughness: 0.92, metalness: 0 });
const floorMat = new THREE.MeshStandardMaterial({ map: carpetTex, bumpMap: carpetTex, bumpScale: 2, roughness: 1, metalness: 0 });
const ceilMat = new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.95, metalness: 0 });
const panelMat = new THREE.MeshBasicMaterial({ color: 0xfff4c4 });

// ---------------------------------------------------------------- the level: random rooms joined by corridors
const N = 44, CELL = 2.5, WALL_H = 3.0;
let grid, rooms, startCell, exitCell, lightsList, notesList, dist = new Int16Array(N * N);
let world, lightPool = [], exitLight, exitMesh, noteMeshes = [], panelMesh;

function generate(seed) {
  const R = rand(seed), ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const g = Array.from({ length: N }, () => new Uint8Array(N).fill(1)); // 1 = wall
  rooms = [];
  for (let tries = 0; tries < 200 && rooms.length < 20; tries++) {
    const w = ri(4, 11), h = ri(4, 11), x = ri(2, N - w - 3), y = ri(2, N - h - 3);
    if (rooms.some((o) => x < o.x + o.w + 2 && x + w + 2 > o.x && y < o.y + o.h + 2 && y + h + 2 > o.y)) continue;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = 0;
    rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
  }
  const carve = (x, y, wide) => { for (let j = 0; j < (wide ? 2 : 1); j++) for (let i = 0; i < (wide ? 2 : 1); i++) if (x + i > 0 && y + j > 0 && x + i < N - 1 && y + j < N - 1) g[y + j][x + i] = 0; };
  const link = (a, b) => {
    const wide = R() < 0.3; let x = a.cx, y = a.cy;
    while (x !== b.cx) { carve(x, y, wide); x += Math.sign(b.cx - x); }
    while (y !== b.cy) { carve(x, y, wide); y += Math.sign(b.cy - y); }
  };
  for (let i = 1; i < rooms.length; i++) {
    let best = rooms[0], bd = 1e9;
    for (let j = 0; j < i; j++) { const d = Math.abs(rooms[j].cx - rooms[i].cx) + Math.abs(rooms[j].cy - rooms[i].cy); if (d < bd) { bd = d; best = rooms[j]; } }
    link(rooms[i], best);
  }
  for (let k = 0; k < 5; k++) link(rooms[ri(0, rooms.length - 1)], rooms[ri(0, rooms.length - 1)]); // loops
  for (const rm of rooms) { // pillars in the big rooms, dead-end closets off the sides
    if (rm.w >= 6 && rm.h >= 6) for (let j = rm.y + 1; j < rm.y + rm.h - 1; j += 3) for (let i = rm.x + 1; i < rm.x + rm.w - 1; i += 3) if (R() < 0.55 && !(i === rm.cx && j === rm.cy)) g[j][i] = 1;
    if (R() < 0.6) { const len = ri(2, 5); for (let k = 1; k <= len; k++) { const x = rm.x + rm.w - 1 + k; if (x < N - 1 && g[rm.y + 1][x] === 1 && g[rm.y + 1][x + 1] !== 0) g[rm.y + 1][x] = 0; else break; } }
  }
  grid = g;
  startCell = { x: rooms[0].cx, y: rooms[0].cy };
  flowFrom(startCell.x, startCell.y);
  let far = rooms[0];
  for (const rm of rooms) if (dist[rm.cy * N + rm.cx] > dist[far.cy * N + far.cx]) far = rm;
  exitCell = { x: far.cx, y: far.cy };
  grid[startCell.y][startCell.x] = 0; grid[exitCell.y][exitCell.x] = 0;
  // ceiling lights on a regular spacing, a few dead
  lightsList = [];
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (!g[y][x] && x % 3 === 1 && y % 3 === 1) lightsList.push({ x, y, dead: R() < 0.1, phase: R() * 100, flick: R() < 0.12 });
  // scrawled notes in random side rooms
  notesList = [];
  const texts = [
    "DON'T LOOK AWAY. IT ONLY MOVES WHEN YOU DO.", "THE HUM GETS LOUDER NEAR THE EXIT. FOLLOW IT.",
    "I WALKED 200 ROOMS. THEY ALL LOOK THE SAME. THEY ARE NOT THE SAME.", "THE EXIT IS GREEN. IT IS THE ONLY GREEN THING HERE.",
  ];
  const pool = rooms.filter((r) => r !== rooms[0] && !(r.cx === exitCell.x && r.cy === exitCell.y));
  for (let i = 0; i < texts.length && pool.length; i++) { const rm = pool.splice(ri(0, pool.length - 1), 1)[0]; notesList.push({ x: rm.cx + 0.5, y: rm.cy + 0.5, text: texts[i], read: false }); }
}

// breadth-first distance map from a cell (used for placing things and for the stalker's pathing)
function flowFrom(sx, sy) {
  dist.fill(-1); const q = [sy * N + sx]; dist[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % N, cy = (c / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx >= 0 && ny >= 0 && nx < N && ny < N && !grid[ny][nx] && dist[ny * N + nx] < 0) { dist[ny * N + nx] = dist[c] + 1; q.push(ny * N + nx); }
    }
  }
}
const solidAt = (cx, cy) => cx < 0 || cy < 0 || cx >= N || cy >= N || grid[cy][cx] === 1;
function blocked(x, z, r) {
  for (const [ox, oz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) if (solidAt(Math.floor((x + ox) / CELL), Math.floor((z + oz) / CELL))) return true;
  return false;
}
function slide(b, dx, dz, r) { if (!blocked(b.x + dx, b.z, r)) b.x += dx; if (!blocked(b.x, b.z + dz, r)) b.z += dz; }
function los(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), n = Math.ceil(L / 0.5);
  for (let i = 1; i < n; i++) if (solidAt(Math.floor((ax + dx * i / n) / CELL), Math.floor((az + dz * i / n) / CELL))) return false;
  return true;
}

// ---------------------------------------------------------------- building the 3D level from the grid
function buildWorld() {
  if (world) { scene.remove(world); world.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  world = new THREE.Group(); scene.add(world);
  const b = { wall: { p: [], n: [], u: [], i: [] }, floor: { p: [], n: [], u: [], i: [] }, ceil: { p: [], n: [], u: [], i: [] }, panel: { p: [], n: [], u: [], i: [] } };
  const quad = (k, a, bb, c, d, n, ur, vr) => {
    const o = b[k], base = o.p.length / 3;
    for (const p of [a, bb, c, d]) { o.p.push(...p); o.n.push(...n); }
    o.u.push(0, 0, ur, 0, ur, vr, 0, vr); o.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const x0 = x * CELL, x1 = x0 + CELL, z0 = y * CELL, z1 = z0 + CELL, v = WALL_H / CELL * 1.2;
    if (grid[y][x] === 1) {
      if (!solidAt(x, y - 1)) quad("wall", [x1, 0, z0], [x0, 0, z0], [x0, WALL_H, z0], [x1, WALL_H, z0], [0, 0, -1], 1.2, v);
      if (!solidAt(x, y + 1)) quad("wall", [x0, 0, z1], [x1, 0, z1], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, 0, 1], 1.2, v);
      if (!solidAt(x - 1, y)) quad("wall", [x0, 0, z0], [x0, 0, z1], [x0, WALL_H, z1], [x0, WALL_H, z0], [-1, 0, 0], 1.2, v);
      if (!solidAt(x + 1, y)) quad("wall", [x1, 0, z1], [x1, 0, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [1, 0, 0], 1.2, v);
    } else {
      quad("floor", [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0], 1.2, 1.2);
      quad("ceil", [x0, WALL_H, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, -1, 0], 1.2, 1.2);
    }
  }
  for (const l of lightsList) { // the panels: flat glowing rectangles in the ceiling
    const cx = (l.x + 0.5) * CELL, cz = (l.y + 0.5) * CELL, hw = 0.75, hd = 0.35, y = WALL_H - 0.01;
    if (!l.dead) quad("panel", [cx - hw, y, cz - hd], [cx + hw, y, cz - hd], [cx + hw, y, cz + hd], [cx - hw, y, cz + hd], [0, -1, 0], 1, 1);
  }
  const mats = { wall: wallMat, floor: floorMat, ceil: ceilMat, panel: panelMat };
  for (const [k, o] of Object.entries(b)) {
    if (!o.p.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(o.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(o.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(o.u, 2));
    g.setIndex(o.i);
    const m = new THREE.Mesh(g, mats[k]); world.add(m);
    if (k === "panel") panelMesh = m;
  }
  // the exit: a glowing green doorway you can see from far away
  exitMesh = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 0.2), new THREE.MeshBasicMaterial({ color: 0x1fff6a }));
  frame.position.y = 1.2;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.28), new THREE.MeshBasicMaterial({ color: 0xeafff0 }));
  sign.position.set(0, 2.55, 0.11);
  exitMesh.add(frame, sign);
  exitMesh.position.set((exitCell.x + 0.5) * CELL, 0, (exitCell.y + 0.5) * CELL);
  world.add(exitMesh);
  exitLight = new THREE.PointLight(0x30ff80, 8, 16, 1.5); exitLight.position.set(exitMesh.position.x, 1.8, exitMesh.position.z + 0.4); world.add(exitLight);
  // notes on the floor
  noteMeshes = notesList.map((n) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), new THREE.MeshBasicMaterial({ color: 0xf4f0e0 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * 3; m.position.set(n.x * CELL, 0.02, n.y * CELL); world.add(m); return m;
  });
  // a small pool of real lights that follows the player between the ceiling panels
  if (!lightPool.length) for (let i = 0; i < 7; i++) { const p = new THREE.PointLight(0xfff0b8, 6, 13, 1.4); scene.add(p); lightPool.push(p); }
}

// ---------------------------------------------------------------- the stalker: black, tall, still while you look
const stalkMat = new THREE.MeshBasicMaterial({ color: 0x030303 });
const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
function makeStalker() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const add = (w, h, d, x, y, z, mat = stalkMat, parent = body) => { const m = new THREE.Mesh(boxGeo, mat); m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m; };
  add(0.38, 1.0, 0.24, 0, 1.7, 0);                      // torso
  const head = add(0.26, 0.32, 0.26, 0, 2.38, 0.02);
  add(0.05, 0.05, 0.02, -0.07, 2.42, 0.16, eyeMat); add(0.05, 0.05, 0.02, 0.07, 2.42, 0.16, eyeMat); // eyes
  add(0.16, 0.025, 0.02, 0, 2.3, 0.16, eyeMat);          // thin smile
  const legL = new THREE.Group(), legR = new THREE.Group(), armL = new THREE.Group(), armR = new THREE.Group();
  for (const [grp, x, y, w, h] of [[legL, -0.1, 1.2, 0.12, 1.2], [legR, 0.1, 1.2, 0.12, 1.2], [armL, -0.26, 2.1, 0.09, 1.5], [armR, 0.26, 2.1, 0.09, 1.5]]) {
    const m = new THREE.Mesh(boxGeo, stalkMat); m.scale.set(w, h, w); m.position.y = -h / 2; grp.add(m); grp.position.set(x, y, 0); body.add(grp);
  }
  scene.add(g);
  return { g, body, head, legL, legR, armL, armR };
}

// ---------------------------------------------------------------- game state
const held = {};
let mode = "normal", alive = false, locked = false, finishing = 0;
let px, pz, yaw, pitch, seconds, stamina, bobT, notesRead, roomsSeen, score, fear, flick, nextSpawn, stalkers = [], msgT, flowT = 0, hum = null, beatT = 0;
const visited = new Set();
let best = {};
try { best = JSON.parse(localStorage.getItem("backrooms-best")) || {}; } catch { best = {}; }
const say = (text, secs = 5) => { $("banner").textContent = text; msgT = secs; };
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// ---------------------------------------------------------------- audio: a hum you can walk toward
let actx = null;
function audio() { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); return actx; }
function startHum() {
  if (sfx.muted || hum) return;
  try {
    const a = audio(), master = a.createGain(), f = a.createBiquadFilter(); master.gain.value = 0.05; f.type = "lowpass"; f.frequency.value = 600;
    const o1 = a.createOscillator(), o2 = a.createOscillator(), o3 = a.createOscillator(), exitG = a.createGain();
    o1.type = "sawtooth"; o1.frequency.value = 60; o2.type = "triangle"; o2.frequency.value = 120.8; o3.type = "sine"; o3.frequency.value = 180; exitG.gain.value = 0;
    o1.connect(f); o2.connect(f); o3.connect(exitG); exitG.connect(f); f.connect(master).connect(a.destination);
    o1.start(); o2.start(); o3.start();
    hum = { exitG, filter: f, stop() { try { o1.stop(); o2.stop(); o3.stop(); } catch { /* done */ } } };
  } catch { /* no audio: fine */ }
}
function stopHum() { if (hum) { hum.stop(); hum = null; } }
function thud(vol = 0.05, freq = 260) {
  if (sfx.muted) return;
  try {
    const a = audio(), n = Math.floor(a.sampleRate * 0.08), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = buf; f.type = "lowpass"; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f).connect(g).connect(a.destination); s.start();
  } catch { /* fine */ }
}

// ---------------------------------------------------------------- run control
function reset(m) {
  mode = m;
  generate((Math.random() * 1e9) | 0);
  buildWorld();
  for (const s of stalkers) scene.remove(s.g);
  stalkers = [];
  px = (startCell.x + 0.5) * CELL; pz = (startCell.y + 0.5) * CELL; yaw = 0; pitch = 0;
  seconds = 0; stamina = 100; bobT = 0; notesRead = 0; roomsSeen = 0; score = 0; fear = 0; flick = 0; msgT = 0; finishing = 0; flowT = 0; beatT = 0;
  nextSpawn = m === "hard" ? 12 : 25; visited.clear();
  // face the way out of the first room: toward the nearest open neighbour that leads somewhere
  yaw = Math.atan2(-(exitCell.x - startCell.x), -(exitCell.y - startCell.y));
  alive = true; postUniforms.fade.value = 1;
  updateHud();
  say(m === "hard" ? "LEVEL 0. You noclipped out of reality. Find the green light. There is more than one of them." : "LEVEL 0. You noclipped out of reality. Find the green light.", 8);
}

function spawnStalker() {
  flowFrom(Math.floor(px / CELL), Math.floor(pz / CELL));
  const cands = [];
  for (let i = 0; i < N * N; i++) if (dist[i] >= 16 && dist[i] <= 34) cands.push(i);
  if (!cands.length) return;
  const c = cands[Math.floor(Math.random() * cands.length)];
  const s = { ...makeStalker(), x: ((c % N) + 0.5) * CELL, z: (((c / N) | 0) + 0.5) * CELL, walk: 0, frozen: false };
  s.g.position.set(s.x, 0, s.z);
  stalkers.push(s);
  if (stalkers.length === 1) say("The hum changes. Something has noticed you.", 5);
}

function die() {
  if (!alive) return;
  alive = false; document.exitPointerLock?.(); stopHum(); thud(0.3, 900);
  postUniforms.fear.value = 1; finish(false);
}
function win() {
  if (finishing || !alive) return;
  finishing = 2.5; say("You step through the green door. The humming stops.", 5);
}
function finish(won) {
  const total = Math.floor(seconds * 5) + roomsSeen * 40 + notesRead * 100 + (won ? 3000 + Math.max(0, Math.floor(2000 - seconds * 5)) : 0);
  const isBest = total > (best[mode] || 0);
  if (isBest) { best[mode] = total; try { localStorage.setItem("backrooms-best", JSON.stringify(best)); } catch { /* ok */ } }
  setTimeout(() => {
    loop.stop(); stopHum(); document.exitPointerLock?.();
    shell.end({
      score: total, seconds: Math.max(2, Math.round(seconds * 10) / 10),
      title: won ? "You got out" : "It caught you",
      detail: `${won ? "You found the exit in " + fmt(seconds) + "." : "You lasted " + fmt(seconds) + "."} Score ${total}: ${roomsSeen} rooms, ${notesRead}/4 notes.`,
    });
  }, won ? 800 : 1400);
}
function updateHud() {
  $("time").textContent = fmt(seconds); $("stam").textContent = Math.round(stamina); $("notes").textContent = `${notesRead}/4`;
}

// ---------------------------------------------------------------- per-frame update
const lastPicked = [];
function step(dt) {
  if (!alive && !finishing) return;
  seconds += dt; msgT -= dt; flick = Math.max(0, flick - dt);
  if (alive) {
    yaw += ((held.turnL ? 1 : 0) - (held.turnR ? 1 : 0)) * 2.0 * dt;
    const fw = (held.forward ? 1 : 0) - (held.back ? 1 : 0), st = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    const moving = fw || st, sprint = held.sprint && stamina > 2 && moving;
    stamina = clamp(stamina + (sprint ? -22 : moving ? 6 : 14) * dt, 0, 100);
    const sp = (sprint ? 6.2 : 3.6) * (moving ? 1 : 0), n = Math.hypot(fw, st) || 1;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const body = { x: px, z: pz };
    slide(body, (fx * fw + rx * st) / n * sp * dt, (fz * fw + rz * st) / n * sp * dt, 0.35);
    px = body.x; pz = body.z;
    if (sp) { const before = Math.floor(bobT / Math.PI); bobT += dt * (sprint ? 12 : 8); if (Math.floor(bobT / Math.PI) !== before) thud(sprint ? 0.07 : 0.045); }
    // exploring: every new room is worth a few points
    const cx = Math.floor(px / CELL), cy = Math.floor(pz / CELL);
    const room = rooms.findIndex((r) => cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h);
    if (room >= 0 && !visited.has(room)) { visited.add(room); roomsSeen++; }
    // notes
    notesList.forEach((nt, i) => { if (!nt.read && Math.hypot(nt.x * CELL - px, nt.y * CELL - pz) < 1.7) { nt.read = true; notesRead++; noteMeshes[i].visible = false; say("A note, scrawled in marker: " + nt.text, 7); thud(0.05, 1200); } });
    // the exit
    if (Math.hypot(exitMesh.position.x - px, exitMesh.position.z - pz) < 1.6) win();
    // the hum swells the closer you are to the exit
    if (hum) { const d = Math.hypot(exitMesh.position.x - px, exitMesh.position.z - pz); hum.exitG.gain.value = clamp(1.4 - d / 30, 0, 1.2); }
  }
  if (finishing) { finishing -= dt; postUniforms.fade.value = clamp(finishing / 1.2, 0, 1); if (finishing <= 0) { finishing = 0; alive = false; finish(true); } }
  // stalkers
  if (alive && stalkers.length < (mode === "hard" ? 3 : 2) && seconds >= nextSpawn) { spawnStalker(); nextSpawn = seconds + (mode === "hard" ? 40 : 70); }
  flowT -= dt;
  if (flowT <= 0 && stalkers.length) { flowT = 0.4; flowFrom(Math.floor(px / CELL), Math.floor(pz / CELL)); }
  let nearest = 99;
  const fwx = -Math.sin(yaw), fwz = -Math.cos(yaw);
  for (const s of stalkers) {
    const dx = px - s.x, dz = pz - s.z, d = Math.hypot(dx, dz) || 0.001;
    nearest = Math.min(nearest, d);
    const inView = (-dx * fwx - dz * fwz) / d > 0.4 && d < 40 && los(px, pz, s.x, s.z); // (dx,dz) points from it to you
    s.frozen = inView && alive;
    if (alive && !s.frozen) {
      const speed = (mode === "hard" ? 4.1 : 3.4) + Math.min(1.2, seconds / 200);
      let tx = dx / d, tz = dz / d;
      if (!los(s.x, s.z, px, pz)) { // follow the maze toward the player
        const cx = Math.floor(s.x / CELL), cy = Math.floor(s.z / CELL), here = dist[cy * N + cx];
        let bestV = here, bt = null;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + ox, ny = cy + oy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const v = dist[ny * N + nx]; if (v >= 0 && v < bestV) { bestV = v; bt = [(nx + 0.5) * CELL - s.x, (ny + 0.5) * CELL - s.z]; } }
        if (bt) { const l = Math.hypot(bt[0], bt[1]) || 1; tx = bt[0] / l; tz = bt[1] / l; }
      }
      slide(s, tx * speed * dt, tz * speed * dt, 0.3); s.walk += dt * speed * 2.2;
      s.g.rotation.y = Math.atan2(tx, tz);
    }
    s.g.position.set(s.x, 0, s.z);
    const sw = s.frozen ? 0 : Math.sin(s.walk) * 0.6;
    s.legL.rotation.x = sw; s.legR.rotation.x = -sw; s.armL.rotation.x = -sw * 0.5; s.armR.rotation.x = sw * 0.5;
    s.head.rotation.z = s.frozen ? 0.18 : 0; // it tilts its head when you stare
    if (alive && d < 1.0) { die(); }
  }
  // fear: grows when it is close, drives the screen shader, the light flicker and the heartbeat
  const target = nearest < 14 ? clamp(1 - nearest / 14, 0, 1) : 0;
  fear += (target - fear) * Math.min(1, dt * 3);
  if (alive && fear > 0.15) { beatT -= dt; if (beatT <= 0) { beatT = 0.9 - fear * 0.55; thud(0.12 * fear + 0.03, 140); } if (Math.random() < fear * 0.04) flick = 0.12 + Math.random() * 0.2; }
  if (hum) hum.filter.frequency.value = 600 - fear * 380;
  if (Math.floor(seconds * 4) !== Math.floor((seconds - dt) * 4)) updateHud();
}

// ---------------------------------------------------------------- drawing
const clock = new THREE.Clock();
const flashlight = new THREE.SpotLight(0xfff2cc, 26, 24, 0.45, 0.6, 1.4);
flashlight.position.set(0.1, -0.1, 0); flashlight.target.position.set(0, 0, -5);
camera.add(flashlight, flashlight.target);
flashlight.visible = false;
scene.add(new THREE.AmbientLight(0x8a7a40, 2.0));

function draw() {
  const t = clock.getElapsedTime();
  camera.position.set(px, 1.62 + Math.sin(bobT) * 0.04, pz);
  camera.rotation.set(pitch, yaw, Math.sin(bobT * 0.5) * 0.005);
  // light pool: the nearest ceiling panels become real lights; the whole place buzzes and flickers
  const lightK = flick > 0 ? (Math.random() < 0.5 ? 0.15 : 0.7) : 1;
  const near = lightsList.filter((l) => !l.dead).map((l) => ({ l, d: Math.hypot((l.x + 0.5) * CELL - px, (l.y + 0.5) * CELL - pz) })).sort((a, b) => a.d - b.d).slice(0, lightPool.length);
  near.forEach(({ l }, i) => {
    const p = lightPool[i]; p.position.set((l.x + 0.5) * CELL, WALL_H - 0.3, (l.y + 0.5) * CELL);
    const lf = l.flick ? (Math.sin(t * 30 + l.phase) > 0.2 ? 1 : 0.25) : 0.94 + 0.06 * Math.sin(t * 50 + l.phase);
    p.intensity = 11 * lf * lightK;
  });
  for (let i = near.length; i < lightPool.length; i++) lightPool[i].intensity = 0;
  panelMat.color.setRGB(1, 0.96, 0.77).multiplyScalar(0.55 + 0.45 * lightK);
  if (exitLight) exitLight.intensity = 7 + Math.sin(t * 3) * 2;
  postUniforms.time.value = t; postUniforms.fear.value = Math.max(fear, finishing ? 0 : 0); postUniforms.lights.value = lightK < 1 ? 0.8 : 1;
  renderer.setRenderTarget(rt); renderer.render(scene, camera);
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}

// ---------------------------------------------------------------- wiring
const loop = createLoop(step, draw);
function lockPointer() {
  try { const r = canvas.requestPointerLock?.(); if (r && r.catch) r.catch(() => {}); } catch { /* arrow keys still work */ }
}
const shell = createShell({
  order: "desc",
  onPlay(m) { for (const k in held) held[k] = false; reset(m); startHum(); loop.start(); lockPointer(); },
  onPause() { loop.stop(); stopHum(); },
  onResume() { loop.start(); startHum(); say("Click the screen to look around with the mouse.", 4); },
  onMenu() { loop.stop(); stopHum(); document.exitPointerLock?.(); },
});
const KEYS = { KeyW: "forward", ArrowUp: "forward", KeyS: "back", ArrowDown: "back", KeyA: "left", KeyD: "right", ArrowLeft: "turnL", ArrowRight: "turnR", ShiftLeft: "sprint", ShiftRight: "sprint" };
addEventListener("keydown", (e) => {
  if (shell.state !== "playing") return;
  const k = KEYS[e.code];
  if (k) { e.preventDefault(); held[k] = true; return; }
  if (e.code === "KeyF" && !e.repeat) { flashlight.visible = !flashlight.visible; thud(0.03, 1500); }
});
addEventListener("keyup", (e) => { const k = KEYS[e.code]; if (k) held[k] = false; });
document.addEventListener("pointerlockchange", () => {
  locked = document.pointerLockElement === canvas;
  if (!locked && shell.state === "playing" && alive) shell.pause();
});
document.addEventListener("mousemove", (e) => {
  if (!locked || shell.state !== "playing") return;
  yaw -= e.movementX * 0.0022; pitch = clamp(pitch - e.movementY * 0.0022, -1.3, 1.3);
});
let touchLook = null;
canvas.addEventListener("pointerdown", (e) => {
  if (shell.state !== "playing") return;
  if (e.pointerType === "mouse") { if (!locked) lockPointer(); } else touchLook = { x: e.clientX, y: e.clientY };
});
addEventListener("pointerup", () => { touchLook = null; });
canvas.addEventListener("pointermove", (e) => {
  if (!touchLook || e.pointerType === "mouse") return;
  yaw -= (e.clientX - touchLook.x) * 0.006; pitch = clamp(pitch - (e.clientY - touchLook.y) * 0.006, -1.3, 1.3);
  touchLook = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
bindTouch(held);

// first frame behind the menu
generate(2026); buildWorld();
px = (startCell.x + 0.5) * CELL; pz = (startCell.y + 0.5) * CELL; yaw = Math.atan2(-(exitCell.x - startCell.x), -(exitCell.y - startCell.y)); pitch = 0; bobT = 0; fear = 0; flick = 0; seconds = 0; stamina = 100; notesRead = 0; roomsSeen = 0;
draw();

if (new URLSearchParams(location.search).has("dev")) {
  window.backrooms = {
    held, step, draw, spawnStalker, THREE, scene, camera,
    state: () => ({ px, pz, yaw, alive, seconds, stamina, fear, notesRead, roomsSeen, finishing, rooms: rooms.length, stalkers: stalkers.length, start: startCell, exit: exitCell, cells: grid.flat().filter((c) => !c).length }),
    stalkers: () => stalkers, notes: () => notesList, cell: () => CELL, grid: () => grid, dist: () => dist,
    tp(x, y, ang) { px = x * CELL; pz = y * CELL; if (ang !== undefined) yaw = ang; }, look(y, p = 0) { yaw = y; pitch = p; },
    god() { die = () => {}; },
  };
}
