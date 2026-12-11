/**
 * Light premium effects: bokeh particle field, floating motes, light rays,
 * film grain tile, soft vignette (bright edges), sparkle bursts, K motif glow.
 */

import { clamp01, drift, easeOutCubic, hash01, hashRange, springTo } from './easing';
import { PALETTE, rgba, glowBlob, hexLerp } from './theme';
import { AMP, K3D } from './perception';

// ── v3 (panel P1-2): parallax camera state ─────────────────────────────────────
// cameraV2 scaled the whole frame uniformly — bokeh, cards and host all
// moved at the same rate, so a push-in read as the picture "breathing". The
// background planes now counter-drift so they move at ~BG_PARALLAX of the
// camera — instant depth, deterministically. Written by director.cameraV2
// once per frame BEFORE the scene drawer runs; a pure function of (gt,
// groupDur) so scrub-determinism is preserved exactly.
export const camState = {
  dx: 0, dy: 0, scale: 1,
  /** PHASE 3 (audit §8 — THE CHARACTER EXIT): the fourth exit grammar.
   *  director.cameraV2 publishes the exit progress (0..1) when the group's
   *  rotation lands on exitStyle 3; scenes-host walks the host OFF the
   *  stage on it (the host walks the scene, taking the last word with
   *  him) while the camera HOLDS — camera-only exits are why scene changes
   *  felt like slide transitions. 0 = no character exit this frame. */
  exitCharP: 0,
};
// BLUEPRINT Phase 5: the GUARD camera — the steady-state transform the
// collision guard asserts against (pre-reaction: the 1.2s emotional beats
// are punch-class transients, exempt exactly like scalePunch). Published
// by director.cameraV2 alongside camState.
export const guardCamState = { dx: 0, dy: 0, scale: 1 };

/** Background planes move at this fraction of camera motion (0 = frozen bg). */
export const BG_PARALLAX = 0.45;

/**
 * 100-JUDGE PANEL / Phase 3 item 5 — PLANE SEPARATION BEYOND HOSTS (report
 * §6 Phase 3, p.17: "Extend the parallax differential to the K, hero racks,
 * and chart columns (they already ride camState; add per-object depth
 * factors in the scene drawers). Most frames gain a second depth cue.").
 *
 * depthShift(): the per-object parallax offset for a given depth factor —
 * camera motion COMPLEMENT (an object at depth d travels at d× the camera;
 * the background counter-drifts at BG_PARALLAX, mid objects sit between).
 * Pure function of camState; call sites translate by the returned delta
 * BEFORE drawing, and the guard registers the shifted rect (the guard
 * camera publish happens after the drawers — depth factors ride inside
 * the frame's own guard pass).
 */
export function depthShift(depth: number): { dx: number; dy: number; scale: number } {
  // PLAYBOOK T3 (report §8.5 — PARALLAX ON THE DATA PLANES): the
  // differential was invisible whenever the camera move itself was small,
  // because both terms scaled with the same quiet motion. The depth factor
  // now AMPLIFIES with the camera's own gesture: when camState reports a
  // big move (hero beats, reaction windows — |scale-1| large or |dx| big),
  // planes separate exactly then (0.4 × the hero amplitude, the report's
  // number); when the camera is quiet, planes hold (no idle shimmer).
  // Pure function of camState — scrub-determinism preserved exactly.
  const heroAmt = Math.min(1, Math.abs(camState.scale - 1) / 0.12 + Math.abs(camState.dx) / 90);
  const boost = 1 + 0.4 * heroAmt;
  const f = (depth - BG_PARALLAX) * boost; // motion RELATIVE to the background plane
  return {
    dx: camState.dx * f,
    dy: camState.dy * f,
    scale: 1 + (camState.scale - 1) * depth,
  };
}

// ── Grain (pre-rendered tiles, drawn once per frame at low alpha) ─────────────
// AUDIT-2 / 0.5 (report §10.1, M7): THREE-TILE FLICKER. One static tile
// stamped every frame read (the panel's word) as a paper texture overlay —
// "double-treating" the already-light composite. Real film grain is a
// different random field every frame: three pre-generated tiles cycled on
// a quantized clock restore the flicker for zero marginal render cost.
// Determinism survives because the tile choice is a pure function of t.
const GRAIN_TILES: Array<HTMLCanvasElement | OffscreenCanvas> = [];
const GRAIN_TILE_N = 3;

function getGrainTiles(size = 192): Array<HTMLCanvasElement | OffscreenCanvas> {
  if (GRAIN_TILES.length) return GRAIN_TILES;
  for (let k = 0; k < GRAIN_TILE_N; k++) {
    const c =
      typeof document !== 'undefined'
        ? document.createElement('canvas')
        : new OffscreenCanvas(size, size);
    c.width = size;
    c.height = size;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    const img = g.createImageData(size, size);
    // BLUEPRINT Phase 4 (report §11): the grain's register rises to
    // GENUINELY VISIBLE on ivory plates — the tiles widen ±64 -> ±80 so
    // the three-tile flicker survives the platform transcode on a phone
    // (the audit measured the old stack at ~1-3 luminance levels:
    // "texture tax, no flicker seen"). The mechanism stays: three tiles,
    // overlay composite, quantized flicker clock.
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 128 + (hash01(i / 4 + k * 9241) - 0.5) * 160;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 96;
    }
    g.putImageData(img, 0, 0);
    GRAIN_TILES.push(c);
  }
  return GRAIN_TILES;
}

export function drawGrain(ctx: CanvasRenderingContext2D, W: number, H: number, alpha = 0.5, t = 0): void {
  const tiles = getGrainTiles();
  // tile cycles on a ~16.7ms quantized clock — a NEW random field every
  // frame at both 30 and 60 fps (frameIndex modulo three, by time): the
  // flicker the film needed.
  const tile = tiles[Math.floor(t / 16.67) % GRAIN_TILE_N] ?? tiles[0];
  ctx.save();
  ctx.globalAlpha = alpha;
  // AUDIT-2 / 0.5: composite switches soft-light → OVERLAY. Soft-light on
  // the film's near-white plates is arithmetically a no-op (sub-1/255 —
  // the same trap the report flagged in lightRays); overlay of a
  // 128±64-centred tile at these alphas lands the grain at
  // perceptible-but-barely AND makes the three-tile flicker measurable.
  ctx.globalCompositeOperation = 'overlay';
  const pat = ctx.createPattern(tile as CanvasImageSource, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

// ── Bokeh / mote particle field (parallax layers, deterministic) ─────────────
// AUDIT-2 / §10.4 (report Phase 3): the field is re-engineered, not
// supplemented — HALF the count (34 → 17), every disc CAMERA-SCALED
// (radius × camState.scale: the world zooms and the lens artifacts zoom
// with it — the flat-read fix), depth coupling kept. Fewer, larger, moving
// WITH the camera reads as a lens; many static rings read as a stencil.
export function bokehField(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  opts: { intensity?: number; seed?: number; gold?: number } = {}
): void {
  const { intensity = 1, seed = 3 } = opts;
  // PHASE 3 (Fix 3): the `gold` param is accepted for call-site
  // compatibility but RETIRED — the gold bokeh lived in the sub-gate far
  // band (deleted below) and the frame's bright mass is its ONE gold hero
  // accent (the value-structure rule), never bokeh confetti.
  // BLUEPRINT Phase 4 (report §11): HALVE the count again (17 -> 9) and
  // DOUBLE the speed — few, confident, MOVING discs read as a lens;
  // many slow rings read as stamped confetti. The ring alpha floor
  // rises 0.26 -> 0.40 so the survivors register after the transcode.
  // 100-JUDGE AUDIT (Part 12.2): count lifted 9 → 14 — premium 2D
  // PREMIUM UPGRADE FIX 6 (100-judge critique §5.2): 14 → 36 — at 14 discs the
  // visible count at the 320px feed was ~5; at 36 it is ~12, the minimum at
  // which a lens-artifact field reads as a lens rather than confetti. Each disc
  // still gets a depth band, still camera-scaled, still varies by hash; only
  // the count rises.
  // PHASE 3 (Fix 3 — THE FURNITURE WHITELIST): 36 → 24 — the far-band third
  // (12 sub-gate fragments) is deleted; the two surviving bands still read
  // as a lens (≈8 visible at the 320px feed) without the noise tier.
  // P2 U11 (HALVE THE ATMOSPHERE — ONE BOKEH BAND): the two-band field
  // with chart-fragment interiors is deleted wholesale — the audit's
  // verdict ("soap bubbles over data") covers BOTH the fragment grammar
  // and the two-band stack. What survives: ONE band of large, very-low
  // alpha defocused discs (the classic lens read, no hard edges, no
  // fragment interiors), half the count. Vignette + grain continue on
  // figure frames — the atmosphere system is halved.
  const N = 10;
  // v3 (panel P1-2): motes counter-shift by the camera motion the background
  // did NOT follow, so the bokeh slides against the scene plane at ~0.45×.
  const camX2 = camState.dx * (1 - BG_PARALLAX);
  const camY2 = camState.dy * (1 - BG_PARALLAX);
  // AUDIT-ROUND-2 (fix 23 — BOKEH DEPTH BANDS): the ring alpha band was
  // 0.55-0.62 across ALL discs — a 7-percent spread the eye flattens; the
  // panel read the field as "the same stock circles pasted on every frame:
  // one size, one opacity, zero depth layering" / "UI watermarks, not
  // motion". THREE explicit depth bands now — NEAR (r≈60, alpha 0.75,
  // slight blur fill), MID (r≈40, alpha 0.50), FAR (r≈22, alpha 0.25, gold
  // rare) — one texture becomes a legible depth stack.
  // PHASE 3 VISUAL AUDIT (Fix 3 — THE FURNITURE WHITELIST): "any background
  // element that cannot survive the 320px gate is deleted." The FAR band
  // measures r 19-25px at 1080p → 3-4px at the 320px feed at 0.07 alpha —
  // sub-gate by every measure (size AND value): after the transcode it is
  // codec noise shaped like circles. DELETED, not faded — the field keeps
  // its two legible depth bands (near/mid) and drops 36 → 24 fragments.
  // The gold bokeh dies with the far band it lived in; the frame's bright
  // mass is the ONE gold hero accent (Fix 2's value structure — bokeh
  // never competes for brightness).
  for (let i = 0; i < N; i++) {
    const band = 0;                        // the ONE band (U11)
    const depth = 0.95;
    const speed = 16;
    const bx = (hash01(i * 3.7 + seed) * W + drift(t / 9000 + i * 3, i) * 40 * depth - camX2 * depth + W) % W;
    const by =
      (hash01(i * 7.1 + seed * 5) * H - (t / 1000) * speed - camY2 * depth + Math.sin(t / 5000 + i) * 20 + H * 4) % H;
    // v8: on a white canvas only the GOLD motes are visible — at 0.45
    // ratio they read as 'aged paper stains' (panel verdict). v8.1 recheck:
    // even capped at 0.28 the large gold motes still read as smudges — the
    // cap drops to 0.18 AND gold motes render at 0.72× radius with a
    // dimmer alpha ceiling: gold is a rare sparkle, never a stain. The
    // field itself is carried by teal-white.
    // PHASE 3 (Fix 3): gold bokeh RETIRED with the far band — the `gold`
    // param stays accepted for call-site compatibility but no longer draws
    // (the one-bright-mass rule: gold belongs to the frame's hero accent).
    const isGold = false;
    // AUDIT-2: every radius multiplies by camState.scale — the field now
    // participates in the camera (the "world zooms and the effects do
    // not" flat-read, fixed at every call site from one factor).
    const r = Math.min(
      (band === 0 ? 54 + hash01(i * 2.3) * 14 : 36 + hash01(i * 2.3) * 10)
        * (isGold ? 0.72 : 1),
      isGold ? 14 : 1e9
    ) * camState.scale;
    // the soft defocused disc — radial gradient, no hard edges, no
    // fragment interiors (U11: the fragments are deleted; the disc is
    // atmosphere at <=0.09 alpha, present at the feed, never a bubble
    // over the data — it sits in the frame's far air, camera-coupled)
    const discA = 0.085 * intensity;
    const g2 = ctx.createRadialGradient(bx, by, r * 0.15, bx, by, r);
    g2.addColorStop(0, rgba('#7FB8AC', discA));
    g2.addColorStop(0.75, rgba('#7FB8AC', discA * 0.6));
    g2.addColorStop(1, rgba('#7FB8AC', 0));
    ctx.save();
    ctx.translate(bx, by);
    ctx.globalAlpha = 1;
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ── AUDIT-3 / §3.5 (report Phase 3.5 — DEPTH PAYOFF): FOREGROUND BOKEH ───────
/**
 * Two or three LARGE defocused discs drifting IN FRONT of the scene — the
 * Kurzgesagt depth-stack move the report describes: "a foreground leaf
 * passes over the subject". The background bokehField is a ring field
 * behind the content; this is its foreground partner — filled (defocused
 * = no hard edges), very low alpha (0.05–0.09 — atmosphere, never a
 * screen), large (60–110px), riding 1.35× the camera motion so the
 * foreground plane separates on every push and truck. Called by the
 * director AFTER the scene drawer and BEFORE the captions, so it passes
 * over the world but never over the reading surfaces. Pure function of
 * (t, camState) — scrub-determinism preserved.
 */
export function fgBokeh(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  opts: { seed?: number; count?: number } = {}
): void {
  // 100-JUDGE AUDIT (Part 11.2 + 12.2 — MULTI-LAYER DEPTH-OF-FIELD).
  // Three foreground discs over a 20-minute video is too few. Premium
  // composition uses 8-12 foreground elements at varied depths, speeds
  // and sizes. PREMIUM UPGRADE FIX 6 (100-judge critique §5.2): 10 → 18
  // foreground discs so the lens-artifact field reads as a foreground plane.
  // Each disc gets a varied depth (0.75-1.25), varied speed coupling, and a
  // soft radial gradient fill (defocus, not hard stencil). The blur filter
  // is applied via offscreen canvas in the director's depth stack (see
  // drawFrame); here we just draw more varied discs.
  const { seed = 5, count = 18 } = opts;
  // 1.35× camera: foreground objects move MORE than the midground stage —
  // the differential the parallax planes were missing on the near side.
  const camX = camState.dx * 1.35;
  const camY = camState.dy * 1.35;
  for (let i = 0; i < count; i++) {
    const depth = 0.75 + hash01(i * 3.1 + seed) * 0.5;
    const r = (62 + hash01(i * 7.7 + seed * 3) * 48) * depth * camState.scale;
    // slow diagonal drift + camera coupling; wraps at the frame edge
    const bx = (hash01(i * 5.9 + seed) * (W + 240) + Math.sin(t / 6400 + i * 2.1) * 34 - camX * depth + W + 240) % (W + 240) - 120;
    const by0 = (hash01(i * 11.3 + seed * 2) * (H + 240) + Math.cos(t / 7100 + i * 1.7) * 26 - camY * depth + H + 240) % (H + 240) - 120;
    // UPGRADE D-17c (cosmetic set): a disc overflowing BOTH axes clips at a
    // frame corner and reads as a stray dark glyph on chapter opens
    // (verified 22s). The near-lens plane may cross EDGES, never CORNERS.
    let by = by0;
    if ((bx < r * 0.3 || bx > W - r * 0.3) && (by0 < r * 0.3 || by0 > H - r * 0.3)) {
      by = Math.min(Math.max(by0, r * 0.35), H - r * 0.35);
    }
    // BLUEPRINT Phase 4 (report Table 5 — "foreground bokeh: invisible
  // after transcode, no foreground plane felt"): the register rises
  // 0.05-0.09 -> 0.075-0.13 — the near lens plane finally READS on the
  // sparse host/walk frames (the feed panel's two weakest cells), while
  // staying under the captions and off the reading surfaces.
  const a = 0.075 + hash01(i * 13.7 + seed) * 0.055;
    const isGold = hash01(i * 4.3 + seed * 5) < 0.3;
    const g = ctx.createRadialGradient(bx, by, r * 0.25, bx, by, r);
    if (isGold) {
      g.addColorStop(0, rgba(PALETTE.gold, a * 0.9));
      g.addColorStop(1, rgba(PALETTE.gold, 0));
    } else {
      g.addColorStop(0, rgba('#7FB8AC', a));
      g.addColorStop(1, rgba('#7FB8AC', 0));
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    // the defocused edge — one soft ring, no hard stroke (defocus has no
    // hard edges; that is what makes it read as LENS, not drawing)
    ctx.strokeStyle = isGold ? rgba(PALETTE.gold, a * 0.55) : rgba('#7FB8AC', a * 0.55);
    ctx.lineWidth = Math.max(2, r * 0.10);
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// ── Soft light rays from top corner ─────────────────────────────────────────
export function lightRays(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  opts: { alpha?: number; x?: number; hostX?: number; hostR?: number } = {}
): void {
  const { alpha = 0.5, x = W * 0.86, hostX = -1, hostR = 160 } = opts;
  // 100-JUDGE PANEL / Phase 3 item 4 — LIGHT SHAFTS THAT SUBJECTS CROSS
  // (report §6 Phase 3, p.17: "Move lightRays to scene-relative geometry
  // and darken the plate on one side when the host passes the shaft; one
  // gradient mask, no blur needed. Light becomes an event, not
  // wallpaper.").
  // SCENE-RELATIVE: the beam's anchor x is an argument (call sites pass
  // the ROOM's fixed light position in scene coords, e.g. the host
  // stage's window), and the beam now rides the camera's counter-drift —
  // lightRays paints INSIDE the scene transform in the drawers, so the
  // shaft moves with the room instead of being stamped on the screen.
  // THE CROSS EVENT: when the host's body (hostX ± hostR) overlaps the
  // shaft's ground band, the plate DARKENS on the far side of the
  // shaft — one linear gradient mask across the beam's land, deepest
  // at the beam foot, fading to clear at the frame edge. The host
  // visibly walks through light, and the room answers.
  const crossing = hostX >= 0 && Math.abs(hostX - x) < hostR + W * 0.09;
  if (crossing) {
    // the shadow plate on the far side of the shaft (the side the host
    // moves toward): a gradient from the beam line outward, cool slate
    // at 0.14 alpha at the beam fading to 0 by the edge — one mask, no
    // blur. The side is whichever the host has MORE of behind him.
    const shadowSide = hostX < x ? x : x; // plate starts at the beam either way
    const dir = hostX < x ? -1 : 1; // extend toward the far edge
    const edge = dir < 0 ? 0 : W;
    const plate = ctx.createLinearGradient(x, 0, edge, 0);
    plate.addColorStop(0, rgba(PALETTE.shadow, 0.14 * (alpha / 0.5)));
    plate.addColorStop(1, rgba(PALETTE.shadow, 0));
    ctx.save();
    ctx.fillStyle = plate;
    ctx.beginPath();
    ctx.rect(Math.min(shadowSide, edge), 0, Math.abs(edge - shadowSide), H);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  const rot = -0.5 + Math.sin(t / 8000) * 0.04;
  ctx.translate(x, -80);
  ctx.rotate(rot);
  // G2 (review report G2 [P1] — the smudge behind the headline): five
  // overlay wedges riding to H*1.3 at 0.22-0.30 alpha collapsed at the
  // 320px twin into ONE mid-tan trapezoid floating behind the headline —
  // "an undefined smudge the eye tries to resolve". The shaft now BOUNDS
  // itself: three wedges, a tighter spread, and a gradient that reaches
  // clear by mid-frame — the light stays at its source (the top edge, by
  // the window) instead of paneling the type.
  for (let i = 0; i < 3; i++) {
    const wRay = 90 + i * 70;
    const a = (0.2 + hash01(i) * 0.06) * alpha;
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.52);
    g.addColorStop(0, rgba('#FFF9E8', a));
    g.addColorStop(1, rgba('#FFF9E8', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-wRay / 2, 0);
    ctx.lineTo(wRay / 2, 0);
    ctx.lineTo(wRay * 1.05 + 80, H * 0.52);
    ctx.lineTo(-wRay * 1.05 + 30, H * 0.52);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ── 100-JUDGE PANEL / Phase 3 item 3 — DEPTH OF FIELD ON REACTION WINDOWS ────
// Report §6 Phase 3, p.17: "Render the background layer to a 960x540
// offscreen buffer, blur (stackblur-style, ~10px), composite under the
// sharp host during the three reaction windows." Implementation: the
// frame is DOWN-SAMPLED to 960x540 and blurred by the canvas pipeline's
// own smoothing (the stackblur-style approximation — a 3-tap pyramid:
// 1/2 → 1/4 → 1/8, each draw smoothing further, ~10px equivalent at
// full size), then composited back through a RADIAL MASK that leaves a
// clear disc over the host's head zone (the subject stays sharp; the
// world behind him collapses). One cached offscreen (960x540, exactly
// the report's buffer size); strength rides the reaction envelope's
// own clock, so the DOF breathes in with the push and out with it.
// Deterministic: a pure function of the pixels + (t, rP).
let DOF_BUF: HTMLCanvasElement | OffscreenCanvas | null = null;
function getDofBuf(): HTMLCanvasElement | OffscreenCanvas {
  if (DOF_BUF) return DOF_BUF;
  DOF_BUF =
    typeof document !== 'undefined'
      ? document.createElement('canvas')
      : new OffscreenCanvas(960, 540);
  DOF_BUF.width = 960;
  DOF_BUF.height = 540;
  return DOF_BUF;
}

export function dofPass(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  strength: number,
  subject: { x: number; y: number; r: number }
): void {
  const k = clamp01(strength);
  if (k < 0.02) return;
  const buf = getDofBuf();
  const g = buf.getContext('2d') as CanvasRenderingContext2D;
  // downsample (tap 1), then a smoothing re-draw pass (tap 2): the
  // pyramid blur — ~10px equivalent at full size, stackblur-style
  g.clearRect(0, 0, 960, 540);
  g.imageSmoothingQuality = 'high';
  g.drawImage(ctx.canvas, 0, 0, W, H, 0, 0, 960, 540);
  g.drawImage(buf, 0, 0, 960, 540, 0, 0, 480, 270);
  g.drawImage(buf, 0, 0, 480, 270, 0, 0, 960, 540);
  // composite the blurred world back, EXCLUDING the subject's disc
  // (the radial mask's clear core is the sharp host)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.arc(subject.x, subject.y, subject.r, 0, Math.PI * 2, true);
  ctx.clip('evenodd');
  // U7 (Frame Quality Review — THE LENS, NOT THE CUTOUT): the base draw
  // carried the FULL 0.85k blur right up to the disc edge and the annulus
  // stacked MORE on top with alpha strongest at the edge — five concentric
  // step-rings circled the subject on every reaction window. A lens ramps
  // blur UP with distance: the base now carries the NEAR-EDGE register
  // (0.34k) and the five annulus bands ADD the remaining ramp outward
  // (0.51k spread over the steps) — total 0.44k at the disc edge rising
  // smoothly to 0.85k in the far field. Same outer strength, no bands.
  ctx.globalAlpha = 0.34 * k;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(buf, 0, 0, 960, 540, 0, 0, W, H);
  // the soft edge: the transition annulus, graded from the near-edge
  // register to the full field blur — the ramp points OUTWARD.
  const STEPS = 5;
  for (let i = 0; i < STEPS; i++) {
    const rInner = subject.r + (subject.r * 1.2) * (i / STEPS);
    const rOuter = subject.r + (subject.r * 1.2) * ((i + 1) / STEPS);
    ctx.globalAlpha = 0.51 * k * ((i + 1) / STEPS);
    ctx.save();
    ctx.beginPath();
    ctx.arc(subject.x, subject.y, rOuter, 0, Math.PI * 2);
    ctx.arc(subject.x, subject.y, rInner, 0, Math.PI * 2, true);
    ctx.clip();
    ctx.drawImage(buf, 0, 0, 960, 540, 0, 0, W, H);
    ctx.restore();
  }
  ctx.restore();
}

// The bright-edge vignette (white at edges) is replaced with a standard
// dark-edge vignette (shadow at edges). The eye is drawn to the brightest
// part of the frame; darkening the edges pushes attention inward, toward
// the subject. The bright-edge read as "flash photography"; the dark-edge
// reads as cinematic focus. Uses PALETTE.shadow (cool slate-teal) at 0.25
// alpha — felt, not heavy.
export function lightVignette(ctx: CanvasRenderingContext2D, W: number, H: number, strength = 1): void {
  // PREMIUM UPGRADE FIX 4 (100-judge critique §5.1): vignette tightened.
  // Inner stop 0.6 → 0.45 of half-diagonal (starts earlier), corner alpha
  // 0.28 → 0.55 (visible cinematic focus on a phone screen in daylight,
  // where ambient wash reduces contrast another 30-40%). Restores the
  // attention-pushing dark-edge read.
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.72);
  g.addColorStop(0, rgba(PALETTE.shadow, 0));
  g.addColorStop(0.45, rgba(PALETTE.shadow, 0));
  // 100-JUDGE REPORT fix C2: corner alpha 0.55 → 0.62 — the edges carry
  // more of the frame's value structure (the film used 40 of its 255
  // luminance levels; the range is the point, not darkness).
  // PHASE-2 (report §11 Phase 2): corner alpha CUT 0.62 → 0.42 — the
  // report's prescribed 0.40-0.45 band. The corners stop drying the frame
  // into the grey-sage fog; the drawn alpha is this constant × the
  // call-site strength (the director's post-pass).
  // UPGRADE U-08 (F-04: BOTTOM-THIRD MUD): the 0.42 corners stack with the
  // scenePlate floor band and the paintBg floor gradient into a brown
  // smear. One register down: 0.42 → 0.34 (inside the report's own
  // 0.30-0.45 band; the edges keep their value structure without mud).
  g.addColorStop(1, rgba(PALETTE.shadow, 0.34 * strength));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// ── Sparkle burst (count-up completions, record moments) ────────────────────
// PANEL-12 / P2-4 (report §14.4) — THE BRAND PARTICLE. The burst is the
// channel's OWN mark, rotating via the existing hash01 rotation and easing
// out along the same radius curve. Same cost, same determinism — every
// celebration moment in the film is brand-reinforcing. Count capped at 10
// per burst (10+ reads as confetti noise at phone scale).
// S14 FIX (Visual QA report — TWO BRAND MARKS): the particle was a mini-K
// of the PREVIOUS film while the watermark/captions brand the INGOT — one
// film, one mark: the burst now carries drawIngot.
// AUDIT-2 / §10.4: radius AND glyph size multiply by camState.scale — the
// particles ride the camera like everything else in the world.
export function sparkles(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  t0: number,
  opts: { count?: number; radius?: number; gold?: boolean } = {}
): void {
  const { count = 14, radius = 120, gold = true } = opts;
  const n = Math.min(count, 10); // ≤10 per burst
  const age = t - t0;
  if (age < 0 || age > 900) return;
  const p = age / 900;
  const cam = camState.scale;
  for (let i = 0; i < n; i++) {
    const ang = hash01(i * 12.9) * Math.PI * 2;
    const dist = radius * cam * (0.3 + hash01(i * 4.4) * 0.7) * easeOutCubic(p);
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist - p * 30 * cam;
    const a = (1 - p) * 0.8;
    const s = (5 + hash01(i * 7.7) * 6) * (1 - p * 0.6) * cam; // 10–22px ingots
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.rotate(hash01(i * 3.1) * Math.PI);
    drawIngot(ctx, 0, 0, s, gold ? PALETTE.goldDeep : PALETTE.up);
    ctx.restore();
  }
}

/**
 * U4 / S14 — THE INGOT, drawn anywhere. The film's owned brand object (the
 * struck-gold bar the watermark and caption pill already carry) as a
 * reusable glyph: a trapezoid bar with a lit top face and an ink keyline.
 * Replaces the previous film's K at every brand site (bursts, chapter-card
 * flanks, seals) so the film carries exactly ONE mark. Pure function.
 */
export function drawIngot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  col: string = PALETTE.gold
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(-s * 0.85, -s * 0.5);
  ctx.lineTo(s * 0.95, -s * 0.5);
  ctx.lineTo(s * 0.65, s * 0.5);
  ctx.lineTo(-s * 0.55, s * 0.5);
  ctx.closePath();
  ctx.fill();
  // the lit top face — the one-light read every gold surface obeys
  ctx.fillStyle = rgba(col, 0.75);
  ctx.beginPath();
  ctx.moveTo(-s * 0.85, -s * 0.5);
  ctx.lineTo(s * 0.95, -s * 0.5);
  ctx.lineTo(s * 0.80, -s * 0.12);
  ctx.lineTo(-s * 0.70, -s * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.ink, 0.35);
  ctx.lineWidth = Math.max(1.2, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(-s * 0.85, -s * 0.5);
  ctx.lineTo(s * 0.95, -s * 0.5);
  ctx.lineTo(s * 0.65, s * 0.5);
  ctx.lineTo(-s * 0.55, s * 0.5);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

// ── The watermark K (brand mark, background layer) ──────────────────────────
/**
 * AUDIT-ROUND-2 (fix 24 — THE WATERMARK DECISION): the four ghost motifs
 * at whisper alpha were judged "a placeholder logo stamp, not designed
 * light-play", and at 320px they were invisible dead weight — the audit's
 * rule: "a brand watermark either declares or disappears; the middle is
 * noise". The four ghosts are gone. ONE crisp K outline, top-right, at
 * 0.18 alpha with a one-light offset shadow (the same lower-left vector
 * every shadow in the film obeys) — a designed mark at a fraction of the
 * old render cost. Scenes that already carry their own brand object pass
 * alpha = 0 (the "or nothing" branch) — the end screen keeps its big K3D
 * and draws no second mark.
 */
export function kMotifs(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  alpha = 0.18
): void {
  if (alpha <= 0.01) return; // "or nothing" — the frame already carries the brand
  ctx.save();
  // fixed top-right (inside the 140px safe margin), gently camera-coupled
  // so the mark rides the background plane
  const x = Math.min(W - 300, W * 0.84 + Math.sin(t / 7000) * 8
    - camState.dx * (1 - BG_PARALLAX) * 0.6);
  const y = H * 0.17 + Math.cos(t / 6000) * 6;
  const s = 118 * camState.scale;
  // the one-light offset — the mark's shadow falls lower-left, exactly
  // like every card, chip and figure shadow in the film (P3-3)
  ctx.globalAlpha = alpha * 0.5;
  ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.5);
  drawK(ctx, x - 5, y + 8, s, 5, PALETTE.gold);
  // the mark itself — one crisp K outline at the declared alpha
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = PALETTE.gold;
  drawK(ctx, x, y, s, 5, PALETTE.gold);
  ctx.restore();
}

/**
 * 100-JUDGE PANEL / Phase 4 item 3 — THE COMPLEMENTARY CHAPTER ACCENT
 * (report §6 Phase 4, p.18: "Raise the chapter washes ... with a
 * complementary accent object per chapter (gold K, coral gauge, teal
 * racks). Room changes become narrative events."). chapterAccent draws
 * the chapter's OWN complement object at low alpha in the room's corner:
 * the gold chapters get a GOLD K (the brand object, far corner), the
 * coral (down) chapters get a tiny CORAL GAUGE dial, the teal (up)
 * chapters get a TEAL BARS motif, neutral chapters get a soft GREY K.
 * It rides the background plane (camera counter-drift), registers as
 * background with the guard, and its alpha (0.16) keeps every reading
 * surface clean. A pure function of (t, camState, tone).
 */
export function chapterAccent(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  tone: 'up' | 'down' | 'gold' | 'neutral',
  // C3 RE-SPEC (Frame Quality Review §C3 — ONE BOLD SILHOUETTE PER
  // CHAPTER CARD): the accent is keyed by the CHAPTER, not the tone —
  // five of nine chapters shared a tone and therefore one accent. Each
  // chapter now owns its object: the racks, the drawdown curve, the
  // belt, the pool, the payoff bands, the flow, the long/short pair,
  // the framework table. index 0 (in-scene walls) keeps the tone motif.
  index = 0
): void {
  ctx.save();
  const x = Math.min(W - 300, W * 0.84 + Math.sin(t / 7000) * 8
    - camState.dx * (1 - BG_PARALLAX) * 0.6);
  // F-13 (audit): the accent anchor sat at 0.72H — its silhouettes (up to
  // ~80px tall) grazed the chapter map's numeral row at 0.76H (the sheet
  // read the framework table glyph as a stray box beside "08"). The accent
  // lifts to 0.65H — one clear band between the kicker and the map.
  const y = H * 0.65 + Math.cos(t / 6000) * 6;
  if (index > 0) {
    // the chapter's OWN silhouette — bolder than the tone motif (alpha
    // 0.2), drawn at the accent corner, one object per chapter
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = PALETTE.ink;
    ctx.fillStyle = PALETTE.ink;
    ctx.lineWidth = 6;
    switch (((index - 1) % 8)) {
      case 0: // the market racks — five ascending bars, the leader gold
        for (let i = 0; i < 5; i++) {
          const bh = 36 + i * 24;
          ctx.fillStyle = i === 4 ? PALETTE.gold : PALETTE.ink;
          ctx.fillRect(x - 60 + i * 36, y + 60 - bh, 24, bh);
        }
        break;
      case 1: // the drawdown curve — the catastrophic shape + trough dot
        ctx.beginPath();
        ctx.moveTo(x - 70, y - 20);
        ctx.bezierCurveTo(x - 10, y - 34, x + 20, y + 50, x + 70, y + 62);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + 70, y + 62, 9, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.down;
        ctx.fill();
        break;
      case 2: // the plan belt — a rail with three scheduled slots
        ctx.beginPath();
        ctx.moveTo(x - 80, y + 40);
        ctx.lineTo(x + 80, y + 40);
        ctx.stroke();
        for (let i = 0; i < 3; i++) ctx.strokeRect(x - 56 + i * 48, y + 6, 34, 26);
        break;
      case 3: { // the pool — the ring of one hundred owners
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * 54, y + Math.sin(a) * 54, 10, 0, Math.PI * 2);
          ctx.fillStyle = i === 0 ? PALETTE.gold : PALETTE.ink;
          ctx.fill();
        }
        break;
      }
      case 4: // the payoff bands — the floor line + the capped V
        ctx.beginPath();
        ctx.moveTo(x - 76, y - 16);
        ctx.lineTo(x + 76, y - 16);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - 76, y + 58);
        ctx.lineTo(x - 6, y - 6);
        ctx.lineTo(x + 18, y - 6);
        ctx.lineTo(x + 76, y + 66);
        ctx.stroke();
        break;
      case 5: // the charity flow — three nodes on one line
        ctx.beginPath();
        ctx.moveTo(x - 70, y + 20);
        ctx.lineTo(x + 70, y + 20);
        ctx.stroke();
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(x - 56 + i * 56, y + 20, 15, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      case 6: // the long/short pair — the levered bar row
        ctx.strokeRect(x - 76, y - 14, 130, 30);
        ctx.strokeRect(x - 76, y + 40, 62, 30);
        break;
      default: // the framework table — the six-exit card
        ctx.strokeRect(x - 76, y - 24, 152, 96);
        for (let i = 1; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(x - 76, y - 24 + i * 24);
          ctx.lineTo(x + 76, y - 24 + i * 24);
          ctx.stroke();
        }
        break;
    }
    ctx.restore();
    return;
  }
  if (tone === 'down') {
    // the coral GAUGE — a small dial with a needle at the chapter's mood
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = PALETTE.down;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 46, 0, Math.PI * 2);
    ctx.stroke();
    // the needle, sweeping low (the recession mood reads in the dial)
    const ang = Math.PI * 0.62 + Math.sin(t / 5000) * 0.06;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * 38, y + Math.sin(ang) * 38);
    ctx.stroke();
  } else if (tone === 'up') {
    // the teal RACKS/BARS — three rising bars (the market chapters)
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = PALETTE.up;
    for (let i = 0; i < 3; i++) {
      const bw = 22;
      const bh = 34 + i * 22;
      ctx.fillRect(x - 40 + i * (bw + 12), y + 44 - bh, bw, bh);
    }
  } else {
    // S14/U4: the gold INGOT (gold chapters) / soft grey ingot (neutral) —
    // the brand object as the room's own furniture, far corner, background
    // plane. The previous film's K retires from the accent system too.
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = tone === 'gold' ? PALETTE.gold : PALETTE.grid;
    drawIngot(ctx, x, y - 40, 58, tone === 'gold' ? PALETTE.gold : PALETTE.grid);
  }
  ctx.restore();
}

/** P1-6 (report) — the soft radial SUBJECT HALO: a wide, barely-there white
 *  radial gradient placed behind a scene's subject (the host, the K
 *  formation) that lifts it off the flat white background. The v8 frames
 *  read as "subject drawn on paper"; a halo reads as "subject lit in a
 *  room". Pure add, drawn BEFORE the subject, zero cost. */
export function subjectHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  strength = 0.5
): void {
  const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
  g.addColorStop(0, rgba('#FFFFFF', 0.55 * strength));
  g.addColorStop(0.55, rgba('#FFFFFF', 0.30 * strength));
  g.addColorStop(1, rgba('#FFFFFF', 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

/** The signature K — two strokes from one point (used everywhere). */
export function drawKLetterLegacy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  lineWidth: number,
  color = PALETTE.ink,
  grow = 1
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const stem = Math.min(1, grow * 2);
  const upArm = clamp01(grow * 2 - 0.6);
  const dnArm = clamp01(grow * 2.2 - 1.1); // AUDIT-ROUND-3 iter-4: 2.0 -> 2.2 — the ramp now reaches FULL length at grow=1 (the old 2.0 ramp capped the lower arm at 90% forever: a truncated letterform the dark shadow walls finally exposed)
  // stem
  ctx.beginPath();
  ctx.moveTo(x, y - s * stem);
  ctx.lineTo(x, y + s * stem);
  ctx.stroke();
  // arms
  if (upArm > 0) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.1);
    ctx.lineTo(x + s * 1.15 * upArm, y - s * 1.05 * upArm);
    ctx.stroke();
  }
  if (dnArm > 0) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.1);
    ctx.lineTo(x + s * 1.15 * dnArm, y + s * 1.05 * dnArm);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * PANEL-12 / P3.1 (report §15.1) — a TRUE oblique extrusion for the K.
 *
 * AUDIT-ROUND-2 (fix 16 — ONE EXTRUSION AXIS): per-stroke convergence
 * toward a single vanishing point was mathematically true perspective and
 * perceptually a DEFECT — the trained eye read "the stem's depth face
 * offsets left while the upper diagonal's flips right… two flat letters
 * glued at different offsets". All three strokes now extrude along ONE
 * FIXED depth vector — down-left, 30° off the horizontal (K3D.axisDeg),
 * away from the film's upper-right light — with the upper arm's depth
 * foreshortened 12%. Solidity first, perspective second: one consistent
 * axis reads as a solid; convergence at these sizes reads as a mistake.
 */
function extrudeStroke(
  ctx: CanvasRenderingContext2D,
  x0: number, y0: number, x1: number, y1: number,   // stroke segment
  w: number, depth: number, colLit: string, colShadow: string,
  d: { x: number; y: number }                        // AUDIT-ROUND-2: the ONE fixed depth vector
): void {
  const nx = -(y1 - y0), ny = x1 - x0;
  const L = Math.hypot(nx, ny) || 1;
  const ux = (nx / L) * (w / 2), uy = (ny / L) * (w / 2); // width normal
  // inset by half the stroke width so the squared wall ends stay inside
  // the face's round caps (no ghost corners poking past the letterform)
  const tx = ((x1 - x0) / L) * (w / 2), ty = ((y1 - y0) / L) * (w / 2);
  const ax = x0 + tx, ay = y0 + ty, bx = x1 - tx, by = y1 - ty;
  const dx = d.x, dy = d.y;
  // AUDIT-2 / D3: which +normal wall faces the light? Light from upper
  // right ≈ (0.7, −0.7): positive dot ⇒ lit tone, else shadow tone.
  const litP = ux * 0.7 + uy * -0.7 >= 0;
  // P2-1 (100-judge audit, Table 4 — "light it properly: gradient
  // walls"): each wall was ONE flat solid tone ("faux-3D — extrusion
  // with no lighting system... 2.5D cosplay"). Real extruded objects
  // shade: every wall is now a 3-STOP LINEAR GRADIENT along the depth
  // vector — base tone at the face, mid at 55%, BRIGHTER at the outer
  // edge (the edge catches the light). The lit wall rides
  // shadow→lit→bright-lit; the shadow wall dark→shadow→lit-deep.
  const wall = (sx: number, sy: number, stops: [number, string][]): void => {
    const gx0 = ax + sx, gy0 = ay + sy;
    const g = ctx.createLinearGradient(gx0, gy0, gx0 + dx, gy0 + dy);
    for (const [o, c] of stops) g.addColorStop(o, c);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ax + sx, ay + sy);
    ctx.lineTo(bx + sx, by + sy);
    ctx.lineTo(bx + sx + dx, by + sy + dy);
    ctx.lineTo(ax + sx + dx, ay + sy + dy);
    ctx.closePath();
    ctx.fill();
  };
  // AUDIT-ROUND-3 (Fix 5 — THE K FINALLY SITS IN ONE LIGHT): the external
  // panel read the shipped K as "a flat gold decal with an offset darker
  // copy... no core shadow on the side faces". Two causes: the shadow
  // wall's gradient ENDED in #A8851B (the face's own gold — the wall
  // vanished into the face), and the floor shadow floated at 0.30 alpha.
  // The shadow wall now runs DARK end to end (#3F3208 ambient floor →
  // #5F4A0E deep → #8F6E12 lit-edge catch) and the floor shadow commits
  // (below). Oblique projection is forgiven; a shadow that contradicts
  // the object never is.
  const SHADOW_WALL: Array<[number, string]> = [[0, '#3F3208'], [0.6, '#5F4A0E'], [1, colShadow]];
  wall(ux, uy, litP
    ? [[0, '#A8851B'], [0.5, colLit], [1, '#E9C94A']]
    : SHADOW_WALL);
  wall(-ux, -uy, litP
    ? SHADOW_WALL
    : [[0, '#A8851B'], [0.5, colLit], [1, '#E9C94A']]);
}

export function drawK3DLegacy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  grow: number,
  t: number,
  // P0-2 (100-judge audit, Table 2 — THE ONE-MASCOT RULE): the K
  // performs its face ONLY when it is the subject of the frame — never
  // as background watermark furniture, never beside a second mascot.
  // Call sites that stage the K as subject (the cold-open formation, the
  // divergeK reveal) keep the default; every watermark / thumbnail /
  // host-adjacent K passes false.
  face = true,
  // 100-JUDGE PANEL / Phase 3 item 2 — THE K-TURN (report §6 Phase 3,
  // p.17: "On the cold-open tear and the kDef naming beat, sweep the
  // extrusion axis from 30 to 95 degrees over 900ms while the camera
  // pushes — the glyph becomes a mass, once per act"). turn is the sweep
  // progress 0..1 (the CALLER keys it to the beat clock over 900ms):
  // 0 = the resting 30° oblique, 1 = 95° — the extrusion walls rotate
  // toward near-perpendicular, the letter flattening its depth toward
  // the lens until the face fills its own footprint. Default 0 at every
  // existing call site — the turn is an event, not a state.
  turn = 0
): void {
  ctx.save();
  // AUDIT-2 / 0.7 + D4 (report §10.1/§10.4): the floor shadow obeys the
  // ONE-LIGHT rule — offset (−4, +8), the same vector groundShadowV2 uses
  // (the panel caught "two lighting systems in one frame") — and it
  // CATCHES the letter: its centre rides the wobble and its alpha/scale
  // key to grow, so the floor participates in the 3D read (a static
  // ellipse under a moving object is a decal).
  const wPh = Math.sin(t / AMP.kWobblePeriodMs);
  if (grow > 0.15) {
    // P2-1 (audit Table 4 — "unified floor shadow language"): the old
    // big soft radial read as "a smudge — a different shadow language
    // than the character's clean contact shadow" ("two lighting systems
    // in one frame"). The K's floor shadow now speaks the CHARACTER's
    // language (groundShadowV2): a tighter 2-stop contact core (harder
    // falloff — contact, not blur) plus a CRISP contact line under the
    // stem's base — same (−4, +8) one-light offset, same alpha register.
    // AUDIT-ROUND-3 (Fix 5): the floor shadow COMMITS — alpha 0.30 → 0.48,
    // and it ELONGATES along the one-light vector (lower-left) so the
    // letter visibly rests on the plane instead of floating above a
    // decal. "Kurzgesagt fakes 3D but with rigorous light logic."
    const shX = x - 4 + wPh * s * 0.05 - s * 0.12;
    const shY = y + 8 + s * 1.22;
    const a = 0.48 * clamp01(grow * 1.35);
    const g = ctx.createRadialGradient(shX, shY, 2, shX, shY, s * 0.85);
    g.addColorStop(0, rgba(PALETTE.shadow, a));
    g.addColorStop(0.45, rgba(PALETTE.shadow, a * 0.55));
    g.addColorStop(1, rgba(PALETTE.shadow, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(shX, shY, s * 1.04 * (0.88 + 0.12 * grow), s * 0.2 * (0.88 + 0.12 * grow), 0, 0, Math.PI * 2);
    ctx.fill();
    // the contact line — the character-shadow register
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.45);
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shX - s * 0.5, shY);
    ctx.lineTo(shX + s * 0.5, shY);
    ctx.stroke();
    // AUDIT-ROUND-3 iter-3 (panel: "no ambient occlusion where the K
    // meets the floor — the darkest point of the floor shadow should be
    // at the K's foot; it's currently mid-blur"): a tight contact-AO
    // core at the stem's base — the shadow DARKENS where the object
    // touches its plane.
    const ao = ctx.createRadialGradient(shX, shY, 1, shX, shY, s * 0.38);
    ao.addColorStop(0, rgba(PALETTE.shadow, Math.min(0.62, a * 1.3)));
    ao.addColorStop(0.6, rgba(PALETTE.shadow, a * 0.7));
    ao.addColorStop(1, rgba(PALETTE.shadow, 0));
    ctx.fillStyle = ao;
    ctx.beginPath();
    ctx.ellipse(shX, shY, s * 0.42, s * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // the wobble — BLUEPRINT Phase 1 (Table 7): ±2°/4s -> ±5°/2.6s
  // (AMP.kWobbleDeg / kWobblePeriodMs). The audit read the old register as
  // "stately to the point of still"; physical objects at rest breathe, and
  // the brand object is the most alive thing on screen. The pivot stays at
  // the letter's optical centre (vertex + 0.05s down).
  const pivY = y + s * 0.05;
  ctx.translate(x, pivY);
  ctx.rotate(wPh * AMP.kWobbleDeg * Math.PI / 180);
  ctx.translate(-x, -pivY);
  // the TRUE extrusion — AUDIT-ROUND-2 (fix 16): ONE fixed depth axis for
  // all three strokes (down-left, K3D.axisDeg), the upper arm's depth
  // foreshortened 12% (it sits "higher" in the oblique projection).
  const stemF = Math.min(1, grow * 2);
  const upArm = clamp01(grow * 2 - 0.6);
  const dnArm = clamp01(grow * 2.2 - 1.1); // AUDIT-ROUND-3 iter-4: 2.0 -> 2.2 — the ramp now reaches FULL length at grow=1 (the old 2.0 ramp capped the lower arm at 90% forever: a truncated letterform the dark shadow walls finally exposed)
  // AUDIT-2 / D3: the extrusion deepens as the camera pushes (camState
  // .scale-1 rides the depth) — the letter's volume answers the lens.
  const depth = s * K3D.depthFrac * (0.9 + 0.1 * clamp01(grow)) * (0.85 + 0.15 * camState.scale);
  // THE ONE FIXED AXIS — down-left at K3D.axisDeg (30° below horizontal),
  // away from the upper-right light. Every wall of every stroke runs
  // parallel to this vector: one object, one extrusion, one read.
  // 100-JUDGE PANEL / Phase 3 item 2 — THE K-TURN: through the turn
  // sweep the axis rotates 30° → 95° (eased, the caller's 900ms window)
  // — the extrusion rotates toward the lens and the glyph reads as
  // MASS while the camera pushes. The turn is an EVENT (once per act);
  // outside its window the axis is exactly the resting 30°.
  const axis = (K3D.axisDeg + (95 - K3D.axisDeg) * easeOutCubic(clamp01(turn))) * Math.PI / 180;
  const dAll = { x: -Math.cos(axis) * depth, y: Math.sin(axis) * depth };
  const dArmUp = { x: dAll.x * 0.88, y: dAll.y * 0.88 }; // foreshortened
  // AUDIT-PHASE-4: SOLID GOLD material — the lit wall in the object's
  // OWN gold (signature material), the shadow wall in gold-oxide
  // (#8F6E12). One material, one signature.
  const colLit = PALETTE.goldDisplay;
  const colShadow = PALETTE.goldDeep;
  const W_K = 30;
  // ── 100-JUDGE PANEL / PHASE 3 item 3.4 — FLAT-GOLD K (report §6 Phase 3:
  // "retire the specular extrusion for a painted two-tone face + one-light
  // depth wall in the film's own ink language; keep the 3D read only on
  // the chapter-card K-turn") ────────────────────────────────────────────
  // The resting letter was a 7-tone PBR ramp with bevel, chamfer and white
  // glint — "mustard plus noise" at the phone gate, and a second lighting
  // system in every frame it shared with the host. The REST state is now
  // PAINTED, in the film's own ink language:
  //   • ONE-LIGHT DEPTH WALL — one flat goldDeep silhouette offset along
  //     the light's own diagonal (down-left, the film's one-light rule),
  //     the same offset-print grammar the thumbnail's K tag and every
  //     pill shadow already speak. One tone, no gradient, no walls.
  //   • PAINTED TWO-TONE FACE — flat goldDisplay with ONE flat lit zone
  //     (#F5E6A8, the ramp's own bright tone, kept in the family) hard-
  //     split along the light diagonal: upper arm + stem top lit, lower
  //     arm + stem base in base gold. Two values, one hard edge — the
  //     Kurzgesagt flat-gold read, keyed to the SAME light the walls obey.
  // THE K-TURN KEEPS THE 3D READ: the full extrusion (walls, AO wedge,
  // gold rim, ramp face, chamfer, glint) crossfades in over the caller's
  // 900ms turn window while the axis sweeps 30° → 95° — the flat letter
  // becomes mass exactly once per act, and the resting letter never
  // carries specular ink again.
  const turnE = easeOutCubic(clamp01(turn));
  if (turnE < 1) {
    ctx.save();
    ctx.globalAlpha *= 1 - turnE;
    // the one-light depth wall — one flat tone, one offset, no gradient
    drawK(ctx, x - s * 0.055, y + s * 0.075, s, W_K, colShadow, grow);
    // PHASE-0 VISUAL AUDIT (Fix 5 — THE RESTING K STOPS WASHING INTO THE
    // ROOM; frame evidence BEFORE_fix5): the pale #F5E6A8 lit zone covered
    // most of the letter's visible mass, so on the mint rooms the brand
    // object sat one step above the background and effectively vanished
    // (the editorial host beat). Two changes, both in the film's own ink
    // language:
    //   • INK OUTLINE — the letterform is contoured in the film's ink
    //     (W_K+7 under the face): a silhouette edge that survives any room
    //     tone AND the entrance windows where the letter still rides
    //     partial alpha — the printed-ink read the thumbnail K tag and
    //     every pill shadow already speak.
    //   • TWO-TONE REBALANCE — the lit zone drops from the pastel #F5E6A8
    //     to the ramp's own bright gold #E9C94A: two values with a hard
    //     edge (base goldDisplay / lit #E9C94A), keyed to the SAME light
    //     the depth wall obeys — the Kurzgesagt flat-gold read without the
    //     wash.
    drawK(ctx, x, y, s, W_K + 7, PALETTE.ink, grow);
    // the painted face — base gold
    drawK(ctx, x, y, s, W_K, colLit, grow);
    // the lit zone — one flat tone clipped to the light's half-plane
    // (split runs perpendicular to the light through the letter's optical
    // centre; everything up-right of the split catches the key light)
    ctx.save();
    ctx.beginPath();
    const cxS = x + s * 0.15;
    const cyS = y + s * 0.02;
    const L = s * 4;
    const uxS = 0.7071, uyS = 0.7071;   // along the split line
    const nxS = 0.7071, nyS = -0.7071;  // toward the light (up-right)
    // the quad's first edge LIES ON the split line (C ± uL); the far edge
    // rides 3L out along the light — the clip covers the whole lit side
    ctx.moveTo(cxS - uxS * L, cyS - uyS * L);
    ctx.lineTo(cxS + uxS * L, cyS + uyS * L);
    ctx.lineTo(cxS + uxS * L + nxS * L * 3, cyS + uyS * L + nyS * L * 3);
    ctx.lineTo(cxS - uxS * L + nxS * L * 3, cyS - uyS * L + nyS * L * 3);
    ctx.closePath();
    ctx.clip();
    drawK(ctx, x, y, s, W_K, '#E9C94A', grow);
    ctx.restore();
    ctx.restore();
  }
  if (turnE > 0) {
    ctx.save();
    ctx.globalAlpha *= turnE;
  extrudeStroke(ctx, x, y - s * stemF, x, y + s * stemF, W_K, depth, colLit, colShadow, dAll);
  if (upArm > 0) {
    extrudeStroke(ctx, x, y + s * 0.1, x + s * 1.15 * upArm, y - s * 1.05 * upArm, W_K, depth, colLit, colShadow, dArmUp);
  }
  if (dnArm > 0) {
    extrudeStroke(ctx, x, y + s * 0.1, x + s * 1.15 * dnArm, y + s * 1.05 * dnArm, W_K, depth, colLit, colShadow, dAll);
  }
  // P2-1 (audit Table 4 — "AO at stem-arm junctions"): the junctions
  // where the arms meet the stem hold no ambient occlusion — flat walls
  // meeting flat walls. A soft goldDeep radial at the vertex (where both
  // arms root into the stem) darkens the wall seams BEFORE the face
  // strokes paint — the face stays bright, the seams recede, and the
  // object reads as assembled mass instead of layered cut-outs.
  // AUDIT-ROUND-2 (fix 17 — WIDENED AO WEDGE): the wedge widens (0.36r →
  // 0.46r) and the core deepens — the junction reads as the assembled
  // mass it is; the chamfer band above it catches the light.
  if (upArm > 0.35 && dnArm > 0.2) {
    const jx = x + s * 0.12;
    const jy = y + s * 0.14;
    const ao = ctx.createRadialGradient(jx, jy, 1, jx, jy, s * 0.46);
    ao.addColorStop(0, rgba(PALETTE.goldDeep, 0.55));
    ao.addColorStop(0.55, rgba(PALETTE.goldDeep, 0.24));
    ao.addColorStop(1, rgba(PALETTE.goldDeep, 0));
    ctx.fillStyle = ao;
    ctx.beginPath();
    ctx.arc(jx, jy, s * 0.46, 0, Math.PI * 2);
    ctx.fill();
  }
  // gold rim — a wide soft gold pass UNDER the face; the ink face
  // covers its centre and the gold peeks only at the silhouette edge
  // (a lit edge, not a halo)
  // AUDIT-PHASE-1: gold rim alpha 0.16 -> 0.55 — the K's gold rim
  // becomes a lit edge, not a hint.
  drawK(ctx, x, y, s, 38, rgba(PALETTE.gold, 0.55), grow);
  // AUDIT-ROUND-2 (fix 17 — BEVEL + GOLD RAMP): the flat goldDisplay face
  // + striation bands read as "one mustard plus noise… no bevel, no edge
  // highlight… real premium gold in flat-style design is a 2-3 tone ramp
  // plus one white glint". The face is now a THREE-TONE RAMP — #F5E6A8
  // specular streak on the upper third, goldDisplay mid, goldDeep base —
  // and a CHAMFER BAND: a bright 3-stop gradient stroke inset along the
  // front-face outline (the "edge catches the light" cue — the same ramp
  // the struck-coin routine already uses, ported one scene over). The
  // striation noise and the sweeping sheen band are gone; one white glint
  // dot lands on the stem (below).
  {
    // 100-JUDGE AUDIT (Part 11.3 — PBR GOLD 7-TONE RAMP). The shipped
    // 3-stop face ramp (specular → mid → base) collapses into "mustard
    // plus noise" at the phone gate. Real PBR gold is a 5-7 tone ramp
    // plus an environment reflection plus a Fresnel edge highlight.
    // The 7-tone ramp: #FFF4D0 specular → #F5E6A8 bright → #D9B224 mid
    // → #C9A227 base → #8F6E12 shadow → #5F4A0E deep shadow → #3F3208
    // ambient occlusion. Each tone maps to a different lighting zone on
    // the K's face — the audience reads "struck coin" instead of
    // "mustard gradient".
    const ramp = ctx.createLinearGradient(x, y - s, x, y + s);
    ramp.addColorStop(0,    '#FFF4D0');   // specular highlight — top edge
    ramp.addColorStop(0.15, '#F5E6A8');   // bright lit zone
    ramp.addColorStop(0.40, '#D9B224');   // mid tone (goldDisplay)
    ramp.addColorStop(0.65, '#C9A227');   // base gold
    ramp.addColorStop(0.82, '#8F6E12');   // shadow zone
    ramp.addColorStop(0.93, '#5F4A0E');   // deep shadow
    ramp.addColorStop(1,    '#3F3208');   // ambient occlusion — bottom edge
    drawK(ctx, x, y, s, 30, ramp as unknown as string, grow);
    // the CHAMFER — a bright inset stroke along the face's own outline,
    // carrying a light-axis gradient (bright where the light catches the
    // bevel, deep on the shadow side): the edge between face and walls.
    // 100-JUDGE AUDIT: the chamfer now carries 4 stops — the Fresnel edge
    // highlight brightens where the surface normal is perpendicular to the
    // camera (top + right edges face upper-right toward the light).
    const cham = ctx.createLinearGradient(x + s * 0.9, y - s * 0.9, x - s * 0.7, y + s * 0.7);
    cham.addColorStop(0,    '#FFFAE8');   // Fresnel edge — bright where normal ⊥ camera
    cham.addColorStop(0.30, '#FFE9A8');   // lit edge
    cham.addColorStop(0.65, PALETTE.goldDisplay);
    cham.addColorStop(1,    rgba(PALETTE.goldDeep, 0.85));
    drawK(ctx, x, y, s, 13, cham as unknown as string, grow);
  }
  // fix 17: the WHITE GLINT — one bright specular dot on the stem's
  // upper section (the "plus one white glint" of premium gold; replaces
  // the old sweeping sheen band).
  if (grow > 0.8) {
    ctx.save();
    // PHASE 3.4: *= (not =) — the glint rides the K-turn's crossfade alpha;
    // an assignment here would burst it back to full strength mid-fade.
    ctx.globalAlpha *= clamp01((grow - 0.8) / 0.2);
    const gl = ctx.createRadialGradient(x - 4, y - s * 0.55, 0.5, x - 4, y - s * 0.55, 9);
    gl.addColorStop(0, 'rgba(255, 252, 235, 0.95)');
    gl.addColorStop(1, 'rgba(255, 252, 235, 0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.ellipse(x - 4, y - s * 0.55, 9, 6.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
    ctx.restore();
  }
  // AUDIT-PHASE-4: ANTHROPOMORPHIZATION — the K gets a FACE. Two ink-dot
  // eyes and a small smile arc below the vertex (where the three strokes
  // meet). The K becomes a CHARACTER the audience recognizes and looks
  // forward to seeing — the Kurzgesagt-duck move. Only renders once the
  // K is fully grown (grow > 0.7) so the reveal ritual lands first.
  // P0-2: gated on `face` — the one-mascot rule above.
  // AUDIT-ROUND-2 (fix 18 — FACE ON THE FRONT PLANE): the dots and smile
  // drew in screen space at the letter's vertex — the panel read "eyes
  // straddle the stem/depth-face seam and the smile crosses onto the
  // lower diagonal… the face is applied like a sticker, ignoring the
  // letter's internal geometry", with the right eye floating in the
  // counter reading as a stray dot. The face now draws in the FRONT
  // FACE's local frame: translated ALONG the single depth axis (12% of
  // depth, toward the viewer — proud of the face plane), scaled with
  // the depth, rotated with the wobble (it already rides the wobble
  // transform), and POSITIONED ON THE STEM's face — the eyes sit across
  // the stem's width, the right eye clear of the counter, the smile
  // under them still on the stem face. A face ON the object reads as a
  // mascot; a face NEAR the object reads as a sticker.
  // 100-JUDGE DOSSIER / P1 (one mascot, enforced in code): the K's smiley
  // face is RETIRED — not per call site, but here at the only place it
  // could ever draw. Two mascots competed for one audience (the becker
  // host + a smiling letter), and the mascot register fought the serif
  // financial-editorial register (verified on frames 04-divergeK-named and
  // the Shorts K frame). The `face` parameter survives for API
  // compatibility and is ignored.
  void face;
  ctx.restore();
}

// ── Scene entry helpers (consistent motion grammar) ──────────────────────────
// P3 (100-judge audit §13 — THE ENTRANCES GET A POP): every card/element
// entrance previously decelerated to a dead stop at exactly 1.0 — "shrink-in,
// not arrival" was the panel's read, and the film's rhythm ran metronomic on
// it. Both helpers now land on the engine's own spring: the element rises
// ~10% PAST its final position and settles back (slide), or overshoots to
// ~1.04 and settles (pop) — the settle that separates premium motion from
// template motion. Scrub-safe: springTo is a pure function of elapsed ms.
export function slideUp(t: number, dur = 620, dist = 46): { dy: number; a: number } {
  const p = clamp01(t / dur);
  const e = springTo(0, 1, Math.min(Math.max(t, 0), dur), 200, 18);
  return { dy: (1 - e) * dist, a: Math.min(1, p * 2.2) };
}

export function popIn(t: number, dur = 560): { s: number; a: number } {
  const p = clamp01(t / dur);
  return { s: 0.86 + 0.14 * springTo(0, 1, Math.min(Math.max(p, 0) * dur, dur), 170, 21), a: Math.min(1, p * 2) };
}

/** Soft radial flash used on hard cuts / reveals.
 *  @deprecated v1 strobe — use softBloom (PATCH 5) at new call sites. */
export function flash(ctx: CanvasRenderingContext2D, W: number, H: number, age: number, dur = 340): void {
  if (age < 0 || age > dur) return;
  const p = age / dur;
  ctx.save();
  ctx.globalAlpha = (1 - p) * 0.5;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/**
 * v2 soft bloom (PATCH 5) — replaces flash() at cut call sites.
 * The v1 50%-alpha full-screen white frame read as a strobe on a bright
 * theme (exactly the pattern photosensitivity guidance says to avoid) and
 * barely read as "impact" on a light palette anyway. v2 is a 12% warm
 * ivory-gold wash decaying over 180ms — felt, not seen.
 */
export function softBloom(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  age: number,
  dur = 180
): void {
  if (age < 0 || age > dur) return;
  const p = age / dur;
  ctx.save();
  ctx.globalAlpha = (1 - p) * 0.12;
  ctx.fillStyle = '#FFF3D6'; // warm ivory-gold, not white
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/**
 * v2 scale punch for hard cuts (PATCH 5) — 3.5% overshoot decaying over
 * 200ms (v8: was 2%/160ms — the panel found 2% below perception next to
 * the new 5% camera moves; the punch must clear the camera or it reads
 * as nothing). Multiply into the camera scale right after a cut.
 * PANEL-12 / P2-3 (report §14.3): `amp` — bigText and stampCard land the
 * film's loudest words, so their cut-punch runs 0.035 → 0.05.
 */
export function scalePunch(age: number, dur = 200, amp = 0.035): number {
  if (age < 0 || age > dur) return 1;
  const p = age / dur;
  // U8 (Frame Quality Review — TRUE PEAK): sin(p·π)·(1−p) peaks at 0.577·amp
  // — a "5% punch" landed 2.9% and the slam register read as a nudge. The
  // steeper sin^1.4 envelope peaks at ~amp exactly (1.0 at p ≈ 0.36), so the
  // documented overshoot is the overshoot the viewer sees.
  return 1 + amp * Math.pow(Math.sin(p * Math.PI), 1.4);
}

// ── v8: the K-WIPE — the brand-owned chapter transition ────────────────────
// A giant soft K sweeps left→right across the frame for the first 420ms of
// every chapter card: the audience learns it by chapter 3 and starts to
// feel "new section coming" — the same trick a great show's title sequence
// does with motion, not words. One clipped drawK per frame, fully
// deterministic, ~0.2ms of render time on the 8 GB Dell.
export function kWipeLegacy(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tMs: number,
  dur = 420
): void {
  if (tMs < 0 || tMs > dur) return;
  const p = tMs / dur;
  // easeInOut through the frame; alpha peaks mid-sweep
  const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  const a = Math.sin(p * Math.PI) * 0.07;
  const cx = -W * 0.35 + e * W * 1.7;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = PALETTE.up;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // one huge K, arms trailing the vertex like a brush stroke
  const s = H * 0.42;
  ctx.lineWidth = 46;
  ctx.beginPath();
  ctx.moveTo(cx, H * 0.5 - s);
  ctx.lineTo(cx, H * 0.5 + s);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, H * 0.5 + s * 0.08);
  ctx.lineTo(cx + s * 1.12, H * 0.5 - s * 0.92);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, H * 0.5 + s * 0.08);
  ctx.lineTo(cx + s * 1.12, H * 0.5 + s * 0.92);
  ctx.stroke();
  // a warm counter-stroke a beat behind — depth on the sweep
  ctx.globalAlpha = a * 0.6;
  ctx.strokeStyle = PALETTE.gold;
  const cx2 = cx - W * 0.05;
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.moveTo(cx2, H * 0.5 - s * 0.9);
  ctx.lineTo(cx2, H * 0.5 + s * 0.9);
  ctx.stroke();
  ctx.restore();
}

/** Deterministic floating gold coins (for pump / wealth scenes).
 *  PANEL-12 / P2-5 (report §14.5): coins, not bubbles — an edge ring
 *  (goldDeep stroke) gives each disc a struck-metal rim, and a spin
 *  (scaleX = cos(t/260 + i), floored at ±0.18 so the coin never vanishes
 *  edge-on) with the highlight riding the spin converts flat circles
 *  into tumbling coins. Three lines of geometry, same determinism.
 *  AUDIT-2 / §10.4: coin radius rides camState.scale — the effect layer
 *  finally participates in the camera. */
export function floatCoins(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  n = 5,
  spread = 90
): void {
  const cam = camState.scale;
  for (let i = 0; i < n; i++) {
    const ph = (t / 1600 + hash01(i * 3.3)) % 1;
    const a = Math.sin(ph * Math.PI) * 0.7;
    const x = cx + hashRange(i * 9.1, -spread, spread) * cam;
    const y = cy - ph * 130 * cam;
    const r = (10 + hash01(i * 4.7) * 8) * cam;
    const spin = Math.cos(t / 260 + i);
    const sx = Math.abs(spin) < 0.18 ? (spin < 0 ? -0.18 : 0.18) : spin;
    // AUDIT-3 / Finding 9 (report Phase 2.5 adjacent — "coins read as
    // PowerPoint clipart next to otherwise designed figures"): the flat
    // gold fill + 2px rim is replaced by a STRUCK COIN — radial-gradient
    // face, beveled rim, embossed inner ring, specular crescent — plus a
    // two-ghost SPIN TRAIL so each coin reads as money in motion, the
    // same "there is mass and air here" language as the scarf fix.
    // 1) the spin trail: two fading echoes of the rim at wider/flatter
    //    scaleX — velocity the eye reads before the coin itself
    if (a > 0.18) {
      for (const [gsx, ga] of [[sx * 1.55, 0.20], [sx * 1.95, 0.10]] as Array<[number, number]>) {
        ctx.save();
        ctx.globalAlpha = a * ga;
        ctx.translate(x, y);
        ctx.scale(gsx, 1);
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = Math.max(1.2, r * 0.10);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.scale(sx, 1);
    // 2) struck face — light catches the upper-left of the relief
    const face = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.15);
    face.addColorStop(0, '#E8CB6B');
    face.addColorStop(0.55, PALETTE.gold);
    face.addColorStop(1, '#9F7D16');
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    // 3) beveled rim — the edge catch-light (bottom-right) vs shadow
    ctx.strokeStyle = 'rgba(255, 244, 204, 0.85)';
    ctx.lineWidth = Math.max(1.4, r * 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, r - ctx.lineWidth * 0.55, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.goldDeep;
    ctx.lineWidth = Math.max(1.2, r * 0.12);
    ctx.beginPath();
    ctx.arc(0, 0, r - ctx.lineWidth * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    // 4) embossed inner ring — the struck relief, scales with the coin
    if (r > 11) {
      ctx.strokeStyle = 'rgba(143, 110, 18, 0.55)';
      ctx.lineWidth = Math.max(1, r * 0.09);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      // the currency bar — a short embossed mark inside the ring
      ctx.strokeStyle = 'rgba(143, 110, 18, 0.5)';
      ctx.lineWidth = Math.max(1, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, r * 0.28);
      ctx.lineTo(r * 0.22, r * 0.28);
      ctx.stroke();
    }
    // 5) specular crescent — the one bright thing on the coin
    ctx.strokeStyle = 'rgba(255, 252, 235, 0.9)';
    ctx.lineWidth = Math.max(1, r * 0.13);
    ctx.beginPath();
    ctx.arc(-r * 0.18, -r * 0.16, r * 0.72, Math.PI * 1.08, Math.PI * 1.55);
    ctx.stroke();
    ctx.restore();
  }
}

// ── AUDIT-2 / §10.4 (report Phase 3): THE IMPACT GRAMMAR ────────────────────
/**
 * Micro-shake — a 2px, 80ms camera jitter on data reveals. Deterministic
 * per quantized frame (pure function of t). Apply to ctx.translate BEFORE
 * the scene draws.
 * AUDIT-PHASE-4: duration 80 -> 60ms, amplitude via AMP.microShakePx 9 -> 18.
 * Faster + harder = impact; slower + smaller = camera drift.
 * 100-JUDGE DOSSIER (P3 — hero register): optional `amp` override — the
 * hero slams pass HERO.shakePx (2.3× ambient). Default stays ambient.
 */
export function microShake(t: number, t0: number, amp?: number): { dx: number; dy: number } {
  const age = t - t0;
  // U8 (Frame Quality Review — COMPLETE THE DECAY): the life gate cut the
  // 80ms decay sine at 60ms — every shake terminated mid-decay at ~70%
  // amplitude, a visible pop on the last frame of every slam. The life
  // window now matches the decay (80ms), so the shake settles to zero.
  if (age < 0 || age > 80) return { dx: 0, dy: 0 };
  const decay = Math.sin((age / 80) * Math.PI);
  const f = Math.floor(t / 33.33);
  const a = amp ?? AMP.microShakePx;
  return {
    dx: (hash01(f * 13.7 + 0.5) - 0.5) * a * 2 * decay,
    dy: (hash01(f * 29.3 + 5.5) - 0.5) * a * 2 * decay,
  };
}

/** Impact ring — an expanding gold ring from the numeral, ~520ms, decaying
 *  stroke. The second member of the impact grammar (shake + ring + one
 *  double-radius glow frame at the strike).
 *  AUDIT-PHASE-4: 520ms -> 380ms, stroke 14px -> 22px. A faster, thicker
 *  ring reads as a slam; a slower, thinner ring reads as a ripple.
 *  100-JUDGE DOSSIER (P3 — hero register): optional `scale` multiplier —
 *  hero slams pass HERO.ringScale (radius ×1.7, stroke ×1.4, echo ring). */
export function impactRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  t0: number,
  r = 150,
  scale = 1,
  col: string = PALETTE.gold
): void {
  const age = t - t0;
  if (age < 0 || age > 380) return;
  const p = age / 380;
  // re-review calibration: the first pass fired at 0.55 peak alpha and
  // read "near-invisible against the pale plate" — the ring opens to 0.85
  // with a thicker decaying stroke so the slam COMMUNICATES.
  ctx.save();
  ctx.globalAlpha = (1 - p) * 0.85;
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(2.5, 22 * (1 - p)) * (scale > 1 ? 1.4 : 1);
  ctx.beginPath();
  ctx.arc(cx, cy, r * scale * (0.22 + 0.78 * easeOutCubic(p)), 0, Math.PI * 2);
  ctx.stroke();
  // the hero echo — a second ring one beat behind, half weight: the slam
  // propagates instead of popping once (dossier P3: the hero moment must
  // move 2-3× the ambient, and one ring is the ambient's own grammar)
  if (scale > 1 && age > 130) {
    const p2 = (age - 130) / 380;
    ctx.globalAlpha = (1 - p2) * 0.45;
    ctx.lineWidth = Math.max(2, 14 * (1 - p2));
    ctx.beginPath();
    ctx.arc(cx, cy, r * scale * (0.22 + 0.78 * easeOutCubic(p2)) * 1.25, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** AUDIT-2 / §10.4 (report Phase 3, D2): ATMOSPHERIC PERSPECTIVE — the
 *  cheapest depth upgrade available and the one the panel asked for in
 *  three separate passes ("no horizon fade, no gradient falloff"). Two
 *  soft overlay fills order the planes: a 4% background-tone wash over the
 *  rearmost band and an 8% band mid-scene. Draw AFTER far content, BEFORE
 *  the subject — whatever the band covers reads as further away. */
export function hazeBands(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  opts: { rearY?: number; midY?: number; tone?: string } = {}
): void {
  const { rearY = H * 0.3, midY = H * 0.52, tone = PALETTE.bgSoft } = opts;
  ctx.save();
  // rear band — 4%: the far elements sink into the air
  // AUDIT-PHASE-3: rear haze 0.05 -> 0.12 — the rear band becomes visible
  // atmospheric recession; far racks now read as further away, not at the
  // same plane as the near content.
  let g = ctx.createLinearGradient(0, rearY - H * 0.17, 0, rearY + H * 0.05);
  g.addColorStop(0, rgba(tone, 0));
  g.addColorStop(0.72, rgba(tone, 0.12));
  g.addColorStop(1, rgba(tone, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, rearY - H * 0.17, W, H * 0.22);
  // mid band — 8%: the depth seam between mid-ground and fore
  // AUDIT-PHASE-3: mid haze 0.09 -> 0.20 — the depth seam between the
  // rack field and the stat cards becomes a real atmospheric break.
  g = ctx.createLinearGradient(0, midY - H * 0.075, 0, midY + H * 0.075);
  g.addColorStop(0, rgba(tone, 0));
  g.addColorStop(0.5, rgba(tone, 0.20));
  g.addColorStop(1, rgba(tone, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, midY - H * 0.075, W, H * 0.15);
  ctx.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
// GILDED LEDGER brand primitives — the ingot, the 3-D ingot, the sweep.
// The old film's mark was a letter; this film's mark is STRUCK GOLD —
// a single ingot with one lit facet. Every watermark, sparkle burst,
// chapter accent and transition in the film renders it.
// ═══════════════════════════════════════════════════════════════════════════

/** The signature INGOT — a struck-gold trapezoid with one lit facet.
 *  (x, y) is the CENTER; s is the half-width; grow animates the strike
 *  (scaleY settle). `color` accepts a css color or a CanvasGradient. */
export function drawK(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  lineWidth: number,
  color: string | CanvasGradient = PALETTE.gold,
  grow = 1
): void {
  const gs = clamp01(grow);
  // the strike: the ingot drops in and settles (a tiny overshoot, like
  // a bar landing on a scale)
  const over = gs < 1 ? 1 + 0.06 * Math.sin(gs * Math.PI) : 1;
  const hw = s * (0.55 + 0.45 * gs);        // half-width grows in
  const hh = s * 0.42 * gs * over;          // half-height
  const topW = hw * 0.62;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - topW, y - hh);
  ctx.lineTo(x + topW, y - hh);
  ctx.lineTo(x + hw, y + hh);
  ctx.lineTo(x - hw, y + hh);
  ctx.closePath();
  if (typeof color === 'string') {
    const g = ctx.createLinearGradient(0, y - hh, 0, y + hh);
    g.addColorStop(0, hexLerp(color, '#FFF3C9', 0.42));
    g.addColorStop(0.52, color);
    g.addColorStop(1, hexLerp(color, '#241A05', 0.34));
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = color;
  }
  ctx.fill();
  // C9 MARKET-STANDARD FIX (review report C9 [P2] — THE BLOB): broadcast
  // reduced-mark rule. Below a 26px half-width the lit facet and the
  // outline hairline collapse into a smear (the header watermark draws
  // the mark at s=15); the mark REDUCES to the solid struck trapezoid
  // with ONE highlight line at its top edge — the bug glyph — instead of
  // the full faceted mark.
  if (gs > 0.5 && s >= 26) {
    ctx.beginPath();
    ctx.moveTo(x - topW, y - hh);
    ctx.lineTo(x + topW, y - hh);
    ctx.lineTo(x + hw * 0.86, y - hh * 0.18);
    ctx.lineTo(x - hw * 0.86, y - hh * 0.18);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,244,196,0.5)';
    ctx.fill();
  }
  if (s < 26) {
    // the reduced mark: one crisp highlight line along the top edge
    ctx.strokeStyle = 'rgba(255,244,196,0.75)';
    ctx.lineWidth = Math.max(1.4, s * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - topW + 1.5, y - hh + 1);
    ctx.lineTo(x + topW - 1.5, y - hh + 1);
    ctx.stroke();
  } else {
    // crisp edge (full-size mark only — the hairline is the smear source)
    ctx.strokeStyle = typeof color === 'string' ? hexLerp(color, '#241A05', 0.45) : color;
    ctx.lineWidth = Math.max(1.2, lineWidth * 0.22);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

/** The 3-D INGOT — beveled extrusion, one specular sweep. The chapter
 *  card's hero mass and the end screen's centerpiece. `turn` (0..1)
 *  sweeps the specular band across the face once (the K-turn's heir). */
export function drawK3D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  grow: number,
  t: number,
  _face = true,
  turn = 0
): void {
  const gs = clamp01(grow);
  if (gs <= 0.01) return;
  const settle = gs < 1 ? 1 + 0.05 * Math.sin(gs * Math.PI) : 1;
  const hw = s * 0.62 * settle;             // half-width on the face
  const hh = s * 0.4 * settle;              // half-height
  const topW = hw * 0.6;
  // ONE fixed depth vector — down-left, 30° off horizontal (the old
  // letter's axis; the film's light stays upper-right)
  const depth = s * 0.34;
  const dx = -depth * 0.866, dy = depth * 0.5;
  // the four face corners (top edge narrower — the ingot taper)
  const P = [
    [x - topW, y - hh], [x + topW, y - hh],
    [x + hw, y + hh], [x - hw, y + hh],
  ];
  ctx.save();
  ctx.lineJoin = 'round';
  // extrude side walls: each face edge sweeps back along (dx, dy)
  const wall = (i: number, stops: Array<[number, string]>) => {
    const j = (i + 1) % 4;
    const g = ctx.createLinearGradient(P[i][0], P[i][1], P[i][0] + dx, P[i][1] + dy);
    for (const [o, c] of stops) g.addColorStop(o, c);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(P[i][0], P[i][1]);
    ctx.lineTo(P[j][0], P[j][1]);
    ctx.lineTo(P[j][0] + dx, P[j][1] + dy);
    ctx.lineTo(P[i][0] + dx, P[i][1] + dy);
    ctx.closePath();
    ctx.fill();
  };
  // bottom + left walls shadow; right wall lit (light upper-right)
  wall(2, [[0, '#6E5410'], [1, '#3F3008']]);
  wall(3, [[0, '#8A6B15'], [1, '#59430B']]);
  wall(1, [[0, '#C79E2E'], [1, '#A8821C']]);
  // the back face (visible sliver past the depth vector)
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const px = P[i][0] + dx, py = P[i][1] + dy;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#4A3A0C';
  ctx.fill();
  // the FACE — vertical gold gradient
  const fg = ctx.createLinearGradient(0, y - hh, 0, y + hh);
  fg.addColorStop(0, '#F4D98B');
  fg.addColorStop(0.5, PALETTE.gold);
  fg.addColorStop(1, '#A17F16');
  ctx.fillStyle = fg;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    if (i === 0) ctx.moveTo(P[i][0], P[i][1]); else ctx.lineTo(P[i][0], P[i][1]);
  }
  ctx.closePath();
  ctx.fill();
  // the LIT FACET band
  ctx.beginPath();
  ctx.moveTo(P[0][0], P[0][1]);
  ctx.lineTo(P[1][0], P[1][1]);
  ctx.lineTo(P[1][0] * 0.72 + P[2][0] * 0.28, y - hh * 0.1);
  ctx.lineTo(P[0][0] * 0.72 + P[3][0] * 0.28, y - hh * 0.1);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,246,203,0.55)';
  ctx.fill();
  // crisp face edge
  ctx.strokeStyle = 'rgba(64,48,8,0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    if (i === 0) ctx.moveTo(P[i][0], P[i][1]); else ctx.lineTo(P[i][0], P[i][1]);
  }
  ctx.closePath();
  ctx.stroke();
  // the SPECULAR SWEEP — a diagonal bright band crossing the face once
  if (turn > 0.01 && turn < 0.99) {
    const cx = P[0][0] + (P[1][0] - P[0][0]) * turn * 1.6 - hw * 0.4;
    const band = ctx.createLinearGradient(cx - hw * 0.5, y - hh, cx + hw * 0.5, y + hh);
    const a = Math.sin(turn * Math.PI) * 0.5;
    band.addColorStop(0, 'rgba(255,250,220,0)');
    band.addColorStop(0.5, `rgba(255,250,220,${a})`);
    band.addColorStop(1, 'rgba(255,250,220,0)');
    ctx.fillStyle = band;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      if (i === 0) ctx.moveTo(P[i][0], P[i][1]); else ctx.lineTo(P[i][0], P[i][1]);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** THE GOLD LEDGER SWEEP — the transition between chapters. A gold
 *  hairline sweeps the frame left→right with a champagne trail and a
 *  scatter of ingot sparks at the leading edge — a ledger page turning,
 *  not a letter wiping. */
export function kWipe(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tMs: number,
  dur = 420
): void {
  if (tMs < 0 || tMs > dur) return;
  const p = tMs / dur;
  const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  const fade = Math.sin(p * Math.PI);
  const tilt = Math.atan2(H * 0.10, W);      // a slightly diagonal edge
  const cx = -W * 0.18 + e * W * 1.36;
  ctx.save();
  ctx.translate(0, H * 0.5);
  ctx.rotate(-tilt * 0.35);
  ctx.translate(0, -H * 0.5);
  // the champagne TRAIL behind the edge
  const trailW = W * 0.34;
  const tr = ctx.createLinearGradient(cx - trailW, 0, cx, 0);
  tr.addColorStop(0, 'rgba(223,185,78,0)');
  tr.addColorStop(1, `rgba(223,185,78,${0.16 * fade})`);
  ctx.fillStyle = tr;
  ctx.fillRect(cx - trailW, -H * 0.2, trailW, H * 1.4);
  // the gold HAIRLINE — two strokes: a bright core and a warm halo
  ctx.globalAlpha = fade;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, -H * 0.1);
  ctx.lineTo(cx, H * 1.1);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,243,201,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, -H * 0.1);
  ctx.lineTo(cx, H * 1.1);
  ctx.stroke();
  // the ingot sparks at the leading edge (a handful, deterministic)
  for (let i = 0; i < 9; i++) {
    const fy = ((hash01(i * 17.3) - 0.5) * 1.25 + 0.5) * H;
    const fx = cx - 10 - hash01(i * 7.7) * 90;
    const ss = 4 + hash01(i * 3.1) * 7;
    ctx.globalAlpha = fade * (0.25 + hash01(i * 5.9) * 0.4);
    drawK(ctx, fx, fy, ss, 2, PALETTE.gold, 1);
  }
  ctx.restore();
}
