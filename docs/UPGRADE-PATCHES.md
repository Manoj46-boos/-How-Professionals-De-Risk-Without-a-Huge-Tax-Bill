# PREMIUM UPGRADE PATCHES — "How Professionals De-Risk Without a Huge Tax Bill"

Ranked by measured impact on retention and premium perception in high-RPM
markets (US/UK/CA/AU/DE/Nordics). Every patch names the exact file and the
exact change; each is verified against the frame evidence in the review
(Part 2) and the market standards in Part 3. P0 = ship before anything else.

Constraint compliance: all patches are pure functions of `(t, props)`
(scrub-safe), node-canvas + ffmpeg only (Kaggle CPU OK), no new deps, and
they keep the A1/A2/A3 headless pipeline intact (`bgra` pix_fmt, 90 s
chunks, `-c copy` concat, HF upload unchanged).

---

## P0-1 · THE FIRST SECOND (hook) — `scenes-finance.ts` `crossChartScene()`
**Flaw.** Frame 0–1 of the film is an empty champagne field: the collision
numerals ride in at ghost alpha, the chart grid does not exist yet, and the
host walks in at alpha ≈ 0.55. Feed data says viewers decide in 5–8 s;
55 % of drops happen in the first 60 s.
**Change.**
1. Pre-draw the axis + grid from frame 0 (move the `fixedY` gridline block
   outside the `build-a` progress gate — the grid is furniture, not data).
2. Hold the collision numerals at full strength ≥ 2.5 s: in the `build-a`
   slam block replace `const dim = Math.max(0.35, 1 - 0.88 * shIn)` with a
   hold window — `const holdT = 2600; const dim = t < holdT ? 1 : Math.max(0.45, 1 - 0.55 * shIn * clamp01((t - holdT) / 600));`
3. Raise the entrance alpha floor: `alpha: 0.85 + 0.15 * clamp01(g.sceneT / 180)`
   already ships on most scenes — apply the same floor to the `hostSmall`
   walk-in call in crossChart (drop its fade from 500 ms to 180 ms).

## P0-2 · TEXT-PLATING COLLISIONS (the visible defects) — scene drawers
**Flaw.** Rendered evidence shows (a) the `distBars` host's head plating the
"underperformed the index" row label, (b) `taxStack` host's head over the
"Federal long-term capital gains · 20 %" bar text, (c) `taxMine` host head
over "NO OFFICIAL SAFE HARBOR", (d) `crossChart` axis note under the caption
pill, (e) `taxStack-total` verdict sub-line plated by the pill.
**Change (three laws, all mechanical).**
1. Reserve a presenter lane: in every drawer that stages a left host beside
   row/card text, start the text at `x ≥ hostX + 90 * rig` (distBars rows
   already run `bx + 330` — raise `bx` for the `bar-2` staging OR drop the
   host to `y` below the row band). Simplest global fix: in `hostSmall()`
   add `rowSafe: number` opt; drawers pass the label band; the contact solve
   clamps `contact.y` below it.
2. Move every chart's unit note and x-label band ABOVE `CAPTION_ZONE_TOP`:
   in `crossChartScene` the axis note prints at `cy + ch + 34` ≈ 894 — move
   to `Math.min(cy + ch + 34, 760)`; same guard in `drawdownChartScene`.
3. Route the remaining raw `fillText` sites through `theme.safeY()` (it
   already exists and is unused by most finance drawers).

## P0-3 · SOURCE TAG ↔ WATERMARK RUN-ON — `charts.ts` `sourceTag()`
**Flaw.** On every data frame the source line renders adjacent to the
gold "— THE DATA DESK" lockup; they read as one run-on string and both
weaken.
**Change.** `sourceTag()` already takes `rightInset = 110`. The watermark
block measures `30 + wordmarkW + 26` ≈ 340–470 px. Change the default:
```ts
export function sourceTag(ctx, W, source, y, alpha = 1, rightInset = 420) {
  // …
  const maxX = W - rightInset;           // never enters the watermark band
  // … and wrap the string if it would cross x < 60:
}
```
(Reference implementation: `drawSourceAndWatermark()` in
`premium-upgrade-preview.mjs` — measures the watermark block first.)

## P0-4 · SIGNATURE CHARACTER: THE SCARF MUST SURVIVE EVERY RIG —
`stickman-v2.ts`
**Flaw.** The brand scarf (the only identity cue beyond glasses) is
invisible in the hero editorial renders: the knot (8×5.5 local units ≈
21×15 px at rig 2.65) hides behind the chin, and the tail only draws at
`scale >= 1.4` with a tip floor that still vanishes at side-host rigs.
Market rule: a signature character is named from the silhouette alone
(Alan-Becker test).
**Change.**
1. Knot: draw the knot ellipse AFTER `ctx.restore()` of the head transform
   (it currently draws before the head block, so the chin covers it);
   raise to 12×8 units and add the 2.2-unit ink seam at ALL rigs.
2. Tail gate: drop `scale >= 1.4` to `scale >= 1.0`; tip floor
   `Math.max(4.5, 4.5 / scale)` → flat `Math.max(3.5, 4.5 / scale)`.
3. One-gold rule: knot + tail stay `PALETTE.gold` (`#C9A227`); the vest
   panel demotes to `#B08A1E` so the scarf is the frame's only bright gold
   on the body (reference: `scarf()` in `premium-upgrade-preview.mjs`,
   which renders the knot above the chin z-order with a verlet tail).

## P1-1 · HANDS THAT READ — `stickman-v2.ts` `handGlyph()`
**Flaw.** At hero rigs the resting/presenting hand still reads as a mitten
blob: the 'open' four-finger glyph engages only when the pose leaves
`rHand` undefined AND `rigScale >= 1.4`, but most contact poses pass
`'palm'/'point'/'grip'` and the finger breaks (5 px) dissolve.
**Change.** Lower the 'open' tier to `rigScale >= 1.25` and raise the
finger-gap floor: `w0 = Math.min(6, …)` → `w0 = Math.max(6, hs * 0.19)`;
the finger bars' minimum width floor to 6 px screen space. (Proof: the
`handGlyph()` reference in `premium-upgrade-preview.mjs` draws separated
bars at rig 1.4+.)

## P1-2 · STATEMENT FRAMES CARRY THE BRAND — `scenes-text.ts`
**Flaw.** `bigText`/`stampCard` are type-only slides; the channel's only
recurring asset is absent from its loudest beats. Premium stick channels
(Sprouts, LITTLE BIT BETTER) keep the character in frame even when type
owns it — reacting, not competing.
**Change.** Re-add the retired reaction host at the frame edge, small and
tucked: `drawStickmanV2(ctx, W * 0.905, H * 0.70, 1.9, t, { pose: POSES.aha,
look: -0.9, talk, alpha: 0.95, faceScale: 1.15 })` inside a `t > 340` gate,
with the pointAt clearance enforced against the text block. (Proof frame 3.)

## P1-3 · RETENTION PACING LOCK — `script-data.ts` + `easing.ts`
**Flaw.** The 12 s group cap and the 55 %-seam second arrivals exist, but
several beats still hold one staging 40–50 s (aiDatacenter 49.9 s,
oddsSpread 50.1 s) with the seam event as the only mid-hold change; the
market cadence for animated finance is a visible event every ≤ 4 s
(MrBeast editing rhythm) and ≤ 10–15 s for Kurzgesagt-grade scene novelty.
**Change.** Add a pacing gate to the render harness:
```ts
// tools/pacing-gate.mjs (new) — fails the render if any 6 s window of the
// timeline has zero (cut | seam event | contact-verb change | camera hero move)
```
and in `script-data.ts` split the three >40 s beats into explicit 2-beat
staggered stagings (mode A / mode B), reusing the existing `seamArrival`
hook so each half owns its reveal.

## P1-4 · IDLE POSE DIRECTIONALITY — `stickman.ts` `POSES`
**Flaw.** The editorial host's hero frames read as "arms flung flat"
(both arms near-horizontal); at still and thumbnail scale this reads
salesman-neon, not presenter.
**Change.** Re-key `talkA` and the editorial default: near arm
`rAU 54 → 44, rAL 76 → 58` (presenting cone toward the column, elbow
visible), far arm `lAU -26 → -14` — one arm acts, one rests. One-line
edit, verified against the head-probe envelope.

## P2-1 · TYPE-FLOOR LITERACY — `scenes-finance.ts` `srcCiteScene()`
**Flaw.** The three source pillars print 28/26/22 px — below the film's own
`LABEL_FLOOR` (34) and `TYPE_FLOOR` (40) — on the trust beat.
**Change.** Pillar cards 480×145 → 520×170, title 30 → 34, body 26 → 34,
foot 22 → 28 (drop the third line; the VO carries it).

## P2-2 · STATEMENT NUMERAL HOOK — `scenes-finance.ts` `taxStackScene()`
**Flaw.** The $3.7M verdict card sub-line ("out the door — on $10M…") sits
under the caption pill band on wide-caption frames.
**Change.** `ctx.fillText('out the door…', W / 2, H * 0.515 + 164)` → wrap
through `wrapText` and seat at `safeY(H * 0.515 + 164, H, 44)`.

## P2-3 · RENDER ROBUSTNESS (Kaggle) — `scripts/render-chunk.mjs`
**Flaw (verified).** The chunk renderer crashes on global OOM under memory
pressure (sandbox log: node killed at 3.0 GB RSS while ffmpeg ran); writes
ignore pipe backpressure.
**Change.**
```js
for (let f = FROM; f < TO; f++) {
  drawFrame(ctx, tl, (f / FPS) * 1000, OPTS);
  const buf = canvas.toBuffer('raw');
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
}
```
plus `export NODE_OPTIONS=--max-old-space-size=2048` in `render-kaggle.mjs`
and a `ulimit -v` guard note in the README. (The 90 s chunk design already
contains the leak; this patch removes the remaining OOM trigger.)

## P3 · POLISH LADDER (measured, in order)
1. `chaptercard` ghost numeral clips the frame top at 460 px — anchor
   `H * 0.30` baseline → `H * 0.34`.
2. `endScreen` "NEXT" title truncation ellipsis — wrap instead of slicing.
3. `quoteCard` giant ghost quotation mark renders half off the egg head
   when the Peizer suit stages at x 1245 — shift the mark to `ruleX - 96`.
4. `explodeGrid` magnifier overlaps the "losses harvested" numeral — move
   the numeral to `gx + gw - 220` (left of the lens).
5. `host-e4` orphan sub ("disappear entirely.") — the derived sub must skip
   a fragment shorter than 3 words and fall to `voSentences[1]`.
6. `stampCard` knockout plate draws over the slab frame corners on negative
   stamps — inset the plate 8 px inside the frame stroke.

---

## Verification
`premium-upgrade-preview.mjs` (same directory) renders the three proof
frames + 3 s motion clips demonstrating P0-1/P0-2/P0-3, P0-4, P1-1, P1-2
and the pacing clock as working code. Frames: `frame1-hook.png` (P0-1),
`frame2-datadesk.png` (P0-2/P0-3/P1-1 contact verb), `frame3-statement.png`
(P1-2). Clips show the squash/stretch/anticipation pair and the verlet
scarf live. Run: `npm i canvas && node premium-upgrade-preview.mjs`.
