// Browser QA for oaths: title binding, HUD cooldowns, all six casts, status ticks,
// wards and the portrait oath bar. Run: node tools/skills_qa.mjs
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

/* Put the knight beside the first living foe with the squad clustered in front
   of him, then seat the requested oath in slot one. */
function arrangeOath({ id, hp }) {
  const A = window.__ASHEN, g = A.game, p = g.player;
  if (!p || !g.room) return { error: "no run" };
  const es = g.enemies.filter((e) => e.state !== "dying" && e.state !== "dead");
  if (!es.length) return { error: "no enemies" };
  const e0 = es[0];
  const T = 32, room = g.room;
  const walk = (x, y) => {
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    if (tx < 1 || ty < 1 || tx >= room.w - 1 || ty >= room.h - 1) return false;
    const ch = room.grid[ty][tx];
    if (ch === "#" || ch === "D") return false;
    return !room.solidKeys.has(tx + "," + ty);
  };
  p.invuln = 900;
  p.hp = hp == null ? p.maxHp : hp;
  p.ward = 0;
  p.state = "idle"; p.stateT = 0; p.castT = 0; p.castId = null;
  p.facing = { x: 1, y: 0 }; p.moveDir = { x: 1, y: 0 }; p.view = 0; p.face = 1;
  let placed = false;
  for (const [dx, dy] of [[-44, 0], [44, 0], [0, 44], [0, -44], [-40, -26], [40, 26], [-28, 40], [28, -40]]) {
    if (walk(e0.x + dx, e0.y + dy)) { p.x = e0.x + dx; p.y = e0.y + dy; placed = true; break; }
  }
  if (!placed) { p.x = e0.x; p.y = e0.y; }
  const targets = es.slice(0, 3);
  targets.forEach((e, i) => {
    e.hp = 500; e.maxHp = 500;
    e.statuses = {}; e.state = "idle"; e.stateT = 0;
    e.flash = 0; e.barT = 0; e.aware = false;
    if (i === 0) return;
    const ox = 34 + i * 6, oy = i === 1 ? -16 : 18;
    if (walk(p.x + ox, p.y + oy)) { e.x = p.x + ox; e.y = p.y + oy; }
  });
  g.skills = [
    { id, cd: 0, total: A.SKILL_BY_ID[id].cd },
    { id: "sunder", cd: 0, total: A.SKILL_BY_ID.sunder.cd },
    { id: "aegis", cd: 0, total: A.SKILL_BY_ID.aegis.cd },
  ];
  A.renderSkillHud();
  A.updateSkillHud(true);
  return {
    placed, targets: targets.length,
    player: { x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp },
    target: { x: e0.x, y: e0.y, hp: e0.hp },
    casts: g.stats.skillsCast || 0,
  };
}

async function castOath(browser, id, hp = null) {
  const prep = await browser.eval(arrangeOath, { id, hp });
  if (prep.error) return { prep, after: null };
  const cast = await browser.eval(() => {
    const A = window.__ASHEN, g = A.game, p = g.player;
    const ok = A.tryCastSkill(0);
    return {
      ok, state: p.state, castId: p.castId, cd: g.skills[0].cd, total: g.skills[0].total,
      blasts: g.blasts.length, bolts: g.bolts.length, casts: g.stats.skillsCast,
      x: p.x, y: p.y, hp: p.hp, ward: p.ward,
    };
  });
  const after = await browser.eval(() => {
    const A = window.__ASHEN, g = A.game, p = g.player;
    const es = g.enemies.filter((e) => e.state !== "dying" && e.state !== "dead").slice(0, 3);
    return {
      player: { x: p.x, y: p.y, hp: p.hp, state: p.state, ward: p.ward, castId: p.castId },
      enemies: es.map((e) => ({
        hp: Math.round(e.hp), statuses: Object.keys(e.statuses || {}),
        burn: e.statuses && e.statuses.burn ? e.statuses.burn.stacks : 0,
        state: e.state, kx: Math.round(e.kx || 0), ky: Math.round(e.ky || 0),
      })),
      blasts: g.blasts.length, bolts: g.bolts.length,
      bigSlashes: g.slashes.filter((s) => s.big && s.life > 0).length,
      hitstop: g.hitstop, casts: g.stats.skillsCast,
      timers: [...document.querySelectorAll("#skills .skill-timer")].map((el) => el.textContent),
      sweeps: [...document.querySelectorAll("#skills .skill-sweep")].map((el) => el.style.height),
      ready: [...document.querySelectorAll("#skills .skill-slot")].map((el) => el.classList.contains("ready")),
    };
  });
  return { prep, cast, after };
}

/* ------------------------------- desktop ------------------------------- */
const b = await launch({ width: 1024, height: 640, port: 9450 });
try {
  await b.send("Page.navigate", { url: `${BASE}/` });
  await b.waitFor(() => window.__ASHEN && window.__ASHEN.game.mode === "title" && !!window.__ASHEN.images.knight, 20000, "title loads");
  await sleep(800);

  /* ---------------------------- title oath ledger ---------------------------- */
  const titleStart = await b.eval(() => {
    const q = (s) => document.querySelector(s);
    const r = (el) => { const x = el.getBoundingClientRect(); return { x: x.x, y: x.y, w: x.width, h: x.height, bottom: x.bottom, right: x.right }; };
    return {
      mode: window.__ASHEN.game.mode,
      panel: r(q("#vowmeta")), stage: r(q("#stage")),
      tabs: document.querySelectorAll("#vowmeta .vowtab").length,
      activeTab: q("#vowmeta .vowtab.active") && q("#vowmeta .vowtab.active").dataset.vowtab,
      oathHidden: q("#vowoath").classList.contains("hide"),
      count: q("#vowoathcount").textContent,
      cards: document.querySelectorAll("#vowcards .vowcard").length,
      slots: [...document.querySelectorAll("#vowslots .vowslot")].map((el) => el.textContent.trim()),
      overflowX: document.documentElement.scrollWidth - innerWidth,
    };
  });
  console.log("title:", titleStart);
  check(titleStart.mode === "title", "the keep opens on the title screen");
  check(titleStart.tabs === 2 && titleStart.activeTab === "ranks" && titleStart.oathHidden,
    "the vow ledger opens on its ranks tab");
  check(titleStart.count.trim() === "3 / 6", "three of six oaths are open from the start", titleStart.count);
  check(titleStart.cards === 6, "the oath tab offers six cards", String(titleStart.cards));
  check(titleStart.slots.length === 3 && /SUNDER/i.test(titleStart.slots[0]) && /EMBER/i.test(titleStart.slots[1]) &&
    /AEGIS/i.test(titleStart.slots[2]), "the default oath is Sunder, Ember Step and Aegis", JSON.stringify(titleStart.slots));
  check(titleStart.overflowX <= 0, "desktop title never scrolls sideways", String(titleStart.overflowX));
  check(titleStart.panel.bottom <= titleStart.stage.bottom + 1, "the vow ledger stays inside the stage",
    `${Math.round(titleStart.panel.bottom)} vs ${Math.round(titleStart.stage.bottom)}`);
  await b.screenshot(`${OUT}/s00-title-ranks.png`);

  await b.eval(() => document.querySelector('[data-vowtab="oaths"]').click());
  await sleep(200);
  const oathTab = await b.eval(() => {
    const q = (s) => document.querySelector(s);
    return {
      mode: window.__ASHEN.game.mode,
      active: q("#vowmeta .vowtab.active").dataset.vowtab,
      hidden: q("#vowoath").classList.contains("hide"),
      ranksHidden: q("#vowranks").classList.contains("hide"),
      slots: document.querySelectorAll("#vowslots .vowslot").length,
      cards: [...document.querySelectorAll("#vowcards .vowcard")].map((el) => ({
        id: el.dataset.skillbind, locked: el.classList.contains("locked"), bound: el.classList.contains("bound"),
        text: el.textContent.trim(),
      })),
      note: q("#vownote").textContent,
      focus: q("#vowslots .vowslot.focus") && q("#vowslots .vowslot.focus").dataset.oathslot,
    };
  });
  console.log("oath tab:", { mode: oathTab.mode, active: oathTab.active, slotCount: oathTab.slots, note: oathTab.note });
  check(oathTab.mode === "title", "switching tabs never starts a descent");
  check(oathTab.active === "oaths" && !oathTab.hidden && oathTab.ranksHidden, "the oaths tab reveals its panel");
  check(oathTab.slots === 3 && oathTab.cards.length === 6, "the panel shows three slots and six oaths");
  check(oathTab.cards.filter((c) => c.bound).length === 3, "three oath cards read as bound");
  check(oathTab.cards.find((c) => c.id === "frost_nova").locked &&
    /120/.test(oathTab.cards.find((c) => c.id === "frost_nova").text), "sealed oaths quote their soul price");
  check(oathTab.focus === "0", "the first oath slot holds focus");
  await b.screenshot(`${OUT}/s00b-title-oaths.png`);

  await b.eval(() => document.querySelector('[data-skillbind="frost_nova"]').click());
  await sleep(120);
  const poor = await b.eval(() => ({
    mode: window.__ASHEN.game.mode,
    souls: window.__ASHEN.metaCache.souls,
    open: window.__ASHEN.metaCache.skills.includes("frost_nova"),
    note: document.querySelector("#vownote").textContent,
  }));
  check(poor.mode === "title" && !poor.open, "a sealed oath cannot be bound without souls");
  check(/souls/i.test(poor.note), "the ledger explains the soul shortfall", poor.note);

  const unlocked = await b.eval(() => {
    const A = window.__ASHEN;
    A.metaCache.souls = 1000;
    A.renderMeta();
    document.querySelector('[data-skillbind="frost_nova"]').click();
    return {
      mode: window.__ASHEN.game.mode,
      souls: A.metaCache.souls,
      skills: A.metaCache.skills,
      oath: A.metaCache.oath,
      slotText: document.querySelector('[data-oathslot="0"]').textContent.trim(),
      cardText: document.querySelector('[data-skillbind="frost_nova"]').textContent.trim(),
      note: document.querySelector("#vownote").textContent,
      count: document.querySelector("#vowoathcount").textContent,
      stored: JSON.parse(localStorage.getItem("ashen-vow-meta-v1") || "{}"),
    };
  });
  console.log("unlock:", { souls: unlocked.souls, skills: unlocked.skills, oath: unlocked.oath, note: unlocked.note });
  check(unlocked.mode === "title", "unlocking an oath stays on the title screen");
  check(unlocked.souls === 880, "Frost Nova costs 120 souls", String(unlocked.souls));
  check(unlocked.skills.includes("frost_nova"), "the unlocked oath joins the roster");
  check(unlocked.oath[0] === "frost_nova", "the unlocked oath seats itself in the focused slot");
  check(/FROST NOVA/i.test(unlocked.slotText) && /FROST NOVA/i.test(unlocked.cardText), "slot and card both show Frost Nova");
  check(unlocked.count.trim() === "4 / 6", "the roster count rises to four of six", unlocked.count);
  check(/unsealed|sworn/i.test(unlocked.note), "the ledger confirms the new oath", unlocked.note);
  check(unlocked.stored && unlocked.stored.oath && unlocked.stored.oath[0] === "frost_nova" &&
    unlocked.stored.skills.includes("frost_nova"), "the oath is written to the meta save");

  const swapped = await b.eval(() => {
    const A = window.__ASHEN;
    document.querySelector('[data-oathslot="1"]').click();
    document.querySelector('[data-skillbind="sunder"]').click();
    return {
      oath: A.metaCache.oath,
      focus: document.querySelector("#vowslots .vowslot.focus").dataset.oathslot,
      note: document.querySelector("#vownote").textContent,
      stored: JSON.parse(localStorage.getItem("ashen-vow-meta-v1") || "{}"),
    };
  });
  console.log("swap:", swapped);
  check(swapped.focus === "1", "selecting a slot moves focus");
  check(swapped.oath.join(",") === "frost_nova,sunder,aegis", "binding a bound oath swaps the slots",
    JSON.stringify(swapped.oath));
  check(swapped.stored.oath.join(",") === "frost_nova,sunder,aegis", "the swapped oath persists");
  await b.screenshot(`${OUT}/s00c-title-swapped.png`);

  /* ---------------------------- run HUD ---------------------------- */
  await b.eval(() => document.getElementById("start").click());
  await b.waitFor(() => window.__ASHEN.game.mode === "play" && window.__ASHEN.game.run && window.__ASHEN.game.run.floor === 1, 6000, "descent starts");
  await sleep(700);
  const hud = await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    const q = (s) => document.querySelector(s);
    const r = (el) => { if (!el) return null; const x = el.getBoundingClientRect(); return { x: x.x, y: x.y, w: x.width, h: x.height, bottom: x.bottom, right: x.right }; };
    return {
      skills: g.skills.map((s) => ({ id: s.id, cd: s.cd, total: s.total })),
      slots: document.querySelectorAll("#skills .skill-slot").length,
      keys: [...document.querySelectorAll("#skills .skill-key")].map((el) => el.textContent),
      glyphs: [...document.querySelectorAll("#skills .skill-glyph")].map((el) => el.style.backgroundPosition),
      ready: [...document.querySelectorAll("#skills .skill-slot")].map((el) => el.classList.contains("ready")),
      bar: r(q("#skills")), vitals: r(q(".vitals")), minimap: r(q("#minimap")),
      touchCount: document.querySelectorAll("#touchSkills .touch-skill").length,
      overflowX: document.documentElement.scrollWidth - innerWidth,
    };
  });
  console.log("hud:", hud);
  check(hud.skills.map((s) => s.id).join(",") === "frost_nova,sunder,aegis",
    "the descent carries the sworn oath", JSON.stringify(hud.skills));
  check(hud.slots === 3 && hud.keys.join(",") === "1,2,3", "the HUD shows three keyed oath slots");
  check(hud.glyphs.every((g) => g && g !== "0% 0%"), "every oath slot draws its own icon", JSON.stringify(hud.glyphs));
  check(hud.ready.every(Boolean), "oaths open the descent ready");
  check(hud.touchCount === 3, "touch buttons are built for the oath bar");
  const barHitsMinimap = hud.bar && hud.minimap &&
    hud.bar.x < hud.minimap.right && hud.bar.right > hud.minimap.x &&
    hud.bar.y < hud.minimap.bottom && hud.bar.bottom > hud.minimap.y;
  check(hud.bar && hud.bar.y >= hud.vitals.bottom - 1 && !barHitsMinimap,
    "the desktop oath bar sits below the vitals and clears the minimap",
    JSON.stringify({ bar: hud.bar, vitals: hud.vitals, minimap: hud.minimap }));
  check(hud.overflowX <= 0, "the desktop HUD never scrolls sideways", String(hud.overflowX));
  await b.screenshot(`${OUT}/s01-run-hud.png`);

  /* ---------------------------- enter an enemy room ---------------------------- */
  const room = await b.eval(() => {
    const g = window.__ASHEN.game;
    const cur = g.roomId;
    const elite = g.run.floorPlan.rooms.find((r) => r.kind === "elite" && r.id !== cur);
    const fallback = g.run.floorPlan.rooms.find((r) => r.id !== cur && r.kind !== "start");
    return (elite || fallback || {}).id || null;
  });
  check(!!room, "floor one offers a room with foes");
  await b.eval((roomId) => {
    const A = window.__ASHEN, g = A.game;
    A.enterRoom(roomId, g.roomId);
  }, room);
  await b.waitFor(() => {
    const g = window.__ASHEN.game;
    return !g.transition && g.enemies.filter((e) => e.state !== "dying" && e.state !== "dead").length > 0;
  }, 8000, "enemy room settles");
  await sleep(250);
  await b.eval(() => { window.__ASHEN.game.player.invuln = 900; });

  /* ---------------------------- frost nova by key ---------------------------- */
  const frostPrep = await b.eval(arrangeOath, { id: "frost_nova", hp: null });
  console.log("frost prep:", frostPrep);
  check(frostPrep.placed && frostPrep.targets >= 1, "the knight can stand beside the foe", JSON.stringify(frostPrep));
  await b.key("Digit1", "1", 50, 49);
  await b.waitFor(() => window.__ASHEN.game.skills[0].cd > 0, 1500, "frost nova casts from key 1");
  await sleep(80);
  const frost = await b.eval(() => {
    const A = window.__ASHEN, g = A.game, p = g.player;
    const es = g.enemies.filter((e) => e.state !== "dying" && e.state !== "dead");
    return {
      state: p.state, castId: p.castId, cd: g.skills[0].cd, total: g.skills[0].total,
      blasts: g.blasts.length, casts: g.stats.skillsCast,
      chilled: es.filter((e) => e.statuses && e.statuses.chill).length,
      hurt: es.filter((e) => e.hp < 500).length,
      timer: document.querySelector("#skills .skill-timer").textContent,
      sweep: document.querySelector("#skills .skill-sweep").style.height,
      ready: document.querySelector("#skills .skill-slot").classList.contains("ready"),
    };
  });
  console.log("frost:", frost);
  check(frost.state === "cast" && frost.castId === "frost_nova", "frost nova locks the knight into its cast");
  check(Math.abs(frost.cd - 11) < 0.4 && frost.total === 11, "frost nova takes its eleven-second cooldown",
    `${frost.cd}/${frost.total}`);
  check(frost.casts === frostPrep.casts + 1, "the cast is counted on the end screen");
  check(frost.blasts >= 2, "frost nova erupts in rings", String(frost.blasts));
  check(frost.chilled >= 1 && frost.hurt >= 1, "nearby foes are chilled and wounded",
    JSON.stringify({ chilled: frost.chilled, hurt: frost.hurt }));
  between(parseInt(frost.sweep, 10), 90, 100, "the HUD sweeps most of the cooldown");
  check(frost.timer.length > 0 && !frost.ready,
    "the HUD prints the cooldown clock", JSON.stringify({ timer: frost.timer, sweep: frost.sweep }));
  await b.screenshot(`${OUT}/s02-frost-nova.png`);

  await sleep(360);
  const castsBefore = await b.eval(() => window.__ASHEN.game.stats.skillsCast);
  await b.key("Digit1", "1", 50, 49);
  await sleep(80);
  const denied = await b.eval(() => ({
    denied: document.querySelectorAll("#skills .skill-slot.denied").length,
    casts: window.__ASHEN.game.stats.skillsCast,
    state: window.__ASHEN.game.player.state,
  }));
  check(denied.denied === 1, "a cooling oath flashes its denial");
  check(denied.casts === castsBefore, "a cooling oath cannot be cast again", `${denied.casts} vs ${castsBefore}`);

  await b.eval(() => {
    const A = window.__ASHEN, g = A.game;
    g.skills[0].cd = 0.05;
    A.updateSkillHud(true);
  });
  await sleep(220);
  const readyAgain = await b.eval(() => ({
    ready: document.querySelector("#skills .skill-slot").classList.contains("ready"),
    timer: document.querySelector("#skills .skill-timer").textContent,
    sweep: document.querySelector("#skills .skill-sweep").style.height,
  }));
  check(readyAgain.ready && readyAgain.timer === "" && readyAgain.sweep === "0%",
    "the HUD opens the oath when its cooldown ends", JSON.stringify(readyAgain));

  /* ---------------------------- every oath lands ---------------------------- */
  const sunder = await castOath(b, "sunder");
  console.log("sunder:", sunder.cast, sunder.after && sunder.after.enemies);
  check(sunder.cast.ok && sunder.cast.state === "cast", "Sunder casts");
  check(sunder.after.bigSlashes >= 1 && sunder.after.blasts >= 1, "Sunder draws a wide slash and a ground ring");
  check(sunder.after.enemies.some((e) => e.hp < 500) && sunder.after.enemies.some((e) => e.statuses.includes("bleed")),
    "Sunder wounds and bleeds nearby foes", JSON.stringify(sunder.after.enemies));
  check(sunder.after.casts === sunder.prep.casts + 1 && sunder.cast.cd >= 7, "Sunder counts and cools down");

  const ember = await castOath(b, "ember_step");
  const moved = ember.after ? Math.hypot(ember.after.player.x - ember.prep.player.x, ember.after.player.y - ember.prep.player.y) : 0;
  console.log("ember:", { moved, enemies: ember.after && ember.after.enemies });
  check(ember.cast.ok && moved >= 30, "Ember Step carries the knight forward", moved.toFixed(1));
  check(ember.after.blasts >= 2 && ember.after.enemies.some((e) => e.statuses.includes("burn")),
    "Ember Step scorches the path", JSON.stringify(ember.after.enemies));

  const aegis = await castOath(b, "aegis");
  console.log("aegis:", aegis.cast, aegis.after && aegis.after.enemies);
  check(aegis.cast.ok && Math.abs(aegis.after.player.ward - 3.2) < 0.02, "Aegis raises a 3.2 second ward",
    String(aegis.after.player.ward));
  const wardBlock = await b.eval(() => {
    const A = window.__ASHEN, g = A.game, p = g.player;
    p.invuln = 0;
    const hp = p.hp, ward = p.ward;
    A.hurtPlayer(2, p.x + 20, p.y);
    return { hp, hpAfter: p.hp, ward, wardAfter: p.ward, invuln: p.invuln };
  });
  check(wardBlock.hpAfter === wardBlock.hp && wardBlock.wardAfter < wardBlock.ward && wardBlock.invuln > 0,
    "the ward turns aside a hit without spilling blood", JSON.stringify(wardBlock));
  check(aegis.after.enemies.some((e) => Math.abs(e.kx) + Math.abs(e.ky) > 10 || e.state === "hurt"),
    "Aegis staggers the nearby dark", JSON.stringify(aegis.after.enemies));
  await b.screenshot(`${OUT}/s03-aegis-ward.png`);

  const spark = await castOath(b, "chain_spark");
  console.log("spark:", spark.cast, spark.after && spark.after.enemies);
  check(spark.cast.ok && spark.after.bolts >= 1, "Chain Spark looses lightning", String(spark.after.bolts));
  check(spark.after.enemies.some((e) => e.statuses.includes("shock")) &&
    spark.after.enemies.filter((e) => e.hp < 500).length >= 2, "the bolt leaps across at least two foes",
    JSON.stringify(spark.after.enemies));
  await b.screenshot(`${OUT}/s04-chain-spark.png`);

  const blood = await castOath(b, "blood_rite", 10);
  console.log("blood:", blood.cast, blood.after && blood.after.player, blood.after && blood.after.enemies);
  check(blood.cast.ok && blood.after.player.hp >= 8 && blood.after.player.hp <= 10,
    "Blood Rite pays blood and drinks it back from the struck", String(blood.after.player.hp));
  check(blood.after.enemies.some((e) => e.statuses.includes("bleed")), "Blood Rite opens old wounds",
    JSON.stringify(blood.after.enemies));

  /* ---------------------------- status ticks + shock chain ---------------------------- */
  const statusSetup = await b.eval(() => {
    const A = window.__ASHEN, g = A.game, p = g.player;
    const es = g.enemies.filter((e) => e.state !== "dying" && e.state !== "dead");
    if (es.length < 2) return { error: "need two foes" };
    const e0 = es[0], e1 = es[1];
    p.invuln = 900;
    es.slice(0, 3).forEach((e) => {
      e.hp = 500; e.maxHp = 500; e.statuses = {};
      e.state = "idle"; e.stateT = 0; e.aware = false; e.flash = 0; e.barT = 0;
    });
    e1.x = e0.x + 26; e1.y = e0.y + 8;
    const group = es.slice(0, 3);
    group.forEach((e, i) => { e.qaTag = "qa-" + i; });
    A.applyStatus(e0, "burn", { stacks: 3 });
    A.applyStatus(e0, "chill", { stacks: 1 });
    A.applyStatus(e0, "shock", { stacks: 1 });
    return {
      tags: group.map((e) => e.qaTag), hp: group.map((e) => e.hp),
      burnStacks: e0.statuses.burn.stacks, statuses: Object.keys(e0.statuses),
    };
  });
  console.log("status setup:", statusSetup);
  check(!statusSetup.error && statusSetup.burnStacks === 3 && statusSetup.statuses.length >= 3,
    "burn, chill and shock ride the same foe");
  await sleep(220);
  await b.screenshot(`${OUT}/s05-status-pips.png`);
  await sleep(1300);
  const statusAfter = await b.eval(({ tags, hp }) => {
    const A = window.__ASHEN, g = A.game;
    const group = tags.map((tag) => g.enemies.find((e) => e.qaTag === tag));
    const drops = group.map((e, i) => Math.round(hp[i] - e.hp));
    const e0 = group[0];
    return {
      e0: { hp: Math.round(e0.hp), statuses: Object.keys(e0.statuses || {}), barT: e0.barT },
      others: group.slice(1).map((e, i) => ({
        drop: drops[i + 1], statuses: Object.keys(e.statuses || {}), hp: Math.round(e.hp),
      })),
      bolts: g.bolts.length,
      drops,
    };
  }, statusSetup);
  console.log("status after:", statusAfter);
  check(statusAfter.drops[0] >= 6, "three burn stacks sear the foe over a second", String(statusAfter.drops[0]));
  check(statusAfter.others.some((e) => e.drop >= 2), "shock leaps to a nearby foe",
    JSON.stringify(statusAfter.others));
  check(statusAfter.e0.barT > 0, "damage over time keeps the foe's health bar visible");

  await sleep(1400);
  const cleaned = await b.eval(() => ({
    blasts: window.__ASHEN.game.blasts.length,
    bolts: window.__ASHEN.game.bolts.length,
  }));
  check(cleaned.blasts === 0 && cleaned.bolts === 0, "skill vfx clear themselves", JSON.stringify(cleaned));

  check(b.errors.length === 0, "no console errors during the oath tour", b.errors.slice(0, 3).join(" | "));
} finally {
  await b.close();
}

/* ------------------------------- portrait ------------------------------- */
const phone = await launch({ width: 390, height: 844, port: 9452 });
try {
  await phone.send("Emulation.setDeviceMetricsOverride", {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
    screenOrientation: { type: "portraitPrimary", angle: 0 },
  });
  await phone.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await phone.send("Page.navigate", { url: `${BASE}/?touch=1` });
  await phone.waitFor(() => window.__ASHEN && window.__ASHEN.game.mode === "title" && !!window.__ASHEN.images.knight, 20000, "touch title loads");
  await sleep(900);

  const touchTitle = await phone.eval(() => {
    const q = (s) => document.querySelector(s);
    const r = (el) => { const x = el.getBoundingClientRect(); return { x: x.x, y: x.y, w: x.width, h: x.height, bottom: x.bottom, right: x.right }; };
    return {
      inner: [innerWidth, innerHeight],
      touch: document.body.classList.contains("touch"),
      panel: r(q("#vowmeta")), start: r(q("#start")), stage: r(q("#stage")),
      tab: r(q('[data-vowtab="oaths"]')),
      cards: document.querySelectorAll("#vowcards .vowcard").length,
      columns: getComputedStyle(q("#vowcards")).gridTemplateColumns.split(" ").length,
      overflowX: document.documentElement.scrollWidth - innerWidth,
      mode: window.__ASHEN.game.mode,
    };
  });
  console.log("touch title:", touchTitle);
  check(touchTitle.touch && touchTitle.mode === "title", "the phone opens on the touch title");
  check(touchTitle.overflowX <= 0, "portrait title never scrolls sideways", String(touchTitle.overflowX));
  check(touchTitle.panel.right <= touchTitle.inner[0] + 1 && touchTitle.panel.x >= -1,
    "the oath ledger fits the portrait width", JSON.stringify(touchTitle.panel));
  check(touchTitle.start && touchTitle.start.bottom <= touchTitle.inner[1] + 1 && touchTitle.start.y >= 0,
    "the descent button stays on screen", JSON.stringify(touchTitle.start));
  check(touchTitle.cards === 6 && touchTitle.columns === 3, "portrait oath cards form a three-column grid",
    `${touchTitle.cards} cards / ${touchTitle.columns} columns`);

  await phone.tap(touchTitle.tab.x + touchTitle.tab.w / 2, touchTitle.tab.y + touchTitle.tab.h / 2);
  await sleep(350);
  const touchOath = await phone.eval(() => {
    const q = (s) => document.querySelector(s);
    return {
      mode: window.__ASHEN.game.mode,
      hidden: q("#vowoath").classList.contains("hide"),
      active: q("#vowmeta .vowtab.active").dataset.vowtab,
      slots: document.querySelectorAll("#vowslots .vowslot").length,
      overflowX: document.documentElement.scrollWidth - innerWidth,
    };
  });
  check(touchOath.mode === "title" && touchOath.active === "oaths" && !touchOath.hidden,
    "tapping the oaths tab opens the ledger on the phone", JSON.stringify(touchOath));
  const startAfterTab = await phone.eval(() => {
    const r = document.getElementById("start").getBoundingClientRect();
    return { y: r.y, bottom: r.bottom, h: r.height };
  });
  check(startAfterTab.y >= 0 && startAfterTab.bottom <= 844 + 1,
    "the descent button stays reachable with the oath ledger open", JSON.stringify(startAfterTab));
  await phone.screenshot(`${OUT}/s10-touch-title-oaths.png`, true);

  const frostPoint = await phone.eval(() => {
    const A = window.__ASHEN;
    A.metaCache.souls = 1000;
    A.renderMeta();
    const el = document.querySelector('[data-skillbind="frost_nova"]');
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await phone.tap(frostPoint.x, frostPoint.y);
  await sleep(400);
  const touchBind = await phone.eval(() => ({
    mode: window.__ASHEN.game.mode,
    oath: window.__ASHEN.metaCache.oath,
    souls: window.__ASHEN.metaCache.souls,
    note: document.querySelector("#vownote").textContent,
  }));
  console.log("touch bind:", touchBind);
  check(touchBind.mode === "title" && touchBind.oath[0] === "frost_nova" && touchBind.souls === 880,
    "tapping an oath card binds it on the phone", JSON.stringify(touchBind));

  const startPoint = await phone.eval(() => {
    const r = document.getElementById("start").getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await phone.tap(startPoint.x, startPoint.y);
  await phone.waitFor(() => window.__ASHEN.game.mode === "play", 6000, "touch descent starts");
  await sleep(700);
  await phone.eval(() => { window.__ASHEN.game.player.invuln = 900; });

  const touchHud = await phone.eval(() => {
    const q = (s) => document.querySelector(s);
    const r = (el) => { if (!el) return null; const x = el.getBoundingClientRect(); return { x: x.x, y: x.y, w: x.width, h: x.height, bottom: x.bottom, right: x.right }; };
    return {
      inner: [innerWidth, innerHeight],
      mode: window.__ASHEN.game.mode,
      skills: window.__ASHEN.game.skills.map((s) => s.id),
      row: r(q("#touchSkills")), cluster: r(q(".action-cluster")),
      buttons: [...document.querySelectorAll("#touchSkills .touch-skill")].map(r),
      desktopBar: getComputedStyle(q("#skills")).display,
      touchBar: getComputedStyle(q("#touchSkills")).display,
      gear: r(q("#gearstrip")), minimap: r(q("#minimap")),
      overflowX: document.documentElement.scrollWidth - innerWidth,
    };
  });
  console.log("touch hud:", JSON.stringify(touchHud));
  check(touchHud.mode === "play" && touchHud.skills[0] === "frost_nova", "the phone carries the sworn oath");
  check(touchHud.desktopBar === "none" && touchHud.touchBar === "flex", "touch uses the thumb oath bar");
  check(touchHud.buttons.length === 3 && touchHud.buttons.every((r) => r.w >= 40 && r.h >= 40 && r.right <= touchHud.inner[0] + 1),
    "three thumb-sized oath buttons sit inside the viewport", JSON.stringify(touchHud.buttons));
  check(touchHud.row && touchHud.cluster && touchHud.row.bottom <= touchHud.cluster.y - 2,
    "the oath row clears the strike cluster", JSON.stringify({ row: touchHud.row, cluster: touchHud.cluster }));
  const hitsGear = touchHud.row && touchHud.gear &&
    touchHud.row.x < touchHud.gear.right && touchHud.row.right > touchHud.gear.x &&
    touchHud.row.y < touchHud.gear.bottom && touchHud.row.bottom > touchHud.gear.y;
  check(!hitsGear, "the oath row never covers the gear strip");
  check(touchHud.overflowX <= 0, "portrait HUD never scrolls sideways", String(touchHud.overflowX));
  await phone.screenshot(`${OUT}/s10b-touch-hud.png`, true);

  const room = await phone.eval(() => {
    const g = window.__ASHEN.game;
    const cur = g.roomId;
    const elite = g.run.floorPlan.rooms.find((r) => r.kind === "elite" && r.id !== cur);
    const fallback = g.run.floorPlan.rooms.find((r) => r.id !== cur && r.kind !== "start");
    return (elite || fallback || {}).id || null;
  });
  await phone.eval((roomId) => {
    const A = window.__ASHEN, g = A.game;
    A.enterRoom(roomId, g.roomId);
  }, room);
  await phone.waitFor(() => {
    const g = window.__ASHEN.game;
    return !g.transition && g.enemies.filter((e) => e.state !== "dying" && e.state !== "dead").length > 0;
  }, 8000, "touch enemy room settles");
  await sleep(250);
  const prep = await phone.eval(arrangeOath, { id: "frost_nova", hp: null });
  check(prep.placed && prep.targets >= 1, "the phone knight stands beside a foe", JSON.stringify(prep));
  const frostBtn = await phone.eval(() => {
    const r = document.querySelector('#touchSkills .touch-skill[data-slot="0"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await phone.tap(frostBtn.x, frostBtn.y);
  await phone.waitFor(() => window.__ASHEN.game.skills[0].cd > 0, 1500, "touch oath casts");
  await sleep(80);
  const touchCast = await phone.eval(() => {
    const g = window.__ASHEN.game;
    const btn = document.querySelector('#touchSkills .touch-skill[data-slot="0"]');
    return {
      state: g.player.state, castId: g.player.castId, cd: g.skills[0].cd,
      blasts: g.blasts.length, casts: g.stats.skillsCast,
      timer: btn.querySelector(".skill-timer").textContent,
      sweep: btn.querySelector(".skill-sweep").style.height,
      ready: btn.classList.contains("ready"),
      chilled: g.enemies.filter((e) => e.statuses && e.statuses.chill).length,
    };
  });
  console.log("touch cast:", touchCast);
  check(touchCast.state === "cast" && touchCast.castId === "frost_nova", "tapping the oath button casts it");
  check(touchCast.cd > 10 && touchCast.blasts >= 2 && touchCast.chilled >= 1,
    "the phone cast erupts and chills", JSON.stringify(touchCast));
  between(parseInt(touchCast.sweep, 10), 90, 100, "the thumb button sweeps the cooldown");
  check(touchCast.timer.length > 0 && !touchCast.ready,
    "the thumb button prints its cooldown clock", JSON.stringify({ timer: touchCast.timer, sweep: touchCast.sweep }));
  await phone.screenshot(`${OUT}/s11-touch-cast.png`, true);

  await sleep(380);
  const castsBefore = await phone.eval(() => window.__ASHEN.game.stats.skillsCast);
  await phone.tap(frostBtn.x, frostBtn.y);
  await sleep(80);
  const touchDenied = await phone.eval(() => ({
    denied: document.querySelectorAll("#touchSkills .touch-skill.denied").length,
    casts: window.__ASHEN.game.stats.skillsCast,
  }));
  check(touchDenied.denied === 1 && touchDenied.casts === castsBefore,
    "a cooling thumb oath refuses the tap", JSON.stringify(touchDenied));

  check(phone.errors.length === 0, "no console errors in the portrait oath tour", phone.errors.slice(0, 3).join(" | "));
} finally {
  await phone.close();
}

if (failures.length) {
  console.error(`\nSKILLS QA FAILED — ${failures.length} check(s).`);
  for (const f of failures) console.error("  ✗", f);
  process.exit(1);
}
console.log("\nSKILLS QA PASSED");
