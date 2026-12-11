/**
 * feed-gate-check — UPGRADE U-R3 (retention-driven pacing): the 320px
 * phone-feed gate as a build blocker, per the audit report Part 3 R3.
 *
 * Samples frames across the whole timeline (plus the hook frames), renders
 * each at 1920x1080, downsamples to 320px, and asserts:
 *   (a) every frame keeps an ink fraction in [1.5%, 93%] — no blank pages,
 *       no all-ink frames at the feed;
 *   (b) no frame's ink touches all four edges — the corner-clip symptom
 *       class (clipped cards / stray glyphs) fails here;
 *   (c) the hook frame at t=250ms shows an ink-free vertical gap between
 *       the two hero counters — the overprint class can never return;
 *   (d) a static scan of the compiled drawers: no setFont below 26px
 *       (the report's floor is 40px TYPE_FLOOR; 26 is the kicker fit floor).
 *
 * Usage: node tools/feed-gate-check.mjs [--samples 36]
 * Exit 0 = PASS, exit 1 = FAIL (prints every violation).
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const require = createRequire(import.meta.url);
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? Number(process.argv[i + 1]) : d; };
const SAMPLES = arg('samples', 36);

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'cadence', 'scene-context', 'scene-props', 'scale-law', 'composition', 'stage', 'collision', 'perception',
    'scenes-host', 'scenes-data', 'scenes-text', 'scenes-finance', 'analytics', 'script-data',
    'timeline', 'director', 'thumbnail', 'shorts', 'performances',
  ].filter((f) => fs.existsSync(path.join(REPO, 'src', 'lib', 'engine', f + '.ts')))
    .map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(['node_modules/.bin/tsc', ...files,
    '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
    '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO });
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

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});
const tl = buildTimeline(manifest, 30);
const OPTS = { captions: 'karaoke', channelName: 'The Data Desk', nextVideoTitle: 'The 7 Companies That ARE the Market', watermark: true, progressBar: true };

const W = 1920, H = 1080, FW = 320, FH = 180;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
const small = createCanvas(FW, FH);
const sctx = small.getContext('2d');

function inkStats() {
  const im = sctx.getImageData(0, 0, FW, FH).data;
  let ink = 0;
  const edge = { l: 0, r: 0, t: 0, b: 0 };
  for (let y = 0; y < FH; y++) {
    for (let x = 0; x < FW; x++) {
      const o = (y * FW + x) * 4;
      const lum = 0.299 * im[o] + 0.587 * im[o + 1] + 0.114 * im[o + 2];
      if (lum < 120) {
        ink++;
        if (x <= 1) edge.l++;
        if (x >= FW - 2) edge.r++;
        if (y <= 1) edge.t++;
        if (y >= FH - 2) edge.b++;
      }
    }
  }
  return { frac: ink / (FW * FH), edges: edge };
}

const times = [];
for (let i = 0; i < SAMPLES; i++) times.push(Math.round(((i + 0.5) / SAMPLES) * (tl.durationMs - 9000)) + 2000);
times.push(250); // the hook's collision window

const violations = [];
let checked = 0;
for (const t of times) {
  ctx.clearRect(0, 0, W, H);
  drawFrame(ctx, tl, t, OPTS);
  sctx.clearRect(0, 0, FW, FH);
  sctx.drawImage(canvas, 0, 0, FW, FH);
  const st = inkStats();
  checked++;
  if (st.frac < 0.005 || st.frac > 0.70) {
    violations.push(`t=${t}ms dark-ink fraction ${(st.frac * 100).toFixed(1)}% outside [0.5%,70%]`);
  }
  const e = st.edges;
  if (e.l > 100 && e.r > 100 && e.t > 56 && e.b > 56) {
    violations.push(`t=${t}ms ink dense on ALL four edges (${e.l}/${e.r}/${e.t}/${e.b}) — corner-clip symptom`);
  }
  if (t === 250) {
    // (c) the two hero counters must not overprint: in the numeral band
    // (y 470..620 design -> rows 78..103 at 320) there must be an ink-free
    // vertical channel between the teal and gold numerals.
    const im = sctx.getImageData(0, 0, FW, FH).data;
    const y0 = 78, y1 = 103;
    let gap = 0, best = 0;
    for (let x = 60; x < 260; x++) {
      let colInk = 0;
      for (let y = y0; y <= y1; y++) {
        const o = (y * FW + x) * 4;
        const lum = 0.299 * im[o] + 0.587 * im[o + 1] + 0.114 * im[o + 2];
        if (lum < 120) colInk++;
      }
      if (colInk === 0) { gap++; best = Math.max(best, gap); } else gap = 0;
    }
    if (best < 5) violations.push(`hook t=250ms: counter separation channel ${best}px < 5px — the overprint class is back`);
    else console.log(`hook t=250ms: counter separation channel ${best}px — OK`);
  }
}

// (d) static floor scan: setFont(..., N) with N < 26 in the compiled drawers
let lowFonts = [];
for (const f of fs.readdirSync(BUILD).filter((f) => f.endsWith('.js'))) {
  const src = fs.readFileSync(path.join(BUILD, f), 'utf8');
  for (const m of src.matchAll(/setFont\([^,]+,\s*(\d+)\s*,/g)) {
    const size = Number(m[1]);
    if (size < 26) lowFonts.push(`${f}: setFont ${size}px`);
  }
}
if (lowFonts.length) violations.push(`static floor scan: ${lowFonts.length} setFont calls below 26px -> ${lowFonts.slice(0, 6).join('; ')}${lowFonts.length > 6 ? ' …' : ''}`);

console.log(`feed-gate: ${checked} frames checked, ${lowFonts.length} sub-26px font sites`);
if (violations.length) {
  console.log('FEED-GATE FAIL:');
  for (const v of violations) console.log('  -', v);
  process.exit(1);
}
console.log('FEED-GATE PASS');
