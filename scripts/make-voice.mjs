/**
 * make-voice — F-47/F-49 (audit): synthesize the film's VO with the free
 * Edge-TTS engine the studio already uses (src/lib/server/tts-service.ts),
 * keyed by the same line ids the render pipeline uses.
 *
 * Two-stage workflow on Kaggle:
 *   1) node scripts/render-kaggle.mjs --cut first --plan-only
 *        → writes .render-check-build/voice-placement.json (key, text)
 *   2) node scripts/make-voice.mjs --placements <that file> --out audio
 *        → audio/<key>.mp3 + audio/durations.json  (resumable, cached on disk)
 *   3) node scripts/render-kaggle.mjs --cut first --audio-dir audio --out film.mp4
 *        → rebuilds the timeline on REAL durations (F-49) and muxes (F-47).
 *
 * Free tools only; needs network for synthesis (Edge-TTS web service).
 */
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d = undefined) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const PLACEMENTS = arg('placements', path.join(REPO, '.render-check-build', 'voice-placement.json'));
const OUT_DIR = arg('out', path.join(REPO, 'audio'));
const VOICE = arg('voice', 'en-US-AndrewMultilingualNeural');
const RATE = Number(arg('rate', -4)); // studio default: -4% for narrator gravitas
const CONCURRENCY = Number(arg('concurrency', 3));

if (!fs.existsSync(PLACEMENTS)) {
  console.error('make-voice: placements file missing — run render-kaggle.mjs --plan-only first.');
  process.exit(1);
}
const placements = JSON.parse(fs.readFileSync(PLACEMENTS, 'utf8')).filter((p) => p.text && p.text.trim());
fs.mkdirSync(OUT_DIR, { recursive: true });

let EdgeTTS;
try {
  const mod = await import('@andresaya/edge-tts');
  EdgeTTS = mod.EdgeTTS || mod.default?.EdgeTTS;
  if (!EdgeTTS) throw new Error('EdgeTTS export not found');
} catch (e) {
  console.error('make-voice: @andresaya/edge-tts is not installed in this environment.');
  console.error('On Kaggle: npm install --no-save @andresaya/edge-tts, then re-run this script.');
  process.exit(1);
}

const durations = fs.existsSync(path.join(OUT_DIR, 'durations.json'))
  ? JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'durations.json'), 'utf8')) : {};

function probeMs(file) {
  try {
    const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1', file], { encoding: 'utf8' });
    return Math.round(parseFloat(out.trim()) * 1000);
  } catch { return 0; }
}

let done = 0;
const todo = placements.filter((p) => !fs.existsSync(path.join(OUT_DIR, `${p.key}.mp3`)));
console.log(`make-voice: ${todo.length}/${placements.length} lines to synthesize (${VOICE}, rate ${RATE}%)`);

async function synth(p) {
  const file = path.join(OUT_DIR, `${p.key}.mp3`);
  const tts = new EdgeTTS();
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await tts.generate(p.text, VOICE, { rate: RATE, pitch: 0, volume: 0, outputFormat: 'audio-24khz-48kbitrate-mono-mp3', timeout: 90000 });
      const audio = Buffer.from(r.audio);
      if (audio.length < 512) throw new Error('audio too small');
      fs.writeFileSync(file, audio);
      durations[p.key] = probeMs(file);
      return;
    } catch (e) {
      if (attempt === 3) { console.error(`make-voice: FAILED ${p.key}: ${e.message}`); return; }
      await new Promise((res) => setTimeout(res, 400 * attempt));
    }
  }
}

let idx = 0;
async function worker() {
  while (idx < todo.length) {
    const p = todo[idx++];
    await synth(p);
    done++;
    if (done % 10 === 0) console.log(`make-voice: ${done}/${todo.length}`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
fs.writeFileSync(path.join(OUT_DIR, 'durations.json'), JSON.stringify(durations, null, 1));
console.log(`make-voice: complete — ${Object.keys(durations).length} durations in ${path.join(OUT_DIR, 'durations.json')}`);
