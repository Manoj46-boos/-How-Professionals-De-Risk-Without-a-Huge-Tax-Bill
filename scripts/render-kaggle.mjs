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
import { spawnSync, execSync, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { buildCutTimeline } from './rebase-timeline.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const arg = (n, d = undefined) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
// U9 (Frame Quality Review Part 3): the FIRST_UPLOAD_CUT is the default
// shipping cut — retention-per-minute beats total length for a new channel,
// and the 38-minute full cut is the archive release, not the upload.
const CUT = arg('cut', 'first');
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
// U1: the 3D hero-layer frame cache (node-canvas loader + preload; the
// frames come from blender_stickman_3d.py runs — missing frames fall back
// to the shipped 2D scene, so the render never blocks on the 3D layer)
const { setShot3dLoader, preloadShot3d, validateShot3dCoverage, pendingShot3d } = require(path.join(BUILD, 'shot3d.js'));
try {
  const { loadImage } = require('canvas');
  setShot3dLoader((p) => loadImage(p));
  const n3d = preloadShot3d();
  const t3d = Date.now();
  while (pendingShot3d() > 0 && Date.now() - t3d < 30000) await new Promise((r) => setTimeout(r, 60));
  const cov3d = validateShot3dCoverage();
  console.log(`shot3d: ${n3d} plate frames preloaded; coverage ${cov3d.ok ? 'OK' : 'FALLBACK: ' + cov3d.issues.join('; ')}`);
} catch (e3d) { console.log(`shot3d: loader unavailable (${e3d.message}) — 2D only`); }

// 3) the timeline — U1/F-48: built + rebased by the SHARED module
//    (scripts/rebase-timeline.mjs) so render-chunk's frame math matches this
//    meta exactly. Real VO durations (F-49) come from --audio-dir's
//    durations.json; without them the deterministic estimator keeps the same
//    beat structure and word-sync grammar.
// K1 (premium review — NEVER SHIP A SILENT MASTER): audio defaults ON. The
// voice cache dir 'audio' is the pipeline's standard location; a render
// without --audio-dir is a QA render, not an upload master — the mux step
// below now runs by default and the final file is verified to carry an
// audio stream before the script reports success.
// Benchmark: report Part 3 U3; the upload guard (encode-upload.sh) already
// refuses silent masters — the render path stops producing them.
const AUDIO_DIR = arg('audio-dir', 'audio');
// Q3 FIX (Visual Review Part 2 — THE BOOTSTRAP DEAD END): the audio-dir gate
// used to run BEFORE the --plan-only branch, so the documented first-run
// sequence (plan-only → make-voice → render) failed on a clean checkout
// before it could emit voice-placement.json. plan-only now runs without an
// audio dir (the estimator timeline builds fine); the gate still stops any
// render/mix that would ship a silent master.
const PLAN_ONLY = process.argv.includes('--plan-only');
// absolute --audio-dir paths resolve as given (relative paths stay
// repo-relative) — the Kaggle recipe mounts /kaggle/working/audio
const audioDirOk = !!AUDIO_DIR && fs.existsSync(path.isAbsolute(AUDIO_DIR) ? AUDIO_DIR : path.join(REPO, AUDIO_DIR));
if (PLAN_ONLY || audioDirOk) {
  // fall through — plan-only needs no audio; a real render needs the gate below
} else {
  console.error(`render-kaggle: --audio-dir "${AUDIO_DIR}" does not exist — run make-voice first (no silent masters ship).`);
  process.exit(2);
}
const { tl, placements } = buildCutTimeline({ buildDir: BUILD, cut: CUT, audioDir: audioDirOk ? AUDIO_DIR : null });
fs.writeFileSync(path.join(BUILD, 'voice-placement.json'), JSON.stringify(placements, null, 1));

// Q4 FIX (Visual Review Part 2 — ESTIMATOR NUMBERS SHIP AS FACTS): the
// README/docs cite estimator timeline lengths; the shipped master runs on
// REAL voiceover durations. Compute the drift here, log it, and warn above
// 3% so chapter timestamps in the upload kit can never silently drift.
{
  const est = buildCutTimeline({ buildDir: BUILD, cut: CUT, audioDir: null });
  const drift = Math.abs(est.tl.durationMs - tl.durationMs) / Math.max(1, est.tl.durationMs);
  console.log(`duration drift estimator→real: ${(drift * 100).toFixed(2)}% (est ${(est.tl.durationMs / 60000).toFixed(2)} min, real ${(tl.durationMs / 60000).toFixed(2)} min)`);
  if (drift > 0.03) console.warn(`WARNING: duration drift ${(drift * 100).toFixed(1)}% > 3% — update published runtimes/chapter timestamps.`);
}

// U1/U7 (premium review — THE SOUNDTRACK CLOCK): the mix step needs the same
// event times the visuals use — chapter spans (per-chapter bed moods),
// scene-change ticks, data-landing dings and the hook crossing (riser).
// Dump them here so mix-audio.mjs never re-derives timeline math.
{
  const crossingBeat = tl.beats.find((b) => b.beat?.scene?.type === 'crossChart'
    && ['hook', 'cross-marked', 'delta'].includes(String(b.beat.scene.mode || '')));
  // F-37 / U5 (premium visual review — THE HERO NUMBER GETS ITS OWN SOUND):
  // the verdict beats ($100B crossing verdict, $3.7M count-up) landed on the
  // same generic ding as any bar chart. Their times ship separately so the
  // mixer can fire the two-note LEDGER-MOTIF sting instead of the ding.
  const verdictBeats = (tl.beats || []).filter((b) => b.beat?.scene?.type === 'statCards'
    || (b.beat?.scene?.type === 'crossChart' && ['hook', 'delta'].includes(String(b.beat.scene.mode || ''))));
  const events = {
    durationMs: tl.durationMs,
    chapters: tl.chapters || [],
    cutTimes: tl.cutTimes || [],
    dataDingTimes: tl.dataDingTimes || [],
    verdictMs: verdictBeats.map((b) => b.startMs + 1200),
    crossingMs: crossingBeat ? crossingBeat.startMs + 1200 : null,
    sceneTypes: (tl.beats || []).map((b) => ({ t: b.startMs, type: b.beat?.scene?.type, key: b.beat?.scene?.sceneKey })),
  };
  fs.writeFileSync(path.join(BUILD, 'audio-events.json'), JSON.stringify(events, null, 1));
}

if (PLAN_ONLY) {
  const missing = placements.filter((p) => !(AUDIO_DIR && (fs.existsSync(path.join(AUDIO_DIR, p.key + '.mp3')) || fs.existsSync(path.join(AUDIO_DIR, p.key + '.wav')))));
  console.log(`plan-only: ${placements.length} lines (${missing.length} missing audio files) → ${path.join(BUILD, 'voice-placement.json')}`);
  if (missing.length) console.log(`next: node scripts/make-voice.mjs --placements ${path.join(BUILD, 'voice-placement.json')} --out ${AUDIO_DIR || 'audio'}`);
  process.exit(0);
}
const FPS = 30;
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
  // F-31: a part mp4 alone is NOT proof of completion — a killed process can
  // leave a >4KB partial file that then poisons the lossless concat. The
  // parent writes a .done marker only after render-chunk exits 0; resume
  // skips a chunk only when BOTH the part and its marker exist.
  const doneMarker = part + '.done';
  if (fs.existsSync(part) && fs.existsSync(doneMarker) && fs.statSync(part).size > 4096) continue; // resume: finished chunk
  if (fs.existsSync(part) && !fs.existsSync(doneMarker)) {
    console.log(`chunk ${c0}-${c1}: stale partial (${fs.statSync(part).size}B, no .done) — re-rendering`);
    fs.rmSync(part, { force: true });
  }
  const r = spawnSync('node', [path.join(REPO, 'scripts', 'render-chunk.mjs'),
    '--from', String(c0), '--to', String(c1), '--out', part, '--cut', CUT,
    ...(AUDIO_DIR ? ['--audio-dir', AUDIO_DIR] : []),
    ...(SECONDS ? ['--seconds', String(SECONDS)] : []),
    ...(process.argv.includes('--guard') ? ['--guard'] : [])], { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`chunk ${c0}-${c1} failed (exit ${r.status}); re-run the same command to resume.`);
    process.exit(r.status ?? 1);
  }
  fs.writeFileSync(doneMarker, `${c0}-${c1} ok ${fs.statSync(part).size}B\n`);
}
console.log(`chunks done in ${((Date.now() - t0) / 60000).toFixed(1)} min — concatenating`);
const list = path.join(tmp, 'concat.txt');
fs.writeFileSync(list, fs.readdirSync(tmp).filter((f) => /^part-\d+\.mp4$/.test(f)).sort()
  .map((f) => `file '${path.join(tmp, f)}'`).join('\n') + '\n');
execSync(`ffmpeg -y -f concat -safe 0 -i "${list}" -c copy "${OUT}"`, { stdio: 'inherit' });
console.log(`done: ${OUT} in ${((Date.now() - t0) / 60000).toFixed(1)} min (${totalFrames} frames, ${Math.ceil(totalFrames / CHUNK_FRAMES)} chunks)`);

// F-47/U2: the headless master is VIDEO-ONLY by construction — mux the VO
// (and optional bed) whenever an audio dir is provided; otherwise stop short
// of pretending the file is upload-ready.
if (AUDIO_DIR) {
  const hasVoice = (p) => fs.existsSync(path.join(AUDIO_DIR, p.key + '.mp3')) || fs.existsSync(path.join(AUDIO_DIR, p.key + '.wav'));
  // F-40: TTS lines can fail transiently (network). The pipeline retries the
  // synthesis pass once in-line before refusing — a Kaggle session must not
  // burn hours of rendering and then die at mix time for a 30s retry.
  let missing = placements.filter((p) => !hasVoice(p));
  if (missing.length) {
    console.log(`voice: ${missing.length}/${placements.length} lines missing — retrying synthesis once (make-voice)...`);
    const retry = spawnSync('node', [path.join(REPO, 'scripts', 'make-voice.mjs'),
      '--placements', path.join(BUILD, 'voice-placement.json'), '--out', AUDIO_DIR],
      { stdio: 'inherit', cwd: REPO });
    missing = placements.filter((p) => !hasVoice(p));
    if (retry.status !== 0 && missing.length) {
      console.error(`voice retry exited ${retry.status} with ${missing.length} lines still missing.`);
    }
  }
  if (missing.length) {
    console.error(`FATAL: ${missing.length}/${placements.length} voice lines have no TTS file after retry: ${missing.slice(0, 6).map((p) => p.key).join(', ')}…`);
    console.error('Refusing to continue — an incomplete master would ship silent gaps. Re-run this command.');
    process.exit(1);
  }
  execFileSync('node', [path.join(REPO, 'scripts', 'mix-audio.mjs'),
    '--video', OUT, '--audio-dir', AUDIO_DIR,
    '--placements', path.join(BUILD, 'voice-placement.json'),
    '--out', OUT.replace(/\.mp4$/, '-final.mp4')], { stdio: 'inherit', cwd: REPO });
  // K1: verify the final master actually carries an audio stream — the mix
  // step's success is not self-evident (ffprobe check, same rule the
  // upload guard enforces).
  const FINAL = OUT.replace(/\.mp4$/, '-final.mp4');
  const nAudio = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a',
    '-show_entries', 'stream=index', '-of', 'csv=p=0', FINAL]).toString().trim().length;
  if (!nAudio) {
    console.error(`FATAL: ${FINAL} has NO audio stream after the mix — refusing to report success.`);
    process.exit(3);
  }
  console.log(`audio verified on ${FINAL}`);
  console.log(`next: hf upload <repo-id> ${FINAL} film.mp4`);
} else {
  // F-32: the no-audio timeline is built on the estimator; the shipped master
  // (built with real TTS durations) runs LONGER. Name both numbers so QA on a
  // video-only master never measures a different film than ships.
  console.warn(`WARNING: headless master is VIDEO-ONLY and built on the ESTIMATOR timeline (${(tl.durationMs / 60000).toFixed(1)} min for the ${CUT} cut).`);
  console.warn('The shipped master is built on REAL TTS durations and runs LONGER — QA measured on this file is not QA of the upload.');
  console.warn('For the upload master:');
  console.warn('  node scripts/render-kaggle.mjs --cut first --plan-only');
  console.warn('  node scripts/make-voice.mjs --placements .render-check-build/voice-placement.json --out audio');
  console.warn('  node scripts/render-kaggle.mjs --cut first --audio-dir audio --out film.mp4');
}

// ── U7 (audit report — THE CAPTION-BAND LAW, MECHANICAL): --gate sweeps the
// whole rendered cut with the collision guard after the concat and FAILS the
// build on any caption-pill / fixed-furniture violation (exit 1). Declared
// figure-vs-plot contact staging is not a gate failure.
// U-12 (QC report Part 3 — THE 8-SECOND NOVELTY CLOCK AS A BUILD GATE):
// the retention research (AIR 2025: median 38% at 3-5 min) puts the mid-film
// cliff where this film's long groups live; the novelty audit fails any
// group whose sampled windows share fewer than two changed elements. Wired
// into the --gate chain beside the collision and feed gates.
if (process.argv.includes('--gate') && fs.existsSync(path.join(REPO, 'tools', 'novelty-audit.mjs'))) {
  console.log('gate: novelty audit (8s windows, >=2 changed elements)...');
  const rNov = spawnSync('node', [path.join(REPO, 'tools', 'novelty-audit.mjs'), BUILD, CUT], { stdio: 'inherit', cwd: REPO, env: process.env });
  if (rNov.status !== 0) {
    console.error('NOVELTY GATE FAILED — a group holds <2 changed elements per 8s window. Fix before shipping.');
    process.exit(1);
  }
  console.log('novelty gate passed.');
}
if (process.argv.includes('--gate')) {
  console.log('gate: sweeping the cut with the collision guard...');
  const rGate = spawnSync('node', [path.join(REPO, 'scripts', 'render-gate.mjs'), BUILD, CUT], { stdio: 'inherit', cwd: REPO, env: process.env });
  if (rGate.status !== 0) {
    console.error('GATE FAILED — caption-band / fixed-furniture violations above. Fix before shipping.');
    process.exit(1);
  }
  console.log('gate passed.');
  // U10 (visual audit Part 3 — THE 320PX GATE AS A BUILD BLOCKER): the feed
  // gate joins the render-time chain — the cut's representative frames must
  // pass the 320px twin checks (named character, readable number, one
  // bright + one dark mass) or the build fails before upload.
  console.log('gate: 320px feed twin...');
  const fGate = spawnSync('node', [path.join(REPO, 'tools', 'feed-gate.mjs')], { stdio: 'inherit', cwd: REPO, env: process.env });
  if (fGate.status !== 0) {
    console.error('FEED GATE FAILED — the 320px twin checks above. Fix before shipping.');
    process.exit(1);
  }
  console.log('feed gate passed.');
}
