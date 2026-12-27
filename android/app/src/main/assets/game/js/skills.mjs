// Ashen Vow — oaths (active skills) and the status effects they leave behind.
// Everything here is data and pure state math so the rules can be gated
// without booting the canvas.

export const SKILL_SLOTS = 3;
export const SKILL_KEYS = ["1", "2", "3"];
export const BOSS_STATUS_SCALE = 0.6;

/* ------------------------------ statuses ------------------------------ */
export const STATUS_DEFS = {
  burn: {
    id: "burn", name: "Burning", short: "BURN", color: "#f59b3d", ink: "#ffd88a",
    dur: 3.0, maxStacks: 3, tick: 0.5, dmg: 1,
    desc: "Ash eats at the flesh. Each stack deepens the burn.",
  },
  chill: {
    id: "chill", name: "Chilled", short: "CHILL", color: "#9fc2ea", ink: "#e6f3ff",
    dur: 2.4, maxStacks: 1, slow: 0.58,
    desc: "Frost seizes the limbs and slows every step.",
  },
  bleed: {
    id: "bleed", name: "Bleeding", short: "BLEED", color: "#d96a6c", ink: "#ffd0cb",
    dur: 3.2, maxStacks: 1, tick: 0.65, dmg: 1,
    desc: "Old wounds reopen and refuse to close.",
  },
  shock: {
    id: "shock", name: "Shocked", short: "SHOCK", color: "#ffe9a8", ink: "#fffdf4",
    dur: 3.0, maxStacks: 1, zap: 0.9, chainDmg: 2, chainRadius: 78,
    desc: "The current leaps to the nearest keeper every heartbeat.",
  },
};

/* ------------------------------- skills ------------------------------- */
export const SKILLS = [
  {
    id: "sunder", name: "Sunder", short: "SUNDER", icon: 12, starter: true, cost: 0,
    color: "#f8e4a0", cd: 7, cast: 0.24, range: 88, arc: 2.45, base: 26, status: "bleed",
    blurb: "A wide cleave that opens old wounds.",
    desc: "Cleave every foe in a broad arc for heavy damage and leave them bleeding.",
  },
  {
    id: "ember_step", name: "Ember Step", short: "EMBER", icon: 10, starter: true, cost: 0,
    color: "#f59b3d", cd: 9, cast: 0.2, distance: 68, radius: 30, base: 16, status: "burn",
    blurb: "Step through the dark on a trail of cinders.",
    desc: "Lunge a short way, scorching everything along the path and setting it alight.",
  },
  {
    id: "aegis", name: "Aegis", short: "AEGIS", icon: 11, starter: true, cost: 0,
    color: "#cfd6df", cd: 14, cast: 0.22, ward: 3.2, radius: 58, stagger: 40,
    blurb: "The vow hardens into a ward.",
    desc: "Raise a 3.2 second ward that turns aside harm and staggers the nearby dark.",
  },
  {
    id: "frost_nova", name: "Frost Nova", short: "FROST", icon: 7, starter: false, cost: 120,
    color: "#9fc2ea", cd: 11, cast: 0.26, radius: 98, base: 18, status: "chill",
    blurb: "Winter answers the knight's call.",
    desc: "Erupt in a ring of rime. Foes nearby are wounded and chilled; hostile orbs shatter.",
  },
  {
    id: "chain_spark", name: "Chain Spark", short: "SPARK", icon: 13, starter: false, cost: 200,
    color: "#ffe9a8", cd: 12, cast: 0.24, range: 150, targets: 3, base: 16, status: "shock",
    blurb: "The keep's old current finds a path.",
    desc: "Lightning leaps between up to three nearby foes, shocking each in turn.",
  },
  {
    id: "blood_rite", name: "Blood Rite", short: "BLOOD", icon: 2, starter: false, cost: 320,
    color: "#d96a6c", cd: 15, cast: 0.3, radius: 82, base: 22, status: "bleed",
    costHearts: 2, healHearts: 1, maxHealHearts: 3,
    blurb: "A measure of blood for a measure of wrath.",
    desc: "Pay two hearts to wound and bleed every foe nearby. Each one struck drinks back a heart.",
  },
];

export const SKILL_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
export const STARTER_SKILLS = SKILLS.filter((s) => s.starter).map((s) => s.id);

export function skillById(id) {
  return SKILL_BY_ID[id] || null;
}

export function defaultUnlocked() {
  return [...STARTER_SKILLS];
}

/* Keep the saved unlock list canonical: starters always present, unknown ids
   ignored, and output ordered like SKILLS so the title Oath row never shuffles. */
export function unlockedSkills(raw) {
  const open = new Set(STARTER_SKILLS);
  for (const id of Array.isArray(raw) ? raw : []) {
    if (SKILL_BY_ID[id]) open.add(id);
  }
  return SKILLS.filter((s) => open.has(s.id)).map((s) => s.id);
}

export function normalizeOath(oath, unlocked) {
  const open = unlockedSkills(unlocked);
  const valid = new Set(open);
  const out = [];
  for (const id of Array.isArray(oath) ? oath : []) {
    if (valid.has(id) && !out.includes(id)) out.push(id);
    if (out.length >= SKILL_SLOTS) break;
  }
  for (const s of SKILLS) {
    if (out.length >= SKILL_SLOTS) break;
    if (valid.has(s.id) && !out.includes(s.id)) out.push(s.id);
  }
  for (const s of SKILLS) {
    if (out.length >= SKILL_SLOTS) break;
    if (!out.includes(s.id)) out.push(s.id);
  }
  return out.slice(0, SKILL_SLOTS);
}

export function bindOath(oath, unlocked, slot, id) {
  const open = unlockedSkills(unlocked);
  const next = normalizeOath(oath, open);
  if (!open.includes(id) || slot < 0 || slot >= SKILL_SLOTS) return next;
  const existing = next.indexOf(id);
  if (existing === slot) return next;
  if (existing >= 0) next[existing] = next[slot];
  next[slot] = id;
  return normalizeOath(next, open);
}

export function isUnlocked(id, unlocked) {
  return unlockedSkills(unlocked).includes(id);
}

/* Haste shortens recovery, but no oath may be spammed below 2.5 seconds. */
export function skillCooldown(skill, haste = 0) {
  if (!skill) return 0;
  const h = Math.max(0, Math.min(50, Number(haste) || 0));
  return Math.round(Math.max(2.5, skill.cd * (1 - h / 100)) * 100) / 100;
}

export function skillDamage(base, totals = {}, metaDmg = 1) {
  const power = Math.max(0, Number(totals.power) || 0);
  const edge = Math.max(0, Number(totals.edge) || 0);
  return Math.max(1, Math.round((base + power * 1.5) * (metaDmg || 1) * (1 + edge / 100)));
}

/* --------------------------- status machinery --------------------------- */
export function applyStatus(holder, id, opts = {}) {
  const def = STATUS_DEFS[id];
  if (!holder || !def) return null;
  const boss = !!opts.boss;
  const dur = def.dur * (boss ? BOSS_STATUS_SCALE : 1);
  const cap = boss ? Math.min(def.maxStacks, 2) : def.maxStacks;
  if (!holder.statuses) holder.statuses = {};
  let st = holder.statuses[id];
  if (!st) {
    st = holder.statuses[id] = {
      t: dur, max: dur, stacks: 0,
      tick: def.tick || 0,
      zap: def.zap || 0,
    };
  } else {
    st.t = Math.max(st.t, dur);
    st.max = Math.max(st.max, dur);
  }
  st.stacks = Math.min(cap, Math.max(1, st.stacks + Math.max(1, opts.stacks | 0)));
  return st;
}

/* Pure ticking: the renderer owns particles, audio and chain targeting. Events
   are emitted for any number of missed ticks so a stalled frame cannot erase
   damage, while a small guard stops pathological catch-up loops. */
export function advanceStatuses(holder, dt) {
  const out = [];
  if (!holder || !holder.statuses || !(dt > 0)) return out;
  for (const id of Object.keys(holder.statuses)) {
    const def = STATUS_DEFS[id];
    const st = holder.statuses[id];
    if (!def || !st) { delete holder.statuses[id]; continue; }
    st.t -= dt;
    if (def.tick) {
      st.tick -= dt;
      let guard = 0;
      while (st.tick <= 1e-9 && guard++ < 8) {
        st.tick += def.tick;
        out.push({
          type: "damage", status: id,
          dmg: Math.max(1, (def.dmg || 1) * (st.stacks || 1)),
          color: def.color,
        });
      }
    }
    if (def.zap) {
      st.zap -= dt;
      let guard = 0;
      while (st.zap <= 1e-9 && guard++ < 8) {
        st.zap += def.zap;
        out.push({
          type: "zap", status: id,
          dmg: def.chainDmg || 2,
          radius: def.chainRadius || 78,
          color: def.color,
        });
      }
    }
    if (st.t <= 1e-9) {
      delete holder.statuses[id];
      out.push({ type: "end", status: id });
    }
  }
  return out;
}

export function statusSlow(holder) {
  let slow = 1;
  if (!holder || !holder.statuses) return slow;
  for (const [id, st] of Object.entries(holder.statuses)) {
    const def = STATUS_DEFS[id];
    if (def && def.slow && st && st.t > 0) slow = Math.min(slow, def.slow);
  }
  return slow;
}

export function hasStatus(holder, id) {
  return !!(holder && holder.statuses && holder.statuses[id] && holder.statuses[id].t > 0);
}
