#!/usr/bin/env node
/**
 * hook-gate.mjs — QC gate: THE FIRST 6 SECONDS MUST BE ALIVE.
 *
 * Renders three frames of the built timeline (t = 0.8s, 2.6s, 5.0s) with the
 * engine's own drawFrame() and FAILS (exit 1) when a frame is effectively
 * empty: designed-content coverage (pixels that differ from the room's base
 * paper tone by more than a tolerance) below HOOK_MIN_COVER, or inter-frame
 * change below HOOK_MIN_DIFF. This is the gate class that would have caught
 * the shipped empty-hook defect (crossChartScene's hook branch returned
 * before drawing anything) — the collision/novelty/feed gates never assert
 * frame 1.
 *
 * Usage:  node tools/hook-gate.mjs            (compile engine if needed)
 *         node tools/hook-gate.mjs --build .render-check-build
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, process.argv.includes('--build')
  ? process.argv[process.argv.indexOf('--build') + 1] : '.render-check-build');

// Threshold calibration (fix loop): the DRAFTED 12% came from the 320px
// evidence-pipeline measure of the fixed hook (14.4-20.1%). This gate draws
// natively at 960x540 — the same frames measure 11.5-13.1% fixed vs 4.1-6.9%
// broken. 10% separates broken from fixed with margin on THIS measure.
const HOOK_MIN_COVER = 0.10;
const HOOK_MIN_DIFF = 2.0;    // mean abs frame diff 0.8s→2.6s ≥ 2.0/255

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = ['theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts',
    'textfx', 'cadence', 'scene-context', 'scene-props', 'scale-law', 'scenes-host', 'scenes-data',
    'scenes-text', 'scenes-finance', 'analytics', 'script-data', 'timeline', 'director']
    .map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(['node_modules/.bin/tsc', ...files, '--outDir', BUILD, '--module', 'commonjs',
    '--moduleResolution', 'node', '--target', 'es2022', '--skipLibCheck',
    '--esModuleInterop', '--resolveJsonModule'].join(' '), { stdio: 'inherit', cwd: REPO });
}
for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
const { resetGuard } = require(path.join(BUILD, 'collision.js'));

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((ch, ci) => ch.beats.forEach((beat, bi) => splitSentences(beat.vo).forEach((text, si) => {
  const key = `${ci}-${bi}-${si}`; const est = estWords(text);
  manifest.lines[key] = { key: `synthetic-${key}`, durationMs: est.durMs, words: est.words };
})));
const tl = buildTimeline(manifest, 30);
const OPTS = { captions: 'karaoke', channelName: 'The Data Desk', nextVideoTitle: 'x', watermark: true, progressBar: true };

const W = 960, H = 540; // half-res draw, NATIVE measure (no downscale: cairo's
// large-ratio box filter aliases thin ink and under-counts coverage)
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');

function coverageAt(tMs) {
  ctx.clearRect(0, 0, W, H);
  if (resetGuard) resetGuard(`hook-gate@${tMs}`);
  drawFrame(ctx, tl, tMs, OPTS);
  const { data } = ctx.getImageData(0, 0, W, H);
  // robust room-tone test: the MEDIAN luminance is the paper tone (the grain
  // overlay perturbs every pixel, so a modal-color test never converges);
  // designed content = pixels whose luminance leaves the room band (>30).
  const lums = new Array(W * H);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    lums[j] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  lums.sort((a, b) => a - b);
  const med = lums[lums.length >> 1];
  if (process.env.HOOK_DEBUG) {
    const q = (k) => lums[Math.floor(lums.length * k)].toFixed(0);
    console.log(`  lum p05=${q(0.05)} p25=${q(0.25)} p50=${q(0.50)} p75=${q(0.75)} p95=${q(0.95)}`);
  }
  let inked = 0;
  for (let j = 0; j < W * H; j++) {
    const x = j % W, y = (j / W) | 0;
    // ignore the outer 12% frame band — the vignette lives there by design
    if (x < W * 0.12 || x > W * 0.88 || y < H * 0.12 || y > H * 0.88) continue;
    const L = lums[j];
    // ink, bright plates, or deep shadow masses count as designed content
    if (Math.abs(L - med) > 40 || L > 240 || L < 130) inked++;
  }

  return inked / (W * H * 0.5776); // the measured inner area's share
}

const t0 = 800, t1 = 2600, t2 = 5000;
const c0 = coverageAt(t0), c1 = coverageAt(t1), c2 = coverageAt(t2);
// inter-frame change at 320x180 gray
const cw = 320, ch = 180;
const bufA = new Uint8Array(cw * ch * 4);
ctx.clearRect(0, 0, W, H); drawFrame(ctx, tl, t0, OPTS);
ctx.drawImage; // (noop keep)
const small = createCanvas(cw, ch);
const sctx = small.getContext('2d');
sctx.drawImage(canvas, 0, 0, W, H, 0, 0, cw, ch);
const a = new Uint8Array(sctx.getImageData(0, 0, cw, ch).data);
ctx.clearRect(0, 0, W, H); drawFrame(ctx, tl, t1, OPTS);
sctx.drawImage(canvas, 0, 0, W, H, 0, 0, cw, ch);
const b = new Uint8Array(sctx.getImageData(0, 0, cw, ch).data);
let sum = 0;
for (let i = 0; i < a.length; i += 4) {
  sum += Math.abs(a[i] - b[i]);
}
const diff = sum / (a.length / 4);

let fail = false;
for (const [t, c] of [[t0, c0], [t1, c1], [t2, c2]]) {
  const ok = c >= HOOK_MIN_COVER;
  console.log(`t=${(t / 1000).toFixed(1)}s content coverage ${(c * 100).toFixed(1)}% ${ok ? 'OK' : 'FAIL (<10%)'}`);
  if (!ok) fail = true;
}
console.log(`inter-frame change 0.8s→2.6s: ${diff.toFixed(2)}/255 ${diff >= HOOK_MIN_DIFF ? 'OK' : 'FAIL (<2.0)'}`);
if (diff < HOOK_MIN_DIFF) fail = true;
console.log(fail ? 'HOOK GATE: FAIL — the film opens on dead air.' : 'HOOK GATE: PASS');
process.exit(fail ? 1 : 0);
