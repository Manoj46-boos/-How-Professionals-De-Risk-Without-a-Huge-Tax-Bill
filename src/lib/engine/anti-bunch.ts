/**
 * anti-bunch — multi-figure spacing + label clearance for data scenes.
 *
 * WHY: in crossChart (scenes-finance.ts:670-797) the two suit figures and
 * the host converge on the crossing dot and overlap into one dark tangle
 * (visible 10.6-14.0s of the hook chapter); character limbs cross character
 * limbs, and the "JULY 2024 — THE CROSSING" chip overlaps the GATES label.
 *
 * DROP-IN: self-contained. In scenes-finance.ts, where the suit figures'
 * stage fracs are chosen (the build-a/build-b/hook figure placement), pass
 * the requested x-positions through solveFigureLanes() before drawing:
 *
 *   const lanes = solveFigureLanes([
 *     { x: gatesX, halfW: 60, label: 'GATES' },
 *     { x: ballmerX, halfW: 60, label: 'BALLMER' },
 *     { x: hostX, halfW: 72, label: null },   // host weight is higher
 *   ], { minX: plotX, maxX: plotX + plotW, gap: 148 });
 *
 * then draw each figure at lanes[i].x. Host keeps priority (weight 2),
 * suits re-lane around them; labels keep `labelGap` clear of neighbours.
 */

export interface FigureLane {
  x: number;              // requested centre x
  halfW: number;          // figure half-width incl. pointing arm
  label?: string | null;  // pinned endpoint label, if any
  weight?: number;        // 1 = movable suit, 2 = priority host
}

export interface LaneResult {
  x: number;
  moved: number;          // px displaced from request (0 = no conflict)
}

export function solveFigureLanes(
  figures: FigureLane[],
  opts: { minX: number; maxX: number; gap?: number; labelGap?: number },
): LaneResult[] {
  const gap = opts.gap ?? 148;          // min centre-to-centre: two suits
  const labelGap = opts.labelGap ?? 44; // label text needs extra clearance
  const weight = (f: FigureLane) => f.weight ?? 1;

  // priority order: host first, then suits nearest their request
  const order = figures
    .map((f, i) => ({ f, i }))
    .sort((a, b) => weight(b.f) - weight(a.f) || a.f.x - b.f.x);

  const placed: Array<{ i: number; x: number }> = [];
  for (const { f, i } of order) {
    let x = clamp(f.x, opts.minX + f.halfW, opts.maxX - f.halfW);
    // push out of every already-placed neighbour until clear
    for (let iter = 0; iter < 24; iter++) {
      const conflict = placed.find((p) => {
        const other = figures[p.i];
        const need = gap + (f.label && other.label ? labelGap : f.label || other.label ? labelGap / 2 : 0);
        return Math.abs(p.x - x) < need;
      });
      if (!conflict) break;
      const other = figures[conflict.i];
      // step toward free space: away from the conflict, biased to stay in frame
      const dir = x <= conflict.x ? -1 : 1;
      const bias = (x - (opts.minX + opts.maxX) / 2) * 0.0015; // nudge inward
      x = clamp(
        conflict.x + dir * (gap + (f.label || other.label ? labelGap / 2 : 0)) + bias,
        opts.minX + f.halfW, opts.maxX - f.halfW,
      );
    }
    placed.push({ i, x });
  }
  const out: LaneResult[] = new Array(figures.length);
  for (const { i, x } of placed) {
    out[i] = { x, moved: Math.round(Math.abs(x - figures[i].x)) };
  }
  return out;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Endpoint-label clearance: returns true when a pinned label (BALLMER /
 * GATES / HELD chip) would collide with `chip` (the crossing chip or legend).
 * Wire into the label pass of crossChartScene (~scenes-finance.ts:950-1071)
 * to drop the label 26px lower instead of overlapping.
 */
export function labelsClear(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  pad = 10,
): boolean {
  return a.x + a.w + pad < b.x || b.x + b.w + pad < a.x ||
         a.y + a.h + pad < b.y || b.y + b.h + pad < a.y;
}
