import { mkdir } from "node:fs/promises";
import { launch } from "./cdp.mjs";

const OUT = "art/review";
await mkdir(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
const K = {
  enter: ["Enter", "Enter", 13], e: ["KeyE", "e", 69],
  esc: ["Escape", "Escape", 27], r: ["KeyR", "r", 82],
};
let failures = 0;
function check(cond, msg) {
  if (cond) console.log("ok:", msg);
  else { failures++; console.log("FAIL:", msg); }
}
async function press(...k) { await b.key(k[0], k[1], 55, k[2]); }

async function enter(id) {
  await b.eval((roomId) => {
    const A = window.__ASHEN, g = A.game;
    A.enterRoom(roomId, g.roomId);
    g.player.invuln = 900;
    g.player.hp = g.player.maxHp;
    g.player.state = "idle";
  }, id);
  await sleep(380);
}
async function killAll() {
  await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    for (const e of g.enemies) if (e.state !== "dying" && e.state !== "dead") A.hitEnemy(e, 9999, 0, false);
  });
  await b.waitFor(() => {
    const g = window.__ASHEN.game;
    return g.enemies.every((e) => e.state === "dead");
  }, 8000, "all enemies dead");
  await sleep(250);
}
async function descendTo(floor) {
  await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    const s = g.room.stairs;
    g.player.x = (s.x + 0.5) * 32;
    g.player.y = (s.y + 0.5) * 32;
    g.player.state = "idle";
    g.player.invuln = 900;
    g.doorCd = 0;
  });
  await sleep(160);
  const it = await b.eval(() => {
    const i = window.__ASHEN.findInteractable();
    return i ? { kind: i.kind, label: i.label } : null;
  });
  check(!!it && it.kind === "stairs", `floor ${floor - 1} stair is interactive (${it && it.label})`);
  await press(...K.e);
  try {
    await b.waitFor(`window.__ASHEN.game.run.floor === ${floor}`, 6000, `floor ${floor} loaded`);
  } catch (err) {
    const state = await b.eval(() => {
      const g = window.__ASHEN.game;
      return {
        room: g.roomId, it: window.__ASHEN.findInteractable()?.kind,
        transition: g.transition && { t: g.transition.t, descend: g.transition.descend },
        floor: g.run.floor, mode: g.mode, cleared: g.roomState.cleared,
        hp: g.player.hp, state: g.player.state, toast: document.getElementById("toasttitle").textContent,
      };
    });
    console.log("descend stalled:", state);
    throw err;
  }
  await b.waitFor(() => !window.__ASHEN.game.transition && window.__ASHEN.game.mode === "play", 5000, "descend settles");
  await sleep(350);
}
async function exitRoomId() {
  return b.eval(() => {
    const plan = window.__ASHEN.game.run.floorPlan;
    const exit = plan.rooms.find((r) => r.kind === "exit" || r.kind === "arena");
    return exit.id;
  });
}
async function clearExit() {
  await enter(await exitRoomId());
  await killAll();
}
async function clearExitAndDescend(next) {
  await clearExit();
  await descendTo(next);
}

try {
  await b.send("Page.navigate", { url: `${process.env.ASHEN_BASE || "http://127.0.0.1:8124"}/` });
  await b.waitFor(() => window.__ASHEN && window.__ASHEN.game.mode === "title" && !!window.__ASHEN.images.knight, 20000);
  await sleep(900);

  // --- Title / meta -------------------------------------------------------
  const title = await b.eval(() => {
    const stage = document.getElementById("stage").getBoundingClientRect();
    const inner = document.querySelector(".title-inner").getBoundingClientRect();
    return {
      floors: window.__ASHEN.EXPEDITION_FLOORS,
      biomes: window.__ASHEN.BIOMES.length,
      ranks: document.querySelectorAll("#vowranks .vowrank").length,
      bank: document.getElementById("vowbank").textContent,
      best: document.getElementById("vowbest").textContent,
      keep: !!document.getElementById("startKeep"),
      top: inner.top - stage.top,
      bottom: stage.bottom - inner.bottom,
      height: inner.height,
      stageH: stage.height,
    };
  });
  console.log("title:", title);
  check(title.floors === 100 && title.biomes === 10, "100 floors and 10 biomes registered");
  check(title.ranks === 3 && title.keep, "title offers three permanent ranks and the keep");
  check(title.top >= -1 && title.bottom >= -1, `title fits the stage (${title.height.toFixed(0)}px in ${title.stageH.toFixed(0)}px)`);

  await b.eval(() => { window.__ASHEN.metaCache.souls = 1000; window.__ASHEN.renderMeta(); });
  await sleep(150);
  await b.eval(() => document.querySelector('[data-rank="vigor"]').click());
  await sleep(200);
  const bought = await b.eval(() => ({
    souls: window.__ASHEN.metaCache.souls,
    vigor: window.__ASHEN.metaCache.ranks.vigor,
    bank: document.getElementById("vowbank").textContent,
    stored: JSON.parse(localStorage.getItem("ashen-vow-meta-v1") || "{}").ranks,
  }));
  console.log("bought:", bought);
  check(bought.vigor === 1 && bought.souls === 930, "Vigor rank is bought and souls are spent");
  check(bought.stored && bought.stored.vigor === 1, "rank is persisted to the meta save");
  await b.screenshot(`${OUT}/d00-title.png`);

  // --- Start the descent ---------------------------------------------------
  await b.eval(() => document.getElementById("start").click());
  await b.waitFor(() => window.__ASHEN.game.mode === "play" && window.__ASHEN.game.run && window.__ASHEN.game.run.floor === 1, 6000, "descent start");
  await sleep(1700);
  const start = await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    const fb = document.getElementById("floorbar");
    const s = document.getElementById("stage").getBoundingClientRect();
    const fr = fb.getBoundingClientRect();
    const mr = document.getElementById("minimap").getBoundingClientRect();
    const c = document.getElementById("minimap");
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let painted = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]) painted++;
    return {
      mode: g.run.mode, floor: g.run.floor, room: g.roomId, entry: g.run.floorPlan.entryId,
      biome: g.run.biome.id, biomeLabel: g.run.floorPlan.biome.name,
      floorText: document.getElementById("floornum").textContent,
      biomeText: document.getElementById("floorbiome").textContent,
      fill: document.getElementById("floorfill").style.width,
      barHidden: fb.classList.contains("hide"),
      barTop: fr.top - s.top, barBottom: fr.bottom - s.top, stageH: s.height,
      mapTop: mr.top - s.top, mapBottom: mr.bottom - s.top, mapLeft: mr.left - s.left,
      sigilsHidden: document.getElementById("sigils").classList.contains("hide"),
      boss: document.getElementById("bossbar").classList.contains("show"),
      hearts: document.querySelectorAll("#hearts .heart.full").length,
      maxHp: g.player.maxHp, hp: g.player.hp,
      minis: g.run.floorPlan.mini, bossFloor: g.run.floorPlan.bossFloor,
      painted,
      eyebrow: document.getElementById("roomeyebrow").textContent,
    };
  });
  console.log("start:", start);
  check(start.mode === "descent" && start.floor === 1 && start.room === start.entry, "run starts on floor 1 in the entry room");
  check(start.floorText === "FLOOR 01" && start.biomeText === "OSSUARY DEPTHS", "floor HUD names floor and biome");
  check(!start.barHidden && Math.abs(parseFloat(start.fill) - 1) < 0.05 && start.barBottom <= start.stageH, "floor bar is visible with descent progress");
  check(start.mapTop >= 0 && start.mapBottom <= start.barTop && start.mapLeft >= 0, "minimap stacks above the floor bar inside the HUD");
  check(start.sigilsHidden && !start.boss, "keep sigils are hidden and no boss bar on floor 1");
  check(start.maxHp === 12 && start.hp === 12 && start.hearts === 6, "Vigor rank grants a sixth heart");
  check(start.painted > 200, "minimap paints the generated floor");
  await b.screenshot(`${OUT}/d01-descent-start.png`);

  // --- Elite room ----------------------------------------------------------
  const eliteId = await b.eval(() => {
    const plan = window.__ASHEN.game.run.floorPlan;
    const room = plan.rooms.find((r) => r.kind === "elite");
    return room ? room.id : null;
  });
  check(!!eliteId, "floor 1 has an elite branch");
  if (eliteId) {
    await enter(eliteId);
    const elite = await b.eval(() => {
      const g = window.__ASHEN.game, A = window.__ASHEN;
      const e = g.enemies.find((e) => e.elite);
      if (e) { g.player.x = e.x - 52; g.player.y = e.y + 26; g.player.invuln = 900; }
      return e ? { affix: e.affix, scale: e.scale, hp: e.maxHp, name: e.name, room: g.room.kind, roomName: g.room.name } : null;
    });
    console.log("elite:", elite);
    check(!!elite && elite.room === "elite" && elite.scale > 1.05 && !!elite.affix, "elite spawns with an affix and larger scale");
    await sleep(450);
    await b.screenshot(`${OUT}/d02-elite.png`);
    await killAll();
  }

  // --- Hazard room ---------------------------------------------------------
  const hazardId = await b.eval(() => {
    const g = window.__ASHEN.game;
    const rooms = g.run.floorPlan.rooms.filter((r) =>
      (r.kind === "path" || r.kind === "elite") && r.hazards.some((h) => window.__ASHEN.HAZARD_DEFS[h.type].dmg > 0));
    rooms.sort((a, b) => (a.kind === "path" ? 0 : 1) - (b.kind === "path" ? 0 : 1));
    return rooms.length ? rooms[0].id : null;
  });
  check(!!hazardId, "floor 1 has a damaging hazard cluster");
  if (hazardId) {
    await enter(hazardId);
    await killAll();
    const hz = await b.eval(() => {
      const g = window.__ASHEN.game;
      const h = g.hazards.find((h) => window.__ASHEN.HAZARD_DEFS[h.type].dmg > 0);
      const beside = h.x + h.w + 0.8 < g.room.w - 1 ? h.x + h.w + 0.8 : h.x - 0.8;
      g.player.x = beside * 32;
      g.player.y = (h.y + h.h / 2) * 32;
      g.player.invuln = 900;
      return { type: h.type, x: h.x, y: h.y, w: h.w, h: h.h, label: h.label };
    });
    console.log("hazard:", hz);
    check(!!hz, "hazard cluster is present in the room");
    if (hz) {
      await b.waitFor(() => {
        const A = window.__ASHEN, g = A.game;
        const h = g.hazards.find((h) => A.HAZARD_DEFS[h.type].dmg > 0);
        const ph = A.hazardPhase(h, g.time);
        return ph.active && ph.t < 0.45;
      }, 7000, "hazard active window");
      await sleep(120);
      await b.screenshot(`${OUT}/d03-hazard.png`);
      await b.eval(() => {
        const g = window.__ASHEN.game;
        const h = g.hazards.find((h) => window.__ASHEN.HAZARD_DEFS[h.type].dmg > 0);
        g.player.invuln = 0;
        g.player.hp = g.player.maxHp;
        g.player.state = "idle";
        g.player.x = (h.x + h.w / 2) * 32;
        g.player.y = (h.y + h.h / 2) * 32;
      });
      await sleep(260);
      const hurt = await b.eval(() => ({ hp: window.__ASHEN.game.player.hp, maxHp: window.__ASHEN.game.player.maxHp }));
      console.log("hazard hit:", hurt);
      check(hurt.hp < hurt.maxHp, "active hazard damages the knight");
      await b.eval(() => { const g = window.__ASHEN.game; g.player.hp = g.player.maxHp; g.player.invuln = 900; });
    }
  }

  // --- Floor 2 and 3 -------------------------------------------------------
  await clearExitAndDescend(2);
  const f2 = await b.eval(() => ({
    floor: window.__ASHEN.game.run.floor,
    floorText: document.getElementById("floornum").textContent,
    fill: document.getElementById("floorfill").style.width,
    biome: window.__ASHEN.game.run.biome.id,
    rooms: window.__ASHEN.game.run.rooms.length,
  }));
  console.log("floor 2:", f2);
  check(f2.floor === 2 && f2.floorText === "FLOOR 02" && f2.biome === "ossuary", "descent advances to floor 2");
  await b.screenshot(`${OUT}/d04-floor2.png`);
  await clearExitAndDescend(3);
  await clearExitAndDescend(4);

  // --- Floor 4: lever puzzle and sealed vault ------------------------------
  const puzzle = await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    const plan = g.run.floorPlan;
    const parent = plan.puzzleParentId ? plan.roomById[plan.puzzleParentId] : null;
    return {
      floor: g.run.floor, parentId: plan.puzzleParentId,
      levers: parent ? parent.levers.length : 0,
      vault: plan.rooms.find((r) => r.kind === "vault")?.id || null,
    };
  });
  console.log("puzzle:", puzzle);
  check(puzzle.floor === 4 && !!puzzle.parentId && puzzle.levers === 3 && !!puzzle.vault, "floor 4 seeds a three-lever vault");
  if (puzzle.parentId) {
    await enter(puzzle.parentId);
    await killAll();
    const before = await b.eval(() => {
      const A = window.__ASHEN, g = A.game;
      const door = g.room.doors.find((d) => d.puzzle);
      const inward = { N: { x: 0, y: 1 }, S: { x: 0, y: -1 }, W: { x: 1, y: 0 }, E: { x: -1, y: 0 } }[door.wall];
      g.player.x = (door.x + 0.5) * 32 + inward.x * 22;
      g.player.y = (door.y + 0.5) * 32 + inward.y * 22;
      const it = A.findInteractable();
      return { doorTo: door.to, label: it && it.label, solved: g.roomState.puzzleSolved };
    });
    console.log("sealed vault:", before);
    check(!before.solved && /vault/i.test(before.label || ""), "vault door reads sealed before the levers");
    await press(...K.e);
    await sleep(250);
    const sealedToast = await b.eval(() => ({
      title: document.getElementById("toasttitle").textContent,
      desc: document.getElementById("toastdesc").textContent,
    }));
    console.log("sealed toast:", sealedToast);
    check(sealedToast.title === "Sealed" && /lever/i.test(sealedToast.desc), "sealed vault explains the lever puzzle");

    const leverCount = await b.eval(() => window.__ASHEN.game.room.levers.length);
    for (let i = 0; i < leverCount; i++) {
      await b.eval((idx) => {
        const g = window.__ASHEN.game;
        const l = g.room.levers[idx];
        g.player.x = (l.x + 0.5) * 32;
        g.player.y = (l.y + 0.5) * 32 + 20;
        g.player.invuln = 900;
      }, i);
      await sleep(180);
      const kind = await b.eval(() => {
        const it = window.__ASHEN.findInteractable();
        return it && it.kind;
      });
      check(kind === "lever", `lever ${i + 1} is interactive`);
      await b.screenshot(`${OUT}/d05-lever-${i + 1}.png`);
      await press(...K.e);
      await sleep(300);
    }
    const solved = await b.eval(() => ({
      levers: Object.values(window.__ASHEN.game.roomState.levers).filter(Boolean).length,
      solved: window.__ASHEN.game.roomState.puzzleSolved,
      toast: document.getElementById("toasttitle").textContent,
    }));
    console.log("levers pulled:", solved);
    check(solved.levers === 3 && solved.solved, "all three levers unseal the vault");
    check(/Unseals/i.test(solved.toast), "vault unseal announces itself");

    await b.eval(() => {
      const g = window.__ASHEN.game;
      const door = g.room.doors.find((d) => d.puzzle);
      g.player.x = (door.x + 0.5) * 32;
      g.player.y = (door.y + 0.5) * 32;
      g.player.invuln = 900;
      g.doorCd = 0;
    });
    await b.waitFor(`window.__ASHEN.game.roomId === ${JSON.stringify(puzzle.vault)} || !!window.__ASHEN.game.transition`, 4000, "vault door opens");
    await b.waitFor(() => !window.__ASHEN.game.transition && window.__ASHEN.game.mode === "play", 5000, "vault transition settles");
    await sleep(400);
    const vault = await b.eval(() => {
      const g = window.__ASHEN.game;
      return { room: g.roomId, kind: g.room.kind, chests: g.room.chests.length, enemies: g.enemies.length };
    });
    console.log("vault:", vault);
    check(vault.room === puzzle.vault && vault.kind === "vault" && vault.chests === 2, "solved vault contains its two chests");
    await b.screenshot(`${OUT}/d06-vault.png`);

    const relicChest = await b.eval(() => {
      const g = window.__ASHEN.game;
      for (const c of g.room.chests) {
        const cell = g.roomState.chests[`${c.x},${c.y}`];
        if (cell && cell.content && cell.content.kind === "relic") {
          g.player.x = (c.x + 0.5) * 32;
          g.player.y = (c.y + 1.7) * 32;
          g.player.invuln = 900;
          return { x: c.x, y: c.y, kind: cell.content.kind };
        }
      }
      return null;
    });
    check(!!relicChest, "vault offers a relic chest");
    if (relicChest) {
      await sleep(200);
      const prompt = await b.eval(() => {
        const it = window.__ASHEN.findInteractable();
        return it ? it.kind : null;
      });
      check(prompt === "chest", "vault relic chest is interactive");
      await press(...K.e);
      await sleep(450);
      const relic = await b.eval(() => ({
        count: window.__ASHEN.game.run.relics.size,
        chips: document.querySelectorAll("#relics .relic").length,
        toast: document.getElementById("toasttitle").textContent,
      }));
      console.log("relic:", relic);
      check(relic.count === 1 && relic.chips === 1 && relic.toast.length > 0, "relic is claimed with a HUD chip");
      await b.screenshot(`${OUT}/d07-relic.png`);
    }
  }

  // --- Floor 5: miniboss ---------------------------------------------------
  await clearExitAndDescend(5);
  const f5 = await b.eval(() => ({
    floor: window.__ASHEN.game.run.floor,
    mini: window.__ASHEN.game.run.floorPlan.mini,
    exit: window.__ASHEN.game.run.floorPlan.rooms.find((r) => r.kind === "exit")?.id || null,
  }));
  check(f5.floor === 5 && f5.mini, "floor 5 is scheduled as a miniboss floor");
  await enter(await exitRoomId());
  await b.waitFor(() => !!window.__ASHEN.game.boss, 4000, "miniboss present");
  await sleep(500);
  const mini = await b.eval(() => {
    const g = window.__ASHEN.game;
    const e = g.boss;
    if (e) { g.player.x = e.x - 54; g.player.y = e.y + 30; g.player.invuln = 900; }
    return {
      floor: g.run.floor, mini: !!e.mini, name: e.name, scale: e.scale,
      hp: e.maxHp, bar: document.getElementById("bossbar").classList.contains("show"),
      label: document.getElementById("bossname").textContent,
      barClass: document.getElementById("floorbar").className,
    };
  });
  console.log("miniboss:", mini);
  check(mini.floor === 5 && mini.mini && mini.bar, "floor 5 miniboss appears with the boss bar");
  check(mini.scale < 1 && /SENTINEL/i.test(mini.label), "miniboss is smaller than a boss and labelled");
  check(/miniboss/.test(mini.barClass), "floor bar marks a miniboss floor");
  await sleep(350);
  await b.screenshot(`${OUT}/d08-miniboss.png`);
  await killAll();
  const miniDone = await b.eval(() => ({
    dead: window.__ASHEN.game.roomState.bossDead,
    cleared: window.__ASHEN.game.roomState.cleared,
    minis: window.__ASHEN.game.stats.minis || 0,
    bosses: window.__ASHEN.game.run.bosses,
    bar: document.getElementById("bossbar").classList.contains("show"),
  }));
  console.log("miniboss slain:", miniDone);
  check(miniDone.dead && miniDone.cleared && miniDone.minis === 1 && miniDone.bosses === 0, "miniboss death clears the room and is tracked separately");
  check(!miniDone.bar, "boss bar hides after the miniboss falls");
  await descendTo(6);

  // --- Floors 6 to 9 -------------------------------------------------------
  await clearExitAndDescend(7);
  await clearExitAndDescend(8);
  await clearExitAndDescend(9);
  await clearExitAndDescend(10);
  const f10 = await b.eval(() => {
    const g = window.__ASHEN.game;
    return {
      floor: g.run.floor, bossFloor: g.run.floorPlan.bossFloor,
      exitKind: g.run.floorPlan.rooms.find((r) => r.kind === "arena")?.kind,
      floorText: document.getElementById("floornum").textContent,
      barClass: document.getElementById("floorbar").className,
    };
  });
  console.log("floor 10:", f10);
  check(f10.floor === 10 && f10.exitKind === "arena", "floor 10 ends in a boss arena");
  check(/boss/.test(f10.barClass), "floor bar marks the boss floor");

  // --- Boss ----------------------------------------------------------------
  await enter(await exitRoomId());
  await b.waitFor(() => !!window.__ASHEN.game.boss && window.__ASHEN.game.boss.boss, 4000, "boss spawn");
  await b.waitFor(() => window.__ASHEN.game.boss.introDone, 5000, "boss intro done");
  await sleep(300);
  const boss = await b.eval(() => {
    const g = window.__ASHEN.game;
    const e = g.boss;
    g.player.x = e.x - 74;
    g.player.y = e.y + 44;
    g.player.invuln = 900;
    return {
      name: e.name, title: e.title, scale: e.scale, hp: e.maxHp,
      bar: document.getElementById("bossbar").classList.contains("show"),
      label: document.getElementById("bossname").textContent,
      arena: g.room.kind, music: g.room.music,
    };
  });
  console.log("boss:", boss);
  check(boss.bar && boss.label === boss.name.toUpperCase(), "boss bar carries the biome boss name");
  check(boss.scale > 1 && boss.arena === "arena" && boss.music === "boss", "boss is scaled and the arena scores the boss theme");
  await sleep(500);
  await b.screenshot(`${OUT}/d09-boss.png`);

  const phase2 = await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    const e = g.boss;
    A.hitEnemy(e, Math.ceil(e.hp - e.maxHp * 0.45), 0, false);
    return {
      phase2: e.phase2,
      bar: document.getElementById("bossbar").classList.contains("phase2"),
      toast: document.getElementById("toasttitle").textContent,
    };
  });
  console.log("boss phase 2:", phase2);
  check(phase2.phase2 && phase2.bar, "boss enters phase two at half health");
  check(/Unbound/i.test(phase2.toast), "phase two is announced");
  await sleep(600);
  await b.screenshot(`${OUT}/d10-boss-phase2.png`);

  await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    A.hitEnemy(g.boss, 99999, 0, false);
  });
  await b.waitFor(() => window.__ASHEN.game.roomState.bossDead, 6000, "boss defeated");
  await b.waitFor(() => window.__ASHEN.game.enemies.every((e) => e.state === "dead"), 6000, "boss corpse settles");
  const bossDone = await b.eval(() => ({
    dead: window.__ASHEN.game.roomState.bossDead,
    cleared: window.__ASHEN.game.roomState.cleared,
    bosses: window.__ASHEN.game.run.bosses,
    bar: document.getElementById("bossbar").classList.contains("show"),
    toast: document.getElementById("toasttitle").textContent,
  }));
  console.log("boss slain:", bossDone);
  check(bossDone.dead && bossDone.cleared && bossDone.bosses === 1, "boss death clears the arena and counts the kill");
  check(!bossDone.bar && bossDone.toast.length > 0, "boss bar hides and the kill is announced");
  await descendTo(11);

  const f11 = await b.eval(() => ({
    floor: window.__ASHEN.game.run.floor,
    biome: window.__ASHEN.game.run.biome.id,
    biomeText: document.getElementById("floorbiome").textContent,
    floorText: document.getElementById("floornum").textContent,
    fill: document.getElementById("floorfill").style.width,
  }));
  console.log("floor 11:", f11);
  check(f11.floor === 11 && f11.biome === "cellar" && f11.biomeText === "THE SUNKEN CELLARS", "floor 11 crosses into the second biome");
  await b.screenshot(`${OUT}/d11-floor11.png`);

  // --- End screen and banking ---------------------------------------------
  const beforeEnd = await b.eval(() => ({
    souls: window.__ASHEN.game.souls,
    floor: window.__ASHEN.game.run.floor,
    bosses: window.__ASHEN.game.run.bosses,
    metaSouls: window.__ASHEN.metaCache.souls,
    best: window.__ASHEN.metaCache.best,
  }));
  await b.eval(() => window.__ASHEN.showEnd(false));
  await sleep(500);
  const end = await b.eval(() => ({
    mode: window.__ASHEN.game.mode,
    eyebrow: document.getElementById("endeyebrow").textContent,
    title: document.getElementById("endtitle").textContent,
    text: document.getElementById("endtext").textContent,
    stats: document.getElementById("endstats").textContent.replace(/\s+/g, " ").trim(),
    metaSouls: window.__ASHEN.metaCache.souls,
    best: window.__ASHEN.metaCache.best,
    banked: window.__ASHEN.game.run.banked,
    statsMode: window.__ASHEN.game.lastMode,
    floorText: document.getElementById("floornum").textContent,
  }));
  const expectedBank = Math.floor(beforeEnd.souls * 0.35) + (beforeEnd.floor - 1) * 15 + beforeEnd.bosses * 20;
  console.log("end:", end, "expected bank:", expectedBank);
  check(end.mode === "dead" && end.eyebrow === "THE VOW BREAKS" && end.title === "Fallen on Floor 11", "defeat shows the descent end screen");
  check(end.stats.includes("Floor 11 / 100") && end.stats.includes("Souls Kept") && end.stats.includes("Wardens Felled"), "descent end screen reports depth, bank and wardens");
  check(end.metaSouls === beforeEnd.metaSouls + expectedBank, `banked ${expectedBank} souls on defeat`);
  check(end.best === 11 && end.banked, "best depth is kept and the run is marked banked");
  await b.screenshot(`${OUT}/d12-end.png`);

  // --- Restart keeps meta progression --------------------------------------
  await b.eval(() => document.getElementById("end").click());
  await b.waitFor(() => window.__ASHEN.game.mode === "play" && window.__ASHEN.game.run.floor === 1, 6000, "restart");
  await sleep(400);
  const restart = await b.eval(() => ({
    mode: window.__ASHEN.game.run.mode,
    floor: window.__ASHEN.game.run.floor,
    maxHp: window.__ASHEN.game.player.maxHp,
    hearts: document.querySelectorAll("#hearts .heart.full").length,
    metaSouls: window.__ASHEN.metaCache.souls,
    best: window.__ASHEN.metaCache.best,
    floorText: document.getElementById("floornum").textContent,
  }));
  console.log("restart:", restart);
  check(restart.mode === "descent" && restart.floor === 1 && restart.floorText === "FLOOR 01", "end screen restarts a fresh descent");
  check(restart.maxHp === 12 && restart.hearts === 6, "bought Vigor rank is applied on the next run");
  check(restart.metaSouls === end.metaSouls && restart.best === 11, "banked souls carry across runs");

  // --- Final stair victory (synthetic depth) -------------------------------
  await b.eval(() => {
    const g = window.__ASHEN.game;
    g.run.floor = 100;
    window.__ASHEN.updateFloorHud(true);
  });
  await clearExit();
  await b.eval(() => {
    const g = window.__ASHEN.game;
    const s = g.room.stairs;
    g.player.x = (s.x + 0.5) * 32;
    g.player.y = (s.y + 0.5) * 32;
    g.player.invuln = 900;
  });
  await sleep(200);
  const lastLabel = await b.eval(() => {
    const it = window.__ASHEN.findInteractable();
    return it && it.label;
  });
  check(/last stair/i.test(lastLabel || ""), "the hundredth stair is named the last stair");
  await press(...K.e);
  await sleep(600);
  const victory = await b.eval(() => ({
    mode: window.__ASHEN.game.mode,
    eyebrow: document.getElementById("endeyebrow").textContent,
    title: document.getElementById("endtitle").textContent,
    text: document.getElementById("endtext").textContent,
    stats: document.getElementById("endstats").textContent.replace(/\s+/g, " ").trim(),
    winBank: window.__ASHEN.metaCache.souls,
  }));
  console.log("victory:", victory);
  check(victory.mode === "won" && victory.eyebrow === "THE VOW IS FULFILLED" && victory.title === "The Hundredth Gate", "the last stair fulfils the vow");
  check(/Floor 100 \/ 100/.test(victory.stats) && /dawn pours down the stair/i.test(victory.text), "victory reports the hundredth floor and the dawn");
  check(victory.winBank > end.metaSouls, "victory banks its final reward");
  await b.screenshot(`${OUT}/d13-victory.png`);

  console.log("console errors:", b.errors.length ? b.errors : "none");
  check(b.errors.length === 0, "no console errors during the descent");
  console.log(`\n${failures === 0 ? "DESCENT QA PASSED" : failures + " CHECK(S) FAILED"}`);
} catch (err) {
  failures++;
  console.error("DESCENT QA ERROR:", err.message);
  console.error("console errors:", b.errors);
  try { await b.screenshot(`${OUT}/derror.png`); } catch {}
} finally {
  await b.close();
  process.exitCode = failures ? 1 : 0;
}
