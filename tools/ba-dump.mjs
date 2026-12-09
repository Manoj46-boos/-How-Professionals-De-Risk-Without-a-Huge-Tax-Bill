/**
 * ba-dump — BEFORE/AFTER pair renderer for the UPGRADE-PATCHES rubric.
 * Same harness as tools/preview-frames.mjs (deterministic manifest, same
 * compiled engine), but renders a named shot list with a prefix so the
 * same timestamps can be rendered from the pristine build (BEFORE_) and
 * the patched build (AFTER_) into evidence directories.
 *
 * Usage:
 *   node tools/ba-dump.mjs --prefix BEFORE --out-dir evidence/ba
 *   node tools/ba-dump.mjs --prefix AFTER  --out-dir evidence/ba --only distBars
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
const PREFIX = arg('prefix', 'BEFORE');
const OUT = path.resolve(REPO, arg('out-dir', 'evidence/ba'));
const ONLY = arg('only', '');
fs.mkdirSync(OUT, { recursive: true });

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'scene-context', 'scene-props', 'scale-law', 'composition', 'stage', 'collision', 'perception',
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
const { resetGuard } = require(path.join(BUILD, 'collision.js'));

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
const FPS = 30;
const tl = buildTimeline(manifest, FPS);

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
const OPTS = {
  captions: 'karaoke', channelName: 'The Data Desk',
  nextVideoTitle: 'The Zero-Cost Collar, Explained in 12 Minutes',
  watermark: true, progressBar: true,
};

// [sceneKey prefix, beat offset within matches, ms into the beat, name]
const SHOTS = [
  // F-01/F-02/F-03 — the cold open's first second + numeral hold (P0-1)
  ['co-cross', 0, 600, 'coldopen-early'],
  ['co-cross', 0, 2600, 'coldopen-build'],
  ['co-cross', 4, 1600, 'crossChart-delta'],
  // F-20 — statement beat with/without the character (P1-2)
  ['co-truth', 0, 2200, 'bigText'],
  ['c1-stamp', 0, 2600, 'stampCard'],
  // F-07 scarf + F-08 pose + F-24 hands (P0-4, P1-4, P1-1) — hero editorial
  ['co-question', 0, 2600, 'host-premium'],
  // F-16 type floors + side-host scarf (P2-1, P0-4)
  ['co-deal', 0, 2200, 'srcCite'],
  // F-10 distBars label plating (P0-2)
  ['c1-jpm', 2, 2600, 'distBars-40pct'],
  // F-11/F-12 taxStack rows + total (P0-2, P2-2)
  ['c1-tax', 0, 2200, 'taxStack-rows'],
  ['c1-tax', 2, 1800, 'taxStack-total'],
  // F-13 taxMine card (P0-2)
  ['e4-mine', 1, 2200, 'taxMine'],
  // F-14 decisionTable held card (P0-2)
  ['fw-table', 3, 2200, 'decisionTable-rows'],
  // F-17 killCard staging (host scale / slab seat)
  ['e1-kill', 0, 2200, 'killCard'],
  // F-15/P3-4 explodeGrid numeral/magnifier
  ['e3-explode', 2, 2600, 'explodeGrid-harvest'],
  // F-19 decayCurves pill vs source (safeY routing)
  ['e6-decay', 0, 2600, 'decayCurves'],
  // F-09 orphan sub (P3-5)
  ['e4-out', 0, 2200, 'host-e4-reprise'],
  // F-22 quoteCard ghost mark (P3-3)
  ['e1-peizer', 0, 2600, 'quoteCard'],
  // F-18 chaptercard numeral crop (P3-1)
  ['@chaptercard', 0, 450, 'chaptercard'],
  // F-21 endscreen NEXT truncation (P3-2)
  ['@endscreen', 0, 2500, 'endscreen'],
  // P1-3 pacing — long-hold groups at their midpoint (before/after restage)
  ['e4-mine', 3, 14000, 'taxMine-holdB'],
  ['e2-pool', 4, 12000, 'poolFund-holdB'],
  ['e1-sec', 2, 12000, 'planConveyor-holdB'],
];

let rendered = 0;
for (const [key, beatOff, offset, name] of SHOTS) {
  if (ONLY && !name.includes(ONLY)) continue;
  let t;
  if (key === '@chaptercard') {
    const cc = tl.chapterCards[1];
    if (!cc) continue;
    t = cc.startMs + offset;
  } else if (key === '@endscreen') {
    const last = tl.beats[tl.beats.length - 1];
    if (!last) continue;
    t = last.startMs + offset;
  } else {
    const matches = tl.beats.filter((b) => String(b.beat.scene.sceneKey || '').startsWith(key));
    const b = matches[Math.min(beatOff, matches.length - 1)];
    if (!b) { console.log('no beat for', key); continue; }
    t = Math.min(b.startMs + offset, b.endMs - 60);
  }
  if (resetGuard) resetGuard(name);
  drawFrame(ctx, tl, t, OPTS);
  fs.writeFileSync(path.join(OUT, `${PREFIX}_${name}.png`), canvas.toBuffer('image/png'));
  console.log(`${PREFIX} ${name} @ ${(t / 1000).toFixed(1)}s`);
  rendered++;
}
console.log(`${PREFIX}: ${rendered} frames -> ${OUT}`);
