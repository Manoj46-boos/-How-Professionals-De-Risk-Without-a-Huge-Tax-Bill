/**
 * qa-pairs — BEFORE/AFTER evidence harness for the frame-quality fixes.
 * Builds the FULL timeline and renders frames for each rubric spec:
 *   node scripts/qa-pairs.mjs <TAG> <outDir>
 * Spec: [ID, sceneKeyPrefix, beatIndex, offsetMs] | [ID, 'card', chapterIdx, offsetMs]
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const TAG = process.argv[2] || 'BEFORE';
const OUT = process.argv[3] || '/home/z/my-project/work/qa-' + TAG.toLowerCase();
fs.mkdirSync(OUT, { recursive: true });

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
      const est = estWords(text);
      manifest.lines[`s-${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: est.durMs, words: est.words };
    });
  });
});
const tl = buildTimeline(manifest, 30);
console.log(`timeline: ${(tl.durationMs / 60000).toFixed(1)} min, ${tl.beats.length} beats, ${tl.totalFrames} frames`);

// ID, sceneKey prefix, beatIndex, offsetMs
const SPECS = [
  ['S01a', 'co-question', 0, 2200], ['S01b', 'e6-leverage', 1, 900], ['S01c', 'e4-out', 0, 1400],
  ['S02a', 'co-question', 0, 2400], ['S02b', 'co-deal', 0, 1200], ['S02c', 'e4-out', 0, 1500],
  ['S03', 'co-question', 0, 2800], ['S03b', 'co-question', 0, 3200],
  ['S04a', 'c1-bess', 0, 1500], ['S04b', 'c1-unh', 1, 1500], ['S04c', 'e3-decay', 0, 1200], ['S04d', 'e6-decay', 0, 1000],
  ['S05', 'e1-kill', 0, 1500], ['S05b', 'e4-kill', 0, 1500],
  ['S06', 'e4-mine', 0, 400], ['S06d', 'e4-mine', 0, 1300], ['S06b', 'e1-plan', 0, 2000], ['S06c', 'co-truth', 0, 1500],
  ['S07a', 'co-deal', 0, 1200], ['S07b', 'e3-decay', 0, 1200], ['S07c', 'fw-end', 0, 1500],
  ['S08a', 'c1-gap', 0, 1400], ['S08b', 'c1-unh', 3, 2600], ['S08c', 'c1-survey', 0, 1400],
  ['S09', 'c1-jpm', 0, 1200], ['S09b', 'co-cross', 0, 9000],
  ['S10', 'c1-jpm', 0, 1200], ['S10b', 'e1-why', 0, 1200],
  ['S11', 'fw-question', 0, 1000], ['S11b', 'fw-question', 0, 3000],
  ['F12a', 'co-cross', 0, 300], ['F12b', 'co-cross', 0, 1000],
  ['F13', 'co-cross', 0, 1800], ['F14', 'co-cross', 0, 11200], ['F14b', 'co-cross', 0, 12600],
  ['F15', 'c1-unh', 3, 2600], ['F15x', 'c1-unh', 2, 2600], ['F16', 'c1-unh', 4, 1500],
  ['F17', 'fw-close', 0, 1800], ['F17b', 'co-truth', 0, 2200],
  ['F18', 'co-deal', 0, 1200], ['F19', 'fw-disclaimer', 0, 1200],
  ['F20', 'c1-tax', 2, 2600],
  ['F21', 'c1-bess', 0, 1500],
  ['F22', 'c1-survey', 0, 1400],
  ['F23', 'e4-deal', 0, 1200], ['F23x', 'e4-deal', 0, 3200],
  ['F24', 'e4-collar', 0, 1500], ['F24b', 'e4-collar', 1, 1500],
  ['F25', 'e4-path', 0, 1500],
  ['F26', 'e4-mine', 0, 1200], ['F26b', 'e4-mine', 0, 3600],
  ['F28', 'e1-kill', 0, 1500], ['F28b', 'e4-kill', 0, 1200],
  ['F29', 'e4-out', 0, 1200], ['F29b', 'e4-out', 0, 1800], ['F29c', 'fw-like', 0, 1500],
  ['F30', 'fw-table', 0, 1500],
  ['F31', 'fw-sequence', 0, 1500],
  ['F32', 'fw-comment', 0, 1200],
  ['F33', 'fw-like', 0, 1500],
  ['F34', 'fw-end', 0, 1500],
  ['F35', 'e1-plan', 0, 1200], ['F35b', 'e1-plan', 0, 2600],
  ['F36', 'e2-lock', 0, 1500], ['F36b', 'e2-lock', 1, 1500],
  ['F37', 'e3-explode', 0, 1400],
  ['F38', 'e3-decay', 0, 1200], ['F38b', 'e6-decay', 0, 1000],
  ['F39', 'e3-napkin', 0, 1300],
  ['F40', 'e2-pool', 0, 1200],
  ['F42', 'e6-leverage', 0, 800],
  ['F43', 'e5-traps', 0, 1200], ['F43b', 'e5-obbba', 0, 1200],
  ['F44', 'e5-flow', 0, 1200],
  ['U5a', 'e1-kill', 0, 1500], ['U5b', 'c1-bess', 0, 1500], ['U5c', 'c1-survey', 0, 1400],
  ['U5d', 'e2-lock', 0, 1500], ['U5e', 'c1-jpm', 0, 1200], ['U5f', 'e3-explode', 0, 1400],
  ['U8c', 'e4-out', 0, 1800],
  ['CARD1', 'card', 2, 800], ['CARD2', 'card', 3, 800],
];

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
const OPTS = { captions: 'karaoke', channelName: 'The Data Desk', nextVideoTitle: 'The Zero-Cost Collar, Explained in 12 Minutes', watermark: true, progressBar: true };

let n = 0;
for (const [id, key, idx, off] of SPECS) {
  if (key === 'card') {
    const cc = tl.chapterCards[Math.min(idx, tl.chapterCards.length - 1)];
    if (!cc) { console.log('no card', idx); continue; }
    const t = Math.min(cc.startMs + off, cc.endMs - 60);
    drawFrame(ctx, tl, t, OPTS);
    fs.writeFileSync(path.join(OUT, `${TAG}_${id}_chaptercard__${off}.png`), canvas.toBuffer('image/png'));
    n++; continue;
  }
  const matches = tl.beats.filter((b) => String(b.beat.scene.sceneKey || '').startsWith(key));
  const b = matches[idx];
  if (!b) { console.log(`SKIP ${id}: no beat for ${key}#${idx}`); continue; }
  const dur = Math.max(300, b.endMs - b.startMs);
  const t = Math.min(b.startMs + Math.min(off, dur - 80), tl.durationMs - 100);
  drawFrame(ctx, tl, t, OPTS);
  fs.writeFileSync(path.join(OUT, `${TAG}_${id}_${key}__${off}.png`), canvas.toBuffer('image/png'));
  n++;
}
console.log(`rendered ${n} frames -> ${OUT}`);
