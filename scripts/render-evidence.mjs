/**
 * Evidence renderer — renders the full BEFORE/AFTER pair list for the audit.
 * Usage:  PREFIX=BEFORE node scripts/render-evidence.mjs
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const PREFIX = process.env.PREFIX || 'BEFORE';
const OUTDIR = process.env.OUT || `/home/z/my-project/download/evidence`;
fs.mkdirSync(OUTDIR, { recursive: true });

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'scene-context', 'scene-props', 'scale-law', 'composition', 'stage', 'collision', 'perception',
    'scenes-host', 'scenes-data', 'scenes-text', 'scenes-finance', 'analytics', 'script-data',
    'timeline', 'director', 'thumbnail', 'shorts', 'performances',
  ].filter((f) => fs.existsSync(path.join(REPO, 'src', 'lib', 'engine', f + '.ts')))
    .map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  require('child_process').execSync(
    ['node_modules/.bin/tsc', ...files, '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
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
SCRIPT.forEach((chapter, ci) => chapter.beats.forEach((beat, bi) => splitSentences(beat.vo).forEach((text, si) => {
  const { words, durMs } = estWords(text);
  manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
})));
const FPS = 30;
const tl = buildTimeline(manifest, FPS);
console.log(`${PREFIX}: timeline ${(tl.durationMs / 60000).toFixed(1)} min · ${tl.beats.length} beats`);

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
const OPTS = { captions: 'karaoke', channelName: 'The Data Desk', nextVideoTitle: 'The Zero-Cost Collar, Explained in 12 Minutes', watermark: true, progressBar: true };
const { resetGuard } = require(path.join(BUILD, 'collision.js'));

// (evidence name, sceneKey prefix, beat index within matches, ms offset into beat)
const SHOTS = [
  ['A5_chaptercard', null, 0, 450],
  ['A4_frame0', null, 0, 0],
  ['B1_host-e1-intro', 'e1-intro', 0, 2200],
  ['B1_host-e6-wry', 'e6-leverage', 1, 2200],
  ['B1_host-e4-out', 'e4-out', 0, 2200],
  ['B2_co-question-300', 'co-question', 0, 300],
  ['B2_co-question-1000', 'co-question', 0, 1000],
  ['B2_co-question-2500', 'co-question', 0, 2500],
  ['B3_killCard', 'e1-kill', 0, 2200],
  ['B3_host-e1-out', 'e1-out', 0, 2200],
  ['B4_cross-delta', 'co-cross', 4, 1600],
  ['B5_cross-build', 'co-cross', 0, 2600],
  ['B6_quoteCard', 'e1-peizer', 0, 2200],
  ['B6_endscreen', 'fw-end', 0, 2600],
  ['B6_fw-close', 'fw-close', 0, 2600],
  ['B7_dotGrid', 'c1-bess', 0, 2600],
  ['B7_exitTiles', 'co-six', 0, 2600],
  ['B8_cross-build-1500', 'co-cross', 0, 1500],
  ['B9_payoff-floor', 'e4-collar', 0, 2200],
  ['B10_explodeGrid', 'e3-explode', 2, 2600],
  ['B10_decay', 'e6-decay', 0, 2600],
  ['B10_drift', 'e2-drift', 0, 2600],
  ['B10_apple', 'e6-apple', 0, 2600],
  ['B12_taxMine', 'e4-mine', 1, 2200],
  ['B10_planConveyor', 'e1-plan', 1, 2200],
  ['U4_cross-build-b', 'co-cross', 1, 2600],
  ['U4_cross-marked', 'co-cross', 2, 2600],
  ['U4_payoff-path', 'e4-path', 0, 2600],
  ['U9_killCard-item2', 'e1-kill', 1, 2200],
  ['U9_killCard-item2-slam', 'e1-kill', 1, 260],
];

let rendered = 0;
for (const [name, key, beatOff, offset] of SHOTS) {
  let t;
  if (key === null && name === 'A5_chaptercard') {
    const cc = tl.chapterCards[1];
    if (!cc) continue;
    t = cc.startMs + offset;
  } else if (key === null && name === 'A4_frame0') {
    t = PREFIX === 'AFTER' ? 150 : 0; // AFTER: the scene under the 180ms fade veil
  } else {
    const matches = tl.beats.filter((b) => String(b.beat.scene.sceneKey || '').startsWith(key));
    const b = matches[Math.min(beatOff, matches.length - 1)];
    if (!b) { console.log('MISS', name, key); continue; }
    t = Math.min(b.startMs + offset, b.endMs - 60);
  }
  if (resetGuard) resetGuard(name);
  drawFrame(ctx, tl, t, OPTS);
  fs.writeFileSync(path.join(OUTDIR, `${PREFIX}_${name}.png`), canvas.toBuffer('image/png'));
  rendered++;
}

// seam pairs: beat 0 early vs the next beat late (the mid-group 55% seam upgrade)
const SEAMS = [['c1-tax', 0, 2200], ['e5-valur', 0, 2600]];
for (const [key, beatOff, offset] of SEAMS) {
  const matches = tl.beats.filter((b) => String(b.beat.scene.sceneKey || '').startsWith(key));
  const b0 = matches[beatOff];
  const b1 = matches[beatOff + 1];
  if (b0) {
    if (resetGuard) resetGuard('seam-a');
    drawFrame(ctx, tl, Math.min(b0.startMs + offset, b0.endMs - 60), OPTS);
    fs.writeFileSync(path.join(OUTDIR, `${PREFIX}_U9seam_${key}-early.png`), canvas.toBuffer('image/png'));
    rendered++;
  }
  if (b1) {
    const late = Math.min(b1.startMs + Math.round((b1.endMs - b1.startMs) * 0.85), b1.endMs - 60);
    if (resetGuard) resetGuard('seam-b');
    drawFrame(ctx, tl, late, OPTS);
    fs.writeFileSync(path.join(OUTDIR, `${PREFIX}_U9seam_${key}-late.png`), canvas.toBuffer('image/png'));
    rendered++;
  }
}
console.log(`${PREFIX}: ${rendered} frames -> ${OUTDIR}`);
