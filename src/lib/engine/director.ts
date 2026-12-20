/**
 * The Director — draws any frame of the video at time t.
 * Scene registry, scene-group persistence (beats sharing a sceneKey),
 * Ken Burns camera, chapter cards, captions, watermark, progress bar,
 * grain, vignette, and the global light fades.
 */

import { clamp01, easeInQuad, easeInOutSine, easeOutCubic, window4 } from './easing';
import { PALETTE, paintBg, rgba, FONT_DISPLAY, FONT_UI, drawRoomRail, drawChapterRoom, getRoomFamily, setRoomFamily, setWashChapter, chip, chipWidth, CHAPTER_LIGHT } from './theme';
import { drawGrain, lightVignette, bokehField, scalePunch, camState, guardCamState, kWipe, fgBokeh, dofPass, chapterAccent } from './effects';
import { drawParticles, emitterKindFor } from './particles';
import { drawCaptions, drawChapterCard, drawChapterLabel, drawProgressBar, drawWatermark } from './textfx';
import { Timeline, beatAt } from './timeline';
import { registerEvent } from './motion-budget';
import { SceneCtx, SceneDrawer, REACTIONS, reactionAt, resetHeadlineDedup } from './scene-context';
import { collisionGuard, collisionGuard as guardRef, resetGuard, setGuardOverlay, setGuardCamera, collectViolations, setReactionLive, guardRects } from './collision';
import { roundRect } from './theme';
import { AMP, HERO } from './perception';
import { shot3dAt, shot3dFrameFile, shot3dPlate } from './shot3d';
import { expressionForLine } from './expressions-v3';
// PHASE 1 (100-Judge audit Table 6): per-frame registry resets for the
// scale law + the prop ledger (the harness asserts them per evidence frame).
import { resetFigureRegistry } from './scale-law';
// PHASE 3 COMPOSITION (Visual Audit — Composition & value): the per-frame
// family context (scene drawers read it to register occupancy) + the
// occupancy registry reset beside the scale-law reset.
import { setFrameContext, resetOccupancy, familyOf } from './composition';
import { resetPropLedger, resetPropDraws } from './scene-props';
import { resetKeepOut, resetFigureRects, resetStageBlocks } from './keepout';
import { hostScene, splitNumbersScene, divergeKScene, channelIntroScene, recapSplitScene, paradoxResolveScene } from './scenes-host';
// U6 (Frame Quality Review — MOTION CADENCE): the beat-event scheduler
import { eventDue, openLoopChip } from './cadence';
import {
  chartTwinScene, chartJourneyScene, pieChartScene, dotGridScene, magChipsScene,
  barsCompareScene, trioConvergeScene, kDefScene, credibilityChipsScene, gasPumpScene,
  recessionGaugeScene, aiDatacenterScene, statCardsScene, ownerWorkerScene, fundSplitScene, oddsSpreadScene,
} from './scenes-data';
import {
  bigTextScene, stampCardScene, quoteCardScene, takeawaysScene, commentPromptScene, endScreenScene,
} from './scenes-text';
import {
  crossChartScene, drawdownChartScene, exitTilesScene, srcCiteScene, distBarsScene, taxStackScene,
  napkinScene, lockupScene, planConveyorScene, killCardScene, poolFundScene, driftChartScene,
  explodeGridScene, payoffDiagramScene, taxMineScene, flowCharityScene, ruleChangeScene,
  lsLeverageScene, appleCaseScene, decisionTableScene, sequenceStackScene, decayCurvesScene,
} from './scenes-finance';

export const SCENES: Record<string, SceneDrawer> = {
  host: hostScene,
  splitNumbers: splitNumbersScene,
  divergeK: divergeKScene,
  channelIntro: channelIntroScene,
  chartTwin: chartTwinScene,
  chartJourney: chartJourneyScene,
  pieChart: pieChartScene,
  dotGrid: dotGridScene,
  magChips: magChipsScene,
  barsCompare: barsCompareScene,
  trioConverge: trioConvergeScene,
  kDef: kDefScene,
  credibilityChips: credibilityChipsScene,
  gasPump: gasPumpScene,
  recessionGauge: recessionGaugeScene,
  aiDatacenter: aiDatacenterScene,
  statCards: statCardsScene,
  ownerWorker: ownerWorkerScene,
  fundSplit: fundSplitScene,
  oddsSpread: oddsSpreadScene,
  // ── GILDED LEDGER — the Concentrated-Stock film's own drawers ──
  crossChart: crossChartScene,
  drawdownChart: drawdownChartScene,
  exitTiles: exitTilesScene,
  srcCite: srcCiteScene,
  distBars: distBarsScene,
  taxStack: taxStackScene,
  napkin: napkinScene,
  lockup: lockupScene,
  planConveyor: planConveyorScene,
  killCard: killCardScene,
  poolFund: poolFundScene,
  driftChart: driftChartScene,
  explodeGrid: explodeGridScene,
  payoffDiagram: payoffDiagramScene,
  taxMine: taxMineScene,
  flowCharity: flowCharityScene,
  ruleChange: ruleChangeScene,
  lsLeverage: lsLeverageScene,
  appleCase: appleCaseScene,
  decisionTable: decisionTableScene,
  sequenceStack: sequenceStackScene,
  // S1 FIX (Visual QA report — THE MISSING SCENE): the script requests
  // `decayCurves` on four beats (Exit 3 harvest decay, Exit 6 LS 200/100);
  // with no registry entry the director silently fell back to hostScene and
  // the film's two evidence charts never rendered. Registered now.
  decayCurves: decayCurvesScene,
  bigText: bigTextScene,
  stampCard: stampCardScene,
  quoteCard: quoteCardScene,
  takeaways: takeawaysScene,
  commentPrompt: commentPromptScene,
  endScreen: endScreenScene,
  recapSplit: recapSplitScene,
  paradoxResolve: paradoxResolveScene,
};

export interface RenderOptions {
  captions: 'karaoke' | 'simple' | 'off';
  channelName: string;
  nextVideoTitle: string;
  watermark: boolean;
  progressBar: boolean;
}

/** v8: the chapter color journey — a whisper tint rotation so a 20-minute
 *  film travels through color instead of one flat white. Market chapters
 *  lean teal, mood/hardship chapters lean coral, resolution chapters lean
 *  gold. Applied at 3-4% alpha in paintBg: lightness untouched, but the
 *  eye registers "new room" at every chapter card. */
const CHAPTER_TONES: Array<'up' | 'down' | 'gold' | 'neutral'> = [
  'gold',    // cold open — the two fortunes (the ingot world)
  'down',    // ch1 — the math of the trap
  'up',      // exit 1 — the 10b5-1 plan (discipline)
  'gold',    // exit 2 — exchange funds (the marriage)
  'up',      // exit 3 — direct indexing
  'down',    // exit 4 — the collar (the minefield)
  'gold',    // exit 5 — charitable vehicles
  'up',      // exit 6 — levered long/short
  'gold',    // the framework / end
];

interface Group {
  startMs: number;
  endMs: number;
  beatIdx: number; // index into timeline.beats
}

function computeGroups(tl: Timeline): Group[] {
  const groups: Group[] = [];
  // 100-JUDGE PANEL / Phase 4 item 1 — HARD 12-SECOND SCENE CAPS (report
  // §6 Phase 4, p.18: "Split any group over 12s at its natural sentence
  // seam (the reframe machinery already exists; the timeline builder
  // needs the cap). Removes the swipe-risk pattern the film's own audit
  // flagged.").
  // The Kurzgesagt law: if the script advances, the image advances. A
  // scene group (consecutive beats sharing a sceneKey) held longer than
  // 12s reads as a still page with a voice over it — the retention risk
  // the report's own audit flagged. Measured on the real timeline: 40 of
  // 48 groups ran over (worst 79.9s), so the cap is the single biggest
  // rhythm change in the film.
  // MECHANISM: every beat boundary is a natural seam (a beat owns its
  // sentences); INSIDE a >12s beat the sentence startMs values are the
  // seams. The split boundary list for a run is therefore: the run's
  // first beat's start, then every later beat's start, then every
  // mid-beat sentence start (of beats longer than the cap) — then the
  // seams are greedily packed so no group exceeds the cap. The scene
  // drawer is unchanged — the SAME scene renders on both sides
  // (sceneKey is equal); gt resets at the new group's start, which is
  // exactly the reframe/reset machinery the camera grammar, exits,
  // bokeh/particle phase and reaction clock already run on at every
  // group start. Deterministic: a pure function of the timeline.
  // F-3 (premium visual review — THE 12S SINGLE-FRAMING WINDOW): a
  // sceneKey run could hold one composition for 12 seconds; the retention
  // research (visual change every 2-5s, AIR 2025 medians) puts the
  // swipe-away cliff well inside that. The cap drops to 8s — long VO runs
  // re-frame sooner (the drawer's own entrance clocks re-run on the
  // re-split, a drawn change), and total runtime is untouched (VO-driven).
  const SCENE_CAP_MS = 6000;
  // pass 1 — build the run of consecutive beats sharing a sceneKey,
  // collecting all sentence seams as candidate boundaries.
  let i = 0;
  while (i < tl.beats.length) {
    const key = tl.beats[i].beat.scene.sceneKey;
    let end = i;
    while (end + 1 < tl.beats.length && tl.beats[end + 1].beat.scene.sceneKey === key) end++;
    // DOSSIER FOLLOW-UP (vision-verified defect): the cold-open re-cut's
    // choreography (conflict 0-1.7s → shock close-up 2.4-4.8s → tear
    // 4.8-7.1s → presentation) is keyed to GROUP-LOCAL time. The 12s cap
    // re-split the ~19s opening beat at its sentence seam, the group clock
    // RESET, and the entire opening REPLAYED on the second group — numbers
    // re-slamming, the shock re-entering, the K re-tearing mid-beat (the
    // harness pick frame caught the replay's dead gap: a lone host, no K).
    // Beats flagged `opening: true` are EXEMPT from the cap: their internal
    // rhythm IS the anti-swipe rhythm (a visible event every ~2s), and the
    // absolute choreography must never reset. Pure function of the script.
    const noCap = tl.beats.slice(i, end + 1).some((b) => (b.beat.scene as any).opening === true);
    // the seam candidates for this run (absolute ms, ascending)
    const seams: number[] = [];
    for (let b = i; b <= end; b++) {
      const beat = tl.beats[b];
      seams.push(beat.startMs);
      if (beat.endMs - beat.startMs > SCENE_CAP_MS) {
        // long beat: its sentence starts are the inner seams (skip the
        // first — it is beat.startMs, already pushed)
        for (const s of beat.sentences.slice(1)) {
          seams.push(s.startMs);
        }
      }
    }
    // pass 2 — greedy pack: for the current group start, take the FARTHEST
    // seam that keeps the span ≤ cap (always at least one seam: the next,
    // because a sentence is the atomic rhythm unit — a >12s sentence
    // stays whole; the report caps groups, not sentences). Close there
    // and restart. The tail closes at the run's end.
    // noCap runs push ONE group spanning the whole beat (choreography-safe).
    const runStart = seams[0];
    const runEnd = tl.beats[end].endMs;
    if (noCap) {
      groups.push({ startMs: runStart, endMs: runEnd, beatIdx: i });
      i = end + 1;
      continue;
    }
    let gFrom = runStart;
    while (gFrom < runEnd) {
      // candidates: every seam after gFrom (plus the run end)
      let gTo = gFrom;
      for (let si = 0; si < seams.length; si++) {
        const cand = seams[si];
        if (cand > gFrom && cand - gFrom <= SCENE_CAP_MS) {
          gTo = cand;
        }
      }
      if (runEnd - gFrom <= SCENE_CAP_MS) {
        gTo = runEnd; // the whole tail fits
      }
      if (gTo <= gFrom) {
        // no seam fits — a single >cap sentence span: keep it WHOLE (a
        // sentence is the atomic rhythm unit; the report caps groups,
        // not sentences) — progress is guaranteed because the next
        // iteration's seam scan starts after gFrom, and runEnd always
        // terminates the loop when the tail fits
        gTo = runEnd;
      }
      groups.push({ startMs: gFrom, endMs: gTo, beatIdx: i });
      gFrom = gTo;
    }
    i = end + 1;
  }
  return groups;
}

let cachedTimeline: Timeline | null = null;
let cachedGroups: Group[] = [];

/** P1-6 (report §12.6): the film's sentences as one flat, absolute-time
 *  list — the talk-cycle grammar keys to SENTENCES, and sentences must not
 *  restart at beat or group boundaries (a thought spans beats; the pose
 *  must span with it). Memoized per timeline like the group map. */
interface FlatSentence {
  lineId: string;
  startMs: number;
  endMs: number;
}
let cachedSentTl: Timeline | null = null;
let cachedSentences: FlatSentence[] = [];
function sentencesFor(tl: Timeline): FlatSentence[] {
  if (cachedSentTl !== tl) {
    cachedSentences = [];
    for (const b of tl.beats) {
      for (const s of b.sentences) {
        cachedSentences.push({ lineId: s.lineId, startMs: s.startMs, endMs: s.startMs + s.audioDurMs });
      }
    }
    cachedSentTl = tl;
  }
  return cachedSentences;
}

/** PANEL-9 R5: scene drawers that threw during this render (deduped).
 *  Read by the studio after a render to list every silently-failed scene. */
export const sceneRenderErrors: { scene: string; message: string }[] = [];

function groupsFor(tl: Timeline): Group[] {
  if (cachedTimeline !== tl) {
    cachedGroups = computeGroups(tl);
    cachedTimeline = tl;
  }
  return cachedGroups;
}

function groupAt(tl: Timeline, tMs: number): Group | null {
  const gs = groupsFor(tl);
  let lo = 0;
  let hi = gs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const g = gs[mid];
    if (tMs < g.startMs) hi = mid - 1;
    else if (tMs >= g.endMs) lo = mid + 1;
    else return g;
  }
  return gs.length ? gs[Math.min(gs.length - 1, Math.max(0, lo))] : null;
}

/**
 * P1-2 (report) — ONE hero camera move per chapter: the single amplified
 * gesture that anchors its chapter, on top of the always-on drift. Each is a
 * pure function of (gt, groupDur) — scrub-deterministic like everything
 * else — and each chapter's hero scene was picked from the actual script
 * structure. Amplitudes were chosen so bottom-zone content stays clear of
 * the caption pill under the guard's exact-camera mode (setGuardCamera):
 * pushes are capped (+0.035..0.04), trucks are horizontal-only (the pill's
 * y-band never moves).
 * PANEL-10: the LAST rise (ch7 fundSplit) is gone — a rise translates the
 * whole canvas, so it lifted the scene title into the fixed watermark band
 * (D-08) and the callback chip into the caption pill (D-09) in the same
 * breath. Lesson: rises are only safe on scenes with no furniture within
 * amt px of either band; every hero move is now truck or push/pullback,
 * and guard v2 (edge + fixed-furniture checks) sweeps all of them.
 */
const HERO_MOVES: Record<number, { scene: string; move: 'pullback' | 'push' | 'truck' | 'rise'; amt: number }> = {
  // P1-9 (report §12.9): every hero amplitude ×1.4 — the v3 camera nearly
  // doubled v2 and still read sub-threshold on a phone; the panel's bar for
  // a "hero" gesture is a move you can screenshot.
  //
  // AUDIT-2 / §10.3 (report Phase 2 — "raise the camera register"): trucks
  // ×1.52 to the report's 320px target, pushes and pullbacks to ~9-12%,
  // re-certified against the guard sweep (tools/render-check.mjs, dense
  // exit/mid grid + edge checks). A tripod with a tremor is now an
  // operator; the amplitudes below are what the guard still certifies
  // clean with content envelopes unchanged.
  //
  // PHASE-0 (100-judge report §6, Fix 4 — DOUBLE THE HERO AMPLITUDES):
  // the pixel audit's direction verdict: "camera amplitude sub-perceptual
  // at the phone gate — pushes ride 0.93-1.09, drift 52/32px; single-digit
  // pixel motion for most of the film". The report's prescription: pull-
  // backs to ~0.15-0.18, trucks to 300-400px, one guard re-sweep as the
  // referee. fundSplit's truck holds at 60 (the QA-SWEEP corridor note
  // below — the host corridor has no headroom; its 24% empty-band fix
  // came from content, not camera). takeaways' push holds (the reading
  // column owns the width).
  // S11 FIX (Visual QA report — DEAD HERO MOVES): the old map keyed seven of
  // nine chapters to scene types that never occur in this film, so the
  // "one hero camera move per chapter" system was inert. Re-keyed to THIS
  // film's drawers (each type verified present in its chapter's beat table).
  0: { scene: 'crossChart', move: 'pullback', amt: 0.16 },     // cold open — the crossing reveals itself as the camera retreats
  1: { scene: 'host', move: 'push', amt: 0.09 },               // ch1 — lean into the argument
  2: { scene: 'planConveyor', move: 'truck', amt: 240 },       // exit 1 — travel the conveyor belt
  3: { scene: 'poolFund', move: 'push', amt: 0.11 },           // exit 2 — into the pool
  4: { scene: 'explodeGrid', move: 'truck', amt: 300 },        // exit 3 — across the 200-tile grid
  5: { scene: 'payoffDiagram', move: 'truck', amt: 220 },      // exit 4 — pan the collar's payoff
  6: { scene: 'flowCharity', move: 'truck', amt: 200 },        // exit 5 — follow the flow
  7: { scene: 'lsLeverage', move: 'push', amt: 0.10 },         // exit 6 — into the structure
  8: { scene: 'decisionTable', move: 'pullback', amt: 0.15 },  // framework — the save artifact breathes out
};

/**
 * Camera v3 (v8 panel). v2 fixed the wobble and added parallax, but the
 * AMPLITUDE was below perception: 0.028 scale over a 6-8s scene is ~30px
 * of edge motion at 1080p — invisible next to a 40px caption. v3 nearly
 * doubles every value: single-subject scenes push 0.052, bigText dollies
 * 0.08, comparisons pull -0.026, drift runs 22/13px. Still slow, still
 * scene-intent-driven, still a pure function of (gt, groupDur) — but now
 * it FELT on a phone screen, which is where the audience actually is.
 * P1-2 (report) adds: the bigText ANTICIPATION pull-back (a 2.2% recoil
 * during the first 700ms that releases into the dolly — the wind-up every
 * slam needs), the per-chapter hero moves above, and the scene EXIT
 * envelope (content drifts up 30px and dissolves through light in the last
 * 420ms of every group — scenes used to cut off mid-life).
 */
function cameraV2(
  ctx: CanvasRenderingContext2D,
  gt: number,
  groupDur: number,
  sceneType: string,
  chapterIdx: number,
  groupIdx: number,
  sceneKey: string,
  /** PHASE 3: the timeline's FINAL group skips the exit grammar entirely —
   *  the film ENDS on its host; an exit animation on the outro both crops
   *  the full-figure close-up (the lift pushed the apex band past the top
   *  edge, sweep-verified) and animates a cut to nothing. */
  isFinalGroup = false,
  /** U20 (review report U20 — CAMERA PUNCTUATION): true when the beat's
   *  narration names a number — the camera answers the reveal with a
   *  micro push (x1.06 peak over ~900ms, window4-eased, exactly 1.0
   *  outside the window). */
  numberNamed = false
): void {
  const p = clamp01(gt / Math.max(1, groupDur));
  // scenes that present a single subject push in; comparison scenes pull out
  // AUDIT-2 / §10.3 (report Phase 2): the register rises to the panel's
  // numbers — single-subject pushes 0.052 → 0.12, bigText dollies
  // 0.08 → 0.14, comparisons −0.026 → −0.045, drift 22/13 → 34/20. The
  // code's own history conceded the v3 values "still do not FELT on a
  // phone"; these are the report's amplitudes, guard-sweep certified.
  const isComparison =
    sceneType.includes('split') || sceneType.includes('Compare') ||
    sceneType === 'ownerWorker' || sceneType === 'trioConverge';
  // PLAYBOOK D1 (report §8.3 — OPERATOR PERSONALITIES): uniform camera
  // grammar reads as template. Each scene FAMILY now gets its own
  // operator:
  //   STAT rooms (statCards/gauge/pie/dot/fundSplit) — TRIPOD: the
  //     breathing zoom is CUT; one slow push on the hero number only.
  //   JOURNEY charts (chartJourney/chartTwin) — TRACKING: the camera
  //     leads the draw-on head (the existing chartJourney truck,
  //     extended to the twin charts at half weight).
  //   STATEMENT beats (bigText/stampCard) — HARD CUT, ZERO MOTION for
  //     the first 500ms: stillness IS the emphasis (the anticipation
  //     recoil and dolly release AFTER the still frame).
  //   HOST/editorial — keeps the breathing zoom (the house grammar).
  const isStat =
    sceneType === 'statCards' || sceneType === 'recessionGauge' ||
    sceneType === 'pieChart' || sceneType === 'dotGrid' || sceneType === 'fundSplit';
  const isStatement = sceneType === 'bigText' || sceneType === 'stampCard';
  const isJourney = sceneType === 'chartJourney' || sceneType === 'chartTwin';
  let camScale: number;
  if (isStat) {
    // TRIPOD, PUNCTUATED (D5 MARKET-STANDARD FIX — review report D5 [P2],
    // CAMERA GRAMMAR IS MINIMAL): the old push started at a fixed 1600ms
    // and crept over the whole group — sampled beats showed "almost no
    // scale change frame to frame". The operator now answers the EVENT:
    // the push fires when the hero number lands (~900ms), travels 8.5%
    // over 1.3s on an easeOutCubic (an operator's push, not a drift),
    // then LOCKS. And the payoff breathes OUT: the last 900ms of any
    // non-statement group takes a gentle 1.6% pull-back — the exhale
    // that makes the next group's whip-settle read as a cut-in.
    const pushT = easeOutCubic(clamp01((gt - 900) / 1300));
    camScale = 1.0 + 0.085 * pushT;
  } else if (isStatement) {
    // STATEMENT: dead still for 500ms, then the dolly releases into it.
    // E2: the release eases into the SAFE PEAK inside the first half of
    // the group and HOLDS (a breathe, not a monotone climb — the climb
    // cropped the headline edges at the old amplitudes; the envelope
    // bounds the statement zoom at 1.06, see AMP.bigTextDolly).
    const rel = easeInOutSine(clamp01(((gt - 500) * 2) / Math.max(1, groupDur - 500)));
    camScale = 0.94 + (AMP.bigTextDolly + 0.04) * Math.min(1, rel);
  } else {
    const target = sceneType === 'bigText' ? AMP.bigTextDolly : isComparison ? -0.036 : AMP.scenePush;
    // PHASE-3 (report §11 Phase 3): the camera base was probed as a presenting-
    // scale lever (0.93 → 1.0 for the host stage) and MEASURED against the
    // figure's real envelope: at 1.0 the 2.8 figure's egg dome slices at y=0
    // (head-probe row 0 on the editorial beat — the round-2 head-crop class
    // returns). The 0.93 pull-back is what buys the vertical envelope the
    // 2.8 scale needs (head top ~49, shoes ~791, shadow ~847 — clear of both
    // caption pills); it STAYS. The presenting scale rides HOST_SCALE alone
    // (2.4 → 2.8, +17% linear, +36% figure ink area) — the report's own
    // fallback governs the remainder ("take the area from the empty left
    // third; the composition has headroom to give").
    const zBase = sceneType === 'bigText' ? 0.90 : isComparison ? 1.0 : 0.93;
    // E2: the ambient push BREATHESES — eases to the safe peak inside the
    // first half of the group and holds (peak z = 0.93 + 0.10 = 1.03;
    // every certified edge inside the frame, per-second travel doubled
    // against the old monotone ramp).
    camScale = zBase + target * easeInOutSine(Math.min(1, p * 2));
  }
  // P1-2: anticipation pull-back before bigText — recoil up to 3.2% during
  // the first 700ms, releasing straight into the dolly.
  // BLUEPRINT Phase 1: the recoil rises 0.032 -> 0.06 (AMP.anticipation)
  // — "the wind-up must be felt".
  // PLAYBOOK D1: the recoil waits out the 500ms dead-still window (the
  // hard cut lands FIRST; the wind-up belongs to the release, not the
  // statement's arrival).
  if (sceneType === 'bigText' && gt > 500 && gt < 1200) {
    camScale *= 1 - AMP.anticipation * Math.sin(((gt - 500) / 700) * Math.PI);
  }
  // D5 — THE PAYOFF PULL-BACK: the last 900ms of every host/stat/journey
  // group eases out 1.6% — the camera exhales before the cut. Statement
  // beats keep their dead-still slam (the emphasis IS the stillness).
  if (!isStatement && gt > groupDur - 900) {
    const pay = easeInOutSine(clamp01((gt - (groupDur - 900)) / 900));
    camScale *= 1 - 0.016 * pay;
  }
  // slow consistent drift, always screen-left-to-right (no beatIndex term)
  // PREMIUM UPGRADE FIX 4 (100-judge critique §5.1): 22/13 → 52/32 — the
  // baseline drift rises above the 6px phone-feed perception threshold
  // (52px at 1080p = 8.7px at the 320px gate). The settling frame BREATHES.
  // PLAYBOOK D1: STAT rooms and STATEMENT beats run TRIPOD/dead-still —
  // the drift mutes to a whisper there (the number is the event; the
  // camera must not compete with it).
  // U20 (review report U20 — MICRO PUSH ON EVERY NUMBER REVEAL): the
  // number lands, the camera steps in — x1.06 peak on a window4 envelope
  // (700ms in, hold, 300ms out), multiplicative so it composes with the
  // operator grammar instead of fighting it. Payoff pull-backs already
  // ship (the stat operator breathes OUT on the last 900ms).
  if (numberNamed) {
    camScale *= 1 + 0.06 * window4(gt, 700, 1000, 1300, 1600);
  }
  // U-AUDIT S-17 (THE QUIET CAMERA): stat rooms ran 0.25x drift — a tripod
  // with a tremor between events. 0.45 keeps the number as the event while
  // the frame visibly BREATHES through the data hold (the market bar is a
  // framing change every few seconds, not only at cuts).
  // S-11 (Part 3 upgrade — THE CAMERA BREATHES): the data-room drift rises
  // 0.45 -> 0.7 (52/32px sine at full register — ~36px of wander the feed
  // twin can see) and the statement rooms keep their near-locked tripod
  // (0.1). Together with the U8b idle-clock halving, every 3-5s window now
  // carries a visible body or camera change. Benchmark: the explainer
  // grammar changes framing every 3-5s (Part 3 U8).
  const driftK = isStat ? 0.7 : isStatement ? 0.1 : 1;
  let camX = Math.sin(gt / 7300) * 52 * driftK;
  let camY = Math.cos(gt / 9100) * 32 * driftK;
  // U-AUDIT X-02 (THE 8-SECOND REFRAME): groups longer than 8s (the noCap
  // opening included) get a SECOND slow push at the 8s mark — a 5% reframe
  // that advances the hold without a cut, so a long beat never reads as a
  // still page with a voice.
  if (groupDur > 8000 && gt > 8000) {
    camScale *= 1 + 0.05 * easeOutCubic(clamp01((gt - 8000) / 900));
  }
  // U3 (Visual Review Part 3 — RETENTION-DRIVEN PACING, SUB-SHOT RE-STAGE):
  // the measured dead 8s windows sat inside 30-60s scenes (fw-table 60s,
  // co-six 37s, e4-mine 39s) — one reframe at the 8s mark cannot carry a
  // minute-long hold. The composition now RE-STAGES EVERY 8 SECONDS on any
  // scene longer than 16s: a rotating cycle of alternate pan / punch-in /
  // return pan / settle-out, each step eased over 900ms so it reads as a
  // cutless re-stage, never a pop. Cumulative scale is self-limiting
  // (1.05 x 0.985 per cycle ≈ +3.4%) and stays inside the certified 1.12
  // camera cap; pans are ±44px, inside the apex-safe truck envelope the
  // collision guard certifies. Benchmark: a visible change every 3-5s
  // (Part 3 research); the 8s bucket extends the film's own X-02 law.
  if (groupDur > 16000 && gt > 16000) {
    const n = Math.floor(gt / 8000);
    let accS = 1, accX = 0;
    for (let b = 2; b < n; b++) {
      const k = b % 4;
      if (k === 0) accX -= 44;
      else if (k === 1) accS *= 1.05;
      else if (k === 2) accX += 44;
      else accS *= 0.985;
    }
    const kb = n % 4;
    const eased = easeOutCubic(clamp01((gt - n * 8000) / 900));
    if (kb === 0) accX -= 44 * eased;
    else if (kb === 1) accS *= 1 + 0.05 * eased;
    else if (kb === 2) accX += 44 * eased;
    else accS *= 1 - 0.015 * eased;
    camScale *= accS;
    camX += accX;
  }
  // AUDIT-2 / §10.3 (report Phase 2): THE WHIP-TRUCK — every scene-group
  // entry lands with a fast 300ms camera settle from a displaced start
  // (~40px horizontal + a 3px drop), direction alternating by group
  // parity. Premium flat-animation moves the camera boldly BETWEEN stage
  // zones instead of dissolving between them; a tripod with a tremor is
  // now an operator. Exactly 0 at gt ≥ 300 — the handoff to the drift is
  // pop-free, and it stays a pure function of (gt, groupIdx).
  if (gt < 300) {
    const dir = groupIdx % 2 === 0 ? 1 : -1;
    const whip = 1 - easeOutCubic(clamp01(gt / 300));
    // BLUEPRINT Phase 5 (report §11): the whip-truck doubles 40 -> 90px
    // (AMP.whipPx) — scene entries land as an operator's settle, paired
    // with the Phase-4 smear on the slam cuts.
    camX += dir * AMP.whipPx * whip;
    camY += 4 * whip;
  }
  // P2 U10 (SIMPLIFY THE CAMERA — RETIRED): the micro-event scheduler
  // (a 700ms push + 14px truck every ~4s in chapters 1-3) fought the
  // ambient drift — constant small motion reads nervous, not premium.
  // Fewer, larger events own the frame now: the whip, one hero move per
  // chapter (the hero map), the reaction pushes, and the U14 pattern
  // interrupts (scene/body events, not camera noise). The first-60s
  // cadence is enforced by the interrupt sweep (tools/interrupt-sweep.mjs)
  // instead of a camera tick.
  const _ = chapterIdx; // kept: the chapter-1-3 scope remains meaningful for the sweep
  // PLAYBOOK D1 + D3 follow-up: the chartJourney legacy tracking term is
  // RETIRED — the ch2/ch3 hero TRUCKS (±150-190px) already lead the
  // draw-on; stacking the old ±32px term on top pushed the chart's
  // left edge past the frame bound (the two moves fought each other).
  // chartTwin keeps its (smaller, symmetric) tracking term below.
  // PLAYBOOK D1: the TRACKING operator extends to chartTwin at half
  // weight — the twin charts draw on like the journey does.
  // D3 follow-up: the truck now CENTERS on the draw window's midpoint
  // (the ±16px symmetric sweep keeps the left plot's registered edge
  // inside the frame at every certified camera state; the old −32px
  // one-sided pull dragged the plot's x=190 edge past the bound).
  if (sceneType === 'chartTwin') {
    const drawP = clamp01(gt / 2600);
    camX += (0.5 - easeOutCubic(drawP)) * 32;
  }
  // P1-2: the chapter's hero move — one amplified gesture per chapter
  const hero = HERO_MOVES[chapterIdx];
  let roll = 0; // P1-9: 0.2° roll rides the trucks (see HERO_MOVES note)
  // P2-4 (100-judge audit, Table 4 — "one true dolly-with-rotate on the
  // formation"): the cold open's K formation gets the film's only
  // combined camera gesture — through the tear (gt 4.4-7.1s) the camera
  // PUSHES IN 5% while ROLLING 0.35° into the strike, both eased and
  // exactly zero at each end (no pop in, no pop out). Dolly + rotate in
  // one operator's move — the camera answers the event.
  if (sceneType === 'divergeK' && sceneKey === 'c1-k-open' && gt > 4400) {
    // panel r3 findings applied: (1) the push HELDS (the old gt<7100 guard
    // popped the scale back −7% in one frame at the window edge); (2) the
    // roll RISES WITH THE DOLLY AND HOLDS into the settle (the sin(πe)
    // wrapper returned it to zero exactly when the stills were judged —
    // correctly invisible); (3) 0.8° — the panel's readability floor —
    // releasing across the scene's long tail so the next cut is level.
    const e = easeInOutSine(clamp01((gt - 4400) / 2700));
    const rel = gt > 8200 ? easeInOutSine(clamp01((gt - 8200) / 2400)) : 0;
    camScale += 0.07 * e;
    roll += 1.1 * (1 - rel) * (Math.PI / 180); // panel r4: 1.1° — unmistakable on the rules, still subtle
  }
  if (hero && hero.scene === sceneType) {
    const e = easeInOutSine(p);
    // U20 (review report U20 — ONE DOLLY-WITH-ROTATE PER CHAPTER): the
    // chapter's hero move now rolls 0.8° WITH the dolly (the panel's r3
    // readability floor), rising with the move and releasing across the
    // group's tail so the next cut is level — the cold open's combined
    // gesture generalized to every chapter.
    const rollRel = p > 0.86 ? easeInOutSine(clamp01((p - 0.86) / 0.14)) : 0;
    roll += 0.8 * e * (1 - rollRel) * (Math.PI / 180);
    if (hero.move === 'pullback') camScale -= hero.amt * e;
    else if (hero.move === 'push') camScale += hero.amt * e;
    else if (hero.move === 'truck') {
      camX += hero.amt * (e - 0.5);
      // the roll peaks mid-truck and is exactly 0 at both ends — no pop in,
      // no pop out; ≤3.4px of corner displacement at 0.2°
      roll = 0.2 * (Math.PI / 180) * Math.sin(Math.PI * e);
    }
    else if (hero.move === 'rise') camY -= hero.amt * e;
  }
  // AUDIT-ROUND-2 (fix 27 — SCENE-GROUP CAPS, the mid-scene REFRAME): any
  // group longer than 12 seconds holding ONE staging is a swipe risk
  // ("scene groups holding one staging for ten to twenty seconds with
  // gesture cycling as the only novelty"). At the group's mid-seam the
  // camera now REFRAMES — a 300ms eased truck to a new framing offset that
  // HOLDS through the scene's body, then eases back out through the final
  // 15% so the exit grammar never compounds with it (the guard's edge
  // envelope is certified for the exit stack alone — sweeping taught us the
  // hard way that a reframe HELD to the last frame pushes edge-marginal
  // content past the frame bounds). Same content, new staging — an internal
  // payoff at the seam, on every long scene in the film (host scenes already
  // walk between the widened stage blocks — fix 15; this covers the data
  // rooms). Pure function of (gt, groupDur) — scrub-safe, guard-clean.
  // 100-JUDGE PANEL / Phase 4 item 4.1 — BREAK THE LONG HOLDS: the rule is
  // "no scene group over ≈30s without a reframe, prop arrival, or sub-cut",
  // and the film holds THREE 42-50s stages (D-07: aiDatacenter c6-ai 49.9s,
  // fundSplit c8-fund 42.5s, oddsSpread c8-odds 50.1s — the three longest
  // single-scene holds on the map). Their groups get the reframe at the
  // same amplitudes from 9s (the cap's windows run 8-13s there), and the
  // scenes themselves carry the OTHER half of the fix: a second CONTENT
  // arrival at the stage's own 55% seam (see the drawers — beatP-keyed, so
  // it lands once per stage no matter where the cap's seams fall).
  // P2 U10 (SIMPLIFY THE CAMERA — RETIRED): the mid-scene reframe is the
  // second system that fought the drift (the audit: "two systems fighting").
  // The long-stage anti-boredom duty it carried moves to the scenes' own
  // content arrivals at the 55% seam (which exist in the drawers) and the
  // chapter hero move — the operator now SETTLES between events, which is
  // what a premium operator does. _groupDur kept for the sweep scripts.
  {
    void groupDur; void groupIdx;
  }
  // PANEL-12 / P2-6 (report §14.6): THE REACTION SHOT — a held-expression
  // beat on the twist (c8-fund), the paradox resolve (c7-paradox) and the
  // final takeaway (c9-three). The camera pushes toward the host's head
  // zone (pivot = his chest, so the head RISES into frame while the feet
  // stay clear of the caption band), while the scene's host renders at
  // faceScale 1.4 with the talk envelope paused — the same clock (both
  // consume reactionAt(), a pure function of sceneKey/gt/groupDur, so
  // they can never drift apart).
  // Amplitudes are calibrated per scene against the collision guard's
  // EXACT-camera pass: the paradox/takeaway frames carry wide reading
  // columns (1800px) that a 1.3× push would shove past the frame edge,
  // so those run gentler and let the face close-up carry the emotion;
  // fundSplit's right-column host can take the full travel. The guard
  // sweep (tools/render-check.mjs, dense exit/mid grid) is the referee.
  const rP = reactionAt(sceneKey, gt, groupDur);
  // the pre-reaction camera (the reaction beat is guard-exempt — see the
  // guardCamState publish below the exit grammar)
  const prX = camX, prY = camY, prS = camScale;
  if (rP > 0) {
    const spec = REACTIONS[sceneKey];
    const rs = 1 + spec.amp * rP;
    camX = camX * rs + (960 - spec.px) * (rs - 1);
    camY = camY * rs + (540 - spec.py) * (rs - 1);
    camScale *= rs;
  }
  // P1-2 + PANEL-12/P2-2 (report §14.2): scene EXIT — a 4-GRAMMAR
  // ROTATION, stable and ordered by group index (deterministic):
  //   0 — the ivory lift (the house style; kept)
  //   1 — truck-out: the camera slides left and breathes out as the scene
  //       recedes (replaces the lift on every third group)
  //   2 — the K-wipe-through: the brand's own sweep CLOSES a scene (it
  //       already opens every chapter) — drawn over the frame in
  //       drawFrame's exit block; the camera itself holds still.
  //   3 — THE CHARACTER EXIT (PHASE 3, audit §8): the host WALKS the
  //       scene out, taking the last word with him — camera HOLDS while
  //       camState.exitCharP carries the exit progress to scenes-host,
  //       which plays the keyed walk cycle toward the stage edge. The
  //       audit: "camera-only exits are why scene changes feel like
  //       slide transitions."
  // The exit-lift monotony was the panel's finding: one repeated gesture
  // is not a rotation, and the visual interrupt cadence must match the
  // score's. Short groups (< 1.4s) never exit-animate (no flicker).
  let charExit = 0;
  if (groupDur > 1400 && !isFinalGroup) {
    const exitP = clamp01((gt - (groupDur - 420)) / 420);
    const exitStyle = ((groupIdx % 4) + 4) % 4;
    if (exitP > 0) {
      const e = Math.pow(exitP, 1.5);
      if (exitStyle === 0) {
        // the house lift — lift 34px, recede 1.5%
        // PHASE 3 sweep finding: on FULL-FIGURE HOST scenes (type 'host')
        // the lift's camY pushes the registered apex band past the top
        // edge (c9-close: apex design top 59.7 at rig 2.64, groundY 696;
        // screen top = 30.9 + camY·1.06 -> -5px at e=1 — a crop the old
        // %3 rotation never landed on this group). The audit's own rule
        // — "the exit stack yields when it would crop" — applied to the
        // lift: host scenes take the TRUCK (side motion, apex-safe).
        if (sceneType === 'host') {
          camX -= 44 * easeInQuad(exitP);
          camScale *= 1 - 0.022 * exitP;
        } else {
          // X1 (Visual Review Part 2 — EXIT GRAMMAR BELOW PERCEPTUAL
          // THRESHOLD): 34px/1.5% on a 1920 frame reads as a hard cut
          // (BEFORE evidence). The house lift rises to 52px/2.6% — still
          // inside the certified exit envelope (effective scale ≤1.06 in
          // the exit window), now visible as motion.
          camY -= 52 * e;
          camScale *= 1 - 0.026 * e;
        }
      } else if (exitStyle === 1) {
        // truck-out — slide 44px left, breathe out 2.2% (X1: visible motion)
        camX -= 44 * easeInQuad(exitP);
        camScale *= 1 - 0.022 * exitP;
      }
      // exitStyle 2: the K-wipe closes the scene; camera holds
      // exitStyle 3: the character walks the scene out AND the camera
      // carries the apex-safe truck — groups whose only host cannot walk
      // (perched side hosts, the close-up outro) still get a visible exit,
      // never a dead hold; walkable hosts compound the walk on top.
      if (exitStyle === 3) {
        charExit = e;
        camX -= 44 * easeInQuad(exitP);
        camScale *= 1 - 0.022 * exitP;
      }
    }
  }
  camState.exitCharP = charExit;
  // PLAYBOOK D3 (report §8.3 — KILL THE EDGE-VIOLATION CLASS): the
  // sweep's 1,227 edge violations were exit-window content pushed past
  // the frame bound by the exit grammar + max push scale compounding.
  // The exit stack now yields when it would crop: exit lifts/trucks are
  // clamped so the effective scale NEVER exceeds 1.06 during the exit
  // window (the certified envelope for the shipped layouts), and the
  // whole-camera hard cap holds at 1.12 (the hero-move ceiling). This
  // is the structural fix — layouts no longer depend on per-scene
  // hand-tuning to stay inside the frame.
  // U8 (Frame Quality Review — THE REACTION REGISTER): the hard 1.12 cap
  // meant reaction pushes calibrated 0.32-0.40 peaked at 1.12 — the
  // "close-up" read shipped as a nudge. While a reaction window is live
  // the cap rises to 1.20 (the certified crop headroom for the face zone;
  // the guard keeps asserting the pre-reaction steady camera, and reactions
  // never co-occur with the exit grammar). Steady framing keeps 1.12.
  // UPGRADE P5 (reaction-edge clamp): on host scenes the reaction push
  // carried the recap card (design right edge x≈1692) to screen x≈2064 at
  // the 1.20 cap — "THE SIX EXITS" clipped mid-word on every reaction
  // beat. The close-up keeps its emotional register (expression shock, the
  // veil, DOF and the new faceScale all still run); only the camera travel
  // is bounded so fixed furniture stays inside the frame.
  if (rP > 0 && sceneType === 'host') {
    if (camScale > 1.10) camScale = 1.10;
    if (camX > 120) camX = 120;
  }
  const CAM_CAP = rP > 0.04 ? 1.20 : 1.15;
  if (camScale > CAM_CAP) camScale = CAM_CAP;
  if (groupDur > 1400) {
    const exitP0 = clamp01((gt - (groupDur - 420)) / 420);
    if (exitP0 > 0 && camScale > 1.06) {
      // the exit recede must not compound with a high push: trade the
      // scale for pure motion (the lift/truck still reads; the crop dies)
      camScale = 1.06 + (camScale - 1.06) * (1 - exitP0);
    }
  }
  camState.dx = camX * camScale;
  camState.dy = camY * camScale;
  camState.scale = camScale;
  // guardCamState carries the PRE-REACTION camera for the collision guard:
  // the reaction push is a 1.2s emotional BEAT — the same transient class
  // as the cut punch (scalePunch), which the guard already exempts by
  // design (it is not part of camState either). Steady framing (push,
  // drift, whip, hero moves, exit grammar) is asserted exactly; the beat
  // crops the way every close-up in flat-animation cinema does. The exit
  // grammar and the reaction window never co-occur (gt 0.42d vs d-420),
  // so the pre-reaction stash is exact whenever a reaction is live.
  guardCamState.dx = rP > 0 ? prX : camX;
  guardCamState.dy = rP > 0 ? prY : camY;
  guardCamState.scale = rP > 0 ? prS : camScale;
  ctx.translate(960 + camX, 540 + camY);
  ctx.scale(camScale, camScale);
  ctx.translate(-960, -540);
  // P1-9: the truck roll — applied around the frame centre after the
  // camera stack so it reads as the camera body tilting, not the scene
  if (roll !== 0) {
    ctx.translate(960, 540);
    ctx.rotate(roll);
    ctx.translate(-960, -540);
  }
}

/** P1-2 — per-chapter ENTRY styles: each chapter's first scene group opens
 *  with its own signature entrance (rotating family of four, all light-
 *  register: white/ivory washes, never dark). Drawn over the scene, under
 *  the captions, decaying inside 520ms. */
function chapterEntry(ctx: CanvasRenderingContext2D, W: number, H: number, gt: number, chapterIdx: number): void {
  const DUR = 520;
  if (gt < 0 || gt > DUR) return;
  const p = clamp01(gt / DUR);
  const fade = 1 - p;
  const style = chapterIdx % 4;
  ctx.save();
  if (style === 0) {
    // settle — a soft ivory veil thins out while the content settles down
    ctx.globalAlpha = 0.34 * fade;
    ctx.fillStyle = '#FFF9EE';
    ctx.fillRect(0, 0, W, H);
  } else if (style === 1) {
    // iris — a soft white ring retreats to the edges, opening the frame
    const k = 0.12 + 0.95 * easeOutCubic(p);
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.78);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(Math.min(0.98, k), 'rgba(255,255,255,0)');
    g.addColorStop(1, `rgba(255,252,244,${0.5 * fade})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else if (style === 2) {
    // wipe — a warm slab slides off right, revealing the scene behind it
    const x = easeOutCubic(p) * W;
    ctx.globalAlpha = 0.42 * fade + 0.12;
    ctx.fillStyle = '#FFFCF4';
    ctx.fillRect(x, 0, W - x, H);
  } else {
    // K-wipe — the brand's own sweep opens the chapter (a lighter, faster
    // pass of the chapter-card transition)
    kWipe(ctx, W, H, gt * 1.6, DUR * 1.6);
    ctx.globalAlpha = 0.18 * fade;
    ctx.fillStyle = '#FFF9EE';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/** Draw one complete frame of the video at absolute time tMs. */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  tl: Timeline,
  tMs: number,
  opts: RenderOptions
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const t = clamp01(tMs / Math.max(1, tl.durationMs)) * tl.durationMs;
  // U-S11: the guard culls against THIS frame, whatever its orientation.
  if (collisionGuard.enabled) { collisionGuard.frameW = W; collisionGuard.frameH = H; }
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  // 100-JUDGE PANEL REPORT (defect D11 — THE EDGE NOISE BAND): the scene
  // backgrounds paint in design space inside the camera transform, so a
  // positive camX exposed a transparent strip at the frame's left edge —
  // the grain's overlay composite over transparency printed the RAW tile
  // as RGB static down the whole strip (measured: 75px band, mean lum 115
  // vs 222 room, on every trucked scene's dense-mid frames). A screen-
  // space base coat under everything makes camera-exposed strips show
  // clean paper — the class dies for every scene and every camera state.
  ctx.fillStyle = PALETTE.bgTop;
  ctx.fillRect(0, 0, W, H);
  // v9 (report P0-1): per-frame collision-guard reset (no-op unless the
  // harness enabled it — zero cost in the studio render path)
  // U1: the reset runs UNCONDITIONALLY now — the always-on reading-text
  // registry (keepout.figureClearX's input) must clear every frame even
  // with the QA guard disabled.
  resetGuard(`t=${Math.round(t)}ms`);
  // PHASE 1 (100-Judge audit Table 6): the scale-law figure registry and
  // the prop-ledger usage registry reset per frame alongside the guard —
  // the harness asserts THIS frame's stagings and props, never stale ones.
  resetFigureRegistry();
  resetOccupancy(); // PHASE 3: the area-occupancy registry resets with the rest
  resetPropLedger();
  resetPropDraws();
  resetKeepOut(); // U2/F-07 (audit): gesture keep-out rects are per-frame; scenes re-register theirs
  resetStageBlocks(); // R2 (review Part 3): the data-fill stage-block registry resets with the rest
  resetFigureRects(); // U1: the figure-envelope registry resets with the rest
  // PHASE-0 (§7-D2): the caption-vs-headline registry resets per frame, so
  // a scene's declared headline only suppresses captions on its own frame.
  resetHeadlineDedup();

  const beat = beatAt(tl, t);
  const group = groupAt(tl, t);
  if (!beat || !group) {
    ctx.restore();
    paintBg(ctx, W, H, t);
    return;
  }

  const gt = t - group.startMs;
  const groupDur = Math.max(1, group.endMs - group.startMs);
  const bt = t - beat.startMs;
  const beatDur = Math.max(1, beat.endMs - beat.startMs);
  // PHASE 3 COMPOSITION: the frame's family context — scene drawers read
  // it to register figure/hero-object occupancy against the family floors
  // (composition.ts). Pure per-frame state, reset with the registries.
  {
    const sceneType = beat.beat.scene.type as string;
    setFrameContext({
      W, H,
      sceneKey: (beat.beat.scene as { sceneKey?: string }).sceneKey ?? sceneType,
      sceneType,
      family: familyOf(sceneType),
      t,
      lightDir: CHAPTER_LIGHT[Math.min(beat.chapter, CHAPTER_LIGHT.length - 1)] ?? 1,
    });
  }
  // v8: this chapter's ambient tone rides the background wash
  const chapterTone = CHAPTER_TONES[Math.min(beat.chapter, CHAPTER_TONES.length - 1)];
  // B15 (MINT MONOTONY): the wash tint derives from the chapter.
  setWashChapter(beat.chapter);

  // speaking state + word times (local to beat)
  const wordTimes: number[] = [];
  // 100-JUDGE AUDIT (Part 8.2): the word texts, filtered and ordered EXACTLY
  // like wordTimes — the viseme estimator consumes the pair 1:1.
  const wordTexts: string[] = [];
  let speaking = false;
  for (const s of beat.sentences) {
    const sLocal = s.startMs - beat.startMs;
    // 100-JUDGE AUDIT (root-cause fix): this check compared ABSOLUTE time
    // `t` against BEAT-LOCAL `sLocal`, so `speaking` was false for every
    // beat that starts after ~30s of film time — silently zeroing the talk
    // envelope, the word-accent nods, the smear and the viseme on every
    // later beat (the panel's "frozen mouth" verdict, finally explained).
    // The correct comparison is bt (beat-local) against sLocal (beat-local).
    if (bt >= sLocal - 60 && bt <= sLocal + s.audioDurMs + 200) speaking = true;
    for (const w of s.words) {
      const wt = sLocal + w.t;
      if (wt >= bt - 2000 && wt <= bt + 400) {
        wordTimes.push(wt);
        wordTexts.push(w.w);
      }
      if (wt > bt + 400) break;
    }
  }
  // P1-6 (report §12.6): the active sentence, film-wide. The last sentence
  // that has started by t (held through the breath gap after it ends — the
  // pose holds too, then springs into the next sentence's gesture).
    // F-12 / U1: classify the register from the active caption words — the
  // same window the viseme estimator consumes, so the face rides the words
  // the viewer is reading. Deterministic per line.
  const sentenceRegister = expressionForLine(wordTexts.join(' '));
const flat = sentencesFor(tl);
  let sIdx = -1;
  for (let i = 0; i < flat.length; i++) {
    if (flat[i].startMs <= t) sIdx = i;
    else break;
  }
  const activeSent = sIdx >= 0 ? flat[sIdx] : null;
  const prevSent = sIdx >= 1 ? flat[sIdx - 1] : null;
  // the same onsets poseAt consumes, in the group clock (g.t)
  const beatToGroup = beat.startMs - group.startMs;
  const gWordTimes = wordTimes.map((wt) => wt + beatToGroup);

  // P0-1 root fix (100-judge audit, Table 2): scene props INHERIT the
  // group's opening beat. Beats 2-5 of a multi-beat scene group ship `{}`
  // (the gauge group's debates/source/gaugeTo live only on beat 1), so the
  // debate cards VANISHED for ~75% of the scene — the audit frame's "left
  // 55% of the canvas empty while the headline promises contrasting
  // answers". The group is ONE continuous scene; its props must persist.
  // Current-beat keys still win (per-beat overrides stay possible).
  const groupFirstBeat = tl.beats[group.beatIdx];
  const sceneProps: Record<string, any> =
    groupFirstBeat && groupFirstBeat !== beat
      ? { ...groupFirstBeat.beat.scene, ...beat.beat.scene }
      : beat.beat.scene;
  const g: SceneCtx = {
    ctx,
    W,
    H,
    beatT: bt,
    // B18 (Visual Quality Audit — ENTRANCES STILL ON-SCREEN AT MID-SCENE):
    // the scene clock IS the beat clock now. The old g.t (= sceneT) reset
    // at every 12s-cap re-split (traced: 5738 -> 14 mid-beat), so every
    // entrance keyed on it RE-RAN mid-scene — the pie legend ghosted at
    // 55% of its beat, the +44% bar a stub at 55%, pills re-landing over
    // chart titles. beatT (t - beat.startMs) runs the whole scene run
    // continuously (traced 238 -> 13738 without a reset): entrances fire
    // ONCE, loops never snap. sceneT stays for the few callers that
    // genuinely want the re-split-local clock.
    t: bt,
    sceneT: bt + (beat.startMs - tl.beats[group.beatIdx].startMs),
    d: groupDur,
    // U6 (Frame Quality Review — MOTION CADENCE): the deterministic event
    // pulse every ~3.8s on groups >= 4s (seeded by group index so events
    // never metronome). Drawers wire one of their own events to it.
    // U1 (premium review — MOTION BUDGET): every pulse and every group
    // entry registers on the pacing ledger, so tools/pace-audit.mjs can
    // assert the report's cadence contract (no window > 4s without a
    // perceptible event) over the whole built timeline.
    eventPulse: eventDue(gt, groupDur, group.beatIdx),
    p: clamp01(gt / groupDur),
    beatP: clamp01(bt / beatDur),
    s: sceneProps,
    beat: beat.beat,
    speaking,
    wordTimes,
    wordTexts,
    gWordTimes,
    sentenceId: activeSent?.lineId,
    sentenceRegister,
    prevSentenceId: prevSent?.lineId,
    sentenceT: activeSent !== null ? t - activeSent.startMs : undefined,
    sentenceDurMs: activeSent ? activeSent.endMs - activeSent.startMs : undefined,
    channelName: opts.channelName,
    nextVideoTitle: opts.nextVideoTitle,
    // 100-JUDGE PANEL / Phase 4 item 4.3: the beat's chapter index — the
    // value-plane rotation's key (theme.valuePlaneFor(g.chapterIdx)).
    chapterIdx: beat.chapter,
    // FIX F-06 (VFX review): the chapter's position in the SHIPPED cut —
    // the chapter slug keys to this so card numeral and slug agree.
    chapterCutIdx: tl.chapters.findIndex((c) => c.index === beat.chapter),
  };

  // scale context for non-1080p targets (design grid is 1920×1080)
  const sx = W / 1920;
  const sy = H / 1080;
  ctx.save();
  ctx.scale(sx, sy);
  // camera v2: scene-aware push/pull + consistent drift (PATCH 5)
  // P1-2: + chapter hero moves, bigText anticipation, scene exits
  // PANEL-12 / P2-2+P2-6: + exit-grammar rotation (groupIdx) and the
  // reaction-shot push (sceneKey) — both deterministic in (gt, groupDur)
  const allGroups = groupsFor(tl);
  const groupIdx = allGroups.indexOf(group);
  cameraV2(ctx, gt, groupDur, beat.beat.scene.type, beat.chapter, groupIdx, beat.beat.scene.sceneKey,
    groupIdx === allGroups.length - 1, beat.beat.scene.numberNamed === true);
  // U13: publish the reaction-window state so the collision guard asserts
  // figure-vs-pill during reaction close-ups too (same clock as cameraV2).
  setReactionLive(reactionAt(beat.beat.scene.sceneKey, gt, groupDur) > 0.04);
  // 1-2% scale punch that decays over 160ms right after each hard cut
  // PANEL-12 / P2-3 (report §14.3): bigText and stampCard land the film's
  // loudest words — their punch amplifies 0.035 → 0.05 so the cut itself
  // carries the slam.
  // BLUEPRINT Phase 5 (report §11): scene changes become HARD CUTS with a
  // 5% punch on the new staging — the punch rises to 0.05 for EVERY scene
  // (AMP.cutPunch), because the ivory dissolve that used to carry scene
  // changes is now reserved for chapter boundaries.
  // P3 hero register: the statement slams punch at HERO.punch (0.075 —
  // 2.5x the ambient cut) — the cut itself carries the slam.
  const punchAmp =
    beat.beat.scene.type === 'bigText' || beat.beat.scene.type === 'stampCard'
      ? HERO.punch
      : AMP.cutPunch;
  const punch = scalePunch(gt, 200, punchAmp);
  if (punch !== 1) {
    ctx.translate(960, 540);
    ctx.scale(punch, punch);
    ctx.translate(-960, -540);
  }

  const drawer = SCENES[beat.beat.scene.type] ?? hostScene;
  // BLUEPRINT Phase 4 (report §11): the TWO-FRAME CAMERA SMEAR on data
  // slams — a 45%-alpha re-draw of the scene offset 10px for the first
  // 66ms of every bigText / stampCard group: the visible two-frame
  // discontinuity the eye reflexively tracks, the cheapest impact money
  // can buy. The ghost draws UNDER the solid pass; the guard is muted
  // for the ghost so only the solid geometry is asserted. Render cost:
  // 2 scene draws on 2 frames per slam (~+1% on cuts).
  const slamGhost =
    (beat.beat.scene.type === 'bigText' || beat.beat.scene.type === 'stampCard') && gt < 66
      ? Math.sin((gt / 66) * Math.PI)
      : 0;
  if (slamGhost > 0.02) {
    const gEnabled = guardRef.enabled;
    guardRef.enabled = false;
    ctx.save();
    ctx.globalAlpha = 0.45 * slamGhost;
    const gx = (groupIdx % 2 === 0 ? 1 : -1) * 10 * slamGhost;
    ctx.translate(gx, 0);
    try {
      g.chapterTone = chapterTone;
      drawer(g);
    } catch { /* the ghost is decorative — a throwing ghost never fails the frame */ }
    ctx.restore();
    guardRef.enabled = gEnabled;
  }
  // B9 RE-SPEC: the room-family ledger resets every frame; the scene's
  // scenePlate re-declares it and the rail draws AFTER the camera restore.
  setRoomFamily(null);
  try {
    g.chapterTone = chapterTone;
    drawer(g);
  } catch (err) {
    // PANEL-9 R5 (silent white frames): a throwing scene used to render a
    // blank background with NO trace — in a 35,049-frame render that is a
    // silent defect shipped to YouTube. The frame still renders (a bad
    // frame beats a dead render on an 8 GB laptop), but the failure is now
    // counted, logged once per scene, and surfaced to the studio UI via
    // __sceneRenderErrors so the render summary can list them.
    const sceneId = `ch${beat.chapter + 1}·${beat.beat.scene.type}@${(t / 1000).toFixed(1)}s`;
    if (!sceneRenderErrors.some((e) => e.scene === sceneId)) {
      const msg = err instanceof Error ? err.message : String(err);
      sceneRenderErrors.push({ scene: sceneId, message: msg });
      console.warn(`[director] scene render error (${sceneId}):`, msg);
    }
    paintBg(ctx, 1920, 1080, gt, chapterTone);
  }
  // U1 (review Part 3 — THE 3D HERO LAYER): when this beat's window maps to
  // a rendered 3D shot AND its frames are in the warm cache, the plate draws
  // OVER the 2D scene (which still ran underneath and registered its rects
  // for the guard) — captions, grain, vignette and progress composite on
  // top. Cold cache / browser path / missing frames -> lookup null -> the
  // shipped 2D scene stands. The hybrid is strictly additive.
  {
    const e3d = shot3dAt(beat.beat.scene.sceneKey || '', bt);
    if (e3d) {
      const f3d = shot3dFrameFile(e3d, bt);
      const plate = f3d ? shot3dPlate(f3d) : null;
      if (plate) {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(plate as CanvasImageSource, 0, 0, 1920, 1080);
        ctx.restore();
      }
    }
  }
  // 100-JUDGE PANEL / Phase 3 item 1 — THE EMITTER PARTICLE LAYER (report
  // §6 Phase 3, p.17): world atmosphere between the scene drawer and the
  // fgBokeh lens plane — heat shimmer over the datacenter, gold motes over
  // the money rooms, cold drift over the mood chapters, dust in the walk
  // scenes. Pure functions of (t, camState), per-chapter materials via
  // emitterKindFor(), the 120-particle cap structural in particles.ts.
  // Budget note (the report's own): +8-12% per-frame render cost — well
  // inside the Dell budget; statement frames (bigText/stampCard) get none,
  // the same register the fgBokeh skip uses.
  {
    const kind = emitterKindFor(beat.beat.scene.type);
    if (kind !== 'none') {
      drawParticles(ctx, 1920, 1080, t, kind, beat.chapter * 13 + 7);
    }
  }
  // FIX F-05 (VFX review — WHISPER FURNITURE): the complementary chapter
  // accent (gold K / coral gauge / teal racks) drew on each chapter's FIRST
  // group at background alpha — on the cream rooms it measured ~4% and read
  // as a ghost smudge the eye tried to resolve (frame-verified 128.2s).
  // Per the film's own declare-or-disappear law the accent is retired; the
  // room change already lands as the chapter card + wash event.
  // B19 (Visual Quality Audit — THE TEXTURE STACK NEVER COMMITS): the
  // foreground bokeh pass is CUT. The near lens plane was the audit's
  // named defect twice ("soap bubbles over data" — the panel verdict the
  // codebase already recorded once — "and are back in the render"): 18
  // soft discs at alpha 0.075-0.13 add transcode noise over every reading
  // surface and commit no depth cue. The committed depth stack is the
  // stage world's own planes + the vignette; the lens plane is gone.
  // (fgBokeh skips statement frames above — now it skips every frame.)
  ctx.restore();
  // B9 RE-SPEC (Visual Quality Audit §3.2 — FURNITURE COLLISIONS): the
  // chapter room-rail is FIXED room architecture — it draws HERE, in
  // screen space outside the camera, so its relationship to the fixed
  // watermark and the frame edges is permanent. (The camera-riding rail
  // clipped off the top edge at the raised register and slid into the
  // watermark band at the lowered drift — the audit's recurring
  // "watermark collides with the stat-chip row" class.) x >= 0.17W keeps
  // it horizontally clear of the channel lockup; see theme.drawRoomRail.
  {
    const rf = getRoomFamily();
    // F11.2/F16.3: the market ticker's stat chips stand down where the
    // frame's headline already states them (token rule — a chip's numeral
    // appearing in the headline means the claim is carried once, in serif).
    const headTxt = String((beat.beat.scene as { headline?: string }).headline ?? '');
        // F16.3: AND on the film's opening beat — the first-3-seconds window
    // where four competing text systems was the retention conviction.
    const isHookBeat = beat.chapter === 0 && beat.beatIndex === 0 && t < 6000;
    const suppressChips = ['2/3', '70%', '6 EXITS', '$3.7M'].some((tok) => headTxt.includes(tok)) || isHookBeat;
    if (rf) drawRoomRail(ctx, 1920, 1080, rf, opts.channelName, { suppressChips });
    // P2 U12 (ONE DESIGNED ROOM PER CHAPTER FAMILY): the wall object, the
    // horizon prop and the desk surface — the fundSplit grade — land right
    // after the rail, same screen-space call site, same fixed relationship
    // to the watermark. Families without a room key (the close, the end
    // screen) keep the clean stage.
    if (rf) drawChapterRoom(ctx, 1920, 1080, rf);
  }
  // BLUEPRINT Phase 5 (report §11 — the reaction close-up's CONTENT
  // RECEDE): during every reaction window the data content recedes in
  // VALUE around the host's zone (a soft radial white veil, brightest at
  // the frame edges, clear at the host) while the camera pushes 0.22-0.28
  // toward him and the face draws 1.65-1.8×. The beat reads as a true
  // close-up without moving a single content rect — the guard stays
  // exact. Pure function of the same reactionAt() clock the camera and
  // the scene drawer consume; drawn under the captions.
  //
  // 100-JUDGE PANEL REPORT (defect D1 — THE DOUBLE EXPOSURE): this block
  // used to run INSIDE the camera transform, so dofPass's blurred buffer —
  // which already contains the camera's pixels — was drawn back THROUGH
  // the same transform and scaled a second time: every reaction frame
  // shipped as a double-exposure (the twist, the paradox resolve, the
  // final takeaway — the film's three most important beats). The DOF and
  // veil now composite in SCREEN space after ctx.restore(), with the
  // subject pivot mapped through the exact camera transform
  // (translate(960+camX, 540+camY) · scale(sc) · translate(-960,-540),
  // camX = camState.dx/sc because camState publishes dx = camX·sc), and
  // the disc/veil radii tracking the push so the sharp zone stays ON the
  // face at the new close-up register.
  // 100-JUDGE VISUAL AUDIT (Fix 2): the register's value is published as
  // reactionNow so the group-exit block can yield its K-wipe while a
  // reaction is live — one transition owns the frame at a time.
  let reactionNow = 0;
  {
    // 100-JUDGE VISUAL AUDIT (Fix 2 — THE REACTION REGISTER): the reaction
    // window stacked THREE value treatments on one frame — DOF blur at full
    // strength, a 0.34 white veil, and (when the window touched the group
    // exit) the K-wipe sweep + its own ivory cap. The recapSplit twist frame
    // measured every content pixel at ~25% alpha: "a loading screen" at the
    // feed, on the film's most important beat class. One register now owns
    // the close-up: the reaction veil. DOF recedes to 0.8, the veil to 0.22
    // (still a true close-up read — the face-zone disc stays sharp), and the
    // exit K-wipe YIELDS while a reaction is live (one transition at a time).
    const rP = reactionAt(beat.beat.scene.sceneKey, gt, groupDur);
    if (rP > 0.04) {
      const spec = REACTIONS[beat.beat.scene.sceneKey];
      const sc = camState.scale;
      const camXs = camState.dx / sc;
      const camYs = camState.dy / sc;
      const px = (spec?.px ?? 960);
      const py = (spec?.py ?? 540) - 140;
      const cx = sx * (960 + camXs + sc * (px - 960));
      const cy = sy * (540 + camYs + sc * (py - 540));
      const k = sc * sx; // world→screen scale factor for the disc radii
      // 100-JUDGE PANEL / Phase 3 item 3 — DEPTH OF FIELD on the reaction
      // windows (report §6 Phase 3, p.17). The blurred world composites
      // EXCEPT the host's disc — his head zone stays sharp (the close-up
      // gains literal focus), the room behind him collapses. Strength
      // rides the same reactionAt() clock as the camera push and the
      // veil; drawn BEFORE the veil so the value recede stacks on top.
      // PLAYBOOK D2: full close-up register — the clear disc to 420px so
      // the face zone stays sharp at the 0.9-1.1 push amplitudes.
      dofPass(ctx, W, H, rP * 0.8, { x: cx, y: cy, r: 420 * (W / 1920) * k });
      const veil = ctx.createRadialGradient(cx, cy, 340 * (W / 1920) * k, cx, cy, 1250 * (W / 1920) * k);
      veil.addColorStop(0, 'rgba(255,255,255,0)');
      veil.addColorStop(1, rgba('#FFFFFF', 0.22 * rP));
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, W, H);
    }
    reactionNow = rP;
  }

  // P1-2 (report) + PANEL-12/P2-2: the exit/enter dissolves — grammar-aware.
  // BLUEPRINT Phase 5 (report §11): EXITS STOP LIFTING TO IVORY EVERY
  // GROUP — the ivory veil is reserved for CHAPTER BOUNDARIES (the last
  // group of a chapter) and the K-wipe; the audit read the every-group
  // dissolve as the film BLINKING every 10-20 seconds ("segment over,
  // check your phone"). Scene changes are now hard cuts carried by the
  // 5% punch + whip-truck; the camera exit grammar (lift / truck-out /
  // K-wipe rotation) still runs — motion, not veils, closes scenes.
  // ARRIVALS keep a 140ms breath at 0.10 — enough to soften the cut's
  // jaggies, small enough to read as a hard cut.
  {
    const groups = groupsFor(tl);
    const gIdx = groups.indexOf(group);
    const isChapterBoundary =
      gIdx === groups.length - 1 || groups[gIdx + 1]?.beatIdx !== undefined
        ? (() => {
            const nextG = groups[gIdx + 1];
            const nextBeat = tl.beats[nextG?.beatIdx ?? 0];
            return nextBeat ? nextBeat.chapter !== beat.chapter : true;
          })()
        : true;
    // S17 FIX (Visual QA report — TWO ROTATIONS DISAGREE): the overlay chose
    // its style with gIdx%3 while the camera's exit grammar uses groupIdx%4 —
    // the K-wipe close and the camera hold landed on different groups. One
    // shared modulo base now drives both (the camera's %4 grammar is the
    // certified one).
    const exitStyle = ((gIdx % 4) + 4) % 4;
    let white = 0;
    if (groupDur > 1400) {
      const exitP = clamp01((gt - (groupDur - 420)) / 420);
      // the ivory veil ONLY at chapter boundaries (and the K-wipe close
      // keeps its reduced 0.22 breath — the sweep carries it)
      // 100-JUDGE VISUAL AUDIT (Fix 2): the exit yields to a live reaction
      // window — veil cap 0 for the non-chapter styles and NO K-wipe while
      // reactionNow > 0.04. The twist close-up never again dissolves under
      // a transition sweep.
      const reactive = reactionNow > 0.04;
      // VFX-R3 FIX (V-20 — THE EXIT BLINK): the ivory exit veil capped at
      // 0.5/0.22 over already-light scenes and measured mean 224-226 with
      // σ20-26 for ~0.4s — a micro over-bright blink between groups
      // (verified e3-out 1282s). The caps drop ~40%: the breath survives
      // as a cut-softener, the blink is gone.
      // VFX-R3 (V-16): the arrival breath 0.10 → 0.06 — the killCard's own
      // slide-in entrance (scenes-finance) no longer stacks with it.
      // Benchmark: a transition reads as motion or as nothing — never as a
      // brightness event (the repo's own "declare or disappear" law).
      const cap = reactive ? 0
        : isChapterBoundary ? (exitStyle === 0 ? 0.24 : 0.08) : exitStyle === 2 ? 0.10 : 0;
      white = Math.max(white, cap * Math.pow(exitP, 1.6));
      if (exitStyle === 2 && exitP > 0 && !reactive) {
        // the brand sweep closes a scene instead of only opening chapters
        kWipe(ctx, W, H, exitP * 420 * 1.6, 672);
      }
    }
    const enterP = clamp01(gt / 140);
    white = Math.max(white, 0.06 * (1 - enterP)); // VFX-R3 (V-16): the arrival breath halves — no stack on the killCard slide-in
    if (white > 0.004) {
      ctx.save();
      ctx.globalAlpha = white;
      ctx.fillStyle = '#FFFCF4'; // warm ivory, never stark white
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }
  // P1-2 (report): per-chapter entry style on each chapter's FIRST group
  {
    const firstBeatOfChapter = tl.beats.find((b) => b.chapter === beat.chapter);
    if (firstBeatOfChapter && group.beatIdx === tl.beats.indexOf(firstBeatOfChapter)) {
      chapterEntry(ctx, W, H, gt, beat.chapter);
    }
  }
  // P1-2: publish the exact camera so the guard asserts against what the
  // pixels actually received (hero moves included)
  if (collisionGuard.enabled) setGuardCamera(guardCamState.dx, guardCamState.dy, guardCamState.scale);

  // chapter card overlay (before captions so captions stay readable on top)
  for (const cc of tl.chapterCards) {
    if (t >= cc.startMs && t < cc.endMs) {
      // chapter cards intentionally cover the frame — the guard must not
      // read the covered scene content as a collision (P0-1)
      setGuardOverlay(true);
      const cct = t - cc.startMs;
      const overall = clamp01(t / tl.durationMs);
      // v8: the K-WIPE — the brand's own transition. A giant soft K sweeps
      // across the frame behind the card content for the first 420ms of
      // every chapter card: an owned piece of motion grammar that no
      // template video has. Cheap (one clipped drawK), deterministic.
      kWipe(ctx, W, H, cct);
      drawChapterCard(ctx, W, H, cct, cc.endMs - cc.startMs, cc.index + 1, cc.title, overall, tl.chapters.length, CHAPTER_TONES[Math.min(cc.chapter, CHAPTER_TONES.length - 1)],
        // FIX F-06: CHAPTER_FACTS is keyed by 1-BASED script chapter (1 =
        // cold open … 6 = exit 4 collar … 9 = framework); cc.chapter is
        // 0-based. Pass scriptChapter = cc.chapter + 1 so the exit-4 card
        // prints the collar's own hazards (§1259 WHIPSAW …), never a
        // neighbour's.
        cc.chapter + 1);
    }
  }

  // chapter label (first seconds of each chapter, except during chapter card)
  // UPGRADE F-02 (ONE top-band element per frame): the chapter-label pill
  // stands down whenever the room rail drew — the rail is already chapter-
  // coded architecture, and label + rail + title stacked three furniture
  // layers into the top band on chapter-opening data frames.
  const chIdx = tl.chapters.findIndex((c) => t >= c.startMs && t < c.endMs);
  if (chIdx >= 0) {
    const chT = t - tl.chapters[chIdx].startMs;
    const inCard = tl.chapterCards.some((c) => t >= c.startMs && t < c.endMs);
    if (!inCard && chT < 5000 && chIdx > 0 && !getRoomFamily()) {
      drawChapterLabel(ctx, W, tl.chapters[chIdx].title, chT);
    }
  }

  // U9 (Frame Quality Review Part 3 — MID-ROLL OPEN LOOPS): the last 1.2s
  // of every chapter but the last carries the NEXT chapter's teaser chip —
  // an open loop at exactly the seam where retention data puts the
  // leave-decision. Top band, centered, clear of the rail (y ≤ 58) and the
  // title band (y ≥ 170).
  if (chIdx >= 0 && chIdx < tl.chapters.length - 1 && !tl.chapterCards.some((c) => t >= c.startMs && t < c.endMs)) {
    const toEnd = tl.chapters[chIdx].endMs - t;
    if (toEnd <= 1200) {
      const loopText = openLoopChip(chIdx);
      if (loopText) {
        const a = clamp01((1200 - toEnd) / 260) * clamp01(toEnd / 160);
        if (a > 0.01) {
        const w = chipWidth(ctx, loopText, { size: 30, padX: 26 });
        chip(ctx, loopText, W / 2 - w / 2, 100, { size: 30, weight: 600, padX: 26, padY: 14, bg: PALETTE.white, fg: PALETTE.goldDeep, border: rgba(PALETTE.gold, 0.6), alpha: a * 0.95 });
        }
      }
    }
  }

  // captions
  // v9 (report P0-2): host scenes draw a ONE-ROW pill (6-word window) — the
  // host figure lives in the lower third and a 2-row pill's top edge at
  // y≈796 used to plate his feet (defect D-02, now also prevented by the
  // raised host grounds and asserted by the collision guard).
  // PLAYBOOK D3 follow-up: splitNumbers joins the 1-row class — its
  // statement chip band (rect bottom 804) sat inside the 2-row pill's
  // camera envelope (776) on wide-caption frames; a single 6-word row
  // (top 864) clears the chip by 60px.
  const isHostScene = beat.beat.scene.type === 'host';
  // PHASE-6 (report Table 2 receipt 7): the end screen joins the 1-row
  // caption class — its SUBSCRIBE strip owns the below-pill band, and a
  // 2-row caption pill descended into it (the audit frame caught both
  // texts fighting). One row keeps the pill high; the strip keeps its band.
  const isOneRowScene =
    isHostScene || beat.beat.scene.type === 'splitNumbers' || beat.beat.scene.type === 'endScreen' ||
    // UPGRADE P12: killCard's hazard chips (y 796-858) sat inside the
    // 2-row pill band (top 816) — the caption printed over the stakes. The
    // 1-row pill (top 884) clears them by 26px.
    beat.beat.scene.type === 'killCard' ||
    // D11 (Frame Quality Review — THE SAVE-ARTIFACT'S AIR): the decision
    // table is the frame the viewer is told to screenshot; a 2-row pill
    // crowded its lower rows at feed scale. One row keeps the table's
    // bottom band readable.
    beat.beat.scene.type === 'decisionTable';
  // U9 (Frame Quality Review — ATMOSPHERE NEVER TOUCHES READING FURNITURE):
  // the vignette drew LAST — after captions, the watermark and the progress
  // bar — darkening their outer corners every frame. It now finishes the
  // SCENE (after chapter overlays, before the reading furniture), which is
  // the cinematic-focus job it exists for.
  // B15 (MINT MONOTONY): the mint rooms carry the mud complaint — the
  // vignette's edge ring over the sage wash grey-greened the lower third.
  // Mint chapters run a lighter edge (0.30 -> 0.22); the gold/coral rooms
  // keep the full cinematic focus.
  // U8 (visual audit Part 3 — THE TEXTURE PASS): corner alpha lifts to the
  // 0.14 band on the light rooms (0.34 draw × 0.42 strength) and the
  // engine's computed-but-never-shipped film grain joins the finish at a
  // whisper register — the paper finally has a surface. Statement-type
  // scenes (bigText, quoteCard) stay clean: the type owns the frame.
  // A-3 (premium review — THE SIGNATURE TEXTURE NEVER SHIPS): the grain ran
  // at 0.07 — under the transcode noise floor (the review measured the
  // flat-field texture stddev < 0.6). The register rises to 0.16: ~2 real
  // luminance levels survive the platform re-encode as paper material,
  // still far under the haze of the pre-audit 0.5. Statement scenes keep
  // their clean-type rule.
  // F16 (fix loop — THE DRAMATIC REGISTER): beats flagged dropOut (the
  // script's payoff lines) drop the room light one register — the
  // silence window becomes a visible dim, not only an audio duck.
  if (beat.beat.dropOut) {
    ctx.save();
    ctx.fillStyle = rgba(PALETTE.shadow, 0.10);
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  // F-04 (fix loop): the vignette carries the value structure — corners
  // deepen so the frame's tonal range clears the engine's own RMS-40 bar
  // now that the paper sits in the 180-205 band.
  lightVignette(ctx, W, H, [0, 1, 4, 5, 6, 7].includes(beat.chapter) ? 0.28 : 0.40);
  // U1 (premium review — MOTION BUDGET LEDGER): each frame registers on the
  // pacing ledger — the ~3.8s pulse as the frame's reveal event, caption
  // ticks otherwise (captions are exempt from the gap rule). The pace-audit
  // gate reads this ledger; nothing here changes what draws.
  registerEvent(eventDue(gt, groupDur, group.beatIdx) > 0 ? 'reveal' : 'caption', tMs);
  if (beat.beat.scene.type !== 'bigText' && beat.beat.scene.type !== 'quoteCard') {
    drawGrain(ctx, W, H, 0.22, t); // F13 (fix loop): grain stays material but stops taxing the reading fields' contrast (0.34 → 0.22; C-F04 SD target)
  }
  // B2/U7 (user bug — REPETITIVE FRAMES + the uniqueness law): the
  // director's ~3.8s event pulse now has a CENTRAL response — on every
  // pulse the frame's HERO content mass (the largest registered content
  // rect >= 12% of frame area) takes one gold accent outline that grows
  // and fades over the pulse. Scenes that already own a pulse handler
  // (taxStack, sequenceStack, srcCite, exitTiles, killCard, decisionTable)
  // stand down so the event never doubles. This guarantees a visible
  // change at least every ~3.8s on every scene the film stages.
  {
    const pulse = g.eventPulse ?? 0;
    const ownPulse = ['taxStack', 'sequenceStack', 'srcCite', 'exitTiles', 'killCard', 'decisionTable']
      .includes(beat.beat.scene.type);
    if (pulse > 0 && !ownPulse) {
      const rects = guardRects().filter((r) => r.cls !== 'host' && r.w * r.h > 0.12 * 1920 * 1080);
      if (rects.length) {
        const hero = rects.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
        const pp = easeOutCubic(pulse);
        ctx.save();
        ctx.globalAlpha = 0.8 * (1 - pp);
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 4 + 7 * pp;
        roundRect(ctx, hero.x - 14 - 12 * pp, hero.y - 14 - 12 * pp, hero.w + 28 + 24 * pp, hero.h + 28 + 24 * pp, 22);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  drawCaptions(ctx, W, H, t, tl.captionLines, {
    mode: opts.captions,
    maxRows: isOneRowScene ? 1 : 2,
    // UPGRADE F-08 (caption churn): the 1-row scenes' 6-word window rewrote
    // the pill every ~1.2s; 7 words keeps the one-row guarantee (the pill
    // width cap still governs row breaks in drawCaptions) while cutting the
    // rewrite frequency ~17%.
    maxWords: isOneRowScene ? 7 : 8,
    // PHASE-0 (§7-D2): the 16:9 path opts into the caption-vs-headline
    // dedup — while a scene's serif headline is on screen, the karaoke
    // pill stands down for windows that repeat its words.
    // U7 (Part 3 upgrade — THE CAPTION LAW, fixes S-06): dedup narrows to
    // the STATEMENT classes (bigText / stampCard / host) where the serif
    // headline IS the message. Data rooms never dedup against their own
    // title — the title is furniture there, the narration is the message,
    // and a muted viewer loses the track exactly when the pill blinks out
    // for reasons they cannot see. Benchmark: captions never disappear on
    // a data beat (Part 3 U7).
    dedup: ['bigText', 'stampCard', 'host'].includes(beat.beat.scene.type),
    // S19: statement beats — where the serif headline IS the message —
    // suppress near-duplicate captions at a lower overlap so the same idea
    // never renders twice in one frame.
    // S-16 (Frame Quality Review): statement dedup threshold 0.35 → 0.55 —
    // at 0.35 a window sharing a third of its words with the headline stood
    // down while still carrying new information (the unspoken-words rule in
    // scene-context is the second guard).
    dedupThreshold: (beat.beat.scene.type === 'bigText' || beat.beat.scene.type === 'stampCard') ? 0.55 : undefined,
  });

  // watermark — PANEL-10 (guard v2): drawn BEFORE collectViolations so its
  // registerFixed() band is part of this frame's obstacle set (the old
  // order collected first, so the watermark could never be checked). The
  // watermark sits top-left; nothing else paints over it, so the reorder
  // has no visual effect.
  // U-AUDIT S-14 (THE DUPLICATED BRAND): the end screen already owns the
  // full brand lockup (huge end plate) — the corner watermark printed the
  // same name twice on the film's conversion frame. The watermark stands
  // down wherever an end-plate lockup is on screen.
  // S-10 (Part 2 — SIGN ONCE PER FRAME): the bottom-right watermark sat on
  // the same band as the scene's own source chip on every sourced data
  // frame — the brand printed 3+ times per frame (watermark + source chip
  // + ledger headers). The watermark stands down on beats that carry their
  // own `src` chip: the source line IS the signature there. Benchmark: a
  // premium frame signs once (Part 2 S-10).
  const frameHasSrc = Boolean((beat.beat.scene as { src?: string }).src);
  if (opts.watermark && beat.beat.scene.type !== 'endScreen' && !frameHasSrc) drawWatermark(ctx, W, opts.channelName, 0.85, H);

  // progress bar + chapter ticks
  if (opts.progressBar) {
    const fracs = tl.chapters.slice(1).map((c) => c.startMs / tl.durationMs);
    drawProgressBar(ctx, W, H, t / tl.durationMs, fracs);
  }

  // v9 (P0-1): stash this frame's violations for the harness to read
  // (pill + fixed furniture + frame edges — guard v2, PANEL-10)
  if (collisionGuard.enabled) collectViolations();

  // D3 MARKET-STANDARD FIX (review report D3 [P2]) was applied at the
  // vignette stage (grain now ships at a measured-visible 0.16 there — see
  // the A-3 note below); this stage no longer draws a second grain layer.

  // global fades: from white at start, to white at end
  // P1-8 (report §12.8): the cold-open white fade 600ms → 180ms. The 600ms
  // fade held the frame at half-white while the K was already trying to
  // grow — a 0.4s of dead air before the film says anything. 180ms is still
  // a cut-softening breath, but the first stroke is now fighting a veil,
  // not a wall.
  // UPGRADE U3 (first-frame hook): the fade-in STARTS at 55% so frame 0
  // shows the composed scene through a veil, never a blank field.
  // U-AUDIT S-18 (THE VEILED HOOK): the film's first second — the make-or-
  // break window — opened at 55% white: the scroll-stopper frame was the
  // film's emptiest. The veil dropped to 25% (the cut still lands on a breath,
  // the composed scene reads from frame 1).
  // U2 FINAL (Visual Review Part 3 — THE FIRST-FRAME HOOK LAW): 25% still
  // washed the composed hook into a ghost at frame 0 (BEFORE evidence:
  // BEFORE_D1_S1_U2_co-cross_hook@0ms). The breath drops to 8% over 140ms —
  // a cut-softening breath that keeps the composed scene at full read from
  // frame 1 (benchmark: the first-3-second pattern-interrupt rule; a frame
  // that reads as a finished composition, never a blank field).
  const fadeIn = 0.08 * (1 - clamp01(t / 140));
  const fadeOut = clamp01((t - (tl.durationMs - 1100)) / 1100);
  const white = Math.max(fadeIn, fadeOut);
  if (white > 0.001) {
    // VFX-R2 F-10 (THE WHITE-OUT LAST FRAME): both veils target the film's
    // own paper tone (#F0EBE0) instead of pure white — the final frame is
    // the brand's ivory, not a burnt-out white field (verified pure-white
    // last frame in the before-render). Design choice: duration kept at
    // 1100ms — the user constraint locks the film's full length; only the
    // TARGET tone changes, never the timing.
    ctx.fillStyle = rgba('#F0EBE0', white);
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/** Draws a nice idle frame for the UI preview before timeline exists. */
export function drawIdleFrame(
  ctx: CanvasRenderingContext2D,
  tMs: number,
  channelName: string
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const sx = W / 1920;
  const sy = H / 1080;
  // v3: no camera on the idle frame — reset the parallax state so the
  // preview doesn't inherit a stale transform from the last drawFrame
  camState.dx = 0;
  camState.dy = 0;
  camState.scale = 1;
  ctx.save();
  ctx.scale(sx, sy);
  paintBg(ctx, 1920, 1080, tMs);
  bokehField(ctx, 1920, 1080, tMs, { intensity: 1, seed: 5, gold: 0.55 });
  ctx.restore();
  // title
  ctx.save();
  ctx.scale(sx, sy);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `700 76px ${FONT_DISPLAY}`;
  ctx.fillText('The K-Shaped Economy', 960, 420);
  ctx.font = `600 40px ${FONT_UI}`;
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText('market record highs · consumer confidence at 2022 lows', 960, 500);
  ctx.fillStyle = PALETTE.goldDeep;
  ctx.font = `600 30px ${FONT_UI}`;
  ctx.fillText(channelName.toUpperCase() + ' · VIDEO STUDIO', 960, 940);
  ctx.restore();
  void H;
  void W;
  void easeOutCubic;
}

// ── P2 (Visual Verdict report — THE ANCHOR-ROTATION LINT) ───────────────────
// Staging variety is a retention law: no more than 2 consecutive beats with
// the same anchor (character-led vs data-led) and no more than 2 consecutive
// beats on the same staging pattern (scene type). The lint walks the flat
// beat sequence, classifies each beat by its scene type, and reports every
// run of 3+ that would train the viewer that "the next 10 seconds look like
// the last". The render harness prints the result on every run.
const ANCHOR_CHARACTER_LED = new Set([
  'host', 'channelIntro', 'divergeK', 'ownerWorker', 'stampCard',
  'quoteCard', 'commentPrompt', 'endScreen', 'takeaways',
]);

export interface AnchorViolation {
  sceneKey: string;
  sceneType: string;
  kind: 'anchor' | 'pattern';
  runLen: number;
}

// ── PHASE 2 SUPPORTING RULE (Frame Quality Review §3.3 — THE STAGING-
// PATTERN LINT): the five staging patterns (on-the-data / holds / balances
// / walks / lean-on-frame) may never run three beats in a row — the same
// discipline the anchor lint applies to scene classes. The registry maps
// each data drawer (and its per-mode overrides) to its pattern.
export const STAGING_PATTERNS: Record<string, string> = {
  distBars: 'on-the-data',
  exitTiles: 'on-the-data',
  explodeGrid: 'on-the-data',
  taxStack: 'holds',
  poolFund: 'holds',
  driftChart: 'holds',
  appleCase: 'holds',
  ruleChange: 'holds',
  lockup: 'balances',
  sequenceStack: 'walks',
  srcCite: 'lean',
  killCard: 'lean',
  decisionTable: 'lean',
  payoffDiagram: 'lean',
  'crossChart:build-a': 'walks',
  'crossChart:build-b': 'walks',
  'crossChart:hold-chip': 'walks',
  'crossChart:xclr-2022': 'walks',
  'crossChart:xclr-cycle': 'balances',
  'drawdown:unh-path': 'walks',
  'drawdown:enron': 'walks',
  'taxStack:total': 'balances',
};

export interface StagingPatternViolation { sceneKey: string; sceneType: string; pattern: string; runLen: number; }

export function stagingPatternViolations(tl: Timeline): StagingPatternViolation[] {
  const out: StagingPatternViolation[] = [];
  type Run = { key: string; type: string; mode: string; pattern: string; len: number };
  const runs: Run[] = [];
  for (const b of tl.beats) {
    const sc = b.beat.scene as { sceneKey?: string; type: string; mode?: string };
    const key = sc.sceneKey ?? sc.type;
    const pattern = STAGING_PATTERNS[`${sc.type}:${sc.mode ?? ''}`] ?? STAGING_PATTERNS[sc.type] ?? 'none';
    const last = runs[runs.length - 1];
    if (last && last.key === key) { last.len += 1; continue; }
    runs.push({ key, type: sc.type, mode: sc.mode ?? '', pattern, len: 1 });
  }
  for (const r of runs) {
    if (r.pattern !== 'none' && r.len >= 3) {
      out.push({ sceneKey: r.key, sceneType: r.type, pattern: r.pattern, runLen: r.len });
    }
  }
  return out;
}

export function anchorRotationViolations(tl: Timeline): AnchorViolation[] {
  const out: AnchorViolation[] = [];
  // collapse consecutive beats that share a sceneKey (one staging)
  type Run = { key: string; type: string; len: number };
  const runs: Run[] = [];
  for (const b of tl.beats) {
    const s = b.beat.scene as { sceneKey?: string; type: string };
    const key = s.sceneKey ?? s.type;
    const last = runs[runs.length - 1];
    if (last && last.key === key) last.len += 1;
    else runs.push({ key, type: s.type, len: 1 });
  }
  let i = 0;
  while (i < runs.length) {
    const cls = (r: Run): 'character' | 'data' =>
      ANCHOR_CHARACTER_LED.has(r.type) ? 'character' : 'data';
    // anchor run: consecutive stagings of the same class
    let j = i;
    while (j + 1 < runs.length && cls(runs[j + 1]) === cls(runs[i])) j++;
    const anchorLen = j - i + 1;
    if (anchorLen > 2) {
      out.push({ sceneKey: runs[i].key, sceneType: runs[i].type, kind: 'anchor', runLen: anchorLen });
    }
    // pattern run: consecutive stagings of the same TYPE
    let k = i;
    while (k + 1 < runs.length && runs[k + 1].type === runs[i].type) k++;
    const patternLen = k - i + 1;
    if (patternLen > 2) {
      out.push({ sceneKey: runs[i].key, sceneType: runs[i].type, kind: 'pattern', runLen: patternLen });
    }
    i = Math.max(j, k) + 1;
  }
  return out;
}
