import { chapterAccent, drawK, drawIngot } from './effects';
// U7 (Part 3 — THE SUPPRESSION CLOCK): render-sequential timestamp when the
// current caption echo began (-1 = no echo). The dedup stand-down is
// time-capped at 2.5s so a muted viewer never loses the caption track.
let dedupEchoSince = -1;
/**
 * On-screen text system: karaoke captions synced to word timings,
 * chapter transition cards, corner watermark, thin gold progress bar.
 */

import { clamp01, easeInOutSine, easeOutCubic, easeOutQuad, springTo } from './easing';
import { PALETTE, FONT_UI, FONT_DISPLAY, rgba, roundRect, setFont, TYPE_FLOOR, hexLerp } from './theme';
import { Stickman, walkIn } from './stickman';
import { drawStickmanV2 } from './stickman-v2';
import { registerPill, registerFixed } from './collision';
import { captionDuplicatesHeadline } from './scene-context';
// PHASE 4 (FEED THUMB-STOP): the chapter divider joins the stage system.
import { drawStageWorld } from './stage';

export interface CaptionWord {
  t: number; // ms, absolute timeline time
  d: number;
  w: string;
}

export interface CaptionLine {
  start: number; // ms absolute
  end: number;
  words: CaptionWord[];
}

export interface CaptionStyle {
  mode: 'karaoke' | 'simple' | 'off';
  /** Optional baseline Y (design px) for the pill bottom edge. Defaults to
   *  H-128 — the Shorts 9:16 pipeline passes a higher baseY so the caption
   *  clears the YouTube Shorts overlay zone. (v3, panel P2-1) */
  baseY?: number;
  /** v9 (report P0-2): cap the pill at ONE row on host scenes, where the
   *  host figure lives in the lower third — a 2-row pill's top edge rises
   *  to y≈796 and plates the host's feet (defect D-02). Default 2. */
  maxRows?: number;
  /** v9 (report P0-7): words per sliding window (default 8; host scenes
   *  pass 6 so the single row fits the pill width cap). */
  maxWords?: number;
  /** PHASE-0 (§7-D2): opt-in caption-vs-headline dedup. Only the 16:9
   *  drawFrame path sets it — the Shorts pipeline calls drawCaptions
   *  directly with its own vertical composition and its captions must
   *  stay ALWAYS-ON (feed viewers watch muted), so it never opts in and
   *  never inherits a 16:9 headline declaration. */
  dedup?: boolean;
  /** S19 (Visual QA report): statement scenes pass a LOWER overlap threshold
   *  (0.35) so the pill stands down whenever the headline already carries
   *  the message; data scenes keep the conservative default (0.6). */
  dedupThreshold?: number;
}

/**
 * Draw the active caption. Returns nothing; safely no-ops when inactive.
 *
 * v9 (report P0-7 + D-06): the window is now WORD-CAPPED (8 words; 6 on
 * host scenes) and breaks rows on CLAUSE boundaries instead of slicing by
 * pixel width — the old 2-row-then-drop window silently ate the tail of
 * long sentences ("because most of the…" read as a render bug on 5 of 6
 * audited Shorts frames). A window that starts mid-sentence carries the
 * designed continuation mark (P0-6) so continuation reads as karaoke
 * windowing, never as a truncated render — and a width-dropped tail
 * still announces itself ("never drop clause tails").
 */
/* PHASE 2 (100-Judge audit §6 — CAPTION ARROW RETIREMENT): the P0-6
 * drawn chevron pair (« ») is RETIRED. The re-review panel twice read the
 * marks as media-player chrome ("a seek bar"); the karaoke underline plus
 * the window's karaoke sweep alone carry continuation. The window-fit
 * math below keeps its MARK_W reservation point (now zero) so the
 * continuation logic itself is untouched — only the chrome is gone. */

export function drawCaptions(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tMs: number,
  lines: CaptionLine[],
  style: CaptionStyle
): void {
  if (style.mode === 'off' || !lines.length) return;
  let active: CaptionLine | null = null;
  let activeIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (tMs >= l.start - 120 && tMs <= l.end + 260) { active = l; activeIdx = i; break; }
  }
  // F-03/F-04 (audit Part 2): through a sentence pause (≤450ms) the pill
  // HOLDS the finished line at full strength instead of dissolving — the
  // band never goes dark mid-paragraph, the near-invisible pre-roll frames
  // are gone, and the hand-off between lines is a hard cut (no cross-fade
  // word-salad). Benchmark: broadcast captioning keeps captions on the
  // screen between sentences; YouTube auto-captions never blank mid-block.
  if (!active) {
    // F-9 / U3 (premium visual review — THE CAPTIONLESS HOLD): the hold
    // window was a flat 450ms after speech end — on beats where the next
    // line starts late (the estimator's gap vs real TTS speed), the band
    // sat EMPTY for 1.5-2s of an otherwise alive scene (verified at
    // t≈23.6-25.3s of the rendered first cut). When the next line is far
    // (gap >= 1200ms) the finished line now holds up to 900ms — the band
    // stays dark only inside the last 300ms before the next line, and
    // short inter-sentence pauses keep the shipped 450ms.
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const nextStart = lines[i + 1]?.start ?? Infinity;
      const gap = nextStart - l.end;
      const holdMs = gap >= 1200 ? 900 : 450;
      if (l.end <= tMs && tMs - l.end < holdMs && tMs < nextStart) { active = l; activeIdx = i; break; }
    }
    if (!active) return;
  }
  const nextLine = activeIdx >= 0 && activeIdx + 1 < lines.length ? lines[activeIdx + 1] : null;
  const gapToNext = nextLine ? nextLine.start - active.end : Infinity;
  const handoff = gapToNext < 450;

  const words = active.words;
  const maxRows = Math.max(1, Math.min(2, style.maxRows ?? 2));
  const maxWords = Math.max(3, style.maxWords ?? 8);
  // v8: 40→46px, 600→700 weight. The vision panel measured the caption as
  // the smallest reading text on a phone in landscape — the majority view
  // for finance explainers. 46px/1080 = 4.26% of frame height, inside
  // YouTube's own caption register; the extra weight survives the platform
  // transcode at 480p.
  const fontSize = 46;
  // PHASE 3 (§3.4 Table 5): the pill caps at 62% of frame (was 66%).
  const maxW = Math.min(W - 460, W * 0.62); // hard cap: 62% of frame
  setFont(ctx, fontSize, 700, FONT_UI);
  const spaceW = ctx.measureText(' ').width;

  // spoken position
  let lastSpoken = -1;
  for (let i = 0; i < words.length; i++) {
    if (tMs >= words[i].t) lastSpoken = i;
  }

  // ── v9 window: word-capped, sliding, 2 words of spoken context back ──
  const len = words.length;
  let winStart = len <= maxWords ? 0 : Math.max(0, Math.min(lastSpoken - 2, len - maxWords));
  // C2 MARKET-STANDARD FIX (review report C2 [P0] — THE ORPHAN ROW): the
  // sliding window may OPEN on a clause tail — a word ending in , ; . ! ?
  // whose clause belongs to the previous caption moment ("million," as
  // the first word of a row). Skip such tails (never past the currently
  // spoken word) so a window never opens on a dangling fragment.
  while (
    winStart > 0 && winStart <= lastSpoken - 1 &&
    /[,;:.!?…]$/.test(words[winStart].w)
  ) winStart++;
  let winEnd = Math.min(len, winStart + maxWords);
  // never strand a fully-spoken window behind (early window keeps moving)
  if (lastSpoken >= 0 && winEnd <= lastSpoken) {
    winStart = Math.max(0, lastSpoken - 1);
    winEnd = Math.min(len, winStart + maxWords);
  }
  const continued = winStart > 0;  // P0-6 (audit Table 2 — "kill the truncation read"): the ellipsis
  // CHARACTER is gone — three panels read it as "caption cut mid-sentence
  // looks like a rendering bug". Continuation now announces itself with
  // the DESIGNED mark (drawContMark above): drawn chevrons, brand-quiet —
  // a deliberate device, not a font truncating a string.
  const MARK_W = 0; // PHASE 2: the arrow reserve retires with the arrows
  // C5 MARKET-STANDARD FIX (review report C5 [P1] — CAPTIONS OPEN MID-
  // SENTENCE IN LOWERCASE): the window's HEAD-continuation device. The
  // sliding window joins a sentence already in progress (winStart > 0);
  // the designed mark only announced the right-edge tail, so every window
  // entry read as a half-sentence ("percent suffered what they call…").
  // A dim leading ellipsis — text, not chrome (the P0-6 chevron pair was
  // retired as player chrome) — opens the window as grammar: "…the tax
  // code, contributing…". Its width is reserved in the row math.
  const ellW = continued ? ctx.measureText('…').width * 0.9 + spaceW : 0;
  // trails starts from the window math and is RE-AFFIRMED after any
  // display-side tail drop below ("never drop clause tails"): a clause
  // tail that goes unrendered for width still announces continuation.
  let trails = winEnd < len;
  let trlW = trails ? MARK_W : 0;
  let winWords = words.slice(winStart, winEnd);

  const measure = (ws: CaptionWord[]): number =>
    ws.reduce((n, wd) => n + ctx.measureText(wd.w).width + spaceW, 0) - (ws.length ? spaceW : 0);

  // ── rows: break on clause boundaries near the width midpoint ──
  let rows: CaptionWord[][] = [];
  if (maxRows === 1) {
    // host scenes: one row — keep the spoken words, drop unspoken overflow
    while (winWords.length && measure(winWords) + ellW + trlW > maxW && winWords.length > Math.min(3, lastSpoken - winStart + 1)) {
      winWords = winWords.slice(0, -1);
    }
    // P0-6 ("never drop clause tails"): words dropped for width still
    // announce continuation — a vanished tail with no mark is the
    // rendering-bug read the audit flagged.
    if (winWords.length < winEnd - winStart) trails = true;
    if (winWords.length) rows = [winWords];
  } else {
    const total = measure(winWords);
    if (total + ellW + trlW <= maxW) {
      rows = [winWords];
    } else {
      // candidate breaks: after clause-ending punctuation
      const breaks: number[] = [];
      winWords.forEach((wd, i) => {
        if (i < winWords.length - 1 && /[,;:.!?—–”)%]$/.test(wd.w)) breaks.push(i + 1);
      });
      // C2 MARKET-STANDARD FIX (review report C2 [P0] — the break scorer's
      // missing grammar guard): a row boundary is a grammar event, not
      // just a width split. A candidate break is VALID only when
      //   • both rows carry ≥ 2 words (no single-word orphan rows like
      //     a "million," clause tail alone on a line), and
      //   • row 2 never OPENS on a clause tail (a word ending in
      //     , ; . ! ? at a row head is the orphan read itself).
      const validBreak = (b: number): boolean =>
        b >= 2 && winWords.length - b >= 2 && !/[,;:.!?…]$/.test(winWords[b].w);
      let best = -1;
      let bestScore = Infinity;
      for (const b of breaks) {
        const w1 = measure(winWords.slice(0, b));
        const w2 = total - w1 - spaceW;
        // PANEL-10: row 1 of a 2-row split never carries the trailing mark
        // (it continues INSIDE the same pill), so only row 0's ellW counts
        // in the break fit; row 1 needs room for its own trlW.
        if (w1 + ellW <= maxW && w2 + trlW <= maxW && validBreak(b)) {
          const score = Math.abs(w1 - total / 2);
          if (score < bestScore) { bestScore = score; best = b; }
        }
      }
      if (best > 0) {
        rows = [winWords.slice(0, best), winWords.slice(best)];
      } else {
        // width fallback (the v2 greedy break, now with a graceful tail drop)
        const r0: CaptionWord[] = [];
        const r1: CaptionWord[] = [];
        let rw = ellW;
        let cur = 0;
        let placed = 0; // P0-6: words actually placed (vs silently lost)
        for (const wd of winWords) {
          const ww = ctx.measureText(wd.w).width;
          if (rw + ww > maxW && (cur === 0 ? r0.length : r1.length) > 0) {
            if (cur === 1) break;
            cur = 1;
          }
          (cur === 0 ? r0 : r1).push(wd);
          placed++;
          rw = (cur === 0 ? measure(r0) : measure(r1)) + (cur === 0 ? ellW : 0);
        }
        // P0-6 ("never drop clause tails"): if the greedy break ran out of
        // room, the unplaced tail still announces continuation.
        if (placed < winWords.length) trails = true;
        rows = [r0, r1].filter((r) => r.length);
        // C2 orphan repair: the width fallback can strand one word on a
        // side. If either row carries a single word and the other can
        // spare one, move a NON-tail word across the boundary — a clause
        // tail never moves to a row head.
        if (rows.length === 2 && r1.length === 1 && r0.length >= 3) {
          let idx = r0.length - 1;
          while (idx > 0 && /[,;:.!?…]$/.test(r0[idx].w)) idx--;
          const moved = r0.splice(idx, 1)[0];
          r1.unshift(moved);
        } else if (rows.length === 2 && r0.length === 1 && r1.length >= 3) {
          let idx = 0;
          while (idx < r1.length - 1 && /[,;:.!?…]$/.test(r1[idx].w)) idx++;
          const moved = r1.splice(idx, 1)[0];
          r0.push(moved);
        }
      }
    }
  }
  if (!rows.length) return;
  // P0-6: trlW final — the mark may have been earned by a tail drop after
  // the initial fit; the pill's width accounts for it here.
  trlW = trails ? MARK_W : 0;

  // PHASE-0 (panel report §7-D2 — the caption-vs-headline dedup): when the
  // on-screen headline (declared by the scene drawer this same frame)
  // already carries the words this window is about to print, the pill
  // STANDS DOWN. Duplicated copy was flagged in every host-scene audit as
  // the "AI template" tell; the serif headline is the premium element and
  // the caption returns the moment the narration moves past it. Pure
  // function of (tMs, declared text) — scrub-safe, no timing change.
  // Gated behind style.dedup: only the 16:9 path opts in (see CaptionStyle).
  // U7 (Part 3 upgrade — THE SUPPRESSION CLOCK): an echo that persisted for
  // a whole beat read as captions "blink out for no reason" (S-06). The
  // stand-down is time-capped at 2.5s — past it the pill returns, so a
  // muted viewer is never left without the track. (Render-sequential
  // clock; a preview scrub re-renders, so the worst case is one stale
  // frame in the studio only.)
  if (style.dedup && captionDuplicatesHeadline(rows.flat().map((wd) => wd.w), style.dedupThreshold)) {
    if (dedupEchoSince < 0) dedupEchoSince = tMs;
    if (tMs - dedupEchoSince < 2500) return;
  } else {
    dedupEchoSince = -1;
  }

  const rowH = fontSize + 22;
  const totalH = rows.length * rowH + 24;
  // PHASE 3 (§3.4 Table 5): the pill drops to the 0.90H baseline (was H-128).
  const baseY = style.baseY ?? Math.round(H * 0.90); // the 0.90H baseline
  // PANEL-10: first row carries the leading mark, last row the trailing one
  // (a single row can carry both).
  const widest = Math.max(
    ...rows.map((r, i) => measure(r) + (i === 0 ? ellW : 0) + (i === rows.length - 1 ? trlW : 0))
  );

  // pill — fully opaque plate (scene text under it must occlude cleanly,
  // not ghost through), one hairline border, gold brand tab on the left
  // v9 (report P0-1): the pill rect feeds the collision guard so the harness
  // can assert scene content never sits under it.
  // v10 (panel TYPE-3): de-SaaS'd — radius 30→18 (broadcast plate, not app
  // bubble), a whisper drop shadow so the plate lifts off the scene, and
  // the teal tab becomes a gold-anchored two-tone mark (gold base + teal
  // active tip) that ties to the gold karaoke sweep.
  // AUDIT-2 / §10.5 (report Phase 4): captions DISSOLVE — the pill eases in
  // over 120ms and dissolves out over the 260ms past the line's end. The
  // hard vanish read on hold-frames as a dropped element ("burned-in
  // captions that are truncated look like render errors"); a dissolve
  // reads as a held breath. Pure function of tMs — scrub-safe.
  // F-03/F-04 fade envelope: consecutive lines (gap < 450ms) hard-cut into
  // each other (the outgoing line holds at 1 until the incoming one takes
  // over); a line after a real dialogue pause gets an 80ms ease — fast
  // enough to never read as flicker, slow enough to not pop.
  const appearAt = handoff ? active.start - 120 : active.start - 40;
  const fadeIn = handoff ? clamp01((tMs - appearAt) / 30) : clamp01((tMs - appearAt) / 80);
  // U-AUDIT FIX-6 (F-04 — THE 40% GHOST): the 260ms exit left the pill
  // lingering at ~40% alpha through the beat's tail — on the champagne/gold
  // rooms the sampled frames read as a ghost sentence behind the furniture.
  // The exit now completes in 150ms (crisp, symmetric with the 80ms entry):
  // no half-alpha pill survives into the pause.
  const fadeOut = tMs > active.end ? (handoff ? 1 : 1 - clamp01((tMs - active.end) / 150)) : 1;
  const fade = Math.min(fadeIn, fadeOut);
  // P5 (100-judge audit §13 — THE CAPTION PILL MOVES): the only element on
  // screen for all 35,000 frames entered with alpha only. The pill now
  // slides up 14px on the engine's own soft spring (200/24 — ~7% overshoot)
  // and settles; the exit keeps its dissolve. Pure function of tMs —
  // scrub-safe.
  const enterMs = tMs - (active.start - 120);
  const enterE = springTo(0, 1, Math.min(Math.max(enterMs, 0), 420), 200, 24);
  const enterDy = (1 - enterE) * 14;
  registerPill(W / 2 - widest / 2 - 34, baseY - totalH + 4, widest + 68, totalH);
  ctx.save();
  const px = W / 2 - widest / 2 - 34;
  const py = baseY - totalH + 4;
  ctx.globalAlpha = fade;
  ctx.translate(0, enterDy);
  // D6 (Frame Quality Review — THE GHOST CAPTION): on the champagne rooms
  // the pill's bgSoft fill sat at ~1.06:1 against the room wash — the plate
  // vanished and the sentence floated as bare grey text ("There are six
  // professional answers:" on exitTiles). The plate is near-white now with
  // a doubled whisper shadow, so the pill reads as a plate on EVERY room
  // while the gold hairline keeps the design system.
  ctx.fillStyle = rgba(PALETTE.shadow, 0.14);
  roundRect(ctx, px - 4, py + 2, widest + 68, totalH, 18);
  ctx.fill();
  // C5/D4 RE-SPEC (Frame Quality Review §C5 + §D4 — THE PILL JOINS THE
  // DESIGN SYSTEM): the stock white YouTube plate becomes the film's own
  // champagne chip — bgSoft (the soft-plate family), a gold hairline,
  // ink text, the gold active word, and the INGOT bullet as the voice
  // mark. The film's most persistent element finally belongs to it.
  // PHASE 3 (§3.4 Table 5): the champagne chip sits at 0.92 alpha — the
  // scene breathes through it without ghosting the text.
  ctx.globalAlpha = fade * 0.92;
  ctx.fillStyle = '#FFFDF8'; // D6: near-white plate — readable on every room wash
  roundRect(ctx, px, py, widest + 68, totalH, 18);
  ctx.fill();
  ctx.globalAlpha = fade;
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
  roundRect(ctx, px, py, widest + 68, totalH, 18);
  ctx.stroke();
  // UPGRADE FIX-4 (audit Part 2, P1 — THE GHOST PILL): on the champagne and
  // gold rooms the near-white plate at 0.92 measured <1.15:1 against the
  // wash — the karaoke sentence read as bare ghost text plated by the
  // bottom furniture (verified on the co-six beat). A second ink hairline
  // (0.32) gives the plate a visible edge on every room while the gold
  // hairline keeps the design system.
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgba(PALETTE.ink, 0.32);
  roundRect(ctx, px, py, widest + 68, totalH, 18);
  ctx.stroke();
  // the voice mark — the INGOT bullet (the film's own object)
  // PHASE 3 (§3.4 Table 5): the bullet compacts to the spec's 6px height —
  // the ingot geometry scales about its own center (10x6 footprint).
  const iy = py + totalH / 2 - 3;
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(px + 14, iy);
  ctx.lineTo(px + 24, iy);
  ctx.lineTo(px + 21.5, iy + 6);
  ctx.lineTo(px + 16.5, iy + 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.8);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // words — spoken = ink, upcoming = 85% ink (PANEL-9 R1), active = sweep;
  // PHASE 2: continuation carries in the karaoke underline alone — the
  // edge chevrons are retired (they read as media-player chrome).
  // P5: the active word PUNCHES — a 6% scale bell over the word's first
  // 260ms with a gold fill (goldInk, the AA-safe register), then hands back
  // to ink as the teal sweep carries the duration.
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(0, enterDy);
  ctx.textBaseline = 'middle';
  setFont(ctx, fontSize, 700, FONT_UI);
  rows.forEach((row, ri) => {
    const last = ri === rows.length - 1;
    const rowW = measure(row) + (ri === 0 ? ellW : 0) + (last ? trlW : 0);
    let x = W / 2 - rowW / 2;
    const y = py + 22 + ri * rowH + fontSize / 2;
    // C5: the head-continuation mark — a dim ellipsis opens a window that
    // joins mid-sentence. Fill alpha carries the dimming (the pill's own
    // fade alpha stays untouched).
    if (ri === 0 && continued) {
      ctx.fillStyle = rgba('#39443D', 0.8);
      ctx.fillText('…', x, y);
      x += ellW;
    }
    for (const w of row) {
      const spoken = tMs >= w.t;
      const activeW = spoken && tMs <= w.t + w.d + 90;
      // PANEL-9 R1: 0.85 blends to ≈4.8:1 on white (WCAG AA) for pre-read
      // text; the spoken state stays ink at ≈9.6:1.
      const since = tMs - w.t;
      const punch = activeW && since >= 0 && since < 260;
      const ww = ctx.measureText(w.w).width;
      // C1 MARKET-STANDARD FIX (review report C1 [P0] — JOINED WORDS): the
      // punch scaled the word about its center while the advance kept the
      // unwidened width — the glyph's left growth ate the space before it
      // ("lossharvesting", "roughlythree-point-seven"). The punched word
      // now draws with its LEFT EDGE PINNED at x (the scale pivot sits at
      // the scaled word's own center, so the glyph grows rightward into
      // space it owns) and the ADVANCE reserves the scaled width — the
      // space to the left is never eaten and the next word never
      // underlaps the right growth.
      const k = punch ? 1 + 0.06 * Math.sin(clamp01(since / 260) * Math.PI) : 1;
      const sw = ww * k;
      // PHASE 3 (§3.4 Table 5 — THE GOLD ACTIVE-WORD UNDERLINE): the
      // spoken word carries a 3px gold bar under its own width for the
  // word's active span — the karaoke read rides the underline, not a fill.
      if (activeW && style.mode !== 'karaoke') {
        ctx.fillStyle = PALETTE.gold;
        ctx.fillRect(x, y + fontSize * 0.58, ww, 3);
      }
      if (punch) {
        ctx.save();
        ctx.translate(x + sw / 2, y);
        ctx.scale(k, k);
        ctx.fillStyle = PALETTE.goldInk;
        ctx.fillText(w.w, -ww / 2, 0);
        ctx.restore();
      } else {
        ctx.fillStyle = spoken ? PALETTE.ink : rgba('#1F2A24', 0.93);
        ctx.fillText(w.w, x, y);
      }
      if (style.mode === 'karaoke' && activeW) {
        const sweep = clamp01((tMs - w.t) / Math.max(w.d, 80));
        ctx.fillStyle = PALETTE.goldDeep;                 // F-32: the karaoke sweep joins the gold system (the one stray accent hue retired)
        roundRect(ctx, x - 2, y + fontSize * 0.6, (ww + 4) * easeOutQuad(sweep), 8, 4);
        ctx.fill();
      }
      x += sw + spaceW;
    }
  });
  ctx.restore();
}

/** Chapter card — the 0.9s premium transition between sections. */
// R6 (review Part 3): each chapter card carries its own three sourced
// facts — the film's own on-screen numbers (kill-card hazards, chapter
// stats), one chip per fact, so the transition reset re-arms retention.
const CHAPTER_FACTS: Record<number, string[]> = {
  1: ['$3.7M OUT THE DOOR', '20% + 3.8% + 13.3%', '$10M POSITION'],
  2: ['2/3 UNDERPERFORM', '40% LOSE 70%+', '6 EXITS'],
  3: ['COOLING-OFF', 'MNPI CERTIFICATION', 'FORM 4'], // panel round 1: measured pitch, no chip-over-chip
  4: ['7-YEAR LOCK-UP', '20% ILLIQUID', '§721 CARRIES BASIS'],
  5: ['WASH 31 DAYS', 'IRA: NO GAINS', 'FEE DRAG'],
  6: ['§1259 WHIPSAW', 'NO SAFE HARBOR', 'OTC COUNTERPARTY'],
  7: ['IRREVOCABLE', '5%+ PAYOUT', '§170 · §664 · §7520'],
  8: ['130/30 LEVERAGE', 'L + 0.9% COST', 'BORROWED RISK'],
  9: ['MATCH TOOL TO NEED', 'SEQUENCE, NOT A ROW', 'SAVE THE TABLE'],
};

export function drawChapterCard(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  dur: number,
  index: number,
  title: string,
  progress: number, // overall video progress 0..1
  totalChapters = 10, // v2 (PATCH 8): dots match the real chapter count
  tone: 'up' | 'down' | 'gold' | 'neutral' = 'up', // P1-2: the incoming chapter's room
  /** FIX F-06 (VFX review — THE FACTS KEYED TO THE WRONG CHAPTER): the
   *  R9 upgrade renumbered the card NUMERAL by CUT position (02/03/04 on
   *  the first-upload cut) while CHAPTER_FACTS stays keyed by SCRIPT
   *  chapter — the director was passing the cut number into both, so the
   *  exit-4 card printed exit-1's hazard chips (frame-verified 424.7s).
   *  `scriptChapter` is the beat's own chapter index; the facts lookup
   *  uses it, the numeral keeps the cut position. */
  scriptChapter?: number
): void {
  // S1/U5 (visual audit Part 3 — NO DEAD SEAM): the plate art ramps in over
  // 380ms (was 500) so the card lands while the kWipe is still moving —
  // the ~300ms of blank tinted frame at every chapter seam is gone.
  const p = clamp01(t / Math.min(dur, 380));
  const out = clamp01((t - (dur - 380)) / 380);
  const a = Math.min(1, p * 1.4) * (1 - easeInOutSine(out));
  ctx.save();
  // A5 (visual audit — THE CROSSFADE STACKED TWO COMPOSITIONS): the card's
  // backdrop lands OPAQUE on the first frame — a cut to the room, the
  // premium transition grammar — while the card's CONTENT still fades in.
  // Two half-drawn scenes never share the frame again.
  // U-AUDIT S-19 (THE IDENTITY SPLIT): the per-tone backdrop replaced the
  // film's champagne-paper ground with flat mint/pink fields — the film
  // alternated between two identities at every chapter break. The tone
  // now survives as a WHISPER: each soft plate blends 55% back toward the
  // champagne paper (bgTop), so the card stays IN the Gilded Ledger world
  // and the incoming chapter's tint reads as a direction, not a rebrand.
  const softRaw =
    tone === 'down' ? PALETTE.downSoft
    : tone === 'gold' ? PALETTE.goldWash
    : tone === 'neutral' ? '#DCE9E3' // U-S9: was #E0EFE9 — theme's neutral is #DCE9E3
    : PALETTE.upSoft;
  const soft = hexLerp(softRaw, PALETTE.bgTop, 0.55);
  ctx.globalAlpha = 1;
  ctx.fillStyle = rgba(soft, 1.0);
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = a;
  // X2 (Visual Review Part 2 — ONE REAL CAMERA MOVE PER CHAPTER): the card
  // held a static poster for its full duration (BEFORE frames at +0.2s and
  // +1.7s identical). The card's CONTENT now rides a slow 5.5% push-in over
  // the whole card — the backdrop stays full-bleed (the room tone is the
  // frame, not the poster) while numeral, title, stage world and signpost
  // scale together. Amplitude inside the certified 1.12 camera cap.
  const cardPush = 1 + 0.055 * easeInOutSine(clamp01(t / Math.max(1, dur)));
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(cardPush, cardPush);
  ctx.translate(-W / 2, -H / 2);
  // F-18/U-08b (fix loop — TWO OWNED TRANSITIONS): the divider alternates
  // grammar by index parity — even chapters fade in place under the
  // centre push; odd chapters RISE into the room (26px ease-out lift).
  // Two owned moves; one repeated signature never becomes wallpaper.
  if (index % 2 === 1) {
    ctx.translate(0, (1 - easeOutCubic(clamp01(t / 520))) * 26);
    // F-18 iterate (independent review): the alternation must survive a
    // threshold sweep — odd cards also anchor their push at the GROUND
    // line (the room rises around the figure's feet) instead of the
    // frame centre.
    ctx.translate(W / 2, H * 0.62);
    ctx.scale(1 / cardPush, 1 / cardPush);
    ctx.translate(-W / 2, -H * 0.62);
  }
  // PHASE 4 (Visual Audit — FEED THUMB-STOP): the divider JOINS the stage
  // system — the flat room tone was the film's emptiest frame at the feed
  // (13.5% designed content: "a letter and a big empty field" made
  // literal). The same floor plane + architecture band every scene now
  // owns paints INSIDE the card, in the card's own room: the transition
  // becomes a designed poster, not a disclaimer slide.
  drawStageWorld(ctx, W, H, t);
  // v4 (audit P1-5): ghost chapter number behind the title — the vision
  // panel called the bare card “a legal disclaimer slide”; a 10%-gold serif
  // numeral gives the card scale and brand without stealing legibility
  // PHASE-0 (report §6, Fix 2 — KILL THE EMPTY BANDS, chaptercard 32% —
  // the phone gate's worst flag): the ghost numeral rises 0.1 -> 0.22
  // alpha and the serif grows 400 -> 460px so the card carries real
  // tonal mass above and below the title band; still background-grade
  // (behind every element, gold on the room tone).
  ctx.save();
  // PHASE-0 round 4: ease-in window 700 -> 400ms — the harness pick at
  // t=450ms sat at ~0.19 effective alpha; at 400ms the ghost is fully
  // arrived by the pick (RMS 22.5 was the flat-frame flag).
  // PHASE 2 (audit §6 — CHAPTER NUMERAL INK): the pale-gold ghost was the
  // single most washed element in the film (frame 20, score 5.8: "renders
  // in washed-out pale gold on pink and nearly disappears"). It now fills
  // with goldNumeral — one register DEEPER than goldDisplay, the strongest
  // gold in the frame per the audit's prescription — at 0.88 effective
  // alpha, still behind every element (z-order unchanged).
  ctx.globalAlpha = a * 0.88 * easeOutCubic(clamp01(t / 320));
  void 0; // (S1 companion: the ghost numeral rides the faster plate ramp)
  setFont(ctx, 460, 700, FONT_DISPLAY);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.goldNumeral;
  // PHASE-0 round 2: the ghost numeral moves from H/2+150 (0.64H — under
  // the title, where the title already carried the band) to 0.30H — it
  // now fills the card's dead TOP zone (the 32% flag was the 0-0.35H
  // band above the rule). At 460px serif the numeral's cap reaches
  // ~0.18H: top anchor done.
  ctx.fillText(String(index).padStart(2, '0'), W / 2, H * 0.34); // P3-1: baseline 0.30H->0.34H, the cap no longer crops
  ctx.restore();
  // PHONE-GATE (the 27% empty band, frame 20): the card's BOTTOM zone
  // carried no committed ink after the B19 atmosphere cut. The chapter's
  // own complement accent (the designed per-chapter object — gold K,
  // coral gauge, teal bars) lands in that band at its declared register:
  // brand ink, not atmosphere, breaking the loading-screen read.
  chapterAccent(ctx, W, H, t, tone, index); // C3: the chapter's OWN silhouette
  // U-AUDIT S-04 / U2 (FOUR NUMERALS ON ONE CARD): the chapter map — the
  // 01..09 numeral row the PHONE-GATE pass added — printed the chapter
  // number a THIRD time (ghost numeral + kicker + map + the signpost's
  // "CH. NN" made four) on a sub-second card. The map is CUT: position
  // lives in the progress rail at the bottom of every frame; the card owns
  // ghost numeral + rule + kicker + title + dots, nothing else.
  // gold rule grows
  // PHASE-0 round 2: rule drops from H/2-120 (0.39H) to 0.44H — under the
  // relocated ghost numeral's baseline, closing the numeral→CHAPTER gap.
  const cw = 120 + 480 * easeOutCubic(p);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 5;
  ctx.beginPath();
  // F-14 (audit): the 460px numeral's descender reaches ≈0.442H — the rule
  // at 0.44H grazed it. The rule seats at 0.452H, one clear gap below.
  ctx.moveTo(W / 2 - cw / 2, H * 0.452);
  ctx.lineTo(W / 2 + cw / 2, H * 0.452);
  ctx.stroke();
  // chapter number — U9 (Part 3 upgrade — ONE NUMBERING SYSTEM): the card
  // printed the chapter number THREE ways — the ghost numeral (03), this
  // kicker chip (CHAPTER 03) and the exit's own number inside the title
  // ("Exit 1 — …"). Three registers on one sub-second card read as two
  // conflicting counts (the review's chaptercard evidence: ghost 03 beside
  // a title that counts from a different system). ONE system now: the
  // ghost numeral carries the film position; the title carries its own
  // name (an exit's "Exit N" is content, not chrome). The kicker chip and
  // its ingot flanks retire. Benchmark: one card, one number, one name
  // (Part 3 U9).
  void 0;
  // title — v4 (audit §4.3): serif like every scene headline; one family
  // policy for scene titles kills the “brand switches voice” note
  // U9 follow-through: the retired kicker block owned this block's
  // textAlign/baseline state — the title now sets them itself (centered,
  // alphabetic), or the ghost numeral's save/restore leaks 'left' and the
  // title clips at the right frame edge (caught on the AFTER card render).
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  setFont(ctx, 62, 700, FONT_DISPLAY);
  ctx.fillStyle = PALETTE.ink;
  // D-4 (100-judge dossier): fitShrink re-sets the font as it shrinks —
  // without the family it silently swapped the serif display face for the
  // UI face and every chapter title rendered in Inter (verified on frame
  // 20-chaptercard). The family now rides the shrink loop.
  const size = fitShrink(ctx, title, W - 400, 62, FONT_DISPLAY);
  void size;
  ctx.fillText(title, W / 2, H * 0.56);
  // progress dots — v4 (audit P1-5): the active chapter dot is enlarged
  // and ringed so the row reads as navigation, not decoration
  // v10 (panel TYPE-5): dots became a RAIL — bigger dots (9px), a hairline
  // connector between them, and the traveled span in gold. "Tiny low-
  // contrast dots, nearly invisible on a phone" was the panel's read;
  // a connected rail reads as progress even when the dots themselves blur.
  const total = Math.max(2, totalChapters);
  const dotR = 9;
  const gap = 32;
  const startX = W / 2 - ((total - 1) * gap) / 2;
  // PHASE-0 round 2: the rail drops from 0.5H+96 (0.59H) to 0.63H — it
  // now sits between the title (0.56H) and the signpost host (0.78H),
  // keeping every band on the card occupied.
  const dotY = H * 0.63;
  // connector rail — the traveled span in gold, the rest in grid
  if (total > 1) {
    ctx.strokeStyle = rgba(PALETTE.grid, 0.55);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(startX, dotY);
    ctx.lineTo(startX + (total - 1) * gap, dotY);
    ctx.stroke();
    const activeX = startX + (index - 1) * gap;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(startX, dotY);
    ctx.lineTo(activeX, dotY);
    ctx.stroke();
  }
  for (let i = 0; i < total; i++) {
    const filled = i / (total - 1) <= progress;
    const active = i === index - 1;
    const x = startX + i * gap;
    if (active) {
      ctx.beginPath();
      ctx.arc(x, dotY, dotR + 6, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(PALETTE.gold, 0.65);
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, dotY, active ? dotR + 3 : filled ? dotR : dotR * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = filled ? (active ? PALETTE.goldDeep : PALETTE.gold) : rgba(PALETTE.grid, 0.6);
    ctx.fill();
  }
  // R6 (review Part 3 — THE 70% EMPTY CARD): the chapter's three promised
  // facts ride as chips between the progress rail and the signpost host —
  // the reset moment carries the chapter's own numbers instead of dead
  // air (the b2w convention: every beat reveals, never decorates).
  {
    const facts = CHAPTER_FACTS[scriptChapter ?? index] ?? [];
    if (facts.length && a > 0.05) {
      ctx.save();
      ctx.globalAlpha = a;
      setFont(ctx, 30, 700);
      const widths = facts.map((f) => ctx.measureText(f).width + 56);
      const totalW = widths.reduce((x, y) => x + y, 0) + (facts.length - 1) * 24;
      let fx = W / 2 - totalW / 2;
      const fy = H * 0.705;
      facts.forEach((f, i) => {
        ctx.fillStyle = rgba(PALETTE.card, 0.94);
        roundRect(ctx, fx, fy - 30, widths[i], 60, 30);
        ctx.fill();
        ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
        ctx.lineWidth = 2;
        roundRect(ctx, fx, fy - 30, widths[i], 60, 30);
        ctx.stroke();
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.textAlign = 'center';
        ctx.fillText(f, fx + widths[i] / 2, fy + 11);
        fx += widths[i] + 24;
      });
      ctx.restore();
    }
  }
  // B7 (visual audit — THE GIANT OUTLINE MARK READ AS A BROKEN WIREFRAME):
  // the 20%-alpha ingot scaled to fill the card's right half resolved as
  // "a washed trapezoid artifact" at every rig (chaptercard evidence). Per
  // the report's own G2 doctrine — a watermark either declares or
  // disappears — the ghost mark is cut; the card's right half is owned by
  // the room architecture + the walk-in signpost host.
  // v5 (audit P1-5): the host WALKS IN from the left edge with a signpost
  // pointing at the chapter — a guide arriving IN MOTION, not a decal
  // fading up. P3 (Verdict report): the entrance is a real walkIn (1.25s,
  // eased distance, feet planted) at 0.55 rig. The sign board carries the
  // chapter number and an arrow chevron aimed at the title; the pole
  // plants as the walk reaches it.
  {
    const sy = H * 0.78;
    ctx.save();
    ctx.globalAlpha = a;
    // signpost: pole + tilted board — U-AUDIT S-04: the board carried
    // "CH. NN" (the card's FOURTH copy of the chapter number). The board
    // now carries the pointing chevron only; the numeral lives on the
    // ghost numeral and the kicker, nowhere else.
    const wp = clamp01(t / 700);
    const px = 196;
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.9);
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.globalAlpha = a * wp;
    ctx.beginPath();
    ctx.moveTo(px, sy + 6);
    ctx.lineTo(px, sy - 196);
    ctx.stroke();
    ctx.save();
    // F-31 (QC report — THE WALKER OVERLAPS THE SIGN BOARD): at sy-148 the
    // board's bottom edge (704) met the 0.55-rig walker's head apex (~704)
    // on entry frames. The pole extends 48px higher — the board rides at
    // 600-656, fully clear of the walking figure at every frame of the walk.
    ctx.translate(px, sy - 196);
    ctx.rotate(-0.05);
    const label = 'THIS WAY';
    setFont(ctx, 26, 700);
    const bw = ctx.measureText(label).width + 92;
    ctx.fillStyle = PALETTE.goldWash;
    roundRect(ctx, -14, -46, bw, 56, 12);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = PALETTE.gold;
    roundRect(ctx, -14, -46, bw, 56, 12);
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldInk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -17);
    // arrow chevron pointing at the title
    ctx.strokeStyle = PALETTE.goldInk;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(bw - 62, -18);
    ctx.lineTo(bw - 42, -18);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bw - 50, -27);
    ctx.lineTo(bw - 38, -18);
    ctx.lineTo(bw - 50, -9);
    ctx.stroke();
    ctx.restore();
    // the host — walks in, settles into the point at the sign/title
    // P3 (Verdict report): a real walking entrance at 0.55 rig.
    // C9 RE-SPEC (100-Judge Frame Audit): the walk-in started 90 units
    // off-frame, so the entrance's middle frames showed a HALF-CLIPPED
    // figure at the left edge (committed evidence, chaptercard.jpg).
    // The route tightens to -50: the figure is fully framed by ~600ms and
    // the walk still reads as an arrival, never as a crop.
    const arrivePose = Stickman.poseAt(t, { gesture: 'pointR', speaking: false, seed: 3 });
    // S15 FIX (Visual QA report — THE WALK THAT NEVER LANDS): the walk ran
    // 1250ms inside a card that begins fading at 520ms — the guide vanished
    // mid-stride at every chapter break. The arrival now completes at 620ms,
    // inside the card's visible window (an action must land within the shot
    // it belongs to — basic cut discipline).
    // UPGRADE F-36: the guide walks at 0.85 rig (was 0.55 — a 142px mark,
    // not a character) and settles clear of the signpost pole.
    // U-AUDIT S-04 / U2: the card hold doubles (900ms -> 1600ms, timeline
    // CHAPTER_CARD_DUR) so the title is READABLE and the walk LANDS inside
    // the visible window (arrival 900ms < fade-out start 1220ms).
    const w = walkIn(t, -60, 108, 900, arrivePose, 0.85, 3);
    // UPGRADE D-17a (cosmetic set): the card walker drew at 0.85 rig — a
    // 90px silhouette barely present at feed. 1.25 keeps him inside the
    // card's ground band while the cast reads on every chapter card.
    drawStickmanV2(ctx, w.x, sy + 58, 1.25, t, { pose: w.pose, alpha: a, look: 0.9, scarf: true }, 3);
    ctx.restore();
  }
  ctx.restore(); // X2: close the card-content push transform
  ctx.restore();
}

function fitShrink(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  size: number,
  family?: string
): number {
  let s = size;
  // D-4 (100-judge dossier): the family must ride every setFont inside the
  // shrink loop, or the measured-then-drawn face silently differs from the
  // caller's chosen face.
  setFont(ctx, s, 700, family);
  while (ctx.measureText(text).width > maxW && s > 30) {
    s -= 2;
    setFont(ctx, s, 700, family);
  }
  return s;
}

/** Corner watermark: channel mark + episode chip. */
export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  W: number,
  channelName: string,
  alpha = 0.85,
  H = 1080
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  // F2 RE-SPEC (Frame Quality Review §F2 — THE OWNED MARK): the watermark
  // carries the film's INGOT glyph — the brand object the film owns — in
  // the corner where feed viewers' eyes rest, two-tier with the key light
  // on its top face. The previous film's K glyph is retired. The wordmark
  // rides the enforced type floor beside it.
  // PHASE 5 (§3.6 Table 7 — PERSISTENT BRAND MARK): the ingot + wordmark
  // LOCKUP moves to the bottom-right corner (above the source tag's line,
  // clear of the caption pill's 62% band) in EVERY frame; the top-left
  // text watermark retires. Registered as fixed furniture at its new band.
  // S2 FIX (Visual QA report — THE CLIPPED MARK): the lockup drew at
  // translate(W-250) and then painted a ~270px wordmark from x=+30 — the
  // text ran ~50px past the right frame edge on EVERY frame ("THE DATA D").
  // The lockup now MEASURES the wordmark first and right-aligns the whole
  // block with a 44px margin — the mark ends inside the frame by
  // construction, for any channel name.
  setFont(ctx, TYPE_FLOOR, 600);
  const wn2 = channelName.toUpperCase();
  const tw2 = ctx.measureText(wn2).width;
  const blockW = 30 + tw2 + 26; // ingot column + text + right pad
  const x0 = W - 44 - blockW;
  ctx.translate(x0, H - 62);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(-17, -10);
  ctx.lineTo(19, -10);
  ctx.lineTo(13, 10);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = rgba(PALETTE.goldDeep, 0.75);
  ctx.beginPath();
  ctx.moveTo(-17, -10);
  ctx.lineTo(19, -10);
  ctx.lineTo(16, -3);
  ctx.lineTo(-14, -3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.8);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = rgba(PALETTE.inkSoft, 0.9);
  ctx.textAlign = 'left';
  const wn = channelName.toUpperCase();
  ctx.fillText(wn, 30, 8);
  // measure while the watermark face is still active (after restore the
  // font is whatever the caller last set — PANEL-10 caught this)
  const tw = ctx.measureText(wn).width;
  ctx.restore();
  // PANEL-10 (guard v2): the watermark is FIXED furniture — it never rides
  // the camera, so scene content that the camera lifts or pushes into its
  // band (the fundSplit title under the ch6 rise did exactly that) is a
  // plating defect the pill-only guard could not see. Measured band: K mark
  // x 46..75, y 39..65; caps-height text from x≈82 (translate 58+24).
  // PHASE-3: the band's width followed the old 92+tw estimate — 50px of
  // empty rect past the drawn text end (82+tw). The trailing phantom edge
  // plated the 2.65 figure's dome apex on two walk beats (11 sweep
  // violations while the drawn head cleared the glyphs). The band now ends
  // at the drawn ink: 42 + tw.
  registerFixed('watermark', x0 - 20, H - 76, blockW + 26, 60);
  void W;
}

/** Chapter label (top-right, first seconds of each chapter). */
export function drawChapterLabel(
  ctx: CanvasRenderingContext2D,
  W: number,
  label: string,
  t: number,
  showFor = 4200
): void {
  if (t > showFor) return;
  const aIn = clamp01(t / 400);
  const aOut = 1 - clamp01((t - (showFor - 500)) / 500);
  const a = aIn * aOut;
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a * 0.9;
  setFont(ctx, TYPE_FLOOR, 600); // v9 (D-07): TYPE_FLOOR 24→28
  const tw = ctx.measureText(label).width;
  const x = W - 96 - tw - 40;
  // F-15 (audit): the pill sat at y 44 — inside the room rail's band
  // (12-58), plating the rail's live dot for the pill's first 4.2s. It
  // seats just BELOW the rail band now.
  ctx.fillStyle = rgba('#FFFFFF', 0.9);
  roundRect(ctx, x, 62, tw + 44, 44, 22);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgba(PALETTE.grid, 0.55);
  roundRect(ctx, x, 62, tw + 44, 44, 22);
  ctx.stroke();
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 22, 91);
  ctx.restore();
}

/** Thin gold progress bar + chapter ticks (bottom edge). */
export function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  progress: number,
  chapterFracs: number[]
): void {
  // U-AUDIT S-16 (THE CHUNKY SLAB): the 8px gold slab + 6px dots read as a
  // UI glitch parked on the film's bottom edge (killCard evidence). Premium
  // player chrome is a HAIRLINE: 3px track + 3px fill + 2x6px chapter ticks.
  // G-4 (premium review — THE UNDER-SIGNALED RAIL): 3px at 1080p is ~1px at
  // the 320-px feed — the film's one retention-chrome element did no work.
  // The rail doubles to 6px (2px at feed) and the fill's contrast rises
  // (gold 1.0 on a 0.30 ink track ≥ 2.5:1) — a progress marker a viewer can
  // actually see without reading as a slab.
  const y = H - 8;
  ctx.save();
  ctx.fillStyle = rgba(PALETTE.ink, 0.30);
  roundRect(ctx, 0, y, W, 6, 0);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, 0, y, W * clamp01(progress), 6, 0);
  ctx.fill();
  for (const f of chapterFracs) {
    ctx.fillStyle = rgba(PALETTE.ink, 0.55);
    ctx.fillRect(f * W - 1.5, y - 2, 3, 10);
  }
  ctx.restore();
}
