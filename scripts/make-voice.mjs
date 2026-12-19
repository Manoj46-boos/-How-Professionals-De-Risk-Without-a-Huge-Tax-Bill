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
// U7: real word boundaries per line (see synthTake) — written alongside
// durations.json so rebase-timeline can build word-true karaoke captions.
let wordTimes = fs.existsSync(path.join(OUT_DIR, 'word-times.json'))
  ? JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'word-times.json'), 'utf8')) : {};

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

// F-36 (premium visual review — THE FLAT READ): the voice never emphasized
// the number the frame was highlighting — every sentence arrived at the same
// prosody. Number-bearing segments now synthesize as THREE takes: the lead
// at the house settings, the number itself lifted (+12Hz pitch, -10% rate —
// a stressed, slower read), the tail back at house settings; takes concat
// with a 45ms gap (same voice, same style — no perceptible seam). A line
// without a number keeps the single-take path, byte-identical to before.
const EMPHASIS_RE = /(\$\s?\d[\d,.]*(?:\s?(?:million|billion|trillion|M|B|K))?|\b\d[\d.,]*(?:\s?(?:percent|%|years?|bps|times))?\b|\b(?:a\s+)?[a-z]+(?:-[a-z]+)?(?:\s+point\s+[a-z]+(?:-[a-z]+)?)?(?:\s+(?:hundred|thousand|million|billion|trillion|percent))+\b)/i;
const EMPHASIS_GAP_MS = 45;

async function synthTake(text, pitch, rate, file) {
  const tts = new EdgeTTS();
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      // Q1 FIX (Visual Review Part 2 — THE RUNAWAY STREAM): the live failure
      // — one line's websocket stream never closed and wrote 1.25 GB in five
      // minutes (no timeout honored on the stream, no size cap) — can kill a
      // Kaggle session mid-render. Every take now races a hard 30 s clock and
      // a 5 MB size cap; failures retry with the existing backoff ladder.
      const TIMEOUT_MS = 30000;
      const MAX_BYTES = 5 * 1024 * 1024;
      const r = await Promise.race([
        tts.generate(text, VOICE, { rate, pitch, volume: 0, outputFormat: 'audio-24khz-48kbitrate-mono-mp3', timeout: TIMEOUT_MS }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('take timeout (runaway stream)')), TIMEOUT_MS)),
      ]);
      const audio = Buffer.from(r.audio);
      if (audio.length > MAX_BYTES) throw new Error(`runaway stream: ${audio.length} bytes`);
      if (audio.length < 512) throw new Error('audio too small');
      fs.writeFileSync(file, audio);
      // U7: the neural engine's real word boundaries (offset in 100 ns ticks
      // → ms = /10000), relative to THIS take's start — the caller composes
      // multi-take offsets onto the concatenated file.
      const words = (r.wordBoundaries || []).map((w) => ({
        t: Math.round(w.offset / 10000),
        d: Math.max(40, Math.round(w.duration / 10000)),
        w: w.text,
      }));
      return words;
    } catch (e) {
      if (attempt === 3) throw e;
      // F-40 companion: the Edge service throttles in sliding windows —
      // 400ms backoff burned all three attempts under a 429. Wait out the
      // window: 6s / 14s / 30s.
      await new Promise((res) => setTimeout(res, attempt === 1 ? 6000 : attempt === 2 ? 14000 : 30000));
    }
  }
}

async function synth(p) {
  const file = path.join(OUT_DIR, `${p.key}.mp3`);
  // U8 (Visual Review Part 3 — VOICE IDENTITY): the script's voStyle now
  // maps to delivery. neutral keeps the house -4%; calm/reveal slow further
  // (statement weight), urgent lifts rate, quote warms the pitch — the
  // registers the script marks become audible registers.
  const VOICE_STYLE = {
    neutral: { rate: RATE, pitch: 0 },
    calm: { rate: Math.max(RATE - 3, -10), pitch: 0 },
    urgent: { rate: Math.min(RATE + 6, +2), pitch: 0 },
    reveal: { rate: Math.max(RATE - 5, -12), pitch: 0 },
    quote: { rate: Math.max(RATE - 2, -8), pitch: '+6Hz' },
  };
  const style = VOICE_STYLE[p.voStyle] || VOICE_STYLE.neutral;
  const houseRate = style.rate;
  const m = p.text.match(EMPHASIS_RE);
  if (!m || m.index === undefined || m[0].length < 2) {
    // single take (the shipped path)
    try {
      const words = await synthTake(p.text, style.pitch, houseRate, file);
      durations[p.key] = probeMs(file);
      wordTimes[p.key] = words;
      return;
    } catch (e) {
      console.error(`make-voice: FAILED ${p.key}: ${e.message}`);
      return;
    }
  }
  try {
    const pre = p.text.slice(0, m.index).trim();
    const num = m[0].trim();
    const post = p.text.slice(m.index + m[0].length).trim();
    const tmpA = `${file}.pre.mp3`, tmpB = `${file}.num.mp3`, tmpC = `${file}.post.mp3`;
    const gap = '.'.repeat(0); // silence via anullsrc in the concat step
    const jobs = [];
    if (pre) jobs.push(synthTake(pre, style.pitch, houseRate, tmpA));
    jobs.push(synthTake(num, '+12Hz', Math.max(houseRate - 6, -20), tmpB));
    if (post) jobs.push(synthTake(post, style.pitch, houseRate, tmpC));
    const takes = await Promise.all(jobs);
    // U7: compose the per-take word boundaries onto the concatenated file
    // (takes join with EMPHASIS_GAP_MS silence between parts).
    const parts = [];
    if (pre) parts.push(tmpA);
    parts.push(tmpB);
    if (post) parts.push(tmpC);
    let takeIdx = 0;
    let composed = [];
    let cursorMs = 0;
    const takeOrder = [pre && tmpA, tmpB, post && tmpC].filter(Boolean);
    const takeWords = [pre && takes[takeIdx++], takes[takeIdx++], post && takes[takeIdx++]].filter(Boolean);
    for (let ti = 0; ti < takeOrder.length; ti++) {
      const durMs = probeMs(takeOrder[ti]);
      for (const w of (takeWords[ti] || [])) composed.push({ t: cursorMs + w.t, d: w.d, w: w.w });
      cursorMs += durMs + EMPHASIS_GAP_MS;
    }
    wordTimes[p.key] = composed;
    // concat with 45ms gaps (24kHz mono) and re-encode to one mp3
    const gapMs = EMPHASIS_GAP_MS;
    const inputs = parts.flatMap((f2) => ['-i', f2]);
    const n = parts.length;
    const filter = Array.from({ length: n }, (_, i) =>
      `[${i}:a]aformat=sample_rates=24000:channel_layouts=mono[a${i}]`).join(';')
      + ';' + Array.from({ length: n - 1 }, (_, i) => `anullsrc=r=24000:cl=mono[g${i}]`).join(';')
      + (n > 1 ? ';' : '');
    let chain = filter;
    const labels = [];
    for (let i = 0; i < n; i++) {
      labels.push(`[a${i}]`);
      if (i < n - 1) labels.push(`[g${i}]`);
    }
    chain += labels.join('') + `concat=n=${n * 2 - 1}:v=0:a=1[out]`;
    const ff = execFileSync('ffmpeg', ['-y', ...inputs, '-filter_complex', chain, '-map', '[out]',
      '-c:a', 'libmp3lame', '-b:a', '48k', file], { encoding: 'utf8', stdio: ['ignore', 'ignore', 'pipe'] });
    for (const f2 of [tmpA, tmpB, tmpC]) fs.rmSync(f2, { force: true });
    durations[p.key] = probeMs(file);
    return;
  } catch (e) {
    // emphasis path failed (network etc.) — fall back to the single take
    console.error(`make-voice: emphasis failed for ${p.key} (${e.message}) — single take`);
    try {
      const words = await synthTake(p.text, style.pitch, houseRate, file);
      durations[p.key] = probeMs(file);
      wordTimes[p.key] = words;
    } catch (e2) {
      console.error(`make-voice: FAILED ${p.key}: ${e2.message}`);
    }
    return;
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
fs.writeFileSync(path.join(OUT_DIR, 'word-times.json'), JSON.stringify(wordTimes, null, 1));
console.log(`make-voice: complete — ${Object.keys(durations).length} durations, ${Object.keys(wordTimes).length} word-time lines in ${OUT_DIR}`);
