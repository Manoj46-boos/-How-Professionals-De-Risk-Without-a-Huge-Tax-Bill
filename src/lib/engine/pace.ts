/**
 * pace — the retention-pace layer (visual audit report R1/R2).
 *
 * R1 (the dead-window gate): every beat carries a deterministic event stream
 * — sentence starts (each one is a real visual change: the karaoke caption
 * advances AND the rig's talk-cycle pose resets to the new sentence) plus the
 * beat's DECLARED scene events (`scene.events`, the drawer's own landing
 * beats). auditPace fails the build when any window exceeds MAX_GAP_S, and
 * warns on long beats that ride sentence-only cadence with no declared scene
 * events (the report's S1 hold class).
 *
 * R2 (the shot clock): long single-staging beats split into shots. The
 * taxStack drawer consumes `scene.events`-style thresholds via
 * progressiveReveal() — see scenes-finance taxStackScene — so one 18.8s beat
 * renders eight distinct compositions (row joins, dollar translations, chips,
 * host pose beats) instead of one static stack.
 *
 * Benchmarks: visual change every 2-4s and the 3s hook (Zella retention-
 * editing guide 2026); AIR Media-Tech 2026 APV percentiles for the cut
 * strategy. The gate is mechanical: it runs from scripts/pace-audit.mjs and
 * from render-kaggle.mjs --gate.
 */

export interface VisEvent { tS: number; label: string; dS?: number }
export interface PaceInput {
  id: string;
  durS: number;
  events: VisEvent[];
  /** true when the beat declares its own scene events (R2 instrumentation) */
  declared: boolean;
}

/** Hard-fail window (sentence+scene events, the whole film). */
export const MAX_GAP_S = 3.2;
/** The report's scene-event standard — beats declaring events must meet it. */
export const SCENE_GAP_S = 2.5;
/** Beats longer than this must declare scene events (else warn). */
export const HOLD_CAP_S = 8;

export function auditPace(beats: PaceInput[]): { issues: string[]; warns: string[] } {
  const issues: string[] = [];
  const warns: string[] = [];
  for (const b of beats) {
    // Primary stream: declared scene events when present (the R2 standard),
    // sentence starts otherwise. The tail runs to the last event's own END
    // (a sentence keeps changing the picture until it finishes speaking).
    const stream = b.events.filter((e) => b.declared || e.label === 'sentence');
    const lastEnd = Math.max(...b.events.map((e) => e.tS + (e.dS ?? 0)), 0);
    const ts = stream.map((e) => e.tS).sort((a, x) => a - x);
    const gapLimit = b.declared ? SCENE_GAP_S : MAX_GAP_S;
    let prev = 0;
    for (const t of ts) {
      if (t - prev > gapLimit) {
        issues.push(`${b.id}: ${(t - prev).toFixed(1)}s dead window at ${prev.toFixed(1)}s`);
      }
      prev = t;
    }
    if (b.durS - lastEnd > MAX_GAP_S) {
      issues.push(`${b.id}: tail dead window ${(b.durS - lastEnd).toFixed(1)}s after speech`);
    }
    if (b.durS > HOLD_CAP_S) {
      const decl = b.events.filter((e) => e.label.startsWith('scene:')).map((e) => e.tS);
      const declaredGaps: number[] = [];
      for (let i = 1; i < decl.length; i++) declaredGaps.push(decl[i] - decl[i - 1]);
      if (decl.length >= 2 && Math.max(...declaredGaps) > SCENE_GAP_S) {
        warns.push(`${b.id}: declared scene events exceed the ${SCENE_GAP_S}s scene standard`);
      }
      if (!b.declared) {
        warns.push(`${b.id}: ${b.durS.toFixed(1)}s hold on sentence-only cadence — declare scene events (R2)`);
      }
    }
  }
  return { issues, warns };
}

/**
 * Deterministic sentence-boundary detector from the rig's own word clocks.
 * A word that ends with sentence punctuation closes a sentence, so the next
 * word onset opens a new one. Pure f(wordTimes, wordTexts) — scrub-safe.
 */
export function sentenceStarts(wordTimes: number[], wordTexts: string[]): number[] {
  const out: number[] = wordTimes.length ? [0] : [];
  for (let i = 1; i < wordTimes.length; i++) {
    const prev = (wordTexts[i - 1] || '').replace(/[^.!?…]/g, '');
    if (prev.length) out.push(wordTimes[i]);
  }
  return out;
}
