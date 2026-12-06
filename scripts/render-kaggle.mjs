/**
 * render-kaggle — U7 (Visual QA report): headless full-film renderer.
 *
 * The studio renders in-browser via WebCodecs, which cannot run on Kaggle.
 * This script compiles the SAME engine, draws every frame with node-canvas,
 * and pipes raw RGB frames straight into ffmpeg — no intermediate PNGs, no
 * browser. Runs on Kaggle CPU (2 cores ≈ 6-9 fps at 1080p on this engine —
 * measured, tools/pair-shots.mjs --perf), well inside one session.
 *
 * Usage:
 *   node scripts/render-kaggle.mjs --cut full   --out /kaggle/working/film.mp4
 *   node scripts/render-kaggle.mjs --cut first  --out /kaggle/working/film.mp4
 *   node scripts/render-kaggle.mjs --cut full --seconds 5 --out smoke.mp4   # smoke test
 *   (--cut first = FIRST_UPLOAD_CUT chapters: cold-open, ch1, exit4, framework)
 *
 * Hugging Face upload (after the render):
 *   pip install -q huggingface_hub && HF_TOKEN=… hf upload <repo-id> film.mp4 film.mp4
 * (kept OUT of this script so the render and the upload can run in separate steps)
 */
import path from 'node:path';
import fs from 'node:fs';
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const arg = (n, d = undefined) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const CUT = arg('cut', 'full');
const OUT = arg('out', path.join(REPO, 'film.mp4'));
const SECONDS = Number(arg('seconds', 0)); // smoke-test cap (0 = full)

// 1) compile the engine headless (same file list as tools/preview-frames.mjs)
if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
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

// 2) fonts + DOM shims (the engine's only browser touchpoints)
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

// 3) the timeline — with REAL audio the manifest comes from the TTS pass
//    (api/tts caches lines to disk); without network, the deterministic
//    per-word estimate keeps the same beat structure and word-sync grammar.
function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const script = CUT === 'first' ? FIRST_UPLOAD_CUT : SCRIPT;
const manifest = { lines: {} };
script.forEach((chapter, ci) => chapter.beats.forEach((beat, bi) => {
  splitSentences(beat.vo).forEach((text, si) => {
    const { words, durMs } = estWords(text);
    manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
  });
}));
const FPS = 30;
const tl = buildTimeline(manifest, FPS);
console.log(`timeline (${CUT} cut): ${(tl.durationMs / 60000).toFixed(1)} min · ${tl.beats.length} beats · ${tl.totalFrames} frames`);

// 4) ffmpeg pipe — raw frames in, YouTube-ready MP4 out (the repo's own
//    encode spec: H.264 12 Mbps-class, yuv420p, faststart; the final
//    two-pass polish is scripts/encode-upload.sh).
const ff = spawn('ffmpeg', [
  // X3/U6 (Visual Audit report — THE CHANNEL SWAP): node-canvas
  // toBuffer('raw') emits BGRA, not RGB24 — piping it as rgb24 shipped
  // every Kaggle-rendered film with swapped red/blue channels (the warm
  // champagne paper skewed cold, the gold skewed green). bgra is correct.
  '-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', '1920x1080', '-r', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-maxrate', '14M', '-bufsize', '14M',
  '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', OUT,
], { stdio: ['pipe', 'inherit', 'inherit'] });

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
const OPTS = {
  captions: 'karaoke', channelName: 'The Data Desk',
  nextVideoTitle: 'The Zero-Cost Collar, Explained in 12 Minutes',
  watermark: true, progressBar: true,
};
const totalFrames = SECONDS > 0 ? Math.min(tl.totalFrames, SECONDS * FPS) : tl.totalFrames;
// X4/U6 (Visual Audit report — THE OOM KILL): the old loop wrote one 8.3MB
// buffer per frame and never checked the pipe — x264 drains the 64KB pipe
// far slower than the engine draws, node queued hundreds of buffers, and
// the OOM killer shot the process ~300 frames into a 1080p render
// (exit 137, reproduced in the audit). The loop now awaits 'drain' before
// the next frame: same throughput on fast scenes, bounded memory always.
const drain = () => new Promise((res) => (ff.stdin.writableLength > 0 ? ff.stdin.once('drain', res) : res()));
const t0 = Date.now();
for (let f = 0; f < totalFrames; f++) {
  drawFrame(ctx, tl, (f / FPS) * 1000, OPTS);
  if (!ff.stdin.writable) break;
  ff.stdin.write(canvas.toBuffer('raw'));
  await drain();
  if (f % 3000 === 0) {
    const fps = f / Math.max(1, (Date.now() - t0) / 1000);
    console.log(`frame ${f}/${totalFrames} · ${fps.toFixed(1)} fps · eta ${((totalFrames - f) / Math.max(fps, 0.1) / 60).toFixed(0)} min`);
  }
}
ff.stdin.end();
ff.on('close', (code) => {
  console.log(`done: ${OUT} (${code === 0 ? 'ok' : 'ffmpeg exit ' + code}) in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  console.log('next: scripts/encode-upload.sh ' + OUT + '  # two-pass upload master');
  console.log('then: hf upload <repo-id> ' + OUT.replace(/\.mp4$/, '-upload.mp4') + ' film.mp4');
});
