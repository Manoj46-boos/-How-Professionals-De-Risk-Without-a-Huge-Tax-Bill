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
