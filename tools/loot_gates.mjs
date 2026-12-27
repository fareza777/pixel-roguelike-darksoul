// Automated gates for the armory: rarities, affixes, sets and chest plumbing.
// Run: node tools/loot_gates.mjs
import {
  RARITY_ORDER, RARITIES, SLOT_IDS, SLOT_NAMES, STATS, SETS,
  makeRng, rarityWeights, rollRarity, setForBiome, rollItem, chestItem,
  starterGear, itemStats, statLine, itemStatLines, itemScore, salvageSouls,
  itemSet, setPieces, activeSets, gearTotals, setProgress, compareScore,
} from "../game/js/loot.mjs";
import { generateFloor, EXPEDITION_FLOORS, BIOMES } from "../game/js/expedition.mjs";

let checks = 0;
const failures = [];
function ok(cond, msg) {
  checks++;
  if (!cond) failures.push(msg);
}
function eq(a, b, msg) {
  const same = JSON.stringify(a) === JSON.stringify(b);
  ok(same, `${msg} (expected ${JSON.stringify(b)}, got ${JSON.stringify(a)})`);
}
function between(v, a, b, msg) { ok(typeof v === "number" && v >= a && v <= b, `${msg} (${v} not in ${a}..${b})`); }

/* ------------------------------ module shape ------------------------------ */
eq(RARITY_ORDER, ["common", "uncommon", "rare", "epic"], "four rarities in ascending order");
for (let i = 0; i < RARITY_ORDER.length; i++) {
  const r = RARITIES[RARITY_ORDER[i]];
  eq(r.rank, i, `${r.id} rank is positional`);
  ok(r.affixes === i, `${r.id} rolls ${i} affixes`);
  ok(/^#[0-9a-f]{6}$/i.test(r.color), `${r.id} has a hex color`);
  ok(r.salvage > 0 && r.power >= 1, `${r.id} has salvage and a power scale`);
}
for (let i = 1; i < RARITY_ORDER.length; i++) {
  const a = RARITIES[RARITY_ORDER[i - 1]], b = RARITIES[RARITY_ORDER[i]];
  ok(b.affixes > a.affixes && b.salvage > a.salvage && b.power > a.power,
    `${b.id} is strictly richer than ${a.id}`);
}
eq(SLOT_IDS, ["blade", "armor", "trinket"], "three equipment slots");
ok(SLOT_IDS.every((s) => typeof SLOT_NAMES[s] === "string" && SLOT_NAMES[s].length > 2), "every slot is named");
const STAT_KEYS = Object.keys(STATS);
eq(STAT_KEYS.sort(), ["edge", "greed", "guard", "haste", "power", "precision", "siphon", "stride", "vigor"],
  "nine armory stats are defined");
for (const key of STAT_KEYS) {
  const def = STATS[key];
  ok(def.label.length > 2 && def.short.length === 3, `${key} has a label and a three-letter code`);
  ok(typeof def.fmt === "function" && def.fmt(3).includes("3"), `${key} formats its value`);
}
eq(Object.keys(SETS).sort(), ["drowned", "emberwake", "gilded", "ossuary"], "four armory sets");
for (const id of Object.keys(SETS)) {
  const set = SETS[id];
  eq(set.id, id, `${id} set id matches its key`);
  ok(set.name && set.adjective && /^#[0-9a-f]{6}$/i.test(set.accent), `${id} has a name, adjective and accent`);
  ok(set.lore && set.lore.length > 20, `${id} carries lore`);
  for (const tier of ["two", "three"]) {
    const bonus = set[tier];
    ok(bonus && Object.keys(bonus).length > 0, `${id} ${tier}-piece bonus exists`);
    for (const [key, value] of Object.entries(bonus)) {
      ok(key in STATS, `${id} ${tier}-piece bonus uses a known stat ${key}`);
      ok(value > 0, `${id} ${tier}-piece ${key} is positive`);
    }
  }
}

/* ------------------------------ deterministic rng ------------------------------ */
const ra = makeRng(12345), rb = makeRng(12345), rc = makeRng(54321);
const seqA = Array.from({ length: 12 }, () => ra());
const seqB = Array.from({ length: 12 }, () => rb());
const seqC = Array.from({ length: 12 }, () => rc());
eq(seqA, seqB, "same seed replays the same rng stream");
ok(seqA.some((v, i) => v !== seqC[i]), "a different seed rolls a different stream");
ok(seqA.every((v) => v >= 0 && v < 1), "rng values stay in [0, 1)");
ok(makeRng("vow")() === makeRng("vow")(), "string seeds are stable");
ok(makeRng("vow")() !== makeRng("ash")(), "different string seeds diverge");

const chestSeed = "vow:chest:7:room_2:4,9";
const fixedOpts = { biomeId: "cellar", minRarity: "rare", id: "qa_fixed_chest" };
const chestA = chestItem(chestSeed, 7, fixedOpts);
const chestB = chestItem(chestSeed, 7, fixedOpts);
eq(chestA, chestB, "a chest rolls the exact same item for the same seed");
eq(chestA.id, "qa_fixed_chest", "chest items honor the requested id");
ok(chestItem(chestSeed, 8, fixedOpts).floor === 8, "the same seed on another floor rolls at that floor");

/* ------------------------------ rarity curve ------------------------------ */
const richShare = (floor) => {
  const w = rarityWeights(floor);
  const total = RARITY_ORDER.reduce((n, id) => n + w[id], 0);
  return (w.rare + w.epic) / total;
};
ok(richShare(100) > richShare(50) && richShare(50) > richShare(10) && richShare(10) > richShare(1),
  "rare and epic weight climbs with depth");
eq(rarityWeights(1).common, 57.58, "floor one common weight is exact");
eq(rarityWeights(100).common, 16, "the hundredth floor keeps commons rare");
ok(rarityWeights(100).epic > rarityWeights(1).epic * 8, "epic pressure grows sharply");

const samples = 12000;
for (const floor of [1, 10, 50, 100]) {
  const rng = makeRng(`mix:${floor}`);
  const counts = Object.fromEntries(RARITY_ORDER.map((id) => [id, 0]));
  for (let i = 0; i < samples; i++) counts[rollRarity(rng, floor)]++;
  const share = Object.fromEntries(RARITY_ORDER.map((id) => [id, counts[id] / samples]));
  between(share.common, 0.12, 0.7, `floor ${floor} common share`);
  between(share.uncommon, 0.2, 0.4, `floor ${floor} uncommon share`);
  between(share.rare, 0.05, 0.45, `floor ${floor} rare share`);
  between(share.epic, 0.005, 0.25, `floor ${floor} epic share`);
  ok(Math.abs(RARITY_ORDER.reduce((n, id) => n + share[id], 0) - 1) < 1e-9, `floor ${floor} distribution sums to one`);
  if (floor === 1) {
    ok(share.common > 0.5 && share.epic < 0.03, "floor one is dominated by commons");
  }
  if (floor === 100) {
    ok(share.epic > 0.13 && share.rare > 0.3 && share.common < 0.22, "the hundredth floor pours out epics");
  }
}

for (const min of ["uncommon", "rare", "epic"]) {
  const rng = makeRng(`min:${min}`);
  let low = 0;
  for (let i = 0; i < 4000; i++) {
    const item = rollItem(rng, 40, { minRarity: min });
    if (RARITIES[item.rarity].rank < RARITIES[min].rank) low++;
  }
  eq(low, 0, `minRarity ${min} never rolls below its floor`);
}

/* ------------------------------ item shape ------------------------------ */
const floors = [1, 5, 25, 60, 100];
const seenStats = new Set();
const seenIcons = new Set();
const ids = new Set();
let itemCount = 0;
let setItems = 0;
for (const slot of SLOT_IDS) {
  for (const floor of floors) {
    const rng = makeRng(`shape:${slot}:${floor}`);
    for (let i = 0; i < 160; i++) {
      const item = rollItem(rng, floor, { slot });
      itemCount++;
      const tag = `${slot}/${floor}#${i}`;
      eq(item.floor, floor, `${tag} keeps its floor`);
      eq(item.slot, slot, `${tag} keeps its slot`);
      ok(RARITY_ORDER.includes(item.rarity), `${tag} rarity known`);
      eq(item.affixes.length, RARITIES[item.rarity].affixes, `${tag} affix count matches rarity`);
      ok(item.primary && item.primary.value >= 1 && STAT_KEYS.includes(item.primary.key), `${tag} has a valid primary`);
      const statKeys = [item.primary, ...item.affixes].map((s) => s.key);
      eq(new Set(statKeys).size, statKeys.length, `${tag} does not repeat a stat`);
      ok(item.affixes.every((a) => STAT_KEYS.includes(a.key) && a.value >= 1), `${tag} affixes are valid`);
      ok(item.primary.key !== "vigor" || item.primary.value <= 3, `${tag} armor vigor stays sane`);
      ok(item.name.length >= 6 && item.flavor.length > 15, `${tag} is named and flavored`);
      ok(!item.starter, `${tag} is not starter steel`);
      ok(Number.isInteger(item.icon) && item.icon >= 0 && item.icon <= 15, `${tag} icon is on the sheet`);
      ok(itemScore(item) > 0, `${tag} has a positive score`);
      ok(item.score === itemScore(item), `${tag} cached score is correct`);
      seenStats.add(item.primary.key);
      item.affixes.forEach((a) => seenStats.add(a.key));
      seenIcons.add(item.icon);
      ids.add(item.id);
      if (item.setId) {
        setItems++;
        ok(RARITIES[item.rarity].rank >= 2, `${tag} only rare or epic steel belongs to a set`);
        ok(!!SETS[item.setId], `${tag} set exists`);
        ok(item.name.startsWith(SETS[item.setId].adjective), `${tag} carries the set adjective`);
      }
      if (item.slot === "blade") eq(item.primary.key, "power", `${tag} blades roll strike`);
      if (item.slot === "armor") eq(item.primary.key, "vigor", `${tag} armor rolls vigor`);
      if (item.slot === "blade") eq(item.icon, 12, `${tag} blades carry the sword glyph`);
      if (item.slot === "armor") eq(item.icon, 11, `${tag} armor carries the shield glyph`);
      if (item.slot === "trinket") {
        ok(["precision", "haste", "greed", "guard", "stride"].includes(item.primary.key),
          `${tag} trinkets roll a trinket stat`);
      }
    }
  }
}
ok(itemCount > 2000, `sampled a broad armory (${itemCount} items)`);
eq(ids.size, itemCount, "generated item ids are unique across the sample");
eq([...seenStats].sort(), STAT_KEYS.slice().sort(), "every stat appears in the sampled armory");
ok(setItems > 0 && setItems < itemCount * 0.3, `sets are special but present (${setItems} items)`);
ok(seenIcons.size >= 6, `icons vary across the armory (${seenIcons.size})`);

// Floor clamping and difficulty.
for (const raw of [0, -20, 1.4, 101, 999]) {
  const item = rollItem(makeRng(`clamp:${raw}`), raw, { slot: "blade", rarity: "common" });
  between(item.floor, 1, 100, `floor ${raw} clamps`);
}
const bladeAt = (floor, rarity = "common") =>
  rollItem(makeRng(`blade:${floor}:${rarity}`), floor, { slot: "blade", rarity }).primary.value;
ok(bladeAt(1) >= 2, "a floor-one blade beats the starter");
ok(bladeAt(50) > bladeAt(1) && bladeAt(100) > bladeAt(50), "blade strike climbs with depth");
ok(bladeAt(100, "epic") > bladeAt(100, "common"), "epic steel hits harder at the same depth");

// Averages should make purchasing a higher rarity worthwhile.
for (const floor of [10, 50]) {
  const mean = {};
  for (const rarity of RARITY_ORDER) {
    const rng = makeRng(`mean:${floor}:${rarity}`);
    let total = 0;
    for (let i = 0; i < 2500; i++) total += itemScore(rollItem(rng, floor, { rarity }));
    mean[rarity] = total / 2500;
  }
  ok(mean.common < mean.uncommon && mean.uncommon < mean.rare && mean.rare < mean.epic,
    `floor ${floor} score rises with rarity (${JSON.stringify(mean)})`);
}

/* ------------------------------ biome sets ------------------------------ */
const biomeSet = {};
for (const b of BIOMES) {
  const expected = setForBiome(b.id);
  ok(!!SETS[expected], `${b.id} maps to a real set`);
  biomeSet[b.id] = expected;
  const rng = makeRng(`biome:${b.id}`);
  let found = 0;
  for (let i = 0; i < 400; i++) {
    const item = rollItem(rng, 80, { rarity: "epic", biomeId: b.id });
    if (item.setId) {
      found++;
      eq(item.setId, expected, `${b.id} epic set pieces carry ${expected}`);
    }
  }
  ok(found > 20, `${b.id} epic rolls produce set pieces (${found}/400)`);
}
eq(Object.keys(biomeSet).sort(), BIOMES.map((b) => b.id).sort(), "every biome was checked");

/* ------------------------------ salvage & score ------------------------------ */
const starters = starterGear();
eq(Object.keys(starters).sort(), SLOT_IDS.slice().sort(), "starter kit fills every slot");
for (const slot of SLOT_IDS) {
  const item = starters[slot];
  eq(item.slot, slot, `starter ${slot} occupies its slot`);
  ok(item.starter, `starter ${slot} is flagged starter`);
  eq(item.floor, 0, `starter ${slot} has no floor`);
  eq(item.affixes.length, 0, `starter ${slot} has no affixes`);
  eq(item.setId, null, `starter ${slot} belongs to no set`);
  eq(salvageSouls(item), 0, `starter ${slot} cannot be melted`);
  ok(itemScore(item) > 0, `starter ${slot} has a score`);
}
eq(starters.blade.primary, { key: "power", value: 1 }, "starter blade grants one strike");
eq(starters.armor.primary, { key: "guard", value: 3 }, "starter plate grants three guard");
eq(starters.trinket.primary, { key: "greed", value: 5 }, "starter charm grants five greed");
eq(starters.blade.icon, 12, "starter blade wears the sword glyph");
eq(starters.armor.icon, 11, "starter plate wears the shield glyph");
eq(Object.keys(starters.blade).sort(), ["affixes", "flavor", "floor", "icon", "id", "name", "primary", "rarity", "score", "setId", "slot", "starter"].sort(),
  "starter items share the loot shape");

eq(salvageSouls({ rarity: "common", floor: 1 }), 10, "floor-one common salvage");
eq(salvageSouls({ rarity: "rare", floor: 1 }), 50, "floor-one rare salvage");
eq(salvageSouls({ rarity: "epic", floor: 100 }), 428, "deep epic salvage");
for (const rarity of RARITY_ORDER) {
  const low = salvageSouls({ rarity, floor: 1 });
  const high = salvageSouls({ rarity, floor: 100 });
  ok(high > low, `${rarity} salvage grows with depth`);
  if (rarity !== "common") {
    ok(low > salvageSouls({ rarity: RARITY_ORDER[RARITIES[rarity].rank - 1], floor: 1 }),
      `${rarity} salvages above the tier below`);
  }
}
eq(salvageSouls(null), 0, "nothing salvages to nothing");
const sampleItem = rollItem(makeRng("compare"), 30, { slot: "blade", rarity: "rare" });
eq(compareScore(sampleItem, null), itemScore(sampleItem), "score against nothing is the full score");
eq(compareScore(sampleItem, sampleItem), 0, "score against itself is zero");
ok(itemStatLines(sampleItem).length === 3, "a rare stat line lists primary and two affixes");
ok(itemStatLines(sampleItem).every((line) => line.startsWith("+")), "stat lines are signed");
ok(statLine({ key: "power", value: 4 }).includes("+4"), "statLine renders values");

/* ------------------------------ set math ------------------------------ */
const mkItem = (slot, stats, setId = null, rarity = "rare") => ({
  id: `qa_${slot}_${setId || "none"}_${stats.map((s) => s.key + s.value).join("_")}`,
  slot, rarity, setId, starter: false, floor: 20,
  primary: stats[0], affixes: stats.slice(1),
});
const ossuaryThree = {
  blade: mkItem("blade", [{ key: "power", value: 5 }, { key: "edge", value: 10 }], "ossuary"),
  armor: mkItem("armor", [{ key: "vigor", value: 2 }], "ossuary"),
  trinket: mkItem("trinket", [{ key: "precision", value: 10 }, { key: "haste", value: 10 }], "ossuary"),
};
eq(setPieces(ossuaryThree, "ossuary"), 3, "three worn pieces count");
eq(setProgress(ossuaryThree)[0].count, 3, "set progress counts three");
const totals3 = gearTotals(ossuaryThree);
eq(totals3.power, 5, "power sums");
eq(totals3.edge, 20, "three-piece ossuary adds edge to the affix");
eq(totals3.vigor, 3, "three-piece ossuary adds a heart");
eq(totals3.greed, 15, "two-piece ossuary adds greed");
eq(totals3.precision, 10, "precision sums");
eq(totals3.haste, 10, "haste sums");
eq(totals3.sets.length, 1, "one set is active");
ok(totals3.sets[0].three, "three-piece bonus is flagged active");
eq(totals3.sets[0].bonus, { greed: 15, edge: 10, vigor: 1 }, "set bonus math is exact");

const ossuaryTwo = { blade: ossuaryThree.blade, armor: ossuaryThree.armor, trinket: mkItem("trinket", [{ key: "power", value: 1 }]) };
eq(setPieces(ossuaryTwo, "ossuary"), 2, "two worn pieces count");
const totals2 = gearTotals(ossuaryTwo);
eq(totals2.edge, 10, "two-piece ossuary does not add its three-piece edge");
eq(totals2.vigor, 2, "two-piece ossuary does not add its three-piece heart");
eq(totals2.greed, 15, "two-piece ossuary still adds greed");
eq(totals2.sets[0].three, false, "two-piece bonus is flagged not three");
eq(activeSets(ossuaryTwo).length, 1, "only thresholds actually crossed are active");
const lonely = { blade: mkItem("blade", [{ key: "power", value: 1 }], "emberwake") };
eq(setProgress(lonely)[0].count, 1, "a single piece still shows one third of its set");
eq(activeSets(lonely), [], "a single piece activates no bonus");
eq(setProgress({ blade: mkItem("blade", [{ key: "power", value: 1 }]) }), [], "setless steel has no set progress");
eq(activeSets(null), [], "no equipment means no sets");

// Mixed sets: both two-piece thresholds count independently.
const mixed = {
  blade: mkItem("blade", [{ key: "power", value: 2 }], "ossuary"),
  armor: mkItem("armor", [{ key: "vigor", value: 1 }], "ossuary"),
  trinket: mkItem("trinket", [{ key: "precision", value: 2 }], "gilded"),
};
eq(activeSets(mixed).length, 1, "one complete threshold out of mixed pieces");
eq(gearTotals(mixed).greed, 15, "mixed ossuary two-piece greed applies");

/* ------------------------------ caps ------------------------------ */
const caps = { precision: 60, haste: 50, stride: 40, greed: 100, guard: 35, siphon: 25, edge: 150 };
for (const [key, cap] of Object.entries(caps)) {
  const worn = {
    blade: mkItem("blade", [{ key, value: 999 }]),
    armor: mkItem("armor", [{ key, value: 999 }]),
    trinket: mkItem("trinket", [{ key, value: 999 }]),
  };
  eq(gearTotals(worn)[key], cap, `${key} clamps at ${cap}`);
}
eq(gearTotals({ blade: mkItem("blade", [{ key: "power", value: 999 }]) }).power, 999, "strike is uncapped");
eq(gearTotals({ armor: mkItem("armor", [{ key: "vigor", value: 99 }]) }).vigor, 99, "vigor is uncapped");
const cappedBySet = {
  blade: mkItem("blade", [{ key: "edge", value: 100 }], "ossuary"),
  armor: mkItem("armor", [{ key: "edge", value: 100 }], "ossuary"),
  trinket: mkItem("trinket", [{ key: "edge", value: 100 }], "ossuary"),
};
eq(gearTotals(cappedBySet).edge, 150, "set edge bonus is applied before the cap");
eq(gearTotals(null), { power: 0, edge: 0, vigor: 0, precision: 0, haste: 0, stride: 0, greed: 0, guard: 0, siphon: 0, sets: [] },
  "empty equipment totals are all zero");
eq(gearTotals({}), gearTotals(null), "an empty object totals the same as nothing");

/* ------------------------------ expedition plumbing ------------------------------ */
const SEEDS = ["ash", "vow", "hollow", "ember", "vigil"];
let totalFloors = 0;
let floorsWithGear = 0;
let gearChests = 0;
let rareVaults = 0;
let eliteDrops = 0;
let commonFloorChests = 0;
const allChestIds = new Set();
const minRank = { common: 0, uncommon: 1, rare: 2, epic: 3 };

for (const seed of SEEDS) {
  for (let floor = 1; floor <= EXPEDITION_FLOORS; floor++) {
    const plan = generateFloor(seed, floor);
    const tag = `${seed}/${floor}`;
    totalFloors++;
    const gearPlans = plan.chestPlan.filter((c) => c.type === "gear");
    if (gearPlans.length) floorsWithGear++;
    gearChests += gearPlans.length;
    ok(gearPlans.every((c) => ["common", "uncommon", "rare"].includes(c.gearMin)), `${tag} gear chests name a rarity floor`);
    if (gearPlans.some((c) => c.gearMin === "common")) commonFloorChests++;

    const vault = plan.rooms.find((r) => r.kind === "vault");
    if (vault) {
      const vaultGear = gearPlans.filter((c) => c.roomId === vault.id);
      eq(vaultGear.length, 1, `${tag} vault holds exactly one gear chest`);
      eq(vaultGear[0].gearMin, "rare", `${tag} vault gear is at least rare`);
      rareVaults++;
    }

    const elite = plan.rooms.find((r) => r.kind === "elite");
    if (elite) {
      const eliteGear = gearPlans.filter((c) => c.roomId === elite.id);
      eq(eliteGear.length, 1, `${tag} elite room holds a gear chest`);
      eq(eliteGear[0].gearMin, "uncommon", `${tag} elite gear is at least uncommon`);
      eliteDrops++;
    }

    // Simulate the exact rolls the game would make for these chests.
    for (const [ci, c] of gearPlans.entries()) {
      const chestCells = plan.rooms.find((r) => r.id === c.roomId).chests;
      ok(Array.isArray(chestCells) && chestCells.length > 0, `${tag} chest room ${c.roomId} is furnished`);
      const id = `chest_${seed}_${floor}_${c.roomId}_qa_${ci}`;
      const item = chestItem(`${seed}:chest:${floor}:${c.roomId}:qa`, floor, {
        biomeId: plan.biomeId, minRarity: c.gearMin, id,
      });
      ok(RARITIES[item.rarity].rank >= minRank[c.gearMin], `${tag} chest roll honors ${c.gearMin}`);
      eq(item.floor, floor, `${tag} chest item is rolled at its depth`);
      ok(!allChestIds.has(item.id), `${tag} chest item ids are unique`);
      allChestIds.add(item.id);
      // Rare+ chest gear in a biome may carry that biome's set.
      if (item.setId) eq(setForBiome(plan.biomeId), item.setId, `${tag} chest set follows the biome`);
    }

    // Room furnishing must retain the rarity floor for each planned gear chest.
    for (const room of plan.rooms) {
      for (const chest of room.chests) {
        if (chest.type !== "gear") continue;
        ok(["common", "uncommon", "rare"].includes(chest.gearMin), `${tag} furnished chest keeps its gear floor`);
      }
    }
  }
}
eq(totalFloors, 500, "five hundred generated floors checked");
eq(floorsWithGear, totalFloors, "every generated floor offers at least one gear chest");
ok(gearChests >= totalFloors * 1.8, `gear chest density is high (${(gearChests / totalFloors).toFixed(2)} per floor)`);
eq(commonFloorChests, totalFloors, "every floor has a path chest at common or better");
ok(rareVaults >= 75, `every fourth floor shows a rare vault (${rareVaults})`);
ok(eliteDrops >= 400, `elite rooms nearly always exist (${eliteDrops} floors)`);
ok(allChestIds.size === gearChests, "chest item ids are unique across five hundred floors");

// Vault cadence: every fourth floor that is not a boss floor and not a miniboss.
let vaultsSeen = 0;
for (let floor = 1; floor <= 100; floor++) {
  const plan = generateFloor("vow", floor);
  if (plan.rooms.some((r) => r.kind === "vault")) {
    vaultsSeen++;
    ok(floor % 4 === 0, `vault only appears on fourth floors (saw ${floor})`);
    ok(!plan.bossFloor, `vault avoids boss floor ${floor}`);
  }
}
ok(vaultsSeen >= 15, `vaults appear through the descent (${vaultsSeen})`);

/* ------------------------------ report ------------------------------ */
if (failures.length) {
  console.error(`FAIL — ${failures.length} of ${checks} loot gates failed.`);
  for (const f of failures.slice(0, 40)) console.error("  ✗", f);
  if (failures.length > 40) console.error(`  … ${failures.length - 40} more`);
  process.exit(1);
}
console.log(`PASS — ${checks} loot gates green.`);
