/**
 * render-chunk — A2 (audit): renders frames [from, to) of the timeline into
 * one MP4 part with the A1-corrected BGRA pipe. Invoked by render-kaggle.mjs
 * once per ~90 s of film; deterministic, so every process rebuilds the exact
 * same timeline and the parts concatenate seamlessly with -c copy.
 *
 * The bgra pix_fmt is the A1 fix: node-canvas toBuffer('raw') emits BGRA
 * (cairo ARGB32, 4 bytes/px — byte-verified). Declaring rgb24 sheared every
 * frame into a tiled smear.
 */
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildCutTimeline } from './rebase-timeline.mjs';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const arg = (n, d = undefined) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const FROM = Number(arg('from', 0));
const TO = Number(arg('to', 0));
const OUT = arg('out', path.join(REPO, 'chunk.mp4'));
const CUT = arg('cut', 'full');

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  console.error('render-chunk: engine not compiled — run render-kaggle.mjs first (it compiles the engine)');
  process.exit(1);
}
for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT, FIRST_UPLOAD_CUT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
// U1: the 3D hero-layer frame cache (same contract as render-kaggle.mjs)
const { setShot3dLoader, preloadShot3d } = require(path.join(BUILD, 'shot3d.js'));
try {
  const { loadImage } = require('canvas');
  setShot3dLoader((p) => loadImage(p));
  const n3d = preloadShot3d();
  const t3d = Date.now();
  while (pendingShot3d() > 0 && Date.now() - t3d < 30000) await new Promise((r) => setTimeout(r, 60));
  console.log(`shot3d: ${n3d} plate frames preloaded`);
} catch (e3d) { console.log(`shot3d: loader unavailable — 2D only`); }

// U1/F-48: identical timeline construction + rebase as render-kaggle.mjs —
// one shared module so chunk frame math can never diverge from the meta.
function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const AUDIO_DIR = arg('audio-dir', null);
const { tl } = buildCutTimeline({ buildDir: BUILD, cut: CUT, audioDir: AUDIO_DIR });
const FPS = 30;

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');

// U13 (Frame Quality Review — CI-READY DEFECT LIST): --guard enables the
// collision guard for this chunk and writes violations.json next to the
// chunk — a Kaggle run then ships a machine-readable defect list alongside
// the video (the harness reads the same shape).
const GUARD = process.argv.includes('--guard');
let guardViolations = [];
if (GUARD) {
  const col = require(path.join(BUILD, 'collision.js'));
  col.collisionGuard.enabled = true;
}
const OPTS = {
  captions: 'karaoke', channelName: 'The Data Desk',
  nextVideoTitle: 'The Zero-Cost Collar, Explained in 12 Minutes',
  watermark: true, progressBar: true,
};

// A1: the pipe declares what the buffer actually is — BGRA.
const ff = spawn('ffmpeg', [
  '-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', '1920x1080', '-r', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-maxrate', '14M', '-bufsize', '14M',
  '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', OUT,
], { stdio: ['pipe', 'inherit', 'inherit'] });

const t0 = Date.now();
// P2-3 (upgrade report — RENDER ROBUSTNESS): the write loop ignored pipe
// backpressure; under memory pressure node accumulated multi-GB of queued
// frames and the OOM killer took the chunk down mid-run (verified in the
// review sandbox: node killed at 3.0GB RSS, ffmpeg received a truncated
// frame). The loop is now backpressure-safe: on a full pipe it awaits
// 'drain' before drawing the next frame. Scrub-safe — frame math is
// unchanged; only the pipe pacing differs.
async function main() {
  for (let f = FROM; f < TO; f++) {
    drawFrame(ctx, tl, (f / FPS) * 1000, OPTS);
    if (GUARD) {
      const col = require(path.join(BUILD, 'collision.js'));
      if (col.collisionGuard.violations && col.collisionGuard.violations.length) {
        guardViolations.push(...col.collisionGuard.violations);
      }
    }
    const buf = canvas.toBuffer('raw');
    if (!ff.stdin.write(buf)) {
      await new Promise((res) => ff.stdin.once('drain', res));
    }
    if (f % 3000 === 0) {
      const done = f - FROM + 1;
      const fps = done / Math.max(1, (Date.now() - t0) / 1000);
      console.log(`chunk ${FROM}-${TO}: frame ${f} · ${fps.toFixed(1)} fps · eta ${((TO - f) / Math.max(fps, 0.1) / 60).toFixed(0)} min`);
    }
  }
  ff.stdin.end();
  // U10 (Part 3 upgrade — SHIP NOTHING BROKEN): a scene drawer that throws
  // renders an empty champagne room with VO over it — silently, because the
  // error was only counted, never fatal. The chunk now FAILS (exit 3) when
  // any scene threw during its frames, listing the scenes; render-kaggle's
  // chunk loop treats any non-zero child status as fatal, so a broken film
  // can never reach the concat, the upload or Hugging Face. Benchmark: a
  // no-manual-edit pipeline needs hard gates, not logs (Part 3 U10).
  const { sceneRenderErrors } = require(path.join(BUILD, 'director.js'));
  if (sceneRenderErrors.length) {
    console.error(`SCENE ERRORS in chunk ${FROM}-${TO} (${sceneRenderErrors.length}):`);
    for (const e of sceneRenderErrors) console.error(`  - ${e.scene}: ${e.message}`);
    ff.kill('SIGKILL');
    process.exit(3);
  }
}
main().catch((err) => { console.error('chunk pipe error:', err.message); process.exit(1); });
ff.on('close', (code) => {
  console.log(`chunk ${FROM}-${TO}: ${TO - FROM} frames in ${((Date.now() - t0) / 60000).toFixed(1)} min → ${OUT} (exit ${code})`);
  process.exit(code === 0 ? 0 : 1);
});

if (GUARD) {
  const vout = OUT.replace(/\.mp4$/, '.violations.json');
  fs.writeFileSync(vout, JSON.stringify({ chunk: OUT, count: guardViolations.length, violations: guardViolations.slice(0, 4000) }, null, 1));
  console.log(`guard: ${guardViolations.length} violations -> ${vout}`);
}
