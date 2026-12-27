// Launcher icon generator: gold vow-diamond + longsword, pixel art at every density.
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { encodePNG, hex, scale } from "./png.mjs";

const OUT = resolve("art/icon");

function makeImg(w, h) {
  const data = Buffer.alloc(w * h * 4);
  return { w, h, data };
}

function blend(img, x, y, color, alpha = 1) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h || alpha <= 0) return;
  const [r, g, b] = typeof color === "string" ? hex(color) : color;
  const i = (y * img.w + x) * 4;
  const a = Math.min(1, alpha);
  const da = img.data[i + 3] / 255;
  const oa = a + da * (1 - a);
  if (oa <= 0) return;
  img.data[i] = Math.round((r * a + img.data[i] * da * (1 - a)) / oa);
  img.data[i + 1] = Math.round((g * a + img.data[i + 1] * da * (1 - a)) / oa);
  img.data[i + 2] = Math.round((b * a + img.data[i + 2] * da * (1 - a)) / oa);
  img.data[i + 3] = Math.round(oa * 255);
}

// design space is 64x64; each output pixel maps into it
function drawEmblem(img, map) {
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      const p = map(x, y);
      if (!p) continue;
      const { u, v } = p;
      const du = u - 32.5, dv = v - 32.5;
      const d = Math.abs(du) + Math.abs(dv);

      // --- golden vow diamond ---
      if (d >= 19.0 && d < 19.9) { blend(img, x, y, "#2a1a10"); continue; }
      if (d >= 19.9 && d < 24.1) {
        let c = "#6d451c";
        if (d < 20.8) c = "#f8e4a0";
        else if (d < 21.8) c = "#e6b455";
        else if (d < 22.9) c = "#b8843c";
        blend(img, x, y, c);
        continue;
      }

      // --- blade ---
      if (v >= 14.8 && v < 36.4) {
        const half = 0.5 + (v - 14.8) * 0.075;
        if (Math.abs(du) <= half + 0.7) {
          let c = "#8b9bb0";
          if (Math.abs(du) >= half) c = "#394255";
          else if (du < -half * 0.35) c = "#c8d5e1";
          else if (du > half * 0.55) c = "#5a687f";
          if (Math.abs(du) <= 0.5 && v > 18 && v < 33) c = "#eef5fb";
          if (v < 17.2) c = v < 16.1 ? "#f2f7fa" : "#c8d5e1";
          blend(img, x, y, c);
          continue;
        }
      }

      // --- ember gem set in the guard ---
      if (v >= 36.1 && v < 38.9 && Math.abs(du) * 1.2 < 1.9) {
        let c = "#c43a45";
        if (u < 32.4 && v < 37.2) c = "#ec6a6a";
        if (Math.abs(du) * 1.2 > 1.45) c = "#5a1520";
        blend(img, x, y, c);
        continue;
      }

      // --- crossguard with quillons ---
      if (v >= 36 && v < 39.3) {
        const abs = Math.abs(du);
        const arm = v >= 36.5 && v < 38.4 && abs <= 10.4;
        const boss = v >= 35.9 && v < 39.2 && abs <= 3.1;
        const flare = abs >= 8.4 && abs < 10.9 && v >= 36.1 && v < 38.9;
        if (arm || boss || flare) {
          let c = "#bd8730";
          if (v < 37.3) c = "#f8e4a0";
          else if (v < 38.1) c = "#e6b455";
          else c = "#7c521d";
          if (abs > 8.6) c = v < 37.5 ? "#e6b455" : "#6d451c";
          blend(img, x, y, c);
          continue;
        }
      }

      // --- grip ---
      if (v >= 38.6 && v < 44.4 && Math.abs(du) <= 2.1) {
        let c = "#3f2a1b";
        if (Math.abs(du) > 1.5) c = "#241710";
        if ((v > 39.6 && v < 40.5) || (v > 41.9 && v < 42.7)) c = "#bd8730";
        blend(img, x, y, c);
        continue;
      }

      // --- pommel ---
      if (Math.abs(du) + Math.abs(v - 45.6) <= 2.7 && v >= 43.4) {
        let c = "#e6b455";
        if (u < 32.5 && v < 45.6) c = "#f8e4a0";
        if (Math.abs(du) + Math.abs(v - 45.6) > 2) c = "#7c521d";
        blend(img, x, y, c);
        continue;
      }

      // vow spark above the tip
      const spark = Math.abs(u - 32.5) + Math.abs(v - 13.7);
      if (spark < 0.7) { blend(img, x, y, "#fff6d0"); continue; }
      if (spark < 1.7) { blend(img, x, y, "#e6b455", 0.8); continue; }
      if (spark < 2.9) { blend(img, x, y, "#8a5a22", 0.5); continue; }
    }
  }
}

function squareMap(size) {
  return (x, y) => ({ u: ((x + 0.5) / size) * 64, v: ((y + 0.5) / size) * 64 });
}

function insetMap(size, inset) {
  const span = size - inset * 2;
  return (x, y) => {
    const u = ((x + 0.5 - inset) / span) * 64;
    const v = ((y + 0.5 - inset) / span) * 64;
    if (u < 0 || v < 0 || u > 64 || v > 64) return null;
    return { u, v };
  };
}

function drawBackground(img, size, round = false) {
  const R = 31.2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 64;
      const v = ((y + 0.5) / size) * 64;
      const du = u - 32.5, dv = v - 32.5;
      const dist = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / size * 64;
      if (round && dist > R) continue;
      blend(img, x, y, "#08060c");

      // crimson banner behind the blade
      if (u >= 25.5 && u < 39.5) {
        const edge = u < 26.5 || u >= 38.5;
        blend(img, x, y, edge ? "#2a0e16" : "#170a10");
        if (!edge && Math.abs((u - 32.5) % 7) < 0.9 && v < 12) blend(img, x, y, "#3a1720", 0.8);
      }

      // warm ash glow around the guard
      const gd = Math.hypot(du * 0.9, (dv + 6.5) * 1.1);
      if (gd < 27) blend(img, x, y, "#4a200d", Math.pow(1 - gd / 27, 2.1) * 0.55);

      // vignette
      if (dist > 26) blend(img, x, y, "#020104", Math.min(0.7, (dist - 26) / 22));

      if (round && dist > R - 1.4) blend(img, x, y, dist > R - 0.8 ? "#f8e4a0" : "#b8843c");
      else if (round && dist > R - 2.2) blend(img, x, y, "#6d451c");
    }
  }
  if (!round) {
    // corner ink frame so legacy square icons keep a deliberate edge
    for (let i = 0; i < size; i++) {
      const fade = i < size * 0.12 || i > size * 0.88;
      const a = fade ? 0.55 : 0.22;
      blend(img, i, 0, "#000000", a);
      blend(img, i, size - 1, "#000000", a);
      blend(img, 0, i, "#000000", a);
      blend(img, size - 1, i, "#000000", a);
    }
  }
}

function composeSquare(size, emblemSize = 64, offset = 0) {
  const img = makeImg(size, size);
  drawBackground(img, size);
  const base = emblemSize / 64;
  const px = base * size / 64;
  const center = (size - 64 * px) / 2 + offset;
  const map = (x, y) => ({ u: (x + 0.5 - center) / px, v: (y + 0.5 - center) / px });
  drawEmblem(img, map);
  return img;
}

function composeRound(size) {
  const img = makeImg(size, size);
  drawBackground(img, size, true);
  drawEmblem(img, squareMap(size));
  return img;
}

function composeForeground(size) {
  const img = makeImg(size, size);
  const emblem = 43;
  const inset = (size - emblem * size / 54) / 2;
  drawEmblem(img, insetMap(size, inset));
  return img;
}

function downscale(img, size) {
  const out = makeImg(size, size);
  const block = img.w / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      const x0 = Math.floor(x * block), x1 = Math.min(img.w, Math.ceil((x + 1) * block));
      const y0 = Math.floor(y * block), y1 = Math.min(img.h, Math.ceil((y + 1) * block));
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const i = (sy * img.w + sx) * 4;
          const al = img.data[i + 3] / 255;
          r += img.data[i] * al; g += img.data[i + 1] * al; b += img.data[i + 2] * al;
          a += al; n++;
        }
      }
      if (!n) continue;
      const o = (y * size + x) * 4;
      const av = a / n;
      if (av <= 0) continue;
      out.data[o] = Math.round(r / a);
      out.data[o + 1] = Math.round(g / a);
      out.data[o + 2] = Math.round(b / a);
      out.data[o + 3] = Math.round(av * 255);
    }
  }
  return out;
}

const DENSITIES = [
  ["mdpi", 48], ["hdpi", 72], ["xhdpi", 96], ["xxhdpi", 144], ["xxxhdpi", 192],
];

await mkdir(resolve(OUT, "foreground"), { recursive: true });

const square512 = composeSquare(512, 64);
const round512 = composeRound(512);
await writeFile(resolve(OUT, "ic_launcher_512.png"), encodePNG(square512));
await writeFile(resolve(OUT, "ic_launcher_round_512.png"), encodePNG(round512));

for (const [density, size] of DENSITIES) {
  const dir = resolve(OUT, "legacy", `mipmap-${density}`);
  await mkdir(dir, { recursive: true });
  await writeFile(resolve(dir, "ic_launcher.png"), encodePNG(downscale(square512, size)));
  await writeFile(resolve(dir, "ic_launcher_round.png"), encodePNG(downscale(round512, size)));
}

for (const [density, size] of [["mdpi", 108], ["hdpi", 162], ["xhdpi", 216], ["xxhdpi", 324], ["xxxhdpi", 432]]) {
  const dir = resolve(OUT, "foreground", `mipmap-${density}`);
  await mkdir(dir, { recursive: true });
  const k = size / 54;
  const fg = scale(composeForeground(54), k);
  await writeFile(resolve(dir, "ic_launcher_foreground.png"), encodePNG(fg));
}

console.log("icons written to", OUT);
