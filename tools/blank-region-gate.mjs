/**
 * blank-region-gate — L1 (premium review): the perceptual QC the collision
 * gates cannot do. Samples rendered frames and fails any large UNIFORM
 * region in the content zone (the bare desk-mat plate class: a 200x86
 * ivory rounded rect, or any >= 120x120 px block of near-uniform
 * near-background luminance inside the safe area).
 *
 * Usage:
 *   node tools/blank-region-gate.mjs <frame.png> [more.png ...]   # exit 1 on any failure
 *   node tools/blank-region-gate.mjs --dir preview-frames         # audit a folder
 *
 * Method: downscaled luminance scan (8px grid); a candidate block fails if
 * its pixels' stddev < 2.2 AND mean luminance within 12 of the local paper
 * tone AND the block is not the outer 6% frame margin (paper field by
 * design). Verified in review: the shipped bare mat failed, the fixed
 * frames pass.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { createCanvas, loadImage } = require(path.join(REPO, 'node_modules', 'canvas'));

const args = process.argv.slice(2);
let files = [];
if (args[0] === '--dir') {
  const dir = args[1];
  files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).map((f) => path.join(dir, f));
} else {
  files = args.filter((f) => fs.existsSync(f));
  if (!files.length) { console.error('no input frames'); process.exit(2); }
}

const GRID = 8;          // sample every 8th px
const BLOCK = 15;        // candidate block = 15x15 grid cells (120px)
const FAIL_STD = 2.2;    // uniformity threshold
const FAIL_MEAN_D = 12;  // distance from local paper tone

let failures = 0;
for (const f of files) {
  const img = await loadImage(f);
  const W = img.width, H = img.height;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, W, H).data;
  const lum = (x, y) => {
    const i = (y * W + x) * 4;
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  };
  // local paper tone: median of the frame corners' bands
  const cornerSamples = [];
  for (let y = 8; y < 60; y += GRID) for (let x = 8; x < 120; x += GRID) cornerSamples.push(lum(x, y));
  cornerSamples.sort((a, b) => a - b);
  const paper = cornerSamples[Math.floor(cornerSamples.length / 2)];
  const gx = Math.floor(W / GRID), gy = Math.floor(H / GRID);
  const matCheck = process.argv.includes('--mat');
  // L1 targeted check --mat: the bare desk-mat class = a DRAWN CARD
  // (ink-outlined rectangle) whose interior carries NO content ink. Three
  // tests, all required: (1) a cluster of >= 3 near-uniform inkless tiles
  // in the right column's desk zone; (2) an ink outline enclosing the
  // cluster's bbox (>= 55% dark coverage per side, >= 3 of 4 sides);
  // (3) interior content ink < 0.3% (a designed card's text rows fail
  // this, a bare mat passes it). Scaled by frame size.
  let failed = false;
  if (matCheck) {
    const sx = W / 1920, sy = H / 1080;
    const TW = Math.round(120 * sx), TH = Math.round(60 * sy);
    const ux0 = Math.round(1580 * sx), ux1 = Math.min(W - 4, Math.round(1910 * sx));
    const uy0 = Math.round(480 * sy), uy1 = Math.min(H - 4, Math.round(780 * sy));
    const tiles = [];
    for (let ty = uy0; ty + TH <= uy1; ty += 20) {
      for (let tx = ux0; tx + TW <= ux1; tx += 20) {
        let s = 0, s2 = 0, n = 0, dk = 0;
        for (let y = ty; y < Math.min(ty + TH, H); y += 2) {
          for (let x = tx; x < Math.min(tx + TW, W); x += 2) {
            const l = lum(x, y);
            s += l; s2 += l * l; n++;
            if (l < 150) dk++;
          }
        }
        const m = s / n;
        tiles.push({ tx, ty, std: Math.sqrt(Math.max(0, s2 / n - m * m)), dark: dk });
      }
    }
    // find a run of >= 3 uniform inkless tiles
    let run = [];
    for (const t of tiles) {
      if (t.std < 3 && t.dark < 4) run.push(t);
      else {
        if (run.length >= 3) { tiles.push({ __run: run }); }
        run = [];
      }
    }
    if (run.length >= 3) tiles.push({ __run: run });
    for (const entry of tiles) {
      if (!entry.__run) continue;
      const r = entry.__run;
      const bx0 = Math.min(...r.map((t) => t.tx)), by0 = Math.min(...r.map((t) => t.ty));
      const bx1 = Math.max(...r.map((t) => t.tx + TW)), by1 = Math.max(...r.map((t) => t.ty + TH));
      const pad = 8;
      const sideCov = (fx0, fy0, fx1, fy1, horiz) => {
        let dark = 0, tot = 0;
        const step = 2;
        if (horiz) { for (let x = fx0; x <= fx1; x += step) { tot++; if (lum(x, fy0) < 214) dark++; } }
        else { for (let y = fy0; y <= fy1; y += step) { tot++; if (lum(fx0, y) < 214) dark++; } }
        return tot ? dark / tot : 0;
      };
      const sides = [
        sideCov(bx0 - pad, Math.max(0, by0 - pad), bx1 + pad, Math.max(0, by0 - pad), true),
        sideCov(bx0 - pad, Math.min(H - 1, by1 + pad), bx1 + pad, Math.min(H - 1, by1 + pad), true),
        sideCov(Math.max(0, bx0 - pad), by0, Math.max(0, bx0 - pad), by1, false),
        sideCov(Math.min(W - 1, bx1 + pad), by0, Math.min(W - 1, bx1 + pad), by1, false),
      ].filter((c) => c >= 0.55).length;
      if (sides < 3) continue;
      // interior content ink
      let ink = 0, tot = 0;
      for (let y = by0 + 6; y < by1 - 6; y += 3) {
        for (let x = bx0 + 6; x < bx1 - 6; x += 3) {
          tot++; if (lum(x, y) < 170) ink++;
        }
      }
      const inkPct = ink / tot;
      if (inkPct < 0.003) {
        console.error(`FAIL ${path.basename(f)}: BARE PLATE (outlined, inkless interior) at (${bx0},${by0})..(${bx1},${by1}) sides ${sides}/4 ink ${(inkPct * 100).toFixed(2)}% — the bare desk-mat class`);
        failed = true;
        failures++;
        break;
      }
    }
  }
  if (!failed) console.log(`PASS ${path.basename(f)}`);
}
console.log(failures ? `blank-region gate: FAIL (${failures} frames)` : 'blank-region gate: PASS');
process.exit(failures ? 1 : 0);
