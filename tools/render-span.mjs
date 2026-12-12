/**
 * render-span — QA evidence harness: renders an absolute-time span of the
 * film as numbered PNG frames (or single named shots) so BEFORE/AFTER pairs
 * can be compared scene by scene.
 *
 * Usage:
 *   node tools/render-span.mjs --print-timeline
 *   node tools/render-span.mjs --from 0 --to 3200 --step 400 --tag BEFORE --out-dir evidence-span
 *   node tools/render-span.mjs --t 24150 --name BEFORE_ch1end --out-dir evidence-span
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
const arg = (n, d = undefined) => {
  const i = process.argv.indexOf('--' + n);
  if (i < 0) return d;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v; // boolean flag when the next token is another flag
};

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx', 'cadence',
    'scene-context', 'scene-props', 'scale-law', 'composition', 'stage', 'collision', 'perception', 'keepout',
    'scenes-host', 'scenes-data', 'scenes-text', 'scenes-finance', 'analytics', 'script-data', 'timeline',
    'director', 'thumbnail', 'shorts', 'performances',
  ].map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(
    ['node_modules/.bin/tsc', ...files,
     '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
     '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO }
  );
}

const FONTS = [
  ['Inter-400.ttf', 'Inter', 400],
  ['Inter-600.ttf', 'Inter', 600],
  ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400],
  ['Fraunces-600.ttf', 'Fraunces', 600],
  ['Fraunces-700.ttf', 'Fraunces', 700],
];
for (const [f, family, weight] of FONTS) {
  registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
}
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
const { resetGuard } = require(path.join(BUILD, 'collision.js'));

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
      const est = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `synthetic-${ci}-${bi}-${si}`, durationMs: est.durMs, words: est.words };
    });
  });
});
const FPS = 30;
const tl = buildTimeline(manifest, FPS);

if (arg('print-timeline')) {
  for (const c of tl.chapters) console.log(`chapter ${c.index} "${c.title}" ${c.startMs} -> ${c.endMs}`);
  console.log('total', tl.durationMs, 'frames', tl.totalFrames);
  process.exit(0);
}

const OUT = path.resolve(REPO, arg('out-dir', 'evidence-span'));
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const TAG = arg('tag', '');
const SCALE = Number(arg('scale', 1));
// R1 fix (reviewer round 2): drawFrame manages its own transform stack and
// assumes a 1920x1080 canvas — a pre-scaled context composited every frame
// into the top-left quarter. Draw FULL-SIZE, then downscale the buffer.
const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
const outCanvas = SCALE !== 1 ? createCanvas(Math.round(1920 * SCALE), Math.round(1080 * SCALE)) : null;
const OPTS = {
  captions: 'karaoke',
  channelName: 'The Data Desk',
  nextVideoTitle: 'The Zero-Cost Collar, Explained',
  watermark: true,
  progressBar: true,
};

function shot(t, name) {
  if (resetGuard) resetGuard(name);
  drawFrame(ctx, tl, t, OPTS);
  if (outCanvas) {
    const octx = outCanvas.getContext('2d');
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(canvas, 0, 0, outCanvas.width, outCanvas.height);
    fs.writeFileSync(path.join(OUT, `${name}.png`), outCanvas.toBuffer('image/png'));
  } else {
    fs.writeFileSync(path.join(OUT, `${name}.png`), canvas.toBuffer('image/png'));
  }
  console.log(`rendered ${name} @ ${(t / 1000).toFixed(2)}s`);
}

const from = Number(arg('from', -1));
const to = Number(arg('to', -1));
const step = Number(arg('step', 500));
if (from >= 0 && to > from) {
  let k = 0;
  for (let t = from; t <= to; t += step) { shot(Math.round(t), `${TAG || 'span'}_${String(k).padStart(3, '0')}_t${Math.round(t)}`); k++; }
}
const t1 = Number(arg('t', -1));
if (t1 >= 0) {
  const names = process.argv.slice(process.argv.indexOf('--t') + 2).filter((a, i, arr) => a && !a.startsWith('--') && (i === 0 || !arr[i - 1].startsWith('--')));
  shot(Math.round(t1), names[0] || `${TAG || 'shot'}_t${Math.round(t1)}`);
}
