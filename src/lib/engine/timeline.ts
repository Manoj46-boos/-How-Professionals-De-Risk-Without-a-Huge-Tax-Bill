/**
 * Timeline builder — turns the script + audio manifest into a frame-accurate
 * edit decision list: beats, chapter cards, caption lines, VO intervals.
 */

import { BeatSpec, ChapterSpec, SCRIPT } from './script-data';
import { CaptionLine } from './textfx';
import { BeatRetention, beatRetention } from './analytics';

export interface SentenceSeg {
  lineId: string;
  /** absolute ms in the final video */
  startMs: number;
  audioDurMs: number;
  /** word timings relative to sentence start (ms) */
  words: { t: number; d: number; w: string }[];
  text: string;
}

export interface TimelineBeat {
  chapter: number;
  chapterTitle: string;
  beatIndex: number;
  beat: BeatSpec;
  startMs: number;
  endMs: number;
  sentences: SentenceSeg[];
  /** local ms when speech is active */
  speakStartMs: number;
  speakEndMs: number;
  /** v6 (audit P2-3): measured audience retention for this beat, logged
   *  back from YouTube Studio by scripts/ingest-analytics.mjs. Present
   *  only after a retention CSV has been ingested. */
  retention?: BeatRetention;
}

export interface Timeline {
  durationMs: number;
  fps: number;
  totalFrames: number;
  beats: TimelineBeat[];
  chapterCards: { startMs: number; endMs: number; index: number; title: string; chapter: number }[];
  chapters: { index: number; title: string; startMs: number; endMs: number }[];
  captionLines: CaptionLine[];
  voIntervals: { start: number; end: number }[];
  /** v2 (PATCH 7/8): ms of every hard cut = start of each scene group.
   *  Used by the mixer to place whoosh transitions. */
  cutTimes: number[];
  /** v2 (PATCH 7/8): ms 1.4s after each data scene starts — when counters
   *  finish easing. Used by the mixer to place confirmation dings. */
  dataDingTimes: number[];
  /** v8 (panel P0-5): dramatic-silence windows — beats flagged `dropOut`
   *  get ~1.2s where the BGM ducks to near-zero right before the payoff
   *  line lands. Silence is the loudest VFX in a 20-minute underscored
   *  film; the mix never went quiet once before this. */
  silenceWindows: { start: number; end: number }[];
}

export interface AudioManifestEntry {
  key: string;
  durationMs: number;
  words: { t: number; d: number; w: string }[];
}

export interface AudioManifest {
  lines: Record<string, AudioManifestEntry>;
}

const SENTENCE_GAP = 110;
const BEAT_LEAD_IN = 70;
// v2 (PATCH 8): 1250ms hid the host while the next VO had already started —
// words with no face. 900ms + the built-in 380ms fade keeps the pace up and
// the presenter visible sooner.
// U-AUDIT S-04 / U2 (THE 0.9s CARD): 900ms began fading the card at 520ms —
// the title was unreadable and the signpost walk never landed. The hold
// doubles to 1600ms (fade-out starts 1220ms; the walk lands at 900ms): the
// break resets attention instead of sprinting past it.
const CHAPTER_CARD_DUR = 1600;
const END_SCREEN_HOLD = 6500;

/**
 * v3 (panel P0-6) — punctuation-aware pause after a sentence (ms).
 * SENTENCE_GAP was a constant 110ms; real narrators breathe. A full stop
 * gets a real breath, a clause half a beat, and dramatic landings (the
 * twist, the paradox line) get a held beat before the payoff. Deterministic.
 */
export function gapAfter(sentence: string): number {
  const s = sentence.replace(/[""''\u201d\u2019]+$/u, '').trim();
  let gap = 110; // base inter-sentence gap (v2 behaviour)
  if (/[.!?]/.test(s.slice(-2))) {
    gap += 260; // full stop: a real breath
  } else if (/[,;:\u2014\u2013]/.test(s.slice(-2))) {
    gap += 90; // clause: half a beat
  }
  // dramatic landings: the lines the script built for payoff
  if (
    /[.!?]$/.test(s) &&
    /\b(twist|stark|paradox|record|ever|know|behind|hanging|flip)\b/i.test(s)
  ) {
    gap += 240;
  }
  return gap;
}

// ── S4/R7 (visual audit — THE CAPTION NUMERIFY PASS) ────────────────────────
// Captions are READ, not heard: spoken-out numbers double reading time and
// mismatch the numerals on the chart. The caption track (only the caption
// track — the VO audio is untouched) renders numbers as numerals. Merged
// tokens span their source words' full highlight window, so karaoke timing
// survives the merge. Benchmarks: Zella 2026 (burned captions, short
// phrases); the report's evidence list (one-point-three-seven,
// twenty-three-point-eight, hundred-thirty percent).
const CAPTION_NUMERALS: Record<string, string> = {
  'one-point-three-seven': '$1.37M',
  'three-point-seven': '$3.7M',
  'twenty-three-point-eight': '23.8%',
  'hundred-thirty': '130%',
  'sixty-two': '62%',
  'ninety-one': '91%',
  'twenty-two': '22%',
  'eighty-five': '$85',
  'two-thirty': '$230',
  'ten-million-dollar': '$10M',
  'thirty-seven': '37',
  'three-point-eight': '3.8%',
};
const NUMBER_WORD_TO_DIGIT: Record<string, string> = {
  twenty: '20', thirty: '30', forty: '40', fifty: '50',
  sixty: '60', seventy: '70', eighty: '80', ninety: '90',
};

type CapWord = { t: number; d: number; w: string };

export function numerifyCaption(words: CapWord[]): CapWord[] {
  const out: CapWord[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const low = w.w.toLowerCase();
    const next = words[i + 1];
    // strip punctuation before comparing ('million.' must match 'million')
    const nextLow = next ? next.w.toLowerCase().replace(/[^a-z]/g, '') : '';
    // "three-point-seven million" → "$3.7M" (the trailing 'million' folds in)
    if (low === 'three-point-seven' && nextLow === 'million') {
      out.push({ t: w.t, d: w.d + 45 + next.d, w: '$3.7M' });
      i++;
      continue;
    }
    // "one hundred percent" → "100%"
    if (low === 'one' && nextLow === 'hundred' && words[i + 2] && words[i + 2].w.toLowerCase() === 'percent') {
      out.push({ t: w.t, d: w.d + next.d + words[i + 2].d + 90, w: '100%' });
      i += 2;
      continue;
    }
    // "<number-word> percent" → "<numeral>%"
    if (NUMBER_WORD_TO_DIGIT[low] && nextLow === 'percent') {
      out.push({ t: w.t, d: w.d + next.d + 45, w: NUMBER_WORD_TO_DIGIT[low] + '%' });
      i++;
      continue;
    }
    // "five percent" → "5%"
    if (low === 'five' && nextLow === 'percent') {
      out.push({ t: w.t, d: w.d + next.d + 45, w: '5%' });
      i++;
      continue;
    }
    // "<already-numeric> percent" → merge the suffix
    if (/^[\d$]/.test(w.w) && nextLow === 'percent' && !/%$/.test(w.w)) {
      out.push({ t: w.t, d: w.d + next.d + 45, w: w.w + '%' });
      i++;
      continue;
    }
    const mapped = CAPTION_NUMERALS[low];
    if (mapped) {
      // a mapped token that already carries '%' consumes a following bare
      // 'percent' — 'three-point-eight percent' renders '3.8%', never
      // '3.8% percent' (the double-output bug the AFTER render caught).
      if (/%$/.test(mapped) && nextLow === 'percent') {
        out.push({ t: w.t, d: w.d + next.d + 45, w: mapped });
        i++;
        continue;
      }
      out.push({ ...w, w: mapped });
      continue;
    }
    out.push(w);
  }
  return out;
}

export function buildTimeline(manifest: AudioManifest, fps: number): Timeline {  const beats: TimelineBeat[] = [];
  const chapterCards: Timeline['chapterCards'] = [];
  const captionLines: CaptionLine[] = [];
  const voIntervals: { start: number; end: number }[] = [];

  let now = 0;
  SCRIPT.forEach((chapter: ChapterSpec, ci: number) => {
    const startOfChapter = now;
    if (ci > 0) {
      chapterCards.push({
        startMs: now,
        endMs: now + CHAPTER_CARD_DUR,
        index: ci,
        title: chapter.title,
        chapter: ci,
      });
      now += CHAPTER_CARD_DUR;
    }
    chapter.beats.forEach((beat: BeatSpec, bi: number) => {
      const sentences: SentenceSeg[] = [];
      // v3 (panel P0-6): the split chunks were computed then discarded — they
      // align with sentIdxs (both come from the same upstream split that
      // produced the TTS cache keys `${ci}-${bi}-${si}`) and now drive the
      // punctuation-aware gaps.
      const chunks = beat.vo
        .split(/\n/)
        .map((sx) => sx.trim())
        .filter(Boolean);
      // sentence segmentation happens upstream (client sends per-sentence ids);
      // here we discover them from the manifest by beat-prefixed ids.
      const prefix = `${ci}-${bi}-`;
      const sentIdxs: number[] = [];
      let k = 0;
      while (manifest.lines[`${prefix}${k}`]) {
        sentIdxs.push(k);
        k++;
      }
      let local = BEAT_LEAD_IN;
      let lastGap = SENTENCE_GAP;
      for (const si of sentIdxs) {
        const entry = manifest.lines[`${prefix}${si}`];
        sentences.push({
          lineId: `${prefix}${si}`,
          startMs: now + local,
          audioDurMs: entry.durationMs,
          words: entry.words,
          text: '',
        });
        const gap = chunks[si] !== undefined ? gapAfter(chunks[si]) : SENTENCE_GAP;
        lastGap = gap;
        local += entry.durationMs + gap;
      }
      const speakDur = Math.max(0, local - BEAT_LEAD_IN - lastGap);
      const pause = beat.pauseAfter ?? 350;
      const isEndScreen = beat.scene.type === 'endScreen';
      const beatDur = BEAT_LEAD_IN + speakDur + pause + (isEndScreen ? END_SCREEN_HOLD : 0);
      beats.push({
        chapter: ci,
        chapterTitle: chapter.title,
        beatIndex: bi,
        beat,
        startMs: now,
        endMs: now + beatDur,
        sentences,
        speakStartMs: BEAT_LEAD_IN,
        speakEndMs: BEAT_LEAD_IN + speakDur,
        // v6 (audit P2-3): measured retention rides on the beat, so the
        // studio (and any render-time tooling) can see where viewers left
        retention: beatRetention(chapter.id, bi),
      });
      if (sentences.length) {
        voIntervals.push({ start: now + BEAT_LEAD_IN, end: now + BEAT_LEAD_IN + speakDur });
        for (const s of sentences) {
          captionLines.push({
            start: s.startMs,
            end: s.startMs + s.audioDurMs,
            words: numerifyCaption(s.words).map((w) => ({ t: s.startMs + w.t, d: w.d, w: w.w })),
          });
        }
      }
      now += beatDur;
    });
  });

  // chapter ranges
  const chapters = SCRIPT.map((c, ci) => {
    const first = beats.find((b) => b.chapter === ci)!;
    const lastBeats = beats.filter((b) => b.chapter === ci);
    const last = lastBeats[lastBeats.length - 1];
    return { index: ci, title: c.title, startMs: first.startMs, endMs: last.endMs };
  });

  const durationMs = Math.ceil(now + 400); // breathing room

  // ── v2 (PATCH 8): export hard-cut + data-moment times for the mixer ──
  // hard cuts = the start of every scene GROUP (consecutive beats sharing a
  // sceneKey are one continuous scene — no cut inside them)
  // S16 FIX (Visual QA report): the U20 number-named block was pasted INSIDE
  // this loop — an O(beats²) re-scan mutating shared scene objects on every
  // iteration. Hoisted above the loop: one pass, then the plain cut scan.
  const NUMBER_VO_RE = /[$\d]|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|dozen|couple|half|quarter|percent|percentage|basis points?)\b/i;
  for (const b of beats) {
    if (b.beat.scene.numberNamed === undefined && b.beat.vo) {
      b.beat.scene.numberNamed = NUMBER_VO_RE.test(b.beat.vo);
    }
  }
  const cutTimes: number[] = [];
  for (let i = 0; i < beats.length; i++) {
    const prevKey = i > 0 ? beats[i - 1].beat.scene.sceneKey : null;
    if (beats[i].beat.scene.sceneKey !== prevKey && beats[i].startMs > 0) {
      cutTimes.push(beats[i].startMs);
    }
  }
  // data moments = 1.4s after each counting scene starts (counters settle)
  const dataDingTimes: number[] = [];
  for (const b of beats) {
    if (['statCards', 'recessionGauge', 'barsCompare'].includes(b.beat.scene.type)) {
      dataDingTimes.push(b.startMs + 1400);
    }
  }

  // v8 (panel P0-5): dramatic-silence windows. A beat flagged `dropOut`
  // ducks the bed to ~4% for the 1.4s BEFORE its payoff sentence — the
  // underline-the-twist trick every great editor uses. The payoff itself
  // slams back in at full gap level.
  const silenceWindows: { start: number; end: number }[] = [];
  for (const b of beats) {
    if (b.beat.dropOut) {
      const silenceDur = Math.min(1400, Math.max(400, (b.speakEndMs - b.speakStartMs) * 0.35));
      const payoffStart = b.startMs + b.speakStartMs;
      silenceWindows.push({ start: Math.max(0, payoffStart - silenceDur), end: payoffStart });
    }
  }

  return {
    durationMs,
    fps,
    totalFrames: Math.ceil((durationMs / 1000) * fps),
    beats,
    chapterCards,
    chapters,
    captionLines,
    voIntervals,
    cutTimes,
    dataDingTimes,
    silenceWindows,
  };
}

/** Binary search for the beat covering time t (chapter cards overlay beats). */
export function beatAt(tl: Timeline, tMs: number): TimelineBeat | null {
  const beats = tl.beats;
  let lo = 0;
  let hi = beats.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const b = beats[mid];
    if (tMs < b.startMs) hi = mid - 1;
    else if (tMs >= b.endMs) lo = mid + 1;
    else return b;
  }
  return beats.length ? beats[Math.min(beats.length - 1, Math.max(0, lo))] : null;
}

export function chapterAt(tl: Timeline, tMs: number): number {
  let c = 0;
  for (const ch of tl.chapters) {
    if (tMs >= ch.startMs) c = ch.index;
  }
  return c;
}

/** Builds the YouTube chapter list from real rendered timings. */
export function youtubeChapters(tl: Timeline): string {
  return tl.chapters
    .map((c) => {
      const s = Math.floor(c.startMs / 1000);
      const m = Math.floor(s / 60);
      const sec = String(s % 60).padStart(2, '0');
      return `${m}:${sec} ${c.title.replace(/[""]/g, '"')}`;
    })
    .join('\n');
}
