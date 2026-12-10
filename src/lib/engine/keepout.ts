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
  if (!rects.length) return null;
  for (const r of rects) {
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
