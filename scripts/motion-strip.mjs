/**
 * Motion strips for the CUT timeline: renders frames at given ms offsets
 * around specific beats into a contact sheet dir.
 * Usage: node scripts/motion-strip.mjs <outDir> <sceneKey>=<offsetMs> ...
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const OUT = process.argv[2] || '/home/z/my-project/work/motion2';
const SPECS = process.argv.slice(3); // e.g. co-question=0,400,800,...
fs.mkdirSync(OUT, { recursive: true });
for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { buildCutTimeline } = require(path.join(REPO, 'scripts', 'rebase-timeline.mjs'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));

const { tl } = buildCutTimeline({ buildDir: BUILD, cut: 'first', audioDir: null });
console.log(`cut timeline: ${(tl.durationMs / 60000).toFixed(2)} min, ${tl.beats.length} beats, ${tl.totalFrames} frames`);
const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
const OPTS = { captions: 'karaoke', channelName: 'The Data Desk', nextVideoTitle: 'The Zero-Cost Collar, Explained', watermark: true, progressBar: true };

for (const spec of SPECS) {
  const [key, offs] = spec.split('=');
  const matches = tl.beats.filter((b) => String(b.beat.scene.sceneKey || '').startsWith(key));
  const b = matches[0];
  if (!b) { console.log('no beat for', key); continue; }
  for (const off of offs.split(',').map(Number)) {
    const t = Math.min(b.startMs + off, b.endMs - 60);
    drawFrame(ctx, tl, t, OPTS);
    fs.writeFileSync(path.join(OUT, `${key}@${off}.png`), canvas.toBuffer('image/png'));
    console.log(`${key}@${off}ms (abs ${(t / 1000).toFixed(1)}s)`);
  }
}
