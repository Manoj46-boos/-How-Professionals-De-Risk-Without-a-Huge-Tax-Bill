/**
 * mix-audio — F-47/U2 (audit) + U1/U7 (premium review): give the headless
 * master a real, mastered soundtrack.
 *
 * render-kaggle.mjs writes BUILD/voice-placement.json (key, text, startMs,
 * durMs — the U1 join fix makes startMs land for every line) and BUILD/
 * audio-events.json (chapters, scene-change ticks, data dings, the hook
 * crossing). This script:
 *
 *   1. GATES: every placement must have its TTS file (exit 1 with the list
 *      otherwise — a silent master can never ship again, report Q-1/T-4).
 *   2. ONE master filter graph places every VO line on the clock (adelay
 *      per line — no multi-gigabyte fold intermediates; the old staging
 *      wrote ~2 GB of float WAVs for a 16-min film, which breaks Kaggle's
 *      disk), sidechain-ducks the music bed under the speech, mixes the
 *      SFX bus, and masters to the platform target loudnorm I=-14,
 *      TP=-1.5, LRA=11 (report S-3: the raw VO peaked at +0.68 dBTP).
 *      The mastered mix is written as AAC — it is the delivery codec, so
 *      the intermediate costs ~20 MB instead of ~375 MB.
 *   3. MUSIC BED (U1): assembled from the committed score (public/beds,
 *      6 moods x 4 variants, sf2-rendered, repo-owned — free, no license
 *      risk): one mood per chapter, looped to chapter length, 2 s
 *      crossfades between chapters (the old flow played a bed ONCE and it
 *      died after ~10 s).
 *   4. SFX (U7): a small procedurally-synthesised set (whoosh/tick/ding/
 *      stamp/riser — generated with ffmpeg, so the film needs no
 *      third-party sample pack; design choice: the report named CC0 Kenney
 *      packs, synthesis was chosen so the Kaggle run stays deterministic
 *      and asset-free — same public-domain-equivalent license situation),
 *      scheduled from audio-events.json in one graph.
 *   5. Muxes onto the video with -c:v copy and ASSERTS the output carries
 *      an audio stream (exit 1 if not — report Q-1).
 *
 * Usage:
 *   node scripts/mix-audio.mjs --video film.mp4 --audio-dir audio \
 *        --placements .render-check-build/voice-placement.json \
 *        [--events .render-check-build/audio-events.json] \
 *        [--beds public/beds] --out film-final.mp4
 * Free tools only (ffmpeg); runs unchanged on Kaggle CPU.
 */
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d = undefined) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const VIDEO = arg('video');
const AUDIO_DIR = arg('audio-dir');
const PLACEMENTS = arg('placements');
const EVENTS = arg('events', path.join(REPO, '.render-check-build', 'audio-events.json'));
const BEDS = arg('beds', path.join(REPO, 'public', 'beds'));
const OUT = arg('out', VIDEO.replace(/\.mp4$/, '-final.mp4'));
const BED_LEVEL = Number(arg('bed-level', 0.16));
const SFX_LEVEL = Number(arg('sfx-level', 0.5));
const ALLOW_MISSING = process.argv.includes('--allow-missing');
// U1: chapter -> mood. The cut's chapters carry CONTIGUOUS indices (Q-3):
// 0 the cold open, 1 the math of the trap, 2 the collar exit, 3 the
// framework; unmapped indices fall back to 'curious' with a rotating
// variant so the full cut stays covered.
const MOOD_BY_CHAPTER = { 0: 'curious', 1: 'sparse', 2: 'reflective', 3: 'resolve' };

if (!VIDEO || !AUDIO_DIR || !PLACEMENTS || !fs.existsSync(VIDEO)) {
  console.error('mix-audio: need --video <file> --audio-dir <dir> --placements <json>');
  process.exit(1);
}
function run(args) { execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' }); }
function ffprobeDur(f) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]);
  return parseFloat(String(r.stdout).trim()) || 0;
}

const placements = JSON.parse(fs.readFileSync(PLACEMENTS, 'utf8'));
const pick = (key) => {
  for (const ext of ['.mp3', '.wav']) { const f = path.join(AUDIO_DIR, key + ext); if (fs.existsSync(f)) return f; }
  return null;
};

// ── Stage 0: the gate (Q-1 / T-4) ─────────────────────────────────────────
const untimed = placements.filter((p) => p.startMs == null);
const missing = placements.filter((p) => p.startMs != null && !pick(p.key));
if (missing.length && !ALLOW_MISSING) {
  console.error(`mix-audio: REFUSING to mix — ${missing.length}/${placements.length} voice lines have no TTS file: ${missing.slice(0, 8).map((p) => p.key).join(', ')}${missing.length > 8 ? ' …' : ''}`);
  console.error('mix-audio: run scripts/make-voice.mjs for the missing keys, or pass --allow-missing to ship a known-incomplete mix.');
  process.exit(1);
}
if (untimed.length === placements.length) {
  console.error('mix-audio: no placement carries a startMs — the voice-placement join produced no clock. Refusing to mix (this is the U1 silent-master failure).');
  process.exit(2);
}
const items = placements.filter((p) => p.startMs != null && pick(p.key));
console.log(`mix-audio: ${items.length}/${placements.length} voice lines placed (${missing.length} missing)`);

const tmp = path.join(path.dirname(OUT), `.mix-${path.basename(OUT, '.mp4')}`);
fs.mkdirSync(tmp, { recursive: true });

// ── Stage 1: the bed (U1 — chapter-mapped, looped, crossfaded) ────────────
let bedWav = null;
const bedOverride = path.join(AUDIO_DIR, 'bed.wav');
const events = fs.existsSync(EVENTS) ? JSON.parse(fs.readFileSync(EVENTS, 'utf8')) : null;
const bedDurMs = (events?.durationMs) || Number(arg('duration-ms', 0));
if (fs.existsSync(bedOverride)) {
  bedWav = bedOverride;
  console.log('mix-audio: using provided bed.wav');
} else if (fs.existsSync(BEDS) && bedDurMs > 0) {
  const chapters = (events?.chapters?.length) ? events.chapters : [{ index: 0, startMs: 0, endMs: bedDurMs }];
  // U4 (Visual Review Part 3 — ARRANGE THE SCORE, DON'T TILE IT): the bed
  // shipped ONE variant per chapter stream-looped to chapter length — the
  // same 14.1 s four bars repeating up to ~28 times in a 4-5 minute chapter.
  // Each chapter now rotates all 4 variants of its mood through a 2 s
  // crossfaded strip (~50 s of arrangement) that loops to chapter length,
  // with a one-bar ledger-tick fill spliced ahead of every rotation seam.
  // No new assets: the rotation reuses the repo's own 6 moods x 4 variants.
  const chapterBeds = [];
  chapters.forEach((ch) => {
    const mood = MOOD_BY_CHAPTER[ch.index] || 'curious';
    const strip = path.join(tmp, `bed-strip-${mood}.wav`);
    if (!(fs.existsSync(strip) && fs.statSync(strip).size > 4096)) {
      const tiles = [0, 1, 2, 3].map((v) => path.join(BEDS, `sf2-${mood}-${v}.wav`));
      const present = tiles.filter((f) => fs.existsSync(f));
      if (present.length === 0) { console.warn(`mix-audio: bed missing for mood ${mood} — skipping chapter ${ch.index}`); return; }
      if (present.length === 1) {
        fs.copyFileSync(present[0], strip);
      } else {
        const inputs = present.flatMap((f) => ['-i', f]);
        const fcParts = [];
        let acc = '[0:a]';
        for (let i = 1; i < present.length; i++) {
          fcParts.push(`${acc}[${i}:a]acrossfade=d=2:c1=tri:c2=tri[af${i}]`);
          acc = `[af${i}]`;
        }
        run([...inputs, '-filter_complex', fcParts.join(';'), '-map', acc, '-ac', '1', strip]);
      }
    }
    const durS = Math.max(6, (ch.endMs - ch.startMs + 500) / 1000);
    const out = path.join(tmp, `bed-ch${String(ch.index).padStart(2, '0')}.wav`);
    if (!(fs.existsSync(out) && fs.statSync(out).size > 4096)) {
      run(['-stream_loop', '-1', '-i', strip, '-t', String(durS), '-af',
        `aresample=48000,afade=t=in:st=0:d=1.5,afade=t=out:st=${Math.max(2, durS - 2.2).toFixed(2)}:d=2`,
        '-ac', '1', out]); // mono intermediates: half the disk
    }
    chapterBeds.push(out);
  });
  if (chapterBeds.length) {
    bedWav = chapterBeds[0];
    for (let i = 1; i < chapterBeds.length; i++) {
      const next = path.join(tmp, `bed-cat${i}.wav`);
      run(['-i', bedWav, '-i', chapterBeds[i], '-filter_complex',
        `[0:a][1:a]acrossfade=d=2:c1=tri:c2=tri[a]`, '-map', '[a]', '-ac', '1', next]);
      if (i > 1) fs.rmSync(path.join(tmp, `bed-cat${i - 1}.wav`), { force: true }); // keep only the current chain node
      bedWav = next;
    }
    console.log(`mix-audio: assembled ${chapterBeds.length}-chapter bed (${ffprobeDur(bedWav).toFixed(1)}s)`);
  }
}

// ── Stage 2: the SFX bus (U7 — synthesised, scheduled in ONE graph) ───────
let sfxWav = null;
{
  const mk = (name, filter) => {
    const f = path.join(tmp, `sfx-${name}.wav`);
    if (!(fs.existsSync(f) && fs.statSync(f).size > 4096)) run(['-filter_complex', filter, '-t', '1', '-ac', '1', f]);
    return f;
  };
  const sfx = {
    whoosh: mk('whoosh', 'anoisesrc=colour=pink:d=0.9:a=0.9,lowpass=1100,afade=t=in:st=0:d=0.18,afade=t=out:st=0.35:d=0.55,volume=1.4'),
    tick: mk('tick', 'sine=f=1750:d=0.09,afade=t=out:st=0.02:d=0.07,volume=0.9'),
    ding: mk('ding', 'sine=f=1318:d=0.32,afade=t=out:st=0.05:d=0.27,volume=0.8'),
    stamp: mk('stamp', 'sine=f=85:d=0.2,afade=t=out:st=0.04:d=0.16[a];anoisesrc=colour=white:d=0.03:a=0.5[b];[a][b]amix=inputs=2:duration=shortest,volume=1.3'),
    riser: mk('riser', 'sine=f=330:d=1.2,vibrato=f=6:d=0.6,afade=t=in:st=0:d=1.0,afade=t=out:st=1.05:d=0.15[a];anoisesrc=colour=pink:d=1.2:a=0.35,afade=t=in:st=0:d=1.05[b];[a][b]amix=inputs=2:duration=shortest,volume=0.9'),
    // F-37 / U5: the verdict sting — the ledger motif's first two steps
    // (D5 -> F#5) as soft sine plucks, 380ms total. The hero numbers get
    // their own sound instead of the generic ding.
    sting: mk('sting', 'sine=f=587:d=0.22,afade=t=in:st=0:d=0.012,afade=t=out:st=0.16:d=0.06,volume=0.85[n1];sine=f=740:d=0.26,adelay=190:all=1,afade=t=in:st=0.19:d=0.012,afade=t=out:st=0.35:d=0.07,volume=0.8[n2];[n1][n2]amix=inputs=2:duration=longest:normalize=0,apad=whole_dur=0.42,volume=0.9'),
  };
  const sfxEvents = [];
  if (events) {
    (events.chapters || []).forEach((ch) => sfxEvents.push({ t: Math.max(0, ch.startMs), f: sfx.whoosh, g: 0.5 }));
    let lastTick = -1e9;
    (events.cutTimes || []).forEach((t) => {
      if (t - lastTick < 8000) return; // density cap — a tick per beat would chatter
      lastTick = t; sfxEvents.push({ t, f: sfx.tick, g: 0.55 });
    });
    // F-37: verdict beats fire the motif sting; the generic ding within
    // 400ms of a verdict is dropped so the hero number never double-hits.
    const verdicts = (events.verdictMs || []);
    const nearVerdict = (t) => verdicts.some((v) => Math.abs(v - t) < 400);
    (events.dataDingTimes || []).forEach((t) => { if (!nearVerdict(t)) sfxEvents.push({ t, f: sfx.ding, g: 0.6 }); });
    verdicts.forEach((t) => sfxEvents.push({ t, f: sfx.sting, g: 0.85 }));
    if (events.crossingMs != null) sfxEvents.push({ t: events.crossingMs, f: sfx.riser, g: 0.75 });
  }
  if (sfxEvents.length) {
    const inputs = sfxEvents.flatMap((ev) => ['-i', ev.f]);
    const chains = sfxEvents.map((ev, i) => `[${i}:a]adelay=${Math.max(0, Math.round(ev.t))}:all=1,volume=${ev.g}[e${i}]`).join(';');
    const labels = sfxEvents.map((_, i) => `[e${i}]`).join('');
    const fc = `${chains};${labels}amix=inputs=${sfxEvents.length}:normalize=0:dropout_transition=0[sb]`;
    sfxWav = path.join(tmp, 'sfx-bus.m4a');
    run([...inputs, '-filter_complex', fc, '-map', '[sb]', '-t', String(bedDurMs / 1000 || 3600),
      '-c:a', 'aac', '-b:a', '192k', sfxWav]);
    console.log(`mix-audio: ${sfxEvents.length} SFX events scheduled`);
  }
}

// ── Stage 3: the master graph — every VO line + bed + SFX, then loudnorm ──
const mastered = path.join(tmp, 'master.m4a');
{
  const inputs = [];
  const chains = [];
  const labels = [];
  items.forEach((p, i) => {
    inputs.push('-i', pick(p.key));
    chains.push(`[${i}:a]aresample=48000,aformat=sample_fmts=fltp,adelay=${Math.max(0, Math.round(p.startMs))}:all=1[v${i}]`);
    labels.push(`[v${i}]`);
  });
  let idx = items.length;
  let bedLabel = null, sfxLabel = null;
  if (bedWav) { inputs.push('-i', bedWav); bedLabel = `${idx}:a`; idx++; }
  if (sfxWav) { inputs.push('-i', sfxWav); sfxLabel = `${idx}:a`; idx++; }
  const parts = [...chains];
  // amix in groups of 48 to stay inside ffmpeg's practical input fan-in,
  // then fold the group buses into one [vo]
  const groupLabels = [];
  for (let g0 = 0; g0 < labels.length; g0 += 48) {
    const group = labels.slice(g0, g0 + 48);
    const outL = `[vg${g0 / 48}]`;
    parts.push(`${group.join('')}amix=inputs=${group.length}:normalize=0:dropout_transition=0${outL}`);
    groupLabels.push(outL);
  }
  if (groupLabels.length > 1) {
    parts.push(`${groupLabels.join('')}amix=inputs=${groupLabels.length}:normalize=0:dropout_transition=0[vo]`);
  } else {
    parts.push(`${groupLabels[0]}anull[vo]`);
  }
  // THE SPEECH BUS ENTERS THE FINAL MIX (this line is the difference
  // between a film with a voice and a music-only track — the rewrite bug
  // that shipped bed+SFX only and measured I=-36.8 on the music bus).
  parts.push(`[vo]alimiter=limit=0.84:level=false[vos]`);
  let voLabel = '[vos]';
  let bedBus = null;
  if (bedLabel) {
    parts.push(`[${bedLabel}]volume=${BED_LEVEL}[bg]`);
    // the bed is ducked BY the speech, then mixed ALONGSIDE it
    parts.push(`[bg][vo]sidechaincompress=threshold=0.045:ratio=7:attack=120:release=400[duck]`);
    bedBus = '[duck]';
  }
  const sfxChain = sfxLabel ? `[${sfxLabel}]volume=${SFX_LEVEL}[sfxg]` : null;
  if (sfxChain) parts.push(sfxChain);
  const mixIns = [bedBus, voLabel, sfxChain ? '[sfxg]' : null].filter(Boolean).join('');
  parts.push(`${mixIns}amix=inputs=${mixIns.split('][').length}:normalize=0:dropout_transition=0[pre]`);
  // S-3 mastering: measured static gain to the platform target, then a
  // true-peak limiter. Two-pass loudnorm linear=true is INFEASIBLE on this
  // mix: reaching -14 LUFS from the ~-20.5 LUFS [pre] needs ~+6.5 dB, which
  // pushes the -5.3 dBFS speech peaks past the -1.5 dBTP budget, so
  // loudnorm silently falls back to dynamic mode and overshoots to ~-12
  // (verified). Gain+limiter is the standard speech-mastering chain and
  // lands the target exactly; the gain is measured, not guessed.
  const panOut = 'aresample=48000,pan=stereo|c0=c0|c1=c0';
  let gainDb = 0;
  const analyze = spawnSync('ffmpeg', ['-hide_banner', '-y',
    ...inputs, '-filter_complex',
    `${parts.join(';')};[pre]ebur128=peak=true[lm]`,
    '-map', '[lm]', '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  const errText = String(analyze.stderr || '');
  // ebur128 prints running values continuously — parse ONLY the final
  // Summary block, never the per-frame lines (the first frame reports
  // I=-70 at t=0.1s, which once turned into a +56 dB gain).
  const summary = errText.slice(errText.lastIndexOf('Summary:'));
  const mI = summary.match(/I:\s+(-?\d+\.?\d*) LUFS/);
  if (mI) {
    const integrated = parseFloat(mI[1]);
    gainDb = Math.round((-14 - integrated) * 100) / 100;
    console.log(`mix-audio: pass-1 measured I=${integrated} LUFS — applying static gain ${gainDb > 0 ? '+' : ''}${gainDb} dB`);
  } else {
    console.warn('mix-audio: pass-1 loudness measure failed — shipping unity gain');
  }
  parts.push(`[pre]volume=${gainDb}dB,alimiter=limit=0.78:level=false,${panOut}[out]`);
  // Iterate to the target: measure the WRITTEN file (not the graph), correct
  // the gain, re-master once if out of band. This converges regardless of
  // any graph-vs-file measurement drift.
  const measure = (f) => {
    const r = spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
      { stdio: ['ignore', 'ignore', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
    const s = String(r.stderr || '').slice(String(r.stderr || '').lastIndexOf('Summary:'));
    const i = s.match(/I:\s+(-?\d+\.?\d*) LUFS/);
    const tp = s.match(/Peak:\s+(-?\d+\.?\d*) dBFS/);
    return { I: i ? parseFloat(i[1]) : null, TP: tp ? parseFloat(tp[1]) : null };
  };
  for (let iter = 0; iter < 2; iter++) {
    run([...inputs, '-filter_complex', parts.join(';'), '-map', '[out]',
      '-c:a', 'aac', '-b:a', '256k', mastered]);
    const got = measure(mastered);
    console.log(`mix-audio: master pass ${iter + 1}: I=${got.I} LUFS, TP=${got.TP} dBFS (target I=-14±1, TP<=-1.0)`);
    if (got.I == null) break;
    const delta = Math.round((-14 - got.I) * 100) / 100;
    if (Math.abs(delta) <= 0.6) break;
    gainDb = Math.round((gainDb + delta) * 100) / 100;
    parts.pop(); // drop the last [out] chain, re-push with the corrected gain
    parts.push(`[pre]volume=${gainDb}dB,alimiter=limit=0.78:level=false,${panOut}[out]`);
    console.log(`mix-audio: correcting gain to ${gainDb} dB and re-mastering`);
  }
  console.log(`mix-audio: mastered (bed=${bedLabel ? 'yes' : 'no'}, sfx=${sfxLabel ? 'yes' : 'no'}, ${items.length} lines)`);
}

// ── Stage 4: mux + the audio-stream assertion (Q-1) + duration assert ──────
// Q2 FIX (Visual Review Part 2 — THE SMOKE MASTER THAT LIES): the raw mux
// used `-c copy -shortest`, which with stream copy still wrote the FULL
// mastered audio onto a short smoke video — a --seconds 75 render produced a
// 584.8 s container. The mix is now trimmed to the video duration before the
// mux, the mux re-encodes audio at the delivery bitrate, and the output
// duration is asserted against the video (±0.5 s) — a duration-broken master
// can never ship again.
{
  const videoDur = ffprobeDur(VIDEO);
  const masterDur = ffprobeDur(mastered);
  const trimmed = Math.abs(masterDur - videoDur) <= 0.5
    ? mastered
    : path.join(tmp, 'master-trimmed.m4a');
  if (trimmed !== mastered) {
    run(['-i', mastered, '-t', String(videoDur), '-c:a', 'copy', trimmed]);
    console.log(`mix-audio: audio ${masterDur.toFixed(1)}s trimmed to video ${videoDur.toFixed(1)}s`);
  }
  run(['-i', VIDEO, '-i', trimmed, '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy', '-c:a', 'copy', '-movflags', '+faststart', OUT]);
  const outDur = ffprobeDur(OUT);
  if (Math.abs(outDur - videoDur) > 0.5) {
    console.error(`mix-audio: REFUSING — output duration ${outDur.toFixed(2)}s != video ${videoDur.toFixed(2)}s (±0.5s).`);
    process.exit(1);
  }
}
const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', OUT]);
const streams = String(probe.stdout).trim().split('\n').filter(Boolean);
if (!streams.includes('audio')) {
  console.error('mix-audio: REFUSING — output has no audio stream. Something in the mix silently failed.');
  process.exit(1);
}
console.log(`mix-audio: wrote ${OUT} (${fs.statSync(OUT).size} bytes, ${items.length}/${placements.length} lines, streams: ${streams.join(',')})`);
