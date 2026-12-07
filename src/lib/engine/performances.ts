/**
 * performances.ts — U3 (visual audit B2: "on the film's central rhetorical
 * beat the host does nothing"). Gestures were a hash-slot machine keyed to
 * word content, so the question beats rendered the arms-dangling idle. This
 * module replaces the slot machine with SCRIPTED INTENT for the beats the
 * film pivots on: a per-scene list of (atMs within the sentence, pose key,
 * hold) steps, blended on the sentence clock the drawers already carry
 * (SceneCtx.sentenceT / sentenceId), with a 240 ms strike and a 320 ms
 * settle — the anticipation-and-follow-through grammar the rig already uses.
 *
 * Fall-through: a sceneKey with no script keeps the existing hash cycle, so
 * every un-scripted call site is pixel-identical to before.
 */

import { POSES, blendPose } from './stickman';

/** [atMs within the current sentence, pose key, holdMs] */
type Step = [number, keyof typeof POSES, number];

/** Benchmark: retti.ai — "plateaus mean engagement, cliffs mean people left";
 *  the body must act on the lines the film pivots on. Each script is a
 *  3-beat performance: approach → contact → resolve. */
const PERF: Record<string, Step[]> = {
  // the pivot question: think it through, then open the question to the
  // viewer, then let it hang (the shrug hands it over)
  'co-question': [[0, 'think', 700], [700, 'openPalms', 1200], [2200, 'shrug', 900]],
  // the two-decision tension beat: open the frame, lean into the stakes,
  // count the decision onto the hand
  'c1-tension': [[0, 'openPalms', 900], [900, 'leanIn', 1100], [2100, 'count1', 800]],
  // exit 1 intro: step in, climb the conveyor, point at the belt
  'e1-intro': [[0, 'stepIn', 600], [600, 'climb', 1400], [2200, 'pointR', 1000]],
  // the lock-up: count the years, then the crossed refusal at "irrevocable"
  'e2-lock': [[0, 'count1', 800], [800, 'crossed', 1600], [2600, 'pointL', 900]],
  // framework question beat: shrug the premise open, lean in, hand it over
  'fw-question': [[0, 'shrug', 900], [900, 'leanIn', 1200], [2300, 'openPalms', 900]],
  // the close: lean into the last line, then the earned thumbs-up, held
  'fw-like': [[0, 'leanIn', 600], [600, 'thumbsUp', 1800]],
};

/** per-sentence step cursor: a performance RESTARTS on each new sentence,
 *  so a multi-sentence beat replays its script once per line — the body
 *  acts on every line, not just the first. */
const cursors = new Map<string, string>();

export function performancePose(
  g: { sceneKey?: string; sentenceT?: number; sentenceId?: string },
  fallback: import('./stickman').Pose,
): import('./stickman').Pose {
  const steps = g.sceneKey ? PERF[g.sceneKey] : undefined;
  if (!steps || g.sentenceT === undefined) return fallback;
  // restart the script when the sentence changes (scrub-safe: the cursor is
  // only a change-detector; all math below is a pure function of sentenceT)
  const sid = g.sentenceId ?? '';
  if (cursors.get(g.sceneKey ?? '') !== sid) {
    cursors.set(g.sceneKey ?? '', sid);
  }
  let pose = fallback;
  for (const [at, key, hold] of steps) {
    const local = g.sentenceT - at;
    if (local < -160) break; // not yet — inside the anticipation window
    const target = POSES[key] ?? fallback;
    if (local >= 0 && local <= hold) {
      const p = Math.min(1, Math.max(0, local / 240)); // 240ms strike into the pose
      pose = blendPose(fallback, target, p);
      break;
    }
    if (local > hold && local <= hold + 320) {
      pose = blendPose(target, fallback, (local - hold) / 320); // settle back out
      break;
    }
  }
  return pose;
}

/** test hook — the QA harness asserts the sequencer loads and the table
 *  references only keys that exist in POSES (a typo'd key would silently
 *  fall back and the beat would lose its performance). */
export function performanceKeysValid(): boolean {
  for (const steps of Object.values(PERF)) {
    for (const [, key] of steps) if (!POSES[key]) return false;
  }
  return true;
}
