/**
 * pair-shots — render the rubric's BEFORE/AFTER evidence frames at identical
 * scene/timestamps, plus a per-frame performance baseline.
 *
 * Usage:
 *   node tools/pair-shots.mjs --prefix BEFORE --out <dir>            # evidence frames
 *   node tools/pair-shots.mjs --perf 24                              # timing baseline
 *   node tools/pair-shots.mjs --rebuild --prefix AFTER --out <dir>   # force recompile first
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
const OUT = arg('out', '/home/z/my-project/download/evidence/pairs');
const PREFIX = arg('prefix', 'BEFORE');

if (flag('rebuild') || !fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'scene-context', 'scene-props', 'scale-law', 'composition', 'stage', 'collision', 'perception',
    'scenes-host', 'scenes-data', 'scenes-text', 'scenes-finance', 'analytics', 'script-data',
    'timeline', 'director', 'thumbnail', 'shorts',
  ].map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(['node_modules/.bin/tsc', ...files.filter((f) => fs.existsSync(f)),
    '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
    '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO });
}

for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };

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
  nextVideoTitle: 'The Zero-Cost Collar, Explained in 12 Minutes',
  watermark: true, progressBar: true,
};

function beatTime(key, off = 0, into = 2400) {
  const matches = tl.beats.filter((b) => String(b.beat.scene.sceneKey || '').startsWith(key));
  const b = matches[Math.min(off, matches.length - 1)];
  if (!b) return null;
  return Math.min(b.startMs + into, b.endMs - 80);
}

// ── the shot list: one entry per rubric item (id, name, ms) ──
const shots = [];
const add = (id, name, ms) => { if (ms != null) shots.push([id, name, ms]); };
add('S1', 'e6decay', beatTime('e6-decay', 0, 2600));
add('S2', 'cocross', beatTime('co-cross', 0, 2600));
add('S3', 'coquestion', beatTime('co-question', 0, 2400));
add('S4', 'e1kill2', beatTime('e1-kill', 1, 2400));
add('S5', 'c1bess', beatTime('c1-bess', 0, 3200));
add('S6a', 'c1bench', beatTime('c1-bench', 0, 2400));
add('S6b', 'e6numbers', beatTime('e6-numbers', 0, 2400));
add('S6c', 'e3scale2', beatTime('e3-scale', 1, 2400));
add('S7a', 'e2terms', beatTime('e2-terms', 0, 2400));
add('S7b', 'e5valur', beatTime('e5-valur', 0, 2400));
add('S7c', 'e3fees', beatTime('e3-fees', 0, 2400));
{ // chapter card: exit-1 card = chapter 2 start + 450ms
  const ch = tl.chapters[2];
  add('S8', 'chaptercard', ch ? ch.startMs + 450 : null);
  add('S15a', 'chaptercard-early', ch ? ch.startMs + 300 : null);
  add('S15b', 'chaptercard-late', ch ? ch.startMs + 820 : null);
}
add('S9', 'fwcomment', beatTime('fw-comment', 0, 2600));
add('S10', 'e2lock', beatTime('e2-lock', 0, 2400));
add('S12a', 'e1plan-rail', beatTime('e1-plan', 0, 2400));
add('S12b', 'e5valur-rail', beatTime('e5-valur', 0, 2400));
add('S12c', 'e6numbers-rail', beatTime('e6-numbers', 0, 2400));
add('S13a', 'e2drift-prop', beatTime('e2-drift', 0, 2400));
add('S13b', 'e6apple-prop', beatTime('e6-apple', 0, 2400));
add('S14a', 'taxstack-spark', beatTime('c1-tax', 2, 1100));
add('S14b', 'endscreen-brand', beatTime('fw-end', 0, 5200));
add('S17', 'exit-boundary', beatTime('e3-napkin', 0, 200));
add('S18', 'cosix-save', beatTime('co-six', 6, 2400));
add('S19', 'cotruth', beatTime('co-truth', 0, 2200));
add('S20a', 'e2punch', beatTime('e2-punch', 0, 2200));
add('S20b', 'e6point', beatTime('e6-point', 0, 2200));
add('S21', 'codeal', beatTime('co-deal', 0, 2600));
add('S22', 'endscreen', beatTime('fw-end', 0, 5200));
add('V1', 'cocross-axis', beatTime('co-cross', 0, 2600));
add('V2', 'c1unh-x', beatTime('c1-unh', 0, 2600));
add('V3', 'c1stamp', beatTime('c1-stamp', 0, 2200));
add('V4', 'c1jpm2', beatTime('c1-jpm', 1, 2400));
add('V5', 'c1jpm0', beatTime('c1-jpm', 0, 1400));
add('V7', 'c1tax-total', beatTime('c1-tax', 2, 2600));
add('V8', 'e1plan0', beatTime('e1-plan', 0, 2400));
add('V9', 'e4deal', beatTime('e4-deal', 0, 2400));
add('V10', 'e2lock2', beatTime('e2-lock', 1, 2400));
add('V11', 'e2pool', beatTime('e2-pool', 0, 3200));
add('V12', 'e2drift', beatTime('e2-drift', 0, 2600));
add('V13', 'e3explode', beatTime('e3-explode', 1, 2600));
add('V14', 'e3napkin2', beatTime('e3-napkin', 2, 2400));
add('V15', 'e4path', beatTime('e4-path', 0, 2600));
add('V17', 'e5crt', beatTime('e5-crt', 0, 2400));
add('V18', 'e6ls', beatTime('e6-ls', 0, 2400));
add('V19', 'e6apple', beatTime('e6-apple', 0, 2400));
add('V20', 'fwseq', beatTime('fw-seq', 0, 2400));
add('V21', 'fwtable', beatTime('fw-table', 0, 3000));
// U2 reactions: c1-tax reaction window (atFrac 0.45 of the beat) + e2-lock + fw-table
{
  const b = tl.beats.filter((x) => String(x.beat.scene.sceneKey || '').startsWith('c1-tax'))[2];
  if (b) add('U2a', 'c1tax-react', b.startMs + Math.round((b.endMs - b.startMs) * 0.5));
  const b2 = tl.beats.filter((x) => String(x.beat.scene.sceneKey || '').startsWith('fw-table'))[0];
  if (b2) add('U2b', 'fwtable-react', b2.startMs + Math.round((b2.endMs - b2.startMs) * 0.62));
}
add('U3', 'cocross-conflict', beatTime('co-cross', 0, 1200));
add('U5a', 'c1bench-prop', beatTime('c1-bench', 0, 2400));
add('U5b', 'e3explode-prop', beatTime('e3-explode', 0, 2400));
add('U5c', 'e2lock-prop', beatTime('e2-lock', 0, 2400));
{ // U5 walk-out: end of a chapter-boundary host group — e4-out reprise beat late
  add('U5d', 'e4out-exit', beatTime('e4-out', 0, 3000));
  add('U5d2', 'e4out-exit2', beatTime('e4-out', 0, 3600));
}
add('U8', 'thumb-nocaps', beatTime('co-cross', 0, 2600));

fs.mkdirSync(OUT, { recursive: true });
const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');

const perf = flag('perf') ? Number(arg('perf', 24)) : 0;
let perfMs = [];
for (const [id, name, ms] of shots) {
  resetGuard(`${PREFIX}:${id}`);
  const t0 = process.hrtime.bigint();
  drawFrame(ctx, tl, ms, OPTS);
  const t1 = process.hrtime.bigint();
  perfMs.push(Number(t1 - t0) / 1e6);
  if (id === 'U8' && flag('nocaps')) {
    // U8: thumbnail mode — no captions, no watermark
    resetGuard(`${PREFIX}:${id}`);
    drawFrame(ctx, tl, ms, { ...OPTS, captions: 'off', watermark: false, progressBar: false });
  }
  fs.writeFileSync(path.join(OUT, `${PREFIX}_${id}_${name}.png`), canvas.toBuffer('image/png'));
  console.log(`${PREFIX} ${id}_${name} @ ${(ms / 1000).toFixed(1)}s`);
}
// S11 hero-move delta: two frames 1200ms apart inside the hero group (e1-plan)
{
  const ms0 = beatTime('e1-plan', 0, 1200);
  if (ms0 != null) {
    resetGuard('S11a'); drawFrame(ctx, tl, ms0, OPTS);
    const a = ctx.getImageData(0, 0, 1920, 1080).data;
    fs.writeFileSync(path.join(OUT, `${PREFIX}_S11_heromove-f1.png`), canvas.toBuffer('image/png'));
    resetGuard('S11b'); drawFrame(ctx, tl, ms0 + 1200, OPTS);
    const b = ctx.getImageData(0, 0, 1920, 1080).data;
    fs.writeFileSync(path.join(OUT, `${PREFIX}_S11_heromove-f2.png`), canvas.toBuffer('image/png'));
    let sum = 0;
    for (let i = 0; i < a.length; i += 16) sum += Math.abs(a[i] - b[i]);
    const mean = sum / (a.length / 16);
    console.log(`S11 hero-move 1.2s pixel delta: ${mean.toFixed(2)} (before ≈ ambient only)`);
    fs.writeFileSync(path.join(OUT, `${PREFIX}_S11_delta.txt`), String(mean.toFixed(2)));
  }
}
if (perf) {
  const avg = perfMs.reduce((a, b) => a + b, 0) / perfMs.length;
  console.log(`PERF ${PREFIX}: ${perf} frames, avg ${avg.toFixed(1)} ms/frame → ${(1000 / avg).toFixed(1)} fps`);
  fs.writeFileSync(path.join(OUT, `${PREFIX}_perf.txt`), `${avg.toFixed(1)} ms/frame avg over ${perfMs.length} frames; ${(1000 / avg).toFixed(1)} fps`);
}
console.log('done:', shots.length, 'frames ->', OUT);
