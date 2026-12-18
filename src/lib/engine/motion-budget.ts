/**
 * motion-budget — PREMIUM REVIEW Part 3 U1 (retention-driven pacing).
 *
 * One constraint for the whole film: no staging holds longer than BUDGET_CAP ms
 * without a registered, perceptible visual event, and the host changes
 * pose/look on GESTURE_MS with a mandatory reaction at hero reveals.
 * Fixes review flaws A1 (6s one-event windows), D2 (8s frozen poses),
 * F3 (idle missing on some registers), G1 (no reaction on hero numbers),
 * G2 (3-8s holds without micro-motion).
 *
 * Integration:
 *   director.ts drawFrame():  registerEvent(g.eventPulse ? 'reveal' : 'caption', tMs)
 *   scene drawers:            gestureIndex(beatT, nPoses, heroTLocal) → pose/look
 *   tools/pace-audit.mjs:     assertBudget(beat.t0, beat.t1) at build time
 */

export type Ev = { t: number; kind: 'reveal' | 'gesture' | 'camera' | 'build' | 'caption' };

const events: Ev[] = [];

export function resetBudget(): void {
  events.length = 0;
}

export function registerEvent(kind: Ev['kind'], t: number): void {
  events.push({ t, kind });
}

const CAPTION_ONLY = (k: Ev['kind']) => k === 'caption';

/** Longest gap (ms) between non-caption events in [t0,t1]. Gate value: 4000. */
export function worstGap(t0: number, t1: number): number {
  const es = events
    .filter((e) => !CAPTION_ONLY(e.kind) && e.t >= t0 && e.t <= t1)
    .map((e) => e.t)
    .sort((a, b) => a - b);
  if (es.length === 0) return t1 - t0;
  let worst = 0;
  for (let i = 1; i < es.length; i++) worst = Math.max(worst, es[i] - es[i - 1]);
  return worst;
}

/** Build-time gate (U1): fail if any window exceeds the cadence cap. */
export function assertBudget(t0: number, t1: number, cap = 4000): void {
  const g = worstGap(t0, t1);
  if (g > cap) {
    throw new Error(
      `motion-budget: ${g}ms gap in beat (${t0}..${t1}) exceeds ${cap}ms — ` +
      'add a build step, camera drift, gesture accent or reveal',
    );
  }
}

/**
 * Host gesture scheduler (U1): pose/look-target index changes at least every
 * GESTURE_MS (2800 — the report's benchmark is a visible change every 2.5-3s)
 * of beat-local time; react === true within ±450ms of the beat's hero reveal,
 * where the host MUST look at and gesture toward the hero numeral.
 */
export const GESTURE_MS = 2800;

export function gestureIndex(
  tLocal: number,
  nPoses: number,
  heroT?: number,
): { pose: number; react: boolean } {
  const pose = Math.floor(tLocal / GESTURE_MS) % Math.max(1, nPoses);
  const react = heroT != null && Math.abs(tLocal - heroT) < 450;
  return { pose, react };
}
