// Ember: Dead Signal. The map, the story and everything that gets placed in it.
// The map is one big connected facility (not separate levels): you walk from the dock to the core.
// Coordinates are grid cells; one cell is CELL metres wide.

export const W = 50, H = 50, CELL = 2.5, WALL_H = 3.4;

// Wall materials: # concrete, B brick, M painted metal, N bare metal, T lab tiles.
// Floor kinds:    . concrete, , metal grating, : lab tiles, ; painted metal.
export function buildMap() {
  const g = Array.from({ length: H }, () => Array.from({ length: W }, () => ({ k: "w", mat: "#", set: false })));
  const carve = (x, y, w, h, floor, wallMat) => {
    for (let j = y - 1; j <= y + h; j++) {
      for (let i = x - 1; i <= x + w; i++) {
        const c = g[j][i];
        const inside = i >= x && i < x + w && j >= y && j < y + h;
        if (inside) { c.k = "f"; c.floor = floor; } else if (c.k === "w" && !c.set) { c.mat = wallMat; c.set = true; }
      }
    }
  };
  const wall = (x, y, mat) => { g[y][x] = { k: "w", mat, set: true }; };
  const door = (x, y, kind = "D") => { g[y][x] = { k: "d", kind, floor: "." }; };

  carve(2, 2, 9, 7, ".", "B");        // 1. dock (start)
  carve(12, 4, 8, 2, ".", "#");       // corridor to the reactor hall
  carve(21, 2, 17, 13, ",", "N");     // 2. reactor hall
  carve(28, 16, 2, 5, ".", "#");      // corridor south
  carve(22, 22, 9, 11, ":", "T");     // 3. lab A
  carve(34, 22, 9, 11, ":", "T");     // 4. lab B (keycard)
  carve(32, 26, 1, 2, ",", "#");      // link between the labs
  carve(2, 11, 13, 18, ";", "#");     // storage warehouse
  carve(16, 24, 5, 2, ".", "#");      // storage to lab A
  carve(37, 34, 2, 2, ".", "#");      // lab B to the core door
  carve(30, 37, 17, 11, ",", "M");    // 5. the core

  for (const [x, y] of [[11, 4], [11, 5], [20, 4], [20, 5], [28, 15], [29, 15], [28, 21], [29, 21],
    [31, 26], [31, 27], [33, 26], [33, 27], [5, 9], [6, 9], [5, 10], [6, 10], [15, 24], [15, 25],
    [21, 24], [21, 25], [37, 33], [38, 33]]) door(x, y, "D");
  door(37, 36, "R"); door(38, 36, "R"); // red keycard doors into the core

  // pillars and crates
  for (const [x, y] of [[24, 5], [24, 11], [34, 5], [34, 11], [27, 4], [31, 4], [27, 12], [31, 12]]) wall(x, y, "N");
  for (const [x, y] of [[5, 14], [6, 14], [5, 15], [10, 14], [11, 14], [4, 20], [5, 20], [5, 21], [9, 24], [10, 24], [12, 18], [13, 18],
    [8, 27], [9, 27]]) wall(x, y, "B");
  for (const [x, y] of [[33, 40], [33, 44], [43, 40], [43, 44]]) wall(x, y, "M");
  for (const [x, y] of [[26, 26], [26, 28], [38, 24], [38, 30]]) wall(x, y, "T");
  wall(29, 8, "none"); // the reactor column stands here (drawn by a shader, not by wall faces)

  return g;
}

export const START = { x: 4.5, y: 5.5, yaw: -Math.PI / 2 }; // facing +x (east)

export const LIGHTS = [
  { x: 6, y: 5, c: 0xffb070, i: 14, d: 22 }, { x: 15.5, y: 5, c: 0xff9050, i: 8, d: 14 },
  { x: 25, y: 8, c: 0xff6a2a, i: 18, d: 30 }, { x: 33, y: 8, c: 0xff6a2a, i: 18, d: 30 },
  { x: 29, y: 18.5, c: 0xff5030, i: 7, d: 12 },
  { x: 8, y: 16, c: 0xffa860, i: 12, d: 24 }, { x: 8, y: 24, c: 0xffa860, i: 12, d: 22 },
  { x: 26, y: 27, c: 0xa8d8ff, i: 14, d: 26 }, { x: 38, y: 27, c: 0xa8d8ff, i: 14, d: 26 },
  { x: 38, y: 35, c: 0xff2020, i: 10, d: 14 }, { x: 38, y: 42, c: 0xff5a1a, i: 20, d: 34 },
];

export const PICKUPS = [
  { t: "health", x: 9.5, y: 7.5 }, { t: "ammo", x: 3.5, y: 7.5 },
  { t: "health", x: 13.5, y: 12.5 }, { t: "ammo", x: 3.5, y: 27.5 }, { t: "shotgun", x: 13.5, y: 27.5 },
  { t: "health", x: 22.5, y: 13.5 }, { t: "ammo", x: 36.5, y: 13.5 },
  { t: "health", x: 23.5, y: 31.5 }, { t: "ammo", x: 29.5, y: 23.5 }, { t: "rifle", x: 29.5, y: 31.5 },
  { t: "health", x: 41.5, y: 31.5 }, { t: "ammo", x: 35.5, y: 31.5 }, { t: "keycard", x: 41.5, y: 23.5 },
  { t: "health", x: 31.5, y: 38.5 }, { t: "ammo", x: 45.5, y: 38.5 }, { t: "ammo", x: 31.5, y: 46.5 },
];

export const ENEMIES = [
  // storage warehouse
  { t: "cinder", x: 8.5, y: 17.5 }, { t: "cinder", x: 12.5, y: 22.5 }, { t: "cinder", x: 4.5, y: 25.5 }, { t: "spitter", x: 11.5, y: 26.5 },
  // reactor hall
  { t: "cinder", x: 25.5, y: 8.5 }, { t: "cinder", x: 33.5, y: 9.5 }, { t: "cinder", x: 26.5, y: 13.5 }, { t: "cinder", x: 35.5, y: 3.5 },
  { t: "spitter", x: 30.5, y: 12.5 }, { t: "spitter", x: 22.5, y: 3.5 },
  // lab A
  { t: "cinder", x: 24.5, y: 24.5 }, { t: "cinder", x: 28.5, y: 29.5 }, { t: "cinder", x: 23.5, y: 30.5 }, { t: "spitter", x: 29.5, y: 25.5 },
  // lab B
  { t: "cinder", x: 36.5, y: 25.5 }, { t: "cinder", x: 40.5, y: 28.5 }, { t: "cinder", x: 36.5, y: 31.5 },
  { t: "spitter", x: 41.5, y: 26.5 }, { t: "spitter", x: 35.5, y: 29.5 },
  // the core
  { t: "warden", x: 38.5, y: 43.5 },
];

// Terminals you can read with E. They tell the story.
export const TERMINALS = [
  { x: 3.5, y: 2.6, id: "t1", title: "DOCK LOG, 02:58",
    text: "Hearth Station keeps Cinder Ridge warm. Tonight the geothermal core surged and the whole station went quiet. The last line on this log: DON'T LET THEM NEAR THE HEAT." },
  { x: 3.6, y: 11.6, id: "t2", title: "STORAGE LOG",
    text: "The crews didn't leave. They changed. Ash on the skin, orange cracks under it, and they run at anything that moves. Shotgun's in the crate by the south wall. Take it." },
  { x: 22.6, y: 2.6, id: "t3", title: "REACTOR HALL LOG",
    text: "Dr. Imani Reyes locked the core with a RED keycard and took it to the Cinder Labs. Without it nobody can reach the Warden's chamber. She said the reactor is feeding something." },
  { x: 23.6, y: 22.6, id: "t4", title: "LAB A NOTES",
    text: "The Ember Rifle was a mining laser until Reyes retuned it. It melts anything that glows. Rifle's on the bench at the back. The keycard is in Lab B, past the link door." },
  { x: 41.6, y: 32.4, face: -1, id: "t5", title: "LAB B: LAST ENTRY",
    text: "It woke up. We called it the Warden. It sits on the core and the core feeds it. Kill it, then use the console to shut the reactor down. Whoever reads this: I am sorry. Go." },
];

export const CONSOLE = { x: 38.5, y: 46.4, face: -1 };
export const REACTOR = { x: 29, y: 8 }; // cell

export const STORY = {
  intro: [
    "HEARTH STATION. CINDER RIDGE. 03:12.",
    "You are Ranger Sky Calder. The station's signal went dead an hour ago.",
    "Find out what happened. Read the terminals. Stay alive.",
  ],
  zones: {
    hall: ["CHAPTER 2: THE COLD HALL", "The reactor column glows. Something is moving between the pillars."],
    labs: ["CHAPTER 3: THE CINDER LABS", "Find the red keycard. Dr. Reyes left it in Lab B."],
    core: ["CHAPTER 4: THE CORE", "The floor is warm. The Warden is waiting."],
  },
  win: "The reactor goes dark. The ash stops moving. Cinder Ridge is quiet, and the sun is coming up.",
};

// Which room is a cell in? (for chapter titles)
export function zoneAt(cx, cy) {
  if (cx >= 21 && cx <= 37 && cy >= 2 && cy <= 14) return "hall";
  if (cx >= 22 && cx <= 42 && cy >= 22 && cy <= 35) return "labs";
  if (cx >= 30 && cy >= 37) return "core";
  return "other";
}

// Everything the engine needs to know about this map, in one object (see ember-map2.js for map 2).
export const MAP1 = {
  id: 1, buildMap, START, LIGHTS, PICKUPS, ENEMIES, TERMINALS, CONSOLE, REACTOR, zoneAt,
  zones: STORY.zones, intro: STORY.intro, bossZone: "core", bossName: "the Warden",
  keyName: "RED KEYCARD", keyHex: 0xff3a30, keyHint: "Take the red keycard to the red door south of Lab B.",
  bossDownText: "THE WARDEN FALLS. The console in the south of the core can shut down the reactor.",
  consoleText: "E: SHUT DOWN THE REACTOR",
  outro: "The reactor goes dark. Then the floor of the core slides open: an old mine elevator rises. The signal was never coming from the reactor...",
  objective({ zonesSeen, hasKey, bossAwake, bossDead, pct }) {
    if (bossDead) return "Use the console to shut down the reactor (E).";
    if (hasKey) return bossAwake ? `Defeat the Warden: ${pct}%` : "Take the red keycard to the red door south of Lab B.";
    if (zonesSeen.labs) return "Find the red keycard in Lab B.";
    if (zonesSeen.hall) return "Find the Cinder Labs, south of the hall.";
    return "Read the terminal, then head east to the Reactor Hall.";
  },
};