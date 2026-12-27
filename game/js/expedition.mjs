// Ashen Vow — the hundred-floor descent. Seeded floor plans, biome schedule,
// hazards, elite affixes and the boss cadence. The handcrafted keep in level.mjs
// stays intact; expeditions use their own room runtime.

export const EXPEDITION_FLOORS = 100;
export const BOSS_EVERY = 10;
export const MINIBOSS_EVERY = 5;

/* ------------------------------ hazards ------------------------------ */
export const HAZARD_DEFS = {
  spikes: {
    label: "Bone spikes", cycle: 2.6, active: 0.95, warn: 0.5, dmg: 2, slow: 1,
    glow: "blood", shapes: [[2, 1], [1, 1], [3, 1], [1, 2]],
  },
  ember: {
    label: "Ember vent", cycle: 3.0, active: 0.75, warn: 0.6, dmg: 2, slow: 1,
    glow: "ember", shapes: [[1, 1], [2, 1], [1, 2]],
  },
  mire: {
    label: "Black mire", cycle: 0, active: 0, warn: 0, dmg: 0, slow: 0.6,
    glow: null, shapes: [[2, 2], [3, 2], [2, 1]],
  },
  frost: {
    label: "Frost rime", cycle: 3.4, active: 1.5, warn: 0.45, dmg: 1, slow: 0.7,
    glow: "cold", shapes: [[2, 1], [2, 2], [1, 2]],
  },
  void: {
    label: "Void bloom", cycle: 3.8, active: 0.9, warn: 0.7, dmg: 3, slow: 1,
    glow: "violet", shapes: [[1, 1], [2, 1], [1, 2]],
  },
};

export function hazardPhase(hazard, time) {
  const def = HAZARD_DEFS[hazard.type];
  if (!def || !def.cycle) return { active: true, warn: false, t: 1, k: 1 };
  const t = ((time + hazard.phase) % def.cycle + def.cycle) % def.cycle;
  const active = t < def.active;
  return {
    active,
    warn: !active && t > def.cycle - def.warn,
    t,
    k: active ? t / def.active : 0,
  };
}

/* ------------------------------ affixes ------------------------------ */
export const AFFIXES = [
  { id: "ashen", name: "Ashen", hp: 1.35, dmg: 1.05, speed: 1.0, souls: 1.5 },
  { id: "ravenous", name: "Ravenous", hp: 1.12, dmg: 1.22, speed: 1.18, souls: 1.35 },
  { id: "gilded", name: "Gilded", hp: 1.25, dmg: 1.0, speed: 1.0, souls: 1.9 },
  { id: "frostbitten", name: "Frostbitten", hp: 1.18, dmg: 1.12, speed: 0.94, souls: 1.4 },
  { id: "warded", name: "Warded", hp: 1.55, dmg: 0.92, speed: 0.9, souls: 1.45 },
  { id: "vicious", name: "Vicious", hp: 1.05, dmg: 1.42, speed: 1.1, souls: 1.4 },
];

/* ---------------------------- meta upgrades ---------------------------- */
export const META_UPGRADES = [
  { id: "vigor", name: "Vigor", blurb: "+1 heart at the start", max: 5, base: 70, step: 55 },
  { id: "edge", name: "Edge", blurb: "+8% strike damage", max: 5, base: 90, step: 70 },
  { id: "stride", name: "Stride", blurb: "+6% movement speed", max: 5, base: 80, step: 60 },
];

export function rankCost(upgrade, rank) {
  return upgrade.base + upgrade.step * Math.max(0, rank);
}

export function metaBonus(ranks = {}) {
  const vigor = Math.min(5, Math.max(0, ranks.vigor | 0));
  const edge = Math.min(5, Math.max(0, ranks.edge | 0));
  const stride = Math.min(5, Math.max(0, ranks.stride | 0));
  return { vigor, edge, stride, hp: vigor * 2, dmg: 1 + edge * 0.08, speed: 1 + stride * 0.06 };
}

/* ------------------------------- biomes ------------------------------- */
export const BIOMES = [
  {
    id: "ossuary", name: "Ossuary Depths", numeral: "I", theme: "ossuary", hazard: "spikes",
    ambient: 0.84, tint: "#4a688a", tintAlpha: 0.13, mote: "#9fc2ea", accent: "#9fb4d6", bossTint: "#8fa8c9",
    warning: "The dead have been expecting you.",
    entryName: "The First Descent", exitName: "The Marrow Door", arenaName: "The Marrow Throne",
    eliteRoom: "The Charnel Watch", secretName: "The Hidden Ossuary", vaultName: "The Sealed Ossuary",
    names: ["Charnel Stair", "Bone Gallery", "Marrow Walk", "Hall of Ribs", "The Quiet Crypt", "Reliquary of Teeth"],
    subtitles: ["Bone dust hangs in the lamplight", "The faithful do not sleep", "Every step sounds like a name", "Something counts your breaths"],
    enemies: [{ type: "skeleton", weight: 7 }, { type: "wretch", weight: 3 }],
    scatter: { moss: 10, rubble: 6, blood: 2 },
    props: { pillar: 4, bones: 6, brazier: 2, crate: 2, barrel: 1, banner: 2 },
    rug: "crimson",
    boss: { name: "The Marrow Choir", title: "A hymn of splintered bone" },
    miniboss: "The Bone Sentinel",
  },
  {
    id: "cellar", name: "The Sunken Cellars", numeral: "II", theme: "cellar", hazard: "mire",
    ambient: 0.86, tint: "#35645e", tintAlpha: 0.15, mote: "#8fd9c5", accent: "#6fb3a7", bossTint: "#6fb3a7",
    warning: "The water remembers every vow.",
    entryName: "The Drowned Stair", exitName: "The Tide Gate", arenaName: "The Abbot's Pool",
    eliteRoom: "The Silt Watch", secretName: "The Water's Secret", vaultName: "The Drowned Vault",
    names: ["Cistern Walk", "The Flooded Hall", "Barrel Vault", "Sump Gallery", "The Green Water", "Wine and Weeds"],
    subtitles: ["Water laps at the stones", "The dark smells of iron and rain", "Something moves beneath the surface", "The tide has no hour"],
    enemies: [{ type: "skeleton", weight: 4 }, { type: "wretch", weight: 6 }],
    scatter: { puddle: 12, moss: 8, grate: 5, rubble: 2 },
    props: { barrel: 5, crate: 3, pillar: 2, brazier: 1, bones: 2, banner: 1 },
    rug: "azure",
    boss: { name: "The Drowned Abbot", title: "The tide prays with him" },
    miniboss: "The Silt Sentinel",
  },
  {
    id: "gallery", name: "The Gilded Gallery", numeral: "III", theme: "gallery", hazard: "void",
    ambient: 0.83, tint: "#7a6535", tintAlpha: 0.14, mote: "#f0d59a", accent: "#d9b86f", bossTint: "#d9b86f",
    warning: "The portraits have turned to watch.",
    entryName: "The Gilded Landing", exitName: "The Mourner's Door", arenaName: "The Hall of Witnesses",
    eliteRoom: "The Lacquered Watch", secretName: "The Painted-Over Room", vaultName: "The Gilt Vault",
    names: ["Portrait Hall", "The Long Gallery", "Hall of Mirrors", "The Gold Corridor", "Witnesses' Walk", "The Varnished Dark"],
    subtitles: ["Gilt flakes like snow", "Every frame holds a face", "Your reflection arrives late", "The gold remembers hands"],
    enemies: [{ type: "skeleton", weight: 5 }, { type: "wretch", weight: 5 }],
    scatter: { blood: 3, rubble: 4, moss: 2 },
    props: { pillar: 6, banner: 4, brazier: 2, crate: 1, barrel: 1, bones: 1 },
    rug: "crimson",
    boss: { name: "The Gilded Mourner", title: "She counts the faces in the frames" },
    miniboss: "The Gilt Sentinel",
  },
  {
    id: "armory", name: "The Rusted Armory", numeral: "IV", theme: "armory", hazard: "spikes",
    ambient: 0.85, tint: "#87533c", tintAlpha: 0.14, mote: "#e8b08a", accent: "#c98a63", bossTint: "#c98a63",
    warning: "Steel for a war that never ended.",
    entryName: "The Scrapped Stair", exitName: "The Marshal's Door", arenaName: "The Rust Parade",
    eliteRoom: "The Pitted Watch", secretName: "The Unclaimed Rack", vaultName: "The Locked Armory",
    names: ["Blade Racks", "The Rust Hall", "Spear Gallery", "The Broken Forge", "Shield Row", "The Dry Well"],
    subtitles: ["Rust dusts the air", "Old blades lean like graves", "Something drags a chain", "The armoury breathes iron"],
    enemies: [{ type: "skeleton", weight: 6 }, { type: "wretch", weight: 3 }],
    scatter: { rubble: 10, moss: 5, blood: 2 },
    props: { crate: 5, barrel: 4, pillar: 3, brazier: 2, banner: 2, bones: 2 },
    rug: "crimson",
    boss: { name: "The Rust Marshal", title: "Every blade answers his rusted call" },
    miniboss: "The Rust Sentinel",
  },
  {
    id: "chapel", name: "Chapel of Ash", numeral: "V", theme: "chapel", hazard: "ember",
    ambient: 0.82, tint: "#7d4a3a", tintAlpha: 0.15, mote: "#f0a98a", accent: "#c97a5f", bossTint: "#c97a5f",
    warning: "The sermon has not ended.",
    entryName: "The Cinder Narthex", exitName: "The Cardinal's Door", arenaName: "The Ash Pulpit",
    eliteRoom: "The Soot Watch", secretName: "The Relic Closet", vaultName: "The Sealed Chapel",
    names: ["Nave of Cinders", "The Kneeling Hall", "Choir Loft", "The Burnt Transept", "Reliquary Row", "The Guttering Aisle"],
    subtitles: ["Ash drifts from the rafters", "The candles burn without wax", "A hymn crackles in the walls", "Kneel, and be mended"],
    enemies: [{ type: "wretch", weight: 5 }, { type: "skeleton", weight: 4 }],
    scatter: { rubble: 6, blood: 5, moss: 2 },
    props: { brazier: 5, pillar: 4, banner: 4, bones: 2, crate: 1, barrel: 1 },
    rug: "crimson",
    boss: { name: "The Ash Cardinal", title: "Sermons written in cinders" },
    miniboss: "The Cinder Sentinel",
  },
  {
    id: "vault", name: "The Flooded Vault", numeral: "VI", theme: "vault", hazard: "mire",
    ambient: 0.87, tint: "#3f5a7a", tintAlpha: 0.16, mote: "#9fc9ef", accent: "#739fc9", bossTint: "#739fc9",
    warning: "The water kept its promise.",
    entryName: "The Cistern Mouth", exitName: "The Leviathan Door", arenaName: "The Drowned Counting House",
    eliteRoom: "The Deep Watch", secretName: "The Kept Secret", vaultName: "The Inner Vault",
    names: ["Coin Drowned Hall", "The Blue Gallery", "Ledger Crypt", "The Deep Stair", "Sealed Coffers", "The Still Water"],
    subtitles: ["Coins glint under the water", "The dark is very deep here", "Something enormous turns over", "The vault has no floor"],
    enemies: [{ type: "wretch", weight: 7 }, { type: "skeleton", weight: 3 }],
    scatter: { puddle: 14, grate: 6, moss: 4, rubble: 2 },
    props: { barrel: 5, crate: 4, pillar: 3, brazier: 1, bones: 2, banner: 1 },
    rug: "azure",
    boss: { name: "The Vault Leviathan", title: "The water moved first" },
    miniboss: "The Tidebound Sentinel",
  },
  {
    id: "ember", name: "The Emberforges", numeral: "VII", theme: "ritual", hazard: "ember",
    ambient: 0.81, tint: "#8a3a1e", tintAlpha: 0.16, mote: "#f5a05f", accent: "#e07a45", bossTint: "#e07a45",
    warning: "The forge still wants hands.",
    entryName: "The Slag Stair", exitName: "The Regent's Door", arenaName: "The Cinder Throne",
    eliteRoom: "The Slag Watch", secretName: "The Cold Forge", vaultName: "The Sealed Forge",
    names: ["Bellows Hall", "The Slag Walk", "Anvil Row", "The Red Gallery", "Cinder Choir", "The Quenched Dark"],
    subtitles: ["Heat presses through your visor", "Sparks climb the black stone", "The anvils ring without hammers", "Embers fall like slow rain"],
    enemies: [{ type: "skeleton", weight: 5 }, { type: "wretch", weight: 5 }],
    scatter: { blood: 6, rubble: 8, moss: 2 },
    props: { brazier: 6, crate: 3, barrel: 2, pillar: 3, banner: 2, bones: 2 },
    rug: "crimson",
    boss: { name: "The Ember Regent", title: "A crown of cinders, a throne of slag" },
    miniboss: "The Forge Sentinel",
  },
  {
    id: "frost", name: "The Frostbound Crypt", numeral: "VIII", theme: "ossuary", hazard: "frost",
    ambient: 0.88, tint: "#5b6f8f", tintAlpha: 0.17, mote: "#cfe6ff", accent: "#a8c4e0", bossTint: "#a8c4e0",
    warning: "Winter wears a knight's face.",
    entryName: "The Rime Stair", exitName: "The Pale Door", arenaName: "The Shroud Court",
    eliteRoom: "The Frozen Watch", secretName: "The Thawed Cell", vaultName: "The Sealed Crypt",
    names: ["Rime Gallery", "The Cold Chancel", "Frozen Ossuary", "The White Hall", "Shroud Walk", "The Quiet Ice"],
    subtitles: ["Frost furrows the stone", "Your breath hangs and does not fall", "The dead are perfectly preserved", "Something breathes in the ice"],
    enemies: [{ type: "skeleton", weight: 8 }, { type: "wretch", weight: 2 }],
    scatter: { moss: 4, puddle: 8, rubble: 5, blood: 2 },
    props: { pillar: 5, banner: 3, brazier: 3, bones: 4, crate: 1, barrel: 1 },
    rug: "azure",
    boss: { name: "The Pale Shroud", title: "The cold has learned your name" },
    miniboss: "The Frost Sentinel",
  },
  {
    id: "blight", name: "Blightroot Hollow", numeral: "IX", theme: "barracks", hazard: "mire",
    ambient: 0.86, tint: "#4d6b3a", tintAlpha: 0.16, mote: "#b8e08a", accent: "#8fb36b", bossTint: "#8fb36b",
    warning: "The hollow grows a crown.",
    entryName: "The Root Stair", exitName: "The King's Door", arenaName: "The Rootbound Court",
    eliteRoom: "The Thorn Watch", secretName: "The Green Secret", vaultName: "The Sealed Hollow",
    names: ["Root Hall", "The Thorn Walk", "Blight Gallery", "The Wet Garden", "Rot Barracks", "The Breathing Walls"],
    subtitles: ["Roots have found the mortar", "The dark smells of sap and iron", "The walls are warm to the touch", "Something is growing in the ranks"],
    enemies: [{ type: "wretch", weight: 7 }, { type: "skeleton", weight: 3 }],
    scatter: { moss: 14, puddle: 6, blood: 2, rubble: 2 },
    props: { crate: 3, barrel: 3, pillar: 3, bones: 4, brazier: 2, banner: 2 },
    rug: "verdant",
    boss: { name: "The Rootbound King", title: "The hollow grows a crown" },
    miniboss: "The Root Sentinel",
  },
  {
    id: "warden", name: "The Warden's Descent", numeral: "X", theme: "boss", hazard: "void",
    ambient: 0.87, tint: "#6a4a6e", tintAlpha: 0.17, mote: "#d9b8e8", accent: "#b48ac0", bossTint: "#b48ac0",
    warning: "The vow itself is waiting.",
    entryName: "The Vow Stair", exitName: "The Last Door", arenaName: "The Oath Unmade",
    eliteRoom: "The Oath Watch", secretName: "The Unspoken Room", vaultName: "The Sealed Oath",
    names: ["The Oath Hall", "Vigil Walk", "The Broken Chancel", "Crown Gallery", "The Last Ranks", "The Vow's Throat"],
    subtitles: ["The air tastes of old promises", "Your shadow kneels first", "Every stone is a name", "The keep has no bottom"],
    enemies: [{ type: "skeleton", weight: 4 }, { type: "wretch", weight: 6 }],
    scatter: { blood: 6, rubble: 5, moss: 3, puddle: 2 },
    props: { pillar: 5, brazier: 4, banner: 5, bones: 3, crate: 1, barrel: 1 },
    rug: "verdant",
    boss: { name: "The Warden of the Vow", title: "The oath itself, wearing armour" },
    miniboss: "The Vow Sentinel",
  },
];

export function floorBiome(floor) {
  const i = Math.min(BIOMES.length - 1, Math.floor((Math.max(1, floor) - 1) / BOSS_EVERY));
  return BIOMES[i];
}

export function isBossFloor(floor) {
  return floor % BOSS_EVERY === 0;
}

export function isMinibossFloor(floor) {
  return floor % MINIBOSS_EVERY === 0 && !isBossFloor(floor);
}

export function floorScaling(floor) {
  const t = Math.max(0, floor - 1);
  const round = (n) => Math.round(n * 1000) / 1000;
  return {
    hp: round(1 + t * 0.032),
    dmg: round(Math.min(1.8, 1 + t * 0.011)),
    speed: round(1 + Math.min(0.34, t * 0.0035)),
    souls: round(1 + t * 0.045),
    bossHp: round(1.7 * (1 + t * 0.032)),
    bossDmg: round(Math.min(1.9, 1.05 + t * 0.009)),
    bossScale: round(1 + Math.min(0.22, t * 0.0022)),
  };
}

/* ------------------------------ planning ------------------------------ */
const DIRS = ["N", "S", "E", "W"];
const DELTA = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };
const OPP = { N: "S", S: "N", W: "E", E: "W" };
const SOLID_PROPS = new Set(["barrel", "crate", "pillar", "brazier"]);
const PROP_TYPES = new Set(["barrel", "crate", "pillar", "bones", "brazier", "banner"]);
const SCATTER_CHAR = { moss: "m", blood: "b", puddle: "p", grate: "g", rubble: "r" };
const MAX_X = 2;
const MIN_Y = -3;
const MAX_Y = 6;

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampInt(v, a, b) { return Math.max(a, Math.min(b, v)); }
function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
function between(rng, a, b) { return a + Math.floor(rng() * (b - a + 1)); }

function weightedPick(rng, weights) {
  const entries = Object.entries(weights);
  let total = 0;
  for (const [, w] of entries) total += Math.max(0, w);
  let roll = rng() * total;
  for (const [key, w] of entries) {
    roll -= Math.max(0, w);
    if (roll <= 0) return key;
  }
  return entries[entries.length - 1][0];
}

function weightedEnemy(rng, list) {
  let total = 0;
  for (const e of list) total += e.weight;
  let roll = rng() * total;
  for (const e of list) {
    roll -= e.weight;
    if (roll <= 0) return e.type;
  }
  return list[list.length - 1].type;
}

function shuffled(rng, arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function interior(room, x, y) {
  return x > 0 && y > 0 && x < room.w - 1 && y < room.h - 1;
}

function tileOpen(room, x, y) {
  return interior(room, x, y) && room.grid[y][x] !== "#" && room.grid[y][x] !== "D";
}

function doorInwardOf(wall) {
  switch (wall) {
    case "N": return { x: 0, y: 1 };
    case "S": return { x: 0, y: -1 };
    case "W": return { x: 1, y: 0 };
    default: return { x: -1, y: 0 };
  }
}

function blockedKey(x, y) { return x + "," + y; }

function blockCell(set, x, y, radius = 0) {
  for (let oy = -radius; oy <= radius; oy++) {
    for (let ox = -radius; ox <= radius; ox++) set.add(blockedKey(x + ox, y + oy));
  }
}

function findSpot(rng, room, blocked, predicate, tries = 160) {
  for (let i = 0; i < tries; i++) {
    const x = between(rng, 1, room.w - 2);
    const y = between(rng, 1, room.h - 2);
    if (!tileOpen(room, x, y)) continue;
    if (blocked && blocked.has(blockedKey(x, y))) continue;
    if (predicate && !predicate(x, y)) continue;
    return { x, y };
  }
  return null;
}

function shellName(biome, kind, used, rng) {
  if (kind === "entry") return { name: biome.entryName, subtitle: pick(rng, biome.subtitles) };
  if (kind === "exit") return { name: biome.exitName, subtitle: pick(rng, biome.subtitles) };
  if (kind === "arena") return { name: biome.arenaName, subtitle: biome.boss.title };
  if (kind === "elite") return { name: biome.eliteRoom, subtitle: "Something larger keeps this watch" };
  if (kind === "secret") return { name: biome.secretName, subtitle: "A room the floor plan forgot" };
  if (kind === "vault") return { name: biome.vaultName, subtitle: "The lock was made to be solved" };
  const free = biome.names.filter((n) => !used.has(n));
  const name = free.length ? pick(rng, free) : biome.names[Math.floor(rng() * biome.names.length)] + " II";
  used.add(name);
  return { name, subtitle: pick(rng, biome.subtitles) };
}

function makeShell({ id, kind, pos, floor, biome, rng, usedNames }) {
  const boss = kind === "arena";
  const small = kind === "secret" || kind === "vault";
  const w = boss ? 24 + Math.floor(rng() * 3) * 2
    : small ? 12 + Math.floor(rng() * 3)
      : 19 + Math.floor(rng() * 5);
  const h = boss ? 15 + Math.floor(rng() * 2) * 2
    : small ? 8 + Math.floor(rng() * 3)
      : 12 + Math.floor(rng() * 4);
  const grid = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => (x === 0 || y === 0 || x === w - 1 || y === h - 1 ? "#" : ".")));

  const scatter = biome.scatter;
  const scale = small ? 0.4 : 1;
  for (const [kind, count] of Object.entries(scatter)) {
    const ch = SCATTER_CHAR[kind];
    if (!ch) continue;
    const n = Math.max(1, Math.round(count * scale));
    for (let i = 0; i < n; i++) {
      const x = between(rng, 1, w - 2);
      const y = between(rng, 1, h - 2);
      if (grid[y][x] === ".") grid[y][x] = ch;
    }
  }

  const label = shellName(biome, kind, usedNames, rng);
  return {
    id, name: label.name, subtitle: label.subtitle, theme: biome.theme,
    w, h, pos,
    ambient: Math.round(clampInt(biome.ambient * 100 + (rng() * 4 - 2), 78, 93)) / 100,
    music: kind === "arena" ? "boss" : "calm",
    floor, biomeId: biome.id, kind,
    tint: biome.tint, tintAlpha: biome.tintAlpha, mote: biome.mote, accent: biome.accent,
    bossTint: biome.bossTint,
    grid,
    doors: [], spawns: [], chests: [], sigils: [], altar: null,
    torches: [], props: [], rugs: [], rings: [], wallDecor: [],
    levers: [], hazards: [], stairs: null, spawnPoint: null,
    solidKeys: new Set(),
    secret: kind === "secret", vault: kind === "vault",
  };
}

function doorCoord(room, wall, rng) {
  const horizontal = wall === "N" || wall === "S";
  const max = (horizontal ? room.w : room.h) - 4;
  const taken = room.doors.filter((d) => d.wall === wall).map((d) => (horizontal ? d.x : d.y));
  for (const gap of [4, 3, 2, 1]) {
    const options = [];
    for (let v = 3; v <= max; v++) {
      if (taken.some((t) => Math.abs(t - v) < gap)) continue;
      options.push(v);
    }
    if (options.length) return pick(rng, options);
  }
  return null;
}

function doorTile(room, wall, coord) {
  if (wall === "N") return { x: coord, y: 0 };
  if (wall === "S") return { x: coord, y: room.h - 1 };
  if (wall === "W") return { x: 0, y: coord };
  return { x: room.w - 1, y: coord };
}

function wireDoor(a, b, dir, rng, opts = {}) {
  const wallA = dir, wallB = OPP[dir];
  const ca = doorCoord(a, wallA, rng);
  const cb = doorCoord(b, wallB, rng);
  if (ca === null || cb === null) return false;
  const pa = doorTile(a, wallA, ca);
  const pb = doorTile(b, wallB, cb);
  a.doors.push({ x: pa.x, y: pa.y, wall: wallA, to: b.id, ...(opts.secret ? { secret: true } : {}), ...(opts.puzzle ? { puzzle: true } : {}) });
  b.doors.push({ x: pb.x, y: pb.y, wall: wallB, to: a.id });
  a.grid[pa.y][pa.x] = "D";
  b.grid[pb.y][pb.x] = "D";
  return true;
}

function freeDir(room, occupied, rng) {
  const options = [];
  for (const dir of DIRS) {
    const dx = DELTA[dir][0], dy = DELTA[dir][1];
    const x = room.pos[0] + dx, y = room.pos[1] + dy;
    if (x < -MAX_X || x > MAX_X || y < MIN_Y || y > MAX_Y) continue;
    if (occupied.has(x + "," + y)) continue;
    options.push(dir);
  }
  if (!options.length) return null;
  const weights = { S: 5, E: 2, W: 2, N: 1 };
  let total = 0;
  for (const d of options) total += weights[d];
  let roll = rng() * total;
  for (const d of options) {
    roll -= weights[d];
    if (roll <= 0) return d;
  }
  return options[options.length - 1];
}

function furnish(room, plan, rng) {
  const biome = floorBiome(plan.floor);
  const blocked = new Set();

  for (const d of room.doors) {
    const iv = doorInwardOf(d.wall);
    const ix = d.x + iv.x, iy = d.y + iv.y;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (interior(room, ix + ox, iy + oy)) blocked.add(blockedKey(ix + ox, iy + oy));
      }
    }
  }

  // Entry landing: always clear, always safe.
  if (room.kind === "entry") {
    const spot = findSpot(rng, room, blocked, (x, y) => y > room.h * 0.45 && Math.abs(x - room.w / 2) < room.w * 0.3)
      || findSpot(rng, room, blocked);
    if (spot) {
      room.spawnPoint = spot;
      blockCell(blocked, spot.x, spot.y, 2);
    }
  }

  // Stairs in the room that ends the floor.
  if (room.kind === "exit" || room.kind === "arena") {
    const spot = findSpot(rng, room, blocked, (x, y) => y > room.h * 0.56)
      || findSpot(rng, room, blocked);
    if (spot) {
      room.stairs = { x: spot.x, y: spot.y };
      blockCell(blocked, spot.x, spot.y, 1);
    }
  }

  // Chests assigned by the planner.
  const chestDefs = plan.chestPlan.filter((c) => c.roomId === room.id);
  room.chests = [];
  for (const def of chestDefs) {
    const spot = findSpot(rng, room, blocked, (x, y) => {
      if (room.stairs && Math.hypot(room.stairs.x - x, room.stairs.y - y) < 2.4) return false;
      return true;
    });
    if (!spot) continue;
    const chest = {
      x: spot.x, y: spot.y, type: def.type, souls: Math.round(40 * (1 + plan.floor * 0.04)),
      gearMin: def.gearMin || "common",
    };
    room.chests.push(chest);
    blockCell(blocked, spot.x, spot.y, 1);
  }

  // Levers for the sealed vault.
  if (plan.puzzleParentId === room.id) {
    const spots = [];
    for (let i = 0; i < 3; i++) {
      const spot = findSpot(rng, room, blocked, (x, y) => spots.every((s) => Math.hypot(s.x - x, s.y - y) >= 3.5));
      if (!spot) continue;
      spots.push(spot);
      room.levers.push({ id: `${room.id}:lever${i}`, x: spot.x, y: spot.y });
      blockCell(blocked, spot.x, spot.y, 1);
    }
  }

  // Torches ride the north wall.
  const torchXs = [];
  for (let i = 0; i < 3; i++) {
    const options = [];
    for (let x = 3; x <= room.w - 4; x++) {
      if (room.doors.some((d) => d.y === 0 && d.x === x)) continue;
      if (torchXs.some((t) => Math.abs(t - x) < 3)) continue;
      options.push(x);
    }
    if (!options.length) break;
    const x = pick(rng, options);
    torchXs.push(x);
    room.torches.push({ x, y: 0 });
  }
  if (room.torches.length < 2) {
    for (let x = 2; x <= room.w - 3 && room.torches.length < 2; x++) {
      if (room.doors.some((d) => d.y === 0 && d.x === x)) continue;
      if (room.torches.some((t) => t.x === x)) continue;
      room.torches.push({ x, y: 0 });
    }
  }

  // Props: weighted per biome, thin around the centre where fights start.
  const propCount = room.kind === "arena" ? 12 : room.kind === "entry" ? 7 : between(rng, 7, 12);
  const usedPropCells = new Set();
  let solids = 0;
  for (let i = 0; i < propCount; i++) {
    const t = weightedPick(rng, biome.props);
    if (!PROP_TYPES.has(t)) continue;
    const solid = SOLID_PROPS.has(t);
    if (solid && solids >= 5) continue;
    const spot = findSpot(rng, room, blocked, (x, y) => {
      if (usedPropCells.has(blockedKey(x, y))) return false;
      if (t === "banner" && y !== 1) return false;
      if (solid && y > room.h * 0.4 && y < room.h * 0.62 && Math.abs(x - room.w / 2) < 3) return false;
      return true;
    });
    if (!spot) continue;
    usedPropCells.add(blockedKey(spot.x, spot.y));
    room.props.push({ t, x: spot.x, y: spot.y });
    if (solid) {
      solids++;
      blockCell(blocked, spot.x, spot.y, 1);
    } else {
      blocked.add(blockedKey(spot.x, spot.y));
    }
  }

  // Wall dressing.
  const decoOptions = ["gargoyle", "cobweb"];
  for (let i = 0; i < 2; i++) {
    const x = between(rng, 2, room.w - 3);
    if (room.doors.some((d) => d.y === 0 && d.x === x)) continue;
    if (room.wallDecor.some((d) => d.x === x && d.y === 0)) continue;
    if (rng() < 0.6) room.wallDecor.push({ t: pick(rng, decoOptions), x, y: 0 });
  }

  // Rugs and ritual rings.
  if (room.kind === "entry") {
    room.rugs.push({ x: Math.max(2, Math.floor(room.w / 2) - 1), y: 2, w: 3, h: room.h - 5, style: biome.rug });
  } else if (room.kind === "arena") {
    room.rugs.push({ x: Math.floor(room.w / 2) - 2, y: Math.floor(room.h / 2) - 4, w: 5, h: 9, style: biome.rug });
    room.rings.push({
      cx: room.w / 2, cy: room.h / 2,
      rx: Math.min(room.w * 0.26, 7), ry: Math.min(room.h * 0.24, 4.4),
    });
    room.ringPalette = "ember";
  } else if (rng() < 0.2) {
    const w2 = Math.min(4, room.w - 4);
    const h2 = Math.min(6, room.h - 4);
    room.rugs.push({ x: Math.floor(room.w / 2) - 1, y: Math.floor(room.h / 2) - 2, w: w2, h: h2, style: biome.rug });
  }

  // Hazards: one cluster per combat room, then a second in some rooms.
  const safe = room.kind === "entry" || room.kind === "secret" || room.kind === "vault";
  if (!safe) {
    addHazardCluster(room, biome, blocked, rng);
    if (room.kind === "arena" || rng() < 0.55) addHazardCluster(room, biome, blocked, rng);
    if (room.kind === "exit" && plan.mini) addHazardCluster(room, biome, blocked, rng);
  }

  // Enemies last, so they stand clear of every hazard and prop.
  if (room.kind === "arena") {
    const bx = Math.floor(room.w / 2);
    const by = Math.floor(room.h * 0.42);
    const spot = tileOpen(room, bx, by) && !blocked.has(blockedKey(bx, by))
      ? { x: bx, y: by }
      : findSpot(rng, room, blocked);
    if (spot) {
      const scale = plan.scaling.bossScale;
      room.spawns.push({
        type: "warden", x: spot.x, y: spot.y,
        boss: true, name: biome.boss.name, title: biome.boss.title,
        hpMul: plan.scaling.bossHp, dmgMul: plan.scaling.bossDmg,
        soulsMul: 14, speedMul: plan.scaling.speed, scale,
        bossTint: "warden:" + biome.id, accent: biome.accent,
      });
      blockCell(blocked, spot.x, spot.y, 2);
    }
  } else if (!safe) {
    const eliteRoom = room.kind === "elite";
    const miniRoom = room.kind === "exit" && plan.mini;
    const normalCount = miniRoom ? 2 : eliteRoom ? 2 : 2 + Math.min(3, Math.floor(plan.floor / 25)) + (rng() < 0.4 ? 1 : 0);
    const spots = [];
    const place = (spawn) => {
      const spot = findSpot(rng, room, blocked, (x, y) =>
        spots.every((s) => Math.hypot(s.x - x, s.y - y) >= 2)
        && (!room.spawnPoint || Math.hypot(room.spawnPoint.x - x, room.spawnPoint.y - y) >= 3));
      if (!spot) return false;
      spots.push(spot);
      const sx = spot.x, sy = spot.y;
      room.spawns.push({ ...spawn, x: sx, y: sy });
      blocked.add(blockedKey(sx, sy));
      return true;
    };
    if (miniRoom) {
      place({
        type: "warden", mini: true, name: biome.miniboss,
        hpMul: plan.scaling.hp * 0.6, dmgMul: plan.scaling.dmg * 1.05,
        soulsMul: 8, speedMul: plan.scaling.speed, scale: 0.88,
        bossTint: "warden:" + biome.id, accent: biome.accent,
      });
    }
    if (eliteRoom) {
      const affix = plan.affix;
      const type = weightedEnemy(rng, biome.enemies);
      place({
        type, elite: true, affix: affix.id,
        name: affix.name + " " + (type === "skeleton" ? "Skeleton" : "Wretch"),
        hpMul: plan.scaling.hp * affix.hp * 1.35,
        dmgMul: plan.scaling.dmg * affix.dmg,
        soulsMul: plan.scaling.souls * affix.souls,
        speedMul: plan.scaling.speed * affix.speed,
        scale: 1.14,
      });
    }
    for (let i = 0; i < normalCount; i++) {
      const type = weightedEnemy(rng, biome.enemies);
      place({
        type,
        hpMul: plan.scaling.hp,
        dmgMul: plan.scaling.dmg,
        soulsMul: plan.scaling.souls,
        speedMul: plan.scaling.speed,
      });
    }
  }

  // Secret and vault rooms stay quiet and candle-lit.
  if (room.kind === "secret" || room.kind === "vault") {
    room.ambient = Math.min(0.93, room.ambient + 0.03);
  }

  // Final collision data.
  room.solidKeys = new Set();
  for (const p of room.props) if (SOLID_PROPS.has(p.t)) room.solidKeys.add(blockedKey(p.x, p.y));
  for (const c of room.chests) room.solidKeys.add(blockedKey(c.x, c.y));
}

function addHazardCluster(room, biome, blocked, rng) {
  const def = HAZARD_DEFS[biome.hazard];
  if (!def) return false;
  const shape = pick(rng, def.shapes);
  for (let attempt = 0; attempt < 90; attempt++) {
    const x = between(rng, 1, room.w - 1 - shape[0]);
    const y = between(rng, 1, room.h - 1 - shape[1]);
    let free = true;
    for (let oy = 0; oy < shape[1] && free; oy++) {
      for (let ox = 0; ox < shape[0]; ox++) {
        if (!tileOpen(room, x + ox, y + oy) || blocked.has(blockedKey(x + ox, y + oy))) { free = false; break; }
      }
    }
    if (!free) continue;
    const hazard = {
      type: biome.hazard, x, y, w: shape[0], h: shape[1],
      phase: Math.round(rng() * 1000) / 100,
      label: def.label,
    };
    room.hazards.push(hazard);
    for (let oy = -1; oy <= shape[1]; oy++) {
      for (let ox = -1; ox <= shape[0]; ox++) {
        if (interior(room, x + ox, y + oy)) blocked.add(blockedKey(x + ox, y + oy));
      }
    }
    return true;
  }
  return false;
}

/* ------------------------------ generator ------------------------------ */
export function generateFloor(seed, floor) {
  floor = clampInt(Math.round(floor), 1, EXPEDITION_FLOORS);
  const biome = floorBiome(floor);
  const rng = mulberry32(hashSeed(`${seed}:floor:${floor}`));
  const scaling = floorScaling(floor);
  const bossFloor = isBossFloor(floor);
  const mini = isMinibossFloor(floor);
  const rooms = [];
  const roomById = {};
  const occupied = new Set();

  const addShell = (kind, pos) => {
    const room = makeShell({
      id: `d${floor}r${rooms.length}`, kind, pos, floor, biome, rng,
      usedNames: plan.usedNames,
    });
    plan.usedNames.add(room.name);
    rooms.push(room);
    roomById[room.id] = room;
    occupied.add(pos[0] + "," + pos[1]);
    return room;
  };

  const plan = {
    usedNames: new Set(),
    floor, seed, biome, scaling, bossFloor, mini,
    affix: pick(rng, AFFIXES),
    chestPlan: [],
    puzzleParentId: null,
  };

  const entry = addShell("entry", [0, 0]);
  const path = [entry];
  const pathLen = bossFloor ? 4 : floor % 3 === 0 ? 5 : 4;
  for (let step = 0; step < pathLen; step++) {
    let parent = path[path.length - 1];
    let dir = freeDir(parent, occupied, rng);
    if (!dir) {
      for (const candidate of shuffled(rng, path)) {
        dir = freeDir(candidate, occupied, rng);
        if (dir) { parent = candidate; break; }
      }
    }
    if (!dir) break;
    const x = parent.pos[0] + DELTA[dir][0];
    const y = parent.pos[1] + DELTA[dir][1];
    const room = addShell("path", [x, y]);
    if (!wireDoor(parent, room, dir, rng)) {
      rooms.pop();
      delete roomById[room.id];
      occupied.delete(x + "," + y);
      break;
    }
    path.push(room);
  }

  const exit = path[path.length - 1];
  if (bossFloor) {
    exit.kind = "arena";
    exit.name = biome.arenaName;
    exit.subtitle = biome.boss.title;
    exit.music = "boss";
  } else {
    exit.kind = "exit";
    exit.name = biome.exitName;
    exit.subtitle = pick(rng, biome.subtitles);
  }

  const attachBranch = (kind, parents, opts = {}) => {
    for (const parent of shuffled(rng, parents)) {
      const dir = freeDir(parent, occupied, rng);
      if (!dir) continue;
      const x = parent.pos[0] + DELTA[dir][0];
      const y = parent.pos[1] + DELTA[dir][1];
      const room = addShell(kind, [x, y]);
      if (!wireDoor(parent, room, dir, rng, opts)) {
        rooms.pop();
        delete roomById[room.id];
        occupied.delete(x + "," + y);
        continue;
      }
      return room;
    }
    return null;
  };

  // One elite branch per floor.
  const eliteParents = path.filter((r) => r !== entry && r !== exit);
  const eliteRoom = eliteParents.length ? attachBranch("elite", eliteParents) : null;

  // Secret room off the main path.
  let secretRoom = null;
  if (rng() < (bossFloor ? 0.3 : 0.45)) {
    secretRoom = attachBranch("secret", path.filter((r) => r !== entry), { secret: true });
  }

  // A lever-locked vault every fourth floor. Only the parent-facing door carries
  // the puzzle latch; the vault's own back door stays a plain return.
  let vaultRoom = null;
  if (floor % 4 === 0 && !bossFloor && !mini) {
    vaultRoom = attachBranch("vault", path.filter((r) => r !== entry), { puzzle: true });
    if (vaultRoom) {
      const back = vaultRoom.doors[vaultRoom.doors.length - 1];
      plan.puzzleParentId = back ? back.to : null;
    }
  }

  // Withdraw the puzzle if there are not enough free cells for three levers.
  if (plan.puzzleParentId) {
    const parent = roomById[plan.puzzleParentId];
    let free = 0;
    for (let y = 1; y < parent.h - 1; y++) for (let x = 1; x < parent.w - 1; x++) {
      if (tileOpen(parent, x, y)) free++;
    }
    if (free < 30) {
      const outward = parent.doors.find((d) => d.to === vaultRoom.id);
      if (outward) delete outward.puzzle;
      plan.puzzleParentId = null;
    }
  }

  // Assign chests before furnishing so every room knows what it holds.
  const combatRooms = rooms.filter((r) => !["entry", "secret", "vault"].includes(r.kind));
  const pathChestRoom = pick(rng, path.filter((r) => r !== entry && r !== exit));
  plan.chestPlan.push({ roomId: exit.id, type: mini ? "heal" : floor % 2 ? "heal" : "souls" });
  if (eliteRoom) plan.chestPlan.push({ roomId: eliteRoom.id, type: "gear", gearMin: "uncommon" });
  if (secretRoom) {
    plan.chestPlan.push(rng() < 0.45
      ? { roomId: secretRoom.id, type: "gear", gearMin: "uncommon" }
      : { roomId: secretRoom.id, type: rng() < 0.55 ? "souls" : "heal" });
  }
  if (vaultRoom) {
    plan.chestPlan.push({ roomId: vaultRoom.id, type: "souls" });
    plan.chestPlan.push({ roomId: vaultRoom.id, type: "gear", gearMin: "rare" });
  }
  if (pathChestRoom) plan.chestPlan.push({ roomId: pathChestRoom.id, type: "gear", gearMin: "common" });

  // A relic is on offer every third floor; vaults carry the deepest loot.
  if (floor % 3 === 1) {
    const target = vaultRoom || secretRoom || exit;
    const existing = plan.chestPlan.find((c) => c.roomId === target.id);
    if (existing) existing.type = "relic";
    else plan.chestPlan.push({ roomId: target.id, type: "relic" });
  }
  while (plan.chestPlan.length < 4) {
    const targets = rooms.filter((r) => {
      if (r.kind === "entry") return false;
      let held = 0;
      for (const c of plan.chestPlan) if (c.roomId === r.id) held++;
      return held < 2;
    });
    if (!targets.length) break;
    plan.chestPlan.push({ roomId: pick(rng, targets).id, type: "souls" });
  }

  // Healing is scarce on deep floors; every plan keeps one cache of it.
  if (!plan.chestPlan.some((c) => c.type === "heal")) {
    const donor = plan.chestPlan.find((c) => c.type === "souls");
    if (donor) donor.type = "heal";
    else {
      const host = rooms.find((r) => r.kind !== "entry" && plan.chestPlan.filter((c) => c.roomId === r.id).length < 2);
      if (host) plan.chestPlan.push({ roomId: host.id, type: "heal" });
    }
  }

  // Music and names that depend on the floor's special status.
  if (mini) exit.music = "tense";

  for (const room of rooms) furnish(room, plan, rng);

  // A vault door is only sealed if three levers actually found a home.
  if (plan.puzzleParentId) {
    const parent = roomById[plan.puzzleParentId];
    if (parent.levers.length < 3) {
      parent.levers = [];
      const outward = parent.doors.find((d) => d.to === vaultRoom.id);
      if (outward) delete outward.puzzle;
      plan.puzzleParentId = null;
    }
  }

  // Some floors may end up hazard-light if rooms are crowded; top up.
  let hazardCount = rooms.reduce((n, r) => n + r.hazards.length, 0);
  const hazardRooms = shuffled(rng, combatRooms);
  for (const room of hazardRooms) {
    if (hazardCount >= 4) break;
    const dummy = new Set();
    for (const d of room.doors) {
      const iv = doorInwardOf(d.wall);
      blockCell(dummy, d.x + iv.x, d.y + iv.y, 1);
    }
    for (const p of room.props) blockCell(dummy, p.x, p.y, 1);
    for (const l of room.levers) blockCell(dummy, l.x, l.y, 1);
    for (const c of room.chests) blockCell(dummy, c.x, c.y, 1);
    if (room.stairs) blockCell(dummy, room.stairs.x, room.stairs.y, 1);
    for (const s of room.spawns) blockCell(dummy, s.x, s.y, 1);
    for (const h of room.hazards) {
      for (let oy = -1; oy <= h.h; oy++) {
        for (let ox = -1; ox <= h.w; ox++) dummy.add(blockedKey(h.x + ox, h.y + oy));
      }
    }
    if (addHazardCluster(room, biome, dummy, rng)) hazardCount++;
  }

  // Guarantee the elite exists even if a pathological layout blocked the branch.
  const hasElite = rooms.some((r) => r.spawns.some((s) => s.elite));
  if (!hasElite) {
    const host = rooms.find((r) =>
      r.kind !== "entry" && !(plan.mini && r.id === exit.id)
      && r.spawns.some((s) => !s.boss && !s.mini && !s.elite));
    if (host) {
      const spawn = host.spawns.find((s) => !s.boss && !s.mini && !s.elite);
      const affix = plan.affix;
      spawn.elite = true;
      spawn.affix = affix.id;
      spawn.name = affix.name + " " + (spawn.type === "skeleton" ? "Skeleton" : "Wretch");
      spawn.hpMul *= affix.hp * 1.35;
      spawn.dmgMul *= affix.dmg;
      spawn.soulsMul *= affix.souls;
      spawn.speedMul *= affix.speed;
      spawn.scale = 1.14;
    }
  }

  const exitRoom = exit;
  const stats = {
    rooms: rooms.length,
    enemies: rooms.reduce((n, r) => n + r.spawns.length, 0),
    elites: rooms.reduce((n, r) => n + r.spawns.filter((s) => s.elite).length, 0),
    hazards: rooms.reduce((n, r) => n + r.hazards.length, 0),
    chests: rooms.reduce((n, r) => n + r.chests.length, 0),
    levers: rooms.reduce((n, r) => n + r.levers.length, 0),
    secrets: rooms.filter((r) => r.secret).length,
    puzzles: rooms.filter((r) => r.doors.some((d) => d.puzzle)).length,
    bosses: rooms.reduce((n, r) => n + r.spawns.filter((s) => s.boss).length, 0),
    minis: rooms.reduce((n, r) => n + r.spawns.filter((s) => s.mini).length, 0),
  };

  // Door ids are finalised after all room links exist.
  for (const room of rooms) for (const d of room.doors) d.id = `${room.id}:${d.x},${d.y}`;

  return {
    floor, seed, biome, biomeName: biome.name, biomeId: biome.id,
    theme: biome.theme, hazard: biome.hazard,
    tint: biome.tint, tintAlpha: biome.tintAlpha, mote: biome.mote, accent: biome.accent,
    bossFloor, mini, final: floor === EXPEDITION_FLOORS,
    warning: biome.warning,
    rooms, roomById,
    entryId: entry.id, exitId: exitRoom.id,
    vaultId: vaultRoom ? vaultRoom.id : null,
    puzzleParentId: plan.puzzleParentId,
    affix: plan.affix,
    scaling, stats,
    chestPlan: plan.chestPlan,
  };
}
