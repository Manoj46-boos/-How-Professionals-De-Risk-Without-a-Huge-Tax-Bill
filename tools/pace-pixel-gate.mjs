#!/usr/bin/env node
/**
 * pace-pixel-gate — U10 (Part 3 upgrade): a declared pace event must change
 * PIXELS, not just exist in the beat's events array (the review's
 * "pace theatre" conviction: the gate passed, the frame didn't move).
 *
 * For every beat that declares scene `events`, this gate renders the frame
 * 100ms BEFORE each event and 220ms AFTER it (compiled engine, node-canvas)
 * and diffs downscaled luminance. An event whose mean |diff| is below the
 * perceptual floor (0.5/255; calibrated on a single card-highlight swap ~0.7) fails the build — the event is declared but
 * nothing on screen moves.
 *
 * Run: node tools/pace-pixel-gate.mjs [--cut first] [--max-events 24]
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const CUT = arg('cut', 'first');
const MAX_EVENTS = Number(arg('max-events', 24));

for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const require = createRequire(import.meta.url);
const { SCRIPT, FIRST_UPLOAD_CUT } = require(path.join(BUILD, 'script-data.js'));
const { buildCutTimeline } = require(path.join(REPO, 'scripts', 'rebase-timeline.mjs'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));

const { tl } = buildCutTimeline({ buildDir: BUILD, cut: CUT, audioDir: null });
const W = 480, H = 270; // the diff runs at 1/16 scale — plenty for a motion check
const a = createCanvas(W, H).getContext('2d');
const b = createCanvas(W, H).getContext('2d');
const OPTS = { captions: 'karaoke', channelName: 'The Data Desk', nextVideoTitle: 'x', watermark: true, progressBar: true };

const lum = (ctx2) => {
  const d = ctx2.getImageData(0, 0, W, H).data;
  const out = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) out[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  return out;
};

const cutIds = new Set(FIRST_UPLOAD_CUT.map((ch) => ch.id));
let checked = 0, failed = 0;
outer:
for (const chapter of SCRIPT) {
  if (CUT === 'first' && !cutIds.has(chapter.id)) continue;
  for (const beat of chapter.beats) {
    const events = (beat.scene && beat.scene.events) || [];
    for (const [evT, label] of events) {
      if (checked >= MAX_EVENTS) break outer;
      // the beat's absolute window comes from the rebased timeline
      const tb = tl.beats.find((x) => x.beat === beat);
      if (!tb) continue;
      const t0 = tb.startMs + Math.max(120, evT - 100);
      const t1 = tb.startMs + evT + 220;
      if (t1 >= tb.endMs) continue;
      drawFrame(a, tl, t0, OPTS); drawFrame(b, tl, t1, OPTS);
      const la = lum(a), lb = lum(b);
      let sum = 0;
      for (let i = 0; i < la.length; i++) sum += Math.abs(la[i] - lb[i]);
      const mean = sum / la.length;
      checked++;
      if (mean < 0.5) {
        failed++;
        console.error(`PACE THEATRE: ${chapter.id}/${beat.scene.sceneKey} event "${label}" @${evT}ms — mean pixel diff ${mean.toFixed(2)} < 0.5`);
      }
    }
  }
}
console.log(`pace-pixel gate: ${checked} declared events checked, ${failed} changed nothing.`);
process.exit(failed > 0 ? 1 : 0);
