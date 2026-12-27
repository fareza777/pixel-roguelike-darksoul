import { mkdir } from "node:fs/promises";
import { launch } from "./cdp.mjs";

const OUT = "art/review";
await mkdir(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ width: 390, height: 844, port: 9447 });

const failures = [];
const check = (ok, msg, extra = "") => {
  if (!ok) failures.push(`${msg}${extra ? " — " + extra : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} ${msg}${extra ? " — " + extra : ""}`);
};

const layout = () => `(() => {
  const q = (s) => document.querySelector(s);
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; };
  const cs = (el) => el ? getComputedStyle(el) : null;
  const A = window.__ASHEN;
  return {
    inner: [innerWidth, innerHeight],
    view: A ? A.getView() : null,
    touch: document.body.classList.contains("touch"),
    portraitClass: document.body.classList.contains("portrait"),
    mode: document.body.dataset.mode,
    stage: r(q("#stage")),
    canvas: { rect: r(q("#game")), w: q("#game")?.width, h: q("#game")?.height },
    hud: r(q("#hud")),
    hearts: r(q("#hearts")),
    tools: r(q(".touch-tools")),
    minimap: { ...r(q("#minimap")), display: cs(q("#minimap"))?.display },
    strike: r(q("#touchStrike")),
    dash: r(q("#touchDash")),
    use: r(q("#touchUse")),
    pause: r(q("#touchPause")),
    ledger: r(q("#touchLedger")),
    stick: { ...r(q("#stick")), on: q("#stick").classList.contains("on") },
    stickOpacity: cs(q("#stick"))?.opacity,
    start: r(q("#start")),
    resume: r(q("#resume")),
    deck: !!q(".touch-deck"),
    overflow: document.documentElement.scrollWidth - innerWidth,
  };
})()`;

const center = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const overlaps = (a, b) => a && b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

async function setViewport(width, height, dpr = 2) {
  await b.send("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: dpr, mobile: true,
    screenOrientation: { type: "portraitPrimary", angle: 0 },
  });
  await sleep(450);
}

try {
  await setViewport(390, 844);
  await b.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await b.send("Page.navigate", { url: `${process.env.ASHEN_BASE || "http://127.0.0.1:8123"}/?touch=1` });
  await b.waitFor(() => window.__ASHEN && window.__ASHEN.game.mode === "title" && !!window.__ASHEN.images.knight, 20000);
  await sleep(800);

  const title = await b.eval(layout());
  console.log("title layout", JSON.stringify(title));
  await b.screenshot(`${OUT}/touch-title.png`, true);

  check(title.stage.x === 0 && title.stage.y === 0, "title stage pinned to viewport", JSON.stringify(title.stage));
  check(Math.abs(title.stage.w - title.inner[0]) < 1.5 && Math.abs(title.stage.h - title.inner[1]) < 1.5,
    "title stage fills one screen", `${title.stage.w}x${title.stage.h} in ${title.inner.join("x")}`);
  check(!title.deck, "old touch deck removed");
  check(title.overflow <= 0, "no horizontal overflow", String(title.overflow));
  check(title.view && title.view.portrait, "portrait view active", JSON.stringify(title.view));

  await b.tap(center(title.start).x, center(title.start).y);
  await b.waitFor(() => window.__ASHEN.game.mode === "play", 5000);
  await sleep(550);

  const play = await b.eval(layout());
  console.log("play layout", JSON.stringify(play));
  await b.screenshot(`${OUT}/touch-play.png`, true);

  check(Math.abs(play.canvas.rect.w - play.inner[0]) < 1.5 && Math.abs(play.canvas.rect.h - play.inner[1]) < 1.5,
    "game canvas fills the screen", JSON.stringify(play.canvas.rect));
  check(play.canvas.h / play.canvas.w > 1.8, "native portrait render target", `${play.canvas.w}x${play.canvas.h}`);
  check(play.minimap.w <= 90 && play.minimap.h <= 76 && play.minimap.display !== "none",
    "small HUD minimap visible", JSON.stringify(play.minimap));
  check(play.minimap.x + play.minimap.w <= play.inner[0] + 1 && play.minimap.y >= 0,
    "minimap tucked into the top-right corner", JSON.stringify(play.minimap));
  check(!overlaps(play.tools, play.minimap), "tools clear of minimap");
  check(!overlaps(play.hearts, play.tools), "hearts clear of tools");
  check(play.strike.x + play.strike.w <= play.inner[0] + 1 && play.strike.y + play.strike.h <= play.inner[1] + 1,
    "strike inside safe viewport", JSON.stringify(play.strike));
  check(!overlaps(play.strike, play.dash) && !overlaps(play.strike, play.use) && !overlaps(play.dash, play.use),
    "action buttons do not overlap");
  check(play.strike.w >= 74, "strike button is thumb-sized", `${play.strike.w}x${play.strike.h}`);
  check(!play.stick.on && Number(play.stickOpacity) === 0, "joystick hidden before touch", `opacity ${play.stickOpacity}`);
  check(play.overflow <= 0, "no horizontal overflow in play", String(play.overflow));

  const p0 = await b.eval(() => {
    const p = window.__ASHEN.game.player;
    return { x: p.x, y: p.y, state: p.state };
  });
  const touchAt = { x: 92, y: 590 };
  await b.touch("touchStart", [{ x: touchAt.x, y: touchAt.y }]);
  await sleep(60);
  const stickShown = await b.eval(() => {
    const A = window.__ASHEN, el = document.getElementById("stick");
    const r = el.getBoundingClientRect();
    return { on: el.classList.contains("on"), cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width, h: r.height };
  });
  console.log("stick shown", JSON.stringify(stickShown));
  check(stickShown.on, "joystick appears on screen touch");
  const near = Math.hypot(stickShown.cx - touchAt.x, stickShown.cy - touchAt.y);
  check(near < 12, "joystick base appears under the finger", `offset ${near.toFixed(1)}px`);
  check(stickShown.w >= 120, "joystick is large and flexible", `${stickShown.w}px`);

  for (let i = 1; i <= 7; i++) {
    await b.touch("touchMove", [{ x: touchAt.x + i * 9, y: touchAt.y - i * 7 }]);
    await sleep(35);
  }
  await sleep(420);
  const moving = await b.eval(() => {
    const A = window.__ASHEN, p = A.game.player;
    return {
      x: +p.x.toFixed(1), y: +p.y.toFixed(1), state: p.state,
      touch: { x: +A.touchMove.x.toFixed(3), y: +A.touchMove.y.toFixed(3), active: A.touchMove.active },
      knob: document.getElementById("stickKnob").style.transform,
      on: document.getElementById("stick").classList.contains("on"),
    };
  });
  console.log("moving", JSON.stringify(moving), "delta", JSON.stringify({ x: +(moving.x - p0.x).toFixed(1), y: +(moving.y - p0.y).toFixed(1) }));
  check(moving.touch.active, "analog direction registered", JSON.stringify(moving.touch));
  check((moving.x - p0.x) > 18 && (moving.y - p0.y) < -12, "knight moves with the floating stick",
    `delta ${(moving.x - p0.x).toFixed(1)}, ${(moving.y - p0.y).toFixed(1)}`);
  check(moving.on, "joystick stays visible while dragged");
  await b.screenshot(`${OUT}/touch-stick.png`, true);

  await b.touch("touchEnd", []);
  await sleep(260);
  const released = await b.eval(() => {
    const A = window.__ASHEN, el = document.getElementById("stick");
    return {
      touch: { x: A.touchMove.x, y: A.touchMove.y, active: A.touchMove.active },
      on: el.classList.contains("on"), opacity: getComputedStyle(el).opacity,
      knob: document.getElementById("stickKnob").style.transform,
    };
  });
  console.log("released", JSON.stringify(released));
  check(!released.on && Number(released.opacity) === 0, "joystick hides on release");
  check(!released.touch.active && released.touch.x === 0 && released.touch.y === 0, "movement resets on release");

  const strikePt = center(play.strike);
  await b.tap(strikePt.x, strikePt.y);
  await sleep(140);
  const attacking = await b.eval(() => {
    const p = window.__ASHEN.game.player;
    return { state: p.state, anim: p.animName, step: p.atkStep };
  });
  console.log("strike", JSON.stringify(attacking));
  check(attacking.state === "attack" || attacking.anim === "attack", "strike button attacks", JSON.stringify(attacking));
  await b.screenshot(`${OUT}/touch-strike.png`, true);
  await sleep(700);

  const dashPt = center(play.dash);
  await b.tap(dashPt.x, dashPt.y);
  await sleep(90);
  const dashing = await b.eval(() => {
    const p = window.__ASHEN.game.player;
    return { state: p.state, cd: +p.dashCd.toFixed(2) };
  });
  console.log("dash", JSON.stringify(dashing));
  check(dashing.state === "dash" || dashing.cd > 0.4, "dash button dashes", JSON.stringify(dashing));
  await sleep(850);

  const secondTouch = { x: 300, y: 360 };
  await b.touch("touchStart", [{ x: secondTouch.x, y: secondTouch.y }]);
  await sleep(80);
  const secondStick = await b.eval(() => {
    const el = document.getElementById("stick");
    const r = el.getBoundingClientRect();
    return { on: el.classList.contains("on"), cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
  });
  check(secondStick.on && Math.hypot(secondStick.cx - secondTouch.x, secondStick.cy - secondTouch.y) < 12,
    "joystick follows a new touch anywhere on the surface", JSON.stringify(secondStick));
  await b.touch("touchEnd", []);
  await sleep(220);

  const pausePt = center(play.pause);
  await b.tap(pausePt.x, pausePt.y);
  await b.waitFor(() => window.__ASHEN.game.mode === "paused", 3000);
  await sleep(350);
  const pauseLayout = await b.eval(layout());
  console.log("paused layout", JSON.stringify(pauseLayout));
  await b.screenshot(`${OUT}/touch-pause.png`, true);
  check(pauseLayout.mode === "paused", "pause tool opens pause");
  check(!overlaps(pauseLayout.resume, pauseLayout.tools), "pause overlay above tools");

  await b.tap(center(pauseLayout.resume).x, center(pauseLayout.resume).y);
  await b.waitFor(() => window.__ASHEN.game.mode === "play", 3000);
  await sleep(300);

  const ledgerPt = center(play.ledger);
  await b.tap(ledgerPt.x, ledgerPt.y);
  await b.waitFor(() => window.__ASHEN.game.mode === "ledger", 3000);
  await sleep(500);
  const ledgerLayout = await b.eval(`(() => {
    const panel = document.querySelector(".ledger-panel").getBoundingClientRect();
    const body = document.querySelector(".ledger-body");
    const detail = document.getElementById("ledgerDetail").getBoundingClientRect();
    const close = document.querySelector(".ledger-close").getBoundingClientRect();
    return {
      panel: { x: panel.x, y: panel.y, w: panel.width, h: panel.height },
      body: { h: body.clientHeight, scrollH: body.scrollHeight },
      detail: { x: detail.x, y: detail.y, w: detail.width, h: detail.height },
      close: { x: close.x, y: close.y, w: close.width, h: close.height },
      overflow: document.documentElement.scrollWidth - innerWidth,
      mode: window.__ASHEN.game.mode,
    };
  })()`);
  console.log("ledger layout", JSON.stringify(ledgerLayout));
  await b.screenshot(`${OUT}/touch-ledger.png`, true);
  check(ledgerLayout.mode === "ledger", "ledger tool opens the ledger");
  check(ledgerLayout.panel.w === 390 && ledgerLayout.panel.h === 844, "ledger fills the phone screen", JSON.stringify(ledgerLayout.panel));
  check(ledgerLayout.overflow <= 0, "ledger has no horizontal overflow", String(ledgerLayout.overflow));

  await b.tap(center(ledgerLayout.close).x, center(ledgerLayout.close).y);
  await b.waitFor(() => window.__ASHEN.game.mode === "play", 3000);
  await sleep(250);
  console.log("closed ledger; mode", await b.eval(() => window.__ASHEN.game.mode));

  const back = await b.eval(() => {
    const A = window.__ASHEN;
    A.mobileBack();
    return A.game.mode;
  });
  check(back === "paused", "mobile back pauses");
  await b.eval(() => window.__ASHEN.mobileBack());
  console.log("mode after second back", await b.eval(() => window.__ASHEN.game.mode));

  for (const [w, h] of [[360, 800], [412, 915], [320, 700]]) {
    await setViewport(w, h);
    await sleep(450);
    const l = await b.eval(layout());
    const fit = l.stage.x === 0 && l.stage.y === 0 && Math.abs(l.stage.w - w) < 1.5 && Math.abs(l.stage.h - h) < 1.5;
    const screenRatio = +(l.canvas.h / l.canvas.w).toFixed(3);
    const phoneRatio = +(h / w).toFixed(3);
    console.log(`layout ${w}x${h}`, JSON.stringify({ view: l.view, canvas: l.canvas, stage: l.stage, overflow: l.overflow }));
    check(fit, `${w}x${h}: game fills the screen`);
    check(Math.abs(screenRatio - phoneRatio) < 0.02, `${w}x${h}: native aspect matches screen`, `${screenRatio} vs ${phoneRatio}`);
    check(l.overflow <= 0, `${w}x${h}: no horizontal overflow`, String(l.overflow));
    const inside = (r) => r && r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= w + 0.5 && r.y + r.h <= h + 0.5;
    check(inside(l.strike) && inside(l.dash) && inside(l.use), `${w}x${h}: actions inside viewport`);
    check(!overlaps(l.tools, l.minimap) && !overlaps(l.hearts, l.tools), `${w}x${h}: top HUD items don't collide`);
  }

  for (const [w, h, dpr] of [[393, 852, 2.75], [360, 800, 3], [412, 915, 2.625]]) {
    await setViewport(w, h, dpr);
    await sleep(450);
    const l = await b.eval(layout());
    const g = await b.eval(`(() => {
      const r = document.getElementById("game").getBoundingClientRect();
      const v = window.__ASHEN.getView();
      const k = Math.round(r.width * devicePixelRatio / v.w);
      return {
        rect: { w: r.width, h: r.height },
        view: v, dpr: devicePixelRatio, k,
        physErr: Math.abs(r.width * devicePixelRatio - v.w * k),
      };
    })()`);
    console.log(`fractional ${w}x${h}@${dpr}`, JSON.stringify(g));
    check(Math.abs(l.canvas.rect.w - w) < 1.5 && Math.abs(l.canvas.rect.h - h) < 1.5,
      `${w}x${h}@${dpr}: canvas fills the viewport`, JSON.stringify(l.canvas.rect));
    check(g.physErr < 1.01 && g.k >= 1, `${w}x${h}@${dpr}: integer physical pixel scale`, JSON.stringify(g));
    check(l.view.w >= 160 && l.view.w <= 280, `${w}x${h}@${dpr}: portable render width`, JSON.stringify(l.view));
    check(l.overflow <= 0, `${w}x${h}@${dpr}: no horizontal overflow`, String(l.overflow));
  }

  console.log("errors:", b.errors.length ? b.errors : "none");
  if (b.errors.length) failures.push(`console errors: ${b.errors.join(" | ")}`);
  if (failures.length) {
    console.log(`\n${failures.length} FAILURE(S):`);
    for (const f of failures) console.log(" - " + f);
    process.exitCode = 1;
  } else {
    console.log("\nAll touch checks passed.");
  }
} finally {
  await b.close();
}
