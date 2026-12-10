/**
 * mix-audio — F-47/U2 (audit): give the headless master a real soundtrack.
 *
 * render-kaggle.mjs writes BUILD/voice-placement.json (key, text, startMs,
 * durMs) while building the (rebased) timeline. This script places the TTS
 * audio files on that clock, optionally mixes a music bed with VO sidechain
 * ducking, and muxes the result onto the rendered video with -c:v copy
 * (no re-encode, no generation loss).
 *
 * Usage:
 *   node scripts/mix-audio.mjs --video film.mp4 --audio-dir audio \
 *        --placements .render-check-build/voice-placement.json --out film-final.mp4
 *
 * Expects <audio-dir>/<key>.mp3 (or .wav) — produced by scripts/make-voice.mjs.
 * Optional <audio-dir>/bed.wav = underscore; ducked under the VO automatically.
 * Free tools only (ffmpeg); runs unchanged on Kaggle CPU.
 */
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d = undefined) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const VIDEO = arg('video');
const AUDIO_DIR = arg('audio-dir');
const PLACEMENTS = arg('placements');
const OUT = arg('out', VIDEO.replace(/\.mp4$/, '-final.mp4'));
const BED_LEVEL = Number(arg('bed-level', 0.16));

if (!VIDEO || !AUDIO_DIR || !PLACEMENTS || !fs.existsSync(VIDEO)) {
  console.error('mix-audio: need --video <file> --audio-dir <dir> --placements <json>');
  process.exit(1);
}
const placements = JSON.parse(fs.readFileSync(PLACEMENTS, 'utf8'));
const pick = (key) => {
  for (const ext of ['.mp3', '.wav']) { const f = path.join(AUDIO_DIR, key + ext); if (fs.existsSync(f)) return f; }
  return null;
};
const items = placements
  .map((p) => ({ ...p, file: pick(p.key) }))
  .filter((p) => p.file && (p.startMs != null));
if (!items.length) {
  console.error('mix-audio: no voice files found in ' + AUDIO_DIR + ' — nothing to mux.');
  process.exit(2);
}
console.log(`mix-audio: ${items.length} voice lines, bed=${fs.existsSync(path.join(AUDIO_DIR, 'bed.wav')) ? 'yes' : 'no'}`);

const tmp = path.join(path.dirname(OUT), `.mix-${path.basename(OUT, '.mp4')}`);
fs.mkdirSync(tmp, { recursive: true });

// Progressive VO mix (Kaggle-safe memory): batches of 48 amix inputs per pass.
// Pass 0 builds each line as its own stereo WAV; then pairwise fold.
function run(args) { execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' }); }

// stage 1: each line → delayed stereo wav
const lineWavs = [];
items.forEach((p, i) => {
  const outW = path.join(tmp, `v${String(i).padStart(4, '0')}.wav`);
  if (fs.existsSync(outW) && fs.statSync(outW).size > 4096) { lineWavs.push(outW); return; } // resume
  run(['-i', p.file, '-af',
    `aresample=48000,aformat=sample_fmts=fltp,adelay=${Math.max(0, Math.round(p.startMs))}:all=1,pan=stereo|c0=c0|c1=c1`,
    '-ac', '2', outW]);
  lineWavs.push(outW);
});

// stage 2: fold in groups (amix normalize=0 keeps levels; dropout_transition=0
// keeps gain stable as streams end)
let acc = null;
const GROUP = 48;
for (let g0 = 0; g0 < lineWavs.length; g0 += GROUP) {
  const group = lineWavs.slice(g0, g0 + GROUP);
  if (acc === null) { acc = group.length === 1 ? group[0] : concatMix(group, path.join(tmp, `acc${g0}.wav`)); continue; }
  acc = concatMix([acc, ...group], path.join(tmp, `acc${g0}.wav`));
}
function concatMix(files, out) {
  const inputs = files.flatMap((f) => ['-i', f]);
  const fc = files.map((_, i) => `[${i}:a]`).join('') + `amix=inputs=${files.length}:normalize=0:dropout_transition=0[a]`;
  run([...inputs, '-filter_complex', fc, '-map', '[a]', '-ac', '2', out]);
  return out;
}
if (acc === null) { console.error('mix-audio: no audio'); process.exit(2); }

// stage 3: optional bed with VO sidechain ducking, then mux
let sound = acc;
if (fs.existsSync(path.join(AUDIO_DIR, 'bed.wav'))) {
  sound = path.join(tmp, 'vo+bed.wav');
  run(['-i', path.join(AUDIO_DIR, 'bed.wav'), '-i', acc, '-filter_complex',
    `[0:a]volume=${BED_LEVEL}[bg];[bg][1:a]sidechaincompress=threshold=0.03:ratio=6:attack=120:release=600[m]`,
    '-map', '[m]', '-ac', '2', sound]);
}

run(['-i', VIDEO, '-i', sound, '-map', '0:v:0', '-map', '1:a:0',
  '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', OUT]);
console.log(`mix-audio: wrote ${OUT} (${fs.statSync(OUT).size} bytes, ${items.length} lines)`);
