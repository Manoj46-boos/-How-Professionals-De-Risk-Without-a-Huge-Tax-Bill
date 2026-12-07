/**
 * QA3 — full-timeline error sweep: draws every Nth frame of the whole film
 * and reports any scene-render errors (the director logs them). Proves all
 * 189 beats draw without exceptions after the upgrade.
 * Usage: node scripts/qa-sweep.mjs [--stride 6]
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? Number(process.argv[i + 1]) : d; };
const STRIDE = arg('stride', 6);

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
// capture the director's error log
const errors = [];
const origErr = console.error;
console.error = (...a) => { const s = a.join(' '); if (s.includes('scene render error')) errors.push(s); };

// use a small canvas — the sweep checks for thrown errors, not pixels
const canvas = createCanvas(960, 540);
const ctx = canvas.getContext('2d');
const OPTS = { captions: 'karaoke', channelName: 'The Data Desk', nextVideoTitle: 'x', watermark: true, progressBar: true };
const total = Math.floor(tl.totalFrames / STRIDE);
const t0 = Date.now();
let drawn = 0;
for (let f = 0; f < tl.totalFrames; f += STRIDE) {
  drawFrame(ctx, tl, (f / FPS) * 1000, OPTS);
  drawn++;
  if (drawn % 1500 === 0) console.log(`sweep ${drawn}/${total} · rss ${(process.memoryUsage().rss / 1e6).toFixed(0)}MB`);
}
console.error = origErr;
const mins = (Date.now() - t0) / 60000;
console.log(`SWEEP DONE: ${drawn} frames (stride ${STRIDE}, covers ${(tl.durationMs / 60000).toFixed(1)} min of film) in ${mins.toFixed(1)} min`);
console.log(`scene-render errors: ${errors.length}`);
errors.slice(0, 10).forEach((e) => console.log('  ', e));
fs.writeFileSync(path.join(REPO, 'qa-sweep-result.json'), JSON.stringify({ drawn, stride: STRIDE, errors, minutes: mins }, null, 2));
process.exit(errors.length ? 1 : 0);
