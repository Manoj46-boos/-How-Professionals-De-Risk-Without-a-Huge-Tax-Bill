/**
 * Text & emotional beats: the hard-cut statement, stamp card, quote/caveat
 * cards, takeaways, comment prompt, and the end screen.
 */

import { clamp01, easeInOutCubic, easeInOutSine, easeOutBack, easeOutCubic, easeOutQuad, hash01 } from './easing';
import { PALETTE, TONE, card, chip, rgba, roundRect, setFont, paintBg, scenePlate, glowBlob, FONT_DISPLAY, FONT_UI, CAPTION_ZONE_TOP } from './theme';
import { bokehField, lightRays, softBloom, sparkles, drawK, drawK3D, drawIngot, kMotifs, floatCoins, impactRing, microShake, camState } from './effects';
import { SceneCtx, declareOnScreenHeadline } from './scene-context';
import { reactionAt } from './scene-context';
import { Stickman, POSES, blendPose, take, accentFire, accentPulse } from './stickman';
import { pivotTakeStart } from './pivots';
import { HERO } from './perception';
import { drawStickmanV2 } from './stickman-v2';
import { wrapText } from './charts';
import { registerRect } from './collision';

function bg(g: SceneCtx, seed: number, gold = 0.4, strength = 0.72, bokeh = 0.85, furniture = true): void {
  paintBg(g.ctx, g.W, g.H, g.t, g.chapterTone);
  // P1-2 (report §12.2): statement scenes live in a room too — the plate
  // lands behind every text beat (stamp/quote/takeaways/comment), so a
  // full-bleed tint carries the frame instead of raw white.
  // PHASE-0 VISUAL AUDIT (frame evidence BEFORE_fix1-2): statement beats pass
  // furniture=false — typography-first frames get the clean stage (the
  // window/desk/shelf props read as ghost UI over the type).
  scenePlate(g.ctx, g.W, g.H, g.chapterTone ?? 'up', strength, undefined, { furniture });
  // P2-3 (100-judge audit, Table 4 — "no bokeh on statement beats":
  // "why bubbles, in a data film?"): the bokeh level is now a per-scene
  // param. Statement beats (the stamp slam) pass 0 — typography owns the
  // frame alone; typography-forward beats (the quote card) pass a
  // whisper; reading layouts keep the room's atmosphere.
  // B19 (TEXTURE STACK): the background bokeh + light-ray whisper layers
  // are cut — the committed stack is the room wash, the stage architecture,
  // one grain, one vignette.
}

// ── bigText: the hard cut ────────────────────────────────────────────────────
export function bigTextScene(g: SceneCtx): void {
  const { ctx, W, H, t, s, sceneT } = g;
  paintBg(ctx, W, H, t, g.chapterTone);
  // P1-2 (report §12.2): the hard cut lands in a ROOM, not on a lightbox —
  // the 118px statement reads louder against a tinted field than against
  // 90% near-white. Panel re-review: statement scenes run the plate at 0.88
  // (the 0.72 default read as "a whisper of a wash" under a 118px slam).
  // PHASE-0 VISUAL AUDIT (Fix 2 — the statement frame stops sabotaging
  // itself): the per-tone furniture (window + desk edge) read on the slam
  // frame as a ghost UI panel top-right and a stray hairline through the
  // composition; the 0.1-alpha K-motif field added a second ghost outline.
  // A statement beat is typography + room tone — furniture OFF, kMotifs OFF.
  scenePlate(ctx, W, H, g.chapterTone ?? 'up', 0.92, null, { furniture: false });
  softBloom(ctx, W, H, t, 180); // v2: warm 12% bloom, not a white strobe (PATCH 5)
  // AUDIT-ROUND-3 iter-2 (Fix 4 — STATEMENT ATMOSPHERE): the re-review
  // read the statement room as "a flat gradient void with no atmosphere,
  // no vignette weight, no mid-ground element — depth by shadow alone is
  // one trick, not a spatial design". The statement room now carries the
  // film's atmosphere: a soft one-light shaft from the upper right (the
  // same light the shadows obey) and the K-motif field at furniture
  // alpha — the words sit IN the brand's room, not on a slide.
  // PHASE-0 VISUAL AUDIT: kMotifs retired here (the stray K outline on a
  // typography-only frame read as an artifact, not as branding).
  // AUDIT-2 / §10.4 (report Phase 3): THE IMPACT GRAMMAR — the slam fires
  // the full triple: a 2px/80ms MICRO-SHAKE (applied here at the TOP of the
  // scene draw so every element — block, underline, host — rides the
  // flinch), an expanding gold IMPACT RING from the statement, and ONE
  // double-radius warm glow frame at the strike. All deterministic, all
  // from machinery that already existed in effects.ts. The scale punch +
  // sparkles stay (the emphasis stack, not the whole budget).
  // 100-JUDGE DOSSIER (P3 — hero register): the statement slam shakes at
  // HERO.shakePx — 2.3x the ambient 6px reveal tick. Quiet scenes boil at
  // 0.8px; the slam flinches at 14px. Contrast, by measurement.
  {
    const shake = microShake(t, 340, HERO.shakePx);
    if (shake.dx !== 0 || shake.dy !== 0) ctx.translate(shake.dx, shake.dy);
  }
  let anchorX = W / 2; // B-02: the statement's horizontal anchor (re-anchors at the 6s seam)
  // D-2/T-1 (premium review — THE 13-SECOND DEAD HOLD): the statement
  // slammed once and then held a still frame for up to 13 s (co-truth,
  // 0:51-1:04; measured visual-change p90 6.0 s against the 3-5 s
  // convention). The whole statement frame now rides a slow 2% camera
  // push over the beat — the slam keeps its land, and the hold gains a
  // continuous, measurable drift instead of grain-only motion (the
  // report's U3 sub-motion for statement beats; the shot no longer dies
  // after the underline's first sweep).
  {
    const push = 1 + 0.02 * clamp01(t / 12000);
    // B-02 (fix loop — STATEMENT RE-ANCHOR): a 13s typographic hold
    // re-anchors ONCE at the sentence seam (6s): the whole statement
    // composition eases from the centred slam to the editorial left
    // column — a real, large-mass composition change mid-hold (the
    // report's sub-cut-at-a-seam principle applied to statement beats).
    const anchorP = easeInOutCubic(clamp01(((g.beatT ?? 0) - 6000) / 700));
    anchorX = (W / 2) * (1 - anchorP) + (W * 0.385) * anchorP;
    ctx.translate(anchorX, H / 2);
    ctx.scale(push, push);
    ctx.translate(-anchorX, -H / 2);
  }
  const lines = (s.lines as string[]) || [];
  // PHASE-0 VISUAL AUDIT (Fix 1 — CAPTION NO LONGER REPEATS THE STATEMENT):
  // the karaoke pill used to print the same words the serif block had just
  // slammed ("Out of five hundred." under "OUT OF FIVE HUNDRED.") — the
  // dedup registry existed but only hostScene declared into it. Statement
  // beats declare their on-screen lines; drawCaptions stands down for any
  // window whose words are already on screen in the serif.
  declareOnScreenHeadline(lines.join(' '));
  // P2 density payload (100-judge dossier, Prototype 8-2 — THE STATEMENT
  // PAYOFF): the beat's dotPayoff prop draws the index field the statement
  // DESCRIBES — 500 whisper dots with the 7 gold members bracketed and
  // labelled — behind the type. Static furniture (pure function of W/H,
  // sits behind every content rect by construction, never guard-registered,
  // same register as the scene plates). The frame's info density rises from
  // the 3.3% typographic desert to a populated room, and the empty lower
  // band carries the label.
  const payoff = s.dotPayoff as { gold?: number; total?: number; label?: string } | undefined;
  if (payoff) {
    const totalDots = payoff.total ?? 500;
    const goldN = payoff.gold ?? 7;
    const cols = 50;
    const rows = Math.ceil(totalDots / cols);
    const fx = W * 0.115;
    // F-27 (audit): the field bottomed at 0.60H+0.21H = 875 — inside the
    // caption band (> CAPTION_ZONE_TOP 800) and unregistered, so 2-row
    // pills plated the last dot rows. The field lifts and compresses to
    // bottom at 778, clear of every pill envelope.
    const fy = H * 0.585;
    const fw = W * 0.77;
    const fh = H * 0.135;
    const pitchX = fw / cols;
    const pitchY = fh / rows;
    ctx.save();
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < totalDots; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = fx + col * pitchX + 8;
      const cy = fy + row * pitchY + 8;
      const isGold = i < goldN;
      // PHASE-0 VISUAL AUDIT: the 493 non-gold dots rode rgba(grid, 0.78) —
      // a pale wash that measured as an EMPTY band at the 320px gate once
      // the caption pill stopped breaking it up (Fix 1's dedup). The audit's
      // own two-tier doctrine: texture that cannot survive the transcode is
      // decoration. The field now draws in inkSoft at 0.95 — ink-tier at the
      // gate, the "seven gold among 493 ink" mass the statement describes.
      ctx.fillStyle = isGold ? PALETTE.gold : rgba(PALETTE.inkSoft, 0.95);
      ctx.beginPath();
      ctx.arc(cx, cy, isGold ? 10 : 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // U10 (Frame Quality Review — THE BRACKET MUST ENCLOSE WHAT THE LABEL
    // COUNTS): the bracket spanned the FULL field height (fh+24) while only
    // row 0 is gold — the geometry claimed ~70 members for a count of 4-10.
    // The bracket now cradles row 0 exactly (pitchY + 24), and the count
    // label moves ABOVE its bracket (it used to sit under the field at
    // fy+fh+46 — a caption-band resident plated by 2-row pills).
    ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.85);
    ctx.lineWidth = 3;
    roundRect(ctx, fx - 14, fy - 12, goldN * pitchX + 22, pitchY + 24, 14);
    ctx.stroke();
    // VFX-R3 FIX (V-19b — THE STATEMENT HOLD WITH A DEAD FIELD): beats with
    // a dotPayoff field stand the underline down (R2), so their long holds
    // advanced only through grain (e6-point 2s-diff 1.59). The field's own
    // datum now carries the event: the ringed "yours" dot re-rings on the
    // film's ~3.8s pulse — the hold keeps presenting the point.
    // Benchmark: the repo's cadence doctrine (cadence.ts) — every long hold
    // owns one visible event.
    const evT = g.eventPulse ?? 0;
    if (evT > 0 && goldN > 0) {
      ctx.strokeStyle = rgba(PALETTE.gold, 0.85 * evT);
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(fx + 8, fy + 8, 16 + 10 * evT, 0, Math.PI * 2);
      ctx.stroke();
    }
    // the label above the bracket
    if (payoff.label) {
      setFont(ctx, 30, 700);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.fillText(String(goldN), fx - 14, fy - 44);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText(payoff.label, fx + 6, fy - 44);
    }
    ctx.restore();
  }
  // P1-2 (report): the lines SNAP in as ONE block (80ms + a single 260ms
  // ramp — both lines solid by ~340ms) instead of the v5 per-line fade
  // (160 + 620 stagger + 700ms ramp, full at 860ms+). Two reasons: (1) the
  // director's bigText ANTICIPATION recoil peaks at ~350ms — it must land
  // on the COMPLETE statement, or the wind-up reads as a fade (the panel's
  // round-3 note); (2) a statement beat is one thought — "SEVEN COMPANIES.
  // OUT OF FIVE HUNDRED." lands harder as a single slam than as a two-step
  // reveal. The per-line stagger survives via the two-tone color split.
  //
  // P1-10 (report §12.10): the slam gets its frame of MOTION BLUR — the
  // block draws twice for one frame, the ghost copy offset 1.5% of W at
  // 0.35 alpha (a 4%-wide smear band at 1080p). The PANEL-12 white accent
  // flashes; the smear MOVES — together they read as mass hitting the
  // frame instead of a cut.
  const drawBlock = (dx: number, alphaMul: number): void => {
    lines.forEach((ln, i) => {
      const ap = clamp01((t - 80) / 260);
      if (ap <= 0 || alphaMul <= 0) return;
      ctx.save();
      ctx.globalAlpha = ap * alphaMul;
      ctx.textAlign = 'center';
      // P3 hero register: the slam travels 0.90 → 1.0 with a 10% overshoot
      // (double the ambient arrival) — the words LAND.
      const scale = 0.9 + HERO.blockTravel * easeOutBack(ap);
      // v10 (panel TYPE-2): EDITORIAL SIZE HIERARCHY — line 1 is the statement
      // in inkDeep (the display ink, 11.9:1), line 2 the punchline in goldDeep.
      // v10.1 (panel 11 re-review): the v10 step (108 → 88, a 19% ratio) still
      // read as "two lines near-equal in scale" — a couplet, not a headline.
      // The hierarchy is now unambiguous: line 1 at 118px (auto-fit to 1660),
      // line 2 at 62px/600 — a 1.9× editorial ratio, statement + kicker.
      const size = i === 0 ? 118 : 62;
      // PHASE-0 round 3 (bigText's residual 27% band measured at y 0-48 of
      // 180 — the zone ABOVE line 1's cap): line 1's baseline moves to
      // 0.30H (cap top ~0.21H); line 2 to 0.49H; underline 0.62H; host
      // 0.672H. Top gap ~0.21H < 20% bar. A statement beat starts high and
      // heavy — the top-heavy stack is also the correct editorial read.
      ctx.translate(anchorX, H * 0.30 + i * 190); // B-02: rides the re-anchor
      ctx.scale(scale, scale);
      if (i === 0) {
        setFont(ctx, size, 700, FONT_DISPLAY);
        let s2 = size;
        // U-AUDIT S-11 (THE PERIOD AT THE HEAD): the statement caps at
        // 1200px — a full-width line's final period keeps ≥150px of clear
        // air to the statement figure at the right edge.
        while (ctx.measureText(ln).width > 1200 && s2 > 72) {
          s2 -= 2;
          setFont(ctx, s2, 700, FONT_DISPLAY);
        }
      } else {
        setFont(ctx, size, 600, FONT_DISPLAY);
        // F17a (Part 2 — co-truth line 2): line 2 had NO fit check — a long
        // punchline printed past the 1200px statement column toward the
        // figure zone. It fit-shrinks to the same column (floor 34) exactly
        // like line 1. Benchmark: every display line fits its column — no
        // unchecked fillText on a statement frame (Part 2 F17).
        let s3 = size;
        while (ctx.measureText(ln).width > 1200 && s3 > 34) {
          s3 -= 2;
          setFont(ctx, s3, 600, FONT_DISPLAY);
        }
      }
      // AUDIT-ROUND-3 (Fix 4 — STATEMENT MATERIALITY): the bigText frames
      // scored VFX 3/10 on the external audit ("literally nothing
      // happening... reads as a slide"). The type now SITS in the room: a
      // soft one-light drop shadow under the block. The cheapest material
      // cue in 2D typography: the words gain height without gaining noise.
      // PHASE-0 (panel report §7-D4): the offset unifies to the ONE-LIGHT
      // rule (−4, 0) — the exact vector groundShadowV2, card()'s passes and
      // the caption pill all obey (the (−2, +4) hand-roll was a fourth
      // dialect of the same light).
      ctx.fillStyle = rgba(PALETTE.shadow, 0.18);
      ctx.fillText(ln, dx - 4, 0);
      ctx.fillStyle = i === 1 ? PALETTE.goldDeep : PALETTE.inkDeep;
      ctx.fillText(ln, dx, 0);
      ctx.restore();
    });
  };
  const SMEAR = t >= 340 && t < 380; // the frame the block lands (ap completes at 340)
  // VFX-REVIEW F-07 FIX: the impact ring drew OVER the headline glyphs — at
  // 340-720ms it read as a pale stain printed across line 1 (verified on
  // rendered frames at 47.5s/165.8s/365.7s/852.4s). The ring now renders
  // UNDER the type (drawn before the block) at a slightly smaller radius,
  // so the impact is felt around the words instead of on them.
  impactRing(ctx, W / 2, H * 0.36, t, 340, 178, HERO.ringScale);
  drawBlock(SMEAR ? W * 0.015 : 0, SMEAR ? 0.35 : 0); // the motion-blur ghost, UNDER
  drawBlock(0, 1); // the solid block
  // AUDIT-2 / §10.4: the impact triple's visible members — glow only here;
  // (the micro-shake was applied at the top of the scene).
  // PHASE-0 (Fix 2): ring + glow pivot to the new statement center (0.40H).
  if (t >= 340 && t < 340 + 66) {
    // the double-radius glow frame — one beat of the number's own light
    glowBlob(ctx, W / 2, H * 0.32, 640, '#F7F0DC', 0.30);
  }
  // supportive underline
  // PHASE-0 round 2: the underline sits at 0.62H between line 2 (0.50H)
  // and the host (0.672H) — the three-element stack leaves no 20% gap.
  // UPGRADE R2 (this audit, co-truth evidence): when a dotPayoff field is
  // present the gold underline's band (y 627-636) sliced the field's first
  // dot row (dots 632.8-646.8) — a gold rule drawn through the data. The
  // payoff field IS the statement's underline moment; the standalone rule
  // stands down on those beats.
  if (!payoff) {
  const up2 = clamp01((t - 1500) / 700);
  if (up2 > 0) {
    ctx.save();
    ctx.globalAlpha = up2;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    // AUDIT-ROUND-3 (Fix 4): the underline WIPES left→right (a drawn
    // gesture under the words) instead of expanding from the center
    // (a loading bar). Reading direction = wipe direction.
    // UPGRADE U-05 (event cadence): on long statement holds the underline
    // RE-SWEEPS with the director's event pulse — the image advances every
    // ~3.8s even when the words are still.
    // UPGRADE U-05 (panel iteration): the re-sweep runs on a DETERMINISTIC
    // 3.8s clock (500ms wipe at each cycle start) — the event is guaranteed
    // on screen at known times instead of depending on the hash-jittered
    // pulse landing inside a sampled frame.
    // U8b (audit report — THE WORD-SYNCED RE-SWEEP): the wipe re-ran on a
    // blind 3.8s clock. It now re-runs 500ms after the VO's most recent
    // stressed word (accentFire gate, same gate the rig's accent strikes
    // use), with the deterministic clock kept as the idle floor — the
    // statement beat's second event lands WITH the narration, not beside it.
    let lastAccent = -1;
    const wts = g.wordTimes ?? [];
    const wtxts = g.wordTexts ?? [];
    for (let wi = 0; wi < wts.length; wi++) {
      const gated = wtxts[wi] ? accentFire(wtxts[wi]) : hash01(wi * 7.31 + 0.5) < 0.28;
      if (gated && wts[wi] <= g.beatT) lastAccent = Math.max(lastAccent, wts[wi]);
    }
    const sinceAccent = lastAccent >= 0 ? g.beatT - lastAccent : -1;
    const reP = t % 3800;
    const clockSweep = reP < 500 ? easeOutCubic(reP / 500) : 1;
    const accentSweep = sinceAccent >= 0 && sinceAccent < 500 ? easeOutCubic(sinceAccent / 500) : 1;
    const reSweep = Math.min(clockSweep, accentSweep);
    const w = 560 * Math.min(easeOutCubic(up2), reSweep);
    ctx.beginPath();
    ctx.moveTo(anchorX - 280, H * 0.585);
    ctx.lineTo(anchorX - 280 + w, H * 0.585);
    ctx.stroke();
    // B-02 (fix loop — NO DEAD WINDOW ON STATEMENT BEATS): the re-sweep
    // grew-and-held, leaving a ~3s still gap between wipes (measured dead
    // window 51-54s at 0.23 mean diff). A gold carriage now TRAVELS the
    // track continuously over the film's 2.9s event period — the
    // statement frame advances every single window; the wipe restart
    // still lands word-synced via lastAccent above.
    const P2 = 2900;
    const sinceA2 = lastAccent >= 0 ? g.beatT - lastAccent : -1;
    const ph2 = (sinceA2 >= 0 && sinceA2 < P2) ? sinceA2 : (t % P2);
    const carriage = easeInOutSine(clamp01(ph2 / P2)) * (560 - 220);
    ctx.strokeStyle = PALETTE.goldDeep;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(anchorX - 280 + carriage, H * 0.585);
    ctx.lineTo(anchorX - 280 + Math.min(560, carriage + 220), H * 0.585);
    ctx.stroke();
    ctx.restore();
    }
  } // !payoff (underline stands down on dot-field beats)
  // PANEL-12 / P2-3 (report §14.3): THE IMPACT FRAME — bigText lands the
  // film's loudest words, so it gets the film's loudest frame: a 2-frame
  // white accent at 8% alpha right after the slam (the block is solid at
  // t=340). Whisper-loud, not a strobe — 2 frames @30fps sits far below
  // the 3-per-second flash threshold by construction.
  if (t >= 340 && t < 340 + 66) {
    ctx.save();
    ctx.globalAlpha = 0.12; // P3 hero register: 0.08 -> 0.12 — the impact frame is FELT
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  // P2-3 (audit Table 4 + panel round-3 note "dirt on the plate"): the
  // sparkle burst is GONE from the statement beat — celebration VFX
  // never sits on statement typography; the slam's own impact grammar
  // (micro-shake + ring) carries the emphasis.
  // G3 (review report G3 [P2] — STATEMENT FRAMES ARE TYPE-ONLY, part 2):
  // the count-host gripper (1.5-scale fist on the underline's end-cap)
  // measured ~58px of thin ink at the 320px twin — the panel's "a headline
  // and a 60px smudge — the figure does not contribute". The panel's own
  // first-listed fix governs this scene: the statement slam is the type —
  // headline, punchline, gold underline, impact grammar — nothing else.
  // (retired) count host: drawStickmanV2(ctx, 1310, H * 0.681, 1.5, ...,
  //   { pose 'count2', contact { x: 1250, y: 624, hand: 'fist' } }, 31);

  // C10 MARKET-STANDARD FIX (review report C10 [P2] — A QUOTE CARD WITH
  // NO END-SCREEN FUNCTION): this beat is the film's LAST frame — the
  // cheapest subscribe/next-click surface the channel owns, spent on two
  // lines over empty canvas. The quiet end furniture — the chapter recap
  // rail, the subscribe chip, the next-video plate — enters AFTER the
  // quote lands, in the free band under the underline; the statement
  // stays the hero, the frame gains its function. (The dedicated
  // endScreen beat two beats earlier carries the full furniture set.)
  if (s.endFurniture) {
    const ep = clamp01((t - 1900) / 700);
    if (ep > 0) {
      ctx.save();
      ctx.globalAlpha = ep * 0.95;
      // the chapter recap rail — the six exits, one measured row
      const railItems = ['1 10b5-1', '2 EXCHANGE FUND', '3 DIRECT INDEXING', '4 COLLARS', '5 CRT / DAF', '6 LEVERED L/S'];
      // UPGRADE FIX-5 (audit Part 2, P1 — THE MERGED FURNITURE BAND): the
      // recap chips printed at 22px (below the film's own 34px label floor)
      // and the subscribe row sat 13px under them — at feed scale the two
      // rows merged into one unreadable band. Chips rise to the label
      // floor (30px), the rail lifts to 0.595H and the CTA row drops to
      // 0.70H: two rows, 60px of daylight between them.
      setFont(ctx, 30, 600);
      const gap2 = 22;
      let widths = railItems.map((tx) => ctx.measureText(tx).width + 44);
      let railW = widths.reduce((a, b) => a + b, 0) + gap2 * (railItems.length - 1);
      // U-5b: at 30px the rail ran past the reacting host's column (W*0.79)
      // and chip 6 plated under his body. The rail caps at 68% of the frame.
      // F17b (Part 2 — THE COMPRESSED-CHIP OVERLAP): the compression shrank
      // the SPACING only while chip() drew its plate from the unscaled
      // 30px measure — plates overprinted their neighbors when the cap
      // bound. The chip SIZE now scales with the same factor (floor 26)
      // and the widths re-measure at that size, so plate width == spacing
      // at every compression. Benchmark: a chip row's plates never overlap
      // (Part 2 F17).
      let railSize = 30;
      const railCap = W * 0.68;
      if (railW > railCap) {
        const k = (railCap - gap2 * (railItems.length - 1)) / (railW - gap2 * (railItems.length - 1));
        railSize = Math.max(26, Math.round(30 * k));
        setFont(ctx, railSize, 600);
        widths = railItems.map((tx) => ctx.measureText(tx).width + 44 * k);
        railW = widths.reduce((a, b) => a + b, 0) + gap2 * (railItems.length - 1);
      }
      let rx = (W - railW) / 2 - W * 0.04;
      railItems.forEach((tx, i) => {
        chip(ctx, tx, rx, H * 0.595, { size: railSize, bg: PALETTE.white, fg: PALETTE.inkSoft, border: rgba(PALETTE.gold, 0.4) });
        rx += widths[i] + gap2;
      });
      // the subscribe chip + the next-video plate
      const sbW = 330, nvW = 660, gap3 = 30;
      const rowX = (W - (sbW + gap3 + nvW)) / 2;
      const rowY = H * 0.70, rowH2 = 56;
      ctx.fillStyle = rgba(PALETTE.shadow, 0.14);
      roundRect(ctx, rowX - 5, rowY + 10, sbW, rowH2, 16);
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, rowX, rowY, sbW, rowH2, 16);
      ctx.fill();
      // U8 (visual audit B6 — ONE MARK): the subscribe avatar is the INGOT —
      // the film's one brand glyph, everywhere.
      drawIngot(ctx, rowX + 46, rowY + rowH2 / 2, 15, PALETTE.gold);
      setFont(ctx, 30, 700);
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'left';
      ctx.fillText('SUBSCRIBE', rowX + 90, rowY + rowH2 / 2 + 10);
      const nvX = rowX + sbW + gap3;
      ctx.fillStyle = rgba(PALETTE.shadow, 0.14);
      roundRect(ctx, nvX - 5, rowY + 10, nvW, rowH2, 16);
      ctx.fill();
      ctx.fillStyle = PALETTE.white;
      roundRect(ctx, nvX, rowY, nvW, rowH2, 16);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
      ctx.lineWidth = 2.5;
      roundRect(ctx, nvX, rowY, nvW, rowH2, 16);
      ctx.stroke();
      const nvTitle = (g.nextVideoTitle as string) || 'THE NEXT DEEP DIVE — SAME DESK, SAME RECEIPTS';
      setFont(ctx, 26, 700); // U6: raised to the READING_FLOOR (26)
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.fillText('NEXT —', nvX + 26, rowY + rowH2 / 2 + 9);
      setFont(ctx, 26, 600); // U6: raised to the READING_FLOOR (26)
      ctx.fillStyle = PALETTE.ink;
      const nxW2 = nvW - 124;
      let nvT = nvTitle.toUpperCase();
      // P3-2 (upgrade report): the mid-word slice printed "THE ZERO-COST
      // COLLAR, EXPLAI…". The trim now backs off to the last word boundary
      // before appending the ellipsis — no cut inside a word.
      while (ctx.measureText(nvT).width > nxW2 && nvT.length > 8) {
        const sp = nvT.lastIndexOf(' ');
        nvT = sp > 8 ? nvT.slice(0, sp) : nvT.slice(0, -2);
      }
      if (nvT !== nvTitle.toUpperCase()) nvT += '…';
      ctx.fillText(nvT, nvX + 104, rowY + rowH2 / 2 + 9);
      ctx.restore();
    }
  }
  // P0-D (upgrade kit — THE FIGURE STANDS BEHIND THE SLAM): the host block
  // moved ABOVE the type block. Drawn after the lines, the 1.9 rig's body
  // plated the gold sub-line's tail ("…every morning." half-printed through
  // his torso) — the film's loudest frame read as a text-on-figure glitch.
  // Drawn before the type, the same staging becomes the designed depth beat
  // (figure behind the slam) — the gold serif now composites OVER him and
  // every word stays fully readable. The enforce band widens to cover the
  // sub-line row so the fingertip keeps its clearance on long statements.
  const hpHost = clamp01((t - 340) / 420);
  if (hpHost > 0) {
    ctx.save();
    ctx.globalAlpha = hpHost * 0.95;
    // VFX-REVIEW F-12 FIX (THE SECOND MOVEMENT): long statement holds ran
    // one static composition for 5-15s (measured: co-truth 13.1s, fw-close
    // 15.5s, e4-purpose 13.9s) — after the slam at 340ms the frame changed
    // only via captions and the 3.8s underline re-sweep. The host now takes
    // one deliberate STEP toward the type at 3.6s (700ms ease, face scale
    // lifts a notch) — the hold gets a visible second beat at phone scale
    // without touching the typography.
    // VFX-R2 U-1/F-01 (THE SECOND MOVEMENT — scene-run clock): the step
    // keys to sceneT (the sceneKey run clock, never resets inside the run)
    // so a multi-beat hold steps ONCE at 3.6s — the beat-local t replayed
    // the step at every beat seam. The second movement at 8s (another step
    // + face lift) gives holds of 10-15s a second visible beat, per the
    // change-every-few-seconds cadence the premium set cuts on.
    const stepP = easeInOutCubic(clamp01((sceneT - 3600) / 700));
    const step2P = easeInOutCubic(clamp01((sceneT - 8000) / 700));
    const leanIn = -0.9 - 0.18 * accentPulse(g.beatT, g.wordTimes ?? [], g.wordTexts ?? []);
    drawStickmanV2(ctx, W * 0.905 - 55 * stepP - 30 * step2P, H * 0.70, 1.9, t,
      { pose: POSES.pointL, look: leanIn, talk: clamp01((t - 700) / 600) * 0.7, faceScale: 1.15 + 0.12 * stepP + 0.06 * step2P,
        pointAt: { x: 160, y: 200, w: 1520, h: 430, hand: 'point' as const, enforce: true } }, 61);
    ctx.restore();
  }
}

// ── stampCard: "RECORD HIGHS — ACCURATE" ─────────────────────────────────────
export function stampCardScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  // P1-2 + panel re-review: the stamp SLAMS — it gets the deep room (0.88)
  // P2-3: and NO bokeh — the stamp is a statement beat, typography owns
  // the frame alone.
  // PHASE-0 VISUAL AUDIT: furniture OFF (same ghost-UI defect as bigText on
  // a typography-first frame) + the stamp/sub declared so the caption pill
  // stops printing the words already on screen.
  bg(g, 221, 0.55, 0.88, 0, false);
  declareOnScreenHeadline(((s.stamp as string) || 'RECORD HIGHS') + ' ' + ((s.sub as string) || ''));
  // P3 hero register: the stamp SLAM shakes at HERO.shakePx (ambient
  // scenes had no shake at all here — the stamp now flinches like the
  // bigText block does).
  {
    const shake = microShake(t, 500, HERO.shakePx);
    if (shake.dx !== 0 || shake.dy !== 0) ctx.translate(shake.dx, shake.dy);
  }
  const cx = W / 2;
  // PHASE-0 round 2 (stampCard band went 23% -> 25%: the sub move alone
  // left the 0.10-0.30H zone dead above the stamp). A kicker chip at
  // 0.18H anchors the top — the stamp verdict needs a context line ("THE
  // RECEIPTS" register: what is being stamped and why). The stamp holds
  // 0.44H, the sub at cy+180 (~0.61H), the host envelope 0.667H+.
  {
    const kp = clamp01((t - 150) / 450);
    if (kp > 0) {
      ctx.save();
      ctx.globalAlpha = kp;
      const kx = (s.kicker as string) || 'THE VERDICT — CHECK THE RECORD';
      setFont(ctx, 34, 700);
      const tw = ctx.measureText(kx).width;
      ctx.fillStyle = rgba(PALETTE.white, 0.85);
      roundRect(ctx, W / 2 - tw / 2 - 30, H * 0.18 - 30, tw + 60, 60, 30);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rgba(PALETTE.up, 0.6);
      roundRect(ctx, W / 2 - tw / 2 - 30, H * 0.18 - 30, tw + 60, 60, 30);
      ctx.stroke();
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'center';
      ctx.fillText(kx, W / 2, H * 0.18 + 10);
      ctx.restore();
    }
  }
  const cy = H * 0.44;
  const ap = clamp01(t / 500);
  // P1-10 (report §12.10): the stamp draws as a function of dx so the slam
  // frame can draw it TWICE — solid at 0, plus a 1.5% offset ghost at 0.35
  // alpha — one frame of horizontal motion blur on the landing (the
  // PANEL-12 white accent stays; the smear adds the MOVEMENT).
  // V3: the stakes flag hoisted to the scene body — the frame/word (inside
  // drawStamp) and the follow-up mark (outside it) share one source.
  const positive = (s.positive as boolean | undefined) ?? true;
  const drawStamp = (dx: number, alphaMul: number, ghost = false): number => {
    if (alphaMul <= 0) return 0;
    ctx.save();
    ctx.translate(cx + dx, cy);
    ctx.rotate(-0.06);
    ctx.globalAlpha = ap * alphaMul;
    // P3 hero register: the stamp drops from 1.55 (was 1.4) — a bigger
    // arrival travel, the slam read.
    const scale = 1 + (1 - easeOutBack(ap)) * 0.55;
    ctx.scale(scale, scale);
    const txt = (s.stamp as string) || 'RECORD HIGHS';
    // V3 FIX (Visual QA report — APPROVAL GRAPHICS ON A CONDEMNATION): the
    // stamp frame, word and follow-up check drew in the up-tone for every
    // stamp — "PARALYSIS" and "LOCKED" (verdicts AGAINST the strategy)
    // rendered with the approval check. The beat declares its stakes
    // (positive: true default); negative stamps run the down-tone register
    // and lose the check.
    const stampCol = positive ? PALETTE.up : PALETTE.down;
    setFont(ctx, 110, 700, FONT_DISPLAY);
    const tw = ctx.measureText(txt).width;
    // v8 (vision panel): the stamp frame strokes crossed THROUGH the
    // letterforms and muddied the R-E-C. A white knockout plate behind the
    // type keeps the brushed-frame energy while the word stays crisp.
    // P1-10: the GHOST copy skips the knockout — its own 0.35-alpha plate
    // was washing the smear ink, and the solid stamp's plate already
    // provides the knockout where they overlap (panel round-2 note: "no
    // ghost offset on the lettering, only a double box edge").
    if (!ghost) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      roundRect(ctx, -tw / 2 - 44, -104, tw + 88, 148, 16);
      ctx.fill();
      ctx.restore();
    }
    // stamp frame — V3: the tone follows the beat's stakes
    ctx.strokeStyle = stampCol;
    ctx.lineWidth = 10;
    roundRect(ctx, -tw / 2 - 60, -110, tw + 120, 170, 18);
    ctx.stroke();
    ctx.fillStyle = stampCol;
    // v8.1 root-cause fix: the word drew LEFT-anchored at local x=0 (the
    // frame/plate geometry assumes a centred word), so the stamp started at
    // the frame's centre line and overflowed right — the frame's edges cut
    // straight through the letterforms. This is the defect BOTH vision
    // reviews kept flagging; the knockout plate alone couldn't fix it
    // because the plate shares the same centred assumption.
    ctx.textAlign = 'center';
    ctx.fillText(txt, 0, 24);
    ctx.restore();
    return tw;
  };
  const SMEAR = t >= 500 && t < 540; // the frame the stamp lands (ap completes at 500)
  if (SMEAR) drawStamp(W * 0.015, 0.35, true); // the ink-only motion-blur ghost, UNDER
  const tw = drawStamp(0, 1); // the solid stamp (also returns the word width)
  // P3 hero register: the stamp gets the impact ring it never had —
  // HERO.ringScale from the stamp's centre, the same slam grammar the
  // bigText block carries.
  impactRing(ctx, cx, cy, t, 500, 240, HERO.ringScale);
  // checkmark + sub — V3: the approval check belongs ONLY to positive
  // stamps; a condemnation stamp gets a small down-tone ✕ instead.
  const cp = clamp01((t - 700) / 700);
  if (cp > 0) {
    ctx.save();
    ctx.globalAlpha = cp;
    const markCol = positive ? PALETTE.up : PALETTE.down;
    ctx.strokeStyle = markCol;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    // UPGRADE R3 (this audit, stampCard evidence): the approval mark parked
    // at cx+tw/2+130 — wide stamp words pushed it into the statement
    // figure's torso envelope (1631-1844) and the later-drawn figure
    // plated it. The mark now flips to the stamp's LEFT side whenever the
    // right slot would enter the figure's zone.
    const stampRight = cx + tw / 2 + 130;
    const cxx = stampRight > 1600 ? cx - tw / 2 - 130 : stampRight;
    const cyy = cy + 40;
    if (positive) {
      ctx.beginPath();
      ctx.moveTo(cxx - 26, cyy);
      ctx.lineTo(cxx - 6, cyy + 20 * easeOutCubic(cp));
      ctx.stroke();
      if (cp > 0.4) {
        ctx.beginPath();
        ctx.moveTo(cxx - 6, cyy + 20);
        ctx.lineTo(cxx + 30, cyy - 26 * clamp01((cp - 0.4) / 0.6));
        ctx.stroke();
      }
    } else if (cp > 0.3) {
      // the ✕ — two strokes, the same draw-on clock
      const k2 = clamp01((cp - 0.3) / 0.7);
      ctx.beginPath();
      ctx.moveTo(cxx - 22, cyy - 18);
      ctx.lineTo(cxx - 22 + 40 * k2, cyy - 18 + 36 * k2);
      ctx.stroke();
      if (cp > 0.65) {
        const k3 = clamp01((cp - 0.65) / 0.35);
        ctx.beginPath();
        ctx.moveTo(cxx + 18, cyy - 18);
        ctx.lineTo(cxx + 18 - 40 * k3, cyy - 18 + 36 * k3);
        ctx.stroke();
      }
    }
    ctx.textAlign = 'center';
    // PHASE-0 (Fix 2): the sub moves from cy+160 (0.49H — left the band
    // below it dead) to cy+180 with its own fade-in clock — it fills the
    // pre-host gap; the checkmark keeps its position (outside the word).
    setFont(ctx, 40, 600);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(s.sub as string, cx, cy + 180);
    ctx.restore();
    // 100-JUDGE VISUAL AUDIT (Phase 1 — CUT-TO-VALUE PACING): the merged
    // data chip — the neighboring journey chart's landing value, plated in
    // the film's own chip grammar, fading in after the sub settles. The
    // statement frame now carries the number behind its verdict: no
    // typography-only window in the chapter.
    const chip = s.dataChip as { big: string; label: string } | undefined;
    if (chip) {
      const dp = clamp01((t - 1200) / 600);
      if (dp > 0) {
        ctx.save();
        ctx.globalAlpha = dp;
        setFont(ctx, 56, 700);
        const bw = ctx.measureText(chip.big).width;
        setFont(ctx, 30, 600);
        const lw2 = ctx.measureText(chip.label).width;
        const cw = bw + lw2 + 96;
        const chx = cx - cw / 2;
        const chy = cy + 236;
        ctx.fillStyle = PALETTE.white;
        roundRect(ctx, chx, chy, cw, 74, 37);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = rgba(PALETTE.up, 0.5);
        roundRect(ctx, chx, chy, cw, 74, 37);
        ctx.stroke();
        ctx.fillStyle = PALETTE.gold;
        roundRect(ctx, chx + 26, chy + 14, 46 * easeOutCubic(dp), 5, 2.5);
        ctx.fill();
        setFont(ctx, 56, 700);
        ctx.fillStyle = PALETTE.up;
        ctx.textAlign = 'left';
        ctx.fillText(chip.big, chx + 30, chy + 52);
        setFont(ctx, 30, 600);
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.fillText(chip.label, chx + 30 + bw + 24, chy + 47);
        ctx.restore();
      }
    }
    // P2-3: no sparkle burst on the stamp statement (see bigText note).
  }
  // PANEL-12 / P2-3 (report §14.3): THE IMPACT FRAME — the stamp SLAMS at
  // t=500 (ap completes); a 2-frame white accent at 8% lands the hit.
  if (t >= 500 && t < 500 + 66) {
    ctx.save();
    ctx.globalAlpha = 0.12; // P3 hero register
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  // G3 (review report G3 [P2] — THE STATEMENT FRAME IS TYPE-ONLY): the
  // 1.3-scale nodding figure stood ON the gold underline — at the feed
  // twin the composition read as "a headline and a 60px smudge", the
  // figure a thin-limbed blob on a line ("the gold underline + tiny
  // figure ... reads as a smudge on a line"). The panel's own first-listed
  // fix applies, and it matches this scene's declared doctrine (the
  // scenePlate call above: "a statement beat is typography + room tone"):
  // statement slams are TYPE-ONLY — headline, punchline, gold underline,
  // impact grammar. The beats that stage a CONTRIBUTING figure (takeaways'
  // 2.0-scale host at 43% of frame height) keep it.
  // (retired) host nodding: drawStickmanV2(ctx, W * 0.19, H * 0.597, 1.3, ...)
  // P1-2 (upgrade report — STATEMENT FRAMES CARRY THE BRAND): the type
  // still owns the frame; the signature character now reacts at the frame
  // edge from the statement's second half — the film's loudest beats stop
  // shipping without its only differentiating asset. Alpha ramps in at
  // 340ms (after the slam reads), 'aha' register, eyes on the words.
  {
    const hp = clamp01((t - 340) / 420);
    if (hp > 0) {
      ctx.save();
      ctx.globalAlpha = hp * 0.95;
      // UPGRADE F-17 (idle holds): the statement figure PRESENTS — one arm
      // extended at the headline (pointL toward the centered type) instead
      // of the arms-down wry hang that read as a bystander.
      // U8d: the figure's head-lean rides the accent envelope — on each
      // stressed VO word the figure leans toward the type (look deepens),
      // so the statement's narrator visibly reads the line WITH you.
      const leanIn = -0.9 - 0.18 * accentPulse(g.beatT, g.wordTimes ?? [], g.wordTexts ?? []);
      drawStickmanV2(ctx, W * 0.905, H * 0.70, 1.9, t,
        { pose: POSES.pointL, look: leanIn, talk: clamp01((t - 700) / 600) * 0.7, faceScale: 1.15,
          // UPGRADE P10: the statement figure's pointL arm could reach the
          // headline's tail (no clearance was enforced) — the fingertip
          // plated the last word on long lines. Enforce the band.
          pointAt: { x: 160, y: 236, w: 1520, h: 220, hand: 'point' as const, enforce: true } }, 61);
      ctx.restore();
    }
  }

}

// ── quoteCard: caveats, quotes, disclaimer ───────────────────────────────────
// PHASE-5 RE-STAGE (feed board: "a text card with a shrug; zero visual
// thought — first candidate for re-staging"). The cream card is GONE: this
// scene becomes the film's EDITORIAL PULL-QUOTE plane — a full-bleed
// magazine treatment that also breaks the 17-of-18 same-card-grammar read
// (D-15): Fraunces display serif quote text floating directly on the toned
// room, a giant ghost quotation mark as the anchor, ONE 6px gold vertical
// rule drawing on beside the text (the pull-quote bar), a hairline foot
// rule with the icon stamped at its end, and the host's palm resting ON
// the hairline like a hand on a desk. Editorial furniture, not a box.
export function quoteCardScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 231, 0.4, 0.72, 0.45, false); // P2-3: typography-forward beat — bokeh whisper, not 0.85; PHASE-0: furniture OFF
  const soft = !!s.soft;
  const lines = (s.lines as string[]) || [];
  // PHASE-0 VISUAL AUDIT (Fix 1 — CAPTION NO LONGER REPEATS THE STATEMENT):
  // the karaoke pill used to print the same words the serif block had just
  // slammed ("Out of five hundred." under "OUT OF FIVE HUNDRED.") — the
  // dedup registry existed but only hostScene declared into it. Statement
  // beats declare their on-screen lines; drawCaptions stands down for any
  // window whose words are already on screen in the serif.
  declareOnScreenHeadline(lines.join(' '));
  const ap = clamp01(t / 380); // T-2/U8 (premium review): composed by ~0.4s
  // the pull-quote plane's fixed furniture (fixed = the host's contact
  // target stays put no matter how many rows the quote wraps to)
  // U8a (audit report — THREE IDENTICAL QUOTE CARDS): the collar chapter
  // shipped the same composition three times. Odd instances (stable hash
  // of the sceneKey) flip the composition — quote block right-aligned,
  // figure left — so the repeated device reads as a system, not filler.
  const qvar = [...String(g.s.sceneKey || 'q')].reduce((a, c) => a + c.charCodeAt(0), 0) % 2 === 1;
  const ruleX = qvar ? W - 384 : 340; // the vertical pull-quote bar (mirrored on qvar)
  const textX = qvar ? W - 396 : 396; // the quote text's anchor edge (right-aligned on qvar)
  const blockR = qvar ? W - 500 : 1420; // the text zone's far edge (host keeps 80px clear)
  const accent = soft ? PALETTE.inkFaint : PALETTE.gold;
  const accentDeep = soft ? PALETTE.inkFaint : PALETTE.goldDeep;
  // THE SHEET — the editorial column: a full-bleed, edge-to-edge paper
  // band laid across the room (no corners, no border, no shadow — a value
  // plane, not a card). It gives the quote its feed-scale ink mass: the
  // 320px gate judged the first pass "an empty pink room" because 52px
  // serif on the bare tone room carries no silhouette. The sheet is the
  // magazine's tinted column — a DIFFERENT plane from the film's rounded
  // cream cards, which is the point (D-15).
  {
    // VFX-REVIEW F-14 FIX (ARRIVAL COMPOSITION): the sheet built over 600ms
    // while the cut punch decays — at cut+250ms the sampled frame was a bare
    // paper room (verified 474.6s). The band now exists at full value by
    // 200ms, so the shot the viewer lands on is already composed.
    const bp = clamp01((t - 20) / 120);
    if (bp > 0) {
      ctx.save();
      ctx.globalAlpha = ap * 0.42 * easeOutCubic(bp);
      ctx.fillStyle = PALETTE.card;
      ctx.fillRect(0, 168, W, 480 * easeOutCubic(bp));
      ctx.restore();
    }
  }
  // the eyebrow: a 44px gold dash + the kicker in small-caps register
  {
    const kp = clamp01((t - 80) / 360);
    if (kp > 0) {
      ctx.save();
      ctx.globalAlpha = ap * kp;
      ctx.fillStyle = accent;
      ctx.fillRect(qvar ? ruleX - 44 : ruleX, 226, 44 * easeOutCubic(kp), 7);
      // VFX-R2 F-13 (THE KICKER VS THE ICON RING): the kicker fit-shrinks
      // (34 -> 26 floor) so its tail always clears the icon stamp's ring
      // (ring left edge = blockR - 78) by >= 22px — on the e4-puts variant
      // the long kicker kissed the ring at 476.5s (verified). Mirrored
      // variants already end short of the icon, so the shrink is a no-op
      // there.
      {
        const kickAvail = (blockR - 100) - (ruleX + 64);
        let ksz = 34;
        setFont(ctx, ksz, 700);
        if (!qvar) {
          while (ksz > 26 && ctx.measureText((s.kicker as string).toUpperCase()).width > kickAvail) {
            ksz -= 2;
            setFont(ctx, ksz, 700);
          }
        }
      }
      ctx.fillStyle = accentDeep;
      ctx.textAlign = qvar ? 'right' : 'left';
      ctx.fillText((s.kicker as string).toUpperCase(), qvar ? ruleX - 64 : ruleX + 64, 241);
      ctx.restore();
    }
  }
  // the giant ghost mark — the beat IS a quotation; the glyph is the
  // composition's anchor, pulled INTO the block (left of the bar, behind
  // the first rows) instead of floating in the old top quarter
  {
    const gp = clamp01((t - 120) / 500);
    if (gp > 0) {
      ctx.save();
      // UPGRADE D-17b (cosmetic set): the 360px ghost quotation mark printed
      // at 0.22-0.30 alpha — near-invisible mid-entrance. One register up so
      // the quote card's silhouette exists from the first sampled frame.
      ctx.globalAlpha = gp * (soft ? 0.34 : 0.42);
      setFont(ctx, 360, 700, FONT_DISPLAY);
      ctx.textAlign = qvar ? 'right' : 'left';
      ctx.fillStyle = accent;
      ctx.fillText('\u201C', qvar ? ruleX + 96 : ruleX - 96, 560); // P3-3: shifted clear of the staged host's head
      ctx.restore();
    }
  }
  // S-05 (Frame Quality Review — Z-ORDER): the quoted speaker stood BEHIND
  // his own words in draw order — his opaque body plated the quote's right
  // side on the e1-peizer beats. He now draws BEFORE the text block: the
  // quote renders over him, the arrest reads as a person behind his words.
  if (String(g.s.sceneKey || '').startsWith('e1-peizer')) {
    // UPGRADE D-17b: the quoted figure's entrance ramps 600 -> 300ms — the
    // near-invisible mid-ramp sample dies.
    const suitP = clamp01((t - 500) / 300);
    if (suitP > 0) {
      drawStickmanV2(ctx, 1245, H * 0.652, 1.12, t,
        { pose: POSES.crossed, variant: 'suit', look: 0.6, scarf: false, alpha: suitP }, 34);
    }
  }
  // the quote text — Fraunces 58px/700, measured wrap (the R7h cursor
  // logic survives; the type is now the display face the masthead uses,
  // sized so a row survives the 320px gate at a readable 9.7px)
  const quoteWrap = 980;
  setFont(ctx, 58, 700, FONT_DISPLAY);
  const wrapped = lines.map((ln) => wrapText(ctx, ln, quoteWrap, 58, 700));
  // compress leading if the quote runs long (the furniture never moves)
  const rows = wrapped.reduce((a, ls) => a + ls.length, 0);
  const leading = rows > 4 ? 64 : 72;
  const qY0 = 340;
  // the vertical pull-quote bar — draws on top→bottom, reaching the block's
  // full height just as the last line lands (the reveal reads as ONE pen)
  const ruleEnd = qY0 + Math.max(0, rows - 1) * leading + 48;
  {
    const rp = clamp01((t - 60) / 600);
    if (rp > 0) {
      const e = easeOutCubic(rp);
      ctx.save();
      ctx.globalAlpha = ap;
      ctx.fillStyle = accent;
      ctx.fillRect(qvar ? ruleX - 8 : ruleX, 288, 8, (ruleEnd - 288) * e);
      ctx.restore();
    }
  }
  setFont(ctx, 58, 700, FONT_DISPLAY);
  ctx.fillStyle = soft ? PALETTE.inkSoft : PALETTE.ink;
  ctx.textAlign = qvar ? 'right' : 'left';
  let lnY = qY0;
  lines.forEach((ln, i) => {
    // VFX-REVIEW F-14 FIX: per-line stagger 420ms -> 200ms — the quote is
    // fully legible ~0.9s after the cut instead of ~1.7s (3-line quotes).
    const lp = clamp01((t - 160 - i * 120) / 340);
    if (lp <= 0) return;
    ctx.globalAlpha = ap * easeOutCubic(lp);
    wrapped[i].forEach((wl) => {
      ctx.fillText(wl, textX, lnY); // anchor edge flips with qvar
      lnY += leading;
    });
    lnY += 14;
  });
  // the foot rule + the stamped icon — the quote's editorial foot; the
  // hairline sweeps in from the left, the glyph pops at its far end
  // C-23 (Frame Quality Review): the rule sat at a FIXED 596 — with the
  // long-quote leading (64px) the 5th row's baseline landed exactly on it
  // and the hairline (drawn after the text) sliced through the line. The
  // rule now tracks the wrapped block's last baseline (+52px air).
  const lastBaseline = qY0 + Math.max(0, rows - 1) * leading + (lines.length - 1) * 14;
  const footY = Math.max(596, lastBaseline + 52);
  {
    const fp = clamp01((t - 380) / 380);
    if (fp > 0) {
      const e = easeOutCubic(fp);
      ctx.save();
      ctx.globalAlpha = ap;
      ctx.strokeStyle = soft ? PALETTE.grid : rgba(PALETTE.goldDeep, 0.55);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ruleX, footY);
      ctx.lineTo(ruleX + (blockR - ruleX) * e, footY);
      ctx.stroke();
      // the icon stamp — the asterisk/shield glyph inside a thin ring,
      // pinned at the eyebrow row's RIGHT end (the footnote-marker
      // position; the first pass clipped the quote's last row)
      const ip = clamp01((t - 440) / 300);
      if (ip > 0) {
        ctx.globalAlpha = ap * ip;
        const ix = blockR - 44;
        const iy = 226;
        const pop = 0.6 + 0.4 * easeOutBack(ip);
        ctx.save();
        ctx.translate(ix, iy);
        ctx.scale(pop, pop);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        const icon = s.icon as string;
        if (icon === 'shield') {
          ctx.beginPath();
          ctx.moveTo(0, -16);
          ctx.lineTo(13, -9);
          ctx.lineTo(13, 5);
          ctx.quadraticCurveTo(0, 18, -13, 5);
          ctx.lineTo(-13, -9);
          ctx.closePath();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-5, 0);
          ctx.lineTo(-1, 5);
          ctx.lineTo(6, -5);
          ctx.stroke();
        } else {
          // asterisk (default)
          for (let k = 0; k < 3; k++) {
            const a2 = (k / 3) * Math.PI;
            ctx.beginPath();
            ctx.moveTo(-Math.cos(a2) * 14, -Math.sin(a2) * 14);
            ctx.lineTo(Math.cos(a2) * 14, Math.sin(a2) * 14);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }
  registerRect('quoteCard:quote', qvar ? blockR : ruleX, 220, Math.abs(blockR - ruleX), footY - 200);
  // P3 (Verdict report — KILL THE WASHES) + U8 (visual audit B6 — ONE MARK):
  // the 20%-alpha mid-ground INGOT added here landed directly BEHIND the
  // staged host on BOTH variants (393 vs host 360 on qvar; 1526 vs host
  // 1560 off-qvar) — the mark read as a gold pit the figure stands in
  // (frame-verified 480.0s). The quote card already carries six designed
  // elements (sheet, eyebrow, rule, giant quote glyph, text, foot rule);
  // per the film's own delete-what-cannot-clear-the-gate doctrine the
  // redundant ghost mark is REMOVED, not re-positioned.
  // host reacting
  const hp = clamp01((t - 500) / 450);
  if (hp > 0) {
    const gesture = (s.hostGesture as string) || 'think';
    const pose = Stickman.poseAt(t, { gesture, speaking: false });
    // U4 (visual audit — CAST THE MONEY MOMENTS): on the Peizer conviction
    // beat the QUOTED SPEAKER stands behind his own words — the 'suit'
    // variant, no scarf, planted at the quote plane's left edge, cuffed
    // (the wrists-behind read of the crossed refusal). The quote gets a
    // body: the arrest beat is a person, not a pull-quote plane.
    // v3 (panel P0-3): v2 renderer
    // P1-1 (report): +30% (0.94 → 1.22).
    // PANEL-12 / P2-1: foreground parallax.
    // ── PHASE-5 (the pull-quote's contact verb): the palm rests ON the
    // foot rule's right end — a hand on the desk the quote is set on,
    // 8px clear of the text zone (body core 1480-1640).
    // U6 (review report U6 [P1] — layering collisions): the host's
    // full-figure rect dipped ~33px into the 2-row caption pill's
    // envelope (guard: stickman@1550,738). The stage rises 0.672 → 0.631
    // — the feet band clears the pill by ~12px at the worst-case camera;
    // the palm contact target (footY − 6) stays inside the 168px reach
    // envelope (shoulder → tip ≈ 135px), so the hand-on-the-rule verb
    // reads unchanged.
    // FIX F-04 (VFX review — THE ARM TO THE HIP): the palm-on-rule contact
    // solved the near arm to a target ~135px BELOW the shoulder (the foot
    // rule's own y), so the arm IK straightened into a rod hanging past the
    // torso with the mitten at hip height (frame-verified 474-485s). The
    // 'think' pose IS the reading verb for a pull-quote — the hand rises to
    // the chin, the silhouette reads, and the rule stays unheld. The
    // contact verb returns only if a scene stages a target at chest height.
    drawStickmanV2(ctx, qvar ? 360 : 1560, H * 0.631, 1.22, t, { pose, alpha: hp, look: qvar ? 0.7 : -0.7, parallax: true }, 33);
  }
}

// ── takeaways: numbered cards 1-2-3 ──────────────────────────────────────────
export function takeawaysScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 241, 0.5);
  const focus = (s.focus as number) ?? 0;
  // QA-SWEEP: x 110→180, y 150→205 — the raised camera register (scenePush
  // 0.22 steady + drift ±22 + exit truck −26) crops a y=150 title ≈65px
  // off the left edge and grazes the fixed watermark band at the top;
  // the guard sweep is the referee.
  // C-19 (Frame Quality Review — THE TITLE TAIL): the focused 2.0 rig's
  // crown (y ~194) printed over the 'Takeaway N' title tail (glyph band
  // 176-232, x to ~480 vs the head 372-468) — the same class chartJourney
  // fixed. The title lifts 44px: glyphs 132-188, the crown clears it.
  sceneTitleLocal(ctx, focus === 0 ? 'Three things worth sitting with' : `Takeaway ${focus}`, 180, 176, clamp01(t / 600), W);
  if (focus === 0) {
    // intro: three cards float + host counting
    // 100-JUDGE VISUAL AUDIT (Fix 2 — THE PLACEHOLDER CARDS): each card now
    // carries its takeaway's REAL title under the numeral — measured, wrapped
    // to two lines at the card's inner width, set at the read floor (28px).
    // The 6.6s intro frame stops reading as an unfinished template and starts
    // previewing the three payoffs (the retention grammar: show the list, then
    // pay each item).
    const introTitles = (s.titles as string[] | undefined) || [];
    for (let i = 0; i < 3; i++) {
      const ap = clamp01((t - 300 - i * 380) / 700);
      if (ap <= 0) continue;
      const x = W * 0.2 + i * (W * 0.22);
      const y = H * 0.3 + Math.sin(t / 900 + i * 2) * 10;
      ctx.save();
      ctx.globalAlpha = ap;
      card(ctx, x, y, W * 0.18, 220, { r: 30 });
      setFont(ctx, 92, 700, FONT_DISPLAY);
      ctx.fillStyle = i === 1 ? PALETTE.goldDeep : PALETTE.ink;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + W * 0.09, y + 108);
      const tl0 = introTitles[i];
      if (tl0) {
        // fit-to-two-lines: the title shrinks (28 → 22 floor) until the wrap
        // fits two lines INSIDE the card — a dropped tail word is a defect,
        // never a windowing choice (the house "never truncate" law).
        let ts = 28;
        let lines = wrapText(ctx, tl0, W * 0.18 - 44, ts, 600);
        while (lines.length > 2 && ts > 22) {
          ts -= 1;
          lines = wrapText(ctx, tl0, W * 0.18 - 44, ts, 600);
        }
        setFont(ctx, ts, 600);
        ctx.fillStyle = PALETTE.inkSoft;
        lines.slice(0, 2).forEach((ln, j) => ctx.fillText(ln, x + W * 0.09, y + 152 + j * 34));
      }
      ctx.restore();
    }
    const poseBase = Stickman.poseAt(t, {
      gesture: t % 5000 < 2500 ? 'count1' : 'count2',
      speaking: false,
    });
    // PHASE 1.3 (panel audit — TAKE ON EVERY CHAPTER PIVOT): chapter 9's
    // opener IS this beat — the side host takes the card clear at 260ms,
    // once his own fade (t/600) has him on screen.
    let pose = poseBase;
    {
      const pt0 = pivotTakeStart(g.s.sceneKey, g.sentenceId, g.sentenceT, t, g.sceneT, 260);
      if (pt0 >= 0) pose = take(pose, t, pt0);
    }
    // v3 (panel P0-3): v2 renderer
    // P1-1 (report): +30% (1.0 → 1.3); ground → H*0.667 (envelope 767).
    // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY: the same
    // palm-on-the-quote-card verb on the soft variant (shoulder (1499, 476)
    // → edge (1453, 480) = 46px, lands with elbow bend).
    // 100-JUDGE VISUAL AUDIT (Fix 2 regression sweep — TITLES NEED AIR): the
    // intro cards now carry their takeaway titles, and the old perch put the
    // host's head ON card 3's text. He steps right to 1620 (clear of card 3's
    // right edge 1574 by the guard's plating threshold) and the palm solves
    // onto that edge — the contact verb holds, the title reads.
    drawStickmanV2(ctx, 1620, H * 0.667, 1.3, t, { pose, alpha: clamp01(t / 600), look: -0.5, contact: { x: 1566, y: 480, hand: 'palm' } }, 34);
  } else {
    // focused card zooms; other two minimized to the left rail
    for (let i = 1; i <= 3; i++) {
      const isFocus = i === focus;
      const ap = clamp01((t - (isFocus ? 150 : 400)) / 650);
      if (ap <= 0) continue;
      if (!isFocus) {
        // dim rail numbers (B10: shifted left of the 2.0-rig host's
        // envelope — the old 110/230/350 rail put the third numeral
        // inside the bigger figure's head band)
        const x = 84 + (i - 1) * 92;
        ctx.save();
        ctx.globalAlpha = ap * 0.35;
        setFont(ctx, 66, 700, FONT_DISPLAY);
        ctx.fillStyle = PALETTE.inkFaint;
        ctx.textAlign = 'left';
        ctx.fillText(String(i), x, H * 0.3);
        ctx.restore();
      }
    }
    // big focused card
    const ap = clamp01(t / 700);
    const cw = W * 0.62;
    const x = W * 0.28;
    // FIX 3 (density payload): the "n of 3" kicker chip above the card —
    // the takeaway series' own navigation, content-true furniture at
    // readable register.
    {
      const kp = clamp01((t - 120) / 500);
      if (kp > 0) {
        ctx.save();
        ctx.globalAlpha = kp;
        const kt = `TAKEAWAY ${focus} OF 3`;
        setFont(ctx, 34, 700);
        const kw = ctx.measureText(kt).width;
        const kx3 = x + 210;
        const ky3 = H * 0.16 - 66;
        ctx.fillStyle = PALETTE.goldWash;
        roundRect(ctx, kx3, ky3, kw + 56, 54, 27);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = rgba(PALETTE.gold, 0.7);
        roundRect(ctx, kx3, ky3, kw + 56, 54, 27);
        ctx.stroke();
        ctx.fillStyle = PALETTE.goldDeep;
        ctx.textAlign = 'left';
        ctx.fillText(kt, kx3 + 28, ky3 + 36);
        ctx.restore();
      }
    }
    // PANEL-9 R7g (takeaway text overflowing the card): the card height was
    // a flat 170 + pts.length*76 — one 76px slot per point — but points WRAP
    // (cw-260 ≈ 930px at 30px type), and the last point's baseline landed
    // exactly on the card's bottom edge (c9-one: "2026's small-cap rotation…"
    // half-in/half-out, flagged by the re-review). The card is now sized
    // from MEASURED content: wrapped line counts per point, 36px between
    // points, real bottom padding; the card starts at H*0.16 so even the
    // tallest stack (c9-two: 2-line title + a 2-line point) bottoms out
    // ≈699 — clear of CAPTION_ZONE_TOP with ~95px spare. A compress fallback
    // (36→22 gaps, 40→36 leading) is the safety net if future copy grows.
    const y = H * 0.16;
    const pts = (s.points as string[]) || [];
    const titleLines = wrapText(ctx, s.title as string, cw - 260, 44, 700);
    const pointLines = pts.map((pt) => wrapText(ctx, pt, cw - 260, 30, 600));
    let ptGap = 36;
    let lineStep = 40;
    const stackH = (gap: number, step: number): number =>
      182 + titleLines.length * 56 +
      pointLines.reduce((a, ls) => a + ls.length * step, 0) +
      Math.max(0, pointLines.length - 1) * gap;
    let ch = stackH(ptGap, lineStep);
    if (y + ch > 780 && ch > 220) {
      ptGap = 22;
      lineStep = 36;
      ch = stackH(ptGap, lineStep);
    }
    ctx.save();
    ctx.globalAlpha = ap;
    ctx.translate(0, (1 - easeOutCubic(ap)) * 40);
    const scale = 0.96 + 0.04 * easeOutBack(ap);
    ctx.translate(x + cw / 2, y + ch / 2);
    ctx.scale(scale, scale);
    ctx.translate(-(x + cw / 2), -(y + ch / 2));
    card(ctx, x, y, cw, ch, { r: 36, glow: rgba(PALETTE.gold, 0.12) });
    // number medallion
    ctx.fillStyle = PALETTE.goldWash;
    ctx.beginPath();
    ctx.arc(x + 110, y + 110, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(x + 110, y + 110, 62, 0, Math.PI * 2);
    ctx.stroke();
    setFont(ctx, 72, 700, FONT_DISPLAY);
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.textAlign = 'center';
    ctx.fillText(String(focus), x + 110, y + 136);
    // title
    setFont(ctx, 44, 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    titleLines.forEach((ln, j) => ctx.fillText(ln, x + 210, y + 100 + j * 56));
    // rule
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 210, y + 130 + titleLines.length * 56);
    ctx.lineTo(x + 210 + 300, y + 130 + titleLines.length * 56);
    ctx.stroke();
    // points — each point advances by its own wrapped line count
    setFont(ctx, 34, 600);
    let ptY = y + 190 + titleLines.length * 56;
    pts.forEach((pt, i) => {
      const pp = clamp01((t - 500 - i * 550) / 700);
      if (pp <= 0) return;
      ctx.globalAlpha = ap * pp;
      ctx.fillStyle = i === pts.length - 1 ? PALETTE.goldDeep : PALETTE.inkSoft;
      pointLines[i].forEach((wl) => {
        ctx.fillText(wl, x + 210, ptY);
        ptY += lineStep;
      });
      ptY += ptGap;
    });
    ctx.restore();
    // host reacting on the left
    const hp = clamp01((t - 700) / 600);
    if (hp > 0) {
      // v5 (audit P1-3): takeaways 1–2 count on fingers; the third — the
      // earned-optimism payoff — gets the raised thumb
      // PANEL-12 / P2-6 (report §14.6): the FINAL-TAKEAWAY REACTION SHOT —
      // during the reaction window the face draws 1.4× and the gesture
      // holds (the earned beat), while the camera pushes toward the head
      // zone (director.cameraV2, same reactionAt() clock).
      const rP = reactionAt(g.s.sceneKey, g.t, g.d);
      const gesture =
        rP > 0.5 ? 'aha'
        : focus === 1 ? 'count1'
        : focus === 2 ? 'count2'
        : 'thumbsUp';
      let pose = Stickman.poseAt(t, { gesture, speaking: false });
      // BLUEPRINT Phase 2 (report §11): the final takeaway's dedicated pose
      // key — WARM, the earned optimism (chest open, soft raised brows,
      // the big smile), blended by the envelope; the face draws to 1.65×.
      if (rP > 0.02) pose = blendPose(pose, POSES.warm, rP);
      // v3 (panel P0-3): v2 renderer
      // P1-1 (report): +30% (1.0 → 1.3); ground → H*0.667 (envelope 767).
      // QA-SWEEP: W*0.155 → W*0.19 — under the worst steady camera (drift
      // −22 + exit truck −26, s 1.133, plus the 0.40× foreground parallax
      // shift) the feet+shadow envelope crossed the LEFT frame edge; the
      // focused card column (x = W*0.28) stays clear of the body envelope.
      // PLAYBOOK D3: ground 0.667 → 0.635 — the feet band cleared the
      // 2-row pill by zero at max camera (stickman@383,730, 22px).
      // DOSSIER FOLLOW-UP: ground 0.635 -> 0.615 — the 0.635 ground was
      // sweep-certified at ZERO margin and the sweep caught a 12px graze
      // into the 2-row pill at the max camera + mid-group reframe stack.
      // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY (report
      // §6 Phase 1): the host's hand ON the takeaway card he is walking
      // through. Steps in to 420 (body core 329-511 — 27px clear of the
      // card's registered left edge 538, feet band still clear of the
      // frame's left edge under the steady camera) and the near hand palms
      // the card's left edge at chest height — the hand on the list he is
      // counting down, contact shadow at the press point.
      // B10 RE-SPEC (Visual Quality Audit §3.2 — EMPTY-FIELD COMPOSITIONS):
      // the 1.3 rig left ~55% of the frame as mint field around a ~315px
      // figure — "passing a floor is not the same as owning a frame". The
      // editorial close-up bar: the host DOMINATES the left third at the
      // 2.0 rig (~485px, a third of the frame's height) with designed
      // space around him; the palm contact on the card's left edge still
      // lands (shoulder (420, ~365) -> (546, 460) = 158px, inside the
      // 228px arm envelope at this rig).
      drawStickmanV2(ctx, 420, H * 0.615, 2.0, t,
        {
          pose, alpha: hp, look: 0.6,
          prop: focus === 3 && rP <= 0.5 ? 'thumb' : undefined,
          // AUDIT-PHASE-3: faceScale peak 1.65 -> 1.8 — the face draws
          // larger during the reaction close-up; sclera eyes, brow
          // arches, talk envelope read at feed scale.
          faceScale: 1 + 0.8 * rP,
          parallax: true,
          contact: { x: 546, y: 460, hand: 'palm' },
        }, 35);
    }
  }
}

function sceneTitleLocal(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  p: number,
  W: number
): void {
  const ap = clamp01(p / 0.35);
  ctx.save();
  ctx.globalAlpha = ap;
  setFont(ctx, 54, 600);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  let s = 54;
  while (ctx.measureText(text).width > W - 260 && s > 30) {
    s -= 2;
    setFont(ctx, s, 600);
  }
  ctx.fillText(text, x, y);
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, x, y + 16, tw * easeOutCubic(ap), 7, 3.5);
  ctx.fill();
  ctx.restore();
}

// ── commentPrompt: bubbles + the question ────────────────────────────────────
export function commentPromptScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 251, 0.5);
  const q = s.question as string;
  const ap = clamp01(t / 800);
  // PHASE-0 (report §6, Fix 2 — KILL THE EMPTY BANDS, commentPrompt 21%):
  // the question rode 0.32H with nothing above it — the whole top band
  // read empty at the phone gate. A "YOUR TURN" kicker chip at 0.20H
  // (gold wash pill, the comment-field prompt) gives the frame a top
  // anchor; the question and sub then cascade 0.32/0.42H under it.
  {
    const kp = clamp01((t - 200) / 500);
    if (kp > 0) {
      ctx.save();
      ctx.globalAlpha = kp;
      const kx = 'YOUR TURN — DROP A COMMENT';
      setFont(ctx, 34, 700);
      const tw = ctx.measureText(kx).width;
      ctx.fillStyle = PALETTE.goldWash;
      roundRect(ctx, W / 2 - tw / 2 - 30, H * 0.20 - 30, tw + 60, 60, 30);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.7);
      roundRect(ctx, W / 2 - tw / 2 - 30, H * 0.20 - 30, tw + 60, 60, 30);
      ctx.stroke();
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.textAlign = 'center';
      ctx.fillText(kx, W / 2, H * 0.20 + 10);
      ctx.restore();
    }
  }
  ctx.save();
  ctx.globalAlpha = ap;
  ctx.textAlign = 'center';
  // S-12/C-20 (Frame Quality Review — MEASURE EVERYTHING): the hero
  // question was ONE naked 84px fillText — any question over ~40 characters
  // ran off BOTH frame edges mid-word (the bubbles got the D29 clamp; the
  // question never did). The question fit-shrinks (84 → 56 floor) and wraps
  // to two measured lines; the sub rides below the wrapped block.
  setFont(ctx, 84, 700);
  let qsz = 84;
  while (wrapText(ctx, q, W - 420, qsz, 700).length > 2 && qsz > 56) {
    qsz -= 4;
    setFont(ctx, qsz, 700);
  }
  const qLines = wrapText(ctx, q, W - 420, qsz, 700).slice(0, 2);
  ctx.fillStyle = PALETTE.ink;
  qLines.forEach((ln, i) => ctx.fillText(ln, W / 2, H * 0.32 + i * (qsz + 14)));
  setFont(ctx, 34, 600);
  ctx.fillStyle = PALETTE.inkSoft;
  const sub = s.sub as string;
  // UPGRADE R1 (this audit, g47 evidence): the sub was one naked centered
  // fillText — long prompts ran under the right-edge statement figure
  // ("fits your balan|ce sheet?" plated by the host's torso). The sub now
  // wraps to a measured column clear of the figure's envelope and draws
  // at most two lines.
  wrapText(ctx, sub, W - 640, 34, 600).slice(0, 2)
    .forEach((ln, i) => ctx.fillText(ln, W / 2, H * 0.32 + qLines.length * (qsz + 14) + 16 + i * 42));
  ctx.restore();

  // floating comment bubbles — v8: white cards with teal/gold borders
  // (the panel called the old warm-tan fills "dirty paper scraps")
  // v10 (panel TYPE-4): bubbles get SENDER IDENTITY — a small tone-colored
  // avatar dot at the left inside each bubble, and a TAIL anchoring them to
  // the comment field. "Real comment UI has a sender identity" was the
  // panel's read; tag-chip → comment. The trailing ellipsis text is gone
  // (read as a truncation bug).
  // S9 FIX (Visual QA report — THE WRONG FILM'S COMMENTS): the bubbles were
  // a hardcoded old-film constant ("gas prices got me", "sentiment side
  // 100%") floating under THIS film's question. The beat now seeds the
  // field with its own comments (script-data carries them); the default is
  // film-neutral. The bubble row also drops 0.06H — the last bubble no
  // longer plates the question's sub-line.
  // R7 (review Part 3): NO fabricated community — the fallback list is
  // retired. A commentPrompt beat renders the question + sub only; bubbles
  // exist solely when a beat deliberately stages real replies (none do).
  const comments = (s.comments as string[]) || [];
  // U5/F-32: the host points AT the content. The question bubbles and the
  // sub-line sit LEFT of the figure; the old pointR gesture presented the
  // empty air off the right edge (the review's "gesture contradicts the
  // content side"). pointL aims the dedicated point glyph at the bubbles;
  // the gaze commits left with it. Benchmark: the pointing hand terminates
  // toward its target's band, never away from the content (Part 3 U5).
  const pose = Stickman.poseAt(t, { gesture: 'pointL', speaking: false });
  // v3 (panel P0-3): v2 renderer · P1-1: +30% (0.96 → 1.25) · PANEL-12/P2-1
  // parallax · QA-SWEEP/PLAYBOOK D3: anchor 0.83 → 0.80, ground 0.635.
  // S-05 (Frame Quality Review — Z-ORDER): the host drew LAST and his body
  // plated the right bubble column (~100px of two shipped bubbles). He now
  // draws BEFORE the bubbles: the comment UI floats OVER the presenter,
  // never the reverse — and his anchor pulls left one step so the body core
  // stays visible between the bubble rows.
  // independent-review fix: the anchor steps right one slot — at W*0.80 the
  // body plated the centered sub-line's tail ("balance sheet?").
  // D3 (premium review — THE CTA IS STAGED): the end CTA was the film's
  // emptiest frame — a ~100px figure floating on bare paper. The host now
  // rides the certified side-host band (rig 1.7), stands ON a floor
  // hairline with a contact shadow (the film's room grammar), and one
  // gold rule anchors the question block above him — the last thing a
  // finisher sees is a staged scene, not an afterthought.
  // Benchmark: report D3 + role-8 rubric "every scene has a setting, props
  // and depth; no empty or flat backgrounds".
  ctx.save();
  ctx.strokeStyle = rgba(PALETTE.shadow, 0.13);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.635 + 118);
  ctx.lineTo(W, H * 0.635 + 118);
  ctx.stroke();
  ctx.fillStyle = rgba(PALETTE.shadow, 0.10);
  ctx.beginPath();
  ctx.ellipse(W * 0.865, H * 0.635 + 116, 92, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawStickmanV2(ctx, W * 0.865, H * 0.635, 1.7, t, { pose, alpha: clamp01(t / 700), look: -0.5, parallax: true }, 36);
  comments.forEach((c, i) => {
    const bp = clamp01((t - 600 - i * 500) / 800);
    if (bp <= 0) return;
    setFont(ctx, 34, 600); // v9 (D-07): floor
    const tw = ctx.measureText(c).width;
    const AV = 30; // avatar column
    // 100-JUDGE REPORT (fix D29 — THE EDGE-CLIPPED BUBBLE): bubble 0's
    // center at 0.14W put its left edge at x≈3 — the plate ran off the
    // frame ("the market side, honestly" clipped mid-word). Every bubble
    // now clamps INSIDE the safe margins after its own measured width.
    // S9: the bubble rows sit BELOW the sub-line's band (sub at 0.42H):
    // rows anchor at 0.56/0.70H so no bubble ever crosses the question.
    const halfBW = tw / 2 + 26 + AV;
    const x = Math.max(halfBW + 34, Math.min(W * (0.14 + (i % 3) * 0.3) + Math.sin(t / 1300 + i * 2.1) * 14, W - halfBW - 34));
    const y = H * (0.56 + (i % 2) * 0.14) + Math.cos(t / 1100 + i) * 10;
    const toneCol = i % 2 ? PALETTE.up : PALETTE.gold;
    ctx.save();
    ctx.globalAlpha = bp * 0.95;
    ctx.fillStyle = i % 2 ? PALETTE.upSoft : PALETTE.goldWash;
    roundRect(ctx, x - tw / 2 - 26 - AV, y - 34, tw + 52 + AV, 62, 30);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = rgba(toneCol, 0.6);
    roundRect(ctx, x - tw / 2 - 26 - AV, y - 34, tw + 52 + AV, 62, 30);
    ctx.stroke();
    // tail — anchors the bubble into the field
    ctx.beginPath();
    ctx.moveTo(x - 12, y + 26);
    ctx.lineTo(x - 2, y + 44);
    ctx.lineTo(x + 10, y + 26);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? PALETTE.upSoft : PALETTE.goldWash;
    ctx.fill();
    // sender avatar — a tone dot with a white core
    ctx.beginPath();
    ctx.arc(x - tw / 2 - 26 - AV + 30, y - 3, 11, 0, Math.PI * 2);
    ctx.fillStyle = rgba(toneCol, 0.85);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - tw / 2 - 26 - AV + 30, y - 3, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.fillText(c, x - tw / 2 + 6, y + 6);
    ctx.restore();
  });
}

// ── endScreen v2: next-video teaser + host, YouTube-safe (PATCH 6) ──────────
// The v1 SUBSCRIBE pill sat at W*0.58 — exactly where YouTube overlays its own
// end-screen elements (video card + subscribe placeholder cover roughly the
// right 40% and bottom 25%). Our branding got buried under their placeholder.
// v2 keeps ALL custom art in the LEFT 55% and leaves the right side empty for
// YouTube's two elements. Dashed placement hints render in the studio preview
// only (previewMode=true) — never in the final encode.
export function endScreenScene(g: SceneCtx): void {
  const { ctx, W, H, t, channelName, nextVideoTitle } = g;
  const showHints = (g as any).previewMode === true; // studio preview only
  paintBg(ctx, W, H, t, g.chapterTone);
  // P1-2 (report §12.2): the farewell lands in the gold room — the last
  // frames of the film are no longer 80% near-white.
  scenePlate(ctx, W, H, g.chapterTone ?? 'gold');
  kMotifs(ctx, W, H, t, 0);
  // P2-3 (audit Table 4 — "coins only where money moves"): the end
  // screen's five floating coins were the same "sprinkles doing zero
  // work" as the gas pump's — no money moves in a farewell. Gone; the
  // teaser card, brand mark and CTA carry the frame.

  // ── LEFT 55% — next-video teaser card (the real click driver) ──
  // v10 (panel GROWTH-1 — end-screen rebalance): the v9 frame parked the
  // card top-left and left the bottom 45% of the frame an empty void
  // ("a mostly blank screen with a postage stamp card" — and end screens
  // are where the money is). The card grows to 700×420 and sits lower;
  // WATCH NEXT moves directly under it as its caption; the channel lockup
  // rises to the top band; and a subscribe strip occupies the below-pill
  // gap so every vertical band of the frame carries a job.
  // C8 (review report C8 [P1] — THE END SCREEN ~70% EMPTY): the furniture
  // clocks pull in — the teaser card lands at 500ms, the subscribe strip
  // at 1400ms — so the closing beat's sampled frames carry the function.
  // F-44 (audit): the card used to ghost in from ZERO — the first ~1s of
  // the end screen showed a blank white plate (verified on motion strip G).
  // The card now lands at full strength from 160ms; the interior's chart
  // and copy carry their own staggered reveals. Benchmark: YouTube end
  // elements must be legible for the full 20s window — no dead open.
  const ap = clamp01((t - 40) / 160);
  const nx = W * 0.06;
  const ny = H * 0.25;
  ctx.save();
  ctx.globalAlpha = ap;
  // BLUEPRINT Phase 5 (report §11 — "an end screen with parallax cards"):
  // the card rides the MID plane at 0.45x the camera (the far brand mark
  // below rides 0.12x, the coins 1.35x) — the farewell frame separates
  // into layers as the ch9 hero pullback breathes, instead of one flat
  // composition. Pure function of camState; the card is unregistered
  // background-grade furniture, so the guard is untouched.
  ctx.translate(camState.dx * 0.45, camState.dy * 0.45 + (1 - easeOutCubic(ap)) * 40);
  card(ctx, nx, ny, 700, 420, { r: 30 });
  // v8: card interior upSoft (teal wash) — the vision panel read the old
  // cream interior as the last big 'aged paper' wash in the film
  ctx.fillStyle = PALETTE.upSoft;
  roundRect(ctx, nx + 24, ny + 24, 612, 250, 20);
  ctx.fill();
  // PLAYBOOK T4 (report §8.5): the teaser thumbnail's K re-becomes MASS —
  // RETIRED (PHASE-5, D-08 follow-up): the turn param swept the extrusion
  // axis to 95° at t≈2s and crossfaded the FULL glossy stack back in —
  // walls, AO wedge, chamfer, glint — re-glossing the very K that Phase
  // 3.4 un-speculared, on the film's last frame. The farewell K stays the
  // PAINTED flat-gold mark (turn = 0): two-tone face + one-light depth
  // wall, the same ink language as everything else on screen. The card's
  // chart carries the motion instead — it's the real one (below).
  // U8 (visual audit B6 — ONE MARK): the farewell centerpiece is the INGOT
  // (the painted flat-gold mark, two-tone face + one-light depth wall) —
  // the same ink language as everything else on screen.
  // U-AUDIT S-14 / U6 (THE PLACEHOLDER ART): the teaser's ingot trapezoid
  // read as a random shape parked in the thumbnail panel. The next film's
  // OWN hero object replaces it — a mini zero-cost collar payoff (the two
  // rails + the corridor band, the diagram the next deep dive opens on):
  // the end screen now previews the actual next video, not a placeholder.
  {
    const cpp = clamp01((t - 500) / 900);
    if (cpp > 0) {
      ctx.save();
      ctx.globalAlpha = cpp;
      const cxL = nx + 70, cyT = ny + 60, cwC = 210, chC = 180;
      // the corridor band — the collar's protected range
      ctx.fillStyle = rgba(PALETTE.up, 0.14);
      ctx.fillRect(cxL, cyT + chC * 0.28, cwC, chC * 0.30);
      // the ceiling rail (short premium) and the floor rail (long protected)
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cxL, cyT + chC * 0.28);
      ctx.lineTo(cxL + cwC, cyT + chC * 0.28);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.up;
      ctx.beginPath();
      ctx.moveTo(cxL, cyT + chC * 0.58);
      ctx.lineTo(cxL + cwC, cyT + chC * 0.58);
      ctx.stroke();
      // the payoff line — flat through the corridor, kinked at both ends
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cxL, cyT + chC * 0.02);
      ctx.lineTo(cxL + cwC * 0.22, cyT + chC * 0.28);
      ctx.lineTo(cxL + cwC * 0.78, cyT + chC * 0.58);
      ctx.lineTo(cxL + cwC, cyT + chC * 0.98);
      ctx.stroke();
      // the label
      setFont(ctx, 28, 700); // U6: 22px sub-floor teaser label
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.textAlign = 'left';
      ctx.fillText('THE COLLAR', cxL, cyT + chC + 24);
      ctx.restore();
    }
  }
  // PHASE-5 (feed board: "thumbnail-in-thumbnail with an unreadable chart
  // at 320px"): the decorative 4-point squiggle is GONE — the teaser now
  // carries a REAL labeled mini-chart of the film's own Nasdaq series:
  // draw-on reveal, endpoint dot, value badge, hairline baseline. A chart
  // that says what it shows survives the 320px gate; a squiggle never did.
  {
    const cp = clamp01((t - 200) / 1100); // FIX F-17: the teaser interior lands by ~300ms (was 500) so the end screen's first second is composed, not a blank teal slab
    if (cp > 0) {
      const series: [number, number][] = [
        [0, 100], [3, 102], [5, 103], [7, 101], [9, 97.5], [11, 100.5],
        [13, 104], [16, 107], [19, 110.5], [22, 114], [25, 117],
        [28, 119.5], [31, 121.5], [34, 123], [37, 124.5], [40, 122],
      ];
      const px0 = nx + 306, px1 = nx + 612;
      const py0 = ny + 96, py1 = ny + 226;
      const vmin = 95, vmax = 127;
      const mx = 40;
      const fx = (u: number): number => px0 + (u / mx) * (px1 - px0);
      const fy = (v: number): number => py1 - ((v - vmin) / (vmax - vmin)) * (py1 - py0);
      // hairline baseline — the chart plane
      ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.35);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px0, py1 + 12);
      ctx.lineTo(px1, py1 + 12);
      ctx.stroke();
      let reveal = cp;
      if (reveal > 0.85) {
        const u2 = (reveal - 0.85) / 0.15;
        reveal = 0.85 + 0.15 * (1 - Math.pow(1 - u2, 2)); // the pen-lift settle
      }
      const drawnU = reveal * mx;
      ctx.strokeStyle = PALETTE.upVivid;
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let ep: [number, number] | null = null;
      for (const [u, v] of series) {
        if (u > drawnU) break;
        const p: [number, number] = [fx(u), fy(v)];
        if (!ep) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
        ep = p;
      }
      ctx.stroke();
      if (ep && reveal >= 0.999) {
        const pop = 0.6 + 0.4 * clamp01((t - 200 - 1100) / 140); // FIX F-17: endpoint dot rides the earlier chart clock
        ctx.fillStyle = PALETTE.upVivid;
        ctx.beginPath();
        ctx.arc(ep[0], ep[1], 6.5 * pop, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ep[0], ep[1], 2.8 * pop, 0, Math.PI * 2);
        ctx.fill();
      }
      // the value badge — the chart's one number. S22 FIX (Visual QA
      // report — LEFTOVER DATA): the badge printed the OLD film's "+22% ·
      // 12 mo" Nasdaq stat on the most-screenshotted frame of this film;
      // it now carries the film's own stat (prop, with a film-true default).
      const bp3 = clamp01((t - 500) / 400); // FIX F-17: the value badge rides the earlier interior clock
      if (bp3 > 0) {
        ctx.globalAlpha *= bp3;
        setFont(ctx, 26, 700); // U6: badge floor 24 -> READING_FLOOR (26)
        const bt2 = String((g.s as any).teaserBadge ?? '6 exits · every claim sourced');
        const bw2 = ctx.measureText(bt2).width;
        ctx.fillStyle = PALETTE.up;
        roundRect(ctx, px1 - bw2 - 26, py0 - 34, bw2 + 26, 34, 17);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'left';
        ctx.fillText(bt2, px1 - bw2 - 13, py0 - 11);
        ctx.globalAlpha /= Math.max(bp3, 1e-6);
      }
    }
  }
  setFont(ctx, 34, 700); // v9 (D-07): floor
  ctx.fillStyle = PALETTE.goldDeep;
  ctx.textAlign = 'left';
  // S22: "NEXT" — a 40-minute evergreen deep-dive does not run a weekly
  // cadence kicker; the plate sells the next video, not a schedule.
  ctx.fillText('NEXT', nx + 24, ny + 330);
  setFont(ctx, 34, 600);
  ctx.fillStyle = PALETTE.ink;
  // S-12/C-21 (Frame Quality Review): the teaser title wrapped unbounded —
  // a 3rd line spilled below its card. It fit-shrinks (29 → 26 floor) until
  // the COMPLETE title wraps into two lines inside the card. U6: the floor
  // rises 23 -> 26 (READING_FLOOR) — the conversion frame ships no
  // squint-scale type.
  setFont(ctx, 29, 600);
  let tsz2 = 29;
  while (wrapText(ctx, nextVideoTitle, 600, tsz2, 600).length > 2 && tsz2 > 26) {
    tsz2 -= 2;
    setFont(ctx, tsz2, 600);
  }
  wrapText(ctx, nextVideoTitle, 600, tsz2, 600).slice(0, 2).forEach((ln, i) => {
    ctx.fillText(ln, nx + 24, ny + 366 + i * 38);
  });
  ctx.restore();

  // AUDIT-ROUND-2 (fix 24, panel round 2 — "OR NOTHING"): the big soft
  // background K3D at whisper alpha was judged AGAIN as a ghost stamp
  // ("reads as texture rather than a deliberate mark") and it stacked a
  // THIRD K on a frame that already carries the teaser-card K and the
  // channel lockup — the audit's C3: "character, card, giant watermark K,
  // subscribe, captions all fighting". The four-ghost motif field is already
  // gone (kMotifs = 0 here); the right zone now breathes — the farewell
  // frame belongs to the card, the host and the subscribe, and the brand
  // rides the card's own K. Nothing else.

  // host waving, presenting the card from its right (inside safe zone) ──
  // v3 (P0-3): v2 renderer. v4 (vision panel, flagged twice): the host stood
  // at W*0.30 — directly UNDER the teaser card, and his head + waving arm
  // crossed the NEXT WEEK title text near “Concentration”. He now stands
  // clear to the card's right (body x≈795–895 vs text right edge ≈739),
  // still inside the left-55% YouTube-safe zone, waving toward the card.
  // v8: he PRESENTS — points at the WATCH NEXT arrow below (the scene's
  // click mechanism) instead of waving at nothing.
  // dossier follow-up (vision-verified): the host pointed screen-RIGHT —
  // into YouTube's reserved (rendered-empty) end-screen zone — while the
  // WATCH NEXT chip sits BELOW-LEFT of him under the card. The pose flips
  // to pointL so the gesture sells the actual click target.
  // F3 RE-SPEC (Frame Quality Review §F3 — THE LAST FRAME IS SCREENSHOTTED):
  // the pointL pose's free arm reached ACROSS the next-video card's face —
  // the arm/border intersect the audit flagged. The pose swaps to present
  // (both arms clear of the card); the fist grip keeps the designed contact
  // on the card's right edge, the present's open hand sells the WATCH NEXT
  // chip below without crossing anything.
  const pose = {
    ...POSES.present,
    lAU: POSES.present.lAU + Math.sin(t / 900) * 4,
  };
  // v9 (report D-02): H*0.70 → H*0.675 — the guard caught this centered
  // figure's shadow grazing the 2-row pill envelope by 16px at the widest
  // captions; a touch more headroom settles it.
  // P1-1 (report): +30% (1.0 → 1.3); ground → H*0.645 (envelope bottom
  // 697+47 = 744 — the widest-caption worst case clears by 32px).
  // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY (report
  // §6 Phase 1): the farewell host's hand ON the WATCH NEXT card. The
  // card rides the MID plane (camState 0.45×); the host joins the SAME
  // plane (parallax 0.45) so palm and card travel together under the
  // camera — the near hand palms the card's right edge at (820, 505)
  // every frame, contact shadow where hand meets card (reach check:
  // shoulder (849, 460) → edge 52px, lands).
  // B5 MARKET-STANDARD FIX (review report B5 [P2] — THE HOST AS A STAMP):
  // the conversion frame's character was a ~90px bystander beside the CTA.
  // Premium channels stage the host INTO the end screen: scale 1.3 → 1.62
  // (+25% linear — a co-star of the frame, still subordinate to the card),
  // the palm-point becomes a FIST GRIP on the card's edge (holding the
  // next-week card, the report's own prescription), the eye line commits
  // to the CTA (look -0.5 → -0.75), and the pointL pose keeps selling the
  // WATCH NEXT chip below. Envelope: head top ≈ 340 (subscribe box ends
  // 174), feet band ≈ 712 (chip band ends 775, one-row pill ≈ 990) — all
  // clear; the guard sweep re-arbitrates the final envelope.
  // U27 (review report U27 — STAGE THE HOST INTO THE CTA): the figure is
  // already a co-star (1.62 rig — 34% of frame height, verified by the B5
  // envelope) with the fist grip ON the next-week card. The last piece is
  // the eye line: the host now faces the CAMERA (look -0.3, near-front —
  // the conversion-frame gaze) while the hand keeps the card and the
  // pointL pose still sells the WATCH NEXT chip below.
  // F-44 (audit): the host's face landed on the teaser badge at x 0.44W —
  // shifted to 0.50W, clear of the badge (ends x 727) and inside the
  // left-55% safe zone; the fist contact at (820, 505) stays inside reach.
  // VFX-R2 F-09 (REPORT PART 4 UPGRADE 6 — THE EMPTY THIRD): the host
  // moves from 0.50W (parked between card and void, right 40% bare) to
  // 0.72W, presenting a MIRRORED WATCH NEXT chip drawn into the right
  // third. The chip sits at y 648-722 — ABOVE YouTube's bottom-right
  // element slot (~y 900+) so the platform's own overlays never stack on
  // it — and the fist grip lands on the chip's left edge (1466, 685):
  // the contact verb survives the move. Design choice vs the report's
  // literal sketch: the report's W-530 chip position collided with the
  // host's standing envelope, so the pair is staged as one composition
  // (chip under hand, host left of chip) instead of two independent drops.
  // Benchmark: sup.co premium set — every band of the conversion frame
  // carries a job; the repo's own F-44 envelope doctrine re-verified below.
  {
    const ap2 = clamp01((t - 1600) / 600);
    if (ap2 > 0) {
      ctx.save();
      ctx.globalAlpha = ap2;
      const mx = 1462, my = 648, mw = 432, mh = 74;
      // F10.3 (review — DEAD END SCREEN): the chip's pulse was one-shot at
      // the 9s seam; between pops the chip sat still. A continuous 2.6s
      // breath (±2.2%) rides under the 9s pop — the end screen's CTA is
      // alive for the whole hold (the chip's bounce chevron already runs).
      const breath2 = 1 + 0.022 * Math.sin(t / 2600);
      const pulse2 = breath2 * (1 + 0.05 * (1 - easeOutCubic(clamp01((t - 9000) / 700))));
      const mxs = mx - (mw * pulse2 - mw) / 2, mys = my - (mh * pulse2 - mh) / 2;
      ctx.fillStyle = rgba(PALETTE.shadow, 0.16);
      roundRect(ctx, mxs - 6, mys + 12, mw * pulse2, mh * pulse2, 37);
      ctx.fill();
      ctx.fillStyle = PALETTE.up;
      roundRect(ctx, mxs, mys, mw * pulse2, mh * pulse2, 37);
      ctx.fill();
      setFont(ctx, 36, 700, FONT_UI);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('WATCH NEXT', mxs + 30, mys + 46);
      // the gold chevron, bouncing on the same 480ms clock as its twin
      const bounce = Math.sin(t / 480) * 5;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const cvx = mxs + mw * pulse2 - 62, cvy = mys + 37;
      ctx.beginPath();
      ctx.moveTo(cvx - 12, cvy - 18 + bounce * 0.4);
      ctx.lineTo(cvx + 8, cvy + bounce * 0.4);
      ctx.lineTo(cvx - 12, cvy + 18 + bounce * 0.4);
      ctx.stroke();
      ctx.restore();
    }
  }
  drawStickmanV2(ctx, W * 0.72, H * 0.645, 1.62, t, { pose, alpha: clamp01((t - 800) / 600), look: -0.3, parallax: true, parallaxAmt: 0.45, contact: { x: 1466, y: 685, hand: 'fist' } }, 37);

  // ── v8 WATCH NEXT (under-card twin) RETIRED — VFX-R2 F-09 panel pass ────
  // The v8 under-card chip's job moved to the mirrored right-third chip
  // above (the one the host grips): the market panel flagged the two
  // identical green CTAs on one frame as "a duplicated element". ONE click
  // target per conversion frame — the under-card slot stays quiet (the
  // card's own NEXT title sells the video), the right-third chip owns the
  // click. Design choice: single-CTA rule; the 9s attention pulse now lives
  // on the right chip (pulse2), so no mid-hold event is lost.

  // v10 (panel GROWTH-1): the SUBSCRIBE STRIP — the below-pill gap (pill
  // bottom ≈ 956, progress bar 1072) was dead void on the v9 end screen.
  // A quiet channel-mark + subscribe line occupies it without fighting the
  // pill or YouTube's right-zone elements.
  {
    const sp = clamp01((t - 1400) / 700);
    if (sp > 0) {
      ctx.save();
      ctx.globalAlpha = sp * 0.95;
      // PHASE 4 (audit Table 3, 19-endScreen): "the SUBSCRIBE affordance is
      // plain text with no target box — a lost click at the exact moment
      // clicks matter most." The strip becomes a real CLICK TARGET: the
      // platform's end-screen subscribe element is a BOX, so the film draws
      // one — a gold plate with an ink border (the clickable read), the
      // channel's K avatar, the SUBSCRIBE label and the bell affordance,
      // all in the film's own flat language (the WATCH NEXT chip's
      // sibling, one-light shadow lower-left like every shadow here).
      // the box sits in the certified-free band (below the WATCH NEXT chip
      // at y<=803, above the caption pill at y>=965) — the caption never
      // plates the click target.
      // 100-JUDGE REPORT (fix D30 — THE PLATED CLICK TARGET): the 108-tall
      // box at y 850-958 sat INSIDE the caption pill's band (top ≈864) —
      // the karaoke pill plated the box's right end every wide-caption
      // frame. The v10 "below-pill gap" fix (974-1054) FAILED THE SAME WAY:
      // CAPTION_ZONE_TOP is 800 and the 1-row karaoke pill tops at ≈990 —
      // the audit's frame 35 caught the pill plating the button's whole
      // upper half. There is NO caption-free band under y 800 on this beat
      // (the VO runs to the end), so the click target LEAVES the caption
      // zone entirely: it takes the free top band of the left-55% safe
      // zone, right of the channel lockup (lockup spans x≈373-703 at y
      // 137-225 — the box at x 730 clears it horizontally) and above the
      // teaser card (y 270). The standard channel-page pattern — subscribe
      // element beside the channel identity — and structurally unplatable.
      const bx = 748, by = 100, bw = 392, bh = 74;
      registerRect('endScreen:subscribe', bx - 6, by, bw + 6, bh + 14);
      // PANEL-12 / P3-3: one-light rule — the box's shadow falls
      // lower-left like the CTA chip's.
      ctx.fillStyle = rgba(PALETTE.shadow, 0.16);
      roundRect(ctx, bx - 6, by + 12, bw, bh, 18);
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, bx, by, bw, bh, 18);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.ink, 0.78);
      ctx.lineWidth = 3.5;
      roundRect(ctx, bx, by, bw, bh, 18);
      ctx.stroke();
      // the avatar — an ivory circle with the channel's gold K mark
      const avY = by + 40;
      ctx.fillStyle = '#FFFCF4';
      ctx.beginPath();
      ctx.arc(bx + 48, avY, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.ink, 0.5);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bx + 48, avY, 26, 0, Math.PI * 2);
      ctx.stroke();
      // U8 iterate (panel review): the avatar was a hand-drawn K — the ONE
      // MARK rule now applies here too: the INGOT in the ivory circle.
      drawIngot(ctx, bx + 48, avY, 17, PALETTE.gold);
      // the label + the bell affordance
      setFont(ctx, 34, 700, FONT_UI);
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'left';
      ctx.fillText('SUBSCRIBE', bx + 92, avY + 12);
      const bellX = bx + 92 + ctx.measureText('SUBSCRIBE').width + 30;
      const bellY = avY - 7;
      ctx.strokeStyle = rgba(PALETTE.ink, 0.72);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bellX - 12, bellY + 10);
      ctx.quadraticCurveTo(bellX - 12, bellY - 14, bellX, bellY - 14);
      ctx.quadraticCurveTo(bellX + 12, bellY - 14, bellX + 12, bellY + 10);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bellX - 15, bellY + 10);
      ctx.lineTo(bellX + 15, bellY + 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bellX, bellY + 16, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      // the sourcing promise — the box's second line (it rides INSIDE the
      // target now: the caption band below runs the whole end beat, and a
      // promise under the pill was a promise nobody reads).
      // S-12/C-21 (Frame Quality Review): the promise drew 30px BELOW its
      // gold box — an orphan line under the click target. It now rides as
      // the box's kicker ABOVE it (still in the caption-free top band).
      setFont(ctx, 26, 600); // U6: raised to the READING_FLOOR (26)
      ctx.fillStyle = rgba(PALETTE.ink, 0.62);
      ctx.fillText('every source, linked below', bx + 4, by - 16);
      ctx.restore();
    }
  }

  // ── channel name + tagline, top band above the card ──
  // F-46 (audit): the name is drawn at a fixed 48px with no fit check — a
  // long channel name ran into the subscribe box at x 748. It now shrinks
  // (floor 34) to the measured space left of the box, tagline following.
  const tp = clamp01((t - 500) / 700);
  if (tp > 0) {
    ctx.save();
    ctx.globalAlpha = tp;
    ctx.textAlign = 'center';
    const nameMax = 748 - 40 - (W * 0.28 - 300);
    let nameSize = 48;
    setFont(ctx, nameSize, 700);
    const nm = channelName.toUpperCase();
    while (ctx.measureText(nm).width > Math.max(280, nameMax) && nameSize > 34) {
      nameSize -= 2;
      setFont(ctx, nameSize, 700);
    }
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(nm, W * 0.28, H * 0.155);
    setFont(ctx, 34, 600);
    ctx.fillStyle = PALETTE.inkSoft;
    // S22: the tagline comes from the beat/config, not the previous film's
    // hardcoded weekly-cadence line.
    ctx.fillText(String((g.s as any).tagline ?? 'data-driven breakdowns'), W * 0.28, H * 0.155 + 46);
    // U-13 (QC report — THE PROTAGONIST PACKAGE): the lockup names its
    // narrator — the character the viewer just spent the film with gets his
    // credit line, the parasocial hook the report's research section names.
    // No invented name: the film's own cast name (the managing director).
    setFont(ctx, 26, 700);
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.fillText('HOSTED BY THE MANAGING DIRECTOR', W * 0.28, H * 0.155 + 92);
    ctx.restore();
  }

  // ── RIGHT 40% — RESERVED for YouTube's own end-screen elements ──
  if (showHints) {
    // dashed hint boxes ONLY in the studio preview so you can drop YouTube's
    // subscribe/video elements onto them in YouTube Studio with confidence.
    ctx.save();
    ctx.setLineDash([10, 12]);
    ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
    ctx.lineWidth = 3;
    // YouTube video element (square-ish, right-center)
    roundRect(ctx, W * 0.645, H * 0.20, 480, 300, 18);
    ctx.stroke();
    // YouTube subscribe element (circular, right-bottom)
    ctx.beginPath();
    ctx.arc(W * 0.76, H * 0.74, 150, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

export { easeInOutSine, easeOutQuad, TONE };
