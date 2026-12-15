/**
 * keepout — U2/F-07 (audit Part 3): gesture keep-out rects.
 *
 * Scenes register READING rects (the headline block, a table column, a
 * card's text band) each frame; the rig's draw pass FKs both hands and, when
 * a hand would land inside a registered rect, re-solves that arm onto the
 * nearest point OUTSIDE it (2-bone IK in stickman-v2). The gesture keeps its
 * shape and timing; the type column stays readable — no more forearms
 * sweeping through headlines or hosts standing over the numbers they present.
 *
 * Screen-space rects; stickman-v2 converts them into the rig's local space
 * (pelvis origin at (cx, groundY), uniform `scale`, no mirror — flip is baked
 * into the pose angles). Reset once per frame in director.drawFrame.
 */

import * as collision from './collision'; // U1: the always-on reading-text registry

export interface KeepOutRect { x: number; y: number; w: number; h: number; label: string }

let rects: KeepOutRect[] = [];

export function resetKeepOut(): void {
  rects = [];
}

export function registerKeepOut(x: number, y: number, w: number, h: number, label: string): void {
  if (!(w > 0) || !(h > 0)) return;
  rects.push({ x, y, w, h, label });
}

export function keepOutRects(): KeepOutRect[] {
  return rects;
}

/** True when the LOCAL-space point is inside any registered rect (screen→local). */
export function handBlocked(
  x: number, y: number, cx: number, groundY: number, scale: number, margin = 26
): { x: number; y: number; label: string } | null {
  // P0-A (upgrade kit — THE OCCLUSION LAW CLOSES): scenes register their
  // reading text through collision.registerText (scene titles, row labels,
  // ledger values, axis bands), while the hand test above only saw the small
  // registerKeepOut set — so a gesture hand swept through a row label or a
  // ledger value with no re-solve (the distBars "catastrophic loss" defect).
  // The test now reads BOTH registries; every rect the film declares guards
  // the hands, at render time, on every frame.
  const ALL: KeepOutRect[] = rects.concat(
    ((collision as unknown as { readingRects?: () => Array<{ x: number; y: number; w: number; h: number; label?: string }> }).readingRects ?? (() => []))()
      .map((r, i) => ({ x: r.x, y: r.y, w: r.w, h: r.h, label: r.label ?? 'reading:' + i }))
  );
  if (!ALL.length) return null;
  for (const r of ALL) {
    const lx = (r.x - cx) / scale - margin / scale;
    const ly = (r.y - groundY) / scale - margin / scale;
    const lw = r.w / scale + (2 * margin) / scale;
    const lh = r.h / scale + (2 * margin) / scale;
    if (x >= lx && x <= lx + lw && y >= ly && y <= ly + lh) {
      // push to the nearest edge (min distance to the four expanded sides)
      const d = [
        { x: lx, y, dist: Math.abs(x - lx) },
        { x: lx + lw, y, dist: Math.abs(x - (lx + lw)) },
        { x, y: ly, dist: Math.abs(y - ly) },
        { x, y: ly + lh, dist: Math.abs(y - (ly + lh)) },
      ].sort((a, b) => a.dist - b.dist)[0];
      return { x: d.x, y: d.y, label: r.label };
    }
  }
  return null;
}

// ── U1 (Frame Quality Review Part 3 — RENDER-TIME OCCLUSION GUARANTEE) ──────
// The reading rects above already re-solve HANDS; nothing stopped the BODY
// and HEAD from standing over a title or a row label (the D1 class: heads
// plating "J.P. Morgan", "Federal long-term capital gains", the BALLMER
// endpoint label). Two pieces close it at render time, not in a QA harness:
//
//   figureClearX — a scene-agnostic lane resolver: given the preferred x,
//   the rig scale and the ground line, it walks outward in 40px steps until
//   the figure's FULL envelope (head apex → feet) clears every registered
//   reading rect. hostSmall calls it before drawing, so a scene that
//   forgets the lane law still ships a readable frame.
//
//   registerFigureRect — the resolved envelope registers into its OWN
//   registry (never into the hand-blocking list, or a figure would push its
//   own hands away). Drawers that stamp chips/cards near a figure (the
//   $100B chip in the cold open) query figureRects() and stay clear, and
//   later text plates the figure, never the reverse.

const figRects: KeepOutRect[] = [];

export function resetFigureRects(): void {
  figRects.length = 0;
}

export function registerFigureRect(x: number, y: number, w: number, h: number, label: string): void {
  if (!(w > 0) || !(h > 0)) return;
  figRects.push({ x, y, w, h, label });
}

export function figureRects(): KeepOutRect[] {
  return figRects;
}

// R2 STRUCTURAL (review Part 3 — THE FIGURE-NEVER-COVERS-DATA GUARANTEE):
// a scene can now declare DATA fills (tile fields, bar bands, decision
// rows) as STAGE-BLOCKING — no plain-staged side host may resolve its lane
// onto them. Unlike reading text (which already blocks), a stage block
// binds the FULL envelope: a host standing "in front of" a fill hides the
// data mass the frame exists to show. Scenes that stage figures ON or
// BEHIND data on purpose keep control: the split-draw phases ('far'/'rest')
// and declared contact verbs skip the resolver, so the certified
// on-the-data staging (barsCompare, drawdownChart, payoffDiagram) is
// untouched — only un-staged lanes respect the blocks.
const stageBlocks: KeepOutRect[] = [];

export function resetStageBlocks(): void {
  stageBlocks.length = 0;
}

export function registerStageBlock(x: number, y: number, w: number, h: number, label: string): void {
  if (!(w > 0) || !(h > 0)) return;
  stageBlocks.push({ x, y, w, h, label });
}

export function stageBlockRects(): KeepOutRect[] {
  return stageBlocks;
}

/**
 * Nearest x to `preferredX` whose full standing envelope clears every
 * registered reading rect (screen space). Deterministic outward scan —
 * scrub-safe, pure f(rects). Returns the least-bad clamp when the frame is
 * wall-to-wall text (never silently plates).
 */
export function figureClearX(
  preferredX: number, scale: number, W: number, groundY: number, margin = 26
): number {
  const half = 62 * scale;               // torso half-width + arm allowance
  const top = groundY - 250 * scale;     // head apex band (rig apex ≈ 241 + hair)
  const feet = groundY + 12 * scale;
  // U1: the reading set = the gesture keep-outs + collision's ALWAYS-ON
  // text registry (scene titles, row labels, chips — sceneTitle and the
  // D1-scene drawers register there every frame, guard on or off).
  // R2: + the scene-declared stage blocks (data fills the host may not
  // stand on — see registerStageBlock above).
  const all: Array<{ x: number; y: number; w: number; h: number }> =
    (rects as Array<{ x: number; y: number; w: number; h: number }>)
      .concat(collision.readingRects())
      .concat(stageBlocks as Array<{ x: number; y: number; w: number; h: number }>);
  const clear = (x: number): boolean => {
    if (x - half < 40 || x + half > W - 40) return false;
    const bx0 = x - half, bx1 = x + half;
    for (const r of all) {
      const xClear = bx1 < r.x - margin || bx0 > r.x + r.w + margin;
      const yClear = feet < r.y - margin || top > r.y + r.h + margin;
      if (!(xClear || yClear)) return false;
    }
    return true;
  };
  if (clear(preferredX)) return preferredX;
  for (let d = 60; d < W; d += 40) {
    if (clear(preferredX + d)) return preferredX + d;
    if (clear(preferredX - d)) return preferredX - d;
  }
  return Math.min(W - half - 40, Math.max(half + 40, preferredX));
}
