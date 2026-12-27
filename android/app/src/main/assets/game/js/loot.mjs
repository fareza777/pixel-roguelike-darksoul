// Ashen Vow — deterministic loot: rarities, affixes, sets and salvage.

export const RARITY_ORDER = ["common", "uncommon", "rare", "epic"];

export const RARITIES = {
  common: {
    id: "common", name: "Common", rank: 0, color: "#a9a294", affixes: 0,
    power: 1, salvage: 10, weight: 58,
  },
  uncommon: {
    id: "uncommon", name: "Uncommon", rank: 1, color: "#86b48f", affixes: 1,
    power: 1.15, salvage: 22, weight: 30,
  },
  rare: {
    id: "rare", name: "Rare", rank: 2, color: "#82a8d8", affixes: 2,
    power: 1.35, salvage: 48, weight: 10,
  },
  epic: {
    id: "epic", name: "Epic", rank: 3, color: "#c69ae0", affixes: 3,
    power: 1.6, salvage: 95, weight: 2,
  },
};

export const SLOT_IDS = ["blade", "armor", "trinket"];
export const SLOT_NAMES = { blade: "Blade", armor: "Armor", trinket: "Trinket" };

export const STATS = {
  power: { label: "Strike", short: "PWR", fmt: (v) => `+${v} strike damage` },
  vigor: { label: "Vigor", short: "VIG", fmt: (v) => `+${v} max heart${v === 1 ? "" : "s"}` },
  edge: { label: "Edge", short: "EDG", fmt: (v) => `+${v}% strike damage` },
  precision: { label: "Precision", short: "PRC", fmt: (v) => `+${v}% critical chance` },
  haste: { label: "Haste", short: "HST", fmt: (v) => `+${v}% dash recovery` },
  stride: { label: "Stride", short: "STR", fmt: (v) => `+${v}% movement speed` },
  greed: { label: "Greed", short: "GRD", fmt: (v) => `+${v}% souls` },
  guard: { label: "Guard", short: "BLK", fmt: (v) => `+${v}% block chance` },
  siphon: { label: "Siphon", short: "SPH", fmt: (v) => `+${v}% siphon on hit` },
};

const AFFIX_VALUE = {
  edge: (floor) => Math.max(2, Math.round(3 + floor * 0.09)),
  vigor: () => 1,
  precision: (floor) => Math.max(2, Math.round(2 + floor * 0.035)),
  haste: (floor) => Math.max(3, Math.round(3 + floor * 0.05)),
  stride: (floor) => Math.max(2, Math.round(2 + floor * 0.03)),
  greed: (floor) => Math.max(4, Math.round(4 + floor * 0.1)),
  guard: (floor) => Math.max(2, Math.round(2 + floor * 0.025)),
  siphon: (floor) => Math.max(2, Math.round(2 + floor * 0.03)),
};

const SLOT_POOL = {
  blade: ["edge", "precision", "haste", "siphon", "greed"],
  armor: ["vigor", "guard", "stride", "greed"],
  trinket: ["edge", "precision", "haste", "stride", "greed", "guard", "siphon"],
};

export const SETS = {
  ossuary: {
    id: "ossuary", name: "Ossuary Vigil", adjective: "Ossuary", accent: "#9fb4d6",
    two: { greed: 15 }, three: { edge: 10, vigor: 1 },
    lore: "Bone remembers the shape of the oath, even when the knight forgets.",
  },
  emberwake: {
    id: "emberwake", name: "Emberwake", adjective: "Emberwake", accent: "#d98a5a",
    two: { precision: 8 }, three: { edge: 18 },
    lore: "Three pieces of a forge that was never allowed to cool.",
  },
  drowned: {
    id: "drowned", name: "Drowned Choir", adjective: "Drowned", accent: "#7fa6b8",
    two: { stride: 8 }, three: { haste: 20 },
    lore: "The choir sang as the water rose. The armor still hums.",
  },
  gilded: {
    id: "gilded", name: "Gilded Pact", adjective: "Gilded", accent: "#e6b455",
    two: { greed: 20 }, three: { guard: 10, vigor: 1 },
    lore: "A promise written in gold is still a promise. That is the trouble.",
  },
};

const STAT_CAPS = {
  precision: 60, haste: 50, stride: 40, greed: 100, guard: 35, siphon: 25, edge: 150,
};

const BIOME_SETS = {
  ossuary: "ossuary", frost: "ossuary",
  cellar: "drowned", vault: "drowned", blight: "drowned",
  chapel: "emberwake", ember: "emberwake",
  gallery: "gilded", armory: "gilded", warden: "gilded",
};

const PREFIX = {
  common: ["Worn", "Chipped", "Plain", "Ash"],
  uncommon: ["Tempered", "Gravewrought", "Keen", "Barrow"],
  rare: ["Vigil", "Sorrowful", "Oathbound", "Cinder"],
  epic: ["Deathless", "Unbroken", "Sovereign", "Warden"],
};

const BASES = {
  blade: ["Longsword", "Falchion", "Estoc", "Warblade", "Greatsword"],
  armor: ["Plate", "Hauberk", "Cuirass", "Mail", "Brigandine"],
  trinket: ["Charm", "Eye", "Grail", "Sigil", "Reliquary"],
};

const TRINKET_ICONS = {
  precision: 3, haste: 1, greed: 4, guard: 11, stride: 13, edge: 12, siphon: 0, vigor: 0, power: 12,
};
const SLOT_ICONS = { blade: 12, armor: 11 };

const FLAVOR = {
  blade: [
    "The fuller still holds a thread of old fire.",
    "It rings a note the keep seems to recognize.",
    "Balanced for a vigil that has no end.",
  ],
  armor: [
    "Every scratch is a name. Most are not the wearer's.",
    "The red cord has been replaced more often than the plate.",
    "It remembers the weight of a hundred falls.",
  ],
  trinket: [
    "Small enough to hide. Heavy enough to remember.",
    "It turns warm when the dark leans close.",
    "A keepsake with no owner left to claim it.",
  ],
};

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function makeRng(seed) {
  let a = typeof seed === "number" ? seed >>> 0 : hashSeed(String(seed));
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
function clampInt(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function rarityWeights(floor) {
  const f = Math.max(1, floor);
  return {
    common: Math.max(14, 58 - f * 0.42),
    uncommon: 30,
    rare: 10 + f * 0.26,
    epic: 1.4 + f * 0.16,
  };
}

export function rollRarity(rng, floor, minRarity = "common") {
  const minRank = RARITIES[minRarity] ? RARITIES[minRarity].rank : 0;
  const weights = rarityWeights(floor);
  let total = 0;
  for (const id of RARITY_ORDER) {
    if (RARITIES[id].rank < minRank) continue;
    total += weights[id];
  }
  let roll = rng() * total;
  for (const id of RARITY_ORDER) {
    if (RARITIES[id].rank < minRank) continue;
    roll -= weights[id];
    if (roll <= 0) return id;
  }
  return RARITY_ORDER[RARITY_ORDER.length - 1];
}

export function setForBiome(biomeId) {
  return BIOME_SETS[biomeId] || "ossuary";
}

function primaryFor(slot, rarity, floor, rng) {
  if (slot === "blade") {
    return { key: "power", value: Math.max(1, Math.round((2 + Math.max(0, floor - 1) * 0.16) * rarity.power)) };
  }
  if (slot === "armor") {
    const base = 1 + (rarity.rank >= 2 ? 1 : 0) + (rarity.rank >= 2 && floor >= 60 ? 1 : 0);
    return { key: "vigor", value: base };
  }
  const key = pick(rng, ["precision", "haste", "greed", "guard", "stride"]);
  const mul = 1.5 + rarity.rank * 0.35;
  return { key, value: Math.max(2, Math.round(AFFIX_VALUE[key](floor) * mul)) };
}

function makeAffixes(slot, rarity, floor, rng, primaryKey) {
  const count = rarity.affixes;
  const pool = SLOT_POOL[slot].filter((k) => k !== primaryKey);
  const out = [];
  for (let i = 0; i < count && pool.length; i++) {
    const key = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    out.push({ key, value: AFFIX_VALUE[key](floor) });
  }
  return out;
}

export function itemStats(item) {
  return item && item.primary ? [item.primary, ...(item.affixes || [])] : [];
}

export function statLine(entry) {
  const def = STATS[entry.key];
  return def ? def.fmt(entry.value) : `${entry.key} +${entry.value}`;
}

export function itemStatLines(item) {
  return itemStats(item).map(statLine);
}

export function itemScore(item) {
  if (!item) return 0;
  let score = ([10, 20, 38, 62][RARITIES[item.rarity] ? RARITIES[item.rarity].rank : 0] || 10);
  for (const { key, value } of itemStats(item)) {
    if (key === "power") score += value * 4;
    else if (key === "vigor") score += value * 22;
    else if (key === "edge") score += value * 2;
    else if (key === "precision") score += value * 3;
    else if (key === "haste") score += value * 2.5;
    else if (key === "stride") score += value * 2.4;
    else if (key === "greed") score += value * 0.7;
    else if (key === "guard") score += value * 3.2;
    else if (key === "siphon") score += value * 2.6;
  }
  if (item.setId) score += 10;
  return Math.round(score);
}

export function salvageSouls(item) {
  if (!item || item.starter) return 0;
  const rarity = RARITIES[item.rarity] || RARITIES.common;
  return Math.round(rarity.salvage * (1 + Math.max(0, item.floor || 0) * 0.035));
}

export function rollItem(rng, floor, opts = {}) {
  const f = clampInt(Math.round(floor || 1), 1, 100);
  const slot = SLOT_IDS.includes(opts.slot) ? opts.slot : pick(rng, SLOT_IDS);
  const rarityId = opts.rarity && RARITIES[opts.rarity]
    ? opts.rarity
    : rollRarity(rng, f, opts.minRarity || "common");
  const rarity = RARITIES[rarityId];
  const setChance = rarity.rank >= 2 ? (rarity.rank === 3 ? 0.45 : 0.2) : 0;
  let setId = null;
  if (opts.setId && SETS[opts.setId]) setId = opts.setId;
  else if (rarity.rank >= 2 && rng() < setChance) {
    setId = opts.biomeId ? setForBiome(opts.biomeId) : pick(rng, Object.keys(SETS));
  }
  const primary = primaryFor(slot, rarity, f, rng);
  const affixes = makeAffixes(slot, rarity, f, rng, primary.key);
  const tier = Math.min(BASES[slot].length - 1, Math.floor((f - 1) / 22) + (rng() < 0.35 ? 1 : 0));
  const base = BASES[slot][tier];
  const prefix = setId ? SETS[setId].adjective : pick(rng, PREFIX[rarityId]);
  const id = opts.id || `${slot}-${f}-${Math.floor(rng() * 1e9).toString(36)}`;
  const icon = slot === "trinket"
    ? (TRINKET_ICONS[primary.key] ?? 14)
    : SLOT_ICONS[slot];
  const item = {
    id, slot, rarity: rarityId, name: `${prefix} ${base}`, icon, floor: f,
    primary, affixes,
    setId,
    starter: false,
    flavor: pick(rng, FLAVOR[slot]),
  };
  item.score = itemScore(item);
  return item;
}

export function chestItem(seed, floor, opts = {}) {
  return rollItem(makeRng(seed), floor, opts);
}

export function starterGear() {
  const mk = (slot, name, icon, primary, flavor) => {
    const item = {
      id: `starter_${slot}`, slot, rarity: "common", name, icon, floor: 0,
      primary, affixes: [], setId: null, starter: true, flavor,
    };
    item.score = itemScore(item);
    return item;
  };
  return {
    blade: mk("blade", "Ashen Longsword", 12, { key: "power", value: 1 }, "Forged for a vigil that had no end."),
    armor: mk("armor", "Oathbound Plate", 11, { key: "guard", value: 3 }, "Every scratch is a name. Most of them are not the knight's."),
    trinket: mk("trinket", "Wayfarer's Charm", 14, { key: "greed", value: 5 }, "A keepsake with no owner left to claim it."),
  };
}

export function itemSet(item) {
  return item && item.setId ? SETS[item.setId] || null : null;
}

export function setPieces(equipped, setId) {
  if (!equipped || !setId) return 0;
  return SLOT_IDS.reduce((n, slot) => n + (equipped[slot] && equipped[slot].setId === setId ? 1 : 0), 0);
}

export function activeSets(equipped) {
  const out = [];
  for (const id of Object.keys(SETS)) {
    const count = setPieces(equipped, id);
    if (count < 2) continue;
    const set = SETS[id];
    const bonus = { ...(set.two || {}) };
    if (count >= 3) for (const [k, v] of Object.entries(set.three || {})) bonus[k] = (bonus[k] || 0) + v;
    out.push({ id, name: set.name, accent: set.accent, count, bonus, three: count >= 3 });
  }
  return out;
}

export function gearTotals(equipped) {
  const totals = {
    power: 0, edge: 0, vigor: 0, precision: 0, haste: 0,
    stride: 0, greed: 0, guard: 0, siphon: 0, sets: [],
  };
  if (!equipped) return totals;
  for (const slot of SLOT_IDS) {
    const item = equipped[slot];
    if (!item) continue;
    for (const { key, value } of itemStats(item)) {
      if (key in totals) totals[key] += value;
    }
  }
  totals.sets = activeSets(equipped);
  for (const set of totals.sets) {
    for (const [key, value] of Object.entries(set.bonus)) {
      if (key in totals) totals[key] += value;
    }
  }
  for (const [key, cap] of Object.entries(STAT_CAPS)) {
    totals[key] = Math.min(cap, totals[key]);
  }
  return totals;
}

export function setProgress(equipped) {
  const pieces = {};
  for (const slot of SLOT_IDS) {
    const item = equipped && equipped[slot];
    if (!item || !item.setId) continue;
    pieces[item.setId] = (pieces[item.setId] || 0) + 1;
  }
  return Object.entries(pieces)
    .map(([id, count]) => ({ ...SETS[id], id, count }))
    .sort((a, b) => b.count - a.count);
}

export function compareScore(item, current) {
  return itemScore(item) - itemScore(current);
}
