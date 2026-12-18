/**
 * hands-v3 — drawn ink hands for the stick rig (F-11 / upgrade U1).
 *
 * WHY: the shipped fist glyph (stickman-v2.ts fist/count branch) is ONE
 * capsule mass with four knuckle bars drawn INSIDE the mass in the same
 * ink — the bars are invisible against the fill, so every closed hand
 * reads as a paddle/blob at 1080p and at 320px. Verified on the rendered
 * host-premium / crossChart frames of the film.
 *
 * THIS VERSION IS ENGINE-SAFE: the rig paints directly onto the composed
 * scene canvas, so destination-out knockouts (the standalone prototype)
 * would punch holes through torso/scarf/background. Here every shape is a
 * plain fill with an explicitly-set ink, and finger separation comes from
 * REAL GAPS between capsules — paper or panel shows through, which reads
 * as finger breaks on every backdrop.
 *
 * Proportion law (respects the rig's certified band, stickman-v2.ts U2/VFX-R3):
 *   palm height ≈ 1.1-1.2x wrist width, fingers extend ~0.7x wrist past it.
 * Call with `scale` = wrist width * 0.75 (mid rigs) / * 0.65 (hero rigs).
 *
 * Integration: replaces the fist/count draw block in drawHand (stickman-v2.ts);
 * the mitten/point/pinch/open glyphs are unchanged.
 */

export type HandV3 = 'fist' | 'grip' | 'count1' | 'count2' | 'count3' | 'flat';

export function drawHandV3(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  angle: number, scale: number,
  mode: HandV3,
  ink: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = ink;

  const w = scale * 1.9;    // palm length along the forearm axis
  const h = scale * 1.55;   // palm height (≈1.2x wrist at the default call)
  const r = h * 0.44;
  const root = scale * 0.16;

  // palm mass, rooted just past the wrist ball so the silhouette steps out
  roundRect(ctx, root, -h / 2, w, h, r);
  ctx.fill();

  // knuckle bumps on the leading edge of a CLOSED hand — three arcs that
  // break the palm silhouette instead of hiding inside it
  const fingers = mode === 'count1' ? 1 : mode === 'count2' ? 2 : 3;
  const fh = h / 3.0;
  if (mode === 'fist' || mode === 'grip' || mode === 'flat') {
    for (let i = 0; i < 3; i++) {
      const fy = -h / 2 + fh * i + fh * 0.5;
      ctx.beginPath();
      ctx.arc(root + w + fh * 0.22, fy, fh * 0.5, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
    }
  } else {
    // count modes: N separate finger capsules extending past the palm, with
    // real gaps between them — the "literally counts" read at any scale
    const flen = scale * 0.62;
    for (let i = 0; i < fingers; i++) {
      const fy = -h / 2 + fh * i + fh * 0.5;
      roundRect(ctx, root + w * 0.55, fy - fh * 0.34, w * 0.45 + flen, fh * 0.68, fh * 0.34);
      ctx.fill();
    }
    for (let i = 0; i < fingers; i++) {
      const fy = -h / 2 + fh * i + fh * 0.5;
      roundRect(ctx, root + w + flen * 0.55, fy - fh * 0.26, scale * 0.85, fh * 0.52, fh * 0.26);
      ctx.fill();
    }
  }

  // thumb bar across the near edge — the silhouette cue that separates a
  // hand from a mitten at 320px
  ctx.beginPath();
  ctx.ellipse(w * 0.30, h / 2 + scale * 0.18, scale * 0.5, scale * 0.28, -0.55, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
