/**
 * U6 (Frame Quality Review — MOTION CADENCE): the market rule the film
 * violated was "the image advances when the script advances" — the cold
 * open held a near-static page for ~3.5s (measured inter-frame difference
 * 3.4-6.0/255) and three groups ran 42-50s on one staging. The scheduler
 * gives every long group a deterministic event pulse every ~3.8s (the
 * ~30s pattern-interrupt benchmark, scaled to the beat); the director
 * passes it into SceneCtx and any drawer wires ONE of its own events to
 * it (badge pop, chip arrival, sparkle, prop beat). Pure f(t): scrub-safe,
 * zero per-frame cost beyond the lookup.
 */

/**
 * Event pulse for a group at local time `groupT` (ms into the group).
 * Returns 0 when no event is due, else a 0..1 envelope over a 500ms
 * window each period — hash-jittered by `seed` so events never metronome.
 */
export function eventDue(groupT: number, groupDur: number, seed: number): number {
  if (groupDur < 4000) return 0;
  const PERIOD = 3800;
  const jitter = seed % 300;
  const phase = (groupT + seed * 900) % PERIOD;
  if (phase <= jitter || phase >= jitter + 500) return 0;
  return Math.sin(((phase - jitter) / 500) * Math.PI);
}

// ── U9 (Frame Quality Review Part 3 — MID-ROLL OPEN LOOPS) ──────────────────
// Retention data puts the leave-decision at chapter seams. The last 1.2s of
// chapters 1-8 carries a ONE-LINE teaser chip for the next exit — an open
// loop at exactly the seam where viewers decide (the 60-90s pattern-
// interrupt benchmark). Pure lookup, deterministic; the director draws it
// from the same chapter table the progress bar uses.
export const OPEN_LOOPS: Record<number, string> = {
  0: 'next: the math of the trap — your numbers',
  1: 'next: exit 1 — the conveyor belt',
  2: 'next: exit 2 — the seven-year marriage',
  3: 'next: exit 3 — tax alpha or expensive ETF?',
  4: 'next: exit 4 — the trade that saved Cuban $1B',
  5: 'next: exit 5 — the best math you cannot undo',
  6: 'next: exit 6 — the family-office tool',
  7: 'next: the six-tool framework',
};

export function openLoopChip(chapterIdx: number): string | null {
  return OPEN_LOOPS[chapterIdx] ?? null;
}
