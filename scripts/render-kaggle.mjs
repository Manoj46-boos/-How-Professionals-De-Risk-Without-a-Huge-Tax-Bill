/**
 * render-kaggle — U7 (Visual QA report): headless full-film renderer.
 *
 * The studio renders in-browser via WebCodecs, which cannot run on Kaggle.
 * This script compiles the SAME engine, draws every frame with node-canvas,
 * and pipes raw BGRA frames straight into ffmpeg — no intermediate PNGs, no
 * browser.
 *
 * AUDIT FIXES (concentrated-stock-visual-audit, Part 2 A1/A2/A3 + Part 3 U1):
 *   A1 — the raw buffer is BGRA (cairo ARGB32, 4 bytes/px, verified
 *        byte-level). Piping it as rgb24 shears every frame into a tiled
 *        smear; the input pix_fmt must be bgra.
 *   A2 — node-canvas grows ~0.4 MB RSS per frame, so a single process
 *        cannot hold a 71,447-frame film (~26 GB). The render now runs in
 *        resumable CHUNK_SECONDS processes (render-chunk.mjs) concatenated
 *        losslessly with ffmpeg -c copy. A finished chunk is skipped on
 *        re-run, so a recycled Kaggle session resumes where it stopped.
 *   A3 — --cut first keyed its audio manifest to the 4-chapter cut while
 *        buildTimeline() iterates the full SCRIPT, so chapters outside the
 *        cut rendered as 420 ms silent strobes and the "11.4-minute" cut
 *        built at 17.3 min. The manifest is now keyed in SCRIPT space and
 *        beats outside the cut are dropped from the timeline.
 *
 * Usage:
 *   node scripts/render-kaggle.mjs --cut full   --out /kaggle/working/film.mp4
 *   node scripts/render-kaggle.mjs --cut first  --out /kaggle/working/film.mp4
 *   node scripts/render-kaggle.mjs --cut full --seconds 5 --out smoke.mp4
 *
 * Hugging Face upload (after the render):
 *   pip install -q huggingface_hub && HF_TOKEN=… hf upload <repo-id> film.mp4 film.mp4
 * (kept OUT of this script so the render and the upload can run in separate steps)
 */
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const arg = (n, d = undefined) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const CUT = arg('cut', 'full');
const OUT = arg('out', path.join(REPO, 'film.mp4'));
const SECONDS = Number(arg('seconds', 0)); // smoke-test cap (0 = full)
const CHUNK_SECONDS = Number(arg('chunk-seconds', 90)); // A2: ~90 s of film per process
// P2-3 (upgrade report — RENDER ROBUSTNESS): cap V8's heap so memory
// pressure reclaims V8 garbage before the OOM killer takes the process
// (the native canvas buffers live outside this cap; the 90s chunk design
// keeps those bounded).
process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS || '', '--max-old-space-size=2048'].join(' ').trim();

// 1) compile the engine headless (same file list as tools/preview-frames.mjs)
if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'cadence', 'scene-context', 'scene-props', 'scale-law', 'composition', 'stage', 'collision', 'perception',
    'scenes-host', 'scenes-data', 'scenes-text', 'scenes-finance', 'analytics', 'script-data',
    'timeline', 'director', 'thumbnail', 'shorts', 'performances',
  ].filter((f) => fs.existsSync(path.join(REPO, 'src', 'lib', 'engine', f + '.ts')))
    .map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(['node_modules/.bin/tsc', ...files,
    '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
    '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO });
}

// 2) fonts + DOM shims (the engine's only browser touchpoints)
const require = createRequire(import.meta.url);
const { createCanvas, registerFont } = require('canvas');
for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT, FIRST_UPLOAD_CUT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));

// 3) the timeline — with REAL audio the manifest comes from the TTS pass
//    (api/tts caches lines to disk); without network, the deterministic
//    per-word estimate keeps the same beat structure and word-sync grammar.
function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
// A3: the cut is a subset of SCRIPT (script-data builds FIRST_UPLOAD_CUT with
// SCRIPT.filter), so manifest keys are cut-independent and beats outside the
// cut are dropped from the built timeline instead of strobing by unheard.
const cutIds = CUT === 'first' ? new Set(FIRST_UPLOAD_CUT.map((ch) => ch.id)) : null;
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => {
  if (cutIds && !cutIds.has(chapter.id)) return;   // chapters outside the cut: no audio lines
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});
const FPS = 30;
let tl = buildTimeline(manifest, FPS);
// A3: beats carry a chapter index; map indexes → ids from SCRIPT and keep
// only the cut's beats, so the built duration matches the cut's audio.
if (cutIds) {
  const idxToId = SCRIPT.map((ch) => ch.id);
  const kept = tl.beats.filter((b) => cutIds.has(idxToId[b.chapter]));
  const durMs = kept.length ? kept[kept.length - 1].endMs : 0;
  tl = { ...tl, beats: kept, durationMs: durMs, totalFrames: Math.ceil((durMs / 1000) * FPS) };
  // chapter cards / caption lines outside kept beats are harmless (they key off
  // absolute ms); the kept span's own cards land inside it by construction.
}
console.log(`timeline (${CUT} cut): ${(tl.durationMs / 60000).toFixed(1)} min · ${tl.beats.length} beats · ${tl.totalFrames} frames`);
fs.writeFileSync(path.join(BUILD, 'timeline-meta.json'), JSON.stringify({ totalFrames: tl.totalFrames, cut: CUT }));

// 4) A2 — chunked, resumable render: each chunk is an independent
//    render-chunk.mjs process (bgra pipe per A1); chunks are concatenated
//    with -c copy so there is no re-encode and no generation loss.
const totalFrames = SECONDS > 0 ? Math.min(tl.totalFrames, SECONDS * FPS) : tl.totalFrames;
const tmp = path.join(path.dirname(OUT), `.chunks-${path.basename(OUT, '.mp4')}-${CUT}`);
fs.mkdirSync(tmp, { recursive: true });
const CHUNK_FRAMES = Math.max(1, Math.round(CHUNK_SECONDS * FPS));
const t0 = Date.now();
for (let c0 = 0; c0 < totalFrames; c0 += CHUNK_FRAMES) {
  const c1 = Math.min(totalFrames, c0 + CHUNK_FRAMES);
  const part = path.join(tmp, `part-${String(c0).padStart(7, '0')}.mp4`);
  if (fs.existsSync(part) && fs.statSync(part).size > 4096) continue; // resume: finished chunk
  const r = spawnSync('node', [path.join(REPO, 'scripts', 'render-chunk.mjs'),
    '--from', String(c0), '--to', String(c1), '--out', part, '--cut', CUT,
    ...(SECONDS ? ['--seconds', String(SECONDS)] : []),
    ...(process.argv.includes('--guard') ? ['--guard'] : [])], { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`chunk ${c0}-${c1} failed (exit ${r.status}); re-run the same command to resume.`);
    process.exit(r.status ?? 1);
  }
}
console.log(`chunks done in ${((Date.now() - t0) / 60000).toFixed(1)} min — concatenating`);
const list = path.join(tmp, 'concat.txt');
fs.writeFileSync(list, fs.readdirSync(tmp).filter((f) => /^part-\d+\.mp4$/.test(f)).sort()
  .map((f) => `file '${path.join(tmp, f)}'`).join('\n') + '\n');
execSync(`ffmpeg -y -f concat -safe 0 -i "${list}" -c copy "${OUT}"`, { stdio: 'inherit' });
console.log(`done: ${OUT} in ${((Date.now() - t0) / 60000).toFixed(1)} min (${totalFrames} frames, ${Math.ceil(totalFrames / CHUNK_FRAMES)} chunks)`);
console.log('next: scripts/encode-upload.sh ' + OUT + '  # two-pass upload master');
console.log('then: hf upload <repo-id> ' + OUT.replace(/\.mp4$/, '-upload.mp4') + ' film.mp4');
