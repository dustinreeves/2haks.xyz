// Map 2: THE DEEP SHAFTS. The old mine under Hearth Station. Same engine, new rooms, new creatures,
// and a final boss (the Ember Mother). Coordinates are grid cells, like map 1.
import { W, H } from "./ember-data.js";

function buildMap() {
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

  carve(2, 2, 8, 6, ".", "B");        // 1. elevator landing (start)
  carve(11, 4, 10, 2, ".", "#");      // tunnel A
  carve(22, 2, 16, 13, ",", "N");     // 2. ore hall
  carve(5, 9, 2, 5, ".", "#");        // shaft down to the workshop
  carve(2, 14, 12, 12, ";", "#");     // 3. collapsed workshop
  carve(15, 19, 6, 2, ".", "#");      // tunnel to the pump room
  carve(22, 17, 12, 10, ":", "T");    // 4. flooded pump room
  carve(36, 18, 8, 8, ";", "#");      // 5. key store
  carve(38, 27, 2, 6, ".", "#");      // the long way down
  carve(28, 34, 18, 13, ",", "M");    // 6. the Heart chamber

  for (const [x, y] of [[10, 4], [10, 5], [21, 4], [21, 5], [5, 8], [6, 8], [5, 13], [6, 13], [14, 19], [14, 20],
    [21, 19], [21, 20], [29, 15], [30, 15], [29, 16], [30, 16], [34, 21], [35, 21], [34, 22], [35, 22], [38, 26], [39, 26]]) door(x, y, "D");
  door(38, 33, "R"); door(39, 33, "R"); // the blue-key doors into the Heart chamber

  for (const [x, y] of [[26, 6], [26, 10], [33, 6], [33, 10], [29, 4], [29, 12]]) wall(x, y, "N");
  for (const [x, y] of [[6, 17], [7, 17], [10, 20], [10, 21], [4, 22], [12, 24], [13, 24]]) wall(x, y, "B");
  for (const [x, y] of [[26, 20], [26, 23], [30, 20], [30, 23]]) wall(x, y, "T");
  for (const [x, y] of [[31, 37], [31, 43], [42, 37], [42, 43]]) wall(x, y, "M");
  wall(36, 40, "none"); // the Heart: a glowing column drawn by a shader
  return g;
}

const START = { x: 4.5, y: 4.5, yaw: -Math.PI / 2 };

const LIGHTS = [
  { x: 6, y: 4.5, c: 0x9ad0ff, i: 12, d: 22 }, { x: 15.5, y: 5, c: 0x9ad0ff, i: 7, d: 14 },
  { x: 26, y: 8, c: 0xffa860, i: 14, d: 28 }, { x: 33, y: 8, c: 0xffa860, i: 14, d: 28 },
  { x: 5.5, y: 11, c: 0xffa860, i: 6, d: 10 }, { x: 8, y: 20, c: 0xff9a50, i: 12, d: 24 },
  { x: 17.5, y: 19.5, c: 0x9ad0ff, i: 6, d: 12 }, { x: 28, y: 22, c: 0x7ae0d0, i: 13, d: 26 },
  { x: 40, y: 22, c: 0xffb070, i: 10, d: 18 }, { x: 38.5, y: 30, c: 0x3aa0ff, i: 7, d: 12 },
  { x: 36, y: 40, c: 0xff3a1a, i: 20, d: 36 }, { x: 31, y: 37, c: 0xff3a1a, i: 7, d: 14 }, { x: 43, y: 43, c: 0xff3a1a, i: 7, d: 14 },
];

const PICKUPS = [
  { t: "health", x: 3.5, y: 6.5 }, { t: "ammo", x: 8.5, y: 3.5 }, { t: "health", x: 15.5, y: 4.5 },
  { t: "health", x: 22.5, y: 13.5 }, { t: "ammo", x: 36.5, y: 13.5 }, { t: "ammo", x: 25.5, y: 3.5 },
  { t: "health", x: 3.5, y: 24.5 }, { t: "ammo", x: 12.5, y: 18.5 },
  { t: "health", x: 23.5, y: 25.5 }, { t: "ammo", x: 32.5, y: 25.5 },
  { t: "health", x: 42.5, y: 24.5 }, { t: "ammo", x: 37.5, y: 24.5 }, { t: "keycard", x: 41.5, y: 19.5 },
  { t: "health", x: 30.5, y: 45.5 }, { t: "ammo", x: 44.5, y: 45.5 }, { t: "health", x: 44.5, y: 35.5 }, { t: "ammo", x: 30.5, y: 35.5 },
];

const ENEMIES = [
  { t: "crawler", x: 14.5, y: 4.5 }, { t: "crawler", x: 17.5, y: 5.5 },
  { t: "cinder", x: 25.5, y: 8.5 }, { t: "cinder", x: 34.5, y: 9.5 }, { t: "cinder", x: 35.5, y: 4.5 },
  { t: "crawler", x: 28.5, y: 12.5 }, { t: "crawler", x: 24.5, y: 3.5 }, { t: "brute", x: 31.5, y: 7.5 },
  { t: "spitter", x: 24.5, y: 13.5 }, { t: "spitter", x: 36.5, y: 13.5 },
  { t: "crawler", x: 5.5, y: 19.5 }, { t: "crawler", x: 11.5, y: 22.5 }, { t: "crawler", x: 12.5, y: 16.5 },
  { t: "cinder", x: 5.5, y: 24.5 }, { t: "cinder", x: 11.5, y: 25 }, { t: "spitter", x: 12.5, y: 15.5 },
  { t: "brute", x: 27.5, y: 21.5 }, { t: "cinder", x: 24.5, y: 18.5 }, { t: "cinder", x: 31.5, y: 24.5 }, { t: "cinder", x: 24.5, y: 25.5 },
  { t: "spitter", x: 32.5, y: 18.5 }, { t: "spitter", x: 27.5, y: 25.5 },
  { t: "cinder", x: 38.5, y: 22.5 }, { t: "cinder", x: 41.5, y: 23.5 }, { t: "crawler", x: 37.5, y: 19.5 }, { t: "crawler", x: 42.5, y: 24.5 }, { t: "brute", x: 40.5, y: 21.5 },
  { t: "spitter", x: 31.5, y: 40.5 }, { t: "spitter", x: 44.5, y: 40.5 },
  { t: "mother", x: 38.5, y: 42.5 },
];

const TERMINALS = [
  { x: 3.5, y: 2.4, id: "t6", title: "ELEVATOR LOG",
    text: "Shaft 9 was sealed in '98 after the ground started glowing. Hearth Station was built on top of it to keep an eye on it. We should have kept our eyes on it." },
  { x: 3.4, y: 14.4, id: "t7", title: "WORKSHOP",
    text: "The crawlers came first: small, fast, never tired. Then the brutes. Don't stand and trade blows with a brute. Aim for the head and keep moving." },
  { x: 22.4, y: 2.4, id: "t8", title: "ORE HALL",
    text: "Dr. Reyes ran past here with the BLUE service key. The Heart chamber only opens for it. She locked it in the key store, east of the pump room." },
  { x: 22.4, y: 17.4, id: "t9", title: "PUMP ROOM",
    text: "The water is warm. The pumps are feeding the Heart through the old pipes. Something very big is breathing down below, slowly, like it is asleep." },
  { x: 36.4, y: 18.4, id: "t10", title: "KEY STORE: LAST ENTRY",
    text: "The Ember Mother. That is what Reyes called it. It makes all the others. End it, seal the shaft with the console, and then please, go home." },
];

const CONSOLE = { x: 36.5, y: 46.3, face: -1 };
const REACTOR = { x: 36, y: 40 };

function zoneAt(cx, cy) {
  if (cx >= 22 && cx <= 37 && cy >= 2 && cy <= 14) return "hall";
  if (cx >= 22 && cx <= 43 && cy >= 17 && cy <= 26) return "pump";
  if (cy >= 34) return "heart";
  return "other";
}

export const MAP2 = {
  id: 2, buildMap, START, LIGHTS, PICKUPS, ENEMIES, TERMINALS, CONSOLE, REACTOR, zoneAt,
  zones: {
    hall: ["CHAPTER 6: THE ORE HALL", "Carts, cranes, and things that move between them."],
    pump: ["CHAPTER 7: THE PUMP ROOM", "Warm water on the floor. Find the blue key."],
    heart: ["CHAPTER 8: THE HEART", "The walls beat like a pulse. The Ember Mother is awake."],
  },
  intro: ["CHAPTER 5: THE DEEP SHAFTS", "The elevator drops into the old mine. Find the blue key, open the Heart chamber, end this."],
  bossZone: "heart", bossName: "the Ember Mother",
  keyName: "BLUE KEY", keyHex: 0x3aa0ff, keyHint: "Take the blue key to the blue door at the bottom of the long shaft.",
  bossDownText: "THE EMBER MOTHER FALLS. Seal the shaft with the console to the south of the Heart.",
  consoleText: "E: SEAL THE SHAFT",
  outro: "The Heart goes dark and the shaft seals. Cinder Ridge falls silent. Far above, the sun is coming up.",
  objective({ zonesSeen, hasKey, bossAwake, bossDead, pct }) {
    if (bossDead) return "Seal the shaft with the console (E).";
    if (hasKey) return bossAwake ? `Defeat the Ember Mother: ${pct}%` : "Take the blue key to the blue door at the bottom of the long shaft.";
    if (zonesSeen.pump) return "Find the blue key in the key store, east of the pump room.";
    if (zonesSeen.hall) return "Find the pump room, south of the ore hall.";
    return "Cross the tunnel east to the Ore Hall.";
  },
};
