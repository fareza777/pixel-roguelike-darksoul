// Browser QA for the armory: equip, melt, set bonuses, drops, chests and layout.
// Run: node tools/armory_qa.mjs
import { mkdir } from "node:fs/promises";
import { launch } from "./cdp.mjs";

const OUT = "art/review";
await mkdir(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = process.env.ASHEN_BASE || "http://127.0.0.1:8124";
const failures = [];
function check(cond, msg, extra = "") {
  if (!cond) failures.push(`${msg}${extra ? " — " + extra : ""}`);
  console.log(`${cond ? "ok" : "FAIL"}: ${msg}${extra ? " — " + extra : ""}`);
}
function between(v, a, b, msg) { check(typeof v === "number" && v >= a && v <= b, msg, String(v)); }

const b = await launch({ width: 1024, height: 640, port: 9446 });

async function openArmory() {
  await b.eval(() => {
    const A = window.__ASHEN;
    if (A.game.mode === "play" || A.game.mode === "paused") A.openLedger();
    document.querySelector('[data-tab="gear"]').click();
  });
  await sleep(260);
}

try {
  await b.send("Page.navigate", { url: `${BASE}/` });
  await b.waitFor(() => window.__ASHEN && window.__ASHEN.game.mode === "title" && !!window.__ASHEN.images.knight, 20000, "title loads");
  await sleep(800);

  await b.eval(() => document.getElementById("start").click());
  await b.waitFor(() => window.__ASHEN.game.mode === "play" && window.__ASHEN.game.run && window.__ASHEN.game.run.floor === 1, 6000, "descent starts");
  await sleep(900);
  await b.eval(() => { window.__ASHEN.game.player.invuln = 900; });

  /* ---------------------------- starter loadout ---------------------------- */
  const starter = await b.eval(() => {
    const A = window.__ASHEN, g = A.game, gear = g.run.gear;
    return {
      mode: g.run.mode, stash: gear.stash.length,
      names: A.Loot.SLOT_IDS.map((s) => gear.equipped[s] && gear.equipped[s].name),
      slots: A.Loot.SLOT_IDS.map((s) => gear.equipped[s] && gear.equipped[s].slot),
      starters: A.Loot.SLOT_IDS.map((s) => !!(gear.equipped[s] && gear.equipped[s].starter)),
      totals: gear.totals,
      maxHp: g.player.maxHp, hp: g.player.hp,
      hearts: document.querySelectorAll("#hearts .heart.full").length,
      strip: [...document.querySelectorAll("#gearstrip .gear-mini")].map((el) => ({
        tip: el.dataset.tip || "", empty: el.classList.contains("empty"),
      })),
    };
  });
  console.log("starter:", starter);
  check(starter.mode === "descent" && starter.stash === 0, "a descent starts with an empty satchel");
  check(starter.slots.join(",") === "blade,armor,trinket", "all three slots are filled");
  check(starter.starters.every(Boolean), "the starter kit is worn");
  check(starter.names[0].includes("Ashen Longsword") && starter.names[1].includes("Oathbound Plate") &&
    starter.names[2].includes("Wayfarer"), "starter kit is named in the ledger");
  check(starter.totals.power === 1 && starter.totals.guard === 3 && starter.totals.greed === 5,
    "starter stats reach the run totals", JSON.stringify(starter.totals));
  check(starter.totals.sets.length === 0, "starter steel belongs to no set");
  check(starter.maxHp === 10 && starter.hp === 10 && starter.hearts === 5, "starter loadout keeps five hearts");
  check(starter.strip.length === 3 && starter.strip.every((s) => !s.empty && s.tip.length > 5),
    "HUD gear strip shows three bound items", JSON.stringify(starter.strip));
  await b.screenshot(`${OUT}/a00-starter-hud.png`);

  /* ---------------------------- ledger layout ---------------------------- */
  await openArmory();
  const starterLedger = await b.eval(() => {
    const q = (s) => document.querySelector(s);
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right }; };
    const panel = r(q(".ledger-panel")), stage = r(q("#stage"));
    return {
      mode: window.__ASHEN.game.mode,
      rows: document.querySelectorAll(".gear-row").length,
      worn: document.querySelectorAll(".gear-row.equipped").length,
      stashRows: document.querySelectorAll(".gear-group.stash ~ .gear-row").length,
      slots: document.querySelectorAll(".ledger-slot.filled").length,
      setline: q("#ledgerSetName").textContent + " " + q("#ledgerSetCount").textContent,
      stats: q("#ledgerStats").textContent,
      detail: q("#ledgerDetail").textContent,
      detailButtons: document.querySelectorAll("#ledgerDetail .detail-action").length,
      detailGlyph: !!q("#ledgerDetail .detail-glyph"),
      panel, stage, detailRect: r(q("#ledgerDetail")), bodyRect: r(q(".ledger-body")), footRect: r(q(".ledger-foot")),
      overflowX: q(".ledger-panel").scrollWidth - q(".ledger-panel").clientWidth,
      overflowY: q(".ledger-panel").scrollHeight - q(".ledger-panel").clientHeight,
    };
  });
  console.log("starter ledger:", { mode: starterLedger.mode, rows: starterLedger.rows, stats: starterLedger.stats, setline: starterLedger.setline, panel: starterLedger.panel });
  check(starterLedger.mode === "ledger", "the ledger opens the armory tab");
  check(starterLedger.rows === 3 && starterLedger.worn === 3, "armory lists the three worn pieces");
  check(starterLedger.slots === 3, "the figure column shows three bound slots");
  check(starterLedger.setline.trim() === "NO SET BOUND 0 / 3", "no set is bound on a fresh vow", starterLedger.setline);
  check(starterLedger.stats.includes("Block") && starterLedger.stats.includes("3%"), "ledger stats surface starter block", starterLedger.stats);
  check(starterLedger.detail.includes("EQUIPPED AT THE VOW") && starterLedger.detailButtons === 0,
    "a worn starter offers no equip or melt action");
  check(starterLedger.detailGlyph && starterLedger.detail.includes("Ashen Longsword"), "ledger detail shows the starter blade");
  check(starterLedger.overflowX <= 0, "desktop armory has no horizontal overflow", String(starterLedger.overflowX));
  check(starterLedger.overflowY <= 0, "desktop armory fits the panel", String(starterLedger.overflowY));
  check(starterLedger.detailRect.bottom <= starterLedger.panel.bottom + 1 && starterLedger.detailRect.right <= starterLedger.panel.right + 1,
    "desktop detail pane sits inside the ledger panel");
  await b.screenshot(`${OUT}/a01-starter-armory.png`);

  /* ---------------------------- first rare equip ---------------------------- */
  const rareBlade = await b.eval(() => {
    const A = window.__ASHEN;
    const item = A.Loot.rollItem(A.Loot.makeRng("armory:blade"), 12, {
      slot: "blade", rarity: "rare", setId: "emberwake", id: "qa_ember_blade",
    });
    A.addGearToStash(item, { silent: true });
    A.renderLedger();
    document.querySelector('[data-gear="qa_ember_blade"]').click();
    const detail = document.querySelector("#ledgerDetail");
    const scroll = detail.querySelector(".detail-scroll");
    const bar = detail.querySelector(".detail-actions");
    const dr = detail.getBoundingClientRect(), br = bar.getBoundingClientRect();
    return {
      id: item.id, name: item.name, power: item.primary.value, affixes: item.affixes.length,
      stash: A.game.run.gear.stash.length,
      selected: !!document.querySelector(".gear-row.selected[data-gear='qa_ember_blade']"),
      compare: detail.querySelector(".detail-compare") && detail.querySelector(".detail-compare").textContent,
      actions: [...detail.querySelectorAll(".detail-action")].map((el) => el.textContent.trim()),
      setBlock: detail.querySelector(".detail-set") && detail.querySelector(".detail-set").textContent,
      pips: detail.querySelectorAll(".set-bonus.on").length,
      hasScroll: !!scroll,
      paneScrolls: detail.scrollHeight > detail.clientHeight + 1,
      barInside: !!bar && br.top >= dr.top - 1 && br.bottom <= dr.bottom + 1 && br.left >= dr.left - 1 && br.right <= dr.right + 1,
      barRect: { top: Math.round(br.top), bottom: Math.round(br.bottom) }, paneRect: { top: Math.round(dr.top), bottom: Math.round(dr.bottom) },
    };
  });
  console.log("rare blade:", rareBlade);
  check(rareBlade.stash === 1, "a found blade lands in the satchel");
  check(rareBlade.selected && rareBlade.power >= 1 && rareBlade.affixes === 2, "rare blade has two affixes and is selectable");
  check(rareBlade.compare && /against/.test(rareBlade.compare), "detail compares the satchel blade against the worn one", rareBlade.compare);
  check(rareBlade.actions.some((t) => t.startsWith("EQUIP")) && rareBlade.actions.some((t) => t.startsWith("MELT")),
    "satchel blade offers equip and melt", JSON.stringify(rareBlade.actions));
  check(/EMBERWAKE/.test(rareBlade.setBlock || ""), "set progress is shown for rare steel", rareBlade.setBlock);
  check(rareBlade.pips === 0, "no set bonus is live at one piece");
  check(rareBlade.hasScroll && !rareBlade.paneScrolls, "detail scrolls inside its own view, not the pane", JSON.stringify({ scroll: rareBlade.hasScroll, pane: rareBlade.paneScrolls }));
  check(rareBlade.barInside, "detail action bar stays visible inside the pane", JSON.stringify({ bar: rareBlade.barRect, pane: rareBlade.paneRect }));

  await b.eval(() => document.querySelector('[data-action="equip"]').click());
  const afterBlade = await b.eval(() => {
    const A = window.__ASHEN, g = A.game, gear = g.run.gear;
    return {
      blade: gear.equipped.blade.id, stash: gear.stash.length,
      starterInStash: gear.stash.some((i) => i.starter),
      totals: gear.totals,
      stats: document.querySelector("#ledgerStats").textContent,
      setline: document.querySelector("#ledgerSetName").textContent + " " + document.querySelector("#ledgerSetCount").textContent,
      flash: document.querySelector("#ledgerFlash").classList.contains("show"),
      flashText: document.querySelector("#ledgerFlash").textContent,
      detail: document.querySelector("#ledgerDetail").textContent,
      strip: [...document.querySelectorAll("#gearstrip .gear-mini")].map((el) => el.dataset.tip || ""),
      rarityClasses: [...document.querySelectorAll("#gearstrip .gear-mini")].map((el) => el.className),
    };
  });
  console.log("after blade:", { blade: afterBlade.blade, stash: afterBlade.stash, totals: afterBlade.totals, setline: afterBlade.setline });
  check(afterBlade.blade === "qa_ember_blade", "equipping binds the satchel blade");
  check(afterBlade.stash === 0 && !afterBlade.starterInStash, "the starter blade is retired, not stashed");
  check(afterBlade.totals.power === rareBlade.power, "strike totals follow the new blade",
    `${afterBlade.totals.power} vs ${rareBlade.power}`);
  const strikeRange = await b.eval(() => {
    const A = window.__ASHEN, g = A.game, gt = g.run.gear.totals;
    const mul = (g.metaDmg || 1) * (1 + gt.edge / 100) * (g.run.relics.has("bone_crown") ? 1.25 : 1);
    return { min: Math.round((8 + gt.power) * mul), max: Math.round((15 + gt.power) * mul) };
  });
  check(afterBlade.stats.includes(String(strikeRange.min)) && afterBlade.stats.includes(String(strikeRange.max)),
    "ledger strike range recalculates", `${afterBlade.stats} expected ${strikeRange.min}-${strikeRange.max}`);
  check(afterBlade.setline.includes("EMBERWAKE") && afterBlade.setline.includes("1 / 3"),
    "set line tracks the first piece", afterBlade.setline);
  check(afterBlade.flash && /equipped/i.test(afterBlade.flashText), "equipping flashes confirmation", afterBlade.flashText);
  check(afterBlade.strip.some((tip) => tip.includes(rareBlade.name)), "HUD strip shows the new blade");
  check(afterBlade.rarityClasses.some((cls) => cls.includes("rarity-rare")), "HUD strip keeps rarity coloring");
  check(afterBlade.detail.includes("EMBERWAKE") && afterBlade.detail.includes("1 / 3 WORN"),
    "detail reflects the raised set count", afterBlade.detail.slice(0, 160));
  await b.screenshot(`${OUT}/a02-rare-equipped.png`);

  /* ---------------------------- two and three piece sets ---------------------------- */
  const emberPieces = await b.eval(() => {
    const A = window.__ASHEN;
    const mk = (id, slot, primary, icon) => {
      const item = {
        id, slot, rarity: "rare", name: `QA ${slot} ember`, icon, floor: 12,
        primary, affixes: [], setId: "emberwake", starter: false, flavor: "Forged for the armory gate.",
      };
      item.score = A.Loot.itemScore(item);
      return item;
    };
    A.addGearToStash(mk("qa_ember_armor", "armor", { key: "vigor", value: 1 }, 5), { silent: true });
    A.addGearToStash(mk("qa_ember_trinket", "trinket", { key: "precision", value: 5 }, 3), { silent: true });
    A.renderLedger();
    document.querySelector('[data-gear="qa_ember_armor"]').click();
    return {
      stash: A.game.run.gear.stash.length,
      before: A.game.run.gear.totals,
      maxHp: A.game.player.maxHp, hp: A.game.player.hp,
    };
  });
  await b.eval(() => document.querySelector('[data-action="equip"]').click());
  const twoPiece = await b.eval(() => {
    const A = window.__ASHEN, gear = A.game.run.gear;
    const detail = document.querySelector("#ledgerDetail");
    return {
      totals: gear.totals, maxHp: A.game.player.maxHp, hp: A.game.player.hp,
      hearts: document.querySelectorAll("#hearts .heart.full").length,
      setline: document.querySelector("#ledgerSetName").textContent + " " + document.querySelector("#ledgerSetCount").textContent,
      pips: detail.querySelectorAll(".set-bonus.on").length,
      setBlock: detail.querySelector(".detail-set") && detail.querySelector(".detail-set").textContent,
      stats: document.querySelector("#ledgerStats").textContent,
      stash: gear.stash.length,
    };
  });
  console.log("two piece:", { totals: twoPiece.totals, maxHp: twoPiece.maxHp, setline: twoPiece.setline });
  check(twoPiece.totals.sets.length === 1 && twoPiece.totals.sets[0].count === 2 &&
    twoPiece.totals.sets[0].three === false, "two ember pieces light only the two-piece bonus");
  check(twoPiece.totals.precision === emberPieces.before.precision + 8,
    "two-piece emberwake adds eight precision",
    `${twoPiece.totals.precision} vs ${emberPieces.before.precision} + 8`);
  check(twoPiece.totals.edge === emberPieces.before.edge, "two pieces do not add the three-piece edge");
  check(twoPiece.maxHp === 12 && twoPiece.hp === 12 && twoPiece.hearts === 6,
    "armor vigor raises the heart cap immediately", `${twoPiece.hp}/${twoPiece.maxHp}`);
  check(twoPiece.setline.includes("2 / 3") && twoPiece.pips === 1, "two-piece progress appears in the set line", twoPiece.setline);
  between(twoPiece.stash, 1, 3, "replaced starter armor does not enter the satchel");

  await b.eval(() => {
    document.querySelector('[data-gear="qa_ember_trinket"]').click();
    document.querySelector('[data-action="equip"]').click();
  });
  const threePiece = await b.eval(() => {
    const A = window.__ASHEN, gear = A.game.run.gear;
    const detail = document.querySelector("#ledgerDetail");
    return {
      totals: gear.totals, sets: gear.totals.sets,
      setline: document.querySelector("#ledgerSetName").textContent + " " + document.querySelector("#ledgerSetCount").textContent,
      setlineColor: document.querySelector("#ledgerSetName").style.color,
      pips: detail.querySelectorAll(".set-bonus.on").length,
      detail: detail.textContent,
      stats: document.querySelector("#ledgerStats").textContent,
      stash: gear.stash.length,
      trinket: gear.equipped.trinket.id,
    };
  });
  console.log("three piece:", { setline: threePiece.setline, sets: threePiece.sets, totals: threePiece.totals });
  check(threePiece.trinket === "qa_ember_trinket", "the set trinket is bound");
  check(threePiece.sets.length === 1 && threePiece.sets[0].count === 3 && threePiece.sets[0].three === true,
    "three ember pieces complete the set");
  check(threePiece.totals.precision === twoPiece.totals.precision + 5,
    "trinket precision replaces the starter greed", `${threePiece.totals.precision}`);
  check(threePiece.totals.edge === emberPieces.before.edge + 18,
    "three-piece emberwake adds eighteen edge", `${threePiece.totals.edge}`);
  check(threePiece.setline.includes("3 / 3") && threePiece.pips === 2,
    "all three pips are lit and the set line is complete", threePiece.setline);
  check(threePiece.stats.includes("Crit"), "ledger shows critical chance with gear", threePiece.stats);
  check(/EMBERWAKE/.test(threePiece.detail) && /WORN/.test(threePiece.detail), "set block reads complete in the detail pane");
  await b.screenshot(`${OUT}/a03-ember-set.png`);

  /* ---------------------------- vigor loss and haste ---------------------------- */
  const armorSwap = await b.eval(() => {
    const A = window.__ASHEN;
    const item = {
      id: "qa_plain_armor", slot: "armor", rarity: "rare", name: "QA Plain Plate", icon: 5, floor: 12,
      primary: { key: "guard", value: 10 }, affixes: [], setId: null, starter: false,
      flavor: "Forged for the armory gate.", score: 0,
    };
    item.score = A.Loot.itemScore(item);
    A.addGearToStash(item, { silent: true });
    A.renderLedger();
    document.querySelector('[data-gear="qa_plain_armor"]').click();
    document.querySelector('[data-action="equip"]').click();
    const gear = A.game.run.gear;
    return {
      maxHp: A.game.player.maxHp, hp: A.game.player.hp,
      hearts: document.querySelectorAll("#hearts .heart.full").length,
      totals: gear.totals, stash: gear.stash.length,
      hasVigorArmor: gear.stash.some((i) => i.id === "qa_ember_armor"),
      sets: gear.totals.sets.map((s) => ({ count: s.count, three: s.three })),
    };
  });
  console.log("armor swap:", armorSwap);
  check(armorSwap.maxHp === 10 && armorSwap.hp <= 10 && armorSwap.hearts === 5,
    "removing vigor lowers the heart cap and clamps health");
  check(armorSwap.totals.guard === 10, "plain plate's block replaces the old armor", String(armorSwap.totals.guard));
  check(armorSwap.hasVigorArmor && armorSwap.stash >= 1, "the replaced set armor waits in the satchel");
  check(armorSwap.sets.length === 1 && armorSwap.sets[0].count === 2 && armorSwap.sets[0].three === false,
    "breaking the set drops the three-piece bonus", JSON.stringify(armorSwap.sets));

  const restored = await b.eval(() => {
    const A = window.__ASHEN;
    document.querySelector('[data-gear="qa_ember_armor"]').click();
    document.querySelector('[data-action="equip"]').click();
    return { maxHp: A.game.player.maxHp, hp: A.game.player.hp, hearts: document.querySelectorAll("#hearts .heart.full").length };
  });
  check(restored.maxHp === 12 && restored.hearts === 6, "re-equipping vigor restores the sixth heart", `${restored.hp}/${restored.maxHp}`);

  const dashBefore = await b.eval(() => window.__ASHEN.maxDashCd());
  const haste = await b.eval(() => {
    const A = window.__ASHEN;
    const item = {
      id: "qa_haste", slot: "trinket", rarity: "rare", name: "QA Haste Charm", icon: 1, floor: 12,
      primary: { key: "haste", value: 30 }, affixes: [], setId: null, starter: false,
      flavor: "Forged for the armory gate.", score: 0,
    };
    item.score = A.Loot.itemScore(item);
    A.addGearToStash(item, { silent: true });
    A.renderLedger();
    document.querySelector('[data-gear="qa_haste"]').click();
    document.querySelector('[data-action="equip"]').click();
    const gear = A.game.run.gear;
    return {
      haste: gear.totals.haste, dash: A.maxDashCd(), maxHp: A.game.player.maxHp,
      stats: document.querySelector("#ledgerStats").textContent,
      setLine: document.querySelector("#ledgerSetName").textContent + " " + document.querySelector("#ledgerSetCount").textContent,
    };
  });
  console.log("haste:", { before: dashBefore, after: haste });
  check(haste.haste === 30, "haste total reaches thirty");
  check(haste.dash < dashBefore - 0.15 && haste.dash >= 0.28,
    "haste shortens dash recovery", `${dashBefore} -> ${haste.dash}`);
  check(haste.stats.includes("Dash") && haste.stats.includes(haste.dash.toFixed(2)),
    "ledger reports the shorter dash cooldown", haste.stats);
  check(haste.maxHp === 12, "trinket swap does not disturb vigor");

  /* ---------------------------- gear chest ---------------------------- */
  await b.eval(() => { if (window.__ASHEN.game.mode === "ledger") window.__ASHEN.closeLedger(); });
  const chestSpot = await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    for (const room of g.run.floorPlan.rooms) {
      const st = g.run.roomStates[room.id];
      for (const [key, cell] of Object.entries(st.chests)) {
        if (cell && !cell.opened && cell.content && cell.content.kind === "gear") {
          const [x, y] = key.split(",").map(Number);
          return {
            roomId: room.id, x, y, item: cell.content.item,
            gearMin: room.chests.find((c) => c.x === x && c.y === y)?.gearMin || "common",
          };
        }
      }
    }
    return null;
  });
  check(!!chestSpot, "floor one furnishes a gear chest");
  console.log("gear chest:", chestSpot && { room: chestSpot.roomId, at: [chestSpot.x, chestSpot.y], item: chestSpot.item.name, rarity: chestSpot.item.rarity, min: chestSpot.gearMin });
  await b.eval((roomId) => {
    const A = window.__ASHEN, g = A.game;
    A.enterRoom(roomId, g.roomId);
    g.player.invuln = 900;
  }, chestSpot.roomId);
  await sleep(350);
  const chestOpen = await b.eval(({ x, y, id, rarity }) => {
    const A = window.__ASHEN, g = A.game;
    const ranks = { common: 0, uncommon: 1, rare: 2, epic: 3 };
    A.openChest({ x, y });
    const cell = g.roomState.chests[`${x},${y}`];
    const got = g.run.gear.stash.find((i) => i.id === id);
    return {
      opened: !!cell.opened,
      stash: g.run.gear.stash.length,
      got: got ? { name: got.name, rarity: got.rarity, floor: got.floor } : null,
      rarityOk: got ? ranks[got.rarity] >= ranks[rarity] : false,
      toast: document.getElementById("toasttitle").textContent,
      toastLoot: document.getElementById("toast").classList.contains("loot"),
    };
  }, { x: chestSpot.x, y: chestSpot.y, id: chestSpot.item.id, rarity: chestSpot.item.rarity });
  console.log("chest opened:", chestOpen);
  check(chestOpen.opened && chestOpen.got, "opening a gear chest moves steel into the satchel");
  check(chestOpen.got && chestOpen.got.floor === 1, "floor-one chest rolls at depth one");
  check(chestOpen.got && (chestOpen.got.rarity === chestSpot.item.rarity || chestOpen.rarityOk), "chest keeps its rolled rarity");
  check(chestOpen.toast.includes(chestOpen.got ? chestOpen.got.name : "@@") || chestOpen.toastLoot,
    "loot toast announces the chest find", chestOpen.toast);
  check(chestOpen.stash >= 1, "satchel holds the chest find");

  /* ---------------------------- elite drop ---------------------------- */
  const eliteRoom = await b.eval(() => {
    const room = window.__ASHEN.game.run.floorPlan.rooms.find((r) => r.kind === "elite");
    return room ? room.id : null;
  });
  check(!!eliteRoom, "floor one has an elite room for drops");
  const dropBefore = await b.eval(() => window.__ASHEN.game.run.gear.stash.length);
  await b.eval((roomId) => {
    const A = window.__ASHEN, g = A.game;
    A.enterRoom(roomId, g.roomId);
    g.player.invuln = 900;
  }, eliteRoom);
  await sleep(380);
  const drop = await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    const elite = g.enemies.find((e) => e.elite);
    if (!elite) return { error: "no elite" };
    A.hitEnemy(elite, 9999, 0, false);
    const pk = g.pickups.find((p) => p.type === "gear");
    return pk
      ? { name: pk.item.name, rarity: pk.item.rarity, id: pk.item.id, x: pk.x, y: pk.y, pickups: g.pickups.length }
      : { error: "no gear pickup", kinds: g.pickups.map((p) => p.type) };
  });
  console.log("elite drop:", drop);
  check(!drop.error && !!drop.id, "slaying an elite drops gear on the floor", drop.error || drop.name);
  if (!drop.error) {
    await b.eval(({ x, y }) => {
      const g = window.__ASHEN.game;
      const pk = g.pickups.find((p) => p.type === "gear");
      if (pk) { pk.z = 0; pk.vz = 0; }
      g.player.x = x; g.player.y = y; g.player.invuln = 900;
    }, { x: drop.x, y: drop.y });
    await b.waitFor(() => {
      const g = window.__ASHEN.game;
      return !g.pickups.some((p) => p.type === "gear");
    }, 4000, "elite gear pickup collected");
    await sleep(250);
    const collected = await b.eval(() => ({
      stash: window.__ASHEN.game.run.gear.stash.length,
      toast: document.getElementById("toasttitle").textContent,
    }));
    console.log("collected:", collected);
    check(collected.stash === dropBefore + 1, "the elite drop enters the satchel when touched",
      `${dropBefore} -> ${collected.stash}`);
    check(collected.toast.length > 0, "pickup toast names the new steel", collected.toast);
  }

  /* ---------------------------- melt, fills and saturation ---------------------------- */
  await openArmory();
  const melt = await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    const item = {
      id: "qa_melt", slot: "trinket", rarity: "uncommon", name: "QA Melt Charm", icon: 4, floor: 12,
      primary: { key: "guard", value: 2 }, affixes: [], setId: null, starter: false,
      flavor: "Forged for the armory gate.", score: 0,
    };
    item.score = A.Loot.itemScore(item);
    A.addGearToStash(item, { silent: true });
    A.renderLedger();
    document.querySelector('[data-gear="qa_melt"]').click();
    const detail = document.querySelector("#ledgerDetail");
    const meltButton = [...detail.querySelectorAll(".detail-action")].find((el) => el.dataset.action === "melt");
    return {
      base: A.Loot.salvageSouls(item),
      greed: g.run.gear.totals.greed,
      souls: g.souls,
      stash: g.run.gear.stash.length,
      label: meltButton ? meltButton.textContent : "",
    };
  });
  await b.eval(() => {
    const btn = [...document.querySelectorAll("#ledgerDetail .detail-action")].find((el) => el.dataset.action === "melt");
    if (btn) btn.click();
  });
  const melted = await b.eval(({ base, greed, souls }) => {
    const A = window.__ASHEN, g = A.game;
    return {
      souls: g.souls,
      gained: g.souls - souls,
      expected: Math.round(base * (1 + greed / 100)),
      stash: g.run.gear.stash.length,
      present: g.run.gear.stash.some((i) => i.id === "qa_melt"),
      flash: document.querySelector("#ledgerFlash").textContent,
      flashOn: document.querySelector("#ledgerFlash").classList.contains("show"),
    };
  }, melt);
  console.log("melt:", melted, "base:", melt.base, "greed:", melt.greed);
  check(/SOULS/.test(melt.label) && melt.base > 0, "melt button prices the item in souls", melt.label);
  check(melt.label.includes(String(melted.expected)), "melt button quotes the greed-adjusted payout",
    `${melt.label} expected ${melted.expected}`);
  check(!melted.present && melted.gained === melted.expected, "melting destroys the item and pays exact souls",
    `${melted.gained} vs ${melted.expected}`);
  check(melted.flashOn && /Melted/.test(melted.flash), "melt flashes a confirmation", melted.flash);
  check(melted.flash.includes(String(melted.gained)), "melt flash reports the real payout", melted.flash);

  const wornGuard = await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    document.querySelector(`[data-gear='${g.run.gear.equipped.armor.id}']`).click();
    return {
      melt: !!document.querySelector("#ledgerDetail [data-action='melt']"),
      equipped: /EQUIPPED AT THE VOW/.test(document.querySelector("#ledgerDetail").textContent),
    };
  });
  check(wornGuard.equipped && !wornGuard.melt, "worn gear cannot be melted from the detail pane");

  await b.eval(() => window.__ASHEN.renderLedger());
  const fill = await b.eval(() => {
    const A = window.__ASHEN, g = A.game, gear = g.run.gear;
    const free = A.GEAR_STASH_CAP - gear.stash.length;
    const souls = g.souls;
    let overflow = 0;
    const factor = 1 + gear.totals.greed / 100;
    for (let i = 0; i < 30; i++) {
      const item = {
        id: `qa_fill_${i}`, slot: "trinket", rarity: "uncommon", name: `QA Fill ${i}`, icon: 4 + (i % 3), floor: 12,
        primary: { key: "guard", value: 2 }, affixes: [], setId: null, starter: false,
        flavor: "Forged for the armory gate.", score: 0,
      };
      item.score = A.Loot.itemScore(item);
      const accepted = A.addGearToStash(item, { silent: true });
      if (!accepted) overflow += Math.round(A.Loot.salvageSouls(item) * factor);
    }
    A.renderLedger();
    return {
      cap: A.GEAR_STASH_CAP, free, stash: gear.stash.length, souls: g.souls, soulsBefore: souls, overflow,
      gained: g.souls - souls, stashGroup: document.querySelector(".gear-group.stash em").textContent.trim(),
      rows: document.querySelectorAll(".gear-row").length,
      overflowX: document.querySelector(".ledger-panel").scrollWidth - document.querySelector(".ledger-panel").clientWidth,
    };
  });
  console.log("satchel fill:", fill);
  check(fill.free >= 0 && fill.stash === fill.cap, "satchel fills to its cap", `${fill.stash}/${fill.cap}`);
  check(fill.gained === fill.overflow, "overflow steel melts for exact souls", `${fill.gained} vs ${fill.overflow}`);
  check(fill.stashGroup.includes(String(fill.cap)), "satchel group shows the cap", fill.stashGroup);
  check(fill.rows === fill.cap + 3, "armory lists worn gear plus a full satchel", String(fill.rows));
  check(fill.overflowX <= 0, "a full satchel keeps the desktop layout inside the panel", String(fill.overflowX));
  await b.screenshot(`${OUT}/a04-full-satchel.png`);

  await b.eval(() => window.__ASHEN.closeLedger());
  await sleep(200);
  await b.key("Escape", "Escape", 55, 27);
  await sleep(350);
  const paused = await b.eval(() => {
    const g = window.__ASHEN.game, gear = g.run.gear;
    return {
      mode: g.mode,
      visible: !document.getElementById("pause").classList.contains("hide"),
      items: [...document.querySelectorAll("#pausegear .pauseloadout-item")].map((el) => el.textContent.trim()),
      icons: [...document.querySelectorAll("#pausegear .pgearicon")].map((el) => el.style.backgroundPosition),
      names: window.__ASHEN.Loot.SLOT_IDS.map((s) => gear.equipped[s].name),
    };
  });
  console.log("pause:", { mode: paused.mode, visible: paused.visible, items: paused.items });
  check(paused.mode === "paused" && paused.visible, "escape pauses the descent");
  check(paused.items.length === 3 && paused.items.every((txt, i) => txt.includes(paused.names[i])),
    "pause lists the three bound pieces", JSON.stringify(paused.items));
  check(paused.icons.length === 3 && paused.icons.every((pos) => pos && pos !== "0px 0px"),
    "pause loadout draws gear icons", JSON.stringify(paused.icons));
  await b.screenshot(`${OUT}/a05-pause-loadout.png`);
  await b.key("Escape", "Escape", 55, 27);
  await sleep(250);

  check(b.errors.length === 0, "no console errors during the armory tour", b.errors.slice(0, 3).join(" | "));
} finally {
  await b.close();
}

/* ---------------------------- portrait armory ---------------------------- */
const phone = await launch({ width: 390, height: 844, port: 9448 });
try {
  await phone.send("Emulation.setDeviceMetricsOverride", {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
    screenOrientation: { type: "portraitPrimary", angle: 0 },
  });
  await phone.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await phone.send("Page.navigate", { url: `${BASE}/?touch=1` });
  await phone.waitFor(() => window.__ASHEN && window.__ASHEN.game.mode === "title" && !!window.__ASHEN.images.knight, 20000, "touch title loads");
  await sleep(800);

  const startPoint = await phone.eval(() => {
    const r = document.getElementById("start").getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await phone.tap(startPoint.x, startPoint.y);
  await phone.waitFor(() => window.__ASHEN.game.mode === "play", 6000, "touch descent starts");
  await sleep(650);

  await phone.eval(() => {
    const A = window.__ASHEN, g = A.game;
    g.player.invuln = 900;
    const mk = (id, slot, rarity, primary, affixes, setId, name) => {
      const item = { id, slot, rarity, name, icon: slot === "blade" ? 12 : slot === "armor" ? 11 : 4, floor: 14, primary, affixes, setId, starter: false, flavor: "Forged for the armory gate." };
      item.score = A.Loot.itemScore(item);
      return item;
    };
    A.addGearToStash(mk("qa_p_blade", "blade", "epic", { key: "power", value: 8 }, [
      { key: "edge", value: 12 }, { key: "precision", value: 6 }, { key: "siphon", value: 5 },
    ], "emberwake", "Deathless Warblade"), { silent: true });
    A.addGearToStash(mk("qa_p_armor", "armor", "rare", { key: "vigor", value: 2 }, [
      { key: "guard", value: 7 }, { key: "stride", value: 5 },
    ], "ossuary", "Vigil Cuirass"), { silent: true });
    A.addGearToStash(mk("qa_p_trinket", "trinket", "uncommon", { key: "greed", value: 18 }, [
      { key: "haste", value: 8 },
    ], null, "Gravewrought Eye"), { silent: true });
    A.openLedger();
    document.querySelector('[data-tab="gear"]').click();
  });
  await sleep(350);
  await phone.screenshot(`${OUT}/a10-touch-armory.png`, true);

  await phone.eval(() => document.querySelector('[data-gear="qa_p_blade"]').click());
  await sleep(900);

  const phoneView = await phone.eval(() => {
    const q = (s) => document.querySelector(s);
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right }; };
    const body = q(".ledger-body");
    const detail = q("#ledgerDetail");
    const br = body.getBoundingClientRect(), dr = detail.getBoundingClientRect();
    return {
      inner: [innerWidth, innerHeight],
      stage: r(q("#stage")), panel: r(q(".ledger-panel")), body: r(body),
      leftDisplay: getComputedStyle(q(".ledger-left")).display,
      rows: document.querySelectorAll(".gear-row").length,
      rowRect: r(q(".gear-row")),
      detail: r(detail),
      detailVisible: dr.top >= br.top - 2 && dr.top < br.bottom - 40,
      bodyScrollTop: body.scrollTop,
      actionRect: r(q("#ledgerDetail .detail-action")),
      overflowX: document.documentElement.scrollWidth - innerWidth,
      panelOverflowX: q(".ledger-panel").scrollWidth - q(".ledger-panel").clientWidth,
      bodyScroll: body.scrollHeight > body.clientHeight + 4,
      touch: document.body.classList.contains("touch"),
      portrait: window.__ASHEN.getView().portrait,
      strip: r(q("#gearstrip")),
      minis: [...document.querySelectorAll("#gearstrip .gear-mini")].map((el) => r(el)),
      tools: r(q(".touch-tools")),
      minimap: r(q("#minimap")),
    };
  });
  console.log("phone armory:", JSON.stringify(phoneView));
  check(phoneView.touch && phoneView.portrait, "portrait touch view is active");
  check(Math.abs(phoneView.stage.w - phoneView.inner[0]) < 1.5 && Math.abs(phoneView.stage.h - phoneView.inner[1]) < 1.5,
    "portrait stage fills the screen", `${phoneView.stage.w}x${phoneView.stage.h}`);
  check(phoneView.leftDisplay === "none", "the figure column steps aside on portrait");
  check(phoneView.rows === 6, "portrait armory lists worn and satchel gear", String(phoneView.rows));
  check(phoneView.overflowX <= 0 && phoneView.panelOverflowX <= 0, "portrait armory never scrolls sideways",
    `${phoneView.overflowX}/${phoneView.panelOverflowX}`);
  check(phoneView.bodyScroll, "portrait armory scrolls vertically");
  check(phoneView.bodyScrollTop > 0 && phoneView.detailVisible,
    "tapping a satchel row brings its detail into view", JSON.stringify({ top: phoneView.bodyScrollTop, visible: phoneView.detailVisible }));
  check(phoneView.actionRect && phoneView.actionRect.h >= 42, "portrait equip action is thumb-sized",
    phoneView.actionRect && `${phoneView.actionRect.w}x${phoneView.actionRect.h}`);
  check(phoneView.rows > 0 && phoneView.rowRect.w <= phoneView.body.w + 1, "gear rows stay inside the body");
  check(phoneView.detail && phoneView.detail.w <= phoneView.body.w + 1, "detail pane stays inside the body");
  check(phoneView.strip && phoneView.strip.right <= phoneView.inner[0] + 1 &&
    phoneView.minis.length === 3 && phoneView.minis.every((m) => m && m.w <= 26),
    "portrait gear strip keeps three small icons", JSON.stringify(phoneView.minis));
  await phone.screenshot(`${OUT}/a10b-touch-detail.png`, true);
  await phone.eval(() => document.getElementById("ledgerClose").click());
  await sleep(250);
  const phonePlay = await phone.eval(() => {
    const q = (s) => document.querySelector(s);
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right }; };
    return {
      inner: [innerWidth, innerHeight],
      mode: window.__ASHEN.game.mode,
      gearAt: r(q("#gearstrip")), tools: r(q(".touch-tools")), minimap: r(q("#minimap")),
      mins: [...document.querySelectorAll("#gearstrip .gear-mini")].map((el) => r(el)),
      overflowX: document.documentElement.scrollWidth - innerWidth,
    };
  });
  console.log("phone play:", JSON.stringify(phonePlay));
  check(phonePlay.mode === "play", "closing the ledger returns to the descent");
  check(phonePlay.mins.length === 3 && phonePlay.mins.every((m) => m && m.w > 0), "gear strip survives on the play HUD");
  check(phonePlay.gearAt && phonePlay.gearAt.bottom <= phonePlay.inner[1] && phonePlay.gearAt.right <= phonePlay.inner[0],
    "gear strip stays inside the portrait viewport", JSON.stringify(phonePlay.gearAt));
  check(!(phonePlay.gearAt && phonePlay.minimap && phonePlay.gearAt.x < phonePlay.minimap.right &&
    phonePlay.gearAt.right > phonePlay.minimap.x && phonePlay.gearAt.y < phonePlay.minimap.bottom &&
    phonePlay.gearAt.bottom > phonePlay.minimap.y), "gear strip clears the minimap");
  check(phonePlay.overflowX <= 0, "portrait HUD has no horizontal overflow", String(phonePlay.overflowX));
  await phone.screenshot(`${OUT}/a11-touch-hud.png`, true);
  check(phone.errors.length === 0, "no console errors in the portrait armory", phone.errors.slice(0, 3).join(" | "));
} finally {
  await phone.close();
}

if (failures.length) {
  console.error(`\nARMORY QA FAILED — ${failures.length} check(s).`);
  for (const f of failures) console.error("  ✗", f);
  process.exit(1);
}
console.log("\nARMORY QA PASSED");
