/**
 * U-AUDIT U7 — THE OVERLAP GATE.
 *
 * Renders the audited shot table headless (the same compile path as
 * tools/preview-frames.mjs) and, after every frame, asserts the ONE overlap
 * class the visual audit convicted: a reading-text rect intersecting a FILL
 * rect it does not belong to (labels over bars, cells over another row's
 * plate, copy over the killCard slab). Uses the engine's own per-frame
 * registries via collision.auditTextFillOverlaps().
 *
 * Run:  node tools/overlap-gate.mjs        (exit 1 on any hit)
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

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'cadence', 'scene-context', 'scene-props', 'scale-law', 'composition', 'stage', 'collision', 'perception',
    'scenes-host', 'scenes-data', 'scenes-text', 'scenes-finance', 'analytics', 'script-data',
    'timeline', 'director', 'thumbnail', 'shorts', 'performances',
  ].filter((f) => fs.existsSync(path.join(REPO, 'src', 'lib', 'engine', f + '.ts')))
    .map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(
    ['node_modules/.bin/tsc', ...files,
      '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
      '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO }
  );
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
const { resetGuard, auditTextFillOverlaps } = require(path.join(BUILD, 'collision.js'));

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = [];
  let t = 0;
  for (const w of words) {
    const d = Math.min(650, 180 + w.length * 38);
    out.push({ t: Math.round(t), d: Math.round(d), w });
    t += d + 45;
  }
  return { words: out, durMs: Math.round(t) };
}

const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `synthetic-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});

const FPS = 30;
const tl = buildTimeline(manifest, FPS);

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

const OPTS = {
  captions: 'karaoke',
  channelName: 'The Data Desk',
  nextVideoTitle: 'The Zero-Cost Collar, Explained',
  watermark: true,
  progressBar: true,
};

// the audited shots: every drawer the overlap classes were convicted on,
// sampled at three offsets (early build / mid hold / late payoff)
const SHOTS = [];
const beatMs = (label) => {
  for (const b of tl.beats) {
    const sk = b.beat.scene.sceneKey || '';
    if (sk.startsWith(label) || b.beat.scene.type === label) return b;
  }
  return null;
};
for (const [label, offsets] of [
  ['co-cross', [1200, 3000, 5200]],      // crossChart build (labels/axis/chips)
  ['co-bars', [1200, 2600, 4200]],       // distBars rows
  ['fw-table', [1500, 3500, 6000]],      // decisionTable rows
  ['co-six', [900, 2500, 4600]],         // exitTiles grid
  ['e1-kill', [900, 2200, 4200]],        // killCard slab
  ['e4-collar', [1300, 3200, 5200]],     // payoffDiagram floor
  ['co-scale', [900, 2400, 4600]],       // statCards hero
  ['co-tax', [1200, 3000, 5200]],        // taxStack rows
]) {
  const b = beatMs(label);
  if (!b) continue;
  for (const o of offsets) {
    if (o < b.endMs - b.startMs) SHOTS.push([`${label}@${o}`, b.startMs + o]);
  }
}

let hits = 0;
for (const [name, ms] of SHOTS) {
  resetGuard(name);
  drawFrame(ctx, tl, ms, OPTS);
  const found = auditTextFillOverlaps();
  if (found.length) {
    hits += found.length;
    for (const v of found) console.error(`OVERLAP ${name}: text "${v.text}" over fill "${v.fill}" (depth ${v.depth}px)`);
  }
}
console.log(`overlap-gate: ${SHOTS.length} shots audited, ${hits} text-over-fill hit(s)`);
process.exit(hits > 0 ? 1 : 0);
