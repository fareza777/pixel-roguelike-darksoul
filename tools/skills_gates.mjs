// Automated gates for oaths: skill data, oath binding, cooldowns and status math.
// Run: node tools/skills_gates.mjs
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  SKILLS, SKILL_BY_ID, SKILL_SLOTS, SKILL_KEYS, STARTER_SKILLS,
  STATUS_DEFS, BOSS_STATUS_SCALE, skillById, defaultUnlocked, unlockedSkills,
  normalizeOath, bindOath, isUnlocked, skillCooldown, skillDamage,
  applyStatus, advanceStatuses, statusSlow, hasStatus,
} from "../game/js/skills.mjs";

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

const HEX = /^#[0-9a-f]{6}$/i;
const ALL = SKILLS.map((s) => s.id);

/* ------------------------------ skill roster ------------------------------ */
eq(SKILL_SLOTS, 3, "three oath slots");
eq(SKILL_KEYS, ["1", "2", "3"], "oath slots bind to 1-3");
eq(SKILLS.length, 6, "six oaths are defined");
eq(new Set(ALL).size, SKILLS.length, "oath ids are unique");
eq(STARTER_SKILLS, ["sunder", "ember_step", "aegis"], "three starter oaths");
ok(STARTER_SKILLS.length <= SKILL_SLOTS, "starters fit in the default oath");
eq(Object.keys(SKILL_BY_ID).length, SKILLS.length, "skill index covers every oath");

for (const def of SKILLS) {
  ok(def.id === def.id.toLowerCase() && /^[a-z_]+$/.test(def.id), `${def.id} is a snake-case id`);
  ok(SKILL_BY_ID[def.id] === def, `${def.id} is indexed by id`);
  ok(typeof def.name === "string" && def.name.length >= 4, `${def.id} has a name`);
  ok(typeof def.short === "string" && def.short.length >= 3 && def.short === def.short.toUpperCase(), `${def.id} has a HUD short name`);
  ok(def.blurb.length >= 24, `${def.id} has a title-screen blurb`);
  ok(def.desc.length >= 40, `${def.id} has a full description`);
  ok(HEX.test(def.color), `${def.id} has a hex color`);
  between(def.icon, 0, 15, `${def.id} uses an icon inside the sheet`);
  between(def.cost, 0, 999, `${def.id} soul cost is sane`);
  between(def.cd, 5, 20, `${def.id} cooldown in 5..20s`);
  between(def.cast, 0.1, 0.5, `${def.id} cast lock in 0.1..0.5s`);
  if (def.starter) eq(def.cost, 0, `${def.id} starter is free`);
  if (!def.starter) ok(def.cost > 0, `${def.id} unlockable oath costs souls`);
  if (def.status) {
    const st = STATUS_DEFS[def.status];
    ok(!!st, `${def.id} applies a defined status (${def.status})`);
    if (st) ok(HEX.test(st.color) && HEX.test(st.ink), `${def.id} status has a two-tone palette`);
  }
}
eq(SKILLS.filter((s) => s.starter).length, 3, "exactly three oaths ride from the start");
eq(new Set(SKILLS.map((s) => s.icon)).size, SKILLS.length, "every oath draws a distinct glyph");
const unlockCosts = SKILLS.filter((s) => !s.starter).map((s) => s.cost);
ok(unlockCosts.every((c, i) => i === 0 || c > unlockCosts[i - 1]), "unlock costs climb with power");

const sunder = skillById("sunder");
ok(sunder && sunder.range >= 70 && sunder.arc >= 2, "Sunder is a wide cleave");
ok(sunder && sunder.base >= 20 && sunder.status === "bleed", "Sunder wounds and bleeds");
const ember = skillById("ember_step");
ok(ember && ember.distance >= 50 && ember.radius >= 24, "Ember Step lunges through a burning path");
ok(ember && ember.base >= 12 && ember.status === "burn", "Ember Step leaves foes burning");
const aegis = skillById("aegis");
ok(aegis && aegis.ward >= 2.5, "Aegis grants a lasting ward");
ok(aegis && aegis.radius >= 40 && aegis.stagger >= 20, "Aegis clears and staggers nearby foes");
const frost = skillById("frost_nova");
ok(frost && frost.radius >= 80 && frost.status === "chill", "Frost Nova chills a wide ring");
const spark = skillById("chain_spark");
ok(spark && spark.targets >= 3 && spark.range >= 120 && spark.status === "shock", "Chain Spark leaps across three foes");
const blood = skillById("blood_rite");
ok(blood && blood.costHearts >= 2 && blood.healHearts >= 1 && blood.maxHealHearts >= 2, "Blood Rite trades hearts for wrath");
ok(blood && blood.radius >= 70 && blood.status === "bleed", "Blood Rite bleeds a wide ring");

/* ------------------------------ status roster ------------------------------ */
eq(Object.keys(STATUS_DEFS).sort(), ["bleed", "burn", "chill", "shock"], "four status families");
for (const [id, def] of Object.entries(STATUS_DEFS)) {
  eq(def.id, id, `${id} status id matches its key`);
  ok(def.name && def.short && def.desc.length >= 32, `${id} carries name, short and description`);
  ok(HEX.test(def.color) && HEX.test(def.ink), `${id} has a readable palette`);
  between(def.dur, 2, 4, `${id} lasts 2..4s`);
  between(def.maxStacks, 1, 3, `${id} stacks 1..3 times`);
}
ok(STATUS_DEFS.burn.tick > 0 && STATUS_DEFS.burn.dmg >= 1, "burn ticks damage over time");
ok(STATUS_DEFS.burn.maxStacks === 3, "burn stacks three deep");
ok(STATUS_DEFS.bleed.tick > 0 && STATUS_DEFS.bleed.dmg >= 1, "bleed ticks damage over time");
ok(STATUS_DEFS.chill.slow > 0 && STATUS_DEFS.chill.slow < 1, "chill slows movement");
ok(STATUS_DEFS.shock.zap > 0 && STATUS_DEFS.shock.chainDmg >= 1 && STATUS_DEFS.shock.chainRadius >= 50, "shock zaps nearby foes");
eq(BOSS_STATUS_SCALE, 0.6, "bosses shed statuses 40% faster");

/* ------------------------------ unlock + oath ------------------------------ */
eq(defaultUnlocked(), ["sunder", "ember_step", "aegis"], "default oath opens with the starters");
eq(unlockedSkills(null), defaultUnlocked(), "null unlocks fall back to starters");
eq(unlockedSkills(["bogus", "frost_nova", "frost_nova"]), ["sunder", "ember_step", "aegis", "frost_nova"],
  "unlocks stay unique, canonical and include starters");
eq(unlockedSkills(SKILLS.map((s) => s.id)), ALL, "all oaths can be open");
ok(isUnlocked("frost_nova", ["frost_nova"]), "isUnlocked sees an unlocked oath");
ok(!isUnlocked("blood_rite", ["frost_nova"]), "isUnlocked rejects a sealed oath");

eq(normalizeOath([], defaultUnlocked()), STARTER_SKILLS, "an empty oath fills with starters");
eq(normalizeOath(null, defaultUnlocked()), STARTER_SKILLS, "a null oath fills with starters");
eq(normalizeOath(["aegis", "sunder"], defaultUnlocked()), ["aegis", "sunder", "ember_step"],
  "chosen oaths keep their order and fill to three");
eq(normalizeOath(["sunder", "sunder", "ember_step", "aegis"], defaultUnlocked()), ["sunder", "ember_step", "aegis"],
  "duplicates cannot fill two slots");
eq(normalizeOath(["blood_rite", "ember_step"], ["ember_step", "aegis", "sunder"]), ["ember_step", "sunder", "aegis"],
  "sealed oaths are replaced by open ones");
eq(normalizeOath(ALL, ALL).length, SKILL_SLOTS, "an overfull oath clips to three slots");
eq(normalizeOath(["nonsense"], defaultUnlocked()), STARTER_SKILLS, "unknown oath ids are ignored");

eq(bindOath(["sunder", "ember_step", "aegis"], ALL, 0, "frost_nova"), ["frost_nova", "ember_step", "aegis"],
  "binding an unbound oath takes the slot");
eq(bindOath(["sunder", "ember_step", "aegis"], ALL, 0, "ember_step"), ["ember_step", "sunder", "aegis"],
  "binding an oath already in another slot swaps the two");
eq(bindOath(["sunder", "ember_step", "aegis"], ALL, 1, "ember_step"), ["sunder", "ember_step", "aegis"],
  "rebinding the same oath is a no-op");
eq(bindOath(["sunder", "ember_step", "aegis"], defaultUnlocked(), 0, "blood_rite"), ["sunder", "ember_step", "aegis"],
  "a sealed oath cannot be bound");
eq(bindOath(["sunder", "ember_step", "aegis"], ALL, 3, "frost_nova"), ["sunder", "ember_step", "aegis"],
  "a slot outside 0..2 is rejected");
eq(bindOath(["sunder", "ember_step", "aegis"], ALL, -1, "frost_nova"), ["sunder", "ember_step", "aegis"],
  "a negative slot is rejected");
for (const slot of [0, 1, 2]) {
  for (const id of ALL) {
    const next = bindOath(["sunder", "ember_step", "aegis"], ALL, slot, id);
    eq(next.length, SKILL_SLOTS, `binding ${id} to ${slot} keeps three slots`);
    eq(new Set(next).size, SKILL_SLOTS, `binding ${id} to ${slot} keeps them unique`);
    eq(next[slot], id, `binding ${id} to ${slot} seats it there`);
  }
}

/* ------------------------------ cooldowns/damage ------------------------------ */
eq(skillCooldown(null), 0, "a missing oath has no cooldown");
eq(skillCooldown(sunder, 0), sunder.cd, "zero haste keeps the base cooldown");
eq(skillCooldown(sunder, 50), sunder.cd / 2, "max haste halves the cooldown");
eq(skillCooldown(sunder, -20), sunder.cd, "negative haste is ignored");
eq(skillCooldown(sunder, 900), sunder.cd / 2, "haste clamps at 50%");
for (const def of SKILLS) {
  ok(skillCooldown(def, 50) >= 2.5, `${def.id} can never drop under 2.5s`);
  ok(skillCooldown(def, 50) <= def.cd, `${def.id} haste never lengthens its cooldown`);
}

eq(skillDamage(20), 20, "base damage with no stats");
eq(skillDamage(20, { power: 10 }), 35, "power adds 1.5 damage per point");
eq(skillDamage(20, { edge: 50 }), 30, "edge adds a percentage");
eq(skillDamage(20, { power: 10, edge: 50 }), 53, "power and edge stack");
eq(skillDamage(20, {}, 1.5), 30, "meta damage multiplies the result");
eq(skillDamage(20, { power: -50, edge: -50 }), 20, "negative stats are ignored");
eq(skillDamage(0), 1, "skills always deal at least one damage");

/* ------------------------------ status engine ------------------------------ */
function simulate(id, opts = {}, seconds = 6, step = 1 / 60) {
  const holder = { statuses: {} };
  const first = applyStatus(holder, id, opts);
  const initialT = first ? first.t : 0;
  const events = [];
  let t = 0;
  while (t < seconds) {
    const dt = Math.min(step, seconds - t);
    t += dt;
    for (const ev of advanceStatuses(holder, dt)) events.push({ ...ev, t });
    if (!holder.statuses[id]) break;
  }
  return { holder, first, initialT, events };
}

const burn = simulate("burn");
eq(burn.events.filter((e) => e.type === "damage").length, 6, "burn ticks six times over three seconds");
eq(burn.events.filter((e) => e.type === "end").length, 1, "burn ends exactly once");
ok(burn.events.filter((e) => e.type === "damage").every((e) => e.dmg === 1), "one burn stack deals one damage");
ok(burn.events.every((e) => e.status === "burn"), "burn events carry their status id");
ok(burn.events.some((e) => e.type === "end") && !burn.holder.statuses.burn, "burn is removed when it ends");

const burn3 = simulate("burn", { stacks: 5 }, 1.1);
eq(burn3.first.stacks, 3, "burn caps at three stacks");
eq(burn3.events.filter((e) => e.type === "damage").map((e) => e.dmg), [3, 3], "three stacks tick three damage");
const burnBoss = simulate("burn", { boss: true, stacks: 5 });
eq(burnBoss.first.stacks, 2, "boss burn caps at two stacks");
between(burnBoss.initialT, BOSS_STATUS_SCALE * STATUS_DEFS.burn.dur - 0.02, BOSS_STATUS_SCALE * STATUS_DEFS.burn.dur + 0.02,
  "boss burn is shortened by the boss scale");
eq(burnBoss.events.filter((e) => e.type === "damage").length, 3, "boss burn fits three ticks into its shorter life");
eq(burnBoss.events.filter((e) => e.type === "damage").reduce((n, e) => n + e.dmg, 0), 6, "boss burn deals six total");

const bleed = simulate("bleed");
eq(bleed.events.filter((e) => e.type === "damage").length, 4, "bleed ticks four times before closing");
ok(bleed.events.filter((e) => e.type === "damage").every((e) => e.dmg === 1), "bleed deals one damage a tick");
eq(bleed.events.filter((e) => e.type === "end").length, 1, "bleed closes exactly once");

const chill = simulate("chill");
eq(chill.events.filter((e) => e.type === "damage").length, 0, "chill deals no direct damage");
eq(chill.events.filter((e) => e.type === "end").length, 1, "chill thaws exactly once");
eq(chill.holder.statuses.chill, undefined, "chill clears when it thaws");

const shock = simulate("shock");
eq(shock.events.filter((e) => e.type === "zap").length, 3, "shock zaps three times over three seconds");
ok(shock.events.filter((e) => e.type === "zap").every((e) => e.dmg === STATUS_DEFS.shock.chainDmg), "shock zaps carry chain damage");
ok(shock.events.filter((e) => e.type === "zap").every((e) => e.radius === STATUS_DEFS.shock.chainRadius), "shock zaps carry their chain radius");

const holder = { statuses: {} };
eq(statusSlow(holder), 1, "no statuses means full speed");
applyStatus(holder, "chill");
eq(statusSlow(holder), STATUS_DEFS.chill.slow, "chill slows movement");
applyStatus(holder, "burn");
eq(statusSlow(holder), STATUS_DEFS.chill.slow, "burn does not change the slow");
advanceStatuses(holder, STATUS_DEFS.chill.dur + 0.01);
ok(!hasStatus(holder, "chill"), "hasStatus expires with the status");
ok(hasStatus(holder, "burn"), "other statuses survive a chill expiring");
eq(statusSlow(holder), 1, "speed returns when chill thaws");

const refreshed = { statuses: {} };
applyStatus(refreshed, "bleed");
advanceStatuses(refreshed, 2.5);
ok(refreshed.statuses.bleed.t < STATUS_DEFS.bleed.dur, "a status drains over time");
applyStatus(refreshed, "bleed");
eq(refreshed.statuses.bleed.t, STATUS_DEFS.bleed.dur, "reapplying refreshes the full duration");
eq(refreshed.statuses.bleed.stacks, 1, "bleed does not stack");

const emptyEvents = advanceStatuses({ statuses: {} }, 1);
eq(emptyEvents, [], "advancing no statuses emits nothing");
eq(advanceStatuses(null, 1), [], "advancing a missing holder is safe");
eq(advanceStatuses({ statuses: {} }, 0), [], "zero dt emits nothing");
eq(applyStatus(null, "burn"), null, "applying to a missing holder is safe");
eq(applyStatus({ statuses: {} }, "bogus"), null, "applying an unknown status is safe");

/* ------------------------------ source integration ------------------------------ */
const root = resolve(".");
const game = readFileSync(resolve(root, "game/js/game.mjs"), "utf8");
const html = readFileSync(resolve(root, "game/index.html"), "utf8");
const css = readFileSync(resolve(root, "game/style.css"), "utf8");
const touchCss = readFileSync(resolve(root, "game/touch.css"), "utf8");

ok(/from "\.\/skills\.mjs"/.test(game), "game imports the skills module");
for (const name of ["tryCastSkill", "castSunder", "castEmberStep", "castAegis", "castFrostNova", "castChainSpark", "castBloodRite",
  "updateEnemyStatuses", "statusTickDamage", "drawBlasts", "drawBolts", "spawnBolt"]) {
  ok(new RegExp(`function ${name}\\(`).test(game), `game defines ${name}`);
}
ok(/initSkillsForRun\(\)/.test(game) && /function initSkillsForRun/.test(game), "a run initialises its oath bar");
ok(/renderSkillHud\(\)/.test(game) && /updateSkillHud\(/.test(game), "the oath bar renders and updates");
ok(/if \(input\.skill >= 0\)/.test(game), "the player consumes skill input");
ok(/Digit1/.test(game) && /Digit2/.test(game) && /Digit3/.test(game), "keys 1-3 map to oath slots");
ok(/Numpad1/.test(game) && /Numpad3/.test(game), "numpad 1-3 also casts oaths");
ok(/touchSkills/.test(game) && /dataset\.slot/.test(game), "touch buttons feed the oath slots");
ok(/updateEnemyStatuses\(dt\)/.test(game), "enemies advance their statuses");
ok(/statusSlow\(ent\)/.test(game), "enemy movement respects chill");
ok(/p\.ward > 0/.test(game) && /p\.ward = def\.ward/.test(game), "Aegis tracks a player ward");
ok(/e\.statuses/.test(game), "enemies carry live statuses");
ok(/BOSS_STATUS_SCALE|boss: !!/.test(game) && /boss\)/.test(game), "bosses apply status scaling");
ok(/data-vowtab/.test(game) && /data-oathslot/.test(game) && /data-skillbind/.test(game), "title oath panel is wired");
ok(/chooseOathSkill/.test(game) && /bindOath/.test(game) && /saveMeta\(\)/.test(game), "oath choices persist to the meta save");
ok(/updateSkillFx\(dt\)/.test(game), "skill vfx are advanced each frame");
ok(/drawBlasts\(\);/.test(game) && /drawBolts\(\);/.test(game), "skill vfx are drawn in the world");
ok(/skillsCast/.test(game) && /Oaths Sworn/.test(game), "the end screen counts sworn oaths");
ok(/window\.__ASHEN[\s\S]*SKILLS[\s\S]*tryCastSkill/.test(game), "QA harness can reach oath internals");

ok(html.includes('id="skills"') && html.includes('id="touchSkills"'), "HUD hosts desktop and touch oath bars");
ok(html.includes('id="vowmeta"') && html.includes('id="vowoath"'), "title screen hosts the oath ledger");
ok(html.includes('data-vowtab="ranks"') && html.includes('data-vowtab="oaths"'), "title ledger has ranks and oaths tabs");
ok(html.includes("1-3") && /Oaths/.test(html), "the controls hint mentions oaths");

ok(css.includes(".skill-slot") && css.includes(".skill-sweep") && css.includes(".skill-timer"), "desktop oath bar is styled");
ok(css.includes(".vowcard") && css.includes(".vowslot") && css.includes(".vowtab"), "title oath ledger is styled");
ok(touchCss.includes(".touch-skills") && touchCss.includes(".touch-skill"), "touch oath buttons are styled");
ok(/body\.touch \.skills \{ display: none; \}/.test(touchCss), "desktop oath bar hides on touch");

/* --------------------------------- report --------------------------------- */
const dmg = { burn: burn.events.reduce((n, e) => n + (e.dmg || 0), 0), bleed: bleed.events.reduce((n, e) => n + (e.dmg || 0), 0) };
console.log("== ASHEN VOW — OATHS & STATUS GATES ==");
for (const def of SKILLS) {
  console.log(`${def.id.padEnd(12)} cd ${String(def.cd).padStart(2)}s  cast ${def.cast}s  base ${String(def.base || 0).padStart(2)}  ${def.status || "-"}`);
}
console.log("-".repeat(78));
console.log(`statuses ${Object.keys(STATUS_DEFS).join(", ")} · burn ${dmg.burn} dmg · bleed ${dmg.bleed} dmg · checks ${checks}`);
if (failures.length) {
  console.error(`\nFAILED ${failures.length} gate(s):`);
  for (const f of failures) console.error(" - " + f);
  process.exitCode = 1;
} else {
  console.log(`\nPASS — ${checks} automated gates green.`);
}
