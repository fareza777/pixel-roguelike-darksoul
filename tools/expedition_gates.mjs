// Automated gates for the hundred-floor descent. Run: node tools/expedition_gates.mjs
import {
  EXPEDITION_FLOORS, BOSS_EVERY, MINIBOSS_EVERY, BIOMES, HAZARD_DEFS,
  AFFIXES, generateFloor, floorBiome, floorScaling, isBossFloor, isMinibossFloor,
  META_UPGRADES, rankCost, metaBonus,
} from "../game/js/expedition.mjs";

let checks = 0;
const failures = [];
function ok(cond, msg) {
  checks++;
  if (!cond) failures.push(msg);
}
function eq(a, b, msg) { ok(a === b, `${msg} (expected ${b}, got ${a})`); }
function inside(room, x, y) { return x >= 0 && y >= 0 && x < room.w && y < room.h; }
function isDoor(room, x, y) { return room.doors.some((d) => d.x === x && d.y === y); }
function solid(room, x, y) {
  if (!inside(room, x, y)) return true;
  const ch = room.grid[y][x];
  if (ch === "#" || ch === "D") return true;
  return room.solidKeys.has(`${x},${y}`);
}
const DIR = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };
const OPP = { N: "S", S: "N", W: "E", E: "W" };
const KINDS = new Set(["entry", "path", "exit", "arena", "elite", "secret", "vault"]);

/* ------------------------- module-level invariants ------------------------- */
eq(EXPEDITION_FLOORS, 100, "expedition is a hundred floors");
eq(BIOMES.length, 10, "ten distinct biomes");
eq(new Set(BIOMES.map((b) => b.id)).size, BIOMES.length, "biome ids unique");
for (const b of BIOMES) {
  ok(!!HAZARD_DEFS[b.hazard], `${b.id} has a known hazard`);
  ok(b.names.length >= 6 && b.subtitles.length >= 4, `${b.id} has naming pools`);
  ok(b.enemies.length >= 1 && b.enemies.every((e) => ["skeleton", "wretch"].includes(e.type)), `${b.id} spawns known enemies`);
  ok(Object.keys(b.props).every((t) => ["barrel", "crate", "pillar", "bones", "brazier", "banner"].includes(t)), `${b.id} props are known types`);
  ok(b.boss && b.boss.name.length > 4 && b.miniboss.length > 4, `${b.id} names its bosses`);
  ok(b.tintAlpha >= 0.1 && b.tintAlpha <= 0.2, `${b.id} tint is present but not opaque`);
}
for (const a of AFFIXES) ok(a.hp >= 1 && a.dmg >= 0.9 && a.souls >= 1.2, `affix ${a.id} is a real threat`);
for (const u of META_UPGRADES) {
  ok(u.max >= 3, `${u.id} has room to grow`);
  ok(rankCost(u, 0) === u.base && rankCost(u, 2) > rankCost(u, 0), `${u.id} costs escalate`);
}
const maxed = metaBonus({ vigor: 9, edge: 5, stride: 5 });
eq(maxed.vigor, 5, "vigor clamps at five ranks");
ok(Math.abs(maxed.dmg - 1.4) < 1e-9 && Math.abs(maxed.speed - 1.3) < 1e-9, "edge and stride bonuses cap cleanly");
for (let i = 1; i <= 100; i++) {
  if (isBossFloor(i)) eq(i % BOSS_EVERY, 0, `floor ${i} boss cadence`);
  else ok(!isBossFloor(i), `floor ${i} not a boss floor`);
  if (i % MINIBOSS_EVERY === 0 && i % BOSS_EVERY !== 0) ok(isMinibossFloor(i), `floor ${i} is a miniboss floor`);
}
ok(isMinibossFloor(5) && !isMinibossFloor(10) && isMinibossFloor(15), "minibosses fill the space between bosses");
eq(floorBiome(1).id, "ossuary", "first floor opens in the ossuary");
eq(floorBiome(10).id, "ossuary", "first boss floor still belongs to the ossuary");
eq(floorBiome(11).id, "cellar", "second biome starts after the first boss");
eq(floorBiome(100).id, "warden", "hundredth floor is the Warden's Descent");
const seenBiomes = new Set(Array.from({ length: 100 }, (_, i) => floorBiome(i + 1).id));
eq(seenBiomes.size, 10, "all ten biomes appear in the descent");
const s1 = floorScaling(1), s100 = floorScaling(100);
ok(s100.hp > s1.hp && s100.dmg > s1.dmg && s100.souls > s1.souls, "scaling rises with depth");
ok(s100.dmg <= 1.8 && s100.bossDmg <= 1.9, "damage scaling stays inside its cap");
for (let f = 2; f <= 100; f++) {
  const a = floorScaling(f - 1), b = floorScaling(f);
  ok(b.hp >= a.hp && b.dmg >= a.dmg && b.souls >= a.souls, `scaling is monotonic at floor ${f}`);
}

/* ---------------------------- generated floors ---------------------------- */
const SEEDS = ["ash", "vow", "hollow", "ember", "vigil"];
let totalRooms = 0, totalEnemies = 0, totalHazards = 0, totalChests = 0;
let totalElites = 0, totalSecrets = 0, totalPuzzles = 0, totalMinis = 0, totalBosses = 0;
let totalLevers = 0, relicFloors = 0;

for (const seed of SEEDS) {
  for (let floor = 1; floor <= EXPEDITION_FLOORS; floor++) {
    const p = generateFloor(seed, floor);
    const tag = `${seed}/${floor}`;
    const biome = floorBiome(floor);
    eq(p.floor, floor, `${tag} floor number`);
    eq(p.biomeId, biome.id, `${tag} biome follows the schedule`);
    eq(p.bossFloor, isBossFloor(floor), `${tag} boss flag`);
    eq(p.mini, isMinibossFloor(floor), `${tag} mini flag`);
    eq(p.final, floor === 100, `${tag} final flag`);
    ok(p.rooms.length >= 6 && p.rooms.length <= 9, `${tag} has 6-9 rooms (${p.rooms.length})`);
    ok(p.rooms.length === Object.keys(p.roomById).length, `${tag} room index complete`);
    eq(new Set(p.rooms.map((r) => r.id)).size, p.rooms.length, `${tag} room ids unique`);
    eq(p.rooms.filter((r) => r.kind === "entry").length, 1, `${tag} exactly one entry`);
    eq(p.rooms.filter((r) => r.kind === "exit" || r.kind === "arena").length, 1, `${tag} exactly one floor-ending room`);
    ok(!!p.roomById[p.entryId], `${tag} entry id resolves`);
    ok(!!p.roomById[p.exitId], `${tag} exit id resolves`);
    const ending = p.roomById[p.exitId];
    eq(ending.kind, p.bossFloor ? "arena" : "exit", `${tag} ending room kind`);
    eq(ending.music, p.bossFloor ? "boss" : p.mini ? "tense" : "calm", `${tag} ending music mood`);
    ok(!!ending.stairs, `${tag} ending room has stairs`);
    ok(ending.subtitle.length > 0, `${tag} ending room has a subtitle`);
    const entry = p.roomById[p.entryId];
    ok(!!entry.spawnPoint && !solid(entry, entry.spawnPoint.x, entry.spawnPoint.y), `${tag} entry spawn is walkable`);
    eq(entry.spawns.length, 0, `${tag} entry is a safe landing`);
    for (const r of p.rooms) {
      ok(KINDS.has(r.kind), `${tag} ${r.id} has a known kind (${r.kind})`);
      ok(r.name.length > 0 && r.subtitle.length > 0, `${tag} ${r.id} is named and described`);
      ok(r.ambient >= 0.78 && r.ambient <= 0.93, `${tag} ${r.id} ambient in range`);
      ok(r.doors.length >= 1, `${tag} ${r.id} has a door`);
      eq(r.doors.length, r.doors.filter((d) => p.roomById[d.to]).length, `${tag} ${r.id} doors resolve`);
      eq(new Set(r.doors.map((d) => d.id)).size, r.doors.length, `${tag} ${r.id} door ids unique`);
      for (let y = 0; y < r.h; y++) {
        for (let x = 0; x < r.w; x++) {
          const ch = r.grid[y][x];
          if (x === 0 || y === 0 || x === r.w - 1 || y === r.h - 1) {
            ok(ch === "#" || ch === "D", `${tag} ${r.id} boundary ${x},${y} is wall/door`);
          } else {
            ok(ch !== "#", `${tag} ${r.id} interior ${x},${y} open`);
          }
        }
      }
      for (const d of r.doors) {
        const target = p.roomById[d.to];
        if (!target) continue;
        const [dx, dy] = DIR[d.wall];
        eq(target.pos[0], r.pos[0] + dx, `${tag} ${r.id}->${target.id} door points ${d.wall}`);
        eq(target.pos[1], r.pos[1] + dy, `${tag} ${r.id}->${target.id} door points ${d.wall}`);
        const back = target.doors.find((b) => b.to === r.id);
        ok(!!back, `${tag} ${r.id}->${target.id} is reciprocated`);
        if (back) eq(back.wall, OPP[d.wall], `${tag} ${r.id}/${target.id} walls oppose`);
        ok(r.grid[d.y][d.x] === "D", `${tag} ${r.id} door glyph marked`);
        const [ix, iy] = d.wall === "N" ? [0, 1] : d.wall === "S" ? [0, -1] : d.wall === "W" ? [1, 0] : [-1, 0];
        ok(!solid(r, d.x + ix, d.y + iy), `${tag} ${r.id} door inward tile walkable`);
        if (d.secret) ok(target.secret, `${tag} ${r.id} secret wall leads to a secret room`);
        if (d.secret) ok(back && !back.secret, `${tag} ${r.id} secret wall is one-sided`);
      }
      for (const t of r.torches) {
        ok(t.y === 0 && t.x >= 1 && t.x < r.w - 1, `${tag} ${r.id} torch sits on the north wall`);
        ok(!isDoor(r, t.x, t.y), `${tag} ${r.id} torch clears doors`);
      }
      ok(r.torches.length >= 2, `${tag} ${r.id} is lit`);
      for (const pr of r.props) {
        ok(["barrel", "crate", "pillar", "bones", "brazier", "banner"].includes(pr.t), `${tag} ${r.id} known prop`);
        ok(inside(r, pr.x, pr.y) && r.grid[pr.y][pr.x] !== "#" && !isDoor(r, pr.x, pr.y), `${tag} ${r.id} prop placement`);
      }
      eq(r.solidKeys.size, new Set(r.props.filter((q) => ["barrel", "crate", "pillar", "brazier"].includes(q.t)).map((q) => `${q.x},${q.y}`)).size + r.chests.length,
        `${tag} ${r.id} solid keys are props and chests`);
      for (const l of r.levers) {
        ok(inside(r, l.x, l.y) && !solid(r, l.x, l.y), `${tag} ${r.id} lever on open floor`);
        ok(!r.chests.some((c) => c.x === l.x && c.y === l.y), `${tag} ${r.id} lever clears chests`);
      }
      eq(r.levers.length, r.levers.length ? 3 : 0, `${tag} ${r.id} levers come in threes`);
      for (const c of r.chests) {
        ok(inside(r, c.x, c.y) && r.grid[c.y][c.x] !== "#" && !isDoor(r, c.x, c.y), `${tag} ${r.id} chest placement`);
        ok(["heal", "souls", "relic", "gear"].includes(c.type), `${tag} ${r.id} chest type known`);
        ok(c.souls >= 40, `${tag} ${r.id} chest souls scale`);
      }
      ok(r.chests.length <= 2, `${tag} ${r.id} does not overfill chests`);
      for (const h of r.hazards) {
        const hd = HAZARD_DEFS[h.type];
        ok(!!hd, `${tag} ${r.id} hazard type known`);
        eq(h.type, biome.hazard, `${tag} ${r.id} hazard matches its biome`);
        ok(h.x >= 1 && h.y >= 1 && h.x + h.w <= r.w - 1 && h.y + h.h <= r.h - 1, `${tag} ${r.id} hazard fits inside`);
        for (let oy = 0; oy < h.h; oy++) for (let ox = 0; ox < h.w; ox++) {
          ok(r.grid[h.y + oy][h.x + ox] !== "#" && !isDoor(r, h.x + ox, h.y + oy), `${tag} ${r.id} hazard on open floor`);
          ok(!r.chests.some((c) => c.x === h.x + ox && c.y === h.y + oy), `${tag} ${r.id} hazard clears chests`);
          ok(!r.levers.some((l) => l.x === h.x + ox && l.y === h.y + oy), `${tag} ${r.id} hazard clears levers`);
          ok(!r.spawns.some((sp) => sp.x === h.x + ox && sp.y === h.y + oy), `${tag} ${r.id} hazard clears spawns`);
        }
        if (r.stairs) {
          const overlap = h.x <= r.stairs.x && r.stairs.x < h.x + h.w && h.y <= r.stairs.y && r.stairs.y < h.y + h.h;
          ok(!overlap, `${tag} ${r.id} hazard clears stairs`);
        }
      }
      for (const sp of r.spawns) {
        ok(["skeleton", "wretch", "warden"].includes(sp.type), `${tag} ${r.id} known enemy ${sp.type}`);
        ok(inside(r, sp.x, sp.y) && r.grid[sp.y][sp.x] !== "#" && !isDoor(r, sp.x, sp.y), `${tag} ${r.id} spawn placement`);
        ok(!solid(r, sp.x, sp.y), `${tag} ${r.id} spawn not in furniture`);
        ok(!r.chests.some((c) => c.x === sp.x && c.y === sp.y), `${tag} ${r.id} spawn clears chests`);
        if (sp.type === "warden") {
          ok(sp.boss ? sp.hpMul > 1 : sp.mini ? sp.hpMul > 0.5 : false,
            `${tag} ${r.id} warden is a scaled boss or mini`);
        }
        ok((sp.hpMul || 1) > 0 && (sp.dmgMul || 1) > 0 && (sp.soulsMul || 1) > 0, `${tag} ${r.id} spawn scaling present`);
        for (const other of r.spawns) {
          if (other === sp) continue;
          ok(Math.hypot(other.x - sp.x, other.y - sp.y) >= 1.4, `${tag} ${r.id} spawns not stacked`);
        }
      }
      for (const s of r.spawns) for (const d of r.doors) {
        ok(Math.hypot(d.x - s.x, d.y - s.y) >= 1.5, `${tag} ${r.id} spawn keeps clear of doors`);
      }
      // Flood the interior from a door inward tile; every open floor cell must connect.
      const open = new Set();
      for (let y = 1; y < r.h - 1; y++) for (let x = 1; x < r.w - 1; x++) if (!solid(r, x, y)) open.add(`${x},${y}`);
      let start = null;
      for (const d of r.doors) {
        const [ix, iy] = d.wall === "N" ? [0, 1] : d.wall === "S" ? [0, -1] : d.wall === "W" ? [1, 0] : [-1, 0];
        const k = `${d.x + ix},${d.y + iy}`;
        if (open.has(k)) { start = { x: d.x + ix, y: d.y + iy }; break; }
      }
      if (!start) start = [...open].map((k) => k.split(",").map(Number)).map(([x, y]) => ({ x, y }))[0] || null;
      const reached = new Set();
      if (start) {
        const q = [start];
        reached.add(`${start.x},${start.y}`);
        while (q.length) {
          const { x, y } = q.shift();
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
            if (!open.has(k) || reached.has(k)) continue;
            reached.add(k);
            q.push({ x: nx, y: ny });
          }
        }
      }
      eq(reached.size, open.size, `${tag} ${r.id} floor fully connected`);
      if (r.stairs) ok(reached.has(`${r.stairs.x},${r.stairs.y}`), `${tag} ${r.id} stairs reachable`);
      for (const c of r.chests) {
        ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reached.has(`${c.x + dx},${c.y + dy}`)), `${tag} ${r.id} chest reachable`);
      }
    }

    // Graph connectivity.
    const seen = new Set([p.entryId]);
    const queue = [p.entryId];
    while (queue.length) {
      const id = queue.shift();
      for (const d of p.roomById[id].doors) if (!seen.has(d.to)) { seen.add(d.to); queue.push(d.to); }
    }
    eq(seen.size, p.rooms.length, `${tag} all rooms connect to the entry`);

    // Boss/mini/elite cadence.
    totalBosses += p.stats.bosses; totalMinis += p.stats.minis; totalElites += p.stats.elites;
    eq(p.stats.bosses, p.bossFloor ? 1 : 0, `${tag} boss count`);
    eq(p.stats.minis, p.mini ? 1 : 0, `${tag} miniboss count`);
    eq(p.stats.elites, 1, `${tag} one elite per floor`);
    if (p.stats.bosses) {
      const boss = p.rooms.flatMap((r) => r.spawns).find((s) => s.boss);
      ok(!!boss && boss.name === p.biome.boss.name, `${tag} boss carries its biome name`);
      ok(boss.hpMul >= 1.5 && boss.scale >= 1, `${tag} boss is scaled up`);
      ok(boss.soulsMul >= 8, `${tag} boss pays souls`);
      ok(p.rooms.some((r) => r.kind === "arena" && r.spawns.some((s) => s.boss)), `${tag} boss stands in the arena`);
      eq(p.rooms.find((r) => r.kind === "arena").id, p.exitId, `${tag} arena is the floor exit`);
    }
    if (p.stats.minis) {
      const mini = p.rooms.flatMap((r) => r.spawns).find((s) => s.mini);
      ok(!!mini && mini.name === p.biome.miniboss, `${tag} miniboss carries its name`);
      eq(p.rooms.find((r) => r.spawns.some((s) => s.mini)).id, p.exitId, `${tag} miniboss guards the stairs`);
      ok(mini.scale < (p.rooms.flatMap((r) => r.spawns).find((s) => s.boss)?.scale || 2), `${tag} miniboss smaller than a boss`);
    }
    const elite = p.rooms.flatMap((r) => r.spawns).find((s) => s.elite);
    ok(!!elite && !!elite.affix && !!elite.name, `${tag} elite is named and affixed`);
    if (elite) {
      ok(AFFIXES.some((a) => a.id === elite.affix), `${tag} elite affix known`);
      ok(elite.hpMul > p.scaling.hp, `${tag} elite is tougher than the floor`);
      ok(elite.scale > 1, `${tag} elite is visually larger`);
    }

    // Hazards and chests.
    ok(p.stats.hazards >= 4, `${tag} at least four hazard clusters (${p.stats.hazards})`);
    totalHazards += p.stats.hazards;
    totalChests += p.stats.chests;
    ok(p.stats.chests >= 3, `${tag} at least three chests (${p.stats.chests})`);
    ok(p.rooms.reduce((n, r) => n + r.hazards.length, 0) === p.stats.hazards, `${tag} hazard stat matches rooms`);
    ok(p.rooms.reduce((n, r) => n + r.chests.length, 0) === p.stats.chests, `${tag} chest stat matches rooms`);
    ok(p.rooms.every((r) => (r.kind === "entry" || r.kind === "secret" || r.kind === "vault") || r.hazards.length >= 1), `${tag} every combat room has a hazard`);
    for (const r of p.rooms) if (r.kind === "entry" || r.kind === "secret" || r.kind === "vault") eq(r.hazards.length, 0, `${tag} ${r.id} is hazard-free`);
    const relicChests = p.rooms.flatMap((r) => r.chests).filter((c) => c.type === "relic").length;
    if (floor % 3 === 1) ok(relicChests === 1, `${tag} offers one relic (${relicChests})`);
    else eq(relicChests, 0, `${tag} offers no stray relic`);
    if (relicChests) relicFloors++;
    const healChests = p.rooms.flatMap((r) => r.chests).filter((c) => c.type === "heal").length;
    ok(healChests >= 1, `${tag} has a healing chest`);

    // Secret rooms and puzzle vaults.
    const secrets = p.rooms.filter((r) => r.secret);
    for (const r of secrets) {
      eq(r.spawns.length, 0, `${tag} ${r.id} secret is quiet`);
      eq(r.hazards.length, 0, `${tag} ${r.id} secret is safe`);
      ok(r.chests.length >= 1, `${tag} ${r.id} secret holds loot`);
    }
    totalSecrets += secrets.length;
    const vaults = p.rooms.filter((r) => r.kind === "vault");
    if (floor % 4 === 0 && !isBossFloor(floor) && !isMinibossFloor(floor)) {
      eq(vaults.length, 1, `${tag} has its lever vault`);
      const vault = vaults[0];
      ok(vault.chests.length >= 2, `${tag} vault holds two chests`);
      if (p.puzzleParentId) {
        const parent = p.roomById[p.puzzleParentId];
        ok(!!parent, `${tag} puzzle parent resolves`);
        eq(parent.levers.length, 3, `${tag} puzzle parent has three levers`);
        const out = parent.doors.find((d) => d.to === vault.id);
        ok(!!out && out.puzzle === true, `${tag} parent door carries the puzzle latch`);
        const back = vault.doors.find((d) => d.to === parent.id);
        ok(!!back && !back.puzzle, `${tag} vault back door stays plain`);
        const otherPuzzle = p.rooms.flatMap((r) => r.doors).filter((d) => d.puzzle);
        eq(otherPuzzle.length, 1, `${tag} only one puzzle door`);
        totalPuzzles++;
        totalLevers += parent.levers.length;
      } else {
        ok(vault.doors.every((d) => !d.puzzle), `${tag} withdrawn puzzle leaves plain doors`);
      }
    } else {
      eq(vaults.length, 0, `${tag} vault only appears on its cadence`);
    }

    // Determinism and seed variety.
    if (floor <= 12 || floor === 100) {
      const again = generateFloor(seed, floor);
      eq(JSON.stringify(again.stats), JSON.stringify(p.stats), `${tag} stats deterministic`);
      eq(JSON.stringify(again.rooms.map((r) => [r.id, r.kind, r.doors, r.spawns, r.chests, r.hazards, r.levers, r.stairs])),
        JSON.stringify(p.rooms.map((r) => [r.id, r.kind, r.doors, r.spawns, r.chests, r.hazards, r.levers, r.stairs])), `${tag} layout deterministic`);
    }

    totalRooms += p.rooms.length;
    totalEnemies += p.stats.enemies;
  }

  for (let floor = 1; floor <= 20; floor++) {
    const a = generateFloor(seed, floor);
    const b = generateFloor(seed === "ash" ? "vow" : "ash", floor);
    ok(JSON.stringify(a.rooms.map((r) => [r.w, r.h, r.pos, r.doors.map((d) => [d.x, d.y]), r.spawns.map((s) => [s.x, s.y])])) !==
      JSON.stringify(b.rooms.map((r) => [r.w, r.h, r.pos, r.doors.map((d) => [d.x, d.y]), r.spawns.map((s) => [s.x, s.y])])),
      `${seed}/${floor} responds to its seed`);
  }
}

// Density across the whole descent.
ok(totalBosses === 10 * SEEDS.length, `ten bosses per seed (${totalBosses})`);
ok(totalMinis === 10 * SEEDS.length, `ten minibosses per seed (${totalMinis})`);
eq(totalElites, 100 * SEEDS.length, "one elite every floor");
ok(totalSecrets >= 25 * SEEDS.length, `secret rooms are common (${totalSecrets})`);
ok(totalPuzzles >= 15 * SEEDS.length, `lever vaults are common (${totalPuzzles})`);
ok(totalHazards / (100 * SEEDS.length) >= 5, `hazard density >= 5 per floor (${(totalHazards / (100 * SEEDS.length)).toFixed(1)})`);
ok(totalEnemies / (100 * SEEDS.length) >= 11, `enemy density >= 11 per floor (${(totalEnemies / (100 * SEEDS.length)).toFixed(1)})`);
ok(totalChests / (100 * SEEDS.length) >= 4, `chest density >= 4 per floor (${(totalChests / (100 * SEEDS.length)).toFixed(1)})`);
ok(totalLevers === totalPuzzles * 3, "every active puzzle has three levers");
ok(relicFloors === 34 * SEEDS.length, `every third floor offers a relic (${relicFloors / SEEDS.length}/100)`);

console.log("== ASHEN VOW — EXPEDITION GATES ==");
console.log(`${SEEDS.length} seeds x ${EXPEDITION_FLOORS} floors · ${checks} checks`);
console.log(`avg per floor: rooms ${(totalRooms / (100 * SEEDS.length)).toFixed(1)} · enemies ${(totalEnemies / (100 * SEEDS.length)).toFixed(1)} · ` +
  `hazards ${(totalHazards / (100 * SEEDS.length)).toFixed(1)} · chests ${(totalChests / (100 * SEEDS.length)).toFixed(1)}`);
console.log(`totals: elites ${totalElites} · secrets ${totalSecrets} · puzzles ${totalPuzzles} · bosses ${totalBosses} · minis ${totalMinis}`);
if (failures.length) {
  console.error(`\nFAILED ${failures.length} gate(s):`);
  for (const f of failures.slice(0, 60)) console.error(" - " + f);
  if (failures.length > 60) console.error(` ... and ${failures.length - 60} more`);
  process.exitCode = 1;
} else {
  console.log(`\nPASS — ${checks} expedition gates green.`);
}
