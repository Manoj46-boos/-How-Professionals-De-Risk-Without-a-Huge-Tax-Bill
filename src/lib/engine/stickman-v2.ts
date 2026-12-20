/**
 * Stickman v2 — the "premium ink" rendering upgrade (PATCH 3).
 *
 * v1 limbs were constant-width strokes: clean, but flat — like vector clip
 * art rather than drawn animation. v2 gives every limb a tapered polygon
 * (thick at the joint, thin at the extremity) with round caps, small hand
 * discs, rounded shoes, a two-layer radial ground shadow with a short gold
 * "stage" line, eye glints, and subtle cheek warmth.
 *
 * Skeletal math is 100% unchanged — poses still come from Stickman.poseAt,
 * so every existing scene, walk cycle and gesture blend keeps working.
 * Zero new dependencies. drawStickmanV2 is a drop-in for drawStickman at
 * any call site.
 *
 * AUDIT-2 (the 100-judge panel report) applied on top:
 *  §10.1/0.1 far limbs draw in occlusion INK (a value step), never alpha;
 *  §10.1/0.2 the blink runs a raised-cosine curve, not a step;
 *  §10.1/0.6 the mouth has four shapes keyed to the talk envelope;
 *  §10.2/1.1 LINE BOIL — endpoints jitter on a 3-phase 10Hz clock;
 *  §10.2/1.2 the expression rig: eyelids, brow shapes, pupil dilation;
 *  §10.2/1.3 mitten hand glyph below rig scale 1.0;
 *  §10.2/1.4 a collar break separates head from scarf;
 *  §10.3 foreground parallax factor 0.25 → 0.40 (D1);
 *  §8/C4 stroke weights + face features sized to survive the 320px feed.
 */

import { PALETTE, rgba, roundRect, hexLerp } from './theme';
import { clamp, clamp01, hash01, easeOutCubic, smooth1 } from './easing';
import { registerRect, auditArmLength } from './collision';
import * as keepout from './keepout';
import { registerFigureRect } from './keepout';
import { drawHandV3 } from './hands-v3';
import { REG_CHANNELS, type Reg } from './expressions-v3';
import { camState, drawIngot } from './effects';
import { AMP, INK } from './perception';
// PHASE 3 COMPOSITION (Visual Audit — Composition & value): subject
// figures self-measure their drawn bbox and register the frame-area
// occupancy they own; the harness asserts the family floors.
import { frameContext, registerFigureArea } from './composition';
// PHASE 1 PROP LEDGER: the renderer reports every prop that actually fires
// so the harness gate can catch call sites that bypass resolveProp().
import { notePropDraw } from './scene-props';

const D2R = Math.PI / 180;

/**
 * PHASE 3 (Composition & value) — the figure's drawn-bbox tracker. One
 * figure at a time: drawStickmanV2 resets it at entry, the joint/anchor
 * sites touch it as they compute positions, and the subject registers
 * its frame-area occupancy at exit. Local (rig) units — the registrant
 * scales by the staging rig to screen px.
 */
const FIG_BB = { on: false, minX: 0, maxX: 0, minY: 0, maxY: 0 };
function bbReset(): void {
  FIG_BB.on = true;
  FIG_BB.minX = 1e9; FIG_BB.maxX = -1e9;
  FIG_BB.minY = 1e9; FIG_BB.maxY = -1e9;
}
function bbTouch(x: number, y: number, pad = 0): void {
  if (!FIG_BB.on) return;
  if (x - pad < FIG_BB.minX) FIG_BB.minX = x - pad;
  if (x + pad > FIG_BB.maxX) FIG_BB.maxX = x + pad;
  if (y - pad < FIG_BB.minY) FIG_BB.minY = y - pad;
  if (y + pad > FIG_BB.maxY) FIG_BB.maxY = y + pad;
}

/**
 * 100-JUDGE PANEL / Phase 1 item 1 — THE CHOSEN-ONE COLOR (report §6
 * Phase 1, "One owned color"): the host's body-mass color, ONE constant
 * for the whole film. goldDeep (#8F6E12) over the toned rooms is a
 * silhouette the thumbnail and the 320px feed both read — the single
 * biggest character-score item on the panel's list. Becker head,
 * hands, shoe wedges and limb strokes stay ink (the joints); the
 * prof/walker background variants keep ink (different PEOPLE, not the
 * brand). Referenced by the torso mass and the rolled-sleeve cuffs.
 */
const BODY_MASS = '#143829';

/**
 * P1 (100-judge audit §13 — SIGNATURE IDENTITY): the two-tone outfit. The
 * cast was "generic person with glasses and a mustard tee" — anonymous at
 * feed scale. The premium read: a dark bronze tee under a GOLD VEST panel
 * (~38% of torso height, 2px ink outline) — the two-tone silhouette a viewer
 * can name in three seconds, riding the existing one-light ink language.
 * trouser stays the ink register (#2A3432 family) the limbs already draw.
 */
// C3 MARKET-STANDARD FIX (review report C3 [P2] — THE GOLD WORKS
// OVERTIME): the host frame carried gold as FIVE roles at once — scarf,
// vest, kicker chip, headline second line, numerals, bar fills, progress
// dots, the exhibit card — and "when everything is gold, nothing is". The
// value-structure rule (one bright mass per frame) is restored: the vest
// drops from vest-gold to the deep ink-teal of the tee family (a two-tone
// garment read, the figure keeps ONE gold cue — the scarf, its brand
// badge); the type block's gold serif line becomes the frame's single
// bright mass (scenes-host). Coral/teal carry the data roles.
// U8 (review report U8 [P1] — THE VEST IS ONE GOLD TONE): the host's vest
// panel and the brand scarf share exactly one gold — OUTFIT.vest — with the
// deep-bronze rolled-sleeve cuff (#A8851B) as the only second tone. The
// trouser joins the ink family: one step lighter than the near-limb ink
// (#232E27), never sage-khaki — legs and shoes draw as one system.
const OUTFIT = { tee: '#0E2F24', vest: '#B08A1E', trouser: '#35423B' } as const;
// F-19 (QC report — THE SCARF READS AS A STAIN ON THE KILL CARD): on the
// film's one dark register the brand scarf's gold sank two registers into
// the emerald slab. panelDark rigs lift the scarf toward the ivory limb
// register (the same lift the limbs use) — one light edge per figure, the
// scarf still reads as the scarf.
const scarfColFor = (panelDark?: boolean): string =>
  panelDark ? hexLerp(OUTFIT.vest, '#E8DFC8', 0.5) : OUTFIT.vest;
// P0-4 (upgrade report — ONE GOLD RULE): the vest panel demotes one step
// (#C9A227 -> #B08A1E) so the scarf knot + tail are the frame's ONLY
// bright gold on the body — the silhouette reads "the gold scarf" first,
// which is the brand cue the hero renders were losing.
/** AUDIT-ROUND-3 iter-2 (ONE INK, ALL FOUR LIMBS): the gold near-arm
 *  sleeve (ARM_MASS) read to the re-review panel as "the near limb
 *  darker/warmer in tone than the far — the mismatched limb shading
 *  persists in a subtler form". The torso owns the gold; ALL limbs draw
 *  in the one ink. Depth is overlap + width + the knuckle joints. */

const lerp2 = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * CONTACT VERBS (P2 grammar, dossier follow-up) — closed-form 2-bone IK.
 *
 * The P2 rule: every scene declares what the hand DOES to the object —
 * bracket the pie wedge, palm the rack face, tap the 493 wall. Poses are
 * angle-based, so "the hand lands ON the object" needs the two arm angles
 * SOLVED from a scene-space target. This solver is a pure function of
 * (shoulder, target, lengths) — no state, no integration, scrub-safe like
 * everything else in the engine.
 *
 * Angle convention matches limb2(): degrees from the DOWN axis, positive
 * toward screen-right (x = sin(a)·len, y = cos(a)·len). `bend` picks the
 * elbow side (+1 = elbow offset toward positive base rotation). When the
 * target is out of reach the arm straightens toward it (clamped inside
 * [12, lenU+lenL−2] so the elbow never inverts) — the hand always points
 * AT the object, and scenes place the host inside reach so it lands on it.
 */
function armIk(
  sx: number, sy: number, tx: number, ty: number,
  lenU: number, lenL: number, bend: number
): { aU: number; aL: number } {
  const dx = tx - sx;
  const dy = ty - sy;
  // REVIEW-FIX R7 (rubber-hose read): a target beyond 88% of full reach
  // used to clamp to lenU+lenL-2, which locks the arm dead straight — the
  // elbow gate (sin 45°) then hides the bead and the limb reads as a
  // rubber line. Cap the SOLVED distance at 88% instead: the hand still
  // points along the target direction but the elbow keeps a visible bend.
  const full = lenU + lenL;
  const raw = Math.hypot(dx, dy);
  const d = Math.max(12, Math.min(full - 2, Math.min(raw, full * 0.88)));
  const base = Math.atan2(dx, dy);
  const cosA = Math.max(-1, Math.min(1, (lenU * lenU + d * d - lenL * lenL) / (2 * lenU * d)));
  const A = Math.acos(cosA);
  const aU = base + bend * A;
  const ex = sx + Math.sin(aU) * lenU;
  const ey = sy + Math.cos(aU) * lenU;
  const aL = Math.atan2(tx - ex, ty - ey);
  return { aU: (aU * 180) / Math.PI, aL: (aL * 180) / Math.PI };
}

/**
 * v3 (panel P0-4) — deterministic talk envelope: max mouth openness across
 * words near local time t. `wordTimes` are ms-local to the beat — the same
 * array SceneCtx already carries for caption sync and head nods, so routing
 * it to the mouth costs nothing. Rise fast / fall slow reads as
 * articulation; between sentences the mouth returns to the smile/neutral
 * line. Pure function of t — scrub-determinism preserved.
 */
export function talkAt(t: number, wordTimes: number[]): number {
  let open = 0;
  for (const wt of wordTimes) {
    const a = t - wt;
    if (a >= -20 && a <= 260) {
      const p = a < 0 ? 0 : a / 260;
      // 100-JUDGE REPORT (fix R10 — THE HELD GAPE): the old envelope peaked
      // at p≈0.87 — 226ms INTO each word — so the mouth was widest just as
      // each word ended and never fully closed between words: the presenter
      // gasped through narration. The envelope now peaks at ~96ms (the
      // articulation lands with the syllable onset) and returns to zero for
      // the last ~70ms of every word slot — real inter-word closure.
      const env = Math.sin(Math.PI * Math.min(1, p * 1.35));
      open = Math.max(open, env);
    }
    if (wt > t + 300) break;
  }
  return open;
}

/**
 * 100-JUDGE AUDIT (Part 8.2 — PRESTON BLAIR 9-SHAPE MOUTH). The shipped
 * 4-shape system (closed / small-open / wide-open / round-O) cannot carry
 * speech — premium lip sync needs at minimum the 9 Preston-Blair visemes:
 *   A (closed, MBP), B (slightly open, KST), C (open, EH), D (wide, FV),
 *   E (rounded, OW), F (pursed, UW), G (teeth-on-lip, TH), H (open wide, AH),
 *   X (rest). The engine already receives word-level timing (wordTimes) for
 * caption sync. This viseme estimator maps the active word's first letter
 * (cheap, no library) to a viseme shape. Pure function of (t, wordTimes,
 * words) — scrub-determinism preserved.
 */
export type Viseme = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'X';

const VISIEME_BY_FIRST_LETTER: Record<string, Viseme> = {
  b: 'A', m: 'A', p: 'A',                    // bilabial (closed)
  k: 'B', s: 'B', t: 'B', g: 'B', z: 'B', c: 'B',  // velar/alveolar (slightly open)
  e: 'C', a: 'C',                            // front vowel (open)
  f: 'D', v: 'D',                            // labiodental (wide)
  o: 'E',                                    // rounded back (OW)
  u: 'F', w: 'F',                            // rounded high (UW)
  i: 'H', y: 'H',                            // open back (AH)
};

export function visemeAt(t: number, wordTimes: number[], words: string[]): Viseme {
  let activeIdx = -1;
  for (let i = 0; i < wordTimes.length; i++) {
    if (wordTimes[i] <= t && t < wordTimes[i] + 280) activeIdx = i;
    if (wordTimes[i] > t + 50) break;
  }
  if (activeIdx < 0 || activeIdx >= words.length) return 'X';
  const w = words[activeIdx].toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 'X';
  if (w.startsWith('th')) return 'G';
  if (w.startsWith('sh') || w.startsWith('ch')) return 'B';
  if (w.startsWith('oo')) return 'F';
  const v = VISIEME_BY_FIRST_LETTER[w[0]];
  return v ?? 'X';
}

/**
 * v3 mouth (panel P0-4) — when `talk` is high the mouth becomes an open,
 * articulate jaw (dark rounded interior + ivory teeth/tongue hint so it
 * stays light); otherwise the v2 smile/neutral line. The v1/v2 static
 * curve mouth ran for ~18 of ~21 minutes of speech — the single biggest
 * character-liveliness loss in the panel review.
 */
function drawMouthV2(
  ctx: CanvasRenderingContext2D,
  eyeDX: number,
  smile: number,
  talk: number,
  /** BLUEPRINT Phase 2: jaw multiplier for the reaction beats — the
   *  shock pose drives a 2x jaw opening (a gasp reads at distance; a
   *  polite 4px ellipse does not). 1 = normal speech. */
  jawX = 1,
  /** P1-1 (audit Table 3): mouth ink — '#FFFFFF' on the becker solid
   *  head, PALETTE.ink everywhere else. */
  col: string = PALETTE.ink,
  /** AUDIT-ROUND-2 (fix 9 — FACE FLOOR AT SCALE): true when the figure
   *  draws above rig scale 1.5 — the mouth's minimum width lifts to
   *  12px so the speaking mouth survives the 320px gate next to the
   *  enlarged eyes (a 7px-wide ellipse reads as a pinhole at feed
   *  scale). */
  bigFace = false,
  /** 100-JUDGE AUDIT (Part 8.2): the Preston Blair viseme shape. When
   *  provided, the mouth uses the 9-shape system instead of the 4-shape
   *  envelope. 'X' = rest (no viseme — falls back to envelope). */
  viseme: Viseme = 'X',
  /** U29 (review report U29 — THE FEED FACE REGISTER): the mouth's own
   *  screen-space floor at feed rigs — 9px of mouth ink (9/scale in local
   *  units), the feature that vanishes first getting its own floor the
   *  way the hand glyph tiers. 0 = off (hero rigs). */
  feedFloor = 0,
  /** A6 RE-SPEC (Frame Quality Review §A6 — ONE FEATURE PER REGISTER):
   *  the mouth's width cap in local units (0 = uncapped). The call site
   *  passes the glasses span (lensR x 1.9) so the mouth can never
   *  out-mass the lenses — the "third circle" read at hero/thumbnail
   *  rigs dies: the glasses own identity, the brows own emotion, the
   *  mouth owns speech and stays the smallest of the three. */
  maxW = 0,
  /** U1 (Part 3 upgrade — FACE REBUILD): the mouth's own baseline in
   *  head-local units. The old hard-coded 15 parked the mouth mid-face —
   *  the lower half of the egg shipped blank ivory on every close-up.
   *  The call site now passes the chin-distance anchor
   *  (eyeY + 0.55 * egg height), the classical caricature slot. */
  anchorY = 15,
  /** U5/C1 (feed-size identity boost): multiplier on the mouth's WIDTH
   *  floors below rig 2.2 (the mark that vanishes first). 1 = untouched. */
  wBoost = 1
): void {
  // 100-JUDGE REPORT (fix R1 — THE PERMANENT-ALARM GASP): the reaction
  // multiplier ran to 2.0 — at the shock close-up's faceScale the mouth
  // height hit ~79 screen px, the largest single feature on the face.
  // The gasp keeps a committed 1.5x ceiling: still a gasp at distance,
  // no longer a yelling void.
  jawX = Math.min(jawX, 1.5);
  // AUDIT-ROUND-2 (fix 9): the width floor — 12px minimum in the
  // face-floor regime, scaled smoothly below it.
  // PHASE-1 FACE FILL (audit §7 — FILLED VISEME INTERIOR): the mouth is a
  // filled cavity, and the cavity now READS as one: the width floors lift
  // (12 → 15 hero / 7 → 9 compact), every open shape runs ~25% taller, and
  // the interior gains a darker cavity wedge + warm tongue hint so the open
  // mouth reads as depth (a cavity), not as a flat ink blob.
  // B4 RE-SPEC (Visual Quality Audit §3.1 — THUMBNAIL-FACE PARITY): the
  // mouth is the face's third mass — the floors lift one step (15 → 17
  // hero / 9 → 10 compact) so the film's talking face carries the
  // thumbnail's mouth presence at every rig.
  // G1: the mouth is the face's third mass — the width floors lift one
  // more step (17/10 -> 21/12 local) so the report's "wider mouth" clears
  // the twin (~5px of mouth at host rig, was ~4 and vanished with the
  // cavity fill).
  // U5/C1: the width floors ride the feed-size boost below rig 2.2.
  const wFloor = Math.max(bigFace ? 21 : 12, feedFloor) * wBoost;
  // A6 RE-SPEC: the glasses-span cap binds above the floor — at hero and
  // thumbnail rigs the mouth narrows into its register under the lenses.
  const wCap = maxW > 0 ? Math.max(maxW, bigFace ? 17 : 10) : Infinity;
  const wCapF = Math.min(wFloor, wCap);
  // A1 MARKET-STANDARD FIX (review report A1 [P0] — THE SCREAMING CLOWN):
  // the open mouth out-massed the eyes and read as a mid-shout face on a
  // calm narration beat. Three register changes, per the panel report:
  //   • the cavity wedge alpha halves (0.5 → 0.25) — depth without a void;
  //   • the tongue ellipse is DELETED (the red blob was the clown read);
  //   • the open-mouth HEIGHT caps at H_CAP local units (≈ 60% of the
  //     eye-to-mouth span) at speech rigs — the wide-open gasp survives
  //     ONLY inside the reaction envelope, where jaw2x gates it.
  const H_CAP = 4.6; // U-AUDIT C-03: the speech mouth caps BELOW the eye-line — the gasp register (jawX > 1.05) keeps its own taller cap, so normal speech stops reading as a gasp
  const mouthCavity = (cx: number, cy: number, rw: number, rh: number): void => {
    ctx.fillStyle = 'rgba(28,22,16,0.25)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + rh * 0.18, rw * 0.62, rh * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // (the tongue hint retired with A1 — the warm blob read as a clown
    // mouth at every rig the panel studied)
  };
  const mx = eyeDX * 0.6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = col;

  // 100-JUDGE AUDIT (Part 8.2) retired — PHASE-1 VISUAL AUDIT (Fix 4 —
  // MOUTH SHAPES REDUCED TO 4 THAT READ AT FEED): the 9-shape Preston
  // Blair viseme system produced distinctions (FV vs TH vs KST slots)
  // that collapse into the same 2-3px slot at the 320px gate — nine
  // shapes of mush. The mouth now runs FOUR open registers only — the
  // closed line, the small-open slot, the wide-open jaw, the round-O —
  // mapped by viseme class, then the proven 4-shape talk envelope below.
  if (viseme !== 'X' && talk > 0.15) {
    const w = Math.min(Math.max(wCapF, 6 + talk * 4), wCap);
    const h = (2.5 + talk * 6.5) * jawX;
    switch (viseme) {
      case 'A': // closed (MBP) — flat line, slightly compressed
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(mx - w * 0.7, anchorY);
        ctx.lineTo(mx + w * 0.7, anchorY);
        ctx.stroke();
        return;
      case 'C': // wide-open register (EH)
      case 'H': // wide-open register (AH) — full jaw drop
        {
          const rw = w * (viseme === 'H' ? 0.9 : 1.0);
          // A1: the height cap — speech rigs stay under the eye-mass line;
          // the full-height gasp survives only inside the reaction
          // envelope (jawX > 1.05 gates it, per the report).
          const rh = Math.min(h * (viseme === 'H' ? 1.375 : 0.875) * jawX, H_CAP * (jawX > 1.05 ? 1.4 : 1));
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.ellipse(mx, anchorY, rw, rh, 0, 0, Math.PI * 2);
          ctx.fill();
          mouthCavity(mx, anchorY, rw, rh);
          if (jawX > 1.05) {
            ctx.fillStyle = '#FDFCF8';
            ctx.beginPath();
            ctx.ellipse(mx, anchorY - rh * 0.32, rw * 0.55, rh * 0.22, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          return;
        }
      case 'E': // round-O register (OW)
      case 'F': // round-O register (UW) — small tight circle
        {
          const rw = w * (viseme === 'E' ? 0.6 : 0.45);
          // R15 (visual audit Part 3): the O register's height cap rises
          // 1.35x-1.5x over the speech cap — a real O, not a wide slit.
          const rh = Math.min(h * (viseme === 'E' ? 1.06 : 0.5) * jawX, H_CAP * (jawX > 1.05 ? 1.5 : 1.35));
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.ellipse(mx, anchorY, rw, rh, 0, 0, Math.PI * 2);
          ctx.fill();
          if (viseme === 'E') {
            mouthCavity(mx, anchorY, rw, rh);
            if (jawX > 1.05) {
              ctx.fillStyle = '#FDFCF8';
              ctx.beginPath();
              ctx.ellipse(mx, anchorY - rh * 0.35, rw * 0.55, rh * 0.2, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          return;
        }
      // B / D / G — the small-open slot register (one shape; G keeps its
      // single teeth bar — the only viseme-specific detail that survives
      // the transcode)
      // B4 RE-SPEC (Visual Quality Audit §3.1 — THE CURL-MOUTH): the G
      // teeth bar rendered as a white worm across the dark slot below hero
      // scales — the "bug on the face" read. The bar is a hero-scale detail
      // only: below bigFace the slot runs clean.
      default:
        {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.ellipse(mx, anchorY, w * 0.75, h * 0.4 * jawX, 0, 0, Math.PI * 2);
          ctx.fill();
          if (viseme === 'G' && bigFace) {
            ctx.fillStyle = '#FDFCF8';
            ctx.fillRect(mx - w * 0.55, anchorY - 1.2, w * 1.1, 2.5);
          }
          return;
        }
    }
  }

  // AUDIT-2 / 0.6 (report §10.1, C2): the FOUR-SHAPE mouth (original envelope).
  // two-state system (smile arc | one open ellipse) flapped; these
  // thresholds (0.18 / 0.55 / 0.85) carve the SAME talk envelope into
  // closed / small-open / wide-open / round-O shapes — articulation
  // from data the engine already receives.
  if (talk > 0.85) {
    // the round "O" — peak openness. A1: the O no longer runs taller than
    // wide (the scream geometry) — the height caps at H_CAP and the shape
    // reads as a speaking mouth, not a yelling void; teeth stay inside the
    // reaction envelope only.
    const w = Math.min(Math.max(wCapF + 2, 6.5 + (talk - 0.85) * 12), wCap + 2);
    const hO = Math.min(w * 1.3 * jawX, H_CAP);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(mx, anchorY, w, hO, 0, 0, Math.PI * 2);
    ctx.fill();
    mouthCavity(mx, anchorY, w, hO);
    if (jawX > 1.05) {
      ctx.fillStyle = '#FDFCF8';
      ctx.beginPath();
      ctx.ellipse(mx, anchorY - hO * 0.55 * jawX, w * 0.5, hO * 0.24 * jawX, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (talk > 0.55) {
    // wide-open articulate jaw (the v3 shape, retuned + FACE FILL heights)
    // A1: height caps at H_CAP at speech rigs.
    const w = Math.min(Math.max(wCapF, 7.5 + talk * 3), wCap);
    const h = Math.min((5 + (talk - 0.55) * 20) * jawX, H_CAP);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(mx, anchorY, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
    mouthCavity(mx, anchorY, w, h);
    if (jawX > 1.05) {
      ctx.fillStyle = '#FDFCF8';
      ctx.beginPath();
      ctx.ellipse(mx, anchorY - h * 0.45, w * 0.55, h * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (talk > 0.18) {
    // small-open — mid-energy speech: a modest rounded opening
    const w = Math.min(Math.max(wCapF - 1, 6 + talk * 4), wCap);
    const h = Math.min((3 + talk * 8) * jawX, H_CAP * 0.8);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(mx, anchorY, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
    mouthCavity(mx, anchorY, w, h);
    if (jawX > 1.05) {
      ctx.fillStyle = '#FDFCF8';
      ctx.beginPath();
      ctx.ellipse(mx, anchorY - h * 0.45, w * 0.55, h * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (smile > 0.05) {
    // FACE FILL — the rest smile is a FILLED crescent now, not a 5px
    // stroke: the mouth is the face's third mass (brows / eyes / mouth)
    // and a thin line was the first thing the feed dissolved.
    // A4 FIX: the rest smile widens ±9 -> ±12 so the mouth reads at
    // conversation scale, not as a hairline.
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-12 + mx, anchorY - 2);
    ctx.quadraticCurveTo(mx, anchorY - 1 + smile * 11, 12 + mx, anchorY - 2);
    ctx.quadraticCurveTo(mx, anchorY + 1.5 + smile * 3, -12 + mx, anchorY - 2);
    ctx.closePath();
    ctx.fill();
  } else {
    // the neutral mouth — a filled soft slot (same fill logic at rest)
    // A4 FIX: the slot widens 7 -> 11 and gains height — a hairline mouth
    // under big brows read as stunned silence; a real mouth reads as calm.
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(mx, anchorY - 0.8, 12, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ── AUDIT-2 / 1.1 (report §10.2): LINE BOIL ─────────────────────────────────
// The cheapest "premium ink" upgrade available to a deterministic canvas
// engine: a 3-phase boil clock at 10Hz (one phase every 100ms — animation
// "on threes" at 30fps), every limb endpoint jittered ±0.8px by a hash
// keyed on (joint, phase). Clean vectors read as puppets; boiling ink
// reads as drawn. Scrub-determinism survives because the jitter is a pure
// function of QUANTIZED time.
const BOIL_MS = 100;
let boilT = -1; // set per drawStickmanV2 call; -1 disables (direct taper() calls)
let boilJoint = 0; // per-draw joint counter so each joint boils independently
// P2-6 (100-judge audit, Table 4 — THE MOTION-SCALED BOIL): the audit's
// §5.2 law — "quiet poses boil on threes at the full 4.5px, but statement
// frames and fast gestures drop to on-twos at half amplitude... Type
// should never boil; only ink boils." At 30fps the 10Hz 3-phase boil can
// STROBE at the phone gate (the downsample leaves ~1.4px of wobble —
// flicker reads as compression artifacts). The register now scales:
//   boilFast (set per draw when the figure is mid-gesture-spring, smear
//   > 0.45): ON-TWOS at HALF amplitude — the trail carries the motion,
//   the jitter must not fight it;
//   boilQuiet (statement frames — the director's calm plates): on-twos
//   at half amplitude too (the typography already carries no boil; the
//   figure calm beside it reads composed, not frozen).
let boilFast = false;
// UPGRADE U-C4 (PERSONALITY BOIL): the shock register vibrates — the boil
// amplitude rides the same expression field the face and pose already use,
// so a reaction close-up literally trembles at 1.5x while statement frames
// stay composed. Screen cap scales with it (the cap exists to stop a
// SHIVER; 1.5x of the certified register stays under the shiver band).
let boilBoost = 1;
/** AUDIT-ROUND-3 (Fix 1 — THE SCALE-AWARE BOIL): the boil register is in
 *  LOCAL rig units, so at the host's rig 2.6 the old 4.5 displaced every
 *  joint endpoint ±11.7px of SCREEN wobble at 10Hz — a shiver the phone
 *  gate reads as compression noise and 1080p reads as a nervous puppet.
 *  boilReset now receives the rig scale and boilOff caps the amplitude
 *  to BOIL_CAP_PX of SCREEN wobble at ANY scale: ±4px at the host, less
 *  per-joint at smaller rigs — alive ink, never a shiver. */
let boilRigScale = 1;
const BOIL_CAP_PX = 4.0;
function boilReset(t: number, fast = false, rigScale = 1, boost = 1): void {
  boilT = t;
  boilJoint = 0;
  boilFast = fast;
  boilBoost = boost;
  boilRigScale = Math.max(0.5, rigScale);
  // 100-JUDGE AUDIT (Part 8.3): reset the line-texture joint counter too,
  // so each draw call cycles through the 6 variations deterministically.
  lineTexReset();
}
function boilOff(): { dx: number; dy: number } {
  if (boilT < 0) return { dx: 0, dy: 0 };
  // P1 (Verdict report — THE PER-RIG BOIL TABLE): the report offers two
  // branches — floor the wobble at 1.5px on the 320 twin, or drop the boil
  // below rig 1.5 entirely. The floor branch is geometrically impossible
  // under the ±4px screen cap (4px at 1080p downscales to 0.67px at the
  // feed — no legal amplitude reaches 1.5px there), so the table takes the
  // report's alternative: rigs under 1.5 draw CLEAN vectors (half a texture
  // reads worse than none), rigs at 1.5+ keep the capped alive-ink wobble.
  // C6 RE-SPEC (100-Judge Frame Audit — NO HAND-DRAWN IDENTITY): the hard
  // cutoff at rig 1.5 made most of the film's stagings CLEAN VECTOR PUPPETS
  // — the boil existed only at hero close-ups. The gate drops to 0.9: the
  // drawn-ink texture is now the figure's identity at every working rig,
  // with the same screen caps (4px mid, 6px hero) so the calm register
  // never turns into a shiver. Below 0.9 (feed-only markers) the vectors
  // stay clean — half a texture reads worse than none.
  // S-11 (review Part 3): the clean-vector gate drops 0.9 → 0.6 — the
  // film's side hosts (most of the runtime at 1.4-1.9) share the drawn-ink
  // identity instead of splitting into two ink languages. Below 0.6
  // (feed-only markers) the vectors stay clean — half a texture reads
  // worse than none.
  if (boilRigScale < 0.6) return { dx: 0, dy: 0 };
  // P2-6: quiet = on-threes (3 phases, full amplitude); fast = on-twos
  // (2 phases), half amplitude.
  const mod = boilFast ? 2 : 3;
  // P2 U11 (COMMIT THE INK TEXTURE): the boil register is HERO-VISIBLE —
  // at rig >= 2 (the close-ups the panel studies) the screen cap rises
  // 4 -> 6px: the wobble reads as hand-drawn ink, not a texture the eye
  // must squint at. Mid rigs (1.5-2) keep the certified 4px cap; below
  // 1.5 the vectors stay clean (the existing gate).
  const capPx = (boilRigScale >= 2 ? 1.6 : BOIL_CAP_PX) * boilBoost; // D10 (Frame Quality Review — HERO-STILL SHIMMER): the 3px hero wobble read as video noise on paused frames (two frame rates on one character); 1.6px keeps the alive-ink texture at the feed twin while the hero close-up holds its geometry
  const amp = (boilFast ? 0.5 : 1) * Math.min(AMP.boilPx * boilBoost, capPx / boilRigScale);
  const phase = Math.floor(boilT / BOIL_MS) % mod;
  const j = boilJoint++;
  // BLUEPRINT Phase 1 (AMP.boilPx): ±0.85 -> ±2.2 px — the drawn-ink
  // wobble must survive the 6x downscale to the 320px feed; at ±0.85 it
  // was 0.22px there, i.e. a clean vector, i.e. a puppet.
  // B14 RE-SPEC (Visual Quality Audit — UNIFORM NOISE, NOT HAND-DRAWN
  // LIFE): the uniform per-joint hash read as render noise — every
  // endpoint wobbled independently, so strokes shimmered instead of
  // wobbling. Hand-drawn ink wobbles as a CURVE: the offset now derives
  // from the STROKE (a limb's two endpoints share one stroke id, 60% of
  // the amplitude travels together) with a ±25% per-endpoint variation
  // (curvature change, not noise). Same clock, same caps — coherent ink.
  const stroke = j >> 1; // a limb's two endpoints share one stroke id
  const sx = (hash01(stroke * 13.71 + phase * 7.7) - 0.5) * amp * 1.2;
  const sy = (hash01(stroke * 29.7 + phase * 11.3 + 5) - 0.5) * amp * 1.2;
  const vx = (hash01(j * 17.31 + phase * 3.1) - 0.5) * amp * 0.5;
  const vy = (hash01(j * 29.7 + phase * 5.9 + 5) - 0.5) * amp * 0.5;
  return { dx: sx + vx, dy: sy + vy };
}

// 100-JUDGE AUDIT (Part 8.3 — HAND-DRAWN LINE TEXTURE). The boil alone is
// uniform — every joint jitters by the same amplitude distribution, so the
// eye reads "rendered" instead of "drawn". Real hand-drawn animation has
// line texture that VARIES: some strokes are heavier, some are lighter,
// some have a flick at the end. The fix: 6 pre-baked stroke-weight
// variations per limb segment, cycled deterministically by (joint, phase).
// Each variation multiplies the limb's w0/wJ/w1 taper widths by a slightly
// different factor (0.92, 0.96, 1.00, 1.04, 1.08, 0.98) so the line weight
// itself varies per frame — the audience reads "a hand drew each frame"
// without knowing why. Pure function of (joint, quantized time).
const LINE_TEX_VARIATIONS = [0.92, 0.96, 1.00, 1.04, 1.08, 0.98];
function lineTexScale(jointIdx: number): number {
  // B14: the width texture keys on the STROKE (jointIdx >> 1) so a whole
  // stroke draws heavier/lighter together — the hand-drawn read the
  // per-endpoint cycle could not produce.
  if (boilT < 0) return 1;
  const phase = Math.floor(boilT / BOIL_MS);
  const idx = ((jointIdx >> 1) * 7 + phase) % LINE_TEX_VARIATIONS.length;
  return LINE_TEX_VARIATIONS[(idx + LINE_TEX_VARIATIONS.length) % LINE_TEX_VARIATIONS.length];
}
let lineTexJoint = 0;
function lineTexReset(): void { lineTexJoint = 0; }
function lineTexNext(): number { return lineTexScale(lineTexJoint++); }

/** THE DRAWN LINE (AUDIT-ROUND-3, Fix 1). The external panel's close-up
 *  verdict on the shipped taper — "every limb is a filled vector polygon...
 *  geometry masquerading as draftsmanship... a shape-built Flash/After
 *  Effects puppet, not an animated drawing" — convicted the construction,
 *  not the tuning: a filled quad with cap arcs renders as clip-art no
 *  matter the widths. Every limb now renders as INK LAID BY A BRUSH: a
 *  curved stroked path (see drawnBone) sampled in short segments, each
 *  segment carrying its own stepped width (the pressure taper), round
 *  caps blending the steps into a smooth drawn line. Canvas stroke
 *  anti-aliasing + the per-frame lineTex width variation = the line
 *  weight varies the way a hand-drawn line's does. */
export function taper(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, ex: number, ey: number,
  w0: number, w1: number, col: string
): void {
  drawnBone(ctx, x, y, ex, ey, w0, w1, col, 0);
}

/** A curved, pressure-tapered bone — ONE continuous shape. PHASE-4
 *  (report §11 Phase 4 — the single stroked path): the bone was sampled as
 *  4 separately-stroked segments with round caps; at every alpha the cap
 *  discs double-painted at the three joints and read as a bead chain, and
 *  the taper stepped 4 times. The bone is now ONE ribbon: the same
 *  quadratic the old code computed (de Casteljau, `bow` unchanged) sampled
 *  at 14 points, offset along the normal by the pressure width —
 *  smooth taper as width along the path — and closed with round brush
 *  ends. One fill call (cheaper than four strokes), one paint everywhere
 *  (uniform alpha — the beads die at every alpha), round-cap AA quality
 *  identical to a stroke. */
function drawnBone(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, ex: number, ey: number,
  w0: number, w1: number, col: string,
  bow: number
): void {
  const SEG = 14;
  const mx = (x + ex) / 2, my = (y + ey) / 2;
  const dx = ex - x, dy = ey - y;
  const L = Math.hypot(dx, dy) || 1;
  const cx = mx + (-dy / L) * bow, cy = my + (dx / L) * bow;
  // sample the quadratic once: points, tangents, widths
  const qx: number[] = [], qy: number[] = [], tx: number[] = [], ty: number[] = [], ww: number[] = [];
  for (let i = 0; i <= SEG; i++) {
    const k = i / SEG;
    const ax = lerp2(x, cx, k), ay = lerp2(y, cy, k);
    const bx = lerp2(cx, ex, k), by = lerp2(cy, ey, k);
    const px = lerp2(ax, bx, k), py = lerp2(ay, by, k);
    // derivative of the quadratic — the tangent
    const dax = 2 * (cx - x), day = 2 * (cy - y);
    const dbx = 2 * (ex - cx), dby = 2 * (ey - cy);
    const vx = lerp2(dax, dbx, k), vy = lerp2(day, dby, k);
    const vl = Math.hypot(vx, vy) || 1;
    qx.push(px); qy.push(py); tx.push(vx / vl); ty.push(vy / vl);
    ww.push(Math.max(lerp2(w0, w1, k), 0.5));
  }
  ctx.fillStyle = col;
  ctx.beginPath();
  // left offset forward, around the wrist cap, right offset back, around
  // the shoulder cap
  for (let i = 0; i <= SEG; i++) {
    const nx = -ty[i], ny = tx[i], hw = ww[i] / 2;
    const lx = qx[i] + nx * hw, ly = qy[i] + ny * hw;
    if (i === 0) ctx.moveTo(lx, ly); else ctx.lineTo(lx, ly);
  }
  const endA = Math.atan2(ty[SEG], tx[SEG]);
  ctx.arc(qx[SEG], qy[SEG], ww[SEG] / 2, endA + Math.PI / 2, endA - Math.PI / 2, true);
  for (let i = SEG; i >= 0; i--) {
    const nx = -ty[i], ny = tx[i], hw = ww[i] / 2;
    ctx.lineTo(qx[i] - nx * hw, qy[i] - ny * hw);
  }
  const startA = Math.atan2(ty[0], tx[0]);
  ctx.arc(x, y, ww[0] / 2, startA - Math.PI / 2, startA + Math.PI / 2, true);
  ctx.closePath();
  ctx.fill();
}

/** Two-bone drawn limb ending in a hand disc. Returns the hand position.
 *  AUDIT-ROUND-3 (Fix 1 — THE DRAWN LIMB): the shipped limb was two
 *  straight filled quads meeting at a hard miter — the close-up judge
 *  read "two tapered quadrilaterals hinged at a kinked elbow with a
 *  hard-cornered bend". Three changes make it a drawn limb:
 *   1. each BONE BOWS — a small quadratic curvature to the OUTSIDE of
 *      the joint's bend (the way drawn limbs curve; straight bones read
 *      as rig rods);
 *   2. the joint carries a KNUCKLE mass — a rounded disc slightly wider
 *      than the line, the elbow/knee anatomy that replaces the miter;
 *   3. the bones render as pressure-tapered stroked ink (drawnBone).
 *  Boil jitter (AUDIT-2 / 1.1) and the `lift` term ride unchanged. */
export function limb2(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  aUpper: number, aLower: number,
  lenU: number, lenL: number,
  w0: number, wJ: number, w1: number,
  col: string,
  lift = 0,
  /** AUDIT-ROUND-3 iter-3 (panel: "the knee balls are identical to the
   *  elbow balls, which no joint logic supports"): the knuckle mass
   *  multiplier. Knees carry more mass than elbows — legs call with
   *  1.14, arms with 0.92. */
  jointK = 1
): { ex: number; ey: number } {
  const mx = x + Math.sin(aUpper * D2R) * lenU;
  const my = y + Math.cos(aUpper * D2R) * lenU;
  let ex = mx + Math.sin(aLower * D2R) * lenL;
  let ey = my + Math.cos(aLower * D2R) * lenL - lift;
  const b1 = boilOff();
  const b2 = boilOff();
  const jx = mx + b1.dx, jy = my + b1.dy;
  ex += b2.dx; ey += b2.dy;
  // 100-JUDGE AUDIT (Part 8.3 — HAND-DRAWN LINE TEXTURE): each limb segment
  // picks up a slightly different stroke weight from the 6-variation cycle,
  // so the line itself reads as "drawn by hand" instead of "rendered".
  const t0 = lineTexNext();
  const t1 = lineTexNext();
  // the bow: each bone curves to the OUTSIDE of the joint's bend,
  // proportional to how far the joint actually bends (straight limb =
  // near-zero bow). sin of the turn angle, floored low so a resting limb
  // still carries a whisper of curvature.
  const v1x = jx - x, v1y = jy - y, v2x = ex - jx, v2y = ey - jy;
  const L1 = Math.hypot(v1x, v1y) || 1, L2 = Math.hypot(v2x, v2y) || 1;
  // AUDIT-ROUND-3 iter-2: the bow floor rises 0.15 → 0.25 — a resting
  // limb still carries a whisper of curvature ("still no knee
  // articulation — two straight tapered columns").
  // A3 MARKET-STANDARD FIX (review report A3 [P1] — THE RUBBER BOW): the
  // 0.25 floor bowed every resting leg into the flamingo stance the close-up
  // panel convicted. The floor drops to 0.12 — a whisper of curvature on a
  // resting limb, a real bow only on a real bend.
  const rawBend = Math.min(1, Math.abs((v1x * v2y - v1y * v2x) / (L1 * L2)));
  const bend = Math.min(1, Math.max(0.12, rawBend));
  const BOW = 2.8 * bend;
  const n1x = -v1y / L1, n1y = v1x / L1;
  const side1 = (n1x * v2x + n1y * v2y) < 0 ? 1 : -1;
  const n2x = -v2y / L2, n2y = v2x / L2;
  const side2 = (n2x * v1x + n2y * v1y) < 0 ? 1 : -1;
  drawnBone(ctx, x, y, jx, jy, w0 * t0, wJ * t0, col, side1 * BOW);
  drawnBone(ctx, jx, jy, ex, ey, wJ * t1, w1 * t1, col, side2 * BOW);
  // AUDIT-ROUND-3 iter-2 — THE INK SPINE: a wide solid limb reads as a
  // flat ribbon no matter how it is constructed ("silhouette-fills
  // pretending to be linework... zero pressure variation"). A second,
  // narrower stroke along the same curved path — offset toward the
  // film's upper-right light, in a lifted tone — gives every limb a
  // visible line-weight interior: the lit side of a drawn cylinder.
  // One light, every limb, always the same side.
  // AUDIT-ROUND-3 iter-3 (panel: "one uniform-width stroke applied like
  // a decal — a true pressure spine TAPERS"): the spine now enters at
  // 55% of the bone's width at the root and feathers to 25% at the
  // extremity — thick where the muscle is, hairline at the wrist/ankle.
  // A5 MARKET-STANDARD FIX (review report A5 [P2] — THE SAGE TROUSER): the
  // spine ran at 55% width lerped 36% toward a bright gold — on the wide
  // legs the lit band DOMINATED the limb and the figure read bare-legged
  // in sage-khaki under a tunic. The spine is a HIGHLIGHT again: narrow
  // (34% -> 18% feather) and one step off the ink itself, so legs, shoes
  // and torso read as ONE ink family — the Alan-Becker one-silhouette rule.
  // UPGRADE F-14 (the plastic-shine stripe): the spine's lift drops one
  // register (0.18 → 0.10 toward the ivory) and narrows (34/20/16% →
  // 26/14/12% widths) — at hero scale on dark trousers the old spine read
  // as a plastic highlight stripe; one step off the ink keeps the drawn-
  // cylinder read without the second value.
  const inner = hexLerp(col, '#E8DFC8', 0.10);
  const ls1 = (n1x * 0.7 + n1y * -0.7 >= 0) ? 1 : -1;
  const ls2 = (n2x * 0.7 + n2y * -0.7 >= 0) ? 1 : -1;
  drawnBone(ctx, x + n1x * ls1 * w0 * t0 * 0.15, y + n1y * ls1 * w0 * t0 * 0.15,
             jx + n1x * ls1 * wJ * t0 * 0.15, jy + n1y * ls1 * wJ * t0 * 0.15,
             w0 * t0 * 0.26, wJ * t0 * 0.14, inner, side1 * BOW * 0.85);
  drawnBone(ctx, jx + n2x * ls2 * wJ * t1 * 0.15, jy + n2y * ls2 * wJ * t1 * 0.15,
             ex + n2x * ls2 * w1 * t1 * 0.15, ey + n2y * ls2 * w1 * t1 * 0.15,
             wJ * t1 * 0.26, w1 * t1 * 0.12, inner, side2 * BOW * 0.85);
  // the knuckle — the joint mass (elbow/knee) that kills the miter read.
  // 100-JUDGE PANEL REPORT (fix A4): the disc draws ONLY on a real bend.
  // PHASE-1 VISUAL AUDIT (report Phase 1 — Joints, frame evidence
  // BEFORE_fix2-joints): the audit's "lumps" verdict — the disc fired on
  // EVERY mid bend (sin 35°) at 0.55×wJ, so ordinary poses carried beads
  // at the elbows. The gate TIGHTENS to sin 45° (0.707 — the bend where a
  // knee/elbow VISUALLY articulates) and the radius SHRINKS 40%
  // (0.55 → 0.33×wJ): a knuckle is a hinge hint, not a pad.
  // A5 RE-SPEC (Frame Quality Review §A5 — A KNEE ON ANY STANDING POSE):
  // two tiers. Real bends (sin >= 40°) keep the 0.33x hinge hint; LEGS
  // (jointK >= 1.05) gain a whisper tier (sin >= 25°, 0.20x) so a standing
  // pose carries a subtle knee mass instead of two parallel columns. Arms
  // keep the single strict gate — elbow beads on straight arms are the
  // lump defect all over again.
  // F1 (premium review — THE VISIBLE ELBOW): the arm gate sat at sin40°
  // (0.643), so a gesture arm bent at 30-40° — the common pointing arc —
  // rendered as a rubber line with no hinge. The arm tier lowers to
  // sin30° (0.5) at a slimmer 0.26× bead: gesture arms read articulated,
  // while a truly straight arm (rawBend < 0.5) still stays bead-free.
  // Benchmark: report Part 3 U4 "the elbow keeps a visible bend".
  if (rawBend > 0.643) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(jx, jy, wJ * 0.33 * jointK, 0, Math.PI * 2);
    ctx.fill();
  } else if (jointK >= 1.05 && rawBend > 0.423) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(jx, jy, wJ * 0.2 * jointK, 0, Math.PI * 2);
    ctx.fill();
  } else if (jointK < 1.05 && rawBend > 0.5) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(jx, jy, wJ * 0.26 * jointK, 0, Math.PI * 2);
    ctx.fill();
  }
  // PHASE-1 VISUAL AUDIT (Fix 1 — the WRIST TAPER): the end disc was
  // 0.72×w1 — as wide as the hand mass root, so forearm met hand at full
  // width ("a mitten welded to a tube"). The disc shrinks to a WRIST BALL
  // (0.46×w1): the forearm now visibly narrows before the hand glyph's
  // mass flares past it — the drawn-character wrist every glyph below
  // inherits for free.
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(ex, ey, w1 * 0.46 * t1, 0, Math.PI * 2);
  ctx.fill();
  return { ex, ey };
}

/**
 * PHASE-1 (100-judge report §11 Phase 1 — ONE HAND LANGUAGE).
 *
 * The hand vocabulary is exactly three glyphs at EVERY scale:
 *   MITTEN — rounded palm mass (+30% thickened) + thumb lobe; the film's
 *            single resting and presenting hand;
 *   POINT  — the mitten with one extended index finger; pointR/pointL
 *            poses and every contact-verb scene (the 'palm' override
 *            maps here — touch/bracket = point);
 *   FIST/COUNT — the closed mass with N fingers rooted deep in the mass.
 * The four-finger splay fan (the panel's "claw") and the fan/mitten tier
 * split are retired — `rigScale` no longer picks a tier and is kept only
 * for call-site compatibility.
 */
// 100-JUDGE PANEL / Phase 1 — HAND VOCABULARY: 'point' joins the glyph
// set (the contact/pointing hand); 'palm' survives as a call-site alias
// that maps to it.
// 100-JUDGE VISUAL AUDIT (Phase 1 — HANDS TO FIVE GLYPHS): 'open' (the
// fingers-separated open palm) and 'pinch' (the "let me show you exactly
// this" hand) join the vocabulary. The tier rule below retires the bare
// mitten at hero scales: rig ≥ 2 renders resting/presenting hands OPEN
// and the count-one gesture as the PINCH — the close-up hand finally has
// fingers; the feed keeps the readable mitten.
type HandMode = 'fist' | 'grip' | 'count1' | 'count2' | 'count3' | 'palm' | 'point' | 'open' | 'pinch' | undefined;

/** roundRect as a SUBPATH of the CURRENT path — identical geometry to
 *  theme.roundRect (same arcTo corner sequence, same <10px rect fallback)
 *  but WITHOUT the internal beginPath. PHASE-1 VISUAL AUDIT (Fix 1): the
 *  pre-inked hand glyphs are multi-part masses (palm + separated finger
 *  bars) unioned in ONE nonzero-winding fill; the theme helper's internal
 *  beginPath wiped the palm subpath, leaving only the last bar on the
 *  path — the hands drew as bare fingers. */
function rrSub(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number
): void {
  if (w < 10 || h < 10) {
    ctx.rect(x, y, w, h);
    ctx.closePath();
    return;
  }
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr); // top-right corner
  ctx.arcTo(x + w, y + h, x, y + h, rr); // bottom-right corner
  ctx.arcTo(x, y + h, x, y, rr);         // bottom-left corner
  ctx.arcTo(x, y, x + w, y, rr);         // top-left corner
  ctx.closePath();
}

// exported for tools/pose-sheet.mjs — the character model-sheet renderer
export function handGlyph(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,          // hand position from limb2()
  forearmAngle: number,          // the pose's lower-arm angle, degrees
  s: number, col: string,        // glyph size unit (16 near / 12 far at the call sites)
  rigScale = 1,                  // P1-2 r3: the figure's rig scale — picks the glyph tier
  mode: HandMode = undefined,    // P1-2: explicit glyph override (fist / countN)
  grip = 1,                      // PANEL ACCEPTANCE (audit FIX 5): the re-grip flex
                                 // 0.84..1.16 — finger splay breathes on a slow clock
  wristW = 0                     // U9: the limb's wrist disc diameter in local
                                 // units (0.92 x the bone tip width); 0 = uncapped
): void {
  const a = forearmAngle * D2R;
  // FP0 (Verdict P0 — SCREEN-SPACE HAND FLOORS): hands were sized in fixed
  // local units, so at side-host rigs the palm was ~11px and the index tip
  // dissolved to a nub — the film's entire contact vocabulary was invisible
  // at exactly the scales where contact verbs fire. The glyph unit now
  // clamps to a screen-space palm floor (>= 12px at 1080p), and the point
  // glyph's fingertip carries its own floor below (>= 12px at 1080p = 2px
  // at the 320 twin for contact verbs).
  // B2 RE-SPEC (Visual Quality Audit §3.1 — WITHERED HANDS): the 13px floor
  // still shipped nub hands on the re-specified ink limbs — a hand must
  // read as a HAND at every staging, so the palm floor rises to 20px
  // screen space (the smallest hand a cold viewer names as a hand on a
  // 1080p frame) and the point glyph's fingertip floor rises to 14px.
  // A2 MARKET-STANDARD FIX (review report A2 [P1] — GLOVE-ON-A-STRING): the
  // 20px floor inflated the palm far past the wrist it attaches to — the
  // mitten read as a boxing glove tied to a wire. The floor drops to 12px
  // and every glyph's mass scales DOWN so hand mass stays <= ~1.3x the
  // wrist width, with the limb's own 0.46x wrist disc as the visible
  // wrist step. Hands read as hands BECAUSE they are proportionate.
  s = Math.max(s, 12 / Math.max(0.5, rigScale));
  // U9 (review report U9 — THE PROPORTIONATE HAND): the mass cap. The
  // A2 floor fixed nub hands; at hero rigs the glyphs still read as clubs
  // because the mitten ran ~1.75x its wrist width. Every glyph's mass now
  // caps at ~1.3x the wrist disc (0.92 x w1, passed by the call sites) —
  // the limb's own 0.46x wrist ball is the visible step, the thumb lobe
  // stays tucked. The cap never undercuts the 12px feed floor (the floor
  // governs below rig ~1.3, the cap at hero — clubs at hero, nubs at feed,
  // neither survives).
  // A2 RE-SPEC (Frame Quality Review §A2): the 1.6x cap still measured the
  // open palm at ~1.9x the forearm tip at the hero rigs (the decayCurves
  // and leverage close-ups) — the club read survived every cap round. The
  // cap drops to 1.3x the wrist width, the premium benchmark the review
  // set (hand mass <= 1.25x wrist with a visible finger break at face-
  // visible rigs; the 'open' glyph's four separated fingers own that at
  // rig >= 1.4).
  // P1-2 (100-judge audit, Table 3 — HANDS): the FIST + COUNT glyphs.
  // "Featureless mitts in every pose" / "a withered claw" — and the
  // count poses had nothing to count WITH. The fist: a rounded mass + a
  // thumb bar; countN: the same fist with N fingers extended — a hand
  // that literally counts, at any scale.
  // PHASE-1 (100-judge report §11 Phase 1 — ONE HAND LANGUAGE): the
  // presenting override is RETIRED with the splay fan — an unadorned hand
  // at ANY scale is the MITTEN (resting and presenting alike), and the
  // contact override ('palm' = touch/bracket) joins the POINT glyph: a
  // mitten with one extended index finger lands the touch and names the
  // direction. The vocabulary is exactly three glyphs: mitten, point,
  // fist/count.
  if (mode === 'palm') {
    mode = 'point';
  }
  // PHASE-1 VISUAL AUDIT (report Phase 1 — Hands): 'grip' joins as the
  // canonical closed-contact glyph name ('fist' survives as its alias) —
  // the poses say grip because the hand GRIPS an object.
  // P1 U2 (HANDS THAT CAN ACT — the hold-card read): the grip mapped
  // straight to the FIST — zero fingers on every held-card/coin-stack
  // frame, exactly the blob the audit convicts. At rig ≥ 1.4 the grip
  // now renders the OPEN four-finger hand (the fingers wrap the held
  // edge); below, the fist mass holds (the feed twin).
  // P1-1 (upgrade report — HANDS THAT READ): the open tier drops to 1.25
  // — the editorial side-host band where the mitten read as a paddle —
  // with the finger geometry's screen floors (below) keeping the breaks
  // legible down to that band.
  if (mode === 'grip') {
    mode = rigScale >= 1.25 ? 'open' : 'fist';
  }
  // 100-JUDGE VISUAL AUDIT (Phase 1 — HANDS TO FIVE GLYPHS): the hero-tier
  // swap. At rig ≥ 2 (the editorial and reaction stagings — the frames the
  // panel studies) the bare mitten retires: a resting/presenting hand
  // renders OPEN (fingers separated at close-up scale), and the count-one
  // gesture renders as the PINCH — the thumb-and-index "exactly this" hand.
  // Below rig 2 the feed-scale vocabulary is unchanged (mitten/count read
  // at 320px; fingers would dissolve to noise).
  // B2 RE-SPEC (Visual Quality Audit §3.1): the open four-finger hand is
  // the DEFAULT resting hand from rig 1.4 up — one hand language on every
  // staging a viewer can see a face at, not just the hero frames; below
  // 1.4 the mitten holds (fingers dissolve to noise at feed scale).
  // P1-1 (upgrade report — HANDS THAT READ): the resting-hand tier follows
  // the grip tier down to 1.25 — one hand language on every staging a
  // viewer can see a face at; below 1.25 the mitten holds.
  if (!mode && rigScale >= 1.25) {
    mode = 'open';
  }
  if (mode === 'count1' && rigScale >= 2) {
    mode = 'pinch';
  }
  if (wristW > 0) {
    const massK = mode === 'fist' || mode === 'count1' || mode === 'count2' || mode === 'count3' ? 0.6
      : mode === 'point' ? 0.74
      : mode === 'pinch' ? 0.7
      : mode === 'open' ? 0.82
      : 0.8; // the resting mitten
    // C3 RE-SPEC (100-Judge Frame Audit — HANDS SMALLER THAN PROPS): the
    // 1.3x cap was tuned against the OLD thin wrists (7 units); with the C2
    // limb re-spec (wrist 9) the same cap starved the hand against the shoes
    // (21-unit wedges) and every held prop. The cap returns to the audit's
    // 1.6x wrist — proportionate again now that the wrist itself carries
    // real mass (effective palm ~2x wrist, the anatomical band), with the
    // open glyph's separated fingers owning the silhouette at rig >= 1.4.
    // U2 (Part 3 upgrade — HAND MASS LAW): the 1.6x cap still let the open
    // mitten run ~1.9x the forearm tip at hero rigs (the club read on
    // host-premium / e4-out). The cap now tiers by rig: 1.15x the wrist at
    // rigs >= 1.8 (the hero band where the club read lived), 1.4x below.
    // Benchmark: Becker-style close-up hands stay inside ~1.25x the limb
    // width so the silhouette keeps a visible wrist step (Part 3 U2).
    // VFX-R3 FIX (V-08 — THE RESTING CLUB FIST): at mid rigs the fist tier
    // capped at the same 1.4x wrist as the open hand, but the fist's 0.6
    // mass constant means the DRAWN fist filled its whole cap — the
    // end-screen's resting contact fist read as a dark club against the
    // hero silhouette (report V-08). The fist tier's cap drops to 1.2x the
    // wrist (inside the 1.15-1.4 band the engine certifies), the open hand
    // keeps 1.4x — drawn mass now ~1.2x wrist, the proportionate read.
    const capMul = rigScale >= 1.8 ? 1.15 : mode === 'fist' ? 1.2 : 1.4;
    const capS = (capMul * wristW) / massK;
    s = Math.min(s, Math.max(14 / Math.max(0.5, rigScale), capS));
  }
  // VFX-R2 F-18 (THE INVISIBLE GESTURE HAND AT HERO RIGS): the U2 hand-mass
  // cap tiers hands DOWN at rigs >= 1.8 — on the fw-like close-up the raised
  // gesture hand dissolved into the forearm (verified 906.5s: at 320px the
  // like gesture read as a bare raised arm). GESTURE glyphs (fist + open —
  // the like/subscribe/held-card vocabulary) earn a hero floor of 1.3x the
  // capped size at rigs >= 2.0; the resting mitten keeps the certified 1.15
  // tier. Drawn mass stays <= ~1.5x the wrist — inside the proportionate
  // band the A2/U2 audits set. Benchmark: the report's own 320px gate —
  // like/subscribe gestures need a 1.3x hand scale at hero rigs.
  if (rigScale >= 2 && wristW > 0 && (mode === 'fist' || mode === 'open')) {
    const gestureCap = (1.15 * wristW) / (mode === 'fist' ? 0.6 : 0.82);
    s = Math.max(s, gestureCap * 1.3);
  }
  if (mode === 'fist' || mode === 'count1' || mode === 'count2' || mode === 'count3') {
    // F-11 / U1 (premium visual review — THE PADDLE FIST): the old glyph was
    // ONE capsule with the knuckle bars drawn INSIDE the mass in the same
    // ink — invisible against the fill, so every closed hand read as a
    // paddle at 1080p and 320px. drawHandV3 draws palm + leading-edge
    // knuckle arcs (or separate count capsules with real gaps) + a thumb
    // bar, all explicit-ink fills — safe on the composed scene canvas and
    // inside the rig's certified hand-mass band (scale from the wrist).
    const k = wristW * (rigScale >= 1.8 ? 0.65 : 0.75);
    drawHandV3(ctx, x, y, a, k, mode, col);
    return;
  }
  // ── PHASE-1 — THE POINT GLYPH (100-judge report §11 Phase 1) ──
  // A mitten with a single extended index finger: the film's ONE contact
  // and pointing hand. pointR/pointL poses and every contact-verb scene
  // (pie bracket, wall brace, pump point — they all pass the 'palm'
  // override, mapped to 'point' above) land here. The finger continues
  // the forearm's axis, rooted DEEP inside the mass, and the thickened
  // mitten mass + thumb lobe carry the hand's volume behind it. The read
  // is touch + direction; the splayed claw is retired.
  if (mode === 'point') {
    // FP0 (Verdict P0 — A TRUE TAPERED FINGER): the old single taper ended
    // in a s*0.15 nub that dissolved at every contact rig — the point read
    // as an arm aimed at the data, never a hand touching it. The index is
    // now TWO segments with a visible knuckle: proximal (root -> knuckle)
    // and distal (knuckle -> tip), the tip width floored in SCREEN space
    // (12px at 1080p = 2px at the 320 twin — the verdict's contact floor).
    // B2 RE-SPEC (Visual Quality Audit §3.1): the fingertip floor rises to
    // 14px — the finger must terminate as a readable tip on every contact
    // rig, not as the last visible pixel.
    // P1 U2 (HANDS THAT CAN ACT): the finger floored in SCREEN px flat —
    // not floor/rigScale (which gave 9.3px at rig 1.5: an invisible finger
    // on every working rig). HANDS RE-SPEC (Frame Quality Review rig
    // table): the floor drops 14 -> 12 so the mitten mass cap (1.25x the
    // wrist disc) BINDS at hero rigs — at 14 the floored tip out-massed
    // the capped palm at 1.5x+; at 12 the taper hierarchy restores (wrist
    // > palm > finger) with the tip still readable at the 320 twin.
    // C3 RE-SPEC (100-Judge Frame Audit): the fingertip floor returns to
    // 14px — with the C2/C3 mass raises the taper hierarchy holds (wrist >
    // palm > finger) AND the finger terminates as a readable tip on every
    // contact rig instead of the last visible pixel.
    // U-AUDIT C-02 (Visual Frame-Quality Audit — THE BLOB MITTEN): the
    // fingertip/distal/proximal floors sat so close to the palm mass width
    // that finger and palm fused into one club at every working rig. The
    // taper hierarchy RESTORES (palm > proximal > distal > tip) and the
    // palm mass shrinks one step so the index visibly LEAVES it: the point
    // hand reads as a hand pointing, not a shape overlapping the data.
    const tipW = Math.max(s * 0.10, 10);
    const distW = Math.max(s * 0.17, 11.5);
    const proxW = Math.max(s * 0.26, 12.5);
    const knX = x + Math.sin(a) * s * 0.80, knY = y + Math.cos(a) * s * 0.80;
    const tiX = x + Math.sin(a) * s * 1.48, tiY = y + Math.cos(a) * s * 1.48;
    taper(ctx, x + Math.sin(a) * s * 0.06, y + Math.cos(a) * s * 0.06,
      knX, knY, proxW, distW, col); // proximal phalanx
    taper(ctx, knX, knY, tiX, tiY, distW, tipW, col); // distal phalanx
    ctx.fillStyle = col; // the knuckle — the joint the eye reads as a finger
    ctx.beginPath();
    ctx.arc(knX, knY, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
    // the palm mass — stops at the index root; the folded pair leave it
    // as SEPARATE bars with real gaps (the pre-inked finger breaks)
    ctx.save();
    // U-AUDIT C-02 (THE FUSED MITTEN, iter 2): width alone left the union
    // convex — finger and palm still fused at 10x. The palm now STOPS
    // SHORT of the finger root (rect 0.58 -> 0.40 long, pulled back to
    // -0.50) so the silhouette shows a visible NECK between mass and
    // index, and the knuckle arc shrinks to keep the step readable.
    ctx.translate(x + Math.sin(a) * s * 0.30, y + Math.cos(a) * s * 0.30);
    ctx.rotate(a);
    ctx.beginPath();
    roundRect(ctx, -s * 0.50, -s * 0.30, s * 0.40, s * 0.62, s * 0.27);
    if (rigScale >= 1.25) {
      for (const fy of [-0.27, -0.12, 0.02]) {
        rrSub(ctx, s * 0.02, fy * s, s * 0.34, s * 0.11, s * 0.05);
      }
    }
    ctx.restore();
    // the thumb lobe — a rounded bump on the wrist side, ONE subpath of
    // the mass's own path (PHASE-5 D-09: the stale beginPath here used to
    // wipe the palm mass before its fill — the point hand drew as a bare
    // finger + floating lobe; the mass path now survives to the fill).
    // A2 FIX: the lobe tucks to the palm silhouette (shorter reach) so it
    // reads as a thumb, not a second mass.
    {
      const fa = a + 1.05;
      const bx = x + Math.sin(a) * s * 0.36, by = y + Math.cos(a) * s * 0.36;
      const ex = x + Math.sin(fa) * s * 0.64, ey = y + Math.cos(fa) * s * 0.64;
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(ex + Math.sin(a) * s * 0.15, ey + Math.cos(a) * s * 0.15, ex, ey);
      ctx.quadraticCurveTo(
        x + Math.sin(a) * s * 0.26 + Math.sin(a + Math.PI / 2) * s * 0.26,
        y + Math.cos(a) * s * 0.26 + Math.cos(a + Math.PI / 2) * s * 0.26,
        bx, by
      );
      ctx.closePath();
    }
    ctx.fillStyle = col; // AFTER restore — the fix that un-lemons the hand
    ctx.fill();
    return;
  }
  // ── 100-JUDGE VISUAL AUDIT (Phase 1) — THE OPEN PALM ──
  // Five glyphs now: mitten, point, fist/count, OPEN, PINCH. The open palm
  // is the hero-scale resting/presenting hand: a palm wedge whose FOUR
  // fingers leave the mass as separated taper strokes (roots buried in the
  // wedge, tips fanned on the re-grip clock) plus the thumb lobe. At rig ≥ 2
  // the hand is ~44px on a 1080p frame — 5px fingers survive the transcode;
  // the splay reads as a hand, not a paddle.
  if (mode === 'open') {
    const fa = a;
    const pxn = Math.sin(fa + Math.PI / 2), pyn = Math.cos(fa + Math.PI / 2);
    // the palm wedge — slightly longer than the mitten mass, the fingers'
    // shared root (one subpath of the same filled path)
    // B2 RE-SPEC (Visual Quality Audit — the palm that never was): the
    // wedge path was built inside save/translate/rotate and then DISCARDED
    // by the fingers' own beginPath — the open hand rendered as four
    // floating finger strokes with a hole where the palm belongs (the
    // detached-ring read at side rigs). The wedge now FILLS in its own
    // transform, before the fingers layer over it.
    // P1 U2 (Visual Quality Audit §4.1 — HANDS THAT CAN ACT): the palm is
    // floored at 20 SCREEN px and the fingers clamp to the 5–7px band —
    // the audit's own numbers. The old math (s*1.04 wide, w0 floored at
    // 7/rigScale) gave a 18.7px palm and 4.7px fingers at rig 1.5 —
    // under every floor the audit set, so working hands read as blobs.
    // The whole glyph lifts to the palm floor so the hand stays
    // proportionate (lengths ride the same unit).
    const hs = Math.max(s, 14 / 1.04);
    ctx.save();
    ctx.translate(x + Math.sin(fa) * hs * 0.30, y + Math.cos(fa) * hs * 0.30);
    ctx.rotate(fa);
    ctx.fillStyle = col;
    ctx.beginPath();
    roundRect(ctx, -hs * 0.52, -hs * 0.40, hs * 1.04, hs * 0.82, hs * 0.32);
    ctx.fill();
    ctx.restore();
    // four separated fingers — the count glyph's PROVEN finger path (roots
    // buried in the wedge, quadratic-capped tips, fan breathing with the
    // re-grip clock); drawn as ONE path so the union silhouette
    // stays a single hand at every angle.
    // A4 MARKET-STANDARD FIX (review report A4 [P1] — THE BOLT HANDS): the
    // old fan (±0.30 rad over a 1.10s reach) put the finger bars' tips
    // within one rendered pixel of each other at the editorial rig — the
    // open hand collapsed into a bolt. The fan widens to ±0.54 rad, the
    // fingers lengthen to a 1.34s reach and the tips thin one step, so the
    // breaks between fingers measure ≥ 6 SCREEN px at rig ≥ 1.8 — the hand
    // reads as a hand in three seconds, the panel's acceptance test.
    ctx.beginPath();
    for (let f = 0; f < 4; f++) {
      const off = (f - 1.5) * 0.36 * grip;
      const ffa = fa + off;
      const bx = x + Math.sin(fa) * hs * 0.44 + pxn * off * hs * 1.1;
      const by = y + Math.cos(fa) * hs * 0.44 + pyn * off * hs * 1.1;
      const ex = x + Math.sin(ffa) * hs * 1.34, ey = y + Math.cos(ffa) * hs * 1.34;
      const px2 = Math.sin(ffa + Math.PI / 2), py2 = Math.cos(ffa + Math.PI / 2);
      const w0 = Math.min(7, Math.max(hs * 0.19, 6)), w1 = Math.min(4.2, Math.max(hs * 0.11, 3.0)), dx2 = Math.sin(ffa), dy2 = Math.cos(ffa); // D8 (Frame Quality Review — HANDS THAT READ): the finger-break floors lift one step (roots 5→6px, tips 2.4→3px) so the breaks survive the transcode at the 1.25-2.0 band where the film's presenters live
      ctx.moveTo(bx - px2 * w0, by - py2 * w0);
      ctx.lineTo(ex - px2 * w1, ey - py2 * w1);
      ctx.quadraticCurveTo(ex + dx2 * w1 * 0.9, ey + dy2 * w1 * 0.9, ex + px2 * w1, ey + py2 * w1);
      ctx.lineTo(bx + px2 * w0, by + py2 * w0);
      ctx.closePath();
    }
    ctx.fillStyle = col;
    ctx.fill();
    // the thumb lobe — the mitten's own grammar, one bump on the wrist side.
    // A4: the lobe reaches BEYOND the palm silhouette (0.86s out, one step
    // wider) so the thumb reads as a digit, not a wrist screw.
    taper(ctx, x + Math.sin(fa) * hs * 0.10, y + Math.cos(fa) * hs * 0.10,
      x + Math.sin(fa + 1.1) * hs * 0.86, y + Math.cos(fa + 1.1) * hs * 0.86,
      hs * 0.30, hs * 0.16, col);
    return;
  }
  // ── THE PINCH  // ── THE PINCH — "let me show you exactly this" ──
  // The hero-scale count-one gesture: index curls forward to meet the
  // thumb tip (the teardrop loop at the tips reads as the precise hold),
  // the remaining three fingers stay folded (knuckle scallops), the mass
  // carries the volume. The gesture a presenter makes ON a detail.
  if (mode === 'pinch') {
    const fa = a;
    // the folded mass — stops at the palm; the three folded fingers leave
    // it as separate bars with gaps (the pre-inked breaks)
    // B2 RE-SPEC (Visual Quality Audit — the same discarded-path bug the
    // wedge had): the mass path was built inside save/translate/rotate and
    // then DISCARDED by the restore — the pinch rendered as a bare curled
    // index + the stroked loop ("the detached-ring read"). The mass now
    // FILLS in its own transform, under the index curl.
    ctx.save();
    ctx.translate(x + Math.sin(fa) * s * 0.08, y + Math.cos(fa) * s * 0.08);
    ctx.rotate(fa);
    ctx.fillStyle = col;
    ctx.beginPath();
    roundRect(ctx, -s * 0.4, -s * 0.34, s * 0.62, s * 0.7, s * 0.26);
    if (rigScale >= 1.25) {
      for (const fy of [-0.2, -0.02, 0.16]) {
        rrSub(ctx, s * 0.02, fy * s, s * 0.4, s * 0.13, s * 0.05);
      }
    }
    ctx.fill();
    ctx.restore();
    // the index — curls from the mass to the pinch point (1.0s out)
    taper(ctx, x + Math.sin(fa) * s * 0.18, y + Math.cos(fa) * s * 0.18,
      x + Math.sin(fa) * s * 0.86, y + Math.cos(fa) * s * 0.86,
      s * 0.22, s * 0.13, col);
    // the pinch loop — the thumb meets the index tip: a small ring, the
    // held-nothing circle that reads "this exact thing" at close-up
    const tx = x + Math.sin(fa) * s * 0.98, ty = y + Math.cos(fa) * s * 0.98;
    ctx.strokeStyle = col;
    ctx.lineWidth = s * 0.13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(tx, ty, s * 0.16, s * 0.19, fa, 0, Math.PI * 2);
    ctx.stroke();
    // (the folded finger bars live in the mass path above — the old
    // knuckle-dot pair retired with the pre-inked break rebuild)
    return;
  }
  // ── THE MITTEN — the film's single resting AND presenting hand ──
  // PHASE-1 (100-judge report §11 Phase 1): ONE hand language at every
  // scale. The tier split (splay fan above, compact mitt below) is
  // RETIRED — the mitten IS the hand everywhere: a rounded palm mass
  // plus ONE thumb lobe, one filled path, zero finger strokes (individual
  // fingers are sub-feed-pixel below the close-ups anyway; the point and
  // count glyphs carry the articulation). PHASE-1 also thickens the palm
  // mass ~30% (1.0s → 1.3s across the axis) so a raised hand has real
  // mass against the sky.
  // PHASE-5 FIX (D-09 — THE LEMON HANDS, root cause): the palm mass was
  // built inside save/translate/rotate with fillStyle=col, then filled
  // AFTER restore() — restore pops fillStyle back to the caller's last
  // fill (rolled sleeve #A8851B, scarf gold, gold numerals), so the
  // mitten inherited whatever gold the scene had just laid down. Every
  // close-up hand in the host-lead and cast frames rendered as a gold
  // lemon with an ink thumb notch — the craft board's "the worst
  // betrayal". The fill now runs after restore with col set explicitly:
  // the hand is INK, the documented one-ink language, at every call site.
  ctx.save();
  ctx.translate(x + Math.sin(a) * s * 0.4, y + Math.cos(a) * s * 0.4);
  ctx.rotate(a);
  ctx.beginPath();
  // A2 FIX: the mitten mass shrinks one step (1.3s x 0.98s -> 1.04s x 0.8s)
  // so the palm stays within ~1.6x the wrist disc it attaches to.
  roundRect(ctx, -s * 0.52, -s * 0.38, s * 1.04, s * 0.8, s * 0.36);
  ctx.restore();
  // PHASE-5 (D-09 — ARTICULATION): at close-up rig scales (host 2.65,
  // cast 1.45+) the plain capsule silhouette reads as a lemon. Three
  // finger scallops on the leading edge — arcs sharing the capsule's
  // clockwise winding, unioned by nonzero fill — turn the silhouette
  // into bump-and-notch knuckles: a hand, not a fruit, on any plane
  // (no interior lines to survive or die at feed scale).
  if (rigScale >= 1.25) {
    const fxc = x + Math.sin(a) * s * 0.47, fyc = y + Math.cos(a) * s * 0.47;
    const pxs = Math.sin(a + Math.PI / 2), pys = Math.cos(a + Math.PI / 2);
    for (const f of [-1, 0, 1]) {
      const sx = fxc + pxs * f * 0.24 * s, sy = fyc + pys * f * 0.24 * s;
      // P1-1: the scallop radius floors at 4.5 SCREEN px so the knuckle
      // breaks stay readable at the 1.25-1.4 band the open tier now covers.
      const fr = Math.max(s * 0.13, 4.5 / Math.max(0.5, rigScale));
      ctx.moveTo(sx + Math.sin(a) * s * 0.12 + fr, sy + Math.cos(a) * s * 0.12);
      ctx.arc(sx + Math.sin(a) * s * 0.12, sy + Math.cos(a) * s * 0.12, fr, 0, Math.PI * 2);
    }
  }
  // the thumb lobe — a rounded bump on the wrist side, one subpath
  // (A2 FIX: tucked reach — thumb, not a second mass)
  // UPGRADE U-01/F-13 (thumb floor): the lobe's reach rides a floored hand
  // size (≥20px) — at side rigs the old s-scaled lobe shrank to a bump the
  // width of the palm's edge notch; floored, every mitten reads thumb-first
  // at 1080p.
  {
    const sL = Math.max(s, 20);
    const fa = a + 1.05;
    const bx = x + Math.sin(a) * sL * 0.4, by = y + Math.cos(a) * sL * 0.4;
    const ex = x + Math.sin(fa) * sL * 0.64, ey = y + Math.cos(fa) * sL * 0.64;
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(ex + Math.sin(a) * sL * 0.15, ey + Math.cos(a) * sL * 0.15, ex, ey);
    ctx.quadraticCurveTo(
      x + Math.sin(a) * sL * 0.26 + Math.sin(a + Math.PI / 2) * sL * 0.26,
      y + Math.cos(a) * sL * 0.26 + Math.cos(a + Math.PI / 2) * sL * 0.26,
      bx, by
    );
    ctx.closePath();
  }
  ctx.fillStyle = col; // AFTER restore — the fix that un-lemons the hand
  ctx.fill();
  return;
}

/**
 * PHASE 2 VISUAL AUDIT (Fix 5) — THE FOLLOW-THROUGH CHAIN.
 *
 * A 3-node verlet chain (root pinned, two free nodes) — the classic-
 * animation follow-through layer: when the body (or its clocks) move, the
 * scarf cloth and the hair crest LAG, overshoot and settle with real
 * physics instead of tracking a rigid sine. CHEAP + DETERMINISTIC: the
 * chain replays a fixed 60ms-step verlet integration over a 480ms window
 * ending at the current frame, seeded analytically from the rest pose —
 * a pure function of (t, anchor trajectory), so frame-scrubbing is exact
 * (no integrator state ever carries across frames; 8 steps × 2 nodes ×
 * 2 constraint relaxations ≈ nothing on the render budget).
 *
 * Integration is textbook position-verlet: p' = p + (p − pPrev)·damp +
 * g·dt², then two relaxation passes enforce the bone lengths with the
 * root pinned to the anchor.
 */
function followChain(
  t: number,
  seed: number,
  anchor: (ti: number) => { x: number; y: number },
  restDir: { x: number; y: number },   // unit rest direction from the root
  seg1: number, seg2: number,          // bone lengths
  gravX: number, gravY: number,        // gravity accel (px/ms²)
  damp = 0.9
): { x: number; y: number }[] {
  const DT = 60, STEPS = 8;
  const t0 = t - DT * STEPS;
  const a0 = anchor(t0);
  // seed: nodes at their rest extension — zero initial velocity
  let n1 = { x: a0.x + restDir.x * seg1, y: a0.y + restDir.y * seg1 };
  let n2 = { x: n1.x + restDir.x * seg2, y: n1.y + restDir.y * seg2 };
  let o1x = n1.x, o1y = n1.y, o2x = n2.x, o2y = n2.y;
  for (let i = 0; i < STEPS; i++) {
    const a = anchor(t0 + (i + 1) * DT);
    const n1x = n1.x + (n1.x - o1x) * damp + gravX * DT * DT;
    const n1y = n1.y + (n1.y - o1y) * damp + gravY * DT * DT;
    const n2x = n2.x + (n2.x - o2x) * damp + gravX * DT * DT;
    const n2y = n2.y + (n2.y - o2y) * damp + gravY * DT * DT;
    o1x = n1.x; o1y = n1.y; n1 = { x: n1x, y: n1y };
    o2x = n2.x; o2y = n2.y; n2 = { x: n2x, y: n2y };
    // constraints — root pinned, both bones lengthed (2 relaxations)
    for (let it = 0; it < 2; it++) {
      let dx = n1.x - a.x, dy = n1.y - a.y;
      let dl = Math.hypot(dx, dy) || 1e-6;
      n1.x = a.x + dx / dl * seg1; n1.y = a.y + dy / dl * seg1;
      dx = n2.x - n1.x; dy = n2.y - n1.y;
      dl = Math.hypot(dx, dy) || 1e-6;
      const c = (dl - seg2) / dl * 0.5;
      n2.x -= dx * c; n2.y -= dy * c;
    }
  }
  return [n1, n2];
}

/**
 * PANEL-12 / P0-4 (report §12.4) — the scarf becomes FABRIC.
 *
 * AUDIT-ROUND-2 (fix 7 — SCARF AS ONE RIBBON): the two-layer offset pair
 * (ribbon(0,+3,under) over ribbon(+3,0,top)) — the fake two-tone
 * underside — rendered as visible parallel seams; the panel read them as
 * "overlapping translucent gold rectangles with visible seam edges… a
 * rendering glitch rather than draped cloth" and elsewhere "bandana
 * clip-art, zero folds". ONE continuous tapered ribbon now (6.5 root →
 * 5.0 fold → 2.8 tip full widths, round caps at every joint), ONE fold
 * crease at the fold point (the only seam a real scarf has), ONE
 * under-shadow stroke where the tail passes under the knot's edge. The
 * two-tone underside survives as the crease + under-shadow — fabric over
 * fabric — never as an offset ghost pair.
 */
function scarfTail(
  ctx: CanvasRenderingContext2D,
  x0: number, y0: number,        // below the knot
  wave: number,                  // kept for the crease/under-shadow alignment
  colTop: string, colUnder: string,
  /** PHASE 2 (Fix 5): the follow-through chain context — the tail's fold
   *  and tip are the free nodes of a 3-node verlet chain (root pinned to
   *  the knot), so the cloth LAGS the body's clocks and settles with real
   *  physics. t/seed drive the anchor trajectory; walkMul/talkMul scale
   *  the anchor's motion register exactly like the old wave0 did. */
  t = 0,
  seed = 0,
  walkMul = 1,
  talkMul = 1,
  // PHASE 2 SUPPORTING RULE (Frame Quality Review §3.3): the tail's tip
  // width in UNITS — the caller floors it so the drawn tip never drops
  // below a 3px SCREEN read at the rig it serves (3/scale).
  tipUnits = 2.6
): void {
  // P1 scarf v3 (100-judge dossier): the old 42/33/21-unit chest-length
  // ribbon hung DOWN the front of the gold torso and merged with it — the
  // panel read "a gold bib". The tail is now a SHORT ribbon that escapes
  // BACKWARD past the shoulder line (root 14, fold 9, tip 5 units) and is
  // drawn BEFORE the torso, so the body occludes the root and only the
  // flick beyond the back edge shows: cloth WORN around the neck, not a
  // pendant slab. One fold crease; the under-shadow retires with the bib.
  // PHASE 2 (Fix 5): fold/tip come from the chain (rest direction
  // back-down, 21/21-unit bones, cloth gravity, damping 0.86) — the tail
  // flicks, overshoots and settles instead of tracking the sine rigidly.
  const anchor = (ti: number): { x: number; y: number } => ({
    x: x0 + Math.sin(ti / 700 + seed) * 7 * walkMul,
    y: y0 + Math.sin(ti / 240 + seed * 2) * 3 * talkMul + (walkMul > 1 ? Math.sin(ti / 140) * 2.5 : 0),
  });
  // FP0 (Verdict P0 — SIGNATURE SILHOUETTE): the tail lengthens 1.5x
  // (bones 21 -> 31.5) so the gold flick escapes visibly BEYOND the
  // shoulder line at every rig — the brand accessory finally reads at
  // feed scale. Root widths rise a step so the longer ribbon keeps mass.
  // B3 RE-SPEC (Visual Quality Audit §3.1 — THE STRAP READ): the 63-unit,
  // 15-unit-root tail rendered as a two-inch band from the left shoulder
  // down across the chest — the panel's "slung messenger-bag strap /
  // sash worn wrong". A scarf's tail is a SHORT cloth flick that leaves
  // the knot at SHOULDER height and travels BACK, never down the chest:
  // the rest direction flattens (back-horizontal, slight droop), the
  // bones shorten to 17/14, and the ribbon thins to 8.5→3.2 units — the
  // flick stays at the shoulder line, the knot + collar carry the brand,
  // and the strap read is geometrically impossible.
  // A6 MARKET-STANDARD FIX (review report A6 [P1] — THE GOLD TRUNCHEON):
  // even the 17/14-unit bones at 8.5-unit root read as a rigid bar at hero
  // rigs — a signature accessory must read as CLOTH at rest AND motion.
  // The ribbon shortens to a true neck-flick (12/10-unit bones, root
  // 6.8 units) and the cloth gravity rises 0.0011 -> 0.0017, so the chain
  // visibly BENDS at rest instead of extending as a bar; the flick still
  // escapes the shoulder line and the knot + collar carry the brand.
  const rl = Math.hypot(14, 5);
  // A8 (paired with the gate drop): bones 12/10 → 18/15 — the flick
  // escapes the shoulder line at the editorial rigs; the rest direction
  // and cloth gravity are unchanged (no strap read returns).
  // 3.1 (review report §5.4 3.1 — VERIFY, THEN TUNE): the scarf's verlet
  // gravity 0.0034 settled too fast to read as cloth (the tail froze into
  // a rigid flick within ~400ms); 0.0020 doubles the settle time so the
  // lag-and-overshoot reads at editorial rigs — the follow-through half
  // of the walk-stop strip now shows the crest trailing ≥ 2 frames.
  // U2c (visual audit B3 — THE SCARF IS A STRAP): the 18/15-unit tail at
  // side rigs read as a dark diagonal band from shoulder across the chest
  // — a messenger strap, not cloth. A scarf's tail is a SHORT flick: the
  // chain shortens (12/10), the ribbon thins (root 5.2), and callers pass
  // a 4.5/scale tip floor so the flick stays gold instead of dissolving
  // into a dark wedge beside the head.
  const [fp, tp] = followChain(t, seed, anchor, { x: -14 / rl, y: 5 / rl }, 12, 10, -0.0002, 0.0020, 0.86);
  const fxp = fp.x, fyp = fp.y;       // the fold — chain node 1
  const ex = tp.x, ey = tp.y;         // the tip — chain node 2
  // R12 (visual audit Part 3 — REAL TWO-TONE): the under-colour ribbon used
  // identical coordinates to the top ribbon, surviving only as a 0.4-unit
  // rim. The under ribbon now offsets 0.8 units along each segment's
  // normal, so the scarf's second tone reads as a visible edge, not a
  // rendering artifact.
  const segN = (ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax, dy = by - ay; const l = Math.hypot(dx, dy) || 1;
    return { x: -dy / l, y: dx / l };
  };
  const n1 = segN(x0, y0, fxp, fyp), n2 = segN(fxp, fyp, ex, ey);
  // ONE continuous tapered ribbon — root segment then fold segment,
  // round caps at the fold so the crease reads as cloth bending.
  taper(ctx, x0 + n1.x * 0.8, y0 + n1.y * 0.8, fxp + n1.x * 0.8, fyp + n1.y * 0.8, 5.6, 4.2, colUnder);
  taper(ctx, fxp + n2.x * 0.8, fyp + n2.y * 0.8, ex + n2.x * 0.8, ey + n2.y * 0.8, 4.2, tipUnits + 0.4, colUnder);
  taper(ctx, x0, y0, fxp, fyp, 5.2, 3.8, colTop);
  taper(ctx, fxp, fyp, ex, ey, 3.8, tipUnits, colTop);
  // the fold crease — the one seam a real scarf HAS (the two-tone hint
  // at the bend, in the under colour)
  ctx.strokeStyle = rgba(colUnder, 0.85);
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fxp - 3, fyp - 1.2);
  ctx.lineTo(fxp + 3, fyp + 1.2);
  ctx.stroke();
}

/**
 * v2 ground shadow — layered radial (contact core + ambient ring) + a short
 * gold "stage" line. Replaces the single flat ellipse.
 * PANEL-12 / P3-3: the soft ellipse offsets (−4, 0) — the ONE-LIGHT rule
 * (light from upper right, every shadow in the film falls lower-left).
 * PANEL-12 / P3-2: `skewX` lets perspective-floor scenes (aiDatacenter)
 * shift the soft ellipse toward the floor's vanishing point so the host
 * stands IN the room's perspective, not on a decal. The contact core and
 * stage line stay under the feet.
 * AUDIT-ROUND-2 (fix 22 — CONTACT CORE): the old radial peaked at 0.30 —
 * the panel twice read the figure as FLOATING ("feet slightly float
 * above the gold ellipse"). The K's shadow language arrives for the
 * character too: a TIGHTER core (0.45 alpha, harder falloff) plus a
 * CRISP contact line under the feet — contact, not blur.
 */
export function groundShadowV2(
  ctx: CanvasRenderingContext2D,
  cx: number, groundY: number, scale: number,
  skewX = 0,
  rot = 0,
  flip = false
): void {
  ctx.save();
  ctx.translate(cx, groundY);
  ctx.scale(scale, scale);
  // R6 (visual audit Part 3 — ONE LIGHT IN MIRROR SPACE): the figure's
  // local space flips with `flip` (line ~2113), so the lower-left shadow
  // offsets used to flip with it — a mirrored figure cast its shadow to
  // the lower-RIGHT and the film's one-light rule broke across shots.
  // The offsets now compensate: the shadow ALWAYS falls lower-left on screen.
  const dir = flip ? -1 : 1;
  // AUDIT-2 / §10.2: `rot` rotates the whole shadow rig to a scene's
  // ground slope (the ownerWorker owner stands ON a rising line — his
  // shadow now lies on the same plane as his footing instead of a third
  // phantom plane).
  if (rot !== 0) ctx.rotate(rot);
  // A5 MARKET-STANDARD FIX (review report A5 [P1] — THE SKATEBOARD LINE):
  // the three stacked marks (ambient ellipse + ±40 contact line + ±70
  // horizon tick) composed into a grey deck the figure floated above —
  // the brief's original complaint. The ground language is now ONE mark:
  // a single soft contact ellipse (60×12 units) whose darkest core sits
  // directly under the feet, so the figure is SEATED in its shadow —
  // contact, not a plank. The paired shoe-seat change (the wedge
  // translate lifts the foot 2 units less) drops the soles into the
  // ellipse's core band; the float read is geometrically impossible.
  // C5 RE-SPEC (100-Judge Frame Audit — THE FIGURE FLOATS): one soft
  // ellipse gave contact but no LIGHT. The K's floor-shadow grammar
  // (effects.ts fix 5) ports here: (a) a directional CAST shadow —
  // elongated, offset to the lower-LEFT along the film's one-light vector
  // (the same direction theme.card() offsets its shadows), so the figure
  // sits in a lit world, not on a decal; (b) the tight contact core
  // directly under the soles, unchanged; (c) a crisp contact LINE at the
  // sole plane — the figure now SEATS into its shadow at every rig.
  // U-AUDIT C-06 (THE PEDESTAL READ): the two-layer shadow stack ran at
  // FULL strength at every rig — at side rigs (< 1.6) the contact core
  // read as a dark pedestal slab parked under the feet (the statCards
  // evidence), not as a shadow. The shadow strength now rides the rig:
  // full weight at hero scale, a whisper at side rigs.
  const shK = clamp(scale / 1.9, 0.62, 1);
  // F15 (fix loop — THE SET LIGHT MOVES): the cast offsets multiply the
  // chapter's key-light vector (composition.frameContext.lightDir); the
  // shadow now answers the room, not a fixed decal direction.
  const fcLd = (typeof frameContext === 'function') ? frameContext() : null;
  const ld = fcLd && fcLd.lightDir !== undefined ? fcLd.lightDir : 1;
  const cast = ctx.createRadialGradient(-26 * dir * ld + skewX, 9, 2, -26 * dir * ld + skewX, 9, 92);
  cast.addColorStop(0, rgba(PALETTE.shadow, 0.15 * shK));
  cast.addColorStop(0.6, rgba(PALETTE.shadow, 0.06 * shK));
  cast.addColorStop(1, rgba(PALETTE.shadow, 0));
  ctx.fillStyle = cast;
  ctx.beginPath();
  ctx.ellipse(-22 * dir * ld + skewX, 9, 86, 15, -0.1, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(-4 * dir * ld + skewX, 4, 2, -4 * dir * ld + skewX, 4, 62);
  g.addColorStop(0, rgba(PALETTE.shadow, 0.45 * shK));
  g.addColorStop(0.55, rgba(PALETTE.shadow, 0.14 * shK));
  g.addColorStop(1, rgba(PALETTE.shadow, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(-4 * dir * ld + skewX, 4, 60, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // the crisp contact line — a thin, darker ellipse arc at the sole plane
  // (the K's contact-AO grammar: the shadow DARKENS where the object
  // touches its plane)
  ctx.strokeStyle = rgba(PALETTE.shadow, 0.30 * shK);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(-4 * dir * ld + skewX, 4.6, 27, 2.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * drawStickmanV2 — drop-in visual upgrade of drawStickman() (same call sites).
 * Skeletal math is unchanged (poses still come from Stickman.poseAt), so all
 * existing scenes, walk cycles and gesture blends keep working.
 * v3: `talk` (0..1 mouth openness envelope, panel P0-4) — pass
 * `g.speaking ? talkAt(g.beatT, g.wordTimes) : 0` at host call sites.
 */
// F-38 / U6 (premium visual review — THE INVISIBLE CAST): the v2 rig never
// registered its figure envelope (only the v1 scenes-data host did), so the
// runtime registries saw one figure when three were on stage — the
// figure-staging gate could not see the trio tangle. Every drawStickmanV2
// call now registers its own envelope (host/suit/prof alike; 'far'/'rest'
// split phases register the same envelope under a phase tag so the gate
// dedupes by position).
export function drawStickmanV2(
  ctx: CanvasRenderingContext2D,
  cx0: number,
  groundY0: number,
  scale: number,
  t: number,
  r: {
    pose: import('./stickman').Pose;
    alpha?: number;
    flip?: boolean;
    look?: number;
    /** U10 (Frame Quality Review Part 3 — TWO-CHARACTER CHOREOGRAPHY): a
     *  SCENE-space point the head and eyes commit to (the other character,
     *  the verdict card). Overrides the scalar `look` — head yaw AND pupil
     *  travel derive from the gaze vector, so a pair or a figure-and-number
     *  staging reads as two characters / a presenter reacting to a thing,
     *  never two parallel puppets. Pure f(t), scrub-safe. */
    gazeAt?: { x: number; y: number };
    shadow?: number;
    scarf?: boolean;
  // PHASE 2 (§3.4): a scene's register may echo on the scarf tail (killCard red).
  scarfTone?: string;
    nod?: number;
    /** 0..1 mouth openness envelope, driven by word timings (v3, P0-4). */
    talk?: number;
    /** 100-JUDGE AUDIT (Part 8.2): the word texts for the active beat, used
     *  to derive the Preston Blair viseme from the active word's first
     *  letter. When omitted, the viseme defaults to 'X' (the original
     *  4-shape envelope runs). */
    wordTexts?: string[];
    /** 100-JUDGE AUDIT (Part 8.2): the word onset times in beat-local ms,
     *  paired with wordTexts. Same array the talk envelope already uses. */
    wordTimes?: number[];
    /** 100-JUDGE AUDIT (Part 8.2): beat-local time t, for the viseme
     *  lookup (the wordTimes are beat-local, so the lookup must use the
     *  same clock). */
    beatT?: number;
    /** P1-1 (report): head/face scale multiplier in CLOSE staging — the
     *  editorial host and other large compositions draw the face ~40% bigger
     *  so expressions read at distance. 1 = body-proportional (default). */
    faceScale?: number;
    /** Hand prop (v5, audit P1-3): 'coffee' — the second character's mug;
     * 'thumb' — a thumb stub on the raised fist for the thumbsUp pose.
     * P2 (Verdict report — CARRIED-PROP VERBS): 'holdCard' — the host holds
     * a stat card's edge (grip + lean); 'coinStack' — a coin stack balanced
     * on the near palm (the counting beats). Silhouette events, ledger-
     * governed like every other prop. */
    prop?: 'coffee' | 'thumb' | 'holdCard' | 'coinStack' | 'padlock';
    /** U-S4 (audit report — THE HEADLINE PLATE): when set, carried props
     *  (holdCard) drop to hip height instead of crossing this x — the type
     *  column's left edge minus its gutter. Undefined = unrestricted. */
    propMaxX?: number;
    /** v10.1 (panel 11 re-review): register the FULL-BODY envelope as a
     * 'host' rect for the guard's host-vs-content check. Side hosts /
     * walk hosts set this; diagram characters (ownerWorker figures, the
     * coffee guy) do NOT — they stand ON their data by design. */
    hostBody?: boolean;
    /** PANEL-12 / P1-1+P1-4: the walk stride phase (0..1 per stride pair)
     * while this figure is walking. Drives (a) scarf wave amplitude ×1.8
     * (velocity coupling — cloth moves when the body moves) and (b) the
     * contact-dust motes at each foot-plant (P2-5). Pure function of t at
     * the call site (walkIn returns it) — scrub-safe. */
    walkPhase?: number;
    /** M1 (walk-stop landing): the timestamp (same clock as t) when this
     *  figure's walk ARRIVES — walkIn's eased distance settles (walking
     *  flips false at p=0.995). walkIn's own key is phase, not time, and
     *  the defined->undefined flip is not detectable in one frame, so the
     *  scene derives the arrival ms and passes it here. Drives the torso+
     *  head landing squash (0.94/1.06 for ~140ms, a 2% overshoot settle by
     *  260ms) as a pure function of t - arrival — scrub-safe. */
    walkArrival?: number;
    /** PANEL-12 / P2-1 (report §14.1): foreground parallax. When true the
     * figure rides a second transform moving at 1.25× the camera's dx/dy —
     * the presenter slides against his stage on every push/truck, which is
     * the single cheapest depth cue available to a 2D stage. The offset is
     * applied to (cx, groundY) BEFORE drawing so the collision-guard
     * registration moves with the pixels — the guard stays exact.
     * P2-4 (audit Table 4): `parallaxAmt` raises the differential on hero
     * moments (0.55 on the reaction close-ups and the cold-open shock;
     * default 0.40 — the certified register). */
    parallax?: boolean;
    parallaxAmt?: number;
    /** PANEL-12 / P3-2: perspective-floor scenes pass the vanishing-point
     * skew for the soft ground-shadow ellipse (aiDatacenter). */
    shadowSkew?: number;
    /** AUDIT-2 / §10.2 (report §5.2): rotate the ground shadow rig to the
     * scene's ground slope (ownerWorker's owner stands on a rising line). */
    shadowRot?: number;
    /** AUDIT-2 / §10.3 (report §4.2): word-onset accent pulse 0..1 — above
     *  0.25 the near arm draws a 0.35-alpha motion-blur ghost (the
     *  generalized text smear, on the fastest limb in the frame). Drives
     *  the counter-arm + boil reset only — the DRAWN trail moved to
     *  armSmear. */
    smear?: number;
    /** PHASE 3 (audit §8 — EVENT SMEARS RESTORED): the near arm's drawn
     *  trail, 0..1. THREE SPEEDLINES along the swept strike arc (the leg
     *  smear's Preston-Blair grammar — velocity by line structure, never
     *  the old translucent ghost mass). The source MUST be the two-tier
     *  accent envelope (accentPulse — content-word strikes only), per the
     *  audit: "restore the arm smear ONLY on two-tier content-word
     *  strikes... the restored three-speedline version." */
    armSmear?: number;
    /** 100-JUDGE PANEL / Phase 2 item 2 — SMEARS AS EVENTS (report §6
     *  Phase 2): the LEG smear channel — 0..1, above 0.12 the near leg
     *  draws a one-taper streak along its swept swing arc. Driven on the
     *  run's flight window and the walk's mid-stride events; walks keep
     *  planted-foot clarity, runs read as velocity. */
    legSmear?: number;
    /** AUDIT-3 / §2.4 (report Phase 3.1): 0..1 landing/slam body squash
     *  about the feet (see the transform note at the top of the body).
     *  Drive with a short decaying pulse at the impact time. */
    squash?: number;
    /** PHASE-5 (report §11 Phase 5 — LET THE BODY ACT): the CHART-SATCHEL
     *  — the data chapters' signature silhouette change. Strap over the
     *  far shoulder, bag at the near hip, the K chart on the flap: the
     *  presenter visibly CARRIES the data he narrates. The data-chapter
     *  hosts pass it; the host scene stays clean. */
    satchel?: boolean;
    /** PHASE 3 (Visual Audit — Composition & value): the staging declares
     *  this figure the BEAT'S SUBJECT (the dedicated editorial staging).
     *  Subject figures self-measure their drawn bbox and register the
     *  frame-area occupancy they own; the harness asserts the 10%
     *  host-beat floor (composition.ts). Participants/markers stay
     *  governed by the height tiers only. */
    subject?: boolean;
    /** The occupancy-registry label for the subject (defaults to 'subject'). */
    figureTag?: string;
    /** PHASE 3: multi-figure subjects — a two-shot or an occlusion-split
     *  draw shares ONE group tag; the harness unions the group's bboxes
     *  and floors the SUBJECT GROUP (what actually owns the frame). */
    subjectGroup?: string;
    /** PANEL ACCEPTANCE (audit FIX 6 — THE LAUNCH HALF): 0..1 body STRETCH
     *  about the ground contact — the volume-preserving inverse of squash
     *  (height +6%, width −5%). Driven by the walk's push-off window and
     *  the voice's ballistic launch pulse (launchPulse). Squash on impact,
     *  stretch on launch: both halves of the classical pair. */
    stretch?: number;
    /** AUDIT-3 / §3.1 (report Phase 3.1 — differentiate character two):
     *  'prof' draws the round-glasses + wide-torso variant (a different
     *  PERSON, not the host at another scale). The signature-scene coffee
     *  character uses it; default = the host template.
     *  100-JUDGE PANEL / Phase 1 item 4 — CAST BY SILHOUETTE (report §6
     *  Phase 1): 'worker' draws the flat-cap variant — "the worker gets
     *  a cap". Accessory + color per role, never scale: the ownerWorker
     *  panels read as CAST, not copies.
     *  U4 (visual audit — CAST THE MONEY MOMENTS): 'suit' is the
     *  billionaire/protagonist variant — dark deep-green suit mass, a tie
     *  glyph, NO scarf (the host's scarf stays exclusive to the narrator).
     *  The film's named protagonists (Ballmer/Gates/Cuban/Peizer) stage ON
     *  their own data as suits: cast, not copies. */
    variant?: 'prof' | 'worker' | 'suit';
    /** U-AUDIT C-05 (TWINS AT SMALL RIGS): the suit's tie-kite tone — the
     *  per-character accent that keeps two suits readable as two PEOPLE at
     *  any rig (Gates gold / Ballmer green on the cold-open cast). */
    suitTie?: string;
    /** U-AUDIT U6: widens the suit's tie kite (1.5 on the Cuban suit). */
    suitTieScale?: number;
    /** C2 (cast silhouette marks): the decision-makers' hair register.
     *  'bald' = the tufts retire for one subtle gold-shine crown arc;
     *  'fullHair' = five bold tufts (larger than the default crest).
     *  Undefined = the default single comma crest, byte-identical. */
    castMark?: 'bald' | 'fullHair';
    /** BLUEPRINT Phase 2 (report §11): the reaction-beat jaw multiplier —
     *  the shock/wry/warm poses drive a 2x jaw opening on the twist so the
     *  gasp reads at 320px. Drive from the reaction envelope at the call
     *  site (1 + 1*rP on the twist beat). */
    jaw2x?: number;
    /** U11 (review report U11 — THE NEUTRAL + TWO REGISTERS): explicit
     *  expression registers a 40-minute host can hold. 'focus' = brows
     *  level, slight squint, pupils a step larger (the working face —
     *  surprise is a spice, not a base). 'shock' = the existing jaw
     *  multiplier + full surprise channel. Scenes call it on the draw
     *  options; the neutral below is the default resting face. */
    /** F-12 / U1 (premium visual review): six registers — the two shipped
     *  ones plus wry / warm / concern / deadpan (channel recipes in
     *  expressions-v3.ts; director auto-classifies from the caption words). */
    expression?: 'focus' | 'shock' | 'wry' | 'warm' | 'concern' | 'deadpan';
    /** P1-1 (100-judge audit, Table 3 — HEAD REDESIGN): 'classic' = the
     *  shipped cream head + 14px outline (the "ninja-hood" read);
     *  'thin' = the same head, outline 14 → 9.5px (a drawn line, not a
     *  hood); 'becker' = solid ink head, white dot eyes, zero interior
     *  clutter — silhouette-first, readable at 20px. A/B'd at 320px on
     *  the shock close-up; the panel's winner ships as the default. */
    headStyle?: 'classic' | 'thin' | 'becker';
    /** AUDIT-ROUND-2 (fix 19 — Z-ORDER + CONTACT, the split draw): when
     *  'far', ONLY the ground shadow + far limbs draw (behind an object
     *  the caller will interpose); when 'rest', everything from the near
     *  leg onward draws (in front of it). Default/'all' draws the whole
     *  figure in one pass. The signature scene uses this so the draw
     *  order becomes far-arm → K → near-arm — the z-order impossibility
     *  ("the host's arm passes in front of the K's upper diagonal but
     *  his body is behind the stem") dies. Pure rendering split: the
     *  pose math is untouched, so both passes evaluate identically. */
    phase?: 'far' | 'rest' | 'all';
    /** AUDIT-ROUND-2 (fix 19): draw a small soft contact shadow where the
     *  near fist meets a presented object (the K's stem on leanOnK) —
     *  "the presenter finally touches what he presents" now has its
     *  shadow: the fist lands ON the gold instead of floating over it.
     *  Rendered in the 'rest' pass, just under the near hand glyph. */
    kContact?: boolean;
    /** CONTACT VERBS (P2 grammar, dossier follow-up): a SCENE-SPACE point
     *  the near hand must land ON (the pie's rim, the rack face, the 493
     *  wall). The near arm's angles are solved by armIk() every frame from
     *  the target — the pose's other keys still drive the body, legs, head
     *  and far arm, so the figure keeps talking while the hand stays
     *  planted on what it presents. `hand` overrides the glyph ('palm' =
     *  touch/bracket, 'fist' = grip); `bend` picks the elbow side;
     *  `shadow` draws the small contact ellipse under the hand (default
     *  true). The hand rect registers as guard cls 'contact' — scenes that
     *  let the body stand near registered content declare the touched
     *  object with collision.declareHostContact(). */
    contact?: { x: number; y: number; hand?: 'palm' | 'point' | 'fist' | 'count1' | 'count2' | 'count3'; bend?: 1 | -1; shadow?: boolean; easeAt?: number };
    /** 100-JUDGE PANEL / PHASE 2 item 2 — THE POINTING-HAND CLEARANCE RULE
     *  (report §6 Phase 2: "the pointing hand terminates 40-60px from its
     *  target's bounding box, never inside it"). A SCENE-SPACE rect the
     *  near hand must POINT AT without ever entering: the arm is IK-solved
     *  so the fingertip parks on the rect's boundary expanded by a
     *  hash-picked 40-60px clearance band. Two modes:
     *  - strength (default 1): the arm holds the clearance point every
     *    frame (a declared conviction point, e.g. the K scene's naming
     *    beat) — accents are overridden while it holds.
     *  - enforce: the pose animates freely; the solve fires ONLY when the
     *    pose's own hand would enter the clearance zone (the editorial
     *    host's presenting arm + accent strikes flatten against the
     *    headline column's edge instead of plating its words).
     *  Out-of-reach targets degrade honestly: the arm straightens toward
     *  the target and the hand terminates as close as the arm allows —
     *  still never inside the rect. The fingertip registers cls 'contact'
     *  (tight ±13·scale pad) so the guard's hand-vs-text sweep verifies
     *  the rule on every frame. */
    pointAt?: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm' | 'fist'; bend?: 1 | -1; strength?: number; enforce?: boolean; touch?: boolean };
    /** 100-JUDGE PANEL / PHASE 2 item 5 — CAST PROPS (report §6 Phase 2:
     *  "briefcase vs lunchbox on owner/worker — one-beat silhouette reads").
     *  Both ride the FAR hand's solved position (the near arm belongs to
     *  the pose — climb / facepalm), so the prop is HELD, never free-
     *  floating: the owner's hard briefcase swings at his side, the
     *  worker's domed lunchbox hangs from his. Drawn in rig units so they
     *  scale with the figure and read at the 320px gate. */
    briefcase?: boolean;
    lunchbox?: boolean;
    /** U4 (Frame Quality Review Part 3 — THE SIGNATURE PROP): the struck-gold
     *  INGOT briefcase — the film's owned object riding every walk entrance.
     *  The MD always arrives carrying the ledger: a one-glyph prop on the
     *  far hand's solved position (held, never floating), drawn in rig units
     *  so it scales with the figure. */
    ingotCase?: boolean;
    /** U2 (Frame Quality Review Part 3 — DARK-PANEL SEPARATION): the scene's
     *  furniture is a dark slab (the kill card's emerald register). The rig
     *  lifts its leg/torso inks toward ivory, strokes the gold rim along the
     *  lit edge, and swaps the dark ground shadow for a light contact glow —
     *  the figure separates from the panel instead of dissolving into it
     *  (the D2 "floating head on a dark slab" class dies). */
    panelDark?: boolean;
  },
  seed = 0
): void {
  // U18 + U21 (review report — POSE AMPLITUDE AT FEED RIGS): the audit's
  // own math showed 18% squash sampling to 2-5px under rig 1.4 — subtle
  // physics dies in the transcode. Below rig 1.4 the POSE carries the
  // motion instead: lean depth, head lead and step height amplify 1.4x,
  // and on a walk the stride angles widen and the body drops 3px — big
  // shapes survive the 320px transcode; small ones do not. Hero rigs are
  // untouched (1.0x — the staging already reads).
  let pose0 = r.pose;
  // C10 RE-SPEC (100-Judge Frame Audit — CAST DIFFERENTIATION IS GEAR-DEEP):
  // prof = round glasses + bronze cuff, worker = flat cap — accessories on
  // the SAME body, so the cast read as one person in three hats. Posture is
  // now the differentiator, applied to the pose before any joint solves:
  //   prof   — carries himself UPRIGHT and measured: no forward lean, chin
  //            level, shoulders square (the academic's carriage);
  //   worker — stands HEAVIER and forward: weight dropped, lean into the
  //            work, stance widened, shoulders slung (the laborer's load).
  // Deterministic pose arithmetic — scrub-safety survives exactly.
  if (r.variant === 'prof') {
    pose0 = {
      ...pose0,
      lean: pose0.lean - 3,
      headTilt: (pose0.headTilt ?? 0) + 2,
      shoulderTilt: (pose0.shoulderTilt ?? 0) - 2,
      shoulderDrop: (pose0.shoulderDrop ?? 0) - 2,
    };
  }
  // P0-F (upgrade kit — THE UPRIGHT SUIT): the suit variant inherited the
  // idle pose's full lean + pelvis tilt, so both cold-open decision-makers
  // rendered as slumped, bowing silhouettes (verified on the build-b strip).
  // The suit carries himself upright: the lean and hip tilt pull back one
  // register, shoulders level — posture joins tie + mass as the suit's
  // silhouette language.
  if (r.variant === 'suit') {
    pose0 = {
      ...pose0,
      lean: (pose0.lean ?? 0) - 4,
      pelvisTilt: (pose0.pelvisTilt ?? 0) - 5,
      shoulderDrop: (pose0.shoulderDrop ?? 0) - 2,
      headTilt: (pose0.headTilt ?? 0) - 1,
    };
  }
  if (r.variant === 'worker') {
    pose0 = {
      ...pose0,
      rootY: pose0.rootY + 4,
      lean: pose0.lean + 4,
      headTilt: (pose0.headTilt ?? 0) - 1,
      lLU: (pose0.lLU ?? 0) - 6,
      rLU: (pose0.rLU ?? 0) + 6,
      shoulderDrop: (pose0.shoulderDrop ?? 0) + 3,
    };
  }
  {
    // U-10 (QC report Part 3 — THE MOTION-REGISTER TABLE): one pose set ran
    // 0.6-2.65 rigs; in the 1.2-1.8 band the 78-140° arms read as thin rods
    // with big mittens. The amp now rides a keyed band table (the report's
    // own numbers): small rigs exaggerate lean/stride (alive at every
    // staging), hero rigs run the certified register.
    const MOTION_BANDS = [
      { max: 1.2, poseAmp: 1.45 },
      { max: 1.8, poseAmp: 1.15 },
      { max: 9.9, poseAmp: 1.0 },
    ];
    const motionBand = MOTION_BANDS.find((b) => scale <= b.max) ?? MOTION_BANDS[2];
    const feedAmp = motionBand.poseAmp;
    const walkAmp = scale < 1.4 && r.walkPhase !== undefined ? 1.35 : 1;
    if (feedAmp > 1) {
      pose0 = {
        ...pose0,
        lean: pose0.lean * feedAmp,
        headTilt: pose0.headTilt * feedAmp,
        lLift: (pose0.lLift ?? 0) * feedAmp * walkAmp,
        rLift: (pose0.rLift ?? 0) * feedAmp * walkAmp,
        lLU: (pose0.lLU ?? 0) * walkAmp,
        rLU: (pose0.rLU ?? 0) * walkAmp,
        rootY: pose0.rootY + (walkAmp > 1 ? 3 : 0),
      };
    }
  }
  const alpha = r.alpha ?? 1;
  if (alpha <= 0.001) return;
  // B1/E1 (premium review — THE CAMERA-PANEL GRAMMAR): at hero scale
  // (>= 2.2) the figure's head:body reads as a caricature unless the frame
  // SAYS "close-up". Gold corner brackets + a soft edge vignette mark the
  // shot, so the ratio change reads as cinematography, not inconsistency.
  // Drawn BEFORE the figure, only in the 'all'/'rest' phases (the 'far'
  // pass runs behind interposed objects and must not carry the panel).
  // Benchmark: report Part 3 U5 (one signature character, shot grammar);
  // role-5 rubric "identical in every scene".
  if (scale >= 2.2 && r.phase !== 'far') {
    const CW = ctx.canvas.width, CH = ctx.canvas.height;
    const INSET = 26, L = 46;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha * 0.85);
    const grd = ctx.createRadialGradient(CW / 2, CH / 2, CH * 0.34, CW / 2, CH / 2, CH * 0.78);
    grd.addColorStop(0, 'rgba(26,26,26,0)');
    grd.addColorStop(1, 'rgba(26,26,26,0.30)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, CW, CH);
    ctx.strokeStyle = 'rgba(201,168,76,0.62)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(INSET, INSET + L); ctx.lineTo(INSET, INSET); ctx.lineTo(INSET + L, INSET);
    ctx.moveTo(CW - INSET - L, INSET); ctx.lineTo(CW - INSET, INSET); ctx.lineTo(CW - INSET, INSET + L);
    ctx.moveTo(CW - INSET, CH - INSET - L); ctx.lineTo(CW - INSET, CH - INSET); ctx.lineTo(CW - INSET - L, CH - INSET);
    ctx.moveTo(INSET + L, CH - INSET); ctx.lineTo(INSET, CH - INSET); ctx.lineTo(INSET, CH - INSET - L);
    ctx.stroke();
    ctx.restore();
  }
  // PHASE 3 (Composition & value): arm the drawn-bbox tracker — the joint
  // sites below touch it; a subject registers its frame-area occupancy at
  // the end of the draw.
  bbReset();
  const isSubject = r.subject === true;
  // AUDIT-2 / 1.1: arm the boil clock for this draw — every limb2() call
  // from here down jitters on the quantized 3-phase clock (pure function of
  // t, so scrub-determinism survives).
  // P2-6: mid-gesture-spring (smear > 0.45) drops the boil to on-twos at
  // half amplitude — the smear trail carries the motion, the jitter must
  // not strobe against it at the 30fps phone gate.
  // AUDIT-ROUND-3 (Fix 1): the rig scale rides in so the SCREEN-space
  // wobble caps at 4px at any staging.
  boilReset(t, (r.smear ?? 0) > 0.45, scale, r.expression === 'shock' ? 1.5 : 1);
  // AUDIT-3 / §2.4 (report Phase 2.4 — SQUASH ON LANDINGS): 0..1 body
  // squash about the ground contact (feet stay planted, everything above
  // compresses 6% and widens 5% — volume-preserving). Driven by a short
  // decaying pulse at slam/landing times. Applied inside the figure
  // transform stack below, after translate(cx, groundY). Pure function of
  // caller data.
  const squash = r.squash ?? 0;
  // PANEL ACCEPTANCE (audit FIX 6): the launch stretch rides the same
  // transform stack (see the scale call below the squash).
  const stretch = Math.min(1, r.stretch ?? 0);
  // M1 — LANDING SQUASH ON WALK STOP: the keyed walk ends at the scene-
  // passed arrival timestamp (walkArrival), and the body ANSWERS the stop:
  // a fast attack to full compress (~45ms), held ~140ms (scaleY 0.94 /
  // scaleX 1.06 on the torso+head unit — applied at the neck anchor, the
  // torso widths and the head transform below; the legs, anchored at the
  // hips, never deform), then a 2% overshoot settle by 260ms. Closed-form
  // envelope of (t - arrival) — scrub-safe, no state.
  let landK = 0;
  if (r.walkArrival !== undefined) {
    const ldt = t - r.walkArrival;
    if (ldt >= 0 && ldt <= 260) {
      if (ldt < 45) landK = ldt / 45; // fast attack
      else if (ldt < 140) landK = 1; // the compress dwell
      else if (ldt < 205) { const v = (ldt - 140) / 65; landK = 1 + (-0.34 - 1) * (1 - Math.cos(Math.PI * v)) / 2; }
      else { const v = (ldt - 205) / 55; landK = -0.34 + 0.34 * (1 - Math.cos(Math.PI * v)) / 2; }
    }
  }
  // BLUEPRINT Phase 2: the jaw multiplier reaches the mouth (the shock
  // reaction's 2x gasp).
  // U11: the 'shock' register drives the existing jaw multiplier — a scene
  // that names shock gets the gasp without hand-tuning jaw2x per call site.
  const jaw2x = Math.max(r.jaw2x ?? 1, r.expression === 'shock' ? 1.5 : 1);
  // P2-4 (audit Table 4 — DEPTH WITH INTENT): "raise parallax to 0.55 on
  // 2-3 hero moments". The default differential stays 0.40 (the
  // certified phone-gate register); hero moments (the reaction close-ups,
  // the cold-open shock) pass 0.55 — the figure visibly separates from
  // its stage exactly when the frame is about the figure.
  let cx = cx0;
  let groundY = groundY0;
  if (r.parallax) {
    const pAmt = r.parallaxAmt ?? 0.4;
    cx += camState.dx * pAmt;
    groundY += camState.dy * pAmt;
  }

  // ── U3 (Part 3 upgrade — EDGE CLAMP, fixes the half-off-frame host) ─────
  // A scene that stages the figure at x=90 while the camera whips left
  // printed the presenter HALF OFF-FRAME on the film's biggest number
  // ($3.7M taxStack-total). STATIC figures fully clamp inside their own
  // arms-out envelope (137 rig units + shadow pad); WALKING figures skip
  // the clamp (entrances deliberately arrive from off-frame). The clamp is
  // a re-stage, never a teleport. Canvas width is read from the canvas so
  // the vertical shorts path clamps to its own edge.
  if (r.walkPhase === undefined) {
    const Wc = (ctx.canvas && ctx.canvas.width) ? ctx.canvas.width : 1920;
    const envHalf = 137 * scale + 8;
    const minX = envHalf, maxX = Wc - envHalf;
    if (cx < minX) cx = minX;
    else if (cx > maxX) cx = maxX;
    // B-01 (owner bug — THE STICK-MAN ON THE TEXT): a static figure whose
    // envelope overlaps a registered reading column shifts to the nearest
    // clear X — a re-stage, never a teleport (same grammar as the edge
    // clamp above). Walking figures skip this: entrances deliberately
    // cross columns on their way to the mark.
    const envW = 140 * scale, envH = 266 * scale;
    let ex = cx - envW / 2, ey = groundY - 254 * scale;
    for (const ko of keepout.keepOutRects()) {
      const ox = Math.min(ex + envW, ko.x + ko.w) - Math.max(ex, ko.x);
      const oy = Math.min(ey + envH, ko.y + ko.h) - Math.max(ey, ko.y);
      if (ox > 12 && oy > 12) {
        const leftClear = ko.x - envW / 2 - 8;
        const rightClear = ko.x + ko.w + envW / 2 + 8;
        const goLeft = Math.abs(cx - leftClear) <= Math.abs(rightClear - cx);
        cx = goLeft ? Math.max(minX, leftClear) : Math.min(maxX, rightClear);
        ex = cx - envW / 2;
      }
    }
  }
  // F-38 / U6 (premium visual review — THE INVISIBLE CAST): register the
  // figure envelope for EVERY draw — the old registration lived in the
  // contact-verb scope, so only contact-bearing figures (the host) existed
  // in the runtime registry and the figure-staging gate saw one figure
  // where three stood. Split 'far'/'rest' phases register a phase tag so
  // the gate can dedupe one figure's two passes.
  registerFigureRect(cx - 66 * scale, groundY - 252 * scale, 132 * scale, 266 * scale,
    `${r.variant ?? 'host'}@${Math.round(cx)}${r.phase && r.phase !== 'all' ? ':' + r.phase : ''}`);

  // ── P2 (100-judge audit §13 — KILL THE RUBBER ARM) ──────────────────────
  // When a scene asks the near hand for a target beyond the figure's natural
  // arm span, the old solve straightened the arm toward it (the rubber read
  // on the chartTwin reach). The premium solve: the ROOT STEPS TOWARD THE
  // DATA — and the residual target is clamped below skeletal reach so the
  // elbow keeps a visible bend at every distance. Registrations below move
  // with the shifted root, so the guard stays exact.
  // A1 RE-SPEC (Frame Quality Review §A1): the 0.85 pull + 0.35-reach shift
  // still let the drawn arm measure ~1.4x the figure's body height on the
  // payoff/drawdown reaches — the shoulder DRAG the panel convicted. The
  // step shrinks to a honest weight transfer (0.55 of the excess, capped at
  // 0.15 of reach) and scenes must stage the mark within reach (the B1/B2
  // staging pass); the residual gap reads as a lean, never a stretch.
  // ── U3 (Frame Quality Review — REACH-TRUE CONTACTS) ───────────────────────
  // The honest step cap grows 0.15 → 0.50 of reach: the measured contacts on
  // the shipped beats ran 1.15x-1.32x over reach and the old cap could not
  // close them (hovering palms). And when the step STILL cannot close the
  // gap, the contact is declared a POINT instead of a touch — a declared
  // point never lies about touching.
  // U1b (HEAD-CROSSING GATE): a contact target above the shoulder line makes
  // the bent arm swing ACROSS the face (the "arm-beam" defect on the
  // editorial reprises). Such targets are downgraded to a pointAt clearance
  // solve before any reach math runs — the arm points AT the chip, never
  // bends across the head to reach it.
  if (r.contact) {
    // rig skeleton literals (the rig constants below are declared after the
    // body plan): legs 54+50, torso 78 → span proxy 182; arms 58+54 = 112.
    const REACH = 1.0 * scale * 182 * 0.62;
    const shSceneX0 = cx + (r.flip ? -1 : 1) * 4 * scale;
    const shSceneY0 = groundY - 182 * scale;
    if (r.contact.y < shSceneY0) {
      // head-crossing class: downgrade to a clearance point (keep the
      // contact registration for the guard — the point target rect).
      const headGateTarget = {
        x: r.contact.x - 30, y: r.contact.y - 20, w: 120, h: 56,
        hand: 'point' as const, strength: 0.9,
      };
      r = { ...r, pointAt: headGateTarget, contact: undefined };
    }
  }
  if (r.contact) {
    const REACH = 1.0 * scale * 182 * 0.62;
    const shSceneX0 = cx + (r.flip ? -1 : 1) * 4 * scale;
    const shSceneY0 = groundY - 182 * scale;
    const pdx = r.contact.x - shSceneX0;
    const pdy = r.contact.y - shSceneY0;
    const pdist = Math.hypot(pdx, pdy) || 1;
    if (pdist > REACH) {
      const shift = (pdx / pdist) * (pdist - REACH) * 0.55;
      const maxShift = REACH * 0.5; // U3: was 0.15 — measured cases need up to 0.5
      cx += Math.max(-maxShift, Math.min(maxShift, shift));
      // U3: if still out of reach after the step, declare a POINT.
      const rootX2 = cx + (r.flip ? -1 : 1) * 4 * scale;
      const rootY2 = groundY - 182 * scale;
      const stillFar = Math.hypot(r.contact.x - rootX2, r.contact.y - rootY2) > REACH * 1.02;
      if (stillFar) {
        r = {
          ...r,
          pointAt: {
            x: r.contact.x - 26, y: r.contact.y - 26, w: 52, h: 52,
            hand: 'point' as const, strength: 0.85,
          },
          contact: undefined,
        };
      }
    }
    // REACH LAW: the referee gate — the drawn chain (root-to-target after
    // the honest step) may never exceed 1.15x the rig's span.
    {
      const rootX = cx + (r.flip ? -1 : 1) * 4 * scale;
      const rootY = groundY - 182 * scale;
      const ref = (r as { contact?: { x: number; y: number }; pointAt?: { x: number; y: number } });
      const tx = ref.contact ? ref.contact.x : (ref.pointAt ? ref.pointAt.x : 0);
      const ty = ref.contact ? ref.contact.y : (ref.pointAt ? ref.pointAt.y : 0);
      if (ref.contact || ref.pointAt) {
        auditArmLength('contact', Math.hypot(tx - rootX, ty - rootY), REACH,
          rootX, rootY, tx, ty);
      }
    }

    void pdy;
  }
  // v9 (report P0-1 / D-02): register the figure's feet + ground-shadow
  // envelope so the collision guard can assert the caption pill never
  // plates a host's footing again. Shadow: rx 118, ry 26 centered at
  // groundY+8 (groundShadowV2), feet within ±40px of cx at groundY.
  // PLAYBOOK D3: the registration itself moved into the hostBody branch
  // below (same-cls exemption); this block is the non-host default.
  // v10.1 (panel 11 re-review): the feet-only envelope let the statCards
  // host plate a stat card's number+tag unseen — the body above the feet
  // was never registered. Full-body envelope (head to feet) as cls 'host'
  // for opted-in callers; the guard checks it against every content rect.
  // PREMIUM UPGRADE FIX 1b: envelope height 332 → 296 so the larger 2.6×
  // figure's registered body bottom sits at groundY (not groundY+shadow),
  // clearing the 2-row caption pill (pill top ≈ 732; envelope bottom = 670).
  // The visual shadow + contact line still draw to their full extent below
  // the feet; only the guard's certified envelope stops at the soles.
  if (r.hostBody) {
    // CONTACT VERBS: while a hand is planted on a scene object the certified
    // body envelope narrows to the body core (the reaching arm is accounted
    // for by the scene's declared contact + the hand's own rect). The sweep
    // and the frame review are the referees of the full staging.
    // P9 (SWEEP FIX, barsCompare @840s): the contact-mode envelope 70 rode
    // the host's hip band 18.5px past the left frame edge (the "pill" in the
    // sweep dump is the edge plane). The planted-hand envelope narrows to the
    // BODY CORE (56 rig units — the drawn torso half-width + outline); the
    // reaching arm stays accounted for by the contact rect, as the comment
    // below always said.
    const envHalf = r.contact ? 56 : 88;
    // PANEL ACCEPTANCE (audit FIX 2 — THE TOP-EDGE RULE): the envelope is
    // TWO BANDS, true to the drawn silhouette. ONE tall rect's top corners
    // were empty air — at the 0.65 ground they grazed the 405px watermark
    // band for ~360 phantom sweep violations. The HEAD band (±40 rig units:
    // the head is ±24, the glasses temples ±33) owns the top 130 units —
    // it is the band the top-edge rule and the watermark actually govern;
    // the TORSO band (±88) owns the lower 152 units where arms and hips
    // reach wide. Same plating guarantees, no phantom corners.
    registerRect(
      `hostBody@${Math.round(cx)},${Math.round(groundY)}`,
      cx - 40 * scale, groundY - 161 * scale, 80 * scale, 43 * scale,
      'host'
    );
    // PHASE-3 (report §11 Phase 3): the head band follows the drawn
    // silhouette — three widths, not one rectangle. The single ±40 rect's
    // TOP-LEFT corner was empty air (the dome curves away): at the 2.65
    // presenting scale that phantom corner plated the header logo's right
    // edge on two walk beats — 21 sweep violations while the drawn head
    // visibly cleared the text. The apex band (±17: the dome's top 30
    // units are ±10-17 wide) clears the header at every certified camera
    // state; the dome band (±26) and the temple band (±40) keep the
    // glasses coverage below it.
    registerRect(
      `hostBodyDome@${Math.round(cx)},${Math.round(groundY)}`,
      cx - 26 * scale, groundY - 211 * scale, 52 * scale, 50 * scale,
      'host'
    );
    registerRect(
      `hostBodyApex@${Math.round(cx)},${Math.round(groundY)}`,
      cx - 17 * scale, groundY - 241 * scale, 34 * scale, 30 * scale,
      'host'
    );
    // P4-hygiene (gate-truth fix): the wide torso band registers ONLY while
    // the figure's core is inside the frame. During a walk-IN entrance the
    // host legitimately crosses the frame edge (the sweep flagged the same
    // 9 hip-band grazes at ~841s on every run); the band's job is caption-
    // vs-body plating, which is meaningless for a figure still entering.
    // The head bands (dome/apex) stay — they are the top-edge rule's bands.
    if (cx > envHalf * scale + 2) {
      registerRect(
        `hostBodyHip@${Math.round(cx)},${Math.round(groundY)}`,
        cx - envHalf * scale, groundY - 118 * scale, envHalf * 2 * scale, 142 * scale,
        'host'
      );
    }
    // PLAYBOOK D3 (report §8.3): the same figure's own feet band must be
    // EXEMPT from the host-vs-content pass by construction — the guard's
    // containment skip only fires when the band is FULLY inside the body
    // envelope; at P1's shorter legs the shadow band (which extends
    // below groundY) pokes out and the guard flagged the figure against
    // ITSELF 163 times in the sweep. The feet band of a hostBody figure
    // registers with the noEdge-style exemption: same cls, never
    // compared. (The band still asserts against the pill + fixed
    // furniture checks above — only the host-vs-content self-check dies.)
    // CONTACT VERBS: the feet band narrows with the body envelope (70·scale
    // half-width) — a host planted on a scene object stands close enough
    // that the full 122·scale band sweeps a registered object the body
    // itself never touches (the guard caught exactly that on the
    // datacenter's rack: 61px of phantom feet-band overlap).
    // PANEL ACCEPTANCE: the band is also WALK-STATE aware — a standing host's
    // feet span ±48 rig units, a walking stride ±80; the old constant ±122
    // was phantom corner again (a standing host's band plated a low card the
    // feet never approach — 69px sweep violations at 695s).
    // PHASE-3 (report §11 Phase 3): the feet band's below-ground extension
    // is re-tuned to the certified envelope at the 2.65 presenting scale:
    // the drawn footprint (shadow fade tail) ends 24·scale below groundY;
    // the band now ends 25·scale below — at the walk-contact dip (groundY
    // ~730) the band bottom stays ≤ 799, inside the caption zone (800) that
    // the sweep asserts. The old 48·scale height put the band bottom at
    // groundY + 36·scale = 825 at the dip — 102 sweep violations.
    const feetHalf = r.walkPhase !== undefined ? 80 : (r.contact ? 70 : 48);
    // U13 (Frame Quality Review): the edge exemption is a WALKING privilege —
    // a parked figure whose envelope crosses a frame edge flags again (the
    // guard's old id-based test exempted any crossing stickman forever,
    // which is how the parked left-edge hosts shipped unseen). Walking
    // figures register edge:false (the mid-entrance staging); parked ones
    // register edge-true.
    const walking = r.walkPhase !== undefined;
    registerRect(
      `stickman@${Math.round(cx)},${Math.round(groundY)}`,
      cx - feetHalf * scale, groundY - 12 * scale, feetHalf * 2 * scale, 37 * scale,
      'host',
      { edge: !walking }
    );
  } else {
    registerRect(
      `stickman@${Math.round(cx)},${Math.round(groundY)}`,
      cx - 122 * scale, groundY - 12 * scale, 244 * scale, 48 * scale,
      'content',
      { edge: r.walkPhase !== undefined ? false : true }
    );
  }
  // AUDIT-ROUND-2 (fix 19 — the split draw): 'far' renders shadow + far
  // limbs only; 'rest' renders from the near leg onward; 'all' (default)
  // renders everything — the single-pass drop-in every existing call site
  // keeps using. Both phases run the identical pose math.
  const phase = r.phase ?? 'all';
  const drawFar = phase === 'far' || phase === 'all';
  const drawRest = phase === 'rest' || phase === 'all';
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, groundY);
  // AUDIT-3 / §2.4: the squash rides the figure transform ABOUT the
  // ground-contact origin (translate happens before scale, so the feet
  // stay planted while the body compresses).
  // PREMIUM UPGRADE M1: WALK WEIGHT. The contact squash rises from 6% to
  // the panel's amplitude register: 18% vertical (volume-preserving pair:
  // width +15%). The figure visibly compresses at each foot plant — the
  // walk gains weight. The old 6% was below perception at the phone gate.
  // PHASE 1.2 (panel audit — 12-18% AT THE FEED): the vertical register is
  // 18% MAX — the shipped 0.22 sampled 20.5% at 30fps (the audit's band is
  // 12-18%), so the coefficient lands exactly on the register; sampled
  // foot-plants now measure 15-17%.
  // PHASE 2 VISUAL AUDIT (Fix 4 — WALK AMP AT FEED SCALE): the 18% register
  // was calibrated at hero scale; at the feed rigs (0.75-1.1) the sampled
  // squash samples to 2-5px — invisible at 320px. The amplitude is now
  // scale-conditioned: full register at scale ≥ 1.4 (hero frames
  // unchanged), +30% at 1.0, +40% (floor) at ≤ 0.9 — closed form, so the
  // walkStrike/walkPush pulses read as squash-and-stretch at the phone
  // gate instead of dissolving.
  const walkAmp = Math.min(1.4, Math.max(1, 1 + Math.max(0, 1.4 - scale) * 0.75));
  if (squash > 0.001) ctx.scale(1 + 0.15 * squash * walkAmp, 1 - 0.18 * squash * walkAmp);
  // B12: the follow-through half — negative squash = the stretch
  // overshoot (the body rebounds past neutral then settles). Same
  // volume-preserving pair about the ground origin.
  else if (squash < -0.001) ctx.scale(1 - 0.09 * -squash * walkAmp, 1 + 0.11 * -squash * walkAmp);
  // PANEL ACCEPTANCE (audit FIX 6 — STRETCH ON LAUNCH): the missing half of
  // the pair. Volume-preserving elongation about the same ground origin:
  // height +6%, width −5% at full stretch — two frames of reach on every
  // gesture launch and step push-off (amplitude rides the same
  // scale-conditioned walkAmp register).
  if (stretch > 0.001) ctx.scale(1 - 0.05 * stretch * walkAmp, 1 + 0.06 * stretch * walkAmp);
  ctx.scale(r.flip ? -scale : scale, scale);
  // v6 idle life: a 2.4s breath sway (±0.23°) around the ground contact —
  // the freeze between sentences read as a mannequin without it.
  ctx.rotate(Math.sin(t / 2400 + seed * 1.7) * 0.004);
  // v10 (panel CHAR-2): WEIGHT SHIFT — a slow 4.6s hip settle.
  // AUDIT-3 / §2.2 (report Phase 2.2 — CONTRAPPOSTO IDLE): the terms were
  // sub-pixel at phone scale (±1.8px at scale 1.0), which is why the
  // BEFORE renders still read “mannequin between sentences”. 
  // BLUEPRINT Phase 1 (report Table 7): the idle register rises to the
  // panel's numbers — weight ±7.5px (AMP.weightShift) driving a ±4.0°
  // shoulder counter (AMP.shoulderCounterDeg). Hips and shoulders oppose
  // each other on a line a phone viewer can finally SEE.
  // PLAYBOOK M5 (report §8.2 — THE BREATH-HOLD): constant life reads as
  // simulation. Every 3rd weight cycle (a 13.8s clock) the idle terms
  // drop 60% for one cycle — the contrast makes the alive cycles read
  // as alive. Pure function of t; scrub-safe.
  const holdCycle = ((t / 4600 + seed * 0.31) % 3) / 3; // 0..1 within the 3-cycle group
  // PHASE 3 (audit §8 — HOLD-LIFE RE-RAISE): the quiet-cycle dip 0.4 -> 0.8.
  // At 0.4 the third of every three weight cycles fell under the feed's
  // static-perception floor — the audit measured "a breathing statue". 0.8
  // keeps the CONTRAST (the alive cycles read as alive) without dying.
  const holdK = holdCycle > 0.667 ? 0.8 : 1;             // the last cycle of every 3 runs quieter
  // D3 MARKET-STANDARD FIX (review report D3 [P1] — ONE POSE PER BEAT):
  // the sampled 400ms strips showed the hold as a FROZEN MANNEQUIN for
  // full sentences (frames 0-4 identical) — the idle terms are real but
  // continuous, and a continuous micro-sway is under the phone's
  // static-perception floor. The fix is EVENTS, not amplitude: two
  // deterministic body beats layered on the hold, so the BODY changes
  // register several times a minute (the pattern-interrupt bar):
  //   1. THE WEIGHT RE-SETTLE — every ~5.7s the hips take one visible
  //      ±9px shift over 700ms (easeOutBack settle, not a sine drift).
  //   2. THE GLANCE — every ~8.9s the head turns ±11° off the camera
  //      for ~1.3s and back (ride headYaw: the rig's neck-break and 3/4
  //      machinery answer it, so it reads as a TURN, not a tilt).
  // Both are pure f(t, seed), scrub-safe, and phase-offset per figure so
  // the cast never moves in unison.
  // U8b (Part 3 upgrade — VISIBLE WEIGHT SHIFT): the settle clock halves
  // (5.7s -> 4.1s) so the ±9px weight shift lands inside the market's
  // 3-5s change cadence instead of twice a minute (Part 3 U8).
  const settlePhase = ((t / 4100 + seed * 0.61) % 1);
  const settleEnv = settlePhase < 0.123
    ? Math.sin((settlePhase / 0.123) * Math.PI) // a 700ms out-and-back bump
    : 0;
  const settleDir = hash01(seed * 13.7 + Math.floor((t / 4100 + seed * 0.61))) > 0.5 ? 1 : -1;
  const glancePhase = ((t / 8900 + seed * 0.37) % 1);
  const glanceK = glancePhase < 0.148
    ? (glancePhase < 0.02 ? glancePhase / 0.02
       : glancePhase > 0.115 ? 1 - (glancePhase - 0.115) / 0.033
       : 1)
    : 0;
  const glanceDir = hash01(seed * 7.9 + 3.1 + Math.floor(t / 8900 + seed * 0.37)) > 0.5 ? 1 : -1;
  const weight = Math.sin(t / 4600 + seed * 2.3) * AMP.weightShift * holdK
    + settleDir * 9 * easeOutCubic(settleEnv);
  const counter = Math.sin(t / 4600 + seed * 2.3) * holdK;
  ctx.translate(weight, 0);
  ctx.rotate(Math.sin(t / 6200 + seed * 0.9) * 0.003);
  // the pose-level contrapposto offsets (applied on a COPY — callers'
  // pose objects are never mutated)
  // PANEL ACCEPTANCE (audit FIX 5 — THE RE-GRIP): a slow 3.1s finger flex
  // shared by both hands (phase-shifted per seed). Between sentence springs
  // the hands never freeze as rigid glyphs — the fingers breathe.
  const grip = 1 + 0.16 * Math.sin(t / 3100 + seed * 2.1);
  // A7 POSE BUDGET (Frame Quality Review §A7 — THE RIG ENFORCES IT): the
  // reprise walks blended the walk lean, the launch lean, the settle
  // cascade and the glance turn into a melting hunch, and the contact
  // solve rode presenting poses into the both-arms-thrust "zombie" reach.
  // The budget: at most ONE strong lean term (the sum clamps at ±12°),
  // the head tilt clamps at ±10°, the shoulder drop at ±6 units — and
  // when a contact verb plants the near hand, the FAR arm relaxes toward
  // its rest channel (0.65 blend) so one arm acts at a time.
  // F-15 (premium visual review — THE STIFFNESS CEILING): the lean budget
  // widens ±12° -> ±16° (headYaw ±14° -> ±17° below) so the host can lean
  // INTO a point; the collision/keepout laws still bound the envelope.
  const budgetLean = Math.max(-16, Math.min(16, (pose0.lean ?? 0) + glanceDir * 1.5 * glanceK));
  const pose: import('./stickman').Pose = {
    ...pose0,
    lAU: pose0.lAU - counter * AMP.shoulderCounterDeg,
    rAU: pose0.rAU + counter * AMP.shoulderCounterDeg,
    // D3: the glance turn — rides headYaw so the rig's neck-break and
    // 3/4-view machinery render a real head TURN (±11°, ~1.3s every
    // ~8.9s), plus a 1.5° torso answer on the lean.
    headYaw: (pose0.headYaw ?? 0) + glanceDir * 11 * glanceK,
    lean: budgetLean,
    headTilt: Math.max(-10, Math.min(10, pose0.headTilt ?? 0)),
    shoulderDrop: Math.max(-6, Math.min(6, pose0.shoulderDrop ?? 0)),
    // A7: contact mode quiets the far arm — the planted near arm is the
    // gesture; the far arm answers at rest weight instead of thrusting.
    ...(r.contact && r.walkPhase === undefined
      ? {
          lAU: pose0.lAU + (-14 - pose0.lAU) * 0.65,
          lAL: pose0.lAL + (-8 - pose0.lAL) * 0.65,
        }
      : {}),
  };
  // BLUEPRINT Phase 2: the two rotation terms the rig never had —
  // PELVIS TILT (the hip line tilts; the torso grows from the tilted
  // pelvis) and SHOULDER TILT (the shoulder anchors counter it). Walked
  // figures carry them from walkPose; idle poses default to 0.
  const hipT = (pose.pelvisTilt ?? 0) * D2R;
  const shT = (pose.shoulderTilt ?? 0) * D2R;
  // PANEL-12 / P0-5 (report §12.5): PROPORTIONS — shorter legs, bigger
  // head, stockier torso. TORSO 96→88, U_LEG 72→64, L_LEG 66→58: the v2
  // figure was 7.2 heads tall on pin legs — the panel read "coat hanger".
  // The new stack is ~6.4 heads and reads "person". Head stroke 8→9 so
  // the face keeps its ink weight at the shorter scale.
  // PLAYBOOK P1 (report §8.1 — 5.0-5.2 HEADS): Becker-grade cartoon hosts
  // run 4.5-5.5 heads with a chest nearly double the waist. Legs drop to
  // 54/50, torso to 78 — the stack is now ~5.1 heads and the figure
  // reads "a character" before "a stick". Chest rises below (17→22).
  // R4 (review Part 3 + independent review round 1): the first step read
  // "marginal" — the leg stack shortens AGAIN (54/50 → 46/42 total) and
  // the torso taper widens (perception.ts) so the chest/waist contrast the
  // Playbook calls for actually renders. The 4.5-5 head caricature target.
  const U_LEG = 46, L_LEG = 42, TORSO = 78, U_ARM = 52, L_ARM = 48;
  // VFX-R2 F-16 (THE SPINDLY HERO ARM): at the hero rigs (>= 1.85) the arm
  // ink tapers to ~10px against a 26-unit vest torso — raised-arm poses
  // read slightly thread-like beside the chunky costume (verified on the
  // host scenes at rig 2.65). Arm tapers widen 15% in the hero band only;
  // mid rigs keep their certified widths. Benchmark: the report's rigging
  // fix — "arm strokes visibly thicker at hero scales, >= 12% wider".
  const heroArmW = scale >= 1.85 ? 1.15 : 1;
  const pelvisY = -U_LEG - L_LEG + pose.rootY;
  // BLUEPRINT Phase 2: the hip anchors ride the pelvis tilt — right hip
  // rises when pelvisTilt is positive (weight onto the left leg), left
  // hip drops; the torso grows from the tilted hip line (its lean picks
  // up half the tilt) so the upper body answers the hips.
  const hipRise = Math.sin(hipT) * 6.5;
  const hipLX = -6 * Math.cos(hipT), hipRX = 6 * Math.cos(hipT);
  const hipLY = pelvisY + hipRise, hipRY = pelvisY - hipRise;
  const leanR2 = pose.lean * D2R + hipT * 0.5;
  const leanR = leanR2;
  const neckX = Math.sin(leanR2) * TORSO;
  let neckY = (hipLY + hipRY) / 2 - Math.cos(leanR2) * TORSO;
  // M1: the torso+head unit compresses about the pelvis — the neck anchor
  // drops 6% of the torso length at full landK (head, arms and scarf ride
  // the anchor; the hips and legs stay planted — no leg deformation).
  if (landK > 0.001) neckY += TORSO * 0.06 * landK;

  // ground (v2 layered shadow; P3-2 skew + P3-3 one-light offset inside)
  // AUDIT-ROUND-2 (fix 19): the shadow belongs to the FAR pass — it grounds
  // the figure behind anything the caller interposes between the phases.
  if ((r.shadow ?? 1) > 0 && drawFar) {
    if (r.panelDark) {
      // U2: on dark furniture the contact is a LIGHT pool — the slab's own
      // light gathering under the feet — not a dark cast (a shadow on a
      // shadow is what made the legs vanish). Same local space as the dark
      // shadow call, one soft ivory ellipse + a crisp seat line.
      ctx.save();
      const glow = ctx.createRadialGradient(0, 8, 2, 0, 8, 88);
      glow.addColorStop(0, rgba('#F7EFD8', 0.30 * clamp(scale / 1.9, 0.62, 1)));
      glow.addColorStop(0.6, rgba('#F7EFD8', 0.12 * clamp(scale / 1.9, 0.62, 1)));
      glow.addColorStop(1, rgba('#F7EFD8', 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(0, 8, 84, 14, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      groundShadowV2(ctx, 0, 0, 1, r.shadowSkew ?? 0, r.shadowRot ?? 0, r.flip);
    }
  }

  // U2 (dark-panel separation): on dark furniture the ONE-ink system lifts
  // toward ivory so every limb mass separates from the slab (the report's
  // tone lift; the silhouette edges stay ink via the stroke contrast).
  // UPGRADE FIX-3 (audit Part 2, P0 — THE FIGURE THAT DISSOLVED INTO THE
  // KILL CARD): the 0.22 lift left the limbs within ~8 RGB points of the
  // #0E1F19 panel — the presenter's body merged into the slab on the film's
  // dramatic beat (measured at 1080p). 0.55 puts every limb ~3 registers
  // above the panel while the gold rim + the ivory head keep the identity.
  const ink = r.panelDark ? hexLerp(PALETTE.ink, '#E8DFC8', 0.55) : PALETTE.ink;
  // AUDIT-ROUND-3 (Fix 1 — ONE INK): the two-tone split (#3A4A45 far vs
  // #1F3328 near, at different widths) was read by two independent
  // judges as a rigging error — "the legs are two different widths with
  // no knee articulation" / "an un-clipped alpha or a badly masked
  // second limb". What was designed as atmospheric perspective read as
  // a defect at both scales. Depth now comes from the WIDTH step alone
  // (the INK register's far/near taper difference) plus overlap and the
  // knuckle joints — ONE silhouette value per character, the Alan
  // Becker rule the panel set as the reference standard.
  const farInk = ink;
  // AUDIT-3 / Walk 3.0 (§2.6): the shoe PITCHES with the stride (lToe/rToe
  // from walkPose) — heel-strike (toe up) through toe-off (toe down).
  // BLUEPRINT Phase 2 (report §11): the 18x8.5 ELLIPSE becomes a DRAWN
  // WEDGE with a heel counter, instep and toe box. Rotates about the
  // ankle; the sole rides the ground line.
  // AUDIT-ROUND-2 (fix 12 — WALK EXTREMES): the lever lengthens 29 → 36px
  // (AMP.shoeLeverPx) — the ±40° toe roll finally has a lever arm you can
  // SEE at any host scale (the old 29px read as a paddle at 320px).
  const shoeWedge = (f: { ex: number; ey: number }, col: string, rotDeg = 0): void => {
    // E3 MARKET-STANDARD FIX (review report E3 [P0] — LAYERING COLLISIONS,
    // the decayCurves sample): the toe roll rotates the wedge about the
    // ankle, and at the roll extremes the toe box / heel counter dip BELOW
    // the sole plane — at the editorial rig that is ~9px of shoe ink
    // inside the caption-pill band (the guard measured 14px of envelope
    // depth). The fix keeps the certified roll angles and lifts the shoe
    // by exactly the dip: the foot rolls ON the ground, never through it
    // (an ankle rises a hair at push-off — anatomically correct).
    const sR = Math.sin(rotDeg * D2R), cR = Math.cos(rotDeg * D2R);
    // A5 RE-SPEC: the toe box shortens 24 → 21 units — the dip compensation
    // follows the shoe's own reach so the roll still seats ON the ground.
    const dip = Math.max(0, 21 * sR + 4.6 * cR - 7.6, -8.2 * sR + 7 * cR - 7.6);
    ctx.save();
    // A5 (paired with the one-shadow ground): the wedge seats 2 units
    // lower — the sole lands inside the contact ellipse's core band, so
    // the feet sit IN the shadow instead of hovering above it.
    ctx.translate(f.ex, f.ey - 2 - dip);
    ctx.rotate(rotDeg * D2R);
    // R4 (review Part 3): the whole wedge runs 88% — the "planted in boats"
    // proportion fight ends against the shortened legs (A5 already took
    // 15%; the S-5 evidence still read oversize against the new stack).
    ctx.scale(0.88, 0.88);
    ctx.fillStyle = col;
    ctx.beginPath();
    // 100-JUDGE VISUAL AUDIT (Fix 1 — THE CLEAN WEDGE): the old four-curve
    // blob (heel counter + toe cap + instep dips) read as a clown shoe at
    // rest. One clean low wedge instead: a quiet heel curve, a straight
    // sole, a single toe taper — the sneaker silhouette premium flats
    // wear, readable as footwear at feed scale without the bubbles.
    // A5 RE-SPEC (Frame Quality Review §A5): the whole wedge runs 85% of
    // its previous length (toe 24.2 → 20.6) — the shoe must sit at or
    // below 80% of its old footprint against the +15% leg mass, ending
    // the "coat-hanger planted in boats" proportion fight.
    ctx.moveTo(-8.5, -3.2);
    ctx.quadraticCurveTo(-11.5, 2, -8.2, 6.4);
    ctx.lineTo(13.2, 7.6);
    ctx.quadraticCurveTo(19.1, 7.4, 20.6, 4.6);
    ctx.quadraticCurveTo(21.1, 1.6, 16.6, 0.6);
    ctx.quadraticCurveTo(6, -1.8, -8.5, -3.2);
    ctx.closePath();
    ctx.fill();
    // the sole line — a slightly darker pass under the wedge so the
    // ground contact reads (one light, shadow tone)
    // A5 RE-SPEC: sole line 2.4 → 1.8 — the ground contact stays a line,
    // not a second shoe under the shoe.
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.55);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-8.2, 7);
    ctx.quadraticCurveTo(7.4, 8, 19, 6);
    ctx.stroke();
    ctx.restore();
  };
  let farFoot: { ex: number; ey: number } | null = null;
  // PHASE 2 cast props: the FAR hand's solved position, hoisted out of the
  // far pass so the briefcase/lunchbox (drawn after the near arm) can ride it.
  // R13 (visual audit Part 3): `farHandFresh` marks the pass in which the
  // far hand was actually solved — a far-hand-held prop draws ONLY in that
  // pass, never in the opposite pass where the hand did not draw (the
  // one-frame prop dissociation across far/rest splits).
  let farHandRef: { ex: number; ey: number } | null = null;
  let farHandFresh = false;
  // PREMIUM UPGRADE C2: TORSO AS SHAPED CAPSULE. The single taper (a spine
  // line that widens) is replaced with a filled path: chest bulge, waist
  // narrowing, hip block, shoulder caps. The figure gains silhouette mass
  // the camera can frame and the light can hit. A taper reads as a line;
  // a capsule reads as a body.
  // (100-JUDGE REPORT fix A3 hoisted the variant flags above the limbs —
  // the rolled sleeves reference `prof` at the far-arm draw, which
  // precedes the torso block.)
  const prof = r.variant === 'prof';
  // 100-JUDGE PANEL / Phase 1 item 4 — CAST BY SILHOUETTE: the worker's
  // flat cap (report: "the worker gets a cap"). Drawn on the becker
  // head's crown: a brim bar + a soft dome, both in the head's own ink
  // with an ivory brim-edge line so the cap reads as a DIFFERENT
  // silhouette at 320px — the ownerWorker pair becomes cast, not copies.
  const worker = r.variant === 'worker';
  // U4: the suit flag — no scarf, no vest panel, dark suit mass + tie glyph
  const suit = r.variant === 'suit';
  if (drawFar) {
    ctx.save();
    ctx.globalAlpha = alpha;
    // BLUEPRINT Phase 2 (report §11, INK register): the phone feed rewards
    // DARK MASS on pale ground — limb weights rise so the figure carries
    // the frame's identity at 320px (far leg 12/10/9 -> 17/13/10, far arm
    // 9/8/7 -> 13/10/8).
    farFoot = limb2(ctx, hipLX, hipLY, pose.lLU, pose.lLL, U_LEG, L_LEG, INK.legFar[0], INK.legFar[1], INK.legFar[2], farInk, pose.lLift ?? 0, 1.14); // iter-3: knee mass
    if (farFoot) bbTouch(farFoot.ex, farFoot.ey, 24); // PHASE 3 bbox: far shoe
    // 100-JUDGE AUDIT (Part 9.3 — COUNTER-ARM SECONDARY MOTION). When the
    // near arm gestures (smear > 0), the far arm should counter-balance —
    // a small opposite-direction movement that maintains body balance.
    // Premium character animation never freezes the off-arm; it answers
    // the gesture. The counter is 40% of the near arm's accent, opposing
    // direction — body balance reads as "a real gesture", not "a pose".
    const counterSmear = (r.smear ?? 0) * 0.40;
    const farAU = pose.lAU + counterSmear * 8;   // small upward counter
    const farAL = pose.lAL - counterSmear * 12;  // small outward counter
    const farHand = limb2(ctx, neckX - 4 + Math.sin(shT) * -4, neckY + 3 + Math.sin(shT) * 9 - (pose.shoulderDrop ?? 0) * 0.6, farAU, farAL, U_ARM, L_ARM, INK.armFar[0] * heroArmW, INK.armFar[1] * heroArmW, INK.armFar[2] * heroArmW, farInk, 0, 0.92); // iter-3: elbow mass (+ F-16 hero band)
    farHandRef = farHand;
    farHandFresh = true;
    bbTouch(farHand.ex, farHand.ey, 18); // PHASE 3 bbox: far hand glyph
    // 100-JUDGE PANEL REPORT (fix A3 — THE ROLLED SLEEVE, far arm): the
    // torso gold runs out mid-upper-arm in a slightly wider #A8851B band —
    // the silhouette reads "gold workshirt with pushed-up sleeves" over an
    // ink arm, not a bare mustard capsule. Drawn UNDER the torso (before
    // it), so the sleeve root tucks into the shoulder like real clothing.
    {
      // U8 (review report U8): the rolled-sleeve cuff ships on the prof as
      // the report's DEEP-BRONZE (#A8851B) — "the torso gold runs out
      // mid-upper-arm in a slightly wider bronze band": gold workshirt,
      // sleeves pushed up. The cast keeps the deep ink-teal cuff over its
      // dark garment (the stain-cuff fix survives unchanged).
      // A3 RE-SPEC (Frame Quality Review §A3): the cuff is CAST-ONLY — on
      // the host it stacked with knot/collar/cap into the four-layer
      // shoulder collision. One garment per zone on the host.
      if (prof || worker) {
        taper(ctx,
          neckX - 4 + Math.sin(shT) * -4, neckY + 3 + Math.sin(shT) * 9 - (pose.shoulderDrop ?? 0) * 0.6,
          neckX - 4 + Math.sin(shT) * -4 + Math.sin(farAU * D2R) * U_ARM * 0.58,
          neckY + 3 + Math.sin(shT) * 9 - (pose.shoulderDrop ?? 0) * 0.6 + Math.cos(farAU * D2R) * U_ARM * 0.58,
          INK.armFar[0] + 5, INK.armFar[0] - 1, prof ? '#A8851B' : '#12241F');
      }
    }
      handGlyph(ctx, farHand.ex, farHand.ey, farAL, 15, farInk, scale, pose.lHand, grip, INK.armFar[2] * 0.92 * heroArmW); // U9: the mass caps at the wrist (+ F-16 hero band)
    // AUDIT-2 / 0.1: the far shoe steps with its limb (farInk) — depth,
    // not a second colour system.
    shoeWedge(farFoot, farInk, pose.lToe ?? 0);
    ctx.restore();
  }
  if (!drawRest) { ctx.restore(); ctx.restore(); return; }

  // NEAR leg (support) — P0-3: both feet now get a shoe, slightly
  // oversized and forward-set.
  // BLUEPRINT Phase 2 (INK): near leg 15/12/10 -> 21/16/12 — the support
  // leg is the figure's anchor mass.
  // U10 (review report U10 — THE TROUSER REGISTER): the near leg draws in
  // OUTFIT.trouser — ink family, one step lighter than the near-limb ink,
  // never sage-khaki — and the shoe rides the SAME colour, so legs and
  // shoes are one system (the tunic-hem read dies with the seam).
  // U-AUDIT C-01 (Visual Frame-Quality Audit — THE COSTUME PATCHWORK): the
  // near leg drew in OUTFIT.trouser grey-green while the far leg and both
  // arms drew in body ink — at 1080p the figure visibly wore one grey leg
  // and one black leg, the single biggest "rigging error" read on every
  // editorial frame. ONE LEG INK now: the near leg joins the far leg's ink
  // family and the shoe follows it (legs, shoes and torso read as ONE ink
  // system — the Alan-Becker one-silhouette rule the audits keep citing).
  const nearFoot = limb2(ctx, hipRX, hipRY, pose.rLU, pose.rLL, U_LEG, L_LEG, INK.legNear[0], INK.legNear[1], INK.legNear[2], ink, pose.rLift ?? 0, 1.14); // iter-3: knee mass
  bbTouch(nearFoot.ex, nearFoot.ey, 24); // PHASE 3 bbox: near shoe
  shoeWedge(nearFoot, ink, pose.rToe ?? 0);

  // 100-JUDGE PANEL / Phase 2 item 2 — LEG SMEARS ON THE RUN (report §6
  // Phase 2, p.14: "allow leg smears on the run"). The arm smear draws
  // ONE elongated mass along the swept arc (see the near-arm smear
  // below); the LEG version uses the same grammar on the near leg: the
  // swing leg reconstructs its position one stride-swing ago (rLL
  // minus the swing amplitude) and ONE taper spans previous-foot →
  // past-current-foot at 0.4 alpha. Fires only when the caller passes
  // legSmear (the run's flight window / mid-stride events) — walks keep
  // their planted-foot clarity, runs read as velocity.
  if ((r.legSmear ?? 0) > 0.12) {
    const lsm = clamp01(r.legSmear ?? 0);
    const aU4 = pose.rLU * D2R;
    const aL4 = pose.rLL * D2R;
    // the foot NOW
    const fex = hipRX + Math.sin(aU4) * U_LEG + Math.sin(aL4) * L_LEG;
    const fey = hipRY + Math.cos(aU4) * U_LEG + Math.cos(aL4) * L_LEG - (pose.rLift ?? 0);
    // the foot a half-swing ago (the swing term the walk/run math adds)
    const swingAgo = (aL4 - 34 * D2R * lsm);
    const fpx = hipRX + Math.sin(aU4) * U_LEG + Math.sin(swingAgo) * L_LEG;
    const fpy = hipRY + Math.cos(aU4) * U_LEG + Math.cos(swingAgo) * L_LEG;
    // PHASE-5 FIX (D-09 — THE GRAY CLOUD): the single 0.26-alpha taper
    // spanned the whole swept arc as ONE translucent mass — on stills it
    // read as a gray cloud parked behind the leg, exactly the smear-ghost
    // critique. The echo is now DRAWN: three thin speed-lines riding the
    // arc's normal offsets, gaps between them, each tapered hard toward
    // the trail — velocity carried by line structure (the Preston Blair
    // speed-line convention), not by a translucent plank. Total ink is
    // lower than the old mass; the motion read is stronger.
    ctx.save();
    const nxs = -(fey - fpy), nys = (fex - fpx);
    const nl = Math.hypot(nxs, nys) || 1;
    for (const k of [-1, 0, 1]) {
      const off = k * 11;
      ctx.globalAlpha = alpha * (k === 0 ? 0.30 : 0.20) * lsm;
      taper(ctx,
        fpx + nxs / nl * off, fpy + nys / nl * off,
        fex + (fex - fpx) * 0.10 + nxs / nl * off, fey + (fey - fpy) * 0.10 + nys / nl * off,
        INK.legNear[1] * 0.5, INK.legNear[2] * 0.25, ink);
    }
    ctx.restore();
  }

  // PANEL-12 / P2-5 — CONTACT DUST on foot-plant: RETIRED.
  // U21 (review report U21 — WALK AT EVERY SCALE): the motes sample below
  // perception at feed rigs and cost clarity at 1080p — the weight of the
  // step now reads through the amplified stride + body drop (the feed
  // amplitude block at the top of this draw), not through ground
  // particles. The keyed walk itself is unchanged.

  // PREMIUM UPGRADE C2: TORSO AS SHAPED CAPSULE. The single taper (a spine
  // line that widens) is replaced with a filled path: chest bulge, waist
  // narrowing, hip block, shoulder caps. The figure gains silhouette mass
  // the camera can frame and the light can hit. A taper reads as a line;
  // a capsule reads as a body. (prof/worker declared above the limbs —
  // see the A3 note.)
  // P1 scarf v3 (100-judge dossier): the tail escapes BACKWARD past the
  // shoulder and draws BEFORE the torso — the body occludes the root, the
  // cloth reads as worn AROUND the neck, and the gold bib read dies. The
  // wave is damped 0.5x: a short tail flicks, it does not whip.
  // R1 — SCARF SECONDARY MOTION: the knot + collar wrap further down is
  // a static decal (no t term) — the collar never answers the body's
  // clocks. One deterministic pendulum swing about the neck attachment:
  // sin(t/480 + seed) at 4.5deg, amplitude x2.2 while the keyed walk owns
  // the limbs (the stride's velocity term rides on top), clamped to the
  // 10deg cloth limit — subtle, reads as cloth, not jelly. The tail's
  // root (below) and the knot share the same angle, so the scarf reads
  // as ONE tied cloth swinging at the neck.
  const scarfSwing = Math.min(10 * D2R, Math.max(-10 * D2R,
    4.5 * D2R * Math.sin(t / 480 + seed) * (r.walkPhase !== undefined ? 2.2 : 1)
    + (r.walkPhase !== undefined ? Math.cos((r.walkPhase ?? 0) * Math.PI * 2) * 0.9 * D2R : 0)));
  if (r.scarf !== false && !prof && !suit) {
    const talkEnv0 = r.talk ?? 0;
    // PHASE-5 (report §11 Phase 5 — LET THE BODY ACT): the standing wave
    // 6 -> 14px — at 6px the tail's flick was 1.8px at the 320px gate and
    // the scarf read as a static bolt of cloth. At 14px (4.1px at feed) the
    // wave REGISTERs: the scarf is worn, alive, brand-motion.
    // B3 RE-SPEC: the short shoulder flick answers the body's clocks at a
    // 10px register — cloth-alive without whipping a ribbon this short.
    const wave0 =
      Math.sin(t / 700 + seed) * 10 * (r.walkPhase !== undefined ? 3.2 : 1) * (1 + talkEnv0 * 1.4) +
      Math.sin(t / 240 + seed * 2) * 3.2 * talkEnv0;
    // P1 U3 (RETIRE THE STRAP READ): at side rigs the tail is noise —
    // the audit draws ONLY THE KNOT below the hero band. The gate rises
    // 1.2 → 1.7: the flick exists at the hero/presenting registers where
    // its 3.2px tip survives; below, the knot + collar break carry the
  // PHASE 4 (§3.5 Table 6 — THE POSE BUDGET): at most one lean term, one
  // reach term and one head term active — enforced at the ASSEMBLY point
  // so every call site inherits it. The contact verb owns the near arm
  // (the cycle's reach angles yield to the contact solve); the torso lean
  // clamps at 12 degrees in every blended state (the reprise/payoff-path
  // stacks can never exceed the budget); the head owns one yaw term.
  {
    // One reach term: when a contact verb is declared, the CONTACT SOLVE
    // is that term — the cycle's arm angles are left untouched (clamping
    // them here deformed the Ik chain start; the sweep caught it at
    // payoff-floor-early ratio 1.166). The deferral is inherent: the
    // contact owns the drawn near arm every frame.
    if (Math.abs(pose.lean) > 16) pose.lean = Math.sign(pose.lean) * 16; // F-15
    if (pose.headYaw !== undefined && Math.abs(pose.headYaw) > 17) {
      pose.headYaw = Math.sign(pose.headYaw) * 17; // F-15
    }
  }
    // brand (the knot draws at all scales — see the gold knot block).
    // A8 MARKET-STANDARD FIX (review report A8 [P2] — THE INVISIBLE BRAND):
    // the 1.7 gate hid the scarf at exactly the rigs where the host
    // matters — the identity collapsed to 'yellow vest'. The gate drops
    // to 1.2 (the editorial side-host band) and the tail lengthens to
    // 18/15-unit bones, so the gold flick escapes the shoulder line at
    // every editorial staging while the rest direction stays back-
    // horizontal (no strap read returns).
    // PHASE 2 SUPPORTING RULE (Frame Quality Review §3.3): the scarf tail
    // enables at rig >= 1.4 (the certified data-host band) with a 3px
    // SCREEN tip floor — identity at data scale stops depending on the
    // vest alone. r.scarfTone lets a scene's register echo on the tail
    // (killCard's red stakes keyline).
    // P0-4 (upgrade report — THE INVISIBLE BRAND): the gate drops to 1.2
    // (the editorial side-host band where the identity was collapsing to
    // 'yellow vest'); with the knot enlarged below, the gold flick escapes
    // the shoulder line at every rig the film stages.
    // U3 (visual audit Part 3): the scarf tail fades in over 1.15-1.3
    // instead of popping on at 1.2.
    const scarfK = smooth1(scale, 1.15, 1.3);
    if (scarfK > 0) {
      ctx.save();
      ctx.globalAlpha *= scarfK;
      // R1: the tail's root swings with the knot — rotate the tail about
      // the neck attachment so knot and flick read as ONE tied cloth.
      ctx.translate(neckX, neckY);
      ctx.rotate(scarfSwing);
      ctx.translate(-neckX, -neckY);
      // U8/F12.1: scarf flick amplitude 10-14 -> 22 local px so cloth reads
      // at every staging (Part 3 U8).
      scarfTail(ctx, neckX - 3, neckY + 12, wave0 * 0.85, r.panelDark ? scarfColFor(true) : (r.scarfTone ?? PALETTE.gold), r.panelDark ? '#D8CFA8' : '#A8851B',
        t, seed, r.walkPhase !== undefined ? 3.2 : 1, 1 + talkEnv0 * 1.4, Math.max(3.5, 4.5 / scale));
      ctx.restore();
    }
    // (knot-only below 1.2, per the audit)
  }
  {
    const tx0 = 0, ty0 = pelvisY + 4, tx1 = neckX, ty1 = neckY;
    const tdx = tx1 - tx0, tdy = ty1 - ty0;
    const tL = Math.hypot(tdx, tdy) || 1;
    const tnx = -tdy / tL, tny = tdx / tL;
    // half-widths at 4 key points: hips(0), waist(0.45), chest(0.75), shoulders(1.0)
    // PREMIUM UPGRADE M4: CHEST BREATHING. The chest widens ±4% on a 2.4s
    // breath cycle — the torso expands on inhale, narrows on exhale. Reads
    // as breathing, not as a vertical bob. The shoulders also rise 2px on
    // inhale (shoulderY offset below).
    const chestBreathe = 1 + Math.sin(t / 2400 + seed * 3.1) * 0.04;
    // PLAYBOOK P2 (report §8.1 — DRAWN OUTLINE, NOT A FILLED CAPSULE):
    // Becker characters are read by their OUTLINES at 20px. Chest rises
    // 17→22 (a 2:1 chest-to-waist read) and the whole mass gains a 3.5px
    // ink outline path — the concave neck→trapezius→deltoid contour that
    // makes a filled shape read as a drawn body.
    // FP0 (Verdict P0 — TORSO +18%): the chest must read as a MASS at feed
    // scale — every torso half-width rises 18% (chest 22 -> 26, waist
    // 19 -> 22.4, prof widens with it) so the widened wedge carries the
    // frame's dark-mass band at every rig.
    // A3 MARKET-STANDARD FIX (review report A3 [P1] — THE WASP WAIST): the
    // host torso stops pinching to half its chest width. Waist 13 → 18.5
    // (a 0.71 chest ratio — the tailored-garment band, not a corset) and
    // the hip half-width rises 17.7 → 22 (0.85 of chest — a pelvis, not a
    // flare). The gold vest panel and its insets inherit the new widths
    // automatically. Chest and shoulders unchanged (26 / 22.4).
    const landW = 1 + 0.06 * landK; // M1: the compress widens the torso 6%
    const wH = (prof ? 20.6 : 22) * landW, wW = (prof ? 15.3 : 18.5) * landW;
    const wC = (prof ? 28.3 : 26) * chestBreathe * landW, wS = (prof ? 23.6 : 22.4) * chestBreathe * landW;
    const rX = (h: number, w: number) => tdx * h + tnx * w;
    const rY = (h: number, w: number) => ty0 + tdy * h + tny * w;
    const lX = (h: number, w: number) => tdx * h - tnx * w;
    const lY = (h: number, w: number) => ty0 + tdy * h - tny * w;
    // 100-JUDGE PANEL / Phase 1 item 1 — THE CHOSEN-ONE COLOR (report
    // §6 Phase 1): "commit the host to a single silhouette color — the
    // film already owns gold; a goldDeep body mass with ink joints reads
    // premium and survives the feed." The host's torso mass becomes
    // goldDeep (#8F6E12) — one owned color, registered as a constant
    // (BODY_MASS) so every variant can reference the same identity.
    // Becker head, hands, shoe wedges and limb strokes stay ink — the
    // gold body is the thumbnail signature; ink keeps the joints, face
    // and silhouette edges so contrast never collapses. The prof variant
    // keeps its wider ink torso (a different PERSON — the coffee prof
    // is not the brand).
    // P1 (SIGNATURE IDENTITY): the torso mass draws in the dark bronze tee;
    // the GOLD VEST panel (h 0.40..0.98, ~38% of torso height, 2px ink
    // outline) layers over the chest, and the deep-V notch down its center
    // returns the tee — the two-tone read survives every scale the feed gate
    // tests. The prof keeps his ink torso (a different PERSON, not the brand).
    // FP0 (Verdict P0 — CAST BY VALUE): the worker stops sharing the host's
    // bronze tee — his torso mass drops to a lighter WARM GRAY-INK so the
    // ownerWorker pair differentiates by VALUE, not just by cap shape.
    // U8: the host wears the STRAIGHT CREW-NECK VEST — one gold panel from
    // collar to hip hem (the capsule fill), no center-chest V, no trapezoid
    // band: the "gladiator read" dies. The tee (dark) survives as the neck
    // opening and the sleeves; the ink outline frames the panel.
    // U4: the suit wears the film's deep green-charcoal as its mass — the
    // protagonist reads as a DIFFERENT person from the gold-vest narrator
    // while staying inside the palette's one-light value world.
    const torsoMass = prof ? OUTFIT.vest : worker ? '#6B6157' : suit ? BODY_MASS : OUTFIT.tee;
    ctx.fillStyle = torsoMass;
    ctx.beginPath();
    ctx.moveTo(rX(0, wH), rY(0, wH));
    ctx.quadraticCurveTo(rX(0.25, wH * 0.7), rY(0.25, wH * 0.7), rX(0.45, wW), rY(0.45, wW));
    ctx.quadraticCurveTo(rX(0.6, wW * 1.1), rY(0.6, wW * 1.1), rX(0.75, wC), rY(0.75, wC));
    ctx.quadraticCurveTo(rX(0.9, wC * 0.95), rY(0.9, wC * 0.95), rX(1.0, wS), rY(1.0, wS));
    ctx.lineTo(lX(1.0, wS), lY(1.0, wS));
    ctx.quadraticCurveTo(lX(0.9, wC * 0.95), lY(0.9, wC * 0.95), lX(0.75, wC), lY(0.75, wC));
    ctx.quadraticCurveTo(lX(0.6, wW * 1.1), lY(0.6, wW * 1.1), lX(0.45, wW), lY(0.45, wW));
    ctx.quadraticCurveTo(lX(0.25, wH * 0.7), lY(0.25, wH * 0.7), lX(0, wH), lY(0, wH));
    ctx.closePath();
    ctx.fill();
    // PLAYBOOK P2 — THE DRAWN OUTLINE: the same path stroked in ink at
    // 3.5px, with the neck→shoulder junctions pinched concave (the
    // trapezius read). A filled capsule reads as clip-art; a stroked
    // contour reads as drawn. Stroke runs INSIDE the fill edge so the
    // silhouette width is unchanged for the collision guard.
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    // U2: the gold rim along the LIT (right) edge — the film's one-light
    // system keys upper-right, so the subject on a dark slab carries the
    // same edge light the ivory head already gets; the torso stops reading
    // as a hole in the panel.
    if (r.panelDark) {
      ctx.save();
      ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.85);
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rX(0, wH), rY(0, wH));
      ctx.quadraticCurveTo(rX(0.25, wH * 0.7), rY(0.25, wH * 0.7), rX(0.45, wW), rY(0.45, wW));
      ctx.quadraticCurveTo(rX(0.6, wW * 1.1), rY(0.6, wW * 1.1), rX(0.75, wC), rY(0.75, wC));
      ctx.quadraticCurveTo(rX(0.9, wC * 0.95), rY(0.9, wC * 0.95), rX(1.0, wS), rY(1.0, wS));
      ctx.stroke();
      ctx.restore();
    }
    // P1 — THE GOLD VEST PANEL. U8 (review report U8 — THE VEST IS ONE GOLD
    // PANEL): the old split owned only the chest band 0.50..0.98 and the tee
    // owned the belly — the gold stopped mid-torso and read as a BIB. The
    // host's main variant wears the report's straight crew-neck vest: ONE
    // gold panel from collar (just under the crew opening, rail 0.955) to
    // the hem (rail 0.045, the 2px ink edge at the hip), inset ~12% so the
    // tee's ink outline still frames it. Filled + 2px ink outline. FP0 CAST:
    // the worker does NOT wear the brand vest — the gray-ink torso is his
    // silhouette (the gold vest is the host's alone). U4: neither does the
    // suit — the protagonist's mass IS the suit.
    if (!prof && !worker && !suit) {
      ctx.fillStyle = OUTFIT.vest;
      ctx.beginPath();
      ctx.moveTo(rX(0.045, wH * 0.9), rY(0.045, wH * 0.9));
      ctx.quadraticCurveTo(rX(0.30, wW * 0.9), rY(0.30, wW * 0.9), rX(0.45, wW * 0.86), rY(0.45, wW * 0.86));
      ctx.quadraticCurveTo(rX(0.62, wW * 0.94), rY(0.62, wW * 0.94), rX(0.75, wC * 0.82), rY(0.75, wC * 0.82));
      ctx.quadraticCurveTo(rX(0.90, wC * 0.80), rY(0.90, wC * 0.80), rX(0.955, wS * 0.72), rY(0.955, wS * 0.72));
      ctx.lineTo(lX(0.955, wS * 0.72), lY(0.955, wS * 0.72));
      ctx.quadraticCurveTo(lX(0.90, wC * 0.80), lY(0.90, wC * 0.80), lX(0.75, wC * 0.82), lY(0.75, wC * 0.82));
      ctx.quadraticCurveTo(lX(0.62, wW * 0.94), lY(0.62, wW * 0.94), lX(0.45, wW * 0.86), lY(0.45, wW * 0.86));
      ctx.quadraticCurveTo(lX(0.30, wW * 0.9), lY(0.30, wW * 0.9), lX(0.045, wH * 0.9), lY(0.045, wH * 0.9));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      // A1 MARKET-STANDARD FIX — THE CREW-NECK (review report A1 [P1]): the
      // theatrical deep-V notch is retired — at hero scale the V-plus-shoulder
      // silhouette read as a gladiator / ringmaster costume. The vest now
      // meets a modest round crew neckline: a small tee wedge at the top
      // center only (the garment opening), no center-chest V — one clean
      // two-tone silhouette, the Becker/Sprouts garment bar.
      ctx.fillStyle = OUTFIT.tee;
      ctx.beginPath();
      ctx.ellipse(rX(0.955, 0), rY(0.955, 0), wS * 0.30, wS * 0.20, 0, 0, Math.PI * 2);
      ctx.fill();
      // A8 MARKET-STANDARD FIX (review report A8 [P2] — COSTUME, NOT
      // CLOTHING): two ink lapel strokes + one button dot close the placket
      // at HERO scale.
      // C4 RE-SPEC (100-Judge Frame Audit — CHEST CLUTTER): at mid rigs the
      // chest zone carried vest + crew wedge + lapels + button + shoulder
      // caps + hem + scarf knot — six garment elements in ~200 screen px,
      // the "life-vest on a stick" read. ONE GARMENT PER ZONE is now
      // enforced in code: the tailoring details (lapels, button) draw at
      // rig >= 2 only, where they render at >= 5px; below, the vest panel
      // + crew neckline is the whole chest language.
      // U3 (visual audit Part 3): the tailoring details fade in over the
      // 1.9-2.1 band instead of popping on at 2.
      if (smooth1(scale, 1.9, 2.1) > 0) {
        ctx.save();
        ctx.globalAlpha *= smooth1(scale, 1.9, 2.1);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rX(0.945, -wS * 0.24), rY(0.945, -wS * 0.24));
        ctx.quadraticCurveTo(rX(0.86, -wS * 0.38), rY(0.86, -wS * 0.38), rX(0.74, -wS * 0.30), rY(0.74, -wS * 0.30));
        ctx.moveTo(rX(0.945, wS * 0.24), rY(0.945, wS * 0.24));
        ctx.quadraticCurveTo(rX(0.86, wS * 0.38), rY(0.86, wS * 0.38), rX(0.74, wS * 0.30), rY(0.74, wS * 0.30));
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(rX(0.56, 0), rY(0.56, 0), 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    // U8: the prof's crew neckline — the same modest round opening (the tee
    // wedge at the collar), so the gold panel reads as WORN, not painted on.
    if (prof) {
      ctx.fillStyle = OUTFIT.tee;
      ctx.beginPath();
      ctx.ellipse(rX(0.955, 0), rY(0.955, 0), wS * 0.30, wS * 0.20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // shoulder caps — small rounded delts at the shoulder line. A1 FIX: the
    // caps wear the TEE tone, not vest gold — the deltoid is the sleeve of
    // the garment underneath, so the gold stays the vest panel and the
    // "gold epaulette / variety-show shoulder" read dies at every rig.
    // U8: on the prof the caps run the TEE (the dark sleeve) so the gold
    // vest panel ends at the shoulder seam — one gold tone, no epaulette.
    // A3 RE-SPEC (Frame Quality Review §A3): the cap disc shrinks to 0.35x
    // — with the cuff gone the cap is the zone's only garment element, and
    // a quiet delt does not re-inflate the shoulder mass.
    ctx.fillStyle = prof ? OUTFIT.tee : torsoMass;
    ctx.beginPath();
    ctx.arc(rX(0.92, wS * 0.6), rY(0.92, wS * 0.6), wS * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lX(0.92, wS * 0.6), lY(0.92, wS * 0.6), wS * 0.35, 0, Math.PI * 2);
    ctx.fill();
    // hip block — a short horizontal bar at the pelvis for grounding
    // (tee tone: the vest ends above the waist; the pelvis is trouser/tee)
    ctx.fillStyle = torsoMass;
    ctx.beginPath();
    ctx.ellipse(tx0 + tdx * 0.08, ty0 + tdy * 0.08, wH * 1.1, wH * 0.45, Math.atan2(tdx, -tdy), 0, Math.PI * 2);
    ctx.fill();
    // 100-JUDGE PANEL REPORT (fix A3 — THE HEM): a 3px ink line across the
    // capsule's bottom edge — the gold mass becomes a hemmed garment
    // instead of a leotard. U8: the prof's vest hem is the report's 2px ink
    // edge at the hip (gold panel, hemmed — no leotard read).
    if (!prof || true) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = prof ? 2 : 3;
      ctx.beginPath();
      ctx.moveTo(lX(0.045, wH * 0.86), lY(0.045, wH * 0.86));
      ctx.lineTo(rX(0.045, wH * 0.86), rY(0.045, wH * 0.86));
      ctx.stroke();
    }
    // U4 — THE SUIT TIE: the protagonist variant's one accessory, drawn
    // from the collar down the chest center (a narrow kite with a knot
    // dot). A tie + dark mass = "a different person in the room" at any
    // scale, the same accessory-per-role rule the worker's cap follows.
    // UPGRADE F-16 (cast silhouettes): the tie fills IVORY (the rolled-
    // sleeve cloth tone) instead of ink — an ink tie on the suit's dark
    // mass was invisible at side rigs, so the suit read as "the host with
    // the lights off"; the ivory kite reads at every rig as the suit's
    // one accent.
    if (suit) {
      // UPGRADE U-C1: the tie wedge widens 6.4 -> 8.4 local units (+31%) —
      // at side rigs the ivory kite keeps >=12px of screen width, the
      // suit's one feed-survivable accent per the report's C1 numbers.
      // U-AUDIT U6 (THE TWIN READ): call sites may widen the kite further
      // via r.suitTieScale (1.5 on the payoffDiagram's Cuban suit) — the
      // cast member's silhouette differs from the host's at any rig.
      // U-AUDIT C-05 (TWINS AT SMALL RIGS): both suits shared the one ivory
      // kite, so the cold-open's two decision-makers collapsed into copies.
      // The tie tone is now a prop (r.suitTie) — the crossChart cast reads
      // Gates (gold kite) against Ballmer (green kite), two PEOPLE at any
      // rig; call sites without the prop keep the ivory accent.
      ctx.fillStyle = r.suitTie ?? '#F7EFD8';
      const tw = 1.5 * (r.suitTieScale ?? 1);
      ctx.beginPath();
      ctx.moveTo(neckX - 4.2 * tw, neckY + 6);
      ctx.lineTo(neckX + 4.2 * tw, neckY + 6);
      ctx.lineTo(neckX + 2.9 * tw, neckY + 13);
      ctx.lineTo(neckX + 5.8 * tw, neckY + 36);
      ctx.lineTo(neckX, neckY + 42);
      ctx.lineTo(neckX - 5.8 * tw, neckY + 36);
      ctx.lineTo(neckX - 2.9 * tw, neckY + 13);
      ctx.closePath();
      ctx.fill();
    }
  }
  // (AUDIT-ROUND-3, Fix 1: the torso rim light is RETIRED — the close-up
  // panel read it as "the white neck/chest stripe is unexplained - the
  // brightest value on the body and it's arbitrary". The body's light
  // logic now lives in the torso's own two-tone fill and the head's rim
  // edge only; no free-floating stripes.)
  // AUDIT-PHASE-2: SIGNATURE TORSO BAND — a gold band across the chest.
  // The host becomes identifiable by silhouette color in any thumbnail
  // or feed scroll (the Alan-Becker chosen-one-color rule). Brand-
  // reinforcing; rides the lean angle so it stays anatomically on the
  // chest through poses. Draws at 75% alpha so it never fights the
  // scarf's brand primacy.
  // Phase 1 item 1: the band RETIRES on the host — the torso mass now
  // IS the gold signature (BODY_MASS); a gold band on a gold body reads
  // as decoration. The scarf + knot remain the collar brand.
  // U8 (review report U8 [P1]): the trapezoid chest band is DELETED. Its
  // slanted sides + the knot above it fused into the "deep-V gold panel"
  // the report convicts (the gladiator read); with the straight crew-neck
  // vest the gold signature is the panel itself — the band is redundant
  // mass and is gone. The scarf + knot remain the collar brand (U12).

  // AUDIT-2 / 1.4 (report §10.2, C6) — THE COLLAR BREAK. The gold knot
  // flowed into the head circle with no separation ("the head looks
  // welded to clothing"). Two short tapered ink strokes flare from the
  // neck, and the knot drops 3px so background shows between chin,
  // collar and scarf: three tailored layers instead of one stack.
  if (r.scarf !== false) {
    // A3 RE-SPEC (Frame Quality Review §A3 — QUIET COLLAR): the two flares
    // shorten and thin — they stop at the collar wrap's top edge so the
    // neck zone reads skin → collar → knot, three bands, no ink pile.
    taper(ctx, neckX - 4, neckY + 1, neckX - 10, neckY + 9, 5.5, 3, ink);
    taper(ctx, neckX + 4, neckY + 1, neckX + 10, neckY + 9, 5.5, 3, ink);
  }

  // gold scarf (brand) — P0-4: knot + the filled two-tone ribbon tail.
  // P1-4/P1-5 (report §12.5): wave amplitude couples to body motion — and
  // the walk coupling rises 1.8 → 3.2: at 1.8 the scarf only kept pace with
  // the stride; at 3.2 it ANSWERS it (the fabric trails each plant and
  // whips on the push-off — a secondary action that says "there is mass
  // and air here", the classic follow-through tell).
  if (r.scarf !== false) {
    // B3 RE-SPEC (Visual Quality Audit §3.1): the knot compacts — the old
    // 13×8 ellipse + 26×11 collar band read as a chest plate at hero rigs.
    // A knot is a knot: 10×6.5 with a 20×9 collar wrap keeps the tied-scarf
    // read and lets the head/neck anatomy show.
    // A3 RE-SPEC (Frame Quality Review §A3): the knot compacts one step
    // further (8×5.5, wrap 16×7.5) — with the cuff retired this is the
    // shoulder zone's ONLY garment knot, and the vest's gold panel keeps
    // its top edge at every rig.
    // P0-4 (upgrade report — THE INVISIBLE BRAND): the compaction went one
    // step too far — at the hero editorial rig the knot hid behind the
    // crew-neck wedge and at side rigs it read as a vest highlight. The
    // knot returns to 11×7 (between the two previous registers) with the
    // ink seam kept: visible as a TIED SCARF at every rig, still smaller
    // than the chest-plate the original 13×8 drew.
    // C3 — COSTUME MARK SIZE: the knot is the collar's garment mark; its
    // rendered area grows ~2.1x (1.45x linear, same centre) so the tied-
    // scarf read survives the feed. R1: the whole knot + wrap block swings
    // with the tail — one rotation about the neck attachment.
    ctx.save();
    ctx.translate(neckX, neckY);
    ctx.rotate(scarfSwing);
    ctx.translate(-neckX, -neckY);
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.ellipse(neckX, neckY + 9, 16, 10.15, leanR * 0.6, 0, Math.PI * 2);
    ctx.fill();
    // v10 (panel CHAR-3): a goldDeep outline on the knot — at side-host
    // scale the solid knot read as "a stain"; the two-tone knot reads as
    // a tied scarf at any size.
    // G1 (the scarf/vest blob): both garments are gold and the knot's
    // 2.2-local outline dropped to ~0.75px at the twin — scarf, vest and
    // neck fused into "one gold blob". The knot and the collar wrap take
    // a screen-floored (>= 5.1px) INK outline at feed scales — a drawn
    // seam that separates the two garments at any size; above rig 1.6
    // the goldDeep two-tone returns (it reads there).
    ctx.strokeStyle = scale < 1.6 ? PALETTE.ink : PALETTE.goldDeep;
    ctx.lineWidth = Math.max(2.2, 5.1 / scale);
    ctx.beginPath();
    ctx.ellipse(neckX, neckY + 9, 16, 10.15, leanR * 0.6, 0, Math.PI * 2);
    ctx.stroke();
    // P1 scarf v3 (100-judge dossier): the neck-wrap collar — a gold band
    // around the neck base, drawn after the torso so it sits ON the body.
    // This is what makes the scarf read as WORN (the tail lives behind the
    // shoulder, drawn pre-torso); the knot becomes the band's tie knot.
    // C3: the wrap grows with the knot (1.45x linear, top edge kept) — the
    // collar band stays clear of the tie (suit draws no scarf) and the
    // tail (escapes backward, pre-torso).
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, neckX - 11.6, neckY + 1, 23.2, 10.9, 5.4);
    ctx.fill();
    ctx.strokeStyle = scale < 1.6 ? PALETTE.ink : PALETTE.goldDeep;
    ctx.lineWidth = Math.max(2, 5.1 / scale);
    roundRect(ctx, neckX - 11.6, neckY + 1, 23.2, 10.9, 5.4);
    ctx.stroke();
    ctx.restore();
  }

  // NEAR arm — capture the hand so props ride it (v5, audit P1-3)
  // P1-4 (audit Table 3): the SHOULDER DROP — the near shoulder sinks by
  // pose.shoulderDrop (the wry slouch +4.5px, the warm chest-open lift
  // −3px). A silhouette-level emotion term: the shoulder LINE tilts, the
  // whole read changes shape, not just a brow angle.
  // 100-JUDGE VISUAL AUDIT (Phase 1 — FACE CRAFT AT SILHOUETTE SCALE): the
  // expression rig now drives the SHOULDERS too — skepticism sloughs the
  // shoulder line (+6 units, the "unimpressed" read), surprise hunches it
  // (−5, the flinch). The face's own channels (browRaise / browAngle) are
  // the single source, so face and silhouette can never disagree.
  const surpriseT = clamp01(((pose.browRaise ?? 0) - 0.55) / 0.45);
  const concernedT = clamp01(((pose.browAngle ?? 0) - 8) / 12);
  const exprDrop = concernedT * 6 - surpriseT * 5;
  const shDrop = (pose.shoulderDrop ?? 0) + exprDrop;
  // ── CONTACT VERBS: solve the near arm onto the scene's touch point ──
  // The shoulder anchor here replicates limb2's own start point 1:1 (the
  // same neck + shoulder-tilt + drop terms), so the SOLVED angles land the
  // rendered hand on the target. Everything the pose still owns (body,
  // legs, head, far arm, mouth) keeps animating — the hand stays planted
  // while the figure talks, which is the whole grammar.
  // P2 U7 (ARMS ANSWER THE STRIDE): the near-arm IK override is a PLANTED
  // grammar — it pins the swing arm to a contact point. While the figure
  // WALKS (walkPhase defined), the keyed stride owns the near arm: the
  // pose's contralateral swing (±33..-53°, the elbow folding with the
  // swing) renders instead of a static IK grip, so the strip test shows
  // alternating arm leads. Planted poses (no walkPhase) keep the IK.
  if (r.contact && r.walkPhase === undefined) {
    const shX2 = neckX + 4 + Math.sin(shT) * 4;
    const shY2 = neckY + 3 - Math.sin(shT) * 9 + shDrop;
    const flipS = r.flip ? -1 : 1;
    const tLx = ((r.contact.x - cx) / scale) * flipS;
    const tLy = (r.contact.y - groundY) / scale;
    // P2 (KILL THE RUBBER ARM): clamp the target to 90% of skeletal reach —
    // the elbow keeps a visible bend at every distance; full extension read
    // as rubber on the chartTwin reach. (Root shift above already closed the
    // long-distance gap; this clamp is the local guarantee.)
    // A1 RE-SPEC: 94% still rendered a near-locked elbow on the long chart
    // reaches — 0.90 keeps the forearm fold the premium standard demands.
    const NATURAL = (U_ARM + L_ARM) * 0.90;
    const rigDist = Math.hypot(tLx - shX2, tLy - shY2) || 1;
    const tLx2 = rigDist > NATURAL ? shX2 + ((tLx - shX2) / rigDist) * NATURAL : tLx;
    const tLy2 = rigDist > NATURAL ? shY2 + ((tLy - shY2) / rigDist) * NATURAL : tLy;
    const ik = armIk(shX2, shY2, tLx2, tLy2, U_ARM, L_ARM, r.contact.bend ?? 1);
    // Fix 5.7 (chartTwin — THE HAND ARRIVES WITH THE PEN): a contact that
    // switches on mid-scene must not teleport the arm — the hard-swap read
    // as a glitch is the exact defect the reaction-envelope round retired.
    // `easeAt` = the scene-ms the touch begins; the solved angles blend in
    // over the house 480ms easeOutCubic (the pose's own angles own the arm
    // until then). Before easeAt the contact rect still registers (the hand
    // is approaching its own target, not plating foreign content).
    if (r.contact.easeAt !== undefined) {
      const ep = clamp01((t - r.contact.easeAt) / 480);
      if (ep < 1) {
        const eb = easeOutCubic(ep);
        pose.rAU = lerp2(pose.rAU, ik.aU, eb);
        pose.rAL = lerp2(pose.rAL, ik.aL, eb);
        if (r.contact.hand) pose.rHand = r.contact.hand;
      } else {
        pose.rAU = ik.aU;
        pose.rAL = ik.aL;
        if (r.contact.hand) pose.rHand = r.contact.hand;
      }
    } else {
      pose.rAU = ik.aU;
      pose.rAL = ik.aL;
      if (r.contact.hand) pose.rHand = r.contact.hand;
    }
    // the hand's scene-space rect — guard-visible ('contact'), so it can
    // never plate the caption pill or the watermark even mid-gesture
    const hLx = shX2 + Math.sin(pose.rAU * D2R) * U_ARM + Math.sin(pose.rAL * D2R) * L_ARM;
    const hLy = shY2 + Math.cos(pose.rAU * D2R) * U_ARM + Math.cos(pose.rAL * D2R) * L_ARM;
    const hsx = cx + flipS * hLx * scale;
    const hsy = groundY + hLy * scale;
    registerRect(
      `contact@${Math.round(hsx)},${Math.round(hsy)}`,
      hsx - 30 * scale, hsy - 30 * scale, 60 * scale, 60 * scale,
      'contact'
    );
  }
  // ── 100-JUDGE PANEL / PHASE 2 item 2 — POINTAT, the clearance solve ──
  // The near arm is solved so the fingertip TERMINATES on the target rect's
  // boundary expanded by a 40-60px band (hash-picked per seed — one figure
  // holds one distance, scrub-stable), never inside it. strength mode parks
  // the arm on the boundary every frame; enforce mode only corrects the
  // pose when its own hand enters the zone. Out-of-reach: armIk's clamp
  // straightens the arm toward the point — the hand falls SHORT of the
  // boundary, which still respects "never inside".
  if (r.pointAt && !r.contact) {
    const shXp = neckX + 4 + Math.sin(shT) * 4;
    const shYp = neckY + 3 - Math.sin(shT) * 9 + shDrop;
    const flipP = r.flip ? -1 : 1;
    const pt = r.pointAt;
    // P2 (Verdict report — TOUCH MUST BE LEGIBLE): the verb decides the
    // band. point-at-TEXT keeps the 40-60px clearance (the pad never crowds
    // the letters); a TOUCH/BRACKET verb flips the sign — the fingertip
    // lands 4-8px INSIDE the target rect's edge (hash-picked, one figure
    // holds one overlap, scrub-stable), so the contact is physically ON the
    // data with the FP0 fingertip and the 0.42 press shadow sealing it.
    const cl = pt.touch
      ? -(4 + hash01(seed * 3.7 + 2.1) * 4)
      : 40 + hash01(seed * 7.31 + 1.7) * 20;
    // the figure's shoulder in SCENE space (the same mapping the contact
    // block inverts — rig → scene with flip)
    const shSceneX = cx + flipP * shXp * scale;
    const shSceneY = groundY + shYp * scale;
    // the pose's OWN hand in scene space (enforce mode's trigger test)
    const ownAL = pose.rAL * D2R;
    const ownAU = pose.rAU * D2R;
    const ownRx = shXp + Math.sin(ownAU) * U_ARM + Math.sin(ownAL) * L_ARM;
    const ownRy = shYp + Math.cos(ownAU) * U_ARM + Math.cos(ownAL) * L_ARM;
    const ownSceneX = cx + flipP * ownRx * scale;
    const ownSceneY = groundY + ownRy * scale;
    // nearest point on the EXPANDED rect to a scene point
    const exp = { x: pt.x - cl, y: pt.y - cl, w: pt.w + cl * 2, h: pt.h + cl * 2 };
    const nearOn = (sx2: number, sy2: number): { x: number; y: number; inside: boolean } => {
      const qx = Math.max(exp.x, Math.min(sx2, exp.x + exp.w));
      const qy = Math.max(exp.y, Math.min(sy2, exp.y + exp.h));
      const insideExp = qx === sx2 && qy === sy2;
      if (!insideExp) return { x: qx, y: qy, inside: false };
      // the point sits inside the expanded rect — push it out along the
      // point → rect-center axis to the expanded boundary
      const cxr = pt.x + pt.w / 2;
      const cyr = pt.y + pt.h / 2;
      const dx2 = sx2 - cxr;
      const dy2 = sy2 - cyr;
      const l2 = Math.hypot(dx2, dy2) || 1;
      // distance from the center to the expanded rect's edge along the axis
      const exX = Math.abs(dx2 / l2) > 1e-6 ? (exp.w / 2) / Math.abs(dx2 / l2) : Infinity;
      const exY = Math.abs(dy2 / l2) > 1e-6 ? (exp.h / 2) / Math.abs(dy2 / l2) : Infinity;
      const t2 = Math.min(exX, exY);
      return { x: cxr + (dx2 / l2) * t2, y: cyr + (dy2 / l2) * t2, inside: true };
    };
    // U1 (Frame Quality Review — THE ARM-BEAM): the enforce solve used to
    // drag a hand that entered the clearance zone ABOVE the band to the
    // band's TOP edge — near the frame's top corner — and the bent arm
    // swung across the face to get there (the "arm-beam" on the editorial
    // reprises). Three guards now: (1) a hand already clear ABOVE the
    // column is left where the gesture put it (it plates no text there);
    // (2) the push target must be inside 1.15x arm span — the enforce
    // never stretches; (3) unchanged: only a hand inside the clearance
    // zone of the TRUE rect fires.
    let fire = false;
    let target: { x: number; y: number; inside: boolean } | null = null;
    if (pt.enforce) {
      const dRect = Math.hypot(
        Math.max(pt.x - ownSceneX, 0, ownSceneX - (pt.x + pt.w)),
        Math.max(pt.y - ownSceneY, 0, ownSceneY - (pt.y + pt.h))
      );
      const aboveBand = ownSceneY < pt.y - 8;
      if (!aboveBand && dRect < cl) {
        // UPGRADE FIX-1 (audit Part 2, P0 — THE HAND ON THE HEADLINE): the
        // old solve refused to fire whenever the boundary point sat beyond
        // 1.15x arm span — a hand parked DEEP inside the reading column
        // (the e4-out reprise) kept plating the serif glyphs. The solve now
        // ALWAYS fires: the boundary target is clamped into honest arm
        // reach, the IK straightens toward it, and the drawn hand
        // terminates at full extension TOWARD the column edge — pointing
        // AT the type, never ON it.
        const cand = nearOn(ownSceneX, ownSceneY);
        let tLx = ((cand.x - cx) / scale) * flipP;
        let tLy = (cand.y - groundY) / scale;
        const REACHC = (U_ARM + L_ARM) * 0.98;
        const dB = Math.hypot(tLx - shXp, tLy - shYp) || 1;
        if (dB > REACHC) {
          tLx = shXp + ((tLx - shXp) / dB) * REACHC;
          tLy = shYp + ((tLy - shYp) / dB) * REACHC;
        }
        target = { x: cx + flipP * tLx * scale, y: groundY + tLy * scale, inside: false };
        fire = true;
      }
    } else {
      fire = (pt.strength ?? 1) > 0.02;
      if (fire) {
        // U-AUDIT U5-A (THE SHOULDER-ANCHORED SOLVE): strength mode anchored
        // the boundary target to the SHOULDER — when the shoulder sat inside
        // the expanded rect (near targets: the barsCompare valur fist sat
        // 3.5px above the shoulder line, so the head gate handed over a
        // rect the shoulder is inside), nearOn() collapsed the target onto
        // the shoulder itself and the arm hung at its side while the scene
        // declared a grip on the data. The anchor is now the pose's OWN
        // HAND (what the solve aims), clamped into honest reach — the hand
        // travels to the nearest honest point on the target's boundary.
        const candS = nearOn(ownSceneX, ownSceneY);
        let tLx2 = ((candS.x - cx) / scale) * flipP;
        let tLy2 = (candS.y - groundY) / scale;
        const REACHS = (U_ARM + L_ARM) * 0.98;
        const dS = Math.hypot(tLx2 - shXp, tLy2 - shYp) || 1;
        if (dS > REACHS) {
          tLx2 = shXp + ((tLx2 - shXp) / dS) * REACHS;
          tLy2 = shYp + ((tLy2 - shYp) / dS) * REACHS;
        }
        target = { x: cx + flipP * tLx2 * scale, y: groundY + tLy2 * scale, inside: false };
      }
    }
    if (fire && target) {
      const tLxp = ((target.x - cx) / scale) * flipP;
      const tLyp = (target.y - groundY) / scale;
      const ikP = armIk(shXp, shYp, tLxp, tLyp, U_ARM, L_ARM, pt.bend ?? 1);
      const st = pt.enforce ? 1 : (pt.strength ?? 1);
      pose.rAU = pose.rAU + (ikP.aU - pose.rAU) * st;
      pose.rAL = pose.rAL + (ikP.aL - pose.rAL) * st;
      if (pt.hand) pose.rHand = pt.hand;
      // U-AUDIT S-09 / U4 (THE ELBOW TRANSIT): the enforce relocates the
      // HAND, but a low presenting pose still sent the FOREARM across the
      // reading column (the climb reprise plated the serif headline with a
      // hand-side-clean solve). When the SOLVED elbow sits inside the true
      // band, the arm blends to the presenting register — upper arm raised,
      // lower arm folded — so the whole limb clears the column, not just
      // the fingertip.
      const eU = pose.rAU * D2R;
      const elbX = cx + flipP * (shXp + Math.sin(eU) * U_ARM) * scale;
      const elbY = groundY + (shYp + Math.cos(eU) * U_ARM) * scale;
      const elbIn = elbX > pt.x - 10 && elbX < pt.x + pt.w + 10 &&
                    elbY > pt.y - 10 && elbY < pt.y + pt.h + 10;
      if (elbIn) {
        pose.rAU += (52 - pose.rAU) * 0.8;
        pose.rAL += (74 - pose.rAL) * 0.8;
      }
    }
    // the fingertip's scene-space rect — TIGHT pad (±13·scale: the drawn
    // glyph + tip) — the guard's hand-vs-text pass reads it. At the 40-60px
    // clearance band the pad's edge keeps ≥ ~2px from the target bbox at
    // any rig scale in the film (max 2.65).
    {
      const aUf = pose.rAU * D2R;
      const aLf = pose.rAL * D2R;
      const hfx = shXp + Math.sin(aUf) * U_ARM + Math.sin(aLf) * L_ARM;
      const hfy = shYp + Math.cos(aUf) * U_ARM + Math.cos(aLf) * L_ARM;
      const hsxP = cx + flipP * hfx * scale;
      const hsyP = groundY + hfy * scale;
      registerRect(
        `point@${Math.round(hsxP)},${Math.round(hsyP)}`,
        hsxP - 13 * scale, hsyP - 13 * scale, 26 * scale, 26 * scale,
        'contact'
      );
    }
  }
  // 100-JUDGE AUDIT (Part 9.1 — REAL SMEAR FRAMES). The old 2-ghost trail
  // read as "three arms" / "rubbery" on stills and vanished at the phone
  // gate. A real smear frame is ONE elongated drawing spanning the arc the
  // hand just swept, existing 1-2 frames at peak velocity, invisible at
  // rest. Stateless geometry: the sweep is reconstructed from the CURRENT
  // pose minus the accent swing (stickman.ts drives rAL by accent*26°, so
  // the hand one accent ago sits at rAL - sm*26°) — pure function of the
  // pose, scrub-determinism preserved. The smear's leading edge extends
  // 18% PAST the hand (the classic smear overshoot), the taper narrows
  // toward the trail, and 3 finger-stubs dot the swept arc behind the hand.
  // D-7 (100-judge dossier — SMEAR RETIRED): the 3-pass accent ghost drew
  // three ink arm drawings at stepped alphas after ~1 word in 4. On stills
  // — paused frames, thumbnails, every audit evidence dump — it read as a
  // gray cloud at the hand (verified on frame 04-divergeK-named). The
  // accent smear is deleted; the stride-keyed leg smear (legSmear, below)
  // stays — it fires only mid-stride at real velocity, the report's "keep
  // a velocity streak for the run". Velocity now reads through the keyed
  // poses and the walk strike, never through ghost ink.
  // PHASE-5 (report §11 Phase 5 — LET THE BODY ACT): the CHART-SATCHEL —
  // one signature silhouette change per act: in the data chapters the
  // presenter CARRIES his material. Strap from the far shoulder to the
  // near hip, bag on the hip line, the K chart on the flap — a silhouette
  // read (bag + strap change the torso's outline) that survives the 320px
  // gate. Drawn before the near arm so the arm drapes over the strap, the
  // way a worn bag hangs. Rig-space, scrub-safe: a pure function of the
  // pose's own anchors (hip, neck) and the breathing cycle.
  if (r.satchel) {
    notePropDraw('satchel');
    const bagW = 46, bagH = 36;
    const bagX = hipRX + 22, bagY = pelvisY + 30 + Math.sin(t / 2400 + seed * 3.1) * 1.2;
    // the strap: far shoulder to the bag's top edge — ink over the vest,
    // thick enough to read at the 320px gate
    taper(ctx, neckX - 5, neckY + 8, bagX - bagW * 0.3, bagY - bagH * 0.42, 8, 4.5, PALETTE.ink);
    // the bag body — rounded, slightly swung by the walk phase
    ctx.save();
    ctx.translate(bagX, bagY);
    ctx.rotate(((r.walkPhase !== undefined ? Math.sin(t / 260 + seed) * 0.06 : 0)) + (pose.pelvisTilt ?? 0) * 0.004);
    ctx.fillStyle = '#F6F1E3';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    roundRect(ctx, -bagW / 2, -bagH / 2, bagW, bagH, 7);
    ctx.fill(); ctx.stroke();
    // the flap seam + the gold clip
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-bagW / 2 + 3, -bagH / 2 + 11); ctx.lineTo(bagW / 2 - 3, -bagH / 2 + 11); ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(0, -bagH / 2 + 11, 3.2, 0, Math.PI * 2); ctx.fill();
    // the K chart on the flap — the brand's own motif, teal, rising
    ctx.strokeStyle = PALETTE.up;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-bagW / 2 + 8, bagH / 2 - 9);
    ctx.lineTo(-bagW / 2 + 16, bagH / 2 - 18);
    ctx.lineTo(-bagW / 2 + 23, bagH / 2 - 13);
    ctx.lineTo(-bagW / 2 + 34, bagH / 2 - 22);
    ctx.stroke();
    ctx.restore();
  }
  const handX0 = neckX + 4 + Math.sin(shT) * 4;
  const handY0 = neckY + 3 - Math.sin(shT) * 9 + shDrop;
  // BLUEPRINT Phase 2: near arm 13/11/9 -> 17/13/10 (INK.armNear); the
  // shoulder anchor rides the shoulder-line counter-tilt (Phase 2's
  // second rotation term — the near shoulder rises when shT is positive)
  // and the P1-4 shoulder drop.
  // Phase 1 item 1: the host's near arm rides the ARM_MASS sleeve color
  // (the same suit as the torso); the hand glyph stays ink. Below rig
  // scale 1.2 the arm stays ink — the far-limb atmospheric register.
  // AUDIT-ROUND-3 iter-2: ONE INK on every limb — the gold sleeve routing
  // is retired (see the note at ARM_MASS's grave above).
  const nearArmCol = ink;
  // PHASE 3 (audit §8 — RESTORED ARM SMEAR): the three-speedline trail on
  // the strike arc, drawn BEFORE the arm so the ink limb stays on top.
  // The hand's position one strike-phase ago is reconstructed from the
  // same angles (rAU/rAL minus the swept arc), three thin tapers ride the
  // arc's normal offsets with gaps — the leg smear's grammar (PHASE-5
  // D-09 fix) applied to the accent strike. Fires ONLY when the caller
  // passes armSmear from the two-tier accent envelope (accentPulse —
  // content-word strikes only). Total ink is a fraction of the retired
  // ghost mass; the velocity read is stronger.
  // U2a (visual audit B1 — THE CLUB ARM): at hero rigs the 21/16/12-unit
  // limb is ~55px wide and the three speed-lines fused with it into one
  // black diagonal mass from skull to mitten — "a baseball bat growing out
  // of the head" on every raised-arm beat. The keyed pose + line boil
  // already carry velocity; at hero scale the trail retires entirely, and
  // below the hero band it draws at hairline weight behind the limb.
  if ((r.armSmear ?? 0) > 0.12 && scale < 1.8) {
    const asm = clamp01(r.armSmear ?? 0);
    const aU5 = (pose.rAU - 24 * asm) * D2R;
    const aL5 = (pose.rAL - 26 * asm) * D2R;
    const shX3 = neckX + 4 + Math.sin(shT) * 4;
    const shY3 = neckY + 3 - Math.sin(shT) * 9 + shDrop;
    // the hand NOW
    // UPGRADE R8 (this audit — THE SMEAR ANCHOR BUG): the hand-now terms
    // folded rAL into rAU (relative-angle read) while the renderer and the
    // leg smear treat lower-limb angles as ABSOLUTE — the three speed-lines
    // anchored to a phantom hand displaced from the drawn one. Absolute
    // angles everywhere, mirroring legSmear.
    const hex = shX3 + Math.sin(pose.rAU * D2R) * U_ARM + Math.sin(pose.rAL * D2R) * L_ARM;
    const hey = shY3 + Math.cos(pose.rAU * D2R) * U_ARM + Math.cos(pose.rAL * D2R) * L_ARM;
    // the hand one strike-phase ago
    const hpX = shX3 + Math.sin(aU5) * U_ARM + Math.sin(aL5) * L_ARM;
    const hpY = shY3 + Math.cos(aU5) * U_ARM + Math.cos(aL5) * L_ARM;
    ctx.save();
    const nx2 = -(hey - hpY), ny2 = (hex - hpX);
    const nl2 = Math.hypot(nx2, ny2) || 1;
    for (const k of [-1, 0, 1]) {
      const off = k * 10;
      ctx.globalAlpha = alpha * (k === 0 ? 0.16 : 0.10) * asm;
      taper(ctx,
        hpX + nx2 / nl2 * off, hpY + ny2 / nl2 * off,
        hex + (hex - hpX) * 0.12 + nx2 / nl2 * off, hey + (hey - hpY) * 0.12 + ny2 / nl2 * off,
        INK.armNear[1] * 0.28, INK.armNear[2] * 0.14, nearArmCol);
    }
    ctx.restore();
  }
  // U1 (Frame Quality Review — THE FACE-CLEARANCE SOLVE): the gesture
  // cycle's raised-fist terms (climb / leanOnK family) fold the forearm
  // back so the final hand lands INSIDE the head disc — at hero scale the
  // ascending upper arm + descending forearm read as a bent beam growing
  // out of the face (S-01's "arm-beam"), the worst thing a presenter frame
  // can do. The rig now self-checks: when the FINAL solved hand falls
  // within the drawn head disc (+20 units pad), the near arm blends to the
  // presenting register (the elbow drops, the hand clears the face to the
  // front-right) — no limb ever crosses the face, whatever the pose.
  // FIX F-09 (VFX review — THE BROKEN-NECK READ): the head sprite rotated
  // by the FULL lean + headTilt sum — up to ~20 degrees at the 2.1 side rig
  // (panel-measured 20.6° on the kill-slab beat) with no torso
  // compensation. The report's cap: the head's VISUAL tilt clamps at 8
  // degrees at side rigs (scale <= 2.1); the 2.65 hero keeps the full
  // expression range. Defined BEFORE the face-clearance solve so both
  // sites share the capped value.
  const headTiltCap = scale <= 2.1
    ? Math.max(-8, Math.min(8, (pose.lean + pose.headTilt) as number))
    : (pose.lean + pose.headTilt) as number;
  {
    const faceHX = neckX + Math.sin(headTiltCap * D2R) * 29;
    const faceHY = neckY - Math.cos(headTiltCap * D2R) * 29;
    const faceR = 24 * (r.faceScale ?? 1) + 20;
    const elbLX = handX0 + Math.sin(pose.rAU * D2R) * U_ARM;
    const elbLY = handY0 + Math.cos(pose.rAU * D2R) * U_ARM;
    const handLX = elbLX + Math.sin(pose.rAL * D2R) * L_ARM;
    const handLY = elbLY + Math.cos(pose.rAL * D2R) * L_ARM;
    const dHand = Math.hypot(handLX - faceHX, handLY - faceHY);
    const dElbow = Math.hypot(elbLX - faceHX, elbLY - faceHY);
    if (dHand < faceR || dElbow < faceR) {
      // UPGRADE-P1 (audit Part 3): the old correction snapped the arm 85%
      // toward a fixed presenting register — one-frame arm teleports at the
      // boundary, and pose intents that live at the face (facepalm, the
      // climb reach) were geometrically impossible. The fix keeps the
      // gesture's DIRECTION: push the intruding joint radially out to the
      // disc edge and re-solve the arm with the same 2-bone IK the contact
      // verbs and the reading-rect keep-out use, choosing the IK solution
      // whose elbow stays on its original side. The hand now lands ON the
      // skull edge (a real facepalm/climb silhouette) instead of snapping
      // to a bent chest-height arm. Pure f(pose) — scrub-safe.
      const hxS = dHand < dElbow ? handLX : elbLX;
      const hyS = dHand < dElbow ? handLY : elbLY;
      const dxF = hxS - faceHX, dyF = hyS - faceHY;
      const dl = Math.hypot(dxF, dyF) || 1;
      const pad = (dHand < dElbow ? 10 : 6);
      const txF = faceHX + (dxF / dl) * (faceR + pad);
      const tyF = faceHY + (dyF / dl) * (faceR + pad);
      const ikA = armIk(handX0, handY0, txF, tyF, U_ARM, L_ARM, 1);
      const ikB = armIk(handX0, handY0, txF, tyF, U_ARM, L_ARM, -1);
      const near = (s: { aU: number; aL: number }) =>
        Math.hypot(handX0 + Math.sin(s.aU * D2R) * U_ARM - elbLX,
                   handY0 + Math.cos(s.aU * D2R) * U_ARM - elbLY);
      const sol = near(ikA) <= near(ikB) ? ikA : ikB;
      pose.rAU = sol.aU;
      pose.rAL = sol.aL;
    }
    // U3c (Part 3 upgrade — THE FACE IS NEVER OCCLUDED): the radial push
    // above parks the hand ON the skull edge when the solved arm cannot
    // clear the disc — the "fist at the temple" silhouette the review
    // convicted on srcCite. When the pushed arm STILL slices the face
    // (the forearm midpoint inside the disc's inner half, or the hand
    // strictly inside), the arm drops to the presenting register instead:
    // the hand lands in front of the chest, the gesture yields, the face
    // stays readable. Deliberate reaches that stay BESIDE the crown
    // (climb, facepalm at the brow) keep their silhouette — only the
    // beam-across-the-face class yields. Pure f(pose), scrub-safe.
    {
      const faceHX2 = neckX + Math.sin((pose.lean + pose.headTilt) * D2R) * 29;
      const faceHY2 = neckY - Math.cos((pose.lean + pose.headTilt) * D2R) * 29;
      const faceR2 = 24 * (r.faceScale ?? 1) + 20;
      const ex2 = handX0 + Math.sin(pose.rAU * D2R) * U_ARM;
      const ey2 = handY0 + Math.cos(pose.rAU * D2R) * U_ARM;
      const hx2 = ex2 + Math.sin(pose.rAL * D2R) * L_ARM;
      const hy2 = ey2 + Math.cos(pose.rAL * D2R) * L_ARM;
      const dHand2 = Math.hypot(hx2 - faceHX2, hy2 - faceHY2);
      const dMid2 = Math.hypot((ex2 + hx2) / 2 - faceHX2, (ey2 + hy2) / 2 - faceHY2);
      if (dHand2 < faceR2 || dMid2 < faceR2 * 0.55) {
        pose.rAU = 52;
        pose.rAL = 74;
      }
    }
  }
  const hand = (() => {
    // U2/F-07 (audit): gesture keep-out — before the near arm draws, FK the
    // hand; if it lands inside a registered reading rect (headline block,
    // table column…), re-solve the arm onto the nearest point OUTSIDE the
    // rect with the same 2-bone IK the contact verbs use, keeping the elbow
    // on its original side. The gesture keeps its shape; the type column
    // stays readable. Pure function of (pose, rects) — scrub-safe.
    const blocked = keepout.handBlocked(handX0, handY0, cx, groundY, scale, 30);
    if (blocked) {
      const elbLX = handX0 + Math.sin(pose.rAU * D2R) * U_ARM;
      const elbLY = handY0 + Math.cos(pose.rAU * D2R) * U_ARM;
      const ik = armIk(handX0, handY0, blocked.x, blocked.y, U_ARM, L_ARM, 1);
      const ik2 = armIk(handX0, handY0, blocked.x, blocked.y, U_ARM, L_ARM, -1);
      // keep the elbow on the side it started on (same continuity rule as
      // poseAt's arc solver): pick the solution whose elbow is nearest.
      const e1 = Math.hypot(handX0 + Math.sin(ik.aU * D2R) * U_ARM - elbLX, handY0 + Math.cos(ik.aU * D2R) * U_ARM - elbLY);
      const e2 = Math.hypot(handX0 + Math.sin(ik2.aU * D2R) * U_ARM - elbLX, handY0 + Math.cos(ik2.aU * D2R) * U_ARM - elbLY);
      const sol = e1 <= e2 ? ik : ik2;
      pose.rAU = sol.aU;
      pose.rAL = sol.aL;
    }
    // UPGRADE FIX-1b (audit Part 2, P0 — THE HAND ON THE HEADLINE, root
    // cause): the keep-out test above checks the SHOULDER anchor, so a
    // forearm that swings INTO a registered reading column while the
    // shoulder stays clear shipped uncorrected — the measured e4-out
    // reprise frame (+2.2s) printed the fist over the serif's first word.
    // The test now runs on the FK'd HAND as well: when the drawn hand falls
    // inside a reading rect, the solve re-aims at the nearest edge point,
    // clamped into honest arm reach. Pure f(pose, rects) — scrub-safe.
    {
      const fkAU = pose.rAU * D2R, fkAL = pose.rAL * D2R;
      const hxL = handX0 + Math.sin(fkAU) * U_ARM + Math.sin(fkAL) * L_ARM;
      const hyL = handY0 + Math.cos(fkAU) * U_ARM + Math.cos(fkAL) * L_ARM;
      // U-1b margin: the test point is the WRIST; the point/mitten glyph's tip
      // reaches ~1.5 hand-units past it (~60 screen px at the hero rig). The
      // margin must cover the glyph tip or the finger still plates the edge
      // glyphs (measured: wrist 36px clear, fingertip ON the 'T').
      const handHit = keepout.handBlocked(hxL, hyL, cx, groundY, scale, 96);
      if (typeof process !== 'undefined' && process.env.DBG_PT) console.log('[dbg-h] hand scene', (cx+hxL*scale).toFixed(0), (groundY+hyL*scale).toFixed(0), 'hit', handHit ? handHit.label : 'no', 'walk', r.walkPhase !== undefined, 'contact', r.contact ? 'yes' : 'no', 'pointAt', r.pointAt ? (r.pointAt.enforce ? 'enforce' : 'strength') : 'no');
      if (typeof process !== 'undefined' && process.env.DBG_PT) console.log('[dbg-h] hand local', hxL.toFixed(0), hyL.toFixed(0), 'hit', handHit ? handHit.label : 'no', 'cx', cx.toFixed(0), 'gy', groundY.toFixed(0), 'sc', scale.toFixed(2), 'rects', JSON.stringify(keepout.keepOutRects()), );
      if (handHit) {
        const dxT = handHit.x - handX0, dyT = handHit.y - handY0;
        const dT = Math.hypot(dxT, dyT) || 1;
        const REACH2 = (U_ARM + L_ARM) * 0.98;
        const tx2 = dT > REACH2 ? handX0 + (dxT / dT) * REACH2 : handHit.x;
        const ty2 = dT > REACH2 ? handY0 + (dyT / dT) * REACH2 : handHit.y;
        const elbLX2 = handX0 + Math.sin(pose.rAU * D2R) * U_ARM;
        const elbLY2 = handY0 + Math.cos(pose.rAU * D2R) * U_ARM;
        const ikA = armIk(handX0, handY0, tx2, ty2, U_ARM, L_ARM, 1);
        const ikB = armIk(handX0, handY0, tx2, ty2, U_ARM, L_ARM, -1);
        // U7 follow-up (THE ELBOW THROUGH THE COLUMN): the pushed HAND can
        // clear the reading rect while the solved ELBOW stays inside it —
        // the forearm then crosses the glyphs the hand avoided (measured on
        // the e1-intro block-3 frame). Pick the IK solution whose ELBOW is
        // outside the rect; when both elbows sit inside, drop the arm to
        // the resting register — the gesture yields to the type.
        const elbInside = (ik3: { aU: number; aL: number }): boolean => {
          const ex3 = handX0 + Math.sin(ik3.aU * D2R) * U_ARM;
          const ey3 = handY0 + Math.cos(ik3.aU * D2R) * U_ARM;
          const hit3 = keepout.handBlocked(ex3, ey3, cx, groundY, scale, 12);
          return hit3 !== null;
        };
        const aInside = elbInside(ikA);
        const bInside = elbInside(ikB);
        let sol2: { aU: number; aL: number };
        if (aInside && bInside) {
          sol2 = { aU: 10, aL: 8 };
        } else {
          sol2 = aInside ? ikB : bInside ? ikA : (Math.hypot(handX0 + Math.sin(ikA.aU * D2R) * U_ARM - elbLX2, handY0 + Math.cos(ikA.aU * D2R) * U_ARM - elbLY2) <= Math.hypot(handX0 + Math.sin(ikB.aU * D2R) * U_ARM - elbLX2, handY0 + Math.cos(ikB.aU * D2R) * U_ARM - elbLY2) ? ikA : ikB);
        }
        pose.rAU = sol2.aU;
        pose.rAL = sol2.aL;
      }
    }
    return limb2(ctx, handX0, handY0, pose.rAU, pose.rAL, U_ARM, L_ARM, INK.armNear[0] * heroArmW, INK.armNear[1] * heroArmW, INK.armNear[2] * heroArmW, nearArmCol, 0, 0.92); // iter-3: elbow mass (+ F-16 hero band)
  })();
  bbTouch(hand.ex, hand.ey, 18); // PHASE 3 bbox: near hand glyph
  // 100-JUDGE PANEL REPORT (fix A3 — THE ROLLED SLEEVE, near arm): same
  // band as the far arm — the near limb is the one the camera reads.
  // A3 RE-SPEC (Frame Quality Review §A3 — ONE GARMENT PER ZONE): on the
  // HOST the cuff fused with the scarf knot + collar break + shoulder cap
  // into one dark hunched mass at the near shoulder (the decayCurves
  // close-up) — the vest's gold panel lost its top edge. The host wears
  // ONE garment per silhouette zone: the vest owns the shoulder, the cuff
  // retires. The cast (prof/worker) keeps its cuff — it is their costume
  // language, and their torsos do not carry the scarf/knot stack.
  if (prof || worker) {
    // U8: the near arm's rolled sleeve — deep bronze on the prof's gold
    // vest, deep ink-teal on the cast (same rule as the far arm above).
    taper(ctx,
      neckX + 4 + Math.sin(shT) * 4, neckY + 3 - Math.sin(shT) * 9 + shDrop,
      neckX + 4 + Math.sin(shT) * 4 + Math.sin(pose.rAU * D2R) * U_ARM * 0.58,
      neckY + 3 - Math.sin(shT) * 9 + shDrop + Math.cos(pose.rAU * D2R) * U_ARM * 0.58,
      INK.armNear[0] + 5, INK.armNear[0] - 1, prof ? '#A8851B' : '#12241F');
  }
  // AUDIT-ROUND-3 (Fix 1): the torso rim light block that drew here is
  // RETIRED — see the note above the near arm. One light edge (the
  // head's rim) per figure; the torso is mass, not chrome.
  // AUDIT-ROUND-2 (fix 19 — CONTACT): the small soft shadow where the near
  // hand meets the presented object — the K's stem (leanOnK / kContact) and
  // every CONTACT-VERB staging (pie rim, rack face, 493 wall). Drawn just
  // UNDER the hand glyph so the hand lands ON the object.
  // U1c (Frame Quality Review — PRESS SHADOW ONLY WHERE THE FIGURE OWNS THE
  // SURFACE): on generic contact beats the solved hand can land UNDER a
  // later-drawn pill/card (the chip contact), and the press shadow then
  // floats beside the plate as a grey smudge attached to nothing. The
  // press-point shadow now draws ONLY on kContact stagings (leanOnK, the
  // K's stem) where the figure owns the pressed surface; generic contact
  // keeps the hand glyph's own contact-size step as the pressure cue.
  if (r.kContact) {
    // 100-JUDGE PANEL REPORT (defect D6 — THE SHADOW IN THE AIR): the
    // contact ellipse drew at hand + (+2, +7) — BELOW the hand — so on
    // vertical surfaces (the K stem) it floated in the air BESIDE the
    // object, a grey oval attached to nothing (the naming-beat frames).
    // The press-point shadow now sits centered ON the hand and rotates to
    // the FOREARM direction (canvas rotation pi/2 - a aligns the major
    // axis with the (sin a, cos a) limb convention): wherever the hand
    // presses — stem, wall, pie rim — the shadow reads as pressure AT the
    // contact, never as a floating smudge.
    // PHASE 1 round 3 (panel: "contact shadows soft — verify at 1x"): the
    // press-point shadow deepens one register (0.30 → 0.42) and widens
    // (24x10 → 30x12) so the junction reads at feed scale on both cream
    // and white surfaces.
    ctx.fillStyle = rgba(PALETTE.shadow, 0.42);
    ctx.beginPath();
    ctx.ellipse(hand.ex, hand.ey, 30, 12, Math.PI / 2 - pose.rAL * D2R, 0, Math.PI * 2);
    ctx.fill();
  }
  // P0-2 + AUDIT-2 / 1.3 (report §10.2, C5): TWO GLYPHS — the fan at hero
  // scale, the mitten below rig scale 0.85 (BLUEPRINT: threshold 1.0 ->
  // 0.85 so the glyph never switches mid-scene on a scaled host),
  // selected right here.
  // PHASE 1 round 5 (the panel's "no palm pad" note): a hand mid-contact
  // draws one size step up so the pad reads at feed scale — a pressing palm,
  // not a tapered limb tip.
  // VFX-R2 F-18 (second half): the THUMBS-UP gesture hand — the 'thumb'
  // prop rides the open glyph at ANY rig, and the editorial takeaway host
  // stages at rig 1.3 where the 20px screen floor dominates, so the raised
  // hand read as a bare arm tip at 320px (verified 906.5s). The gesture
  // hand's glyph unit grows at rigs >= 1.3 when the pose carries the
  // thumb prop (or an explicit fist) — the like/subscribe vocabulary reads
  // as a HAND at feed scale. Resting mittens keep their certified size.
  // VFX-R3 FIX (V-08 — THE CLUB FIST): the fist tier ran 1.78x its glyph
  // unit at rig >= 1.3 — the end-screen's resting contact fist measured as
  // an oversized dark mitt against the hero silhouette (report V-08). The
  // fist tier drops to 1.45x — inside the engine's own proportion law
  // (hand mass <= ~1.3-1.6x wrist, A2/U2), the thumb-prop tier keeps 1.78x
  // because the thumb ADDS silhouette the fist lacks.
  // Benchmark: the rig's own hand-mass law (A2 RE-SPEC / U2 Part 3).
  handGlyph(ctx, hand.ex, hand.ey, pose.rAL, (r.contact ? 19 : 16) * ((r.prop === 'thumb' || pose.rHand === 'fist') && scale >= 1.3 ? (pose.rHand === 'fist' && !r.prop ? 1.45 : 1.78) : 1), ink, scale, pose.rHand, grip, INK.armNear[2] * 0.92 * heroArmW * ((r.prop === 'thumb' || pose.rHand === 'fist') && scale >= 1.3 ? 1.3 : 1)); // U9 cap feeds the gesture tier too (+ F-18: the fist glyph's 0.6 mass constant compensates so the DRAWN mass reads ~1.3x the open mitten)
  // 100-JUDGE PANEL / Phase 1 item 4 — CAST BY SILHOUETTE (report §6
  // Phase 1): "the count host gets rolled sleeves." When the near hand
  // runs a count glyph, the sleeve's cuff ROLLS — a bright ivory band at
  // the forearm's 30% point (just above where the count fingers root),
  // on the goldDeep sleeve so it reads as folded cloth at 320px. The
  // counting gesture becomes WORK: a body preparing to count, not a
  // mannequin that always had bare arms.
  // AUDIT-ROUND-3 iter-2: the cuff keeps drawing on the ink arm (an ivory
  // band reads as a rolled sleeve on ink exactly as it did on gold) —
  // the counting gesture keeps its work cue.
  if (pose.rHand && pose.rHand.startsWith('count') && !prof) {
    const aL = pose.rAL * D2R;
    const sx3 = neckX + 4 + Math.sin(shT) * 4;
    const sy3 = neckY + 3 - Math.sin(shT) * 9 + shDrop;
    const aU3 = pose.rAU * Math.PI / 180;
    // the cuff sits at 30% along the FOREARM (upper-arm end → hand)
    const exU = sx3 + Math.sin(aU3) * U_ARM;
    const eyU = sy3 + Math.cos(aU3) * U_ARM;
    const cfx = exU + Math.sin(aL) * L_ARM * 0.3;
    const cfy = eyU + Math.cos(aL) * L_ARM * 0.3;
    ctx.save();
    ctx.translate(cfx, cfy);
    ctx.rotate(aL);
    ctx.fillStyle = '#F7EFD8';
    roundRect(ctx, -6.5, -9, 13, 18, 4);
    ctx.fill();
    ctx.restore();
  }
  if (r.prop === 'holdCard') {
    // P2 (Verdict report — HOLD AND BALANCE THE NUMBERS): the host HOLDS a
    // stat card's edge — the grip hand clamps the card's short side, the
    // card leans off the forearm (a held object, never a floating decal).
    // White card, gold number band, ink outline: a miniature of the film's
    // stat-card language, drawn at the near hand so the hold is exact.
    // U-S4: the raised hand carried the card INTO the serif headline
    // (verified frame g12 — the card plated "ot know,"). When the prop
    // would cross the declared type-column edge, the card lowers to hip
    // height (below the headline band) instead.
    // Any raised card inside a type-column scene rides at hip height — the
    // measured g12 case missed the horizontal gate by 12px and still plated
    // the serif line. The band test alone is the law.
    const cardLow = r.propMaxX !== undefined && hand.ey - 26 < 560;
    // U3b (Part 3 upgrade — THE CARD NEVER HIDES THE FACE): the card rides
    // the raised hand at face height — on the tax-minefield beats it plated
    // the presenter's own mouth for the whole scene. When the card anchor
    // rises above the chest line, it re-anchors to the chest band: the hold
    // stays attached (the grip bar rides the same anchor), the face stays
    // readable. Benchmark: a presenter never occludes their own face with
    // a prop (Part 3 U3).
    const chestY = groundY - 150 * scale;
    let cardAnchorY = hand.ey - 26 < chestY + 40 ? chestY : hand.ey - 26;
    // P0-B (upgrade kit — THE PROP NEVER PLATES READING TEXT): the held
    // card's own rect joins the keep-out test. When the card's anchor band
    // lands inside any registered reading rect (a bar-row label, a ledger
    // value), the card re-anchors to the HIP band — below the label row,
    // still attached to the grip, never over the words.
    if (keepout.handBlocked(hand.ex + 30, cardAnchorY - 6, cx, groundY, scale, 88)) {
      cardAnchorY = groundY - 84 * scale;
    }
    notePropDraw('holdCard');
    ctx.save();
    // U-S4: when the type-column law fires, the card re-anchors to the
    // BODY's hip (param-space) — a +offset from a raised hand left it
    // floating mid-air (measured). Hip = groundY - 150·scale, beside the
    // thigh: attached, below the headline band, inside the body column.
    ctx.translate(hand.ex + 10, cardAnchorY); // U-S4: reverted to the hand anchor (attempt log in the audit report); U3b: chest clamp
    ctx.rotate(-0.12 + Math.sin(t / 900 + seed) * 0.02);
    ctx.fillStyle = PALETTE.card;
    roundRect(ctx, -4, -30, 52, 64, 7);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    roundRect(ctx, -4, -30, 52, 64, 7);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, 4, -20, 36, 14, 4);
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.75);
    roundRect(ctx, 4, 2, 30, 5, 2.5);
    ctx.fill();
    roundRect(ctx, 4, 12, 24, 5, 2.5);
    ctx.fill();
    ctx.restore();
    // the grip bar across the card edge — the fingers wrap the short side
    // R17 (visual audit Part 3): the grip bar now draws INSIDE the card's
    // rotated space — the fingers wrap a card that visibly leans, instead
    // of a vertical bar on a tilted card.
    ctx.save();
    ctx.translate(hand.ex + 10, cardAnchorY);
    ctx.rotate(-0.12 + Math.sin(t / 900 + seed) * 0.02);
    ctx.fillStyle = ink;
    roundRect(ctx, -8, -8, 12, 30, 5);
    ctx.fill();
    ctx.restore();
  }
  if (r.prop === 'padlock') {
    // U14 (Frame Quality Review C-11 — THE PROP MUST READ INSTANTLY): the
    // seven-year lockup beat's prop was a coin stack that read as a gold
    // toy spring at feed scale. The lock IS the story: three ink chain
    // links hang from the near hand into a gold-shackled padlock body —
    // a held lock, swinging one hair with the weight-shift clock.
    notePropDraw('padlock');
    const swing = Math.sin(t / 2100 + seed * 2.3) * 0.06;
    ctx.save();
    ctx.translate(hand.ex + 10, hand.ey);
    ctx.rotate(swing);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5.5;
    for (let li = 0; li < 3; li++) {
      ctx.beginPath();
      ctx.ellipse(0, 16 + li * 13, 6.5, 8.5, li % 2 ? 0.7 : -0.7, 0, Math.PI * 2);
      ctx.stroke();
    }
    // the shackle
    ctx.strokeStyle = PALETTE.goldDeep;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 62, 12, Math.PI, Math.PI * 2);
    ctx.stroke();
    // the body — the film's gold register, ink outline
    ctx.fillStyle = PALETTE.goldDisplay;
    roundRect(ctx, -15, 60, 30, 26, 6);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    roundRect(ctx, -15, 60, 30, 26, 6);
    ctx.stroke();
    // the keyhole
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(0, 71, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-1.6, 72, 3.2, 7);
    ctx.restore();
  }
  if (r.prop === 'coinStack') {
    // P2 (Verdict report — BALANCE A COIN STACK ON A PALM): five coins on
    // the upturned near palm, the stack swaying a hair with the weight-shift
    // clock (balance is a live act, not a decal). Gold rims + ink edges so
    // the stack reads at feed scale; the palm rides the 'open' glyph when
    // the scene does not override it.
    notePropDraw('coinStack');
    const sway = Math.sin(t / 2400 + seed * 3.1) * 1.6;
    for (let c = 0; c < 5; c++) {
      // UPGRADE F-23: the stack seats ON the palm (bottom coin's lower edge
      // touches the hand point; the column centers over the palm) — the
      // old +14/-8 offsets floated it just above the hand line.
      const cy2 = hand.ey - 5 - c * 7.5;
      const cxo = hand.ex + 10 + sway * (c / 4);
      ctx.fillStyle = PALETTE.goldDisplay;
      ctx.beginPath();
      ctx.ellipse(cxo, cy2, 13, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  if (r.prop === 'thumb') {
    // a short stub above the fist — reads as a raised thumb at any scale
    // R18 (visual audit Part 3): the stub tilts with the forearm angle —
    // a lowered fist's thumb no longer floats screen-up detached from the
    // wrist line.
    ctx.strokeStyle = ink;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.save();
    ctx.translate(hand.ex, hand.ey - 4);
    ctx.rotate((pose.rAL * D2R) * 0.8);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(3, -24);
    ctx.stroke();
    ctx.restore();
  }
  if (r.prop === 'coffee') {
    notePropDraw('coffee');
    // the second character's mug — upright regardless of arm angle
    ctx.save();
    ctx.translate(hand.ex, hand.ey + 6);
    // cup body
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    roundRect(ctx, -14, -12, 28, 32, 6);
    ctx.fill();
    ctx.stroke();
    // handle on the outer (screen-right) side
    ctx.beginPath();
    ctx.arc(17, 4, 9, -Math.PI / 2.2, Math.PI / 2.2);
    ctx.stroke();
    // coffee surface
    ctx.fillStyle = rgba('#8F6E12', 0.9);
    roundRect(ctx, -10, -9, 20, 6, 3);
    ctx.fill();
    // steam — two deterministic wisps
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.55);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let s = 0; s < 2; s++) {
      const ph = t / 640 + s * 2.4;
      ctx.beginPath();
      ctx.moveTo(-4 + s * 9, -14);
      ctx.quadraticCurveTo(
        -4 + s * 9 + Math.sin(ph) * 7, -26,
        -4 + s * 9 + Math.sin(ph + 1.2) * 9, -38
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  // ── 100-JUDGE PANEL / PHASE 2 item 5 — CAST PROPS: briefcase / lunchbox ──
  // One-beat silhouette reads on the ownerWorker pair: the OWNER's hard
  // case (ink body, gold clasp — the capital he carries) and the WORKER's
  // domed lunchbox (cream body, coral lid — the shift he brings). Both hang
  // from the FAR hand (the near arm belongs to climb / facepalm), riding
  // farHand's solved position with the walk's own swing — a held prop, never
  // a floating decal (the audit's "nothing free-floats" rule).
  if ((r.briefcase || r.lunchbox || r.ingotCase) && farHandRef && farHandFresh) {
    const swing = Math.sin(t / 340 + seed * 2.2) * 0.09;
    ctx.save();
    // the prop hangs FROM the hand (handle at the grip) — the case body
    // starts at the hand line so the carry reads held, never dragged.
    // U8c (Part 3 upgrade — THE CASE NEVER RIDES A RAISED ARM): on the
    // reprise walks the far arm swings up and the case rode at head
    // height like a waiter's tray. The anchor clamps to the hip line
    // (groundY - 118*scale): a carried case lives at hip height, whatever
    // the arm does. Benchmark: the briefcase-carry grammar of premium
    // character animation (Part 3 U8).
    const caseY = Math.max(farHandRef.ey + 2, groundY - 118 * scale);
    ctx.translate(farHandRef.ex, caseY);
    ctx.rotate(swing);
    ctx.lineWidth = 4;
    ctx.strokeStyle = ink;
    if (r.ingotCase) {
      // U4: the INGOT case — deep gold body, champagne seam, the brand
      // ingot on the flap. The MD carries the ledger he narrates.
      notePropDraw('ingotCase');
      ctx.fillStyle = PALETTE.goldDeep;
      roundRect(ctx, -24, -6, 48, 36, 6);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = rgba('#F7EFD8', 0.85);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-24, 8);
      ctx.lineTo(24, 8);
      ctx.stroke();
      drawIngot(ctx, 0, 22, 16, PALETTE.goldDisplay);
      // the handle at the grip
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(0, -8, 9, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    } else if (r.briefcase) {
      notePropDraw('briefcase');
      // the hard case — ink body, gold clasp, the handle at the hand
      ctx.fillStyle = PALETTE.ink;
      roundRect(ctx, -27, -6, 54, 40, 7);
      ctx.fill();
      ctx.stroke();
      // the seam + clasp
      ctx.strokeStyle = rgba('#F7EFD8', 0.85);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-27, 9);
      ctx.lineTo(27, 9);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, -6, 5, 12, 9, 3);
      ctx.fill();
    } else {
      notePropDraw('lunchbox');
    // the lunchbox — cream body, coral lid, wire handle
      ctx.fillStyle = '#F6F1E3';
      roundRect(ctx, -22, -4, 44, 34, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.down;
      roundRect(ctx, -22, -4, 44, 13, 6);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(0, -6, 10, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      // the latch
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, -5, 8, 10, 7, 2.5);
      ctx.fill();
    }
    ctx.restore();
  }

  // head — tilt + eye glints + subtle cheek warmth
  // B4 MARKET-STANDARD FIX (review report B4 [P2] — THE DISCONNECTED
  // GAZE): the look value is computed UP FRONT so it can drive the HEAD,
  // not only the pupils — the audit's own rule ("head yaw first, eyes
  // second") at amplitudes that survive the 320 gate.
  const lookBase = clamp01((r.look ?? 0) * 0.5 + 0.5) * 2 - 1;
  let look = clamp(lookBase + Math.sin(t / 7400 + seed * 1.4) * 0.15, -1, 1);
  // U10: a scene-space gaze target overrides the scalar — the head yaw and
  // the pupil travel both commit to the declared target (the other
  // character / the verdict number).
  if (r.gazeAt) {
    const lx = (r.gazeAt.x - cx) / scale;   // scene → rig-local
    look = clamp((lx - neckX) / 350, -1, 1);
  }
  const tiltR = headTiltCap * D2R; // FIX F-09: the capped head tilt (see the definition above)
  // AUDIT-ROUND-2 (fix 11 — HEAD YAW AT CONTENT): the whole head pivots
  // about the NECK joint by pose.headYaw. The head displaces toward the
  // content and its features rotate with it — a genuine 2D head turn.
  // The pupils' look travel rides ON TOP (eyeDX below), exactly as the
  // audit specified: "the audience reads connection through the head yaw
  // first, eyes second".
  // B4: the look's own ±14° yaw rides ON TOP of the pose's pointBias
  // yaw, clamped to the raised AMP.headYawDeg cap — at the editorial rig
  // that is ~24px of head displacement toward content half a frame away
  // (the old register produced ~10px toward content 600px distant).
  const yawEff = clamp((pose.headYaw ?? 0) + look * 14, -AMP.headYawDeg, AMP.headYawDeg);
  const yawR = yawEff * D2R;
  // A4 RE-SPEC (Frame Quality Review §A4 — THE FLOATING HEAD): the head
  // centre sat 24 units above the neck anchor while the collar wrap drew
  // at neckY+1 — a daylight sliver of background between chin and collar
  // on every hero close-up (the "bobblehead assembly" check the eye runs
  // on any character). The head drops 2 units onto the collar: chin,
  // collar wrap and knot read as assembled anatomy.
  // C1 RE-SPEC (100-Judge Frame Audit): the head anchor drops 32 -> 29
  // units above the neck — the lollipop-gap neck shortens with the smaller
  // skull so the head sits ON the body, not above it.
  const headCX = neckX + Math.sin(tiltR) * (10 + 19);
  const headCY = neckY - Math.cos(tiltR) * (10 + 19);
  bbTouch(headCX, headCY, 31 * (r.faceScale ?? 1) + 6); // FP0: the shrunken egg + crest
  // AUDIT-ROUND-2 (fix 14): nod pulse 4 → 7px — the word-accent nod
  // survives the 320px gate.
  // B13: the word-accent nod rides 11px (was 7) — the head ANSWERS the
  // accent at feed scale instead of whispering it.
  const nod = (r.nod ?? 0) * 11;
  // P1-1 (report): face scale for close staging — applied around the head
  // centre so the neck attachment point stays put; only the face grows.
  // 100-JUDGE PANEL / Phase 1 item 2 — HEAD CARICATURE, NOT FLOORS
  // (report §6 Phase 1): "raise the becker head to 1.25x its
  // body-proportional size and let the eye radius run to 9 units at
  // host scale; brow arcs widen to 6px. Caricature replaces the eyeFloor
  // mechanism on hero scales." Default faceScale 1 -> 1.25 (explicit
  // caller overrides still win); eye radius 7.5 -> 9 and brow stroke
  // 4.6 -> 6 below.
  // D-8 / P1 (100-judge dossier): faceScale caps at 1.1 outside reaction
  // windows — the 1.25 default inflated the face past caricature into
  // googly (explicit close-up overrides still win).
  const faceS = r.faceScale ?? 1.0; // A6: the default figure stops inflating the head; explicit close-up overrides unchanged
  // U5/C1 — FEED-SIZE IDENTITY BOOST: the face's identity marks (glasses
  // wire, hair crest, mouth) starve below rig 2.2 — the marks that VANISH
  // first get a 1.35x size boost on their own floors (positions unchanged)
  // while hero rigs >= 2.2 keep their certified draw byte-identical.
  const feedBoost = scale < 2.2 ? 1.35 : 1.0;
  // U1 (Part 3 upgrade — FACE REBUILD, fixes S-01): proportionate anchors
  // derived from the skull constants instead of scattered magic numbers.
  // The eye line sits at egg-center minus 10% of the egg height; the mouth
  // sits a chin-distance 0.55 * egg height BELOW the eye line; the nose and
  // cheeks fill the span between. Benchmark: the classical caricature grid
  // (eyes ~45%, nose ~62%, mouth ~72% of head height) — the blank-lower-
  // half egg the review convicted is geometrically impossible with these
  // anchors (Part 3 U1).
  const EGG_RX = 38, EGG_RY = 44;
  const EYE_Y = -6;                                  // egg center (−1) minus ~10% of EGG_RY
  const MOUTH_Y = EYE_Y + EGG_RY * 0.55;             // 18.2 — the chin-distance anchor
  // P1-1 (100-judge audit, Table 3 — HEAD REDESIGN): the shipped head
  // (cream fill + 14px ink outline) read as "a dark ring around a tan
  // disc — big-head/ninja-hood stick figure": the outline is heavy
  // enough to read as a HOOD, and at 320px the interior features
  // dissolve leaving exactly the ninja silhouette. Three styles:
  //   'classic' — shipped (the A/B control);
  //   'thin'    — same head, outline 14 → 9.5px: a drawn line, not a hood;
  //   'becker'  — solid ink head, white dot eyes + white mouth, zero
  //               interior clutter — silhouette-first, readable at 20px.
  // A/B VERDICT (panel, 320px shock close-up): becker > thin > classic —
  // "silhouette-first wins: every saved interior pixel becomes emotional
  // signal". BECKER ships as the film's head. See AB_P1-1_*.png frames.
  // 100-JUDGE DOSSIER / P1 (head v3): the film's own THUMBNAIL is the
  // strongest character asset — an ivory-white head with ink contour and
  // ink features — and the viewer who clicks it meets a stranger. The
  // HOST (the only unvariant character) now ships the thumbnail head:
  //   'ivory'   — #F6F1E3 fill, 9.5px ink contour, ink pupils in small
  //               sclera, ink brows/mouth, the full expression rig;
  //   'becker'  — KEPT for the prof/worker variants (cast by silhouette:
  //               different PEOPLE stay ink-headed, with the D-8 pupil fix).
  // 100-JUDGE VISUAL AUDIT (Fix 4 — ONE CAST LANGUAGE): the solid-ink becker
  // heads shipped the prof/worker as a SECOND art style inside the frame —
  // "two design languages, one film" was the panel's cast-clash conviction.
  // The cast now wears the host's OWN head language (ivory egg + ink
  // contour + ink dot eyes) and stays silhouette-different through GEAR
  // and MASS: the prof keeps his bold round glasses, the worker his flat
  // cap; both keep their ink torsos and props. Same face grammar,
  // different people.
  // U4: the suit joins the ONE CAST LANGUAGE — ivory egg + ink contour,
  // silhouette-differentiated by gear and mass (the dark suit + tie), not
  // by a second art style. (A 'suit' variant falling through to the becker
  // head shipped a featureless black egg — Fix 4's own conviction.)
  const hostIvory = !r.variant || r.variant === 'prof' || r.variant === 'worker' || r.variant === 'suit';
  const headStyle = r.headStyle ?? (hostIvory ? 'ivory' : 'becker');
  const becker = headStyle === 'becker';
  const ivory = headStyle === 'ivory';
  const headStroke = becker ? 0 : headStyle === 'thin' || ivory ? 9.5 : INK.headStroke;
  ctx.save();
  if (yawR !== 0) {
    // fix 11: pivot about the neck joint — the head leans around its
    // anatomical anchor, displacing toward the content
    ctx.translate(neckX, neckY);
    ctx.rotate(yawR);
    ctx.translate(-neckX, -neckY);
  }
  // 100-JUDGE VISUAL AUDIT (Phase 1 — THE NECK BREAK): on look-turns the
  // head TRANSLATES toward the look direction (up to 9 head-units at full
  // yaw) on top of the neck-pivot rotation — the silhouette reads as the
  // neck bending toward the content, the caricature turn a rigid pivot
  // can never give. Pure function of the EFFECTIVE yaw (B4: pose yaw +
  // look-driven yaw, the turn the head actually makes).
  // R16 (visual audit Part 3): neckBreak 9 → 5 and the yaw squash 12% → 6%
  // — the full-yaw head no longer over-rotates into the rubber-neck read.
  const neckBreak = Math.min(1, Math.abs(yawEff) / AMP.headYawDeg) * 5 * Math.sign(yawEff || 1);
  ctx.translate(headCX + neckBreak, headCY + nod);
  // PREMIUM UPGRADE 3D-3: PSEUDO-3D HEAD TURN. The head narrows as it turns
  // (scaleX squash proportional to yaw) — a cheap 2.5D read that the head is
  // rotating in 3D, not just pivoting in 2D. At full yaw (14°) the head
  // compresses to 88% width, reading as a head turning away.
  const yawMag = Math.abs(yawEff / AMP.headYawDeg);
  // PLAYBOOK P3 (report §8.1 — JAW/CHEEK CHANNEL): a 12px mouth is
  // sub-pixel at the feed; the HEAD itself must act. On the OPEN visemes
  // (A/E/H envelope or C/E/F/H shapes) the head squash-drives: 4%
  // vertical squash and the chin anchor drops 3 units — the whole skull
  // reads "jaw open" at 320px. Computed here (before the transform
  // consumes it); the mouth block below reuses the same viseme.
  let jawOpen = 0;
  {
    let vmPre: import('./stickman-v2').Viseme = 'X';
    if (r.talk && (r.talk > 0.15) && (r as any).wordTexts && (r as any).wordTimes) {
      vmPre = visemeAt((r as any).beatT ?? 0, (r as any).wordTimes ?? [], (r as any).wordTexts ?? []);
    }
    const openShape = vmPre === 'C' || vmPre === 'E' || vmPre === 'F' || vmPre === 'H';
    jawOpen = openShape ? clamp01(r.talk ?? 0) : (r.talk ?? 0) > 0.55 ? ((r.talk ?? 0) - 0.55) / 0.45 : 0;
  }
  // the jaw channel rides the head scale — squash on the vertical axis
  // (jaw open = the skull shortens) and a matching widening on X (volume
  // preservation, the classic squash-and-stretch pair).
  // P1 head v3 (100-judge dossier): the head space shrank 13% — head-to-body
  // proportion moved from bobblehead (≈1:3.4) toward the premium 1:4.5 band.
  // 100-JUDGE AUDIT / fix 6.1 (THE SIGNATURE SILHOUETTE): 0.87 -> 0.93 AND
  // the egg itself grows 32×38 -> 35×42 — the audit's prescription is a head
  // at 1.25x body-proportional size with ONE permanent signature feature
  // (the host's round ink glasses, drawn below). The caricature must own the
  // feed: a bigger head + glasses ink reads as "this channel" at 320px.
  // FP0 (Visual Verdict P0 — THE 4.5-HEAD REBALANCE): the audit measured the
  // drawn figure at ~2.3 heads of body under a head owning ~40% of its
  // height — bobblehead, not the Becker caricature band. The egg scales to
  // 0.72x its local units (HEAD_SHRINK 0.93 -> 0.67) and the head centre
  // drops onto the neck (offset 29.7 -> 24 body units). Feature floors are
  // screen-space, so the face fill GROWS back to the premium band inside the
  // smaller skull automatically. Target: head <= 26% of drawn height.
  // P1 U4 (THUMBNAIL-FACE PARITY — THE BIGGER IVORY EGG): the FP0 shrink
  // (0.67) undershot the thumbnail's head mass — the audit's parity check
  // wants the film's close-up to read as the head the viewer clicked. The
  // egg grows +6% (0.67 → 0.71); the thicker contour (headStroke 14) and
  // the larger glasses wire land with it.
  // A6 MARKET-STANDARD FIX (review report A6 [P1] — THE BOBBLEHEAD): one
  // canon proportion at every rig. The drawn head drops from 0.71 to 0.62
  // of its local egg so the head owns ≤ 24% of the full-body height (out
  // of the bobblehead band the FP0 verdict named), and the faceScale
  // default 1.1 → 1.0 — the close-up staging keeps its explicit override,
  // the default figure stops inflating the head. The screen-space feature
  // floors auto-compensate, so the FACE the viewer meets is the same face
  // at 320px and at 1080p (the parity the audits kept re-fixing in both
  // directions).
  // C1 RE-SPEC (100-Judge Frame Audit — BOBBLEHEAD PROPORTION, P0): 0.62
  // still put the head at ~21% of the drawn height on an oval egg — the
  // body read as scaffolding under it. The audit's prescription: a 4.5-5
  // head caricature. The egg drops to 0.52 of its local units AND widens
  // 35x42 -> 38x44 — a squarer SKULL instead of a taller OVAL — and the
  // neck anchor shortens 22 -> 19 units so the crown-to-body gap closes.
  // Net: the head owns ~18% of the drawn height, inside the premium band,
  // while the screen-space feature floors keep the FACE the same size the
  // viewer already recognizes (the parity rule every audit re-affirms).
  const HEAD_SHRINK = 0.52;
  // M1: the head rides the landing compress — 6% squat / 6% wide at full
  // landK (the torso+head unit squash; 1.0 multipliers at landK 0 keep the
  // default draw byte-identical).
  ctx.scale(faceS * HEAD_SHRINK * (1 - 0.06 * yawMag) * (1 + jawOpen * 0.04) * (1 + 0.06 * landK),
    faceS * HEAD_SHRINK * (1 - jawOpen * 0.04) * (1 - 0.06 * landK));
  // Panel round 2: the head outline yaws ±14° about the neck; the FACE
  // rotates an additional fraction of the same term about the head's own
  // centre (+6° at full yaw) — the features lead the turn the way a real
  // head leads a look, without breaking the audit's 14° silhouette cap.
  ctx.rotate(tiltR * 0.6 + yawR * 0.45);
  // soft head shadow for depth
  // PHASE-0 (panel report §7-D4 — ONE LIGHT): the form shade used to sit at
  // (+3, +5) — light falling on the head's lower-RIGHT while the figure's
  // own ground shadow falls lower-LEFT, two lighting systems inside one
  // character. It now sits (−4, +4): the shade on the side the key light
  // (upper right) actually leaves dark.
  ctx.fillStyle = rgba(PALETTE.shadow, 0.10);
  ctx.beginPath();
  ctx.ellipse(-4, 4, 38, 44, 0, 0, Math.PI * 2);
  ctx.fill();
  // PREMIUM UPGRADE C1: EGG HEAD. The circle (34x34) is replaced with an
  // egg ellipse (32 wide × 39 tall) + a chin extension + a nose wedge.
  // A circle reads as a ball/bullet; an egg reads as a skull. This is the
  // single highest-leverage character upgrade — the audience locks onto
  // the head first. The chin gives a jawline; the nose gives facial depth.
  ctx.fillStyle = becker ? ink : ivory ? '#F9F2DF' : '#E8D5B7';
  ctx.strokeStyle = ink;
  // 100-JUDGE PANEL REPORT (fix A1 — THE HELMET RING): the contour width
  // was in LOCAL units (9.5) multiplied by the whole head transform — at
  // the host's rig 2.6 × faceS 1.1 × HEAD_SHRINK 0.87 it rendered as a
  // ~24px ink ring on an 83px-wide head: 30% of the head's width, the
  // "motorcycle helmet" read. The contour is now a SCREEN-SPACE constant:
  // 4.5px at every rig, the drawn-line weight a premium character carries
  // (divide the target by the accumulated scale inside the transform).
  // R8 (visual audit Part 3 — LINE-WEIGHT HIERARCHY): 4.5px made the head
  // — the identity-carrying line — the LIGHTEST major stroke on the figure
  // (torso outline runs ~9.3px). 7.2px keeps it a drawn line (no helmet
  // read) while restoring the hierarchy: torso > head > detail.
  ctx.lineWidth = headStroke === 0 ? 0 : 7.2 / (scale * faceS * HEAD_SHRINK);
  // the egg — taller than wide, slightly offset up for chin room
  // B14 (Visual Quality Audit — INK CONSISTENCY): the head contour was a
  // clean constant-width vector while every limb boiled and varied width —
  // two ink systems on one character ("not internally consistent about
  // what is hand-drawn"). The skull's fill AND contour now ride the same
  // per-stroke boil offset and the stroke-width texture the body draws
  // with: the head wobbles like the drawn body it sits on.
  // A8 RE-SPEC (Frame Quality Review §A8 — BOIL THE BODY, STILL THE SKULL):
  // the head contour + features were caught shimmering at 10 Hz on every
  // hero close-up and on every paused frame / thumbnail (a double-edge on
  // the one region the viewer reads identity from). The face joins the
  // clean list: the skull's fill, contour and features draw at the exact
  // geometry — hand-drawn life where there is motion (the body ink keeps
  // its boil), stability where the viewer reads identity (the face).
  // F-22 (premium visual review — THE BOIL SEAM): the head group was fully
  // exempt from boil — a crisp vector face pasted on jittering ink at 1080p.
  // A slow ±0.55px drift (0.9/0.7 Hz — not the body's 10Hz shimmer an
  // earlier audit convicted) joins the head to the hand-drawn material
  // without re-introducing the thumbnail double-edge.
  const hb = { dx: Math.sin(t * 0.9 + 1.3) * 0.55, dy: Math.cos(t * 0.7) * 0.45 };
  const headTex = 1;
  ctx.beginPath();
  ctx.ellipse(hb.dx, -1 + hb.dy, 38, 44, 0, 0, Math.PI * 2);
  ctx.fill();
  // the chin — a subtle jaw extension below the ellipse (C1: rescaled to
  // the 38x44 skull)
  ctx.beginPath();
  ctx.moveTo(-10 + hb.dx, 39 + hb.dy);
  ctx.quadraticCurveTo(hb.dx, 48 + hb.dy, 10 + hb.dx, 39 + hb.dy);
  ctx.fill();
  if (headStroke > 0) {
    ctx.lineWidth = 7.2 / (scale * faceS * HEAD_SHRINK) * headTex;
    ctx.beginPath();
    ctx.ellipse(hb.dx, -1 + hb.dy, 38, 44, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // GILDED LEDGER — THE RIM LIGHT: one champagne arc along the egg's
  // upper-right edge (the film's single light source), so the head reads
  // as a lit mass, not a flat decal. Screen-space width, like the contour.
  if (ivory || headStyle === 'thin') {
    ctx.save();
    ctx.strokeStyle = 'rgba(217,178,76,0.55)';
    ctx.lineWidth = 5.5 / (scale * faceS * HEAD_SHRINK);
    ctx.beginPath();
    ctx.ellipse(hb.dx, -1 + hb.dy, 38, 44, -0.5, Math.PI * 1.05, Math.PI * 1.62);
    ctx.stroke();
    ctx.restore();
  }
  // P1 (SIGNATURE IDENTITY) — THE HAIR CREST: one triangular tuft breaking
  // the egg's crown line. The oval head was the anonymous element — the crest
  // gives the silhouette a name at 26px feed height (the Alan-Becker test:
  // identify the character from the outline alone). Drawn in head-local
  // units so it rides the yaw/nod transform stack; ink, like the contour.
  // The worker keeps his flat cap (a cap plus a tuft reads as a costume
  // error); every other variant carries the crest — one family silhouette.
  if (!worker) {
    // C2 — CAST SILHOUETTE MARKS: the hair register is a CAST option —
    // 'bald' draws the crown as ONE subtle gold-shine arc (the scalp's
    // specular band) instead of tufts; 'fullHair' draws FIVE bold tufts
    // (each larger than the default comma's spike) across the crown.
    // Undefined keeps the shipped single comma crest byte-identical.
    if (r.castMark === 'bald') {
      ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
      ctx.lineWidth = Math.max(2, (4.6 / (scale * faceS * HEAD_SHRINK)) * feedBoost);
      ctx.beginPath();
      ctx.ellipse(0, -4, 30, 38, 0, Math.PI * 1.18, Math.PI * 1.72);
      ctx.stroke();
    } else if (r.castMark === 'fullHair') {
      // five bold spikes fanned across the crown arc, ink, deterministic —
      // a full head of hair the silhouette can name at feed scale
      ctx.fillStyle = ink;
      for (let hi = 0; hi < 5; hi++) {
        const hu = (hi - 2) / 2; // -1..1 across the crown
        const hx0 = hu * 24;
        const hy0 = -40 - (1 - Math.abs(hu)) * 4; // base rides the crown arc
        const htx = hx0 * 1.3 + (hu >= 0 ? 3 : -3);
        const hty = hy0 - 15; // bold spike height
        ctx.beginPath();
        ctx.moveTo(hx0 - 5 * feedBoost, hy0);
        ctx.quadraticCurveTo((hx0 + htx) / 2, (hy0 + hty) / 2, htx, hty);
        ctx.quadraticCurveTo(hx0 + 1, hy0 - 7, hx0 + 5 * feedBoost, hy0);
        ctx.closePath();
        ctx.fill();
      }
    } else {
    // PHASE 2 (Fix 5 — THE FOLLOW-THROUGH CHAIN): the crest tip is the END
    // NODE of a 3-node verlet chain rooted at the crest base — hair
    // follow-through: the tuft lags the head's speech/walk rhythm (the
    // anchor bobs on the talk/walk clocks), overshoots and settles with
    // real physics. P1 (Verdict report) triples the light-hair gravity so
    // the tuft VISIBLY settles (0.0004 -> 0.0012).
    const tuftAnchor = (ti: number): { x: number; y: number } => ({
      x: -1 + Math.sin(ti / 460 + seed) * (r.talk ?? 0) * 1.2,
      y: -26 + Math.sin(ti / 300 + seed * 1.7) * ((r.talk ?? 0) * 1.4 + (r.walkPhase !== undefined ? 0.9 : 0)),
    });
    const [tn1, tn2] = followChain(t, seed, tuftAnchor, { x: -0.1, y: -0.995 }, 15, 15, 0, 0.0012, 0.9);
    // FP0 (Verdict P0 — THE COMMA CREST): the spiked triangle tuft read as
    // a paint drip / bad wig — the accidental detail that un-designed the
    // silhouette. One CURVED COMMA instead: a round crown pad fused with a
    // single tapered sweep along the chain's settled tip — one stroke, one
    // shape, a signature the feed can name.
    ctx.fillStyle = ink;
    // UPGRADE U2 (crown-anchored hair comma): the tuft lives ON the skull's
    // upper arc (base y −40, sweeping up-right to −52) instead of mid-face —
    // a silhouette crest, not a squiggle between the brows.
    // U5/C1: the crest's fill size rides the feed-size boost below rig 2.2
    // (scaled about the crown base — the attachment position is unchanged).
    ctx.save();
    ctx.translate(0, -40);
    ctx.scale(feedBoost, feedBoost);
    ctx.translate(0, 40);
    ctx.beginPath();
    ctx.moveTo(-12, -40);
    ctx.quadraticCurveTo(tn1.x * 0.7 - 2, Math.min(tn1.y, -44), Math.max(4, Math.min(tn2.x * 0.55, 14)), -52 + (tn2.y + 26) * 0.2);
    ctx.quadraticCurveTo(8, -46, 2, -40);
    ctx.quadraticCurveTo(-6, -44, -12, -40);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    }
  }
  // 100-JUDGE PANEL / Phase 1 item 4 — CAST BY SILHOUETTE (report §6
  // Phase 1): "the worker gets a cap." A flat cap on the crown: the dome
  // rides the egg's top arc (ink, one tone off the becker head via an
  // ivory edge line so it separates at 320px), and a forward brim bar
  // juts toward the look direction — the silhouette change that reads
  // as a DIFFERENT PERSON, not a scaled host. Caps ride the yaw/nod
  // transform stack already in place (drawn in head-local space).
  if (worker) {
    // the dome — a clipped arc over the crown, following the egg
    // FP0 (Verdict P0 — CAP OFF THE BROW LINE): the old dome sank to y -22
    // with r27 and covered the top HALF of the face — glasses vanished, the
    // worker read as "the host in a dark skullcap". The dome rises (centre
    // -27, r 24) so the brow band and eyes stay clear; the cap reads as
    // worn ON the crown, not melted INTO the head.
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, -1, 35, 42, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(0, -27, 35, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    // the crown seam — an ivory arc at the dome's lower edge so the cap
    // reads as a cap ON the head, not a darker skullcap region
    ctx.strokeStyle = rgba('#F7EFD8', 0.9);
    // UPGRADE U-C1: the worker's cap marker is the dome FILL (trivially
    // >=10px at feed); the ivory separation seam floors at 4.5 screen px so
    // the cap reads as a cap, never as a darker skull region.
    ctx.lineWidth = Math.max(3, 7.2 / (scale * faceS * HEAD_SHRINK));
    ctx.beginPath();
    ctx.ellipse(0, -27, 35, 24, 0, Math.PI * 0.10, Math.PI * 0.90);
    ctx.stroke();
    ctx.restore();
    // the brim — a flat bar jutting toward the look direction
    const brimDir = (r.look ?? 0) >= 0 ? 1 : -1;
    ctx.fillStyle = ink;
    ctx.save();
    ctx.translate(brimDir * 6, -23);
    ctx.rotate(brimDir * -0.08);
    roundRect(ctx, brimDir > 0 ? 0 : -26, -5, 26, 10, 4);
    ctx.fill();
    ctx.restore();
  }
  // the nose — AUDIT-ROUND-3 (Fix 1): RETIRED on the becker head. The
  // close-up panel read the white wedge as "a stray gray triangle
  // floating off the head's left edge — a rendering artifact, not a
  // feature". The becker head's design contract is ZERO interior
  // clutter; the nose broke it at both scales. The legacy cream heads
  // keep their ink hint (they are not the shipped style).
  if (!becker && scale >= 1.8) {
    // 100-JUDGE VISUAL AUDIT (Fix 1 — THE OWNED FACE): the retired 0.22-alpha
    // wedge floated between the eyes like an artifact. The replacement is a
    // DRAWN nose in the caricature grammar — one confident side stroke from
    // the glasses bridge down to a small tip shadow, ink at 0.5 so it reads
    // as line work at every rig, not as a blush. The face gains its third
    // anchor (eyes / nose / mouth) and stops reading as a blank egg.
    // UPGRADE U-01/F-12 (three-mark face): the nose draws only at hero rigs
    // (≥2) — below that the face runs eyes/brows/mouth and stops reading as
    // a scribbled egg at side-host scale.
    ctx.strokeStyle = rgba(ink, 0.5);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    // U1: the nose now spans the eye-to-mouth band (was a stub hugging the
    // eye line) so the face carries all three anchors down its height
    ctx.moveTo(4.5, EYE_Y + 4.5);
    ctx.quadraticCurveTo(9.5, EYE_Y + 11, 5.5, EYE_Y + 15.5);
    ctx.stroke();
    // the nostril shadow — one small ellipse under the stroke's tip
    ctx.fillStyle = rgba(ink, 0.28);
    ctx.beginPath();
    ctx.ellipse(3.5, EYE_Y + 16.5, 3.2, 2.1, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  // AUDIT-ROUND-2 (fix 21 — CHARACTER RIM LIGHT): the head's upper-right
  // rim — one warm ivory arc on the light side (the film's light is
  // upper-right; every shadow already falls lower-left). An EDGE, so it
  // survives the 320px downsample; the head stops reading as a decal
  // pasted on a lit room and starts reading as an object IN the light.
  {
    // P1 head v3 (D-8): the rim rides CLIPPED to the egg silhouette — the
    // unclipped arc bled past the crown and read as a white patch on the
    // head top (verified on frames 13/15). The ivory head skips it (ivory
    // on ivory is invisible by construction).
    if (!ivory) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, -1, 35, 42, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = '#F7EFD8';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      // C1: rim light follows the egg ellipse, not the old circle
      ctx.ellipse(0, -1, 35 - 1.8, 42 - 1.8, 0, -Math.PI * 0.52, -Math.PI * 0.02);
      ctx.stroke();
      ctx.restore();
    }
  }
  // eyes + glints
  // v10 (panel CHAR-2): GAZE WANDER — the look value drifts ±0.15 on a 7.4s
  // cycle. A fixed pupil for 40 seconds is the "cardboard cutout" tell;
  // the eye leading the head is what makes an illustrated character feel
  // operated. Clamped to the existing look range; deterministic in t.
  // B4: the look itself is computed up front (it now drives the head
  // yaw); this site only sizes the PUPIL travel.
  // U2 (visual audit Part 3 — PUPIL-TRAVEL LOOK): the old look*12 slid the
  // ENTIRE eye (sclera + pupil + brows + mouth) while nose and cheeks
  // stayed put — at full look the face detached from the skull. The travel
  // now rides at 4 units (pupils move within fixed eyes) and the head
  // carries the gaze via the yaw channel it already has.
  const eyeDX = look * 4;
  // AUDIT-2 / 0.2 (report §10.1, C3) — the RAISED-COSINE BLINK. The old
  // blink was `((t + seed*700) % 4200) < 120 ? 0.12 : 1` — a single-frame
  // pop the panel read instantly ("a step"). Now: close over ~2 frames
  // (raised cosine into full closure), hold ~1, open over ~2 — a pure
  // function of t, phase-shifted per seed so two hosts never blink in
  // unison. The pop is gone; the lid lives.
  const bt = (t + seed * 700) % 4200;
  let closed = 0;
  if (bt < 60) closed = 0.5 * (1 - Math.cos((bt / 60) * Math.PI));
  else if (bt < 90) closed = 1;
  else if (bt < 150) closed = 0.5 * (1 + Math.cos(((bt - 90) / 60) * Math.PI));
  // 100-JUDGE PANEL / Phase 1 item 3 — TAKE GRAMMAR: the take() helper's
  // blink closure rides ON TOP of the idle clock (closed through the
  // overshoot, opening across the settle — see stickman.ts take()).
  closed = Math.max(closed, pose.blinkT ?? 0);
  // R19 (visual audit Part 3): the blink floor drops 0.88 → 0.97 — the lid
  // closes far enough to read as a blink instead of a squint (a 3% sliver
  // keeps the two lids from printing over each other).
  const blink = 1 - closed * 0.97;
  // AUDIT-2 / 1.2 (report §10.2, C2) — the EXPRESSION RIG, three
  // components, all pure functions of the existing pose weights:
  //   surprise  (browRaise > 0.55) → sclera eyes, DILATED pupils, arched
  //              brows (quadratic, not straight);
  //   concerned (browAngle > 8)    → half-lid overlays, inner-up brows;
  //   squint    (low browRaise + smile) → warm lids at 45%.
  // Six readable emotions (surprised / worried / skeptical / delighted /
  // deadpan / warm) from the data SceneCtx already carries.
  // U11 (review report U11 — THE NEUTRAL): the resting face is built for a
  // 40-minute watch — the A4 fix already dropped the rest brows 2 units
  // (startle -> neutral watcher), the rest mouth holds its 12px slot and
  // the cheeks sit at a whisper (0.09 — subtler than the report's 0.25
  // target, same intent). On top, the TWO explicit registers:
  //   'focus' — brows level, a slight squint, pupils a step larger: the
  //             working face the host holds between reactions;
  //   'shock' — the full surprise channel + the jaw gasp.
  const reg = r.expression;
  // F-12 / U1: the register consumes one channel recipe (REG_CHANNELS) —
  // four new registers join the two shipped ones; brow/mouth deltas ride
  // regBrowRaiseK / regBrowAngleK / regSmileK onto the pose scalars.
  const rc = REG_CHANNELS[reg as Reg] ?? null;
  let surprise = clamp01((pose.browRaise - 0.55) / 0.45);
  let concerned = clamp01((pose.browAngle - 8) / 12);
  let regSquint = 0;
  let regPupil = 1;
  let regSmileK = 0;
  let regEyeL = 1;
  let regEyeR = 1;
  let regBrowRaiseK = 0;
  let regBrowAngleK = 0;
  if (rc) {
    // the derived eye channels are register-owned (the shipped focus/shock
    // semantics preserved exactly); concern adds on top of the pose channel.
    surprise = rc.surprise;
    concerned = reg === 'focus' ? 0 : Math.max(concerned, rc.concerned);
    regSquint = rc.regSquint;
    regPupil = rc.regPupil;
    regSmileK = rc.smileK;
    regEyeL = rc.eyeL;
    regEyeR = rc.eyeR;
    regBrowRaiseK = rc.browRaiseK;
    regBrowAngleK = rc.browAngleK;
  }
  const squint = clamp01((0.35 - pose.browRaise) / 0.35) * clamp01(pose.smile) * 0.45;
  const lid = Math.max(concerned * 0.5, squint, regSquint);
  const eyeOpen = blink * (1 - lid);
  // PANEL-12 / P0-5 (report §12.5) — TWO-STATE EYES. Above browRaise 0.6
  // (surprise / aha / shock) the dot eyes open into 6.2px white sclera
  // with ink pupils (+ AUDIT-2 dilation on surprise); below the threshold
  // the dots stay (calm register). C4: dot radius 4.6 → 5.2 so the face
  // survives the 320px feed referee.
  // P1-4 (audit Table 3): per-eye SILHOUETTE scale — pose.eyeL/eyeR (the
  // wry squint-smirk 0.55/1.12, warm 1.15) multiplies each eye's radii:
  // emotions that change SHAPES survive the phone gate. And P1-1
  // 'becker': white dot eyes on the solid ink head — the sclera swap
  // never fires (no interior clutter; the tilt + scale carry it).
  const eyeSL = (pose.eyeL ?? 1) * regEyeL;
  const eyeSR = (pose.eyeR ?? 1) * regEyeR;
  // AUDIT-ROUND-2 (fix 9 — FACE FLOOR AT SCALE): the dot eyes at the
  // standard host rig scale (2.05) were 5.4 rig units — ~11px radius at
  // 1080p, under 2px at the 320px feed gate ("the smile/eyes collapse
  // into gray mush"). Scale-coupled floor: above rig scale 1.5 the eyes
  // STOP SHRINKING WITH THE RIG AND ENLARGE — 7.5 rig units (≈15px radius
  // at 1080p, 2.5px at the gate on the solid-ink head where the white
  // dots carry their own contrast), spacing ±11 kept. The reaction
  // close-ups already proved the mechanism (they scored highest).
  // Phase 1 item 2 (report §6): the floor IS the caricature now —
  // 7.5 -> 9 units ("let the eye radius run to 9 units at host scale").
  // The 1.25x head + 9-unit eyes is the Becker-grade caricature that
  // reads at 320px from ANY staging, not just close-ups.
  // D-8 (100-judge dossier): the 9-unit bare-white ovals read googly —
  // sclera drops to 6.5 units and INK PUPILS restore a focus point (the
  // gaze now reads; the whites stop dominating the face). The ivory host
  // head uses the ink-dot branch below; the becker tier is now floored in
  // SCREEN space (the beckerEyeR definition below — PANEL ACCEPTANCE fix 7).
  // 100-JUDGE AUDIT / fix 6.1 (THE SCREEN-PX FACE FLOOR): features sized in
  // rig units die at the feed — the harness measured 0px of face ink at 320
  // on the cold open. Every host feature now clamps to a SCREEN-space floor:
  // below this local value the feature grows instead of shrinking with the
  // rig (7.0 local ≈ 2.3px of eye radius at the 320 twin at any scale).
  const headXform = scale * faceS * HEAD_SHRINK;
  const featureFloor = (screenPx: number): number => screenPx / headXform;
  // PANEL ACCEPTANCE (audit FIX 4 — THUMBNAIL-FACE PARITY): at hero scales
  // (rig ≥ 2.0 — the editorial and reaction stagings) the face runs the
  // THUMBNAIL's values: eye radius 8.6 units, so the character who earns
  // the click is the character who appears. Below hero the existing
  // screen-space floor governs unchanged.
  // PHASE-1 VISUAL AUDIT (Fix 4 — EYE MASS +30%, report Phase 1 "Face"):
  // the face's single biggest feed lever. Every eye term scales 1.3×:
  // hero dot eye 8.6 → 11.2 units, hero sclera 6.4 → 8.3, lens 11 → 13.5,
  // becker cast eyes 5.4/4.6 → 7.0/6.0, pupils up with them — and the
  // spacing widens ±11 → ±14 so the bigger masses still breathe. The
  // screen-space floors scale with the same factor so the feed never
  // starves the face again.
  // FP0 (Verdict P0 — FACE RE-KEY): the hero constants shrink with the egg
  // (0.72x) so the caricature keeps the premium ratios; the screen-space
  // floors stay unchanged so the feed never starves. The lens retires as the
  // DOMINANT feature — it is now a SECONDARY ACCENT: radius proportional to
  // the eye (sclera x1.28), thinner wire — the brows carry the emotion.
  const eyeR = Math.max(5.2, featureFloor(9.1), 9.8 * smooth1(scale, 1.9, 2.1)); // U1: hero eye mass 8.4 → 9.8 rides the same fill target
  // 100-JUDGE PANEL REPORT (defect D12 — THE SKULL READ): below rig scale
  // 1.0 the becker head's PURE-WHITE features (sclera, brows, mouth) on
  // the solid ink read as a grinning skull at feed scale (the coffee
  // character drew as "a grinning raccoon standing on the letter"). The
  // small-scale becker face switches its feature ink from pure white to
  // the film's warm ivory (#F7EFD8 — the same tone as the rim light and
  // the cap seam), sclera shrinks a step: the features read as drawn ink
  // on a dark head, not as bone glow.
  const smallHead = scale < 1.0;
  const faceInk = smallHead ? '#F7EFD8' : '#FFFFFF';
  // PANEL ACCEPTANCE (audit FIX 7 — THE CAST FACE FLOOR): the becker cast
  // heads (prof / worker) now take the same screen-space floor the ivory
  // host has — below ~6px of sclera at 1080p the eyes grow instead of
  // shrinking with the rig, so the cast reads as faces at side-host scale.
  const beckerEyeR = Math.max(smallHead ? 6.0 : 7.0, featureFloor(7.8));
  // PHASE-0 (100-judge report §11 Phase 0 — THE FACE REBUILD): wire-frame
  // professor proportions. The lens radius carries the scale; sclera and
  // pupil DERIVE from it (pupil ≈ one-third of the lens radius), and every
  // term keeps a screen-space floor so the face never starves at the feed.
  // The old construction — 6.6-7.6px rounded-rect rims with ink-dot eyes and
  // the brows overlapping the rim line — fused into the solid goggle-mask the
  // panel convicted ("robot / raccoon / panda", never "professor").
  // PHASE-1 FACE FILL (audit §7 — "features occupy a quarter of the face"):
  // the lens radius carries the scale; sclera and pupil DERIVE from it
  // (pupil ≈ one-third of the lens radius), and every term keeps a screen-
  // space floor so the face never starves at the feed. The audit's face-area
  // measurement put the shipped features at ~22% of the face — the fill pass
  // raises every feature floor (lens 9.5 → 11, sclera hero 5.2 → 6.4, pupil
  // share 0.52 → 0.55) toward the ~45% feature-area band the panel scored.
  // FP0 (Verdict P0 — INK-DOMINANT EYES): hero sclera 8.3 → 6.2 rides the
  // smaller egg; the pupil derives from the SCLERA (0.76 of its radius =
  // 58% of the eye's area — past the verdict's 55% floor), never from the
  // lens, so the eye reads ink-first at every scale.
  // G1 (review report G1 [P1] — THE FEED FACE): at the 320px twin the
  // sclera/lens/pupil stack collapsed — "glasses merge into a dark band".
  // The screen-space floors lift one step so each eye term clears the
  // twin's pixel grid: sclera 6.2 -> 7.8 local-floor, lens floor 10.
  const scleraR = Math.max(5.5, featureFloor(9.0), 7.4 * smooth1(scale, 1.9, 2.1)); // U1: the hero eye mass rises one step (6.2 → 7.4) so the features fill ~40% of the face width — the PHASE-1 fill target — instead of dissolving into the blank-egg read
  // FP0 (Verdict P0 — GLASSES AS SECONDARY ACCENT): the lens radius is now
  // PROPORTIONAL TO THE EYE (sclera × 1.28) instead of a fixed 13.5 units —
  // the wire stops dominating the face and frames it.
  const lensR = Math.max(8.0, featureFloor(8.6), scleraR * 1.24); // A2: the rims tighten one step (9.0 → 8.0 floor) so the wire stops owning the whole upper face — the forehead band the brows live in exists again
  // A4 FIX: the pupil fills more of the sclera (0.76 -> 0.88) — the
  // wide-white/small-dot eye was the startled read; a fuller pupil focuses
  // the gaze while the ivory crescent survives at every scale.
  // G1: the pupil floor 4.9 -> 8.4 screen px (~2.8px at the twin) — the
  // report's "bigger pupils rather than scaled-down hero features". The
  // 0.88 sclera ratio still governs above the floor.
  // U29: the feed face register — under rig 1.5 the features that vanish
  // first at 320px get their own floors: the pupil DOUBLES (capped at the
  // sclera — a filled dark eye, the becker head's high-contrast trick),
  // the mouth holds 9px of ink, and the brows ride one register lower
  // (bRaise below scales 0.7). Hero rigs are untouched.
  // D9 (Frame Quality Review — THE SIDE-HOST FACE): the feed register was
  // gated at rig 1.5 — but the film's figures spend most of their screen
  // time in the 1.6-1.85 side-host band, where the pupil/mouth still
  // starved. The register extends to every rig under 2.0 (hero rigs ≥ 2.0
  // keep their certified face exactly).
  const feedFace = scale < 2.0;
  const ivoryPupR = Math.min(Math.max(3.9, featureFloor(8.4), scleraR * 0.84) * regPupil, scleraR * 1.05); // A6: the pupil holds a wider ivory crescent (0.88 → 0.84) so the eye never reads as a third lens; the feedFace ×2 pupil doubling is retired — one face at every scale, the floors carry the feed
  if (becker) {
    ctx.fillStyle = faceInk;
    ctx.beginPath();
    ctx.ellipse(-14 + eyeDX, -6, beckerEyeR * eyeSL, beckerEyeR * eyeOpen * eyeSL, 0, 0, Math.PI * 2);
    ctx.ellipse(14 + eyeDX, -6, beckerEyeR * eyeSR, beckerEyeR * eyeOpen * eyeSR, 0, 0, Math.PI * 2);
    ctx.fill();
    // D-8: ink pupils inside the sclera — the missing focus point was the
    // googly read's root cause
    ctx.fillStyle = ink;
    // G1: the cast pupil takes the same screen-space floor — at feed the
    // fixed 4.3-local dot dropped sub-pixel and the eye read as a hole
    const pupR = Math.max(4.3 * (1 + surprise * 0.28), featureFloor(8.4));
    ctx.beginPath();
    ctx.ellipse(-14 + eyeDX, -6, pupR * eyeSL, pupR * eyeOpen * eyeSL, 0, 0, Math.PI * 2);
    ctx.ellipse(14 + eyeDX, -6, pupR * eyeSR, pupR * eyeOpen * eyeSR, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (ivory) {
    // PHASE-0: the ivory host ALWAYS wears its eyes — white sclera ovals
    // with ink pupils (the D-8 focus-point rule), drawn here BEFORE the wire
    // rims so the frames stroke over the eyes like worn glasses. Surprise
    // dilates the pupils on top; per-eye silhouette scales and the blink
    // ride the same ellipse math as every other branch.
    // FP0 (Verdict P0 — SHOCK IS BROW + LID + JAW, NEVER BLACK OVALS): the
    // sclera OPENS with surprise (x1.12) while the pupil's cap TIGHTENS
    // (0.74 -> 0.60 of the sclera radius) — the gasp reads as arched brows +
    // jaw drop + wide bright eyes, with an ivory crescent guaranteed at
    // every scale. The filled-black-goggle failure mode is now impossible.
    const surSclera = scleraR * (1 + surprise * 0.12);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-14 + eyeDX, -6, surSclera * eyeSL, surSclera * eyeOpen * eyeSL, 0, 0, Math.PI * 2);
    ctx.ellipse(14 + eyeDX, -6, surSclera * eyeSR, surSclera * eyeOpen * eyeSR, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    // 100-JUDGE REPORT (fix D02/D26 — THE GOGGLE READ): the pupil ran at
    // 0.55 of the LENS radius — 89% of the sclera's diameter — and the
    // surprise dilation (x1.28) bloated it PAST the sclera entirely, so
    // the shock close-up drew two solid ink ovals with no white left:
    // dark goggles, not eyes. The pupil is now capped INSIDE the sclera
    // at 74% of its radius — still ink-dominant (the drawn-caricature
    // standard), but a visible ivory crescent survives at every scale and
    // the gasp can no longer swallow the eye.
    const pupBase = Math.min(ivoryPupR * (1 + surprise * 0.1), surSclera * (0.84 - 0.12 * surprise)); // A4: fuller pupil, crescent survives the gasp
    // UPGRADE U1 (per-eye pupil cap): the cap is enforced per eye AGAINST
    // THAT EYE's own sclera radius, so a wry/shock eye-scale multiplier can
    // never inflate the pupil past its own white — the "one black goggle"
    // close-up is geometrically impossible.
    const pupL = Math.min(pupBase * eyeSL, surSclera * eyeSL * 0.78);
    const pupR = Math.min(pupBase * eyeSR, surSclera * eyeSR * 0.78);
    ctx.beginPath();
    ctx.ellipse(-14 + eyeDX, -6, pupL, pupL * eyeOpen, 0, 0, Math.PI * 2);
    ctx.ellipse(14 + eyeDX, -6, pupR, pupR * eyeOpen, 0, 0, Math.PI * 2);
    ctx.fill();
    // pupil glints — the alive eye. Fix 1 keeps them but shrinks the share
    // (0.3 → 0.22 of the pupil) so the whites never re-dominate the eye.
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(-14 + eyeDX - pupL * 0.38, -6 - pupL * 0.42, Math.max(0.8, pupL * 0.22), 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(14 + eyeDX + pupR * 0.38, -6 - pupR * 0.42, Math.max(0.8, pupR * 0.22), 0, Math.PI * 2); ctx.fill();
  } else if (pose.browRaise > 0.55) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-14 + eyeDX, -6, eyeR * 1.19 * eyeSL, eyeR * 1.19 * eyeOpen * eyeSL, 0, 0, Math.PI * 2);
    ctx.ellipse(14 + eyeDX, -6, eyeR * 1.19 * eyeSR, eyeR * 1.19 * eyeOpen * eyeSR, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    const pupR = 4.4 * (1 + surprise * 0.28); // AUDIT-2: pupil dilation; PHASE-1: +30% with the eye mass
    ctx.beginPath();
    ctx.ellipse(-14 + eyeDX, -6, pupR * eyeSL, pupR * eyeOpen * eyeSL, 0, 0, Math.PI * 2);
    ctx.ellipse(14 + eyeDX, -6, pupR * eyeSR, pupR * eyeOpen * eyeSR, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(-14 + eyeDX, -6, eyeR * eyeSL, eyeR * eyeOpen * eyeSL, 0, 0, Math.PI * 2);
    ctx.ellipse(14 + eyeDX, -6, eyeR * eyeSR, eyeR * eyeOpen * eyeSR, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // AUDIT-2 / 1.2: the eyelid line — when a lid is active, an ink stroke
  // rides the lid's lower edge so the squint/concern reads as anatomy,
  // not as a shorter eye.
  if (lid > 0.08 && !becker) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    const lidY = -6 - 5.2 * (1 - lid);
    ctx.beginPath();
    ctx.moveTo(-19 + eyeDX, lidY);
    ctx.lineTo(-7.5 + eyeDX, lidY - 1.5);
    ctx.moveTo(7.5 + eyeDX, lidY - 1.5);
    ctx.lineTo(19 + eyeDX, lidY);
    ctx.stroke();
  }
  // PHASE-1 VISUAL AUDIT (Fix 4 — ONE DOMINANT BROW CHANNEL, report
  // Phase 1 "Face"): the face carried THREE competing brow systems — the
  // becker white double-arc, the 3-shape switch (neutral / surprise-arch /
  // concerned-kink) — brows that fought each other for shape authority.
  // ONE channel now: a single bold arc per side whose curvature is driven
  // by ONE scalar, the dominant emotion (surprise − concerned): positive
  // arches toward surprise, negative flattens toward the concern kink,
  // zero sits at the house line. browRaise still lifts the pair,
  // browAngle still tilts it — but the SHAPE authority is one channel,
  // the same geometry on every head type (ink, ivory, becker).
  const browEmo = surprise - concerned;
  const drawBrow = (dir: number): void => {
    // C8 RE-SPEC (100-Judge Frame Audit — EXPRESSION COLLAPSE AT SIDE RIGS):
    // below rig 1.5 the brow travel measured ~10px screen — a static face
    // across most of the runtime. The expression channels now ride an
    // inverse-scale boost (clamped at 1.9x): the smaller the figure, the
    // harder the brows/lids act, so the FACE performs at every staging.
    // Hero rigs are untouched (boost 1.0 at scale*faceScale >= 1.4).
    const exprBoost = clamp(1.4 / Math.max(scale * (r.faceScale ?? 1), 0.8), 1, 1.9);
    const bRaise = (pose.browRaise + regBrowRaiseK) * AMP.browTravelPx * (feedFace ? 0.7 : 1) * exprBoost; // U29: one register lower at feed; F-12: register delta rides the pose scalar
    const bAng = (pose.browAngle + regBrowAngleK) * D2R;
    const x0 = dir * (8 + eyeDX), x1 = dir * (24 + eyeDX);
    // B4 RE-SPEC (Visual Quality Audit §3.1 — BROWS RIDE THE GLASSES): the
    // rest line sits ON the lens rim (gap ≤ 3 units) instead of 5 units of
    // ivory lift above it — the brow arch reads as attached to the face at
    // every rig, and the travel (AMP.browTravelPx 40 → 14) keeps even the
    // full-surprise arch inside the forehead's own band.
    // A4 MARKET-STANDARD FIX (review report A4 [P1] — THE RESTING STARE):
    // the rest line drops two units. Brows parked high + wide sclera read
    // as a permanent startle; a neutral watcher's brows sit closer to the
    // eye line. The travel channels still ride on top unchanged.
    // A2 MARKET-STANDARD FIX (review report A2 [P0] — THE GROUCHO FUSION):
    // two changes, per the panel report. First, MASS: the brow stroke caps
    // at 4.6 SCREEN px — strictly finer than the 5.1px glasses wire, so the
    // brows read as light facial hair over bold brand rims, never as a
    // fused mask band. Second, AIR: the ivory rest line rises from −16 to a
    // band whose whole stroke clears the rim top (−6 − lensR) by ≥ 2 units
    // — visible ivory between brow and wire at every rig; the expression
    // authority moves to browEmo CURVATURE, not stroke mass.
    // FACE RE-SPEC (Frame Quality Review rig table — 2.5 UNITS OF AIR): the
    // rest band clears the rim top by 2.5 units (was 2.0) — visible ivory
    // between brow and wire at every rig, and the expression travel keeps
    // the full-surprise arch inside the forehead's own band.
    const lift = ivory ? 8 : 0; // U1: the ivory rest line rises with the larger eye mass so the brow band still clears the rim top (lensR grows with scleraR)
    const y0 = -13.5 - lift - bRaise - dir * Math.tan(bAng) * 7;
    const y1 = -11.5 - lift - bRaise + dir * Math.tan(bAng) * 7;
    ctx.strokeStyle = becker ? faceInk : ink;
    // A6 RE-SPEC (Frame Quality Review §A6 — ONE FEATURE PER REGISTER):
    // the arc's control point clamps ABOVE the rim top (−6 − lensR − 3.4 =
    // 2 units of air + half the stroke) — at full concern curvature the
    // old arc dipped INTO the wire and the brows fused with the glasses
    // (the thumbnail's fused-mask read). The brow may flatten to the rim
    // line but never cross it.
    const rimTop = -6 - lensR - 3.4;
    ctx.strokeStyle = becker ? faceInk : ink;
    ctx.lineWidth = Math.min(
      Math.max(smallHead ? 5.5 : 6.5, featureFloor(7), 9.5 * smooth1(scale, 1.9, 2.1)),
      4.6 / headXform
    );
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(
      (x0 + x1) / 2,
      Math.max(rimTop, (y0 + y1) / 2 - 12 * browEmo),
      x1, y1
    );
    ctx.stroke();
  };
  drawBrow(-1);
  drawBrow(1);
  if (!becker && !ivory) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(-12 + eyeDX, -7.5, 2.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(15.5 + eyeDX, -7.5, 2.3, 0, Math.PI * 2); ctx.fill();
  } // P1-1 'becker': no glints — zero interior clutter
    // PHASE-0 'ivory': glints moved ONTO the pupils inside the sclera branch
  // 100-JUDGE AUDIT / fix 6.1 — THE SIGNATURE FEATURE (round ink glasses).
  // The audit's prescription: "premium brands customize the stick man — a
  // signature character, outfit, or accessories". The host is the film's one
  // unvariant character, so the glasses go on the IVORY host head only (the
  // becker cast variants stay silhouette-different: cap, mug, bare head).
  // They are chosen because they are the Data Desk brand made flesh, they
  // carry ~20px of solid ink into the 320px head window (the face-ink gate
  // measured 0px BEFORE), and they END the head-style drift the audit
  // convicted — the host is now THE character with the glasses, everywhere.
  // P0-E (upgrade kit — ONE SIGNATURE FEATURE): the host's round wire
  // glasses are the channel's identifying feature. Drawn on EVERY ivory
  // head, they put the narrator's face on the whole cast — Gates, Ballmer
  // and Cuban all shipped as "the host twice" (the U-AUDIT C-05 twin read,
  // re-confirmed on the current render). The wire now draws on the
  // unvariant narrator only; the prof keeps his own bold lens block, the
  // suit carries the tie, the worker the cap.
  if (ivory && !r.variant) {
    ctx.strokeStyle = rgba(ink, 0.9);
    // P1 U4 (THUMBNAIL-FACE PARITY — THE LARGER GLASSES WIRE): the FP0
    // 2.6px wire vanished against the thumbnail's bold rims — the parity
    // check reads the two faces as different characters. The wire floor
    // returns to 3.4px (the brows still own the upper band; the rim is
    // the brand's second voice).
    // G1: the wire floor 3.4 -> 5.1 screen px (~1.1px at the twin) — the
    // two rims + bridge now draw as WIRES at feed instead of merging into
    // one dark band across the face
    // U5/C1: the wire floor rides the feed-size boost below rig 2.2.
    ctx.lineWidth = Math.max(1.0, featureFloor(5.1) * feedBoost);
    ctx.lineCap = 'round';
    const gR = lensR;
    ctx.beginPath();
    ctx.arc(-14 + eyeDX, -6, gR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(14 + eyeDX, -6, gR, 0, Math.PI * 2);
    ctx.stroke();
    // the bridge — a short saddle arc between the lenses
    ctx.beginPath();
    ctx.moveTo(-14 + gR + eyeDX, -8.5);
    ctx.quadraticCurveTo(eyeDX, -13, 14 - gR + eyeDX, -8.5);
    ctx.stroke();
    // the temples — short ink stubs to the head's edge
    ctx.beginPath();
    ctx.moveTo(-14 - gR + eyeDX, -7);
    ctx.lineTo(-36 + eyeDX * 0.4, -11);
    ctx.moveTo(14 + gR + eyeDX, -7);
    ctx.lineTo(36 + eyeDX * 0.4, -11);
    ctx.stroke();
  }
  // (the old 3-shape brow switch retired — PHASE-1 VISUAL AUDIT: the ONE
  // DOMINANT BROW CHANNEL above is the single brow system on every head
  // type; the surprise-arch / concerned-kink shapes now live as the two
  // extremes of its one curvature scalar, not as competing branches.)
  // AUDIT-3 / §3.1 (report Phase 3.1 — DIFFERENTIATE CHARACTER TWO): the
  // 'prof' variant's round glasses. Two BOLD stroked circles with a light
  // lens fill + a bridge — sized to survive the 320px feed (the round-5
  // panel: "glasses only work if they're drawn oversized/bold enough to
  // survive the thumbnail pass"). At the coffee character's 0.75× the
  // lenses read as a face accessory, not facial texture.
  if (prof) {
    // the lens fill — a light wash so the frames read as GLASSES,
    // not as two more face lines
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(-14 + eyeDX, -5.5, 15.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(14 + eyeDX, -5.5, 15.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ink;
    // UPGRADE U-C1 (cast silhouettes survive the feed): the prof's round
    // glasses are the variant's ONE marker — the wire floors at 9 screen px
    // (the report's C1 numbers) so a side-rig prof still reads as
    // "the glasses guy" at 320px.
    // U5/C1: the marker floor rides the feed-size boost below rig 2.2.
    ctx.lineWidth = Math.max(4, featureFloor(9.0) * feedBoost);
    ctx.lineCap = 'round';
    // lenses — centered on the eye line, oversized on purpose
    ctx.beginPath();
    ctx.arc(-14 + eyeDX, -5.5, 15.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(14 + eyeDX, -5.5, 15.5, 0, Math.PI * 2);
    ctx.stroke();
    // the bridge
    ctx.beginPath();
    ctx.moveTo(-2 + eyeDX, -8.5);
    ctx.lineTo(2 + eyeDX, -8.5);
    ctx.stroke();
  }
  // mouth (v3: articulate talk envelope when speaking, panel P0-4)
  // BLUEPRINT Phase 2: the reaction jaw multiplier reaches the mouth.
  // P1-1: becker draws it in white on the solid head.
  // 100-JUDGE AUDIT (Part 8.2): the mouth now takes a viseme hint, derived
  // from the active word's first letter via visemeAt(). The same wordTimes
  // array that drives the talk envelope also drives the viseme — zero
  // additional data flow cost. The host call site passes the beat's word
  // texts; without them the viseme defaults to 'X' (the original envelope).
  // PLAYBOOK P3: jawOpen (the head squash channel) is computed above the
  // transform stack; this block draws the mouth shape itself.
  {
    let vm: import('./stickman-v2').Viseme = 'X';
    if (r.talk && (r.talk > 0.15) && (r as any).wordTexts && (r as any).wordTimes) {
      vm = visemeAt((r as any).beatT ?? 0, (r as any).wordTimes ?? [], (r as any).wordTexts ?? []);
    }
    // B4 RE-SPEC (Visual Quality Audit §3.1 — THE NEUTRAL SHOCK): the
    // twist close-up rendered a hanging-armed figure with a small dot
    // mouth — the gasp read as idle standing. Surprise above 0.55 now
    // owns the mouth: an effective talk of ≥0.86 forces the round-O gasp
    // register even between words, so a shocked face ALWAYS has a shocked
    // mouth (thumbnail-face parity — the click face is the film face).
    const mouthTalk = (r.talk ?? 0) > 0.18
      ? (r.talk ?? 0)
      : (surprise > 0.55 ? Math.max(0.55, surprise) : (r.talk ?? 0)); // A1: the between-words floor drops 0.86 → 0.55 — the mouth rests in the small-open register, never the round-O
    // U5/C1: the feed mouth floor rides the feed-size boost below rig 2.2.
    drawMouthV2(ctx, eyeDX, clamp01(pose.smile + regSmileK), mouthTalk, jaw2x, becker ? faceInk : PALETTE.ink, scale > 1.5, vm, feedFace ? (12 / scale) * feedBoost : 0, lensR * 1.9, MOUTH_Y, feedBoost); // A6: the mouth caps at the glasses span — one feature per register. D9: the side-host band takes the 12px mouth floor. U1: the mouth draws at the chin-distance anchor. U5/C1: width floors x feedBoost
  }
  // cheek warmth — very subtle (P1-1 'becker': skipped — no interior clutter)
  // 100-JUDGE PANEL REPORT (fix A4): cheek warmth 0.16 → 0.09 — the plush
  // circles read as doll blush on a presenter; a whisper keeps the warmth.
  if (!becker && scale >= 1.8) {
    // UPGRADE U-01/F-12: cheek warmth is a hero-rig feature — at side rigs
    // the two dots read as clutter between the glasses and the mouth.
    ctx.fillStyle = rgba(PALETTE.down, 0.09);
    ctx.beginPath(); ctx.ellipse(-21, EYE_Y + 16, 5, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(21, EYE_Y + 16, 5, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.restore();
  // PHASE 3 (Composition & value): the subject registers the frame-area
  // occupancy it actually drew (bbox measured from the joints above,
  // scaled to screen px, positioned at the draw's translate). Only
  // subject-tagged stagings register — participants/markers stay governed
  // by the height tiers. Group-tagged figures merge in the registry.
  if (isSubject && FIG_BB.maxX > FIG_BB.minX) {
    const fc = frameContext();
    const bbX0 = r.flip ? cx - FIG_BB.maxX * scale : cx + FIG_BB.minX * scale;
    const bbX1 = r.flip ? cx - FIG_BB.minX * scale : cx + FIG_BB.maxX * scale;
    registerFigureArea(fc.sceneKey, r.figureTag ?? 'subject',
      bbX0, groundY + FIG_BB.minY * scale, bbX1 - bbX0, (FIG_BB.maxY - FIG_BB.minY) * scale,
      fc.W, fc.H, r.subjectGroup);
  }
}
