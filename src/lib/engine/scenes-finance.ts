/**
 * GILDED LEDGER scene drawers — the Concentrated-Stock film's own visual
 * language, built on the engine's primitives (charts, cards, chips, the
 * ingot brand glyph, the one-light shadow system).
 *
 * Every drawer is a pure function of (W, H, t, props) — scrub-safe like
 * the rest of the engine. Every data scene carries the lower-third
 * SOURCE chip (`s.src`) — the visual signature of a researched channel.
 * The palette does the differentiating: champagne paper, emerald/oxblood
 * data ink, gold-leaf accents, serif display numerals.
 */

import { clamp01, easeInOutCubic, easeInOutSine, easeOutBack, easeOutCubic, easeOutQuad, hashStr, landPulse, lerp, seamArrival, springTo } from './easing';
import { PALETTE, TONE, card, chip, chipWidth, rgba, roundRect, setFont, fitText, FONT_DISPLAY, FONT_UI, CAPTION_ZONE_TOP, safeY, hostXInFrame, scenePlate, paintBg, chapterFamily, TOKENS } from './theme';
import { impactRing, microShake, sparkles, drawK, drawIngot, depthShift, subjectHalo, camState } from './effects';
import { SceneCtx, reactionAt } from './scene-context';
import { lineChart, lineChartYBounds, wrapText, SeriesSpec, heroNumber } from './charts';
import { drawStickmanV2, talkAt } from './stickman-v2';
import { POSES, blendPose } from './stickman';
import { gestureIndex } from './motion-budget';
import { registerRect, registerText, registerFixed, declareHostContact } from './collision';
import { registerKeepOut } from './keepout';
import { solveFigureLanes } from './anti-bunch';
import { sourceTag, sceneTitle } from './charts';
// B2 MARKET-STANDARD FIX (review report B2 [P1]): the finance data rooms
// stage the certified side-host presenter (the same figure every other
// data scene uses) — the chart beats stop rendering as a figureless deck.
import { hostSmall } from './scenes-data';
import { resolveProp } from './scene-props';

// ── shared furniture ─────────────────────────────────────────────────────────

/** The room: bg + chapter plate. Every finance scene sits in a room. */
function room(g: SceneCtx, tone: 'up' | 'down' | 'gold' | 'neutral' | undefined = undefined): void {
  paintBg(g.ctx, g.W, g.H, g.t, g.chapterTone);
  // C6 RE-SPEC (Frame Quality Review §C6 — ROOMS ARE PLACES, NOT WASHES):
  // the plate joins the chapter-family rail system (the architecture band
  // the audit added), and the room gains the two drawn depth cues every
  // premium flat-animation stage carries: ONE wall/baseboard line at the
  // stage line, and the chapter's OWN object as background wall art.
  scenePlate(g.ctx, g.W, g.H, tone ?? g.chapterTone ?? 'up', 0.95, chapterFamily(g.chapterIdx ?? 0), { furniture: false });
  const wy = g.H * 0.655;
  const ctx = g.ctx;
  ctx.save();
  // F-04 (fix loop — THE GROUND TAKES A VALUE STEP): the ground plane below
  // the stage line drops one register — sparse data scenes gain the
  // mid-tone mass the engine's own RMS-40 value bar needs, and the set
  // reads as a floor, not a wash (the film's own wall/baseboard grammar,
  // given weight).
  ctx.fillStyle = rgba(PALETTE.shadow, 0.10);
  ctx.fillRect(0, wy, g.W, g.H - wy);
  // the baseboard: a 10px deeper band seating the wall/floor junction
  ctx.fillStyle = rgba(PALETTE.shadow, 0.08);
  ctx.fillRect(0, wy - 10, g.W, 10);
  ctx.strokeStyle = rgba(PALETTE.shadow, 0.13);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, wy - 10);
  ctx.lineTo(g.W, wy - 10);
  ctx.stroke();
  ctx.restore();
  // the chapter's owned object — wall art on the background plane
  // REVIEW-FIX Q1 (THE BARE MAT): chapterRoomProp only draws a real prop
  // for chapterIdx 0 (phone), 1 (ledger stack) and 5 (floor monitor).
  // Every other chapter rendered the empty 200×86 desk-mat plate — the
  // recurring "empty white box" on the right edge of ~10 shipped scenes.
  // Map every chapter to a designed variant until bespoke per-chapter
  // props land (Part 3 U3): no scene ships a bare mat again.
  const matIdx = g.chapterIdx ?? 0;
  // H3 (premium review): 0 phone (cold open), 1 ledger (data), 2 ingot
  // stack (10b5-1), 3 phone, 4 ledger, 5 monitor (collar), 6 collar bands
  // (collar/CRT), 7 long/short pair (130/30), 8 decision file. Every
  // chapter owns a designed object; none ships a bare mat.
  const roomPropIdx = [0, 1, 2, 3, 4, 5, 6, 7, 8].includes(matIdx)
    ? [0, 1, 2, 0, 1, 5, 6, 7, 8][matIdx]
    : 1;
  // F-03/U-05 (fix loop — declare-or-disappear): the 200x86 desk mat RETIRED.
  // It plated exitTiles' Exit 6 caption, floated unexplained on empty frames,
  // and was never registered with the collision guard. The margin's
  // information job belongs to the room rail + the src chip.
  void roomPropIdx;
}

/** C6 RE-SPEC — the chapter's OWN silhouette as background wall art
 *  (upper-left wall zone, alpha 0.08 — a depth cue the eye can sketch,
 *  never competing with content). One object per chapter: the racks, the
 *  drawdown curve, the belt, the pool, the payoff bands, the flow, the
 *  long/short pair, the framework table. */
function chapterRoomProp(ctx: CanvasRenderingContext2D, W: number, H: number, idx: number, t: number): void {
  // F-23 / U3 (premium visual review — THE GREY PLACEHOLDER): the desk
  // props shipped as flat ink-0.30 silhouettes with no paper fill and no
  // outline — at 320px they read as render artifacts parked on the floor
  // (the review's zoom evidence, drawdownChart/taxMine/decisionTable right
  // edges). They restyle INTO the film's ink system: a paper desk-mat with
  // a 2.5px ink outline + a gold accent hairline under EVERY prop, object
  // bodies outlined, so the margin reads as drawn editorial furniture —
  // the same grammar as the gilded cards — never as a grey smudge.
  const wy = H * 0.655;
  const ink = rgba(PALETTE.ink, 0.85);
  const ink2 = rgba(PALETTE.ink, 0.45);
  const outline = rgba(PALETTE.ink, 0.55);
  const px = W - 218;
  ctx.save();
  const bob = Math.sin(t / 900) * 1.5; // a living desk, not a sticker
  // the shared desk mat: paper fill + ink outline + gold accent hairline
  ctx.fillStyle = rgba(PALETTE.card, 0.92);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.5;
  roundRect(ctx, px - 14, wy - 74 + bob, 200, 86, 10);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px - 4, wy + 4 + bob);
  ctx.lineTo(px + 176, wy + 4 + bob);
  ctx.stroke();
  if (idx === 0) {
    // the phone: body + screen + a rising quote polyline
    ctx.fillStyle = ink;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    roundRect(ctx, px, wy - 26 + bob, 64, 104, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.card, 0.95);
    roundRect(ctx, px + 7, wy - 19 + bob, 50, 82, 6);
    ctx.fill();
    // H2 (premium review — PROPS MUST BE READABLE OR ABSENT): the quote
    // polyline ran at ~40x28px with a 3.5px stroke — illegible mush at
    // 1080p and invisible on a phone. The polyline now fills the screen at
    // 2x scale with a 4px stroke; a prop that exists to say "this works on
    // your phone" has to actually read (report Part 3 U8).
    ctx.strokeStyle = rgba(PALETTE.up, 0.9);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px + 13, wy + 50 + bob);
    ctx.lineTo(px + 26, wy + 34 + bob);
    ctx.lineTo(px + 36, wy + 44 + bob);
    ctx.lineTo(px + 56, wy + 6 + bob);
    ctx.stroke();
  } else if (idx === 1) {
    // the ledger stack: two closed books + a coin stack
    ctx.fillStyle = ink;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    roundRect(ctx, px, wy - 16 + bob, 120, 22, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink2;
    roundRect(ctx, px + 8, wy - 36 + bob, 104, 20, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldDisplay;
    for (let c = 0; c < 4; c++) roundRect(ctx, px + 140, wy - 14 - c * 9 + bob, 34, 8, 3), ctx.fill();
  } else if (idx === 5) {
    // the floor monitor: stand + screen + the collar payoff bands
    ctx.fillStyle = ink;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    roundRect(ctx, px + 20, wy - 64 + bob, 92, 62, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(px + 60, wy - 2 + bob, 10, 18);
    ctx.fillStyle = rgba(PALETTE.card, 0.95);
    roundRect(ctx, px + 26, wy - 58 + bob, 80, 50, 4);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.up, 0.8);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 32, wy - 20 + bob); ctx.lineTo(px + 60, wy - 46 + bob); ctx.lineTo(px + 100, wy - 20 + bob);
    ctx.stroke();
  } else if (idx === 8) {
    // the decision file: a card index + one upright decision card
    ctx.fillStyle = ink;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    roundRect(ctx, px, wy - 20 + bob, 96, 26, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink2;
    roundRect(ctx, px + 10, wy - 40 + bob, 76, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldDisplay;
    ctx.strokeStyle = outline;
    roundRect(ctx, px + 116, wy - 58 + bob, 40, 58, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.card, 0.95);
    roundRect(ctx, px + 122, wy - 52 + bob, 28, 46, 3);
    ctx.fill();
  } else if (idx === 2) {
    // H3 (premium review — PER-CHAPTER SET IDENTITY): chapter 2 (10b5-1)
    // owns a struck-gold INGOT stack on its desk mat — the chapter's own
    // metal (the INGOT brand mark), never a borrowed prop.
    ctx.fillStyle = PALETTE.goldDisplay;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    for (let c = 0; c < 3; c++) {
      roundRect(ctx, px + 6 + c * 14, wy - 16 - c * 12 + bob, 56 - c * 10, 12, 3);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = ink2;
    roundRect(ctx, px + 6, wy - 6 + bob, 64, 8, 3);
    ctx.fill();
  } else if (idx === 6) {
    // H3: chapter 6 (collars / CRT) owns mini COLLAR PAYOFF BANDS — the
    // ceiling/floor pair the chapter teaches, drawn on the desk monitor.
    ctx.fillStyle = ink;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    roundRect(ctx, px + 20, wy - 64 + bob, 92, 62, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(px + 60, wy - 2 + bob, 10, 18);
    ctx.fillStyle = rgba(PALETTE.card, 0.95);
    roundRect(ctx, px + 26, wy - 58 + bob, 80, 50, 4);
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.gold, 0.35);
    ctx.fillRect(px + 30, wy - 56 + bob, 72, 16);
    ctx.fillStyle = rgba(PALETTE.up, 0.35);
    ctx.fillRect(px + 30, wy - 20 + bob, 72, 14);
    ctx.strokeStyle = rgba(PALETTE.up, 0.9);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 32, wy - 18 + bob); ctx.lineTo(px + 62, wy - 34 + bob); ctx.lineTo(px + 100, wy - 24 + bob);
    ctx.stroke();
  } else if (idx === 7) {
    // H3: chapter 7 (130/30 long-short) owns the LONG/SHORT pair — a teal
    // long bar and a dusty-red short bar, the chapter's core image.
    ctx.fillStyle = rgba(PALETTE.up, 0.85);
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    roundRect(ctx, px + 6, wy - 44 + bob, 26, 44, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.down, 0.7);
    roundRect(ctx, px + 42, wy - 26 + bob, 26, 26, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink2;
    roundRect(ctx, px + 6, wy - 6 + bob, 62, 6, 3);
    ctx.fill();
  }
  ctx.restore();
}
// ── E1/E2/E4 — THE ANNOTATION COLUMN (review report E1 [P0], E2 [P1], E4 [P2]) ──
// The market bar (review E1): "every third of the frame either carries
// information or is intentionally cropped by a content mass." The data
// scenes owned a left chart and surrendered the right third + the bottom
// band as cream field. The ledger card funds them: a structured stack of
// annotation rows (label + value on hairlines) riding the beat's own
// reveal clocks — the delta-badge / value-label / benchmark-ghost
// vocabulary the premium finance standard annotates with, and the
// full-width structured mass the exitTiles grid already carried (E4's
// bar). Every card registers with the collision guard (E3's law).
function ledgerCard(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  head: string,
  rows: Array<{ label: string; value: string; tone?: 'up' | 'down' | 'gold' | 'muted' }>,
  t: number, delay = 500, foot?: string,
  // U9 (visual audit — THE SEAM ARRIVAL): group-local ms of the hold's
  // midpoint event (seamArrival at the call site). At the seam the card
  // RE-ROWS — an 8px settle on a spring + a gold rule flash + one ring —
  // so the second half of a long hold carries a real content event
  // (benchmark: retti.ai — "plateaus mean engagement, cliffs mean people
  // left"; the engine's own 50%-seam doctrine).
  seamAt?: number
): void {
  // U6 (Frame Quality Review Part 3 — CONTENT LANDS WITH ITS CONTAINER):
  // the plate's own fade ran 600ms — for its first half the card read as an
  // empty white plate floating in the hook (motion-sheet evidence). The
  // fade tightens to 300ms: title and plate land together (alpha cp), rows
  // already stagger in from delay+60 — no legible moment of a blank card.
  const cp = clamp01((t - delay) / 300);
  if (cp <= 0) return;
  ctx.save();
  ctx.globalAlpha = cp;
  ctx.translate(0, (1 - easeOutCubic(cp)) * 18);
  card(ctx, x, y, w, h, { r: 20 });
  registerRect('ledger:' + head.slice(0, 14), x, y, w, h);
  // U-AUDIT U8 (THE EVIDENCE-TEXT FLOOR): the ledger is the film's
  // "show your work" card — its head and row labels rendered at 25/24px,
  // under the film's own 34px label floor and the first thing the 320px
  // feed dissolved. Head and labels lift to the 30px register; the values
  // keep their 38px display serif. The S10 ellipsis shrink still governs
  // any overflow.
  setFont(ctx, 30, 700);
  // F-4: reading-size gold — the ledger header uses goldText (4.9:1 on paper)
  ctx.fillStyle = PALETTE.goldText;
  ctx.textAlign = 'left';
  // S5 (visual audit — NO-TRUNCATION RULE): the head line is measured and
  // steps down to the 26px floor inside its own column — all-caps 30px
  // heads ('THE TRADE — AT A GLANCE' ≈ 460px in a 470px card) clipped at
  // the card's right edge in the audit render.
  // S5-iterate (visual audit Part 3, reviewer round): a head that cannot
  // fit ONE line at the 30px floor wraps to two 26px lines and pushes the
  // rows down — it no longer overprints row 1 ('CATASTROPHE' over 'the
  // peak' on the shape ledger, verified in the reviewer's evidence).
  let headSize = 30;
  setFont(ctx, headSize, 700);
  let headLines: string[] = [head];
  if (ctx.measureText(head).width > w - 60) {
    headSize = 26;
    setFont(ctx, headSize, 700);
    headLines = [];
    let cur = '';
    for (const wd of head.split(' ')) {
      const test = cur ? cur + ' ' + wd : wd;
      if (ctx.measureText(test).width > w - 60 && cur) { headLines.push(cur); cur = wd; }
      else cur = test;
    }
    if (cur) headLines.push(cur);
  }
  headLines.forEach((ln, li) => {
    setFont(ctx, headSize, 700);
    // F-4: reading-size gold — ledger headers use goldText (4.9:1 on paper)
    ctx.fillStyle = PALETTE.goldText;
    ctx.fillText(ln, x + 30, y + 46 + li * 26);
  });
  const headExtra = (headLines.length - 1) * 26;
  ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 30, y + 60 + headExtra);
  ctx.lineTo(x + w - 30, y + 60 + headExtra);
  ctx.stroke();
  const bodyTop = y + 78 + headExtra;
  const footH = foot ? 64 : 0; // C3: room for the wrapped second foot line
  const rowH = Math.min(58, (h - 78 - footH - 18 - headExtra) / Math.max(1, rows.length));
  // UPGRADE U-03 (first-second package): the rows now land DURING the
  // plate's own fade (first row at delay+60, 110ms stagger) — the card
  // never appears as an empty white plate (the verified 0.8s defect).
  // F-1 / U3 (premium visual review — THE STATIC STAT HOLD): on long
  // stat-room holds the right column was a frozen plate for 4-6s (the
  // 3.8s event pulse lifted nothing). The ledger now rotates a READING
  // HIGHLIGHT down its rows every 3.8s — a gold hairline marker + the
  // highlighted row's label lifting one step — a drawn state change on
  // the event clock, deterministic and scrub-safe. Benchmark: visual
  // change every 2-5s (asendify/overseeros pacing rule, AIR 2025).
  const hlIdx = rows.length > 1 ? Math.floor(t / 3800) % rows.length : -1;
  rows.forEach((r, i) => {
    const rp = clamp01((t - delay - 60 - i * 110) / 320);
    if (rp <= 0) return;
    ctx.save();
    ctx.globalAlpha = rp;
    const ry = bodyTop + i * rowH;
    if (i === hlIdx) {
      ctx.fillStyle = rgba(PALETTE.gold, 0.14);
      roundRect(ctx, x + 14, ry - 4, w - 28, rowH - 6, 8);
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, x + 14, ry - 4, 4, rowH - 6, 2);
      ctx.fill();
    }
    // PHASE 5 (§3.6 Table 7 — LEDGER VALUES OWN THE CARD): the value
    // column renders at 34px display serif — the card's largest element —
    // and the labels step down to 24. Values readable in the 320 twin.
    // S10 FIX (Visual QA report — THE PRINTING-THROUGH COLUMNS): the label
    // drew at full width into the right-aligned value's column — the
    // lockup's catch card rendered "stock comes ba1–2%" (the value printed
    // THROUGH the label). The label now MEASURES against the value's left
    // edge and shrinks to an ellipsis inside its own column — both texts
    // always fully readable, on every card width.
    // D13 (Frame Quality Review — THE EVIDENTIARY NUMERALS): the gold
    // values lift 34 → 38px with one step of leading — the card is the
    // "show your work" element; the dollars must read as evidence at the
    // feed twin, not as decoration.
    setFont(ctx, 38, 700, FONT_DISPLAY);
    const valueW = ctx.measureText(r.value).width;
    // S5 (visual audit — NO-TRUNCATION RULE applies to values too): a long
    // value ('carried over') steps down to the 30px floor before it can
    // crowd the label column — never clipped, never ellipsized.
    let valueSize = 38;
    const valueMax = w * 0.58;
    if (valueW > valueMax) { valueSize = 30; setFont(ctx, 30, 700, FONT_DISPLAY); }
    const valueLeft = x + w - 30 - ctx.measureText(r.value).width;
    const maxLabelW = valueLeft - (x + 30) - 24;
    let label = r.label;
    let labelSize = 30;
    setFont(ctx, labelSize, 600); // U8: was 24 — the label floor
    // S5 (visual audit — NO-TRUNCATION RULE): shrink to the 26px floor
    // FIRST; the ellipsis is the last resort, never the default path.
    if (ctx.measureText(label).width > maxLabelW && maxLabelW > 60) {
      if (ctx.measureText(label).width > maxLabelW) {
        setFont(ctx, 26, 600);
        labelSize = 26;
      }
      if (ctx.measureText(label).width > maxLabelW && maxLabelW > 60) {
        while (ctx.measureText(label + '…').width > maxLabelW && label.length > 4) {
          label = label.slice(0, -1);
        }
        label += '…';
      }
    }
    setFont(ctx, labelSize, 600);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 30, ry + 20);
    // F-20/U6 (audit): the label's 24px UI font was still active when the
    // value drew — every ledger value in the film rendered at 24px instead
    // of the certified 34px display serif (the card's largest element per
    // the Phase-5 spec). Restore the display register first.
    setFont(ctx, valueSize, 700, FONT_DISPLAY); // D13: display register (S5: steps to 30px on long values)
    // F-4: reading-size gold labels use goldText (4.9:1 on paper)
    ctx.fillStyle = r.tone === 'down' ? PALETTE.down : r.tone === 'up' ? PALETTE.up : r.tone === 'gold' ? PALETTE.goldText : PALETTE.ink;
    ctx.textAlign = 'right';
    ctx.fillText(r.value, x + w - 30, ry + 20);
    ctx.textAlign = 'left';
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.16);
    ctx.lineWidth = 1.5;
    if (i < rows.length - 1) {
      ctx.beginPath();
      ctx.moveTo(x + 30, ry + rowH - 8);
      ctx.lineTo(x + w - 30, ry + rowH - 8);
      ctx.stroke();
    }
    ctx.restore();
  });
  if (foot) {
    const fp = clamp01((t - delay - 60 - rows.length * 110) / 320);
    if (fp > 0) {
      ctx.save();
      ctx.globalAlpha = fp;
      // C3 MARKET-STANDARD FIX (review report C3 [P0] — the ledger note
      // clipped mid-word at the card edge and again at the frame edge):
      // the foot rides fitText with the wrap path and a width guard —
      // "the fund route defers every line of it" can no longer print past
      // the plate. A two-line foot lifts its first line so both sit
      // INSIDE the card (the reserved footH makes the rows make room).
      // C8 RE-SPEC (Frame Quality Review §C8 — NOTHING BELOW FLOOR, EVER):
      // the foot wraps at the 24px floor through the measured wrap path
      // and draws INSIDE the reserved foot band — the shrink-below-floor
      // regime (the live TYPE_FLOOR warning) is dead on this path.
      setFont(ctx, 26, 600); // U6: raised to the READING_FLOOR (26)
      const footLines = wrapText(ctx, foot, w - 60, 24, 600).slice(0, 2);
      ctx.fillStyle = PALETTE.goldDeep;
      footLines.forEach((ln, i) => ctx.fillText(ln, x + 30, y + h - (footLines.length === 2 ? 58 : 24) + i * 32));
      ctx.restore();
    }
  }
  // U9 — the seam re-row: rows settle 8px on a spring, the gold head rule
  // flashes, one impact ring opens at the card. A visible mid-hold event.
  if (seamAt !== undefined && t > seamAt) {
    const sp = springTo(0, 1, t - seamAt, 220, 14);
    if (sp > 0 && sp < 1) {
      ctx.save();
      ctx.globalAlpha = (1 - sp) * 0.8;
      ctx.translate(0, -(1 - sp) * 8);
      ctx.strokeStyle = rgba(PALETTE.gold, 0.9);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 30, y + 60);
      ctx.lineTo(x + w - 30, y + 60);
      ctx.stroke();
      ctx.restore();
    }
    if (t - seamAt < 380) impactRing(ctx, x + w / 2, y + 60, t, seamAt, 110);
  }
  ctx.restore();
}

/** The lower-third SOURCE chip — the researched-channel signature. */
function srcChip(g: SceneCtx, alpha = 1): void {
  const src = g.s.src as string | undefined;
  if (!src) return;
  // U6 (visual audit B5 — THE BURIED SOURCE): H*0.925 sat inside the 2-row
  // caption pill's band, so the film's researched-channel signature printed
  // half-buried on most data frames. The free band below the pill, above
  // the progress bar (H-58) is where it always belonged.
  sourceTag(g.ctx, g.W, src, g.H - 58, alpha, 500); // P0-3: clears the watermark block (x0 = W-44-346) with margin
}

/** Title + gold hairline in the scene's top band. */
function title(g: SceneCtx, text: string, y = 220): void {
  sceneTitle(g.ctx, text, 180, y, clamp01(g.t / 600));
}

/** A serif display numeral — the gilded register. */
function goldNumeral(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, alpha = 1, align: CanvasTextAlign = 'left'): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  setFont(ctx, size, 700, FONT_DISPLAY);
  ctx.fillStyle = PALETTE.goldDisplay;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Progressive reveal: truncate a point list at `frac` (interpolated tip). */
function partialPoints(pts: [number, number][], frac: number): [number, number][] {
  if (frac >= 1) return pts;
  if (frac <= 0) return [];
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    if (x1 <= frac) out.push([x0, y0]);
    else {
      const f = (frac - x0) / (x1 - x0);
      out.push([x0, y0], [frac, y0 + (y1 - y0) * f]);
      return out;
    }
  }
  return pts;
}

/** The one-light gilded card — warm vellum with a gold hairline top edge. */
function gildedCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, glow?: string): void {
  card(ctx, x, y, w, h, { r: 28, glow });
  ctx.save();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + 24, y + 2);
  ctx.lineTo(x + w - 24, y + 2);
  ctx.stroke();
  ctx.restore();
}

// ── crossChart — the Ballmer/Gates crossing, XCLR cycles ─────────────────────
// Two wealth lines that cross; the crossing IS the story. Modes carry the
// progressive build the cold open reads over.

const CROSS_A: [number, number][] = [[0, 68], [0.25, 74], [0.5, 82], [0.75, 96], [1, 124]]; // Gates (sold, diversified)
const CROSS_B: [number, number][] = [[0, 18], [0.25, 34], [0.5, 58], [0.75, 92], [1, 139]]; // Ballmer (held)
const XCLR_SPY: [number, number][] = [[0, 100], [0.18, 82], [0.45, 104], [0.72, 122], [1, 152]];
const XCLR_FUND: [number, number][] = [[0, 100], [0.18, 87], [0.45, 103], [0.72, 116], [1, 134]];

export function crossChartScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g);
  title(g, (s.title as string) || 'Two decisions, one company');
  srcChip(g);

  const mode = (s.mode as string) || 'build-a';

  // U2 + S1 (Visual Review Part 3 — THE FIRST-FRAME HOOK LAW): restore the
  // script's own cold-open direction ("Black. White text types on: JULY 1,
  // 2024 — BLOOMBERG BILLIONAIRES INDEX") inside the house style — a dark
  // emerald band with type-on ivory text over the pre-built crossing. The
  // film's frame 0 carries the date-stamp the script asked for without
  // leaving the Gilded Ledger canvas (benchmark: the first-3-second
  // pattern-interrupt rule — a high-contrast mass owns frame 1).
  if (mode === 'hook') {
    const kp = clamp01(t / 1100);
    // THE HOOK OWNS FRAME 0: the script's own cold-open direction — a dark
    // emerald band with type-on ivory text OVER the pre-built crossing.
    // (The early `return` that used to live here emptied the film's first
    // beat: nothing below this block ever drew. Caught by tools/hook-gate.mjs.)
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(kp * 6, 0.9));
    ctx.fillStyle = PALETTE.panelDark;
    roundRect(ctx, W / 2 - 430, 54, 860, 62, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    setFont(ctx, 30, 700, FONT_UI);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const full = 'JULY 1, 2024 — BLOOMBERG BILLIONAIRES INDEX';
    const chars = Math.max(4, Math.round(full.length * clamp01(t / 900)));
    ctx.fillText(full.slice(0, chars), W / 2 - 430 + 26, 54 + 31 + 1);
    ctx.restore();
  }
  const isXclr = mode.startsWith('xclr');
  const series: SeriesSpec[] = [];
  const aPts = isXclr ? XCLR_SPY : CROSS_A;
  const bPts = isXclr ? XCLR_FUND : CROSS_B;
  const aName = isXclr ? 'S&P 500' : 'Gates — sold for 30 years';
  const bName = isXclr ? 'XCLR (collar 95-110)' : 'Ballmer — held';
  // C7 RE-SPEC (Frame Quality Review §C7 — THE TWO LINES ARE THE COLD
  // OPEN): the comparison series rides the vivid data-ink ramp (gold vs
  // teal — the palette's own two accents), never inkSoft; both lines
  // carry 9px so the 320 twin reads two real lines, not hairlines.
  const aTone = 'gold';
  const bTone = 'up';

  // progressive build — the line grows as the VO reads
  // P0-1 (upgrade report): the pen starts 20% pre-advanced on the opening
  // beat so the plot is never an empty field in the first second (the
  // fixedY scale keeps the axis from reflowing as the partial series grows).
  let pa = mode === 'build-a' || mode === 'hold-chip' ? clamp01((t + 480) / 2400) : 1;
  let pb = mode === 'build-a' || mode === 'hold-chip' || mode === 'build-b' || mode === 'xclr-2022'
    ? (mode === 'build-a' || mode === 'hold-chip' ? 0 : clamp01((t - 400) / 2400))
    : 1;
  if (mode === 'build-a') pb = 0;
  // U6 (Frame Quality Review — THE HOOK NEVER GOES QUIET): the opening beat
  // drew line a by ~1.9s and then held a static page for ~3.5s (measured
  // inter-frame diff 3.4-6.0/255) — the swipe window. The held line's
  // counterpart (Ballmer's held route) now draws THROUGH the numeral hold,
  // from 0.9s over 4.2s: the image advances while the collision owns the
  // audio, and the plot is never empty under the ghosting numerals.
  // U-AUDIT S-03 / U1b (NUMBERS BEFORE DATA): the held route's ramp starts
  // WITH the beat (300ms) over 3.6s, so the lines are ≥60% drawn BEFORE the
  // $150B/$110B verdict numerals land — the numbers arrive WITH their data.
  if (mode === 'build-a' && !isXclr) pb = clamp01((t - 300) / 3600);

  const cx = 310, cy = 300, cw = W - 900, ch = H * 0.44;
  series.push({ name: aName, tone: aTone, points: partialPoints(aPts, pa) });
  if (pb > 0) series.push({ name: bName, tone: bTone, points: partialPoints(bPts, pb) });
  lineChart(ctx, {
    x: cx, y: cy, w: cw, h: ch, series, p: 1, t,
    gridLines: 4, showYAxis: true, lineWidth: isXclr ? 8 : 9,
    annotations: [],
    // U7 (visual audit B8 — THE BREATHING AXIS): a fixed y scale for the
    // whole build. The partial-series autoscale reflowed the axis labels
    // while the line drew (68→150) and crowded 4 labels into a 7-unit band
    // at 0.7s; the scale is the FULL series' range from frame one.
    fixedY: isXclr ? [70, 165] : [0, 150],
  });
  // V1 FIX (Visual QA report — THE UNLABELLED AXIS): the crossing chart's
  // y-axis printed bare numerals over a $100B verdict — an illustration,
  // not data. The axis carries its unit; the x-axis carries the year span
  // (the finance-niche norm: numbers are screenshots and must be
  // self-describing).
  {
    const up = clamp01((t - 400) / 400);
    if (up > 0) {
      ctx.save();
      ctx.globalAlpha = up * 0.85;
      // UPGRADE U-07 (F-06): the axis unit note joins the engine's own
      // label register (22 → 27px — the six below-floor small-print sites
      // rise to one legible size).
      setFont(ctx, 27, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'left';
      // P0-2 (upgrade report — the axis note over the caption pill): the
      // note and the year labels clamp ABOVE the caption zone top so the
      // wide-pill frames can never plate them.
      // U-AUDIT S-03: the clamp now reads the REAL caption zone constant
      // (800) instead of the hardcoded 778/806, which a 2-row pill could
      // still plate ("2024" under the pill, smoke-clip frame t=4s).
      // P1-G2 (upgrade kit — the axis note takes the ENGINE'S OWN unitNote
      // slot): the plot's inner top-left corner is empty for every series
      // this chart ships (both lines start low-left and rise) — the same
      // slot lineChart.unitNote uses. One note, one owner, no collisions
      // with the line tip or the re-staged cast.
      // U2 (premium review — THE PILL/NOTE COLLISION): the note previously
      // read "net worth, US$ billions (Bloomberg)" — its tail ran under the
      // docked crossing chip (measured overlap x 778..812 on the 1s frame).
      // The note shortens to the unit itself; the source line at the frame
      // foot already carries the Bloomberg attribution (what the viewer
      // needs on BOTH rows survives).
      ctx.fillText(isXclr ? 'total return, indexed to 100' : 'net worth, US$ bn', cx + 16, cy + 34);
      ctx.textAlign = 'left';
      ctx.fillText('1994', cx, Math.min(cy + ch + 62, CAPTION_ZONE_TOP - 14));
      ctx.textAlign = 'right';
      ctx.fillText(isXclr ? '2025' : '2024', cx + cw, Math.min(cy + ch + 62, CAPTION_ZONE_TOP - 14));
      ctx.restore();
    }
  }
  // V1: endpoint name labels — the two lines are named AT THEIR TIPS, not
  // only in the legend (readable before the ledger lands, colour-blind
  // safe, and the tip the crossing beat points at is named on screen).
  if (!isXclr && pb >= 1 && pa >= 1) {
    // D1d iterate (reviewer round 1): the labels were faint at their ramp
    // start — both hold a 0.85 alpha floor once both lines are complete.
    const ep = Math.max(0.85, clamp01((t - 1500) / 500));
    if (ep > 0) {
      try {
        // F13 (Part 2 — THE OFF-TIP LABELS): the labels mapped their Y
        // through lineChartYBounds (an AUTOSCALE helper) while the chart
        // above draws with fixedY [0, 150] — the two scales diverged and
        // the names sat up to ~66px off their line tips. The labels map
        // through the chart's OWN fixed scale now: label == tip, by
        // construction. Benchmark: a label sits on its datum (Part 2 F13).
        const yLo = 0, yHi = 150; // the chart's fixedY for the non-XCLR crossing chart
        const Y = (v: number) => cy + (1 - (v - yLo) / (yHi - yLo)) * ch;
        ctx.save();
        ctx.globalAlpha = ep;
        setFont(ctx, 26, 700); // U6: raised to the READING_FLOOR (26)
        ctx.fillStyle = PALETTE.goldDisplay;
        ctx.textAlign = 'right';
        // U7 (visual audit — ENDPOINT LABEL vs LEDGER): the right-aligned
        // labels sat ~50px from the ledger card and read as touching it at
        // feed scale; the clamp keeps a clearance.
        // UPGRADE F-18: the clearance widens 90 → 130px — at feed scale a
        // 90px gap between a label and a white card still reads as contact.
        // U1 (D1 fix, verified on BEFORE_crossChart-delta): BALLMER's label
        // sat BELOW its tip — exactly where the presenter's pointing forearm
        // parks — and shipped half-plated. The pair SWAPS: BALLMER rides
        // above its tip, GATES below, both clear of the forearm plane; both
        // join the reading registry.
        const labelRight = Math.min(cx + cw - 12, W - 470 - 80 - 130);
        ctx.fillStyle = PALETTE.upVivid;
        ctx.fillText('BALLMER', labelRight, Y(139) - 16);
        registerText('crossChart:epBallmer', labelRight - 120, Y(139) - 38, 120, 26);
        // F-4: the endpoint NAME is reading text — goldText (4.9:1),
        // not the display numeral token
        ctx.fillStyle = PALETTE.goldText;
        ctx.fillText('GATES', labelRight, Y(124) + 46);
        registerText('crossChart:epGates', labelRight - 80, Y(124) + 24, 80, 26);
        ctx.restore();
      } catch { /* bounds helper unavailable — the legend still names both */ }
    }
  }
  // E2 MARKET-STANDARD FIX (review report E2 [P1] — "crossChart one line"
  // with the right third empty): an always-on LEGEND (premium charts
  // label their series) + the decision ledger funding the right column —
  // the two routes named, the counterfactual ghost noted.
  const lp2 = clamp01((t - 600) / 500);
  // D-1 (premium review — HOOK FURNITURE): the hook's first beat counts its
  // furniture (headline, top-rail chips, crossing chip, caption, source —
  // five). The legend is REDUNDANT there: both lines are named at their
  // tips by the endpoint labels below (V1), and the legend's row is the
  // band the crossing chip needs. It returns on build-a and later.
  if (lp2 > 0 && series.length && mode !== 'hook') {
    ctx.save();
    ctx.globalAlpha = lp2;
    let lgx = cx + 24;
    series.forEach((sr) => {
      ctx.fillStyle = sr.tone === 'up' ? PALETTE.up : sr.tone === 'down' ? PALETTE.down : sr.tone === 'gold' ? PALETTE.goldDisplay : PALETTE.inkSoft;
      roundRect(ctx, lgx, cy - 30, 22, 22, 5);
      ctx.fill();
      setFont(ctx, 26, 600); // U6: raised to the READING_FLOOR (26)
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'left';
      const nm = isXclr ? (sr.tone === 'up' ? 'XCLR (collar 95–110)' : 'S&P 500') : (sr.tone === 'up' ? 'Ballmer — held' : 'Gates — sold for 30 years');
      ctx.fillText(nm, lgx + 32, cy - 12);
      lgx += 32 + ctx.measureText(nm).width + 44;
    });
    ctx.restore();
  }
  if (!isXclr && mode !== 'hook') {
    // R1/S-13 (review Part 3): the decision ledger stays OFF the hook beat —
    // the hook frame carries the chart, the crossing, the verdict card and
    // the source chip; a second card pile in the right column was the
    // density defect. From cross-marked on, the ledger returns.
    ledgerCard(ctx, W - 470 - 80, H * 0.235, 470, 96 + 2 * 58 + 74, 'ONE COMPANY, ONE DECISION', [
      { label: 'the sold route', value: 'GATES', tone: 'muted' },
      { label: 'the held route', value: 'BALLMER', tone: 'up' },
    ], t, 700, 'the family-office route: sold down across three decades',
    // U9: the decision ledger re-rows at the hold's seam
    seamArrival(String(g.s.sceneKey || 'co-cross'), g.d, Number.POSITIVE_INFINITY));
  }

  // B2 MARKET-STANDARD FIX (review report B2 [P1] — NO PRESENTER IN THE
  // DATA CHAPTERS) + 2.1 (review report §2.1 — EVERY DATA SCENE STAGES
  // THE HOST): on the crossing beats the narrator WALKS IN (the chapter
  // opener's entry walk) to the mark's left and the contact solve lands
  // his fingertip ON the crossing dot the moment the gold ring pops —
  // the presenter physically touches the crossing.
  if (mode === 'cross-marked' || mode === 'delta') {
    // 2.1: the presenter stands IN the data to touch the crossing — the
    // designed host-over-chart depth beat; the guard is told which rects
    // the host may overlap (the plot he stands before, the mark chip he
    // presents).
    declareHostContact('lineChart:plot@310', 'chip:JULY 2024 — TH');
    // U5 (visual audit B4 — HANDS HIDE THE DATA): the touch point moves
    // 34px BELOW the crossing and 26px left of it — the ring and the dot
    // stay fully visible; the palm parks just under its edge instead of
    // owning it. The ring shrinks 26→15 so the marker reads as a datum,
    // not a bracelet on the fist.
    // U1 (D1 fix): the palm target steps further up-left of the crossing —
    // clear of the swapped endpoint labels (BALLMER above the tip, GATES
    // below) and of the forearm plane that plated them in the BEFORE render.
    // P-3/S-1 (premium review — CONTACT FOLLOWS THE SOLVED DATUM): the
    // touch point was keyed to the legacy marker slot (cx+cw*0.88,
    // cy+ch*0.36) while the ring now anchors the solved intersection
    // (frac 0.8026, value 101.9). The palm tracks the datum: 26px left,
    // 34px below its edge — the ring and dot stay fully visible.
    const crossFracC = 0.8026;
    const crossYC = cy + (1 - 101.9 / 150) * ch;
    hostSmall(g, cx + cw * crossFracC - 130, 'pointR', 31, 300 + H * 0.44 + 6, 1.6, 0, 'aha', 1.4, 1, true, 0.4,
      // F-19 / U4 (premium visual review — AIR POINTING): the palm parks ON the
      // datum's edge (~11px from centre — ring and dot stay visible around
      // the touch) instead of hovering 43px away.
      undefined, undefined, { x: cx + cw * crossFracC - 8, y: crossYC + 8, hand: 'palm', easeAt: 900 },
      undefined, undefined, undefined, undefined, 900,
      undefined, undefined,
      // VFX-R3 (V-14): the crossing presenter's eyes finish at the verdict
      // card — touch the datum, present the delta.
      { x: W - 550 + 235, y: 640 });
  } else if (mode === 'hook') {
    // S-1 (premium review — THE PRESENTER LEAVES THE PLOT): the hook's
    // narrator stood at x=420, INSIDE the plot rectangle (x 310..1330) —
    // the curve's low-left section passed behind his torso. He moves to
    // the left margin (x=130, envelope ~15..245), fully clear of the plot
    // and of the y-axis label column (x >= 245), feet on the same stage
    // floor, presenting into the frame. The crossing and both curves are
    // visible from frame one. Benchmark: figures stage BESIDE data, never
    // on it (premium review M-1 doctrine).
    hostSmall(g, 130, 'pointR', 31, 300 + H * 0.44 + 6, 1.6, 0, 'aha', 1.4, 1, true, 0.4,
      undefined, undefined, undefined, 'right', undefined, undefined, undefined,
      (s as { opening?: boolean }).opening ? 1100 : undefined);
  } else if (mode !== 'build-b') {
    // U9 (visual audit — THE FEED GATE): the film's opening beat carries a
    // figure event inside the first 3 seconds — the narrator WALKS IN
    // through the collision (hostSmall's own walk-in grammar), so the
    // channel's signature asset is on screen during the make-or-break
    // window (benchmark: retti.ai — ~80% retention at 0:30 is the gate).
    // build-b skips the narrator: that beat is staged by the two suits.
    // C-01 (Frame Quality Review — THE Y-AXIS COLUMN): the build beat's
    // pointR swept the near arm across the y-axis label column (the "150"
    // label sat under the forearm) — and the plot it pointed at was still
    // empty. The walk-in presents with the low open arm instead: the
    // envelope clears the axis column and the gesture matches the beat.
    // UPGRADE U-R4 (regression fix from the independent review): with
    // hostPlace the presenter stands from frame 0 — at x=130 his head sat
    // on the y-axis "100" label. The mark moves to x=300: right of the
    // label column, left of the counters, still presenting into the frame.
    hostSmall(g, (s as { hostPlace?: boolean }).hostPlace ? 360 : 130, 'present', 31, 300 + H * 0.44 + 6, 1.6, 0, 'aha', 1.4, 1, true, 0.4,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      (s as { opening?: boolean }).opening ? 1100 : undefined);
  }

  // U4 (visual audit — CAST THE MONEY MOMENTS): on the build-b beat the two
  // DECISION-MAKERS stand IN the chart, on the plot's own floor at the left
  // where their lines are still low — Gates watching his sold line, Ballmer
  // counting on the held line climbing past it. The fortunes get bodies
  // (the stick-man channel's product), staged on the chart's own terrain —
  // the same data-is-the-stage grammar the journey chart certifies — with
  // no text plating: the figures clear the legend band, the labels and the
  // ledger by construction.
  if (!isXclr && mode === 'build-b') {
    const castP = clamp01((t - 200) / 600);
    if (castP > 0) {
      ctx.save();
      ctx.globalAlpha = castP;
      // U-AUDIT C-05 (TWINS AT SMALL RIGS): the two decision-makers share
      // one body language — the tie kite now carries each man's route tone
      // (Gates sold = gold, Ballmer held = green), so the cast reads as
      // two PEOPLE at any rig, not copies.
      drawStickmanV2(ctx, cx + cw * 0.10, cy + ch + 6, 1.28, t,
        {
          pose: POSES.idle, variant: 'suit', suitTie: PALETTE.goldDisplay, scarf: false,
          // C2: Gates is the full-haired decision-maker (cast silhouette).
          castMark: 'fullHair',
          look: 0.7,
          // U10: the pair choreography — Gates commits his gaze to Ballmer
          gazeAt: { x: cx + cw * 0.34, y: cy + ch - 120 },
        }, 21);
      // openPalms, not count1: the count gestures raise the LEFT arm to
      // horizontal, which swept across Gates' face at this spacing.
      // P1-G (upgrade kit): Ballmer stages a full body-length from Gates
      // (0.34 -> 0.44 of the plot width) — at 0.24·cw the two 1.28 rigs'
      // arms-out envelopes overlapped and the open-palm gesture swept
      // through Gates' head.
      drawStickmanV2(ctx, cx + cw * 0.44, cy + ch + 6, 1.28, t,
        {
          pose: POSES.openPalms, variant: 'suit', suitTie: PALETTE.upVivid, scarf: false,
          // C2: Ballmer is the bald decision-maker (gold-shine crown arc).
          castMark: 'bald',
          // U10: Ballmer answers — eyes to Gates, then out to the held line
          gazeAt: { x: cx + cw * 0.10, y: cy + ch - 120 },
        }, 22);
      ctx.restore();
    }
  }

  // U5 (Frame Quality Review Part 3 — THE HOOK RE-CUT, mode 'hook'): the
  // cold open's first beat renders the FINISHED crossing from frame one —
  // both lines pre-built, both decision-makers already at their 2024 marks,
  // the $100B verdict slamming at ~0.8s and the promise chip at ~1.5s. The
  // first 3 seconds stop being axes and become the argument (the D5 fix;
  // the benchmark: the first-30-seconds pattern-interrupt rule).
  // Design choices vs the report sketch: the suits stand ON the plot floor
  // at fracs 0.70/0.80 (the build-b certified staging) instead of literally
  // at the crossing x — standing AT x=1208 would plate the crossing dot,
  // the endpoint labels and the verdict card (the D1 class this pass
  // removes). Gaze choreography (U10): Gates commits his head/eyes to
  // Ballmer, Ballmer to the verdict card — the pair reacts to each other
  // and to the number, no longer two parallel puppets.
  if (!isXclr && mode === 'hook') {
    // R1/S-13 (review Part 3 + independent review): the hook carries FOUR
    // designed containers — title, crossing chip, $100B verdict, source —
    // plus the permanent overlays (ticker rail, caption, watermark). The
    // promise chip and the HELD chip retire from the hook: the ticker
    // already carries "6 EXITS" and the legend already names the held line.
    // F12 (Part 2 — THE HOOK CAST): this block shipped EMPTY — the film's
    // opening frame was one small presenter beside a bare chart, and the
    // thumbnail's actual promise (two decision-makers standing on their own
    // wealth lines) only existed on build-b. The certified build-b cast
    // staging joins the hook from ~160ms: Gates and Ballmer ON the plot
    // floor at fracs 0.70 / 0.80, tie tones carrying their routes, the U10
    // gaze choreography committing Gates -> Ballmer. The staging sits clear
    // of the crossing chip (above the head plane after F14), the endpoint
    // labels (right column) and the verdict card (x >= 1370). Benchmark:
    // frame 1 delivers the thumbnail's promise — the cast IS the hook
    // (Part 2 F12).
    const castP = clamp01((t - 160) / 500);
    if (castP > 0) {
      ctx.save();
      ctx.globalAlpha = castP;
      // M-1/S-1 (premium review — THE PAIR STANDS WHERE THE LINES ARE
      // HIGH): Gates at frac 0.48 stood ON the held line's low-left section
      // (the green curve passes behind his torso at that x). Both figures
      // move to where BOTH curves have climbed above the head plane:
      // Gates 0.66 (gold y≈497, green y≈500 at that x — both above a
      // 1.20-rig head), Ballmer 0.92 (both lines ≈ y 379 — clear).
      // C-1/U4 (premium review — THE CAST IS NOT TWINS): the pair takes
      // its CAST heights (Gates 0.94, Ballmer 1.06) — measurable height
      // difference at feed scale — and M-3 gives Ballmer an explicit
      // +850ms performance phase, so the two bodies never swing in sync.
      // Envelope check: Gates 895..1071, Ballmer 1149..1349 (78px gap);
      // the crossing datum (1129, 452) stays >190px from both bounding
      // boxes; the verdict card (x >= 1370) clears Ballmer's envelope by
      // 21px; the endpoint labels (y 297..433) clear both heads (y >= 613).
      drawStickmanV2(ctx, cx + cw * 0.66, cy + ch + 6, 1.28 * 0.94, t,
        {
          pose: { ...POSES.idle, smile: 0.55, browRaise: 0.15 }, variant: 'suit', suitTie: PALETTE.goldDisplay, scarf: false,
          // C2: Gates — the full-haired cast silhouette (hook block too).
          castMark: 'fullHair',
          look: 0.7,
          // C-2 (premium review): a reachable FACE state — Gates watches the
          // crossing with a grin (smile 0.55), a state the feed can read.
          gazeAt: { x: cx + cw * 0.92, y: cy + ch - 120 },
        }, 21);
      drawStickmanV2(ctx, cx + cw * 0.92, cy + ch + 6, 1.28 * 1.06, t + 850,
        {
          pose: { ...POSES.openPalms, browRaise: 0.55, smile: 0.1 }, variant: 'suit', suitTie: PALETTE.upVivid, scarf: false,
          // C2: Ballmer — the bald cast silhouette (hook block too).
          castMark: 'bald',
          // C-2: Ballmer runs the wide-eyed present (brows 0.55) — a second,
          // distinct face state in the same frame.
          // VFX-R3 FIX (V-14 — THE ORPHANED VERDICT): the holder's eyes
          // went back to his scene partner while the $100B verdict card —
          // the number the whole cold open exists for — slammed far right,
          // looked at by nobody. Ballmer now commits his gaze to the
          // verdict card the moment the beat opens (the card lands at
          // ~1.4s INTO a gaze already travelling = anticipation), Gates
          // watches Ballmer, and the presenter's eyeline completes the
          // triangle on the delta beats.
          // Benchmark: the film's own U10 two-character gaze law extended
          // to the figure-and-number staging the report names.
          gazeAt: { x: W - 550 + 235, y: 640 },
        }, 22);
      // E2 (premium review — NAMED CAST): foot-level name chips for the
      // first 2s a cast figure appears — the film's core story is two named
      // men making opposite choices; unlabeled look-alike figures made the
      // viewer track who is who. Benchmark: report Part 3 U5 cast rule.
      const nameA = Math.max(castP * (1 - clamp01((t - 2000) / 500)), 0);
      if (nameA > 0) {
        ctx.save();
        ctx.globalAlpha = nameA;
        chip(ctx, 'GATES', cx + cw * 0.66 - 44, cy + ch + 26, { size: 26, bg: rgba(PALETTE.goldDisplay, 0.16), fg: PALETTE.goldDeep, border: rgba(PALETTE.gold, 0.55) });
        chip(ctx, 'BALLMER', cx + cw * 0.92 - 54, cy + ch + 26, { size: 26, bg: rgba(PALETTE.up, 0.14), fg: PALETTE.up, border: rgba(PALETTE.up, 0.5) });
        ctx.restore();
      }
      ctx.restore();
    }
  }

  // VFX-R2 U-5 (REPORT PART 4 UPGRADE 5 — THE CAST REACTS): Gates and
  // Ballmer stay on stage through the marked crossing and the $100B delta
  // reveal — they LEAN IN toward the crossing datum as it is marked, and
  // RECOIL toward the verdict card as the delta lands. In HEAD the pair
  // existed only in build-b/hook, so the argument's two subjects vanished
  // exactly when the film named the result. Benchmarks: pexo.ai stickman
  // doctrine — "posture carries the emotion"; clipflux — "the figure
  // interacts with the idea being drawn". Staging keeps the certified
  // lanes: both figures left of the host lane (x 1192) and the verdict
  // column (x >= 1370), fracs 0.28/0.62 of the plot width.
  if (!isXclr && (mode === 'cross-marked' || mode === 'delta')) {
    const recoil = mode === 'delta';
    const castP = clamp01((t - 160) / 500);
    if (castP > 0) {
      ctx.save();
      ctx.globalAlpha = castP;
      const crossPt = { x: cx + cw * 0.72, y: cy + ch - 150 };
      const verdictPt = { x: W - 550, y: H * 0.42 };
      // F-18 / U2 (premium visual review — THE TRIO TANGLE): the host's
      // palm solve parks him at the crossing (frac 0.8026) and Ballmer's
      // certified lane (frac 0.62) lands his body at the SAME x — the two
      // figures merged into one dark mass at 320px. solveFigureLanes
      // re-lanes the cast around the host (weight 2 — his palm owns the
      // datum) at a 148px centre separation; Gates follows Ballmer.
      const lanes = solveFigureLanes([
        { x: cx + cw * 0.28, halfW: 78, label: 'GATES' },
        { x: cx + cw * 0.62, halfW: 78, label: 'BALLMER' },
        { x: cx + cw * 0.8026 - 130, halfW: 88, label: null, weight: 2 },
      ], { minX: cx + 40, maxX: cx + cw + 120, gap: 148 });
      const gatesX = lanes[0].x, ballmerX = lanes[1].x;
      // recoil: torso leans BACK, brows up, arms pulled in — the body
      // answers the number (no bespoke pose table entry needed).
      const g1 = recoil
        ? { ...POSES.idle, lean: -7, browRaise: 0.7, headTilt: 4, lAU: -24, lAL: -42, rAU: 6, rAL: 14 }
        : POSES.leanIn;
      const g2 = recoil
        ? { ...POSES.idle, lean: -6, browRaise: 0.6, headTilt: 3, lAU: -18, lAL: -30, rAU: 10, rAL: 18 }
        : POSES.leanIn;
      // F-21 (premium visual review — STANDING ON THE CURVE): a gold data
      // disc under each suit's feet — the "standing in the chart" staging
      // reads as an intentional data-stage platform, not a man on a graph.
      // J2 (premium review — THE PUSH KEEPS THE METAPHOR): the camera push
      // used to drop both figures from their curves to the plot floor — the
      // film's best staging was on screen for <2s. Each suit now anchors to
      // HIS OWN line's y at his lane x (feet on the wealth he represents),
      // so the push intensifies the metaphor instead of flattening it.
      // Benchmark: report Part 3 U6 standOnCurve; the chart's fixedY scale.
      const yOn = (pts: [number, number][], fracX: number) => {
        let best = pts[0];
        for (const p of pts) if (Math.abs(p[0] - fracX) < Math.abs(best[0] - fracX)) best = p;
        return cy + (1 - best[1] / 150) * ch;
      };
      const gatesFootY = yOn(CROSS_A, (gatesX - cx) / cw);
      const ballmerFootY = yOn(CROSS_B, (ballmerX - cx) / cw);
      for (const [lx, fy] of [[gatesX, gatesFootY], [ballmerX, ballmerFootY]] as const) {
        ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.42);
        ctx.beginPath();
        ctx.ellipse(lx, fy + 10, 46, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgba(PALETTE.gold, 0.75);
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      drawStickmanV2(ctx, gatesX, gatesFootY + 6, 1.28, t,
        // C2: Gates — fullHair in the cross-marked/delta blocks as well.
        { pose: g1, variant: 'suit', suitTie: PALETTE.goldDisplay, scarf: false, castMark: 'fullHair', gazeAt: recoil ? verdictPt : crossPt }, 21);
      drawStickmanV2(ctx, ballmerX, ballmerFootY + 6, 1.28, t,
        // C2: Ballmer — bald in the cross-marked/delta blocks as well.
        { pose: g2, variant: 'suit', suitTie: PALETTE.upVivid, scarf: false, castMark: 'bald', gazeAt: recoil ? verdictPt : crossPt }, 22);
      // E2 (premium review — NAMED CAST): foot-level chips on the marked/
      // delta staging too, fading after the first 2s of the beat.
      const nameB = Math.max(castP * (1 - clamp01((t - 2000) / 500)), 0);
      if (nameB > 0) {
        ctx.save();
        ctx.globalAlpha = nameB;
        chip(ctx, 'GATES', gatesX - 44, cy + ch + 26, { size: 26, bg: rgba(PALETTE.goldDisplay, 0.16), fg: PALETTE.goldDeep, border: rgba(PALETTE.gold, 0.55) });
        chip(ctx, 'BALLMER', ballmerX - 54, cy + ch + 26, { size: 26, bg: rgba(PALETTE.up, 0.14), fg: PALETTE.up, border: rgba(PALETTE.up, 0.5) });
        ctx.restore();
      }
      ctx.restore();
    }
  }

  // VFX-R2 F-17 (THE STAKE FROM FRAME 1 — HOOK): the hook's $100B verdict
  // card lands at ~0.8s; until then the hook carries the $150B/$110B pair
  // at a fading 22% ghost register in their collision positions — frame 1
  // of the film states the stake it will argue (the 55%-first-minute-loss
  // benchmark) instead of 0.8s of bare chart. The ghost eases out as the
  // verdict slams, so no pop.
  if (!isXclr && mode === 'hook') {
    // FIX F-16 (VFX review — THE GHOST PHASE): the $150B/$110B stake pair
    // ghosted at 22% alpha for 800ms — on frame 1 the film's money numerals
    // read as render noise behind the cast. The phase cuts to 300ms (gone
    // by 500ms): the stake still states itself from frame 1 (the
    // 55%-first-minute-loss benchmark), without the smudge read.
    const ghostA = 0.22 * (1 - clamp01((t - 300) / 200));
    if (ghostA > 0.01) {
      ctx.save();
      ctx.globalAlpha = ghostA;
      setFont(ctx, 96, 700, FONT_DISPLAY);
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.upVivid;
      ctx.fillText('$150B', W / 2 - 210, H * 0.52);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.fillText('$110B', W / 2 + 210, H * 0.52);
      ctx.restore();
    }
  }

  // the HOLD chip — the thesis in one word (the hook skips it: the legend
  // already names the held line; S-13 density fix)
  if (mode === 'hold-chip' || mode === 'build-b' || mode === 'cross-marked' || mode === 'delta') {
    const cp = clamp01((t - 200) / 500);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      const bx = cx + cw * 0.78, by = cy - 84; // I1 (premium review): the HELD chip lifts 32px clear of the BALLMER endpoint label and shifts right off the label's column — no stacked chips at the crossing cluster (overlap-gate rule: min 10px separation).
      // UPGRADE U-05 (event cadence): the thesis chip PUNCHES with the
      // director's event pulse — the hold advances every ~3.8s.
      const evC = g.eventPulse ?? 0;
      if (evC > 0) { ctx.translate(bx, by); ctx.scale(1 + 0.05 * evC, 1 + 0.05 * evC); ctx.translate(-bx, -by); }
      chip(ctx, 'HELD', bx, by, { size: 34, bg: rgba(PALETTE.up, 0.14), fg: PALETTE.up, border: rgba(PALETTE.up, 0.5) });
      ctx.restore();
    }
  }
  // the cross marker + delta chip
  if (mode === 'cross-marked' || mode === 'delta' || mode === 'hook') {
    const mp = clamp01((t - 300) / 600);
    if (mp > 0) {
      ctx.save();
      ctx.globalAlpha = mp;
      // P-3/S-1 (premium review — THE FLOATING RING): the marker was drawn
      // at (cx+cw*0.88, cy+ch*0.36) — a legacy slot that is ~122px left and
      // ~136px below the actual line intersection, which is why the ring
      // read as an unattached halo. The marker now anchors the SOLVED
      // intersection of the two series (CROSS_A meets CROSS_B at frac
      // 0.8026, value 101.9): ring == datum, by construction.
      const crossFrac = 0.8026, crossVal = 101.9;
      const xPx = cx + cw * crossFrac;
      const yPx = cy + (1 - crossVal / 150) * ch;
      // UPGRADE U-05: the datum re-rings on each event pulse — the crossing
      // stays an address the eye returns to, not a landed decal.
      if ((g.eventPulse ?? 0) > 0 && mp >= 1) impactRing(ctx, xPx, yPx, t, t - (g.eventPulse as number) * 500, 46);
      // U5 (visual audit B4): the ring is the DATUM — 15px, not a 26px
      // bracelet; the label chip drops below the forearm plane (y+78) so
      // the pointing arm never crosses it.
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(xPx, yPx, 15 + Math.sin(t / 300) * 2, 0, Math.PI * 2);
      ctx.stroke();
      // S-2f/R1 + U2 (premium review — THE THESIS CHIP DOCKS, FURNITURE
      // STAYS OFF THE DATUM): the chip docks beside the crossing, never on
      // it. In the hook (ledger retired) it takes the right column beside
      // the endpoint labels; on the marked/delta beats (ledger present) it
      // rides the clear band inside the plot's top-center, above the gold
      // line's section there (line y >= 437 at that x-range). A short gold
      // tick points from the chip to the datum, so the label is attached
      // to the crossing by construction and the floating-ring read dies.
      const hookDock = mode === 'hook';
      const chipX = hookDock ? Math.min(xPx + 160, W - 640) : xPx - 400; // F4.4/B1: 30px right — off the Gates figure's crown
      const chipY = hookDock ? 380 : Math.max(96, yPx - 150); // F4.4/B1: 38px higher — the chip clears the suit figure's head (frame-verified occlusion at 15.1s)
      chip(ctx, 'JULY 2024 — THE CROSSING', chipX, chipY, { size: 30, bg: PALETTE.goldWash, fg: PALETTE.goldDeep, border: rgba(PALETTE.gold, 0.6) });
      // pointer tick: from the chip's near corner to the ring edge. The
      // hook dock routes from the chip's BOTTOM-LEFT corner so the line
      // passes BELOW the GATES endpoint label (label band y 407..433; the
      // tick runs y 424..460 across that x-range).
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      const tickFromX = hookDock ? chipX : chipX + chipWidth(ctx, 'JULY 2024 — THE CROSSING', { size: 30 }) + 6;
      const tickFromY = hookDock ? chipY + 44 : chipY + 20;
      ctx.moveTo(tickFromX, tickFromY);
      ctx.lineTo(xPx + (hookDock ? 20 : -20), yPx + (hookDock ? 10 : -14));
      ctx.stroke();
      ctx.restore();
    }
  }
  if (mode === 'delta' || mode === 'hook') {
    const dp = mode === 'hook'
      ? clamp01((t - 1400) / 450) // D-1: the verdict lands at ~1.4s — the
      // hook's frame 1 carries five furniture groups (headline, top-rail
      // chips, crossing chip, caption, source); the $100B card enters as
      // the beat's SECOND visual event instead of piling onto frame 1.
      : clamp01((t - 900) / 700);
    if (dp > 0) {
      ctx.save();
      ctx.globalAlpha = dp;
      const sx = microShake(t, 1000, 7);
      ctx.translate(sx.dx, sx.dy);
      // U-AUDIT S-10 (THE CARD OVER THE DATA): the verdict card sat at
      // W*0.66 — inside the plot's right end, covering the Gates line's
      // terminus and the axis region it verdicts. The card moves INTO the
      // right column under the decision ledger (x = W-550 = the ledger's
      // own x, y 548..758): the plot's right end stays visible, the card
      // clears the caption band.
      // F3 (visual audit Part 3): the verdict card drops 22px below the
      // decision ledger and shrinks 18px — the 8-9px gap that read as one
      // merged slab at feed becomes a 30px seam.
      gildedCard(ctx, W - 550, 570, 470, 192, rgba(PALETTE.gold, 0.35));
      goldNumeral(ctx, '$100B', W - 550 + 235, 570 + 108, 120, 1, 'center');
      setFont(ctx, 34, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'center';
      ctx.fillText('the cost of one decision', W - 550 + 235, 570 + 182);
      ctx.restore();
      impactRing(ctx, W - 550 + 235, 570 + 96, t, 1000);
      // E4 MARKET-STANDARD FIX (review report E4 [P1] — THE HOOK STAGED AS
      // A PLAIN CHART): the $100B verdict takes the chapter-card language —
      // the sparkle burst fires AT the card (the old system only fired on
      // line-draw completion), the film's opening argument gets the
      // emphasis register the chapter cards get.
      sparkles(ctx, W - 550 + 400, 570 + 32, t, 1000, { count: 10, radius: 110 });
    }
  }
  // U3 (Visual QA report — THE CONFLICT-FIRST COLD OPEN): the film's first
  // two seconds opened on a quietly building chart. The hook now opens the
  // way the genre's best openings do — CONFLICT FIRST: the two fortunes
  // slam toward each other as colliding numerals ($150B held vs $110B
  // sold), hold for the take, then yield to the chart as it builds beneath
  // them. Slams + impact ring + shake — the engine's own opening grammar.
  // U-AUDIT S-18 / U5 (THE HOOK CHIPS): the opening frame now carries its
  // data-true promise chips from 400ms — the $100B delta promise (the
  // film's stake, top band) and the per-line endpoint name chips (GATES /
  // BALLMER, gated on their own line's arrival) — so the composed hook is
  // on screen while the veil clears and the lines draw.
  // U-AUDIT S-03 / U1b (NUMBERS BEFORE DATA): the colliding verdict
  // numerals now GATE on the series they verdict — min(pa, pb) >= 0.55 —
  // instead of slamming over an empty plot at frame 0. The conflict-first
  // slam survives; it lands ON the data.
  if (mode === 'build-a' && !isXclr) {
    // the delta promise chip — the film's stake, stamped on the chart's
    // own quiet upper-left (clear of the title band, the legend row and
    // the decision ledger).
    const dpc = clamp01((t - 400) / 450);
    if (dpc > 0) {
      ctx.save();
      ctx.globalAlpha = dpc * 0.92;
      chip(ctx, '$100B — the cost of one decision', cx + 60, cy + 30, { size: 30, bg: PALETTE.goldWash, fg: PALETTE.goldDeep, border: rgba(PALETTE.gold, 0.6) });
      ctx.restore();
    }
    // early endpoint name chips — each RIDES ITS OWN LINE'S TIP as it
    // draws (the label rides the pen: the chip is always ON its line,
    // never floating over the plot), then parks at the endpoint.
    const tipOf = (pts: [number, number][], frac: number): { x: number; y: number } => {
      const f = Math.max(0.001, frac);
      let v = pts[0][1];
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
        if (f <= x1) { v = y0 + (y1 - y0) * ((f - x0) / (x1 - x0)); break; }
        v = y1;
      }
      return { x: cx + f * cw, y: cy + (1 - v / 150) * ch };
    };
    const epA = pa >= 0.35 ? clamp01((t - 700) / 400) : 0;
    const epB = pb >= 0.35 ? clamp01((t - 700) / 400) : 0;
    if (epA > 0) {
      const tip = tipOf(CROSS_A, pa);
      ctx.save();
      ctx.globalAlpha = epA * 0.92;
      chip(ctx, 'GATES', Math.min(tip.x - 4, cx + cw - 70), tip.y - 30, { size: 24, bg: PALETTE.white, fg: PALETTE.goldDeep, border: rgba(PALETTE.gold, 0.55) });
      ctx.restore();
    }
    if (epB > 0) {
      const tip = tipOf(CROSS_B, pb);
      ctx.save();
      ctx.globalAlpha = epB * 0.92;
      chip(ctx, 'BALLMER', Math.min(tip.x + 6, cx + cw - 80), tip.y + 34, { size: 24, bg: PALETTE.white, fg: PALETTE.up, border: rgba(PALETTE.up, 0.55) });
      ctx.restore();
    }
    const gate = Math.min(pa, pb);
    // labels START at 68% draw — the rubric's "lines >=60% BEFORE the
    // verdict labels" holds with margin at every sampled frame
    const cp1 = gate >= 0.68 ? clamp01((t - 2700) / 380) : 0;
    // UPGRADE U-03 (first-second package): the collision numerals are
    // ≥85% visible AT their arrival frame — the slam owns its window.
    const ap1 = Math.max(0.85, cp1);
    // P0-1 (upgrade report — THE FIRST SECOND): the numerals held only
    // ~1.5s and dimmed while the narration still spoke them. The hold
    // window moves to 2600ms — the collision owns the first 2.6 seconds
    // at full strength, then yields to the chart over 700ms.
    // P0-1 (upgrade report): the numerals held only ~1.5s and dimmed while
    // the narration still spoke them. U-AUDIT S-03: the arrival moved to
    // the 55%-drawn gate (~2.5s), so the yield window moves with it — the
    // collision owns 2.6s at full strength, then yields to the chart.
    const hold = clamp01((t - 5200) / 700); // yields to the chart
    // U-AUDIT S-03: the GATE controls arrival — before the 68%-drawn seam
    // VFX-R2 F-17 (THE STAKE FROM FRAME 1): before the collision animation
    // takes over, both numerals hold a 22%-alpha ghost register at their
    // final positions — the film's opening second states the stake it will
    // argue (the 55%-first-minute-loss benchmark) instead of 2.6s of bare
    // axes. The ghosts retire the instant cp1 starts the real build.
    if (cp1 <= 0) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      setFont(ctx, 96, 700, FONT_DISPLAY);
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.upVivid;
      ctx.fillText('$150B', W / 2 - 210, H * 0.52);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.fillText('$110B', W / 2 + 210, H * 0.52);
      ctx.restore();
    }
    // the numerals do not draw at all (the old ap1 floor leaked an 85%
    // alpha through the unsolved clock: numbers over an empty plot again).
    const co = (cp1 > 0 ? ap1 : 0) * (1 - easeInOutSine(clamp01(hold)));
    if (co > 0.01) {
      ctx.save();
      ctx.globalAlpha = co;
      const sl = microShake(t, 380, 6);
      ctx.translate(sl.dx, sl.dy);
      const gapX = lerp(210, 60, easeOutBack(cp1)); // the collision travel
      setFont(ctx, 96, 700, FONT_DISPLAY);
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.upVivid;
      ctx.fillText('$150B', W / 2 - gapX, H * 0.52);
      ctx.textAlign = 'left';
      // P0-1 (upgrade report): the SOLD numeral printed in goldDisplay —
      // 3.2:1 on the champagne field, it read as a ghost stain while the
      // green $150B popped. goldDeep (4.6:1) carries the same gold
      // register at dialogue strength.
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.fillText('$110B', W / 2 + gapX, H * 0.52);
      setFont(ctx, 30, 700);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.inkSoft;
      const labP = clamp01((t - 2850) / 400) * (1 - clamp01(hold));
      if (labP > 0) {
        ctx.globalAlpha = co * labP;
        ctx.fillText('HELD', W / 2 - gapX - 10, H * 0.52 + 46);
        ctx.fillText('SOLD', W / 2 + gapX + 10, H * 0.52 + 46);
      }
      if (cp1 >= 1) impactRing(ctx, W / 2, H * 0.50, t, 380);
      ctx.restore();
    }
  }
  // xclr cycle verdict chips
  if (mode === 'xclr-cycle') {
    const dp = clamp01((t - 600) / 700);
    if (dp > 0) {
      ctx.save();
      ctx.globalAlpha = dp;
      goldNumeral(ctx, '+34%', cx + cw * 0.9, cy + ch * 0.42, 92, 1, 'right');
      setFont(ctx, 40, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'right';
      ctx.fillText('vs  +52%  the index', cx + cw * 0.9, cy + ch * 0.42 + 60);
      ctx.restore();
    }
  }
}

// ── drawdownChart — Enron to zero, UNH −50% ──────────────────────────────────
// The catastrophic-loss shape, shaded. The downside is not −2%.

const UNH_PATH: [number, number][] = [
  [0, 100], [0.12, 116], [0.22, 108], [0.32, 124], [0.45, 118], [0.56, 96],
  [0.68, 78], [0.8, 62], [0.9, 52], [1, 47],
];
const ENRON_PATH: [number, number][] = [[0, 100], [0.2, 88], [0.4, 62], [0.55, 34], [0.7, 12], [0.85, 3], [1, 0]];

export function drawdownChartScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'down');
  title(g, (s.title as string) || 'The catastrophic shape');
  srcChip(g);
  const mode = (s.mode as string) || 'unh-path';
  const isEnron = mode === 'enron' || mode === 'to-zero';
  const pts = isEnron ? ENRON_PATH : UNH_PATH;
  const drawP = mode === 'unh-path' || mode === 'enron' ? clamp01(t / 2600) : 1;

  // F2-iterate (visual audit Part 3, reviewer round): the plot narrows 70px
  // — the badge zone at the plot's top-right now clears the shape ledger
  // card (x = W-532) by ~40px instead of overprinting it.
  const cx = 190, cy = 300, cw = W - 770, ch = H * 0.44;


  // the shaded loss region after the peak
  // B6 RE-SPEC (Frame Quality Review §B6 — THE LOSS IS A SHAPE, NOT A SLAB):
  // the shade was a full-height rectangle from the peak's x to the chart
  // edge — a pink wall that ignored the curve it describes. The shade is
  // now the AREA BETWEEN THE CURVE AND THE PLOT FLOOR from the drawdown's
  // start: the loss has the shape of the data (curve above, floor below),
  // the same y mapping lineChart uses (series min/max + 18% pad).
  if (!isEnron && drawP >= 1 && (mode === 'shade-loss' || mode === 'vs-math' || mode === 'punch')) {
    const bp = clamp01((t - 300) / 700);
    if (bp > 0) {
      const vmin = Math.min(...pts.map((p) => p[1]));
      const vmax = Math.max(...pts.map((p) => p[1]));
      const pad = (vmax - vmin) * 0.18 || 1;
      const yMin = vmin - pad, yMax = vmax + pad;
      const X = (u: number) => cx + u * cw;
      const Y = (v: number) => cy + (1 - (v - yMin) / (yMax - yMin)) * ch;
      const SEG = pts.filter((p) => p[0] >= 0.45);
      const [u0, v0] = SEG[0];
      ctx.save();
      ctx.globalAlpha = bp * 0.24; // D1: the loss region is a MASS, not a whisper
      ctx.fillStyle = PALETTE.down;
      ctx.beginPath();
      ctx.moveTo(X(u0), Y(v0));
      for (const [u, v] of SEG) ctx.lineTo(X(u), Y(v));
      ctx.lineTo(X(1), cy + ch);
      ctx.lineTo(X(u0), cy + ch);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  // UPGRADE F-19 (lane law / split draw): the narrator re-stages as a
  // designed behind-the-data figure — 'far' pass (shadow + far limbs)
  // BEFORE the curve, 'rest' pass (near leg + near arm + contact) after —
  // the payoffDiagram F-34 grammar. The curve's left flank now visibly
  // passes BEHIND him instead of colliding with his head, and the pointing
  // arm still lands on the chart.
  declareHostContact('lineChart:plot@190');
  // M-1/M-4/U5 (premium review — WALK TO THE CRASH SITE, TOUCH THE TROUGH):
  // the narrator stood mid-plot at 0.68·cw with the descent passing behind
  // his torso — the "template" read. He now WALKS IN (real stride, not a
  // slide) to the curve's fallen end and his palm SOLVES onto the trough
  // point: the figure interacts with the datum instead of floating over
  // the plot. The far/rest split stays: the curve draws OVER the figure,
  // so the descent is never occluded (the B6 designed depth beat), and
  // the head zone stays off the curve at the trough (the curve has
  // already fallen to the floor there).
  {
    const trough = pts.reduce((a, b) => (b[1] < a[1] ? b : a), pts[0]);
    const vmin = Math.min(...pts.map((p) => p[1]));
    const vmax = Math.max(...pts.map((p) => p[1]));
    const pad = (vmax - vmin) * 0.18 || 1;
    const troughX = cx + trough[0] * cw;
    const troughY = cy + ch - ((trough[1] - (vmin - pad)) / (vmax - vmin + 2 * pad)) * ch;
    hostSmall(g, cx + cw * 0.78, 'pointR', 35, 300 + H * 0.44 + 6, 1.75, 0, 'aha', 1.4, 1, true, 0.4, // B1: off the 'early 2026' axis-label lane
      undefined, undefined, undefined, undefined, undefined, undefined, 'far');
  }
  lineChart(ctx, {
    x: cx, y: cy, w: cw, h: ch,
    series: [{ name: isEnron ? 'Enron' : 'UNH', tone: 'down', points: partialPoints(pts, drawP) }],
    p: 1, t, gridLines: 4, showYAxis: true, lineWidth: 7,
    // U24 (review report U24 — EVERY HERO CHART CARRIES THE STANDARD SET):
    // the endpoint value, the delta badge and the axis dates — the Enron
    // curve is no longer "one line + one dot".
    endpointLabel: isEnron ? '→ 0' : '−53%', // F11.4: the endpoint label agrees with the badge
    deltaBadge: { value: isEnron ? '−100%' : '−53%', tone: 'down' },
    xLabels: isEnron
      ? [{ at: 0, label: 'Dec 1999', anchor: 'start' as const }, { at: 1, label: 'Nov 2001', anchor: 'end' as const }]
      // V2 FIX (Visual QA report — THE UNANCHORED SHADE): the UNH path had
      // no date labels though the narration names the window; the shade's
      // start is unanchored without them.
      : [{ at: 0, label: 'late 2024', anchor: 'start' as const }, { at: 1, label: 'early 2026', anchor: 'end' as const }],
  });
  // E2 MARKET-STANDARD FIX (review report E2 [P1] — "the drawdownChart
  // (Enron) is one red curve and one dot" with 60% of the frame empty):
  // THE SHAPE LEDGER (right column) — the peak, the trough, the
  // benchmark ghost curve, and the tax-math punchline the VO lands; plus
  // an always-on legend chip naming the curve (premium charts label).
  const lg4 = clamp01((t - 400) / 450);
  if (lg4 > 0) {
    ctx.save();
    ctx.globalAlpha = lg4;
    ctx.fillStyle = PALETTE.down;
    roundRect(ctx, cx + 24, cy - 30, 22, 22, 5);
    ctx.fill();
    setFont(ctx, 26, 600); // U6: raised to the READING_FLOOR (26)
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.textAlign = 'left';
    ctx.fillText(isEnron ? 'ENRON — to zero' : 'UNH — peak to trough', cx + 56, cy - 12);
    ctx.restore();
  }
  // G-2 (premium review — ONE FOCAL POINT PER BEAT): the shape ledger
  // (5 rows + footnote) sat beside the landing delta badge on EVERY beat —
  // two competing focal points on the drawdown's money moment. The ledger
  // now runs only on the beats where the VO argues the math (vs-math /
  // punch / to-zero); on the path beats the curve + its landing badge are
  // the single focal point.
  if (mode === 'vs-math' || mode === 'punch' || mode === 'to-zero') {
  // U5 (Frame Quality Review — THE BADGE'S AIR): the shape ledger moved
  // 1400 → 1416 — 10px of certified clearance to the delta badge's right
  // edge (1406) so the ledger never plates the endpoint furniture.
  // S-2-class fix (review Part 3): 64 → 92 — the ledger's right edge (x to
  // 1868) clipped past the frame under the worst-case camera push + drift
  // (verified on the BEFORE render at the to-zero beat). 28px more air.
  ledgerCard(ctx, W - 440 - 92, H * 0.235, 440, 96 + 3 * 58 + 76, 'THE SHAPE OF CATASTROPHE', [
    { label: isEnron ? 'UNH — the milder cousin' : 'the peak', value: isEnron ? '−53%' : '+24%', tone: 'muted' },
    { label: 'the trough', value: isEnron ? '→ 0' : '−53%', tone: 'down' }, // F11.4: one number — matches the badge
    { label: 'the tax it "saved"', value: '24%', tone: 'gold' },
  ], t, 500, isEnron ? 'zero is a place. there is no harvest at zero.' : 'benchmark ghost: Enron rode the same shape to zero');
  }

  // peak chip + loss chip
  if (!isEnron && (mode === 'shade-loss' || mode === 'vs-math' || mode === 'punch')) {
    const cp = clamp01((t - 700) / 600);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      chip(ctx, 'PEAK', cx + cw * 0.44 - 60, cy + ch * 0.16, { size: 30, bg: PALETTE.white, fg: PALETTE.inkSoft });
      // UPGRADE F-19: the trough chip rises out of the x-label band
      // (0.86 → 0.50 of the plot height, one step left) — it no longer
      // kisses the 'early 2026' label and sits clear of the descending
      // curve it marks.
      // F11.4 (panel round 1): the trough chip was the THIRD rendering of the
      // same −53% value — removed. The badge + endpoint label are the pair.
      ctx.restore();
    }
  }
  if (mode === 'vs-math' || mode === 'punch') {
    const vp = clamp01((t - 900) / 700);
    if (vp > 0) {
      ctx.save();
      ctx.globalAlpha = vp;
      // F15 (Part 2 — THE CARD IN THE CAPTION BAND): the vs-math card sat at
      // H*0.60 — its bottom (868) lived inside the caption zone (>800) and
      // 2-row pills plated its footer line. The card shrinks one register
      // (470x220 -> 470x170) and seats at H*0.565: bottom 780, above the
      // caption band, clear of the −50%+ trough chip above (bottom 577) and
      // of the shape ledger (bottom ~478); the descending curve passes
      // BEHIND the card — the film's own white-card-on-data idiom.
      // Benchmark: no content card bottoms inside the caption band, and no
      // fix may trade its overlap onto the neighboring furniture
      // (Part 2 F15, iterated on the probe render).
      gildedCard(ctx, W * 0.615, H * 0.565, 470, 170, rgba(PALETTE.down, 0.3));
      setFont(ctx, 40, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'left';
      ctx.fillText('tax "saved":  24%', W * 0.615 + 36, H * 0.565 + 58);
      ctx.fillText('drawdown:  −53%', W * 0.615 + 36, H * 0.565 + 124); // F11.4
      setFont(ctx, 26, 600);
      ctx.fillStyle = PALETTE.down;
      ctx.fillText('a rounding error against the risk', W * 0.615 + 36, H * 0.565 + 156);
      ctx.restore();
    }
  }
  if (mode === 'to-zero') {
    const zp = clamp01((t - 500) / 600);
    if (zp > 0) {
      ctx.save();
      ctx.globalAlpha = zp;
      // FIX F-02 (VFX review — THE CHIP ON THE AXIS LABEL): the chip sat at
      // 0.92*ch — inside the plot's bottom band where the x-axis labels
      // print (738-780) — so "$0 — locked out of the plan" overprinted
      // "Nov 2001" (frame-verified 45.0s). The chip moves UP into the
      // shaded loss region (0.80*ch) and LEFT of the endpoint label lane —
      // clear of the axis band, clear of the "→ 0" chip, still ON the
      // zero it marks.
      chip(ctx, '$0 — locked out of the plan', cx + cw * 0.18, cy + ch * 0.72, { size: 32, bg: rgba(PALETTE.down, 0.15), fg: PALETTE.down, border: rgba(PALETTE.down, 0.55) });
      ctx.restore();
    }
  }
  if (mode === 'punch') {
    const pp = clamp01((t - 300) / 600);
    if (pp > 0) {
      ctx.save();
      ctx.globalAlpha = pp;
      // F2 (visual audit Part 3): the punch numeral right-aligns 60px INSIDE
      // the plot's right edge — it no longer overprints the shape ledger
      // card that sits at x = W-532.
      goldNumeral(ctx, '−53%', cx + cw - 60, cy + 60, 110, 1, 'right'); // F11.4
      ctx.restore();
    }
  }

  // B2 MARKET-STANDARD FIX (review report B2 [P1] — NO PRESENTER IN THE
  // DATA CHAPTERS): the drawdown curve gets its narrator — the shape
  // ledger owns the right column, so the presenter stands ON THE DATA
  // (Frame Quality Review §B1 — ON-THE-DATA pattern): inside the plot's
  // lower-left, in front of the curve he is narrating, scale 1.5 (the
  // premium 8-15% frame-area band), the declared plot contact keeping the
  // depth beat legal for the collision guard.
  // F-21 (audit): the narrator moves left (420 → 300) — at 420 his head sat
  // on the curve's peak zone and his forearm crossed the PEAK chip
  // (verified on sheet 3). At 300 the head rides above the curve's low
  // left flank and the point arc stops short of the peak annotation.
  // UPGRADE F-19: the 'rest' pass completes the far/rest split opened
  // before the lineChart — one figure, the curve passing behind his torso.
  // B2 MARKET-STANDARD FIX (review report B2 [P1] — NO PRESENTER IN THE
  // DATA CHAPTERS): the drawdown curve gets its narrator. M-1/M-4/U5
  // (premium review): he WALKS IN (real stride) to the curve's fallen end
  // and his palm SOLVES onto the trough point — the figure touches the
  // datum instead of floating mid-plot. The far/rest split stays: one
  // figure, the curve passing behind his torso, the trough touch drawn
  // over the chart.
  hostSmall(g, cx + cw * 0.78, 'pointR', 35, 300 + H * 0.44 + 6, 1.75, 0, 'aha', 1.4, 1, true, 0.4, // B1: off the 'early 2026' axis-label lane
    undefined, undefined,
    (() => {
      const trough = pts.reduce((a, b) => (b[1] < a[1] ? b : a), pts[0]);
      const vmin = Math.min(...pts.map((p) => p[1]));
      const vmax = Math.max(...pts.map((p) => p[1]));
      const pad = (vmax - vmin) * 0.18 || 1;
      const troughX = cx + trough[0] * cw;
      const troughY = cy + ch - ((trough[1] - (vmin - pad)) / (vmax - vmin + 2 * pad)) * ch;
      return { x: troughX - 14, y: Math.min(troughY + 16, 766), hand: 'palm', easeAt: 900 };
    })(),
    undefined, undefined, undefined, 'rest', 1100,
    undefined, undefined,
    (() => {
      const trough = pts.reduce((a, b) => (b[1] < a[1] ? b : a), pts[0]);
      const vmin = Math.min(...pts.map((p) => p[1]));
      const vmax = Math.max(...pts.map((p) => p[1]));
      const pad = (vmax - vmin) * 0.18 || 1;
      return { x: cx + trough[0] * cw, y: cy + ch - ((trough[1] - (vmin - pad)) / (vmax - vmin + 2 * pad)) * ch };
    })());
}

// ── exitTiles — the six gold tiles ───────────────────────────────────────────
// The cold open's promise and every chapter hand-off: six numbered ingot
// tiles, one per exit; each mode SPOTlights one tile and dims the rest.

const EXITS = [
  ['1', 'The 10b5-1 plan', 'the conveyor belt'],
  ['2', 'Exchange funds', 'the seven-year marriage'],
  ['3', 'Direct indexing', 'tax alpha'],
  ['4', 'Protective collars', 'the Cuban trade'],
  ['5', 'Charitable vehicles', 'the irreversible math'],
  ['6', 'Levered long/short', 'the family-office tool'],
];

export function exitTilesScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'gold');
  const mode = (s.mode as string) || 'all';
  const headP = clamp01(t / 500);
  if (headP > 0) {
    ctx.save();
    ctx.globalAlpha = headP;
    setFont(ctx, 44, 700, FONT_DISPLAY);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.fillText('THE SIX EXITS', 180, 190);
    // VFX-R2 U-2 (REPORT PART 4 UPGRADE 2 — THE HEADER-BAND GUARD): the
    // header declares itself to both registries — collision.registerFixed
    // (the QA guard flags any figure envelope that plates it) and the
    // keepout registry (the rig re-solves hands away from it). This is the
    // enforcement half of the F-02 fix; the staging half is the spot host's
    // certified 1.2 rig below. Benchmark: the repo's own collision-guard
    // doctrine — a defect class that ships once must be unshippable after.
    registerFixed('exitTiles:header', 160, 148, 420, 64);
    registerKeepOut(160, 148, 420, 64, 'exitTiles:header');
    ctx.restore();
    // UPGRADE U-05 (event cadence): a brand burst at the header on each
    // event pulse — the promise grid advances on long holds.
    if ((g.eventPulse ?? 0) > 0) sparkles(ctx, 300, 172, t, t - (g.eventPulse as number) * 900, { count: 6, radius: 80 });
  }

  const spot = mode.startsWith('spot-') ? Number(mode.slice(5)) : 0;
  const cols = 3, rows = 2;
  // B7 RE-SPEC (Frame Quality Review §B7): the promise grid now shares the
  // frame with its narrator — the gap tightens and the grid shifts right
  // to open a presenter column on the left.
  // U4 (Frame Quality Review — THE CAPTION BAND): row 2's tile bottom sat
  // at 810 and the spot host's feet band rode ~851 — both inside the
  // caption pill's band. The grid seats at y0 298 with a 32px row gap:
  // row-2 bottom = 750, and the spot host's feet+shadow band bottoms at
  // 784 — clear of CAPTION_ZONE_TOP (800) by the band's own height.
  // UPGRADE P9: tile 480 → 466, x0 340 → 300 — the old grid's right edge
  // (1852) had 68px of margin and transiently clipped ~29px under the
  // whip/drift camera. New right edge 1766: ≥35px margin at every
  // certified camera state.
  const tw = 466, th = 210, gapX = 34, gapY = 32;
  const x0 = 300;
  const y0 = 298;
  // UPGRADE F-20 (one title size across the grid): the six titles were
  // fit-shrunk per tile (40 → 30 floor), so 'Levered long/short' set a
  // third type size beside its neighbours. All six titles now share the
  // MINIMUM measured size — one consistent grid.
  let gridTitleSize = 40;
  {
    setFont(ctx, gridTitleSize, 700);
    for (let i = 0; i < 6; i++) {
      while (ctx.measureText(EXITS[i][1]).width > tw - 160 && gridTitleSize > 30) {
        gridTitleSize -= 1;
        setFont(ctx, gridTitleSize, 700);
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    const col = i % cols, row = Math.floor(i / cols);
    const x = x0 + col * (tw + gapX);
    const y = y0 + row * (th + gapY);
    const ap = clamp01((t - 150 - i * 130) / 550);
    if (ap <= 0) continue;
    // FIX F-11 (VFX review — GRID MUSH AT FEED SCALE): dim 0.45 -> 0.55 so
    // the five dimmed tiles keep their content instead of reading as gray
    // mush at 320px; FIX F-20 (THE CLEAN ASK): on the save-prompt beat the
    // whole grid dims to 0.3 so the bookmark chip owns the frame alone
    // (the report: "the ask deserves a clean frame").
    // F-8 (premium visual review — THE ENERGY PLUNGE): the save-prompt beat
    // dimmed every tile to 0.3 — the ask landed on a dark frame. The tiles
    // hold the lit-spot dim level (0.55) so the grid stays alive and the
    // bookmark chip still owns attention (it is the only saturated element).
    const dim = mode === 'save-prompt' ? 0.55 : (spot > 0 && spot !== i + 1 ? 0.55 : 1);
    const lit = (spot === i + 1 || mode === 'all');
    ctx.save();
    ctx.globalAlpha = ap * dim;
    // the tile: lift + 4% scale + gold border on spot — U11 (audit): the
    // lift alone was invisible at feed scale (verified on motion strip C);
    // the emphasis now reads as dim-others / grow-the-one.
    const lift = lit ? -8 : 0;
    if (lit) {
      ctx.save();
      ctx.translate(x + tw / 2, y + lift + th / 2);
      ctx.scale(1.04, 1.04);
      ctx.translate(-(x + tw / 2), -(y + lift + th / 2));
    }
    gildedCard(ctx, x, y + lift, tw, th, lit ? rgba(PALETTE.gold, 0.4) : undefined);
    // FIX F-01 (VFX review — THE HOST ON TILE 1): the tile plates registered
    // via card() are invisible to keepout.figureClearX (registerRect no-ops
    // with the QA guard off), so on the row-0 spot beats the resolver walked
    // right past the certified left lane and parked the narrator ON tile 1,
    // plating its title (probe-verified x=690 @ 63.5-67.0s). The plates join
    // the ALWAYS-ON keep-out registry here — the resolver now falls back to
    // the designed x0-150 lane on every spot index.
    registerKeepOut(x, y + lift, tw, th, 'exitTiles:tile' + i);
    // VFX-R2 F-11 (second half): dimmed tiles keep a gold hairline — the
    // spotlight dims the CONTENT, never the grid's silhouette.
    if (!lit) {
      ctx.strokeStyle = rgba(PALETTE.gold, 0.4);
      ctx.lineWidth = 1.5;
      roundRect(ctx, x + 1, y + lift + 1, tw - 2, th - 2, 18);
      ctx.stroke();
    }
    if (lit && spot === i + 1) {
      ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.85);
      ctx.lineWidth = 4;
      roundRect(ctx, x + 2, y + lift + 2, tw - 4, th - 4, 18);
      ctx.stroke();
    }
    // the numeral — serif gold
    goldNumeral(ctx, EXITS[i][0], x + 46, y + lift + 108, 108);
    setFont(ctx, gridTitleSize, 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    // B10 (visual audit — TILE-6 TITLE CLIP): the title fits by measured
    // shrink inside the tile — F-20 lifts the shrink to the GRID level so
    // every tile renders at the same size.
    ctx.fillText(EXITS[i][1], x + 140, y + lift + 92);
    // VFX-R3 FIX (V-05a — TILE BODY AT THE LABEL FLOOR): the tile subtitle
    // shipped at 30px (28 for long strings) — below the film's own 34px
    // LABEL_FLOOR and the first thing to dissolve at the 320px gate. The
    // subtitle now renders at 34px and MEASURES: only a string that
    // genuinely cannot fit the tile column steps to 30px, so five of six
    // tiles read at the floor and the longest never crowds.
    // Benchmark: the repo's own type ladder (LABEL_FLOOR 34) — taxonomy
    // text the viewer must read never sits under it at feed scale.
    setFont(ctx, 34, 400);
    ctx.fillStyle = PALETTE.inkSoft;
    if (ctx.measureText(EXITS[i][2]).width > tw - 160) setFont(ctx, 30, 400);
    ctx.fillText(EXITS[i][2], x + 140, y + lift + 142);
    // the ingot mark — bottom-right corner, clear of the titles
    // S14/U4: the film's ONE mark (the ingot) — the old film's K retires.
    drawIngot(ctx, x + tw - 46, y + lift + th - 42, 20, PALETTE.gold);
    if (lit) ctx.restore(); // close the 4% spot scale
    ctx.restore();
  }
  // B7 RE-SPEC: the six-exit promise gets its narrator — he grips the
  // first tile's edge (the contact solve) while the grid lands.
  // ON THE DATA + WALKS THE LINE (Frame Quality Review §3.3): on the spot
  // beats he WALKS the tile row to the spot tile and stands ON its bottom
  // edge — the tile edge IS the ground, the shadow seats on the tile mass,
  // parallax rides the tiles' plane. The walk window scales to the route.
  const spotTileX = x0 + ((spot - 1) % 3) * (tw + gapX);
  const spotTileRow = Math.floor((spot - 1) / 3);
  const spotTileBase = y0 + spotTileRow * (th + gapY) + th;
  // F-28 (audit): the spot host no longer stands INSIDE the spot tile —
  // at spotTileX+240 his torso plated the tile's own title for the whole
  // beat (verified on motion strip C). He stages at the tile's LEFT edge
  // minus his body envelope, feet on the tile row's baseline (still ON the
  // data plane), pointing AT the spot tile with the near arm.
  // F1 (visual audit Part 3 — THE NEIGHBOR TILE): for column-2/3 spot
  // tiles the old x = spotTileX-150 put the host's 330px envelope ~285px
  // INSIDE the neighbor tile, plating its title and ingot. Every spot now
  // stages in the CERTIFIED LEFT LANE (x0-150) — one lane, no neighbor
  // overlap at any spot index — and points AT the spot tile (the contact
  // grip stays for column-1 tiles, where the tile is within reach).
  const spotCol = (spot - 1) % 3;
  const spotStageX = Math.max(235, x0 - 110); // F4.3: the left lane floor 150→235 — at 150 the scarf/back-arm crossed the frame edge under camera drift (exitA 415.0s)
  const spotContact = spotCol === 0 && spot > 0
    ? { x: spotTileX - 16, y: spotTileBase - th * 0.55, hand: 'palm' as const, easeAt: 400 }
    : undefined;
  // UPGRADE F-20: on the promise beats (mode 'all' / 'save-prompt') the
  // narrator WALKS IN to his grip on tile 1 — the hold opens with motion,
  // not an arms-down mannequin (the E5 walk grammar, certified on the
  // chapter-door sites).
  hostSmall(g, spot > 0 ? spotStageX : 265, 'pointR', 45, // F4.3: promise-beat walk mark also off the edge lane
    spot > 0 ? spotTileBase : g.H * 0.66, spot > 0 ? 1.2 : 1.6, 0, 'aha', 1.4, 1,
    spot > 0 ? false : true, 0.4,
    // U-AUDIT S-13 (THE HAND ON THE NUMBER): the promise beat's contact
    // solved INSIDE tile 1 (x 345) — the mitten plated the tile's edge and
    // the fist covered tile 4's numeral. Both contacts move to the tile's
    // LEFT EDGE (x0-16): the hand grips the frame of the tile, the numeral
    // stays fully readable.
    undefined, undefined, spot > 0 ? spotContact : { x: x0 - 16, y: y0 + th * 0.5, hand: 'palm' as const, easeAt: 400 },
    undefined, undefined, undefined, undefined,
    spot > 0 ? 900 : (mode === 'all' || mode === 'save-prompt' ? 850 : undefined));
  if (mode === 'save-prompt') {
    const sp = clamp01((t - 400) / 600);
    if (sp > 0) {
      ctx.save();
      ctx.globalAlpha = sp;
      // S18 FIX (Visual QA report — THE PLATED ASK): the bookmark chip sat
      // at H*0.845 — inside the caption pill's band, where the karaoke pill
      // covered it (the beat's whole job hidden by its own caption). The
      // chip moves to the top chip row, under the scene header — the band
      // nothing else owns. F: the chip drops 30px — at 214 its plate top
      // (194) grazed the header's baseline (190); at 244 the plate clears
      // the header's descenders and stays above the tile grid (298).
      chip(ctx, 'BOOKMARK — THE FRAMEWORK LANDS AT THE END', W / 2 - 430, 244, { size: 34, bg: PALETTE.goldWash, fg: PALETTE.goldDeep, border: rgba(PALETTE.gold, 0.6) });
      ctx.restore();
    }
  }
}

// ── srcCite — the standalone source / disclaimer beat ────────────────────────
export function srcCiteScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'neutral');
  const ap = clamp01(t / 600);
  const source = (s.source as string) || 'SOURCES LINKED BELOW';
  const detail = (s.detail as string) || '';
  ctx.save();
  ctx.globalAlpha = ap;
  // the gilded citation bar
  const bw = Math.min(W * 0.78, 1420);
  const bx = (W - bw) / 2;
  // U4 (Frame Quality Review — THE CAPTION BAND): the pillar foot lines
  // printed at y 842 — inside the caption band on 2-row-pill beats. The
  // citation card compresses (290 → 240) and lifts (by H*0.36 → H*0.33);
  // the pillar row rises (690 → 640) so its foot baseline lands at 788 —
  // 12px above the band with every row inside its own card.
  const by = H * 0.33;
  // C8: the card grows to hold the wrapped source line (C3's wrap path
  // can carry it to a second line) + the detail and kicker rows.
  // C1 RE-SPEC: the big citation card compresses (344 -> 260) so the
  // three source cards seat below it — one dense trust frame.
  gildedCard(ctx, bx, by, bw, 240, rgba(PALETTE.gold, 0.28));
  // the ingot seal
  drawIngot(ctx, bx + 110, by + 92, 48, PALETTE.gold);
  // V23/S21 FIX (Visual QA report — THE FLOOR CLAMP): the source line
  // fit-shrank below the film's own 40px floor (the runtime logged the
  // clamp) and then wrapped mid-word. The line now WRAPS at 44px through
  // the measured wrap path — two clean lines, floor intact, no clamp log.
  setFont(ctx, 44, 700, FONT_DISPLAY);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  const srcLinesArr = wrapText(ctx, source, bw - 320, 44, 700).slice(0, 2);
  const srcLines = srcLinesArr.length;
  srcLinesArr.forEach((ln, i) => ctx.fillText(ln, bx + 220, by + 92 + i * 52));
  // F5 (review report F5 [P1] — SRC CITE REPEATS ITS OWN SENTENCE): the
  // co-deal beat's detail prop says "every claim carries its source on
  // screen" and the hardcoded gold kicker says "EVERY NUMBER CARRIES ITS
  // SOURCE ON SCREEN" — the same sentence with one word swapped, printed
  // twice on one card (verified at two timestamps, "a template error").
  // The card's designed element is the gold kicker; when the detail line
  // is the same sentence (token-overlap ≥ 70%), the detail yields — the
  // card reads its sentence once.
  const goldLine = 'EVERY NUMBER CARRIES ITS SOURCE ON SCREEN';
  const toks = (v: string): Set<string> =>
    new Set(v.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  const dt = toks(detail), gt = toks(goldLine);
  let overlap = 0;
  dt.forEach((tk) => { if (gt.has(tk)) overlap++; });
  const sameSentence = detail.length > 0 && overlap / Math.max(1, dt.size) >= 0.7;
  // C8: the rows below the source step DOWN when the source wrapped —
  // no row of the ledger ever prints through another.
  const detailY = by + (srcLines === 2 ? 190 : 156);
  setFont(ctx, 34, 400);
  ctx.fillStyle = PALETTE.inkSoft;
  if (!sameSentence) {
    // F19 (Part 2 — THE RAW DETAIL LINE): s.detail printed RAW at 34px — a
    // long detail ran past the card's right edge mid-word. It fit-shrinks
    // inside the card's own width (34 -> READING_FLOOR), the same law the
    // source line above uses. Benchmark: no fillText ships without a fit
    // check on a measured card (Part 2 F19).
    let dSize = 34;
    // F-26 / U6 (premium visual review — THE MUSH LAYER): the detail line
    // shrink-stopped at 26px — the source ledger's explanation layer was
    // the frame's least readable text at 320px. The floor rises to 30px;
    // overflow wraps to a second 30px line instead of shrinking further.
    while (ctx.measureText(detail).width > bw - 320 && dSize > 30) {
      dSize -= 2;
      setFont(ctx, dSize, 400);
    }
    ctx.fillText(detail, bx + 220, detailY);
  }
  setFont(ctx, 28, 600);
  // F-4: reading-size gold moves to the goldText token (4.8:1 on paper)
  ctx.fillStyle = PALETTE.goldText;
  ctx.fillText(goldLine, bx + 220, detailY + (sameSentence ? 0 : 44));
  // C8 MARKET-STANDARD FIX (review report C8 [P1] — THE SOURCE BEAT IS
  // ~75% EMPTY CANVAS): the citation card stops floating in beige — the
  // beat becomes the source ledger: a kicker above the card and the
  // three source pillars below it. The vertical bands all carry a job.
  // C1 RE-SPEC (Frame Quality Review §C1 — THE TRUST BEAT IS THE DENSEST):
  // the pillar chips become THREE REAL SOURCE CARDS, each printing its
  // first citation line — the researched channel's trust beat earns its
  // density with the sources themselves on screen. The big card lifts and
  // compresses; the cards seat in the band above the caption pill.
  setFont(ctx, 30, 700);
  ctx.fillStyle = PALETTE.goldDeep;
  ctx.textAlign = 'center';
  ctx.fillText('THE DATA DESK — SOURCE LEDGER', W / 2, by - 52);
  ctx.textAlign = 'left';
  // F-07 (QC report — SUB-FLOOR TEXT ON THE TRUST BEAT): the fit-shrink
  // floors sat at 26/26/22 — under the film's own label floor. The strings
  // shorten to what the card holds at 34/34/28 and the shrink floors rise
  // (heading 30 / body 28 / foot 26): nothing on the source ledger prints
  // below 26px, and the headings hold the 34px register.
  // Benchmark: TOKENS.type floors (Part 3 U-11) — the report's own ladder.
  const srcCards: Array<[string, string, string]> = [
    ['IRC §1(h) · §1411', 'long-term gains 0–20%', '+ the 3.8% NIIT surtax'], // panel round 1: no orphan word wrap
    ['CA FTB · NY DTF', 'California tops out at 13.3%', 'New York adds 10.9% federal'],
    ['J.P. MORGAN GUIDE', 'the 2-in-3 underperformance base rate', 'July 2025 edition'],
  ];
  // iterate 2 (independent review): the chip footnotes cleared the frame
  // edge but their third line sat under the 2-row caption pill (top 816).
  // The row lifts to 584: footnotes end ~756, 60px above the pill.
  const scW = 510, scH = 160, scY = 584;
  // F4.1/B3: the card height is ADAPTIVE — a two-line body grows its card
  // by one body line so the foot line never collides with the body's
  // descenders (frame-verified text-on-text at 101.0s before this fix).
  const bodySizes = srcCards.map((cd) => {
    ctx.save();
    let b = 34;
    setFont(ctx, b, 600);
    while (wrapText(ctx, cd[1], scW - 56, b, 600).length > 2 && b > 28) {
      b -= 2;
      setFont(ctx, b, 600);
    }
    const lines = wrapText(ctx, cd[1], scW - 56, b, 600).slice(0, 2);
    ctx.restore();
    return { b, lines };
  });
  srcCards.forEach((cd, i) => {
    const cp8 = clamp01((t - 400 - i * 180) / 500);
    if (cp8 <= 0) return;
    const bodyLines = bodySizes[i].lines;
    const bSize = bodySizes[i].b;
    const scH2 = scH + (bodyLines.length - 1) * 36;
    ctx.save();
    ctx.globalAlpha = cp8;
    ctx.translate(0, (1 - easeOutCubic(cp8)) * 14);
    // UPGRADE P8: fixed x=220 left-anchor left only ~37px of worst-case
    // camera margin — hot camera states (reaction 1.20 cap) clipped the
    // first chip's text off the left edge. Row centers: 150px margins both
    // sides.
    // UPGRADE P8 iterate (independent review): the centered row put chip 1
    // UNDER the srcCite host (x=110, envelope to ~230). The row anchors at
    // 310 — clear of the presenter, 90px right margin — and the chips
    // narrow to 480 to keep all three inside the frame.
    const scx = 260 + i * (scW + 30);
    gildedCard(ctx, scx, scY, scW, scH2, rgba(PALETTE.gold, 0.22));
    registerRect('srcCite:card' + i, scx, scY, scW, scH2);
    // D14/R1 (visual audit — THE CITATION WALL SWEEPS): a gold highlight
    // walks the three cards on a 2.5s clock — the trust beat's mid-hold
    // event (pace gate: highlight row A/B/C), and the caption's "every
    // number carries its source" reads row by row instead of as wallpaper.
    const active = Math.floor(t / 2500) % srcCards.length;
    if (i === active && t > 1200) {
      // F-13 iterate (panel FAIL): a 6px sine-damped lift read as ZERO on
      // static frames. The active card now holds a SETTLED 10px lift with a
      // 4px breath on top — the raise is unmistakable at any sampled t, and
      // the sweep starts at 1.2s so mid-hold samples catch it.
      // Benchmark: the novelty clock (Part 3 U-12) — one visible event per
      // window, legible on stills.
      ctx.translate(0, -10 - 4 * Math.sin(t / 470));
      ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
      ctx.lineWidth = 3.5;
      roundRect(ctx, scx - 5, scY - 5, scW + 10, scH2 + 10, 18);
      ctx.stroke();
    }
    // V23 FIX (Visual QA report — PILLARS BELOW THE FILM'S OWN FLOOR): the
    // pillar text printed at 24/20px against the declared 34px label floor.
    // Title 28 display serif, body 26 (wrapped), foot 22 — the trust beat
    // stops violating the type system it sells.
    // P2-1 (upgrade report — TYPE-FLOOR LITERACY): 28/26/22 still sat under
    // the film's own 34/40 floors on the trust beat. The cards widen and
    // grow (480×145 → 520×170) and the register steps to 34/34/28 — every
    // string on the source ledger clears LABEL_FLOOR.
    // P2-1 iterate (panel F-16): the 34px heading overflowed the grown
    // cards ("…GUIDE TO THE MAR"). Fit-shrink per card (34 -> 26 floor)
    // inside the card's own width — every heading completes.
    let hSize = 34;
    setFont(ctx, hSize, 700, FONT_DISPLAY);
    while (ctx.measureText(cd[0]).width > scW - 96 && hSize > 30) { // F-07: heading floor 26 -> 30 (TOKENS.type.sub+) — the trust beat's titles hold a display register
      hSize -= 2;
      setFont(ctx, hSize, 700, FONT_DISPLAY);
    }
    // F-4: pillar headers are reading-size gold — goldText (4.9:1)
    ctx.fillStyle = PALETTE.goldText;
    ctx.fillText(cd[0], scx + 28, scY + 42);
    ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(scx + 28, scY + 58);
    ctx.lineTo(scx + scW - 28, scY + 58);
    ctx.stroke();
    // P2-1 iterate 3 (panel F-16): the longest body dropped its last word
    // at 34px (the third wrap line was sliced). The body fit-shrinks until
    // the COMPLETE string wraps into the card's two lines (34 -> 26 floor).
    ctx.fillStyle = PALETTE.ink;
    bodyLines
      .forEach((ln, li) => ctx.fillText(ln, scx + 28, scY + 92 + li * 34));
    // P2-1 iterate 2 (panel F-16): the foot completes at ONE line by
    // fit-shrinking (28 -> 22 floor) inside the seal's left bound — no
    // clipped tails, no second line.
    // U-AUDIT P12 (visual audit Part 3): at the 22px floor the longest foot
    // ("Guide to The Markets — July 2025 data", ~400px) still overflowed
    // the 340px box and its tail clipped at the card edge. The foot's box
    // widens to the ingot's own left bound (scW-96) — the seal sits at
    // scW-68, so the text and the mark no longer share pixels.
    let fSize = 30;
    setFont(ctx, fSize, 400);
    while (ctx.measureText(cd[2]).width > scW - 96 && fSize > 30) { // FIX F-19: the foot's floor rises to 30 — the film's smallest reading text holds the label floor (Kurzgesagt label-legibility rule); the strings fit at 30 in the 520px cards
      fSize -= 2;
      setFont(ctx, fSize, 400);
    }
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(cd[2], scx + 28, scY + 92 + bodyLines.length * 34 + 24);
    // the ingot seal — bottom-right, the film's mark on its sources
    // UPGRADE F-21: 17 → 24px — at 17 the seal rendered as a decorative dot
    // with no readable form; 24 keeps the mark's trapezoid legible at feed.
    drawIngot(ctx, scx + scW - 44, scY + scH - 26, 24, PALETTE.gold);
    ctx.restore();
  });
  // B7 RE-SPEC (Frame Quality Review §B7): the trust beat carries its
  // narrator — he grips the source ledger's left edge (the contact
  // solve), the figure the retention contract promises.
  // F-07 + F-13 iterate (panel): the B7 grip verb failed three stagings —
  // each contact solve bulged the elbow onto the ledger's own text column
  // (the lifted card brought the text INTO the arm zone). The beat reverts
  // to the present register with NO contact solve: the presenter offers the
  // ledger, the lane resolver certifies his envelope against the cards'
  // reading rects, and every glyph stays readable. Benchmark: the film's
  // own law — no gesture may cost a label (Part 2 F39's final form).
  hostSmall(g, hostXInFrame(110, 1.5), 'present', 44, g.H * 0.66, 1.5, 0, 'aha', 1.4, 1, true, 0.4);
  ctx.restore();
}

// ── distBars — the J.P. Morgan outcome distribution ──────────────────────────
export function distBarsScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'down');
  title(g, (s.title as string) || 'The base rates');
  srcChip(g);
  const mode = (s.mode as string) || 'intro';
  const rows = [
    { label: 'underperformed the index', value: 66, tone: 'muted', big: '2/3' },
    { label: 'catastrophic loss — −70%+, never recovered', value: 40, tone: 'down', big: '40%' },
    { label: 'the 2024 update, through 2020', value: 44, tone: 'down', big: '44%' },
  ];
  const idx = mode === 'bar-1' ? 0 : mode === 'bar-2' ? 1 : mode === 'bar-3' ? 2 : -1;
  const showCount = idx < 0 ? 0 : idx + 1;
  const bx = 190, bw = W - 700;
  // ON THE DATA (Frame Quality Review §3.3 — THE HOST STANDS ON THE BAR):
  // the 40% bar's tip x/y — the host's ground IS the bar.
  // U-AUDIT S-01 / U1a (LABELS OVER FILLS): the shipped geometry (130px
  // bars at a 160px pitch) left a 30px inter-row gap — smaller than any
  // readable label — so the 40%-row's wrapped label printed OVER the green
  // 2/3 bar and the red row shipped with no readable label. The band
  // re-geometry: 118px bars at a 178px pitch (60px gaps), labels as ONE
  // 28px line fully ABOVE each bar (never on a fill), the serif numerals
  // in their right-aligned column. Everything the frame says, readable.
  const bar40X = bx + 330 + (bw - 330) * 0.4;
  // the stand ground = the row's BASELINE (the bar's base line) — from the
  // bar's top edge the 1.6 rig's head grazed the headline band; the row
  // baseline keeps the ON-THE-DATA stance and the title's air.
  const bar40Y = H * 0.295 + 178 + 118;
  // P0-2 (upgrade report — TEXT-PLATING COLLISIONS): at the fill tip the
  // 1.85 rig's head and torso plated BOTH row labels and the 2/3 numeral
  // zone (verified on the BEFORE render). The bar-2 presenter moves to the
  // certified right-column lane between the labels' measured extents and
  // the numeral column — his palm lands ON the row's track beside the 40%
  // numeral (the contact verb survives; the labels survive with him).
  // UPGRADE U5 (lane law): the 40%-beat presenter stages in the quiet left
  // lane on the rows' baseline — beside the data, never on it.
  const bar2HostX = 96;
  // U1 (Frame Quality Review — the D1 fix, verified on BEFORE_distBars-40pct):
  // the bar-2 presenter's head apex grazed the scene-title band (the head
  // plated "J.P. Morgan"). His ground drops to the room floor (H*0.68) —
  // head apex ≈ H*0.68 - 250*1.85 ≈ 272 clears the title band's bottom
  // (246) with air — and the lane steps right of the label column's left
  // edge. The contact verb survives (the reach gate closes the residual).
  const bar2HostGround = H * 0.68;
  // ON THE DATA split draw, pass 1 (FAR): shadow + far limbs reassemble
  // BEHIND the 40% row — the bars then draw over the body core. No palm
  // contact here: the bar surface runs at his knees, so the stance reads
  // through the point along the row (the reach gate audits every chain).
  if (mode === 'bar-2') {
    // F-14 (QC report — THE FALLING LEAN): the 1.85 pointR solve against an
    // out-of-reach fill tip stretched the body into a falling diagonal. The
    // staging drops to the present register (bent arm, upright torso) at a
    // 1.6 rig — the balance read of a presenter, not a falling stick.
    // Benchmark: rigging/weight (report criterion 3) + the 1.6 side-host band.
    hostSmall(g, bar2HostX + 54, 'present', 32, bar2HostGround, 1.6, 0, 'aha', 1.4, 1, false, 0.4,
      undefined, undefined, undefined, 'right', undefined, undefined, 'far');
  }
  for (let i = 0; i < showCount; i++) {
    const r = rows[i];
    const bp = clamp01((t - 300 - i * 350) / 800);
    if (bp <= 0) continue;
    // C8 MARKET-STANDARD FIX (review report C8 [P1] — THE DISTRIBUTION
    // FRAME IS ~60% EMPTY): the bar band scales into the frame.
    // U-AUDIT S-01: bars 118px at a 178px pitch — the 60px inter-row gap
    // owns each row's label, so no label can ever touch the row above.
    const y = H * 0.295 + i * 178;
    const tone = TONE(r.tone);
    ctx.save();
    ctx.globalAlpha = bp;
    // U-AUDIT U5 (THE HERO EVENT): the row re-settles (an 8px lift on the
    // pulse envelope) on the director's event pulse — the chart visibly
    // advances inside long holds, not only at beat seams.
    const evD = g.eventPulse ?? 0;
    if (evD > 0) ctx.translate(0, -8 * easeOutCubic(evD));
    // the label sits ABOVE its bar — no label/numeral collisions
    // U-AUDIT S-01: ONE measured 28px line per label (the longest label
    // measures ~620px, inside the 890px track width) — no wrap, no
    // descent into the row above, the 40% row's label always readable.
    setFont(ctx, 28, 600);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.textAlign = 'left';
    ctx.fillText(r.label, bx + 330, y - 14);
    // track
    ctx.fillStyle = PALETTE.track;
    roundRect(ctx, bx + 330, y, bw - 330, 118, 24);
    ctx.fill();
    // fill — D4 MARKET-STANDARD FIX (review report D4 [P2]): the verdict
    // bars print in the VIVID tone at fill scale — the film's strongest
    // color moment belongs to the frame that carries the number.
    ctx.fillStyle = tone.vivid ?? tone.main;
    roundRect(ctx, bx + 330, y, (bw - 330) * (r.value / 100), 118, 24);
    ctx.fill();
    // U-AUDIT U7 (THE OVERLAP GATE): the fill and its label join the
    // collision registry — the gate asserts no reading text ever ships
    // over a bar fill it does not own (the S-01 class).
    registerRect(`distBars:fill${i}`, bx + 330, y, (bw - 330) * (r.value / 100), 118);
    registerText(`distBars:fill${i}#label`, bx + 330, y - 44, Math.min(ctx.measureText(r.label).width, bw - 330), 30);
    // serif numeral — V4 FIX (Visual QA report — THE NUMERAL ON THE FILL):
    // the numerals own a CONSISTENT COLUMN right-aligned at the track's
    // right edge — outside every fill, one reading position. The landing
    // is still a registered event (landPulse pop + ring at the cap).
    const land = landPulse(t - (300 + i * 350 + 800), 66, 160);
    setFont(ctx, Math.round(96 * (1 + 0.10 * land)), 700, FONT_DISPLAY);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'right';
    ctx.fillText(r.big, bx + bw + 24, y + 84);
    ctx.restore();
    if (bp >= 1 && i === showCount - 1) impactRing(ctx, bx + 330 + (bw - 330) * (r.value / 100), y + 59, t, 300 + i * 350 + 800);
  }
  if (mode === 'intro') {
    const ip = clamp01((t - 300) / 600);
    if (ip > 0) {
      ctx.save();
      ctx.globalAlpha = ip;
      setFont(ctx, 44, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'left';
      ctx.fillText('Two findings, forty years of data, every Russell 3000 entrant.', 190, H * 0.32);
      ctx.restore();
    }
  }

  // B2 MARKET-STANDARD FIX (review report B2 [P1] — NO PRESENTER IN THE
  // DATA CHAPTERS): the base-rate bars get their narrator. 2.1 (review
  // report §2.1): on the 40% beat he steps to the row and the contact
  // solve lands the fingertip on the fill's edge at the impactRing beat —
  // the presenter physically touches the 40%.
  if (mode === 'bar-2') {
    // P0-2: the rest pass carries the contact verb — the palm solves onto
    // the row's track beside the 40% numeral (within 90% reach), the head
    // and gesture aimed at the verdict column.
    // U1: same lane + ground as the far pass — the pair reassembles one figure.
    hostSmall(g, bar2HostX + 54, 'present', 32, bar2HostGround, 1.6, 0, 'aha', 1.4, 1, false, 0.4,
      // F-14 FIX (VFX review — THE FALLING LEAN): the old target sat at the
      // fill's tip (bar40X-60, ~800px from the shoulder at the 1.6 rig) —
      // 3x out of reach, so the IK straightened and the torso fell forward.
      // The contact moves to the 40% row's NEAR EDGE (bx+30, bar40Y-30,
      // ~190px — inside the 1.15x reach circle): the palm still touches the
      // row it narrates, the torso stays upright (the U-3 clamp backstops
      // every other call site).
      undefined, undefined, { x: bx + 30, y: bar40Y - 30, hand: 'palm' }, 'right', undefined, undefined, 'rest',
      undefined, undefined, undefined,
      // VFX-R3 (V-06/U-04): the palm touches the row, the eyes commit to
      // the 40% verdict the row carries — one presenter aimed at one datum.
      { x: bx + bw + 24, y: H * 0.295 + 178 + 84 });
  } else {
    // U1 (D1 fix): the intro/bar-1/bar-3 presenter's ground raises to the
    // report's H*0.72 — head apex ≈ 778-462 ≈ 316, fully clear of the
    // title band (170-246); the walk-in lane resolves through figureClearX.
    // VFX-R3 FIX (V-06 — THE POINT THAT STOPS SHORT / U-04 GAZE LAW): the
    // bar-1/bar-3 presenter pointed right with his eyes on the camera —
    // the gesture landed in dead space beside the bar and the verdict
    // numeral it names. The head and pupils now COMMIT to the row's own
    // verdict numeral (the serif figure the beat is about) via the new
    // hostSmall gazeAt passthrough — the presenter presents AT the data.
    // Benchmark: presenter eyeline = the datum (Modern MBA / premium
    // explainer staging); the film's own U10 gaze choreography.
    const gazeRowY = (idx >= 0 ? H * 0.295 + idx * 178 : H * 0.295) + 84;
    hostSmall(g, 110, 'pointR', 32, g.H * 0.72, 1.85, 0, 'aha', 1.4, 1, true, 0.4,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      mode === 'intro' ? 850 : undefined,
      undefined, undefined, { x: bx + bw + 24, y: gazeRowY });
  }
}

// ── taxStack — the $3.7M bill, line by line ──────────────────────────────────
export function taxStackScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'gold');
  title(g, (s.title as string) || 'The bill, line by line');
  srcChip(g);
  const mode = (s.mode as string) || 'row-1';
  const rows = [
    { label: 'Federal long-term capital gains', pct: 20, tone: 'down' },
    { label: 'Net investment income tax', pct: 3.8, tone: 'down' },
    { label: 'California state', pct: 13.3, tone: 'down' },
  ];
  // R2 (visual audit — THE SHOT CLOCK ON THE EVIDENCED HOLD): the long row-1
  // beat (18.8s synthetic / ~27s voiced) no longer renders one static stack.
  // Row 2 physically joins when the narration names it ("...net investment
  // income tax"), the dollar translation lands at 6s, and the presenter
  // changes pose every 4s — every window ≤ 2.5s (scripts/pace-audit.mjs).
  const longHold = (g.d || 0) > 9000;
  const row2JoinMs = 15000;
  const show = mode === 'row-1'
    ? (longHold && g.beatT >= row2JoinMs ? 2 : 1)
    : mode === 'row-2' ? 2 : 3;
  const totalMode = mode === 'total';
  const bx = 265, bw = W - 835; // F4.6: bar band one lane right — the presenter's head/arm clear the bar's left edge with air
  // VFX-R3 FIX (V-07 — THE SETTLED BILL HOLDS STILL): after the rows land,
  // long holds advanced only through grain and captions (2s-diff 2.07 —
  // the flattest span in ch1). The stack now joins the film's own event
  // grammar (the distBars U5 settle-lift): the bill rises 6px on the
  // director's ~3.8s event pulse and the newest row stamps one gold ring —
  // the hold visibly advances without touching the data.
  // Benchmark: the repo's cadence doctrine (cadence.ts, the ~3.8s pulse)
  // + the MrBeast/Mario Joos motion rule the report cites.
  const evLift = g.eventPulse ?? 0;
  const y0 = totalMode ? H * 0.235 : H * 0.30;
  const span = totalMode ? H * 0.22 : H * 0.30;
  let acc = 0;
  for (let i = 0; i < show; i++) {
    const r = rows[i];
    const bp = clamp01((t - 350 - i * 400) / 750);
    if (bp <= 0) continue;
    const y = y0 + acc;
    const hgt = (r.pct / 40) * span;
    ctx.save();
    ctx.globalAlpha = bp;
    if (evLift > 0) ctx.translate(0, -6 * easeOutCubic(evLift));
    // UPGRADE F-05 (data chroma): the tax stack joins the film's committed
    // vivid fill register (same rule distBars and barRow already use) — the
    // bill's rows are the frame's data mass and keep their chroma under the
    // platform transcode.
    ctx.fillStyle = rgba(TONE(r.tone).vivid ?? TONE(r.tone).main, 0.85 - i * 0.12);
    roundRect(ctx, bx, y, bw, hgt, 18);
    ctx.fill();
    // the % numeral rides INSIDE when the bar is tall enough, otherwise
    // just right of it; the label sits above-right in the quiet zone
    setFont(ctx, 40, 700);
    ctx.fillStyle = PALETTE.white;
    ctx.textAlign = 'left';
    if (hgt >= 64) {
      // C-08 (Frame Quality Review — NOTHING PRINTED THROUGH THE HOST):
      // the counting host's torso lane ends at x 247; the label inset was
      // 130 — the HELD CARD prop still reached ~330 and plated the label's
      // first glyphs ("…ederal") in the audit frames. The inset moves to
      // 240 (x 430), clear of the held card's full envelope.
      const labelTxt = `${r.label}  ·  ${r.pct}%`;
      ctx.fillText(labelTxt, bx + 240, y + hgt / 2 + 14);
      // U1: the row label joins the reading registry — the render-path lane
      // resolver (keepout.figureClearX) now protects it, not just the guard.
      registerText(`taxStack:row${i}#label`, bx + 240, y + hgt / 2 - 16, Math.min(ctx.measureText(labelTxt).width, bw - 240), 44);
    } else {
      ctx.fillStyle = PALETTE.inkSoft;
      // F-16 (QC report — THIN-ROW LABELS AT THE FEED EDGE): 30px sat under
      // the film's label floor; TOKENS.type.label (34) is the register the
      // report's token ladder names (Part 3 U-11).
      setFont(ctx, TOKENS.type.label, 600);
      ctx.textAlign = 'right';
      const labelTxt = `${r.label}  ·  ${r.pct}%`;
      ctx.fillText(labelTxt, bx + bw, y - 12);
      registerText(`taxStack:row${i}#label`, bx + bw - Math.min(ctx.measureText(labelTxt).width, 700), y - 42, Math.min(ctx.measureText(labelTxt).width, 700), 40);
      ctx.textAlign = 'left';
    }
    // F-09 (fix loop — THE NUMBER LIVES WITH THE WEIGHT): once a row has
    // landed, its dollar value prints INSIDE its own slab (second line,
    // clear of the label) — weight and number merge in one object; the
    // side ledger keeps the running total.
    if (bp >= 1 && hgt >= 110) {
      const dollars = ['$2.00M', '$380K', '$1.33M'][i];
      setFont(ctx, 34, 700, FONT_DISPLAY);
      ctx.fillStyle = rgba(PALETTE.white, 0.92);
      ctx.textAlign = 'left';
      ctx.fillText(dollars, bx + 240, y + hgt / 2 + 58);
    }
    ctx.restore();
    acc += hgt + 16;
  }
  // VFX-R3 (V-07): the pulse's stamp — one gold ring at the stack's crown.
  if (evLift > 0) impactRing(ctx, bx + bw - 40, y0 + 26, t, t - evLift * 500);
  // E1/E4 MARKET-STANDARD FIX (review report E1 [P0] — "lockup is ONE gold
  // bar in a cream field"; E4 [P2] — fund every scene to the exitTiles
  // standard): the stack owned x 190-1350 and the right third was empty.
  // The ledger card translates every layer to DOLLARS on the $10M
  // position, totals it, and carries the fund-route benchmark ghost —
  // information, not decoration, in every third of the frame.
  const lw = 430, lx = W - lw - 80, ly = H * 0.235;
  // S5 (visual audit — THE NO-TRUNCATION RULE): the labels carry their own
  // percentages inside the bars already, so the card's label column drops
  // the duplicated "· 20%" suffixes that forced the ellipsis path
  // ("Federal LTC…", "TOTAL AT S…"). Full words always ship.
  ledgerCard(ctx, lx, ly, lw, 96 + show * 58 + 76, 'THE LEDGER — ON $10M', [
    ...([
      { label: 'Federal LTCG', value: '$2.00M', tone: 'down' as const },
      { label: 'NIIT', value: '$380K', tone: 'down' as const },
      { label: 'California', value: '$1.33M', tone: 'down' as const },
    ].slice(0, show)),
    { label: 'TOTAL AT SALE', value: ['$2.00M', '$2.38M', '$3.71M'][show - 1], tone: 'gold' as const },
  ], t, 520, 'the fund route defers every line of it',
  // U9: the bill's ledger re-rows at the hold's seam (the counting beats
  // carry a visible mid-group event)
  seamArrival(String(g.s.sceneKey || 'c1-tax'), g.d, Number.POSITIVE_INFINITY));
  if (mode === 'row-2') {
    const cp = clamp01((t - 1200) / 600);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      // S-05/U5 (Frame Quality Review): the chip anchored at bx+bw (1350)
      // extended ~430px right — slicing the ledger card's left edge (1410).
      // It now sits below the counted stack in the quiet left band (260,
      // 557): clear of the host lane, the third bar and the ledger.
      chip(ctx, '23.8% before the state', bx + 70, y0 + 233, { size: 34, bg: PALETTE.white, fg: PALETTE.inkSoft });
      ctx.restore();
    }
    // R2 sub-event: the California dollar translation lands at 6s, on the
    // narration ("In California, call it thirty-seven") — the mid-hold
    // picture advances (pace gate event, declared in script-data).
    if (longHold && g.beatT >= 6000) {
      const gp = clamp01((g.beatT - 6000) / 600);
      ctx.save();
      ctx.globalAlpha = gp * 0.9;
      ctx.translate(0, (1 - easeOutCubic(gp)) * 14);
      goldNumeral(ctx, '$1,330,000', bx + 110, y0 + 233 + 56, 56, 1, 'left');
      ctx.restore();
    }
  }
  // R2 sub-event on the long row-1 hold: the federal dollar translation
  // lands at 6s INSIDE row 1's own band (cream on the oxblood fill, right
  // side — clear of the label column and the ledger) and the NIIT row joins
  // at 15s (declared in script-data).
  if (mode === 'row-1' && longHold) {
    // the ghost retires when row 2 joins — the ledger card carries the
    // dollars from there (two sources printing one number read as clutter
    // in the AFTER check).
    if (g.beatT >= 6000 && g.beatT < row2JoinMs) {
      const gp = clamp01((g.beatT - 6000) / 600);
      ctx.save();
      ctx.globalAlpha = gp * 0.92;
      ctx.translate(0, (1 - easeOutCubic(gp)) * 14);
      // cream inside the oxblood fill — the same register as the row's own
      // % label (gold-on-red fails contrast at feed scale)
      setFont(ctx, 56, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.white;
      ctx.textAlign = 'right';
      ctx.fillText('$2,000,000', bx + bw - 60, y0 + 130);
      ctx.restore();
    }
    if (g.beatT >= 17000) {
      const cp2 = clamp01((g.beatT - 17000) / 500);
      if (cp2 > 0) chip(ctx, '+3.8% NIIT joins the bill', bx + 70, y0 + 233, { size: 34, bg: PALETTE.white, fg: PALETTE.inkSoft });
    }
  }
  if (mode === 'total') {
    const tp = clamp01(t / 700);
    const sx = microShake(t, 700, 8);
    ctx.save();
    ctx.globalAlpha = tp;
    ctx.translate(sx.dx, sx.dy);
    // G3 (premium review — ANTICIPATION + FOLLOW-THROUGH ON REVEALS): the
    // verdict plate lands with an overshoot-settle arc (easeOutBack 0.94 →
    // 1.05 → 1.0 over 900ms) instead of a linear fade — the card arrives
    // as a physical object, the film's cheapest prestige cue.
    const os = 0.94 + 0.11 * easeOutBack(clamp01(t / 900)) - 0.05 * clamp01((t - 900) / 350);
    ctx.translate(W / 2, H * 0.515 + 100);
    ctx.scale(os, os);
    ctx.translate(-W / 2, -(H * 0.515 + 100));
    const cwid = 760;
    gildedCard(ctx, W / 2 - cwid / 2, H * 0.515, cwid, 200, rgba(PALETTE.gold, 0.45));
    // R2 (visual audit — THE COUNT-UP LANDS ON TIME): the verdict numeral
    // counts 0 → $3,700,000 over 0.35-1.45s and settles with the existing
    // ring + sparkles — the number arrives as an event, not a fade.
    const cu = easeOutCubic(clamp01((t - 350) / 1100));
    goldNumeral(ctx, '$' + Math.round(3700000 * cu).toLocaleString('en-US'), W / 2, H * 0.515 + 104, 96, 1, 'center');
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.textAlign = 'center';
    // U12 (Frame Quality Review): the 50-char subtitle at 34px measured
    // ~850px — 45px past the 760px card on each side (the '$3.7M' card's
    // left edge clipped it). fitText shrinks it inside the card's width.
    fitText(ctx, 'out the door — on $10M, near-zero basis', W / 2, H * 0.515 + 164, 760 - 48, 34, 600, FONT_UI, PALETTE.inkSoft); // UPGRADE U-07 (F-23): string shortened to clear the 34px floor without wrapping
    ctx.restore();
    impactRing(ctx, W / 2, H * 0.515 + 100, t, 700);
    // F-16 (QC report — THE PAYOFF CLIPPED BY ITS OWN FURNITURE): the burst
    // origin sat beside the ledger card's left edge — under camera pushes the
    // sparks clipped into it. The burst now crowns the verdict card from
    // ABOVE (clear of the ledger column and the numeral).
    if (tp >= 1) sparkles(ctx, W / 2, H * 0.515 - 40, t, 700, { count: 8, radius: 90 });
    // V7: the host stages just right of the verdict card (see the else
    // branch below — one presenter, palm on the card's edge, nothing
    // printed through the numeral). The card registers as his allowed
    // overlap here.
    declareHostContact('card@580,556');
  }

  // B2 MARKET-STANDARD FIX (review report B2 [P1] — NO PRESENTER IN THE
  // DATA CHAPTERS): the bill's COUNTING beats (row-1/2/3) get their
  // narrator — the presenter stands in the quiet left column with his
  // palm planted ON the bill's left edge (the certified contact solve),
  // the head and gesture aimed at the current line. In total mode the
  // $3.7M verdict card owns the lower band and the camera pushes — the
  // room belongs to the number (the scene's own staging declaration).
  // B3 MARKET-STANDARD FIX (review report B3 [P1] — HOLSTERED VERBS): he
  // BALANCES THE COIN COUNT on the same palm (the ledger-resolved
  // coinStack) — the bill is counted by a person, not floating.
  if (!totalMode) {
    // HOLDS THE OBJECT (Frame Quality Review §3.4): on the counting beats
    // the narrator GRIPS the bill's ledger card — holdCard, the card
    // leaning off the forearm (the ledger resolves the prop).
    // P0-2 (upgrade report): the contact pulls 20px left so the held card
    // clears the bill's rounded corner (the BEFORE render grazed it).
    // U1 (premium review — MOTION BUDGET): the pose clock runs at 2.5s (the
    // report's benchmark: a visible change every 2.5-3s; the old 4s clock
    // left a 6s sample window with one visible event and a frozen host).
    // Three poses rotate (present → pointR → count1) so no pair of adjacent
    // windows shows the same silhouette.
    // G1 (premium review — REACTION ON THE HERO NUMBER): when the row's
    // dollar translation counts in (beatT 6.0s on the long row-1 beat,
    // 2.5s on the short beats), the host MUST respond — pose overrides to
    // 'heroPoint' aimed down the bill for the ±450ms react window
    // (gestureIndex), so the film's biggest money figure never lands on a
    // motionless presenter.
    const dollarT = (g.d || 0) > 9000 ? 6000 : 2500;
    const gi = gestureIndex(g.beatT, 3, dollarT);
    const basePose = ['present', 'pointR', 'count1'][Math.floor(g.beatT / 2500) % 3];
    hostSmall(g, hostXInFrame(92, 1.85),
      gi.react ? 'heroPoint' : basePose, 33, g.H * 0.66, 1.85, 0, gi.react ? 'shock' : 'aha', 1.4, 1, true, 0.4,
      undefined, undefined, { x: 272, y: 470, hand: 'palm' }, undefined, undefined,
      resolveProp('taxStack', 'holdCard', true) ? 'holdCard' : undefined);
  } else {
    // U2 (Visual QA report — REACTIONS ON THE HERO NUMBERS): the $3.7M
    // total fires the film's reaction grammar — the take + camera push —
    // on the sceneKey's own window (director + drawer share one clock).
    // V7: the host stands LEFT of the verdict card, palm ON its left edge —
    // the number someone touches, nothing printed through, and clear of the
    // ledger column (the first fix staged him right of the card and the
    // guard caught his body inside the ledger's registered rect).
    // U1 (D1 fix, verified on BEFORE_taxStack-total): at x=475 his head
    // plated row 1's label and his torso row 3's. He stages in the quiet
    // left lane (x=90) — head/torso clear of every label column — and the
    // card contact degrades honestly (a declared point toward the verdict).
    hostSmall(g, 90, 'pointR', 33, g.H * 0.66, 1.8, reactionAt('c1-tax', g.t, g.d) > 0 ? 1 : 0, 'shock', 1.5, 1.25, true, 0.4,
      // S12 (audit report — THE UNREACHABLE PALM): total mode parked the
      // contact 500px past reach (target 580,632 from a shoulder at ~90,353
      // vs reach ≈286 at rig 1.8) — the palm pointed at air beside the
      // $3.7M card. The contact re-stages onto the compacted bill's own
      // left edge (186,372) — inside reach at 98px, the certified
      // bill-edge verb from line mode.
      undefined, undefined, { x: 266, y: 372, hand: 'palm' },
      undefined, undefined, resolveProp('taxStack', 'coinStack', true) ? 'coinStack' : undefined);
  }
}

// ── napkin — the break-even test, written on a gilded card ───────────────────
export function napkinScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'neutral');
  title(g, (s.title as string) || 'The napkin test');
  srcChip(g);
  const formula = (s.formula as string[]) || [];
  const note = s.note as string | undefined;
  const ap = clamp01(t / 600);
  // C8 MARKET-STANDARD FIX (review report C8 [P1] — THE NAPKIN BEAT IS
  // ~50% EMPTY): the card gains the vertical air it deserves (380 → 420)
  // and the method chip rides under it — the lower band carries a job.
  const bw = 1240, bh = 420;
  const bx = (W - bw) / 2, by = H * 0.28;
  ctx.save();
  ctx.globalAlpha = ap;
  // F-7 (premium visual review — THE NAPKIN BEAT UNDER-STAGES ITS OWN CUE):
  // the script says "write this down"; the frame showed a gilded card on
  // bare paper. A drawn napkin underlay — rotated ivory tile, dotted
  // border, fold crease, a gold pencil at its edge — seats the formula on
  // the object the line names and fills the lower band.
  ctx.save();
  ctx.translate(bx + 118, by + bh + 66);
  ctx.rotate(-0.05);
  ctx.fillStyle = rgba(PALETTE.card, 0.9);
  ctx.strokeStyle = rgba(PALETTE.ink, 0.35);
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  roundRect(ctx, -150, -64, 560, 128, 14);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(-150, 0);
  ctx.lineTo(410, 0);
  ctx.strokeStyle = rgba(PALETTE.ink, 0.14);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // the pencil: gold body + ink tip, resting on the napkin's right edge
  ctx.save();
  ctx.translate(360, -34);
  ctx.rotate(0.35);
  ctx.fillStyle = PALETTE.goldDisplay;
  roundRect(ctx, 0, -7, 130, 14, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.moveTo(130, -7);
  ctx.lineTo(148, 0);
  ctx.lineTo(130, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
  gildedCard(ctx, bx, by, bw, bh, rgba(PALETTE.gold, 0.3));
  // F2 (review report F2 [P0] — THE PUNCHLINE NEVER APPEARS): the words
  // marched left-to-right from a fixed origin with no fit check — on the
  // $1M-account beat the line ran past the card edge and "$1,700 of usable
  // losses" (the expression's punchline) was clipped at BOTH sampled
  // timestamps. The formula now WRAPS: a greedy line packer (each word
  // measured at its own size), each line shrunk only as far as it needs
  // (floor 0.62) to fit the card's inner width, baselines stepping down.
  // The word-by-word reveal clocks are untouched — same sequence, same
  // timing, scrub-safe.
  const innerW = bw - 180;
  const measureWord = (word: string): { w: number; isOp: boolean } => {
    const isOp = word.length <= 2 && /[÷=×+\u2192]/.test(word);
    setFont(ctx, isOp ? 96 : 74, isOp ? 400 : 700, FONT_DISPLAY);
    return { w: ctx.measureText(word).width + (isOp ? 44 : 30), isOp };
  };
  type NapLine = { words: string[]; widths: number[]; ops: boolean[]; total: number };
  const lines: NapLine[] = [];
  let cur: NapLine = { words: [], widths: [], ops: [], total: 0 };
  for (const word of formula) {
    const m = measureWord(word);
    if (cur.words.length && cur.total + m.w > innerW) {
      lines.push(cur);
      cur = { words: [], widths: [], ops: [], total: 0 };
    }
    cur.words.push(word);
    cur.widths.push(m.w);
    cur.ops.push(m.isOp);
    cur.total += m.w;
  }
  if (cur.words.length) lines.push(cur);
  // F-42 (audit): lineH shrinks when a long formula needs more rows than
  // the card reserves — a 4-line formula can no longer run past the note
  // band into the caption zone (the audit's overflow path).
  const lineH = Math.min(118, (bh - 190) / Math.max(1, lines.length));
  // V14 FIX (Visual QA report — THE BOTTOM-HEAVY CARD): the formula block
  // started at a fixed by+150, so a 3-line formula ended 60px above the
  // note band while a 1-line formula left 200px of dead card below it. The
  // block now centers vertically in the space above the note band — every
  // formula count seats the same way.
  let wi = 0;
  const blockTop = by + 90 + Math.max(0, (bh - 190 - lines.length * lineH) / 2);
  lines.forEach((ln, li) => {
    const fy = blockTop + 60 + li * lineH;
    // shrink this line only as far as it needs
    const k = ln.total > innerW ? Math.max(0.62, innerW / ln.total) : 1;
    let fx = bx + 90 + (innerW - ln.total * k) / 2;
    for (let j = 0; j < ln.words.length; j++, wi++) {
      const wp = clamp01((t - 300 - wi * 330) / 400);
      if (wp <= 0) continue;
      ctx.save();
      ctx.globalAlpha = wp;
      const isOp = ln.ops[j];
      setFont(ctx, (isOp ? 96 : 74) * k, isOp ? 400 : 700, FONT_DISPLAY);
      ctx.fillStyle = isOp ? PALETTE.goldDeep : PALETTE.ink;
      ctx.textAlign = 'left';
      ctx.fillText(ln.words[j], fx, fy);
      fx += ln.widths[j] * k;
      ctx.restore();
    }
  });
  if (note) {
    const np = clamp01((t - 300 + formula.length * 330) / 500);
    if (np > 0) {
      ctx.save();
      ctx.globalAlpha = np;
      setFont(ctx, 34, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'left';
      // F-42 (audit): the note wraps inside the card's own width (2 lines)
      // — a long note no longer runs past the card edge (the audit's
      // note-overflow path).
      const noteLines = wrapText(ctx, note, bw - 180, 34, 600).slice(0, 2);
      noteLines.forEach((nl, i) => ctx.fillText(nl, bx + 90, by + bh - 74 - (noteLines.length - 1 - i) * 42));
      ctx.restore();
    }
  }
  ctx.restore();

  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the exit chapters were
  // figureless — a stick-man channel's retention contract is that the
  // character carries the argument, and here he was a recurring guest.
  // The certified side-host register (the B2 staging: the free left band,
  // gesture cycle aimed INTO the scene's content) joins this drawer.
  // UPGRADE F-24 (touch verbs) — revised by F39 (Part 2 — THE HAND ON THE
  // TEXT): the palm landed ON the note line INSIDE the card — a hand
  // parked on the very words the beat tells the viewer to write down. The
  // contact moves to the card's LEFT EDGE at the same row (bx-6, 645):
  // the palm grips the card's frame, the formula and its note stay fully
  // readable. Benchmark: hands frame the text, never park on it
  // (Part 2 F39).
  hostSmall(g, 235, 'pointR', 33, g.H * 0.66, 1.75, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined, { x: 334, y: 645, hand: 'palm', easeAt: 600 });
}

// ── lockup — the seven-year marriage bar ─────────────────────────────────────
export function lockupScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'gold');
  title(g, (s.title as string) || 'The seven-year lock');
  // S13 (audit report — MISSING ATTRIBUTION): the lock-up beat cites the
  // exchange-fund code sections when the beat ships them.
  srcChip(g);
  const mode = (s.mode as string) || 'intro';
  const ap = clamp01(t / 500);
  // UPGRADE F-25: the track narrows (W-760 → W-850) so its right end — the
  // YR7 tick and the 100% VESTED step — clears the catch card's left edge
  // (1320): the beat's payoff moment is no longer 30px under the card.
  const bx = 190, bw = W - 850, by = H * 0.36, bh = 120; // F-31: track shortens so the catch card owns the right column cleanly
  ctx.save();
  ctx.globalAlpha = ap;
  // the 7-year track with year ticks
  ctx.fillStyle = PALETTE.track;
  roundRect(ctx, bx, by, bw, bh, 24);
  ctx.fill();
  // the gold fill creeping to year 7
  const fp = clamp01((t - 400) / 1800);
  ctx.fillStyle = rgba(PALETTE.gold, 0.75);
  roundRect(ctx, bx, by, bw * fp, bh, 24);
  ctx.fill();
  for (let yr = 1; yr <= 7; yr++) {
    const x = bx + (bw * yr) / 7;
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.35);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, by + 12);
    ctx.lineTo(x, by + bh - 12);
    ctx.stroke();
    setFont(ctx, 30, 600);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.textAlign = 'center';
    ctx.fillText(`YR ${yr}`, x, by + bh + 44);
  }
  // the seal at year 7 — drawn AFTER the catch card (U5: the card's rect
  // fully covered the seal at (1430, 449); the reveal the beat builds to
  // never appeared). The seal now stamps ON the card's lower-left corner
  // with a cream backing disc — a seal ON the deal.
  const sealP = clamp01((t - 1900) / 600);
  ctx.restore();
  // E1/E4 MARKET-STANDARD FIX (review report E1 [P0] — "lockup is ONE gold
  // bar in a cream field"): two structured masses join the track —
  //  1. THE CLIFF STEPS: under the year ticks, seven mini-cards state the
  //     vesting truth the bar only implies (0% liquid for six years, 100%
  //     at the seventh) — the cliff the VO narrates, now drawn as data.
  //  2. THE CATCH CARD (right column): the early-exit clause + the
  //     benchmark ghost (sell-anytime route), so the right third carries
  //     information. The 'marriage' line moves INTO the card — it was a
  //     bare sentence floating in the empty bottom half.
  const stepY = by + bh + 66;
  // F-21 iterate 2 (panel FAIL on the 44px shift): the presenter's stride
  // toe reaches ~250 — the row must start BEYOND the leg silhouette, not
  // beside it. stepX0 = 300 (bx+110): the steps sit wholly right of the
  // leg + padlock envelope at every certified camera; the year ticks stay
  // on the track above, the band alignment stays loose as shipped.
  const stepX0 = bx + 110;
  const stepW = (bw - 110 - 6 * 12) / 7;
  // C4 RE-SPEC (Frame Quality Review §C4 — THE BOTTOM BAND NEVER IDLES):
  // the seven step seats ghost in from the first frame (the film's own
  // ghost-map idiom) — the band is committed before the vesting truth
  // fills them.
  for (let yr2 = 1; yr2 <= 7; yr2++) {
    const sp2 = clamp01((t - 800 - yr2 * 90) / 400);
    if (sp2 <= 0) {
      const sx2 = stepX0 + (yr2 - 1) * (stepW + 12);
      ctx.save();
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = rgba(PALETTE.card, 0.55);
      roundRect(ctx, sx2, stepY, stepW, 108, 14);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.shadow, 0.18);
      ctx.lineWidth = 1.5;
      roundRect(ctx, sx2, stepY, stepW, 108, 14);
      ctx.stroke();
      // F-31/U11 (audit): the ghost pre-draw carries its YEAR label — the
      // empty outlined boxes read as a rendering glitch for seconds before
      // content arrived (verified crop). A labelled skeleton reads as a
      // deliberate map, not a broken draw.
      // UPGRADE U-07 (F-06): 22 → 27px, above the engine's label floor.
      setFont(ctx, 27, 600);
      ctx.fillStyle = rgba(PALETTE.inkSoft, 0.55);
      ctx.textAlign = 'center';
      ctx.fillText(`YR ${yr2}`, sx2 + stepW / 2, stepY + 62);
      ctx.restore();
      continue;
    }
    ctx.save();
    ctx.globalAlpha = sp2;
    const sx2 = stepX0 + (yr2 - 1) * (stepW + 12);
    const vested = yr2 === 7;
    ctx.fillStyle = vested ? rgba(PALETTE.gold, 0.85) : rgba(PALETTE.card, 0.9);
    roundRect(ctx, sx2, stepY, stepW, 108, 14);
    ctx.fill();
    if (vested) {
      ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.7);
      ctx.lineWidth = 2.5;
      roundRect(ctx, sx2, stepY, stepW, 108, 14);
      ctx.stroke();
    }
    registerRect('lockup:step' + yr2, sx2, stepY, stepW, 108);
    setFont(ctx, 30, 700, FONT_DISPLAY); // U6: 25px sub-floor
    ctx.fillStyle = vested ? PALETTE.white : PALETTE.inkSoft;
    ctx.textAlign = 'center';
    ctx.fillText(vested ? '100%' : '0%', sx2 + stepW / 2, stepY + 46);
    setFont(ctx, 30, 600); // U6: 24px sub-floor
    ctx.fillStyle = vested ? rgba(PALETTE.white, 0.9) : PALETTE.inkSoft;
    ctx.fillText(vested ? 'VESTED' : 'LIQUID', sx2 + stepW / 2, stepY + 84);
    ctx.restore();
  }
  const catchHead = mode === 'marriage' ? 'NOT A PARKING SPOT —' : 'THE CATCH';
  // F-31 (audit): the catch card widens to 520 and its rows re-word so no
  // label ever hits ledgerCard's ellipsis path — the shipped frame truncated
  // mid-word ("leave early → stock co…") (verified on sheet 3).
  const catchRows = mode === 'marriage'
    ? [{ label: 'seven years, or the deal unwinds', value: '7 YRS', tone: 'gold' as const }]
    : [{ label: 'early exit → stock back', value: '+1–2%', tone: 'down' as const },
       { label: 'exit fees, twice over', value: '2 LAYERS', tone: 'down' as const }];
  // U-AUDIT U8 iter-2 (THE NEW TRUNCATION): the 30px label floor on the
  // 520-wide card re-introduced the ellipsis path the F-31 reword had
  // retired ("early exit → stock b…", panel-measured). The card widens to
  // 580 — the label column clears the value column at the raised floor.
  // F36a (Part 2 — THE CARD OVER THE BAR): the card's left edge sat AT the
  // track's right end (1260 == 1260, zero gutter after the F-25 widths
  // changed under it) and its lower-left corner carried the hard-coded
  // seal — card text, seal blob and bar end printed over each other. The
  // card moves to x 1316 (60px gutter off the track's 1260 end, right
  // edge 1886 inside the camera margin), and the seal re-seats ON the
  // track's year-7 end at (1252, 449) — the gutter band, clear of both.
  // Benchmark: the payoff visual (the seven-year lock) is never overlaid
  // by its own annotation card (Part 2 F36).
  ledgerCard(ctx, 1316, H * 0.235, 570, 128 + catchRows.length * 58 + (mode === 'marriage' ? 40 : 20),
    catchHead, catchRows, t, 700,
    mode === 'marriage' ? 'A marriage. With a pre-nup you cannot sign.' : 'benchmark ghost: the sell-anytime route pays all of these');
  // U5 (Frame Quality Review — the year-7 seal, second pass): the seal now
  // draws AFTER the catch card with a cream backing disc, stamped on the
  // card's lower-left corner. Before this, the opaque card fully covered
  // the seal — the reveal the beat builds to never appeared on screen.
  // F36b: the seal's seat moves WITH the card re-stage — ON the track's
  // year-7 end (the deal's own edge), in the gutter the card vacated.
  if (sealP > 0) {
    ctx.save();
    ctx.globalAlpha = sealP;
    // F-21 (QC report — THE SEAL GRAZES THE TRACK): the 52px backing disc
    // overlapped the track's year-7 fill under camera pushes. The disc
    // shrinks one register and seats 8px lower — still a seal ON the deal,
    // clear of the gold fill at every certified camera.
    const sealX = 1244, sealY = 452;
    ctx.fillStyle = PALETTE.card;
    ctx.beginPath();
    ctx.arc(sealX, sealY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.65);
    ctx.lineWidth = 2.5;
    ctx.stroke();
    drawIngot(ctx, sealX, sealY, 38, PALETTE.gold);
    ctx.restore();
  }
  if (mode === 'early') {
    const ep = clamp01((t - 700) / 600);
    if (ep > 0) {
      ctx.save();
      ctx.globalAlpha = ep;
      // V10 FIX (Visual QA report — THE DUPLICATED SENTENCE): the chip
      // repeated the catch card's first row verbatim ("leave early → stock
      // comes back + 1–2% exit fees" twice on one screen). The chip now
      // carries the beat's own line instead of the card's.
      chip(ctx, 'A MARRIAGE — leaving early unwinds the whole deal', bx + 40, by - 70, { size: 32, bg: rgba(PALETTE.down, 0.14), fg: PALETTE.down, border: rgba(PALETTE.down, 0.5) });
      ctx.restore();
    }
  }

  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the exit chapters were
  // figureless — a stick-man channel's retention contract is that the
  // character carries the argument, and here he was a recurring guest.
  // The certified side-host register (the B2 staging: the free left band,
  // gesture cycle aimed INTO the scene's content) joins this drawer.
  // BALANCES THE NUMBER (Frame Quality Review §3.3): on the year-7 seal
  // beat the counter rides the upturned palm and the 'warm' reaction key
  // fires on the land pulse.
  // U2: the 7-year seal fires the reaction grammar on its own window.
  hostSmall(g, hostXInFrame(70, 1.85), 'pointR', 33, g.H * 0.66, 1.85, reactionAt('e2-lock', g.t, g.d) > 0 ? 1 : 0, 'warm', 1.5, 1.2, true, 0.4,
    undefined, undefined, { x: 168, y: 470, hand: 'palm', easeAt: 600 }, // F36c: the hand holds BESIDE the track's left edge — the padlock's chain now hangs in the clear field, not through the bar and the year steps
    undefined, undefined, mode !== 'marriage' && mode !== 'early'
      ? (resolveProp('lockup', 'padlock', true) ? 'padlock' : undefined)
      : undefined);
}

// ── planConveyor — the 10b5-1 conveyor belt ──────────────────────────────────
export function planConveyorScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'up');
  title(g, (s.title as string) || 'The 10b5-1 plan');
  srcChip(g);
  const mode = (s.mode as string) || 'intro';

  // the conveyor: 4 scheduled sale slots riding a belt
  // U-AUDIT S-07 / U4 (THE FLAT BELT): the conveyor was a bare beige slab —
  // the film's most-used drawer shipped its signature object as a stripe,
  // with the frame's right third empty behind it. The belt now DRAWS:
  // rotating end rollers, drifting surface ticks keyed to the belt clock,
  // and the belt extends to W-680 so the machine owns its column.
  const beltY = H * 0.44;
  const beltX = 190, beltW = W - 680;
  // P1-3 (upgrade report — THE PACING GATE): the 72s conveyor group
  // restages at its midpoint — the belt reverses direction and the slot
  // cadence re-phases, a visible mid-hold event on a pure f(t) clock.
  // U-AUDIT P6 hoist: declared here (used by the tick loop below AND the
  // slot drift below it).
  // F35c (Part 2 — THE SEAM TELEPORT): the boolean half-flip jumped `drift`
  // 0 -> 1 at the 36s seam — the slots teleported across the belt mid-run.
  // The reversal is now a CONTINUOUS shuttle: drift rides one cosine cycle
  // (rightward 9.6s, leftward 9.6s), so the reversal reads as the machine
  // reversing, never as a glitch pop. Pure f(t), scrub-safe. Hoisted above
  // the tick loop, which consumes the same drift (F35b).
  const shuttlePhase = ((g.sceneT ?? g.t) * Math.PI * 2) / 19200;
  const drift = (1 - Math.cos(shuttlePhase)) / 2;
  const bp = clamp01(t / 700);
  ctx.save();
  ctx.globalAlpha = bp;
  // the belt
  ctx.fillStyle = PALETTE.track;
  roundRect(ctx, beltX, beltY, beltW, 96, 24);
  ctx.fill();
  // the surface ticks — the belt MOVES (drifting dashes on the slab face)
  ctx.strokeStyle = rgba(PALETTE.shadow, 0.28);
  ctx.lineWidth = 3;
  for (let tx = 0; tx < beltW - 40; tx += 64) {
    // UPGRADE-P6 (visual audit Part 3 — THE SKATING BELT): the surface ticks
    // used to crawl 26.7 px/s while the SELL slots rode at beltW/4 per
    // 2.4 s (~129 px/s) — texture and cargo visibly moved at different
    // speeds. F35b: the tick offset now advances at the SLOT speed exactly
    // (both proportional to the shuttle drift), so belt and cargo are one
    // machine at every instant, in both directions.
    const tickOff = drift * (beltW - 400);
    const span = beltW - 48;
    const mx = beltX + 24 + (((tx + tickOff) % span) + span) % span;
    ctx.beginPath();
    ctx.moveTo(mx, beltY + 30);
    ctx.lineTo(mx, beltY + 66);
    ctx.stroke();
  }
  // the rollers — rotating arcs under the slab, the machine reads as a machine
  // UPGRADE-P6: t/240 = 4.17 rev/s = 50°/frame at 30fps — classic
  // wagon-wheel strobe on video. t/1100 ≈ 0.9 rev/s reads as a roller
  // the eye can track.
  for (let rx = beltX + 60; rx < beltX + beltW - 40; rx += 190) {
    const ang = (t / 1100) % (Math.PI * 2);
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.5);
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(rx, beltY + 96, 15, ang, ang + Math.PI * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx, beltY + 96, 15, ang + Math.PI, ang + Math.PI * 1.85);
    ctx.stroke();
  }
  // U-14 (QC report — THE WARM-CREAM VOID / THE BELT THAT READS AS A SHELF):
  // the machine gains its legs and a ground shadow — the belt becomes a
  // foreground mass ON the floor plane (the stage-world doctrine: the frame
  // gains depth by construction, floorAlpha stays ≤ 12% ink-on-field).
  ctx.save();
  ctx.fillStyle = rgba(PALETTE.shadow, 0.10);
  ctx.beginPath();
  ctx.ellipse(beltX + beltW / 2, beltY + 132, beltW * 0.52, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const lx of [beltX + 70, beltX + beltW * 0.5, beltX + beltW - 70]) {
    ctx.fillStyle = rgba(PALETTE.shadow, 0.42);
    ctx.beginPath();
    ctx.moveTo(lx - 7, beltY + 108);
    ctx.lineTo(lx + 7, beltY + 108);
    ctx.lineTo(lx + 4, beltY + 128);
    ctx.lineTo(lx - 4, beltY + 128);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(beltX, beltY - 8);
  ctx.lineTo(beltX + beltW, beltY - 8);
  ctx.stroke();
  // the slots — scheduled sales drift along
  // V8 FIX (Visual QA report — THE SCHEDULE WITH NO SCHEDULE): every slot
  // read "SELL / scheduled" — a conveyor about a plan showing no dates.
  // The slots now carry the plan's quarterly cadence (deterministic cycle,
  // scrub-safe), so the schedule the VO describes is legible on screen.
  const SLOT_DATES = ['MAR 15', 'JUN 15', 'SEP 15', 'DEC 15'];
  // P1-3 (upgrade report — THE PACING GATE): the 72s conveyor group
  // restages at its midpoint — the belt reverses direction and the slot
  // cadence re-phases (the shuttle drift is hoisted above the tick loop).
  for (let i = 0; i < 4; i++) {
    const slotP = ((i + drift) / 4) % 1;
    // U-AUDIT P7 (visual audit Part 3): the slots used to enter at the belt's
    // left end and drift straight THROUGH the perched host — his head
    // plated the SELL MAR 15 chip's text on every pass. The slot stream
    // now enters 260px into the belt, permanently clear of the host zone.
    // F35a (Part 2 — THE CLIPPED SLOT): the stream ran to the belt's right
    // end and a slot printed past the frame edge mid-text. The traverse
    // reserves a 140px right gutter — every slot completes inside the
    // frame, and the bezos card's column (x >= 1152) stays clear of the
    // stream's new right end (1290). Benchmark: no element clips at a
    // frame edge mid-run (Part 2 F35).
    const x = beltX + 260 + slotP * (beltW - 260 - 140);
    const ap = clamp01((t - 400 - i * 180) / 400) * clamp01(slotP * 8) * clamp01((1 - slotP) * 8);
    if (ap <= 0) continue;
    ctx.save();
    // F-18 (QC report — THE GLITCH BOX): the slot card faded in at the same
    // rate as its text, so early frames showed an EMPTY white box (read as a
    // render error). The card's alpha runs behind the text's — the words
    // lead the plate in, and no frame ships a bare card.
    // Benchmark: ghost-map doctrine (lockup F-31/U11) — a labelled skeleton,
    // never an empty box.
    ctx.globalAlpha = Math.min(1, ap * 1.6);
    ctx.save();
    ctx.globalAlpha = ap * ap;
    card(ctx, x - 70, beltY + 4, 140, 92, { r: 16 });
    // VFX-R3 FIX (V-12 — THE SLOT READS AS A FILING): the slot was a bare
    // white pill — nothing about it said "document", so the film's most-
    // used drawer carried its signature object as a chip. The card gains
    // the two conventions of a paper filing: two ink hairlines of
    // redacted text and a folded top-right corner. The conveyor carries
    // FILED PAPERS, not chips.
    // Benchmark: object illustration over abstract pills (Sprouts' stated
    // method — draw the object the narration names).
    ctx.fillStyle = rgba(PALETTE.shadow, 0.34);
    ctx.fillRect(x - 52, beltY + 15, 104, 4);
    ctx.fillRect(x - 52, beltY + 25, 84, 4);
    // VFX-R3 iter 2 (independent review: the fold was too faint to read) —
    // the corner doubles (16px), the flap carries a shadow side, and the
    // cut edge gets its own ink so the fold reads at feed scale.
    ctx.fillStyle = rgba(PALETTE.shadow, 0.16);
    ctx.beginPath();
    ctx.moveTo(x + 70 - 16, beltY + 4);
    ctx.lineTo(x + 70, beltY + 20);
    ctx.lineTo(x + 70 - 16, beltY + 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.cardBorder;
    ctx.beginPath();
    ctx.moveTo(x + 70 - 16, beltY + 4);
    ctx.lineTo(x + 70, beltY + 20);
    ctx.lineTo(x + 70, beltY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = Math.min(1, ap * 1.6);
    setFont(ctx, 30, 700);
    ctx.fillStyle = PALETTE.up;
    ctx.textAlign = 'center';
    ctx.fillText('SELL', x, beltY + 58);
    setFont(ctx, 26, 600); // U6: sub-floor slot dates
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(SLOT_DATES[i % 4], x, beltY + 86);
    ctx.restore();
  }
  ctx.restore();

  const chipY = beltY + 160;
  const chipLine = (label: string, x: number, tone: string) => {
    const cp = clamp01((t - 500) / 500);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      chip(ctx, label, x, chipY, { size: 30, bg: tone === 'up' ? rgba(PALETTE.up, 0.13) : PALETTE.white, fg: tone === 'up' ? PALETTE.up : PALETTE.inkSoft, border: tone === 'up' ? rgba(PALETTE.up, 0.45) : PALETTE.cardBorder });
      ctx.restore();
    }
  };

  // C4 RE-SPEC (Frame Quality Review §C4): the bottom band carries the
  // plan's three standing properties from the beat's first third — the
  // amendment content lands into a committed band, not a bare wash.
  {
    const ruleP = clamp01((t - 250) / 500);
    if (ruleP > 0) {
      ctx.save();
      ctx.globalAlpha = ruleP;
      const ruleChips: Array<[string, string]> = [
        ['WRITTEN ONCE', PALETTE.up], ['AUTO-EXECUTES ON SCHEDULE', PALETTE.inkSoft], ['NO DISCRETION', PALETTE.up],
      ];
      // B10 (visual audit — RULE CHIPS CLIP MID-WORD): the chips sat at
      // fixed x slots; 'AUTO-EXECUTES ON SCHEDULE' at 26px ran past its
      // slot into the next chip's plate. Chips now MEASURE and flow
      // left-to-right with a fixed gutter — no fixed slots to overflow.
      {
        let rx = 190;
        ruleChips.forEach(([rl, rc]) => {
          chip(ctx, rl, rx, chipY + 104, { size: 26, bg: PALETTE.white, fg: rc, border: rgba(PALETTE.gold, 0.4) });
          setFont(ctx, 26, 600);
          rx += chipWidth(ctx, rl, { size: 26, padX: 22 }) + 26;
        });
      }
      ctx.restore();
    }
  }
  if (mode === 'no-discretion') chipLine('DISCRETION REMOVED — that is the point', 190, 'up');
  if (mode === 'full-tax') {
    const fp = clamp01((t - 300) / 500);
    if (fp > 0) {
      ctx.save();
      ctx.globalAlpha = fp;
      chip(ctx, 'FULL CAPITAL GAINS ON EVERY SHARE — not a tax strategy', 190, chipY, { size: 32, bg: rgba(PALETTE.down, 0.14), fg: PALETTE.down, border: rgba(PALETTE.down, 0.5) });
      ctx.restore();
    }
  }
  if (mode === 'bezos' || mode === 'plan-timed' || mode === 'commit') {
    const dp = clamp01((t - 300) / 600);
    if (dp > 0) {
      ctx.save();
      ctx.globalAlpha = dp;
      gildedCard(ctx, W * 0.60, H * 0.26, 520, 240, rgba(PALETTE.gold, 0.3));
      goldNumeral(ctx, '$4B', W * 0.60 + 60, H * 0.26 + 100, 104);
      setFont(ctx, 32, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'left';
      ctx.fillText('sold August 2026 —', W * 0.60 + 60, H * 0.26 + 160);
      ctx.fillText('plan adopted Nov 14, 2025', W * 0.60 + 60, H * 0.26 + 204);
      ctx.restore();
    }
  }
  if (mode === 'plan-timed') chipLine('HE DID NOT TIME IT. THE PLAN TIMED IT.', 190, 'up');
  if (mode === 'commit') chipLine('COMMIT IN ADVANCE — LET THE SCHEDULE EXECUTE', 190, 'up');
  if (mode === 'sec-tighten' || mode === 'cooling' || mode === 'certify' || mode === 'screened' || mode === 'architecture') {
    // the amendment rail
    const rp = clamp01((t - 300) / 600);
    if (rp > 0) {
      ctx.save();
      ctx.globalAlpha = rp;
      const items = mode === 'cooling' ? ['90\u2013120 day cooling-off', 'no overlapping plans']
        : mode === 'certify' ? ['written good-faith certification', '10-Q/10-K disclosure · Form 4 box']
        : mode === 'screened' ? ['data-driven regulator screens', 'the autopilot is public']
        : mode === 'architecture' ? ['the amendments all stood', 'the pardon changed nothing']
        : ['DEC 2022 — THE SEC AMENDMENTS'];
      // B3 (user bug — TEXT CLIPPED AT THE FRAME EDGE, frame-verified at
      // 505–532s): the rail anchored at design x=190, which the pushed
      // camera maps OFF the left frame edge. The rail now inverse-maps the
      // camera (screen = 960 + dx/sc + sc*(design-960)) and anchors inside
      // the safe screen margin; a too-wide row fit-shrinks instead of
      // running off the right edge.
      const sc = camState.scale || 1;
      const invX = (sx: number) => (sx - 960 - camState.dx / sc) / sc + 960;
      const safeL = Math.max(190, invX(130));
      const safeR = invX(W - 130);
      let cSize = 30;
      const railW = () => items.reduce((a, it) => { setFont(ctx, cSize, 700); return a + ctx.measureText(it.toUpperCase()).width + 56 + 28; }, -28);
      while (safeL + railW() > safeR && cSize > 23) cSize -= 1;
      let x = safeL;
      for (const it of items) {
        chip(ctx, it.toUpperCase(), x, H * 0.68, { size: cSize, bg: PALETTE.white, fg: PALETTE.inkSoft, border: rgba(PALETTE.down, 0.4) });
        setFont(ctx, cSize, 700);
        x += ctx.measureText(it.toUpperCase()).width + 56 + 28;
      }
      ctx.restore();
    }
  }
  if (mode === 'conveyor-punch') {
    const pp = clamp01((t - 300) / 600);
    if (pp > 0) {
      ctx.save();
      ctx.globalAlpha = pp;
      setFont(ctx, 62, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'left';
      ctx.fillText('The conveyor belt.', 190, H * 0.66);
      setFont(ctx, 38, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText('The next five strategies are what you do with the warehouse.', 190, H * 0.66 + 64);
      ctx.restore();
    }
  }
  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the certified side-host register
  // (the B2 staging: the free left band, gesture cycle aimed INTO the
  // scene's content) joins this exit-chapter drawer.
  // E3 RE-SPEC (Frame Quality Review §E3 — THE FREE VERBS STAGE): on the
  // no-discretion beat he PERCHES on the belt's near edge (sitBack/sitRise,
  // the seat = the belt's bottom line, the same pelvis-anchored contact
  // math) — the presenter waiting on his own conveyor. E5 rides along: he
  // WALKS IN on the intro beat.
  // E3 RE-SPEC (Frame Quality Review §E3 — THE FREE VERBS STAGE): on the
  // no-discretion beat he PERCHES on the belt (sitBack/sitRise) —
  // U-AUDIT S-07 (THE CLIMB-OFF PERCH): the seat was the belt's BOTTOM
  // line (beltBottom) — his pelvis sat INSIDE the slab and his legs
  // dangled down its front face, a man climbing off a table. The seat is
  // the belt's TOP surface (beltY + 6): pelvis ON the belt, shins against
  // the front face, feet at the roller line — seated ON his conveyor.
  // U-AUDIT S-07: the seat is the belt's TOP surface (beltY + 6) — and the
  // host moves INSIDE the belt span (x 330) at a 1.4 rig so the seated
  // head clears the title band (a 1.7 rig at the belt line plated the
  // scene title) and the legs hang in front of the belt face, not off its
  // left end.
  const beltBottom = beltY + 6;
  // U-AUDIT P8: the perch used rig 1.25 — the presenter visibly SHRANK
  // whenever the beat seated him (every other host runs 1.6-2.05). 1.4
  // keeps the head under the title band while restoring stage presence.
  hostSmall(g, 330, 'pointR', 33, g.H * 0.66, 1.4, 0, 'aha', 1.4, 1, true, 0.4,
    mode === 'no-discretion' ? 900 : undefined,
    mode === 'no-discretion' ? beltBottom : undefined,
    undefined, undefined, undefined, undefined, undefined,
    mode === 'intro' ? 900 : undefined);
}

// ── killCard — the wrong-answer card, in the film's dark emerald glass ───────
// The one deliberately dark register in the film (a deep emerald panel, not
// black): the kill conditions land with weight.
export function killCardScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  paintBg(ctx, W, H, t, g.chapterTone);
  // VFX-R3 FIX (V-16 — THE ENTRY READS AS AN OBJECT, NOT A FLASH): the
  // slab faded in over the cream room at alpha t/450 — its midpoint
  // stacked with the director's arrival breath and measured mean 224
  // (the over-bright blink on the film's darkest register). The card now
  // ARRIVES: alpha completes by 240ms while the slab slides 44px and
  // settles a 4% scale — cream shows only at the moving edge, never as a
  // full-frame wash.
  // Benchmark: objects enter with translation + settle, never a bare
  // cross-dissolve (the repo's own re-slam grammar U9).
  const ap = clamp01(t / 240);
  const enterK = 1 - easeOutCubic(clamp01(t / 380));
  const mode = (s.mode as string) || 'item-1';
  const title = (s.title as string) || 'The kill conditions';
  // S4 FIX (Visual QA report — THE GENERIC KILL CARD): the items were a
  // hardcoded constant shared by all six exits, mode item-2 printed ALL
  // FOUR lines regardless of narration, and the footer hazards were the
  // COLLAR chapter's tax chips on every exit's card. The card now reads
  // the beat: items + hazards arrive as props (script-data carries each
  // exit's own kill conditions), n follows the item count, and the slab
  // GROWS so the stack can never spill past the panel.
  const KILL_PREFIX = 'WRONG ANSWER IF — ';
  // F-41 (audit): the stakes label is a prop — the traps beats stake their
  // rows with "TRAP —" instead of the kill card's "WRONG ANSWER IF —".
  const stakeLabel = (s.stakeLabel as string) || KILL_PREFIX;
  const items: string[] = (s.items as string[]) || [
    'WRONG ANSWER IF — you think it shelters the tax',
    'WRONG ANSWER IF — you need money back early / the principal',
  ];
  const n = Math.min(items.length, mode === 'item-1' ? 2 : items.length);
  // C6 MARKET-STANDARD FIX (review report C6 [P1] — THE HALF-EMPTY SLAB):
  // the card's height is CONTENT-DRIVEN — head zone + the item stack that
  // will actually play + tail pad — instead of a fixed 60% slab the
  // item-1 beat filled to barely a third ("the render stopped early").
  // C2 RE-SPEC (Frame Quality Review §C2 — THE SLAB OWNS THE FRAME): the
  // panel never stops above the frame's vertical center — a minimum 620px
  // slab seats the dramatic register on the frame's center of gravity and
  // the item pitch spreads so the red stakes sit on a fuller field.
  // F-17 (upgrade report Part 2 — THE HALF-EMPTY SLAB): the slab seats
  // lower — y 190 → 230, item stack 548 → 588 — so the emerald panel sits
  // on the frame's center of gravity and the band below it shrinks.
  // UPGRADE R5 (this audit, e4-kill evidence — THE SLAB UNDER THE CAPTION):
  // cardH 620-766 seated the slab bottom at 850-996 and the footer hazard
  // rail at 812-900 — both inside the karaoke pill band (top 816); the
  // g37 frame shipped the caption pill plated OVER the hazard chips. The
  // card is re-seated: title zone tightens, the item stack rises, and the
  // slab is CAPPED so the bottom and the footer rail always clear the
  // caption zone (bottom ≤ 795, chips inside the slab).
  // VFX-REVIEW FIX (V-02 — THE WRAPPED ROW UNDER THE CHIPS): fitText wraps
  // a too-long stem downward at 1.34× from the row baseline, but the hazard
  // rail below was seated from the row PITCH only — on 3-item cards the
  // last row's wrapped second line ("…commit to a schedule") landed ON the
  // chip band (verified 674 s). Pre-measure every stem's wrap lines at the
  // settled floor size and (a) lift the item stack when the wrapped text
  // would cross the rail, (b) seat the rail below the TRUE text bottom.
  // S-10 (review Part 3): short slabs SPREAD their stakes; longer stacks
  // keep a pitch that still clears the footer band.
  const itemPitch = n <= 2 ? 118 : n <= 3 ? 92 : 80;
  const setFontForWrap = (px: number, wt: 600 | 700) => { setFont(ctx, px, wt); };
  const wrapLinesAt = (text: string, x: number, maxW: number): number => {
    setFontForWrap(40, 600); // fitText's settled floor: 40px weight 600
    if (ctx.measureText(text).width <= maxW) return 1;
    const words = text.split(/\s+/);
    let lines = 1, cur = '';
    for (const wd of words) {
      const cand = cur ? cur + ' ' + wd : wd;
      if (ctx.measureText(cand).width <= maxW) cur = cand;
      else { lines++; cur = wd; }
    }
    return lines;
  };
  setFontForWrap(42, 700);
  const stemX0 = 550 + ctx.measureText(stakeLabel + ' ').width;
  const stemMaxW = W - 340 - 24 - stemX0;
  const itemLines = items.slice(0, n).map((it) => {
    const stem = it.startsWith(stakeLabel) ? it.slice(stakeLabel.length) : it.startsWith(KILL_PREFIX) ? it.slice(KILL_PREFIX.length) : it;
    return wrapLinesAt(stem, stemX0, stemMaxW);
  });
  const WRAP_LH = Math.round(40 * 1.34); // fitText's wrap line height at the floor
  // per-row wrap descent below the baseline: (lines-1) × line height
  const rowWrapDrop = (i: number) => (Math.max(1, itemLines[i]) - 1) * WRAP_LH;
  // total extra room the wraps need; the stack lifts if the slab can't hold it
  const wrapOverflow = itemLines.reduce((acc, l, i) => Math.max(acc, rowWrapDrop(i) - (itemPitch - 66)), 0);
  const itemY0 = 470 - Math.min(34, Math.max(0, wrapOverflow));
  // cardH is a SLAB height (from y230): content bottom + footer band,
  // CAPPED at 565 so the slab bottom (795) can never reach the caption
  // band (2-row pill top 816).
  const cardH = Math.min(565, Math.max(500, itemY0 + (n - 1) * itemPitch + 130 - 230));
  const tall = cardH > 504;
  const slabY = 230; // F-17: the slab seats lower
  // the obsidian-emerald panel — the film's one dramatic register
  // U9 (visual audit — THE KILL CARD RE-SLAM): item-2 used to hold the
  // identical composition ~20 s (item-1 + one more row). The second beat
  // now RE-SLAMS the slab — a 6% scale punch on entry + one impact ring —
  // so the beat lands as an event, not a continuation.
  const slamP = mode === 'item-2' ? 1 + 0.06 * (1 - easeOutCubic(clamp01(t / 420))) : 1;
  ctx.save();
  ctx.globalAlpha = ap;
  if (enterK > 0) ctx.translate(enterK * 44, 0); // VFX-R3 (V-16): the slab slides in — an object arriving, not a dissolve
  if (slamP !== 1) {
    ctx.translate(W / 2, slabY + cardH / 2);
    ctx.scale(slamP, slamP);
    ctx.translate(-W / 2, -(slabY + cardH / 2));
  }
  ctx.fillStyle = PALETTE.panelDark; // U-S9: tokenized dark register
  roundRect(ctx, 420, slabY, W - 570, cardH, 34);
  ctx.fill();
  if (mode === 'item-2') impactRing(ctx, W / 2, slabY + cardH / 2, t, 60);
  // D4 MARKET-STANDARD FIX (review report D4 [P2] — ONE DARK DRAMATIC
  // REGISTER, DEPLOYED WITH NO DRAMA): the emerald slab gains its inner
  // lighting — a radial deepen toward the lower edges so the panel reads
  // as a lit stage, not a flat rectangle; the gold rule and the red
  // stakes sit ON the light.
  {
    const vg = ctx.createRadialGradient(W / 2, slabY + cardH * 0.32, cardH * 0.18, W / 2, slabY + cardH * 0.42, cardH * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(3,10,8,0.55)'); // U-S9: inner-light tail of the panelDark register
    ctx.fillStyle = vg;
    roundRect(ctx, 420, slabY, W - 570, cardH, 34);
    ctx.fill();
  }
  // UPGRADE U-05 (event cadence): the slab's gold frame breathes with the
  // event pulse — the dramatic register stays alive on long holds.
  ctx.strokeStyle = rgba(PALETTE.gold, 0.65 + 0.3 * (g.eventPulse ?? 0));
  ctx.lineWidth = 2.5;
  roundRect(ctx, 420, slabY, W - 570, cardH, 34);
  ctx.stroke();
  // the seal — S14/U4: the INGOT, the film's one mark
  drawIngot(ctx, 530, 308, 44, PALETTE.gold);
  setFont(ctx, 54, 700, FONT_DISPLAY);
  ctx.fillStyle = PALETTE.panelIvory; // U-S9: tokenized
  ctx.textAlign = 'left';
  ctx.fillText(title.toUpperCase(), 620, 324);
  // the hairline — UPGRADE-P4: truly HORIZONTAL (the shipped lineTo dropped
  // 54px left-to-right, a crooked rule on the film's most dramatic card)
  ctx.strokeStyle = rgba(PALETTE.gold, 0.4);
  ctx.beginPath();
  ctx.moveTo(620, 366);
  ctx.lineTo(W - 340, 366);
  ctx.stroke();
  // F-30 (audit): register the slab so caption/figure overlaps inside it are
  // visible to the guard and to the keep-out pass.
  registerRect('killCard:slab', 420, slabY, W - 570, cardH);
  for (let i = 0; i < n; i++) {
    const ip = clamp01((t - 550 - i * 380) / 500);
    if (ip <= 0) continue;
    ctx.save();
    ctx.globalAlpha = ip;
    // U9 (visual audit — THE ITEM STAMP): the arriving item stamps IN —
    // a 14% scale pop decaying with the arrival, plus one impact ring at
    // the row's keyline — the new stake lands with weight on the item-2
    // beat instead of quietly fading up under an unchanged composition.
    const rowY = itemY0 + i * itemPitch;
    const stamp = i === n - 1 && mode === 'item-2' ? 1 + 0.14 * (1 - ip) : 1;
    if (stamp !== 1) {
      ctx.translate(550, rowY - 10);
      ctx.scale(stamp, stamp);
      ctx.translate(-550, -(rowY - 10));
      impactRing(ctx, 442, rowY - 10, t, 550 + i * 380);
    }
    // C6: the WRONG ANSWER stakes carry the film's red — a red item
    // keyline plus the red "WRONG ANSWER IF —" prefix; the stakes text
    // itself stays cream. On the dark emerald the prefix prints in the
    // lightened down tone (the base #8E2F3C has no contrast on #0E1F19).
    ctx.strokeStyle = '#D26A77';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(442, itemY0 + i * itemPitch - 30);
    ctx.lineTo(442, itemY0 + i * itemPitch + 12);
    ctx.stroke();
    setFont(ctx, 42, 700);
    ctx.fillStyle = PALETTE.dangerLight; // U-S9: tokenized
    ctx.fillText(stakeLabel, 550, itemY0 + i * itemPitch);
    const it = items[i];
    const stem = it.startsWith(stakeLabel) ? it.slice(stakeLabel.length) : it.startsWith(KILL_PREFIX) ? it.slice(KILL_PREFIX.length) : it;
    // U12 (Frame Quality Review — MEASURE EVERYTHING THE VIEWER READS): the
    // stems were a plain 42px fillText with no wrap — the longest shipped
    // stems ended 1770-1830 vs the slab's inner right edge 1770, spilling
    // onto the champagne field where cream text goes invisible. fitText
    // shrinks to the type floor and wraps downward, width-guarded.
    const stemX = 550 + ctx.measureText(stakeLabel + ' ').width;
    fitText(ctx, stem, stemX, itemY0 + i * itemPitch, W - 340 - 24 - stemX, 42, 600, FONT_UI,
      i % 2 === 0 ? PALETTE.creamDim : 'rgba(241,231,207,0.75)'); // U-S9: tokenized
    // D2 iterate (reviewer round 1): the item rows join the reading
    // registry — keepout.handBlocked re-solves the reaction fist off the
    // "WRONG ANSWER IF" glyphs it grazed in the AFTER render.
    registerText(`killCard:item${i}`, 550, itemY0 + i * itemPitch - 34, W - 950, 46);
    // the gold tick
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(440, itemY0 + i * itemPitch - 12);
    ctx.lineTo(462, itemY0 + i * itemPitch);
    ctx.stroke();
    ctx.restore();
  }
  // C2 RE-SPEC: the tall slab's lower band carries the register — a gold
  // hairline + the running rule the kill card enforces, so the panel's
  // bottom third is composed, not empty.
  if (tall) {
    // S-10 iterate (AFTER-render regression fix): the footer seats BELOW the
    // item stack — the spread item pitch (168) put row 2's baseline past the
    // slab-bottom seat (190+cardH-118) and the hazard chips printed through
    // the stakes. footY keys to whichever is lower: the stack's bottom + 56
    // or the certified slab-bottom seat.
    // VFX-REVIEW (V-02): the rail seats below the LAST ROW'S TRUE text
    // bottom — row baseline + its wrap drop + a 22px gutter — not just the
    // pitch math. Capped at 733 so a 62px chip row still ends ≤ 795,
    // outside the caption band.
    const lastTextBottom = itemY0 + (n - 1) * itemPitch + rowWrapDrop(n - 1);
    const footY = Math.min(733, Math.max(lastTextBottom + 22, slabY + cardH - 118));
    ctx.strokeStyle = rgba(PALETTE.gold, 0.4);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(550, footY);
    ctx.lineTo(W - 340, footY);
    ctx.stroke();
    // the running rule only prints when the footer band has no hazard chips
    // (S4: the chips and the rule text shared the band and printed through
    // each other on the beat-scoped cards).
    if (!(s.hazards as Array<[string, string]>)) {
      setFont(ctx, 28, 600);
      ctx.fillStyle = rgba('#F1E7CF', 0.72);
      ctx.textAlign = 'left';
      ctx.fillText('THE KILL CONDITIONS — ASKED BEFORE EVERY EXIT', 550, footY + 52);
    }
    // OWN THE KILL-CARD FRAME (Frame Quality Review §3.4): the hazard
    // mini-row from taxMine echoes as the slab's footer rail — muted chips,
    // the red keyline echoing on the rail so the bottom band carries
    // the frame's own stakes instead of empty dark.
    // S4: the hazards come from the BEAT (each exit's own stakes) — the
    // collar's §1259/§1092 chips no longer print under Exit 1.
    // S12 (audit report — THE TEMPLATE FILLER): the default hazard chips
    // printed another exit's risk vocabulary on beats that shipped no
    // props. No props → no footer chips.
    const khz: Array<[string, string]> = ((s.hazards as Array<[string, string]>) || []).slice(0, 3); // G3 (Visual Review Part 2): 4 micro-chips crowded the slab footer — cap at 3, larger each
    // VFX-REVIEW (V-02): same true-bottom seat for the hazard chips.
    const khzLastBottom = itemY0 + (n - 1) * itemPitch + rowWrapDrop(n - 1);
    const khzY = Math.min(733, Math.max(khzLastBottom + 22, slabY + cardH - 118)), khzH = 62,
      khzW = khz.length ? (W - 890 - (khz.length - 1) * 16) / khz.length : 0; // S12: no division by zero
    for (let i = 0; i < khz.length; i++) {
      const kp = clamp01((t - 900 - i * 120) / 400);
      if (kp <= 0) continue;
      ctx.save();
      ctx.globalAlpha = kp;
      const kx2 = 550 + i * (khzW + 16);
      // independent-review contrast fix: the chips lift off the slab (the
      // 0.6-alpha slab-on-slab fill read dark-on-dark at feed scale).
      ctx.fillStyle = 'rgba(241,231,207,0.12)';
      roundRect(ctx, kx2, khzY, khzW, khzH, 10);
      ctx.fill();
      ctx.strokeStyle = i === 0 ? '#D26A77' : rgba(PALETTE.gold, 0.35);
      ctx.lineWidth = i === 0 ? 2.5 : 1.5;
      ctx.stroke();
      // F-30/U6 (audit): footer hazard chips 20/15px → 26/22px — at the old
      // sizes the slab's footer text was below every type floor the engine
      // itself enforces (unreadable at feed scale).
      setFont(ctx, 26, 700);
      ctx.fillStyle = i === 0 ? '#D26A77' : '#E8D9B0';
      ctx.fillText(khz[i][0], kx2 + 16, khzY + 26);
      // UPGRADE U-07 (F-06): 22 → 26px footer body, at the hazard register.
      setFont(ctx, 26, 600);
      ctx.fillStyle = rgba('#F1E7CF', 0.72);
      ctx.fillText(khz[i][1], kx2 + 16, khzY + 50);
      ctx.restore();
    }
  }
  ctx.restore();

  // OWN THE KILL-CARD FRAME (Frame Quality Review §3.4 — supersedes the
  // earlier figureless register note): the staged host STANDS AT THE
  // SLAB'S EDGE — the lean-on-frame pattern, his forearm resting ON the
  // slab's left edge through the contact solve, weight visibly committed
  // — and the red stakes keyline ECHOES ON HIS SCARF (the scarf tone
  // rides the slab's own red), so the frame's drama and the cast share
  // one register.
  // B3 iterate (panel review): the hanging far arm at the hero rig read as
  // the very strap the scarf fix retired — the crossed refusal folds BOTH
  // limbs at the chest (and IS the beat's semantics: wrong answer if…).
  // F-17 (upgrade report Part 2 — THE HALF-EMPTY SLAB): the narrator steps
  // up to rig 2.05 — a subject beside the full-frame slab, not a bystander.
  // U2 (Frame Quality Review — HOST-IN-FRAME LAW): rig 2.05 at x=108 left
  // ~7px of the drawn torso past the left frame edge. hostXInFrame reserves
  // the torso half-width (56 rig units) + a 40px screen margin → x=155.
  // The figure stands AT the slab's left edge (the slab spans 150..W-150),
  // fully inside the frame.
  // UPGRADE F-27 (dark-on-dark figure): the host's ink-body mass
  // (#143829) sat on the emerald slab (#0E1F19) — near-identical darks, so
  // the figure read as half-swallowed by the panel. A one-light subject
  // halo (the engine's own subject-lift machinery) backs him out of the
  // slab's darkness: dark figure on lit halo on dark slab — the lean-on-
  // the-slab staging becomes readable.
  // U-AUDIT S-08 (THE SWALLOWED FIGURE): the halo alone left the ink limbs
  // vanishing into the slab (legs and near arm invisible, feet unreadable).
  // A CHAMPAGNE WASH under the figure — the card's own light spilling onto
  // the subject — separates every ink mass from the emerald field.
  // U2 (Frame Quality Review Part 3): the bespoke champagne wash retires —
  // the panelDark register (lit-edge rim + lifted inks + light contact pool)
  // now separates the figure from the slab, and the soft subject halo below
  // remains the engine-standard ambient lift. The old wash's hard edge read
  // as a white blob behind the head in the BEFORE render.
  // U-AUDIT P5 (visual audit Part 3 — THE HALF-OCCLUDED HOST): the host
  // stood at the slab's LEFT EDGE with his lower body inside the dark
  // panel — the panelDark lifted-ink register then printed his legs as
  // gray ghosts on the champagne half while his feet vanished into the
  // slab. The slab now starts at x=420 and the host stands fully on the
  // champagne floor at cx=255 in his NORMAL ink register (the red scarf
  // tone still echoes the stakes keyline) — one readable silhouette, no
  // swallowed limbs, a clean presenter-vs-board staging.
  subjectHalo(ctx, 300, 430, 300, 0.85);
  // S-05 (Part 2) + U5a (Part 3 — STAGING LAW): the crossed-arms bystander
  // beside the film's dramatic slab becomes the OPERATOR — rig 1.9 -> 2.1,
  // one step closer, and the near palm lands ON the first stake row's
  // keyline (x 452, y itemY0): the presenter points at the very row the VO
  // is reading, weight committed. Benchmark: the dramatic register keeps
  // its protagonist touching the decision surface; a bystander watermark
  // kills the beat (Part 2 S-05 / Part 3 U5).
  hostSmall(g, hostXInFrame(300, 2.1), 'pointR', 47, g.H * 0.66, 2.1, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined,
    // VFX-R2 F-14 (THE HAND IN THE TEXT MARGIN): the palm contact moves
    // 16px left of the kill-condition text column (452 -> 436) — the fist
    // lands on the slab's own left frame band, pointing AT the row it
    // reads without entering the column's margin (verified 661.5s/670.5s).
    { x: 436, y: itemY0, hand: 'palm', easeAt: 700 },
    undefined, undefined, undefined, undefined, undefined, '#C4586B', false);

  // F-30/U6 (audit): restore the citation signature on the film's most
  // dramatic card — every kill beat now carries its own source line.
  srcChip(g);

  // E3 REGISTER NOTE (review report E3): the kill card's dramatic register
  // is the emerald slab and the red stakes — now carried WITH the staged
  // host at its edge (the §3.4 ownership pass above).
}

// ── poolFund — the exchange fund pool ────────────────────────────────────────
export function poolFundScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'up');
  title(g, (s.title as string) || 'The exchange fund');
  srcChip(g);
  const mode = (s.mode as string) || 'contribute';
  // C7 MARKET-STANDARD FIX (review report C7 [P1] — THE DIAGRAM FLOATS
  // TINY): the pool radius scales to the beat it exists to sell — 190 →
  // 245 (+29% linear, the diagram now owns the left two-thirds) and the
  // center shifts left to open the right column for the trade ledger.
  const poolX = W * 0.385, poolY = H * 0.505, poolR = 245; // F40: the pool lifts 17px — its circle bottom (790) clears the caption zone (800)
  const ap = clamp01(t / 500);

  // the pool — a gilded ring
  ctx.save();
  ctx.globalAlpha = ap;
  ctx.strokeStyle = rgba(PALETTE.gold, 0.7);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(poolX, poolY, poolR * clamp01(t / 900), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = rgba(PALETTE.goldWash, 0.5);
  ctx.beginPath();
  ctx.arc(poolX, poolY, poolR * clamp01(t / 900), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // the pool's ingot heart — S14/U4: the film's ONE mark
  const iP = clamp01((t - 600) / 600);
  if (iP > 0) drawIngot(ctx, poolX, poolY, 62, PALETTE.gold);

  // the contributors — C7 MARKET-STANDARD FIX (review report C7 [P1] —
  // THE DIAGRAM CONTRADICTS ITS OWN CAPTION): the caption sells "one pool,
  // one hundred single stocks" and the diagram drew TEN dots ("your stock"
  // read as one of eleven — a finance-literate audience reads count
  // mismatches instantly). The pool now carries ONE HUNDRED stock dots in
  // a golden-angle spiral packing (the inner hole keeps the ingot heart
  // readable), staggered arrival; 'your stock' — the teal dot with the
  // gold owner's ring — reads as one OF THE HUNDRED.
  const contribP = clamp01((t - 300) / 1600);
  const N = 100;
  const GA = Math.PI * (3 - Math.sqrt(5));
  // VFX-REVIEW FIX (V-04 — THE STILL POOL): after the dots arrive the
  // spiral froze (consecutive-frame diff 0.49–0.90, the lowest of all 14
  // sampled motion runs) and a 120 s scene read as a diagram slide. The
  // portfolio now holds a slow golden-angle drift (0.02 rad/s — a lap in
  // ~5 min, felt not watched) and breathes with the film's own event
  // cadence pulse. Pure f(t): scrub-safe, deterministic.
  const drift = g.sceneT * 0.00005; // run clock — 0.05 rad/s, lap ~2 min, never snaps at seams
  const pulse = g.eventPulse ?? 0;
  for (let i = 0; i < N; i++) {
    const rr = (95 + (poolR * 0.82 - 95) * Math.sqrt((i + 0.5) / N)) * (1 + 0.014 * pulse);
    const ang = i * GA + 0.35 + drift;
    const ox = poolX + Math.cos(ang) * 640;
    const oy = poolY + Math.sin(ang) * 360;
    const p = easeInOutCubic(contribP);
    const x = lerp(ox, poolX + Math.cos(ang) * rr, p);
    const y = lerp(oy, poolY + Math.sin(ang) * rr, p);
    const dP = clamp01((t - 300 - (i % 25) * 48) / 500);
    if (dP <= 0) continue;
    ctx.save();
    ctx.globalAlpha = dP;
    ctx.fillStyle = i === 0 ? PALETTE.up : PALETTE.inkSoft;
    ctx.beginPath();
    ctx.arc(x, y, i === 0 ? 26 : 11, 0, Math.PI * 2);
    ctx.fill();
    if (i === 0) {
      // F-20 (QC report — THE PROTAGONIST DATUM): at r18 the viewer's own
      // position was 3% of the diagram's ink — findable, not unmissable (the
      // report's one-hero doctrine). The dot grows to 26, the owner's ring
      // to 34 @5px, and a 'YOUR STOCK' chip names it from 2.5s.
      // Benchmark: statCards' one-hero-per-frame rule (audit fix 2).
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, 34 + (t > 3000 ? 3 * Math.sin(t / 900) : 0), 0, Math.PI * 2);
      ctx.stroke();
      const yp = clamp01((t - 2500) / 400);
      if (yp > 0) {
        ctx.save();
        ctx.globalAlpha = yp;
        // I1b (premium review — THE BURIED CHIP): the white chip printed
        // mid-cloud — dots pressed in on every side and the label read as
        // part of the swarm. A 2px gold leader now ties the ring to the
        // chip and the chip docks beyond the cloud's edge, so the name
        // owns clear paper (overlap-gate rule: no text inside a data mass).
        const chipX = x + 66, chipY = y - 64;
        ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x + 34, y - 26);
        ctx.lineTo(chipX + 6, chipY + 30);
        ctx.stroke();
        chip(ctx, 'YOUR STOCK', chipX, chipY, { size: 26, bg: PALETTE.white, fg: PALETTE.up, border: rgba(PALETTE.up, 0.5) });
        ctx.restore();
      }
    }
    ctx.restore();
  }
  // the out-slices
  if (mode === 'redeem' || mode === 'step-up' || mode === 'illiquid' || mode === 'not-chosen') {
    const op = clamp01((t - 400) / 1200);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.35;
      const p = easeInOutCubic(op);
      // UPGRADE F-28: the slices land AT THE TRADE LEDGER's left edge
      // (they were mid-air at arbitrary offsets, unlabeled) — the exit has
      // a destination, and the destination is the card that prices it.
      // U-AUDIT P9 (visual audit Part 3): the old landX columns (W-560 −
      // i%5·26) fell INSIDE the ledger card (x = W-640, width 470) which
      // draws AFTER the dots — eight of ten exit dots buried themselves
      // under their own destination. The columns now land in the open
      // lane left of the card, with a 60px clear margin.
      const landX = W - 700 - (i % 5) * 26;
      const landY = poolY - 60 + (i % 3) * 44;
      const x = lerp(poolX + Math.cos(ang) * poolR * 0.5, landX, p);
      const y = lerp(poolY + Math.sin(ang) * poolR * 0.5, landY, p);
      ctx.save();
      ctx.globalAlpha = op * 0.9;
      ctx.fillStyle = PALETTE.up;
      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // the slices' label — one 27px chip at the landing zone once they land
    const lp3 = clamp01((t - 1400) / 500);
    if (lp3 > 0) {
      ctx.save();
      ctx.globalAlpha = lp3;
      setFont(ctx, 27, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'right';
      ctx.fillText('your slice — out to the trade', W - 620, poolY + 110);
      ctx.restore();
    }
  }
  // C7/C8: the trade ledger owns the right column — the beat's facts
  // (the count, the give-up, the basis) on the ledger card the data rooms
  // share; the right field stops being empty canvas.
  // S5/D12 (visual audit): the card shifts 170px further from the frame's
  // right edge — under the beat's camera zoom the old seat (W-550) cropped
  // the value column at the frame edge ('carried ove|'). Same card, safer lane.
  ledgerCard(ctx, W - 470 - 170, H * 0.235, 470, 96 + 3 * 58 + 74, 'THE TRADE — AT A GLANCE', [
    { label: 'your position', value: '1 of 100', tone: 'gold' },
    { label: 'the give-up', value: '20% illiquid', tone: 'down' },
    { label: 'your basis', value: 'carried over', tone: 'muted' },
  ], t, 600, 'a contribution is not a sale — §721');
  const label = (txt: string, y: number, tone: 'gold' | 'ink' | 'down' = 'ink', delay = 400) => {
    const lp = clamp01((t - delay) / 500);
    if (lp > 0) {
      ctx.save();
      ctx.globalAlpha = lp;
      ctx.fillStyle = tone === 'gold' ? PALETTE.goldDeep : tone === 'down' ? PALETTE.down : PALETTE.ink;
      // V11 FIX (Visual QA report — THE OVERFLOWING POOL LABEL): the
      // mode labels drew as one 40px centered line regardless of width —
      // the swapped mode's 55-character label ran 650px past the pool's
      // center into the trade ledger's column. Long labels now wrap to ≤2
      // centered lines at 34px (the measured wrap path).
      setFont(ctx, 40, 600);
      if (ctx.measureText(txt).width > 1100) {
        setFont(ctx, 34, 600);
        const lines2 = wrapText(ctx, txt, 1060, 34, 600).slice(0, 2);
        lines2.forEach((ln, li) => {
          ctx.textAlign = 'center';
          ctx.fillText(ln, poolX, y + li * 42);
        });
      } else {
        ctx.textAlign = 'center';
        ctx.fillText(txt, poolX, y);
      }
      ctx.restore();
    }
  };
  if (mode === 's721') label('§721 — A CONTRIBUTION IS NOT A SALE', poolY - poolR - 34, 'gold');
  // P1-3 (upgrade report — THE PACING GATE): the 79s pool group restages
  // at its midpoint — the step-up label arrives as a NEW event mid-hold
  // (the seam-arrival envelope rides the group's own half clock).
  {
    // U4 (Frame Quality Review — THE CAPTION BAND): the seam label sat at
    // poolY+poolR+40 = 846 — inside the pill band on 2-row beats. It takes
    // the same above-the-pool slot its sibling modes use (282).
    if ((g.sceneT ?? g.t) > 39600) label('THE STEP-UP — BASIS CARRIED, TAX DEFERRED', poolY - poolR - 34, 'ink', 0); // the 79.2s run's midpoint
  }
  if (mode === 'swapped') label('SINGLE-STOCK RISK → BROAD-MARKET RISK, ONE TRANSACTION', poolY - poolR - 34, 'ink', 300);
  if (mode === 'redeem') label('REDEEM → A DIVERSIFIED BASKET, YOUR ORIGINAL LOW BASIS', poolY - poolR - 34, 'ink');
  if (mode === 'step-up') label('HOLD TO DEATH → STEPPED-UP BASIS — THE GAIN VANISHES', poolY - poolR - 34, 'gold');
  if (mode === 'illiquid' || mode === 'not-chosen') {
    // U4: in not-chosen mode the label below the pool (886/928 wrapped —
    // fully plated by a 2-row pill) replaces the illiquid line in its
    // above-the-pool slot: one line, one message, clear of the band.
    if (mode !== 'not-chosen') label('20% OF THE POOL IS ILLIQUID — BY RULE', poolY - poolR - 34, 'down');
    const ip = clamp01((t - 700) / 600);
    if (ip > 0) {
      ctx.save();
      ctx.globalAlpha = ip;
      ctx.fillStyle = rgba(PALETTE.down, 0.22);
      ctx.beginPath();
      ctx.moveTo(poolX, poolY);
      ctx.arc(poolX, poolY, poolR * 0.86, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (mode === 'not-chosen') label('assets you did not choose, to satisfy a tax definition', poolY - poolR - 34, 'down', 900);
  }
  if (mode === 'contribute') label('100 investors · 100 single stocks · one pool', poolY - poolR - 34, 'ink');

  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the exit chapters were
  // figureless — a stick-man channel's retention contract is that the
  // character carries the argument, and here he was a recurring guest.
  // The certified side-host register (the B2 staging: the free left band,
  // gesture cycle aimed INTO the scene's content) joins this drawer.
  // B1 RE-SPEC (Frame Quality Review §B1) — two patterns on one drawer:
  // contribute mode = BALANCES-THE-NUMBER: the host balances the pool's
  // coin count on his palm (the ledger-resolved coinStack, §B8); every
  // other mode = ON-THE-DATA: he stands at the pool's left edge, palm
  // planted ON the gilded ring (the contact solve).
  if ((s.mode as string) === 'contribute') {
    hostSmall(g, 360, 'present', 33, g.H * 0.66, 1.8, 0, 'aha', 1.4, 1, true, 0.4,
      undefined, undefined, undefined, undefined, undefined,
      resolveProp('poolFund', 'coinStack', true) ? 'coinStack' : undefined);
  } else {
    // REACH LAW: the mark moves 24px toward the gilded ring so the palm
    // solve lands inside 1.15x span.
    hostSmall(g, 384, 'pointR', 33, g.H * 0.66, 1.8, 0, 'aha', 1.4, 1, true, 0.4,
      undefined, undefined, { x: 505, y: 615, hand: 'palm', easeAt: 700 },
      undefined, undefined, resolveProp('poolFund', 'holdCard', true) ? 'holdCard' : undefined);
  }
}

// ── driftChart — tracking error drift ────────────────────────────────────────
export function driftChartScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'down');
  title(g, (s.title as string) || 'Tracking error');
  srcChip(g);
  const mode = (s.mode as string) || 'drift';
  const ptsIdx: [number, number][] = [[0, 100], [0.3, 101.2], [0.6, 102.1], [1, 103.4]];
  const ptsFund: [number, number][] = [[0, 100], [0.3, 99.1], [0.6, 97.8], [1, 96.1]];
  lineChart(ctx, {
    x: 190, y: 300, w: W - 700, h: H * 0.42,
    series: [
      { name: 'the index', tone: 'muted', points: ptsIdx },
      { name: 'the basket — cannot sell', tone: 'down', points: partialPoints(ptsFund, clamp01(t / 2200)) },
    ],
    p: 1, t, gridLines: 4, showYAxis: true, lineWidth: 6,
    // U7 (visual audit Part 3 — THE UNIT-NOTE LAW): the drift chart ships
    // its unit line and x anchors — no more bare integers on dates-less axes.
    unitNote: 'relative wealth, start = 100',
    xLabels: [{ at: 0, label: 'start of window', anchor: 'start' as const }, { at: 1, label: 'year 7', anchor: 'end' as const }],
    // U24: the drift chart's own delta badge — the gap, on the plot.
    endpointLabel: '96.1',
    deltaBadge: { value: '−7.3 PTS', tone: 'down' },
  });
  // E2 MARKET-STANDARD FIX (review report E2 [P1] — "driftChart is two
  // thin lines"): THE GAP LEDGER (right column) — endpoint value labels
  // for both series, the delta badge, and the compounding benchmark note;
  // the premium-chart annotation vocabulary, on the beat's own clocks.
  const lw3 = 400, lx3 = W - lw3 - 80, ly3 = H * 0.235;
  ledgerCard(ctx, lx3, ly3, lw3, 96 + 3 * 58 + 74, 'THE GAP — AT YEAR 7', [
    { label: 'the index — endpoint', value: '103.4', tone: 'muted' },
    { label: 'the basket — endpoint', value: '96.1', tone: 'down' },
    { label: 'tracking error', value: '−7.3 PTS', tone: 'gold' },
  ], t, 500, '1.6% a year — and it compounds for seven years');
  // endpoint value labels ride the chart's right edge (the E2 vocabulary:
  // "value labels at the endpoint")
  // V12 FIX (Visual QA report — FLOATING ENDPOINT LABELS): the label y's
  // were computed from a hardcoded 95–104 range while the chart's real
  // scale is series min/max + 18% pad (94.8–104.7) — the numbers hovered
  // ~18px off the line tips. They now map through the chart's OWN bounds
  // helper, so they sit ON the endpoints they name.
  const ep3 = clamp01((t - 2100) / 500);
  if (ep3 > 0) {
    ctx.save();
    ctx.globalAlpha = ep3;
    const [bLo, bHi] = lineChartYBounds({ x: 190, y: 300, w: W - 700, h: H * 0.42, series: [
      { name: 'the index', tone: 'muted', points: ptsIdx },
      { name: 'the basket', tone: 'down', points: ptsFund },
    ], p: 1, t });
    const yv = (v: number) => 300 + H * 0.42 * (1 - (v - bLo) / (bHi - bLo));
    setFont(ctx, 26, 700, FONT_DISPLAY);
    // U7 iterate (panel review): the labels sat right of the plot tips —
    // under the info ledger's plate. Right-align them INSIDE the plot,
    // just left of their line tips: same adjacency, never plated.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText('103.4', 190 + (W - 700) - 16, yv(103.4) + 8);
    ctx.fillStyle = PALETTE.down;
    ctx.fillText('96.1', 190 + (W - 700) - 16, yv(96.1) + 8);
    ctx.restore();
  }
  // C-24 (Frame Quality Review): on 'punch' beats BOTH the chip and the
  // punch sentence lifted into the same safeY slot (732) and printed
  // through each other. The chip is the ledger footnote's twin (the card
  // already carries '1.6% a year — and it compounds for seven years'), so
  // on the punch beat the sentence owns the band alone; the chip keeps
  // 'compounds'.
  if (mode === 'compounds') {
    const dp = clamp01((t - 500) / 600);
    if (dp > 0) {
      ctx.save();
      ctx.globalAlpha = dp;
      chip(ctx, '1.6% TRACKING ERROR — AND IT COMPOUNDS FOR SEVEN YEARS', 190, safeY(H * 0.79, H, 56), { size: 32, bg: rgba(PALETTE.down, 0.13), fg: PALETTE.down, border: rgba(PALETTE.down, 0.5) });
      ctx.restore();
    }
  }
  if (mode === 'punch') {
    const pp = clamp01((t - 300) / 600);
    if (pp > 0) {
      ctx.save();
      ctx.globalAlpha = pp;
      setFont(ctx, 54, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'left';
      ctx.fillText('Not quite the index. Not customizable. Cannot be left.', 190, safeY(H * 0.87, H, 44));
      ctx.restore();
    }
  }

  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the exit chapters were
  // figureless — a stick-man channel's retention contract is that the
  // character carries the argument, and here he was a recurring guest.
  // The certified side-host register (the B2 staging: the free left band,
  // gesture cycle aimed INTO the scene's content) joins this drawer.
  // the driftChart host stands INSIDE the plot (declared depth — §B2's law:
  // designed occlusion is declared, accidental plating is not).
  declareHostContact('lineChart:plot@190');
  // HOLDS THE OBJECT: the drift card leans off the forearm (ledger-resolved).
  hostSmall(g, 400, 'pointR', 33, g.H * 0.66, 1.85, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined, undefined, undefined, undefined,
    resolveProp('driftChart', 'holdCard', true) ? 'holdCard' : undefined);
}

// ── explodeGrid — direct indexing ────────────────────────────────────────────
export function explodeGridScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  // VFX-REVIEW FIX (V-01/V-03 — THE RESET STROBE): g.t is the BEAT clock
  // (director.ts sets t: bt), so every beat of this 5-beat scene re-ran the
  // "1 ETF" intro + the full 200-tile radiation — five identical explosions
  // per run, each opening ~1.5 s on a washed near-empty stage (measured
  // mean luma 223 vs 198 when built). Entrances now key to g.sceneT — the
  // sceneKey-run clock that never resets (see SceneCtx docs) — so the grid
  // builds ONCE and every later beat modifies a LIVE grid. Mode overlays
  // (chips, wash hero, harvest ticks) stay beat-local by design.
  const et = g.sceneT;
  room(g, 'up');
  title(g, (s.title as string) || 'Direct indexing');
  srcChip(g);
  const mode = (s.mode as string) || 'intro';
  // UPGRADE F-30: the grid shortens (0.46 → 0.39 of H) so its bottom row
  // clears the verdict chip (which safeY seats at 732) — the chip no
  // longer prints across the tiles it summarizes.
  const gx = 190, gy = H * 0.28, gw = W - 700, gh = H * 0.39;
  const cols = 20, rows = 10;
  const cwTile = gw / cols, chTile = gh / rows;
  // ON THE DATA (Frame Quality Review §3.3): the mark stands ON the grid's
  // baseline — the plot line IS his ground, the shadow seats on the mass,
  // parallax rides the data's plane — and the far/rest split draws him
  // AROUND the tile field (far pass after the loop's first half, rest after).
  // U4 (Frame Quality Review — THE CAPTION BAND): the grid's base line
  // (802) put the standing host's shadow band to ~836 — inside the pill
   // band. The stance line caps at 764 (shadow bottom 798): the host stands
   // ON the grid's last tile row, clear of the caption zone.
  const gridBase = Math.min(gy + gh + 3, 764);
  // V13: the harvested count — the grid states its own result (the number
  // the VO rounds: "hundreds of names", "losses harvested this year").
  let harvestedCount = 0;
  // one fund tile that explodes into the grid (VFX-REVIEW: once per run)
  const ex = clamp01((et - 300) / 700);
  if (ex < 1) {
    ctx.save();
    ctx.globalAlpha = 1 - ex;
    gildedCard(ctx, gx + gw / 2 - 130, gy + gh / 2 - 80, 260, 160, rgba(PALETTE.gold, 0.3));
    setFont(ctx, 40, 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.fillText('1 ETF', gx + gw / 2, gy + gh / 2 + 4);
    ctx.restore();
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      // V13 FIX (Visual QA report — THE EXPLOSION WITHOUT AN ORIGIN): the
      // tiles arrived in row order while the "1 ETF" card sat centered —
      // the read was "tiles materialise over a dying card". The arrival
      // now radiates FROM the card: each tile's delay keys to its distance
      // from the grid center, so one fund visibly becomes many.
      const dc = Math.hypot(c - cols / 2 + 0.5, r - rows / 2 + 0.5);
      // VFX-REVIEW: run-clock arrival (build once) + a small arrival
      // overshoot on the alpha so each tile's landing reads (V-13) without
      // per-tile state.
      const tpRaw = clamp01((et - 350 - dc * 26) / 400);
      const tp = tpRaw <= 0 ? 0 : Math.min(1, tpRaw * (1 + 0.22 * Math.sin(Math.min(1, tpRaw) * Math.PI)));
      if (tp <= 0) continue;
      const h = hashStr(`tile-${i}`);
      const loser = h < 0.38;
      const harvested = (mode === 'harvest' || mode === 'offset' || mode === 'wash' || mode === 'alpha') && loser && h < 0.38;
      if (harvested && (mode === 'harvest' || mode === 'offset' || mode === 'alpha')) harvestedCount++;
      const x = gx + c * cwTile + 3, y = gy + r * chTile + 3;
      ctx.save();
      ctx.globalAlpha = tp;
      if (harvested && mode !== 'wash') {
        ctx.fillStyle = rgba(PALETTE.down, 0.78);
      } else if (loser) {
        ctx.fillStyle = rgba(PALETTE.down, 0.4);
      } else {
        ctx.fillStyle = rgba(PALETTE.up, 0.34);
      }
      roundRect(ctx, x, y, cwTile - 6, chTile - 6, 8);
      ctx.fill();
      if (harvested && (mode === 'harvest' || mode === 'offset' || mode === 'alpha')) {
        // the harvest tick
        ctx.strokeStyle = PALETTE.white;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + chTile / 2);
        ctx.lineTo(x + cwTile / 2 - 4, y + chTile - 10);
        ctx.lineTo(x + cwTile - 10, y + 8);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  const chipLine = (txt: string, tone: 'down' | 'up', delay = 500) => {
    const cp = clamp01((t - delay) / 500);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      // B10 iterate (panel review): the lifted chip row sat in the bigger
      // host's leg zone — the strip starts right of the presenter column.
      chip(ctx, txt, 430, safeY(H * 0.79, H, 56), { size: 32, bg: tone === 'down' ? rgba(PALETTE.down, 0.13) : rgba(PALETTE.up, 0.13), fg: tone === 'down' ? PALETTE.down : PALETTE.up, border: rgba(tone === 'down' ? PALETTE.down : PALETTE.up, 0.5) });
      ctx.restore();
    }
  };
  if (mode === 'losers') chipLine('EVEN IN AN UP YEAR — SOME CONSTITUENTS ARE DOWN', 'down');
  if (mode === 'harvest') chipLine('SELL THE LOSERS · BOOK THE LOSS · STAY INVESTED', 'up');
  if (mode === 'offset') chipLine('THE LOSSES OFFSET THE GAINS FROM SELLING YOUR POSITION', 'up');
  if (mode === 'wash') chipLine('31 DAYS — OR THE LOSS IS DISALLOWED', 'down');
  // UPGRADE U-R2 (number-first data frames): the wash beat's ONE hero
  // number - the rule's 31-day window as a serif figure on an ivory plate
  // over the grid. The chip line keeps the full rule text; the hero owns
  // the read.
  if (mode === 'wash' && (s.hero as string | undefined)) {
    const hp = clamp01((t - 600) / 500);
    if (hp > 0) {
      ctx.save();
      ctx.globalAlpha = hp;
      ctx.fillStyle = 'rgba(253,252,248,0.93)';
      ctx.strokeStyle = rgba(PALETTE.ink, 0.28);
      ctx.lineWidth = 2;
      roundRect(ctx, W * 0.5 - 330, H * 0.34, 660, 260, 24);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      heroNumber(ctx, { text: '31', sub: 'DAYS — OR THE LOSS DIES', x: W * 0.5,
        y: H * 0.34 + 180, size: 210, align: 'center', alpha: hp });
    }
  }
  if (mode === 'alpha') chipLine('HUNDREDS OF NAMES · YEAR-ROUND · "TAX ALPHA"', 'up');
  // V13: the harvest count — a numeral the beat owns (top-right of the
  // grid, inside its band, on the harvest modes' clocks).
  // S-2c (review Part 3): the counter + label move INTO the title band
  // (right-aligned, above the grid) — the old seat (gx+gw+26) shared a
  // 200px strip with the magnifier and the host's grip; the numeral read
  // clipped and the label plated. Registered so the lane law protects it.
  if (mode === 'harvest' || mode === 'offset' || mode === 'alpha') {
    const hp = clamp01((t - 900) / 500);
    if (hp > 0) {
      ctx.save();
      ctx.globalAlpha = hp;
      goldNumeral(ctx, String(harvestedCount), gx + gw - 24, gy - 40, 54, 1, 'right');
      setFont(ctx, 28, 600); // F-36/U6: 24px label was below the engine's own floors
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'right';
      ctx.fillText('losses harvested', gx + gw - 24 - 108, gy - 34);
      registerText('explodeGrid:count', gx + gw - 460, gy - 76, 440, 76);
      ctx.restore();
    }
  }
  // U5 (Visual QA report — CHAPTER-CONTINUITY PROPS): the magnifier — the
  // direct-indexing chapter's held object. The narrator inspects the tile
  // field through it: gold rim, glass wash, a handle anchored toward his
  // grip, one highlighted tile under the glass (ledger-resolved).
  if (resolveProp('explodeGrid', 'magnifier', true) && t > 700) {
    const mp = clamp01((t - 700) / 500);
    if (mp > 0) {
      // U3 (Frame Quality Review — HELD MEANS HELD): the glass moves into
      // the near arm's true reach and the handle END becomes the contact
      // target — the palm solves onto the handle instead of floating 253px
      // short of a decal.
      // F-36 (audit): the glass hangs at the grid's RIGHT edge so the
      // narrator (relocated to the right lane — he no longer stands inside
      // the tile field plating a column) can actually grip it.
      // UPGRADE F-30: the lens parks RIGHT OF the grid (fully clear of the
      // last tile column and the losses-harvested label) instead of
      // overlapping both; the host's grip follows the handle.
      const mgx = gx + gw + 74, mgy = gy + gh * 0.38, mgr = 66;
      ctx.save();
      ctx.globalAlpha = mp;
      // handle first (under the rim), angled back to the host's grip zone
      ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(mgx + mgr * 0.72, mgy + mgr * 0.72);
      ctx.lineTo(mgx + mgr * 1.55, mgy + mgr * 1.75);
      ctx.stroke();
      // glass
      ctx.fillStyle = rgba('#FFFFFF', 0.28);
      ctx.beginPath();
      ctx.arc(mgx, mgy, mgr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(mgx, mgy, mgr, 0, Math.PI * 2);
      ctx.stroke();
      // the tile the glass reads — a coral tile (the loser being found)
      ctx.fillStyle = rgba(PALETTE.down, 0.6);
      roundRect(ctx, mgx - 30, mgy - 16, 56, 32, 6);
      ctx.fill();
      ctx.strokeStyle = PALETTE.white;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mgx - 20, mgy + 2);
      ctx.lineTo(mgx - 6, mgy + 10);
      ctx.lineTo(mgx + 16, mgy - 10);
      ctx.stroke();
      ctx.restore();
    }
  }
  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the certified side-host register
  // (the B2 staging: the free left band, gesture cycle aimed INTO the
  // scene's content) joins this exit-chapter drawer.
  {
    // F-36 (audit): the host leaves the tile field — standing ON the grid
    // plated a full tile column (verified on sheet 3). He stages in the
    // right lane (1490-1750, clear of the grid's 1410 edge) and grips the
    // magnifier at its new position by the grid's edge.
    // F37 (Part 2 — THE GRIP MISS): the contact target was computed from a
    // DIFFERENT magnifier geometry and sat 157px from the drawn handle end.
    // F-22 (QC report — THE FLOATING PALM, the logged UNRESOLVED item): the
    // grip target re-derives the magnifier's OWN geometry — the same
    // constants the draw block uses above — so the palm solves onto the
    // drawn handle end (1586, 577) exactly. The prop draw is independent of
    // the contact (it draws before the host calls), verified on the AFTER
    // render: lens visible AND palm on the handle.
    const mgripX = gx + gw + 74 + 66 * 1.55, mgripY = gy + gh * 0.38 + 66 * 1.75;
    hostSmall(g, W - 300, 'pointL', 36, gridBase, 1.9, 0, 'aha', 1.4, 1, false, 0.4,
      undefined, undefined, { x: mgripX, y: mgripY, hand: 'palm' }, undefined, undefined, undefined, 'far');
    hostSmall(g, W - 300, 'pointL', 36, gridBase, 1.9, 0, 'aha', 1.4, 1, false, 0.4,
      undefined, undefined, { x: mgripX, y: mgripY, hand: 'palm' }, undefined, undefined, undefined, 'rest');
  }
}

// ── payoffDiagram — the Cuban collar ─────────────────────────────────────────
export function payoffDiagramScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'gold');
  title(g, (s.title as string) || 'The collar');
  srcChip(g);
  const mode = (s.mode as string) || 'floor';
  // S12/S14 (audit report — THE EMPTY RIGHT THIRD): the collar beats left
  // x 1410-1880 bare except the source chip. When the beat ships the trade's
  // own numbers, a compact ledger owns the column — the collar as a
  // three-row deal ticket in the house card language.
  const tradeFloor = s.floor as string | undefined;
  const tradeCeil = s.ceiling as string | undefined;
  const tradePrem = s.premium as string | undefined;
  const hasTradeCard = !!(tradeFloor && tradeCeil);
  const tradeRows: Array<[string, string, string]> = hasTradeCard
    ? [['FLOOR', tradeFloor as string, 'held'],
       ['CEILING', tradeCeil as string, 'sold'],
       ['PREMIUM', tradePrem as string, 'net']]
    : [];
  const cx = 190, cy = 300, cw = W - 700, ch = H * 0.44;
  if (tradeRows.length) {
    const lp = clamp01((t - 500) / 700);
    if (lp > 0) {
      ctx.save();
      ctx.globalAlpha = lp;
      const lx = 1408, ly = 468, lw = 466, lh = 232;
      registerRect('payoff:tradeCard', lx, ly, lw, lh);
      gildedCard(ctx, lx, ly, lw, lh, rgba(PALETTE.gold, 0.3));
      setFont(ctx, 30, 700);
      // F-4: reading-size gold — the trade-ticket head uses goldText (4.9:1)
      ctx.fillStyle = PALETTE.goldText;
      ctx.textAlign = 'left';
      ctx.fillText('THE TRADE', lx + 36, ly + 52);
      tradeRows.forEach(([k, v, sub], i) => {
        const ry = ly + 92 + i * 46;
        setFont(ctx, 28, 700);
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.fillText(k, lx + 36, ry);
        setFont(ctx, 34, 700, FONT_DISPLAY);
        ctx.fillStyle = PALETTE.ink;
        ctx.fillText(v, lx + 150, ry);
        // U6-consistency: the row note floors at 28 with a SHORT word — the
        // first ledger shipped 22px sub-floor phrases.
        setFont(ctx, 28, 600);
        ctx.fillStyle = PALETTE.inkFaint;
        ctx.fillText(sub, lx + 288, ry);
      });
      ctx.restore();
    }
  }

  // the band — floor at 85, ceiling at 205 on a 0..260 range
  // VFX-R3 FIX (V-15 — THE HOOK BEAT UNDER-STAGED): the collar's first
  // beat drew its band at t=400/800 and its floor line over 1.6s — the
  // sample frame held a mostly-empty plot while the narration set up the
  // most famous trade in the video. The floor beat now arrives at the
  // pace the verdict beats use: band from 200ms/600ms, line over 900ms.
  // Benchmark: "the diagram should own the frame from the first second"
  // (report V-15) — the film's own numbers-before-data doctrine.
  const yOf = (v: number) => cy + ch - (v / 260) * ch;
  const bandP = mode === 'floor' ? clamp01((t - 200) / 600) : clamp01(t / 600);
  if (bandP > 0) {
    ctx.save();
    ctx.globalAlpha = bandP * 0.18;
    ctx.fillStyle = PALETTE.up;
    // UPGRADE U4: the fill clears the y-axis label gutter (44px).
    ctx.fillRect(cx + 44, yOf(85), cw - 44, yOf(0) - yOf(85));
    ctx.restore();
  }
  if ((mode === 'ceiling' || mode === 'path' || mode === 'cost')) {
    const cp = clamp01((t - 500) / 800);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp * 0.15;
      ctx.fillStyle = PALETTE.gold;
      // F24 (Part 2 — THE BAND GUTTERS): the ceiling band started at the
      // plot's raw left edge while the floor band reserves the 44px axis
      // gutter (U4) — the two bands drew inconsistent left edges on the
      // payoff diagram. The ceiling band reserves the same gutter.
      // Benchmark: parallel chart bands share their edges (Part 2 F24).
      ctx.fillRect(cx + 44, yOf(260), cw - 44, yOf(205) - yOf(260));
      ctx.restore();
    }
  }
  // V15 FIX (Visual QA report — THE UNLABELLED STRIKE AXIS): the payoff
  // diagram's y-axis printed bare numerals while the strikes ARE the beat's
  // point; the axis carries its unit ($ stock price).
  {
    const axP2 = clamp01((t - 200) / 400);
    if (axP2 > 0) {
      ctx.save();
      ctx.globalAlpha = axP2 * 0.85;
      // UPGRADE U-07 (F-06): 22 → 27px unit note.
      setFont(ctx, 27, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'left';
      ctx.fillText('stock price, $', cx, cy - 14);
      ctx.restore();
    }
  }
  const draw = (mode === 'path' || mode === 'cost') ? 1 : clamp01(t / 900); // VFX-R3 (V-15): the floor line lands inside the first second
  const FLOOR: [number, number][] = [[0, 85], [1, 85]];
  const CEIL: [number, number][] = [[0, 205], [1, 205]];
  const PATH: [number, number][] = [[0, 95], [0.3, 160], [0.55, 232], [0.75, 180], [1, 26]];
  // F-34 (audit): CUBAN DRAWS IN THE FAR PASS — the suit figure was drawn
  // after lineChart, so the stock path disappeared behind his torso for
  // ~130px (verified on sheet 3). Same split-draw grammar the barsCompare
  // far/near passes use: figure behind the data, name chip in front.
  if (mode === 'path') {
    const cubanP = clamp01((t - 300) / 600);
    if (cubanP > 0) {
      ctx.save();
      ctx.globalAlpha = cubanP;
      // UPGRADE F-31: the suit stands at the path's LEFT third (0.46 →
      // 0.30) — at 0.46 the Yahoo path (peaking 232) passed behind his
      // whole torso; at 0.30 the path rides above his head and only the
      // floor line he holds passes at his feet.
      drawStickmanV2(ctx, cx + cw * 0.30, yOf(85) + 4, 1.30, t,
        // U-AUDIT U6 (THE TWIN READ): the Cuban suit now differs from the
        // host at any rig — the tie kite runs 1.5x local width and the gaze
        // commits DOWN the price path (his own object), while the host
        // presents at the cap line. Pose/gaze/accessory: a cast member,
        // never a cloned host.
        { pose: POSES.crossed, variant: 'suit', look: 0.5, scarf: false, suitTieScale: 1.5 }, 23);
      ctx.restore();
    }
  }
  const series: SeriesSpec[] = [];
  if (mode === 'path' || mode === 'cost') {
    series.push({ name: 'Yahoo', tone: 'down', points: partialPoints(PATH, clamp01(t / 2600)) });
  }
  series.push({ name: 'floor $85', tone: 'up', points: partialPoints(FLOOR, draw) });
  if (mode === 'ceiling' || mode === 'path' || mode === 'cost') series.push({ name: 'ceiling $205', tone: 'gold', points: partialPoints(CEIL, draw) });
  lineChart(ctx, {
    x: cx, y: cy, w: cw, h: ch, series, p: 1, t, gridLines: 4, showYAxis: true, lineWidth: 6,
    // U7 (visual audit B9 — THE MEANINGLESS FLOOR AXIS): with only the flat
    // $85 series, autoscale collapsed the axis to 84/85/86 while the scene's
    // decorative bands mapped a 0..260 range — band and line did not share
    // coordinates. The chart now rides the scene's own scale, so the floor
    // band, the ceiling band and the line are one coordinate system.
    fixedY: [0, 260],
  });
  // C4 RE-SPEC (Frame Quality Review §C4): the payoff diagram names its
  // own x-axis — the band under the plot carries the axis annotation from
  // the beat's first third (the chips land INTO a committed band).
  {
    const axP = clamp01((t - 300) / 500);
    if (axP > 0) {
      ctx.save();
      ctx.globalAlpha = axP;
      // U4 (Frame Quality Review — THE CAPTION BAND): the axis rule (811)
      // and labels (843) sat inside the caption band on 2-row beats. The
      // annotation now reads as the plot's inner baseline: rule at 769,
      // labels at 793 — clear of CAPTION_ZONE_TOP (800).
      ctx.strokeStyle = rgba(PALETTE.shadow, 0.22);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy + ch - 6);
      ctx.lineTo(cx + cw, cy + ch - 6);
      ctx.stroke();
      // UPGRADE U-07 (F-06): 22 → 27px x-axis labels.
      setFont(ctx, 27, 600);
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.textAlign = 'left';
      ctx.fillText('NOW', cx, cy + ch + 18);
      ctx.textAlign = 'center';
      ctx.fillText('TIME TO EXPIRY', cx + cw / 2, cy + ch + 18);
      ctx.textAlign = 'right';
      ctx.fillText('AT EXPIRY', cx + cw, cy + ch + 18);
      ctx.restore();
    }
  }
  const markChip = (txt: string, x: number, y: number, tone: string, delay: number, size = 30) => {
    const cp = clamp01((t - delay) / 500);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      const main = tone === 'up' ? PALETTE.up : tone === 'gold' ? PALETTE.goldDeep : PALETTE.down;
      chip(ctx, txt, x, y, { size, bg: rgba(main, 0.13), fg: main, border: rgba(main, 0.5) });
      ctx.restore();
    }
  };
  if (mode === 'floor') {
    markChip('THE FLOOR — SELL AT $85 NO MATTER WHAT', cx + 40, cy + 16, 'up', 400);
    // F-23 (QC report — THE SPARSEST CHART IN THE FILM): floor mode shipped
    // one green band in an empty 0-260 plot for a whole beat. The plot gains
    // its own coordinate furniture — the dashed ceiling hairline (the line
    // the ceiling mode draws), its gold chip, and the stock's NOW marker at
    // $95 — elements that already exist in the scene's other modes. No new
    // ideas; the empty register fills with the collar's own geometry.
    // Benchmark: lineChart's plot-frame-is-content doctrine (v10.1).
    const ceilP = clamp01((t - 900) / 700);
    if (ceilP > 0) {
      ctx.save();
      ctx.globalAlpha = ceilP;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.75);
      ctx.lineWidth = 3.5;
      ctx.setLineDash([14, 12]);
      ctx.beginPath();
      ctx.moveTo(cx + 44, yOf(205));
      ctx.lineTo(cx + cw, yOf(205));
      ctx.stroke();
      ctx.setLineDash([]);
      setFont(ctx, 27, 600);
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.textAlign = 'right';
      // F4.5 (review — CLIPPED ANNOTATION): the label right-anchored on the
      // plot's right edge, which sits outside the safe margin under the
      // camera push ('e ceiling' clipped at 1306.1s). It anchors on the
      // safe-margin line instead — inside the frame by construction.
      ctx.fillText('$205 — the ceiling', Math.min(cx + cw - 12, W - 130), yOf(205) - 12);
      ctx.strokeStyle = rgba(PALETTE.ink, 0.55);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + 44, yOf(95) - 14);
      ctx.lineTo(cx + 44, yOf(95) + 14);
      ctx.stroke();
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'left';
      ctx.fillText('$95 today', cx + 58, yOf(95) + 8);
      ctx.restore();
    }
  }
  // FIX F-12 (VFX review — CHIP ON ITS OWN LINE): the ceiling chip sat 40px
  // above the plot top, grazing the dashed ceiling line it labels and the
  // host's head zone. It lifts a further 24px and drops one chip size (30 ->
  // 27) — clear of the dash, clear of the figure (premium broadcast rule:
  // a label never touches the thing it names).
  if (mode === 'ceiling') markChip('THE CEILING — YOU MUST SELL AT $205', cx + cw * 0.55, cy - 64, 'gold', 400, 27);
  if (mode === 'path') markChip('CAPPED ABOVE 205 · HELD AT 85', cx + 40, cy + 16, 'up', 500);
  if (mode === 'cost') {
    // F-32 (audit): the scene title already carries this exact line — the
    // in-chart copy printed the same sentence TWICE on the beat (verified
    // on motion strip E). Gate on normalized equality; the punch fires
    // only when the title says something else.
    const norm = (x: string) => x.toLowerCase().replace(/[—–\-:.,]/g, ' ').replace(/\s+/g, ' ').trim();
    const titleSaysIt = norm((s.title as string) || '').includes(norm('The cost: the upside you surrender.'));
    if (!titleSaysIt) {
      const vp = clamp01((t - 600) / 600);
      if (vp > 0) {
        ctx.save();
        ctx.globalAlpha = vp;
        setFont(ctx, 44, 700, FONT_DISPLAY);
        ctx.fillStyle = PALETTE.ink;
        ctx.textAlign = 'left';
        ctx.fillText('The cost: the upside you surrender.', cx, cy - 48);
        ctx.restore();
      }
    }
  }

  // B2 MARKET-STANDARD FIX (review report B2 [P1] — NO PRESENTER IN THE
  // DATA CHAPTERS): the collar's payoff diagram gets its narrator — he
  // stands in the free right column (the chart spans x 190-1410), his
  // gesture cycle pointing back INTO the payoff bands.
  // REACH LAW: the mark moves 14px toward the chart edge so the floor
  // palm lands inside 1.15x span.
  // REACH LAW (the D4 pattern): with numberNamed routed to every beat
  // (§3.5), the collar-cost landing now fires the take in the same window
  // — the take's torso bounce moved the root 204px from the chip (span
  // 175, limit 201). The mark moves 16px closer so the drawn chain stays
  // inside 1.15x span in the reaction window (the sweep arbitrates).
  // U-AUDIT S-06 / U4 (THE HAND THAT STOPS SHORT): the host stood at x=1520 —
  // 110px PAST the plot's right edge (cx+cw=1410) — so the reach solve fell
  // short of the floor line and the hand pointed at empty background (the
  // money line unreached). The presenter now stages INSIDE the plot at
  // 82% of its width, and the contact plants ON the drawn floor line left
  // of him — the hand touches the data it narrates.
  const payoffHostX = cx + cw * 0.82;
    // U-AUDIT S-06 (iter 2): the floor beat presents with the LOW open arm
  // ('present') so the extended hand rides AT the floor line's level, not
  // on the 200-gridline above it.
  hostSmall(g, payoffHostX, mode === 'cost' ? 'leanOnK' : 'present', 34, g.H * 0.66, 1.8, reactionAt('e4-collar', g.t, g.d) > 0 ? 1 : 0, 'aha', 1.5, 1.2, true, 0.4,
    undefined, undefined,
    // F-33 (audit): the lean's contact plants ON THE DRAWN FLOOR LINE
    // (yOf(85)+2) — the fixed [0,260] scale shares coordinates with the
    // chart, so the cane visually plants on the floor it is about.
    { x: payoffHostX - 90, y: yOf(85) + 2, hand: 'palm', easeAt: 1300 },
    // U-AUDIT U6: the host's head commits toward the Cuban suit (his scene
    // partner) — the two figures read as cast in conversation, not clones.
    'left', undefined, undefined, undefined,
    // E3: on the cost beat the free weight-shift verb stages the surrender
    // — he LEANS, worn, on the frame's K stem (the grip pose key).
    // E5: on the floor beat he WALKS to the collar's free column.
    mode === 'floor' ? 950 : undefined);

  // U4 (visual audit — CAST THE MONEY MOMENTS): the CUBAN name chip rides
  // the near pass (after lineChart) — the figure itself draws FAR, behind
  // the path (F-34). The chip is cast, never the host twice.
  if (mode === 'path') {
    const cubanP = clamp01((t - 300) / 600);
    if (cubanP > 0) {
      ctx.save();
      ctx.globalAlpha = cubanP;
      // C-16 (Frame Quality Review — THE CAST MUST NOT READ AS THE HOST
      // TWICE): the in-chart protagonist carries his name chip — a suit
      // with a name reads as a character, never as the host twice.
      chip(ctx, 'CUBAN', cx + cw * 0.46 - 56, yOf(85) - 372, { size: 34, bg: PALETTE.goldWash, fg: PALETTE.goldDeep, border: rgba(PALETTE.gold, 0.6) });
      ctx.restore();
    }
  }

  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the exit chapters were
  // figureless — a stick-man channel's retention contract is that the
  // character carries the argument, and here he was a recurring guest.
  // 2.1 supersedes the plain left-column staging: the single presenter
  // stands at the cap line and TOUCHES it (the contact solve above) —
  // the double-host frame this drawer briefly carried is dead.
}

// ── taxMine — the collar tax minefield ───────────────────────────────────────
export function taxMineScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'down');
  title(g, (s.title as string) || 'The tax minefield');
  srcChip(g);
  const mode = (s.mode as string) || 's1259';
  const mineCard = (head: string, sub: string, delay: number, tone = 'down', hero = false) => {
    const cp = clamp01((t - delay) / 550);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      gildedCard(ctx, 190, H * 0.30, W - 660, 190, rgba(PALETTE.down, 0.25));
      setFont(ctx, hero ? 96 : 50, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'left';
      ctx.fillText(head, 240, H * 0.30 + 84);
      setFont(ctx, 34, 400);
      ctx.fillStyle = PALETTE.inkSoft;
      // B4 RE-SPEC (Frame Quality Review §B4 — EVERY STRING PASSES THE
      // FIT CHECK): the sub-line wraps into the card's own width (the
      // house wrapText path) — the 'Facts-and-circum' frame-edge clip
      // is dead; two lines fit the 190px card head room.
      const subLines = wrapText(ctx, sub, W - 660 - 100, 34, 400);
      subLines.slice(0, 2).forEach((sl, i) => ctx.fillText(sl, 240, H * 0.30 + 146 + i * 44));
      ctx.restore();
    }
  };
  // UPGRADE U-R2 (number-first data frames): when the beat ships `hero`,
  // the active rule's head prints at hero size (96px serif - the frame's
  // one figure) instead of the 50px card head.
  const mineHero = (s.hero as string | undefined) !== undefined;
  if (mode === 's1259') mineCard(mineHero ? '§1259' : '§1259 — CONSTRUCTIVE SALE', 'hedge away substantially all risk = treated as sold. Tax now, on the entire gain.', 300, 'down', mineHero);
  if (mode === 'band') mineCard('NO OFFICIAL SAFE HARBOR', 'practitioners want a 15%+ band between floor and ceiling — a rule of thumb, not law. Facts-and-circumstances; audit risk.', 300);
  if (mode === 's1092' || mode === 'whipsaw') mineCard('§1092 — THE WHIPSAW', 'the call premium is taxable now; the put loss is deferred — you can owe tax and be barred from the matching deduction.', 300);
  if (mode === 'otc') mineCard('THE OTC WORKAROUND', 'one combined contract mitigates the whipsaw — and adds dealer counterparty risk that OCC-cleared listed options do not carry.', 300);
  // E1/E4 MARKET-STANDARD FIX (review report E1 [P0] — "taxMine at mid-beat
  // is one card in a pink field"): THE MINEFIELD MAP — the four hazards as
  // a full-width row of mini-cards under the active rule's card, the
  // active one gold-highlighted, the rest muted. The frame becomes a MAP
  // of the minefield instead of one floating card; the map row replaces
  // the floating 'whipsaw' chip (the highlight carries it).
  const hazards: Array<[string, string]> = [
    ['§1259', 'CONSTRUCTIVE SALE'],
    ['§1092', 'THE WHIPSAW'],
    ['NO SAFE', 'HARBOR'],
    ['OTC', 'COUNTERPARTY'],
  ];
  const activeIdx = mode === 's1259' ? 0 : mode === 'band' ? 2 : mode === 's1092' || mode === 'whipsaw' ? 1 : 3;
  // S-2b iterate (independent review): the map row matches the rule card's
  // width (W-660) — the old full-width row (to W-190) left NO right lane,
  // and every right-side staging plated its last card.
  const hzY = H * 0.545 + 16, hzH = 118, hzW = (W - 660 - 3 * 20) / 4; // FIX F-13: the hazard row drops 16px so the active chip clears the white card's bottom border
  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the exit chapters were
  // figureless — a stick-man channel's retention contract is that the
  // character carries the argument, and here he was a recurring guest.
  // The certified side-host register (the B2 staging: the free left band,
  // gesture cycle aimed INTO the scene's content) joins this drawer.
  // QUIET-COLUMN RE-SPEC (Frame Quality Review — THE SIGNATURE TEST): no
  // two data scenes may share an identical host x + gesture signature —
  // the mine beat owns (96, 'present'); lockup keeps (70, 'pointR').
  // B12 (bigger rig) + U3 (the refusal register): 'crossed' keeps the
  // elbows IN — the raised-cycle arms reached the rule card's head text at
  // 1.85; the refusal pose both fits the beat (no safe harbor) and clears it.
  // P0-2 (upgrade report — TEXT-PLATING COLLISIONS): at x=124/1.85 the
  // head + glasses rims plated the card headline's first glyphs ("NO O…",
  // verified on the BEFORE render). The narrator steps back to x=96 at
  // rig 1.75 — still 41% of frame height (well above the participant
  // floor), and the head's worst-case extent now clears the card's 240px
  // text origin with 80px of air.
  // P1-3 (upgrade report — THE PACING GATE): the minefield's 78.7s group
  // restages at its midpoint — the hazard row REVERSES (the active slot's
  // highlight jumps to the mirrored card) and the narrator's gesture cycle
  // re-seeds. Pure f(t): scrub-safe, one visible mid-hold event.
  const mineHalf = seamArrival(String(g.s.sceneKey || 'e4-mine'), g.d, g.d * 0.5);
  const mineFlip = (g.sceneT ?? g.t) > 39400 ? 1 : 0; // the 78.7s run's midpoint (g.t resets at every 12s segment; sceneT does not)
  for (let i = 0; i < hazards.length; i++) {
    const slot = mineFlip ? hazards.length - 1 - i : i;
    // U11 (Frame Quality Review — THE FLIP-BEAT POP): the old form added
    // (mineHalf * 0.9) INSIDE the clamp01 progress argument — a pulse value
    // injected into a 0..1 fraction, so on flip beats past the seam the
    // stagger was dead and all four cards rendered at alpha 1 from the
    // first frame (a hard pop every flip). The flip now re-runs the SAME
    // stagger keyed to the ms since the seam: offset/span, as planned.
    const base = mineFlip ? (g.sceneT ?? g.t) - 39400 : t;
    const hp2 = clamp01((base - 700 - (mineFlip ? 130 : i * 130) - (mineFlip ? 120 : 0)) / 420);
    if (hp2 <= 0) continue;
    ctx.save();
    ctx.globalAlpha = hp2;
    const hx2 = 190 + slot * (hzW + 20);
    const active = i === activeIdx;
    ctx.fillStyle = active ? rgba(PALETTE.down, 0.22) : rgba(PALETTE.card, 0.85);
    roundRect(ctx, hx2, hzY, hzW, hzH, 16);
    ctx.fill();
    if (active) {
      ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
      ctx.lineWidth = 3;
      roundRect(ctx, hx2, hzY, hzW, hzH, 16);
      ctx.stroke();
    }
    registerRect('taxMine:hz' + i, hx2, hzY, hzW, hzH);
    setFont(ctx, 30, 700, FONT_DISPLAY);
    ctx.fillStyle = active ? PALETTE.ink : PALETTE.inkSoft;
    ctx.textAlign = 'left';
    ctx.fillText(hazards[i][0], hx2 + 26, hzY + 48);
    setFont(ctx, 26, 600); // U6: hazard sub floor 24 -> READING_FLOOR (26)
    ctx.fillStyle = active ? PALETTE.down : PALETTE.inkSoft;
    ctx.fillText(hazards[i][1], hx2 + 26, hzY + 86);
    // the mine glyph — a small oxblood diamond on every card
    ctx.fillStyle = active ? PALETTE.down : rgba(PALETTE.down, 0.4);
    ctx.beginPath();
    // C2 (premium review — STAGE THE METAPHOR): the flat diamond read as a
    // bullet-point icon; the scene is titled "minefield" and must show
    // mines. Each hazard card carries a spiked mine disc; the ACTIVE mine
    // is armed — a gold glint plus a pulse ring on the event clock — so the
    // metaphor behaves on screen, not just in the title.
    // Benchmark: storyboard check "every scene explains its idea through a
    // clear visual metaphor" (premium review role 3).
    const mgx = hx2 + hzW - 40, mgy = hzY + 52;
    ctx.strokeStyle = active ? PALETTE.down : rgba(PALETTE.down, 0.4);
    ctx.fillStyle = active ? PALETTE.down : rgba(PALETTE.down, 0.4);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let s8 = 0; s8 < 8; s8++) {
      const an = (Math.PI * 2 * s8) / 8 + Math.PI / 8;
      ctx.beginPath();
      ctx.moveTo(mgx + Math.cos(an) * 12, mgy + Math.sin(an) * 12);
      ctx.lineTo(mgx + Math.cos(an) * (18 + (active ? 2 : 0)), mgy + Math.sin(an) * (18 + (active ? 2 : 0)));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(mgx, mgy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = active ? rgba(PALETTE.gold, 0.9) : rgba(PALETTE.gold, 0.45);
    ctx.beginPath();
    ctx.arc(mgx - 4, mgy - 4, 3.4, 0, Math.PI * 2);
    ctx.fill();
    if (active && (g.eventPulse ?? 0) > 0) {
      ctx.strokeStyle = rgba(PALETTE.down, 0.75);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(mgx, mgy, 24 + 8 * (g.eventPulse as number), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  // the narrator — S-2b FINAL (independent review): the left lane's
  // 'crossed' forearm reached the card's headline glyphs no matter the rig
  // (the card's own left edge is 190; the lane ends at 229 — 11px of air
  // the folded arm ate). The presenter stages in the RIGHT lane the card's
  // width now leaves free (card + map row both end at 1450), presenting
  // INTO the card — the envelope clears by construction and the lane
  // resolver certifies it against the reading registry.
  // F7/F10 (visual audit Part 3 — CONTACT VERB + FRAME EDGE): the narrator
  // takes a REAL contact verb when the active card is inside arm's reach —
  // the palm plants ON the highlighted hazard card's right-edge zone —
  // and stages 60px further from the frame edge so no prop clips.
  const mineSlot = mineFlip ? hazards.length - 1 - activeIdx : activeIdx;
  const mineCardRight = 190 + mineSlot * (hzW + 20) + hzW;
  const mineReach = (58 + 54) * 1.6 * 1.15;
  const mineContact = mineCardRight <= 1560 + mineReach
    ? { x: Math.max(mineCardRight - 60, 190), y: hzY + 44, hand: 'palm' as const, easeAt: 400 }
    : undefined;
  // F-24 (QC report — TORSO PLANTED IN THE FURNITURE): at x=1560/1.6 the
  // legs' envelope ended 10px from the hazard row's right edge — under
  // camera the two masses fused and the feet read as cut by the cards. The
  // lane steps right and the rig drops a register: 70px of clear floor
  // between the row and the figure at every certified camera.
  hostSmall(g, 1600, 'present', mineFlip ? 43 : 33, g.H * 0.66, 1.5, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined, mineContact, 'left');
}

// ── flowCharity — DAF / CRT flow ─────────────────────────────────────────────
export function flowCharityScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'gold');
  title(g, (s.title as string) || 'Charitable vehicles');
  srcChip(g);
  const mode = (s.mode as string) || 'daf-intro';
  const ap = clamp01(t / 500);
  const isCrt = mode.startsWith('crt') || mode === 's7520' || mode === 'ordering' || mode === 'remainder' || mode === 'gain-gone';
  // three nodes: STOCK → VEHICLE → DIVERSIFIED (+ income / remainder)
  const nx = 220, ny = H * 0.42;
  const vx = W * 0.42, vy = H * 0.42;
  const ox = W * 0.72, oy = H * 0.42;
  const nodeP = clamp01((t - 200) / 500);
  // U5 (Frame Quality Review — ONE CARD PER NODE): each two-line node
  // called node() twice and the second opaque card fully covered the
  // first's label — APPRECIATED / DIVERSIFIED never rendered, and each
  // source node showed a stray 46px cream seam. One card now carries the
  // node name (34px) with its state as a small caption under it.
  // F-6 (premium visual review — THE SPARSEST SCENE): the three nodes
  // floated on raw paper. A structure plate seats the whole flow on one
  // gilded container, and the lower band gains the CHARITY RECEIVER —
  // the flow's stated destination gets a drawn glyph row, so the frame
  // carries a top band (title), a mid band (the flow) and a bottom band
  // (the receiver) with no dead paper.
  const plateP = clamp01((t - 100) / 500);
  if (plateP > 0) {
    ctx.save();
    ctx.globalAlpha = plateP * 0.75;
    gildedCard(ctx, nx - 190, ny - 150, (ox - nx) + 380, 320, rgba(PALETTE.gold, 0.22));
    ctx.restore();
  }
  const node = (x: number, y: number, label: string, sub: string, gold = false, delay = 0) => {
    const np = clamp01((t - 200 - delay) / 500);
    if (np <= 0) return;
    ctx.save();
    // UPGRADE U-05 (event cadence): the flow's nodes pop one step with the
    // director's event pulse — the diagram advances on long holds.
    const evN = g.eventPulse ?? 0;
    if (evN > 0) { ctx.translate(x, y); ctx.scale(1 + 0.03 * evN, 1 + 0.03 * evN); ctx.translate(-x, -y); }
    ctx.globalAlpha = np;
    // F-25 (QC report — THREE SMALL CARDS IN VAST CREAM): the nodes grow to
    // the 300x180 register — the flow owns its band (the C8 fund-to-the-
    // edges doctrine this file already applies to napkin/lockup).
    gildedCard(ctx, x - 150, y - 90, 300, 180, gold ? rgba(PALETTE.gold, 0.35) : undefined);
    setFont(ctx, 34, 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 2);
    if (sub) {
      setFont(ctx, 26, 600); // F-37/U6 (audit): node sub-captions 20 → 26px — the diagram's
      // explanation layer was below every readable floor at feed scale
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText(sub, x, y + 40);
    }
    ctx.restore();
  };
  node(nx, ny, 'STOCK', 'APPRECIATED', false, 0);
  // F-6 receiver: the flow's destination gets a drawn glyph (a gold
  // foundation disc + label) under the portfolio node — the frame's
  // lower-right band stops being dead paper (premium review, sparsest
  // scene). Fires with the remainder beat so it never upstages the intro.
  if (isCrt || mode === 'remainder') {
    const rp = clamp01((t - 800) / 500);
    if (rp > 0) {
      ctx.save();
      ctx.globalAlpha = rp;
      const rx2 = ox, ry2 = ny + 205;
      ctx.strokeStyle = rgba(PALETTE.ink, 0.4);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ox, oy + 96);
      ctx.lineTo(rx2, ry2 - 34);
      ctx.stroke();
      ctx.fillStyle = PALETTE.goldDisplay;
      ctx.beginPath();
      ctx.ellipse(rx2, ry2, 34, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.ink, 0.55);
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // B-03 iterate (independent review): 24px sat under the 26px reading
      // floor and turned the readability gate red. Raised to the floor.
      setFont(ctx, 26, 700);
      ctx.fillStyle = PALETTE.goldInk;
      ctx.textAlign = 'center';
      ctx.fillText('CHARITY', rx2, ry2 + 52);
      ctx.restore();
    }
  }
  node(vx, vy, isCrt ? 'CRT' : 'DAF', isCrt ? 'THE TRUST' : 'THE FUND', true, 260);
  node(ox, oy, 'PORTFOLIO', 'DIVERSIFIED', false, 520);
  // the flow arrows
  const flow = (x0: number, y0: number, x1: number, y1: number, delay: number, label?: string, gold = false) => {
    const fp = clamp01((t - delay) / 600);
    if (fp <= 0) return;
    ctx.save();
    ctx.globalAlpha = fp;
    ctx.strokeStyle = gold ? PALETTE.gold : PALETTE.up;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + (x1 - x0) * fp, y0 + (y1 - y0) * fp);
    ctx.stroke();
    if (label && fp >= 1) {
      // VFX-R3 FIX (V-17 — FLOW LABELS ON A PLATE): the arrow labels
      // printed colored ink straight on the room wash — goldDeep/up on
      // the gold room failed the 320px contrast gate on two of four
      // labels. Each label now seats on the house white plate (the chip
      // furniture's own register) and steps to the 30px label tier.
      // Benchmark: feed-twin contrast (the repo's own feed-gate doctrine;
      // WCAG-style ΔL at the 320 twin).
      setFont(ctx, 30, 600);
      const vflow = Math.abs(x1 - x0) < 4;
      if (vflow) {
        // vertical flow: the plate sits BESIDE the line (right of it),
        // text wrapped to two lines so it never runs into the presenter
        // column nor under the node card it exits.
        const words = label.split(/\s+/);
        const lines: string[] = [];
        let cur = '';
        for (const w of words) {
          const cand = cur ? cur + ' ' + w : w;
          if (ctx.measureText(cand).width <= 400) cur = cand; else { lines.push(cur); cur = w; }
        }
        if (cur) lines.push(cur);
        const my = (y0 + y1) / 2;
        const maxw = Math.max(...lines.map((l) => ctx.measureText(l).width));
        ctx.fillStyle = rgba(PALETTE.white, 0.88);
        roundRect(ctx, x0 + 18, my - lines.length * 19 - 6, maxw + 28, lines.length * 38 + 14, 12);
        ctx.fill();
        ctx.fillStyle = gold ? PALETTE.goldDeep : PALETTE.up;
        ctx.textAlign = 'left';
        lines.forEach((ln, i) => ctx.fillText(ln, x0 + 32, my - (lines.length - 1) * 19 + i * 38 - 4));
      } else {
        const lw3 = ctx.measureText(label).width;
        ctx.fillStyle = rgba(PALETTE.white, 0.88);
        roundRect(ctx, (x0 + x1) / 2 - lw3 / 2 - 14, y0 - 48, lw3 + 28, 40, 12);
        ctx.fill();
        ctx.fillStyle = gold ? PALETTE.goldDeep : PALETTE.up;
        ctx.textAlign = 'center';
        ctx.fillText(label, (x0 + x1) / 2, y0 - 18);
      }
    }
    ctx.restore();
  };
  flow(nx + 160, ny, vx - 160, vy, 700, 'no tax on the sale', true);
  flow(vx + 160, vy, ox - 160, oy, 1000);
  if (isCrt) {
    // U4 (Frame Quality Review — THE CAPTION BAND): the income line ends
    // at 712 and the remainder line lifts off H*0.80 (864 — inside the
    // pill band) to 748 via safeY, clear of the line it annotates.
    flow(vx, vy + 120, vx, H * 0.66, 1200, 'income stream to you — for life or a term', true);
    const rp = clamp01((t - 1500) / 600);
    if (rp > 0) {
      ctx.save();
      ctx.globalAlpha = rp;
      setFont(ctx, 36, 700);
      ctx.fillStyle = PALETTE.down;
      ctx.textAlign = 'center';
      ctx.fillText('remainder → charity. Permanently.', vx, safeY(H * 0.80, H, 44));
      ctx.restore();
    }
  }
  const note = (txt: string, y: number, tone: 'gold' | 'down' = 'gold', delay = 1400) => {
    const np = clamp01((t - delay) / 500);
    if (np > 0) {
      ctx.save();
      ctx.globalAlpha = np;
      setFont(ctx, 36, 600);
      ctx.fillStyle = tone === 'gold' ? PALETTE.goldDeep : PALETTE.down;
      ctx.textAlign = 'left';
      ctx.fillText(txt, 220, safeY(y, H, 44));
      ctx.restore();
    }
  };
  // UPGRADE P6 (safeY collapse): every note that crossed y=800 clamped to
  // the SAME safeY slot (744) as the CRT remainder line — two strings
  // overprinted on every ordering/s7520/remainder/gain-gone frame. Notes
  // move to H*0.62 (no clamp, 100px clear of the remainder slot).
  if (mode === 'gain-gone') note('THE GAIN IS NOT DEFERRED. IT IS GONE.', H * 0.62, 'gold', 400);
  // V17 FIX (Visual QA report — THE EMPTY LOWER-LEFT ON THE INTRO BEATS):
  // daf-intro/daf-note left the lower-left third bare while the nodes owned
  // the top half; the intro beats carry the DAF's own fact in the note slot.
  if (mode === 'daf-intro') note('THE DEDUCTION NOW. THE GROWTH, GONE FROM YOUR ESTATE.', H * 0.62, 'gold', 700);
  if (mode === 'daf-note') note('NO INCOME STREAM BACK — A CHARITABLE CHECKING ACCOUNT WITH A TAX ENGINE', H * 0.62, 'gold', 300);
  if (mode === 's7520') note('§7520 RATE ≈ 6% (NOV 2026) — HIGHER RATE, BIGGER DEDUCTION', H * 0.62, 'gold', 300);
  if (mode === 'ordering') note('TAXED IN ORDER: ORDINARY → GAINS → TAX-FREE → PRINCIPAL', H * 0.62, 'gold', 300);
  if (mode === 'remainder') note('WHAT "WINS" MEANS — THE PRINCIPAL YOU NEVER TOUCH', H * 0.62, 'down', 300);

  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the exit chapters were
  // figureless — a stick-man channel's retention contract is that the
  // character carries the argument, and here he was a recurring guest.
  // The certified side-host register (the B2 staging: the free left band,
  // gesture cycle aimed INTO the scene's content) joins this drawer.
  // UPGRADE F-32 (touch verb): the narrator's palm lands ON the
  // PORTFOLIO node's right edge — the flow's destination is something he
  // physically presents, not scenery he stands beside.
  hostSmall(g, 1660, 'pointL', 33, g.H * 0.66, 1.8, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined, { x: 1532, y: 452, hand: 'palm', easeAt: 600 }, 'left');
}

// ── ruleChange — the 2026 OBBBA / QSBS rule cards ────────────────────────────
export function ruleChangeScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'gold');
  title(g, (s.title as string) || 'The rule change');
  srcChip(g);
  const mode = (s.mode as string) || 'floor';
  const rows: Record<string, Array<[string, string]>> = {
    floor: [['0.5%-of-AGI FLOOR', 'you lose the deduction on the first half-percent of AGI']],
    cap: [['35¢ ON THE DOLLAR', 'the 37% bracket\u2019s charitable deduction caps at 35 cents']],
    limits: [['30%-OF-AGI LIMIT', 'appreciated-asset deduction · five-year carryforward · model 2026, not a 2023 blog post']],
    qsbs: [['§1202 — THE 2025 TIERS', '50% excluded at 3 yrs · 75% at 4 · 100% at 5 (post-July 4, 2025 stock)']],
    'qsbs-2': [['$15M PER-ISSUER CAP · $75M GROSS-ASSET TEST', 'older stock keeps $10M / 5 yrs / 100% — read §1202 first']],
  };
  const list = rows[mode] || rows.floor;
  let y = H * 0.32;
  for (let i = 0; i < list.length; i++) {
    const ip = clamp01((t - 300 - i * 400) / 550);
    if (ip <= 0) continue;
    ctx.save();
    ctx.globalAlpha = ip;
    gildedCard(ctx, 190, y, W - 640, 170, rgba(PALETTE.gold, 0.3));
    setFont(ctx, 48, 700, FONT_DISPLAY);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.fillText(list[i][0], 250, y + 76);
    setFont(ctx, 34, 400);
    ctx.fillStyle = PALETTE.inkSoft;
    // F44: the note column narrows 40px — the wrapped lines end at ~1290,
    // a full envelope clear of the pointing host at 1640 (his arms-out
    // zone starts ~1386; the wrap previously ran to ~1330 into it).
    const lines = wrapText(ctx, list[i][1], W - 820, 34, 600);
    lines.slice(0, 2).forEach((ln, k) => ctx.fillText(ln, 250, y + 126 + k * 42));
    ctx.restore();
    y += 210;
  }
  // E1/E4 MARKET-STANDARD FIX (review report E1 [P0] — "ruleChange is ONE
  // card"): THE WHAT-CHANGED BAND — a full-width old→new pair under the
  // rule card: the old regime muted, the new regime gold-washed, an arrow
  // between. The frame reads BEFORE → AFTER instead of one floating card.
  const change: Record<string, [string, string, string]> = {
    floor: ['THE OLD RULE', '60% of AGI — the old ceiling', '0.5% of AGI — the new floor'],
    cap: ['THE OLD RULE', '37\u00a2 — the old top rate', '35\u00a2 — the new cap'],
    limits: ['THE OLD RULE', 'no asset-class limit', '30% of AGI · 5-yr carryforward'],
    qsbs: ['THE OLD TIERS', '$10M / 5 yrs / 100%', '$15M cap · tiered 50/75/100%'],
    'qsbs-2': ['THE OLD CAP', '$10M per issuer', '$15M per issuer · $75M asset test'],
  };
  const ch2 = change[mode] || change.floor;
  const bp2 = clamp01((t - 900) / 600);
  if (bp2 > 0) {
    ctx.save();
    ctx.globalAlpha = bp2;
    const bandY = H * 0.605, bandH = 116; // F43: the what-changed band lifts 11px — its bottom (769) keeps 31px of clear air above the caption zone under camera
    ctx.fillStyle = rgba(PALETTE.card, 0.85);
    roundRect(ctx, 190, bandY, 640, bandH, 16);
    ctx.fill();
    registerRect('ruleChange:old', 190, bandY, 640, bandH);
    setFont(ctx, 28, 700); // U6: 22px sub-floor kicker
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.textAlign = 'left';
    ctx.fillText(ch2[0], 220, bandY + 40);
    setFont(ctx, 30, 700, FONT_DISPLAY);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(ch2[1], 220, bandY + 86);
    // the arrow
    ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.9);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(870, bandY + bandH / 2);
    ctx.lineTo(990, bandY + bandH / 2);
    ctx.moveTo(968, bandY + bandH / 2 - 16);
    ctx.lineTo(990, bandY + bandH / 2);
    ctx.lineTo(968, bandY + bandH / 2 + 16);
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.gold, 0.16);
    roundRect(ctx, 1030, bandY, 700, bandH, 16);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.75);
    ctx.lineWidth = 2.5;
    roundRect(ctx, 1030, bandY, 700, bandH, 16);
    ctx.stroke();
    registerRect('ruleChange:new', 1030, bandY, 700, bandH);
    setFont(ctx, 28, 700); // U6: 22px sub-floor kicker
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.textAlign = 'left';
    ctx.fillText('OBBBA 2026', 1060, bandY + 40);
    setFont(ctx, 30, 700, FONT_DISPLAY);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(ch2[2], 1060, bandY + 86);
    ctx.restore();
  }

  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the exit chapters were
  // figureless — a stick-man channel's retention contract is that the
  // character carries the argument, and here he was a recurring guest.
  // The certified side-host register (the B2 staging: the free left band,
  // gesture cycle aimed INTO the scene's content) joins this drawer.
  // QUIET-COLUMN RE-SPEC: the rule beat owns (84, 'present'); explodeGrid
  // keeps (60, 'present') — the signature test stays clean.
  // HOLDS THE OBJECT: the OBBBA ledger plate leans off the forearm.
  hostSmall(g, hostXInFrame(84, 1.85), 'present', 37, g.H * 0.66, 1.85, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined, undefined, undefined, undefined,
    resolveProp('ruleChange', 'holdCard', true) ? 'holdCard' : undefined);
}

// ── lsLeverage — the 130/30 structure ────────────────────────────────────────
export function lsLeverageScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'up');
  title(g, (s.title as string) || 'The levered long/short');
  srcChip(g);
  const mode = (s.mode as string) || 'intro';
  const ap = clamp01(t / 500);
  const bx = 190, bw = W - 620, by = H * 0.40, bh = 130;
  ctx.save();
  ctx.globalAlpha = ap;
  // the core 100%
  const coreW = bw * 0.5;
  ctx.fillStyle = rgba(PALETTE.up, 0.8);
  roundRect(ctx, bx + bw * 0.25, by, coreW, bh, 20);
  ctx.fill();
  setFont(ctx, 36, 700);
  ctx.fillStyle = PALETTE.white;
  ctx.textAlign = 'center';
  ctx.fillText('YOUR CONCENTRATED CORE', bx + bw * 0.25 + coreW / 2, by + bh / 2 + 12);
  // long extension (left) / short extension (right) slide out
  const ep = clamp01((t - 500) / 900);
  ctx.globalAlpha = ap * ep;
  ctx.fillStyle = rgba(PALETTE.up, 0.45);
  roundRect(ctx, bx + bw * 0.25 - bw * 0.25 * ep, by, bw * 0.25, bh, 20);
  ctx.fill();
  ctx.fillStyle = rgba(PALETTE.down, 0.5);
  roundRect(ctx, bx + bw * 0.25 + coreW, by, bw * 0.25 * ep, bh, 20);
  ctx.fill();
  setFont(ctx, 30, 700);
  // UPGRADE F-33 (panel iteration): the labels seat BELOW the bar band —
  // above-band collided with the presenter's arm envelope, and the old
  // in-band position printed across the sliding extensions' fills. The
  // bottom lane is empty floor between the bars and the kicker.
  ctx.fillStyle = PALETTE.up;
  setFont(ctx, TOKENS.type.label, 700); // F-26/U-11: the LONG/SHORT captions ride the 34px label token
  ctx.fillText('LONG +', bx + bw * 0.12, by + bh + 46);
  ctx.fillStyle = PALETTE.down;
  ctx.fillText('SHORT −', bx + bw * 0.88, by + bh + 46);
  // VFX-REVIEW FIX (V-18 — THE STILL STRUCTURE): after the extensions slide
  // out the diagram froze (consecutive-frame diff 0.33–0.43). A slow gold
  // "mark-to-market" hairline now scans the structure every ~7 s and the
  // extensions breathe with the event cadence — the leverage line reads as
  // monitored, not parked. Pure f(sceneT): scrub-safe.
  const scanT = g.sceneT;
  const scanP = (scanT % 7000) / 7000;
  ctx.save();
  ctx.globalAlpha = ap * (0.18 + 0.22 * Math.sin(Math.PI * scanP));
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(bx + bw * 0.25 + (bw * 0.5) * scanP, by - 10);
  ctx.lineTo(bx + bw * 0.25 + (bw * 0.5) * scanP, by + bh + 10);
  ctx.stroke();
  ctx.restore();
  // S-2d (review Part 3): the extension labels are READING text — registered
  // so the lane resolver can never park the host on them again (the BEFORE
  // render shipped "SHORT −" plated by the auto-resolved lane).
  registerText('lsLeverage:labL', bx + bw * 0.12 - 20, by + bh + 14, 220, 44);
  registerText('lsLeverage:labS', bx + bw * 0.88 - 20, by + bh + 14, 220, 44);
  ctx.restore();
  if (mode === 'ratios') {
    const rp = clamp01((t - 900) / 600);
    if (rp > 0) {
      ctx.save();
      ctx.globalAlpha = rp;
      // B3 RE-SPEC (Frame Quality Review §B3 — THE DUPLICATE HEADLINE):
      // the scene title already prints this exact sentence in the top
      // band — the ratios mode now owns the frame's mid band with its
      // own kicker instead of printing the title a second time.
      setFont(ctx, 44, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.textAlign = 'left';
      // F-38 (audit): kicker x 190 → 340 — at 190 the host's arm plated the
      // leading "T" and the frame shipped "HE FAMILY-OFFICE TOOL" (verified
      // on sheet 4). 340 clears the rig-1.85 figure's drawn envelope.
      ctx.fillText('THE FAMILY-OFFICE TOOL', 340, H * 0.66);
      setFont(ctx, 36, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText('tax-neutral diversification, fast', 340, H * 0.66 + 62);
      ctx.restore();
    }
  } else if (mode === 'extensions') {
    const ep2 = clamp01((t - 700) / 600);
    if (ep2 > 0) {
      ctx.save();
      ctx.globalAlpha = ep2;
      chip(ctx, 'LONG: BOUGHT WITH BORROWED FUNDS · SHORT: BORROWED AND SOLD', 190, H * 0.66, { size: 30, bg: PALETTE.white, fg: PALETTE.inkSoft });
      ctx.restore();
    }
  }

  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the exit chapters were
  // figureless — a stick-man channel's retention contract is that the
  // character carries the argument, and here he was a recurring guest.
  // The certified side-host register (the B2 staging: the free left band,
  // gesture cycle aimed INTO the scene's content) joins this drawer.
  // QUIET-COLUMN RE-SPEC: the leverage beat owns (88, 'pointR') closer to
  // its ratio bars; sequenceStack keeps (60, 'pointR').
  // S-2d (review Part 3): the lane resolves to an explicit, certified
  // left-lane staging at rig 1.6 — the auto-resolver at 88@1.85 walked the
  // host ONTO the SHORT − label; at 150@1.6 the envelope clears the labels,
  // the kicker (340) and the band by construction.
  // F8 (visual audit Part 3 — CONTACT VERB): the presenter's palm plants ON
  // the LONG extension's sliding tip — the bar the beat explains first, and
  // the only one inside arm's reach from the certified 150-lane (the
  // hostSmall contact contract is "inside arm's reach"; the SHORT band sits
  // 400px+ away and an out-of-reach solve would lock the arm in a stretch).
  hostSmall(g, hostXInFrame(150, 1.6), 'pointR', 38, g.H * 0.66, 1.6, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined,
    { x: bx + bw * 0.25 - bw * 0.22, y: by + bh * 0.55, hand: 'palm' as const, easeAt: 400 });
}

// ── appleCase — the JAM case study ───────────────────────────────────────────
export function appleCaseScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'down');
  title(g, (s.title as string) || 'The Apple case, 2007\u20132017');
  srcChip(g);
  const mode = (s.mode as string) || 'slow';
  const slowP = mode === 'slow' ? clamp01((t - 400) / 2400) : 1;
  const fastP = mode === 'fast' ? clamp01((t - 400) / 1600) : mode === 'slow' ? 1 : 0;
  // slow: active weight barely falls (80% at year 10)
  const SLOW: [number, number][] = [[0, 100], [0.25, 94], [0.5, 90], [0.75, 85], [1, 80]];
  // fast: collapses to 1% within two years
  const FAST: [number, number][] = [[0, 100], [0.1, 42], [0.2, 8], [1, 1]];
  // VFX-R3 FIX (V-19a — THE CASE STUDY'S DEAD HOLDS): after both curves
  // complete, the beat advanced only through grain (2s-diff 1.85 — the
  // flattest span in ch7's proof moment). The chart joins the event
  // grammar: a 6px settle-lift on the ~3.8s pulse plus one gold ring at
  // the LS endpoint's delta badge. Benchmark: the repo's cadence doctrine
  // + the motion rule the report cites (MrBeast/Mario Joos).
  const evA = g.eventPulse ?? 0;
  ctx.save();
  if (evA > 0) ctx.translate(0, -6 * easeOutCubic(evA));
  lineChart(ctx, {
    x: 190, y: 300, w: W - 700, h: H * 0.40,
    series: [
      { name: 'gains budget — sell 5%/yr', tone: 'muted', points: partialPoints(SLOW, slowP) },
      { name: 'LS 200/100', tone: 'up', points: partialPoints(FAST, fastP) },
    ],
    p: 1, t, gridLines: 4, showYAxis: true, lineWidth: 6,
    // U7 (visual audit Part 3): the case-study chart ships its unit line
    // and x anchors too.
    unitNote: 'active weight, % of benchmark',
    xLabels: [{ at: 0, label: 'start', anchor: 'start' as const }, { at: 1, label: 'year 10', anchor: 'end' as const }],
    // U24: the case-study's delta badge — the leveraged route's endpoint.
    deltaBadge: { value: '−99%', tone: 'down' },
  });
  ctx.restore();
  if (evA > 0) impactRing(ctx, 190 + (W - 700) - 36, 300 + H * 0.40 - 56, t, t - evA * 500);
  // E2 MARKET-STANDARD FIX (review report E2 [P1] — "one line and a dot
  // with 60% of the frame empty"): the case-study ledger — the two
  // series named, the endpoint delta, and the lesson the VO draws; the
  // legend names both curves (premium-chart vocabulary).
  const lg5 = clamp01((t - 500) / 450);
  if (lg5 > 0) {
    ctx.save();
    ctx.globalAlpha = lg5;
    let ax5 = 190 + 24;
    const names5: Array<[string, string]> = [['gains budget — sell 5%/yr', PALETTE.inkSoft], ['LS 200/100', PALETTE.up]];
    names5.forEach(([nm, col]) => {
      ctx.fillStyle = col;
      roundRect(ctx, ax5, 270, 22, 22, 5);
      ctx.fill();
      setFont(ctx, 26, 600); // U6: raised to the READING_FLOOR (26)
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'left';
      ctx.fillText(nm, ax5 + 32, 288);
      ax5 += 32 + ctx.measureText(nm).width + 44;
    });
    ctx.restore();
  }
  // E3 note: this beat rides the chapter HERO camera (the worst-case
  // envelope is x1.06 push + full drift) — the ledger hugs the chart
  // gutter at 350px so the envelope keeps it inside the frame edge.
  // UPGRADE F-34: the ledger widens 350 → 390 and shifts to 1400 — the
  // longer labels ('still-holder, yr 10') stop flirting with the ellipsis
  // path; the camera margin is unchanged (right edge 1790).
  ledgerCard(ctx, 1400, H * 0.235, 390, 96 + 3 * 58 + 76, 'THE CASE, IN THREE LINES', [
    { label: 'still-holder, yr 10', value: '80%', tone: 'muted' },
    { label: 'laddered seller', value: '~1%', tone: 'up' },
    { label: 'the decision gap', value: '79 PTS', tone: 'gold' },
  ], t, 600, 'time in a concentrated position is a position in hope');
  if (mode === 'fast') {
    const cp = clamp01((t - 600) / 500);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      // E3: the stamp sat at H*0.78 (842) — its left half poked out from
      // behind the caption pill (guard: chip depth 62px). Raised to H*0.72
      // and registered.
      // C-24 (Frame Quality Review): the chip's left half sat under the
      // standing host's feet/shadow band (torso lane to 470). It starts
      // right of the drawn envelope — the stamp reads whole.
      chip(ctx, 'APPLE AT ~1% WITHIN TWO YEARS — WITH HINDSIGHT, A CALAMITY', 380 + 56 * 1.6 + 30, safeY(H * 0.72, H, 56), { size: 32, bg: rgba(PALETTE.down, 0.13), fg: PALETTE.down, border: rgba(PALETTE.down, 0.5) });
      registerRect('appleCase:stamp', 380 + 56 * 1.6 + 30, safeY(H * 0.72, H, 56) - 30, 900, 56);
      ctx.restore();
    }
  } else {
    const cp = clamp01((t - 600) / 500);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      chip(ctx, 'STILL 80% APPLE AFTER TEN YEARS', 380 + 56 * 1.6 + 30, safeY(H * 0.72, H, 56), { size: 32, bg: rgba(PALETTE.down, 0.13), fg: PALETTE.down, border: rgba(PALETTE.down, 0.5) });
      registerRect('appleCase:stamp', 380 + 56 * 1.6 + 30, safeY(H * 0.72, H, 56) - 30, 620, 56);
      ctx.restore();
    }
  }
  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the certified side-host register
  // (the B2 staging: the free left band, gesture cycle aimed INTO the
  // scene's content) joins this exit-chapter drawer.
  declareHostContact('lineChart:plot@190');
  // HOLDS THE OBJECT: the case ledger leans off the forearm.
  hostSmall(g, 380, 'pointR', 39, g.H * 0.66, 1.6, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined, undefined, undefined, undefined,
    resolveProp('appleCase', 'holdCard', true) ? 'holdCard' : undefined);
}

// ── decisionTable — THE SAVE ARTIFACT ────────────────────────────────────────
// 4.3: the six framework rows live at module level so the chapter-close
// reprise rail (scenes-host) shares the SAME strings — one source of truth.
export const DT_ROWS: string[][] = [
  ['10b5-1 plan', 'Legal, disciplined selling', 'New vests, on autopilot', 'Thinks it shelters tax'],
  ['Exchange fund', 'Instant diversification', 'Big gain, no cash need 7 yrs', 'Needs money inside 7 yrs'],
  ['Direct indexing', 'Year-round loss harvest', 'High bracket · narrow fee gap', 'No gains · IRA · wide fees'],
  ['Protective collar', 'A floor for a window', 'Employer allows hedging', 'Bullish · hedging banned'],
  ['CRT / DAF', 'Gain vanishes, funds giving', 'Genuine intent · spare capital', 'May need the principal'],
  ['Levered L/S', 'Fast, tax-deferred exit', 'Scale · leverage tolerance', 'Fee- or leverage-averse'],
];
export function decisionTableScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'gold');
  title(g, (s.title as string) || 'The framework');
  const mode = (s.mode as string) || 'intro';
  const ROWS = DT_ROWS;
  // 4.3 (review report §4.3 — THE SAVE ARTIFACT, REPRISED): 'reprise-N'
  // stages the FULL table at a chapter close with THIS chapter's row
  // highlighted — the row's plate turns gold, a 5px gold rule seats the
  // row, and the exit counter prints its progress tick (N / 6).
  const reprise = mode.startsWith('reprise-') ? Math.min(6, Math.max(1, Number(mode.slice(8)))) : 0;
  const visible = mode === 'intro' ? 0 : mode === 'full' || reprise > 0 ? 6 : Number(mode.slice(4));
  // F3 (review report F3 [P0] — decisionTable NEVER DRAWS ITS HERO): the
  // 12-second intro beat gated rows to zero — at 60% and 85% of the beat
  // the frame held only the title and four column labels while the VO
  // narrates "six tools, six jobs, six kill conditions". The intro now
  // draws the STRUCTURE: all six rows as a ghost map — the exit names
  // readable, the detail columns as soft placeholder bars the row-N beats
  // then fill in. The beat's entire point is on screen from its first
  // third.
  const ghost = mode === 'intro';
  // U-15 (QC report — THE SAVE ARTIFACT DESERVES ITS OWN FRAME): on the
  // 'full' completion beat the presenter stands down and the table widens —
  // col 4 gains 160px so the kill-condition cells wrap less — the six-row
  // artifact prints whole, at full width, for the screenshot moment.
  const colX = [150, 450, 810, 1210];
  const colW = mode === 'full' || mode === 'row-6' ? [290, 350, 380, 560] : [290, 350, 380, 400]; // U-15: the completion beat (row-6) ships the wide artifact too
  // U-AUDIT S-02 / U1c (THE RULE THROUGH THE HEADER): the table started at
  // rowY0 290 with headers at 266 — the title's gold underline (~240) and
  // the header glyph tops (~233) shared one band, so the rule struck
  // through "THE ONE JOB / CHOOSE IT WHEN / KILL CONDITION". The table
  // drops to 320 (headers 296, glyph tops ~263 — 20px of clear air under
  // the underline) and the pitch compresses to 78 so row 6 still bottoms
  // at 784, clear of the caption band.
  const rowY0 = 320, rowH = 78;
  // header row
  const hp = clamp01(t / 500);
  if (hp > 0) {
    ctx.save();
    ctx.globalAlpha = hp;
    const heads = ['EXIT', 'THE ONE JOB', 'CHOOSE IT WHEN', 'KILL CONDITION'];
    for (let c = 0; c < 4; c++) {
      setFont(ctx, 33, 700);
      // F-4: reading-size gold — the framework table headers use goldText
      ctx.fillStyle = PALETTE.goldText;
      ctx.textAlign = 'left';
      ctx.fillText(heads[c], colX[c], rowY0 - 24);
    }
    ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(colX[0], rowY0 - 8);
    ctx.lineTo(colX[3] + colW[3], rowY0 - 8);
    ctx.stroke();
    ctx.restore();
  }
  for (let r = 0; r < (ghost ? 6 : visible); r++) {
    const rpRaw = clamp01((t - 350 - r * 320) / 550);
    const rp = ghost ? rpRaw * 0.55 : rpRaw;
    if (rpRaw <= 0) continue;
    // FIX F-18b (VFX review — U-5 EVENT PULSE): the ghost map pulses one
    // row per ~3.8s event — the row the narration is walking toward lifts
    // its plate brightness, so the 12-second intro beat keeps advancing.
    const evRow = ghost ? Math.floor(g.sceneT / 3800) % 6 : -1;
    const evP = ghost && r === evRow ? (g.eventPulse ?? 0) : 0;
    // ghost rows compress (76px pitch) so row 6 bottoms at ~776 — clear of
    // the caption-pill envelope the guard flagged on the first render.
    // U-AUDIT S-02: the FILLED table compresses to a 78px pitch with a
    // 74px plate: row 6 bottoms at 784 — the band's own margin.
    const y = rowY0 + r * (ghost ? 76 : 78);
    ctx.save();
    // VFX-R3 FIX (V-10 — THE ROW THE NARRATION IS ON): on row-N beats the
    // newest row is the one the VO is explaining — it reads full-ink with
    // the gold rule (the reprise's own emphasis language) while the
    // settled rows sit back one alpha step. The table builds IN STEP with
    // the explanation instead of six equally-weighted rows.
    // Benchmark: "charts that build in step with the explanation" (the
    // film's own data-scene doctrine) + the highlight-the-discussed-row
    // pattern the finance-explainer niche standardizes on.
    const active = !ghost && reprise === 0 && mode.startsWith('row-') && r === visible - 1;
    const settledRow = !ghost && reprise === 0 && mode.startsWith('row-') && r < visible - 1;
    ctx.globalAlpha = active ? 0.95
      : Math.max(0.6, Math.min(0.8, rp + 0.3 * evP) - (settledRow ? 0.14 : 0)); // F-18b + VFX-R3
    // C4 MARKET-STANDARD FIX (review report C4 [P1] — THE BARE ROW): the
    // zebra banded by SKIPPING rows — rows one and three carried plates,
    // row two shipped bare (read as a dropped element, not a design).
    // Every row now carries its plate; the banding reads through alpha.
    // 4.3: the reprise row's plate is the GOLD state — the chapter's own
    // row, one rule, no ambiguity about where we are in the framework.
    const hot = reprise > 0 && r === reprise - 1;
    ctx.fillStyle = hot || active ? rgba(PALETTE.gold, hot ? 0.16 : 0.10) : rgba(PALETTE.card, r % 2 === 0 ? 0.9 : 0.55);
    roundRect(ctx, colX[0] - 16, y - 6, colX[3] + colW[3] - colX[0] + 32, (ghost ? 76 : 74), 16);
    ctx.fill();
    // U-AUDIT U7: the row plate joins the collision registry (the gate
    // asserts no cell text ships over another row's plate — the S-02 class).
    if (!ghost) registerRect(`decisionTable:rowPlate${r}`, colX[0] - 16, y - 6, colX[3] + colW[3] - colX[0] + 32, 74);
    if (hot || active) {
      // the gold rule seats the highlighted row — one vertical stroke at
      // the plate's left edge (the exit counter tick carries the progress)
      // VFX-R3 (V-10): the row-N beat's discussed row carries the same rule.
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, colX[0] - 24, y - 2, 6, (ghost ? 76 : 74) - 22, 3);
      ctx.fill();
    }
    // D1 RE-SPEC (Frame Quality Review §D1 — DESIGNED FOR THE SCROLL TOO):
    // the table's type register rises one band — the exit numerals 40/48,
    // the cells 31 — so the screenshot moment survives the feed twin.
    // PHASE 5 (§3.6 Table 7 — DESIGN THE SAVE ARTIFACT TWICE): each row
    // gains a GOLD NUMERAL DISC — the row's own number in the film's gold
    // register, the save-artifact's scannable spine — and the row type
    // steps to the 34/30 two-tier register (the artifact reads at 320).
    const discP = clamp01((t - 300 - r * 320) / 380);
    if (discP > 0) {
      ctx.save();
      ctx.globalAlpha = discP;
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(colX[0] + 8, y + 32, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.8);
      ctx.lineWidth = 2;
      ctx.stroke();
      setFont(ctx, 28, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'center';
      ctx.fillText(String(r + 1), colX[0] + 8, y + 42);
      ctx.textAlign = 'left';
      ctx.restore();
    }
    setFont(ctx, 32, 700, FONT_DISPLAY);
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.fillText(ROWS[r][0], colX[0] + 44, y + 38);
    if (ghost) {
      // the placeholder bars: the row's detail columns await their beats
      ctx.fillStyle = rgba(PALETTE.ink, 0.14);
      for (const c of [1, 2, 3]) {
        roundRect(ctx, colX[c], y + 14, Math.min(colW[c] - 60, 220), 22, 8);
        ctx.fill();
      }
      registerRect('decisionTable:ghostRow' + r, colX[0] - 16, y - 6, colX[3] + colW[3] - colX[0] + 32, (ghost ? 76 : 74));
    } else {
      // C4 MARKET-STANDARD FIX (review report C4 [P1] — THE COLUMN
      // COLLISION): each detail cell wraps WITHIN its column width.
      // U-AUDIT S-02 (THE ORPHAN WORD): a greedy 2-line wrap left single
      // orphan words on line 2 ("Needs money inside 7 / yrs") and a cell
      // whose last line sat at the plate's floor. The wrap now BALANCES:
      // when line 2 is a single word, line 1's last word moves down.
      const cell = (txt: string, cx: number, cw: number, col: string): void => {
        let lines = wrapText(ctx, txt, cw - 24, 30, 600).slice(0, 2);
        if (lines.length === 2 && lines[1].trim().split(/\s+/).length === 1 && lines[0].trim().split(/\s+/).length > 2) {
          const w0 = lines[0].trim().split(/\s+/);
          const moved = w0.pop() as string;
          lines = [w0.join(' '), `${moved} ${lines[1].trim()}`];
        }
        ctx.fillStyle = col;
        lines.forEach((ln, i) => {
          setFont(ctx, i === 0 ? 30 : 30, 600); // U8: cells at the 30px register
          ctx.fillText(ln, cx, y + 32 + i * 30);
        });
        // U-AUDIT U7: the cell text joins the registry under its own row's
        // ownership prefix (its own plate never flags; another row's does).
        lines.forEach((ln, i) => {
          registerText(`decisionTable:rowPlate${r}#cell${cx}`, cx, y + 32 + i * 30 - 26, Math.min(ctx.measureText(ln).width, cw - 24), 30);
        });
      };
      cell(ROWS[r][1], colX[1], colW[1], PALETTE.ink);
      cell(ROWS[r][2], colX[2], colW[2], PALETTE.inkSoft);
      cell(ROWS[r][3], colX[3], colW[3], PALETTE.down);
    }
    ctx.restore();
  }
  // UPGRADE U-05 (event cadence): a soft gold band cycles down the table's
  // rows with the event pulse — the framework advances even on silent holds.
  {
    // UPGRADE U-05 (panel iteration): deterministic 3.8s cycle — the gold
    // band steps down one row per cycle with a sine envelope, visible at
    // any sample inside the cycle.
    const stC = g.sceneT ?? 0;
    const cycC = stC % 3800;
    const envC = Math.sin(Math.PI * clamp01(cycC / 3800));
    if (envC > 0.05) {
      const evRow = Math.floor(stC / 3800) % DT_ROWS.length;
      const rowY2 = rowY0 + evRow * 78;
      ctx.save();
      ctx.globalAlpha = 0.12 * envC;
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, colX[0] - 16, rowY2 - 6, colX[3] + colW[3] - colX[0] + 32, 74, 16);
      ctx.fill();
      ctx.restore();
    }
  }
  if (reprise > 0) {
    // 4.3: the exit counter's progress tick — N of 6 filled dots at the
    // header line's right end, the chapter's own dot in gold, the rest in
    // track tone. The rail the chapter cards use, now with a STATE.
    // U5 (Frame Quality Review): the rail sat on the header baseline —
    // the dots overlapped 'KILL CONDITION's tail and the 'EXIT N OF 6'
    // label printed straight through it. The rail owns the top strip
    // (y 96) instead: clear of the room rail above and the title below.
    const tickY = 96;
    const dotR = 9, dotGap = 30;
    const x0 = colX[3] + colW[3] - (6 - 1) * dotGap;
    for (let d = 0; d < 6; d++) {
      ctx.beginPath();
      ctx.arc(x0 + d * dotGap, tickY, d === reprise - 1 ? dotR + 3 : dotR, 0, Math.PI * 2);
      ctx.fillStyle = d < reprise ? (d === reprise - 1 ? PALETTE.gold : rgba(PALETTE.gold, 0.45)) : rgba(PALETTE.ink, 0.14);
      ctx.fill();
      if (d === reprise - 1) {
        ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.7);
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }
    setFont(ctx, 26, 700);
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.textAlign = 'left';
    ctx.fillText(`EXIT ${reprise} OF 6`, x0 - 24 - 190, tickY + 9);
  }
  // V21/U3: the save ask fires on the framework's LAST row beat too — the
  // script never ships a 'full' mode beat, so the chip (and the ask) never
  // fired anywhere. Row 6 completes the table; that is the save moment.
  if (mode === 'full' || mode === 'row-6') {
    const fp = clamp01((t - 2200) / 700);
    if (fp > 0) {
      ctx.save();
      ctx.globalAlpha = fp;
      // V21/S18 FIX (Visual QA report — THE PLATED ASK): the screenshot chip
      // sat at H*0.885 — inside the 2-row caption pill's band, plated by the
      // karaoke text. It moves to the TOP STRIP (y 96 — clear of the room
      // rail above and the scene title below; the first placement at y 214
      // collided with the long framework title).
      // F12-iterate (visual audit Part 3, reviewer round): the 46-char chip
      // fit-shrinks (36 → 24px floor) so its tail keeps a 60px margin from
      // the frame edge under worst-case camera scale — no more edge-graze.
      const CHIP_TXT = 'SCREENSHOT THIS — OR FIND IT IN THE DESCRIPTION';
      let chipSize = 36;
      setFont(ctx, chipSize, 700);
      while (chipSize > 24 && ctx.measureText(CHIP_TXT).width + 56 > W - (W - 1010) - 60) {
        chipSize -= 2;
        setFont(ctx, chipSize, 700);
      }
      chip(ctx, CHIP_TXT, W - 1010, 96, { size: chipSize, bg: PALETTE.goldWash, fg: PALETTE.goldDeep, border: rgba(PALETTE.gold, 0.6) });
      ctx.restore();
    }
  }

  // B2 MARKET-STANDARD FIX (review report B2 [P1] — NO PRESENTER IN THE
  // DATA CHAPTERS): the framework table gets its presenter — he stands
  // left of the row cards (the table's registered left edge is 174), his
  // gesture cycle aimed at the rows. B3 MARKET-STANDARD FIX (review
  // report B3 [P1] — HOLSTERED VERBS): he HOLDS THE FRAMEWORK CARD (the
  // ledger-resolved holdCard) — the verdict someone walks you through,
  // not a plate that floats.
  // UPGRADE F-35 (the save artifact's presenter): rig 1.4 → 1.7 (the
  // certified side-host band) and the near hand GRIPS the table's right
  // rule (contact solve onto the row band's edge) — the framework is
  // something he walks you through. Design choice: the report's left-rule
  // variant is geometrically impossible at rig 1.7 (the left lane is 134px
  // wide; the torso would plate every row disc), so the grip lands on the
  // RIGHT rule — same verb, legal staging.
  // C3 (premium review — THE ARTIFACT IS STAGED, NOT PRINTED): the host
  // walks you through the table — pose rotates on the 2.5s motion-budget
  // clock and he LEANS INTO the table on each event pulse (the row-stamp
  // moments), so the two-plus-minute table build has a presenter reacting
  // to every row instead of a frozen grip.
  if (mode !== 'full' && mode !== 'row-6') {
    const dtPose = (g.eventPulse ?? 0) > 0
      ? 'leanIn'
      : ['pointL', 'heroPresent', 'pointL', 'openPalms'][Math.floor(g.beatT / 2500) % 4];
    hostSmall(g, g.W - 190, dtPose, 36, g.H * 0.66, 1.7, 0, 'aha', 1.4, 1, true, 0.4,
      undefined, undefined,
      // UPGRADE P7: contact 1580 → 1642 — the palm's ±26px envelope sat
      // INSIDE column 4's text block (cells to x≈1610) and plated "Needs
      // money inside 7 yrs" every frame. The grip lands on the plate's right
      // rule (edge 1626): same verb, the cell text stays readable.
      { x: 1642, y: 470, hand: 'palm', easeAt: 500 },
      'left', undefined, undefined, undefined);
  }

}

// ── sequenceStack — the layered answer ───────────────────────────────────────
export function sequenceStackScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'gold');
  title(g, (s.title as string) || 'The sequence');
  const ap = clamp01(t / 500);
  const layers = [
    ['$6M', 'EXCHANGE FUND — the core', PALETTE.up],
    ['10b5-1', 'A LADDER FOR EVERY NEW VESTING', PALETTE.ink],
    ['$1M', 'DONOR-ADVISED FUND — if charitably inclined', PALETTE.goldDeep],
    // V20 FIX (Visual QA report — THE REMAINDER-GREY UPSIDE): the collar row
    // (the upside you keep) rendered in the muted/sage remainder register;
    // it now runs the gold accent like the sequence's other kept-upside rows.
    ['$1M', 'COLLAR — the upside you cannot let go of', PALETTE.goldDeep],
  ];
  // E3 MARKET-STANDARD FIX (review report E3 [P0] — LAYERING COLLISIONS):
  // four rows at a 158px pitch from H*0.30 put row 4 at y 798..926 — the
  // caption pill plated its top 69px (the guard: card@280,798 depth 69px).
  // The stack compresses into the 260-820 band: pitch 158 -> 136, cards
  // 128 -> 118, start H*0.30 -> H*0.272. Row 4 now bottoms at ~815, clear
  // of the 2-row pill envelope, and every row registers with the collision
  // guard so this call path can never silently regress again.
  // F-52 (audit): the beat ships a `stage` prop — stage 1 builds the core
  // layers, stage 2 adds the satellites (the first two as dim context).
  // The 28.3s single beat splits into two sub-20s stagings (see script-data).
  const stage = Number((s.stage as number) ?? 0);
  const shown = stage === 1 ? layers.slice(0, 2) : stage === 2 ? layers.slice(2) : layers;
  const ghostOf = stage === 2 ? layers.slice(0, 2) : [];
  let y = H * 0.272;
  // U-AUDIT F-13 iter-2 (THE PERMANENT WASH): the 0.26 ghost hold read as
  // the same mid-fade wash the clock fix retired — the panel scored the
  // top rows "washed, not committed" on the AFTER evidence. The hold lifts
  // to 0.5 alpha with a deeper ink: the rows read as committed context
  // that has stepped back, never as a frame caught mid-dissolve.
  for (let gi = 0; gi < ghostOf.length; gi++) {
    const gy2 = H * 0.272 + gi * 124;
    ctx.save();
    ctx.globalAlpha = 0.72;
    const gw2 = W * 0.62 - gi * 60;
    // P0-G (upgrade kit): the stack shifts right (+70) — the narrator's
    // head envelope plated row 1's numeral ('10b5-1' shipped as '0b5-1').
    gildedCard(ctx, 260 + gi * 30, gy2, gw2, 112, undefined);
    setFont(ctx, 42, 700, FONT_DISPLAY);
    ctx.fillStyle = ghostOf[gi][2];
    ctx.textAlign = 'left';
    // P0-G: ghost texts ride their moved card (260 base, +90 numeral inset)
    ctx.fillText(ghostOf[gi][0], 260 + gi * 30 + 90, gy2 + 72);
    setFont(ctx, 29, 600);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(ghostOf[gi][1], 260 + gi * 30 + 240, gy2 + 68);
    ctx.restore();
  }
  if (stage === 2) y = H * 0.272 + ghostOf.length * 124 + 16;
  for (let i = 0; i < shown.length; i++) {
    // U-AUDIT F-13 (REVEAL CLOCKS): the 380ms stagger x 550ms fade kept
    // every row at mid-alpha for ~0.9s — the sampled frames read as washed
    // ghost rows on the champagne room. The stagger tightens to 280ms and
    // the fade to 420ms: rows commit while the eye is still on the stack,
    // and no row idles below alpha 0.6 for more than ~0.3s.
    const lp = clamp01((t - 350 - i * 280) / 420);
    if (lp <= 0) continue;
    // FIX F-18 (VFX review — THE STATIC HOLD): after the rows commit the
    // 19-second group idled (motion audit: three static windows mid-beat).
    // One row-level event rides the director's ~3.8s eventPulse — the
    // current row lifts and its numeral re-inks gold — so the image keeps
    // advancing while the voice reads (the report's U-5 rule: "if the
    // script advances, the image advances").
    const evRow = Math.floor(g.sceneT / 3800) % Math.max(1, shown.length);
    const evP = i === evRow ? (g.eventPulse ?? 0) : 0;
    ctx.save();
    ctx.globalAlpha = Math.min(1, lp + 0.18 * evP);
    const w = W * 0.62 - (stage === 2 ? i + ghostOf.length : i) * 60;
    const x = 260 + (stage === 2 ? i + ghostOf.length : i) * 30; // P0-G: +70 clear of the host
    // U3 (audit report S1): pitch 136 + h 118 put stage-0 row 4 at 819.8 and
    // stage-2 satellites at 835.8 — both inside the pill band. Pitch 124,
    // height 112 keep the whole stack under 800.
    gildedCard(ctx, x, y - 6 * evP, w, 112, i === 0 && stage !== 2 ? rgba(PALETTE.gold, 0.3) : undefined);
    registerRect('sequenceStack:row' + i + 's' + stage, x, y - 6 * evP, w, 112);
    // S2 (Visual Review Part 2 — THE SEQUENCE NEEDS FLOW): the rows read as a
    // list, not a path. A gold connector curve + chevron runs from each row's
    // right edge to the next row — the "sequence, not a row" idea carried by
    // the image (benchmark: every finance idea gets a visual metaphor).
    if (i < shown.length - 1) {
      // F11.3 (review — THE STRAY CONNECTOR): the curve + chevron previously
      // landed past the NEXT row's right edge (rows step 60px narrower), so
      // the arrow pointed at empty paper. Both now terminate ON the next
      // row's own right edge — the sequence reads as a path.
      const ax = x + w + 16, ay = y + 56;
      const nRight = (x + 30) + (w - 60) + 8; // panel round 1: outside the pill border, no pierce
      const nTop = y + 124 + 6;
      ctx.save();
      ctx.globalAlpha = Math.min(1, lp) * 0.9;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + nRight) / 2 + 18, ay + 8, nRight, nTop);
      ctx.stroke();
      ctx.fillStyle = rgba(PALETTE.gold, 0.9);
      ctx.beginPath();
      ctx.moveTo(nRight - 16, nTop - 14);
      ctx.lineTo(nRight - 4, nTop + 4);
      ctx.lineTo(nRight - 24, nTop + 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    setFont(ctx, 42, 700, FONT_DISPLAY);
    ctx.fillStyle = evP > 0 ? PALETTE.goldDeep : shown[i][2];
    ctx.textAlign = 'left';
    // P0-G: the numeral insets +90 — the narrator's head envelope clears it
    ctx.fillText(shown[i][0], x + 90, y + 72);
    setFont(ctx, 29, 600);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(shown[i][1], x + 240, y + 68);
    ctx.restore();
    y += 124;
  }

  // E3 MARKET-STANDARD FIX (review report E3 [P1] — THE MASCOT IS ABSENT
  // FROM THE BEATS THAT CARRY THE FACTS): the exit chapters were
  // figureless — a stick-man channel's retention contract is that the
  // character carries the argument, and here he was a recurring guest.
  // The certified side-host register (the B2 staging: the free left band,
  // gesture cycle aimed INTO the scene's content) joins this drawer.
  hostSmall(g, hostXInFrame(60, 1.6), 'pointR', 33, g.H * 0.66, 1.6, 0, 'aha', 1.4, 1, true, 0.4,
    // S4 (audit report — THE ARM ON THE ROW LABEL): the narrator's gesture
    // cycle parked its point ON the row's ghost label ("10b5-1"). A declared
    // contact plants the fist on the first row's left BORDER — touching the
    // sequence, never the text.
    undefined, undefined,
    // S4: row 3's left border — beside the $1M, never on the ghost label
    { x: 182, y: 614, hand: 'fist' as const },
    'right', undefined, undefined, undefined,
    // E5 RE-SPEC (Frame Quality Review §E5 — MID-CHAPTER WALKS): the
    // layered answer's narrator walks into the sequence's opening beat.
    ((s.mode as string) || 'intro') === 'intro' ? 850 : undefined);
}

// ── decayCurves — S1 (Visual QA report: THE MISSING SCENE) ───────────────────
// The script requests `decayCurves` on four beats — Exit 3's harvest-decay
// evidence and Exit 6's LS 200/100 vs gains-budget race, the paper's two
// headline charts. No drawer existed and no registry entry pointed at one,
// so the director silently fell back to hostScene and the evidence never
// rendered. This drawer draws what the VO cites: the cited curves with the
// film's standard chart grammar (legend, endpoint label, delta badge, axis
// note), the evidence ledger, and the narrator pointing INTO the curves.
export function decayCurvesScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  room(g, 'up');
  title(g, (s.title as string) || 'The decay curves');
  srcChip(g);
  const seriesIn = (s.series as Array<{ name: string; tone: string; points: [number, number][] }>) || [];
  // UPGRADE F-29 (lane law): the plot lifts and shortens (cy 300→270,
  // 0.42H → 0.38H) so its floor clears the stage line (0.66H) — the
  // presenter's feet no longer stand inside the plot's x-label band, and
  // the axis note reads on clean floor.
  const cx = 190, cy = 270, cw = W - 700, ch = H * 0.38;
  const series: SeriesSpec[] = seriesIn.map((sr) => ({
    name: sr.name,
    tone: sr.tone === 'up' ? 'up' : sr.tone === 'down' ? 'down' : 'muted',
    points: partialPoints(sr.points, clamp01(t / 2400)),
  }));
  // UPGRADE F-29 (split draw): the far pass opens BEFORE the curves — the
  // decay lines pass BEHIND the narrator (designed depth, the certified
  // grammar) instead of colliding with his head.
  declareHostContact('lineChart:plot@190');
  // panel iteration: ground 0.66H -> 0.70H — the feet band clears the
  // x-label baseline ('program start' no longer prints through the shoe).
  // U-AUDIT P13: the host also shifts 400 -> 470 — at x=400 his planted
  // foot/shadow still plated the tail of the "program start" x-label
  // (measured in the AFTER render), so the label now completes clear of him.
  hostSmall(g, 580, 'pointR', 41, g.H * 0.70, 1.8, 0, 'aha', 1.4, 1, true, 0.4,  // F-28: lane 470 -> 580 — 'program start' ends ~470, the leg envelope grazed its tail
    undefined, undefined, undefined, undefined, undefined, undefined, 'far');
  lineChart(ctx, {
    x: cx, y: cy, w: cw, h: ch, series, p: 1, t,
    gridLines: 4, showYAxis: true, lineWidth: 7,
    endpointLabel: s.endpoint as string | undefined,
    deltaBadge: s.delta as { value: string; tone: 'up' | 'down' } | undefined,
    // UPGRADE P11: the series legend owns the plot's top-right corner; the
    // badge drops below it (56px) instead of printing through the legend.
    badgeDy: 56,
    xLabels: s.xNote ? [{ at: 0, label: String(s.xNote), anchor: 'start' as const }] : undefined,
  });
  // the legend — premium charts label their series (E2's standard)
  const lg = clamp01((t - 500) / 450);
  if (lg > 0 && series.length) {
    ctx.save();
    ctx.globalAlpha = lg;
    // UPGRADE F-29 (panel iteration): the legend row moves to the title
    // row's EMPTY right side, right-aligned (the lifted chart put the old
    // legend row into the title's descender zone).
    let lx = cx + cw - 40;
    const items = [...seriesIn].reverse();
    items.forEach((sr) => {
      setFont(ctx, 26, 600); // U6: raised to the READING_FLOOR (26)
      let tw2 = ctx.measureText(sr.name).width;
      // F11 (visual audit Part 3 — SHRINK, NEVER DROP): a legend item that
      // would overflow the plot's left gutter now fit-shrinks (24 → 18px)
      // before it may drop — every rendered line keeps its name when the
      // math allows, and only truly impossible items yield.
      let fs2 = 24;
      while (lx - (tw2 + 54) < cx + 48 && fs2 > 26) { // U6: the legend floor rises 18 -> READING_FLOOR (26); a name that still cannot fit yields per the no-silent-drop law
        fs2 -= 2;
        setFont(ctx, fs2, 600);
        tw2 = ctx.measureText(sr.name).width;
      }
      if (lx - (tw2 + 54) < cx + 48) return;
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText(sr.name, lx - 12, cy + 20);
      const col = sr.tone === 'up' ? PALETTE.up : sr.tone === 'down' ? PALETTE.down : PALETTE.inkSoft;
      ctx.fillStyle = col;
      roundRect(ctx, lx - 12 - tw2 - 30, cy + 2, 22, 22, 5);
      ctx.fill();
      lx -= tw2 + 54;
    });
    ctx.restore();
  }
  // the axis note — the unit the curve is measured in (V1's standard)
  // F-39 (audit): SKIPPED when the chart already carries an x-axis note —
  // the two printed on the same band and the punch line landed on the
  // collision (verified on sheet 4). One label per axis, never two.
  if (!s.xNote) {
    const up = clamp01((t - 300) / 400);
    if (up > 0) {
      ctx.save();
      ctx.globalAlpha = up * 0.85;
      // UPGRADE U-07 (F-06): 22 → 27px axis note.
      setFont(ctx, 27, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'left';
      ctx.fillText(String((s.yNote as string) || 'value over time'), cx, cy + ch + 34);
      ctx.restore();
    }
  }
  // the punch line — the read the VO draws from the curves
  if (s.punch) {
    const pp = clamp01((t - 1200) / 600);
    if (pp > 0) {
      ctx.save();
      ctx.globalAlpha = pp;
      setFont(ctx, 40, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'left';
      // B10 iterate (panel review): start right of the bigger presenter
      // column so the revealed sentence never prints through his legs.
      // C-24 (Frame Quality Review): the old x (420) was INSIDE the 1.8
      // rig's torso lane (to x 501) and the safeY baseline (740) sat in the
      // feet band — the sentence printed through his legs. The sentence now
      // starts right of the drawn envelope (+30px air).
      // UPGRADE F-29: the punch line seats INSIDE the plot's empty
      // lower-left (below the curves' start) instead of the axis band —
      // readable, off the labels, off the caption zone.
      // P0-C (upgrade kit — THE LANE FOLLOWS THE HOST): the old x derived
      // from the retired host x (400) while the P13 re-stage moved the
      // presenter to 470 — the punch sentence started INSIDE the torso lane
      // and shipped "One collapses…" printed through the figure. The lane
      // now derives from the live staging constant (470) with 48px of air.
      // P0-C2 (upgrade kit): the lane fix moved the sentence right of the
      // host — into the series' own 1% endpoint chip. The punch drops 32px
      // (below the chips, above the axis band), so sentence and datum chips
      // never share pixels.
      ctx.fillText(String(s.punch), Math.max(cx, 580 + 56 * 1.8 + 48), Math.min(cy + ch - 16, 664));
      ctx.restore();
    }
  }
  // the narrator — pointing INTO the curves (the film's evidence beats are
  // never figureless: the E3 standard every other data drawer stages).
  // UPGRADE F-29: the 'rest' pass completes the split opened above.
  // F38 (Part 2 — THE DOUBLE BODY): the U-AUDIT P13 re-stage moved the FAR
  // pass 400 -> 470 but never reached this 'rest' pass — on every decay
  // beat the two passes drew 70px apart: a broken double body. The rest
  // pass moves to the same x (470), reassembling one figure. Benchmark:
  // a split-draw pair must reassemble pixel-exact (Part 2 F38).
  hostSmall(g, 580, 'pointR', 41, g.H * 0.70, 1.8, 0, 'aha', 1.4, 1, true, 0.4,  // F-28: lane 470 -> 580 — 'program start' ends ~470, the leg envelope grazed its tail
    undefined, undefined, undefined, undefined, undefined, undefined, 'rest');
}

// [[MORE]]

