/** Shared scene drawing context. */
import { BeatSpec } from './script-data';
import { window4 } from './easing';
import { AMP } from './perception';

export interface SceneCtx {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  /** ms since the start of this beat */
  beatT: number;
  /** ms since the start of the scene group (beats sharing sceneKey) */
  t: number;
  /** PHASE-4 (report §11 Phase 4): ms since the start of the sceneKey run
   *  (every beat sharing this sceneKey, from its first beat). The 12s cap
   *  re-splits long runs into new groups whose gt resets by design (camera,
   *  exit, bokeh machinery) — entrance alphas keyed to the group clock
   *  replayed the host's fade mid-scene at every such seam. The scene clock
   *  never resets inside the run: a character arrives ONCE per scene. */
  sceneT: number;
  /** scene group duration ms */
  d: number;
  /** U6 (Frame Quality Review — MOTION CADENCE): the deterministic event
   *  pulse for this group (0 when nothing is due, else a 0..1 envelope over
   *  a 500ms window every ~3.8s). Long single-staging groups wire ONE of
   *  their own events to it so the image advances with the script. */
  eventPulse?: number;
  /** scene group progress 0..1 */
  p: number;
  /** current beat progress 0..1 */
  beatP: number;
  /** current beat's scene props */
  s: Record<string, any>;
  beat: BeatSpec;
  speaking: boolean;
  /** word onset times local to the beat (ms) */
  wordTimes: number[];
  /** 100-JUDGE AUDIT (Part 8.2): the word TEXTS aligned 1:1 with wordTimes
   *  (same filter, same order) — the viseme estimator consumes the pair to
   *  shape the mouth per the active word. Beat-local, like wordTimes. */
  wordTexts: string[];
  /** P1-6 (report §12.6): word onset times local to the SCENE GROUP (ms) —
   *  the same onsets as wordTimes, in the g.t clock that poseAt consumes. */
  gWordTimes: number[];
  /** P1-6: the film-wide sentence currently being spoken (or last started):
   *  its manifest line id, the previous sentence's id, and ms since it began.
   *  poseAt keys the talk cycle to SENTENCES, not the wall clock. */
  sentenceId?: string;
  /** F-12 / U1: the expression register classified from the active
   *  caption words (expressions-v3.expressionForLine) — scenes fall back
   *  to it when the beat names no explicit register. */
  sentenceRegister: 'focus' | 'shock' | 'wry' | 'warm' | 'concern' | 'deadpan';
  prevSentenceId?: string;
  sentenceT?: number;
  /** P2 U14: the active sentence's total duration — the long-hold
   *  interrupt's key (sentences >= 3.2s in chapters 1-3 fire the take). */
  sentenceDurMs?: number;
  channelName: string;
  nextVideoTitle: string;
  /** v8: this chapter's ambient wash tone (the chapter color journey).
   *  Scenes pass this to paintBg() so a 20-minute film travels through
   *  color instead of one flat white. Optional for backward compat. */
  chapterTone?: 'up' | 'down' | 'gold' | 'neutral';
  /** 100-JUDGE PANEL / Phase 4 item 4.3 — the beat's chapter index (0-based).
   *  The value-plane rotation keys to it (theme.valuePlaneFor), so a scene's
   *  material alternates with the chapter rhythm without per-beat script
   *  changes. */
  chapterIdx: number;
  /** FIX F-06 (VFX review): the chapter's position IN THE SHIPPED CUT
   *  (0-based, -1 when unset) — the chapter slug prints this so the card
   *  numeral ("CHAPTER 03") and the slug ("CHAPTER III") can never
   *  disagree about where the viewer is. */
  chapterCutIdx?: number;
}

export type SceneDrawer = (g: SceneCtx) => void;

// ── PHASE-0 (panel report §7-D2): the caption-vs-headline dedup registry ────
// The scene drawer DECLARES the big on-screen headline text the moment it
// draws it (hostSceneV2); drawCaptions consults this registry and stands
// down for any karaoke window whose words already sit on screen in the
// serif. The director resets the registry per frame, so a headline only
// ever suppresses captions on ITS OWN frame — scrub-safe, deterministic.
const DEDUP_THRESHOLD = 0.6; // ≥60% of the window's words on screen = duplicate

let headlineWords: string[] = [];

const normWord = (w: string): string => w.toLowerCase().replace(/[^a-z0-9%]/g, '');

export function resetHeadlineDedup(): void {
  headlineWords = [];
}

export function declareOnScreenHeadline(text: string): void {
  const words = text.split(/\s+/).map(normWord).filter(Boolean);
  if (words.length) headlineWords = words;
}

// ── PANEL-12 / P2-6 (report §14.6): REACTION SHOTS ───────────────────────────
// The missing emotional grammar: three held-expression beats per film — on
// the twist (c8-fund), the paradox resolve (c7-paradox) and the final
// takeaway (c9-three). The camera pushes toward the host's head zone while
// faceScale renders at 1.4 and the talk envelope pauses. Keyed by sceneKey
// (NOT type — the takeaways chapters have four groups and only the payoff
// one gets the beat).
//
// `amp` is the camera push (calibrated per scene so the collision guard's
// exact-camera pass stays clean — see the tuning notes in director.ts).
// `px/py` is the push pivot: the host's chest zone, chosen so the head
// RISES into frame while the feet stay clear of the caption band.
export interface ReactionSpec {
  atFrac: number;
  durMs: number;
  amp: number;
  px: number;
  py: number;
}
export const REACTIONS: Record<string, ReactionSpec> = {
  // BLUEPRINT Phase 1+5 (report Table 7 + §11 Phase 5): the reaction
  // register rises from the 0.05-0.10 nudge ("a nudge, not a beat") to
  // the panel's numbers — paradox 0.22, fund (the twist) 0.28, three
  // 0.24 — and the windows tighten 2000 -> 1200ms ("a beat, not a
  // hold"). The scenes reframe their content during the window (content
  // recedes while the host comes forward), so the wide reading columns
  // no longer fight the push — see the scene drawers' reaction staging.
  'c7-paradox': { atFrac: 0.3, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.paradox, px: 350, py: 550 },
  // E4 MARKET-STANDARD FIX (review report E4 [P1] — THE COLD OPEN STAGES
  // ITS MONEY MOMENT AS A PLAIN CHART): the film's HOOK earns the
  // reaction grammar — the take fires at the $100B verdict window and the
  // camera answers with a CENTERED push (amp 0.09 — the envelope math
  // keeps the right-column ledger inside the frame at peak zoom; the
  // panning close-ups the twist/paradox pivots use belong to scenes that
  // re-stage their content for the window). The crossChart hostSmall
  // inherits the take automatically (it fires at every hostSmall site
  // with a REACTIONS window), so the opening argument finally gets the
  // character beat.
  'co-cross': { atFrac: 0.52, durMs: AMP.reactionWindowMs, amp: 0.09, px: 960, py: 540 },
  // P0-3 (audit Table 2): the twist reaction pivots ON the re-staged host
  // (x=1650, head breaking the 493 wall) — px 1700 keeps his whole envelope
  // inside the frame through the full 0.55 push (right edge 1842 → 1909).
  // CONTACT VERB edition: the host re-staged to x=1395 (hand braced ON the
  // 493 wall at 1350) — the pivot follows him (px 1420) so the twist
  // close-up frames host-braced-against-the-wall, hand planted.
  'c8-fund': { atFrac: 0.42, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.fund, px: 1420, py: 560 },
  'c9-three': { atFrac: 0.4, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.three, px: 500, py: 560 },
  // U15 (review report U15 — REACTION STAGING ON THE HERO NUMBERS): the
  // film needs 3-5 reaction close-ups on the numbers the thumbnails are
  // made of. co-question follows the $3.7M tax-bill card (the face the
  // audience should wear at the film's own price tag); e3-turn and
  // e3-critique bracket the 500-line-items direct-indexing reveal. The
  // windows ride the same take() grammar and the shock register.
  'co-question': { atFrac: 0.5, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.paradox, px: 500, py: 560 },
  'e3-turn': { atFrac: 0.36, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.three, px: 500, py: 560 },
  'e3-critique': { atFrac: 0.3, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.paradox, px: 1420, py: 560 },
  // U2 (Visual QA report — REACTIONS ON THE HERO NUMBERS): the film's
  // thumbnail frames get the reaction grammar — the $3.7M total, the 7-year
  // seal, the collar's collapse, the CRT-wins verdict and the framework
  // reveal. Windows ride the same take() clock as every other key; pivots
  // sit on each scene's host chest zone.
  'c1-tax': { atFrac: 0.45, durMs: AMP.reactionWindowMs, amp: 0.12, px: 700, py: 560 },
  'e2-lock': { atFrac: 0.5, durMs: AMP.reactionWindowMs, amp: 0.11, px: 640, py: 560 },
  'e4-collar': { atFrac: 0.55, durMs: AMP.reactionWindowMs, amp: 0.11, px: 800, py: 500 },
  'e5-valur': { atFrac: 0.55, durMs: AMP.reactionWindowMs, amp: 0.11, px: 640, py: 500 },
  'fw-table': { atFrac: 0.6, durMs: AMP.reactionWindowMs, amp: 0.10, px: 960, py: 520 },
  // UPGRADE U-C2 (one emotional beat per chapter): the remaining hero-number
  // beats join the reaction grammar - Enron's -96% trough (cold open), the
  // $4B plan sale (Exit 1), the $864B slab (Exit 3), the 7520 rate (Exit 5)
  // and the 100%-of-paths slab (Exit 6). Amps ride the certified 0.10-0.12
  // band; pivots sit on each scene's host chest zone.
  'co-enron': { atFrac: 0.5, durMs: AMP.reactionWindowMs, amp: 0.11, px: 500, py: 560 },
  'e1-bezos': { atFrac: 0.45, durMs: AMP.reactionWindowMs, amp: 0.11, px: 700, py: 560 },
  'e3-scale': { atFrac: 0.45, durMs: AMP.reactionWindowMs, amp: 0.12, px: 640, py: 540 },
  'e5-crt': { atFrac: 0.5, durMs: AMP.reactionWindowMs, amp: 0.10, px: 640, py: 500 },
  'e6-numbers': { atFrac: 0.5, durMs: AMP.reactionWindowMs, amp: 0.11, px: 700, py: 540 },
  // U8 (Frame Quality Review Part 3 — REACTIONS ON EVERY HERO NUMBER): the
  // newly-flagged hero keys join the grammar — the kill-card stakes (the
  // WRONG-ANSWER beat is the chapter's emotional floor), the Elm-Wealth
  // ">50%" verdict card and the decay-curve fee-drain. Pivots sit on each
  // scene's host chest zone; amps ride the certified 0.10-0.12 band.
  'e1-kill': { atFrac: 0.42, durMs: AMP.reactionWindowMs, amp: 0.10, px: 520, py: 560 },
  'e3-elm': { atFrac: 0.45, durMs: AMP.reactionWindowMs, amp: 0.11, px: 620, py: 560 },
  'e6-decay': { atFrac: 0.5, durMs: AMP.reactionWindowMs, amp: 0.10, px: 640, py: 540 },
};

/** S19 (Visual QA report — THE PILL RE-STATING STATEMENT BEATS): the dedup
 *  threshold is per-call so statement scenes (bigText / stampCard, where the
 *  headline IS the message) can stand the captions down at a lower overlap
 *  while data scenes keep the conservative 0.6. */
export function captionDuplicatesHeadline(windowWords: string[], threshold = DEDUP_THRESHOLD): boolean {
  if (!headlineWords.length || !windowWords.length) return false;
  const ws = windowWords.map(normWord).filter(Boolean);
  if (!ws.length) return false;
  const head = new Set(headlineWords);
  let hits = 0;
  for (const w of ws) if (head.has(w)) hits++;
  // S-16 (Frame Quality Review): a window carrying MORE new words than
  // shared ones is new information, not a restatement — it never stands
  // down, whatever the threshold.
  if (ws.length - hits > hits) return false;
  return hits / ws.length >= threshold;
}

/**
 * The reaction envelope 0..1 for this frame — a pure function of
 * (sceneKey, group time, group duration), so the camera push in
 * director.cameraV2 and the face/talk changes in the scene drawer key off
 * the SAME clock and can never drift apart. 320ms ease in / hold / 320ms
 * ease out; the window clamps to stay inside the group.
 */
export function reactionAt(sceneKey: string, gt: number, d: number): number {
  const spec = REACTIONS[sceneKey];
  if (!spec) return 0;
  const dur = Math.min(spec.durMs, Math.max(900, d * 0.3));
  let start = Math.max(1400, d * spec.atFrac);
  start = Math.min(start, Math.max(800, d - dur - 250));
  return window4(gt, start, start + 320, start + dur - 320, start + dur);
}

/**
 * 100-JUDGE PANEL / Phase 1 item 3 — TAKE GRAMMAR (report §6 Phase 1):
 * the reaction window's absolute start time on the SAME clock
 * reactionAt() consumes — so the take() helper (the 2-frame hold +
 * 20% overshoot + blink + double-bounce) can fire at the window's own
 * start and the two envelopes can never drift apart. Returns -1 when
 * the scene has no reaction window (the caller skips the take).
 */
export function reactionStart(sceneKey: string, gt: number, d: number): number {
  const spec = REACTIONS[sceneKey];
  if (!spec) return -1;
  const dur = Math.min(spec.durMs, Math.max(900, d * 0.3));
  let start = Math.max(1400, d * spec.atFrac);
  start = Math.min(start, Math.max(800, d - dur - 250));
  // the take fires only while the window is actually live at this gt
  return gt >= start && gt <= start + dur ? start : -1;
}
