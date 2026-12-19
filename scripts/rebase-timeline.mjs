/**
 * rebase-timeline — U1/F-48 (audit Part 2+3): shared timeline construction for
 * the headless renderers. Fixes two defects the old inline code had:
 *
 *   1. Beats of chapters outside a cut still occupied the timeline (each as a
 *      ~420 ms "strobe" slot), so --cut first printed 17.3 min for ~15.9 min of
 *      VO, ghost chapter cards of unrendered chapters flashed mid-cut, and the
 *      progress bar showed 9 chapters for a 4-chapter film.
 *   2. render-kaggle and render-chunk each rebuilt (and rebased) the timeline
 *      independently — any divergence desyncs chunk frame math from the
 *      declared total. One module, one math.
 *
 * Rebase rule: kept beats are laid end-to-end on a fresh clock; a kept
 * chapter's 900 ms card is re-inserted before its first beat (exactly what
 * buildTimeline does for ci>0). Sentence/caption/voice times are shifted by
 * the same per-beat delta, so karaoke sync is frame-identical.
 *
 * Real VO support (F-49): pass --audio-dir with `<key>.mp3` files and an
 * optional durations.json { "<key>": realDurationMs }. Real durations replace
 * the estimator and word offsets are scaled to the real audio length.
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}

/**
 * @param {object} opts
 * @param {string} opts.buildDir   compiled engine dir (.render-check-build)
 * @param {string} opts.cut        'full' | 'first'
 * @param {string|null} opts.audioDir  dir with <key>.mp3 + optional durations.json
 * @returns {{ tl, manifest, placements, cutIds }}
 */
export function buildCutTimeline({ buildDir, cut, audioDir = null }) {
  const require = createRequire(import.meta.url);
  const { SCRIPT, FIRST_UPLOAD_CUT } = require(path.join(buildDir, 'script-data.js'));
  const { splitSentences } = require(path.join(buildDir, 'easing.js'));
  const { buildTimeline, numerifyCaption } = require(path.join(buildDir, 'timeline.js'));
  const FPS = 30;

  const cutIds = cut === 'first' ? new Set(FIRST_UPLOAD_CUT.map((ch) => ch.id)) : null;

  // real durations from the TTS pass (F-49): <audioDir>/durations.json
  let realDur = null;
  if (audioDir && fs.existsSync(path.join(audioDir, 'durations.json'))) {
    try { realDur = JSON.parse(fs.readFileSync(path.join(audioDir, 'durations.json'), 'utf8')); } catch { realDur = null; }
  }
  // U7 (Visual Review Part 3 — WORD-TRUE KARAOKE): make-voice saves the Edge
  // neural engine's real word boundaries to <audioDir>/word-times.json
  // ({key: [{t, w}...]}), t in ms from the line start. When the token count
  // matches the estimator's, captions ride the REAL speech times; any
  // mismatch falls back to the proportional scale per line, so partial
  // coverage degrades gracefully.
  let realWords = null;
  if (audioDir && fs.existsSync(path.join(audioDir, 'word-times.json'))) {
    try { realWords = JSON.parse(fs.readFileSync(path.join(audioDir, 'word-times.json'), 'utf8')); } catch { realWords = null; }
  }

  const manifest = { lines: {} };
  SCRIPT.forEach((chapter, ci) => {
    if (cutIds && !cutIds.has(chapter.id)) return;
    chapter.beats.forEach((beat, bi) => {
      splitSentences(beat.vo).forEach((text, si) => {
        const key = `s-${ci}-${bi}-${si}`;
        const est = estWords(text);
        let durMs = est.durMs;
        let words = est.words;
        const realLineDur = realDur && realDur[key] != null ? Math.round(realDur[key]) : null;
        const rw = realWords && Array.isArray(realWords[key]) ? realWords[key] : null;
        if (rw && rw.length === est.words.length && realLineDur != null) {
          durMs = realLineDur;
          words = est.words.map((w, i) => ({
            t: Math.round(rw[i].t),
            d: Math.max(40, Math.round((rw[i + 1] ? rw[i + 1].t : durMs * 0.98) - rw[i].t)),
            w: w.w,
          }));
        } else if (realLineDur != null && est.durMs > 0) {
          durMs = realLineDur;
          const f = durMs / est.durMs;
          words = est.words.map((w) => ({ t: Math.round(w.t * f), d: Math.max(40, Math.round(w.d * f)), w: w.w }));
        }
        manifest.lines[`${ci}-${bi}-${si}`] = { key, durationMs: durMs, words };
      });
    });
  });

  let tl = buildTimeline(manifest, FPS);

  // voice placements (F-47): per-line file + absolute start + text for TTS
  // U8 (Visual Review Part 3 — VOICE IDENTITY): placements carry the beat's
  // voStyle so make-voice can map delivery per register (calm/urgent/reveal/
  // quote) instead of one constant rate for all 187 lines.
  const placements = [];
  SCRIPT.forEach((chapter, ci) => {
    if (cutIds && !cutIds.has(chapter.id)) return;
    chapter.beats.forEach((beat, bi) => {
      const sents = splitSentences(beat.vo);
      sents.forEach((text, si) => placements.push({
        key: `s-${ci}-${bi}-${si}`,
        text,
        voStyle: beat.voStyle || 'neutral',
        voice: beat.voice || null,
      }));
    });
  });

  if (cutIds) {
    const idxToId = SCRIPT.map((ch) => ch.id);
    const kept = tl.beats.filter((b) => cutIds.has(idxToId[b.chapter]));
    // S8 (audit report — HEADLESS/STUDIO CARD DURATION MISMATCH): the
    // rebase re-inserted 900ms cards while buildTimeline (the studio build)
    // uses 1600ms — the headless master's signpost walk landed late. Matched.
    const CHAPTER_CARD_DUR = 1600;

    // re-base: kept beats end-to-end; re-insert each kept chapter's card.
    // UPGRADE R9 (this audit, chapter-card evidence — THE GHOST NUMBERING):
    // cardDefs carried the ORIGINAL script index (exit4 → "CHAPTER 06") so
    // the 4-chapter first-upload cut showed cards 02 / 06 / 09 and a
    // 9-dot progress rail for a 4-chapter film. The card now numbers by
    // CUT POSITION (02 / 03 / 04); `chapter` keeps the script index for
    // tone mapping only.
    const newBeats = [];
    let cur = 0;
    let prevChapter = -1;
    const cardDefs = [];
    let cardCount = 0;
    for (const b of kept) {
      if (b.chapter !== prevChapter) {
        prevChapter = b.chapter;
        if (b.chapter > 0) {
          cardCount += 1;
          cardDefs.push({ startMs: cur, endMs: cur + CHAPTER_CARD_DUR, index: cardCount, title: b.chapterTitle, chapter: b.chapter });
          cur += CHAPTER_CARD_DUR;
        }
      }
      const dur = b.endMs - b.startMs;
      const delta = b.startMs - cur;
      newBeats.push({
        ...b,
        startMs: cur,
        endMs: cur + dur,
        sentences: b.sentences.map((s) => ({ ...s, startMs: s.startMs - delta })),
      });
      cur += dur;
    }

    const captionLines = [];
    const voIntervals = [];
    const voiceTimed = [];
    for (const b of newBeats) {
      if (!b.sentences.length) continue;
      voIntervals.push({ start: b.startMs + b.speakStartMs, end: b.startMs + b.speakEndMs });
      for (const s of b.sentences) {
        // FIX F-03 (VFX review — THE NUMERIFY PASS NEVER RAN ON THE CUT):
        // buildTimeline numerifies the caption track (timeline.ts), but the
        // rebase rebuilt captionLines from the RAW sentence words, so every
        // headless cut rendered spoken-out numbers ("three-point-seven
        // million") beside charts printing "$3.7M". The numerify pass
        // applies here, exactly as buildTimeline does it.
        captionLines.push({ start: s.startMs, end: s.startMs + s.audioDurMs, words: numerifyCaption(s.words).map((w) => ({ t: s.startMs + w.t, d: w.d, w: w.w })) });
        // U1 (premium review — THE SILENT-MASTER JOIN): voiceTimed keys MUST
        // match placement keys. Sentences carry lineId "c-b-s" while
        // placements are keyed "s-c-b-s" — the unprefixed join matched 0 of
        // 168 lines, every startMs stayed null, mix-audio found "no voice
        // files" and the shipped Kaggle master was VIDEO-ONLY. Prefix here;
        // the full-cut branch below keys by lineId too and is prefixed the
        // same way at its join.
        voiceTimed.push({ key: 's-' + s.lineId, startMs: s.startMs, durMs: s.audioDurMs });
      }
    }
    const cutTimes = [];
    for (let i = 0; i < newBeats.length; i++) {
      const pk = i > 0 ? newBeats[i - 1].beat.scene.sceneKey : null;
      if (newBeats[i].beat.scene.sceneKey !== pk && newBeats[i].startMs > 0) cutTimes.push(newBeats[i].startMs);
    }
    const dataDingTimes = newBeats
      .filter((b) => ['statCards', 'recessionGauge', 'barsCompare'].includes(b.beat.scene.type))
      .map((b) => b.startMs + 1400);
    const silenceWindows = newBeats
      .filter((b) => b.beat.dropOut)
      .map((b) => {
        const silenceDur = Math.min(1400, Math.max(400, (b.speakEndMs - b.speakStartMs) * 0.35));
        const payoffStart = b.startMs + b.speakStartMs;
        return { start: Math.max(0, payoffStart - silenceDur), end: payoffStart };
      });

    const keptChapters = [];
    SCRIPT.forEach((ch, ci) => {
      if (cutIds && !cutIds.has(ch.id)) return;
      const cb = newBeats.filter((b) => b.chapter === ci);
      if (!cb.length) return;
      // Q-3 (premium review — NON-CONTIGUOUS CHAPTER IDS): the cut kept the
      // SCRIPT chapter numbers (0, 1, 5, 8) — the shipped metadata read as
      // gaps in the film's own structure. The cut's chapters now carry a
      // CONTIGUOUS index (0..N-1) for consumers (bed moods, exports) plus
      // the scriptIndex for anything that needs the source register; beat
      // styling keeps beat.chapter (the script register) untouched, so the
      // per-chapter tone/family system is unaffected.
      keptChapters.push({
        index: keptChapters.length,
        scriptIndex: ci,
        title: ch.title,
        startMs: cb[0].startMs,
        endMs: cb[cb.length - 1].endMs,
      });
    });

    const durMs = cur + 400;
    tl = {
      ...tl,
      beats: newBeats,
      chapters: keptChapters,
      chapterCards: cardDefs,
      captionLines,
      voIntervals,
      cutTimes,
      dataDingTimes,
      silenceWindows,
      durationMs: durMs,
      totalFrames: Math.ceil((durMs / 1000) * FPS),
    };

    // join placements (text) with timed positions
    const byKey = new Map(voiceTimed.map((p) => [p.key, p]));
    for (const p of placements) {
      const t = byKey.get(p.key);
      if (t) { p.startMs = t.startMs; p.durMs = t.durMs; }
    }
  } else {
    // full cut: derive placements from the timeline's own sentence segments
    // (U1 join rule: placement keys are "s-<lineId>" — same prefix as above)
    const byKey = new Map();
    for (const b of tl.beats) for (const s of b.sentences) byKey.set('s-' + s.lineId, { startMs: s.startMs, durMs: s.audioDurMs });
    for (const p of placements) { const t = byKey.get(p.key); if (t) { p.startMs = t.startMs; p.durMs = t.durMs; } }
  }

  return { tl, manifest, placements, cutIds };
}
