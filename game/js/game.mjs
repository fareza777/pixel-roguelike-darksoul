// Ashen Vow — a hand-drawn roguelike vertical slice.
import {
  TILE, VIEW_W, VIEW_H, START_ROOM, START_TILE, RELICS, SIGILS,
  ROOMS, ROOM_BY_ID, roomById, doorAt, spawnFeet, doorInward,
} from "./level.mjs";
import {
  EXPEDITION_FLOORS, BIOMES, HAZARD_DEFS, hazardPhase, generateFloor,
  META_UPGRADES, rankCost, metaBonus,
} from "./expedition.mjs";
import {
  RARITIES, SLOT_IDS, SLOT_NAMES, STATS, gearTotals,
  rollItem, makeRng, chestItem, starterGear, itemStats, statLine,
  itemScore, salvageSouls, setPieces, setProgress, itemSet,
} from "./loot.mjs";
import * as Loot from "./loot.mjs";
import {
  SKILLS, SKILL_BY_ID, SKILL_SLOTS, SKILL_KEYS, STARTER_SKILLS,
  STATUS_DEFS, skillById, defaultUnlocked, unlockedSkills, normalizeOath, bindOath,
  skillCooldown, skillDamage, applyStatus, advanceStatuses, statusSlow, hasStatus,
} from "./skills.mjs";
import { DungeonAudio } from "./audio.mjs";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d", { alpha: false });
canvas.width = VIEW_W;
canvas.height = VIEW_H;
ctx.imageSmoothingEnabled = false;

const lightCanvas = document.createElement("canvas");
lightCanvas.width = VIEW_W / 2;
lightCanvas.height = VIEW_H / 2;
const lctx = lightCanvas.getContext("2d");
lctx.imageSmoothingEnabled = true;

const glowCanvas = document.createElement("canvas");
glowCanvas.width = VIEW_W / 2;
glowCanvas.height = VIEW_H / 2;
const glowCtx = glowCanvas.getContext("2d");
glowCtx.imageSmoothingEnabled = true;

let viewW = VIEW_W;
let viewH = VIEW_H;
let portraitView = false;

const stage = document.getElementById("stage");
const hudEl = document.getElementById("hud");
const titleEl = document.getElementById("title");
const pauseEl = document.getElementById("pause");
const endEl = document.getElementById("end");

const ui = {
  hearts: document.getElementById("hearts"),
  dashfill: document.getElementById("dashfill"),
  dashrow: document.getElementById("dash"),
  sigils: document.getElementById("sigils"),
  relics: document.getElementById("relics"),
  gearstrip: document.getElementById("gearstrip"),
  pausegear: document.getElementById("pausegear"),
  souls: document.getElementById("soulcount"),
  minimap: document.getElementById("minimap"),
  roomcard: document.getElementById("roomcard"),
  roomeyebrow: document.getElementById("roomeyebrow"),
  roomname: document.getElementById("roomname"),
  roomsub: document.getElementById("roomsub"),
  floorbar: document.getElementById("floorbar"),
  floornum: document.getElementById("floornum"),
  floorfill: document.getElementById("floorfill"),
  floorbiome: document.getElementById("floorbiome"),
  prompt: document.getElementById("prompt"),
  toast: document.getElementById("toast"),
  toasticon: document.getElementById("toasticon"),
  toasttitle: document.getElementById("toasttitle"),
  toastdesc: document.getElementById("toastdesc"),
  bossbar: document.getElementById("bossbar"),
  bossname: document.getElementById("bossname"),
  bossfill: document.getElementById("bossfill"),
  hint: document.getElementById("hint"),
  endscreen: document.getElementById("end"),
  endeyebrow: document.getElementById("endeyebrow"),
  endtitle: document.getElementById("endtitle"),
  endtext: document.getElementById("endtext"),
  endstats: document.getElementById("endstats"),
  endprompt: document.getElementById("endprompt"),
  pauseRelics: document.getElementById("pauserelics"),
  loading: document.getElementById("loading"),
  ledger: document.getElementById("ledger"),
  ledgerGrid: document.getElementById("ledgerGrid"),
  ledgerRelicCount: document.getElementById("ledgerRelicCount"),
  ledgerRelicNote: document.getElementById("ledgerRelicNote"),
  ledgerRelics: document.getElementById("ledgerRelics"),
  ledgerGear: document.getElementById("ledgerGear"),
  ledgerGearList: document.getElementById("ledgerGearList"),
  ledgerSlots: document.getElementById("ledgerSlots"),
  ledgerSetName: document.getElementById("ledgerSetName"),
  ledgerSetCount: document.getElementById("ledgerSetCount"),
  ledgerFlash: document.getElementById("ledgerFlash"),
  ledgerDetail: document.getElementById("ledgerDetail"),
  ledgerStats: document.getElementById("ledgerStats"),
  ledgerFigure: document.querySelector(".ledger-figure"),
  ledgerClose: document.getElementById("ledgerClose"),
  vowbank: document.getElementById("vowbank"),
  vowbest: document.getElementById("vowbest"),
  vowmeta: document.getElementById("vowmeta"),
  vowranks: document.getElementById("vowranks"),
  vowoath: document.getElementById("vowoath"),
  vowoathcount: document.getElementById("vowoathcount"),
  vowslots: document.getElementById("vowslots"),
  vowcards: document.getElementById("vowcards"),
  vownote: document.getElementById("vownote"),
  startKeep: document.getElementById("startKeep"),
  skills: document.getElementById("skills"),
  touchSkills: document.getElementById("touchSkills"),
};

/* ------------------------------- touch ------------------------------- */
const touchOn = new URLSearchParams(location.search).get("touch") === "1" ||
  (!!window.matchMedia && window.matchMedia("(pointer: coarse)").matches && navigator.maxTouchPoints > 0);
const touchMove = { x: 0, y: 0, active: false };
document.body.dataset.mode = "loading";
if (touchOn) {
  document.body.classList.add("touch");
  const layer = document.createElement("div");
  layer.className = "ui-layer";
  for (const el of [ui.loading, titleEl, pauseEl, ui.ledger, endEl]) layer.appendChild(el);
  document.body.appendChild(layer);
}

/* On phones the game renders a tall native viewport instead of letterboxing
   the 16:9 desktop stage, so the keep truly fills the screen. The canvas is
   sized so that one game pixel maps to an exact integer block of physical
   device pixels: fractional upscales make the whole scene shimmer while the
   camera scrolls, which reads as lag on phones. */
const TARGET_INTERNAL_W = 240;
let forceRender = true;
function applyViewport() {
  portraitView = touchOn && window.innerHeight > window.innerWidth;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const cssW = Math.max(1, window.innerWidth);
  const cssH = Math.max(1, window.innerHeight);
  let w, h;
  if (portraitView) {
    const physW = Math.max(1, Math.round(cssW * dpr));
    const physH = Math.max(1, Math.round(cssH * dpr));
    const scale = Math.max(1, Math.ceil(physW / TARGET_INTERNAL_W));
    w = Math.max(1, Math.floor(physW / scale));
    h = Math.max(1, Math.floor(physH / scale));
    const cw = w * scale / dpr;
    const ch = h * scale / dpr;
    const offX = Math.floor((physW - w * scale) / 2) / dpr;
    const offY = Math.floor((physH - h * scale) / 2) / dpr;
    canvas.style.width = cw.toFixed(3) + "px";
    canvas.style.height = ch.toFixed(3) + "px";
    canvas.style.left = offX.toFixed(3) + "px";
    canvas.style.top = offY.toFixed(3) + "px";
  } else {
    w = VIEW_W;
    h = VIEW_H;
    canvas.style.width = "";
    canvas.style.height = "";
    canvas.style.left = "";
    canvas.style.top = "";
  }
  const lw = Math.ceil(w / 2), lh = Math.ceil(h / 2);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  if (lightCanvas.width !== lw) lightCanvas.width = lw;
  if (lightCanvas.height !== lh) lightCanvas.height = lh;
  if (glowCanvas.width !== lw) glowCanvas.width = lw;
  if (glowCanvas.height !== lh) glowCanvas.height = lh;
  viewW = w;
  viewH = h;
  ctx.imageSmoothingEnabled = false;
  lctx.imageSmoothingEnabled = true;
  glowCtx.imageSmoothingEnabled = true;
  document.body.classList.toggle("portrait", portraitView);
  forceRender = true;
}
applyViewport();

const SHEETS = {
  knight: { w: 128, h: 96, cols: 16, ax: 64, ay: 84 },
  skeleton: { w: 72, h: 72, cols: 6, ax: 36, ay: 64 },
  wretch: { w: 80, h: 84, cols: 6, ax: 40, ay: 76 },
  warden: { w: 120, h: 120, cols: 6, ax: 60, ay: 112 },
  tiles: { w: 32, h: 32, cols: 8, ax: 0, ay: 0 },
  torch: { w: 16, h: 32, cols: 8, ax: 0, ay: 0 },
  icons: { w: 16, h: 16, cols: 8, ax: 0, ay: 0 },
};

const ASSET_FILES = {
  knight: "assets/art/knight.png",
  skeleton: "assets/art/skeleton.png",
  wretch: "assets/art/wretch.png",
  warden: "assets/art/warden.png",
  tiles: "assets/art/dungeon_tiles.png",
  torch: "assets/art/torch.png",
  icons: "assets/art/icons.png",
};

const images = {};

const PROP_TILE = { barrel: 18, crate: 19, pillar: 20, bones: 21, brazier: 22, banner: 23 };
const FLOOR_TILE = { ".": -1, m: 4, b: 3, p: 7, g: 5, r: 30, u: 29 };
const ICON = {
  heart: 0, feather: 1, bloodfang: 2, graveEye: 3, grail: 4, crown: 5, sigil: 6,
  orb: 7, skull: 8, key: 9, flame: 10, shield: 11, sword: 12, stamina: 13, spark: 14, tablet: 15,
};
const AFFIX_INK = {
  ashen: "#b9ab8e", ravenous: "#b23a4b", gilded: "#e6b455",
  frostbitten: "#9fc2ea", warded: "#b48ac0", vicious: "#d55f1e",
};

const PLAYER_SPEED = 104;
const DASH_SPEED = 380;
const DASH_TIME = 0.17;
const ATTACKS = [
  { dur: 0.4, hitAt: 0.13, range: 39, arc: 1.6, dmg: 8, lunge: 10, row: 2, count: 10 },
  { dur: 0.48, hitAt: 0.16, range: 41, arc: 1.75, dmg: 9, lunge: 12, row: 3, count: 12 },
  { dur: 0.72, hitAt: 0.24, range: 50, arc: 2.25, dmg: 15, lunge: 28, row: 4, count: 16 },
];

const ENEMY_DEFS = {
  skeleton: {
    sheet: "skeleton", hp: 26, r: 7, speed: 29, sight: 200,
    hitY: 22, hitR: 12, souls: 10, drop: 0.22, barH: 63, name: "Skeleton",
    anims: {
      idle: { row: 0, count: 6, fps: 4.5, loop: true },
      walk: { row: 0, count: 6, fps: 10, loop: true },
      attack: { row: 1, count: 6, fps: 7.7, loop: false },
      hurt: { row: 2, count: 6, fps: 16, loop: false },
      death: { row: 3, count: 4, fps: 6.6, loop: false },
    },
    corpse: { row: 3, col: 4 },
  },
  wretch: {
    sheet: "wretch", hp: 22, r: 8, speed: 24, sight: 250,
    hitY: 38, hitR: 13, souls: 13, drop: 0.25, barH: 76, name: "Wretch",
    anims: {
      idle: { row: 0, count: 6, fps: 5.5, loop: true },
      walk: { row: 0, count: 6, fps: 7, loop: true },
      attack: { row: 1, count: 6, fps: 6.4, loop: false },
      hurt: { row: 2, count: 6, fps: 16, loop: false },
      death: { row: 3, count: 4, fps: 7, loop: false },
    },
    corpse: { row: 3, col: 4 },
  },
  warden: {
    sheet: "warden", hp: 200, r: 20, speed: 25, sight: 500,
    hitY: 54, hitR: 30, souls: 120, drop: 0, barH: 112, name: "The Pale Warden",
    anims: {
      idle: { row: 0, count: 6, fps: 4.5, loop: true },
      walk: { row: 1, count: 6, fps: 6, loop: true },
      cleave: { row: 2, count: 6, fps: 4.1, loop: false },
      slam: { row: 3, count: 6, fps: 3.6, loop: false },
      hurt: { row: 4, count: 6, fps: 12, loop: false },
      death: { row: 5, count: 4, fps: 3.2, loop: false },
    },
    corpse: { row: 5, col: 4 },
  },
};

const game = {
  mode: "title",
  time: 0,
  titleTime: 0,
  roomId: null,
  room: null,
  roomState: null,
  run: null,
  player: null,
  enemies: [],
  boss: null,
  projectiles: [],
  shocks: [],
  particles: [],
  texts: [],
  pickups: [],
  slashes: [],
  ghosts: [],
  fxLights: [],
  blasts: [],
  bolts: [],
  cam: { x: 0, y: 0, shake: 0 },
  mouse: { x: viewW / 2, y: viewH / 2 },
  sigils: 0,
  kills: 0,
  souls: 0,
  hitstop: 0,
  flash: 0,
  white: 0,
  fade: 0,
  transition: null,
  doorCd: 0,
  bossIntro: 0,
  bossPhase2Announced: false,
  introT: 0,
  deathT: 0,
  outroT: 0,
  victorySounded: false,
  muted: false,
  toastT: 0,
  sealNoticeShown: false,
  promptHTML: "",
  heartsSig: "",
  relicSig: "",
  sigilSig: "",
  bgCache: new Map(),
  titleBg: null,
  minimapSig: "",
  stats: { rooms: new Set() },
  hazards: [],
  hazardT: 0,
  hazardSlow: 1,
  metaDmg: 1,
  metaSpeed: 1,
  baseMaxHp: 10,
  gearTotals: null,
  gearSig: "",
  skills: [],
  skillSig: "",
  lastMode: "descent",
  audio: null,
};

/* ------------------------------ helpers ------------------------------ */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const TAU = Math.PI * 2;

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}
function norm(x, y) {
  const d = Math.hypot(x, y) || 1;
  return { x: x / d, y: y / d };
}
function rand(a, b) { return a + Math.random() * (b - a); }
function hash2(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function fract(v) { return v - Math.floor(v); }
function formatTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/* ---------------------------- meta progression ---------------------------- */
const META_KEY = "ashen-vow-meta-v1";
const OATH_NOTE = "Choose a slot, then bind an oath. Sworn oaths ride into every descent.";
function defaultMeta() {
  const open = defaultUnlocked();
  return {
    souls: 0, best: 0, runs: 0, wins: 0, ranks: { vigor: 0, edge: 0, stride: 0 },
    skills: open, oath: normalizeOath(open, open),
  };
}
function loadMeta() {
  const out = defaultMeta();
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return out;
    const data = JSON.parse(raw);
    out.souls = Math.max(0, data.souls | 0);
    out.best = clamp(data.best | 0, 0, EXPEDITION_FLOORS);
    out.runs = Math.max(0, data.runs | 0);
    out.wins = Math.max(0, data.wins | 0);
    for (const up of META_UPGRADES) {
      const rank = data.ranks ? data.ranks[up.id] : 0;
      out.ranks[up.id] = clamp(rank | 0, 0, up.max);
    }
    out.skills = unlockedSkills(data.skills);
    out.oath = normalizeOath(data.oath, out.skills);
  } catch { /* no storage: progress lasts for the session only */ }
  return out;
}
const metaCache = loadMeta();
const metaUi = { tab: "ranks", slot: 0, note: "" };
let oathNoteTimer = 0;

function saveMeta() {
  try { localStorage.setItem(META_KEY, JSON.stringify(metaCache)); } catch { /* ignored */ }
}

const OATH_ROMAN = ["I", "II", "III"];
function renderMeta() {
  if (!ui.vowbank) return;
  ui.vowbank.textContent = `${metaCache.souls} SOULS`;
  ui.vowbest.textContent = metaCache.best
    ? `BEST DESCENT · FLOOR ${metaCache.best}`
    : "NO DESCENT KEPT YET";
  if (ui.vowmeta) {
    for (const btn of ui.vowmeta.querySelectorAll("[data-vowtab]")) {
      const active = btn.dataset.vowtab === metaUi.tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    }
  }
  if (ui.vowranks) {
    ui.vowranks.classList.toggle("hide", metaUi.tab !== "ranks");
    ui.vowranks.innerHTML = META_UPGRADES.map((up) => {
      const rank = metaCache.ranks[up.id] || 0;
      const maxed = rank >= up.max;
      const cost = rankCost(up, rank);
      const afford = metaCache.souls >= cost;
      const pips = "&#9670;".repeat(rank) + "&#9671;".repeat(up.max - rank);
      return `<button type="button" class="vowrank${maxed ? " maxed" : ""}" data-rank="${up.id}"
        title="${up.blurb}" ${maxed || !afford ? "disabled" : ""}>
        <span class="vrankname">${up.name}<i>${up.blurb}</i></span>
        <span class="vrankpips">${pips}</span>
        <small>${maxed ? "KEPT" : `${cost} SOULS`}</small>
      </button>`;
    }).join("");
  }
  if (ui.vowoath) ui.vowoath.classList.toggle("hide", metaUi.tab !== "oaths");
  if (ui.vowoathcount) ui.vowoathcount.textContent = `${metaCache.skills.length} / ${SKILLS.length}`;
  if (ui.vowslots) {
    ui.vowslots.innerHTML = metaCache.oath.map((id, i) => {
      const def = SKILL_BY_ID[id];
      if (!def) return "";
      return `<button type="button" class="vowslot${i === metaUi.slot ? " focus" : ""}"
        data-oathslot="${i}" style="--oath:${def.color}" title="${def.desc}">
        <span class="vowslot-key">${OATH_ROMAN[i]}</span>
        <span class="vowglyph" style="background-position:${iconStyle(def.icon)}"></span>
        <span class="vowslot-copy"><b>${def.name}</b><small>${def.short} · ${def.cd}S</small></span>
      </button>`;
    }).join("");
  }
  if (ui.vowcards) {
    ui.vowcards.innerHTML = SKILLS.map((def) => {
      const open = metaCache.skills.includes(def.id);
      const slot = metaCache.oath.indexOf(def.id);
      const bound = slot >= 0;
      return `<button type="button" class="vowcard ${open ? "open" : "locked"}${bound ? " bound" : ""}"
        data-skillbind="${def.id}" style="--oath:${def.color}"
        title="${open ? def.desc : `Unlock for ${def.cost} souls. ${def.desc}`}">
        <span class="vowglyph" style="background-position:${iconStyle(def.icon)}"></span>
        <span class="vowcard-copy"><b>${def.name}</b>
          <small>${open ? (bound ? OATH_ROMAN[slot] : "BIND") : `${def.cost} SOULS`}</small>
        </span>
      </button>`;
    }).join("");
  }
  if (ui.vownote) ui.vownote.textContent = metaUi.note || OATH_NOTE;
}

function setMetaTab(tab) {
  metaUi.tab = tab === "oaths" ? "oaths" : "ranks";
  renderMeta();
}

function selectOathSlot(slot) {
  if (!Number.isFinite(slot) || slot < 0 || slot >= SKILL_SLOTS) return;
  metaUi.slot = slot;
  renderMeta();
}

function setOathNote(text, ms = 2800) {
  metaUi.note = text;
  renderMeta();
  clearTimeout(oathNoteTimer);
  oathNoteTimer = setTimeout(() => {
    if (metaUi.note === text) { metaUi.note = ""; renderMeta(); }
  }, ms);
}

function chooseOathSkill(id) {
  if (game.mode !== "title") return;
  const def = SKILL_BY_ID[id];
  if (!def) return;
  if (metaCache.oath[metaUi.slot] === id) {
    setOathNote(`${def.name} already answers oath ${OATH_ROMAN[metaUi.slot]}.`);
    return;
  }
  if (!metaCache.skills.includes(id)) {
    const short = def.cost - metaCache.souls;
    if (short > 0) {
      setOathNote(`${def.name} asks ${short} more souls. Descend and keep more of what you kill.`);
      return;
    }
    metaCache.souls -= def.cost;
    metaCache.skills = unlockedSkills([...metaCache.skills, id]);
    metaCache.oath = bindOath(metaCache.oath, metaCache.skills, metaUi.slot, id);
    saveMeta();
    renderMeta();
    setOathNote(`${def.name} is unsealed and sworn to oath ${OATH_ROMAN[metaUi.slot]}.`);
    if (game.audio) game.audio.unlock();
    return;
  }
  metaCache.oath = bindOath(metaCache.oath, metaCache.skills, metaUi.slot, id);
  saveMeta();
  renderMeta();
  setOathNote(`${def.name} answers oath ${OATH_ROMAN[metaUi.slot]}.`);
}

function buyMetaRank(id) {
  if (game.mode !== "title") return;
  const up = META_UPGRADES.find((u) => u.id === id);
  if (!up) return;
  const rank = metaCache.ranks[id] || 0;
  if (rank >= up.max) return;
  const cost = rankCost(up, rank);
  if (metaCache.souls < cost) return;
  metaCache.souls -= cost;
  metaCache.ranks[id] = rank + 1;
  saveMeta();
  renderMeta();
}

/* Souls are banked when a descent ends. The deeper the run, the more the vow
   keeps, even in failure — that is what makes the next descent different. */
function bankDescentRun(won) {
  const run = game.run;
  if (!run || run.mode !== "descent" || run.banked) return 0;
  run.banked = true;
  const banked = Math.floor(game.souls * 0.35) + Math.max(0, run.floor - 1) * 15 +
    run.bosses * 20 + (won ? 250 : 0);
  metaCache.souls += banked;
  metaCache.best = Math.max(metaCache.best, run.floor);
  if (won) metaCache.wins++;
  saveMeta();
  renderMeta();
  return banked;
}

/* --------------------------- tiny 3x5 font --------------------------- */
const TINY = {
  "0": ["111", "101", "101", "101", "111"], "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"], "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"], "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"], "7": ["111", "001", "011", "010", "010"],
  "8": ["111", "101", "111", "101", "111"], "9": ["111", "101", "111", "001", "111"],
  A: ["010", "101", "111", "101", "101"], C: ["011", "100", "100", "100", "011"],
  E: ["111", "100", "110", "100", "111"], H: ["101", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"], L: ["100", "100", "100", "100", "111"],
  R: ["110", "101", "110", "101", "101"], T: ["111", "010", "010", "010", "010"],
  "+": ["000", "010", "111", "010", "000"], "-": ["000", "000", "111", "000", "000"],
  "!": ["010", "010", "010", "000", "010"], "?": ["110", "001", "010", "000", "010"],
};
function drawTiny(g, text, x, y, scale = 1, color = "#fff6d0", align = "center") {
  text = String(text).toUpperCase();
  const w = text.length * 4 * scale - scale;
  let px = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  g.fillStyle = "rgba(6,5,9,0.8)";
  for (let i = 0; i < text.length; i++) {
    const glyph = TINY[text[i]];
    if (!glyph) { px += 4 * scale; continue; }
    for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 3; gx++) {
      if (glyph[gy][gx] === "1") g.fillRect(px + gx * scale + 1, y + gy * scale + 1, scale, scale);
    }
    px += 4 * scale;
  }
  px = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  g.fillStyle = color;
  for (let i = 0; i < text.length; i++) {
    const glyph = TINY[text[i]];
    if (!glyph) { px += 4 * scale; continue; }
    for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 3; gx++) {
      if (glyph[gy][gx] === "1") g.fillRect(px + gx * scale, y + gy * scale, scale, scale);
    }
    px += 4 * scale;
  }
}

/* ------------------------------- input ------------------------------- */
const keys = new Set();
const input = { attack: false, dash: false, interact: false, skill: -1, aimWorld: null, escape: false, mute: false };

function isTypingTarget(t) {
  return t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
}

window.addEventListener("keydown", (e) => {
  if (isTypingTarget(e.target)) return;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === "KeyM") { toggleMute(); return; }
  if (game.mode === "ledger") {
    if (e.code === "Escape" || e.code === "KeyI" || e.code === "Tab") closeLedger();
    else if (e.code === "ArrowLeft" || e.code === "ArrowRight") setLedgerTab(ledgerState.tab === "relics" ? "gear" : "relics");
    else if (e.code === "ArrowUp" || e.code === "ArrowDown") moveLedgerSelection(e.code === "ArrowDown" ? 1 : -1);
    else if ((e.code === "Enter" || e.code === "Space") && ledgerState.tab === "gear") {
      const item = selectedGear();
      if (item && game.run.gear.stash.some((i) => i.id === item.id) && equipGear(item)) {
        ledgerState.gearId = item.id;
        renderLedger();
        ledgerFlash(`${item.name} equipped`);
      }
    }
    return;
  }
  if (game.mode === "title") {
    const onVow = e.target.closest && e.target.closest("#vowmeta");
    if (onVow && (e.code === "Enter" || e.code === "Space" || e.code === "NumpadEnter")) {
      if (e.code === "Space") e.target.click();
      return;
    }
    if (e.code === "Enter" || e.code === "Space" || e.code === "NumpadEnter") startRun("descent");
    return;
  }
  if (game.mode === "dead" || game.mode === "won") {
    if (e.code === "KeyR" || e.code === "Enter" || e.code === "Space") startRun(game.lastMode);
    return;
  }
  if (e.code === "Escape" || e.code === "KeyP") {
    if (game.mode === "play") pauseGame();
    else if (game.mode === "paused") resumeGame();
    return;
  }
  if (e.code === "KeyI" || e.code === "Tab") {
    if (game.mode === "play" || game.mode === "paused") openLedger();
    return;
  }
  if (game.mode !== "play") return;
  if (e.code === "KeyJ" || e.code === "Space") input.attack = true;
  if (e.code === "KeyK" || e.code === "ShiftLeft" || e.code === "ShiftRight") input.dash = true;
  if (e.code === "KeyE") input.interact = true;
  if (e.code === "Digit1" || e.code === "Numpad1") input.skill = 0;
  else if (e.code === "Digit2" || e.code === "Numpad2") input.skill = 1;
  else if (e.code === "Digit3" || e.code === "Numpad3") input.skill = 2;
});
window.addEventListener("keyup", (e) => { keys.delete(e.code); });
window.addEventListener("blur", () => {
  keys.clear();
  if (game.mode === "play" && !game.transition) pauseGame();
});

canvas.addEventListener("pointerdown", (e) => {
  if (touchOn || game.mode !== "play" || e.button !== 0) return;
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
  const my = (e.clientY - rect.top) * (canvas.height / rect.height);
  input.attack = true;
  input.aimWorld = { x: mx + game.cam.x, y: my + game.cam.y };
});
canvas.addEventListener("pointermove", (e) => {
  const rect = canvas.getBoundingClientRect();
  game.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
  game.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

window.addEventListener("pointerdown", () => {
  if (!game.audio) { /* audio initialised on run start */ }
  else game.audio.resume();
}, { passive: true });

function readMove() {
  if (touchOn && touchMove.active) return { x: touchMove.x, y: touchMove.y };
  let x = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
  let y = (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0);
  if (x && y) { x *= 0.70710678; y *= 0.70710678; }
  return { x, y };
}

/* ---------------------------- HUD helpers ---------------------------- */
const iconStyle = (icon) => {
  const col = icon % 8, row = Math.floor(icon / 8);
  return `${((col * 100) / 7).toFixed(4)}% ${row * 100}%`;
};

function refreshHearts(force = false) {
  const p = game.player;
  if (!p) return;
  const sig = `${p.hp}/${p.maxHp}`;
  if (!force && sig === game.heartsSig) return;
  game.heartsSig = sig;
  const total = Math.ceil(p.maxHp / 2);
  let html = "";
  for (let i = 0; i < total; i++) {
    const halves = p.hp - i * 2;
    let cls = "heart empty";
    if (halves >= 2) cls = "heart full";
    else if (halves === 1) cls = "heart half";
    html += `<span class="${cls}"></span>`;
  }
  ui.hearts.innerHTML = html;
  ui.hearts.classList.toggle("low", p.hp <= 2);
}

function refreshRelics(force = false) {
  if (!game.run) return;
  const owned = [...game.run.relics];
  const sig = owned.join(",");
  if (!force && sig === game.relicSig) return;
  game.relicSig = sig;
  ui.relics.innerHTML = owned.map((id) => {
    const r = RELICS.find((x) => x.id === id);
    if (!r) return "";
    return `<span class="relic" style="background-position:${iconStyle(r.icon)}" data-tip="${r.name} — ${r.desc}"></span>`;
  }).join("");
}

function refreshSigils(force = false) {
  const sig = `${game.sigils}`;
  if (!force && sig === game.sigilSig) return;
  game.sigilSig = sig;
  ui.sigils.innerHTML = SIGILS.map((s, i) =>
    `<span class="sigil ${i < game.sigils ? "lit" : ""}" style="background-position:${iconStyle(ICON.sigil)}" title="${s.name}"></span>`
  ).join("");
}

function refreshSouls() {
  ui.souls.textContent = String(game.souls).padStart(2, "0");
}

function setPrompt(html) {
  if (html === game.promptHTML) return;
  game.promptHTML = html;
  if (!html) {
    ui.prompt.classList.remove("show");
    ui.prompt.innerHTML = "";
    if (touchOn && touchEls.use) touchEls.use.classList.remove("pulse");
    return;
  }
  ui.prompt.innerHTML = html;
  ui.prompt.classList.add("show");
  if (touchOn && touchEls.use) touchEls.use.classList.add("pulse");
}

let roomCardTimer = 0;
function showRoomCard(room, subOverride) {
  ui.roomname.textContent = room.name;
  ui.roomsub.textContent = subOverride || room.subtitle;
  ui.roomcard.classList.remove("show");
  void ui.roomcard.offsetWidth;
  ui.roomcard.classList.add("show");
  clearTimeout(roomCardTimer);
  roomCardTimer = setTimeout(() => ui.roomcard.classList.remove("show"), 2900);
}

function showToast(title, desc, opts = {}) {
  ui.toasttitle.textContent = title || "";
  ui.toastdesc.textContent = desc || "";
  const icon = opts.icon;
  if (icon === undefined || icon === null) {
    ui.toasticon.style.display = "none";
  } else {
    ui.toasticon.style.display = "block";
    ui.toasticon.style.backgroundPosition = iconStyle(icon);
  }
  ui.toast.classList.toggle("quiet", !title);
  ui.toast.classList.toggle("loot", !!opts.loot);
  if (opts.loot) ui.toast.style.setProperty("--loot", opts.loot);
  ui.toast.classList.remove("show");
  void ui.toast.offsetWidth;
  ui.toast.classList.add("show");
  game.toastT = opts.dur || 3.4;
}
function updateToast(dt) {
  if (game.toastT > 0) {
    game.toastT -= dt;
    if (game.toastT <= 0) ui.toast.classList.remove("show");
  }
}

function refreshHudAll() {
  refreshHearts(true);
  refreshRelics(true);
  refreshSigils(true);
  refreshGearStrip(true);
  refreshSouls();
}

let bossShown = null;
let bossPct = -1;
let bossPhase = null;
let bossLabel = null;
function updateBossBar() {
  const boss = game.boss;
  const big = !!boss && (boss.boss || boss.mini || boss.type === "warden");
  const show = !!(big && boss.state !== "dead" && boss.state !== "dying" && boss.hp > 0 &&
    !(game.roomState && game.roomState.bossDead) && game.mode !== "title" && !game.transition);
  if (show !== bossShown) {
    bossShown = show;
    ui.bossbar.classList.toggle("show", show);
  }
  if (!show) return;
  const label = (boss.name || (boss.mini ? "A Warden Sentinel" : "The Pale Warden")).toUpperCase();
  if (label !== bossLabel) {
    bossLabel = label;
    if (ui.bossname) ui.bossname.textContent = label;
  }
  const pct = Math.round(clamp(boss.hp / boss.maxHp, 0, 1) * 1000) / 10;
  if (pct !== bossPct) {
    bossPct = pct;
    ui.bossfill.style.width = pct.toFixed(2) + "%";
  }
  const phase = !!boss.phase2;
  if (phase !== bossPhase) {
    bossPhase = phase;
    ui.bossbar.classList.toggle("phase2", phase);
  }
}

let floorHudSig = "";
function updateFloorHud(force = false) {
  if (!ui.floorbar) return;
  const run = game.run;
  const descent = !!(run && run.mode === "descent");
  ui.floorbar.classList.toggle("hide", !descent);
  if (!descent) {
    floorHudSig = "";
    return;
  }
  const plan = run.floorPlan;
  const sig = `${run.floor}|${plan ? plan.biomeId : ""}|${plan ? plan.mini : 0}|${plan ? plan.bossFloor : 0}`;
  if (!force && sig === floorHudSig) return;
  floorHudSig = sig;
  if (ui.floornum) ui.floornum.textContent = `FLOOR ${String(run.floor).padStart(2, "0")}`;
  if (ui.floorbiome) ui.floorbiome.textContent = plan ? plan.biome.name.toUpperCase() : "";
  if (ui.floorfill) ui.floorfill.style.width = `${clamp((run.floor / EXPEDITION_FLOORS) * 100, 0, 100).toFixed(1)}%`;
  ui.floorbar.classList.toggle("boss", !!(plan && plan.bossFloor));
  ui.floorbar.classList.toggle("miniboss", !!(plan && plan.mini && !plan.bossFloor));
}

function toggleMute() {
  if (!game.audio) return;
  game.muted = !game.muted;
  game.audio.setMuted(game.muted);
  showToast("", game.muted ? "The keep falls silent." : "Sound returns to the hall.", { dur: 1.8 });
}

/* ----------------------------- run building ----------------------------- */
function lookupRoom(id) {
  return game.run && game.run.roomById ? game.run.roomById[id] || null : null;
}

function makeRoomState(room) {
  const chests = {};
  for (const c of room.chests) {
    chests[`${c.x},${c.y}`] = { opened: false, content: null };
  }
  const secrets = {};
  for (const d of room.doors) {
    if (d.secret) secrets[d.id] = { broken: false, hp: 0 };
  }
  const levers = {};
  for (const l of room.levers || []) levers[l.id] = false;
  return {
    entered: false,
    cleared: room.spawns.length === 0,
    sealShown: false,
    enemies: [],
    corpses: [],
    pickups: [],
    chests,
    secrets,
    levers,
    puzzleSolved: !(room.levers && room.levers.length),
    sigilTaken: false,
    altarUsed: false,
    bossDead: false,
    stairsUsed: false,
  };
}

const GEAR_STASH_CAP = 24;

function makeGearState() {
  return { equipped: starterGear(), stash: [] };
}

function buildKeepRun() {
  const roomStates = {};
  for (const room of ROOMS) roomStates[room.id] = makeRoomState(room);
  const relicOrder = shuffle([...RELICS]);
  const relicChests = [];
  for (const room of ROOMS) for (const c of room.chests) {
    if (c.type === "relic") relicChests.push({ room, chest: c });
  }
  shuffle(relicChests);
  relicChests.forEach((entry, i) => {
    const st = roomStates[entry.room.id];
    st.chests[`${entry.chest.x},${entry.chest.y}`].content =
      i < relicOrder.length ? { kind: "relic", relic: relicOrder[i].id } : { kind: "heal" };
  });
  for (const room of ROOMS) for (const c of room.chests) {
    const cell = roomStates[room.id].chests[`${c.x},${c.y}`];
    if (!cell.content) cell.content = { kind: c.type };
  }
  return {
    mode: "keep", seed: "keep", floor: 0, rooms: ROOMS, roomById: ROOM_BY_ID,
    roomStates, relicOrder, relics: new Set(), relicChestCount: relicChests.length,
    floorPlan: null, biome: null, floorVisited: new Set(), bosses: 0, banked: false,
    gear: makeGearState(),
  };
}

function makeSeed() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function buildDescentRun(seed) {
  return {
    mode: "descent", seed, floor: 0, rooms: [], roomById: {}, roomStates: {},
    relicOrder: [], relics: new Set(), relicChestCount: 0,
    floorPlan: null, biome: null, floorVisited: new Set(), bosses: 0, banked: false,
    gear: makeGearState(),
  };
}

function loadFloorIntoRun(run, floor) {
  const plan = generateFloor(run.seed, floor);
  run.floor = floor;
  run.floorPlan = plan;
  run.biome = plan.biome;
  run.rooms = plan.rooms;
  run.roomById = plan.roomById;
  run.roomStates = {};
  run.floorVisited = new Set();
  for (const room of plan.rooms) run.roomStates[room.id] = makeRoomState(room);

  // Relic chests offer from the relics not yet bound to this run, so a single
  // descent never hands out duplicates.
  const offers = shuffle(RELICS.filter((r) => !run.relics.has(r.id)));
  let offerIndex = 0;
  for (const room of plan.rooms) {
    for (const c of room.chests) {
      const cell = run.roomStates[room.id].chests[`${c.x},${c.y}`];
      if (!cell) continue;
      if (c.type === "relic" && offerIndex < offers.length) {
        cell.content = { kind: "relic", relic: offers[offerIndex++].id };
      } else if (c.type === "gear") {
        cell.content = {
          kind: "gear",
          item: chestItem(`${run.seed}:chest:${floor}:${room.id}:${c.x},${c.y}`, floor, {
            biomeId: plan.biomeId,
            minRarity: c.gearMin || "common",
            id: `chest_${floor}_${room.id}_${c.x}_${c.y}`,
          }),
        };
      } else if (c.type === "souls") {
        cell.content = { kind: "souls", souls: c.souls || 40 };
      } else {
        cell.content = { kind: "heal" };
      }
    }
  }
  game.bgCache = new Map();
  return plan;
}

function makePlayer() {
  return {
    x: (START_TILE.x + 0.5) * TILE, y: (START_TILE.y + 0.7) * TILE, r: 7,
    hp: 10, maxHp: 10,
    face: 1, facing: { x: 0, y: 1 }, moveDir: { x: 0, y: 1 }, view: 1,
    state: "idle", stateT: 0,
    animName: "idle", anim: { row: 0, count: 8, fps: 6, t: 0, loop: true },
    atkStep: 0, atkTime: 0, atkBuffered: false, atkDir: { x: 0, y: -1 }, atkAngle: 0,
    dashT: 0, dashCd: 0, dashDir: { x: 1, y: 0 }, ghostT: 0,
    invuln: 0, flash: 0, kx: 0, ky: 0, bloodHits: 0, stepT: 0,
    castId: null, castT: 0, castDur: 0,
    ward: 0, wardMax: 0,
  };
}

function maxDashCd() {
  const base = game.run && game.run.relics.has("iron_feather") ? 0.55 : 0.85;
  const haste = (game.gearTotals && game.gearTotals.haste) || 0;
  return Math.max(0.28, base * (1 - haste / 100));
}
function hasRelic(id) { return !!(game.run && game.run.relics.has(id)); }

function gearRarity(item) {
  return item ? (RARITIES[item.rarity] || RARITIES.common) : RARITIES.common;
}

function refreshGearStats() {
  const run = game.run, p = game.player;
  if (!run || !run.gear || !p) return;
  const totals = gearTotals(run.gear.equipped);
  run.gear.totals = totals;
  game.gearTotals = totals;
  const before = p.maxHp || 10;
  p.maxHp = (game.baseMaxHp || 10) + (run.relics.has("ember_heart") ? 2 : 0) + totals.vigor * 2;
  if (p.maxHp > before) p.hp += p.maxHp - before;
  p.hp = Math.min(p.hp, p.maxHp);
  refreshHearts(true);
  refreshGearStrip(true);
  refreshSkillTotals();
}

function refreshGearStrip(force = false) {
  if (!ui.gearstrip) return;
  const gear = game.run && game.run.gear;
  if (!gear) {
    ui.gearstrip.innerHTML = "";
    return;
  }
  const sig = SLOT_IDS.map((s) => (gear.equipped[s] ? gear.equipped[s].id : "-")).join("|");
  if (!force && sig === game.gearSig) return;
  game.gearSig = sig;
  ui.gearstrip.innerHTML = SLOT_IDS.map((slot) => {
    const item = gear.equipped[slot];
    if (!item) return `<span class="gear-mini empty" title="${SLOT_NAMES[slot]}"></span>`;
    return `<span class="gear-mini rarity-${item.rarity}" style="background-position:${iconStyle(item.icon)}" data-tip="${item.name} — ${statLine(item.primary)}"></span>`;
  }).join("");
}

function gainSouls(amount, opts = {}) {
  const greed = (game.gearTotals && game.gearTotals.greed) || 0;
  const total = Math.max(0, Math.round(amount * (1 + greed / 100)));
  game.souls += total;
  refreshSouls();
  if (opts.float && opts.x !== undefined) floatText("+" + total, opts.x, opts.y, "#c9b6ff", opts.scale || 1);
  return total;
}

function addGearToStash(item, opts = {}) {
  if (!item || !game.run || !game.run.gear) return false;
  const gear = game.run.gear;
  if (gear.stash.length >= GEAR_STASH_CAP) {
    const souls = gainSouls(salvageSouls(item));
    if (!opts.silent) {
      showToast("Satchel Full", `${item.name} melts for ${souls} souls.`, { icon: item.icon, dur: 4 });
    }
    return false;
  }
  gear.stash.push(item);
  refreshGearStrip(true);
  if (!opts.silent) {
    const current = gear.equipped[item.slot];
    const delta = itemScore(item) - itemScore(current);
    const rarity = gearRarity(item);
    showToast(item.name,
      `${rarity.name} ${SLOT_NAMES[item.slot]} · ${statLine(item.primary)}${delta > 0 ? " · an upgrade waits" : ""}. ${touchOn ? "Open" : "Press I for"} the ledger to compare.`,
      { icon: item.icon, dur: 4.6, loot: rarity.color });
  }
  return true;
}

function equipGear(item) {
  if (!item || !game.run || !game.run.gear) return false;
  const gear = game.run.gear;
  const idx = gear.stash.findIndex((i) => i.id === item.id);
  if (idx < 0) return false;
  const prev = gear.equipped[item.slot];
  gear.stash.splice(idx, 1);
  gear.equipped[item.slot] = item;
  if (prev && !prev.starter) gear.stash.push(prev);
  refreshGearStats();
  if (game.mode !== "ledger") {
    showToast(item.name, `${gearRarity(item).name} ${SLOT_NAMES[item.slot]} equipped.`, { icon: item.icon, dur: 3.4 });
  }
  return true;
}

function meltValue(item) {
  const greed = (game.gearTotals && game.gearTotals.greed) || 0;
  return Math.round(salvageSouls(item) * (1 + greed / 100));
}

function meltGear(item) {
  if (!item || !game.run || !game.run.gear) return 0;
  const gear = game.run.gear;
  const idx = gear.stash.findIndex((i) => i.id === item.id);
  if (idx < 0 || item.starter) return 0;
  gear.stash.splice(idx, 1);
  const souls = gainSouls(salvageSouls(item));
  if (game.mode !== "ledger") {
    showToast("Melted", `${item.name} gives up ${souls} souls.`, { icon: ICON.skull, dur: 3.2 });
  }
  return souls;
}

function startRun(requested = "descent") {
  if (!images.knight || !images.tiles) return;
  const mode = requested === "keep" ? "keep" : "descent";
  game.lastMode = mode;
  keys.clear();
  input.attack = false; input.dash = false; input.interact = false; input.skill = -1; input.aimWorld = null;
  resetTouchInput();
  if (!game.audio) game.audio = new DungeonAudio();
  game.audio.init();
  game.audio.setMuted(game.muted);
  titleEl.classList.add("hide");
  endEl.classList.add("hide");
  pauseEl.classList.add("hide");
  stopLedgerFigure();
  ui.ledger.classList.add("hide");
  ledgerState.tab = "relics";
  ledgerState.relicId = null;
  ledgerState.gearId = null;
  hudEl.classList.remove("hud-hidden");
  ui.endscreen.classList.add("hide");

  game.run = mode === "keep" ? buildKeepRun() : buildDescentRun(makeSeed());
  game.player = makePlayer();
  initSkillsForRun();
  game.metaDmg = 1;
  game.metaSpeed = 1;
  game.baseMaxHp = 10;
  if (mode === "descent") {
    loadFloorIntoRun(game.run, 1);
    metaCache.runs++;
    saveMeta();
    const bonus = metaBonus(metaCache.ranks);
    game.metaDmg = bonus.dmg;
    game.metaSpeed = bonus.speed;
    game.baseMaxHp = 10 + bonus.hp;
    game.player.maxHp = game.baseMaxHp;
    game.player.hp = game.player.maxHp;
  }
  game.gearTotals = null;
  game.gearSig = "";
  refreshGearStats();
  game.sigils = 0;
  game.kills = 0;
  game.souls = 0;
  game.time = 0;
  game.hitstop = 0;
  game.flash = 0;
  game.white = 0;
  game.fade = 1;
  game.transition = null;
  game.doorCd = 0.6;
  game.bossIntro = 0;
  game.bossPhase2Announced = false;
  game.deathT = 0;
  game.outroT = 0;
  game.victorySounded = false;
  game.toastT = 0;
  game.sealNoticeShown = false;
  game.promptHTML = "";
  game.bgCache = new Map();
  game.stats = { rooms: new Set(), bosses: 0, minis: 0, skillsCast: 0 };
  game.blasts = [];
  game.bolts = [];
  game.skillSig = "";
  hudMapSig = "";
  floorHudSig = "";
  bossShown = false;
  bossPct = -1;
  bossPhase = null;
  bossLabel = null;
  ui.bossbar.classList.remove("show", "phase2");
  game.interactTarget = null;
  game.lanternHintRoom = null;
  game.secretGlintT = 0;
  game.hazards = [];
  game.hazardT = 0;
  game.hazardSlow = 1;
  game.projectiles = [];
  game.shocks = [];
  game.particles = [];
  game.texts = [];
  game.slashes = [];
  game.ghosts = [];
  game.fxLights = [];
  game.mode = "play";

  const startId = mode === "keep" ? START_ROOM : game.run.floorPlan.entryId;
  enterRoom(startId, null, { initial: true });
  ui.sigils.classList.toggle("hide", mode !== "keep");
  refreshHudAll();
  updateFloorHud(true);
  renderMeta();
  audioSetMood("calm");
  ui.hearts.classList.remove("low");
  ui.toast.classList.remove("show");
  if (mode === "keep") {
    setTimeout(() => {
      if (game.mode !== "play" && game.mode !== "paused") return;
      showToast("Three Sigils", "The Warden's Gate waits below. Claim the sigils of Bone, Gilt and Ash.", { icon: ICON.sigil, dur: 5.2 });
    }, 1500);
  }
}

function audioSetMood(m) {
  if (game.audio) game.audio.setMood(m);
}

function findReturnDoor(room, fromRoomId) {
  return room.doors.find((d) => d.to === fromRoomId) || room.doors[0] || null;
}

function findRoomBoss(list) {
  return list.find((e) => e.boss || e.mini) || list.find((e) => e.type === "warden") || null;
}

function enterRoom(id, fromRoomId, opts = {}) {
  const room = lookupRoom(id);
  if (!room) return;
  game.roomId = id;
  game.room = room;
  const st = game.run.roomStates[id];
  game.roomState = st;
  game.enemies = st.enemies;
  game.pickups = st.pickups;
  game.boss = findRoomBoss(st.enemies);
  game.hazards = room.hazards || [];
  game.hazardT = 0;
  game.hazardSlow = 1;
  game.projectiles = [];
  game.shocks = [];
  game.slashes = [];
  game.ghosts = [];
  game.particles = [];
  game.texts = [];
  game.fxLights = [];
  game.blasts = [];
  game.bolts = [];
  game.transition = game.transition;
  game.doorCd = 0.75;
  game.toastT = 0;
  ui.toast.classList.remove("show");

  const first = !st.entered;
  if (first) {
    st.entered = true;
    game.stats.rooms.add(id);
    if (game.run.floorVisited) game.run.floorVisited.add(id);
    if (room.spawns.length) {
      for (const spawn of room.spawns) st.enemies.push(makeEnemy(spawn.type, spawn.x, spawn.y, spawn));
      st.cleared = false;
      game.boss = findRoomBoss(st.enemies);
      if (!st.sealShown) {
        st.sealShown = true;
        game.audio && game.audio.door(false);
        addShake(3);
        if (!game.sealNoticeShown) {
          game.sealNoticeShown = true;
          setTimeout(() => {
            if (game.mode === "play") showToast("", "The stones grind shut. Slay every keeper to open the way.", { dur: 3.4 });
          }, 700);
        }
      }
    }
  }
  if (!st.cleared && st.enemies.every((e) => e.state === "dying" || e.state === "dead")) st.cleared = true;

  const p = game.player;
  if (opts.initial) {
    if (game.run.mode === "descent" && room.spawnPoint) {
      p.x = (room.spawnPoint.x + 0.5) * TILE;
      p.y = (room.spawnPoint.y + 0.78) * TILE;
    } else {
      p.x = (START_TILE.x + 0.5) * TILE;
      p.y = (START_TILE.y + 0.7) * TILE;
    }
    p.facing = { x: 0, y: 1 };
    p.face = 1;
    p.view = 1;
  } else {
    const door = findReturnDoor(room, fromRoomId);
    if (door) {
      const inward = doorInward(door);
      let spot = null;
      for (const off of [2.1, 1.5, 2.7]) {
        const tx = (door.x + 0.5) * TILE + inward.x * TILE * off;
        const ty = (door.y + 0.5) * TILE + inward.y * TILE * off;
        if (ty > 10 && ty < room.h * TILE - 10 && !collides(room, tx, ty, p.r)) { spot = { x: tx, y: ty }; break; }
      }
      if (!spot) {
        spot = { x: (door.x + 0.5) * TILE + inward.x * TILE * 2.1, y: (door.y + 0.5) * TILE + inward.y * TILE * 2.1 };
      }
      p.x = spot.x; p.y = spot.y;
      p.facing = { x: inward.x, y: inward.y };
      p.view = viewForDir(inward);
      if (inward.x !== 0) p.face = inward.x < 0 ? -1 : 1;
    }
  }
  p.state = "idle";
  p.stateT = 0;
  setPlayerAnim("idle", 0, 8, 6, true);
  p.invuln = Math.max(p.invuln, 0.15);
  p.kx = p.ky = 0;

  if (!game.bgCache.has(id)) game.bgCache.set(id, buildBackground(room));
  const camT = desiredCamera();
  game.cam.x = camT.x;
  game.cam.y = camT.y;
  game.cam.shake = 0;

  const bossE = st.enemies.find((e) => (e.boss || e.mini || e.type === "warden") && e.state !== "dead");
  if (room.music === "boss" && bossE && !st.bossDead) {
    game.bossIntro = bossE.introDone ? 0 : 1.9;
    audioSetMood("boss");
    if (game.audio) { game.audio.bossActive = true; game.audio.phase2 = !!bossE.phase2; }
  } else {
    audioSetMood(room.music === "tense" ? "tense" : "calm");
    if (game.audio) game.audio.bossActive = false;
  }

  if (ui.roomeyebrow) {
    ui.roomeyebrow.textContent = game.run.mode === "descent" && game.run.floorPlan
      ? `FLOOR ${String(game.run.floor).padStart(2, "0")} · ${game.run.floorPlan.biome.name.toUpperCase()}`
      : "ASHEN VOW";
  }
  showRoomCard(room, opts.initial && game.run.mode === "descent" && game.run.floorPlan
    ? game.run.floorPlan.biome.warning
    : null);
  refreshSigils(true);
  updateBossBar();
  updateFloorHud(true);
  setPrompt("");
  game.sigilSig = "";
  game.hudSig = "";
  if (first && room.secret) {
    const desc = game.run.mode === "descent" ? "The floor plan forgot this room." : "The water kept its promise.";
    setTimeout(() => {
      if (game.mode === "play") showToast("A hidden chamber", desc, { icon: ICON.flame, dur: 3 });
    }, 600);
  }
  if (first && room.kind === "elite") {
    const elite = st.enemies.find((e) => e.elite);
    setTimeout(() => {
      if (game.mode === "play") showToast(elite && elite.name ? elite.name : "An elite keeps this watch", "Something larger than the floor stalks here.", { icon: ICON.skull, dur: 3.6 });
    }, 900);
  }
}

/* ---------------------------- static backdrop ---------------------------- */
function drawTileTo(g, index, dx, dy, scale = 1) {
  const img = images.tiles;
  const sx = (index % 8) * 32, sy = Math.floor(index / 8) * 32;
  g.drawImage(img, sx, sy, 32, 32, Math.round(dx), Math.round(dy), 32 * scale, 32 * scale);
}

function drawIcon(g, icon, x, y, scale = 1) {
  const sx = (icon % 8) * 16, sy = Math.floor(icon / 8) * 16;
  g.drawImage(images.icons, sx, sy, 16, 16, Math.round(x), Math.round(y), 16 * scale, 16 * scale);
}

function wallTileIndex(room, x, y) {
  const h = hash2(x, y, room.w);
  if (["ossuary", "cellar", "vault"].includes(room.theme) && h % 5 === 0) return 10;
  return h % 2 ? 8 : 9;
}

function drawRug(g, rug) {
  const styles = {
    crimson: { edge: "#260a14", rim: "#7c521d", field: "#521626", inner: "#84263a", hi: "#b23a4b", motif: "#e6b455" },
    azure: { edge: "#0c1a2e", rim: "#3f91aa", field: "#152f4f", inner: "#235a7c", hi: "#3f91aa", motif: "#7fd2d4" },
    verdant: { edge: "#0e2a23", rim: "#57b184", field: "#1d4d3d", inner: "#2f7a5c", hi: "#57b184", motif: "#8be3b7" },
  };
  const c = styles[rug.style] || styles.crimson;
  const x = rug.x * TILE, y = rug.y * TILE, w = rug.w * TILE, h = rug.h * TILE;
  g.fillStyle = c.edge; g.fillRect(x, y, w, h);
  g.fillStyle = c.rim; g.fillRect(x + 3, y + 3, w - 6, h - 6);
  g.fillStyle = c.field; g.fillRect(x + 5, y + 5, w - 10, h - 10);
  g.fillStyle = c.inner; g.fillRect(x + 9, y + 9, w - 18, h - 18);
  g.fillStyle = c.hi;
  g.fillRect(x + 9, y + 9, w - 18, 1);
  g.fillRect(x + 9, y + h - 10, w - 18, 1);
  g.fillStyle = c.motif;
  const cx = x + w / 2;
  for (let yy = y + 26; yy < y + h - 16; yy += 40) {
    for (let k = -1; k <= 1; k++) {
      const px = cx + k * 12;
      g.globalAlpha = 0.3;
      g.fillRect(px, yy, 2, 2);
      g.fillRect(px - 4, yy + 4, 2, 2);
      g.fillRect(px + 4, yy + 4, 2, 2);
      g.fillRect(px, yy + 8, 2, 2);
      g.globalAlpha = 1;
    }
  }
  for (let i = 0; i < 12; i++) {
    const hsh = hash2(rug.x, rug.y, i);
    g.fillStyle = i % 3 === 0 ? c.hi : c.edge;
    g.globalAlpha = 0.25;
    g.fillRect(x + 8 + (hsh % Math.max(1, w - 16)), y + 8 + ((hsh >> 8) % Math.max(1, h - 16)), 2, 1);
    g.globalAlpha = 1;
  }
}

function drawRuneRing(g, ring, palette = "verdant") {
  const cx = (ring.cx + 0.5) * TILE, cy = (ring.cy + 0.5) * TILE;
  const rx = ring.rx * TILE, ry = ring.ry * TILE;
  const cols = palette === "ember"
    ? { outer: "#4a1c0c", mid: "#8a3313", bright: "#d55f1e", glow: "#f59b3d" }
    : { outer: "#0e2a23", mid: "#1d4d3d", bright: "#2f7a5c", glow: "#57b184" };
  g.save();
  g.lineCap = "round";
  g.strokeStyle = cols.outer; g.lineWidth = 5;
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.stroke();
  g.strokeStyle = cols.mid; g.lineWidth = 2;
  g.beginPath(); g.ellipse(cx, cy, rx - 4, ry - 4, 0, 0, TAU); g.stroke();
  g.strokeStyle = cols.bright; g.lineWidth = 1;
  g.beginPath(); g.ellipse(cx, cy, rx * 0.68, ry * 0.68, 0, 0, TAU); g.stroke();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const x0 = cx + Math.cos(a) * (rx - 6), y0 = cy + Math.sin(a) * (ry - 6);
    const x1 = cx + Math.cos(a) * (rx + 5), y1 = cy + Math.sin(a) * (ry + 5);
    if (i % 3 === 0) {
      g.strokeStyle = cols.glow; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
  }
  g.strokeStyle = cols.glow; g.lineWidth = 1.5;
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + Math.PI / 4;
    const px = cx + Math.cos(a) * rx * 0.68, py = cy + Math.sin(a) * ry * 0.68;
    g.beginPath();
    g.moveTo(px - 4, py); g.lineTo(px, py - 5); g.lineTo(px + 4, py); g.lineTo(px, py + 5); g.closePath();
    g.stroke();
  }
  g.restore();
}

function buildBackground(room) {
  const c = document.createElement("canvas");
  c.width = room.w * TILE;
  c.height = room.h * TILE;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.fillStyle = "#07060a";
  g.fillRect(0, 0, c.width, c.height);

  for (let y = 0; y < room.h; y++) {
    for (let x = 0; x < room.w; x++) {
      const ch = room.grid[y][x];
      const px = x * TILE, py = y * TILE;
      if (ch === "#") {
        let idx = wallTileIndex(room, x, y);
        const decor = room.wallDecor.find((w) => w.x === x && w.y === y);
        if (decor) idx = decor.t === "gargoyle" ? 13 : 15;
        drawTileTo(g, idx, px, py);
      } else if (ch === "D") {
        drawTileTo(g, wallTileIndex(room, x, y), px, py);
      } else {
        const h = hash2(x, y, room.w * 3);
        let idx = FLOOR_TILE[ch];
        if (idx === -1 || idx === undefined) idx = h % 3;
        drawTileTo(g, idx, px, py);
      }
    }
  }
  for (const rug of room.rugs) drawRug(g, rug);
  for (const ring of room.rings) {
    drawRuneRing(g, ring, room.ringPalette || (room.theme === "boss" ? "ember" : "verdant"));
  }
  if (room.tint) {
    g.save();
    g.globalCompositeOperation = "overlay";
    g.globalAlpha = room.tintAlpha || 0.12;
    g.fillStyle = room.tint;
    g.fillRect(0, 0, c.width, c.height);
    g.restore();
  }

  // damp stone gives way to darkness at every edge
  const top = g.createLinearGradient(0, TILE, 0, TILE * 4);
  top.addColorStop(0, "rgba(3,3,6,0.75)");
  top.addColorStop(1, "rgba(3,3,6,0)");
  g.fillStyle = top;
  g.fillRect(0, TILE, c.width, TILE * 3);
  const left = g.createLinearGradient(0, 0, TILE * 2, 0);
  left.addColorStop(0, "rgba(3,3,6,0.6)");
  left.addColorStop(1, "rgba(3,3,6,0)");
  g.fillStyle = left; g.fillRect(0, 0, TILE * 2, c.height);
  const right = g.createLinearGradient(c.width, 0, c.width - TILE * 2, 0);
  right.addColorStop(0, "rgba(3,3,6,0.6)");
  right.addColorStop(1, "rgba(3,3,6,0)");
  g.fillStyle = right; g.fillRect(c.width - TILE * 2, 0, TILE * 2, c.height);
  const bottom = g.createLinearGradient(0, c.height - TILE * 2, 0, c.height);
  bottom.addColorStop(0, "rgba(3,3,6,0)");
  bottom.addColorStop(1, "rgba(3,3,6,0.55)");
  g.fillStyle = bottom; g.fillRect(0, c.height - TILE * 2, c.width, TILE * 2);
  return c;
}

/* --------------------------- collision / sight --------------------------- */
function isSolidTile(room, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= room.w || ty >= room.h) return true;
  const ch = room.grid[ty][tx];
  if (ch === "#") return true;
  if (ch === "D") {
    const door = doorAt(room, tx, ty);
    return door ? !doorPassable(door) : true;
  }
  return room.solidKeys.has(`${tx},${ty}`);
}

function isWallTile(room, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= room.w || ty >= room.h) return true;
  const ch = room.grid[ty][tx];
  if (ch === "#") return true;
  if (ch === "D") {
    const door = doorAt(room, tx, ty);
    return door ? !doorPassable(door) : true;
  }
  return false;
}

function doorPassable(door) {
  const room = game.room;
  if (!room) return false;
  const st = game.run.roomStates[room.id];
  if (!st.cleared && !(door.secret && st.secrets[door.id]?.broken)) return false;
  if (door.secret) return !!st.secrets[door.id]?.broken;
  if (door.puzzle) return !!st.puzzleSolved;
  if (door.gate) return game.sigils >= SIGILS.length;
  if (game.run.mode === "keep" && room.id === "warden_gate") return !!st.bossDead;
  return true;
}

function collides(room, x, y, r) {
  const pts = [[0, 0]];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (const [ox, oy] of pts) {
    const tx = Math.floor((x + ox) / TILE), ty = Math.floor((y + oy) / TILE);
    if (isSolidTile(room, tx, ty)) return true;
  }
  return false;
}

function tryMove(ent, dx, dy) {
  const room = game.room;
  let moved = false;
  if (dx && !collides(room, ent.x + dx, ent.y, ent.r)) { ent.x += dx; moved = true; }
  if (dy && !collides(room, ent.x, ent.y + dy, ent.r)) { ent.y += dy; moved = true; }
  return moved;
}

function moveToward(ent, tx, ty, speed, dt) {
  const dx = tx - ent.x, dy = ty - ent.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.01) return false;
  const nx = dx / d, ny = dy / d;
  const step = speed * statusSlow(ent) * dt;
  const bx = ent.x, by = ent.y;
  if (!tryMove(ent, nx * step, ny * step) || (Math.abs(ent.x - bx) < 0.01 && Math.abs(ent.y - by) < 0.01)) {
    tryMove(ent, -ny * step, nx * step);
  }
  return Math.hypot(ent.x - bx, ent.y - by) > 0.01;
}

function hasLOS(room, x0, y0, x1, y1) {
  const d = dist(x0, y0, x1, y1);
  const steps = Math.ceil(d / 10);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const tx = Math.floor((x0 + (x1 - x0) * t) / TILE);
    const ty = Math.floor((y0 + (y1 - y0) * t) / TILE);
    if (isWallTile(room, tx, ty)) return false;
  }
  return true;
}

function applyKnockback(ent, dt) {
  if (!ent.kx && !ent.ky) return;
  tryMove(ent, ent.kx * dt, ent.ky * dt);
  const damp = Math.pow(0.0025, dt);
  ent.kx *= damp;
  ent.ky *= damp;
  if (Math.abs(ent.kx) < 2) ent.kx = 0;
  if (Math.abs(ent.ky) < 2) ent.ky = 0;
}

/* ------------------------------ camera ------------------------------ */
function cameraAxis(center, roomPx, view) {
  const slack = roomPx - view;
  if (slack <= 0) return slack / 2;
  return clamp(center - view / 2, 0, slack);
}

function desiredCamera() {
  if (!game.room || !game.player) return { x: 0, y: 0 };
  const room = game.room, p = game.player;
  const lead = portraitView ? viewH * 0.035 : -40;
  return {
    x: cameraAxis(p.x, room.w * TILE, viewW),
    y: cameraAxis(p.y + lead, room.h * TILE, viewH),
  };
}
function updateCamera(dt, follow = true) {
  if (follow) {
    const t = desiredCamera();
    const k = Math.min(1, dt * (portraitView ? 13 : 8));
    game.cam.x = lerp(game.cam.x, t.x, k);
    game.cam.y = lerp(game.cam.y, t.y, k);
  }
  game.cam.shake = Math.max(0, game.cam.shake - dt * 34);
}
function addShake(n) { game.cam.shake = Math.min(10, Math.max(game.cam.shake, n)); }

/* ------------------------------ player ------------------------------ */
function setPlayerAnim(name, row, count, fps, loop) {
  const p = game.player;
  if (p.animName === name) return;
  p.animName = name;
  p.anim.row = row; p.anim.count = count; p.anim.fps = fps; p.anim.t = 0; p.anim.loop = loop;
}

function viewForDir(d) {
  if (!d) return game.player ? game.player.view : 1;
  if (Math.abs(d.x) >= Math.abs(d.y)) return 0;
  return d.y > 0 ? 1 : 2;
}

function tickAnim(a, dt) {
  a.anim.t += dt;
  if (!a.anim.loop) {
    const dur = a.anim.count / a.anim.fps;
    if (a.anim.t > dur) a.anim.t = dur;
  }
}
function animCol(a) {
  const a2 = a.anim;
  let col = Math.floor(a2.t * a2.fps);
  if (a2.loop) col %= a2.count;
  else col = Math.min(col, a2.count - 1);
  return col;
}

function playerAimDir() {
  const p = game.player;
  if (input.aimWorld) {
    const dx = input.aimWorld.x - p.x, dy = input.aimWorld.y - (p.y - 14);
    const d = Math.hypot(dx, dy);
    if (d > 4) return { x: dx / d, y: dy / d };
  }
  const mv = readMove();
  if (mv.x || mv.y) return norm(mv.x, mv.y);
  if (p.moveDir && (p.moveDir.x || p.moveDir.y)) return norm(p.moveDir.x, p.moveDir.y);
  return norm(p.facing.x, p.facing.y);
}

function startAttack(step) {
  const p = game.player;
  const atk = ATTACKS[step];
  const dir = playerAimDir();
  p.state = "attack";
  p.stateT = 0;
  p.atkStep = step;
  p.atkTime = 0;
  p.atkBuffered = false;
  p.atkDir = dir;
  p.atkAngle = Math.atan2(dir.y, dir.x);
  input.aimWorld = null;
  p.facing = dir;
  p.view = viewForDir(dir);
  if (Math.abs(dir.x) > 0.18) p.face = dir.x < 0 ? -1 : 1;
  setPlayerAnim("atk" + step, atk.row, atk.count, atk.count / atk.dur, false);
  if (game.audio) game.audio.swing(step);
}

function startDash() {
  const p = game.player;
  const mv = readMove();
  const dir = (mv.x || mv.y) ? norm(mv.x, mv.y) : norm(p.moveDir.x, p.moveDir.y);
  if (!dir.x && !dir.y) { dir.x = p.face; dir.y = 0; }
  p.state = "dash";
  p.stateT = 0;
  p.dashT = 0;
  p.dashDir = dir;
  p.dashCd = maxDashCd();
  p.invuln = Math.max(p.invuln, 0.26);
  p.facing = dir;
  p.view = viewForDir(dir);
  if (Math.abs(dir.x) > 0.18) p.face = dir.x < 0 ? -1 : 1;
  setPlayerAnim("dash", 5, 8, 47, false);
  p.ghostT = 0;
  if (game.audio) game.audio.dash();
  spawnParticles(p.x, p.y - 2, { count: 7, colors: ["#4b4659", "#5a5566", "#736d80"], speed: 26, life: 0.35, size: 2, grav: 20, spread: Math.PI * 2, dir: Math.PI / 2 });
  for (let i = 0; i < 3; i++) {
    game.fxLights.push({ x: p.x, y: p.y - 20, r: 26, life: 0.25, max: 0.25, color: "warm" });
  }
}

/* -------------------------------- oaths -------------------------------- */
function skillTotal(def) {
  return skillCooldown(def, (game.gearTotals && game.gearTotals.haste) || 0);
}

function initSkillsForRun() {
  const oath = normalizeOath(metaCache.oath, metaCache.skills);
  game.skills = oath.map((id) => {
    const def = SKILL_BY_ID[id];
    return { id, cd: 0, total: def ? skillTotal(def) : 0 };
  });
  game.skillSig = "";
  game.skillHud = null;
  renderSkillHud();
}

function refreshSkillTotals() {
  if (!game.skills) return;
  for (const s of game.skills) {
    const def = SKILL_BY_ID[s.id];
    if (!def) continue;
    const total = skillTotal(def);
    s.total = total;
    if (s.cd > total) s.cd = total;
  }
  game.skillSig = "";
  updateSkillHud(true);
}

function skillGlyphSpan(def) {
  return `<span class="skill-glyph" style="background-position:${iconStyle(def.icon)}"></span>`;
}

function renderSkillHud() {
  const list = game.skills || [];
  game.skillHud = { desk: [], touch: [] };
  if (ui.skills) {
    ui.skills.innerHTML = list.map((s, i) => {
      const def = SKILL_BY_ID[s.id];
      if (!def) return "";
      return `<div class="skill-slot" data-slot="${i}" style="--oath:${def.color}" title="${def.name} — ${def.desc}">
        <span class="skill-key">${SKILL_KEYS[i] || i + 1}</span>
        ${skillGlyphSpan(def)}
        <i class="skill-sweep"></i>
        <span class="skill-timer"></span>
      </div>`;
    }).join("");
    game.skillHud.desk = [...ui.skills.querySelectorAll("[data-slot]")].map((el) => ({
      el, sweep: el.querySelector(".skill-sweep"), timer: el.querySelector(".skill-timer"),
    }));
  }
  if (ui.touchSkills) {
    ui.touchSkills.innerHTML = list.map((s, i) => {
      const def = SKILL_BY_ID[s.id];
      if (!def) return "";
      return `<button type="button" class="touch-skill" data-slot="${i}" style="--oath:${def.color}" aria-label="${def.name}">
        ${skillGlyphSpan(def)}
        <span class="skill-key">${SKILL_KEYS[i] || i + 1}</span>
        <i class="skill-sweep"></i>
        <span class="skill-timer"></span>
      </button>`;
    }).join("");
    game.skillHud.touch = [...ui.touchSkills.querySelectorAll("[data-slot]")].map((el) => ({
      el, sweep: el.querySelector(".skill-sweep"), timer: el.querySelector(".skill-timer"),
    }));
  }
  updateSkillHud(true);
}

function updateSkillHud(force = false) {
  const list = game.skills;
  const hud = game.skillHud;
  if (!list || !hud) return;
  const sig = list.map((s) => (s.cd > 0.001 ? Math.ceil(s.cd * 10) : "ready")).join(",");
  if (!force && sig === game.skillSig) return;
  game.skillSig = sig;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const remain = Math.max(0, s.cd);
    const ready = remain <= 0.001;
    const frac = s.total > 0 ? clamp(remain / s.total, 0, 1) : 0;
    const label = ready ? "" : remain >= 10 ? String(Math.ceil(remain)) : remain.toFixed(1);
    for (const set of [hud.desk, hud.touch]) {
      const ref = set && set[i];
      if (!ref) continue;
      ref.el.classList.toggle("ready", ready);
      if (ref.sweep) ref.sweep.style.height = `${Math.round(frac * 100)}%`;
      if (ref.timer) ref.timer.textContent = label;
    }
  }
}

function flashSkillDenied(slot) {
  const hud = game.skillHud;
  if (!hud) return;
  for (const set of [hud.desk, hud.touch]) {
    const ref = set && set[slot];
    if (!ref) continue;
    ref.el.classList.remove("denied");
    void ref.el.offsetWidth;
    ref.el.classList.add("denied");
    clearTimeout(ref.denyTimer);
    ref.denyTimer = setTimeout(() => ref.el.classList.remove("denied"), 260);
  }
}

function updateSkillTimers(dt) {
  if (!game.skills) return;
  for (const s of game.skills) s.cd = Math.max(0, s.cd - dt);
}

function livingEnemies() {
  return game.enemies.filter((e) => e.state !== "dying" && e.state !== "dead");
}

function nearestEnemyInRange(x, y, range) {
  let best = null, bestD = range;
  for (const e of livingEnemies()) {
    const d = dist(x, y, e.x, e.y - e.def.hitY * 0.5);
    if (d <= bestD && hasLOS(game.room, x, y - 10, e.x, e.y - e.def.hitY)) { best = e; bestD = d; }
  }
  return best;
}

function nearestOtherEnemy(src, radius) {
  let best = null, bestD = radius;
  for (const e of livingEnemies()) {
    if (e === src) continue;
    const d = dist(src.x, src.y, e.x, e.y);
    if (d <= bestD) { best = e; bestD = d; }
  }
  return best;
}

function tryCastSkill(slot) {
  const p = game.player;
  const s = game.skills && game.skills[slot];
  const def = s ? SKILL_BY_ID[s.id] : null;
  if (!p || !def || game.mode !== "play" || game.transition) return false;
  if (p.state === "dead" || p.state === "hurt" || p.state === "dash" || p.state === "cast") return false;
  if (s.cd > 0.001) {
    flashSkillDenied(slot);
    if (game.audio) game.audio.locked();
    return false;
  }
  if (def.costHearts && p.hp <= def.costHearts * 2) {
    flashSkillDenied(slot);
    floatText("TOO WEAK", p.x, p.y - 52, "#d96a6c", 1);
    if (game.audio) game.audio.locked();
    return false;
  }
  if (def.id === "chain_spark" && !nearestEnemyInRange(p.x, p.y - 16, def.range)) {
    flashSkillDenied(slot);
    floatText("NO TARGET", p.x, p.y - 52, "#ffe9a8", 1);
    if (game.audio) game.audio.locked();
    return false;
  }
  const aim = playerAimDir();
  s.cd = skillTotal(def);
  s.total = s.cd;
  p.state = "cast";
  p.stateT = 0;
  p.castId = def.id;
  p.castT = 0;
  p.castDur = def.cast || 0.2;
  p.facing = aim;
  p.view = viewForDir(aim);
  if (Math.abs(aim.x) > 0.18) p.face = aim.x < 0 ? -1 : 1;
  const count = 10;
  p.animName = "cast";
  p.anim = { row: 2, count, fps: count / p.castDur, t: 0, loop: false };
  input.attack = false;
  input.dash = false;
  input.aimWorld = null;
  game.stats.skillsCast = (game.stats.skillsCast || 0) + 1;
  castSkill(def, aim);
  game.skillSig = "";
  updateSkillHud(true);
  return true;
}

function castSkill(def, aim) {
  if (!def) return;
  if (def.id === "sunder") castSunder(def, aim);
  else if (def.id === "ember_step") castEmberStep(def, aim);
  else if (def.id === "aegis") castAegis(def);
  else if (def.id === "frost_nova") castFrostNova(def);
  else if (def.id === "chain_spark") castChainSpark(def, aim);
  else if (def.id === "blood_rite") castBloodRite(def);
}

function skillHitEnemy(e, def, ang, mult = 1) {
  if (!e || e.state === "dying" || e.state === "dead") return false;
  const base = skillDamage(def.base, game.gearTotals || {}, game.metaDmg);
  const critChance = Math.min(60, (hasRelic("grave_eye") ? 15 : 0) + ((game.gearTotals && game.gearTotals.precision) || 0));
  const crit = Math.random() * 100 < critChance;
  hitEnemy(e, Math.max(1, Math.round(base * mult * (crit ? 2 : 1))), ang, crit);
  if (e.state !== "dying" && e.state !== "dead" && def.status) addEnemyStatus(e, def.status, 1);
  return true;
}

function addEnemyStatus(e, id, stacks = 1) {
  const def = STATUS_DEFS[id];
  if (!def || !e) return;
  const boss = !!(e.boss || e.mini || e.type === "warden");
  if (!applyStatus(e, id, { boss, stacks })) return;
  e.barT = Math.max(e.barT, 3.2);
  const colors = id === "burn" ? ["#f59b3d", "#ffd88a", "#d55f1e"]
    : id === "chill" ? ["#9fc2ea", "#e6f3ff", "#cfd6df"]
      : id === "bleed" ? ["#d96a6c", "#ffd0cb", "#84263a"]
        : ["#ffe9a8", "#fffdf4", "#e6b455"];
  spawnParticles(e.x, e.y - e.def.hitY * 0.7, {
    count: 6, colors, speed: 36, life: 0.42, size: 1,
    grav: id === "burn" ? -30 : 50, spread: TAU, add: true,
  });
  if (id === "shock" && game.audio) game.audio.orbHit();
}

function castSunder(def, aim) {
  const p = game.player;
  const ang = Math.atan2(aim.y, aim.x);
  const ox = p.x, oy = p.y - 16;
  tryMove(p, Math.cos(ang) * 10, Math.sin(ang) * 10);
  game.slashes.push({ x: p.x, y: p.y - 18, ang, range: def.range + 8, arc: def.arc, life: 0.3, max: 0.3, big: true });
  spawnParticles(p.x + Math.cos(ang) * 30, p.y - 16 + Math.sin(ang) * 30, {
    count: 12, colors: ["#f8e4a0", "#e6b455", "#fffdf4"], speed: 64, life: 0.38,
    size: 1, grav: 16, spread: 1.1, dir: ang, add: true,
  });
  spawnBlast(p.x, p.y - 4, { r1: def.range * 0.8, color: "#f8e4a0", life: 0.32, width: 2, fill: 0.05 });
  game.fxLights.push({ x: p.x + Math.cos(ang) * 20, y: p.y - 18, r: 58, life: 0.3, max: 0.3, color: "gold" });
  let hits = 0;
  for (const e of livingEnemies()) {
    const ey = e.y - e.def.hitY;
    const d = dist(ox, oy, e.x, ey);
    if (d > def.range + e.def.hitR) continue;
    const a = Math.atan2(ey - oy, e.x - ox);
    if (Math.abs(angDiff(a, ang)) > def.arc / 2 + 0.16) continue;
    if (skillHitEnemy(e, def, a)) hits++;
  }
  if (hits) {
    game.hitstop = Math.max(game.hitstop, 0.065);
    addShake(5);
    p.bloodHits += hits;
  }
  if (game.audio) game.audio.swing(2);
}

function castEmberStep(def, aim) {
  const p = game.player;
  const fromX = p.x, fromY = p.y;
  const steps = 6;
  for (let i = 0; i < steps; i++) tryMove(p, aim.x * def.distance / steps, aim.y * def.distance / steps);
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    game.ghosts.push({
      x: lerp(fromX, p.x, t), y: lerp(fromY, p.y, t),
      face: p.face, view: p.view, frame: 0, row: 0, life: 0.22, max: 0.22,
    });
  }
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    spawnParticles(lerp(fromX, p.x, t) + rand(-5, 5), lerp(fromY, p.y, t) - 4 + rand(-4, 4), {
      count: 1, colors: ["#f59b3d", "#ffd88a", "#d55f1e"], speed: 24, life: 0.45,
      size: 1, grav: -28, spread: TAU, add: true,
    });
  }
  p.invuln = Math.max(p.invuln, 0.22);
  const hitR = def.radius + 10;
  let hits = 0;
  for (const e of livingEnemies()) {
    const cx = e.x, cy = e.y - e.def.hitY * 0.6;
    let best = Infinity;
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      best = Math.min(best, dist(lerp(fromX, p.x, t), lerp(fromY, p.y, t), cx, cy));
    }
    if (best > hitR + e.def.hitR) continue;
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    if (skillHitEnemy(e, def, a)) hits++;
  }
  spawnBlast(fromX, fromY - 2, { r0: 6, r1: def.radius + 16, color: "#f59b3d", life: 0.4, width: 2, fill: 0.08 });
  spawnBlast(p.x, p.y - 2, { r0: 4, r1: def.radius + 10, color: "#ffd88a", life: 0.28, width: 2, fill: 0.1 });
  game.fxLights.push({ x: p.x, y: p.y - 18, r: 70, life: 0.35, max: 0.35, color: "flame" });
  if (hits) { game.hitstop = Math.max(game.hitstop, 0.05); addShake(4); }
  if (game.audio) game.audio.dash();
  floatText("EMBER", p.x, p.y - 50, "#f59b3d", 0.85);
}

function castAegis(def) {
  const p = game.player;
  p.ward = def.ward;
  p.wardMax = def.ward;
  const radius = def.radius;
  for (const e of livingEnemies()) {
    if (dist(p.x, p.y, e.x, e.y) > radius + e.def.hitR) continue;
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    const big = !!(e.boss || e.mini || e.type === "warden");
    e.kx += Math.cos(a) * (big ? 40 : 150);
    e.ky += Math.sin(a) * (big ? 24 : 95);
    if (!big) {
      e.state = "hurt";
      e.stateT = 0;
      e.attack = null;
      e.aware = true;
      setEnemyAnim(e, "hurt");
    }
  }
  spawnBlast(p.x, p.y - 2, { r0: 8, r1: radius, color: "#cfd6df", life: 0.5, width: 2, fill: 0.09 });
  spawnBlast(p.x, p.y - 2, { r0: 4, r1: radius * 0.72, color: "#9fc2ea", life: 0.34, width: 1, fill: 0.05 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    spawnParticles(p.x + Math.cos(a) * radius * 0.55, p.y - 10 + Math.sin(a) * radius * 0.4, {
      count: 1, colors: ["#cfd6df", "#e6f3ff", "#9fc2ea"], speed: 34, life: 0.5,
      size: 1, grav: -18, spread: TAU, add: true,
    });
  }
  game.fxLights.push({ x: p.x, y: p.y - 20, r: radius * 0.8, life: 0.55, max: 0.55, color: "cold" });
  floatText("AEGIS", p.x, p.y - 52, "#dfe9f7", 0.9);
  addShake(2.5);
  if (game.audio) game.audio.chime(392, 0.035, 1.1);
}

function castFrostNova(def) {
  const p = game.player;
  const radius = def.radius;
  let shattered = 0;
  for (let i = game.projectiles.length - 1; i >= 0; i--) {
    const pr = game.projectiles[i];
    if (dist(p.x, p.y, pr.x, pr.y) <= radius + 6) {
      burstProjectile(pr);
      game.projectiles.splice(i, 1);
      shattered++;
    }
  }
  let hits = 0;
  for (const e of livingEnemies()) {
    if (dist(p.x, p.y, e.x, e.y) > radius + e.def.hitR) continue;
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    if (skillHitEnemy(e, def, a)) hits++;
  }
  spawnBlast(p.x, p.y - 2, { r0: 10, r1: radius, color: "#cfe6ff", life: 0.55, width: 3, fill: 0.12 });
  spawnBlast(p.x, p.y - 2, { r0: 6, r1: radius * 0.8, color: "#9fc2ea", life: 0.4, width: 1, fill: 0.06 });
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    spawnParticles(p.x + Math.cos(a) * radius * 0.4, p.y - 12 + Math.sin(a) * radius * 0.35, {
      count: 1, colors: ["#cfe6ff", "#a8c4e0", "#ffffff"], speed: 55, life: 0.55,
      size: 1, grav: -24, spread: TAU, add: true,
    });
  }
  game.fxLights.push({ x: p.x, y: p.y - 18, r: radius, life: 0.55, max: 0.55, color: "cold" });
  addShake(hits || shattered ? 5 : 3);
  if (game.audio) { game.audio.slam(); game.audio.chime(587.33, 0.03, 1.4); }
  floatText("FROST", p.x, p.y - 52, "#cfe6ff", 0.9);
}

function castChainSpark(def, aim) {
  const p = game.player;
  const targets = livingEnemies()
    .filter((e) => dist(p.x, p.y - 16, e.x, e.y - e.def.hitY) <= def.range)
    .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))
    .slice(0, def.targets || 3);
  if (!targets.length) return;
  let px = p.x, py = p.y - 20;
  for (let i = 0; i < targets.length; i++) {
    const e = targets[i];
    const tx = e.x, ty = e.y - e.def.hitY * 0.8;
    spawnBolt(px, py, tx, ty, "#ffe9a8", 0.22);
    spawnParticles(tx, ty, {
      count: 7, colors: ["#ffe9a8", "#fffdf4", "#e6b455"], speed: 44,
      life: 0.35, size: 1, grav: 20, spread: TAU, add: true,
    });
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    skillHitEnemy(e, def, a, i === 0 ? 1 : 0.8);
    px = tx; py = ty;
  }
  game.fxLights.push({ x: p.x, y: p.y - 20, r: 55, life: 0.3, max: 0.3, color: "gold" });
  addShake(3.5);
  if (game.audio) game.audio.projectile();
  floatText("SPARK", p.x, p.y - 52, "#ffe9a8", 0.85);
}

function castBloodRite(def) {
  const p = game.player;
  const cost = (def.costHearts || 2) * 2;
  p.hp = Math.max(1, p.hp - cost);
  refreshHearts();
  floatText(`-${def.costHearts || 2}`, p.x, p.y - 54, "#d96a6c", 1.1);
  spawnParticles(p.x, p.y - 20, {
    count: 10, colors: ["#d96a6c", "#84263a", "#ffd0cb"], speed: 48,
    life: 0.45, size: 2, grav: 70, spread: TAU,
  });
  let hits = 0;
  for (const e of livingEnemies()) {
    if (dist(p.x, p.y, e.x, e.y) > def.radius + e.def.hitR) continue;
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    if (skillHitEnemy(e, def, a)) hits++;
  }
  if (hits) {
    const healed = Math.min(def.maxHealHearts || 3, hits * (def.healHearts || 1)) * 2;
    healPlayer(healed, { silent: true, color: "#ffd0cb" });
    for (const e of livingEnemies()) {
      if (dist(p.x, p.y, e.x, e.y) > def.radius + e.def.hitR) continue;
      spawnParticles(e.x, e.y - e.def.hitY * 0.6, {
        count: 2, colors: ["#d96a6c", "#ffd0cb"], speed: 24,
        life: 0.4, size: 1, grav: -40, spread: TAU, add: true,
      });
    }
    game.hitstop = Math.max(game.hitstop, 0.05);
    addShake(4);
  }
  spawnBlast(p.x, p.y - 2, { r1: def.radius, color: "#d96a6c", life: 0.5, width: 2, fill: 0.1, squash: 0.5 });
  game.fxLights.push({ x: p.x, y: p.y - 16, r: 64, life: 0.4, max: 0.4, color: "blood" });
  if (game.audio) { game.audio.hurt(); if (hits) game.audio.heal(); }
}

/* ------------------------------ skill vfx ------------------------------ */
function spawnBlast(x, y, opts = {}) {
  const life = opts.life || 0.35;
  game.blasts.push({
    x, y,
    r0: opts.r0 || 4,
    r1: opts.r1 || 40,
    life, max: life,
    color: opts.color || "#fff6d0",
    width: opts.width || 2,
    fill: opts.fill ?? 0.08,
    squash: opts.squash ?? 0.55,
  });
}

function spawnBolt(x0, y0, x1, y1, color = "#ffe9a8", life = 0.2) {
  const dx = x1 - x0, dy = y1 - y0;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d, ny = dx / d;
  const segs = Math.max(4, Math.round(d / 14));
  const pts = [[x0, y0]];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const off = (Math.random() - 0.5) * Math.min(14, 4 + d * 0.08);
    pts.push([x0 + dx * t + nx * off, y0 + dy * t + ny * off]);
  }
  pts.push([x1, y1]);
  game.bolts.push({ pts, life, max: life, color });
  game.fxLights.push({ x: x1, y: y1, r: 28, life: 0.18, max: 0.18, color: "gold" });
}

function updateSkillFx(dt) {
  for (let i = game.blasts.length - 1; i >= 0; i--) {
    game.blasts[i].life -= dt;
    if (game.blasts[i].life <= 0) game.blasts.splice(i, 1);
  }
  for (let i = game.bolts.length - 1; i >= 0; i--) {
    game.bolts[i].life -= dt;
    if (game.bolts[i].life <= 0) game.bolts.splice(i, 1);
  }
}

function drawBlasts() {
  for (const b of game.blasts) {
    const k = clamp(1 - b.life / b.max, 0, 1);
    const r = lerp(b.r0, b.r1, Math.min(1, k * 1.25));
    const alpha = (1 - k) * 0.8;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(1, b.squash);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = b.width;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    if (b.fill) {
      ctx.globalAlpha = alpha * b.fill;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawBolts() {
  for (const b of game.bolts) {
    const k = clamp(b.life / b.max, 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.35 + 0.65 * k;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < b.pts.length; i++) {
      const [x, y] = b.pts[i];
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = "#fffdf4";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

function updateEnemyStatuses(dt) {
  if (!game.enemies || !game.enemies.length) return;
  for (const e of game.enemies) {
    if (e.state === "dying" || e.state === "dead") continue;
    if (!e.statuses || !Object.keys(e.statuses).length) continue;
    const events = advanceStatuses(e, dt);
    for (const ev of events) {
      if (e.state === "dying" || e.state === "dead") break;
      if (ev.type === "damage") {
        statusTickDamage(e, ev.dmg, ev.color);
      } else if (ev.type === "zap") {
        const target = nearestOtherEnemy(e, ev.radius || 78);
        const ex = e.x, ey = e.y - e.def.hitY * 0.7;
        if (target) {
          const tx = target.x, ty = target.y - target.def.hitY * 0.7;
          spawnBolt(ex, ey, tx, ty, ev.color || "#ffe9a8", 0.18);
          statusTickDamage(target, ev.dmg, ev.color);
          spawnParticles(tx, ty, {
            count: 5, colors: ["#ffe9a8", "#fffdf4"], speed: 36, life: 0.3,
            size: 1, grav: 24, spread: TAU, add: true,
          });
        } else {
          spawnParticles(ex, ey, {
            count: 4, colors: ["#ffe9a8", "#fffdf4"], speed: 26, life: 0.25,
            size: 1, grav: 12, spread: TAU, add: true,
          });
        }
      } else if (ev.type === "end") {
        const def = STATUS_DEFS[ev.status];
        if (def) {
          spawnParticles(e.x, e.y - e.def.hitY * 0.7, {
            count: 3, colors: [def.color, def.ink], speed: 18, life: 0.35,
            size: 1, grav: -12, spread: TAU, add: true,
          });
        }
      }
    }
  }
}

function statusTickDamage(e, amount, color) {
  if (!e || e.state === "dying" || e.state === "dead") return 0;
  const dmg = Math.max(1, Math.round(amount));
  e.hp -= dmg;
  e.flash = Math.max(e.flash, 0.07);
  e.barT = Math.max(e.barT, 2.6);
  const hy = e.y - e.def.hitY - 22;
  floatText(String(dmg), e.x + rand(-6, 6), hy, color || "#fff6d0", 0.85);
  spawnParticles(e.x, hy + 8, {
    count: 2, colors: [color || "#fff6d0", "#fff6d0"], speed: 22, life: 0.28,
    size: 1, grav: 40, spread: TAU, add: true,
  });
  if (e.hp <= 0) {
    const p = game.player;
    const ang = p ? Math.atan2(e.y - p.y, e.x - p.x) : rand(0, TAU);
    killEnemy(e, ang);
    return dmg;
  }
  const big = !!(e.boss || e.mini || e.type === "warden");
  if (big && !e.phase2 && e.hp <= e.maxHp * 0.5) startPhase2(e);
  return dmg;
}

function doPlayerHit() {
  const p = game.player;
  const atk = ATTACKS[p.atkStep];
  const ang = p.atkAngle;
  const ox = p.x, oy = p.y - 16;
  tryMove(p, Math.cos(ang) * atk.lunge, Math.sin(ang) * atk.lunge);
  game.slashes.push({ x: p.x, y: p.y - 18, ang, range: atk.range + 8, arc: atk.arc, life: 0.24, max: 0.24, step: p.atkStep });
  spawnParticles(p.x + Math.cos(ang) * 22, p.y - 16 + Math.sin(ang) * 22, {
    count: 5, colors: ["#f8e4a0", "#e6b455", "#fffdf4"], speed: 50, life: 0.25, size: 1, grav: 0, spread: 0.9, dir: ang, add: true,
  });
  let hitAny = false;
  for (const e of game.enemies) {
    if (e.state === "dying" || e.state === "dead") continue;
    const ex = e.x, ey = e.y - e.def.hitY;
    const d = dist(ox, oy, ex, ey);
    if (d > atk.range + e.def.hitR) continue;
    const a = Math.atan2(ey - oy, ex - ox);
    if (Math.abs(angDiff(a, ang)) > atk.arc / 2 + 0.12) continue;
    const gt = game.gearTotals || {};
    let dmg = (atk.dmg + (gt.power || 0)) * (game.metaDmg || 1) * (1 + (gt.edge || 0) / 100);
    if (hasRelic("bone_crown")) dmg = Math.round(dmg * 1.25);
    const critChance = Math.min(60, (hasRelic("grave_eye") ? 15 : 0) + (gt.precision || 0));
    const crit = Math.random() * 100 < critChance;
    if (crit) dmg *= 2;
    hitEnemy(e, dmg, ang, crit);
    hitAny = true;
  }
  for (let i = game.projectiles.length - 1; i >= 0; i--) {
    const pr = game.projectiles[i];
    const d = dist(ox, oy, pr.x, pr.y);
    if (d > atk.range + 12) continue;
    const a = Math.atan2(pr.y - oy, pr.x - ox);
    if (Math.abs(angDiff(a, ang)) > atk.arc / 2 + 0.15) continue;
    burstProjectile(pr, false);
    game.projectiles.splice(i, 1);
    if (game.audio) game.audio.orbHit();
  }
  const room = game.room;
  for (const door of room.doors) {
    if (!door.secret) continue;
    const st = game.roomState;
    const sec = st.secrets[door.id];
    if (!sec || sec.broken) continue;
    const dx = (door.x + 0.5) * TILE, dy = (door.y + 0.5) * TILE;
    const d = dist(ox, oy, dx, dy);
    if (d > atk.range + 18) continue;
    const a = Math.atan2(dy - oy, dx - ox);
    if (Math.abs(angDiff(a, ang)) > atk.arc / 2 + 0.2) continue;
    damageSecret(door, 24);
    hitAny = true;
  }
  if (hitAny) {
    game.hitstop = Math.max(game.hitstop, 0.055);
    addShake(3.2);
    p.bloodHits++;
    if (p.bloodHits % 5 === 0) healPlayer(1, { silent: true, color: "#8be3b7" });
    const siphon = (game.gearTotals && game.gearTotals.siphon) || 0;
    if (siphon > 0 && Math.random() * 100 < siphon) healPlayer(1, { silent: true, color: "#8be3b7" });
  }
}

function updatePlayer(dt) {
  const p = game.player;
  if (!p) return;
  p.invuln = Math.max(0, p.invuln - dt);
  p.flash = Math.max(0, p.flash - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  if (p.ward > 0) {
    p.ward = Math.max(0, p.ward - dt);
    if (p.ward === 0 && p.wardMax > 0) {
      spawnParticles(p.x, p.y - 22, {
        count: 8, colors: ["#cfd6df", "#e6f3ff", "#9fc2ea"], speed: 30,
        life: 0.4, size: 1, grav: 30, spread: TAU, add: true,
      });
    }
  }
  const mv = readMove();
  if (mv.x || mv.y) p.moveDir = { x: mv.x, y: mv.y };

  if (p.state === "dead") { p.stateT += dt; tickAnim(p, dt); return; }

  if (p.state === "hurt") {
    p.stateT += dt;
    applyKnockback(p, dt);
    if (p.stateT >= 0.3) {
      p.state = "idle";
      setPlayerAnim("idle", 0, 8, 6, true);
    }
    tickAnim(p, dt);
    return;
  }

  if (p.state === "dash") {
    p.stateT += dt;
    p.dashT += dt;
    tryMove(p, p.dashDir.x * DASH_SPEED * dt, p.dashDir.y * DASH_SPEED * dt);
    p.ghostT -= dt;
    if (p.ghostT <= 0) {
      p.ghostT = 0.035;
      game.ghosts.push({ x: p.x, y: p.y, face: p.face, view: p.view, frame: animCol(p), row: 5, life: 0.2, max: 0.2 });
    }
    if (p.stateT >= DASH_TIME) {
      p.state = "idle";
      setPlayerAnim("idle", 0, 8, 6, true);
      spawnParticles(p.x, p.y - 1, { count: 5, colors: ["#4b4659", "#736d80"], speed: 20, life: 0.3, size: 2, grav: 16, spread: TAU });
    }
    tickAnim(p, dt);
    return;
  }

  if (input.skill >= 0) {
    const slot = input.skill;
    input.skill = -1;
    if (tryCastSkill(slot)) { tickAnim(p, dt); return; }
  }

  if (p.state === "cast") {
    p.stateT += dt;
    p.castT += dt;
    if (p.castT >= p.castDur) {
      p.state = "idle";
      p.castId = null;
      setPlayerAnim("idle", 0, 8, 6, true);
    }
    tickAnim(p, dt);
    return;
  }

  if (p.state === "attack") {
    const atk = ATTACKS[p.atkStep];
    const prev = p.atkTime;
    p.atkTime += dt;
    if (prev < atk.hitAt && p.atkTime >= atk.hitAt) doPlayerHit();
    if (input.attack && p.atkTime > atk.dur * 0.32 && !p.atkBuffered) {
      p.atkBuffered = true;
      input.attack = false;
    }
    if (p.atkTime >= atk.dur) {
      if (p.atkBuffered && p.atkStep < ATTACKS.length - 1) {
        startAttack(p.atkStep + 1);
      } else {
        p.state = "idle";
        setPlayerAnim("idle", 0, 8, 6, true);
      }
    }
    tickAnim(p, dt);
    return;
  }

  if (input.attack) {
    input.attack = false;
    startAttack(0);
    tickAnim(p, dt);
    return;
  }
  if (input.dash) {
    input.dash = false;
    if (p.dashCd <= 0) {
      startDash();
      tickAnim(p, dt);
      return;
    }
  }

  if (mv.x || mv.y) {
    p.state = "walk";
    p.facing = { x: mv.x, y: mv.y };
    p.view = viewForDir(mv);
    if (Math.abs(mv.x) > 0.18) p.face = mv.x < 0 ? -1 : 1;
    const stride = (game.gearTotals && game.gearTotals.stride) || 0;
    const speed = PLAYER_SPEED * (game.metaSpeed || 1) * (1 + stride / 100) * (game.hazardSlow || 1);
    tryMove(p, mv.x * speed * dt, mv.y * speed * dt);
    setPlayerAnim("walk", 1, 12, 12, true);
    p.stepT += dt;
    if (p.stepT > 0.27) {
      p.stepT = 0;
      if (game.audio) game.audio.step();
      spawnParticles(p.x - p.face * 4, p.y, { count: 2, colors: ["#454150", "#353241"], speed: 8, life: 0.3, size: 1, grav: 8, spread: 1.2, dir: Math.PI / 2 });
    }
  } else {
    p.state = "idle";
    setPlayerAnim("idle", 0, 8, 6, true);
    p.stepT = 0;
  }
  tickAnim(p, dt);
}

function healPlayer(halves, opts = {}) {
  const p = game.player;
  if (!p || p.hp <= 0) return 0;
  let amount = halves;
  if (hasRelic("silver_grail")) amount += 1;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + amount);
  const healed = p.hp - before;
  if (healed > 0) {
    refreshHearts();
    spawnParticles(p.x, p.y - 20, { count: 6, colors: ["#8be3b7", "#ddfff0", "#57b184"], speed: 24, life: 0.5, size: 1, grav: -20, spread: TAU, add: true });
    floatText("HEAL", p.x, p.y - 50, opts.color || "#8be3b7", 1);
    if (!opts.silent && game.audio) game.audio.heal();
  }
  return healed;
}

function hurtPlayer(halves, srcX, srcY) {
  const p = game.player;
  if (!p || game.mode !== "play") return;
  if (p.invuln > 0 || p.state === "dead") return;
  if (p.ward > 0) {
    p.ward = Math.max(0, p.ward - 0.85);
    p.invuln = Math.max(p.invuln, 0.4);
    p.flash = 0.18;
    game.hitstop = Math.max(game.hitstop, 0.03);
    addShake(3);
    floatText("WARD", p.x, p.y - 52, "#dfe9f7", 1);
    spawnBlast(p.x, p.y - 2, { r0: 10, r1: 26, color: "#cfd6df", life: 0.3, width: 1, fill: 0.18 });
    spawnParticles(p.x, p.y - 22, {
      count: 8, colors: ["#cfd6df", "#e6f3ff", "#9fc2ea"], speed: 48,
      life: 0.35, size: 1, grav: 30, spread: TAU, add: true,
    });
    if (game.audio) game.audio.orbHit();
    return;
  }
  const guard = (game.gearTotals && game.gearTotals.guard) || 0;
  if (guard > 0 && Math.random() * 100 < guard) {
    p.invuln = 0.45;
    p.flash = 0.2;
    addShake(2);
    floatText("GUARD", p.x, p.y - 50, "#cfd6df", 1);
    spawnParticles(p.x, p.y - 20, {
      count: 8, colors: ["#cfd6df", "#f4ecd8", "#8a93a3"], speed: 44, life: 0.35,
      size: 1, grav: 30, spread: TAU, add: true,
    });
    if (game.audio) game.audio.orbHit();
    return;
  }
  p.hp -= halves;
  p.invuln = 1.0;
  p.state = "hurt";
  p.stateT = 0;
  p.animName = "hurt";
  p.anim = { row: 6, count: 5, fps: 16, t: 0, loop: false };
  const d = norm(p.x - srcX, p.y - srcY);
  p.kx = d.x * 150; p.ky = d.y * 150;
  if (game.audio) game.audio.hurt();
  game.flash = 0.55;
  game.hitstop = Math.max(game.hitstop, 0.06);
  addShake(5);
  spawnParticles(p.x, p.y - 20, { count: 9, colors: ["#b23a4b", "#84263a", "#d96a6c"], speed: 60, life: 0.5, size: 2, grav: 90, spread: TAU });
  refreshHearts();
  if (p.hp <= 0) {
    p.hp = 0;
    p.state = "dead";
    p.animName = "dead";
    p.anim = { row: 7, count: 12, fps: 8, t: 0, loop: false };
    game.mode = "dying";
    game.deathT = 0;
    game.projectiles = [];
    setPrompt("");
    if (game.audio) game.audio.death();
  }
}

/* ------------------------- extended tiny glyphs ------------------------- */
Object.assign(TINY, {
  B: ["110", "101", "110", "101", "110"], D: ["110", "101", "101", "101", "110"],
  F: ["111", "100", "110", "100", "100"], G: ["011", "100", "101", "101", "011"],
  J: ["001", "001", "001", "101", "010"], K: ["101", "101", "110", "101", "101"],
  M: ["101", "111", "111", "101", "101"], N: ["110", "101", "101", "101", "101"],
  O: ["010", "101", "101", "101", "010"], P: ["110", "101", "110", "100", "100"],
  Q: ["010", "101", "101", "110", "011"], S: ["011", "100", "010", "001", "110"],
  U: ["101", "101", "101", "101", "111"], V: ["101", "101", "101", "101", "010"],
  W: ["101", "101", "111", "111", "101"], X: ["101", "101", "010", "101", "101"],
  Y: ["101", "101", "010", "010", "010"], Z: ["111", "001", "010", "100", "111"],
  ".": ["000", "000", "000", "000", "010"], ":": ["000", "010", "000", "010", "000"],
  "/": ["001", "001", "010", "100", "100"], "*": ["000", "101", "010", "101", "000"],
});

/* ------------------------------ enemies ------------------------------ */
function makeEnemy(type, tx, ty, spawn = {}) {
  const baseDef = ENEMY_DEFS[type] || ENEMY_DEFS.skeleton;
  const scale = spawn.scale || 1;
  const def = {
    ...baseDef,
    r: baseDef.r * scale,
    hitY: baseDef.hitY * scale,
    hitR: baseDef.hitR * scale,
    barH: baseDef.barH * scale,
    speed: baseDef.speed * (spawn.speedMul || 1),
  };
  const anim = def.anims.idle;
  const hp = Math.max(1, Math.round(baseDef.hp * (spawn.hpMul || 1)));
  return {
    type, def,
    x: (tx + 0.5) * TILE,
    y: (ty + 0.78) * TILE,
    r: def.r,
    hp, maxHp: hp,
    souls: Math.max(0, Math.round(baseDef.souls * (spawn.soulsMul || 1))),
    dmgMul: spawn.dmgMul || 1,
    scale,
    elite: !!spawn.elite, affix: spawn.affix || null,
    mini: !!spawn.mini, boss: !!spawn.boss,
    bossTint: spawn.bossTint || null, accent: spawn.accent || null,
    name: spawn.name || "",
    state: "idle", stateT: 0,
    animName: "idle",
    anim: { row: anim.row, count: anim.count, fps: anim.fps, t: Math.random() * 2, loop: true },
    face: 1, facing: { x: 0, y: 1 },
    kx: 0, ky: 0, flash: 0,
    aware: false, cd: rand(0.5, 1.9),
    attackT: 0, attack: null, barT: 0,
    bobSeed: rand(0, TAU), strafe: Math.random() < 0.5 ? -1 : 1, strafeT: rand(1, 2.4),
    phase2: false, introDone: type !== "warden",
    statuses: {}, lastHitAng: 0,
    deathT: 0,
  };
}

function enemyDamage(e, halves) {
  return Math.max(1, Math.round(halves * (e.dmgMul || 1)));
}

function setEnemyAnim(e, name) {
  if (e.animName === name) return;
  const a = e.def.anims[name];
  if (!a) return;
  e.animName = name;
  e.anim.row = a.row; e.anim.count = a.count; e.anim.fps = a.fps;
  e.anim.t = 0; e.anim.loop = a.loop;
}

function hitEnemy(e, dmg, ang, crit) {
  if (!e || e.state === "dying" || e.state === "dead") return;
  e.hp -= dmg;
  e.flash = 0.14;
  e.barT = 3.4;
  e.aware = true;
  const isBoss = !!(e.boss || e.mini) || e.type === "warden";
  const kb = isBoss ? 0 : e.elite ? 48 : 82;
  e.kx += Math.cos(ang) * kb;
  e.ky += Math.sin(ang) * kb * 0.6;
  if (game.audio) game.audio.hit(crit);
  const hy = e.y - e.def.hitY - 26;
  floatText(String(Math.round(dmg)), e.x + rand(-7, 7), hy, crit ? "#ffd76a" : "#fff6d0", crit ? 1.4 : 1);
  const cols = e.type === "skeleton"
    ? ["#e8ddc2", "#b9ab8e", "#7c7462"]
    : e.type === "wretch"
      ? ["#8be3b7", "#2f7a5c", "#ddfff0"]
      : ["#cfd6df", "#8a93a3", "#e6b455"];
  spawnParticles(e.x, hy + 10, {
    count: crit ? 13 : 8, colors: cols, speed: 62, life: 0.45,
    size: crit ? 2 : 1, grav: 130, spread: TAU,
  });
  if (e.hp <= 0) { killEnemy(e, ang); return; }
  if (isBoss) {
    if (!e.phase2 && e.hp <= e.maxHp * 0.5) startPhase2(e);
    updateBossBar();
    return;
  }
  e.state = "hurt";
  e.stateT = 0;
  e.attack = null;
  setEnemyAnim(e, "hurt");
}

function startPhase2(e) {
  e.phase2 = true;
  e.state = "roar";
  e.stateT = 0;
  e.cd = 0.6;
  setEnemyAnim(e, "idle");
  game.white = 0.4;
  game.flash = 0.3;
  addShake(9);
  if (game.audio) { game.audio.roar(); game.audio.phase2 = true; }
  const title = e.name ? `${e.name} Unbound` : "The Warden Unbound";
  const desc = e.mini
    ? "Its ward shivers, then splits."
    : "The pale armor splits. The gate shudders.";
  showToast(title, desc, { icon: ICON.skull, dur: 4.6 });
  spawnParticles(e.x, e.y - 44, {
    count: 26, colors: ["#f59b3d", "#d55f1e", "#7a2d10", "#ffd88a"],
    speed: 88, life: 0.95, size: 2, grav: -18, spread: TAU, add: true,
  });
  game.fxLights.push({ x: e.x, y: e.y - 44, r: 90, life: 1.4, max: 1.4, color: "warm" });
}

function dropLoot(e) {
  if (e.boss || e.mini || e.type === "warden") return;
  const st = game.roomState;
  if (!st) return;
  if (Math.random() < e.def.drop) {
    st.pickups.push({ type: "heart", x: e.x + rand(-4, 4), y: e.y + rand(-3, 3), z: 9, vz: 30, t: 0 });
  }
  if (Math.random() < 0.16) {
    st.pickups.push({ type: "soul", x: e.x + rand(-5, 5), y: e.y + rand(-4, 2), z: 12, vz: 44, t: 0 });
  }
}

function dropGear(e) {
  const st = game.roomState;
  if (!st || !game.run) return;
  const floor = game.run.mode === "descent" ? game.run.floor : 1;
  const minRarity = e.boss ? "rare" : e.mini ? "uncommon" : "common";
  const biomeId = game.run.floorPlan ? game.run.floorPlan.biomeId : null;
  const seed = `${game.run.seed}:kill:${floor}:${game.roomId}:${Math.round(e.x)}:${Math.round(e.y)}:${game.kills}`;
  const item = rollItem(makeRng(seed), floor, { minRarity, biomeId });
  st.pickups.push({
    type: "gear", item,
    x: e.x + rand(-4, 4), y: e.y + rand(-2, 2), z: 16, vz: 36, t: 0,
  });
  game.fxLights.push({
    x: e.x, y: e.y - 20, r: 46, life: 1.1, max: 1.1,
    color: e.boss || e.mini ? "gold" : "warm",
  });
}

function killEnemy(e, ang) {
  if (e.state === "dying" || e.state === "dead") return;
  e.hp = 0;
  e.state = "dying";
  e.deathT = 0;
  e.attackT = 0;
  e.animName = "death";
  const a = e.def.anims.death;
  e.anim = { row: a.row, count: a.count, fps: a.fps, t: 0, loop: false };
  const big = !!(e.boss || e.mini) || e.type === "warden";
  e.kx = Math.cos(ang) * (big ? 0 : 110);
  e.ky = Math.sin(ang) * (big ? 0 : 70);
  game.kills++;
  const souls = e.souls ?? e.def.souls;
  gainSouls(souls, { float: true, x: e.x, y: e.y - e.def.hitY - 18 });
  spawnParticles(e.x, e.y - e.def.hitY, {
    count: big ? 40 : 16,
    colors: big
      ? ["#e6b455", "#8a93a3", "#ffd88a", "#521626"]
      : ["#84263a", "#b23a4b", "#2c2530", "#e8ddc2"],
    speed: big ? 120 : 80,
    life: big ? 1.1 : 0.6,
    size: 2, grav: 170, spread: TAU,
  });
  dropLoot(e);
  if (e.boss || e.mini || e.elite) dropGear(e);
  if (e.boss) {
    game.white = 0.55;
    addShake(10);
    game.hitstop = Math.max(game.hitstop, 0.09);
    if (game.audio) game.audio.bossDeath();
    game.fxLights.push({ x: e.x, y: e.y - 40, r: 120, life: 1.6, max: 1.6, color: "warm" });
  } else if (e.mini) {
    game.white = 0.3;
    addShake(7);
    game.hitstop = Math.max(game.hitstop, 0.08);
    if (game.audio) game.audio.bossDeath();
    game.fxLights.push({ x: e.x, y: e.y - 40, r: 90, life: 1.2, max: 1.2, color: "warm" });
  } else if (e.type === "warden") {
    game.white = 0.55;
    addShake(10);
    game.hitstop = Math.max(game.hitstop, 0.09);
    if (game.audio) game.audio.bossDeath();
    game.fxLights.push({ x: e.x, y: e.y - 40, r: 120, life: 1.6, max: 1.6, color: "warm" });
  } else {
    game.hitstop = Math.max(game.hitstop, 0.05);
    addShake(2.6);
  }
}

function updateEnemyDeath(e, dt) {
  tickAnim(e, dt);
  e.deathT += dt;
  applyKnockback(e, dt);
  const dur = e.anim.count / e.anim.fps;
  if (e.deathT >= dur + 0.08) {
    e.state = "dead";
    const st = game.roomState;
    if (st) {
      st.corpses.push({ x: e.x, y: e.y, type: e.type, seed: hash2(Math.floor(e.x), Math.floor(e.y), 7) % 100 });
      if (st.corpses.length > 18) st.corpses.shift();
    }
    if (e.boss) bossDefeated(e);
    else if (e.mini) miniDefeated(e);
    else if (e.type === "warden" && game.run.mode === "keep") bossDefeated(e);
    checkRoomClear();
  }
}

function startSkeletonAttack(e) {
  const p = game.player;
  e.state = "attack";
  e.attackT = 0;
  e.attack = { hitAt: 0.34, hitDone: false };
  e.face = p.x < e.x ? -1 : 1;
  setEnemyAnim(e, "attack");
  if (game.audio) game.audio.swing(0);
}

function skeletonStrike(e) {
  const p = game.player;
  const ang = e.face > 0 ? 0 : Math.PI;
  game.slashes.push({ x: e.x, y: e.y - 20, ang, range: 40, arc: 1.5, life: 0.22, max: 0.22, hostile: true });
  const d = dist(e.x, e.y - 20, p.x, p.y - 16);
  if (d < 40) {
    const a = Math.atan2(p.y - 16 - (e.y - 20), p.x - e.x);
    if (Math.abs(angDiff(a, ang)) < 1.0) hurtPlayer(enemyDamage(e, 2), e.x, e.y);
  }
  spawnParticles(e.x + e.face * 16, e.y - 20, {
    count: 4, colors: ["#9a8f7a", "#c9bfa6"], speed: 30, life: 0.28, size: 1, grav: 70, spread: 0.9, dir: ang,
  });
}

function updateSkeleton(e, dt) {
  const p = game.player;
  if (e.state === "dying") { updateEnemyDeath(e, dt); return; }
  if (e.state === "hurt") {
    e.stateT += dt;
    applyKnockback(e, dt);
    tickAnim(e, dt);
    if (e.stateT >= 0.34) { e.state = "idle"; setEnemyAnim(e, "idle"); }
    return;
  }
  if (e.state === "attack") {
    e.attackT += dt;
    if (!e.attack.hitDone && e.attackT >= e.attack.hitAt) {
      e.attack.hitDone = true;
      skeletonStrike(e);
    }
    tickAnim(e, dt);
    if (e.attackT >= e.anim.count / e.anim.fps) {
      e.state = "idle";
      e.cd = rand(0.9, 1.7);
      setEnemyAnim(e, "idle");
    }
    return;
  }
  const d = dist(e.x, e.y, p.x, p.y);
  if (!e.aware && d < e.def.sight && hasLOS(game.room, e.x, e.y - 20, p.x, p.y - 16)) e.aware = true;
  if (!e.aware) {
    setEnemyAnim(e, "idle");
    tickAnim(e, dt);
    return;
  }
  e.face = p.x < e.x ? -1 : 1;
  if (e.cd > 0) e.cd -= dt;
  if (d <= 34 && e.cd <= 0 && hasLOS(game.room, e.x, e.y - 20, p.x, p.y - 16)) {
    startSkeletonAttack(e);
    tickAnim(e, dt);
    return;
  }
  if (d > 27) {
    moveToward(e, p.x, p.y, e.def.speed, dt);
    setEnemyAnim(e, "walk");
  } else {
    setEnemyAnim(e, "idle");
  }
  tickAnim(e, dt);
}

function wretchFire(e) {
  const p = game.player;
  const base = Math.atan2(p.y - 20 - (e.y - 40), p.x - e.x);
  for (let i = -1; i <= 1; i++) {
    const a = base + i * 0.16;
    game.projectiles.push({
      x: e.x + Math.cos(a) * 10, y: e.y - 40 + Math.sin(a) * 10,
      vx: Math.cos(a) * 66, vy: Math.sin(a) * 66,
      r: 6, life: 3.4, t: 0, dmg: enemyDamage(e, 2),
    });
  }
  if (game.audio) game.audio.projectile();
  game.fxLights.push({ x: e.x, y: e.y - 40, r: 30, life: 0.35, max: 0.35, color: "green" });
}

function updateWretch(e, dt) {
  const p = game.player;
  if (e.state === "dying") { updateEnemyDeath(e, dt); return; }
  if (e.state === "hurt") {
    e.stateT += dt;
    applyKnockback(e, dt);
    tickAnim(e, dt);
    if (e.stateT >= 0.34) { e.state = "idle"; setEnemyAnim(e, "idle"); }
    return;
  }
  if (e.state === "attack") {
    e.attackT += dt;
    if (!e.attack.hitDone && e.attackT >= 0.5) {
      e.attack.hitDone = true;
      wretchFire(e);
    }
    tickAnim(e, dt);
    if (e.attackT >= e.anim.count / e.anim.fps) {
      e.state = "idle";
      e.cd = rand(1.7, 2.5);
      setEnemyAnim(e, "idle");
    }
    return;
  }
  const d = dist(e.x, e.y, p.x, p.y);
  if (!e.aware && d < e.def.sight && hasLOS(game.room, e.x, e.y - 34, p.x, p.y - 16)) e.aware = true;
  if (!e.aware) {
    setEnemyAnim(e, "idle");
    tickAnim(e, dt);
    return;
  }
  e.face = p.x < e.x ? -1 : 1;
  e.cd -= dt;
  if (e.cd <= 0 && d < 245 && hasLOS(game.room, e.x, e.y - 34, p.x, p.y - 18)) {
    e.state = "attack";
    e.attackT = 0;
    e.attack = { hitDone: false };
    setEnemyAnim(e, "attack");
    return;
  }
  e.strafeT -= dt;
  if (e.strafeT <= 0) { e.strafe *= -1; e.strafeT = rand(1.2, 2.4); }
  if (d < 82) {
    moveToward(e, e.x * 2 - p.x, e.y * 2 - p.y, e.def.speed * 0.9, dt);
  } else if (d > 152) {
    moveToward(e, p.x, p.y, e.def.speed, dt);
  } else {
    const a = Math.atan2(p.y - e.y, p.x - e.x) + (Math.PI / 2) * e.strafe;
    moveToward(e, e.x + Math.cos(a) * 28, e.y + Math.sin(a) * 28, e.def.speed * 0.62, dt);
  }
  setEnemyAnim(e, "walk");
  tickAnim(e, dt);
}

function startBossCleave(e) {
  e.state = "cleave";
  e.attackT = 0;
  e.attack = { hitAt: 0.72, hitDone: false };
  e.face = game.player.x < e.x ? -1 : 1;
  setEnemyAnim(e, "cleave");
  if (game.audio) game.audio.swing(2);
}

function startBossSlam(e) {
  e.state = "slam";
  e.attackT = 0;
  e.attack = { hitAt: 0.84, hitDone: false };
  e.face = game.player.x < e.x ? -1 : 1;
  setEnemyAnim(e, "slam");
}

function bossCleave(e) {
  const p = game.player;
  const ang = e.face > 0 ? 0 : Math.PI;
  game.slashes.push({ x: e.x, y: e.y - 34, ang, range: 98, arc: 2.0, life: 0.34, max: 0.34, hostile: true, big: true });
  tryMove(e, Math.cos(ang) * 18, Math.sin(ang) * 10);
  const d = dist(e.x, e.y - 30, p.x, p.y - 14);
  if (d < 100) {
    const a = Math.atan2(p.y - 14 - (e.y - 30), p.x - e.x);
    if (Math.abs(angDiff(a, ang)) < 1.15) hurtPlayer(enemyDamage(e, 4), e.x, e.y);
  }
  addShake(6);
  spawnParticles(e.x + Math.cos(ang) * 50, e.y - 30, {
    count: 9, colors: ["#f59b3d", "#d55f1e", "#ffd88a"], speed: 70, life: 0.35, size: 1, grav: 40, spread: 1.2, dir: ang, add: true,
  });
}

function bossSlam(e) {
  const p = game.player;
  if (game.audio) game.audio.slam();
  addShake(9);
  game.hitstop = Math.max(game.hitstop, 0.09);
  game.shocks.push({ x: e.x, y: e.y - 4, r: 16, max: 180, speed: 235, dmg: enemyDamage(e, 2), hit: false });
  if (dist(e.x, e.y - 10, p.x, p.y - 10) < 42) hurtPlayer(enemyDamage(e, 3), e.x, e.y);
  spawnParticles(e.x, e.y - 2, {
    count: 22, colors: ["#6a6172", "#4b4659", "#9a8f7a", "#f59b3d"],
    speed: 95, life: 0.7, size: 2, grav: 130, spread: TAU,
  });
  game.fxLights.push({ x: e.x, y: e.y - 8, r: 80, life: 0.45, max: 0.45, color: "warm" });
}

function updateWarden(e, dt) {
  const p = game.player;
  if (e.state === "dying") { updateEnemyDeath(e, dt); return; }
  if (!e.introDone) {
    e.face = p.x < e.x ? -1 : 1;
    tickAnim(e, dt);
    if (game.bossIntro <= 0) {
      e.introDone = true;
      e.state = "roar";
      e.stateT = 0;
      setEnemyAnim(e, "idle");
      if (game.audio) { game.audio.roar(); game.audio.bossActive = true; }
      addShake(7);
      game.flash = 0.2;
    }
    return;
  }
  if (e.state === "roar") {
    e.stateT += dt;
    tickAnim(e, dt);
    if (e.stateT >= 1.05) { e.state = "walk"; e.cd = 0.7; }
    return;
  }
  if (e.state === "cleave" || e.state === "slam") {
    e.attackT += dt;
    if (!e.attack.hitDone && e.attackT >= e.attack.hitAt) {
      e.attack.hitDone = true;
      if (e.state === "cleave") bossCleave(e); else bossSlam(e);
    }
    tickAnim(e, dt);
    if (e.attackT >= e.anim.count / e.anim.fps + 0.06) {
      e.state = "walk";
      e.cd = rand(e.phase2 ? 0.85 : 1.2, e.phase2 ? 1.4 : 1.9);
    }
    return;
  }
  const d = dist(e.x, e.y, p.x, p.y);
  e.face = p.x < e.x ? -1 : 1;
  e.cd -= dt;
  if (e.cd <= 0 && hasLOS(game.room, e.x, e.y - 40, p.x, p.y - 14)) {
    if (d < 98) { startBossCleave(e); return; }
    if (e.phase2 && d < 200) { startBossSlam(e); return; }
  }
  if (d > 68) {
    moveToward(e, p.x, p.y, e.def.speed * (e.phase2 ? 1.35 : 1), dt);
    setEnemyAnim(e, "walk");
  } else {
    setEnemyAnim(e, "idle");
  }
  tickAnim(e, dt);
}

function separateEnemies() {
  const arr = game.enemies.filter((e) => e.state !== "dead" && e.state !== "dying");
  for (let i = 0; i < arr.length; i++) {
    for (let j = i + 1; j < arr.length; j++) {
      const a = arr[i], b = arr[j];
      const min = a.r + b.r + 2;
      const d = dist(a.x, a.y, b.x, b.y);
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
        const bBig = b.boss || b.mini || b.type === "warden";
        const aBig = a.boss || a.mini || a.type === "warden";
        if (!bBig) tryMove(b, nx * push, ny * push);
        if (!aBig) tryMove(a, -nx * push, -ny * push);
      }
    }
  }
}

function updateEnemies(dt) {
  updateEnemyStatuses(dt);
  for (const e of game.enemies) {
    if (e.state === "dead") continue;
    e.flash = Math.max(0, e.flash - dt);
    if (e.barT > 0) e.barT -= dt;
    if (e.type === "skeleton") updateSkeleton(e, dt);
    else if (e.type === "wretch") updateWretch(e, dt);
    else updateWarden(e, dt);
  }
  separateEnemies();
  updateBossBar();
  checkRoomClear();
}

/* ---------------------------- projectiles ---------------------------- */
function burstProjectile(pr) {
  spawnParticles(pr.x, pr.y, {
    count: 11, colors: ["#8be3b7", "#57b184", "#ddfff0", "#2f7a5c"],
    speed: 58, life: 0.4, size: 1, grav: 30, spread: TAU, add: true,
  });
  game.fxLights.push({ x: pr.x, y: pr.y, r: 28, life: 0.25, max: 0.25, color: "green" });
}

function updateProjectiles(dt) {
  const p = game.player;
  const room = game.room;
  for (let i = game.projectiles.length - 1; i >= 0; i--) {
    const pr = game.projectiles[i];
    pr.t += dt;
    pr.life -= dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    if (Math.random() < 0.45) {
      spawnParticles(pr.x, pr.y, {
        count: 1, colors: ["#57b184", "#8be3b7"], speed: 5, life: 0.3,
        size: 1, grav: -12, spread: TAU, add: true,
      });
    }
    let dead = pr.life <= 0;
    if (!dead && isSolidTile(room, Math.floor(pr.x / TILE), Math.floor(pr.y / TILE))) dead = true;
    if (!dead) {
      const d = dist(pr.x, pr.y, p.x, p.y - 18);
      if (d < 13) {
        hurtPlayer(pr.dmg, pr.x, pr.y);
        dead = true;
      }
    }
    if (dead) {
      burstProjectile(pr);
      if (game.audio) game.audio.orbHit();
      game.projectiles.splice(i, 1);
    }
  }
}

function updateShocks(dt) {
  const p = game.player;
  for (let i = game.shocks.length - 1; i >= 0; i--) {
    const sh = game.shocks[i];
    sh.r += sh.speed * dt;
    if (!sh.hit) {
      const d = dist(sh.x, sh.y, p.x, p.y - 4);
      if (Math.abs(d - sh.r) < 15) {
        sh.hit = true;
        hurtPlayer(sh.dmg, sh.x, sh.y);
      }
    }
    if (sh.r >= sh.max) game.shocks.splice(i, 1);
  }
}

/* ----------------------------- particles ----------------------------- */
function spawnParticles(x, y, opts = {}) {
  if (game.particles.length > 360) game.particles.splice(0, 70);
  const count = opts.count ?? 8;
  const colors = opts.colors ?? ["#fff6d0"];
  const speed = opts.speed ?? 40;
  const life = opts.life ?? 0.4;
  const size = opts.size ?? 1;
  const grav = opts.grav ?? 0;
  const spread = opts.spread ?? 1.2;
  const dir = opts.dir;
  const add = !!opts.add;
  for (let i = 0; i < count; i++) {
    const a = dir !== undefined ? dir + rand(-spread / 2, spread / 2) : rand(0, TAU);
    const sp = speed * rand(0.3, 1.15);
    game.particles.push({
      x: x + rand(-3, 3), y: y + rand(-3, 3),
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: life * rand(0.65, 1.2), max: life, size,
      color: colors[Math.floor(Math.random() * colors.length)],
      grav, add, drag: opts.drag ?? 2.2,
    });
  }
}

function updateParticles(dt) {
  for (let i = game.particles.length - 1; i >= 0; i--) {
    const p = game.particles[i];
    p.life -= dt;
    if (p.life <= 0) { game.particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.grav * dt;
    const damp = Math.exp(-p.drag * dt);
    p.vx *= damp; p.vy *= damp;
  }
}

function floatText(text, x, y, color = "#fff6d0", scale = 1) {
  if (game.texts.length > 36) game.texts.shift();
  game.texts.push({ text, x, y, color, scale, life: 0.9, max: 0.9 });
}

function updateTexts(dt) {
  for (let i = game.texts.length - 1; i >= 0; i--) {
    const t = game.texts[i];
    t.life -= dt;
    t.y -= 24 * dt;
    if (t.life <= 0) game.texts.splice(i, 1);
  }
}

/* ------------------------------ pickups ------------------------------ */
function updatePickups(dt) {
  const p = game.player;
  for (let i = game.pickups.length - 1; i >= 0; i--) {
    const pk = game.pickups[i];
    pk.t += dt;
    if (pk.z > 0 || pk.vz !== 0) {
      pk.z += pk.vz * dt;
      pk.vz -= 260 * dt;
      if (pk.z <= 0) { pk.z = 0; pk.vz = 0; }
    }
    const d = dist(p.x, p.y - 10, pk.x, pk.y - pk.z);
    if (pk.type === "heart" && p.hp >= p.maxHp) continue;
    const magnet = pk.type === "soul" ? pk.t > 0.24 : pk.type === "gear" ? d < 54 : d < 34;
    if (magnet) {
      const sp = (pk.type === "soul" ? 190 : pk.type === "gear" ? 155 : 130) * dt;
      const dd = Math.max(1, d);
      pk.x += ((p.x - pk.x) / dd) * sp;
      pk.y += ((p.y - 8 - pk.y) / dd) * sp;
    }
    if (d < (pk.type === "gear" ? 15 : 12)) {
      if (pk.type === "heart") {
        healPlayer(2);
        spawnParticles(pk.x, pk.y - 4, {
          count: 7, colors: ["#d96a6c", "#f0a2a0", "#fff6d0"], speed: 30, life: 0.4,
          size: 1, grav: -30, spread: TAU, add: true,
        });
      } else if (pk.type === "gear") {
        const color = gearRarity(pk.item).color;
        addGearToStash(pk.item);
        spawnParticles(pk.x, pk.y - 6, {
          count: 14, colors: [color, "#fff6d0", "#e6b455"], speed: 46, life: 0.6,
          size: 1, grav: -18, spread: TAU, add: true,
        });
        game.fxLights.push({ x: pk.x, y: pk.y - 8, r: 34, life: 0.7, max: 0.7, color: "gold" });
      } else {
        gainSouls(8, { float: true, x: pk.x, y: pk.y - 14 });
      }
      if (game.audio) game.audio.pickup();
      game.pickups.splice(i, 1);
    }
  }
}

/* ------------------------------ progress ------------------------------ */
function bossDefeated(e) {
  const st = game.roomState;
  if (!st || st.bossDead) return;
  st.bossDead = true;
  const descent = game.run.mode === "descent";
  const final = descent && game.run.floor >= EXPEDITION_FLOORS;
  game.stats.bosses = (game.stats.bosses || 0) + 1;
  if (descent) game.run.bosses++;
  game.outroT = 0;
  if (game.audio) {
    game.audio.bossActive = false;
    game.audio.phase2 = false;
    game.audio.setMood("calm");
    if (!descent || final) {
      game.audio.victory();
      game.victorySounded = true;
    }
  }
  addShake(8);
  game.white = 0.2;
  const name = (e && e.name) || (descent ? "The Warden" : "The Pale Warden");
  if (final) {
    showToast("The Last Warden Falls", "One hundred floors. The dawn has been waiting.", { icon: ICON.crown, dur: 6.4 });
  } else if (descent) {
    showToast(name, "Its ward breaks. The stair below unseals.", { icon: ICON.crown, dur: 6 });
  } else {
    showToast("The Warden Falls", "The gate remembers your vow.", { icon: ICON.crown, dur: 6 });
  }
  const px = (e && e.x) || game.player.x;
  const py = (e && e.y) || game.player.y;
  for (let i = 0; i < 5; i++) {
    game.pickups.push({
      type: "heart",
      x: px + rand(-44, 44),
      y: py + rand(-16, 22),
      z: rand(8, 18), vz: rand(-20, 10), t: 0,
    });
  }
}

function miniDefeated(e) {
  const st = game.roomState;
  if (!st || st.bossDead) return;
  st.bossDead = true;
  st.cleared = st.enemies.every((en) => en.state === "dead" || en.state === "dying");
  game.stats.minis = (game.stats.minis || 0) + 1;
  if (game.audio) {
    game.audio.bossActive = false;
    game.audio.phase2 = false;
    game.audio.setMood("calm");
    game.audio.victory();
  }
  addShake(6);
  game.white = 0.24;
  showToast((e && e.name) || "The Sentinel Falls", "A lesser ward breaks. The stair lies open.", { icon: ICON.skull, dur: 5 });
  for (let i = 0; i < 3; i++) {
    game.pickups.push({
      type: "heart",
      x: e.x + rand(-28, 28),
      y: e.y + rand(-12, 16),
      z: rand(8, 16), vz: rand(-18, 8), t: 0,
    });
  }
}

function checkRoomClear() {
  const room = game.room, st = game.roomState;
  if (!room || !st || st.cleared) return;
  if (!st.enemies.every((e) => e.state === "dead")) return;
  st.cleared = true;
  if (game.audio) game.audio.door(true);
  addShake(2.4);
  game.white = Math.max(game.white, 0.07);
  const descent = game.run.mode === "descent";
  if (!descent) {
    if (room.id !== "warden_gate") {
      showToast("The Seal Breaks", "Every keeper has fallen. The doors open.", { icon: ICON.key, dur: 3.6 });
    }
    return;
  }
  if (room.kind === "elite") {
    showToast("The Watch Breaks", "The elite falls. Whatever it hoarded is yours.", { icon: ICON.key, dur: 3.8 });
  } else if (room.stairs && !st.bossDead) {
    setTimeout(() => {
      if (game.mode === "play" && game.roomId === room.id) {
        showToast("The Stair Opens", "The way down has never been kinder. Take it.", { icon: ICON.key, dur: 3.4 });
      }
    }, 650);
  }
}

function damageSecret(door, dmg) {
  const st = game.roomState;
  if (!st) return;
  const sec = st.secrets[door.id];
  if (!sec || sec.broken) return;
  sec.hp += dmg;
  const x = (door.x + 0.5) * TILE, y = (door.y + 0.5) * TILE;
  spawnParticles(x, y, {
    count: 5, colors: ["#8d8597", "#5c5666", "#c9c2d4"], speed: 38,
    life: 0.42, size: 2, grav: 140, spread: TAU,
  });
  addShake(2);
  if (game.audio) game.audio.hit(false);
  if (sec.hp >= 56) {
    sec.broken = true;
    game.white = 0.26;
    addShake(6);
    if (game.audio) game.audio.secret();
    showToast("A Hidden Way", "Cold air spills through the broken stone.", { icon: ICON.key, dur: 4.2 });
    spawnParticles(x, y, {
      count: 26, colors: ["#8d8597", "#c9c2d4", "#5c5666", "#e6b455"],
      speed: 75, life: 0.85, size: 2, grav: 150, spread: TAU,
    });
    game.fxLights.push({ x, y, r: 44, life: 1, max: 1, color: "gold" });
  } else {
    floatText("CRACK", x, y - 16, "#c9c2d4", 1);
  }
}

/* ---------------------------- interactions ---------------------------- */
function findInteractable() {
  const room = game.room, p = game.player, st = game.roomState;
  if (!room || !p || !st) return null;
  let best = null, bestD = 1e9;
  const consider = (kind, ref, x, y, label, range) => {
    const d = dist(p.x, p.y - 8, x, y);
    if (d < range && d < bestD) { best = { kind, ref, x, y, label }; bestD = d; }
  };
  for (const c of room.chests) {
    const cell = st.chests[`${c.x},${c.y}`];
    if (!cell || cell.opened) continue;
    consider("chest", c, (c.x + 0.5) * TILE, (c.y + 0.7) * TILE, "Open chest", 36);
  }
  for (const s of room.sigils) {
    if (st.sigilTaken) continue;
    consider("sigil", s, (s.x + 0.5) * TILE, (s.y + 0.55) * TILE, "Claim " + s.name, 40);
  }
  if (room.altar && !st.altarUsed) {
    consider("altar", room.altar, (room.altar.x + 0.5) * TILE, (room.altar.y + 0.6) * TILE, "Pray at the altar", 42);
  }
  if (room.levers && room.levers.length && !st.puzzleSolved) {
    const total = room.levers.length;
    const pulled = room.levers.filter((l) => st.levers[l.id]).length;
    for (const l of room.levers) {
      if (st.levers[l.id]) continue;
      consider("lever", l, (l.x + 0.5) * TILE, (l.y + 0.55) * TILE, `Pull the iron lever · ${pulled}/${total}`, 38);
    }
  }
  if (room.stairs) {
    const ready = st.cleared;
    const label = game.run.mode !== "descent" ? "The stair"
      : game.run.floor >= EXPEDITION_FLOORS ? "The last stair" : ready ? `Descend to floor ${game.run.floor + 1}` : "The stair is warded";
    consider("stairs", room.stairs, (room.stairs.x + 0.5) * TILE, (room.stairs.y + 0.5) * TILE, label, 46);
  }
  if (!best) {
    for (const door of room.doors) {
      if (door.secret) {
        const sec = st.secrets[door.id];
        if (!sec || sec.broken) continue;
        consider("secret", door, (door.x + 0.5) * TILE, (door.y + 0.5) * TILE, "Cracked stone", 44);
        continue;
      }
      if (doorPassable(door)) continue;
      let label = "Sealed door";
      if (door.gate) label = "Sealed gate · three sigils";
      else if (door.puzzle) label = "Sealed vault · three levers";
      else if (room.id === "warden_gate") label = "Sealed by the Warden";
      else label = "Sealed · slay the keepers";
      consider("door", door, (door.x + 0.5) * TILE, (door.y + 0.5) * TILE, label, 48);
    }
  }
  return best;
}

function openChest(c) {
  const cell = game.roomState.chests[`${c.x},${c.y}`];
  if (!cell || cell.opened) return;
  cell.opened = true;
  const px = (c.x + 0.5) * TILE, py = (c.y + 0.7) * TILE;
  if (game.audio) game.audio.chest();
  spawnParticles(px, py - 14, {
    count: 18, colors: ["#f8e4a0", "#e6b455", "#fffdf4"],
    speed: 62, life: 0.7, size: 1, grav: -20, spread: TAU, add: true,
  });
  game.fxLights.push({ x: px, y: py - 16, r: 42, life: 0.85, max: 0.85, color: "gold" });
  game.white = Math.max(game.white, 0.08);
  const content = cell.content || { kind: "souls" };
  if (content.kind === "relic") {
    const rel = RELICS.find((r) => r.id === content.relic);
    if (!rel) return;
    game.run.relics.add(rel.id);
    if (rel.id === "ember_heart") refreshGearStats();
    refreshRelics(true);
    if (game.audio) game.audio.sigil();
    showToast(rel.name, rel.desc, { icon: rel.icon, dur: 5.4 });
  } else if (content.kind === "gear" && content.item) {
    if (addGearToStash(content.item) && game.audio) game.audio.sigil();
  } else if (content.kind === "heal") {
    healPlayer(6, { silent: true });
    if (game.audio) game.audio.heal();
    showToast("Mended", "A flask of grave-wine, still warm.", { icon: ICON.heart, dur: 3.4 });
  } else {
    const souls = gainSouls(content.souls || 40);
    showToast("Souls", `${souls} souls whisper from the chest.`, { icon: ICON.skull, dur: 3.4 });
  }
}

function takeSigil(s) {
  const st = game.roomState;
  if (st.sigilTaken) return;
  st.sigilTaken = true;
  game.sigils++;
  refreshSigils(true);
  const px = (s.x + 0.5) * TILE, py = (s.y + 0.6) * TILE;
  if (game.audio) game.audio.sigil();
  game.white = 0.36;
  addShake(4);
  spawnParticles(px, py - 18, {
    count: 30, colors: ["#f8e4a0", "#e6b455", "#fffdf4", "#f59b3d"],
    speed: 80, life: 0.9, size: 2, grav: -12, spread: TAU, add: true,
  });
  game.fxLights.push({ x: px, y: py - 18, r: 70, life: 1.4, max: 1.4, color: "gold" });
  showToast(s.name, `Sigil ${game.sigils} of ${SIGILS.length}. The seal weakens.`, { icon: ICON.sigil, dur: 4.4 });
  if (game.sigils >= SIGILS.length) {
    setTimeout(() => {
      if (game.mode === "play") {
        showToast("The Gate Below", "Three sigils burn as one. The way to the Warden is open.", { icon: ICON.key, dur: 5 });
        if (game.audio) game.audio.unlock();
      }
    }, 1200);
  }
}

function useAltar() {
  const p = game.player, st = game.roomState;
  if (st.altarUsed) return;
  if (p.hp >= p.maxHp) {
    showToast("", "You are already whole.", { dur: 2.2 });
    return;
  }
  st.altarUsed = true;
  const healing = healPlayer(6);
  const px = (game.room.altar.x + 0.5) * TILE, py = (game.room.altar.y + 0.6) * TILE;
  spawnParticles(px, py - 18, {
    count: 20, colors: ["#f8e4a0", "#ddfff0", "#8be3b7"],
    speed: 40, life: 0.9, size: 1, grav: -30, spread: TAU, add: true,
  });
  if (game.audio) game.audio.heal();
  showToast("The Vow Mends", healing > 0 ? "Warmth returns to your limbs." : "The candles gutter.", { icon: ICON.heart, dur: 3.4 });
}

function useLever(l) {
  const st = game.roomState;
  if (!st || !st.levers || st.levers[l.id]) return;
  st.levers[l.id] = true;
  const px = (l.x + 0.5) * TILE, py = (l.y + 0.5) * TILE;
  if (game.audio) game.audio.door(false);
  addShake(2);
  spawnParticles(px, py - 10, {
    count: 10, colors: ["#8d8597", "#c9c2d4", "#e6b455"], speed: 40,
    life: 0.5, size: 1, grav: 120, spread: TAU,
  });
  game.fxLights.push({ x: px, y: py - 8, r: 30, life: 0.5, max: 0.5, color: "gold" });
  const total = Object.keys(st.levers).length;
  const pulled = Object.values(st.levers).filter(Boolean).length;
  if (pulled >= total) {
    st.puzzleSolved = true;
    game.white = 0.18;
    addShake(4);
    hudMapSig = "";
    if (game.audio) game.audio.unlock();
    showToast("The Vault Unseals", "Somewhere on this floor, black iron swings open.", { icon: ICON.key, dur: 4.6 });
  } else {
    showToast("", `The lever grinds. ${pulled} of ${total} answer.`, { dur: 2.4 });
  }
}

function useStairs() {
  const room = game.room, st = game.roomState;
  if (!room || !room.stairs || game.run.mode !== "descent") return;
  if (!st.cleared) {
    if (game.audio) game.audio.locked();
    showToast("", "The stair is warded. Silence the keepers first.", { dur: 2.4 });
    return;
  }
  if (game.run.floor >= EXPEDITION_FLOORS) {
    showEnd(true);
    return;
  }
  startDescendTransition();
}

function doInteract(it) {
  if (!it) return;
  if (it.kind === "chest") openChest(it.ref);
  else if (it.kind === "sigil") takeSigil(it.ref);
  else if (it.kind === "altar") useAltar();
  else if (it.kind === "lever") useLever(it.ref);
  else if (it.kind === "stairs") useStairs();
  else if (it.kind === "secret") {
    if (game.audio) game.audio.locked();
    showToast("", "Steel alone will open this stone.", { dur: 2.2 });
  } else if (it.kind === "door") {
    if (game.audio) game.audio.locked();
    let desc = "The keepers still hold this room.";
    if (it.ref.gate) desc = `The gate bears ${Math.max(0, SIGILS.length - game.sigils)} empty sockets.`;
    else if (it.ref.puzzle) desc = "Three iron levers sleep somewhere in this room.";
    else if (game.roomId === "warden_gate") desc = "The Pale Warden holds the final gate.";
    showToast("Sealed", desc, { dur: 2.6 });
  }
}

function updateInteraction(dt) {
  if (game.transition) { setPrompt(""); return; }
  const it = findInteractable();
  game.interactTarget = it;
  if (it) setPrompt(`<span class="key">${touchOn ? "USE" : "E"}</span><span>${it.label}</span>`);
  else setPrompt("");
  if (input.interact) {
    input.interact = false;
    if (it) doInteract(it);
  }
  const st = game.roomState;
  const secret = game.room.doors.find((d) => d.secret && st.secrets[d.id] && !st.secrets[d.id].broken);
  if (secret) {
    game.secretGlintT = (game.secretGlintT || 0) - dt;
    if (game.secretGlintT <= 0) {
      game.secretGlintT = 1.15;
      const gx = (secret.x + 0.5) * TILE, gy = (secret.y + 0.5) * TILE;
      spawnParticles(gx, gy, { count: 1, colors: ["#f0a2a0", "#f8e4a0"], speed: 4, life: 0.8, size: 1, grav: -10, spread: TAU, add: true });
    }
    if (hasRelic("grave_lantern") && game.lanternHintRoom !== game.roomId) {
      game.lanternHintRoom = game.roomId;
      showToast("The Lantern Stirs", "A false wall hums nearby.", { icon: ICON.flame, dur: 3.4 });
    }
  }
}

/* --------------------------- room transitions --------------------------- */
function startTransition(door) {
  if (game.transition) return;
  game.transition = { t: 0, dur: 0.95, door, from: game.roomId, swapped: false };
  game.doorCd = 1.2;
  const p = game.player;
  p.state = "idle";
  setPlayerAnim("idle", 0, 8, 6, true);
  p.kx = p.ky = 0;
  game.projectiles = [];
  setPrompt("");
  if (game.audio) game.audio.door(true);
}

function startDescendTransition() {
  if (game.transition || game.run.mode !== "descent") return;
  game.transition = { t: 0, dur: 1.35, descend: true, from: game.roomId, swapped: false };
  game.doorCd = 1.2;
  const p = game.player;
  p.state = "idle";
  setPlayerAnim("idle", 0, 8, 6, true);
  p.kx = p.ky = 0;
  game.projectiles = [];
  setPrompt("");
  if (game.audio) game.audio.door(true);
}

function descendFloor() {
  const run = game.run;
  if (!run || run.mode !== "descent") return;
  const next = run.floor + 1;
  if (next > EXPEDITION_FLOORS) { showEnd(true); return; }
  loadFloorIntoRun(run, next);
  game.hazards = [];
  game.hazardSlow = 1;
  game.hazardT = 0;
  game.projectiles = [];
  game.shocks = [];
  game.slashes = [];
  game.ghosts = [];
  game.particles = [];
  game.texts = [];
  game.fxLights = [];
  game.stats.rooms = new Set();
  hudMapSig = "";
  const p = game.player;
  if (p) {
    p.state = "idle";
    p.dashCd = 0;
    p.invuln = Math.max(p.invuln, 1.1);
  }
  enterRoom(run.floorPlan.entryId, null, { initial: true });
  updateFloorHud(true);
}

function updateTransition(dt) {
  const tr = game.transition;
  if (!tr) return;
  tr.t += dt;
  const mid = tr.dur * 0.48;
  if (!tr.swapped && tr.t >= mid) {
    tr.swapped = true;
    if (tr.descend) descendFloor();
    else enterRoom(tr.door.to, tr.from);
  }
  if (tr.t >= tr.dur) {
    game.transition = null;
    game.fade = 0;
    game.doorCd = 0.5;
    return;
  }
  game.fade = tr.swapped ? 1 - (tr.t - mid) / (tr.dur - mid) : Math.min(1, tr.t / mid);
}

function checkDoorStep() {
  if (game.transition || game.doorCd > 0) return;
  const room = game.room, p = game.player;
  const door = doorAt(room, Math.floor(p.x / TILE), Math.floor(p.y / TILE));
  if (door && doorPassable(door)) startTransition(door);
}

/* ------------------------------- effects ------------------------------- */
function updateSlashes(dt) {
  for (let i = game.slashes.length - 1; i >= 0; i--) {
    game.slashes[i].life -= dt;
    if (game.slashes[i].life <= 0) game.slashes.splice(i, 1);
  }
}
function updateGhosts(dt) {
  for (let i = game.ghosts.length - 1; i >= 0; i--) {
    game.ghosts[i].life -= dt;
    if (game.ghosts[i].life <= 0) game.ghosts.splice(i, 1);
  }
}
function updateFxLights(dt) {
  for (let i = game.fxLights.length - 1; i >= 0; i--) {
    game.fxLights[i].life -= dt;
    if (game.fxLights[i].life <= 0) game.fxLights.splice(i, 1);
  }
}

/* ------------------------------- hazards ------------------------------- */
const HAZARD_SPARK = {
  spikes: ["#d7c7a9", "#b23a4b", "#fff6d0"],
  ember: ["#f59b3d", "#d55f1e", "#ffd88a"],
  frost: ["#cfe6ff", "#a8c4e0", "#ffffff"],
  void: ["#b48ac0", "#6a4a6e", "#e0c8ff"],
};

function updateHazards(dt) {
  const p = game.player;
  game.hazardT += dt;
  let slow = 1;
  if (!p || p.state === "dead") { game.hazardSlow = 1; return; }
  for (const h of game.hazards) {
    const def = HAZARD_DEFS[h.type];
    if (!def) continue;
    const phase = hazardPhase(h, game.time);
    const x0 = h.x * TILE, y0 = h.y * TILE;
    const x1 = x0 + h.w * TILE, y1 = y0 + h.h * TILE;
    const inside = p.x > x0 - 2 && p.x < x1 + 2 && p.y > y0 - 2 && p.y < y1 + 4;
    if (inside && def.slow < 1) slow = Math.min(slow, def.slow);
    if (!inside) continue;
    if (phase.active && def.dmg > 0) {
      hurtPlayer(def.dmg, (x0 + x1) / 2, (y0 + y1) / 2);
      if (game.mode !== "play") break;
    }
    if (phase.active && Math.random() < dt * 5) {
      spawnParticles((x0 + x1) / 2 + rand(-h.w * TILE / 2, h.w * TILE / 2), (y0 + y1) / 2, {
        count: 1, colors: HAZARD_SPARK[h.type] || ["#fff6d0"], speed: 9, life: 0.6,
        size: 1, grav: -18, spread: TAU, add: true,
      });
    }
  }
  game.hazardSlow = slow;
}

/* ------------------------------ game loop ------------------------------ */
function updateDying(dt) {
  const p = game.player;
  game.deathT += dt;
  if (p) {
    p.anim.t += dt;
    const dur = p.anim.count / p.anim.fps;
    if (p.anim.t > dur) p.anim.t = dur;
  }
  updateCamera(dt, false);
  updateParticles(dt);
  updateTexts(dt);
  updateSlashes(dt);
  updateGhosts(dt);
  updateFxLights(dt);
  updateSkillFx(dt);
  game.flash = Math.max(0, game.flash - dt * 1.2);
  if (game.deathT > 1.55) game.fade = Math.min(1, game.fade + dt * 0.7);
  if (game.deathT > 2.95) showEnd(false);
}

function update(dt) {
  if (game.toastT > 0) updateToast(dt);
  if (game.mode === "title") {
    game.titleTime += dt;
    game.time += dt;
    return;
  }
  if (game.mode === "paused" || game.mode === "ledger" || game.mode === "dead" || game.mode === "won") return;

  game.time += dt;
  game.flash = Math.max(0, game.flash - dt * 2.6);
  game.white = Math.max(0, game.white - dt * 1.7);
  if (game.audio) game.audio.update(dt);

  if (game.mode === "dying") { updateDying(dt); return; }

  let wdt = dt;
  if (game.hitstop > 0) {
    game.hitstop = Math.max(0, game.hitstop - dt);
    wdt = dt * 0.1;
  }
  game.cam.shake = Math.max(0, game.cam.shake - dt * 34);
  updateSkillTimers(dt);

  if (game.transition) {
    updateTransition(dt);
    updateParticles(wdt);
    updateTexts(wdt);
    updateSlashes(wdt);
    updateGhosts(wdt);
    updateFxLights(wdt);
    updateSkillFx(wdt);
    updateHud();
    return;
  }

  if (!game.transition) game.fade = Math.max(0, game.fade - dt * 2.2);
  game.doorCd = Math.max(0, game.doorCd - dt);
  if (game.bossIntro > 0) game.bossIntro = Math.max(0, game.bossIntro - dt);

  updateHazards(wdt);
  updatePlayer(wdt);
  updateEnemies(wdt);
  updateProjectiles(wdt);
  updateShocks(wdt);
  updatePickups(wdt);
  updateParticles(wdt);
  updateTexts(wdt);
  updateSlashes(wdt);
  updateGhosts(wdt);
  updateFxLights(wdt);
  updateSkillFx(wdt);
  updateInteraction(dt);
  checkDoorStep();

  const bossFight = !!game.boss && game.boss.state !== "dead" && game.boss.state !== "dying" && !game.roomState.bossDead;
  const cinematic = bossFight && (game.boss.boss || game.boss.mini || game.boss.type === "warden");
  if (bossFight && game.bossIntro > 0) {
    const room = game.room;
    const tx = cameraAxis(game.boss.x, room.w * TILE, viewW);
    const ty = cameraAxis(game.boss.y - 30, room.h * TILE, viewH);
    const k = Math.min(1, dt * 2.6);
    game.cam.x = lerp(game.cam.x, tx, k);
    game.cam.y = lerp(game.cam.y, ty, k);
  } else if (cinematic) {
    const room = game.room;
    const midX = game.player.x * 0.62 + game.boss.x * 0.38;
    const midY = game.player.y * 0.62 + (game.boss.y - 26) * 0.38;
    const tx = cameraAxis(midX, room.w * TILE, viewW);
    const ty = cameraAxis(midY - 34, room.h * TILE, viewH);
    const k = Math.min(1, dt * 3.4);
    game.cam.x = lerp(game.cam.x, tx, k);
    game.cam.y = lerp(game.cam.y, ty, k);
  } else {
    updateCamera(dt);
  }

  updateHud();
  updateBossBar();

  const winRoom = game.run.mode === "keep"
    ? game.roomId === "warden_gate"
    : game.run.floor >= EXPEDITION_FLOORS && !!(game.boss && game.boss.boss);
  if (game.roomState && game.roomState.bossDead && winRoom && game.mode === "play") {
    game.outroT += dt;
    if (game.outroT > 3.4) showEnd(true);
  }
}

function renderPauseLoadout() {
  if (!ui.pausegear) return;
  const gear = game.run && game.run.gear;
  if (!gear) {
    ui.pausegear.innerHTML = "";
    return;
  }
  ui.pausegear.innerHTML = SLOT_IDS.map((slot) => {
    const item = gear.equipped[slot];
    if (!item) return `<div class="pauseloadout-item empty"><small>${SLOT_NAMES[slot]}</small><b>Unbound</b></div>`;
    const rarity = gearRarity(item);
    return `<div class="pauseloadout-item rarity-${item.rarity}">
      <span class="pgearicon" style="background-position:${iconStyle(item.icon)}"></span>
      <div><small>${SLOT_NAMES[slot]} · ${rarity.name}</small><b>${item.name}</b><em>${statLine(item.primary)}</em></div>
    </div>`;
  }).join("");
}

function pauseGame() {
  if (game.mode !== "play" || game.transition) return;
  game.mode = "paused";
  input.attack = false; input.dash = false; input.interact = false; input.skill = -1;
  keys.clear();
  resetTouchInput();
  setPrompt("");
  renderPauseLoadout();
  const owned = [...game.run.relics].map((id) => RELICS.find((r) => r.id === id)).filter(Boolean);
  ui.pauseRelics.innerHTML = owned.length
    ? owned.map((r) => `<div class="pauserelic"><span class="picon" style="background-position:${iconStyle(r.icon)}"></span><div><b>${r.name}</b><small>${r.desc}</small></div></div>`).join("")
    : '<p class="muted">No relics claimed yet.</p>';
  pauseEl.classList.remove("hide");
  if (game.audio) game.audio.resume();
}

function resumeGame() {
  if (game.mode !== "paused") return;
  game.mode = "play";
  pauseEl.classList.add("hide");
  if (game.audio) game.audio.resume();
}

/* ------------------------------- ledger ------------------------------- */
const ledgerState = { tab: "relics", relicId: null, gearId: null, origin: "play" };
let ledgerFigureTimer = 0;
let ledgerFigureTick = 0;
let ledgerFlashTimer = 0;

function ledgerFlash(text) {
  if (!ui.ledgerFlash) return;
  ui.ledgerFlash.textContent = text;
  ui.ledgerFlash.classList.remove("show");
  void ui.ledgerFlash.offsetWidth;
  ui.ledgerFlash.classList.add("show");
  clearTimeout(ledgerFlashTimer);
  ledgerFlashTimer = setTimeout(() => ui.ledgerFlash.classList.remove("show"), 1900);
}

function stopLedgerFigure() {
  if (ledgerFigureTimer) { clearInterval(ledgerFigureTimer); ledgerFigureTimer = 0; }
}

function startLedgerFigure() {
  stopLedgerFigure();
  ledgerFigureTick = 0;
  if (ui.ledgerFigure) ui.ledgerFigure.style.backgroundPosition = "0px -1536px";
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const order = [1, 0, 2];
  ledgerFigureTimer = setInterval(() => {
    ledgerFigureTick += 1;
    const view = order[Math.floor(ledgerFigureTick / 24) % order.length];
    const frame = ledgerFigureTick % 8;
    if (ui.ledgerFigure) {
      ui.ledgerFigure.style.backgroundPosition = `${-frame * 256}px ${-(view * 8) * 192}px`;
    }
  }, 170);
}

function openLedger() {
  if (!game.run || !game.player) return;
  if (game.mode !== "play" && game.mode !== "paused") return;
  if (game.transition) return;
  ledgerState.origin = game.mode;
  game.mode = "ledger";
  keys.clear();
  input.attack = false; input.dash = false; input.interact = false; input.skill = -1; input.aimWorld = null;
  resetTouchInput();
  setPrompt("");
  pauseEl.classList.add("hide");
  hudEl.classList.add("hud-hidden");
  if (!ledgerState.relicId) {
    const firstOwned = RELICS.find((r) => game.run.relics.has(r.id));
    ledgerState.relicId = (firstOwned || RELICS[0]).id;
  }
  if (ledgerState.tab === "gear" && !ledgerState.gearId) {
    ledgerState.gearId = game.run.gear.equipped.blade.id;
  }
  renderLedger();
  ui.ledger.classList.remove("hide");
  startLedgerFigure();
  if (game.audio) game.audio.resume();
}

function closeLedger() {
  if (game.mode !== "ledger") return;
  stopLedgerFigure();
  ui.ledger.classList.add("hide");
  keys.clear();
  input.attack = false; input.dash = false; input.interact = false; input.skill = -1; input.aimWorld = null;
  hudEl.classList.remove("hud-hidden");
  if (ledgerState.origin === "paused") {
    game.mode = "paused";
    renderPauseLoadout();
    pauseEl.classList.remove("hide");
  } else {
    game.mode = "play";
  }
  if (game.audio) game.audio.resume();
}

function setLedgerTab(tab) {
  ledgerState.tab = tab === "gear" ? "gear" : "relics";
  renderLedger();
}

function gearRows() {
  const gear = game.run && game.run.gear;
  if (!gear) return [];
  return [...SLOT_IDS.map((s) => gear.equipped[s]).filter(Boolean), ...gear.stash];
}

function selectedGear() {
  const gear = game.run && game.run.gear;
  if (!gear) return null;
  const list = gearRows();
  return list.find((i) => i.id === ledgerState.gearId) || gear.equipped.blade || list[0] || null;
}

function ensureGearSelection() {
  const list = gearRows();
  if (!list.some((i) => i.id === ledgerState.gearId)) {
    ledgerState.gearId = game.run.gear.equipped.blade ? game.run.gear.equipped.blade.id : (list[0] ? list[0].id : null);
  }
}

function gearShort(entry) {
  if (!entry) return "";
  const def = STATS[entry.key];
  return `+${entry.value} ${def ? def.short : ""}`.trim();
}

function bonusLine(bonus) {
  return Object.entries(bonus || {}).map(([key, value]) => statLine({ key, value })).join(" · ");
}

function moveLedgerSelection(dir) {
  const list = ledgerState.tab === "relics" ? RELICS : gearRows();
  if (!list.length) return;
  const key = ledgerState.tab === "relics" ? "relicId" : "gearId";
  let i = list.findIndex((x) => x.id === ledgerState[key]);
  if (i < 0) i = 0;
  ledgerState[key] = list[(i + dir + list.length) % list.length].id;
  renderLedger();
  const sel = ui.ledger.querySelector(".relic-card.selected, .gear-row.selected");
  if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: "nearest" });
}

function ledgerRelicCard(r) {
  const owned = game.run.relics.has(r.id);
  const selected = r.id === ledgerState.relicId;
  return `<button type="button" class="relic-card ${owned ? "owned" : "locked"} ${selected ? "selected" : ""}" data-relic="${r.id}">
    <span class="relic-glyph" style="background-position:${iconStyle(r.icon)}"></span>
    <span class="rcopy"><b>${r.name}</b><small>${r.tag}</small></span>
    <span class="owned-mark">${owned ? "CLAIMED" : "UNFOUND"}</span>
  </button>`;
}

function ledgerGearRow(item) {
  const gear = game.run.gear;
  const equipped = gear.equipped[item.slot];
  const isEquipped = !!(equipped && equipped.id === item.id);
  const rarity = gearRarity(item);
  const selected = item.id === ledgerState.gearId;
  const delta = isEquipped ? 0 : itemScore(item) - itemScore(equipped);
  const deltaHtml = isEquipped ? "" : `<em class="${delta >= 0 ? "up" : "down"}">${delta >= 0 ? "&#9650;" : "&#9660;"} ${Math.abs(delta)}</em>`;
  return `<button type="button" class="gear-row rarity-${item.rarity} ${selected ? "selected" : ""} ${isEquipped ? "equipped" : ""}" data-gear="${item.id}">
    <span class="gear-glyph" style="background-position:${iconStyle(item.icon)}"></span>
    <span class="gear-copy"><b>${item.name}</b><small>${rarity.name} &middot; ${SLOT_NAMES[item.slot]}${isEquipped ? " &middot; WORN" : ""}</small></span>
    <span class="gear-stat">${gearShort(item.primary)}${deltaHtml}</span>
  </button>`;
}

function ledgerGearDetail() {
  const item = selectedGear();
  if (!item) {
    ui.ledgerDetail.style.removeProperty("--rc");
    ui.ledgerDetail.innerHTML = `<div class="detail-scroll"><div class="gear-empty tall">No blade, no vow. Something has gone very wrong.</div></div>`;
    return;
  }
  const gear = game.run.gear;
  const equipped = gear.equipped[item.slot];
  const isEquipped = !!(equipped && equipped.id === item.id);
  const rarity = gearRarity(item);
  ui.ledgerDetail.style.setProperty("--rc", rarity.color);
  const set = itemSet(item);
  const pieces = set ? setPieces(gear.equipped, set.id) : 0;
  const delta = isEquipped ? 0 : itemScore(item) - itemScore(equipped);
  const statLines = itemStats(item).map((entry, i) =>
    `<div class="detail-stat ${i === 0 ? "primary" : ""}">${statLine(entry)}</div>`).join("");
  const setHtml = set ? `<div class="detail-set" style="--setc:${set.accent}">
      <div class="detail-set-head"><span>${set.name.toUpperCase()}</span><b>${pieces} / 3 WORN</b></div>
      <div class="set-bonus ${pieces >= 2 ? "on" : ""}"><span>2</span><em>${bonusLine(set.two)}</em></div>
      <div class="set-bonus ${pieces >= 3 ? "on" : ""}"><span>3</span><em>${bonusLine(set.three)}</em></div>
    </div>` : "";
  const compare = isEquipped
    ? `<div class="detail-compare even">Worn at the vow &middot; power ${itemScore(item)}</div>`
    : `<div class="detail-compare ${delta >= 0 ? "up" : "down"}">${delta >= 0 ? "&#9650;" : "&#9660;"} ${Math.abs(delta)} against ${equipped.name} (${itemScore(equipped)})</div>`;
  const actions = isEquipped
    ? `<span class="detail-equipped">EQUIPPED AT THE VOW</span>`
    : `<button type="button" class="detail-action" data-action="equip">EQUIP${delta > 0 ? " &middot; +" + delta : ""}</button>
       ${item.starter ? "" : `<button type="button" class="detail-action melt" data-action="melt">MELT &middot; ${meltValue(item)} SOULS</button>`}`;
  ui.ledgerDetail.innerHTML = `
    <div class="detail-scroll">
      <div class="detail-top">
        <span class="detail-glyph rarity-${item.rarity}" style="background-size:384px 96px;background-position:${iconStyle(item.icon)};--rc:${rarity.color}"></span>
        <div><div class="detail-kind">${rarity.name} ${SLOT_NAMES[item.slot]} &middot; ${isEquipped ? "EQUIPPED" : "SATCHEL"}</div><h3 style="color:${rarity.color}">${item.name}</h3></div>
      </div>
      <div class="detail-stats">${statLines}</div>
      ${setHtml}
      <p class="detail-lore">&ldquo;${item.flavor || "The ledger has no more to say."}&rdquo;</p>
      ${compare}
      <div class="detail-tags"><span>${rarity.name}</span><span>${SLOT_NAMES[item.slot]}</span>
        ${item.floor > 0 ? `<span>FLOOR ${item.floor}</span>` : `<span>THE VOW'S OWN</span>`}
        ${set ? `<span style="color:${set.accent};border-color:${set.accent}55">${set.name.toUpperCase()}</span>` : `<span class="dim">NO SET</span>`}
      </div>
    </div>
    <div class="detail-actions">${actions}</div>`;
}

function renderLedgerDetail() {
  if (!ui.ledgerDetail) return;
  if (ledgerState.tab === "gear") {
    ledgerGearDetail();
    return;
  }
  const r = RELICS.find((x) => x.id === ledgerState.relicId) || RELICS[0];
  const owned = game.run.relics.has(r.id);
  ui.ledgerDetail.style.removeProperty("--rc");
  ui.ledgerDetail.innerHTML = `
    <div class="detail-scroll">
      <div class="detail-top">
        <span class="detail-glyph" style="background-size:384px 96px;background-position:${iconStyle(r.icon)};${owned ? "" : "filter:grayscale(1) brightness(0.4);"}"></span>
        <div><div class="detail-kind">${r.tag} RELIC &middot; ${owned ? "CLAIMED" : "UNFOUND"}</div><h3>${r.name}</h3></div>
      </div>
      <p class="detail-effect">${owned ? r.desc : "Sealed. Its boon has not yet been claimed from the keep."}</p>
      <p class="detail-lore">${owned ? `&ldquo;${r.lore}&rdquo;` : "The ledger leaves this page blank until the relic is found."}</p>
      <div class="detail-tags"><span>${r.tag}</span><span class="${owned ? "" : "dim"}">${owned ? "BOUND TO THE VOW" : "NOT YET FOUND"}</span><span class="dim">${owned ? "RELIC" : "??? RELIC"}</span></div>
    </div>`;
}

function renderLedger() {
  if (!game.run || !ui.ledger || !game.run.gear) return;
  ensureGearSelection();
  const gear = game.run.gear;
  const owned = RELICS.filter((r) => game.run.relics.has(r.id));
  ui.ledgerRelicCount.textContent = `${owned.length} / ${RELICS.length}`;
  if (ui.ledgerRelicNote) {
    ui.ledgerRelicNote.textContent = owned.length === RELICS.length
      ? "THE RELIQUARY IS COMPLETE"
      : `${RELICS.length - owned.length} STILL LOST`;
  }
  ui.ledgerGrid.innerHTML = RELICS.map(ledgerRelicCard).join("");

  const equippedRows = SLOT_IDS.map((slot) => gear.equipped[slot]).filter(Boolean).map(ledgerGearRow).join("");
  const stashRows = gear.stash.map(ledgerGearRow).join("");
  ui.ledgerGearList.innerHTML = `
    <div class="gear-group"><span>WORN</span><em>${SLOT_IDS.length} / ${SLOT_IDS.length}</em></div>
    ${equippedRows}
    <div class="gear-group stash"><span>SATCHEL</span><em>${gear.stash.length} / ${GEAR_STASH_CAP}</em></div>
    ${stashRows || `<p class="gear-empty">Empty. Elites and chests give up their steel.</p>`}`;

  ui.ledgerSlots.innerHTML = SLOT_IDS.map((slot) => {
    const item = gear.equipped[slot];
    if (!item) {
      return `<div class="ledger-slot empty"><small>${SLOT_NAMES[slot]}</small></div>`;
    }
    return `<button type="button" class="ledger-slot filled rarity-${item.rarity} ${item.id === ledgerState.gearId ? "active" : ""}" data-gear="${item.id}" title="${item.name} — ${statLine(item.primary)}">
      <span class="sloticon" style="background-position:${iconStyle(item.icon)}"></span>
      <small>${SLOT_NAMES[slot]}</small>
    </button>`;
  }).join("");

  const sets = setProgress(gear.equipped);
  if (ui.ledgerSetName && ui.ledgerSetCount) {
    if (sets.length) {
      const best = sets[0];
      ui.ledgerSetName.textContent = best.name.toUpperCase();
      ui.ledgerSetName.style.color = best.accent;
      ui.ledgerSetCount.textContent = `${best.count} / 3`;
      ui.ledgerSetCount.style.color = best.accent;
    } else {
      ui.ledgerSetName.textContent = "NO SET BOUND";
      ui.ledgerSetName.style.color = "";
      ui.ledgerSetCount.textContent = "0 / 3";
      ui.ledgerSetCount.style.color = "";
    }
  }

  ui.ledger.querySelectorAll(".ledger-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === ledgerState.tab);
  });
  ui.ledgerRelics.classList.toggle("hide", ledgerState.tab !== "relics");
  ui.ledgerGear.classList.toggle("hide", ledgerState.tab !== "gear");
  renderLedgerDetail();

  const p = game.player;
  const run = game.run;
  const descent = !!run && run.mode === "descent";
  const crown = hasRelic("bone_crown");
  const gt = game.gearTotals || gearTotals(gear.equipped);
  const dmgMul = (game.metaDmg || 1) * (1 + gt.edge / 100) * (crown ? 1.25 : 1);
  const minHit = Math.round((ATTACKS[0].dmg + gt.power) * dmgMul);
  const maxHit = Math.round((ATTACKS[2].dmg + gt.power) * dmgMul);
  const crit = Math.min(60, (hasRelic("grave_eye") ? 15 : 0) + gt.precision);
  const rooms = descent ? `${run.floorVisited.size} / ${run.rooms.length}` : `${game.stats.rooms.size} / ${ROOMS.length}`;
  const headStat = descent
    ? `<div class="ledger-stat"><span>Depth</span><b>${run.floor} / ${EXPEDITION_FLOORS}</b></div>`
    : `<div class="ledger-stat"><span>Sigils</span><b>${game.sigils} / ${SIGILS.length}</b></div>`;
  ui.ledgerStats.innerHTML = `
    <div class="ledger-stat"><span>Hearts</span><b>${Math.ceil(p.hp / 2)} / ${Math.ceil(p.maxHp / 2)}</b></div>
    <div class="ledger-stat"><span>Strike</span><b>${minHit} &ndash; ${maxHit}</b></div>
    <div class="ledger-stat"><span>Crit</span><b>${crit}%</b></div>
    <div class="ledger-stat"><span>Dash</span><b>${maxDashCd().toFixed(2)} s</b></div>
    ${gt.guard > 0 ? `<div class="ledger-stat"><span>Block</span><b>${gt.guard}%</b></div>` : ""}
    <div class="ledger-stat"><span>Souls</span><b>${String(game.souls).padStart(2, "0")}</b></div>
    ${headStat}
    <div class="ledger-stat"><span>Rooms</span><b>${rooms}</b></div>`;
}

if (ui.ledger) {
  ui.ledger.addEventListener("click", (e) => {
    if (e.target === ui.ledger) { closeLedger(); return; }
    const tab = e.target.closest("[data-tab]");
    if (tab) { setLedgerTab(tab.dataset.tab); return; }
    const relic = e.target.closest("[data-relic]");
    if (relic) { ledgerState.relicId = relic.dataset.relic; renderLedger(); return; }
    const action = e.target.closest("[data-action]");
    if (action) {
      const item = selectedGear();
      if (item && action.dataset.action === "equip" && equipGear(item)) {
        ledgerState.gearId = item.id;
        renderLedger();
        ledgerFlash(`${item.name} equipped`);
      } else if (item && action.dataset.action === "melt") {
        const slot = item.slot;
        const souls = meltGear(item);
        ledgerState.gearId = game.run.gear.equipped[slot] ? game.run.gear.equipped[slot].id : null;
        renderLedger();
        if (souls > 0) ledgerFlash(`Melted for ${souls} souls`);
      }
      return;
    }
    const gear = e.target.closest("[data-gear]");
    if (gear) {
      ledgerState.gearId = gear.dataset.gear;
      if (ledgerState.tab !== "gear") setLedgerTab("gear");
      else renderLedger();
      if (touchOn) ui.ledgerDetail.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  });
  if (ui.ledgerClose) ui.ledgerClose.addEventListener("click", (e) => { e.stopPropagation(); closeLedger(); });
}

function showEnd(won) {
  if (game.mode === "won" || game.mode === "dead") return;
  game.mode = won ? "won" : "dead";
  const run = game.run;
  const descent = !!run && run.mode === "descent";
  const banked = descent ? bankDescentRun(!!won) : 0;
  resetTouchInput();
  setPrompt("");
  ui.bossbar.classList.remove("show");
  ui.toast.classList.remove("show");
  ui.hint.classList.add("hide");
  hudEl.classList.add("hud-hidden");
  endEl.classList.remove("hide");
  endEl.classList.toggle("won", !!won);
  endEl.classList.toggle("descent", descent);
  const relicDefs = [...game.run.relics].map((id) => RELICS.find((r) => r.id === id)).filter(Boolean);
  if (descent) {
    const biome = run.biome ? run.biome.name : "The Keep";
    ui.endstats.innerHTML = `
      <div class="stat"><span>Depth</span><b>Floor ${run.floor} / ${EXPEDITION_FLOORS}</b></div>
      <div class="stat"><span>Biome</span><b>${biome}</b></div>
      <div class="stat"><span>Rooms Searched</span><b>${run.floorVisited.size} this descent</b></div>
      <div class="stat"><span>Keepers Slain</span><b>${game.kills}</b></div>
      <div class="stat"><span>Oaths Sworn</span><b>${game.stats.skillsCast || 0}</b></div>
      <div class="stat"><span>Wardens Felled</span><b>${run.bosses}</b></div>
      <div class="stat"><span>Souls Carried</span><b>${game.souls}</b></div>
      <div class="stat"><span>Souls Kept</span><b>+${banked}</b></div>
      <div class="stat"><span>Relics</span><b>${relicDefs.length}</b></div>`;
  } else {
    ui.endstats.innerHTML = `
      <div class="stat"><span>Time</span><b>${formatTime(game.time)}</b></div>
      <div class="stat"><span>Rooms</span><b>${game.stats.rooms.size} / ${ROOMS.length}</b></div>
      <div class="stat"><span>Keepers Slain</span><b>${game.kills}</b></div>
      <div class="stat"><span>Oaths Sworn</span><b>${game.stats.skillsCast || 0}</b></div>
      <div class="stat"><span>Souls Gathered</span><b>${game.souls}</b></div>
      <div class="stat"><span>Sigils</span><b>${game.sigils} / ${SIGILS.length}</b></div>
      <div class="stat"><span>Relics</span><b>${relicDefs.length}</b></div>`;
  }
  if (won && descent) {
    ui.endeyebrow.textContent = "THE VOW IS FULFILLED";
    ui.endtitle.textContent = "The Hundredth Gate";
    ui.endtext.textContent = "One hundred floors. The last warden falls, and dawn pours down the stair. The keep has no more dark to give.";
    ui.endprompt.textContent = touchOn ? "Tap to swear a new vow" : "Press R or click to swear a new vow";
    game.white = 0.85;
  } else if (won) {
    ui.endeyebrow.textContent = "THE VOW IS FULFILLED";
    ui.endtitle.textContent = "Ashen Vow";
    ui.endtext.textContent = "The Pale Warden falls. The keep exhales, and dawn finds the gate at last.";
    ui.endprompt.textContent = touchOn ? "Tap to swear the vow again" : "Press R or click to swear the vow again";
    game.white = 0.85;
    if (game.audio && !game.victorySounded) { game.victorySounded = true; game.audio.victory(); }
  } else {
    ui.endeyebrow.textContent = "THE VOW BREAKS";
    ui.endtitle.textContent = descent ? `Fallen on Floor ${run.floor}` : "You Died";
    ui.endtext.textContent = descent
      ? `The dark keeps its knight in ${run.biome ? run.biome.name : "the deep"}. The souls you gathered are carried back to the gate — spend them, and swear again.`
      : "The dark keeps its knight. Another vow waits to be sworn.";
    ui.endprompt.textContent = touchOn ? "Tap to rise again" : "Press R or click to rise again";
  }
  renderMeta();
}

/* ------------------------------- sprites ------------------------------- */
const tints = {};

function drawSheetFrom(img, name, row, col, x, y, face = 1, alpha = 1, scale = 1) {
  if (!img) return;
  const sh = SHEETS[name];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(face * scale, scale);
  ctx.drawImage(img, col * sh.w, row * sh.h, sh.w, sh.h, -sh.ax, -sh.ay, sh.w, sh.h);
  ctx.restore();
}
function drawSheet(name, row, col, x, y, face = 1, alpha = 1, scale = 1) {
  drawSheetFrom(images[name], name, row, col, x, y, face, alpha, scale);
}
function drawShadow(x, y, rx, ry = rx * 0.34) {
  ctx.fillStyle = "rgba(3,3,7,0.5)";
  ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, TAU);
  ctx.fill();
}
function drawTorchSprite(tx, ty) {
  if (!images.torch) return;
  const f = Math.floor(game.time * 8 + (tx * 7 + ty * 13)) % 8;
  ctx.drawImage(images.torch, f * 16, 0, 16, 32, Math.round(tx * TILE + 8), Math.round(ty * TILE), 16, 32);
}
function drawCracks(x, y, seed) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 3; i++) {
    const h = hash2(seed, i, 9);
    let px = 6 + (h % 18), py = 4 + ((h >> 8) % 22);
    ctx.strokeStyle = "rgba(4,3,6,0.85)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let k = 0; k < 4; k++) {
      px += ((h >> (k * 3)) % 9) - 4;
      py += 3 + ((h >> (k * 2 + 1)) % 5);
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(196,186,208,0.16)";
  ctx.beginPath();
  ctx.moveTo(10, 8); ctx.lineTo(16, 14); ctx.lineTo(13, 21);
  ctx.stroke();
  ctx.restore();
}

function drawDoorOverlays() {
  const room = game.room, st = game.roomState;
  for (const door of room.doors) {
    const x = door.x * TILE, y = door.y * TILE;
    if (door.secret) {
      const sec = st.secrets[door.id];
      if (!sec || !sec.broken) {
        drawTileTo(ctx, wallTileIndex(room, door.x, door.y), x, y);
        drawCracks(x, y, door.x * 31 + door.y * 17);
        if (hasRelic("grave_lantern")) {
          const pulse = 0.5 + 0.5 * Math.sin(game.time * 3.2);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = `rgba(255,214,106,${0.18 + pulse * 0.3})`;
          ctx.beginPath();
          ctx.arc(x + 16, y + 20, 2 + pulse, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        continue;
      }
      drawTileTo(ctx, 25, x, y);
      ctx.fillStyle = "#2a2731";
      ctx.fillRect(x + 2, y + 26, 7, 4);
      ctx.fillRect(x + 23, y + 27, 6, 3);
      ctx.fillRect(x + 12, y + 29, 8, 2);
      continue;
    }
    const pass = doorPassable(door);
    drawTileTo(ctx, pass ? 25 : 24, x, y);
    if (door.gate) {
      for (let i = 0; i < SIGILS.length; i++) {
        const sx = x + 8 + i * 8, sy = y + 24;
        const lit = i < game.sigils;
        ctx.fillStyle = lit ? "#f8e4a0" : "#15121c";
        ctx.beginPath();
        ctx.arc(sx, sy, 2.4, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = lit ? "#e6b455" : "#4a4353";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    if (!pass && (room.id === "warden_gate" || door.gate)) {
      const pulse = 0.5 + 0.5 * Math.sin(game.time * 2.2);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(180,40,36,${0.05 + pulse * 0.06})`;
      ctx.fillRect(x + 2, y + 2, 28, 28);
      ctx.restore();
    }
  }
}

function drawHazards() {
  for (const h of game.hazards) {
    if (!HAZARD_DEFS[h.type]) continue;
    const ph = hazardPhase(h, game.time);
    const x = h.x * TILE, y = h.y * TILE, w = h.w * TILE, ht = h.h * TILE;
    const pulse = 0.5 + 0.5 * Math.sin(game.time * 3.1 + h.phase);
    ctx.save();
    if (h.type === "mire") {
      ctx.fillStyle = "#0c1411";
      ctx.fillRect(x, y, w, ht);
      ctx.fillStyle = "rgba(22,50,40,0.92)";
      ctx.fillRect(x + 2, y + 2, w - 4, ht - 4);
      ctx.strokeStyle = `rgba(87,177,132,${0.14 + pulse * 0.16})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const sy = y + 6 + i * 9 + Math.sin(game.time * 1.3 + i + h.phase) * 2;
        ctx.beginPath();
        ctx.moveTo(x + 5, sy); ctx.lineTo(x + w * 0.45, sy + 1.5); ctx.lineTo(x + w - 6, sy);
        ctx.stroke();
      }
      for (let i = 0; i < 3; i++) {
        const bx = x + 8 + ((hash2(h.x, h.y, i) % 100) / 100) * (w - 16);
        const rise = (game.time * 9 + i * 14 + h.phase * 10) % 18;
        ctx.fillStyle = `rgba(139,227,183,${0.35 * (1 - rise / 18)})`;
        ctx.fillRect(Math.round(bx), Math.round(y + ht - 5 - rise), 1, 1);
      }
    } else if (h.type === "spikes") {
      ctx.fillStyle = "#121017";
      ctx.fillRect(x, y, w, ht);
      ctx.fillStyle = "rgba(70,64,78,0.55)";
      ctx.fillRect(x + 1, y + 1, w - 2, ht - 2);
      const live = ph.active ? 1 : ph.warn ? 0.35 + pulse * 0.35 : 0.22;
      for (let ty = 0; ty < h.h; ty++) {
        for (let tx = 0; tx < h.w; tx++) {
          for (let i = 0; i < 4; i++) {
            const sx = x + tx * TILE + 4 + i * 7;
            const sy = y + ty * TILE + (i % 2 ? 20 : 17);
            const tip = sy - (ph.active ? 9 : 5);
            ctx.globalAlpha = live;
            ctx.fillStyle = ph.active ? "#d9d2c2" : "#7c7462";
            ctx.beginPath();
            ctx.moveTo(sx - 2, sy); ctx.lineTo(sx + 1, tip); ctx.lineTo(sx + 3, sy);
            ctx.closePath(); ctx.fill();
            if (ph.active) {
              ctx.fillStyle = "rgba(178,58,75,0.7)";
              ctx.fillRect(sx, tip, 1, 2);
            }
          }
        }
      }
      ctx.globalAlpha = 1;
      if (ph.warn) {
        ctx.strokeStyle = `rgba(210,80,70,${0.2 + pulse * 0.35})`;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, ht - 1);
      }
    } else if (h.type === "ember") {
      ctx.fillStyle = "#120d10";
      ctx.fillRect(x, y, w, ht);
      ctx.fillStyle = "#241318";
      ctx.fillRect(x + 2, y + 2, w - 4, ht - 4);
      ctx.fillStyle = "#0b0709";
      for (let i = 6; i < w - 4; i += 6) ctx.fillRect(x + i, y + 4, 2, ht - 8);
      if (ph.active || ph.warn) {
        const k = ph.active ? 1 : pulse * 0.45;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const grd = ctx.createRadialGradient(x + w / 2, y + ht / 2, 1, x + w / 2, y + ht / 2, w * 0.7);
        grd.addColorStop(0, `rgba(245,155,61,${0.5 * k})`);
        grd.addColorStop(1, "rgba(213,95,30,0)");
        ctx.fillStyle = grd;
        ctx.fillRect(x - 4, y - 4, w + 8, ht + 8);
        for (let i = 0; i < 5; i++) {
          const ex = x + 5 + ((hash2(h.x, h.y, i + 9) % 100) / 100) * (w - 10);
          const rise = ph.active ? (game.time * 22 + i * 13 + h.phase * 17) % (ht + 10) : 0;
          ctx.fillStyle = `rgba(255,216,138,${0.7 * k * (1 - rise / (ht + 10))})`;
          ctx.fillRect(Math.round(ex), Math.round(y + ht - 3 - rise), 1, 2);
        }
        ctx.restore();
      }
      if (ph.warn) {
        ctx.strokeStyle = `rgba(245,155,61,${0.2 + pulse * 0.35})`;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, ht - 1);
      }
    } else if (h.type === "frost") {
      ctx.fillStyle = "rgba(20,34,48,0.85)";
      ctx.fillRect(x, y, w, ht);
      ctx.fillStyle = `rgba(207,230,255,${ph.active ? 0.34 : 0.18})`;
      ctx.fillRect(x + 1, y + 1, w - 2, ht - 2);
      ctx.strokeStyle = `rgba(255,255,255,${0.14 + pulse * 0.12})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const sx = x + 5 + i * (w - 10) / 3;
        ctx.beginPath();
        ctx.moveTo(sx - 4, y + ht - 4); ctx.lineTo(sx + 1, y + 4); ctx.lineTo(sx + 3, y + ht - 6);
        ctx.stroke();
      }
      if (ph.active) {
        ctx.strokeStyle = `rgba(207,230,255,${0.35 + pulse * 0.2})`;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, ht - 1);
      }
    } else if (h.type === "void") {
      ctx.fillStyle = "rgba(18,11,24,0.9)";
      ctx.fillRect(x, y, w, ht);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const cx = x + w / 2, cy = y + ht / 2;
      const k = ph.active ? 1 : ph.warn ? 0.4 + pulse * 0.3 : 0.16;
      const grd = ctx.createRadialGradient(cx, cy, 1, cx, cy, w * 0.62);
      grd.addColorStop(0, `rgba(180,138,192,${0.42 * k})`);
      grd.addColorStop(1, "rgba(90,60,110,0)");
      ctx.fillStyle = grd;
      ctx.fillRect(x - 6, y - 6, w + 12, ht + 12);
      ctx.strokeStyle = `rgba(224,200,255,${0.2 + 0.35 * k})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * 0.34 + pulse * 2, ht * 0.3 + pulse, game.time * 0.7, 0, TAU);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const a = game.time * 0.9 + i * 2.1 + h.phase;
        ctx.fillStyle = `rgba(224,200,255,${0.4 + 0.3 * k})`;
        ctx.fillRect(Math.round(cx + Math.cos(a) * w * 0.34), Math.round(cy + Math.sin(a) * ht * 0.28), 1, 1);
      }
      ctx.restore();
    }
    ctx.restore();
  }
}

function drawBanners() {
  for (const p of game.room.props) {
    if (p.t !== "banner") continue;
    drawTileTo(ctx, 23, p.x * TILE, 0);
  }
}

function drawChestWorld(c, cell) {
  drawShadow((c.x + 0.5) * TILE, (c.y + 0.82) * TILE, 12, 4);
  drawTileTo(ctx, cell && cell.opened ? 17 : 16, c.x * TILE, c.y * TILE);
  if (cell && !cell.opened) {
    const gl = 0.5 + 0.5 * Math.sin(game.time * 3.4 + c.x * 1.7);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(255,214,106,${0.1 + gl * 0.18})`;
    ctx.fillRect(c.x * TILE + 14, c.y * TILE + 8, 2, 2);
    ctx.fillRect(c.x * TILE + 18, c.y * TILE + 13, 1, 1);
    ctx.restore();
  }
}

function drawSigilWorld(s) {
  const x = (s.x + 0.5) * TILE, y = (s.y + 0.5) * TILE;
  const bob = Math.sin(game.time * 2.2 + s.id) * 2.5;
  drawShadow(x, y + 12, 13, 4);
  ctx.fillStyle = "#16131d";
  ctx.fillRect(x - 10, y + 6, 20, 6);
  ctx.fillStyle = "#2a2434";
  ctx.fillRect(x - 8, y + 5, 16, 2);
  ctx.strokeStyle = "rgba(230,180,85,0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 18, 6, 0, 0, TAU);
  ctx.stroke();
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.3;
  ctx.drawImage(glowSprite("gold"), x - 28, y - 42 + bob, 56, 56);
  ctx.restore();
  drawIcon(ctx, ICON.sigil, x - 16, y - 30 + bob, 2);
  if (Math.random() < 0.06) {
    spawnParticles(x + rand(-10, 10), y - 14 + bob, {
      count: 1, colors: ["#f8e4a0", "#e6b455"], speed: 4, life: 0.9, size: 1, grav: -16, spread: TAU, add: true,
    });
  }
}

function drawAltarWorld(a) {
  const x = (a.x + 0.5) * TILE, y = (a.y + 0.5) * TILE;
  drawShadow(x, y + 12, 16, 5);
  drawTileTo(ctx, 28, a.x * TILE, a.y * TILE);
  if (!game.roomState.altarUsed) {
    const t = game.time;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 2; i++) {
      const fx = x - 6 + i * 12, fy = y - 2 + Math.sin(t * 7 + i * 2.2) * 1.2;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(glowSprite("flame"), fx - 5, fy - 5, 10, 10);
    }
    ctx.restore();
  }
}

function drawLeverWorld(l) {
  const st = game.roomState;
  const pulled = !!(st.levers && st.levers[l.id]);
  const x = (l.x + 0.5) * TILE, y = (l.y + 0.5) * TILE;
  drawShadow(x, y + 13, 9, 3);
  ctx.fillStyle = "#17131e";
  ctx.fillRect(x - 8, y - 2, 16, 12);
  ctx.fillStyle = "#2c2634";
  ctx.fillRect(x - 7, y - 1, 14, 3);
  ctx.fillStyle = "#3a3342";
  ctx.fillRect(x - 1, y - 13, 3, 13);
  ctx.fillStyle = "#5c5366";
  ctx.fillRect(x, y - 12, 1, 10);
  ctx.save();
  ctx.translate(x + 1, y - 10);
  ctx.rotate(pulled ? -0.8 : 0.8);
  ctx.strokeStyle = pulled ? "#e6b455" : "#8d8597";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, -10);
  ctx.stroke();
  ctx.fillStyle = pulled ? "#f8e4a0" : "#6d6478";
  ctx.fillRect(-2, -13, 5, 4);
  ctx.restore();
  if (!pulled) {
    const gl = 0.5 + 0.5 * Math.sin(game.time * 3.4 + l.x);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(248,228,160,${0.12 + gl * 0.18})`;
    ctx.beginPath();
    ctx.arc(x + 1, y - 20, 3 + gl * 1.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawStairsWorld(s) {
  const x = s.x * TILE, y = s.y * TILE;
  const open = game.roomState.cleared;
  ctx.fillStyle = "#050409";
  ctx.fillRect(x + 2, y + 4, TILE - 4, TILE - 6);
  for (let i = 0; i < 5; i++) {
    const inset = i * 3;
    ctx.fillStyle = i % 2 ? "#191520" : "#211b28";
    ctx.fillRect(x + 5 + inset, y + 6 + i * 5, TILE - 10 - inset * 2, 4);
    ctx.fillStyle = "rgba(150,135,170,0.18)";
    ctx.fillRect(x + 5 + inset, y + 6 + i * 5, TILE - 10 - inset * 2, 1);
  }
  ctx.strokeStyle = open ? "rgba(230,180,85,0.7)" : "rgba(120,100,130,0.4)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 1.5, y + 2.5, TILE - 3, TILE - 4);
  if (open) {
    const pulse = 0.5 + 0.5 * Math.sin(game.time * 2.6);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(230,180,85,${0.1 + pulse * 0.12})`;
    ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
    ctx.fillStyle = `rgba(248,228,160,${0.5 + pulse * 0.4})`;
    ctx.fillRect(x + TILE / 2 - 1, y + 8, 2, 4);
    ctx.fillRect(x + TILE / 2 - 3, y + 11, 2, 2);
    ctx.fillRect(x + TILE / 2 + 1, y + 11, 2, 2);
    ctx.restore();
  } else {
    ctx.fillStyle = "rgba(190,170,140,0.45)";
    ctx.fillRect(x + TILE / 2 - 1, y + 10, 2, 8);
    ctx.fillRect(x + TILE / 2 - 6, y + 16, 12, 2);
  }
}

function drawPropTile(p) {
  const idx = PROP_TILE[p.t];
  if (idx === undefined) return;
  drawTileTo(ctx, idx, p.x * TILE, p.y * TILE);
}

function drawCorpse(c) {
  const def = ENEMY_DEFS[c.type];
  const frac = c.seed / 100;
  ctx.fillStyle = c.type === "wretch" ? "rgba(40,90,70,0.28)" : "rgba(70,16,22,0.32)";
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + 1, def.r + 9 + frac * 4, 4, 0, 0, TAU);
  ctx.fill();
  drawSheet(c.type, def.corpse.row, def.corpse.col, c.x, c.y, 1, 0.9);
}

function drawPickupWorld(pk) {
  const y = pk.y - pk.z;
  if (pk.type === "soul") {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.85;
    ctx.drawImage(glowSprite("soul"), pk.x - 12, y - 18, 24, 24);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(221,255,240,0.9)";
    ctx.fillRect(Math.round(pk.x) - 1, Math.round(y - 8), 2, 2);
    ctx.restore();
  } else if (pk.type === "gear") {
    const bob = Math.sin(game.time * 3.4 + pk.x * 0.2) * 2;
    const color = gearRarity(pk.item).color;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.12;
    ctx.fillRect(Math.round(pk.x) - 2, Math.round(y) - 34, 4, 30);
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.ellipse(pk.x, y - 3, 11, 4, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    drawIcon(ctx, pk.item.icon, pk.x - 8, y - 22 + bob, 1);
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(pk.x) - 1, Math.round(y - 31 + bob), 2, 2);
  } else {
    const bob = Math.sin(game.time * 3 + pk.x * 0.2) * 2;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.3;
    ctx.drawImage(glowSprite("blood"), pk.x - 16, y - 28 + bob, 32, 32);
    ctx.restore();
    drawIcon(ctx, ICON.heart, pk.x - 8, y - 20 + bob, 1);
  }
}

function drawEnemy(e) {
  if (e.state === "dead") return;
  const def = e.def;
  const sc = e.scale || 1;
  const fly = e.type === "wretch" ? (-5 + Math.sin(game.time * 2.4 + e.bobSeed) * 2) * sc : 0;
  const big = !!(e.boss || e.mini) || e.type === "warden";
  drawShadow(e.x, e.y, (e.type === "warden" ? 23 : 10) * sc, (e.type === "warden" ? 7 : 3.4) * sc);
  if (e.elite) {
    const ink = AFFIX_INK[e.affix] || "#e6b455";
    const pulse = 0.5 + 0.5 * Math.sin(game.time * 3 + e.bobSeed);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.12 + pulse * 0.08;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(e.x, e.y - 22, 16, 26, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  if (big && e.accent) {
    const pulse = 0.5 + 0.5 * Math.sin(game.time * 2.4 + e.bobSeed);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.08 + pulse * 0.06;
    ctx.fillStyle = e.accent;
    ctx.beginPath();
    ctx.ellipse(e.x, e.y - 38 * sc, 26 * sc, 44 * sc, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  const col = animCol(e);
  drawSheet(e.type, e.anim.row, col, e.x, e.y + fly, e.face, 1, sc);
  if (e.flash > 0 && tints[e.type]) {
    drawSheetFrom(tints[e.type], e.type, e.anim.row, col, e.x, e.y + fly, e.face, Math.min(0.75, e.flash * 5), sc);
  }
  const statuses = e.statuses
    ? Object.keys(e.statuses).filter((id) => STATUS_DEFS[id] && e.statuses[id].t > 0)
    : [];
  if (statuses.length && e.state !== "dying") {
    const main = STATUS_DEFS[statuses[0]];
    const pulse = 0.5 + 0.5 * Math.sin(game.time * 5 + e.bobSeed);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.06 + pulse * 0.05;
    ctx.fillStyle = main.color;
    ctx.beginPath();
    ctx.ellipse(e.x, e.y - def.hitY * 0.6, 11 * sc + 2, 18 * sc + 2, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    let px = Math.round(e.x - statuses.length * 2.5);
    const py = Math.round(e.y - def.barH - (e.barT > 0 ? 7 : 1));
    for (const id of statuses) {
      const sdef = STATUS_DEFS[id];
      ctx.fillStyle = "rgba(5,4,10,0.85)";
      ctx.fillRect(px - 1, py - 1, 5, 4);
      ctx.fillStyle = sdef.color;
      ctx.fillRect(px, py, 3, 2);
      px += 5;
    }
  }
  if (!big && e.barT > 0 && e.state !== "dying") {
    const w = (e.type === "wretch" ? 22 : 18) * (e.elite ? 1.3 : 1);
    const bx = Math.round(e.x - w / 2), by = Math.round(e.y - def.barH);
    ctx.fillStyle = "rgba(6,5,9,0.8)";
    ctx.fillRect(bx - 1, by - 1, w + 2, 4);
    ctx.fillStyle = e.elite ? "#e6b455" : "#b23a4b";
    ctx.fillRect(bx, by, Math.round(w * clamp(e.hp / e.maxHp, 0, 1)), 2);
  }
  if (big && e.phase2 && e.state !== "dying") {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "rgba(200,70,30,0.08)";
    ctx.beginPath();
    ctx.ellipse(e.x, e.y - 40 * sc, 30 * sc, 44 * sc, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayer() {
  const p = game.player;
  if (!p) return;
  const blink = p.invuln > 0 && p.state !== "dash" && p.state !== "dead" && Math.floor(game.time * 22) % 2 === 0;
  drawShadow(p.x, p.y, 11, 3.6);
  if (p.state === "cast") {
    const def = SKILL_BY_ID[p.castId];
    const ink = def ? def.color : "#fff6d0";
    const k = clamp(1 - p.castT / (p.castDur || 1), 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.25 + k * 0.4;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 1, 12 + (1 - k) * 10, 4 + (1 - k) * 4, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.18 + k * 0.25;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 32, 9 + k * 4, 13 + k * 5, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  const col = animCol(p) % (p.anim.count || 1);
  drawSheet("knight", (p.view || 0) * 8 + p.anim.row, col, p.x, p.y, p.face, blink ? 0.6 : 1);
  if (p.ward > 0) {
    const k = clamp(p.ward / (p.wardMax || 1), 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(game.time * 7);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = `rgba(196,220,244,${0.3 + 0.35 * k})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 22, 15 + pulse * 1.5, 23 + pulse * 2, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.06 + k * 0.07;
    ctx.fillStyle = "#9fc2ea";
    ctx.fill();
    ctx.globalAlpha = 0.5 + 0.4 * k;
    ctx.fillStyle = "#e6f3ff";
    for (let i = 0; i < 4; i++) {
      const a = game.time * 1.8 + i * (TAU / 4);
      ctx.fillRect(Math.round(p.x + Math.cos(a) * 15) - 1, Math.round(p.y - 22 + Math.sin(a) * 23) - 1, 2, 2);
    }
    ctx.restore();
  }
  if (p.invuln > 0 && p.state !== "dead") {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(255,210,140,${0.02 + Math.min(1, p.invuln) * 0.045})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 24, 15, 22, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawGhosts() {
  for (const g of game.ghosts) {
    drawSheet("knight", (g.view || 0) * 8 + g.row, g.frame, g.x, g.y, g.face, 0.3 * (g.life / g.max));
  }
}

function floorWedge(x, y, ang, range, arc, color, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.55);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, range, ang - arc / 2, ang + arc / 2);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = Math.min(1, alpha * 2.4);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawTelegraphs() {
  for (const e of game.enemies) {
    if (e.state === "dying" || e.state === "dead") continue;
    if (e.type === "skeleton" && e.state === "attack" && e.attack && e.attackT < e.attack.hitAt) {
      const k = clamp(e.attackT / e.attack.hitAt, 0, 1);
      const ang = e.face > 0 ? 0 : Math.PI;
      floorWedge(e.x, e.y - 8, ang, 44, 1.5, "#b23a4b", 0.05 + 0.12 * k);
    }
    if (e.type === "wretch" && e.state === "attack") {
      const k = clamp(e.attackT / 0.5, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.25 + 0.25 * k;
      ctx.strokeStyle = "#8be3b7";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y - 38, 16 + 10 * k, 8 + 5 * k, 0, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(e.x, e.y - 38, 8 + 5 * k, 4 + 2.5 * k, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    if (e.type === "warden") {
      if (e.state === "cleave" && e.attack && e.attackT < e.attack.hitAt) {
        const k = clamp(e.attackT / e.attack.hitAt, 0, 1);
        const ang = e.face > 0 ? 0 : Math.PI;
        floorWedge(e.x, e.y - 14, ang, 104, 2.0, "#d55f1e", 0.05 + 0.15 * k);
        floorWedge(e.x, e.y - 14, ang, 88, 1.7, "#f59b3d", 0.03 + 0.06 * k);
      }
      if (e.state === "slam" && e.attack && e.attackT < e.attack.hitAt) {
        const k = clamp(e.attackT / e.attack.hitAt, 0, 1);
        ctx.save();
        ctx.translate(e.x, e.y - 6);
        ctx.scale(1, 0.55);
        ctx.globalAlpha = 0.06 + 0.13 * k;
        ctx.fillStyle = "#d55f1e";
        ctx.beginPath();
        ctx.arc(0, 0, 180, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 0.25 + 0.3 * k;
        ctx.strokeStyle = "#f59b3d";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 180 * (0.35 + 0.65 * k), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}

function drawShocks() {
  for (const sh of game.shocks) {
    const k = clamp(sh.r / sh.max, 0, 1);
    ctx.save();
    ctx.translate(sh.x, sh.y);
    ctx.scale(1, 0.55);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 1 - k * 0.5;
    ctx.strokeStyle = "rgba(245,155,61,0.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, sh.r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,235,190,0.9)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, sh.r - 4), 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}

function drawSlashes() {
  for (const s of game.slashes) {
    const k = 1 - s.life / s.max;
    const alpha = Math.sin(Math.min(1, k) * Math.PI);
    const range = s.range * (0.7 + 0.3 * k);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(1, 0.62);
    ctx.globalCompositeOperation = "lighter";
    const col = s.hostile ? "220,80,60" : "255,232,170";
    ctx.strokeStyle = `rgba(${col},${0.65 * alpha})`;
    ctx.lineWidth = s.big ? 5 : 3.4;
    ctx.beginPath();
    ctx.arc(0, 0, range, s.ang - s.arc / 2, s.ang + s.arc / 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,250,230,${0.65 * alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, range + 2, s.ang - s.arc * 0.36, s.ang + s.arc * 0.36);
    ctx.stroke();
    for (const side of [-1, 1]) {
      const a = s.ang + side * s.arc / 2;
      ctx.strokeStyle = `rgba(${col},${0.35 * alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * range * 0.55, Math.sin(a) * range * 0.55);
      ctx.lineTo(Math.cos(a) * (range + 8), Math.sin(a) * (range + 8));
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawProjectiles() {
  for (const pr of game.projectiles) {
    const wob = Math.sin(pr.t * 18) * 1.2;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.5;
    ctx.drawImage(glowSprite("green"), pr.x - 16, pr.y - 16, 32, 32);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#0d241d";
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, 5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#8be3b7";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y + wob * 0.3, 5, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = "#ddfff0";
    ctx.fillRect(Math.round(pr.x) - 1, Math.round(pr.y) - 1 + Math.round(wob * 0.3), 2, 2);
    ctx.restore();
  }
}

function drawParticlesWorld() {
  for (const pass of [false, true]) {
    ctx.globalCompositeOperation = pass ? "lighter" : "source-over";
    for (const p of game.particles) {
      if (p.add !== pass) continue;
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const s = p.size;
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

function drawTextsWorld() {
  for (const t of game.texts) {
    ctx.globalAlpha = clamp(t.life / 0.4, 0, 1);
    drawTiny(ctx, t.text, t.x, t.y, t.scale, t.color);
  }
  ctx.globalAlpha = 1;
}

function drawWorldItems() {
  const room = game.room, st = game.roomState;
  const items = [];
  for (const p of room.props) {
    if (p.t === "banner") continue;
    items.push({ y: p.y * TILE + 30, draw: () => drawPropTile(p) });
  }
  for (const c of room.chests) {
    const cell = st.chests[`${c.x},${c.y}`];
    items.push({ y: c.y * TILE + 30, draw: () => drawChestWorld(c, cell) });
  }
  for (const s of room.sigils) {
    if (st.sigilTaken) continue;
    items.push({ y: s.y * TILE + 28, draw: () => drawSigilWorld(s) });
  }
  if (room.altar) items.push({ y: room.altar.y * TILE + 30, draw: () => drawAltarWorld(room.altar) });
  for (const l of room.levers || []) items.push({ y: l.y * TILE + 30, draw: () => drawLeverWorld(l) });
  if (room.stairs) items.push({ y: room.stairs.y * TILE + 30, draw: () => drawStairsWorld(room.stairs) });
  for (const c of st.corpses) items.push({ y: c.y, draw: () => drawCorpse(c) });
  for (const e of game.enemies) {
    if (e.state === "dead") continue;
    items.push({ y: e.y, draw: () => drawEnemy(e) });
  }
  for (const pk of game.pickups) items.push({ y: pk.y, draw: () => drawPickupWorld(pk) });
  if (game.player) items.push({ y: game.player.y, draw: () => drawPlayer() });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
}

/* ------------------------------ lighting ------------------------------ */
const GLOW = {
  warm: [255, 152, 70],
  gold: [255, 205, 100],
  green: [105, 230, 165],
  ember: [225, 90, 40],
  cold: [130, 170, 235],
  violet: [185, 150, 255],
  soul: [180, 240, 215],
  blood: [255, 115, 115],
  flame: [250, 185, 100],
};

let holeSprite = null;
const glowSprites = new Map();
function lightHoleSprite() {
  if (holeSprite) return holeSprite;
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, "rgba(0,0,0,0.95)");
  grd.addColorStop(0.38, "rgba(0,0,0,0.78)");
  grd.addColorStop(0.72, "rgba(0,0,0,0.32)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  holeSprite = c;
  return c;
}
function glowSprite(name) {
  const cached = glowSprites.get(name);
  if (cached) return cached;
  const c = GLOW[name] || GLOW.warm;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},1)`);
  grd.addColorStop(0.45, `rgba(${c[0]},${c[1]},${c[2]},0.35)`);
  grd.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  glowSprites.set(name, canvas);
  return canvas;
}

function collectLights() {
  const room = game.room, st = game.roomState, p = game.player;
  const lights = [];
  if (p) lights.push({ x: p.x, y: p.y - 18, r: hasRelic("grave_lantern") ? 136 : 108, color: "warm", seed: 1, glow: 0.045 });
  for (let i = 0; i < room.torches.length; i++) {
    const t = room.torches[i];
    lights.push({ x: t.x * TILE + 16, y: t.y * TILE + 16, r: 80, color: "warm", seed: 10 + i, flick: true, glow: 0.13 });
  }
  for (const pr of room.props) {
    if (pr.t === "brazier") lights.push({ x: pr.x * TILE + 16, y: pr.y * TILE + 14, r: 60, color: "warm", seed: 30 + pr.x * 3, flick: true, glow: 0.1 });
  }
  for (const c of room.chests) {
    const cell = st.chests[`${c.x},${c.y}`];
    if (cell && !cell.opened) lights.push({ x: (c.x + 0.5) * TILE, y: (c.y + 0.6) * TILE, r: 28, color: "gold", glow: 0.09 });
  }
  for (const s of room.sigils) {
    if (!st.sigilTaken) lights.push({ x: (s.x + 0.5) * TILE, y: (s.y + 0.4) * TILE, r: 64, color: "gold", seed: 50 + s.id, pulse: true, glow: 0.13 });
  }
  if (room.altar && !st.altarUsed) {
    lights.push({ x: (room.altar.x + 0.5) * TILE, y: (room.altar.y + 0.4) * TILE, r: 66, color: "warm", seed: 70, flick: true, glow: 0.11 });
  }
  for (const h of game.hazards) {
    const def = HAZARD_DEFS[h.type];
    if (!def || !def.glow) continue;
    const ph = hazardPhase(h, game.time);
    const k = ph.active ? 1 : ph.warn ? 0.45 : 0.16;
    lights.push({
      x: (h.x + h.w / 2) * TILE, y: (h.y + h.h / 2) * TILE,
      r: (h.type === "void" ? 70 : 52) * (0.55 + 0.45 * k),
      color: def.glow, seed: 110 + h.x * 7 + h.y, flick: h.type === "ember",
      glow: 0.1 * k,
    });
  }
  for (const l of room.levers || []) {
    if (st.levers && st.levers[l.id]) continue;
    lights.push({ x: (l.x + 0.5) * TILE, y: (l.y + 0.3) * TILE, r: 24, color: "gold", glow: 0.07 });
  }
  if (room.stairs && st.cleared) {
    lights.push({ x: (room.stairs.x + 0.5) * TILE, y: (room.stairs.y + 0.5) * TILE, r: 44, color: "gold", seed: 130, pulse: true, glow: 0.12 });
  }
  for (const pr of game.projectiles) lights.push({ x: pr.x, y: pr.y, r: 30, color: "green", glow: 0.1 });
  for (const fl of game.fxLights) {
    const k = clamp(fl.life / fl.max, 0, 1);
    lights.push({ x: fl.x, y: fl.y, r: fl.r * k, color: fl.color, glow: 0.12 * k });
  }
  if (game.boss && game.boss.state !== "dead" && game.boss.state !== "dying") {
    lights.push({ x: game.boss.x, y: game.boss.y - 44, r: 118, color: "ember", seed: 90, flick: true, glow: 0.1 });
  }
  return lights;
}

/* The light mask and additive glows render at half resolution: the falloff is
   soft, so the 4x smaller blend area is free visually on phones. The vignette
   rides along in the same mask, saving a full-screen blend every frame. */
function renderLights(lights, ox, oy, ambient, vignette = true) {
  const lw = lightCanvas.width, lh = lightCanvas.height;
  lctx.globalCompositeOperation = "source-over";
  lctx.clearRect(0, 0, lw, lh);
  const dark = clamp(ambient * 0.7 + 0.03, 0, 0.72);
  lctx.fillStyle = `rgba(5,4,10,${dark})`;
  lctx.fillRect(0, 0, lw, lh);
  lctx.globalCompositeOperation = "destination-out";
  const hole = lightHoleSprite();
  const radii = [];
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    let r = l.r;
    if (l.flick) r *= 0.92 + 0.08 * Math.sin(game.time * 8.5 + (l.seed || i) * 2.3);
    if (l.pulse) r *= 0.95 + 0.05 * Math.sin(game.time * 2.1);
    radii.push(r);
    if (r < 1) continue;
    const x = (l.x + ox) / 2, y = (l.y + oy) / 2;
    const hr = r / 2;
    if (x < -hr || y < -hr || x > lw + hr || y > lh + hr) continue;
    lctx.drawImage(hole, x - hr, y - hr, r, r);
  }
  lctx.globalCompositeOperation = "source-over";
  if (vignette) lctx.drawImage(vignetteHalf(), 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lightCanvas, 0, 0, viewW, viewH);

  glowCtx.globalCompositeOperation = "source-over";
  glowCtx.clearRect(0, 0, lw, lh);
  glowCtx.globalCompositeOperation = "lighter";
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    const r = radii[i];
    if (r < 4) continue;
    const x = (l.x + ox) / 2, y = (l.y + oy) / 2;
    const rr = r * 1.05 / 2;
    if (x < -rr || y < -rr || x > lw + rr || y > lh + rr) continue;
    const a = (l.glow ?? 0.1) * (l.flick ? 0.9 + 0.1 * Math.sin(game.time * 8.5 + (l.seed || i) * 2.3) : 1);
    glowCtx.globalAlpha = a;
    glowCtx.drawImage(glowSprite(l.color), x - rr, y - rr, rr * 2, rr * 2);
  }
  glowCtx.globalAlpha = 1;
  glowCtx.globalCompositeOperation = "source-over";

  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(glowCanvas, 0, 0, viewW, viewH);
  ctx.globalCompositeOperation = "source-over";
  ctx.imageSmoothingEnabled = false;
}

const moteInk = [];
for (let i = 0; i <= 32; i++) moteInk.push(`rgba(240,210,160,${(0.05 + 0.11 * (i / 32)).toFixed(3)})`);
function drawMotes(room, ox, oy) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const t = game.time;
  for (let i = 0; i < 34; i++) {
    const h = hash2(i, 7, 11);
    const wx = (h % 1000) / 1000 * room.w * TILE;
    const wy = ((h >> 10) % 1000) / 1000 * room.h * TILE;
    const px = wx + ox + Math.sin(t * 0.35 + i * 1.7) * 9;
    const py = wy + oy + Math.cos(t * 0.27 + i * 2.1) * 7;
    if (px < 0 || py < 0 || px > viewW || py > viewH) continue;
    const a = 0.5 + 0.5 * Math.sin(t * 1.4 + i);
    ctx.fillStyle = moteInk[Math.round(a * 32)];
    ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
  }
  ctx.restore();
}

let vignetteCache = null;
function vignetteOverlay() {
  if (vignetteCache && vignetteCache.width === viewW && vignetteCache.height === viewH) return vignetteCache;
  const c = document.createElement("canvas");
  c.width = viewW;
  c.height = viewH;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(viewW / 2, viewH / 2, Math.min(viewW, viewH) * 0.62, viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.94);
  grd.addColorStop(0, "rgba(0,0,0,0)");
  grd.addColorStop(0.65, "rgba(0,0,0,0.13)");
  grd.addColorStop(1, "rgba(0,0,0,0.62)");
  g.fillStyle = grd;
  g.fillRect(0, 0, viewW, viewH);
  vignetteCache = c;
  return c;
}

let vignetteHalfCache = null;
function vignetteHalf() {
  const w = Math.ceil(viewW / 2), h = Math.ceil(viewH / 2);
  if (vignetteHalfCache && vignetteHalfCache.width === w && vignetteHalfCache.height === h) return vignetteHalfCache;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.62, w / 2, h / 2, Math.max(w, h) * 0.94);
  grd.addColorStop(0, "rgba(0,0,0,0)");
  grd.addColorStop(0.65, "rgba(0,0,0,0.13)");
  grd.addColorStop(1, "rgba(0,0,0,0.62)");
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  vignetteHalfCache = c;
  return c;
}

let titleShadeCache = null;
function titleShade() {
  if (titleShadeCache && titleShadeCache.width === viewW && titleShadeCache.height === viewH) return titleShadeCache;
  const c = document.createElement("canvas");
  c.width = viewW;
  c.height = viewH;
  const g = c.getContext("2d");
  g.drawImage(vignetteOverlay(), 0, 0);
  const grd = g.createLinearGradient(0, 0, 0, viewH);
  grd.addColorStop(0, "rgba(5,4,10,0.72)");
  grd.addColorStop(0.38, "rgba(5,4,10,0.18)");
  grd.addColorStop(1, "rgba(5,4,10,0.78)");
  g.fillStyle = grd;
  g.fillRect(0, 0, viewW, viewH);
  titleShadeCache = c;
  return c;
}

let voidPattern = null;
function keepVoidPattern() {
  if (voidPattern || !images.tiles) return voidPattern;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.fillStyle = "#040309";
  g.fillRect(0, 0, 64, 64);
  g.globalAlpha = 0.2;
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) drawTileTo(g, (x + y) % 2 ? 9 : 8, x * 32, y * 32);
  }
  voidPattern = ctx.createPattern(c, "repeat");
  return voidPattern;
}

/* Rooms shorter than the tall portrait view sit in a dim keep-stone void.
   Rooms that cover the whole screen (most of them) skip this entirely; when
   only bands of void show, the fills are clipped to those bands. */
function drawVoidBackdrop(ox, oy, room = game.room) {
  const pat = keepVoidPattern();
  if (!pat || !room) return;
  const rx = ox + room.w * TILE;
  const ry = oy + room.h * TILE;
  if (ox <= 0 && oy <= 0 && rx >= viewW && ry >= viewH) return;
  ctx.save();
  ctx.beginPath();
  let clipped = false;
  if (oy > 0) { ctx.rect(0, 0, viewW, Math.min(oy, viewH)); clipped = true; }
  if (ry < viewH) { ctx.rect(0, Math.max(0, ry), viewW, viewH - Math.max(0, ry)); clipped = true; }
  if (ox > 0) { ctx.rect(0, 0, Math.min(ox, viewW), viewH); clipped = true; }
  if (rx < viewW) { ctx.rect(Math.max(0, rx), 0, viewW - Math.max(0, rx), viewH); clipped = true; }
  if (clipped) ctx.clip();
  ctx.save();
  ctx.globalAlpha = 0.5;
  const px = ((ox * 0.35) % 64 + 64) % 64;
  const py = ((oy * 0.35) % 64 + 64) % 64;
  ctx.translate(px - 64, py - 64);
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, viewW + 128, viewH + 128);
  ctx.restore();
  ctx.drawImage(voidShade(), 0, 0);
  ctx.restore();
}

let voidShadeCache = null;
function voidShade() {
  if (voidShadeCache && voidShadeCache.width === viewW && voidShadeCache.height === viewH) return voidShadeCache;
  const c = document.createElement("canvas");
  c.width = viewW;
  c.height = viewH;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(viewW / 2, viewH / 2, 0, viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.72);
  grd.addColorStop(0, "rgba(4,3,8,0.05)");
  grd.addColorStop(1, "rgba(4,3,8,0.8)");
  g.fillStyle = grd;
  g.fillRect(0, 0, viewW, viewH);
  voidShadeCache = c;
  return c;
}

/* ------------------------------- minimap ------------------------------- */
function drawMinimap() {
  paintMinimap(ui.minimap, 1);
}

function paintMinimap(mm, scale) {
  if (!mm || !game.run) return;
  const descent = game.run.mode === "descent";
  const rooms = descent ? game.run.rooms : ROOMS;
  const byId = descent ? game.run.roomById : ROOM_BY_ID;
  const g = mm.getContext("2d");
  const W = mm.width / scale, H = mm.height / scale;
  const compact = touchOn;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, W, H);
  g.fillStyle = compact ? "rgba(9,7,14,0.66)" : "#0c0a12";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = compact ? "rgba(230,180,85,0.4)" : "rgba(230,180,85,0.58)";
  g.lineWidth = 1;
  g.strokeRect(0.5, 0.5, W - 1, H - 1);
  if (!compact) {
    g.fillStyle = "rgba(240,198,110,0.92)";
    g.font = "600 6px ui-monospace, monospace";
    g.textAlign = "center";
    g.fillText(descent ? `FLOOR ${String(game.run.floor).padStart(2, "0")}` : "T H E   K E E P", W / 2, 9);
    g.strokeStyle = "rgba(230,180,85,0.26)";
    g.beginPath();
    g.moveTo(10, 12.5);
    g.lineTo(W - 10, 12.5);
    g.stroke();
  }

  const visited = descent ? (game.run.floorVisited || new Set()) : game.stats.rooms;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const room of rooms) {
    minX = Math.min(minX, room.pos[0]); maxX = Math.max(maxX, room.pos[0]);
    minY = Math.min(minY, room.pos[1]); maxY = Math.max(maxY, room.pos[1]);
  }
  const spanX = Number.isFinite(minX) ? maxX - minX : 0;
  const spanY = Number.isFinite(minY) ? maxY - minY : 0;
  const innerW = W - 30;
  const innerH = H - (compact ? 26 : 40);
  const stepX = spanX ? Math.min(compact ? 26 : 30, innerW / spanX) : 24;
  const stepY = spanY ? Math.min(compact ? 20 : 23, innerH / spanY) : 17;
  const cx0 = W / 2 - ((minX + maxX) / 2) * stepX;
  const cy0 = (compact ? H / 2 + 3 : 20 + innerH / 2) - ((minY + maxY) / 2) * stepY;
  const at = (pos) => ({ x: cx0 + pos[0] * stepX, y: cy0 + pos[1] * stepY });
  const centers = {};
  for (const room of rooms) centers[room.id] = at(room.pos);
  const nearby = new Set();
  for (const room of rooms) {
    if (!visited.has(room.id)) continue;
    for (const d of room.doors) if (!visited.has(d.to) && centers[d.to]) nearby.add(d.to);
  }

  for (const room of rooms) {
    if (!visited.has(room.id)) continue;
    const a = centers[room.id];
    for (const d of room.doors) {
      if (!visited.has(d.to) && !d.secret) continue;
      const b = centers[d.to];
      if (!b) continue;
      const both = visited.has(d.to);
      g.strokeStyle = both ? "rgba(232,202,144,0.84)" : "rgba(196,172,134,0.5)";
      g.setLineDash(d.secret && !both ? [2, 2] : []);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
  }
  g.setLineDash([]);

  const roomSize = descent
    ? (room) => ({
      w: Math.max(compact ? 10 : 9, Math.min(compact ? 18 : 16, room.w * 0.55)),
      h: Math.max(compact ? 6 : 6, Math.min(compact ? 12 : 11, room.h * 0.5)),
    })
    : (room) => ({
      w: Math.max(compact ? 12 : 9, room.w * (compact ? 0.66 : 0.55)),
      h: Math.max(compact ? 7 : 5, room.h * (compact ? 0.5 : 0.44)),
    });
  for (const id of nearby) {
    const room = byId[id];
    const c = centers[id];
    if (!room || !c) continue;
    const { w, h } = roomSize(room);
    g.strokeStyle = "rgba(220,200,168,0.62)";
    g.setLineDash([2, 2]);
    g.strokeRect(c.x - w / 2 + 0.5, c.y - h / 2 + 0.5, w - 1, h - 1);
    g.setLineDash([]);
  }

  for (const room of rooms) {
    if (!visited.has(room.id)) continue;
    const c = centers[room.id];
    const { w, h } = roomSize(room);
    const cur = room.id === game.roomId;
    const st = game.run.roomStates[room.id];
    const arena = room.kind === "arena";
    const mini = !!(game.run.floorPlan && game.run.floorPlan.mini && room.stairs && game.run.floorPlan.exitId === room.id);
    g.fillStyle = cur
      ? "rgba(240,196,110,0.72)"
      : room.secret || room.vault ? "rgba(142,106,196,1)"
        : room.kind === "elite" ? "rgba(158,74,74,1)"
          : arena ? "rgba(150,48,60,1)"
            : "rgba(122,110,140,0.98)";
    g.fillRect(Math.round(c.x - w / 2), Math.round(c.y - h / 2), Math.round(w), Math.round(h));
    g.strokeStyle = cur ? "#ffd98e"
      : arena ? (st && st.bossDead ? "rgba(172,152,132,0.9)" : "rgba(246,112,98,1)")
        : room.id === "warden_gate" ? (st && st.bossDead ? "rgba(172,152,132,0.9)" : "rgba(246,112,98,1)")
          : "rgba(226,204,166,0.95)";
    g.lineWidth = cur ? 1.5 : 1;
    g.strokeRect(Math.round(c.x - w / 2) + 0.5, Math.round(c.y - h / 2) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
    if (room.sigils.length && st && !st.sigilTaken) {
      g.fillStyle = "#f8e4a0";
      g.fillRect(Math.round(c.x) - 1, Math.round(c.y) - 1, 2, 2);
    }
    if (st && room.chests.length) {
      const unopened = room.chests.some((ch) => st.chests[`${ch.x},${ch.y}`] && !st.chests[`${ch.x},${ch.y}`].opened);
      if (unopened) {
        const mx = Math.round(c.x + w / 2 - 4), my = Math.round(c.y - h / 2 + 2);
        g.fillStyle = "rgba(10,8,14,0.95)";
        g.fillRect(mx, my, 4, 4);
        g.fillStyle = "#f8cf72";
        g.fillRect(mx + 1, my, 2, 1);
        g.fillRect(mx, my + 1, 4, 2);
      }
    }
    if (arena) {
      g.fillStyle = st && st.bossDead ? "rgba(120,180,140,0.85)" : "#c8463c";
      g.fillRect(Math.round(c.x) - 1, Math.round(c.y + h / 2 - 2), 3, 2);
    } else if (mini) {
      g.fillStyle = "#e6b455";
      g.fillRect(Math.round(c.x) - 1, Math.round(c.y + h / 2 - 2), 3, 2);
    }
    if (room.stairs && st && st.cleared) {
      const mx = Math.round(c.x + w / 2 - 5), my = Math.round(c.y + h / 2 - 4);
      g.fillStyle = "#ffe9a8";
      g.fillRect(mx, my, 5, 1);
      g.fillRect(mx + 1, my + 1, 3, 1);
      g.fillRect(mx + 2, my + 2, 1, 1);
    }
    if (room.id === "warden_gate" && st) {
      g.fillStyle = st.bossDead ? "rgba(120,180,140,0.85)" : "#c8463c";
      g.fillRect(Math.round(c.x) - 1, Math.round(c.y + h / 2 - 2), 3, 2);
    }
  }

  const cur = centers[game.roomId];
  if (cur && game.player) {
    const room = game.room;
    const { w, h } = roomSize(room);
    const px = cur.x + ((game.player.x / (room.w * TILE)) - 0.5) * w;
    const py = cur.y + ((game.player.y / (room.h * TILE)) - 0.5) * h;
    g.fillStyle = "rgba(8,6,12,0.8)";
    g.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 4);
    g.fillStyle = "#fff6d0";
    g.fillRect(Math.round(px) - 1, Math.round(py) - 1, 2, 2);
  }
}

let hudPct = -1;
let hudReady = null;
let hudMapAt = 0;
let hudMapSig = "";
function updateHud() {
  if (!game.player) return;
  const p = game.player;
  const pct = Math.round((1 - clamp(p.dashCd / maxDashCd(), 0, 1)) * 100);
  if (pct !== hudPct) {
    hudPct = pct;
    ui.dashfill.style.width = pct + "%";
  }
  const ready = p.dashCd <= 0.001;
  if (ready !== hudReady) {
    hudReady = ready;
    ui.dashrow.classList.toggle("ready", ready);
  }
  updateSkillHud();
  updateFloorHud();
  const now = performance.now();
  if (now - hudMapAt >= 110) {
    hudMapAt = now;
    /* Only repaint the minimap when its picture can actually change; an idle
       knight used to redraw this small canvas nine times a second. */
    const run = game.run;
    const st = game.roomState;
    let opened = 0;
    if (st && game.room && game.room.chests) {
      for (const c of game.room.chests) {
        const cell = st.chests[`${c.x},${c.y}`];
        if (cell && cell.opened) opened++;
      }
    }
    const sig = `${game.roomId}|${run ? run.mode : ""}|${run ? run.floor : 0}|` +
      `${run ? run.floorVisited.size : 0}|${st && st.cleared ? 1 : 0}|${st && st.puzzleSolved ? 1 : 0}|` +
      `${st && st.bossDead ? 1 : 0}|${opened}|${Math.round(p.x / 3)}|${Math.round(p.y / 3)}`;
    if (sig !== hudMapSig) {
      hudMapSig = sig;
      drawMinimap();
    }
  }
}

/* ------------------------------- render ------------------------------- */
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  if (game.mode === "title" || !game.room) {
    renderTitle();
    return;
  }
  ctx.fillStyle = "#05040a";
  ctx.fillRect(0, 0, viewW, viewH);
  const shake = game.cam.shake;
  const ox = Math.round(-game.cam.x + (shake > 0 ? rand(-shake, shake) * 0.8 : 0));
  const oy = Math.round(-game.cam.y + (shake > 0 ? rand(-shake, shake) * 0.8 : 0));
  if (portraitView) drawVoidBackdrop(ox, oy);
  ctx.save();
  ctx.translate(ox, oy);
  const bg = game.bgCache.get(game.roomId);
  if (bg) ctx.drawImage(bg, 0, 0);
  drawDoorOverlays();
  drawHazards();
  drawBlasts();
  drawBanners();
  for (const torch of game.room.torches) drawTorchSprite(torch.x, torch.y);
  drawTelegraphs();
  drawShocks();
  drawGhosts();
  drawWorldItems();
  drawSlashes();
  drawBolts();
  drawProjectiles();
  drawParticlesWorld();
  drawTextsWorld();
  ctx.restore();

  drawMotes(game.room, ox, oy);
  const lights = collectLights();
  renderLights(lights, ox, oy, game.room.ambient);

  if (game.bossIntro > 0) {
    const a = clamp(Math.min((1.9 - game.bossIntro) / 0.35, game.bossIntro / 0.4), 0, 1);
    ctx.fillStyle = `rgba(3,2,5,${0.9 * a})`;
    const h = Math.round(20 * a);
    ctx.fillRect(0, 0, viewW, h);
    ctx.fillRect(0, viewH - h, viewW, h);
  }

  if (game.flash > 0) {
    ctx.fillStyle = `rgba(150,22,30,${clamp(game.flash, 0, 1) * 0.4})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }
  if (game.white > 0) {
    ctx.fillStyle = `rgba(255,242,216,${clamp(game.white, 0, 1) * 0.62})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }
  if (game.fade > 0) {
    ctx.fillStyle = `rgba(4,3,7,${clamp(game.fade, 0, 1)})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }
}

function renderTitle() {
  ctx.fillStyle = "#05040a";
  ctx.fillRect(0, 0, viewW, viewH);
  const room = roomById("gatehouse");
  if (!game.titleBg && images.tiles) game.titleBg = buildBackground(room);
  if (game.titleBg) {
    const t = game.titleTime;
    const camX = cameraAxis(room.w * TILE / 2 + Math.sin(t * 0.085) * 34, room.w * TILE, viewW);
    const camY = cameraAxis(room.h * TILE / 2 + 26 + Math.cos(t * 0.062) * 14, room.h * TILE, viewH);
    const ox = -Math.round(camX), oy = -Math.round(camY);
    if (portraitView) drawVoidBackdrop(ox, oy);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.drawImage(game.titleBg, 0, 0);
    for (const p of room.props) if (p.t === "banner") drawTileTo(ctx, 23, p.x * TILE, 0);
    for (const torch of room.torches) drawTorchSprite(torch.x, torch.y);
    for (const p of room.props) if (p.t === "brazier") drawPropTile(p);
    const kx = Math.round(viewW * 0.765) - ox, ky = Math.round(viewH * 0.79) - oy;
    drawShadow(kx, ky, 12, 4);
    drawSheet("knight", 8, Math.floor(t * 6) % 8, kx, ky, 1, 1);
    ctx.restore();
    const lights = [
      { x: kx, y: ky - 20, r: 118, color: "warm", seed: 1, glow: 0.06 },
      { x: room.torches[0].x * TILE + 16, y: room.torches[0].y * TILE + 16, r: 68, color: "warm", seed: 2, flick: true, glow: 0.12 },
      { x: room.torches[1].x * TILE + 16, y: room.torches[1].y * TILE + 16, r: 68, color: "warm", seed: 5, flick: true, glow: 0.12 },
    ];
    for (const p of room.props) if (p.t === "brazier") lights.push({ x: p.x * TILE + 16, y: p.y * TILE + 14, r: 50, color: "warm", seed: p.x * 3, flick: true, glow: 0.09 });
    drawMotes(room, ox, oy);
    renderLights(lights, ox, oy, room.ambient, false);
  }
  ctx.drawImage(titleShade(), 0, 0);
}

/* ------------------------------- assets ------------------------------- */
function makeTint(img) {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = "#fff4e2";
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => { console.warn("Missing asset", src); resolve(null); };
    img.src = src;
  });
}

async function loadAll() {
  const keys = Object.keys(ASSET_FILES);
  const loaded = await Promise.all(keys.map(async (k) => [k, await loadImage(ASSET_FILES[k])]));
  for (const [k, img] of loaded) {
    if (img) images[k] = img;
  }
  for (const k of ["knight", "skeleton", "wretch", "warden"]) {
    if (images[k]) tints[k] = makeTint(images[k]);
  }
  game.titleBg = buildBackground(roomById("gatehouse"));
  game.mode = "title";
  ui.loading.classList.add("hide");
  titleEl.classList.remove("hide");
  hudEl.classList.add("hud-hidden");
  renderMeta();
}

/* ---------------------------- touch controls ---------------------------- */
const touchEls = {
  zone: document.getElementById("stickZone"),
  stick: document.getElementById("stick"),
  knob: document.getElementById("stickKnob"),
  strike: document.getElementById("touchStrike"),
  dash: document.getElementById("touchDash"),
  use: document.getElementById("touchUse"),
  pause: document.getElementById("touchPause"),
  ledger: document.getElementById("touchLedger"),
};
const stickState = { id: null, baseX: 0, baseY: 0, max: 40, knobX: 0, knobY: 0, knobDirty: false };
let strikeHold = 0;

function moveStickBase(cx, cy) {
  if (!touchEls.stick) return;
  const size = touchEls.stick.offsetWidth || 150;
  const half = size / 2;
  const pad = 6;
  stickState.baseX = Math.max(half + pad, Math.min(window.innerWidth - half - pad, cx));
  stickState.baseY = Math.max(half + pad, Math.min(window.innerHeight - half - pad, cy));
  stickState.max = size * 0.33;
  touchEls.stick.style.left = `${stickState.baseX.toFixed(1)}px`;
  touchEls.stick.style.top = `${stickState.baseY.toFixed(1)}px`;
}

function applyStickKnob() {
  if (!stickState.knobDirty) return;
  stickState.knobDirty = false;
  if (touchEls.knob) {
    touchEls.knob.style.transform =
      `translate(${stickState.knobX.toFixed(1)}px, ${stickState.knobY.toFixed(1)}px)`;
  }
}

function showStick(cx, cy) {
  if (!touchEls.stick) return;
  moveStickBase(cx, cy);
  touchEls.stick.classList.add("on");
}

function hideStick() {
  if (touchEls.stick) touchEls.stick.classList.remove("on");
  stickState.knobDirty = false;
  stickState.knobX = 0;
  stickState.knobY = 0;
  if (touchEls.knob) touchEls.knob.style.transform = "translate(0px, 0px)";
}

function updateStick(clientX, clientY) {
  const dx = clientX - stickState.baseX;
  const dy = clientY - stickState.baseY;
  const dist = Math.hypot(dx, dy);
  const max = stickState.max || 1;
  const dead = max * 0.15;
  const dirX = dist > 0.001 ? dx / dist : 0;
  const dirY = dist > 0.001 ? dy / dist : 0;
  const mag = dist <= dead ? 0 : Math.min(1, (dist - dead) / (max - dead));
  const strength = Math.pow(mag, 0.7);
  touchMove.x = dirX * strength;
  touchMove.y = dirY * strength;
  touchMove.active = mag > 0.02;
  const travel = Math.min(dist, max);
  stickState.knobX = dirX * travel;
  stickState.knobY = dirY * travel;
  stickState.knobDirty = true;
}

function startStick(e) {
  if (game.mode !== "play" || stickState.id !== null) return;
  if (e.target && e.target.closest && e.target.closest("button")) return;
  e.preventDefault();
  stickState.id = e.pointerId;
  try { touchEls.zone.setPointerCapture(e.pointerId); } catch { /* ignored */ }
  showStick(e.clientX, e.clientY);
  updateStick(e.clientX, e.clientY);
}

function endStick(e) {
  if (stickState.id === null) return;
  if (e && e.pointerId !== stickState.id) return;
  stickState.id = null;
  touchMove.x = 0; touchMove.y = 0; touchMove.active = false;
  hideStick();
}

function startStrikeHold() {
  input.attack = true;
  stopStrikeHold();
  strikeHold = setInterval(() => {
    if (game.mode === "play") input.attack = true;
  }, 125);
}

function stopStrikeHold() {
  if (strikeHold) { clearInterval(strikeHold); strikeHold = 0; }
}

function flashButton(el) {
  if (!el) return;
  el.classList.add("pressed");
  setTimeout(() => el.classList.remove("pressed"), 130);
}

function bindHold(el, onDown, onUp) {
  if (!el) return;
  el.addEventListener("pointerdown", (e) => {
    if (game.mode !== "play") return;
    e.preventDefault();
    e.stopPropagation();
    try { el.setPointerCapture(e.pointerId); } catch { /* ignored */ }
    el.classList.add("pressed");
    onDown();
  });
  const end = () => {
    if (!el.classList.contains("pressed")) return;
    el.classList.remove("pressed");
    if (onUp) onUp();
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("lostpointercapture", end);
}

function resetTouchInput() {
  if (!touchOn) return;
  stopStrikeHold();
  touchMove.x = 0; touchMove.y = 0; touchMove.active = false;
  stickState.id = null;
  if (touchEls.strike) touchEls.strike.classList.remove("pressed");
  hideStick();
}

function setupTouch() {
  if (!touchOn || !touchEls.zone) return;
  touchEls.zone.addEventListener("pointerdown", startStick);
  touchEls.zone.addEventListener("pointermove", (e) => {
    if (e.pointerId === stickState.id) updateStick(e.clientX, e.clientY);
  });
  touchEls.zone.addEventListener("pointerup", endStick);
  touchEls.zone.addEventListener("pointercancel", endStick);
  touchEls.zone.addEventListener("lostpointercapture", endStick);

  bindHold(touchEls.strike, startStrikeHold, stopStrikeHold);
  if (touchEls.dash) touchEls.dash.addEventListener("pointerdown", (e) => {
    if (game.mode !== "play") return;
    e.preventDefault();
    e.stopPropagation();
    input.dash = true;
    flashButton(touchEls.dash);
  });
  if (ui.touchSkills) {
    ui.touchSkills.addEventListener("pointerdown", (e) => {
      if (game.mode !== "play") return;
      const btn = e.target.closest("[data-slot]");
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      input.skill = Number(btn.dataset.slot);
      flashButton(btn);
    });
  }
  if (touchEls.use) touchEls.use.addEventListener("pointerdown", (e) => {
    if (game.mode !== "play") return;
    e.preventDefault();
    e.stopPropagation();
    input.interact = true;
    flashButton(touchEls.use);
  });
  if (touchEls.pause) touchEls.pause.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (game.mode === "play") pauseGame();
  });
  if (touchEls.ledger) touchEls.ledger.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (game.mode === "play") openLedger();
  });
}

function mobileBack() {
  if (game.mode === "ledger") { closeLedger(); return true; }
  if (game.mode === "paused") { resumeGame(); return true; }
  if (game.mode === "play") { pauseGame(); return true; }
  return false;
}

function mobilePause() {
  if (game.mode === "play") pauseGame();
  if (game.audio && game.audio.suspend) game.audio.suspend();
}

/* -------------------------------- boot -------------------------------- */
function fitStage() {
  if (portraitView) {
    stage.style.transform = "none";
    stage.style.transformOrigin = "center center";
    return;
  }
  const s = Math.min(window.innerWidth / 960, window.innerHeight / 540);
  stage.style.transformOrigin = "center center";
  stage.style.transform = `scale(${s})`;
}
window.addEventListener("resize", () => {
  applyViewport();
  fitStage();
  resetTouchInput();
  if (game.mode === "play" && game.room && game.player) {
    const c = desiredCamera();
    game.cam.x = c.x;
    game.cam.y = c.y;
  }
});
fitStage();
setupTouch();

titleEl.addEventListener("click", (e) => {
  if (game.mode !== "title") return;
  if (e.target.closest && (e.target.closest("#vowmeta") || e.target.closest("#startKeep"))) return;
  startRun("descent");
});
if (ui.startKeep) ui.startKeep.addEventListener("click", (e) => {
  e.stopPropagation();
  if (game.mode === "title") startRun("keep");
});
if (ui.vowranks) ui.vowranks.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-rank]");
  if (!btn) return;
  e.stopPropagation();
  buyMetaRank(btn.dataset.rank);
});
if (ui.vowmeta) ui.vowmeta.addEventListener("click", (e) => {
  e.stopPropagation();
  if (game.mode !== "title") return;
  const tab = e.target.closest("[data-vowtab]");
  if (tab) { setMetaTab(tab.dataset.vowtab); return; }
  const slot = e.target.closest("[data-oathslot]");
  if (slot) { selectOathSlot(Number(slot.dataset.oathslot)); return; }
  const card = e.target.closest("[data-skillbind]");
  if (card) chooseOathSkill(card.dataset.skillbind);
});
endEl.addEventListener("click", () => {
  if (game.mode === "dead" || game.mode === "won") startRun(game.lastMode);
});
const resumeBtn = document.getElementById("resume");
if (resumeBtn) resumeBtn.addEventListener("click", (e) => { e.stopPropagation(); resumeGame(); });
const pauseLedgerBtn = document.getElementById("pauseLedger");
if (pauseLedgerBtn) pauseLedgerBtn.addEventListener("click", (e) => { e.stopPropagation(); openLedger(); });

/* Paint on every display refresh. Halving the cadence on 120 Hz panels saved
   GPU time but made motion visibly less fluid than the screen allows, and the
   scene is small enough to fill a phone panel every vsync. */
let lastFrame = performance.now();
let lastRenderMode = null;
function frame(now) {
  const rawDt = Math.max(0, (now - lastFrame) / 1000);
  const dt = Math.min(0.05, rawDt);
  lastFrame = now;
  applyStickKnob();
  update(dt);
  const mode = game.mode;
  const frozen = mode === "paused" || mode === "ledger" || mode === "dead" || mode === "won";
  if (forceRender || mode !== lastRenderMode || !frozen) {
    render();
    forceRender = false;
    lastRenderMode = mode;
  }
  if (touchOn && document.body.dataset.mode !== game.mode) {
    document.body.dataset.mode = game.mode;
    if (game.mode !== "play") resetTouchInput();
  }
  requestAnimationFrame(frame);
}

loadAll().then(() => requestAnimationFrame(frame));

window.__ASHEN = {
  game, startRun, enterRoom, showEnd, update, render, images, tints,
  ROOMS, RELICS, SIGILS, hitEnemy, hurtPlayer, healPlayer, damageSecret,
  Loot, refreshGearStats, refreshGearStrip, addGearToStash, equipGear, meltGear, gainSouls,
  maxDashCd, GEAR_STASH_CAP,
  SKILLS, SKILL_BY_ID, STATUS_DEFS, SKILL_KEYS,
  initSkillsForRun, renderSkillHud, updateSkillHud, tryCastSkill, updateSkillTimers,
  updateEnemyStatuses, applyStatus, advanceStatuses, statusSlow, skillCooldown, skillDamage,
  collectLights, renderLights, openChest, takeSigil, bossDefeated, findInteractable,
  openLedger, closeLedger, setLedgerTab, renderLedger, ledgerState,
  touchOn, touchMove, touchEls, resetTouchInput, hideStick, mobileBack, mobilePause,
  metaCache, buyMetaRank, bankDescentRun, renderMeta, updateFloorHud, updateBossBar,
  EXPEDITION_FLOORS, BIOMES, HAZARD_DEFS, hazardPhase,
  getView: () => ({ w: viewW, h: viewH, portrait: portraitView }),
};

