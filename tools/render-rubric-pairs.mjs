/**
 * render-rubric-pairs — render the PREMIUM-REVIEW rubric's BEFORE/AFTER evidence
 * at identical scene/timestamps (stills) and motion windows (frame sequences).
 *
 * Usage:
 *   node tools/render-rubric-pairs.mjs --prefix BEFORE --out <dir> [--rebuild] [--only A1,C2]
 *   node tools/render-rubric-pairs.mjs --motion --prefix BEFORE --out <dir>   # frame sequences
 *   node tools/render-rubric-pairs.mjs --cuts                                 # dump cut boundaries
 *
 * Naming: <prefix>_<ID>_<tag>.png — pairs compare against the rubric check per ID.
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const arg = (n, d = undefined) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes('--' + n);
const OUT = arg('out', '/home/z/my-project/work/pairs');
const PREFIX = arg('prefix', 'BEFORE');
const ONLY = (arg('only') || '').split(',').filter(Boolean);
const MOTION = flag('motion');

if (flag('rebuild') || !fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'scene-context', 'scene-props', 'scale-law', 'composition', 'stage', 'collision', 'perception',
    'scenes-host', 'scenes-data', 'scenes-text', 'scenes-finance', 'analytics', 'script-data',
    'timeline', 'director', 'thumbnail', 'shorts', 'motion-budget',
  ].map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(
    ['node_modules/.bin/tsc', ...files.filter((f) => fs.existsSync(f)),
     '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
     '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO },
  );
  console.log('engine recompiled');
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
SCRIPT.forEach((chapter, ci) => chapter.beats.forEach((beat, bi) => {
  splitSentences(beat.vo).forEach((text, si) => {
    const { words, durMs } = estWords(text);
    manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
  });
}));
const tl = buildTimeline(manifest, 30);
console.log(`timeline: ${(tl.durationMs / 60000).toFixed(1)} min · ${tl.beats.length} beats · ${tl.totalFrames} frames`);

const OPTS = {
  captions: 'karaoke', channelName: 'The Data Desk',
  nextVideoTitle: 'The Zero-Cost Collar, Explained',
  watermark: true, progressBar: true,
};

function beatTime(key, off = 0, into = 2400) {
  const matches = tl.beats.filter((b) => String(b.beat.scene.sceneKey || '').startsWith(key));
  const b = matches[Math.min(off, matches.length - 1)];
  if (!b) return null;
  return Math.min(b.startMs + into, b.endMs - 80);
}
function beatWindow(key, off = 0) {
  const matches = tl.beats.filter((b) => String(b.beat.scene.sceneKey || '').startsWith(key));
  const b = matches[Math.min(off, matches.length - 1)];
  return b ? [b.startMs, b.endMs] : null;
}

// ── STILL SHOTS: [ID, sceneKey, beatOffset, ms-into-beat, tag] ──
const SHOTS = [
  ['A1', 'c1-tax', 0, 6000, 'taxstack-hold'],        // one-event window, frozen host
  ['A2a', 'e1-intro', 0, 2200, 'host-e1-intro'],
  ['A2b', 'e1-out', 0, 2200, 'host-e1-out-reprise'],
  ['B1', 'co-question', 0, 2400, 'host-premium-ratio'],
  ['B2', 'co-deal', 0, 2600, 'srcCite-chips'],
  ['C1', 'co-cross', 0, 900, 'hook-early'],
  ['C2', 'e4-mine', 1, 2200, 'taxmine-cards'],
  ['C3', 'fw-table', 1, 3000, 'decisiontable'],
  ['D1', 'co-cross', 0, 2600, 'hook-rightedge'],
  ['D3', 'fw-comment', 0, 2600, 'end-cta'],
  ['D4', 'fw-like', 0, 2200, 'quote-truncation'],
  ['E2', 'co-cross', 4, 1600, 'crossing-cluster'],
  ['E3', 'co-question', 0, 2400, 'host-hands'],
  ['F1', 'e4-out', 0, 2200, 'host-e4-arm'],
  ['G1', 'c1-tax', 0, 6000, 'taxreveal'],
  ['G3', 'c1-tax', 2, 400, 'verdict-plate'],
  ['H1', 'e6-decay', 0, 2600, 'decay-mat'],
  ['H2', 'co-cross', 4, 1600, 'desk-phone'],
  ['H3', 'e6-decay', 0, 2600, 'decay-mat'],
  ['I1a', 'co-cross', 4, 1600, 'crossing-chips'],
  ['I1b', 'e2-pool', 1, 2600, 'poolfund-chip'],
  ['I2', 'c1-tax', 0, 4400, 'crimson-label'],
  ['I3', 'co-cross', 4, 1600, 'axis-2024'],
  ['I4', 'e5-crt', 0, 2600, 'crt-caption'],
  ['J2', 'co-cross', 1, 1100, 'push-riding'],
  ['K2', 'c1-tax', 0, 6000, 'caption-sync'],
];

// ── MOTION WINDOWS: [ID, sceneKey, beatOffset, startIntoMs, frames] (30 fps) ──
const MOTION_WINDOWS = [
  ['D2', 'co-cross', 2, 500, 30],   // the 8s stretched-pose hold window (10138-11138)
  ['G2', 'c1-tax', 0, 4000, 30],    // frozen-host hold window (269918-272918)
  ['J1', 'co-cross', 2, 0, 30],     // the group entry = the Gold Ledger Sweep (9638+)
  ['J2', 'co-cross', 2, 0, 30],     // the push window: walk-in + curve-riding
  ['F2', 'co-cross', 2, 0, 30],     // walk-in evidence (stepping vs teleport)
];

const want = (id) => !ONLY.length || ONLY.includes(id) || ONLY.includes(id.split(/[ab]/)[0]);

if (!MOTION) {
  fs.mkdirSync(OUT, { recursive: true });
  const W = 1920, H = 1080;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  for (const [id, key, off, into, tag] of SHOTS) {
    if (!want(id)) continue;
    const t = beatTime(key, off, into);
    if (t == null) { console.log('no beat for', id, key); continue; }
    if (resetGuard) resetGuard(id + ':' + tag);
    drawFrame(ctx, tl, t, OPTS);
    const p = path.join(OUT, `${PREFIX}_${id}_${tag}.png`);
    fs.writeFileSync(p, canvas.toBuffer('image/png'));
    console.log(`rendered ${p} @ ${(t / 1000).toFixed(1)}s`);
  }
} else {
  for (const [id, key, off, into, frames] of MOTION_WINDOWS) {
    if (!want(id)) continue;
    const w = beatWindow(key, off);
    if (!w) { console.log('no beat for motion', id, key); continue; }
    const t0 = Math.max(w[0] + Math.max(into, 0), w[0]);
    const dir = path.join(OUT, `${PREFIX}_${id}_motion`);
    fs.mkdirSync(dir, { recursive: true });
    const W = 1920, H = 1080;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    for (let i = 0; i < frames; i++) {
      const t = t0 + i * 1000 / 30;
      if (resetGuard) resetGuard(id + ':' + i);
      drawFrame(ctx, tl, t, OPTS);
      fs.writeFileSync(path.join(dir, `f${String(i).padStart(2, '0')}.png`), canvas.toBuffer('image/png'));
    }
    console.log(`motion ${id}: ${frames} frames from ${(t0 / 1000).toFixed(2)}s -> ${dir}`);
  }
}

if (flag('cuts')) {
  const beats = tl.beats.map((b) => ({ key: b.beat.scene.sceneKey, start: b.startMs, end: b.endMs }));
  const coCross = beats.filter((b) => String(b.key).startsWith('co-cross'));
  const c1tax = beats.filter((b) => String(b.key).startsWith('c1-tax'));
  console.log(JSON.stringify({ coCross, c1tax }, null, 1));
}
