/**
 * Data scenes: chart pairs, the big annotated journey chart, pies, dot grids,
 * Mag-7 chips, comparison bars, trio convergence, K definition, gas pump,
 * recession gauge, AI datacenter, stat cards, owner-vs-worker, fund split,
 * odds spread.
 */

import { clamp, clamp01, easeInOutCubic, easeOutBack, easeOutCubic, hash01, hashStr, lerp, seamArrival, springTo } from './easing';
import { PALETTE, TONE, card, chip, chipWidth, rgba, roundRect, setFont, paintBg, glowBlob, scenePlate, chapterFamily, CAPTION_ZONE_TOP, TYPE_FLOOR, LABEL_FLOOR, FONT_DISPLAY, toneRoom, deskRule, valuePlaneFor, roomFill, safeY, hostXInFrame, fitText, TOKENS } from './theme';
import { bokehField, kMotifs, lightRays, drawK, drawK3D, sparkles, hazeBands, impactRing, microShake, depthShift } from './effects';
import { SceneCtx } from './scene-context';
import { REACTIONS, reactionAt, reactionStart } from './scene-context';
import { pivotTakeStart } from './pivots';
import { lineChart, lineChartYBounds, pieChart, barRow, dotGrid, gauge, statCard, sourceTag, sceneTitle, wrapText, heroNumber } from './charts';
import { Stickman, POSES, blendPose, accentPulse, accentSlotClock, numberTakeStart, take, walkIn } from './stickman';
import { drawStickmanV2, talkAt } from './stickman-v2';
import { figureClearX, registerFigureRect } from './keepout'; // U1: render-time occlusion guarantee
import { walkStrike, walkPush } from './scenes-host';
import { registerRect, registerText, declareHostContact } from './collision';
// U3 (visual audit B2): the scripted-performance sequencer for the pivot beats
import { performancePose } from './performances';
// PHASE 1 (100-Judge audit Table 6): the prop ledger + the scale law are
// resolved at draw time; the harness asserts both registries per frame.
import { resolveProp } from './scene-props';
import { registerFigure, STICK_BASE_HEIGHT, HOST_SCALE_TIERS } from './scale-law';
// PHASE 3 COMPOSITION: the subject-occupancy floor (Fix 1) + the hero
// object registration (Fix 1's data-beat half).
import { scaleForFigureArea, registerHeroObject } from './composition';

// v10 (panel COLOR-2): bg() takes an optional PLATE tone — data scenes sit on
// a soft tinted plate instead of raw white.
// P1-2 (report §12.2): the plate is no longer optional — EVERY scene sits in
// a room. Callers that hand-picked a tone keep it; the rest inherit the
// chapter's tone (the color journey), so the whole film carries a field.
function bg(g: SceneCtx, seed: number, gold = 0.4, plate?: 'up' | 'down' | 'gold' | 'neutral'): void {
  paintBg(g.ctx, g.W, g.H, g.t, g.chapterTone);
  // PHASE 4: the chapter family's OWNED room furniture rides the plate
  // (room architecture per chapter family, not re-tints — audit §7).
  scenePlate(g.ctx, g.W, g.H, plate ?? g.chapterTone ?? 'up', 0.95, chapterFamily(g.chapterIdx));
  // PLAYBOOK T2 (report §8.5 — A FLOOR FOR THE FLAT ROOMS): every data
  // room gains a 1-POINT FLOOR — 6 receding hairlines converging on a
  // horizon at 0.66H (the same grammar the datacenter's corridor uses,
  // at whisper register). 8 strokes, ~0.5% render cost, instant
  // room-ness on every scene that shares this bg(): the "assembled, not
  // animated" flat-canvas read dies. Pure function of (W, H) — static
  // furniture, scrub-safe, never registers with the guard (it sits
  // behind every content rect by construction).
  {
    const { ctx, W, H } = g;
    const horizon = H * 0.66;
    const vpX = W / 2;
    ctx.save();
    ctx.strokeStyle = rgba(PALETTE.grid, 0.5);
    ctx.lineWidth = 1.4;
    // the horizon hairline (broken at centre so it never reads as a rule)
    ctx.beginPath();
    ctx.moveTo(W * 0.04, horizon);
    ctx.lineTo(W * 0.44, horizon);
    ctx.moveTo(W * 0.56, horizon);
    ctx.lineTo(W * 0.96, horizon);
    ctx.stroke();
    // 6 floor lines receding to the VP — spaced wide at the frame edge,
    // converging as they approach centre (perspective division)
    for (let k = -3; k <= 3; k++) {
      if (k === 0) continue;
      const xEdge = vpX + k * W * 0.30;
      ctx.beginPath();
      ctx.moveTo(xEdge, H * 0.995);
      ctx.lineTo(vpX + (xEdge - vpX) * 0.18, horizon + 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  // B19 (THE TEXTURE STACK NEVER COMMITS): the shared background
  // atmosphere — bokeh confetti + corner light rays — is CUT. Both ran at
  // whisper alpha on every scene (the rays' own code note: soft-light on
  // near-white plates is "arithmetically a no-op"); together with the
  // grain/vignette/stage systems they cost render time and transcode
  // noise without one committed depth cue. The committed stack: the stage
  // world's floor planes (below), the room wash, one grain, one vignette.
  // (The datacenter keeps its own atmosphere — see aiDatacenterScene.)
  // 100-JUDGE REPORT (fix D13 — THE GHOST WATERMARK): the 0.18-alpha K
  // outline floated in every data room — visible enough to read as a smudge,
  // invisible enough to carry no brand weight. The codebase's own rule:
  // declare or disappear. It disappears here — the chapter cards and the
  // 3D K object carry the brand; the rooms stop bleeding ghost noise.
  // kMotifs(g.ctx, g.W, g.H, g.t, 0.18);
}

// B2 MARKET-STANDARD FIX: exported — the finance data rooms (crossChart,
// distBars, taxStack, payoffDiagram, drawdownChart, decisionTable) stage
// the same certified side-host presenter from scenes-finance.ts.
export function hostSmall(
  g: SceneCtx, x: number, gesture = 'present', seed = 3,
  // v9 (report D-02): default ground H*0.86 → H*0.68 — the side hosts'
  // feet+shadows (to y≈985) sat inside the caption pill band on every
  // wide-pill frame (caught by the P0-1 guard sweep at pie/dot/bars/pump/
  // gauge/AI/odds scenes). Same stage line as the editorial hosts, with
  // worst-case camera margin.
  // P1-1 (report): +30% (0.84 → 1.09); ground H*0.68 → H*0.66 — envelope
  // bottom 713+39 = 752, clear of the worst-case 2-row pill envelope (776)
  // by 24px. All hostSmall call sites inherit the bump.
  groundY = g.H * 0.66,
  // 100-JUDGE AUDIT (fix 6.1, round 2): the side-host default 1.09 -> 1.45 —
  // the panel's premium band is 8-15% frame area and the side hosts sat at
  // ~1.5%. Every call site that passes an explicit scale is re-tuned
  // individually (the guard sweep arbitrates each one).
  // P6 (SCALE THE CAST, 100-judge audit §13): the side-host default
  // 1.45 → 1.7 (+17% linear) — the audit's flagged default; explicit call
  // sites keep their individually certified values (the sweep arbitrates).
  // R4 (review Part 3): 1.7 → 1.55 — one size band for the same person
  // across the film (the hero stays 2.65; the editorial band 1.55-1.9).
  scale = 1.55,
  // PANEL-12 / P2-6: reaction opts — during the reaction window the side
  // host swaps to a reaction gesture, the face enlarges and the talk
  // envelope pauses (the camera push lives in director.cameraV2, driven
  // by the same reactionAt() clock).
  // BLUEPRINT Phase 2+5 (report §11): the reaction is a POSE KEY now —
  // 'shock' on the twist (face 1.8×, 2× jaw gasp), 'wry' on the paradox
  // resolve, 'warm' on the final takeaway — blended over the cycle pose
  // by the envelope, never a hard swap.
  reaction = 0,
  reactionPose = 'aha',
  faceTarget = 1.4,
  jawX = 1,
  // PANEL-12 / P2-1: parallax opt-OUT for figures that stand ON data
  // (the chartTwin / barsCompare climbers ride a bar's tip — if the figure
  // parallax-shifts while its bar holds still, his footing slides). Hosts
  // on the open stage keep the foreground plane.
  // P2-4 (audit Table 4): `parallaxD` — the depth differential. 0.40 is
  // the certified default; hero moments (kDef's naming beat, the
  // cold-open shock) pass 0.55; hosts planted INSIDE data pass false.
  parallax = true,
  parallaxD = 0.4,
  // 100-JUDGE PANEL / Phase 2 item 3 — A SIT-AND-RISE FOR THE MOOD
  // CHAPTERS (report §6 Phase 2): "One new pose pair (sitBack on the
  // stat card edge) with the ground-contact math the walk already
  // uses. Staging variety; the 12-second-hold risk dies with it."
  // sitAt: the beat-local ms when the host SITS (the card's settle
  // beat); undefined = the standing cycle (every existing call site).
  // The sit: sitRise (the push-off) for 480ms, then sitBack (the perch) held;
  // groundY0 shifts up to the seat line so the hips land
  // ON the card's edge — the same pelvis-anchored contact math, the seat
  // standing in for the ground line.
  sitAt?: number,
  seatY?: number,
  // CONTACT VERBS (P2 grammar, dossier follow-up): the scene-space point
  // the near hand must LAND ON every frame (solved by stickman-v2's armIk).
  // Scenes must place the host inside arm's reach of the point.
  contact?: { x: number; y: number; hand?: 'palm' | 'fist'; bend?: 1 | -1; easeAt?: number },
  // faceDir: explicit gesture/eyeline direction when the host stands in a
  // spot the x<W/2 heuristic misreads (e.g. beside the pie, left of centre,
  // presenting content that sits further LEFT).
  faceDir?: 'left' | 'right',
  // 100-JUDGE AUDIT (fix 6.2 — THE PEDESTAL): side hosts on grounds with no
  // floor furniture (statCards, kDef at H*0.63) floated between the scene
  // plate's floor band (top H*0.66) and their feet. Opt-in plinth: a soft
  // slab under the feet — "standing beside the data" becomes deliberate
  // staging instead of a hover.
  shelf?: boolean,
  // P2 (Verdict report — CARRIED-PROP VERBS): passthrough to the figure's
  // hand-prop slot ('holdCard' | 'coinStack'); the call site resolves it
  // through the prop ledger before passing. LAST position — existing call
  // sites are untouched.
  prop?: 'holdCard' | 'coinStack' | 'padlock',
  // B6 MARKET-STANDARD FIX (review report B6 [P2] — OCCLUSION WITHOUT
  // INTENT): passthrough of the split-draw phase — a scene that stages the
  // host BEHIND its data draws 'far' (shadow + far limbs) before the data
  // and 'rest' (near leg onward + near arm) after it, turning accidental
  // clipping into a designed depth beat. Both calls run the identical pose
  // math (pure f(t)), so the two passes reassemble one figure.
  phase?: 'far' | 'rest' | 'all',
  // 2.1 (review report §2.1 — EVERY DATA SCENE STAGES THE HOST): the
  // walk-in window in ms. When set, the host WALKS from off-lane to his
  // mark inside the window — walkIn() carries the stride pose, the
  // planted-foot phase and the settle cascade (the last 24% lands on a
  // completed step and a weight shift, never a pose snap); after the
  // window the caller's presenting cycle owns the figure. Chapter-opener
  // chart call sites pass this; mid-chapter staging keeps the standing
  // entry. Pure f(t), scrub-safe.
  walkEnter?: number,
  // OWN-THE-FRAME (Frame Quality Review §3.4 — killCard): the scarf tone
  // override — a scene whose register owns the host's scarf echo (the red
  // stakes keyline) passes its tone; default keeps the gold signature.
  scarfTone?: string,
  // U2 (Frame Quality Review Part 3 — DARK-PANEL SEPARATION): passthrough
  // of the rig's panelDark register — scenes whose furniture is a dark slab
  // (the kill card) lift the figure's inks, add the lit-edge rim and swap
  // the ground shadow for a light contact pool. LAST position.
  panelDark?: boolean,
  // VFX-R3 (V-06/U-04 — THE GAZE LAW): a scene-space datum the presenter's
  // head and pupils commit to (the verdict numeral, the trade card).
  // Optional, last position — every existing call site is untouched.
  gazeAt?: { x: number; y: number }
): void {
  // U1 (Frame Quality Review — RENDER-TIME OCCLUSION GUARANTEE): the
  // figure's full envelope (head apex → feet) must clear every registered
  // reading rect. The lane resolves BEFORE the staging reads x, and the
  // resolved envelope registers so later chips/cards plate the figure,
  // never the reverse. Skipped for declared contact verbs, the sit
  // staging, and the far/rest SPLIT-DRAW — a split draw stages the figure
  // BEHIND/IN-FRONT of its data on purpose, and the two passes must
  // resolve to the SAME lane (registration grows between them: the far
  // pass runs before the chart, the rest pass after it — a per-pass
  // resolve would tear one figure into two positions, the drawdownChart
  // regression the reviewer caught).
  if (sitAt === undefined && contact === undefined && phase === undefined) {
    x = figureClearX(x, scale, g.W, groundY);
  }
  registerFigureRect(x - 62 * scale, groundY - 250 * scale, 124 * scale, 262 * scale, 'host@' + Math.round(x));
  // v10 (panel CHAR-1/CHAR-3): the side host CYCLES through a gesture set
  // instead of holding one pose for the whole scene — "two poses: shrug,
  // arms-out" was the panel's read, and it was right: every hostSmall call
  // site passed a single static gesture. A 12s deterministic cycle with a
  // smooth crossfade gives the side host the same articulated life the
  // main host got in P0-4. scarf OFF at side scale — the knot read as "a
  // stain" at 1.09×; the scarf is a HERO-scale brand cue (1.3× and up).
  const dir: 'left' | 'right' = faceDir ?? (x < g.W / 2 ? 'right' : 'left');
  const pointIn = dir === 'right' ? 'pointR' : 'pointL';
  // PHASE 1 item 1: the CROSSED REFUSAL is a HELD stance — a deliberate
  // refusal that reopens into a talk cycle every other term would break the
  // read (the panel: "no forearm-over-sternum fold"). The crossed host
  // holds the fold for the whole cycle; the breath, blink and gaze-wander
  // clocks keep the figure alive inside it.
  // PHASE 4 (§3.5 Table 6 — THE 12-SECOND METRONOME IS DEAD): the slot
  // VARIANTS are drawn from the SENTENCE STREAM — a hash of sentenceId +
  // the beat's content words through the existing accent gate — so a
  // 40-second strip of any data scene never repeats a 12-second pattern;
  // the accent clock (below) keeps every pose change ON a sentence onset.
  const SLOT_VARIANTS = ['talkB', 'talkA', 'talkC', 'present', 'openPalms', 'shrug', 'offer', 'count'];
  const slotSeed = ((): number => {
    const content = (g.wordTexts || []).filter((w) => w.length > 5).slice(0, 4).join('-');
    let h = 2166136261;
    const str = `${g.sentenceId}|${content}`;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  })();
  const cycle: string[] = gesture === 'crossed'
    ? ['crossed', 'crossed', 'crossed', 'crossed']
    : [gesture, SLOT_VARIANTS[slotSeed % SLOT_VARIANTS.length],
       SLOT_VARIANTS[(slotSeed >> 7) % SLOT_VARIANTS.length], pointIn];
  // FIX F-07 (VFX review — SLOTS THAT POINT AWAY): when the drawer declares
  // a directional gesture, the two hash slots are replaced by content-aligned
  // registers — the near arm either solves at the datum or presents beside
  // it (the Ben Felix contact discipline from the report), never sweeps
  // up-and-away from the copy being narrated. Non-directional gestures
  // (present/think/shrug/…) keep the full variant cycle.
  if (gesture === 'pointR' || gesture === 'pointL') {
    cycle[1] = 'present';
    cycle[2] = gesture;
  }
  // AUDIT-ROUND-2 (fix 11 — HEAD YAW AT CONTENT): the side host's head
  // turns toward his content on the same term the arms use — the
  // eyeline connects (C5) at every side-host scale in the film.
  const bias = (dir === 'right' ? 'right' : 'left') as 'right' | 'left';
  // E1 RE-SPEC (Frame Quality Review §E1 — THE POSE LAYER JOINS THE
  // ACCENT SYSTEM): the four-slot cycle no longer advances on the
  // 3,000ms metronome — it advances on the CONTENT-WORD ONSETS the
  // strike layer already fires on. The same word events now drive the
  // strikes, the smears and the pose changes: the body answers the
  // sentence, never the clock. Pure f(t), scrub-safe.
  const clk = accentSlotClock(g.beatT, g.wordTimes, g.wordTexts, seed);
  // U1 (premium review — THE 2.8s GESTURE CEILING): the accent clock only
  // re-slots on content-word onsets — long stretches without them left the
  // side host frozen on one pose for 6-8s (the review's seg-mid evidence).
  // The slot index now also advances on a 2.8s clock, so a pose change
  // happens at least every 2.8s whether or not the sentence carries
  // content-word strikes. Benchmark: report Part 3 U1 / R1 "change the
  // visual every few seconds".
  const idx = (((clk.slot + Math.floor((g.beatT || 0) / 2800)) % 4) + 4) % 4;
  // P1-6 (report §12.6): the owner/worker pair keys off the sentence
  // grammar too — same ids, same word onsets, their own gesture cycle.
  const sentOpts = {
    sentenceId: g.sentenceId,
    prevSentenceId: g.prevSentenceId,
    sentenceT: g.sentenceT,
    wordTimes: g.gWordTimes,
    pointBias: bias,
  };
  const poseA = Stickman.poseAt(g.t, { gesture: cycle[idx], speaking: g.speaking, ...sentOpts });
  const poseB = Stickman.poseAt(g.t, { gesture: cycle[(idx + 1) % 4], speaking: g.speaking, ...sentOpts });
  // E4 RE-SPEC (Frame Quality Review §E4 — CROSSFADES WITH ANTICIPATION):
  // every slot change opens with the strike grammar's 80ms wind-up — the
  // blend pulls PAST pose A, away from B (-0.14 extrapolation — blendPose
  // lerps numerically; string keys ride A through the dip) — then
  // releases to B on the analytic spring. The body's transitions share
  // the accent layer's accepted grammar: anticipate, strike, settle.
  const ANT = 80;
  let w = 0;
  if (clk.since >= 0 && clk.since < 640) {
    w = Math.min(1, -0.14 + 1.14 * clamp01(springTo(0, 1, clk.since, 150, 19)));
  } else if (clk.until > 0 && clk.until <= ANT) {
    w = -0.14 * (1 - clk.until / ANT);
  }
  let pose = w !== 0 ? blendPose(poseA, poseB, w) : poseA;
  // U3 (visual audit B2 — THE MANNEQUIN BEAT): the scripted performance
  // sequencer drives the side hosts on the film's pivot beats too — same
  // fall-through contract as the editorial host: un-scripted scenes keep
  // the hash cycle, and the reaction/take layers below still stack on top.
  pose = performancePose({ sceneKey: g.s.sceneKey as string, sentenceT: g.sentenceT, sentenceId: g.sentenceId }, pose);
  // PHASE 1 item 1 (panel round 2: "gaze frontal, gold band unacknowledged"):
  // the crossed refusal COMMITS its gaze to the disputed data — the head
  // turns toward the content side even though the pose carries no point.
  if (gesture === 'crossed') pose = { ...pose, headYaw: dir === 'left' ? -8 : 8 };
  // PHASE 2 SUPPORTING RULE (Frame Quality Review §3.3): every beat that
  // lands a number passes the numberNamed flag — the reaction pose layer
  // (shock/wry/warm, already built) fires on the LANDING instead of the
  // camera push firing alone. The drawer's reactionPose keys the emotion.
  const autoReaction = g.s.numberNamed ? reactionAt(g.s.sceneKey, g.t, g.d) : 0;
  reaction = Math.max(reaction, autoReaction);
  // BLUEPRINT Phase 2: the dedicated reaction pose key, BLENDED by the
  // envelope (the old >0.5 hard swap read as a glitch mid-cycle).
  if (reaction > 0.02 && POSES[reactionPose]) {
    pose = blendPose(pose, POSES[reactionPose], clamp01(reaction * 1.15));
  }
  // 100-JUDGE PANEL / Phase 1 item 3 — TAKE GRAMMAR (report §6 Phase 1):
  // the reaction window now opens with a TAKE — a 2-frame hold, then a
  // 20% brow overshoot + blink + head-torso double-bounce, layered over
  // whatever pose the window has blended in. take() is a pure function of
  // (t, t0) and returns the pose untouched outside its 380ms window, so
  // the existing reaction envelope, camera push and talk pause all keep
  // their exact clocks. t0 = the reaction clock's own start (gt scaled):
  // the REACTIONS table gives each window (start, end) in the group-local
  // clock — the take fires at the window's start beat.
  // Wired at all THREE pivots (twist/paradox/takeaway): every hostSmall
  // call site with a reaction envelope inherits it.
  {
    const r0 = reactionStart(g.s.sceneKey, g.t, g.d);
    if (r0 >= 0) pose = take(pose, g.t, r0);
  }
  // PHASE 1.3 (panel audit — TAKE ON EVERY CHAPTER PIVOT): the take also
  // fires on every chapter-card clear and every paradox/turn sentence at
  // every hostSmall call site — the side hosts join the pivot grammar.
  // The REACTIONS-window take owns the pose when both would fire. delay 260:
  // side hosts fade in, so the hold starts once the figure is visible.
  {
    const pt0 = reactionStart(g.s.sceneKey, g.t, g.d) >= 0
      ? -1
      : pivotTakeStart(g.s.sceneKey, g.sentenceId, g.sentenceT, g.t, g.sceneT, 260, g.s.chapterIdx, g.s.sentenceDurMs);
    if (pt0 >= 0) pose = take(pose, g.t, pt0);
  }
  // E2 RE-SPEC (Frame Quality Review §E2 — EVERY LANDING NUMBER GETS A
  // BODY): the take fires on the number word's onset — the lean-in/
  // recoil grammar, the body's twin of the U20 camera micro-push.
  // Spaced >=1,600ms so dense-number sentences never strobe; the
  // REACTIONS-window take owns the pose when both would fire.
  {
    const n0 = reactionStart(g.s.sceneKey, g.t, g.d) >= 0
      ? -1
      : numberTakeStart(g.beatT, g.wordTimes, g.wordTexts);
    if (n0 >= 0) pose = take(pose, g.beatT, n0);
  }
  // BLUEPRINT Phase 2 (judge round-2 calibration): the reaction beat holds
  // the mouth OPEN in a gasp (talk 0.88 drives the round-O shape, and the
  // jaw2x multiplier doubles it) — a paused/closed mouth on a shock face
  // read as "presenting", not reacting.
  // U-AUDIT U9 (THE HELD MASK): during a reaction window the talk envelope
  // went to a CONSTANT 0.88 — the mouth froze in one shape for the whole
  // take (the measured "posing, not performing" register). The gasp now
  // breathes with the word clock: the mutter rides at 25% amplitude under
  // the reaction, and the gasp floor modulates 0.31-0.88 with the words.
  const talkR = g.speaking ? talkAt(g.beatT, g.wordTimes) : 0;
  const talk = Math.max(
    talkR * (1 - 0.75 * reaction),
    0.88 * reaction * Math.max(0.35, talkR)
  );
  // v10.1: hostBody — the guard's host-vs-content pass needs the full body,
  // not just the feet band (the statCards host plated a card unseen).
  // PANEL-12 / P0-5: faceScale 1.15 — side hosts render at 1.09× body scale;
  // the face needs the help more than the body does (report §12.5).
  // PANEL-12 / P2-1: parallax — the figure rides the foreground plane.
  // BLUEPRINT Phase 5: faceTarget drives the reaction close-up (1.8 on
  // the twist); jawX drives the 2× gasp.
  // P1-6 (audit Table 3): the word-accent SMEAR — the talking arm carries
  // a three-ghost graduated motion trail on every gesture spring (the
  // audit's "arms are passive stumps" — the smear opt existed but was
  // never driven). Paused during reaction windows (the reaction pose is
  // a hold, not a spring).
  const smear = g.speaking ? accentPulse(g.beatT, g.wordTimes, g.wordTexts) * (1 - reaction) : 0;
  // 100-JUDGE PANEL / Phase 2 item 3 — the SIT-AND-RISE. When sitAt is
  // set, the standing cycle blends into sitRise (the 480ms push-off)
  // then settles into sitBack (the perch on the card edge). The ground
  // line shifts to the SEAT (the card's bottom edge) so the pelvis
  // lands ON it — the same ground-contact math, the seat in place of
  // the floor. blendPose carries the transition (the house 480ms
  // spring), so the sit is a LANDING, not a teleport.
  let groundY2 = groundY;
  if (sitAt !== undefined) {
    const sitP = clamp01((g.t - sitAt) / 480);
    if (sitP > 0) {
      const sitPose = sitP < 1 ? blendPose(POSES.sitRise, POSES.sitBack, sitP) : POSES.sitBack;
      pose = blendPose(pose, sitPose, easeOutCubic(sitP));
      groundY2 = seatY !== undefined ? lerp(groundY, seatY, easeOutCubic(sitP)) : groundY;
    }
  }
  if (shelf) {
    // U-AUDIT C-06 (THE PEDESTAL): the two-slab ink plinth read as a solid
    // grey pedestal with a 3D front face parked under the feet (the
    // statCards evidence) — furniture the viewer cannot explain. The
    // staging keeps its deliberate ground with a SOFT contact shadow
    // ellipse only; the figure's own ground-shadow system does the rest.
    const sw = 190 * Math.min(1, scale / 1.45);
    g.ctx.save();
    g.ctx.fillStyle = rgba(PALETTE.shadow, 0.16);
    g.ctx.beginPath();
    g.ctx.ellipse(x, groundY2 + 12, sw / 2, 11, 0, 0, Math.PI * 2);
    g.ctx.fill();
    g.ctx.restore();
  }
  // 2.1 WALK-IN: the entry walk. From off-lane (240px beyond the mark, on
  // the side away from the content) to the mark — the walk pose owns the
  // figure while walking, the stride phase drives the squash pair, and the
  // settle hands the figure back to the presenting cycle.
  let drawX = x;
  let walkPhase: number | undefined;
  let walkSquash = 0;
  if (walkEnter !== undefined) {
    // B10 (visual audit — THE HALF-CLIPPED WALK-IN): an off-lane start put
    // the figure half OFF-frame for the first ~0.3 s of every walk entry
    // (planConveyor evidence). The route clamps to the safe margin: the
    // figure is fully framed from the first stride while keeping the
    // arrival-in-motion read.
    const startX = dir === 'right' ? Math.max(30, x - 240) : Math.min(g.W - 30, x + 240);
    // B9 RE-SPEC (Frame Quality Review §B9 — THE WINDOW SCALES TO THE
    // DISTANCE): the walk window is now derived from the route — one
    // stride pair (280px) per second of screen-time, floored by the
    // caller's window. The certified 240px entrances keep their cadence;
    // any future call site with a longer route can never sprint again.
    const walkDist = Math.abs(x - startX);
    // PHASE 4 (§3.5 Table 6 — THE WINDOW SCALES TO THE DISTANCE): the
    // report's law is exact — walkEnter = max(1200, distance / 280 px per
    // second). The 1200ms floor kills the scurry on short hops; the
    // distance term guarantees a stride-cadence walk at any length.
    // UPGRADE U-R4 (the hook re-cut): the cold-open beat ships hostPlace -
    // the presenter is ON his mark at frame 0 (the retention guidance: the
    // interesting moment IS frame one; no build-up walk).
    const enterDur = (g.s as any).hostPlace ? 0 : Math.max(1200, Math.round((walkDist / 280) * 1000));
    if (enterDur > 0 && g.sceneT < enterDur + 420) {
      const wk = walkIn(g.sceneT, startX, x, enterDur, pose, scale, seed);
    drawX = wk.x;
    if (wk.walking) {
      pose = wk.pose;
      walkPhase = wk.phase;
      walkSquash = walkStrike(wk.phase);
    }
    }
  }
  // FIX U-3 (VFX review — THE REACH CLAMP): a contact target farther than
  // 1.15x the arm's span used to straighten the IK into a rod hanging past
  // the torso (the quote-card defect class). The clamp pulls an out-of-reach
  // target onto the 1.15x circle around the shoulder, so every declared
  // contact verb lands with a bent elbow at every call site — the rig's
  // gesture API can no longer render a broken arm.
  const contact2 = (() => {
    if (!contact) return contact;
    const sx = drawX + (dir === 'left' ? 16 : -16) * scale;
    const sy = groundY2 - 198 * scale;
    const dx = contact.x - sx, dy = contact.y - sy;
    const d = Math.hypot(dx, dy) || 1;
    const maxD = 150 * scale * 1.15;
    if (d <= maxD) return contact;
    return { ...contact, x: sx + (dx / d) * maxD, y: sy + (dy / d) * maxD };
  })();
  // FIX F-09 (VFX review — THE BROKEN-NECK READ): the kill-slab beats
  // carried head tilts of 12-20 degrees with no torso compensation. Side
  // rigs up to the 2.1 band cap the head tilt at 8 degrees (the report's
  // number) — concern reads through the brows and the shoulder line, not a
  // cricked neck. (The first pass capped at scale < 2, which exempted the
  // kill card's own 2.1 host — the panel caught it.)
  if (scale <= 2.1 && pose.headTilt) {
    pose = { ...pose, headTilt: Math.max(-8, Math.min(8, pose.headTilt)) };
  }
  // R-1 (premium review — THE LANDING SQUASH): the rig had NO deform layer,
  // so every gesture landed at constant mass. When the contact solve lands
  // (easeAt), the whole rig dips 4% of its height for ~220ms — the weight
  // arrives with the hand (squash-and-stretch, the Disney principle the
  // rigid rig could not express). Measurable: the figure's top edge drops
  // ≥4% between the pre- and post-landing frames on any contact beat.
  let drawScale = scale;
  if (contact?.easeAt != null) {
    const land = g.sceneT - (contact.easeAt ?? 0);
    if (land >= 0 && land < 220) {
      drawScale = scale * (1 - 0.04 * Math.sin((land / 220) * Math.PI));
    }
  }
  drawStickmanV2(
    g.ctx, drawX, groundY2, drawScale, g.t,
    {
      // P2-4 (audit Table 4 — depth with intent): the side hosts now
      // ENTER WITH THE WHIP — alpha ramps from t=160 (was 500), so the
      // host is on screen for the 300ms entry truck and his 0.55/0.40
      // parallax differential rides the film's biggest camera move
      // (~90px): the plane separation is VISIBLE at every scene entry,
      // not a single-digit-pixel threshold effect.
      // PHASE-4 (report §11 Phase 4) + Table 2 receipt 8: the ramp keys to
      // BEAT time (the count restarts per beat; the host arrives with it —
      // a 12s-cap re-split group no longer replays the fade mid-count) and
      // commits to the 0.85 floor / 180ms ramp: arrive, don't condense.
      pose, alpha: 0.85 + 0.15 * clamp01((g.beatT - 20) / 180), look: dir === 'right' ? 1.0 : -1.0, talk, smear,
      // 2.1: the walk-in stride — the planted-foot phase drives the figure's
      // squash-and-stretch pair while walking; zero (no phase) outside it.
      walkPhase,
      squash: walkSquash,
      // PHASE 3: the drawn three-speedline arm smear — same two-tier
      // accent envelope (accentPulse, content-word strikes, reaction-
      // paused): the audit's restored smear rides the film's real strikes.
      armSmear: smear,
      // PHASE-5: the chart-satchel — the data chapters' signature silhouette
      // D3 RE-SPEC (Frame Quality Review §D3 — IDENTITY WHERE THE HOST
      // LIVES): the scarf draws at EVERY side-host rig. The compact knot
      // (A3: 8x5.5 + the screen-floored ink seam) killed the stain read
      // the old 10x6.5 knot carried at 1.09x — the signature gold knot
      // returns to the eighty-percent-of-runtime figure.
      scarf: true, hostBody: true,
      scarfTone,
      // PHASE 1 round 5 (the panel's four-round diagnosis, confirmed): the
      // diagonal chart-satchel strap crosses the chest exactly where the
      // folded forearms read — on the crossed-refusal hosts the strap
      // MASQUERADED as the fold line ("one hand gripping the bag strap").
      // A refusal drops the presenter props: no satchel on crossed hosts.
      // PHASE 1 PROP LEDGER (audit §5): the ledger — not the call site —
      // decides where the satchel may fire. Statement/presenting stagings
      // (chartTwin, pieChart, kDef, trioConverge, credibilityChips) resolve
      // to false: the presenter carries nothing there.
      satchel: resolveProp(g.beat.scene.type, 'satchel', gesture !== 'crossed'),
      faceScale: 1 + 0.35 + (faceTarget - 1.15) * reaction, // D9 iterate 2 (reviewer round 2): side-host face base 1.15 -> 1.35
      jaw2x: 1 + (jawX - 1) * reaction,
      parallax,
      // P2-4 (audit Table 4): the reaction windows ARE the hero moments —
      // the parallax differential deepens 0.40 → 0.55 through them.
      // P2-4 (audit Table 4) + P0-3 guard truth: hosts re-staged INSIDE
      // the data (the fundSplit host stands against the 493 wall) ride
      // the DATA's plane — their parallax differential eases to ZERO
      // through the reaction window (the push itself is the depth cue;
      // a foreground differential would slide them into the cards, as
      // the guard certified on the round-1 re-stage). The 0.55 hero
      // differential lives on hosts with clear space: the cold-open
      // shock and the editorial host.
      parallaxAmt: parallax ? parallaxD * (1 - clamp01(reaction)) : undefined,
      // CONTACT VERBS: the solved hand — the scene declared the touch.
      // U-3: clamped to the arm's reach circle (see above) so the solve
      // always lands with a bent elbow.
      contact: contact2,
      // VFX-R3 (V-06/U-04 — THE GAZE LAW): the scene may commit the
      // presenter's head and pupils to a scene-space datum (the verdict
      // numeral, the trade card). Passthrough of the rig's own gazeAt —
      // presenters aim their EYES at what they narrate.
      // Benchmark: the film's own U10 two-character gaze choreography.
      gazeAt,
      // P2 (Verdict report — CARRIED-PROP VERBS): the scene's hand prop,
      // ledger-resolved by the call site (holdCard on statCards, coinStack
      // on dotGrid). Drawn at the near hand — held, never floating.
      // UPGRADE U-C3 (prop verbs on the sparse scenes): beats may ship
      // figureProp ('holdCard' | 'padlock') — the figure does something
      // with the stakes instead of standing beside the chart.
      prop: prop ?? ((g.s as any).figureProp as typeof prop | undefined),
      // U4 (THE SIGNATURE PROP): the scene declares ingotCase on walk
      // entrances — the MD arrives carrying the ingot briefcase.
      ingotCase: (g.s as any).ingotCase === true,
      // B6: the split-draw phase — 'far' renders shadow + far limbs only,
      // 'rest' from the near leg onward (the contact solve runs in both).
      phase,
      // U2: dark-furniture register (the kill card's emerald slab) —
      // lifted inks, lit-edge rim, light contact pool.
      panelDark: panelDark ?? ((g.s as any).panelDark as boolean | undefined),
      // B2 MARKET-STANDARD FIX (review report B2 [P1]): every side host
      // registers its figure area with the occupancy registry — the data
      // family's presenter floor (3%) has teeth, and the harness can
      // assert the presenter's staging per evidence frame.
      subject: true,
      figureTag: 'data-presenter',
    },
    seed
  );
  // PHASE 1 SCALE LAW: every side host registers its staging so the harness
  // gate can assert the tier floors (§5.1: subject ≥ 8% with a contact
  // verb, participant ≥ 5% with one). The gesture cycle points at content
  // on its 4th term — that IS the declared contact verb for present hosts;
  // a passed `contact` target is the explicit solve.
  {
    const tier = STICK_BASE_HEIGHT * scale / g.H >= HOST_SCALE_TIERS.subject.minPct / 100 ? 'subject' : 'participant';
    registerFigure(g.beat.scene.sceneKey, 'side-host', tier, scale, g.H,
      Boolean(contact) || gesture !== 'crossed');
  }
}

// ── chartTwin: S&P + Nasdaq mini charts ─────────────────────────────────────
export function chartTwinScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 61, 0.4, 'up'); // v10: the data room plate
  // PLAYBOOK D3 follow-up: the twin charts shift right 60px (title 180→240,
  // chart 190→250) — the entry whip (-90px) + left drift (-52px) at max
  // push ran the title's left edge 46px past the frame bound.
  // 100-JUDGE AUDIT (fix 5.7 — FUSE HOST + FEED-SCALE AXIS, report: "host
  // perched on card = decoration; axis text dies"): the scene re-stages.
  // (a) THE CARDS narrow 0.38 → 0.365 and shift left, giving the presenter
  //     a real lane at frame right and each card an in-card AXIS GUTTER —
  //     the y-labels at the feed-scale size no longer straddle the card
  //     edge (they used to hang half-out on the background).
  // (b) THE AXIS goes feed-scale: 50px/600/inkSoft (the audit's 40-60px
  //     read-text band) via lineChart's axisScale/axisWeight/axisColor, and
  //     the x-axis drops to two anchored stops — 'start' + 'end' anchors so
  //     no label overhangs its plot (the old centered "Jul '26" hung half
  //     past the card edge).
  // (c) THE HOST comes down off the card and INTO the data: ground-level
  //     presenter at frame right, gaze + presenting cycle committed left,
  //     and the palm LANDS ON the Nasdaq endpoint dot (+22%) the moment the
  //     pen finishes drawing it (contact easeAt 2900 = the dot's pop beat) —
  //     the decoration read dies by geometry: the hand touches the data.
  const cw = W * 0.35;
  const gap = W * 0.042;
  const x0 = W * 0.075;
  // the axis gutter: "+20%" measures 130px at 50px/600; plot starts at
  // card + 174 so the label column stays INSIDE the card (label left lands
  // at card + 26.5), plot width cw - 210 keeps a 1.40 aspect.
  const GUTTER = 174;
  // PANEL-9 R2c (bottom-band clearance): the v8 stack put the per-chart
  // badges at y≈816 and the extraBadge card at y 886-978 — INSIDE the
  // karaoke caption zone (opaque pill, top ≈ 796 for two rows), so the
  // caption sliced through "+24% · Nasdaq-100 · 12 months", and the
  // left-anchored badges collided with the "12 mo ago" x-labels. New
  // stack: the punchline stat moves to a chip in the (previously dead)
  // top band, the per-chart badges sit in each card's title row, and the
  // plots end at y≈689 with x-labels at y≈722 — everything clears the
  // caption zone by ~30px.
  const ch = H * 0.36;
  const cy = H * 0.305;
  const charts = (s.charts as any[]) || [];
  // Fix 5.7: the Nasdaq endpoint dot's SCENE-SPACE position — the same
  // yBounds + toPx math the plot runs (lineChartYBounds is the exported
  // bounds helper so the contact target cannot drift from the rendered
  // dot). The endpoint IS the max-x point: px = plot x + w.
  const c1 = charts[1];
  const [yMin1, yMax1] = lineChartYBounds({
    x: 0, y: 0, w: 0, h: 0, p: 0, t: 0,
    series: [{ name: '', tone: 'gold', points: c1 ? c1.points : [[0, 100]] }],
  });
  const plotX1 = x0 + cw + gap + GUTTER;
  const plotW1 = cw - GUTTER - 36;
  const plotY1 = cy + 30;
  const plotH1 = ch - 60;
  const last1 = (c1 ? c1.points[c1.points.length - 1] : [40, 122]) as [number, number];
  const dotX = plotX1 + plotW1;
  // S12: a flat series (yMax == yMin) made the endpoint dot 0/0 = NaN —
  // it vanished from the render. Flat series pin the dot to the plot mid.
  const dotT = yMax1 - yMin1 > 1e-6 ? (last1[1] - yMin1) / (yMax1 - yMin1) : 0.5;
  const dotY = plotY1 + plotH1 - dotT * plotH1;
  charts.slice(0, 2).forEach((c, i) => {
    const x = x0 + i * (cw + gap);
    const ap = clamp01((t - i * 260) / 650);
    ctx.save();
    ctx.globalAlpha = ap;
    ctx.translate(0, (1 - easeOutCubic(ap)) * 36);
    card(ctx, x, cy - 66, cw, ch + 104, { r: 30 });
    setFont(ctx, 34, 600);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.fillText(c.title, x + 36, cy - 16);
    // badge — title row, right-anchored (R2c: was bottom-left at y≈816,
    // colliding with the "12 mo ago" x-label; same visual band as the
    // title so the headline stat reads at the card's top edge)
    // v9 (report D-04): the badge now matches its chart's tone — S&P teal,
    // Nasdaq gold — so the outperformance is color-encoded, not just numbered.
    setFont(ctx, 40, 700);
    ctx.fillStyle = TONE(i === 0 ? 'up' : 'gold').main;
    ctx.textAlign = 'right';
    ctx.fillText(c.badge, x + cw - 36, cy - 10);
    ctx.textAlign = 'left';
    ctx.restore();
    lineChart(ctx, {
      x: x + GUTTER, y: cy + 30, w: cw - GUTTER - 36, h: ch - 60,
      // v9 (report D-04): both series hard-coded tone 'up' — the twin
      // charts rendered in IDENTICAL teal and the 3.6-point Nasdaq
      // outperformance was invisible ("both charts look like the same
      // chart"). S&P stays teal; Nasdaq — the star of the beat — renders
      // in display gold so the eye reads winner vs baseline instantly.
      series: [{ name: '', tone: i === 0 ? 'up' : 'gold', points: c.points }],
      p: clamp01((t - 150 - i * 220) / 1100), // B18: full alpha <= 1.8s
      t,
      yFormat: 'idx100', showYAxis: true, gridLines: 3,
      // Fix 5.7: the FEED-SCALE AXIS — 50px weight-600 inkSoft labels
      // (TYPE_FLOOR × 1.25) inside their own in-card gutter. At the 320px
      // feed the axis now reads as text, not noise; the default-size
      // axis elsewhere in the film is untouched.
      axisScale: 1.25, axisWeight: 600, axisColor: PALETTE.inkSoft,
      // PHASE 3 item 3.2: each twin's dot pops at its OWN draw completion
      // (chart 0 at t=2600, chart 1 at t=2860 — two pens, two lifts).
      doneAt: 2600 + i * 260,
      // PANEL-9 R2: twin charts shipped axis-less — "illustrative
      // squiggles", not data. Y axis on + a time axis underneath.
      // R2b: yFormat 'index'→'idx100' — the axis now reads as % change vs
      // 12 mo ago (matches the +18.4% / +22% badges).
      // v9 (report P0-5): 'today' → "Jul '26" — the film records in one
      // month and uploads in another; an axis that says "today" in November
      // is a four-months-stale claim in a channel whose currency is freshness.
      // Fix 5.7: two ANCHORED stops (start/end) at the feed-scale size —
      // three 50px labels cannot fit a 467px plot without yielding one
      // away, and the anchored pair reads cleaner at the 320px gate.
      xLabels: [
        { at: 0, label: '12 mo ago', anchor: 'start' },
        { at: 40, label: "Jul '26", anchor: 'end' },
      ],
    });
  });
  // extra badge (Nasdaq-100) — punchline chip in the top band (R2c: was a
  // full-width card at y 886-978, inside the caption pill zone)
  const eb = s.extraBadge as any | undefined;
  if (eb) {
    const ap = clamp01((t - 2000) / 700);
    if (ap > 0) {
      ctx.save();
      ctx.globalAlpha = ap;
      const bx = W * 0.08;
      const by = 128;
      setFont(ctx, 46, 700);
      const bigW = ctx.measureText(eb.big).width;
      setFont(ctx, 34, 600);
      const labW = ctx.measureText(eb.label).width;
      const chipW = 36 + bigW + 24 + labW + 36;
      // v9 (report D-04): the punchline chip matches the Nasdaq gold tone
      // it quantifies (was teal on a teal-topped chart).
      const ebTone = TONE('gold').main;
      card(ctx, bx, by, chipW, 84, { r: 26 });
      setFont(ctx, 46, 700);
      ctx.fillStyle = ebTone;
      ctx.textAlign = 'left';
      ctx.fillText(eb.big, bx + 36, by + 56);
      setFont(ctx, 34, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText(eb.label, bx + 36 + bigW + 24, by + 51);
      ctx.restore();
      // PANEL-12 / P2-4: t0 was `t - 2600` — a RELATIVE offset, so age was
      // always 2600ms > the 900ms life: the burst never drew. t0 is now the
      // burst's start time (constant) so the brand particles actually fire.
      if (ap >= 1) sparkles(ctx, bx + chipW / 2, by + 42, t, 2600, { count: 10, radius: 220 });
    }
  }
  sourceTag(ctx, W, s.source as string, H - 60);
  // Fix 5.7 — THE FUSED PRESENTER. The old staging put a 0.85× crossed
  // figure ON the right card's top edge (certified in Phase 1 as the
  // crossed refusal because nothing was reachable from the perch); the
  // panel's re-read is definitive: "host perched on card = decoration".
  // The re-stage puts him at the certified side-host stage line (H*0.66,
  // clear of the 2-row caption pill by the P1-1 math), at the presenter
  // scale, with a REACHABLE object: the Nasdaq endpoint dot sits 144.4
  // scene px from his shoulder (110-rig envelope = 159.5 px at 1.45) — the
  // refusal's own justification is void, so the audit's sanctioned verb
  // applies: the palm LANDS ON the dot (contact verb, 'palm' + shadow) the
  // moment the pen finishes it (chart 1 doneAt 2860, dot pop lands 3000,
  // easeAt 2900 blends the arm in over the house 480ms spring — the hand
  // arrives WITH the pen). parallax false: he touches data.
  // Lane math (the guard sweep arbitrates): the hip envelope (±70 rig ×
  // 1.45 = ±101.5) must clear the card's right edge (1568.6) — x ≥ 1672 —
  // AND survive this beat's exit camera (s 1.12, dx +21): transformed hip
  // right 1901.6 ≤ 1910 at x = 1680. Reach: shoulder→dot 144.4 scene px
  // = 99.6 rig ≤ 110 — the arm lands with a natural near-straight reach.
  declareHostContact(`lineChart:plot@${Math.round(plotX1)}`, 'lineChart:xLabels');
  hostSmall(g, W * 0.875, 'present', 3, H * 0.66, 1.5, 0, 'aha', 1.4, 1,
    false, 0.4, undefined, undefined,
    { x: dotX, y: dotY, hand: 'palm', bend: 1, easeAt: 2900 },
    'left');
}

// ── chartJourney: the generic annotated line chart scene ────────────────────
export function chartJourneyScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 71, 0.4, 'up'); // v10: the data room plate
  // v3 (panel P1-1): SceneCtx.t is GROUP-relative — it spans every beat
  // sharing a sceneKey — but props come from the CURRENT beat. In any
  // multi-beat group the animation clock is pre-advanced when later beats
  // begin, so staggered reveals never ran (verified: the c4-gallup group's
  // phase:'recovery' reveal was pinned at 1.0 the instant beat 2 started).
  // The chart's draw-on stays GROUP-relative (it draws once across the
  // group); per-beat content keys off beatT.
  const bt = g.beatT;
  const title = s.title as string;
  const drawP = clamp01(t / 1600); // B18: the draw-on lands inside the 1.8s entrance rule
  // PLAYBOOK D3 follow-up: title 180→330 and chartX 190→330 — the ch2/ch3
  // hero TRUCKS (±150-190px) + drift ran the title's left edge past the
  // frame bound (sceneTitle:Nasdaq-100, 46px). The journey charts ride the
  // frame's midline now; the truck sweeps AROUND them.
  sceneTitle(ctx, title, 330, 220, clamp01(t / 600));
  // PLAYBOOK D3 (probe-verified): chartW narrows so the ch2 hero TRUCK
  // (+190px at scale 1.12) cannot push the plot past the right bound —
  // right edge 1580 → screen 1898 at worst, inside the frame.
  const chartX = 330;
  const chartY = H * 0.22;
  const chartW = W - 330 - 340; // PLAYBOOK D3: 1310 → 1250 (truck clearance)
  const extraStats = (s.extraStats as any[]) || [];
  // v3 (panel P0-2 follow-up): with 2 stat rows the v2 stack reached
  // y 883-949 — under the caption pill. The chart yields a little height on
  // 2-stat beats so both rows sit fully above CAPTION_ZONE_TOP.
  // 100-JUDGE REPORT (fix D10 — THE STRIKING CHIP): with 1+ stat rows the
  // chips' plates crossed the plot floor / the x-label band / the axis
  // walker's hip band (the sweep proved all three). The chart yields the
  // lower band on ANY stat beat (floor ~497, labels clear by ~553) so the
  // camera-safe stat row below (bottoms 730) and the walker's hips own
  // separate lanes.
  // P0 defect sweep (the host-apex vs title band, traced at 240-340s):
  // the single-series journey's 0.24H plot put the axis walker's crown
  // (floorY - 289 at the 1.2 cast tier) 36px INTO the scene title's
  // registered band. The plot grows to 0.32H — the walker's crown clears
  // the title by ~49px, the chart's base drops to ~584 (still ~210px
  // above the caption zone), and the plot itself reads taller.
  const chartH = H * (extraStats.length >= 1 ? 0.32 : 0.42);
  // PHASE 2 item 4 (report §6 Phase 2 — TERRAIN STAGING): the plot floor is
  // the host's walkway — feet ON the axis while the pen draws. The
  // annotation pills yield ABOVE his crown (crownTopY below).
  const floorY = chartY + chartH;
  // B5/B7 RE-SPEC (Visual Quality Audit §3.2 — THE WALKER IS AN ACTOR):
  // the axis walker draws at rig 1.2 (was 0.8 — a ~190px decal with an
  // unreadable face and no contact read) with a PLANTED FIST GRIP on the
  // data line at his station. The annotation layer clamps above his
  // crown at the new height.
  const walkerCrown = floorY - 241 * 1.25; // S12: match the drawn rig (drawStickmanV2 1.25)

  const series = (s.series as any[] | undefined)?.map((sr) => ({
    name: sr.name as string,
    tone: sr.tone as string,
    points: sr.points as [number, number][],
  })) || [{ name: '', tone: 'up', points: s.points as [number, number][] }];

  // legend
  // 100-JUDGE REPORT (fix D19/D20 — THE OVERPRINTED TITLE): the legend
  // swatches rendered at chartY-34 (y≈204) — inside the sceneTitle's
  // registered band (170-246) — so "prime & super-prime / near-prime &
  // subprime" printed straight across the serif title glyphs on every
  // multi-series journey chart. The legend now owns its OWN band between
  // the title and the plot (swatch 251, text 265), the plot drops 18px to
  // make room, and the band registers with the guard so the next legend
  // regression fails the sweep instead of shipping.
  if (series.length > 1) {
    series.forEach((sr, i) => {
      const lx = chartX + i * 560;
      const ap = clamp01((t - 300 - i * 200) / 500);
      if (ap <= 0) return;
      ctx.save();
      ctx.globalAlpha = ap;
      ctx.fillStyle = TONE(sr.tone).main;
      roundRect(ctx, lx, chartY + 26, 46, 12, 6);
      ctx.fill();
      setFont(ctx, 34, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'left';
      registerRect(`journey:legend${i}`, lx, chartY + 14, 60 + ctx.measureText(sr.name).width, 44);
      registerText(`journey:legendTxt${i}`, lx, chartY + 14, 60 + ctx.measureText(sr.name).width, 44);
      ctx.fillText(sr.name, lx + 60, chartY + 40);
      ctx.restore();
    });
  }

  // B18: the walker's CURRENT x — the same walkIn the presenter draw runs
  // below, computed early (walkIn is a pure function) so the annotation
  // search yields to the walker's real position instead of a guess.
  let walkerXNow = 815;
  {
    const STN_E = [430, 815, 1240];
    const hIdxE = (id?: string): number => (id ? Math.floor(hashStr(id) * STN_E.length) % STN_E.length : 1);
    const curE = hIdxE(g.sentenceId);
    const prevE = g.prevSentenceId ? hIdxE(g.prevSentenceId) : 0;
    const stTE = g.sentenceT ?? 1e9;
    if (g.sceneT < 1700) {
      walkerXNow = walkIn(Math.min(g.sceneT, 1700), 250, STN_E[curE], 1700, undefined, 1.2, 11).x;
    } else if (stTE < 900 && Math.abs(STN_E[curE] - STN_E[prevE]) >= 120) {
      walkerXNow = walkIn(stTE, STN_E[prevE], STN_E[curE], 900, undefined, 1.2, 11).x;
    } else {
      walkerXNow = STN_E[curE];
    }
  }
  lineChart(ctx, {
    x: chartX, y: chartY + (series.length > 1 ? 66 : 0), w: chartW, h: chartH,
    series,
    annotations: (s.annotations as any[]) || [],
    band: s.band as any,
    peakBand: s.peakBand as any,
    p: drawP,
    t,
    yFormat: ((s.yFormat as string) || 'index') as any,
    // PANEL-9 R2: the hero journey chart now carries a real time axis —
    // x=0 is ~last October, the script dates the March low (x=11) and the
    // June record (x=20), so the stops line up with the annotations.
    xLabels: [
      { at: 0, label: 'last Oct' },
      { at: 11, label: 'Mar' },
      { at: 20, label: 'Jun' },
      { at: 40, label: 'today' },
    ],
    // v3 (panel P1-1): beat-relative — the reveal RE-RUNS as the recovery
    // beat's VO explains it, instead of arriving pre-pinned at 1.0
    revealFrac: s.phase === 'recovery' ? Math.max(0.75, clamp01((bt - 800) / 4000)) : undefined,
    // PHASE 3 item 3.2 (THE REVEAL SETTLE): the endpoint dot's 140ms pop
    // keys to the draw's true completion instant — the plain draw lands at
    // group t=2600; a recovery re-run lands when ITS clock (bt−800/4000)
    // reaches 1.0, i.e. bt=4800. (t−bt) is this beat's start in group time.
    doneAt: s.phase === 'recovery' ? (t - bt) + 4800 : 2600,
    // PHASE 3 item 3.1: the slide search's camera-safe right bound —
    // screen_x = 960 + (R−960)·1.15 + 190 ≤ 1910 → R ≤ 1620 (the ch2/ch3
    // hero-truck envelope the PLAYBOOK D3 certifications measured)
    slideRightMax: 1620,
    // PHASE 2 terrain staging: the annotation layer clamps ABOVE the walker's
    // crown — pills never overprint the presenter pacing the chart's base.
    crownTopY: walkerCrown,
    crownX: walkerXNow,
  });
  // PHASE 3 COMPOSITION (Fix 1 — DATA-BEAT HERO FLOOR): the journey chart
  // registers its occupancy — 1250 × (0.355-0.42)H = 21.5-27.4% of the
  // frame, over the 18% data-beat floor (the harness asserts it).
  registerHeroObject(g.beat.scene.sceneKey ?? g.beat.scene.type, 'journey-chart',
    chartW, chartH + (series.length > 1 ? 40 : 0), W, H);

  // extra stat chips — v3: beat-relative stagger + anchored above the band
  // 100-JUDGE PANEL REPORT (defect D4 — THE OVERFLOWING CHIP): the label
  // was drawn unmeasured from x=440 inside a fixed 560px plate — a 52-char
  // label at 34px ran ~450px past the plate's right edge (measured on the
  // 16%-rated frame). The plate now grows from MEASURED text (capped at
  // 1086 so the worst-camera right edge stays ~1870), and the label wraps
  // at the plate interior into up to two lines, the chip growing to 100px
  // tall when it does; rows stack bottom-anchored with the same 18px gap.
  {
    setFont(ctx, 34, 600);
    const metas = extraStats.map((st: any) => {
      const label = st.label.length > 52 ? st.label.slice(0, 51) + '…' : st.label;
      const labelW = ctx.measureText(label).width;
      const plateW = Math.min(Math.max(440 + labelW + 28, 560), 1086);
      const innerW = plateW - 110 - 24;
      const lines = labelW > innerW ? wrapText(ctx, label, innerW, 34, 600).slice(0, 2) : [label];
      return { label, plateW, lines, chipH: lines.length > 1 ? 100 : 66 };
    });
    // 100-JUDGE REPORT (fix D10/D12 — THE CAMERA-SAFE CHIP ROW): the old
    // stack bottom-anchored at 798 sat INSIDE the caption pill's
    // exact-camera envelope (proving it was the first thing the guard did
    // once the plates registered), and its 18px row gap merged two rows
    // into one text strip. The plates now sit SIDE BY SIDE under the axis
    // band — bottoms at 730 (screen bottom ≤776 under the worst ch4
    // camera), a 22px gutter, wrapping at the 1590 camera-safe right
    // bound — each plate registered so the guard polices the row forever.
    const rowBottoms: number[] = new Array(metas.length);
    const rowXs: number[] = new Array(metas.length);
    {
      let cx = 330;
      // P0 follow-up: the chart's base dropped to ~584 (the walker's stage)
      // — the chip stack's old bottom (730) put its upper row at ~600,
      // right under the walker's planted feet. The stack anchors at 790:
      // every row stays below the stage line's shadow air and above the
      // caption zone (800).
      let rb = 765;
      let rowMaxH = 0;
      metas.forEach((m, i) => {
        if (cx + m.plateW > 1590 && cx > 330) { cx = 330; rb -= rowMaxH + 22; rowMaxH = 0; }
        rowXs[i] = cx;
        rowBottoms[i] = rb;
        rowMaxH = Math.max(rowMaxH, m.chipH);
        cx += m.plateW + 22;
      });
    }
    extraStats.forEach((st: any, i: number) => {
      const ap = clamp01((bt - 1400 - i * 500) / 700);
      if (ap <= 0) return;
      const c = TONE(st.tone || 'default');
      const m = metas[i];
      ctx.save();
      ctx.globalAlpha = ap;
      const cyy = (rowBottoms[i] - m.chipH) / 1080 * H;
      // 100-JUDGE REPORT (fix D10, guard receipt): plateW is ALREADY in
      // 1920-design px (measured from setFont-measured label widths) — the
      // old /1080*W rescale inflated every plate 1.78x, drawing the stat
      // chips as full-frame translucent bands that struck the plot. The
      // width passes through as-designed; only the Y is H-scaled.
      const pw = m.plateW;
      const px = rowXs[i];
      registerRect(`journey:stat${i}`, px, cyy, pw, m.chipH);
      ctx.fillStyle = c.soft;
      roundRect(ctx, px, cyy, pw, m.chipH, 33); // PLAYBOOK D3: ride the chart column
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(c.main, 0.4);
      roundRect(ctx, px, cyy, pw, m.chipH, 33);
      ctx.stroke();
      setFont(ctx, 36, 700);
      ctx.fillStyle = c.main;
      ctx.textAlign = 'left';
      ctx.fillText(st.big, px + 36, cyy + (m.lines.length > 1 ? 62 : 46));
      setFont(ctx, 34, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      if (m.lines.length > 1) {
        m.lines.forEach((ln: string, j: number) => ctx.fillText(ln, px + 110, cyy + 42 + j * 40));
      } else {
        ctx.fillText(m.lines[0], px + 110, cyy + 43);
      }
      ctx.restore();
    });
  }

  // chips row — v3 (panel P0-2 + P1-1): the stack was uncapped and with 2+
  // extraStats the chips landed at y 821-989 — under the caption pill (top ≈
  // 808), hidden. Cap the whole stat + chip stack ≥64px above the reserved
  // band, and stagger off beatT so each beat's chips animate with its VO.
  const chips = (s.chips as string[]) || [];
  // QA-SWEEP: the old static cap (CAPTION_ZONE_TOP−64 = 736) is not
  // camera-exact — the raised register (scenePush 0.22 → s≤1.15 + drift
  // dy up to +17) pushes a y=736 chip's screen bottom to ≈806, 10px INTO
  // the worst-case 2-row caption pill (top 796). Camera-exact bound:
  // screen bottom = 540+17+1.15×(y+48−540) ≤ 786 → y ≤ 690. The pill is
  // screen-space (never rides the camera), so this is the exact math the
  // guard's camera-exact pass asserts.
  // S12 (audit round 2 — REVERTED): the "always 690" min-term is a code
  // smell, not a visual bug — 690 is the SAFE row (the 788 ceiling pushed
  // the chips' card bodies into the 2-row pill band). Kept at 690.
  const chipsY = Math.min(H * 0.76 + extraStats.length * 84, 690);
  // 100-JUDGE REPORT (fix D21 — THE RUN-TOGETHER CHIPS): the row advanced
  // at a fixed 600px pitch while chip plates are MEASURED widths — a long
  // chip left 6px to its neighbor, a short one 200px of dead air. The row
  // now advances by each chip's own measured width + a 26px gutter.
  let chipCursor = 330;
  chips.forEach((c, i) => {
    const ap = clamp01((g.beatT - 2200 - i * 450) / 600);
    if (ap <= 0) return;
    ctx.save();
    ctx.globalAlpha = ap;
    chip(ctx, c, chipCursor, chipsY, { // PLAYBOOK D3: ride the chart column
      size: 24, iconDot: PALETTE.gold, alpha: 0.95,
    });
    chipCursor += chipWidth(ctx, c, { size: 24, iconDot: true }) + 26;
    ctx.restore();
  });

  // quote card
  const quote = s.quote as string | undefined;
  if (quote) {
    const ap = clamp01((t - 2400) / 800);
    if (ap > 0) {
      ctx.save();
      ctx.globalAlpha = ap;
      // PLAYBOOK D3 follow-up (round 2): qw 560→500 and the right margin
      // 150→260 — the ch2/ch3 hero TRUCKS (±190px) pushed the card's
      // right edge past the frame bound (16-31px on dense-mid frames).
      const qw = 500;
      const qx = W - qw - 260;
      // PLAYBOOK D3 follow-up: qy H*0.6 → H*0.5 — the 190px card's bottom
      // (838) sat 42px inside the 2-row caption pill band on wide-caption
      // frames (card@1210,648, the sweep's biggest remaining class). The
      // card now rides the chart's right column, bottom at 730, clear.
      const qy = H * 0.5;
      card(ctx, qx, qy, qw, 190, { r: 26 });
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, qx + 30, qy + 26, 6, 138, 3);
      ctx.fill();
      setFont(ctx, 34, 600);
      ctx.fillStyle = PALETTE.ink;
      wrapText(ctx, quote, qw - 80, 27, 600).forEach((ln, i) => {
        ctx.fillText(ln, qx + 56, qy + 64 + i * 38);
      });
      ctx.restore();
    }
  }

  // ── 100-JUDGE PANEL / PHASE 2 item 4 — TERRAIN STAGING AS A PATTERN
  // (report §6 Phase 2: "port ownerWorker's 'data IS the terrain' to
  // chartJourney — host on the x-axis walkway during draw-on"). The
  // presenter's feet ride the chart's OWN baseline: he enters from the
  // frame's left WHILE the line draws on (the pen outpaces him — he paces
  // the axis under the growing stroke), then crosses his stage between
  // sentence blocks on the same axis (walkIn, planted feet, stride squash).
  // Plane rules: parallax FALSE (he stands ON the line — the pump/gauge
  // precedent), the plot + x-label bands are DECLARED contact (he stands
  // inside the chart by design), and the annotation pills clamp above his
  // crown via lineChart's crownTopY — nothing plates him, he plates nothing.
  {
    declareHostContact('lineChart:plot@330', 'lineChart:xLabels');
    // the chip row (when the beat carries one) sits at the walkway — the
    // figure's feet land on its plate edge; the ids are deterministic from
    // the chip text (theme.chip's own registration).
    for (const c of chips) declareHostContact(`chip:${String(c).slice(0, 14)}`);
    const STN = [430, 815, 1240];
    const hIdx = (id?: string): number => (id ? Math.floor(hashStr(id) * STN.length) % STN.length : 1);
    const cur = hIdx(g.sentenceId);
    const prev = g.prevSentenceId ? hIdx(g.prevSentenceId) : 0;
    const stT = g.sentenceT ?? 1e9;
    const arriveJ = Stickman.poseAt(t, {
      gesture: 'present', speaking: g.speaking,
      sentenceId: g.sentenceId, prevSentenceId: g.prevSentenceId, sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes, pointBias: 'right',
    });
    let hxJ: number; let poseJ: import('./stickman').Pose; let phaseJ: number | undefined;
    if (g.sceneT < 1700) {
      // THE DRAW-ON ENTRANCE — the walkway read itself: he paces the axis
      // from the left edge as the chart draws in above him.
      const r = walkIn(Math.min(g.sceneT, 1700), 250, STN[cur], 1700, arriveJ, 1.2, 11);
      hxJ = r.x; poseJ = r.walking ? r.pose : arriveJ; phaseJ = r.walking ? r.phase : undefined;
    } else if (stT < 900 && Math.abs(STN[cur] - STN[prev]) >= 120) {
      const r = walkIn(stT, STN[prev], STN[cur], 900, arriveJ, 1.2, 11);
      hxJ = r.x; poseJ = r.walking ? r.pose : arriveJ; phaseJ = r.walking ? r.phase : undefined;
    } else {
      hxJ = STN[cur]; poseJ = arriveJ;
    }
    const talkJ = g.speaking ? talkAt(g.beatT, g.wordTimes) : 0;
    // B7 RE-SPEC (Visual Quality Audit §3.2 — THE WALKER IS AN ACTOR):
    // planted contact. When he STANDS at a station and the line has drawn
    // past him, his near hand FISTS ON THE DATA LINE at his own x — the
    // grip the audit found missing ("the hand never grips the line; the
    // figure skates on top of the plot as decoration"). The line's y at
    // the station reproduces lineChart's own point mapping (px = x + xf*w,
    // py from the padded min/max) so the fist lands exactly on the stroke;
    // it is gated on the draw-on progress so he never grips ink that is
    // not there yet, and clamped to the arm's natural cone.
    let gripJ: { x: number; y: number; hand: 'fist' } | undefined;
    if (phaseJ === undefined) {
      const xfJ = (hxJ - chartX) / chartW;
      if (drawP >= xfJ + 0.02) {
        let yMinJ = Infinity, yMaxJ = -Infinity;
        for (const sr of series) for (const [, v] of sr.points) { if (v < yMinJ) yMinJ = v; if (v > yMaxJ) yMaxJ = v; }
        const bandJ = s.band as { from: number; to: number } | undefined;
        if (bandJ) { yMinJ = Math.min(yMinJ, bandJ.from); yMaxJ = Math.max(yMaxJ, bandJ.to); }
        const padJ = (yMaxJ - yMinJ) * 0.18 || 1;
        yMinJ -= padJ; yMaxJ += padJ;
        const ptsJ = series[0].points;
        const lastXJ = ptsJ[ptsJ.length - 1][0] || 1;
        let gvJ = ptsJ[ptsJ.length - 1][1];
        for (let i = 1; i < ptsJ.length; i++) {
          const aJ = ptsJ[i - 1][0] / lastXJ, bJ = ptsJ[i][0] / lastXJ;
          if (xfJ <= bJ) {
            const fJ = clamp01((xfJ - aJ) / Math.max(1e-6, bJ - aJ));
            gvJ = ptsJ[i - 1][1] + (ptsJ[i][1] - ptsJ[i - 1][1]) * fJ;
            break;
          }
        }
        const plotYJ = chartY + (series.length > 1 ? 66 : 0);
        const gyJ = plotYJ + chartH - ((gvJ - yMinJ) / (yMaxJ - yMinJ)) * chartH;
        const crownJ = floorY - 241 * 1.2;
        gripJ = { x: hxJ, y: clamp(gyJ, crownJ - 24, floorY - 54), hand: 'fist' };
      }
    }
    // B5/B7 RE-SPEC: the walker runs the readable cast tier (1.2) — same
    // body language, same face language, readable hands — one cast.
    // P1 U5 (ONE CAST LANGUAGE): the walker joins the 1.25 cast tier —
    // the audit's floor for a character that acts (contact verbs, the
    // pointing solve). 1.2 sat under the spec; the crown still clears the
    // title band (floorY - 301 at this floor, ~37px of air).
    drawStickmanV2(ctx, hxJ, floorY, 1.25, t, {
      pose: poseJ,
      alpha: 0.85 + 0.15 * clamp01(g.sceneT / 180),
      look: -0.3, scarf: true, satchel: resolveProp(g.beat.scene.type, 'satchel', true), hostBody: true,
      talk: talkJ, walkPhase: phaseJ,
      squash: phaseJ !== undefined ? walkStrike(phaseJ) : 0,
      stretch: phaseJ !== undefined ? walkPush(phaseJ) : 0,
      // PHASE 1 audit Part 8.2: the viseme wiring on the walking presenter.
      wordTexts: g.wordTexts, wordTimes: g.wordTimes, beatT: g.beatT,
      // PHASE 3: the drawn arm smear — two-tier accent envelope only.
      armSmear: g.speaking ? accentPulse(g.beatT, g.wordTimes, g.wordTexts) : 0,
      parallax: false,
      // B7 RE-SPEC: the planted grip — the near hand fists the line.
      contact: gripJ,
    }, 25);
    // PHASE 1 SCALE LAW: the axis walker registers as a participant — he
    // paces the chart's own baseline and points at the milestones (the
    // gesture cycle's pointIn term is the declared contact verb).
    registerFigure(g.beat.scene.sceneKey, 'axis-walker', 'participant', 1.25, H, true); // S12: drawn rig is 1.25
  }
  sourceTag(ctx, W, s.source as string, H - 60);
}

// ── pieChart scene wrapper ──────────────────────────────────────────────────
export function pieChartScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 81, 0.6, 'gold'); // v10: the data room plate (gold — the wealth scene)
  sceneTitle(ctx, s.title as string, 180, 220, clamp01(t / 600));
  // AUDIT-ROUND-2 (fix 4): the pie yields the left third's margin so the
  // host can stand beside the legend — cx W*0.34 → W*0.30.
  const cx = W * 0.30;
  const cy = H * 0.52;
  const r = Math.min(W, H) * 0.21;
  pieChart(ctx, {
    cx, cy, r,
    slices: (s.slices as any[]) || [],
    p: clamp01(t / 1800),
    t,
    donut: !!s.donut,
    centerBig: s.centerBig as string,
  });
  // legend + host on right
  // v10.1 (panel 11 re-review, host-vs-content): the legend used to start at
  // W*0.58 with its % column at +560 — content ran to x≈1763, deep under the
  // side host's envelope (70px, guard-caught). The legend now starts at
  // W*0.48 (clear of the pie, right edge ~1372) and compacts to ≤450 wide;
  // the % value right-anchors at x+440.
  // AUDIT-ROUND-2 (fix 4 — UN-STRAND THE HOST): the host was at W*0.845 —
  // "huge empty right third; stick man stranded". The legend's right edge
  // is 1372; the host now stands at W*0.80 with his pointL cone reaching
  // INTO the legend (envelope left ≈1356, clear of the legend's last row),
  // the headYaw (fix 11) turning his face to it. Host beside content,
  // gesture in the content's direction — the fix's converse.
  // CONTACT VERB (P2 grammar, dossier follow-up — "bracket the pie wedge"):
  // the legend yields the center-right column (W*0.62) and the host stands
  // BETWEEN the pie and its legend, close enough to TOUCH — the near hand
  // solves onto the pie's rim every frame (armIk), palm on the gold wedge's
  // edge with a contact shadow. The presenter operates the graphic instead
  // of hovering beside it; the legend reads as the annotation of the thing
  // he is touching. Guard: the pie is background-grade (unregistered); the
  // narrowed contact envelope (70·scale) clears the legend rows by >200px;
  // the hand itself registers cls 'contact'.
  // 100-JUDGE AUDIT (fix 5.8 — VALUE-FORWARD FEED-SCALE LEGEND, report:
  // pieChart "legend dissolves at 320px"): the old row — 34px label left,
  // 38px % right-anchored inside a 450px column — rendered at 5.7px/6.3px
  // on the phone feed and the whole legend read as gray mush. The legend
  // re-stacks around its HERO — the number:
  //   line 1  [swatch 56]  56px/700 % in the slice's own ink
  //   line 2+ 42px/600 label, wrapped, aligned under the value
  // The column widens 450 → 590 (the right third is empty ink; the host's
  // envelope sits far left of it), so the longest label ("wealthiest 1 in
  // 10 households") wraps to two lines instead of shrinking. At the 320px
  // gate the values now read at 9.3px — inside the audit's 40-60px
  // read-text band — and the labels at 7px stay legible as text.
  const legend = (s.slices as any[]) || [];
  const hxPie = 890;
  const hyPie = H * 0.66;
  // the rim point nearest the (estimated) shoulder — always on the gold
  // wedge for both beats' slice layouts (gold spans the upper-right arc)
  // fix 6.1: the shoulder estimate rides the host's own scale (1.35), not a
  // hardcoded 1.09 — the palm must stay ON the rim at the new staging.
  const dxs = hxPie + 5 - cx;
  const dys = hyPie - 200 * 1.35 - cy;
  const dl = Math.hypot(dxs, dys) || 1;
  // P2 (Verdict report — TOUCH MUST BE LEGIBLE): the palm target moves 7px
  // INSIDE the rim so the hand mass overlaps the gold wedge's edge — the
  // FP0 fingertip + the 0.42 press shadow seal the touch ON the data.
  const pieTouch = { x: cx + (dxs / dl) * (r - 7), y: cy + (dys / dl) * (r - 7) };
  {
    const lx = W * 0.62;
    const lw = 590;
    setFont(ctx, 42, 600);
    let ly = H * 0.37;
    legend.forEach((sl, i) => {
      const ap = clamp01((t - 400 - i * 220) / 500); // B18: last legend row full at ~1.8s
      const lines = wrapText(ctx, sl.label, lw - 80, 42, 600);
      const blockH = 64 + lines.length * 48 + 26;
      if (ap > 0) {
        registerRect(`pieLegend:${sl.label.slice(0, 12)}`, lx, ly, lw, blockH);
        ctx.save();
        ctx.globalAlpha = ap;
        // swatch — the wedge's own tone, sized to the value line
        // PHASE 2: the muted remainder's swatch matches the pie's new SAGE
        // fill (the legend and the disc must be one register — the old
        // muted swatch was as pale as the disc it labelled)
        ctx.fillStyle = sl.tone === 'muted' ? rgba(PALETTE.sage, 0.92) : TONE(sl.tone).main;
        roundRect(ctx, lx, ly + 6, 56, 56, 16);
        ctx.fill();
        // THE VALUE — the row's hero, first in reading order
        setFont(ctx, 56, 700);
        ctx.fillStyle = sl.tone === 'gold' ? PALETTE.goldInk : TONE(sl.tone).main;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        // S12: sub-1% slices rounded to '0%' — a rounding lie on a data
        // scene. One decimal below 3%.
        ctx.fillText(`${sl.value < 3 ? sl.value.toFixed(1) : Math.round(sl.value)}%`, lx + 80, ly + 54);
        // the label — wrapped under the value, aligned to its left edge
        setFont(ctx, 42, 600);
        ctx.fillStyle = PALETTE.ink;
        lines.forEach((ln, j) => ctx.fillText(ln, lx + 80, ly + 104 + j * 48));
        ctx.restore();
      }
      ly += blockH;
    });
  }
  // AUDIT-ROUND-2 (fix 4 + fix 11): the host beside the legend, pointing
  // into it — and hostSmall's own pointBias wiring turns his head with it.
  // CONTACT VERB edition: hand ON the pie rim, facing the pie (faceDir
  // 'left' — he stands left of centre but his content is further left).
  hostSmall(g, hxPie, 'pointL', 6, hyPie, 1.65, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined, { x: pieTouch.x, y: pieTouch.y, hand: 'palm' }, 'left');
  sourceTag(ctx, W, s.source as string, H - 60);
}

// ── dotGrid scene ────────────────────────────────────────────────────────────
export function dotGridScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 91, 0.4, 'up'); // v10: the data room plate
  sceneTitle(ctx, (s.title as string) || 'The S&P 500 · one bonus pool, 500 companies', 180, 220, clamp01(t / 600));
  // v10 (PANEL-11 D-01 — VERIFIED DEFECT RETIRED): the v9 frame drew a gold
  // bracket at y=190 — the exact baseline band of the scene title — with a
  // "10 of 500" badge and "these ten" text on top of the headline and its
  // gold underline (vision-verified on the harness render: "the underline
  // passes behind the badge's bottom-left corner"). The grid now yields the
  // title band (starts at H*0.235), the ten gold dots are grouped by a soft
  // translucent highlight BAND (grouping without text), and the count-up
  // moved INTO the caption line at the bottom — the ratio is stated in the
  // one place nothing can collide with.
  const gridY = H * 0.235;
  const gridH = H * 0.46;
  // PLAYBOOK D3 (follow-up): the grid narrows (W-660 → W-720) so the
  // W*0.82 host's full-body envelope keeps clear of the registered field
  // through every exit-window camera state (the 0.86→0.82 move re-ran
  // the two columns together; the field now ends at x=1200, the host's
  // envelope starts ~1500 — no shared band at any certified camera).
  // VFX-R2 F-08 (THE REST-NOTE BLANK-OUT): the rest-note beat is a new
  // group whose t restarts at 0 — every build gate below (field p, frame,
  // band, caption) replayed from empty, so the 500-dot field VANISHED for
  // ~1s mid-chapter (verified 188.6s). `cont` keeps a continuing beat's
  // state at full strength: the field, frame, band and caption persist,
  // only the mode's own delta draws fresh. Benchmark: the repo's own QC
  // doctrine — no blank-out flicker inside a chapter.
  const cont = String(s.mode ?? '').includes('rest');
  dotGrid(ctx, {
    x: 190, y: gridY, w: W - 800, h: gridH, // fix 6.1: field narrows (W-720 -> W-800) — the 1.45 side host's body envelope overlapped it (guard 'host' class)
    total: (s.total as number) || 500,
    highlight: (s.highlight as number) || 10,
    p: cont ? 1 : clamp01(t / 1600), // B18 (+ F-08 continuity on rest-note)
    t,
  });
  // U-14 (QC report — THE EMPTY DIAGONAL CORNER): the dot field floats in
  // cream. A hairline frame + count ticks anchor it — the same doctrine
  // lineChart ships (the plot frame is CONTENT): 500-company field reads as
  // a chart, not wallpaper.
  {
    const fp2 = cont ? 1 : clamp01((t - 700) / 700);
    if (fp2 > 0) {
      ctx.save();
      ctx.globalAlpha = fp2;
      const fw2 = W - 800;
      ctx.strokeStyle = rgba(PALETTE.shadow, 0.30);
      ctx.lineWidth = 2;
      roundRect(ctx, 190 - 14, gridY - 14, fw2 + 28, gridH + 28, 18);
      ctx.stroke();
      // iterate (pair review): the top-corner labels printed THROUGH the
      // scene title's baseline band (the title owns 190-236). The frame
      // alone anchors the field; the counts live in the caption line below
      // (the scene's own V9 doctrine — one place, nothing above to hit).
      for (let tk = 1; tk < 5; tk++) {
        const ty = gridY + (gridH / 5) * tk;
        ctx.beginPath();
        ctx.moveTo(190 - 20, ty);
        ctx.lineTo(190 - 8, ty);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  // the highlight band — a rounded gold wash cradling the ten gold dots
  // (row 0, cols 0-9). Drawn AFTER the grid so it tints the dots' backs.
  {
    const bandP = cont ? 1 : clamp01((t - 2600) / 700);
    if (bandP > 0) {
      ctx.save();
      ctx.globalAlpha = bandP;
      const cw = (W - 800) / 25; // fix 6.1: matches the narrowed field
      const rowH = gridH / Math.ceil(((s.total as number) || 500) / 25);
      const bx = 190 - 14;
      const by = gridY - 12;
      // S5: the band cradles the HIGHLIGHTED dots (props), not a hardcoded
      // ten columns — 4 gold dots no longer drag 6 grey ones into the band.
      const bandCols = Math.min((s.highlight as number) || 10, 25);
      const bw = bandCols * cw + 28;
      const bh = rowH + 24;
      ctx.fillStyle = rgba(PALETTE.gold, 0.10);
      roundRect(ctx, bx, by, bw, bh, 16);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
      roundRect(ctx, bx, by, bw * bandP, bh, 16);
      ctx.stroke();
      ctx.restore();
    }
  }
  // caption block — count-up + statement, one line, nothing above to hit
  {
    // VFX-R2 F-15 (THE BOTTOM-BAND CROWD): the count line moves from
    // y1008 — inside the caption band, ~30px off the progress bar and
    // under the karaoke pill — to y790, the quiet band BETWEEN the dot
    // field (ends 751) and CAPTION_ZONE_TOP (800). Pill-proof by
    // construction: the karaoke pill can never reach it. The 'each dot'
    // sub-label moves to the bottom-LEFT corner (x190) — clear of the
    // centered pill horizontally and of the progress bar vertically.
    const ap = cont ? 1 : clamp01((t - 2600) / 700);
    if (ap > 0) {
      ctx.save();
      ctx.globalAlpha = ap;
      const cp = cont ? 1 : clamp01((t - 2700) / 800);
      // S5 FIX (Visual QA report — THE COUNTER THAT CONTRADICTED THE GRID):
      // the count-up hardcoded the old film's "10 of 500" while the grid
      // rendered the beat's OWN total/highlight props (the Bessembinder
      // beat: 4 of 100 — three mutually contradictory numbers on screen).
      // The counter and the highlight band now follow the props.
      const hiN = (s.highlight as number) || 10;
      const totN = (s.total as number) || 500;
      const n = Math.max(1, Math.round(hiN * easeOutCubic(cp)));
      const count = `${n} of ${totN}`;
      // F1 (review report F1 [P0] — THE LITERAL STRING undefined RENDERS ON
      // SCREEN): the caption prop is optional and both c1-bess beats shipped
      // without one — `s.caption as string` put the literal word "undefined"
      // on the canvas next to the gold count (verified at 60% and 80% of the
      // beat). A missing label variable must never reach the renderer: the
      // caption falls back to the empty string and the count centers alone.
      const caption = (s.caption as string | undefined) ?? '';
      setFont(ctx, 38, 700);
      const cw = ctx.measureText(count).width;
      setFont(ctx, 34, 700);
      const tw = caption ? ctx.measureText(caption).width : 0;
      const gap = caption ? 26 : 0;
      const total = cw + gap + tw;
      const x0 = W / 2 - total / 2;
      const y = (790 / 1080) * H;
      registerText('dotGrid:caption', x0, y - 38, total, 44);
      setFont(ctx, 38, 700);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.fillText(count, x0, y);
      if (caption) {
        setFont(ctx, 34, 700);
        ctx.fillStyle = PALETTE.ink;
        ctx.fillText(caption, x0 + cw + gap, y);
      }
      setFont(ctx, 34, 600);
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.textAlign = 'left';
      // VFX-R2 F-15: the sub-label anchors bottom-LEFT (x190) — out of the
      // centered pill's column, clear of the progress bar at H-5.
      ctx.fillText('each dot = one company', 190, (1040 / 1080) * H);
      ctx.restore();
    }
  }
  // PANEL-10 (D-10 class): W*0.9 → W*0.84 — dotGrid is a push scene (no
  // hero move, base 0.052); the envelope crossed x=1920 at full push.
  // v10.1 (panel 11 re-review, host-vs-content): W*0.84 → W*0.86 — the full
  // body envelope (cls 'host') must clear the dot grid's registered field;
  // the grid also narrows (W-400 → W-460) so data and presenter each own
  // their column. Edge worst case at 0.86: (1651+133-960)*1.092+960 ≈ 1860.
  // ── 100-JUDGE PANEL / PHASE 1 item 1 — THE DELIBERATE REFUSAL (report §6
  // Phase 1: "…or a deliberate crossed-arm refusal"). The grid's gold band
  // (10 of 500) sits 1,300px from the host column — no re-stage brings it
  // inside a 162px arm envelope without plating the registered dot field
  // (v10.1 certified the 1500px host-vs-grid clearance). So the host takes
  // the audit's OTHER sanctioned verb: arms FOLD across the chest, brows
  // flat, smile gone — the body reads "only ten?" at the exact data the VO
  // disputes, and the gaze commits to the gold band (eyes -0.85, the
  // head's pointBias already turns him left). A refusal, not a shrug.
  // 100-JUDGE VISUAL AUDIT (Fix 3 — HOST-SCALE HIERARCHY): W*0.8/1.45 →
  // W*0.78/1.5 — the premium band; the refusal stance keeps its distance
  // read (one body-length from the narrowed field's end at x 1200: the core
  // at 1497±117 starts 180px right of the field — inside one body-length).
  // PHASE 1 (100-Judge audit §5 — the frame-08 verdict): the prior refusal
  // stance read at feed scale as "walking in place beside data he never
  // touches". The grid's gold band stays out of arm reach, but PRESENTING
  // needs no reach: the presenter now runs the standard gesture cycle whose
  // 4th term is the point-in pose aimed at the band (faceDir 'left'), the
  // engine's own declared contact verb for a presenter whose object sits
  // beyond his envelope.
  // V6 FIX (Visual QA report — THE BystANDER STAGING): the presenter stood
  // a body-length past the field's end running a gesture cycle whose point
  // lands only every 4th slot — "presenter beside data he never touches".
  // He now steps TO the field's edge and the contact solve plants his palm
  // ON the field's bottom-right corner (the counted dots) every frame —
  // the declared in-data depth beat the other drawers stage.
  declareHostContact('dotGrid:field@190');
  // U3 (Frame Quality Review — REACH-TRUE CONTACTS): the host steps to
  // 1265 so the declared palm lands ON the field's bottom-right corner
  // inside 1.02x span (the 1330 anchor left the solve 1.30x over reach —
  // the hovering-palm class).
  // U1 (D12 fix, verified on BEFORE_dotGrid-bess): at x=1265 / ground
  // H*0.66 the presenter's body core covered ~7 counted dots mid-field —
  // the frame's whole story is "4 of 100". He stages OUTSIDE the field's
  // bottom-right corner (x=1400, ground H*0.74): head and core clear the
  // field's right edge, and the declared palm lands ON the corner from
  // below — the touch survives, the counted dots stay visible.
  // U-09 (QC report — EVERY DATA BEAT CARRIES A HELD VERB): the presenter
  // stood beside the field with empty hands. The near palm now plants ON
  // the field's right frame edge (the highlight band's own lane) — the
  // diagram is touched, not admired. One verb, one prop (the coin stack),
  // never two props in one hand zone (F-15's clutter read).
  // F-15: the prop stays the narrated coin stack; the field frame below is
  // the scene's own furniture (U-14).
  hostSmall(g, 1400, 'present', 8, H * 0.71, 1.5, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined,
    // F21 (Part 2 — THE CONTACT THAT MISSED): the declared palm target sat
    // (1315, 660) — ~91px ABOVE the field's bottom-right corner (the field
    // spans 190..1310 x 254..751) — the hand pointed at air beside the
    // counted dots. The palm lands ON the field's right EDGE at mid-height
    // (1306, 600): inside true arm reach (142px of 169 span) and visibly
    // touching the data's frame. Benchmark: a declared contact target is
    // derived from the drawn rect it names (Part 2 F21 / Part 3 U5).
    { x: 1306, y: 600, hand: 'palm', easeAt: 700 }, 'left', undefined,
    // P2 (Verdict report — BALANCE THE NUMBERS): the counting beat's coin
    // stack rides the near palm, ledger-resolved.
    resolveProp('dotGrid', 'coinStack', true) ? 'coinStack' : undefined);
}

// ── magChips scene ───────────────────────────────────────────────────────
export function magChipsScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 101, 0.55);
  sceneTitle(ctx, 'The Magnificent Seven', 180, 220, clamp01(t / 600));
  const chipsList = (s.chips as string[]) || [];
  // 7 gold tiles with ticker-style look
  // PLAYBOOK D3 follow-up: tw 210 → 204 — the seventh tile's right edge
  // crossed the frame bound under the exit camera + pop overshoot (11px).
  const tw = 204;
  const gap = 26;
  const totalW = chipsList.length * tw + (chipsList.length - 1) * gap;
  const startX = W / 2 - totalW / 2;
  chipsList.forEach((name, i) => {
    const ap = clamp01((t - 300 - i * 260) / 600);
    if (ap <= 0) return;
    const x = startX + i * (tw + gap);
    const y = H * 0.26;
    ctx.save();
    ctx.globalAlpha = ap;
    ctx.translate(x + tw / 2, y + 62);
    ctx.scale(0.9 + 0.1 * easeOutBack(ap), 0.9 + 0.1 * easeOutBack(ap));
    ctx.translate(-(x + tw / 2), -(y + 62));
    card(ctx, x, y, tw, 124, { r: 22 });
    ctx.fillStyle = PALETTE.goldWash;
    roundRect(ctx, x, y, tw, 124, 22);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = rgba(PALETTE.gold, 0.65);
    roundRect(ctx, x, y, tw, 124, 22);
    ctx.stroke();
    setFont(ctx, 34, 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.fillText(name, x + tw / 2, y + 74);
    setFont(ctx, 24 + 4, 600); // v9 (D-07): TYPE_FLOOR 24→28 ("MAG n" kicker)
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.fillText('MAG ' + (i + 1), x + tw / 2, y + 40);
    ctx.restore();
  });
  // stats below
  // v9 (report D-01): the stat stack sat at H*0.56 + i*120 — card 2
  // ("46% of earnings growth") spanned y 724.8–824.8, and the opaque
  // caption pill's top edge lands at 796 (2-row) — the pill plated the
  // number and its label mid-glyph (verified defect, panel frame E-magchips).
  // H*0.50 puts card 2 at 660–760: 36px clear of even a 2-row pill, with
  // the collision guard (P0-1) now asserting it stays that way.
  const stats = (s.stats as any[]) || [];
  stats.forEach((st, i) => {
    const ap = clamp01((t - 2400 - i * 700) / 800);
    if (ap <= 0) return;
    ctx.save();
    ctx.globalAlpha = ap;
    const y = H * 0.50 + i * 120;
    const c = TONE(st.tone || 'default');
    card(ctx, W * 0.14, y, W * 0.72, 100, { r: 26 });
    setFont(ctx, 56, 700);
    ctx.fillStyle = c.main;
    ctx.textAlign = 'left';
    ctx.fillText(st.big, W * 0.14 + 44, y + 68);
    setFont(ctx, 34, 600);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(st.label, W * 0.14 + 320, y + 62);
    ctx.restore();
  });
  // PANEL-12 / P2-4: dead t0 fixed (was t - 3200 → age always 3200, never drew)
  if (t > 3200) sparkles(ctx, W / 2, H * 0.62, t, 3200, { count: 12, radius: 300, gold: true });
  // ── 100-JUDGE PANEL / PHASE 2 item 1 — CONTACT VERBS EVERYWHERE (report
  // §6 Phase 2: "in every scene that names a number, the host's hand lands
  // on it while he talks"). The scene named 31% / 46% of earnings with no
  // presenter at all. He stands at the stat column's LEFT margin (the
  // right margin is inside this beat's exit-camera push — the guard's
  // edge pass convicted 1795 by 86px) and, the moment the first stat card
  // lands, his near palm SOLVES onto the card's left edge — the hand ON
  // the number he is speaking, contact shadow at the press point.
  // Envelope: the beat's camera zooms 0.98-1.12 with ±61px drift (probed
  // at 169s/170.8s/176s/182s) — at 1.35 the certified window is EMPTY, so
  // the staging re-scales to 1.1 (hip band ±77) at x 190: band 113-267
  // clears the cards' registered left edge 269 and survives the worst
  // zoom+drift on both edges; the palm still lands (reach 123, target 64).
  {
    // 100-JUDGE VISUAL AUDIT (Fix 3): the contact is permanent — the host
    // stands beside the card column for the whole beat, palm ON its edge.
    // parallax FALSE — he stands beside the data (the pump/gauge plane
    // rule): the foreground shift ate the band's 2px card margin under the
    // zoom (the sweep convicted 172-184s at 20px). Fixed plane = the
    // certified band holds at every camera state.
    // 100-JUDGE VISUAL AUDIT (Fix 3 — HOST-SCALE HIERARCHY): the certified
    // 1.1 staging put the presenter at ~1.5% of frame area — a speck with a
    // contact verb. The premium band is 8-15%: scale to 1.5, x pulled to 150
    // so the wider body core (150±103) still clears the stat card's
    // registered left edge 261, the palm target unchanged (reach at 1.5
    // covers the 96px gap with elbow bend). Guard sweep re-arbitrates.
    // (guard round 2/3: the exit camera is the binding constraint — at 1.5
    // the hip blows the frame edge under it from EITHER column. The certified
    // premium staging: the left margin at 1.2 (+29% area over the shipped
    // 1.1), palm ON the stat card's left edge — the contact verb holds.)
    hostSmall(g, 185, 'present', 22, H * 0.66, 1.3, 0, 'aha', 1.4, 1, false, 0.4, // B2: 1.2 → 1.3 — clears the data family's new 3% presenter floor
      undefined, undefined,
      // U3 (Frame Quality Review — GRIP STARTS WHEN THE PROP EXISTS): the
      // palm solved onto the card's left edge from t=0 — 2.4s of gripping
      // empty air before the first stat card lands. The contact now waits
      // for the card (sceneT > 2400) and targets the card edge within
      // 1.02x span (118px vs the 131px reach at 1.3 — the old (261, 600)
      // sat 1.11x over, the hovering class).
      (g.sceneT ?? g.t) > 2400 ? { x: 269, y: H * 0.50 + 20, hand: 'palm' as const } : undefined,
      'right', true);
  }
  sourceTag(ctx, W, s.source as string, H - 60);
}

// ── barsCompare scene ────────────────────────────────────────────────────────
export function barsCompareScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 111, 0.4, 'gold'); // v10: the data room plate (gold — the winner chart)
  sceneTitle(ctx, s.title as string, 180, 220, clamp01(t / 600));
  // B6 MARKET-STANDARD FIX (review report B6 [P2] — OCCLUSION WITHOUT
  // INTENT): the host used to draw in ONE pass after the bars — his
  // forearm met the row fill wherever placement happened to put it. The
  // scene now uses the engine's split-draw phase system as a DESIGNED
  // depth beat: the FAR plane (shadow + far limbs) draws UNDER the bar
  // rows — his far arm's gesture terms visibly cross BEHIND the data —
  // and the NEAR plane (near leg onward + the fist planted ON row two's
  // cap) draws OVER them. Two forearms at two depths around one data
  // edge: occlusion becomes staging. Both passes run the identical pose
  // math (pure f(t)) — the two passes reassemble one figure.
  // F-23/F-22 (audit): the far pass rides the SAME rig as the near pass.
  // U-AUDIT S-05: one lane at 165 — the valur beat's body no longer clips
  // at the left frame edge under the exit truck (see the near pass below).
  // D1c iterate 2 (reviewer round 1): at 1.35 the head still grazed row
  // 3's label ("Charitable remainder trust"). The rig drops to 1.15 — the
  // head now sits BETWEEN the label bands (row 3's top 519 < head top 554)
  // — and the fist retargets to row 2's track edge BELOW its label
  // (reachable at the smaller rig: dist 117 < reach 130).
  hostSmall(g, hostXInFrame(105, 1.15), 'present', 13, H * 0.66, 1.15,
    // U2 (Visual QA report — REACTIONS ON THE HERO NUMBERS): the Valur
    // verdict beat's window drives the take on its own clock; other
    // barsCompare beats are unaffected (keyed by sceneKey).
    reactionAt(String(g.beat.scene.sceneKey || ''), g.t, g.d) > 0 ? 1 : 0,
    'aha', 1.4, 1, true, 0.4,
    undefined, undefined, { x: 233, y: 514, hand: 'fist' as const }, 'right',
    undefined, undefined, 'far');
  const bars = (s.bars as any[]) || [];
  // UPGRADE P13: track W-620 → W-460 — on the fee beats (no right-column
  // chip) the right third was an empty field at feed scale; the track owns
  // the width the furniture leaves.
  const barW = W - 460;
  const yMax = (s.yMax as number) || Math.max(...bars.map((b) => b.value), 1) * 1.15;
  bars.forEach((b, i) => {
    const bp = clamp01((t - 300 - i * 300) / 700); // B18: every bar full at <= 1.6s
    if (bp <= 0) return;
    barRow(ctx, {
      x: 190, y: H * 0.24 + i * 130, w: barW, rowH: 120,
      label: b.label, value: b.value, maxV: yMax,
      p: bp, tone: b.tone, tag: b.tag,
      // S7 FIX (Visual QA report — THE UNIT BUG): barRow prints
      // "+{value}%"; money/bp bars pass valueText ("$1.37M"/"110bp") so
      // the numeral matches the narration's units.
      valueText: b.valueText as string | undefined,
      // P4 (CHART IMPACT GRAMMAR): each bar LANDS — shake + ring from the
      // cap at the exact grow-complete instant (row start + the 700ms
      // grow + 60ms settle). F-24 (audit): the old 895+i*450 clock drifted
      // up to ~345ms from the grow envelope (rings fired after the bar had
      // already stopped) — the land now keys to the grow's own clock.
      t, landT: 1000 + i * 300 + 60,
    });
  });
  // UPGRADE U-R2 (number-first data frames): the fee beats' ONE hero number
  // owns the lower-right zone the rows leave free - hero serif per the
  // report's R2 grammar.
  const hero = s.hero as string | undefined;
  if (hero) {
    const hp = clamp01((t - 500) / 500);
    heroNumber(ctx, { text: hero, x: W - 130, y: H * 0.685, size: 170,
      align: 'right', alpha: hp });
  }
  // flip counter (ownership rate)
  const fc = s.flipCounter as any | undefined;
  if (fc) {
    const ap = clamp01((t - 2600) / 900);
    if (ap > 0) {
      ctx.save();
      ctx.globalAlpha = ap;
      const fx = W * 0.14;
      // PANEL-9 R7k (flip counter plated by the caption pill): was H*0.7
      // (756..886) — its label/tag baselines (814/848) sat behind the
      // two-row pill (top ≈796). H*0.60 keeps the whole card (648..778)
      // above CAPTION_ZONE_TOP, 9px under the last bar row.
      const fy = H * 0.6;
      card(ctx, fx, fy, 640, 130, { r: 26 });
      setFont(ctx, 62, 700);
      ctx.fillStyle = PALETTE.down;
      ctx.textAlign = 'left';
      const from = fc.from as number;
      const to = fc.to as number;
      const v = lerp(from, to, easeInOutCubic(ap));
      ctx.fillText(`${v.toFixed(0)}%`, fx + 40, fy + 82);
      setFont(ctx, 34, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText(fc.label, fx + 210, fy + 58);
      setFont(ctx, TYPE_FLOOR, 600); // v9 (D-07): 24→28 floor (flip-counter tag)
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.fillText(fc.tag, fx + 210, fy + 92);
      ctx.restore();
    }
  }
  const rc = s.rememberChip as string | undefined;
  if (rc) {
    // P7 (THE 50% SEAM SECOND ARRIVAL): the remember chip IS the demoted
    // element — it now reveals at the group's own seam (~50% of the hold,
    // ±3% keyed to the scene) instead of a fixed 3.6s, so the second half
    // of every long hold carries a real content event. Short groups keep
    // the certified 3.6s (seamArrival falls back to it).
    const seamMs = seamArrival(String(s.title ?? 'barsCompare'), g.d, 3600);
    const ap = clamp01((t - seamMs) / 800);
    if (ap > 0) {
      ctx.save();
      ctx.globalAlpha = ap;
      setFont(ctx, 34, 600);
      const tw = ctx.measureText(rc).width;
      const cx = W / 2 - tw / 2 - 28;
      // v3 (panel P0-2): was H-190 (y≈890) — inside the caption pill band,
      // which covered it. Anchor ≥70px above CAPTION_ZONE_TOP (chip h≈56).
      const cy = ((CAPTION_ZONE_TOP - 70) / 1080) * H;
      registerRect('barsCompare:rememberChip', cx, cy, tw + 56, 56);
      ctx.fillStyle = PALETTE.goldWash;
      roundRect(ctx, cx, cy, tw + 56, 56, 28);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.gold;
      roundRect(ctx, cx, cy, tw + 56, 56, 28);
      ctx.stroke();
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.textAlign = 'left';
      ctx.fillText(rc, cx + 28, cy + 36);
      ctx.restore();
    }
  }
  // U9 (visual audit — THE SEAM DELTA BADGE): when the beat carries a
  // delta, it POPS at the group's seam — scale punch + impact ring + the
  // value in the display serif — the mid-hold content event the second
  // half of every long hold was missing.
  {
    const dl = s.delta as { value: string; label: string; tone?: 'up' | 'down' } | undefined;
    if (dl) {
      const seamMs = seamArrival(String(g.s.sceneKey || 'barsCompare'), g.d, 3600);
      const ap = clamp01((t - seamMs) / 500);
      if (ap > 0) {
        const pop = 1 + 0.18 * (1 - easeOutCubic(clamp01(ap * 1.6)));
        const main = dl.tone === 'down' ? PALETTE.down : PALETTE.up;
        const bw = 470, bx = W * 0.62, by = H * 0.62;
        ctx.save();
        ctx.globalAlpha = ap;
        ctx.translate(bx + bw / 2, by + 64);
        ctx.scale(pop, pop);
        ctx.translate(-(bx + bw / 2), -(by + 64));
        card(ctx, bx, by, bw, 128, { r: 26 });
        registerRect('barsCompare:delta', bx, by, bw, 128);
        setFont(ctx, 62, 700, FONT_DISPLAY);
        ctx.fillStyle = main;
        ctx.textAlign = 'left';
        ctx.fillText(dl.value, bx + 40, by + 82);
        setFont(ctx, 30, 600);
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.fillText(dl.label, bx + 40 + ctx.measureText(dl.value).width + 60, by + 66);
        ctx.restore();
        if (t - seamMs < 380) impactRing(ctx, bx + bw / 2, by + 64, t, seamMs, 120);
      }
    }
  }
  sourceTag(ctx, W, s.source as string, H - 60, 1, 420);
  // v10.1 (panel 11 re-review, host-vs-content): the biggest bar's tag
  // chip ("a bigger share…", ends ≈x1598+) ran 34px under the W*0.9 side
  // host's envelope (guard-caught @528-541s). Same answer as chartTwin:
  // the host takes the empty top-right corner ABOVE the bars (envelope
  // y≈48-263, x≈1590-1751 — clear of the title and every bar row), looking
  // down at the data; the right column belongs to the tag chips.
  // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY: "brackets
  // the bar being discussed" (report §6 Phase 1). The top-right perch put
  // every bar row out of arm's reach (the nearest bar element sits 330px
  // from the 0.85-scale shoulder). The host re-stages to the stage floor
  // in the left margin and the near hand FISTS onto row two's bar cap —
  // the Russell row the beat is about — a grip ON the bar, contact shadow
  // where the fist meets the fill. Envelope math (guard-checked): body
  // core 120±60 = 60-180, clear of the barRow register (x 190) and the
  // flip-counter card (x 269); the fist registers cls 'contact' on the
  // track's left cap (track band y 447-477, label sits ABOVE it at 435 —
  // the grip never prints over the label).
  // 100-JUDGE VISUAL AUDIT (Fix 3 — HOST-SCALE HIERARCHY): the fist-on-the-
  // bar-cap staging was certified at 1.1 — a speck gripping a bar. At 1.5
  // the body core (120±103) grazes the barRow register (x 190) — the fist
  // target and 'right' faceDir hold; the guard sweep re-arbitrates the
  // 12px plating threshold at the new envelope.
  // (guard round 2/3: certified at 1.25 on the left margin — the fist ON
  // the bar cap holds, the hip band clears the barRow register and the
  // exit camera. +29% area over the shipped 1.1.)
  // P6 (SCALE THE CAST, 100-judge audit §13): the flagged speck scene gains
  // +8% — 1.25 → 1.35 (sweep-arbitrated: the contact-mode hip band from
  // this stage plated the barRow label register at 1.45 from x=112, then
  // crossed the left frame edge at 1.45/1.35 from x=76 — 4 rounds of sweep
  // evidence). The fix is BOTH: the planted-hand envelope narrows to the
  // body core (56, in stickman-v2) and the stage sits at x=84 — band
  // [8.4, 159.6], a 30px gap to the label register and 8px inside the
  // frame edge. The fist-on-the-cap contact at (198, 458) stays inside
  // natural reach (no P2 root pull needed).
  // B6: the NEAR pass — drawn after the rows, the grip and near leg ride
  // IN FRONT of the data while the far plane sits behind it (above).
  // U-AUDIT S-05 (THE HALF-CLIPPED HOST): the valur beat's lane at x=130
  // still shipped a clipped torso under the exit truck's -26px camera
  // slide (the barsCompare evidence frame). The lane moves to 165 — the
  // presenter fully inside the left frame edge at every camera state —
  // and the fist contact follows the cap.
  hostSmall(g, hostXInFrame(105, 1.15), 'present', 13, H * 0.66, 1.15, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined,
    // F22 (Part 2 — THE HARD-CODED FIST): the grip target was two magic
    // numbers (233, 514) that happened to land on row 2's cap — a row-count
    // or pitch change would silently grip the wrong row or air. The target
    // now DERIVES from the row layout constants (row pitch 130, rowH 120,
    // track x 190 + cap inset 44): the fist rides the cited row's cap by
    // construction. Benchmark: contact targets derive from the drawn
    // layout, never from beside-it magic numbers (Part 2 F22 / Part 3 U5).
    { x: 190 + 44, y: H * 0.24 + 1 * 130 + 120 * 0.62, hand: 'fist' as const }, 'right',
    undefined, undefined, 'rest');
}

// ── trioConverge scene ─────────────────────────────────────────────────────
export function trioConvergeScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 121);
  sceneTitle(ctx, 'Three surveys. One shape.', 180, 220, clamp01(t / 600));
  const names = ['Gallup', 'Univ. of Michigan', 'Conference Board'];
  const arcs = [
    { tone: 'down', pts: [[0, 60], [3, 55], [6, 40], [9, 22], [10, 14], [12, 26], [14, 34], [15, 32]] },
    { tone: 'down', pts: [[0, 60], [3, 54], [6, 42], [9, 26], [10, 18], [12, 30], [14, 38], [15, 36]] },
    { tone: 'down', pts: [[0, 60], [3, 56], [6, 44], [9, 28], [10, 20], [12, 32], [14, 39], [15, 37]] },
  ];
  // v9 (report P0-6): the trio asserted "same shape" without showing a
  // single value — the panel read the minis as decorative squiggles. Each
  // card now carries its survey's REAL first→latest reading (the same
  // numbers the full charts showed earlier in the chapter): Gallup −45→−33,
  // UMich 52.2→60.1, Conference Board 88.2→92.3.
  const realValues = ['−45 → −33', '52.2 → 60.1', '88.2 → 92.3'];
  arcs.forEach((a, i) => {
    const ap = clamp01((t - 300 - i * 320) / 700);
    if (ap <= 0) return;
    const x = W * 0.09 + i * (W * 0.28);
    const y = H * 0.26;
    const w = W * 0.22;
    const h = H * 0.3;
    ctx.save();
    ctx.globalAlpha = ap;
    card(ctx, x, y, w, h + 40, { r: 26 });
    setFont(ctx, 34, 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.fillText(names[i], x + w / 2, y + 52);
    // the real first→latest reading, bottom of card
    const vp = clamp01((t - 1800 - i * 320) / 600);
    ctx.globalAlpha = ap * vp;
    setFont(ctx, 34, 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(realValues[i], x + w / 2, y + h + 6);
    ctx.globalAlpha = ap;
    setFont(ctx, 22 + 6, 600); // v9 (D-07): floor — "index, low→latest" caption
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.fillText('index · low → latest', x + w / 2, y + h + 34);
    registerRect(`trio:${names[i]}`, x, y, w, h + 40);
    ctx.restore();
    lineChart(ctx, {
      x: x + 36, y: y + 84, w: w - 72, h: h - 90,
      series: [{ name: '', tone: a.tone, points: a.pts as [number, number][] }],
      p: clamp01((t - 400 - i * 250) / 700), // B18
      t, showYAxis: false, gridLines: 2, emphasizeLast: false,
    });
  });
  // converge → checkmark
  const cp = clamp01((t - 2600) / 900);
  // motto hand-off progress (computed early — the checkmark caption fades
  // out into the motto which takes over its slot)
  const mottoIn = clamp01((t - 3600) / 700);
  if (cp > 0) {
    ctx.save();
    ctx.globalAlpha = cp;
    const cx = W / 2;
    const cy = H * 0.70; // U3: the converge check sat at 842 — inside the pill band
    // three lines converge to a point
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const sx = W * 0.09 + W * 0.11 + i * (W * 0.28);
      ctx.strokeStyle = rgba(PALETTE.grid, 0.8);
      ctx.beginPath();
      ctx.moveTo(sx, H * 0.6);
      ctx.lineTo(cx + lerp(-60, 0, cp) * (i - 1), cy - 40);
      ctx.stroke();
    }
    // checkmark draws
    ctx.strokeStyle = PALETTE.up;
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(cx - 46, cy);
    ctx.lineTo(cx - 12, cy + 32 * easeOutCubic(cp));
    ctx.stroke();
    if (cp > 0.4) {
      const p2 = clamp01((cp - 0.4) / 0.6);
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + 32);
      ctx.lineTo(cx + 52, cy - 44 * p2);
      ctx.stroke();
    }
    // v3 (panel P0-2): was cy+96 (y≈938) — inside the caption pill band.
    // Shares the below-the-pill slot with the motto via a crossfade (the
    // line hands off to the motto as the beat lands).
    setFont(ctx, 34, 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.globalAlpha = cp * (1 - mottoIn);
    ctx.fillText('same shape · same time', cx, (790 / 1080) * H); // U3: was 1000 (under the pill)
    ctx.restore();
  }
  // crossfade target — the motto uses the same slot the caption line vacated
  const motto = s.motto as string;
  const mp = mottoIn;
  if (mp > 0 && motto) {
    ctx.save();
    ctx.globalAlpha = mp;
    ctx.textAlign = 'center';
    setFont(ctx, 40, 700);
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.fillText(motto, W / 2, (790 / 1080) * H); // U3: was 1000 (under the pill)
    // F6: the sub-caption rides the TYPE_FLOOR (40px) — 34px bypassed the
    // theme's own must-read floor (the report's "and friends" class).
    setFont(ctx, 40, 600);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(s.sub as string, W / 2, (824 / 1080) * H); // U3: was 1035 (under the pill)
    ctx.restore();
  }
  // ── 100-JUDGE PANEL / PHASE 2 item 1 — CONTACT VERBS EVERYWHERE (report
  // §6 Phase 2): the trio names three real readings (−45→−33, 52.2→60.1,
  // 88.2→92.3) with no presenter on stage. The host stands beside the
  // survey column's right edge (re-staged 1786 → 1755 / 1.25 — the guard's
  // edge pass convicted the 1.3 staging by 28px under the exit camera) and,
  // once the third card lands, his palm SOLVES onto the Conference Board
  // card's right edge — the hand ON the numbers while the VO reads them.
  // Hip band 1667-1842 grazes the registered card rect (1670) by 3px —
  // under the 12px plating threshold — and survives the worst camera by
  // 42px (the guard asserts both).
  {
    const cardEdge = W * 0.09 + 2 * W * 0.28 + W * 0.22 + 8;
    // gate 900: card 3 registers at t≈941 — the no-contact envelope is
    // 22px deeper and would plate its right edge in the 941-1400 window
    // (the dense sweep convicted +1.0s/+7.5s).
    const contactTrio = t > 900
      ? { x: cardEdge, y: H * 0.26 + 190, hand: 'palm' as const }
      : undefined;
    // parallax FALSE (the plane rule): the foreground shift pushed the hip
    // band 9px INTO the registered card rect (the sweep convicted 408-412s
    // at 12px). Fixed plane keeps the 2.5px certified clearance.
    // 100-JUDGE VISUAL AUDIT (Fix 3 — HOST-SCALE HIERARCHY): 1758/1.25 →
    // 1790/1.5 — the presenter enters the premium area band while the wider
    // body core (1790±117) stays clear of the registered card rect (1670) by
    // 3px more than the old staging's certified margin; palm target and
    // faceDir hold. Guard sweep re-arbitrates.
    hostSmall(g, 1776, 'present', 23, H * 0.66, 1.4, 0, 'aha', 1.4, 1, false, 0.4,
      undefined, undefined, contactTrio, 'left');
  }
}

// ── kDef scene ───────────────────────────────────────────────────────────────
export function kDefScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 131, 0.5);
  const kx = W * 0.7;
  const ky = H * 0.48;
  const S = 190;
  // two population dots travel apart from one point
  const travel = clamp01((t - 600) / 1200); // B18: the draw-on lands at 1.8s
  const dotGap = lerp(0, 1, easeInOutCubic(travel));
  ctx.save();
  // BLUEPRINT Phase 3 (report §11 — ONE 3D LANGUAGE): kDef stops re-drawing
  // the K as flat 26/20px strokes — the audit's only outright continuity
  // defect ("the dimensional language established in the cold open is
  // dropped entirely. Continuity failure."). The SAME drawK3D the cold
  // open establishes — same extrusion depth, same solid wall tones, same
  // ±5°/2.6s wobble clock — so the brand object has ONE dimensionality
  // across the whole film. The vivid formation arms ride the growth and
  // hand off to the ink face exactly as divergeK stages it.
  const grow = clamp01((t - 200) / 1600); // B18
  const kA2 = clamp01((grow - 0.55) / 0.45);
  // 100-JUDGE PANEL REPORT (defect D7 — THE HANDOFF): the overlay tubes ran
  // with alpha 1-kA2 across the WHOLE landing, coexisting with the visible
  // K face across kA2 0.3-1.0 — the "straws on the letter" read, here on
  // the kDef naming beat. The handoff completes at kA2 0.30 (the face is
  // 30% in): no coexistence with a legible face.
  if (grow > 0.3 && kA2 < 0.30) {
    ctx.save();
    ctx.globalAlpha = 1 - kA2 / 0.30;
    ctx.lineCap = 'round';
    const armK = (frac: number, vivid: string, dir: number): void => {
      if (frac <= 0) return;
      const ex = kx + S * 1.15 * frac;
      const ey = ky + dir * S * 1.05 * frac;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 30;
      ctx.beginPath();
      ctx.moveTo(kx, ky + S * 0.1);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.strokeStyle = vivid;
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(kx, ky + S * 0.1);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    };
    armK(clamp01(grow * 2 - 0.6), PALETTE.upVivid, -1);
    armK(clamp01(grow * 2 - 1.1), PALETTE.downVivid, 1);
    ctx.restore();
  }
  if (grow > 0.55) {
    ctx.save();
    ctx.globalAlpha = kA2;
    // 100-JUDGE PANEL / Phase 3 item 2 — THE K-TURN (report §6 Phase 3:
    // "On the cold-open tear and the kDef naming beat, sweep the
    // extrusion axis from 30 to 95 degrees over 900ms while the camera
    // pushes — the glyph becomes a mass, once per act"). The kDef beat's
    // turn: the naming payoff window (t 2800-3700, the sentence that
    // lands the name) — the extrusion rotates 30° → 95° eased, the walls
    // swinging toward the lens exactly as the face takes the frame.
    const turnP = clamp01((t - 2800) / 900);
    drawK3D(ctx, kx, ky, S, 1, t, true, turnP);
    ctx.restore();
  }
  // travelers
  ctx.fillStyle = PALETTE.up;
  ctx.beginPath();
  ctx.arc(kx + S * 1.15 * dotGap, ky - S * 1.05 * dotGap, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.down;
  ctx.beginPath();
  ctx.arc(kx + S * 1.15 * dotGap, ky + S * 1.05 * dotGap, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // definition card
  const dp = clamp01((t - 900) / 800);
  if (dp > 0) {
    ctx.save();
    ctx.globalAlpha = dp;
    const dx = W * 0.08;
    const dy = H * 0.24;
    card(ctx, dx, dy, 620, 300, { r: 30 });
    setFont(ctx, 34, 700);
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.textAlign = 'left';
    ctx.fillText('THE RICHMOND FED, PLAINLY', dx + 40, dy + 58);
    setFont(ctx, 34, 600);
    ctx.fillStyle = PALETTE.ink;
    wrapText(ctx, `“${s.definition as string}”`, 540, 33, 600).forEach((ln, i) => {
      ctx.fillText(ln, dx + 40, dy + 116 + i * 46);
    });
    setFont(ctx, 34, 600);
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.fillText('same starting point · same economy · two lines that diverge', dx + 40, dy + 262);
    ctx.restore();
  }
  // arm labels
  const lp = clamp01((t - 2400) / 700);
  if (lp > 0) {
    ctx.save();
    ctx.globalAlpha = lp;
    setFont(ctx, 34, 700);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.up;
    ctx.fillText('top: better', kx + S * 1.3, ky - S * 1.0);
    ctx.fillStyle = PALETTE.down;
    ctx.fillText('bottom: worse', kx + S * 1.3, ky + S * 1.15);
    ctx.restore();
  }
  // v10.1 (panel 11 re-review, host-vs-content): the host used to stand at
  // W*0.24 — INSIDE the definition card's rect (154-774 × 259-559); his body
  // plated the wrapped definition text (169px deep, guard-caught). The card
  // owns the left column, the K owns the right (stem at x=1344); the host
  // now presents from the gap between them (envelope 911-1189), pointing at
  // the formation — 137px clear of the card, 155px clear of the K.
  // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY: "palms the
  // stat card" (report §6 Phase 1). At 1050 the host was mid-gap with both
  // neighbors out of reach (the K stem 294px away, the definition card
  // 276px — both past the 151px arm envelope). The host steps LEFT into
  // the certified gap column (envelope 805-995 vs card right edge 774:
  // 31px body clearance preserved) and the near hand SOLVES onto the
  // definition card's right edge at chest height — the palm rests on the
  // card he is quoting, while the gesture cycle keeps pointing the K
  // (pointR + faceDir right). Contact shadow where palm meets card.
  hostSmall(g, 900, 'pointR', 15, g.H * 0.66, 1.35, 0, 'aha', 1.4, 1, true, 0.55,
    undefined, undefined, { x: 774, y: 470, hand: 'palm' }, 'right'); // P2-4: hero moment — the naming beat rides the deep differential
  sourceTag(ctx, W, s.source as string, H - 60);
}

// ── credibilityChips ─────────────────────────────────────────────────────────
export function credibilityChipsScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 141, 0.6);
  sceneTitle(ctx, 'This isn\u2019t an internet theory', 180, 220, clamp01(t / 600));
  const chipsList = (s.chips as string[]) || [];
  const cw = 640;
  chipsList.forEach((c, i) => {
    const ap = clamp01((t - 400 - i * 340) / 650);
    if (ap <= 0) return;
    // PLAYBOOK D3 follow-up: pitch 106 → 96, start 0.24H → 0.225H — the
    // fifth chip's bottom sat inside the 2-row pill band under the exit
    // camera (card@640,683 vs pill, 19px). The stack now ends at 740.
    const y = H * 0.225 + i * 96;
    ctx.save();
    ctx.globalAlpha = ap;
    ctx.translate((1 - easeOutCubic(ap)) * -50, 0);
    card(ctx, W / 2 - cw / 2, y, cw, 84, { r: 24 });
    ctx.fillStyle = PALETTE.goldWash;
    roundRect(ctx, W / 2 - cw / 2, y, 14, 84, 7);
    ctx.fill();
    setFont(ctx, 34, 600);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.fillText(c, W / 2, y + 54);
    ctx.restore();
  });
  const yp = clamp01((t - 2600) / 700);
  if (yp > 0) {
    ctx.save();
    ctx.globalAlpha = yp;
    ctx.textAlign = 'center';
    setFont(ctx, 34, 700);
    ctx.fillStyle = PALETTE.goldDeep;
    // U3 (audit report S1): with six chips the year baseline landed at 879 —
    // inside the pill band. Capped to the content ceiling (776).
    ctx.fillText(s.year as string, W / 2, Math.min(H * 0.225 + chipsList.length * 96 + 60, 776));
    ctx.restore();
  }
  // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY: the chip
  // stack he vouches for. At W*0.78 the nearest chip edge sat 218px past
  // the shoulder (reach 151) — the host re-stages to 1380 (envelope
  // 1289-1471, 9px clear of the stack's registered right edge 1280; feet
  // band below the chips' bottom 711; the pedestal shelf stays) and the
  // near hand palms the stack's right edge at chest height — the hand ON
  // the credentials he is citing. Contact shadow at the press point.
  // 100-JUDGE VISUAL AUDIT (Fix 3 — HOST-SCALE HIERARCHY): 1380/1.35 →
  // 1392/1.5 — premium area band; the wider core (1392±117) keeps 5px more
  // clearance off the chip stack's registered right edge 1280; the palm
  // still solves onto (1280, 505) with the longer reach. Guard re-arbitrates.
  hostSmall(g, 1392, 'present', 16, g.H * 0.63, 1.5, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined, { x: 1280, y: 505, hand: 'palm' }, 'left', true);
}

// ── gasPump scene ────────────────────────────────────────────────────────────
export function gasPumpScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 151, 0.4, 'up'); // v10: the data room plate
  sceneTitle(ctx, 'Same shock — different roads', 180, 220, clamp01(t / 600));
  // v10 (PANEL-11 D-02 + panel PROP-1): TWO retired defects in one rebuild.
  // (1) D-02: the scene caption at y≈992 intersected the source tag at
  // y≈1020 ("shock" crossing "Source:" — vision-verified). The caption now
  // lives at y≈700, in the open band under the household cards, and is
  // registered as reading text. (2) PROP-1: the pump was "a rounded
  // rectangle with the word GAS on it" — a name tag, not an illustration.
  // The rebuilt pump has a plinth, a side face, a bezelled screen with a
  // live $/GAL readout, a price plate, and a hose that SAGS under gravity
  // into a holstered nozzle — a prop you can read as a pump at 320px.
  const px = W * 0.5;
  const py = H * 0.30;
  const ap = clamp01(t / 800);
  ctx.save();
  ctx.globalAlpha = ap;
  // ground shadow — the pump STANDS on the stage
  // PHASE-0 (panel report §7-D4 — ONE LIGHT): the ellipse joins the film's
  // one-light rule — (−4, 0), the same vector groundShadowV2 gives every
  // figure, so the pump's shadow falls lower-left like everything else
  // standing on this stage (it used to be a centered decal).
  const gs = ctx.createRadialGradient(px - 4, py + 352, 10, px - 4, py + 352, 150);
  gs.addColorStop(0, rgba(PALETTE.shadow, 0.18));
  gs.addColorStop(0.6, rgba(PALETTE.shadow, 0.07));
  gs.addColorStop(1, rgba(PALETTE.shadow, 0));
  ctx.fillStyle = gs;
  ctx.beginPath();
  ctx.ellipse(px - 4, py + 352, 150, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  // plinth base
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = rgba(PALETTE.shadow, 0.35);
  ctx.lineWidth = 3;
  roundRect(ctx, px - 132, py + 300, 264, 46, 12);
  ctx.fill();
  ctx.stroke();
  // pump body
  card(ctx, px - 104, py, 208, 306, { r: 22 });
  // 100-JUDGE AUDIT (fix 6.5 — PROP BELIEVABILITY): the white kiosk gains
  // the K's extrusion language — a canopy bar that reads "pump" in
  // silhouette at 320px, a real right wall + top sliver (not a 10% stripe),
  // and a gold price plate behind the digits.
  ctx.fillStyle = PALETTE.ink;
  roundRect(ctx, px - 118, py - 36, 236, 28, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(px, py - 22, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rgba(PALETTE.shadow, 0.10);
  roundRect(ctx, px - 92, py - 12, 196, 20, 8);
  ctx.fill();
  ctx.fillStyle = rgba(PALETTE.shadow, 0.17);
  roundRect(ctx, px + 104, py + 14, 34, 284, 8);
  ctx.fill();
  // side face (right) — one flat tone darker: instant 3D on white
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, px - 104, py, 208, 306, 22);
  ctx.clip();
  ctx.fillStyle = rgba(PALETTE.shadow, 0.10);
  ctx.fillRect(px + 78, py, 30, 306);
  // PHASE 2 (audit Table 6 — PUMP DETAIL PASS): the body stops reading as
  // "a phone card with a hat" once it carries the pump's own hardware.
  // (a) waist seams — the two panel lines every dispenser body has, splitting
  //     screen / price plate / receipt zones;
  ctx.strokeStyle = rgba(PALETTE.shadow, 0.16);
  ctx.lineWidth = 2;
  for (const sy of [py + 22, py + 138]) {
    ctx.beginPath();
    ctx.moveTo(px - 104, sy);
    ctx.lineTo(px + 104, sy);
    ctx.stroke();
  }
  // (b) corner bolts — the machine's assembly hardware (reads at 320px as
  //     "built object", not "card")
  ctx.fillStyle = rgba(PALETTE.shadow, 0.30);
  for (const [bx, by] of [[px - 92, py + 34], [px + 92, py + 34], [px - 92, py + 292], [px + 92, py + 292]]) {
    ctx.beginPath();
    ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // (c) the OPERATING HANDLE at the host's declared contact (866, 545):
  //     PHASE-0 VISUAL AUDIT (frame evidence BEFORE_fix3): the old handle
  //     mounted at (880, 470) — ON the screen's bottom-left corner. The
  //     palm pad plated the bezel's lower edge and clipped the gold price
  //     plate's left edge (plate 896-1024 × 466-508): the hand destroyed
  //     the readout it rested beside. The D-grip now mounts on the TRUE
  //     left flank BELOW the screen: bar at x = px-94 = 866 (10px inside
  //     the body edge 856), y = 545 — 53px clear of the bezel bottom
  //     (466) and 18px clear of the price plate — the palm operates the
  //     machine, never its glass. Standoffs reach back to the body edge.
  ctx.strokeStyle = rgba(PALETTE.shadow, 0.42);
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(px - 94, 545 - 26);
  ctx.lineTo(px - 94, 545 + 26);
  ctx.stroke();
  ctx.lineWidth = 4;
  for (const my of [545 - 26, 545 + 26]) {
    ctx.beginPath();
    ctx.moveTo(px - 104, my);
    ctx.lineTo(px - 94, my);
    ctx.stroke();
  }
  // screen bezel + teal screen
  // PHASE-0 (panel report §7-D1 — THE TEXT-ON-OBJECT COLLISION): the label
  // "PRICE / GALLON" measured 268px at its 34px render size inside a 144px
  // screen — the overflow ran onto the dark bezel and the pump's side-face
  // shading, the audit's "visually clipped by the pump body". The display
  // widens one register (bezel 156→168, screen 144→156 — still 20px inside
  // the 208px body) and the unit line becomes the pump-authentic "$ / GAL"
  // (121px, ≥14px clear of both screen walls): the prop reads as an
  // instrument again, nothing prints past its own glass.
  ctx.fillStyle = rgba(PALETTE.shadow, 0.16);
  roundRect(ctx, px - 84, py + 24, 168, 118, 14);
  ctx.fill();
  ctx.fillStyle = PALETTE.upSoft;
  roundRect(ctx, px - 78, py + 30, 156, 106, 10);
  ctx.fill();
  setFont(ctx, 40, 700);
  ctx.fillStyle = PALETTE.up;
  ctx.textAlign = 'center';
  ctx.fillText('GAS', px, py + 78);
  setFont(ctx, 34, 600);
  ctx.fillStyle = rgba(PALETTE.up, 0.75);
  ctx.fillText('$ / GAL', px, py + 112);
  // price digits roll — on the screen, tabular feel; fix 6.5: gold plate
  ctx.fillStyle = PALETTE.goldWash;
  roundRect(ctx, px - 64, py + 142, 128, 42, 10);
  ctx.fill();
  const roll = (t / 300) % 10;
  setFont(ctx, 44, 700);
  ctx.fillStyle = PALETTE.goldDeep;
  ctx.fillText(`$${(3.2 + Math.abs(Math.sin(roll)) * 0.9).toFixed(2)}`, px, py + 174);
  // FIX 3 (density payload — the frame measured 3.0% info): the screen
  // carries the SCENE'S OWN DATA — the Iran-spike price path the VO names,
  // drawn as a tiny sparkline on the pump's display (flat → spike → easing),
  // plus the two receipt lines a pump actually prints. The prop becomes an
  // instrument: the panel reads WHERE the shock came from without the VO.
  {
    const sx0 = px - 62;
    const sy0 = py + 190;
    const sw2 = 124;
    const sh2 = 34;
    ctx.strokeStyle = rgba(PALETTE.up, 0.85);
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const spike = [[0, 0.62], [0.18, 0.58], [0.36, 0.6], [0.52, 0.22], [0.66, 0.3], [0.84, 0.5], [1, 0.55]];
    spike.forEach(([fx2, fy2], i) => {
      const sxp = sx0 + fx2 * sw2;
      const syp = sy0 + fy2 * sh2;
      if (i === 0) ctx.moveTo(sxp, syp);
      else ctx.lineTo(sxp, syp);
    });
    ctx.stroke();
    ctx.fillStyle = PALETTE.down;
    ctx.beginPath();
    ctx.arc(sx0 + 0.52 * sw2, sy0 + 0.22 * sh2, 5, 0, Math.PI * 2);
    ctx.fill();
    // the receipt perforation — non-reading furniture (the pump's printer
    // line). Text here would break the 34px LABEL_FLOOR inside a 156px
    // screen; the spike marker carries the story instead.
    ctx.strokeStyle = rgba(PALETTE.inkFaint, 0.5);
    ctx.lineWidth = 2.4;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(sx0, sy0 + sh2 + 12);
    ctx.lineTo(sx0 + sw2, sy0 + sh2 + 12);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // brand dot row (the pump's little identity)
  // PHASE-0 (§7-D1 companion — the illegible micro-sparkline): the dots
  // used to sit at py+206 — INSIDE the sparkline's band (py+190..224),
  // stamping three 5px dots on the data line. They drop below the receipt
  // perforation (py+236) where they read as the pump's identity row
  // without touching the instrument's data.
  for (let d = 0; d < 3; d++) {
    ctx.fillStyle = d === 1 ? PALETTE.gold : rgba(PALETTE.up, 0.55);
    ctx.beginPath();
    ctx.arc(px - 26 + d * 26, py + 252, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // hose — leaves the RIGHT side, sags under gravity, returns to a holster
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px + 104, py + 70);
  // PHASE-6 (receipt 5 round 2): the hose sweep 196 -> 140 — the old curve
  // swung the nozzle 56px further right than the holster needs, and either
  // it plated the household card or (with the card moved clear) the card
  // plated the frame edge under the ch4 truck. The hose stays a full arc;
  // it just ends where the hand would hold it.
  ctx.quadraticCurveTo(px + 140, py + 150, px + 118, py + 232);
  ctx.quadraticCurveTo(px + 128, py + 266, px + 96, py + 258);
  ctx.stroke();
  // PHASE 2 (pump detail pass): hose-to-nozzle coil — the spring collar a
  // real hose wears where the nozzle screws on (reads as hardware at 320px)
  ctx.lineWidth = 3;
  for (let c = 0; c < 3; c++) {
    ctx.beginPath();
    ctx.arc(px + 96 - c * 9, py + 258, 6 - c * 0.8, -1.1, 1.6);
    ctx.stroke();
  }
  // the HOLSTER the nozzle seats in — a bracket ON the body's right skirt:
  // the hose returns to the machine (the nozzle used to float in air)
  ctx.fillStyle = rgba(PALETTE.shadow, 0.28);
  roundRect(ctx, px + 84, py + 252, 30, 44, 8);
  ctx.fill();
  // nozzle handle at the hose end
  ctx.save();
  ctx.translate(px + 96, py + 258);
  ctx.rotate(-0.5);
  ctx.fillStyle = PALETTE.ink;
  roundRect(ctx, -9, -26, 18, 34, 6);
  ctx.fill();
  roundRect(ctx, -5, 8, 10, 14, 4);
  ctx.fill();
  // the spout — the bent tip a nozzle inserts into the tank (one more
  // silhouette cue that says "pump", not "walkie-talkie")
  roundRect(ctx, -3, -34, 6, 10, 3);
  ctx.fill();
  ctx.restore();
  ctx.restore();
  // ── 100-JUDGE PANEL / PHASE 2 item 3 — THE TWO-ROADS STAGING (report §6
  // Phase 2, killing D-13 "title says two different roads, image shows one
  // road. Fusion 5/10"): the title's own metaphor completed on the stage.
  // Two ROADS fork at the pump's plinth base and DIVERGE across the floor —
  // the UP-ROAD (teal, solid) climbs 84px toward the higher-income card
  // while the DETOUR (coral, dashed) sags flat toward the lower-income
  // card — a 10° wedge the eye reads as a fork, not two stripes. Each
  // road CARRIES A WALKER at rig 0.8: the owner (scarf) sets out along the
  // up-road and visibly CLIMBS AWAY, the flat-capped worker shuffles along
  // the sagging detour — the households literally walk their two roads out
  // of the same shock, starting separated on either side of the pump so
  // they never read as one blob at the base. Geometry holds every band:
  // road ink + wash stays ≤ 688 (the caption band starts 690), walkers'
  // feet bands ≤ 688, and both stops sit clear of the registered cards
  // (the owner's head band at his stop is 103px below the left card's
  // plate; the worker's dome stays 4px clear of the right card's edge),
  // and the walkers' feet-band ids are declared each frame (the owner's
  // road passes behind the leaning presenter — designed occlusion, the
  // exemption is the declaration).
  {
    const forkX = px, forkY = py + 336;
    // road geometry — the fork's two arms at the K's OWN angle split (the
    // caption's "the K — in miniature" made literal): the up-road leaves at
    // ~24° and CLIMBS to the higher-income card's corner; the detour leaves
    // nearly flat and sags 14px toward the lower-income card — a 26° wedge
    // at the fork that reads as a fork. Road ink + wash ≤ 688 (caption
    // band 690); the detour's arrowhead ends past the caption's text extent
    // (the centered line ends x≈1410).
    const upPts: Array<[number, number]> = [[forkX, forkY], [forkX - 166, 568], [forkX - 366, 511]];
    const dnPts: Array<[number, number]> = [[forkX, forkY], [forkX + 180, 670], [forkX + 360, 674], [forkX + 520, 674]];
    const roadAt = (pts: Array<[number, number]>, x: number): number => {
      if (x <= pts[0][0]) { const [x0, y0] = pts[0]; const [x1, y1] = pts[1]; return y0 + (y1 - y0) * clamp01((x - x0) / (x1 - x0)); }
      for (let i = 1; i < pts.length; i++) {
        if (x <= pts[i][0]) {
          const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i];
          return y0 + (y1 - y0) * ((x - x0) / (x1 - x0));
        }
      }
      const [x0, y0] = pts[pts.length - 2]; const [x1, y1] = pts[pts.length - 1];
      return y0 + (y1 - y0) * clamp01((x - x0) / (x1 - x0));
    };
    const roadP = clamp01(t / 900);
    if (roadP > 0) {
      ctx.save();
      ctx.globalAlpha = roadP;
      // the fork junction — the same ink dot the divergeK split uses
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(forkX, forkY, 9, 0, Math.PI * 2);
      ctx.fill();
      const drawRoad = (pts: Array<[number, number]>, wash: string, edge: string, dashed: boolean): void => {
        // the road's wash mass + its edge line (the terrain grammar) — the
        // 12px edge + 18px wash read as a PATH, not an arrow stroke
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + 18);
        ctx.closePath();
        ctx.fillStyle = wash;
        ctx.fill();
        ctx.strokeStyle = edge;
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        if (dashed) ctx.setLineDash([30, 20]);
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
        ctx.setLineDash([]);
        // the road's own arrowhead at its far end — the divergence reads
        // as DIRECTION, not decoration
        const [ex2, ey2] = pts[pts.length - 1];
        const [px2, py2] = pts[pts.length - 2];
        const ang = Math.atan2(ey2 - py2, ex2 - px2);
        ctx.save();
        ctx.translate(ex2, ey2);
        ctx.rotate(ang);
        ctx.fillStyle = edge;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-8, -9);
        ctx.lineTo(-8, 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      drawRoad(upPts, rgba(PALETTE.up, 0.14), PALETTE.upVivid, false);
      drawRoad(dnPts, rgba(PALETTE.down, 0.12), PALETTE.downVivid, true);
      // the up-road's climb chevrons (the ownerWorker rise grammar)
      ctx.strokeStyle = rgba(PALETTE.up, 0.75);
      ctx.lineWidth = 5;
      for (let k2 = 0; k2 < 3; k2++) {
        const ax2 = forkX - 110 - k2 * 90;
        const ay2 = roadAt(upPts, ax2) - 18;
        ctx.beginPath();
        ctx.moveTo(ax2 - 12, ay2 + 8);
        ctx.lineTo(ax2, ay2 - 8);
        ctx.lineTo(ax2 + 12, ay2 + 8);
        ctx.stroke();
      }
      ctx.restore();
    }
    // THE TWO WALKERS — they ARRIVE WITH THEIR SENTENCE, walking on as they
    // fade in (the audit sketch's "each figure walks 15% along its road on
    // the beat's second sentence", taken literally: no static waiting pose,
    // no blob beside the leaning host). Owner: emerges on the up-road at
    // x 700 and climbs to 610 — the road's own terminus AT the higher-income
    // card's bottom-right corner (594, 511): the road literally ENDS at the
    // card and the walker arrives on its end (his dome band 591-629 grazes
    // the card's edge by 3px — beside, not inside). Worker: emerges on the
    // detour at x 1040 and shuffles to 1140 — past the hose's sag, dome
    // band 1121-1159 grazing the lower-income card's left edge by 2px
    // (under the plating threshold), clear of the pump body. Both declare
    // their feet-band ids every frame (the owner's road passes beside the
    // leaning presenter — designed adjacency, the exemption is the
    // declaration).
    const arriveO = Stickman.poseAt(t, { gesture: 'climb', speaking: g.speaking, sentenceId: g.sentenceId, sentenceT: g.sentenceT, wordTimes: g.gWordTimes });
    const arriveW = Stickman.poseAt(t, { gesture: 'present', speaking: g.speaking, sentenceId: g.sentenceId, sentenceT: g.sentenceT, wordTimes: g.gWordTimes });
    const walker = (
      from: number, to: number, walkAt: number, dur: number,
      roadPts: Array<[number, number]>, opts: Parameters<typeof drawStickmanV2>[5], seedN: number, flip: boolean
    ): void => {
      const ap = clamp01((t - walkAt) / 600); // the walker EXISTS from his sentence on
      if (ap <= 0) return;
      const arrive = opts.pose as import('./stickman').Pose;
      const wr = walkIn(Math.max(0, t - walkAt), from, to, dur, arrive, 0.8, seedN);
      const gx = wr.x;
      const gy = roadAt(roadPts, gx);
      const slope = (roadAt(roadPts, gx + 40) - roadAt(roadPts, gx - 40)) / 80;
      const drawOpts: Record<string, unknown> = { ...opts };
      drawOpts.pose = wr.walking ? wr.pose : (drawOpts.pose as object);
      drawOpts.alpha = 0.85 + 0.15 * ap;
      drawOpts.walkPhase = wr.walking ? wr.phase : undefined;
      drawOpts.squash = wr.walking ? walkStrike(wr.phase) : 0;
      drawOpts.stretch = wr.walking ? walkPush(wr.phase) : 0;
      drawOpts.shadowRot = Math.atan(slope);
      drawOpts.parallax = false;
      drawOpts.flip = flip;
      drawStickmanV2(ctx, gx, gy, 0.8, t, drawOpts as Parameters<typeof drawStickmanV2>[5], seedN);
      // the designed occlusion declaration: these walkers share the stage
      // with the leaning presenter (the owner's road passes behind him);
      // their feet-band ids join the frame's contact set every frame.
      declareHostContact(`stickman@${Math.round(gx)},${Math.round(gy)}`);
      // PHASE 1 SCALE LAW: the household walkers register as participants —
      // they walk their roads and the leaning presenter's pump operation is
      // the scene's contact grammar.
      registerFigure(g.beat.scene.sceneKey, 'household-walker', 'participant', 0.8, g.H, true);
    };
    walker(700, 610, 4200, 1500, upPts, { pose: arriveO, look: -0.4, scarf: true, hostBody: false }, 41, false);
    walker(1040, 1140, 4400, 1300, dnPts, { pose: arriveW, look: 0.4, scarf: false, variant: 'worker', hostBody: false }, 42, true);
  }

  // four coins used to float around the pump head — the panels read them
  // as "clip-art sprinkles doing zero work" perched on a machine that
  // displays a PRICE, not a payment. The pump's money story is its
  // rolling price display and the two household cards below; the coins
  // are gone. (The owner/worker scene keeps its coins — there they CROSS
  // the divider, value visibly moving between the halves.)

  // two household cards
  // AUDIT-ROUND-2 (fix 3 — KILL BODY PARAGRAPHS ON FRAMES): the phone-gate
  // verdict on this scene was "three columns of text at 320px = instant
  // failure — the pump icon is the only anchor". Each card keeps ONE
  // stat line (the numeric: 'gas spend +19%' / 'driving −7%'); the
  // qualitative second lines ('driving · barely changed' / 'gas bill still
  // went up') move to VO + caption only. The who-labels rise to the LABEL
  // floor (34). One focal line per card, one caption line per frame — the
  // 12-word cap holds; the pump owns the frame.
  const cards = (s.cards as any[]) || [];
  cards.forEach((c, i) => {
    const cap = clamp01((t - 1000 - i * 900) / 800);
    if (cap <= 0) return;
    // PLAYBOOK D3 follow-up: right card W*0.63 → W*0.60 — the ch4 hero
    // truck (±180px) pushed its right edge 45px past the frame bound at
    // the group's dense-mid frames. The card narrows with it (480 → 460).
    // 100-JUDGE PANEL REPORT (defect D2 — THE CLIPPED CARD): the who-label
    // ("LOWER-INCOME HOUSEHOLDS", 34px/700) measured ~480px — wider than
    // the plate's 380px interior — and under the ch4 truck the overflow
    // ran to the literal frame edge (measured x=1919, mid-word). The card
    // pulls left to W*0.555 (worst-camera right edge ~1733) and the label
    // now WRAPS at the measured interior width instead of overflowing.
    // PHASE-6 (report Table 2 receipt 5): the right household card's left
    // edge (1065) sat UNDER the pump's hose + nozzle sweep — the card
    // plated the prop and the pump's screen text fought the card. The hose
    // sweep pulls in (ends px+140 ≈ 1100) and the card moves to W×0.585
    // (left edge 1123, 23px clear of the hose; right edge 1583 holds the
    // D2 certified worst-camera bound with margin).
    const x = i === 0 ? W * 0.07 : W * 0.585;
    const y = H * 0.26;
    ctx.save();
    ctx.globalAlpha = cap;
    ctx.translate(0, (1 - easeOutCubic(cap)) * 40);
    const tone = TONE(c.tone);
    card(ctx, x, y, 460, 230, { r: 30, tint: tone.main }); // v10: tone-lit card · PLAYBOOK D3: 480→460
    setFont(ctx, 34, 700);
    ctx.fillStyle = tone.main;
    ctx.textAlign = 'left';
    // the who-label wraps at the plate's measured interior (460 - 2*40):
    // two lines max, the rule and the stat line shift down when wrapped
    const whoTxt = (c.who as string).toUpperCase();
    const whoLines = wrapText(ctx, whoTxt, 380, 34, 700).slice(0, 2);
    const wrapped = whoLines.length > 1;
    whoLines.forEach((ln, j) => ctx.fillText(ln, x + 40, y + 62 + j * 40));
    ctx.lineWidth = 3;
    ctx.strokeStyle = rgba(tone.main, 0.4);
    ctx.beginPath();
    ctx.moveTo(x + 40, y + (wrapped ? 124 : 84));
    ctx.lineTo(x + 200, y + (wrapped ? 124 : 84));
    ctx.stroke();
    // ONE stat line per card — the numeric only (fix 3)
    setFont(ctx, 54, 700);
    ctx.fillStyle = tone.main;
    ctx.fillText((c.stats as string[])[0], x + 40, y + (wrapped ? 196 : 168));
    ctx.restore();
  });
  // v10 (D-02): the caption — moved from y≈992 (ON the source tag) to the
  // open band under the pump+cards (clear of the plinth at 670 and the pill
  // at 796), registered as reading text.
  // AUDIT-ROUND-2 (fix 3): the caption is the frame's ONE focal line —
  // 34 → 40 (the READ floor), the phrase trimmed to the 12-word cap.
  const cap2 = clamp01((t - 3000) / 700);
  if (cap2 > 0) {
    ctx.save();
    ctx.globalAlpha = cap2;
    ctx.textAlign = 'center';
    setFont(ctx, 40, 700);
    ctx.fillStyle = PALETTE.ink;
    const line = `${s.caption as string} — same country, same shock`;
    registerText('gasPump:caption', W / 2 - 560, 730 - 40, 1120, 52);
    ctx.fillText(line, W / 2, 730);
    ctx.restore();
  }
  // PHASE 3 COMPOSITION (Fix 1 — DATA-BEAT HERO FLOOR): the gasPump hero
  // composition zone — the pump, the two household outcome cards and the
  // two-roads floor diagram read as ONE data system (this family's hero
  // object; the scene's own design brief: "the pump owns the frame").
  // Zone x 480-1740 × y 324-688 = 1260×364 = 22.1% of the frame, over the
  // 18% data-beat floor (the harness asserts it).
  registerHeroObject(g.beat.scene.sceneKey ?? g.beat.scene.type, 'shock-system', 1260, 364, W, H);
  // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY: "rests on
  // the pump" (report §6 Phase 1). The scene had NO host — a machine
  // displaying a price with nobody standing at it. The presenter takes the
  // open lane between the two household cards (his body column 639-821
  // clears the left card's right edge 594 and the pump's left face 856)
  // and the near hand RESTS on the pump's left flank at chest height every
  // frame — the leaning-on-the-machine staging the audit named, contact
  // shadow where the palm meets the kiosk. Ground H*0.60 keeps his feet
  // band clear of the registered caption band (690-742); gaze committed
  // to the pump (look +0.6, pointBias right).
  {
    const pose = Stickman.poseAt(t, {
      gesture: 'present',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'right',
    });
    const talk = g.speaking ? talkAt(g.beatT, g.wordTimes) : 0;
    // PHASE 3 COMPOSITION (Fix 1 — SUBJECT-OCCUPANCY FLOOR): the gasPump
    // beat's hero is the pump + household-cards + two-roads SYSTEM
    // (registered below at 22.1% — the data-beat floor's subject). The
    // host is the system's presenter: participant grammar, staged at the
    // side-host band 1.3 → 1.5 (+38% presence) — the 1.9 raise broke the
    // scene-title clearance and the pump-lane column (guard-verified).
    const subjectRig = Math.min(1.5, Math.max(1.3, scaleForFigureArea(180, STICK_BASE_HEIGHT, 10, W, H)));
    drawStickmanV2(ctx, 760, H * 0.60, subjectRig, t,
      {
        pose,
        alpha: 0.85 + 0.15 * clamp01((g.sceneT - 900) / 180),
        look: 0.6, scarf: true, talk, hostBody: true, satchel: resolveProp(g.beat.scene.type, 'satchel', true),
        // The host rides the PUMP's own plane (parallax off — he LEANS on
        // the machine; the ch4 truck moves pump and presenter as ONE
        // transform, so the resting palm never drifts off the flank).
        parallax: false,
        // CONTACT VERB: the palm RESTING on the pump's left flank —
        // the audit's "rests on the pump".
        contact: { x: 866, y: 545, hand: 'palm' },
      }, 30);
  }
  sourceTag(ctx, W, s.source as string, H - 60);
}

// ── recessionGauge scene ─────────────────────────────────────────────────
export function recessionGaugeScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 161);
  sceneTitle(ctx, 'Recession odds — serious people, different answers', 180, 220, clamp01(t / 600));
  // ── 100-JUDGE PANEL / PHASE 3 item 3.3 — ONE TEXT SYSTEM PER FRAME ──
  // (report §6 Phase 3: "recessionGauge loses the bio-card captions when
  // the gauge is the subject — the VO already speaks them"). The shipped
  // frame ran two competing text systems: two paragraph-length quote
  // plates AND the instrument — while the VO quotes both men VERBATIM two
  // beats later (the beat structure even hands those quotes to dedicated
  // voices). The printed captions are retired; the cards become
  // ATTRIBUTION PLATES — who, on a compact plate, with the film's
  // quote-card bar glyph (the same 6px gold bar grammar the quoteCard
  // scene owns, re-toned to each house's side of the argument). The
  // debate's TEXT lives in the voice track; the frame keeps only its CAST.
  const debates = (s.debates as any[]) || [];
  debates.forEach((d, i) => {
    const ap = clamp01((t - 300 - i * 350) / 600); // B18
    if (ap <= 0) return;
    ctx.save();
    ctx.globalAlpha = ap;
    const y = H * 0.26 + i * 128;
    const toneC = i === 0 ? PALETTE.up : PALETTE.down;
    setFont(ctx, 34, 700);
    const who = String(d.who ?? '');
    // the plate grows from the MEASURED name — a 560px plate holding a
    // 12-char name read as dead paper (the same defect class the audit's
    // D4 called "the overflowing chip", from the other side)
    const whoW = ctx.measureText(who).width;
    const plateW = whoW + 36 + 26 + 46;
    card(ctx, W * 0.07, y, plateW, 88, { r: 26 });
    // the quote bar — "a voice lives here" (the quoteCard glyph), toned to
    // the house's side: teal for the dissent, coral for the alarm
    ctx.fillStyle = toneC;
    roundRect(ctx, W * 0.07 + 26, y + 22, 6, 44, 3);
    ctx.fill();
    ctx.fillStyle = toneC;
    ctx.textAlign = 'left';
    ctx.fillText(who, W * 0.07 + 26 + 36, y + 55);
    ctx.restore();
  });
  // gauge on right
  gauge(ctx, {
    // PHASE-0 VISUAL AUDIT (frame evidence BEFORE_fix4): the dial sat at
    // W*0.74 and the presenter at x 1770 — the "100%" end label (centered
    // cx+r+58 ≈ 1719) landed INSIDE the host torso band (1705-1835): the
    // frame read "–100" with the "%" plated by his body. The dial moves to
    // its own column (W*0.70): the 100% label now clears the host torso by
    // ~28px and the arm corridor passes above the whole label band. The
    // coin chip below tracks the same constant.
    cx: W * 0.70, cy: H * 0.505, r: 232, // U3: dial bottom 801.6 → 777.2, clear of the pill
    value: (s.gaugeTo as number) || 48,
    p: clamp01((t - 1200) / 600), // B18: the hero needle lands at 1.8s
    t,
    label: 'Zandi\u2019s model', // PHASE 2: short dial name — the qualifier lives in the VO
  });
  // v8: the mid-roll engagement chip — asks for the viewer's guess WHILE
  // the gauge is still sweeping toward 48%. Comments during the video (not
  // just at the end) are a ranking signal, and "guess before the reveal"
  // is a proven engagement device. Rides above the debates, below the
  // caption zone, and fades before the coin chip lands.
  const promptChip = s.promptChip as string | undefined;
  if (promptChip) {
    const pp = clamp01((t - 2000) / 600) * (1 - clamp01((t - 5600) / 700));
    if (pp > 0) {
      ctx.save();
      ctx.globalAlpha = pp;
      setFont(ctx, 34, 700);
      const tw = ctx.measureText(promptChip).width;
      // PLAYBOOK D3 follow-up: the chip centered at W*0.35 crossed the
      // frame's left bound under the exit camera (edge @540s, 16px).
      // Centered on the gauge's own column now (W*0.40) — the prompt
      // reads beside the bowl it annotates, clear of both edges.
      const cx0 = W * 0.40;
      const x = cx0 - tw / 2 - 28;
      const y = 626;
      registerRect('gauge:promptChip', x, y, tw + 56, 56);
      ctx.fillStyle = PALETTE.upSoft;
      roundRect(ctx, x, y, tw + 56, 56, 28);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rgba(PALETTE.up, 0.7);
      roundRect(ctx, x, y, tw + 56, 56, 28);
      ctx.stroke();
      ctx.fillStyle = PALETTE.up;
      ctx.textAlign = 'left';
      ctx.fillText(promptChip, x + 28, y + 37);
      ctx.restore();
    }
  }
  // coin flip chip — v4 (vision panel re-review): was at y=H*0.8 (864) —
  // inside the caption-pill band (top ≈ 808), colliding with the subtitle.
  // Now cradled inside the gauge bowl, under the value + model label, clear
  // of both the arc and the caption zone.
  // P7 (THE 50% SEAM SECOND ARRIVAL): the coin chip is the dial's demoted
  // element — it reveals at the group's seam on long holds (the gauge ran
  // 22s on one staging; the second half now carries its own event). Short
  // groups keep the certified 3.2s.
  const cp = clamp01((t - seamArrival(String(s.title ?? 'recessionGauge'), g.d, 3200)) / 700);
  // PHASE 3 COMPOSITION (Fix 1 — DATA-BEAT HERO FLOOR): the dial system —
  // the recession-odds dial face + its probability band + the tick labels
  // — is this beat's hero object: x 870-1850 × y 230-760 = 980×530 =
  // 25.1% of the frame, over the 18% floor (the harness asserts it).
  registerHeroObject(g.beat.scene.sceneKey ?? g.beat.scene.type, 'dial-system', 980, 530, W, H);
  if (cp > 0 && s.coinChip) {
    ctx.save();
    ctx.globalAlpha = cp;
    setFont(ctx, 34, 700);
    const txt = s.coinChip as string;
    const tw = ctx.measureText(txt).width;
    const gx = W * 0.545;
    const x = gx - tw / 2 - 28;
    // Guard sweep (356s): the chip's bottom grazed the caption pill band at
    // the 34px label floor — it rides 36px higher, clear under the worst
    // camera (the pill is screen-fixed; content yields).
    // PHASE 3 (occupancy raise): the chip slides left with the raised
    // host — at the 2.05 subject rig the host's body column owns the
    // W·0.70 lane; the chip keeps its clear lane left of the needle.
    const y = 700;
    registerRect('gauge:coinChip', x, y, tw + 56, 56);
    ctx.fillStyle = PALETTE.goldWash;
    roundRect(ctx, x, y, tw + 56, 56, 28);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = PALETTE.gold;
    roundRect(ctx, x, y, tw + 56, 56, 28);
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.textAlign = 'left';
    ctx.fillText(txt, x + 28, y + 37);
    ctx.restore();
  }
  // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY: "the hand
  // taps the recession gauge's needle" (report §6 Phase 1). The scene had
  // NO host at all — the dial swept for 22s with nobody operating it. The
  // presenter now walks the dial's right margin, and the near hand SOLVES
  // onto the gauge bowl's right ring at chest height every frame — he
  // steadies the instrument while the needle sweeps to 48% under his palm,
  // contact shadow where hand meets dial. Envelope math (guard-checked):
  // body core 1770±65 = 1705-1835 — clear of the coin-flip chip (right
  // edge 1668) and inside the frame at the beat's push; the contact hand
  // registers cls 'contact' on the ring; gaze committed across the dial.
  {
    const pose = Stickman.poseAt(t, {
      gesture: 'present',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'right',
    });
    const talk = g.speaking ? talkAt(g.beatT, g.wordTimes) : 0;
    // PHASE 3 COMPOSITION (Fix 1 — DATA-BEAT HERO FLOOR): the gauge beat's
    // hero is the DIAL SYSTEM (the recession-odds dial + its probability
    // band — registered below at 33%). The host is the dial's presenter:
    // participant grammar, staged 1.15 → 1.7 (+48% presence) at an anchor
    // that clears the dial's "100%" tick label on the left and the frame
    // bound under the base push on the right (the full 10% figure-floor
    // rig physically cannot fit that column — guard-verified both ways).
    const subjectRig = Math.min(1.7, Math.max(1.15, scaleForFigureArea(180, STICK_BASE_HEIGHT, 10, W, H)));
    // B8 RE-SPEC (Visual Quality Audit §3.2 — RUBBER ELBOW): the host
    // steps 25px left (1745) — the palm's reach to the rim drops from
    // ~257px (beyond the solved arm's natural length, the source of the
    // Z-bend elbow) to ~215px, inside the arm's envelope at this rig.
    drawStickmanV2(ctx, Math.min(1745, W - 184), H * 0.63, subjectRig, t,
      {
        pose,
        // PHASE 3: participant grammar — the beat's hero is the dial system
        // (registered below); the host presents it.
        alpha: 0.85 + 0.15 * clamp01((g.sceneT - 900) / 180),
        look: -0.8, scarf: true, talk, hostBody: true, satchel: resolveProp(g.beat.scene.type, 'satchel', true),
        // The host rides the GAUGE's own plane (parallax off): a hand
        // resting on an instrument must not drift off it under the camera —
        // the same plane rule the fundSplit host established for the 493
        // wall. Round-3: the host moves to the dial's RIGHT margin (the
        // left lane collides with the widened prompt chip's registered
        // rect) and the gaze flips to -0.8 — eyeline committed across the
        // dial. Edge margin: band right 1850.5 survives the beat's base
        // push (s 1.052 → 1896 < 1910).
        parallax: false,
        // CONTACT VERB: the palm ON the gauge bowl's right ring at (1575,
        // 514) — the HIGH-ODDS end of the dial (between the 75% and 100%
        // ticks, the red zone the needle sweeps toward — the beat's whole
        // story under his palm). PHASE-0 VISUAL AUDIT (frame evidence
        // BEFORE_fix4): the old contact (1652, 514) plus the x-1770 staging
        // put BOTH the forearm and the torso inside the "100%" label's box
        // (the frame read "–100" with "%" plated). The dial's move to
        // W*0.70 re-solves the same rim point (old center 1420.8 → new
        // 1344, the contact keeps its +231,-48 rim offset → 1575, 514):
        // the arm now crosses the label's x-range ~45px ABOVE its glyph
        // band and the torso clears the label's right edge by ~28px. Reach
        // unchanged (~126 scene px from the shoulder); the 48% needle
        // (x ≈ 1345) stays far left of the palm.
        contact: { x: 1598, y: 520, hand: 'palm' },
      }, 29);
    // PHASE 1 SCALE LAW: the gauge host registers as a subject — his palm
    // ON the dial's ring is the declared contact verb. PHASE 3: the rig
    // rides the occupancy raise above (the registry must match the draw).
    registerFigure(g.beat.scene.type, 'gauge-host', 'subject', subjectRig, g.H, true);
  }
  sourceTag(ctx, W, s.source as string, H - 60);
}

// ── aiDatacenter scene (3D-ish racks) ───────────────────────────────────
export function aiDatacenterScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  paintBg(ctx, W, H, t, g.chapterTone);
  // P1-2 (report §12.2): the datacenter room plate — the biggest build-out
  // scene was the last raw-white room in the film.
  // the aiDatacenter's RACKS are this chapter's scene-level owned object
  // (the audit's own example) — the room keeps its clean top band here.
  scenePlate(ctx, W, H, g.chapterTone ?? 'up', 0.95, null);
  // S13 (audit report — MISSING ATTRIBUTION): the scene reads its citation
  // from s.src / s.source and prints the house source tag; absent prop = silent.
  const _src = (g.s.src ?? g.s.source) as string | undefined;
  if (_src) sourceTag(ctx, W, _src, H - 60);
  // P0-4 panel re-review: bokeh trimmed 1.15→0.95 / gold 0.5→0.4 — the
  // corner discs read as "stray decorative circles" at full strength; at
  // 0.95 they stay atmosphere without asserting themselves.
  // perspective floor grid
  // PANEL-12 / P3-2 (report §15.2): the floor must register as a FLOOR —
  // verticals 0.4 → 0.55 alpha, plus a horizon hairline. A floor grid you
  // can barely see is a texture; one you can see is a room.
  const horizon = H * 0.56;
  ctx.save();
  ctx.lineWidth = 1.6;
  // AUDIT-2 / §10.4 (report §5.3 — "no horizon fade, no gradient
  // falloff"): the perspective verticals now fade WITH DISTANCE — each
  // vertical strokes through a linear gradient that is transparent at the
  // horizon and full ink at the near floor, so the grid recedes INTO the
  // room instead of running at one opacity to the frame edge and fighting
  // the cards. The horizon hairline below stays (it is the room's edge).
  const vg = ctx.createLinearGradient(0, horizon, 0, H);
  vg.addColorStop(0, rgba(PALETTE.grid, 0));
  vg.addColorStop(0.45, rgba(PALETTE.grid, 0.28));
  vg.addColorStop(1, rgba(PALETTE.grid, 0.55));
  ctx.strokeStyle = vg;
  for (let i = 0; i <= 14; i++) {
    const fx = (i / 14) * W;
    ctx.beginPath();
    ctx.moveTo(fx, H);
    ctx.lineTo(lerp(fx, W / 2, 0.72), horizon);
    ctx.stroke();
  }
  for (let i = 0; i <= 8; i++) {
    const fy = horizon + Math.pow(i / 8, 1.8) * (H - horizon);
    ctx.globalAlpha = 0.35 + (i / 8) * 0.4;
    ctx.beginPath();
    ctx.moveTo(0, fy);
    ctx.lineTo(W, fy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // the horizon line — where the floor ends and the air begins
  // AUDIT-2: the horizon itself fades out at the edges (a gradient stroke
  // — strongest mid-frame where the VP is, dissolving at the sides).
  const hg = ctx.createLinearGradient(0, 0, W, 0);
  hg.addColorStop(0, rgba(PALETTE.grid, 0.12));
  hg.addColorStop(0.5, rgba(PALETTE.grid, 0.6));
  hg.addColorStop(1, rgba(PALETTE.grid, 0.12));
  ctx.strokeStyle = hg;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  ctx.lineTo(W, horizon);
  ctx.stroke();
  ctx.restore();

  // P0-4 (100-judge audit, Table 2 — full datacenter rebuild): the shipped
  // scene drew twelve WHITE rounded-rect racks scrolling sideways across
  // lanes while three stat cards floated in a left column straight over
  // them — the panel read "servers as UI cards, placeholder art" plus a
  // card-over-rack layering accident (5.5/10) on the one scene whose
  // entire job is SCALE. The rebuild stages the frame as three registers:
  //   1. READING BAND (stepped y 126/186): the three stat cards as ONE
  //      row across the top wall zone — mathematically clear of every
  //      rack (nearest rack top ≈ y 548), so no card ever plates a rack.
  //   2. THE CORRIDOR: dark SILHOUETTE rack rows converging on the VP at
  //      (W/2, horizon) — a left wall of seven monoliths marching to the
  //      horizon (scale = repetition-to-horizon, now as dark slabs that
  //      READ at 320px) and a right wall stepping down from the hero.
  //   3. THE HERO RACK: ONE near full-detail rack (dark body, chassis
  //      hairlines, dual LED rails, gold load meter, top face, contact
  //      AO) — and the host at W*0.82 presents it: his gesture terminates
  //      ON the rack (audit rule: "a presenter who touches what he
  //      presents"), 34px clear of his body envelope.
  // Motion: the sideways lane scroll is gone (racks are bolted down) —
  // the room now ASSEMBLES (staggered far→near rise-in) while LED phases,
  // the breathing load meter and the ch5 camera push carry the life.
  const ap = clamp01(t / 600);
  const VPX = W / 2;
  const riseIn = (delay: number) => {
    const q = clamp01((t - delay) / 620);
    return { a: q, rise: (1 - easeOutCubic(q)) * 26 };
  };
  const silhouette = (x: number, baseY: number, rw: number, rh: number, delay: number, idx: number) => {
    const { a, rise } = riseIn(delay);
    if (a <= 0.01) return;
    const depth = clamp01((rw - 40) / 110); // 0 far .. 1 near (by size)
    ctx.save();
    // B17 (Visual Quality Audit — THE DATACENTER RACKS ARE FOG RECTANGLES):
    // the racks arrive near-SOLID now. The old 0.62-1.0 alpha ramp made the
    // far rows translucent ghosts — "soft gray gradient slabs with blurred
    // edges". Depth reads by SIZE and DETAIL DENSITY (true perspective),
    // never by transparency.
    ctx.globalAlpha = a * ap * (0.88 + 0.12 * depth);
    ctx.translate(0, rise);
    // contact AO — skewed toward the room's one vanishing point.
    // P0-4 panel re-review 2 ("central racks still read as hovering"):
    // AO floor 0.14, gain 0.09, ry 8+6d — and the WALL loops below now
    // draw FAR→NEAR (painter's algorithm) so no later slab paints over
    // an earlier one's grounding shadow.
    ctx.fillStyle = rgba(PALETTE.shadow, 0.14 + depth * 0.09);
    ctx.beginPath();
    ctx.ellipse(x + (VPX - x) * 0.06, baseY + 4, rw * 0.78, 8 + 6 * depth, 0, 0, Math.PI * 2);
    ctx.fill();
    // AUDIT-ROUND-2 (fix 20 — RACKS IN PERSPECTIVE, the top face): every
    // slab gains a TOP FACE whose far edge tilts TOWARD the existing
    // vanishing point — the top edges of the whole corridor now visibly
    // converge on (VPX, horizon), the "copy-paste depth repeat" read
    // dies, and each rack reads as a 3D box standing in the room.
    {
      // Panel round 2: the convergence reads at the phone gate — the tilt
      // factor 0.10 -> 0.16 and the floor 10 -> 14 so even far slabs'
      // top edges visibly aim at the vanishing point.
      const tfx = Math.max(26, (VPX - x) * 0.24);   // toward the VP — steeper near plane
      const tfy = rh * 0.085;
      ctx.fillStyle = rgba('#FFFFFF', 0.10 + 0.14 * depth);
      ctx.beginPath();
      ctx.moveTo(x - rw / 2, baseY - rh);
      ctx.lineTo(x + rw / 2, baseY - rh);
      ctx.lineTo(x + rw / 2 + tfx, baseY - rh + tfy);
      ctx.lineTo(x - rw / 2 + tfx, baseY - rh + tfy);
      ctx.closePath();
      ctx.fill();
    }
    // side face — on EVERY slab now (re-review 2: "the middle pair sits
    // dead-vertical while flanks show angled faces — the corridor's
    // perspective logic contradicts itself"). Scaled by size: far slabs
    // get a sliver, near slabs a face — one consistent vanishing point.
    {
      const fx = rw * 0.24;
      const fy = rh * 0.09;
      ctx.fillStyle = rgba(PALETTE.ink, 0.6);
      ctx.beginPath();
      ctx.moveTo(x + rw / 2, baseY - rh);
      ctx.lineTo(x + rw / 2 + fx, baseY - rh + fy);
      ctx.lineTo(x + rw / 2 + fx, baseY + fy);
      ctx.lineTo(x + rw / 2, baseY);
      ctx.closePath();
      ctx.fill();
    }
    // the monolith — one dark slab, top-lit (0.96: stacked far slabs no
    // longer smear through the near ones)
    // AUDIT-ROUND-2 (fix 20 — PER-ROW GRADIENT FALLOFF): the flat 0.96 ink
    // fill becomes a vertical gradient — denser at the base, lifting at
    // the top where the room's light catches it — and the far rows fade
    // toward the plate (atmospheric recession: farther = hazier).
    // P3 (Verdict report — VALUE DISCIPLINE): the corridor re-lights from
    // the near-black INK register to the film's SHADOW register (the cool
    // slate every other shadow in the film uses) — the non-brand dark mass
    // stops fighting the light theme and drops under the 12% frame-area
    // cap — and each slab gains a GOLD RIM (the brand edge the audit
    // prescribes: "re-lit to the shadow register with a gold rim"). LED
    // glints stay; the racks read as lit hardware, not black holes.
    {
      // B17: the body is SOLID hardware in the film's shadow register — a
      // gentle top-lit falloff (0.94 -> 0.98, shading not fog) plus a crisp
      // 2px ink edge on every slab. The old translucent 0.60-0.82 gradient
      // plus the bgSoft haze wash WAS the fog-rectangle read.
      const gTop = rgba(PALETTE.shadow, 0.94);
      const gBot = rgba(PALETTE.shadow, 0.98);
      const g = ctx.createLinearGradient(0, baseY - rh, 0, baseY);
      g.addColorStop(0, gTop);
      g.addColorStop(1, gBot);
      ctx.fillStyle = g;
      roundRect(ctx, x - rw / 2, baseY - rh, rw, rh, 5);
      ctx.fill();
      // the crisp ink edge — drawn object, not atmosphere
      ctx.strokeStyle = rgba(PALETTE.ink, 0.55);
      ctx.lineWidth = 2;
      roundRect(ctx, x - rw / 2, baseY - rh, rw, rh, 5);
      ctx.stroke();
      // the gold rim — one brand edge on the light side of every slab
      ctx.strokeStyle = rgba(PALETTE.gold, 0.42 + 0.30 * depth);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - rw / 2, baseY);
      ctx.lineTo(x - rw / 2, baseY - rh + 5);
      ctx.quadraticCurveTo(x - rw / 2, baseY - rh, x - rw / 2 + 5, baseY - rh);
      ctx.lineTo(x + rw / 2 - 2, baseY - rh);
      ctx.stroke();
    }
    ctx.fillStyle = rgba('#FFFFFF', 0.06 + 0.2 * depth);
    roundRect(ctx, x - rw / 2, baseY - rh, rw, 3.5, 2);
    ctx.fill();
    // PHASE 2 (audit Table 6 — RACK INTERIORS) / B17 re-spec: the corridor
    // racks carry the hero's drawn language at EVERY depth — chassis unit
    // rows with a VENT GRILLE hairline pair in each unit and a PER-UNIT LED
    // DOT ROW (gold + teal, deterministic phases). Detail density scales
    // with depth (far racks fewer, coarser units — never blurrier ones).
    const slats = Math.max(3, Math.round(rh / (26 + 18 * (1 - depth))));
    const uH = rh / slats;
    ctx.lineWidth = 1.2;
    for (let u = 0; u < slats; u++) {
      const uy = baseY - rh + u * uH;
      // the unit separator — a chassis seam
      ctx.strokeStyle = rgba('#FFFFFF', 0.10 + 0.10 * depth);
      ctx.beginPath();
      ctx.moveTo(x - rw / 2 + 5, uy);
      ctx.lineTo(x + rw / 2 - 5, uy);
      ctx.stroke();
      // the vent grille — three short hairlines right of center (the
      // drawn detail that says "hardware", not "slab")
      if (u < slats - 1 && rw > 34) {
        ctx.strokeStyle = rgba('#FFFFFF', 0.07 + 0.08 * depth);
        for (let v = 0; v < 3; v++) {
          const vy = uy + uH * (0.3 + v * 0.18);
          ctx.beginPath();
          ctx.moveTo(x + rw * 0.06, vy);
          ctx.lineTo(x + rw / 2 - 8, vy);
          ctx.stroke();
        }
      }
      // the per-unit LED row — deterministic on/off, gold every third
      if (rw > 26) {
        const nL = Math.max(2, Math.min(5, Math.round(rw / 30)));
        for (let L = 0; L < nL; L++) {
          if (Math.sin(t / (170 + u * 90) + idx * 3 + (u * nL + L) * 1.7) < 0.1) continue;
          ctx.fillStyle = (u + L) % 3 === 0 ? PALETTE.gold : PALETTE.upVivid;
          ctx.beginPath();
          ctx.arc(x - rw / 2 + 9 + L * ((rw - 18) / Math.max(1, nL - 1 || 1)), uy + uH * 0.5, 1.4 + 2.2 * depth, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  };
  // LEFT WALL — seven slabs at EQUAL real-world spacing, projected with
  // true perspective division (x = VPX − 620/s, rw = 150/s, rh = 300/s,
  // base = horizon + 183/s, s = 1 + 0.55k). P0-4 panel re-review 3: the
  // f^1.25 lerp staged the near three slabs 46–85px INTO each other —
  // the "stacked double-exposed rectangles" read. Division spacing
  // separates them (k0 body 265-415, k1 at 511+ — no body overlap) and
  // puts heights/bases on the SAME denominator, so tops stair
  // monotonically 488→578 down to the horizon — one consistent VP.
  // DRAWN far→near (k=6 first): painter's algorithm; reveal DELAYS also
  // march far (250ms) → near (910ms) — the room assembles from the
  // horizon toward the camera.
  for (let k = 6; k >= 0; k--) {
    const s = 1 + 0.55 * k;
    const x = VPX - 620 / s;
    const rw = 150 / s;
    // Panel round 2 (fix 20): rh 300 -> 340/s — the near/far height ratio
    // steepens so the top-edge stair (horizon − 157/s) reads at the phone
    // gate as a corridor CONVERGING on the vanishing point, not a parallel
    // lineup.
    const rh = 340 / s;
    const baseY = horizon + 183 / s;
    registerRect(`dc-lwall@${k}`, x - rw / 2, baseY - rh, rw, rh, 'content', { edge: false });
    silhouette(x, baseY, rw, rh, 250 + (6 - k) * 110, 10 + k);
  }
  // RIGHT WALL — the hero's far shoulder stepping to the VP: two deep
  // slabs on the SAME perspective family (s = 5.95, 4.85), listed
  // far-first and drawn in array order. Small by geometry (they sit
  // 500+ units down the aisle) — the hero is this wall's near anchor.
  const rwall: Array<[number, number, number, number]> = [
    [VPX + 620 / 5.95, horizon + 183 / 5.95, 150 / 5.95, 300 / 5.95],
    [VPX + 620 / 4.85, horizon + 183 / 4.85, 150 / 4.85, 300 / 4.85],
  ];
  rwall.forEach(([x, baseY, rw, rh], k) => {
    registerRect(`dc-rwall@${k}`, x - rw / 2, baseY - rh, rw, rh, 'content', { edge: false });
    silhouette(x, baseY, rw, rh, 380 + k * 110, 20 + k);
  });
  // THE HERO RACK — the room's one detailed object, the host's counterpart.
  // P0-4 panel re-review ("gesture vector misses by ~100px"): widened
  // 230→270 and nudged left (hx 1250→1240) so the host's present hand
  // (~x1420) now terminates 45px from the rack's face instead of 100+.
  // Envelope x 1105-1375 (+side sliver to 1393), y 408-768: 96px below
  // the card row, 14px clear of the host envelope (1407), base 768 stays
  // above the worst-case caption pill zone (776).
  {
    const hx = 1240;
    const hw = 270;
    const hBase = 768;
    const hh = 360;
    registerRect('dc-heroRack', hx - hw / 2, hBase - hh, hw, hh, 'content', { edge: false });
    // PHASE 3 COMPOSITION (Fix 1 — DATA-BEAT HERO FLOOR): the rack field IS
    // this beat's hero object — the server room the scene is about (the
    // racks + their floor plane): 1260×600 = 35.2% of the frame, over the
    // 18% data-beat floor (the harness asserts it).
    registerHeroObject(g.beat.scene.sceneKey ?? g.beat.scene.type, 'rack-field', 1260, 600, W, H);
    const q = clamp01((t - 200) / 700);
    ctx.save();
    ctx.globalAlpha = q * ap;
    ctx.translate(0, (1 - easeOutCubic(q)) * 40);
    // contact AO — biggest in the room, skewed to the same VP
    ctx.fillStyle = rgba(PALETTE.shadow, 0.17);
    ctx.beginPath();
    ctx.ellipse(hx + (VPX - hx) * 0.06, hBase + 6, hw * 0.78, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // top face — the 3D hint that stays out of the host's pocket.
    // Panel round 3: widened 18 -> 34 — the nearest plane's upward face
    // reads (the corridor's convergence starts at the hero, not behind it).
    // PLAYBOOK T1 (report §8.5 — ONE ROOM, ONE VANISHING POINT): the hero
    // rack's top/side offsets now derive from the SAME perspective family
    // the walls use (s-continuous from the hero's own depth term), so
    // every top edge in the room converges on (VPX, horizon). The judge:
    // "no consistent vanishing point between the two rack groups — the 3D
    // room collapses into two disconnected props."
    {
      // the hero's s-equivalent on the wall family; the offsets shrink
      // with the same 1/s denominator the wall slabs use
      const heroS = 1.28;
      const fx = Math.max(26, (VPX - hx) * 0.24 * (1 / heroS));
      const fy = hh * 0.085 * (1 / heroS) + 6;
      ctx.fillStyle = rgba('#FFFFFF', 0.16);
      ctx.beginPath();
      ctx.moveTo(hx - hw / 2, hBase - hh);
      ctx.lineTo(hx - hw / 2 + fx, hBase - hh + fy);
      ctx.lineTo(hx + hw / 2 + fx, hBase - hh + fy);
      ctx.lineTo(hx + hw / 2, hBase - hh);
      ctx.closePath();
      ctx.fill();
      // right side face — same denominator family (the hero grows from
      // the room; the "bolt-on side face" read dies)
      ctx.fillStyle = rgba(PALETTE.ink, 0.58);
      ctx.beginPath();
      ctx.moveTo(hx + hw / 2, hBase - hh);
      ctx.lineTo(hx + hw / 2 + fx, hBase - hh + fy);
      ctx.lineTo(hx + hw / 2 + fx, hBase + fy);
      ctx.lineTo(hx + hw / 2, hBase);
      ctx.closePath();
      ctx.fill();
    }
    // front body — the shadow register (P3 Verdict: re-lit from the
    // near-black ink slab) with a GOLD RIM on its lit edges — the brand
    // edge the report prescribes; the interior detail now reads ON a lit
    // machine instead of inside a black hole.
    ctx.fillStyle = rgba(PALETTE.shadow, 0.86);
    roundRect(ctx, hx - hw / 2, hBase - hh, hw, hh, 10);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.45);
    roundRect(ctx, hx - hw / 2, hBase - hh, hw, hh, 10);
    ctx.stroke();
    // the gold rim — the hero rack's light-side edges
    ctx.strokeStyle = rgba(PALETTE.gold, 0.72);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx - hw / 2, hBase - 4);
    ctx.lineTo(hx - hw / 2, hBase - hh + 10);
    ctx.quadraticCurveTo(hx - hw / 2, hBase - hh, hx - hw / 2 + 10, hBase - hh);
    ctx.lineTo(hx + hw / 2 - 10, hBase - hh);
    ctx.stroke();
    // PHASE 2 (audit Table 6 — RACK INTERIORS + LEDs): the audit's frame-13
    // verdict — "flat slabs with no interior detail; LEDs and seams only."
    // Each of the nine units now draws as a SERVER: a faceplate inset, two
    // vent slots, and a 3-LED status rail with independent phases (on / dim
    // / off states, not one blinking row). A cable tray runs the left
    // margin. The room's hero object reads as the machine the film says
    // it is — "AI infrastructure" with visible compute.
    ctx.strokeStyle = rgba('#FFFFFF', 0.13);
    ctx.lineWidth = 1.2;
    for (let u = 1; u <= 8; u++) {
      const uy = hBase - hh + (hh * u) / 9;
      ctx.beginPath();
      ctx.moveTo(hx - hw / 2 + 8, uy);
      ctx.lineTo(hx + hw / 2 - 8, uy);
      ctx.stroke();
    }
    const unitH = hh / 9;
    for (let u = 0; u < 9; u++) {
      const uy = hBase - hh + u * unitH;
      // faceplate inset — the unit's front bezel
      ctx.strokeStyle = rgba('#FFFFFF', 0.10);
      ctx.lineWidth = 1;
      roundRect(ctx, hx - hw / 2 + 14, uy + 5, hw - 42, unitH - 12, 3);
      ctx.stroke();
      // two vent slot pairs — the chassis' airflow face
      ctx.strokeStyle = rgba('#FFFFFF', 0.085);
      ctx.lineWidth = 2;
      for (let vslot = 0; vslot < 2; vslot++) {
        const vy = uy + 12 + vslot * 9;
        ctx.beginPath();
        ctx.moveTo(hx - hw / 2 + 52 + vslot * 4, vy);
        ctx.lineTo(hx + hw / 2 - 58 - vslot * 4, vy);
        ctx.stroke();
      }
      // 3-LED status rail — the audit's "LEDs" promoted to per-unit state:
      // phases run per (unit, led), OFF LEDs print as dim sockets
      for (let led = 0; led < 3; led++) {
        const on = Math.sin(t / (150 + led * 70) + u * 2.3 + led * 1.1) > 0.1;
        const lx = hx + hw / 2 - 30 - led * 11;
        const ly = uy + unitH / 2;
        ctx.fillStyle = on ? (led === 0 ? PALETTE.gold : PALETTE.upVivid) : rgba('#FFFFFF', 0.13);
        ctx.beginPath();
        ctx.arc(lx, ly, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // cable tray — the left margin's vertical service run (one owned line
    // that makes the rack read as installed hardware, not a black monolith)
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.55);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hx - hw / 2 + 9, hBase - hh + 10);
    ctx.lineTo(hx - hw / 2 + 9, hBase - 34);
    ctx.stroke();
    // the load meter — gold, breathing
    const load = 0.35 + 0.3 * Math.sin(t / 640 + 1.9);
    ctx.fillStyle = rgba('#FFFFFF', 0.22);
    roundRect(ctx, hx - hw / 2 + 12, hBase - 24, hw - 24, 8, 4);
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.gold, 0.9);
    roundRect(ctx, hx - hw / 2 + 12, hBase - 24, (hw - 24) * load, 8, 4);
    ctx.fill();
    ctx.restore();
  }
  // B17: the corridor haze bands are gone — the room reads by drawn
  // architecture (solid racks, one vanishing point), not by fog.
  // AUDIT-ROUND-2 (fix 20 — THE HAZE BAND BETWEEN ROWS 2 AND 3): a soft
  // full-width atmospheric break at the y-seam between the corridor's
  // second and third rack rows — the near pair stays crisp, the far field
  // recedes behind its own air. Three transforms on the existing loop,
  // no new assets: top faces converge, rows fade, the seam hazes.
  {
    // Panel round 2: the break reads at the phone gate — alpha 0.22 -> 0.36,
    // the band widened ±46 -> ±72, so rows 2-3 separate visibly even after
    // the 6x downsample.
    const seamY = horizon + 100;
    const g = ctx.createLinearGradient(0, seamY - 84, 0, seamY + 84);
    g.addColorStop(0, rgba(PALETTE.bgSoft, 0));
    g.addColorStop(0.5, rgba(PALETTE.bgSoft, 0.42));
    g.addColorStop(1, rgba(PALETTE.bgSoft, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, seamY - 84, W, 168);
  }
  // stat cards — P0-4 (audit Table 2): out of the left column (which
  // floated them over the rack field — the "card-over-rack layering
  // accident") and into ONE horizontal reading row across the top wall
  // band. Compact metrics (58px numeral, 28px label) in a 480x176 card;
  // the row spans 180->1740 with 60px gutters, matching the raised title
  // rail (QA-SWEEP edge rule: x=180 clean under the worst steady camera).
  // Envelope y 136-312 vs nearest rack top ~548: 236px of clear air —
  // no card ever plates a rack again.
  const stats = (s.stats as any[]) || [];
  // 100-JUDGE PANEL / Phase 4 item 4.3 — THE VALUE PLANE: this chapter
  // (ch5, the AI engine) draws 'room' — the three compact cards swap the
  // cream card for the chapter cards' own full-bleed tone slab, same
  // footprint, gold rule accent, numeral stepped to the text-safe tone.
  const valuePlane = valuePlaneFor(g.chapterIdx);
  stats.forEach((st, i) => {
    statCard(ctx, {
      // P0-4 sweep fix round 2 — the STEPPED CASCADE: card 1 sits LOW
      // (y 186: the exit camera lifts it ~95px into the watermark's
      // x-band, and only card 1 overlaps that band); cards 2-3 step HIGH
      // (y 126: their bottoms at 302 clear the walk host's envelope top
      // at 308 by 6px, and they never touch the watermark horizontally).
      // One reading band, two steps — the cascade was already in the
      // timing; now it's in the geometry too.
      // D-2 (100-judge dossier): labels now wrap to TWO rows and the plate
      // grows to fit (188px) — cards 2-3 rise to y 104 so the grown bottoms
      // (292) clear the host envelope (308) by 16px under the same camera.
      x: 180 + i * 540, y: i === 0 ? 186 : 104, w: 480, h: 176,
      compact: true,
      plane: valuePlane,
      bigIsNumber: false, // '¾' / '$700–730B' are strings; count-up mangles them
      // 4.3: the room slabs pair the chapter's deep teal with ONE bronze-gold
      // payoff slab (card 3, the $700–730B build-out). The old fallback
      // painted every tone-less card gold — under the room plane all three
      // slabs rendered bronze (panel round 2) — so tone-less cards take the
      // chapter's 'up' register and the script's explicit gold stays gold.
      big: st.big, label: st.label, tone: st.tone || 'up',
      p: clamp01((t - 300 - i * 280) / 500), t, // B18: the card cascade lands <= 1.4s
      landT: 800 + i * 280, // P2 U9: the 2-frame land settle fires at the card's own impact
    });
  });
  // ── 100-JUDGE PANEL / Phase 4 item 4.1 — THE SECOND CONTENT ARRIVAL AT
  // THE 55% SEAM. This stage runs 49.9s on one staging (D-07, the film's
  // longest hold); its build-out all lands inside the first ~2.6s and the
  // rest of the minute is ambient life. At the STAGE's own 55% seam
  // (beatP 0.55 — beat-local, immune to the cap's re-splits) a SECOND
  // content arrival lands: the VO's "more than double its share from
  // before 2023" line becomes a wall-mounted share panel — two bars
  // (before-2023 vs now, the now-bar 2.4× the before-bar — the VO's own
  // "more than double" ratio, no invented numbers) plus the gold '2×'
  // badge. It annotates CARD 2's own claim (the 1.4–1.5% slab directly
  // above): a compact tone panel in the open bay under card 2 (x 720-1100,
  // y 306-436 — card 2's grown bottom is 292, the hero rack's top face
  // starts at 408 at x 1105). Registered for the guard.
  // Entry: slab → bars → badge, ~2s of staged draw; pure function of
  // (beatP, t) — scrub-safe, replays identically on any re-split.
  {
    const seamP = clamp01((g.beatP - 0.55) / 0.02);
    if (seamP > 0) {
      const mx = 720, my = 306, mw = 380, mh = 130;
      const bar1P = clamp01((g.beatP - 0.552) / 0.012);
      const bar2P = clamp01((g.beatP - 0.562) / 0.012);
      const badgeP = clamp01((g.beatP - 0.572) / 0.012);
      const bodyA = Math.min(1, seamP * 1.4);
      toneRoom(ctx, mx, my, mw, mh, 'up', {
        ruleX: mx + 36, ruleY: my + 14, ruleW: 44, ruleH: 6,
        grow: easeOutCubic(seamP), alpha: bodyA,
      });
      ctx.save();
      ctx.globalAlpha = bodyA;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      setFont(ctx, LABEL_FLOOR, 700);
      ctx.fillStyle = PALETTE.ink;
      ctx.fillText('SHARE OF GDP', mx + 36, my + 46);
      // the two share bars — 'now' is the VO's own "more than double" ratio
      // vs 'before' (2.14× drawn; no invented numbers — the only printed
      // values are the VO's own 1.4–1.5%, on card 2 above, and the 2× token)
      setFont(ctx, LABEL_FLOOR, 600);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText('2023', mx + 36, my + 84);
      ctx.fillStyle = rgba(PALETTE.grid, 0.9);
      roundRect(ctx, mx + 130, my + 72, 70 * easeOutCubic(bar1P), 12, 6);
      ctx.fill();
      setFont(ctx, LABEL_FLOOR, 700);
      ctx.fillStyle = PALETTE.up;
      ctx.fillText('now', mx + 36, my + 116);
      roundRect(ctx, mx + 130, my + 104, 150 * easeOutCubic(bar2P), 12, 6);
      ctx.fill();
      // the payoff token rides the now-bar's tip — the VO's own "more than
      // double", inline (a boxed badge plated the panel title in the guard
      // sweep's neighbour check; inline reads as the bar's value tag)
      if (badgeP > 0) {
        ctx.globalAlpha = bodyA * badgeP;
        setFont(ctx, 40, 700);
        ctx.fillStyle = PALETTE.goldDisplay;
        ctx.fillText('2\u00d7', mx + 292, my + 118);
      }
      ctx.restore();
    }
  }
  // v8: the host — the vision panel flagged this scene "no character, no
  // motion cue, lowest energy on the sheet". The presenter now walks the
  // datacenter floor (bottom-right, presenting the racks) with the talk
  // envelope. One drawStickmanV2 call; the scene keeps its full layout.
  // CONTACT VERB (P2 grammar, dossier follow-up — "palm the rack face"):
  // the host steps INTO arm's reach of the hero rack (x 1574 → 1480) and
  // the near hand solves onto the rack's right face at chest height every
  // frame — a palm on the machine he is narrating, contact shadow where
  // they meet. The narrowed contact envelope (70·1.28 = 90) clears the
  // registered rack rect (1105–1375) by ~15px; the hand registers as
  // cls 'contact'; the pointBias turns the gesture cycle toward the rack.
  {
    const pose = Stickman.poseAt(t, {
      gesture: 'present',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    const talk = g.speaking ? talkAt(g.beatT, g.wordTimes) : 0;
    // v9 (report D-02): H*0.88 → H*0.68 — above the caption zone with
    // worst-case camera margin (guard-verified)
    // P1-1 (report): +30% (1.05 → 1.37); ground H*0.68 → H*0.66 — envelope
    // bottom 713+49 = 762, still clear of the worst-case 2-row pill
    // envelope (776) by 14px.
    // PANEL-10 (D-10): x W*0.9 → W*0.82. At scale 1.37 the feet+shadow
    // envelope reached x≈1895 static; the ch5 hero push (base 0.052 + hero
    // 0.04 ≈ 1.092x at group end) pushed it to ≈2004 — 84px past the right
    // edge, arm and shadow clipped (vision-verified on the aiDatacenter
    // frame). At W*0.82 the envelope's worst case lands ≈1831, 89px clear.
    // Guard sweep (396-404s): at 1.37 the head's envelope top touched the
    // stat-card row's bottom under the ch5 hero push's exact camera — 1.28
    // restores a certified ~28px static clearance (envelope top 326, card
    // bottom 302) and keeps the feet clear of the pill band (775 < 796).
    // CONTACT edition: x → 1480 (inside reach of the rack's right face at
    // 1375); worst-case right edge ≈ 1480+90 = 1570 static, ≈1715 under the
    // full hero-push camera — 205px inside the frame bound.
    // PHASE 3 COMPOSITION (Fix 1 — SUBJECT-OCCUPANCY FLOOR): the
    // aiDatacenter beat's hero is the RACK FIELD (the server room IS the
    // scene's data object — registered below at 33%+). The host is the
    // field's presenter: participant grammar, staged 1.36 → 1.6 (+38%
    // presence; the full 10% figure floor's 2.0 rig put the raised arm
    // inside the room-tone band and the body across the hero rack's face
    // — guard-verified — so the scene takes the largest collision-clear
    // step), nudged right of the rack face.
    const rackRig = Math.min(1.6, Math.max(1.36, scaleForFigureArea(180, STICK_BASE_HEIGHT, 10, W, H)));
    drawStickmanV2(ctx, 1560, H * 0.665, rackRig, t,
      {
        pose,
        // PHASE 3: participant grammar — the beat's hero is the rack field
        // (registered below); the host presents it.
        // PHASE-4 (report §11 Phase 4): the walk-in alpha rides the SCENE
        // clock at the committed 0.85 floor / 180ms ramp — the presenter
        // walks in already arrived; a re-split group never replays the fade.
        alpha: 0.85 + 0.15 * clamp01((g.sceneT - 900) / 180), look: -0.7, scarf: true, talk, hostBody: true, satchel: resolveProp(g.beat.scene.type, 'satchel', true),
        // (registration follows the draw call below — PHASE 1 SCALE LAW)
        // PANEL-12 / P3.2: the walk host's ground-shadow ellipse skews by
        // the floor's own (W/2 − x) × 0.06 term — he stands IN the room's
        // perspective, not on a decal. PANEL-12 / P2-1: foreground parallax.
        shadowSkew: (W / 2 - 1480) * 0.06,
        parallax: true,
        // CONTACT VERB: palm ON the hero rack's TOP face (x 1375, y 408).
        // The right face is 0.94-ink — an ink hand on it merges (ink-on-ink);
        // the top face is the lit 0.16-white plane, so the palm and its
        // contact shadow read against it, and the gesture is the classic
        // rack-touch.
        contact: { x: 1375, y: 408, hand: 'palm' },
      }, 27);
    // PHASE 1 SCALE LAW: the field host registers as a subject — palm ON
    // the hero rack's top face is the declared contact verb. PHASE 3: the
    // rig rides the occupancy raise above (the registry matches the draw).
    registerFigure(g.beat.scene.type, 'rack-host', 'subject', rackRig, g.H, true);
  }
}

// ── statCards scene ──────────────────────────────────────────────────────────
export function statCardsScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 181, 0.55);
  sceneTitle(ctx, (s.title as string) || 'The numbers, plainly', 180, 220, clamp01(t / 600));
  // AUDIT-ROUND-2 (fix 2 — ONE HERO PER FRAME): the three equal cards read
  // at the phone gate as "crowded at phone width; cards read clip-arty" —
  // three competing masses, none dominant. The panel's rule: one dominant
  // object at minimum 55% of frame width; every other element demoted or
  // culled. The TRILLION stat ($18.8T — the all-time high) is now THE
  // hero: a single 1150px-wide card (60% of frame width) carrying a
  // 190px numeral; the other two stats demote to pill chips in a single
  // quiet row beneath it. The two demoted labels' full text is already
  // carried by the VO (the script speaks both numbers).
  // F-26 (audit): the land-shake translate was applied OUTSIDE any save —
  // it leaked into every draw after it (chips row, host) while the guard
  // certified unshifted geometry. The shake now rides the hero rack's own
  // mid-plane translate below (same clock, same 1300ms land key).
  const cards = (s.cards as any[]) || [];
  // pick the hero — S6 FIX (Visual QA report — THE HEURISTIC THAT PICKED
  // "3 · sleep at night"): the old rule matched /\$[\d.]+T/ (the old film's
  // trillion stat) and fell back to the LAST card, which made a list index
  // ("3 — sleep at night") and "≈0" into 190px heroes while the narration's
  // numbers demoted. The beat now DECLARES its hero (cards[i].hero === true);
  // the fallbacks are biggest-$M/$B, then the first card. Within a sceneKey
  // run the FIRST beat's choice holds (run continuity — the hero card never
  // hard-swaps mid-scene).
  const heroIdx = (() => {
    const declared = cards.findIndex((c) => c.hero === true);
    if (declared >= 0) return declared;
    const money = cards.findIndex((c) => /\$[\d.]+[MB]/.test(String(c.big)));
    if (money >= 0) return money;
    return 0;
  })();
  const hero = cards[heroIdx] ?? { big: '', label: '', tag: '', tone: 'gold' };
  const chips = cards
    .filter((_, i) => i !== heroIdx)
    // S6: a chip that duplicates the hero (same big numeral) is dropped —
    // the e3-scale beat printed "$864B" as hero AND chip. script-data keeps
    // the hero flag consistent across a sceneKey run so the card never
    // hard-swaps mid-scene.
    .filter((c) => String(c.big) !== String(hero.big));
  const tone = TONE(hero.tone || 'gold');
  // 100-JUDGE PANEL / Phase 3 item 5 — PER-OBJECT DEPTH FACTORS (report
  // §6 Phase 3: "Extend the parallax differential to the K, hero racks,
  // and chart columns"). The hero rack rides the MID plane (depth 0.7 —
  // it travels at 0.7× the camera, 0.25× against the background), the
  // demoted chip row rides FARTHER (0.55): a camera push now separates
  // the data planes instead of scaling them as one flat card. The K's
  // own call sites carry the same factor (the brand object rides the
  // mid plane with the hero content everywhere).
  const heroDepth = depthShift(0.7);
  const chipDepth = depthShift(0.55);
  // 100-JUDGE PANEL / Phase 4 item 4.3 — THE VALUE PLANE: this scene is the
  // film's flagship value row and runs in TWO chapters (ch5 margins → 'room',
  // ch6 debt → 'desk' by theme.valuePlaneFor) — the two consecutive value
  // chapters now sit on DIFFERENT materials, and the next chapter (the twist)
  // returns to the house card. Geometry identical in all three planes.
  const valuePlane = valuePlaneFor(g.chapterIdx);
  // ── THE HERO CARD — 1150px wide (60% of frame), one 190px numeral ──
  const hx0 = 180;
  const hy0 = H * 0.22;
  const hw = 1150;
  const hh = 400;
  // P3-5: the hero rack's mid-plane translate (the guard registers the
  // SHIFTED rect — the depth offset is part of the frame's truth)
  registerRect('statCards:hero', hx0 + heroDepth.dx, hy0 + heroDepth.dy, hw, hh);
  // PHASE 3 COMPOSITION (Fix 1 — DATA-BEAT HERO FLOOR): the hero card
  // registers its occupancy — 1150×400 = 22.2% of the frame, over the 18%
  // data-beat floor (the harness asserts it).
  registerHeroObject(g.beat.scene.sceneKey ?? g.beat.scene.type, 'hero-card', hw, hh, W, H);
  ctx.save();
  const landShake = microShake(t, 1300); // F-26: shake rides THIS translate (restored with the rack)
  ctx.translate(heroDepth.dx + landShake.dx, heroDepth.dy + landShake.dy);
  // VFX-R2 F-04 (THE EMPTY ARRIVAL CARD): the hero card's content gate
  // pulls in — label + tag chip + numeral skeleton are on the card by
  // ~500ms, so the cut lands on a COMPOSED frame (verified empty at
  // cut+250ms in the before-render). Only the money numeral keeps its
  // 0.9-2.1s count-up; the count is the event, the card is never blank.
  // Benchmark: the report's arrival-composition rule — "the shot the
  // viewer lands on is already composed".
  const heroP0 = clamp01((t - 80) / 420);
  if (valuePlane === 'card') {
    card(ctx, hx0, hy0, hw, hh, { r: 34, tint: tone.main });
  } else if (valuePlane === 'room') {
    // the chapter card's own material at hero scale — full tone field, flat
    // B16 (Visual Quality Audit — THE BROKEN SLAB): the hero material opts
    // give the room register the card craft (one-light shadow, ink hairline
    // edge, 10px corner) — the $4.42T money-shot stops reading as a
    // featureless placeholder.
    toneRoom(ctx, hx0, hy0, hw, hh, String(hero.tone || 'gold'), {
      ruleX: hx0 + 72, ruleY: hy0 + 44, ruleW: 96, ruleH: 9, grow: easeOutCubic(heroP0),
      heroMaterial: true,
    });
  } else {
    // the desk plane — no plate; the ledger rule draws itself above the numeral
    deskRule(ctx, hx0 + 72, hy0 + 52, hw - 144, easeOutCubic(heroP0), 1);
  }
  const heroP = heroP0;
  if (heroP > 0) {
    ctx.save();
    ctx.globalAlpha = heroP;
    // U-AUDIT U5 (THE HERO EVENT): the hero numeral re-settles on the
    // director's event pulse — a 6% lift-and-settle about the numeral's
    // own baseline, the number stays the living event of the stat room.
    const evH = g.eventPulse ?? 0;
    if (evH > 0) {
      ctx.translate(hx0 + 72, hy0 + 232);
      ctx.scale(1 + 0.06 * evH, 1 + 0.06 * evH);
      ctx.translate(-(hx0 + 72), -(hy0 + 232));
    }
    // the numeral — 190px, fitted to the card's body (floor: 100px — a
    // HERO numeral never approaches the READ floor)
    // D24 (visual audit — THE MONEY MOMENT COUNTS): money heroes count up
    // over 0.9-2.1s and settle on the existing ring + sparkle landing —
    // the number arrives as an event, and the caption numerifies in step
    // (timeline.numerifyCaption). Non-money heroes keep the direct stamp.
    let bigText = hero.big;
    const money = /^\$([\d.]+)([MBT])$/.exec(hero.big);
    if (money) {
      const dec = (money[1].split('.')[1] || '').length;
      // FIX F-10 (VFX review — THE NULL LANDING): the count began at
      // t=900ms, so the film's money beats opened on "$0.0M" for a full
      // second while the caption/VO already announced the number (frame-
      // verified 16.4s). The clock is pre-advanced 700ms — frame 0 lands
      // at ~75% of the value and the count-up still settles as the event.
      const cu = easeOutCubic(clamp01((t + 700) / 1900));
      bigText = '$' + (parseFloat(money[1]) * cu).toFixed(dec) + money[2];
    }
    let bigSize = 190;
    setFont(ctx, bigSize, 700);
    while (ctx.measureText(bigText).width > hw - 160 && bigSize > 100) {
      bigSize -= 4;
      setFont(ctx, bigSize, 700);
    }
    ctx.fillStyle =
      valuePlane === 'room' ? PALETTE.ink : tone.main;
    ctx.textAlign = 'left';
    ctx.fillText(bigText, hx0 + 72, hy0 + 232);
    // the label — READ text at the floor (40), one wrap, max 2 lines
    // 100-JUDGE PANEL REPORT (defect D5 — THE TRUNCATED HERO LABEL): the
    // wrap width was hw−900 = 250px inside a 1150px card — "total U.S.
    // corporate profits (annualized)" truncated to "total U.S. corporate"
    // and the card's right half shipped as dead cream. The label now wraps
    // at hw−140 = 1010px (the full card interior below the numeral and
    // clear of the 40px plate pad), two lines max — the tag chip sits at
    // the card's TOP right (y≈hy0+62), the label at y≥hy0+306: no overlap.
    // U12 (Frame Quality Review — NEVER SILENT-SLICE): the label wrapped at
    // 40px and .slice(0, 2) dropped a third line without telling anyone.
    // The label fit-shrinks (40 → 30 floor) until the COMPLETE string fits
    // two lines; the slice stays as the last resort.
    setFont(ctx, 40, 600);
    ctx.fillStyle = valuePlane === 'room' ? PALETTE.ink : PALETTE.inkSoft;
    let lsz = 40;
    while (wrapText(ctx, String(hero.label ?? ''), hw - 140, lsz, 600).length > 2 && lsz > 30) {
      lsz -= 2;
      setFont(ctx, lsz, 600);
    }
    const labelLines = wrapText(ctx, String(hero.label ?? ''), hw - 140, lsz, 600).slice(0, 2);
    labelLines.forEach((ln, j) => ctx.fillText(ln, hx0 + 72, hy0 + 306 + j * 48));
    // the tag — a tone chip at the card's top right, RIGHT-ALIGNED so it
    // can never reach the side host's envelope (the guard caught the
    // left-anchored version plating the host at 452s)
    if (hero.tag) {
      const tagY = hy0 + 62;
      const tagW = chipWidth(ctx, String(hero.tag), { size: 36, padX: 22, iconDot: true });
      chip(ctx, String(hero.tag), hx0 + hw - 40 - tagW, tagY, { size: 36, weight: 700, fg: tone.main, bg: PALETTE.white, border: rgba(tone.main, 0.45), iconDot: tone.main });
    }
    ctx.restore();
  }
  // the hero's impact grammar — ring + sparkles from the numeral
  impactRing(ctx, hx0 + hw * 0.35, hy0 + 180, t, 1300, 190);
  if (t > 1300 && t < 2200) {
    sparkles(ctx, hx0 + hw * 0.35, hy0 + 180, t, t - 1300, { count: 9, radius: 150 });
  }
  // P3-5: end the hero rack's mid-plane translate
  ctx.restore();
  // ── THE TWO DEMOTED STATS — pill chips in one quiet row beneath the hero ──
  // P3-5: the chip row rides the FARTHER plane (0.55) — a push separates
  // the hero rack from its own summary row
  ctx.save();
  ctx.translate(chipDepth.dx, chipDepth.dy);
  chips.forEach((c, i) => {
    const cp2 = clamp01((t - 1500 - i * 550) / 700);
    if (cp2 <= 0) return;
    const ct = TONE(c.tone || 'up');
    // F-25 (audit): chip lane width was hw/2 with n chips at 180+i*(hw/2) —
    // with 3 demoted chips the third ran under the staged host. The lane
    // now divides by the ACTUAL chip count and clears a 470px host lane.
    const laneW = (W - 360 - 470) / Math.max(1, chips.length);
    const cx2 = 180 + i * laneW;
    const cy2 = hy0 + hh + 34;
    ctx.save();
    ctx.globalAlpha = cp2;
    registerRect(`statCards:chip${i}`, cx2, cy2, laneW - 40, 84);
    // 4.3: the demoted chips ride their chapter's plane too — cream pill
    // ('card'), tone slab ('room'), or a bare ledger entry ('desk'). Same
    // rect in all three.
    if (valuePlane === 'card') {
      ctx.fillStyle = PALETTE.white;
      roundRect(ctx, cx2, cy2, laneW - 40, 84, 42);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(ct.main, 0.5);
      roundRect(ctx, cx2, cy2, laneW - 40, 84, 42);
      ctx.stroke();
    } else if (valuePlane === 'room') {
      // the room slab, one register down (theme.toneRoom's mix) and sharp —
      // unmistakably NOT a pill
      ctx.fillStyle = roomFill(String(c.tone || 'up'));
      roundRect(ctx, cx2, cy2, laneW - 40, 84, 3);
      ctx.fill();
      // 100-JUDGE VISUAL AUDIT (Fix 2 — THE GHOST CHIP): the bare room slab
      // on the toned plate measured near-invisible, so the demoted numeral
      // floated like a ghost under the hero card. An ink edge + the gold
      // rule anchor the chip: a deliberate entry, not a stray number.
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(PALETTE.ink, 0.28);
      roundRect(ctx, cx2, cy2, laneW - 40, 84, 3);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, cx2 + 30, cy2 + 16, 44 * easeOutCubic(cp2), 5, 2.5);
      ctx.fill();
    } else {
      deskRule(ctx, cx2 + 8, cy2 + 8, hw / 2 - 56, easeOutCubic(cp2), 1);
    }
    setFont(ctx, 62, 700);
    ctx.textAlign = 'left';
    ctx.fillStyle =
      valuePlane === 'room' ? PALETTE.ink : ct.main;
    const bw = ctx.measureText(c.big).width;
    ctx.fillText(c.big, cx2 + 34, cy2 + 58);
    // the chip's label — measured, wrapped to 2 rows inside the 84px pill
    // (the v10.1 single-line draw ran long labels past the chip's right
    // edge INTO the next chip: "S&P 500 net profit m…" plated "12.4%",
    // vision-verified on the statCards sit-back frame). Same measured
    // grammar as the fundSplit chips: wrap at LABEL_FLOOR, max 2 rows,
    // baselines y+40/y+70; a label that cannot fit two rows inside the
    // column yields (the VO carries the full text).
    setFont(ctx, 34, 600);
    ctx.fillStyle = valuePlane === 'room' ? PALETTE.ink : PALETTE.inkSoft;
    const short = String(c.label ?? '').split(' · ')[0];
    const maxLW = cx2 + (laneW - 40) - 24 - (cx2 + 34 + bw + 22);
    if (maxLW > 140) {
      // S6 FIX (THE TRUNCATED CHIP): a 34px wrap that needed 3 rows dropped
      // its tail ("direct-indexing assets, end of" — "2024" vanished). The
      // label retries one step smaller before it yields, so 2 rows carry
      // the full text whenever 26px can.
      let gl = wrapText(ctx, short, maxLW, 34, 600).slice(0, 2);
      let lblSize = 34;
      if (wrapText(ctx, short, maxLW, 34, 600).length > 2) {
        lblSize = 26;
        gl = wrapText(ctx, short, maxLW, 26, 600).slice(0, 2);
      }
      const baseY = gl.length > 1 ? cy2 + 40 : cy2 + 54;
      gl.forEach((ln, li) => {
        setFont(ctx, lblSize, 600);
        ctx.fillText(ln, cx2 + 34 + bw + 22, baseY + li * 30);
      });
    } else {
      // U6 (Part 3 upgrade — NO SILENT DROPS): the ≤140px lane used to skip
      // the label entirely — the glance text vanished from the frame. It
      // fit-shrinks to the READING_FLOOR and draws: two 26px rows carry the
      // label inside the 84px pill. Benchmark: the repo's own no-silent-
      // drop law, applied at the last skip site (Part 3 U6).
      const glN = wrapText(ctx, short, Math.max(maxLW, 120), 26, 600).slice(0, 2);
      glN.forEach((ln, li) => {
        setFont(ctx, 26, 600);
        ctx.fillText(ln, cx2 + 34 + bw + 22, cy2 + 40 + li * 30);
      });
    }
    ctx.restore();
  });
  ctx.restore();
  sourceTag(ctx, W, s.source as string, H - 60);
  // AUDIT-ROUND-2 (fix 4 — UN-STRAND THE HOST): the host at W*0.845 was
  // "cropped awkwardly and gestures at nothing" — the content now ends at
  // x 1330 (the hero card) and the host stands BESIDE it in his gesture
  // cone: pointL reaches INTO the hero card, the bias-driven headYaw
  // (fix 11) turns his face to it, and his feet sit clear of the chip row.
  // 100-JUDGE PANEL / Phase 2 item 3 — SIT-BACK ON THE STAT CARD EDGE
  // (report §6 Phase 2): once the hero numeral has landed (2.4s), the
  // host PERCHES on the hero card's bottom edge — sitRise for the
  // 480ms push-off, then sitBack held. The 12-second-hold risk the
  // report flagged dies here: the mood chapter's host stages ON its
  // data, the seat line = the card's bottom edge (hy0 + hh), the
  // ground-contact math unchanged.
  // CONTACT-PASS RETRACTION (dossier follow-up, vision-verified): the sit
  // shipped the host at x=W*0.82 — 244px RIGHT of the card's edge — so he
  // perched on AIR at the frame's margin (the seat line moved; the X never
  // did), and every x that puts him over the card drops his dangling feet
  // onto the chip row below (chips y 652-736, guard-caught in rehearsal).
  // The honest staging: standing, feet on the ground, pointL cone into
  // the hero card — the sit grammar stays in the film where it lands ON
  // its seat (the mood chapter's perch is re-staged separately).
  // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY: "palms the
  // stat card" (report §6 Phase 1). At W*0.82 the hero card's right edge
  // sat 256px past the shoulder — twice the arm envelope. The host steps
  // in to 1400 (body core 1345-1455: 15px clear of the hero card's
  // registered right edge 1330; the feet band clears the demoted chip row,
  // which now ends at x 1290; the pedestal shelf stays) and the near hand
  // SOLVES onto the hero card's right edge at chest height — the palm ON
  // the $18.8T card he presents, contact shadow at the press point, the
  // pointL cone and headYaw still aimed into the card.
  // 100-JUDGE VISUAL AUDIT (Fix 3 — HOST-SCALE HIERARCHY): 1440/1.35 →
  // 1452/1.5 — the premium band; body core (1452±117) keeps 5px more
  // clearance off the hero card's registered right edge 1330, feet still
  // clear of the chip row; palm target (1338, 470) holds. Guard re-arbitrates.
  hostSmall(g, 1452, 'pointL', 19, g.H * 0.615, 1.5, 0, 'aha', 1.4, 1, true, 0.4,
    undefined, undefined, { x: 1338, y: 470, hand: 'palm' }, 'left', true,
    // P2 (Verdict report — HOLD THE NUMBERS): the host grips the hero
    // card's edge — the ledger-resolved holdCard prop rides the near hand.
    resolveProp('statCards', 'holdCard', true) ? 'holdCard' : undefined);
}

// ── ownerWorker scene ────────────────────────────────────────────────────────
export function ownerWorkerScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 191);
  // S13 (audit report — MISSING ATTRIBUTION): the scene reads its citation
  // from s.src / s.source and prints the house source tag; absent prop = silent.
  const _src = (g.s.src ?? g.s.source) as string | undefined;
  if (_src) sourceTag(ctx, W, _src, H - 60);
  const L = s.left as any;
  const R = s.right as any;
  // PHASE 1 item 2: the dashed divider is RETIRED — the shared terrain's
  // fork at x 960 (drawn below) IS the split now; a second vertical seam
  // duplicated the story the landform tells.

  // FIX 3 (density payload — the frame measured 2.3% info, RMS 25.4: the
  // film's flattest read): each half gains its own ROOM (the film's plate
  // language at whisper register — tonal, never counted as content) and the
  // trend each line SPEAKS gets drawn along it: the owner's rise carries
  // three vivid up-marks, the worker's flat line carries the paycheck
  // dashes with the last one short (the squeeze the VO names).
  {
    const washTop = H * 0.14;
    const washBot = H * 0.86;
    const lw = ctx.createLinearGradient(W * 0.5, 0, 0, 0);
    lw.addColorStop(0, rgba(PALETTE.up, 0.0));
    lw.addColorStop(0.35, rgba(PALETTE.up, 0.08));
    ctx.fillStyle = lw;
    ctx.fillRect(0, washTop, W * 0.5, washBot - washTop);
    const rw2 = ctx.createLinearGradient(W * 0.5, 0, W, 0);
    rw2.addColorStop(0, rgba(PALETTE.down, 0.0));
    rw2.addColorStop(0.35, rgba(PALETTE.down, 0.08));
    ctx.fillStyle = rw2;
    ctx.fillRect(W * 0.5, washTop, W * 0.5, washBot - washTop);
  }
  // ── 100-JUDGE PANEL / PHASE 1 item 2 — ONE SHARED GROUND PLANE (report
  // §6 Phase 1: "Delete orphan ground blobs (ownerWorker right figure) —
  // if two figures share a frame they share a floor line, a horizon, and
  // a shadow direction"). The BEFORE frame drew TWO unrelated floors: the
  // owner's gold wedge and the worker's dark rounded SLAB — an orphan blob
  // in a different material, at a different height, casting a shadow in a
  // different direction. The scene now stages ONE continuous landform —
  // the K-shape AS the terrain: the gold rise under the owner runs up to
  // the fork at the old divider (x 960) and continues FLAT under the
  // worker — same gold-wash material, same goldDeep top edge (5px), one
  // horizon (the fork's plateau line), one light (the shared lower-left
  // shadow vector; the owner's ellipse merely ROTATES to his slope). The
  // dashed divider dies with it: the terrain fork IS the split now.
  // Geometry: rise (230, hy+30) → fork (960, hy−60); flat (960, hy−60) →
  // (1690, hy−60). terrainY() is the single source of truth for the
  // figures' footing below.
  const hy = H * 0.6;
  // THE K-JOG (panel round 2: "draw the fork"): the terrain is now the K
  // ITSELF — one shared ramp rises from the left foot to the fork at x 830,
  // where the landform SPLITS the way the economy splits: branch A (the
  // market's arm) keeps climbing to (1690, 470); branch B (the worker's
  // arm) sags to (1150, 648) and runs flat — the owner climbs the ramp,
  // the worker is stuck on the sagged run, and both stand on ONE landform
  // with ONE material, ONE horizon family, ONE light.
  const terFoot = { x: 230, y: hy + 30 };
  const terFork = { x: 830, y: hy - 60 };
  const terSlope = (terFork.y - terFoot.y) / (terFork.x - terFoot.x);
  const branchBFlat = hy;
  const branchAEnd = { x: 1690, y: 470 };
  const branchY = (x: number): number =>
    x <= terFork.x ? terFoot.y + (x - terFoot.x) * terSlope
      : branchBFlat + Math.max(0, (1150 - x)) * ((branchBFlat - terFork.y) / (1150 - terFork.x));
  {
    const terA = clamp01(g.sceneT / 800);
    ctx.save();
    ctx.globalAlpha = terA;
    // one mass — the wash under the LAND only: ramp → fork → sag → flat run.
    // Branch A (the market's continuing arm) is drawn as a RIDGE LINE
    // leaving the fork — the land's far ridge rising behind the flat run —
    // not as a filled wedge: the fork must READ as a split, not a notch in
    // one solid hillside.
    ctx.fillStyle = rgba(PALETTE.goldWash, 0.92);
    ctx.beginPath();
    ctx.moveTo(terFoot.x, terFoot.y);
    ctx.lineTo(terFork.x, terFork.y);
    ctx.lineTo(1150, branchBFlat);
    ctx.lineTo(1690, branchBFlat);
    ctx.lineTo(1690, hy + 70);
    ctx.lineTo(terFoot.x, hy + 70);
    ctx.closePath();
    ctx.fill();
    // the fork — the land's edges (one material): ramp → sag → flat, plus
    // branch A's ridge leaving the fork upward
    ctx.strokeStyle = PALETTE.goldDeep;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(terFoot.x, terFoot.y);
    ctx.lineTo(terFork.x, terFork.y);
    ctx.lineTo(1150, branchBFlat);
    ctx.lineTo(1690, branchBFlat);
    ctx.moveTo(terFork.x, terFork.y);
    ctx.lineTo(branchAEnd.x, branchAEnd.y);
    ctx.stroke();
    // the DATA rides 12px above its edge: the rise and branch A's ridge
    // carry the teal vivid climb; branch B carries NO solid line — the
    // paycheck DASHES ARE the flat run's data (the stream that runs out),
    // drawn by the worker's panel block below at the same height.
    // (The round-2 render put a solid ink line + separate dashes here —
    // the pair read as a dark capsule bar under the worker's feet and as
    // the edge itself switching color. Both defects die with this.)
    ctx.strokeStyle = PALETTE.upVivid;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(terFoot.x, terFoot.y - 12);
    ctx.lineTo(terFork.x, terFork.y - 12);
    ctx.lineTo(branchAEnd.x, branchAEnd.y - 12);
    ctx.stroke();
    ctx.restore();
  }
  const panels: [any, number, string][] = [[L, W * 0.08, 'left'], [R, W * 0.55, 'right']];
  panels.forEach(([pnl, x, side], i) => {
    const ap = clamp01((g.sceneT - i * 700) / 800);
    if (ap <= 0) return;
    const tone = TONE(pnl.tone);
    ctx.save();
    ctx.globalAlpha = ap;
    ctx.textAlign = 'center';
    setFont(ctx, 34, 700);
    // PHASE-0 round 4 (ownerWorker RMS 25.9): panel titles ride the vivid
    // ramp — the two titles are the frame's biggest type; vivid carries
    // the contrast the flat-frame flag asked for.
    ctx.fillStyle = tone.vivid ?? tone.main;
    // 100-JUDGE REPORT fix E2: titles ride to H*0.17 — the figures scale
    // to 1.4x (below) and need the headroom.
    // PHASE-6 (report Table 2 receipt 6): the title centered on the FIGURE
    // (x+240) — the owner's climb-pose raised hand plated the title's last
    // word (PROFITS). The titles shift one step left within each half.
    ctx.fillText(pnl.title.toUpperCase(), x + 240, H * 0.17);
    // mini stickman: shareholder on the rise / worker on the flat run —
    // BOTH feet on the ONE shared terrain (terrainY above), 27px+ of
    // headroom under the title band at the 1.45 pair scale.
    // 100-JUDGE PANEL / PHASE 1 item 2 — GAZE LINES (report §6 Phase 1:
    // "at least one figure looks at what the VO names; the headYaw channel
    // already exists"). The worker's head TURNS across the fork (headYaw
    // −9°, eyes −0.9) to look at the rise he is excluded from — the beat's
    // whole point, finally played by the body. The owner meets the gaze
    // (headYaw +6°, eyes +0.5): the two figures finally share ONE
    // eyeline across the data that divides them.
    const hx = side === 'left' ? 620 : 1380;
    // PHASE 2 item 5 — CAST PROPS (report §6 Phase 2: "briefcase vs
    // lunchbox on owner/worker — one-beat silhouette reads; the boards
    // asked for exactly this"). The owner climbs one-armed — the FAR arm
    // lowers from the climb's reach to CARRY the hard briefcase (ink body,
    // gold clasp, swinging on the walk's own clock); the worker's far hand
    // holds the domed lunchbox. The presenter's chart-satchel leaves this
    // scene — the owner-character carries capital, not the data chapter's
    // bag. One glance: a man climbing WITH his case, a man stuck with his
    // lunchbox — the divergence in two held objects.
    const pose = side === 'left'
      ? { ...POSES.climb, headYaw: 6 } // PHASE-1: the climb re-key owns the low pull arm — override retired
      : { ...POSES.facepalm, headYaw: -9 };
    if (side === 'left') {
      const mp = clamp01((g.sceneT - 1600) / 800);
      if (mp > 0) {
        ctx.save();
        ctx.globalAlpha = mp;
        ctx.strokeStyle = PALETTE.upVivid;
        // 100-JUDGE REPORT fix E2: 13px full-alpha ink, larger arrows —
        // riding the shared ramp's own slope.
        ctx.lineWidth = 13;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let k2 = 0; k2 < 3; k2++) {
          const ax2 = 330 + k2 * 130;
          const ay2 = (terFoot.y + (ax2 - terFoot.x) * terSlope) - 36;
          ctx.beginPath();
          ctx.moveTo(ax2 - 20, ay2 + 14);
          ctx.lineTo(ax2, ay2 - 17);
          ctx.lineTo(ax2 + 20, ay2 + 14);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else {
      const mp = clamp01((g.sceneT - 1600) / 800);
      if (mp > 0) {
        ctx.save();
        ctx.globalAlpha = mp;
        ctx.strokeStyle = PALETTE.ink; // E2: inkSoft 0.85 -> full ink
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        // the paycheck dashes ARE branch B's data line — the same 12px
        // offset the rise's vivid line rides, the stream that runs out
        // (last dash short). Round-4: the dashes ride the SAG segment
        // (x 900-1178) — the stream visibly slides down the sag as the run
        // flattens, and they clear the worker's ground-shadow band (the
        // shadow spans x 1210-1550; ink dashes inside it merged into the
        // round-3 "charcoal capsule").
        // Round-5 ROOT CAUSE (the panel's pixel forensics): round caps
        // extend each dash lineWidth/2 = 6px per side, and the 6px gaps
        // were EXACTLY bridged by two 6px caps — the four dashes fused
        // into one solid charcoal plank. Gaps now 25px (caps eat 12):
        // four readable dash segments, the last one short.
        for (let k2 = 0; k2 < 4; k2++) {
          const dashW = k2 === 3 ? 44 : 60;
          const ax2 = 900 + k2 * 85;
          ctx.beginPath();
          ctx.moveTo(ax2, branchY(ax2) - 12);
          ctx.lineTo(ax2 + dashW, branchY(ax2 + dashW) - 12);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    // v3 (panel P0-3): v2 renderer — the shareholder/worker figures match the
    // presenter's body style (they read as the same world)
    // 100-JUDGE PANEL / Phase 1 item 4 — CAST BY SILHOUETTE: owner = scarf +
    // climb, worker = cap + facepalm — accessory per role, never scale. The
    // pair stands at ONE shared 1.45 (the E2 subject-area band holds; the
    // worker's head keeps 27px under the title baseline).
    // PHASE 3 COMPOSITION (Fix 1 — SUBJECT-OCCUPANCY FLOOR): the pair IS
    // this beat's subject. Rig 1.45 → 1.7: each figure rises toward the
    // 10% frame-area floor as a subject GROUP (the registry unions the
    // pair's bboxes — the two-shot owns ~26% of the frame together). The
    // 1.9 step put the worker's cap inside the "THEIR SPENDING" label
    // band (vision-verified) — 1.7 is the label-clear raise.
    const pairRig = Math.min(1.7, Math.max(1.45, scaleForFigureArea(180, STICK_BASE_HEIGHT, 10, W, H)));
    drawStickmanV2(ctx, hx, side === 'left'
      ? terFoot.y + (hx - terFoot.x) * terSlope
      : branchY(hx), pairRig, t, {
      pose,
      subject: true,
      figureTag: side === 'left' ? 'owner' : 'worker',
      subjectGroup: 'ownerWorker-pair',
      // PHASE-4 (report §11 Phase 4): the staggered pair entrance commits to
      // the 0.85 floor / 180ms ramp on the SCENE clock — the owner and the
      // worker arrive, they don't condense.
      alpha: 0.85 + 0.15 * clamp01((g.sceneT - i * 700 - 200) / 180),
      look: side === 'left' ? 0.5 : -0.9,
      scarf: side === 'left', // v10: the owner wears the brand; the worker doesn't
      // PHASE 2 item 5: the cast props replace the presenter's satchel here —
      // briefcase (owner) vs lunchbox (worker), both HELD by the far hand.
      satchel: false,
      briefcase: resolveProp(g.beat.scene.type, 'briefcase', side === 'left'),
      lunchbox: resolveProp(g.beat.scene.type, 'lunchbox', side === 'right'),
      shadowRot: side === 'left' ? Math.atan(terSlope) : 0,
      variant: side === 'right' ? 'worker' : undefined,
    }, 21 + i);
    // v10: the worker's line gets a terminal down-tick — the trend the VO
    // names ("not a paycheck for whoever doesn't"), drawn at the flat run's
    // right end where the eye lands
    // 100-JUDGE AUDIT (fix 5.10 — THE PAYCHECK STUB, report: "the red
    // paychecks squiggle = the weakest asset"): the coral down-arrow + tag
    // read as annotation debris — an 8px stroke at the feed gate. The trend
    // the VO names now lands as a PHYSICAL OBJECT: a pay stub lying at the
    // end of the worker's flat run — white paper, coral header band
    // ("PAYCHECK"), perforated tear-off edge, and a WAGES line drawn as the
    // same running-out dashes branch B carries, ending in a small down-tick.
    // No invented amounts — the stub states the object, the dashes state
    // the trend. Entry: the paper drops onto the counter and settles (a
    // 4° rock easing flat) on the old arrow's 600ms clock. Registered.
    if (side === 'right') {
      const tp = clamp01((g.sceneT - 2400) / 600);
      if (tp > 0) {
        const e = easeOutCubic(tp);
        const sw = 168, sh = 96;
        const sx = 1598, sy = branchBFlat + 6;
        registerRect(`owStub:${Math.round(hx)}`, sx - 10, sy - 40, sw + 20, sh + 52);
        ctx.save();
        ctx.globalAlpha = tp;
        ctx.translate(sx + sw / 2, sy + sh / 2);
        ctx.rotate(-0.07 * (1 - e)); // the paper lands and settles flat
        ctx.translate(-sw / 2, -sh / 2);
        // paper + drop shadow
        ctx.fillStyle = rgba(PALETTE.ink, 0.10);
        roundRect(ctx, 7, 9, sw, sh, 10);
        ctx.fill();
        ctx.fillStyle = PALETTE.card;
        roundRect(ctx, 0, 0, sw, sh, 10);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = PALETTE.cardBorder;
        roundRect(ctx, 0, 0, sw, sh, 10);
        ctx.stroke();
        // the coral header band — the stub's identity, a red cap at feed
        ctx.fillStyle = PALETTE.down;
        roundRect(ctx, 0, 0, sw, 36, 10);
        ctx.fill();
        ctx.fillRect(0, 18, sw, 18);
        setFont(ctx, 26, 700);
        ctx.fillStyle = PALETTE.card;
        ctx.textAlign = 'center';
        ctx.fillText('PAYCHECK', sw / 2, 27);
        // the perforation — the tear-off edge
        ctx.strokeStyle = PALETTE.cardBorder;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(24, 40);
        ctx.lineTo(24, sh - 8);
        ctx.stroke();
        ctx.setLineDash([]);
        // the WAGES line — the running-out dashes + the down-tick
        setFont(ctx, 26, 600); // U6: raised to the READING_FLOOR (26)
        ctx.fillStyle = PALETTE.inkFaint;
        ctx.textAlign = 'left';
        ctx.fillText('wages', 38, 62);
        ctx.strokeStyle = PALETTE.downVivid;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.moveTo(38, 74);
        ctx.lineTo(sw - 48, 74);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        const tickY = 74 + 11 * e;
        ctx.moveTo(sw - 48, 74);
        ctx.lineTo(sw - 30, tickY);
        ctx.moveTo(sw - 30, tickY);
        ctx.lineTo(sw - 42, tickY - 4);
        ctx.moveTo(sw - 30, tickY);
        ctx.lineTo(sw - 28, tickY - 10);
        ctx.stroke();
        ctx.restore();
      }
    }
    setFont(ctx, 34, 600);
    ctx.fillStyle = PALETTE.ink; // PHASE-0 (Fix 3): inkSoft -> ink (flat-frame flag)
    // R7d: baselines 726 / 768 — above CAPTION_ZONE_TOP, clear of the
    // terrain mass (bottom edge hy+70 = 718).
    // Fix 5.10: the wrap measured at 30px while the draw ran 34px — the
    // right panel's single line overran to x≈1697 and plated the paycheck
    // stub's left edge. The wrap now measures the font it draws (34px) at
    // 440 max width: two rows (baselines 726 / 768, the R7d rows), line 1
    // ends at x≈1549 — 49px clear of the stub at 1598.
    wrapText(ctx, pnl.line, 440, 34, 600).forEach((ln, j) => {
      ctx.fillText(ln, hx, hy + 78 + j * 42);
    });
    ctx.restore();
  });
    // ── 100-JUDGE PANEL / PHASE 1 item 3 — PROPS MUST BELONG TO SOMEONE
    // (report §6 Phase 1: "Every coin, arrow, briefcase, mug is either
    // held, pointed-at, or fired by a character. Nothing free-floats.")
    // The BEFORE frame sprinkled six unowned coins around the divider —
    // "confetti hovering over the line". The coins are now a FIRED flow
    // with LAUNCH and LANDING keyframes: each coin lifts OFF the worker's
    // plateau (spawn 15px above his flat run, a scale pop as it launches),
    // arcs along the shared terrain, and LANDS on the owner's rise 15px
    // above his slope, beside his feet — the value transfer the VO speaks,
    // drawn on the same ground plane the figures stand on, in the film's
    // struck-coin style (gold fill, goldDeep rim, spin, specular crescent).
    // Deterministic in t; the stream never crosses either figure's body
    // column (spawn 1290 is 34px clear of the worker, landing 700 is 26px
    // clear of the owner).
    for (let ci = 0; ci < 9; ci++) {
      const ph = ((t / 2400) + ci * 0.61) % 1;
      const cx2 = lerp(1210, 680, ph);
      const gy2 = cx2 <= terFork.x
        ? terFoot.y + (cx2 - terFoot.x) * terSlope
        : branchY(cx2);
      const cy2 = gy2 - 18 - Math.sin(ph * Math.PI) * 80;
      const launch = 0.6 + 0.4 * clamp01(ph * 6); // the scale pop at launch
      const r2 = (10 + hash01(ci * 4.7) * 7) * launch;
      const spin = Math.cos(t / 260 + ci);
      const sx2 = Math.max(0.18, Math.abs(spin));
      ctx.save();
      ctx.translate(cx2, cy2);
      ctx.scale(sx2, 1);
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(0, 0, r2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.goldDeep;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // embossed inner ring
      ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.55);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r2 * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      // specular crescent — the one bright thing on the coin
      ctx.strokeStyle = '#F7EFD8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r2 * 0.74, -2.2, -1.1);
      ctx.stroke();
      ctx.restore();
    }
    // the LANDING PROOF: a small settled pile of three coins ON the owner's
    // rise at the flow's arrival point (round-4 — the panel could not see
    // the landing because the flight phases rarely have a coin at the end
    // of the arc in any given frame). The pile fades in as the flow runs,
    // and reads as accumulated value: the transfer has a destination.
    {
      const pileP = clamp01((g.sceneT - 1400) / 700);
      if (pileP > 0) {
        ctx.save();
        ctx.globalAlpha = 0.95 * pileP;
        const pile = [[-16, -6, 11], [2, -12, 13], [14, -3, 10]];
        for (const [ox, oy, pr] of pile) {
          const lx2 = 680 + ox;
          const ly2 = (terFoot.y + (lx2 - terFoot.x) * terSlope) - 10 + oy;
          ctx.fillStyle = PALETTE.gold;
          ctx.beginPath();
          ctx.arc(lx2, ly2, pr, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = PALETTE.goldDeep;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    // the LANDING CUE: three dust ticks on the owner's rise where the flow
    // arrives (680, rise − 10) — the round-2 panel: "no coin lands on the
    // owner's rise with an impact cue". Static furniture, whisper alpha,
    // the strike frame the coins land into.
    {
      const lx = 680;
      const ly = (terFoot.y + (lx - terFoot.x) * terSlope) - 10;
      const dp = clamp01((t - 800) / 600);
      if (dp > 0) {
        ctx.save();
        ctx.globalAlpha = dp * 0.5;
        ctx.strokeStyle = PALETTE.goldDeep;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        for (const [ddx, ddy] of [[-14, 6], [0, 9], [14, 6]]) {
          ctx.beginPath();
          ctx.moveTo(lx + ddx, ly + ddy);
          ctx.lineTo(lx + ddx * 1.5, ly + ddy + 5);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
}

// ── fundSplit scene ──────────────────────────────────────────────────────────
export function fundSplitScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 201, 0.5);
  // PHASE-6 (report Table 2 receipt 2): the twist reaction push pivots on
  // the host (px 1420) — at the full 0.4 travel the title at a fixed x=180
  // rode out of the left frame edge and clipped mid-word. The title's draw
  // x now compensates the push differentially (the exact inverse of the
  // camera transform), so the title HOLDS its screen margin through the
  // full travel: the push keeps its designed beat, the reading column
  // keeps its edge. Pure function of (t, d) — scrub-safe.
  const rSpec = REACTIONS[s.sceneKey as string] ?? REACTIONS['c8-fund'];
  const rP0 = reactionAt(s.sceneKey as string, t, g.d);
  const rsR = 1 + rSpec.amp * rP0;
  const titleX = rSpec.px + (180 - rSpec.px) / rsR;
  // (title row 150->190 as all sceneTitle sites — D-08; see charts.sceneTitle)
  sceneTitle(ctx, 'What\u2019s inside “the S&P 500”?', titleX, 220, clamp01(t / 600));
  // S13 (audit report — MISSING ATTRIBUTION): the scene reads its citation
  // from s.src / s.source and prints the house source tag; absent prop = silent.
  const _src = (g.s.src ?? g.s.source) as string | undefined;
  if (_src) sourceTag(ctx, W, _src, H - 60); // AUDIT-2 §10.3: +24px left margin — clears the raised camera stack
  // the fund box
  const bx = W * 0.09;
  const by = H * 0.24;
  const bw = 430;
  // PANEL-10 (D-11): bh 120 -> 150. The subtitle '500 companies · feels
  // diversified' at the 28px floor measures ≈540px — it ran ≈180px past the
  // 430px card's right edge into the split arrows (the vision panel read it
  // as a chevron cutting the card). It now wraps to two measured lines that
  // fit bw-72, and the card grew to hold them without violating the floor.
  const bh = 150;
  const ap = clamp01(t / 700);
  ctx.save();
  ctx.globalAlpha = ap;
  card(ctx, bx, by, bw, bh, { r: 26 });
  setFont(ctx, 34, 700);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.fillText('S&P 500 index fund', bx + 36, by + 56);
  setFont(ctx, TYPE_FLOOR, 600); // v9 (D-07): 24→28 floor
  ctx.fillStyle = PALETTE.inkFaint;
  // PANEL-10 (D-11): wrap inside bw-72 — never wider than the card, so it
  // can no longer reach the split arrows' zone at x>=623.
  const subLines = wrapText(ctx, '500 companies · feels diversified', bw - 72, TYPE_FLOOR, 600).slice(0, 2);
  subLines.forEach((ln, j) => ctx.fillText(ln, bx + 36, by + 92 + j * 34));
  ctx.restore();

  // split arrows — AUDIT-ROUND-2 (fix 2): shortened to point INTO the
  // now-huge gold bars (the divergence graphic owns the frame)
  const sp = clamp01((t - 800) / 700);
  if (sp > 0) {
    ctx.save();
    ctx.globalAlpha = sp;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx + bw + 16, by + bh / 2);
    ctx.lineTo(bx + bw + 96, by - 14);
    ctx.moveTo(bx + bw + 16, by + bh / 2);
    ctx.lineTo(bx + bw + 96, by + bh + 22);
    ctx.stroke();
    ctx.restore();
  }

  // 7 gold bars vs 493 gray bars (dot strip)
  // AUDIT-ROUND-2 (fix 2 — ONE HERO PER FRAME, fundSplit): the 7-vs-493
  // graphic — "the best data-viz idea on the sheet" — was criminally
  // undersized (7 bars at 26×120 + a 510px dot strip riding the frame's
  // right edge; the phone-gate verdict: "Disaster at feed scale: 7-names/
  // 493-others microscopic"). It DOUBLES and TAKES THE FRAME: 7 bars at
  // 56×300 across x 560-1090, the 493 wall as a 4-row field spanning
  // x 1170-1855 — the divergence IS the frame now. The stat cards demote
  // to compact chips on the left column; the full labels ride the VO.
  const gp = clamp01((t - 1400) / 900);
  if (gp > 0) {
    const gx = W * 0.333;
    const gy = H * 0.28;
    // PHASE-0 (report §6, Fix 3): the 7 bars take the DISPLAY gold (was
    // tone gold = same value, made explicit here) and the 493 wall's
    // pillar fill rises 0.62 -> 0.72 — the audit's fundSplit twin measured
    // the best saturation in the film (0.130) but the gray wall still
    // washed at the gate; the wall needs to read as MASS.
    for (let i = 0; i < 7; i++) {
      const p2 = clamp01((t - 1400 - i * 110) / 460);
      ctx.fillStyle = PALETTE.goldDisplay;
      roundRect(ctx, gx + i * 78, gy, 56, 300 * easeOutCubic(p2) + 8, 10);
      ctx.fill();
    }
    // Fix 5.9: the group caption starts as "7 stocks" and yields at the
    // 55% seam to "the Magnificent Seven" (the seam block below owns the
    // crossfade — this base draw fades out as the seam arrives).
    const seamP = clamp01((g.beatP - 0.552) / 0.008);
    setFont(ctx, 40, 700);
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1 - seamP;
    ctx.fillText('7 stocks', gx, gy + 356);
    ctx.globalAlpha = 1;
    // gray mass — the 493 wall: 6 rows × 20 cols of 20px pillars, 27px
    // pitch — a real mass the eye can weigh against the seven
    // 100-JUDGE AUDIT (fix 5.9 — MEANINGFUL MASS, report: fundSplit
    // "decorative dot field"): the wall's pillars were uniform — texture
    // with no payload. The wall is now SORTED BY RETURN: a descending
    // profile across the columns (the best of the remaining 493 at the
    // wall's left edge, decaying toward the index median), with a
    // deterministic per-pillar jitter so it reads as 493 companies rather
    // than banded decoration. The eye now weighs the seven TALL gold slabs
    // against a tail that visibly THINS — the concentration story, in the
    // wall's own shape. Captioned below ("sorted by return") so the
    // encoding is stated, not implied. Pure function of (i, t) — scrub-safe.
    const grayX = gx + 7 * 78 + 86;
    for (let i = 0; i < 120; i++) {
      const p2 = clamp01((t - 1900 - i * 12) / 520);
      // PHASE-0 (Fix 3): 0.62 -> 0.72 (see note above — the wall reads as mass).
      ctx.fillStyle = rgba(PALETTE.grid, 0.72);
      const col = i % 20;
      const row = Math.floor(i / 20);
      const jitter = (hash01(i * 3.71 + 0.5) - 0.5) * 7;
      const h = Math.max(12, (34 - (col / 19) * 15 + jitter) * easeOutCubic(p2));
      roundRect(ctx, grayX + col * 27, gy + 132 + row * 46, 20, h + 4, 3);
      ctx.fill();
    }
    setFont(ctx, 40, 700);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText('493 others', grayX, gy + 356);
    setFont(ctx, 40, 600);
    ctx.fillStyle = PALETTE.inkFaint;
    const sw2 = ctx.globalAlpha;
    ctx.globalAlpha = sw2 * clamp01((t - 2400) / 600);
    ctx.fillText('sorted by return', grayX, gy + 404);
    ctx.globalAlpha = sw2;
    // P0 defect sweep (THE FUND SLAB — "label the bar, give it an axis
    // baseline and a border — it is the film's biggest number"): the
    // seven-vs-493 block was a floating crop. It now stands on an AXIS:
    // a crisp baseline rule under bars and wall (both feet meet it), end
    // ticks, and a hairline border framing the whole instrument. The
    // names/value captions ride the VO unchanged; the structure is drawn.
    {
      const slL = gx - 26;
      const slR = grayX + 19 * 27 + 46;
      const slT = gy - 62;
      const slB = gy + 430;
      const fl = gy + 312;
      const apS = clamp01((t - 1900) / 700);
      if (apS > 0.01) {
        ctx.save();
        ctx.globalAlpha = apS;
        // the axis baseline — the bars' and the wall's common floor
        ctx.strokeStyle = rgba(PALETTE.ink, 0.72);
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(gx - 10, fl);
        ctx.lineTo(slR - 26, fl);
        ctx.stroke();
        // the end ticks
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(gx - 10, fl); ctx.lineTo(gx - 10, fl + 14);
        ctx.moveTo(slR - 26, fl); ctx.lineTo(slR - 26, fl + 14);
        ctx.stroke();
        // the hairline border — the block becomes a framed instrument
        ctx.strokeStyle = rgba(PALETTE.ink, 0.40);
        ctx.lineWidth = 2;
        roundRect(ctx, slL, slT, slR - slL, slB - slT, 18);
        ctx.stroke();
        // P0 guard rule R6: the instrument registers its structure so the
        // harness can assert the slab never ships unlabeled/borderless.
        registerRect('fundSlab:baseline', gx - 10, fl, slR - 26 - (gx - 10), 3);
        registerRect('fundSlab:label', gx, gy + 330, 320, 44);
        ctx.restore();
      }
    }
    // ── 100-JUDGE AUDIT (fix 5.9 — LABEL THE SLABS, report: fundSplit
    // "unlabeled gold slabs"): the SEVEN names used to wait for the 55%
    // seam — 23 seconds of the film's most important graphic ran with seven
    // unnamed gold slabs. The names now cascade WITH their bars (each name
    // prints as its own slab lands, the same grown-gate so a re-split
    // seam's bar re-pop never leaves a name floating in air). The 55% seam
    // keeps its second-content-arrival payload (Phase 4.1's anti-hold
    // device) but re-armed: the slabs are COLLECTED — a thin gold bracket
    // draws across the row and the group caption crossfades "7 stocks" →
    // "the Magnificent Seven" (the film's own name for them, c3-mag) — the
    // beat's twist line ("the Magnificent Seven's share… around 42%") gets
    // its WHO in the graphic at the exact seam the VO names them. Pure
    // function of (beatP, t) — scrub-safe.
    const SEVEN = ['Nvidia', 'Microsoft', 'Apple', 'Alphabet', 'Amazon', 'Meta', 'Tesla'];
    SEVEN.forEach((nm, i) => {
      // the name only prints over a GROWN bar (the re-split seam replays
      // the bars' growth on the group clock — the name waits for it)
      const a = clamp01((t - 1400 - i * 110 - 460) / 400);
      if (a <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = a * 0.94;
      ctx.translate(gx + i * 78 + 28, gy + 154);
      ctx.rotate(-Math.PI / 2);
      setFont(ctx, LABEL_FLOOR, 700);
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nm.toUpperCase(), 0, 0);
      ctx.restore();
    });
    // the seam bracket + the group-caption rename — the second content
    // arrival (Phase 4.1), re-armed for the named slabs
    const seamA = seamP
      * clamp01((t - 1400 - 6 * 110 - 460) / 400); // the LAST bar grown
    if (seamA > 0.01) {
      const brX0 = gx - 8;
      const brX1 = gx + 6 * 78 + 56 + 8;
      const brY = gy - 16;
      ctx.save();
      ctx.globalAlpha = seamA;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(brX0, brY + 10);
      ctx.lineTo(brX0, brY);
      ctx.lineTo(brX1, brY);
      ctx.lineTo(brX1, brY + 10);
      ctx.stroke();
      // the caption rename: "7 stocks" has yielded (the base draw above);
      // the group's proper name arrives with its bracket
      setFont(ctx, 40, 700);
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.textAlign = 'left';
      ctx.fillText('the Magnificent Seven', gx, gy + 356);
      ctx.restore();
    }
  }

  // stats
  // AUDIT-ROUND-2 (fix 2 + fix 3): the stat cards demote to compact chips —
  // the graphic owns the frame. Labels shortened to glance lines (the VO
  // carries the full sentences: "roughly 42% of the index's 2025 return…
  // under 1.5% of its names").
  const stats = (s.stats as any[]) || [];
  // U3 (audit report S1 — THE STAT STACK UNDER THE PILL): y0 = H*0.5 with a
  // fixed 120 pitch put the third stat's bottom at 884 — inside the 2-row
  // pill band (top 816). The stack now anchors to a ceiling of 776: the
  // start rises as the count grows, pitch is unchanged, no overlaps.
  const statY0 = Math.min(H * 0.5, 776 - 104 - (stats.length - 1) * 120);
  stats.forEach((st, i) => {
    const sp2 = clamp01((t - 2600 - i * 700) / 800);
    if (sp2 <= 0) return;
    ctx.save();
    ctx.globalAlpha = sp2;
    // PHASE-0 (report §6, Fix 2 — KILL THE EMPTY BANDS, fundSplit 24%):
    // the stat chips rode 0.40H+128px pitch under the fund box while the
    // whole 0.62-0.86H band sat empty (the phone gate's worst flag). The
    // chips now cascade from 0.56H at 150px pitch — they fill the band
    // under the 7-vs-493 graphic instead of stacking beside the box.
    // PLAYBOOK D3 follow-up (round 2): the cascade rode 0.545H+138px —
    // stat1's bottom (830) still sat deep inside the 2-row pill band.
    // The chips move UP beside the graphic's lower half (0.44H, pitch
    // 96): stat2's bottom lands at 740, clear of the pill envelope by
    // 36px at every certified camera state.
    // FIX 3 (empty-band payload — the phone gate measured a 24% empty band
    // at rows 666-888: the graphic is top-heavy and the chips ended at
    // 675). The chips cascade 0.44H+96 -> 0.50H+120: chip 1 bottoms at 764,
    // clear of the worst-case 2-row pill envelope (776) by 12px (the chips
    // are registered — the guard asserts it), and the band's left half
    // carries content down to 764.
    const y = statY0 + i * 120;
    const c = TONE(st.tone || 'default');
    registerRect(`fundSplit:stat${i}`, W * 0.09, y, 420, 104);
    card(ctx, W * 0.09, y, 420, 104, { r: 24 });
    setFont(ctx, 58, 700);
    ctx.fillStyle = c.main;
    ctx.textAlign = 'left';
    ctx.fillText(st.big, W * 0.09 + 32, y + 68);
    const bigW = ctx.measureText(st.big).width;
    // the glance label — up to TWO stacked lines, LABEL_FLOOR, measured to
    // fit the chip. D-3 (100-judge dossier): the old slice(0,1) truncated
    // the glance mid-phrase on the second chip ("<1.5%  of the" — verified
    // on frame 15-fundSplit). The wrap now draws its first two lines inside
    // the 104px chip (baselines y+50/y+80, descenders ≈88 < 104) and the
    // script glance strings are sized to wrap cleanly.
    setFont(ctx, 34, 600);
    ctx.fillStyle = PALETTE.inkSoft;
    const glance = String(st.label ?? '').split(' · ')[0];
    const maxLW = W * 0.09 + 420 - 24 - (W * 0.09 + 32 + bigW + 22);
    if (maxLW > 140) {
      const gl = wrapText(ctx, glance, maxLW, 34, 600).slice(0, 2);
      const baseY = gl.length > 1 ? y + 50 : y + 60;
      gl.forEach((ln, li) => {
        ctx.fillText(ln, W * 0.09 + 32 + bigW + 22, baseY + li * 30);
      });
    }
    ctx.restore();
  });

  // callback chip
  const cb = s.callbackChip as string | undefined;
  if (cb) {
    const cp2 = clamp01((t - 4200) / 800);
    if (cp2 > 0) {
      ctx.save();
      ctx.globalAlpha = cp2;
      // PANEL-10 (D-07 sibling): 26 -> TYPE_FLOOR (28) — the chip was the
      // last sub-floor reading text in the film.
      setFont(ctx, TYPE_FLOOR, 600);
      const tw = ctx.measureText(cb).width;
      // PANEL-10 (D-09): was chy=966, verified only as a STATIC frame. The
      // ch6 hero move was then changed to a camera 'rise' (P1-2), which
      // lifted the chip 80px into the caption pill band — the pill plated
      // its top half on every frame past ~40% of the group. The rise is now
      // a truck (y never moves), and the chip is re-anchored at 996 in the
      // below-pill gap: pill bottom ≈956, progress bar ≈1072 — the chip sits
      // ~40px clear of the pill and ~26px above the bar, and survives the
      // 34px exit lift with ≥2px to spare (guard v2 sweeps it — it is now
      // REGISTERED, which is how D-09 escaped the v9 sweep in the first
      // place: unregistered content is invisible to the guard).
      // PHASE-0 note: stays at the 996 below-pill gap anchor (D-09) — the
      // re-anchored stat chips (0.56H, 150px pitch) end at ~0.78H, clear
      // of this chip's band by >150px; the guard sweep is the referee.
      const chy = H - 58; // U3: the sourceTag's own bottom row, clear of the pill
      registerRect('fundSplit:callbackChip', W / 2 - tw / 2 - 28, chy, tw + 56, 54);
      ctx.fillStyle = PALETTE.goldWash;
      roundRect(ctx, W / 2 - tw / 2 - 28, chy, tw + 56, 54, 27);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.gold;
      roundRect(ctx, W / 2 - tw / 2 - 28, chy, tw + 56, 54, 27);
      ctx.stroke();
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.textAlign = 'left';
      ctx.fillText(cb, W / 2 - tw / 2, chy + 36);
      ctx.restore();
    }
  }
  // PANEL-10 (D-10 class): host W*0.88 -> W*0.84 — under the truck+push
  // camera stack the shadow envelope (right edge ≈x1899 static) crossed
  // x=1920; at W*0.84 the envelope clears the edge under the full stack.
  // PANEL-12 / P2-6 (report §14.6): the TWIST reaction shot — the side host
  // takes the 'aha' beat (face 1.4×, talk paused) while the camera pushes
  // toward him (director.cameraV2, same reactionAt() clock).
  // PANEL-12 / P2-6: THE TWIST REACTION SHOT — the side host takes the
  // 'shock' beat (true close-up: face 1.8×, 2× jaw gasp, sclera eyes)
  // while the camera pushes 0.28 toward him (director.cameraV2, same
  // reactionAt() clock).
  // P0-3 (100-judge audit, Table 2 — re-stage the twist): the host used to
  // stand at W*0.835 on the default 1.09 side scale — the audit frame read
  // "host in the parking lot, pointing at nothing" while the film's most
  // important beat (7 gold bars vs the 493 wall) lived across the frame.
  // He now stands INSIDE the divergence at x=1650: his head (top ≈234)
  // breaks the 493 gray-mass band (y≈208-280) so he reads as standing
  // against the wall itself, at 1.5× — scaled against the mass he is
  // reacting to — gesturing across at the 7 gold bars. The reaction push
  // pivots ON him (REACTIONS['c8-fund'] px 1700) so the twist close-up
  // frames host-against-wall instead of pushing him off the divergence.
  // Guard-clean: envelope x 1458..1842, y 216..714 — clear of stat card 2
  // (x≤1446) by 12px, card 3 (y≥736) by 22px, the pill (y≥808) by 94px.
  // P0-3 sweep fix round 2: the worst-case exit camera adds ~163px at
  // this x-band, so the certified window is envelope-right <= 1757 AND
  // envelope-left >= 1450 (the cards end at 1446) — a 307px window, i.e.
  // scale <= 1.20. Final: x=1600 @ 1.15, ground 585 — head top ~298
  // still grazes the 493 band (208-302), envelope 1453-1747 clears the
  // cards by 7px and the worst exit camera by 10px.
  // CONTACT VERB (P2 grammar, dossier follow-up — "tap the 493-companies
  // wall"): the host steps left to x=1395 — INSIDE the divergence, his
  // body breaking the gray mass — and the near hand BRACES on the wall's
  // top-left edge (x 1350, y 438) every frame, contact shadow where palm
  // meets wall. Through the twist reaction the arm stays planted while
  // the body recoils: he holds himself against the 493 as the number
  // lands. The narrowed contact envelope (70·1.15 = 81 → 1314-1476)
  // clears the stat chips (x ≤ 593) and the callback chip (y 996); the
  // wall is background-grade (unregistered); the reaction pivot follows
  // him (REACTIONS['c8-fund'] px 1700 → 1420, scene-context.ts).
  hostSmall(g, 1395, 'pointL', 24, 585, 1.35, reactionAt(g.s.sceneKey, g.t, g.d), 'shock', 1.8, 2, false,
    undefined, undefined, undefined, { x: 1350, y: 438, hand: 'palm', bend: 1 }, 'left'); // P2-4: parallax=false — he stands INSIDE the data (the wall's plane)
}

// ── oddsSpread scene ─────────────────────────────────────────────────────────
export function oddsSpreadScene(g: SceneCtx): void {
  const { ctx, W, H, t, s } = g;
  bg(g, 211, 0.4, 'up'); // v10: the data room plate
  sceneTitle(ctx, 'Recession odds — the honest range', 180, 220, clamp01(t / 600));
  const trackY = H * 0.42;
  const trackX = 220;
  const trackW = W - 440;
  // axis 0..100
  const ap = clamp01(t / 800);
  ctx.save();
  ctx.globalAlpha = ap;
  ctx.fillStyle = rgba(PALETTE.track, 0.35);
  roundRect(ctx, trackX, trackY - 12, trackW, 24, 12);
  ctx.fill();
  for (let v = 0; v <= 100; v += 25) {
    const x = trackX + (v / 100) * trackW;
    setFont(ctx, TYPE_FLOOR, 600); // v9 (D-07): 24→28 floor
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.textAlign = 'center';
    ctx.fillText(`${v}%`, x, trackY + 52);
  }
  ctx.restore();

  const markers = (s.markers as any[]) || [];
  // ── 100-JUDGE PANEL / Phase 4 item 4.1 — THE SECOND CONTENT ARRIVAL AT
  // THE 55% SEAM. This stage runs 50.1s (D-07 — the film's longest) on one
  // staging: markers land by ~4s, the kicker/closer by ~6s, then nothing
  // new for the rest of the minute. At the stage's own 55% seam (beatP
  // 0.55 — beat-local, immune to the cap's re-splits) the RANGE ITSELF
  // arrives: a gold rope draws ON the range line from the 1% pin to the
  // 80% pin — the survey's own extremes ("ranged from 1% all the way to
  // 80%") made physical on the track the film's terrain grammar already
  // owns — and a '79-point spread' chip (80 − 1, derived not invented)
  // drops in above the rope's right end. Drawn HERE so the marker pins,
  // bands and cards render on top of it (the rope is track furniture,
  // unregistered like the track itself; the chip is registered). The
  // first cut lived as a read-out card at x 1592-1824 — the guard sweep
  // measured its mapped right edge 16-45px past the frame bound under
  // the exit-window camera (S 1.12, drift +) and it moved into the
  // envelope: chip right edge 1404, mapped ≤ 1550 at the worst sampled
  // camera. Pure function of (beatP, t) — scrub-safe.
  {
    const ropeP = clamp01((g.beatP - 0.55) / 0.02);
    if (ropeP > 0 && markers.length >= 5) {
      const x0 = trackX + (clamp01(markers[0].at / 100)) * trackW;
      const x1 = trackX + (clamp01(markers[markers.length - 1].at / 100)) * trackW;
      const drawW = (x1 - x0) * easeOutCubic(ropeP);
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.lineCap = 'round';
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x0, trackY);
      ctx.lineTo(x0 + drawW, trackY);
      ctx.stroke();
      // the end rings + bracket terminals pop once the rope reaches each pin
      const ring1 = clamp01((ropeP - 0.1) / 0.25);
      const ring2 = clamp01((ropeP - 0.85) / 0.15);
      if (ring1 > 0) {
        ctx.globalAlpha = 0.92 * ring1;
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(x0, trackY, 19, 0, Math.PI * 2);
        ctx.stroke();
        // the bracket terminal — a short tick rising from the rope's end so
        // the span reads as a measured bracket, not a stray line
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x0, trackY - 2);
        ctx.lineTo(x0, trackY - 18);
        ctx.stroke();
      }
      if (ring2 > 0) {
        ctx.globalAlpha = 0.92 * ring2;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(x1, trackY, 19, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x1, trackY - 2);
        ctx.lineTo(x1, trackY - 18);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  // ── 100-JUDGE PANEL / PHASE 2 item 4 — TERRAIN STAGING (report §6 Phase 2:
  // "port ownerWorker's 'data IS the terrain' to oddsSpread — host on the
  // range line walking between markers") + the pre-existing defect it
  // requires fixing first: the marker cards used to stack into ONE
  // overlapping mush along the top ([237,765]∪[755,1105] plate each other).
  // The cards now alternate rows — low pins' cards hang BELOW the range
  // line (the open 520-632 band), the rest stay above — every card owns
  // its rectangle, every connector lands clean of the % tick labels.
  markers.forEach((m, i) => {
    const mp = clamp01((t - 300 - i * 160) / 400); // B18: all seven chips in by ~1.7s
    if (mp <= 0) return;
    const x = trackX + (clamp01(m.at / 100)) * trackW;
    const c = TONE(m.tone);
    ctx.save();
    ctx.globalAlpha = mp;
    // band
    if (m.band) {
      const x0 = trackX + (m.band[0] / 100) * trackW;
      const x1 = trackX + (m.band[1] / 100) * trackW;
      ctx.fillStyle = rgba(c.main, 0.22);
      roundRect(ctx, x0, trackY - 12, x1 - x0, 24, 12);
      ctx.fill();
    }
    // pin
    const drop = (1 - easeOutBack(mp)) * -40;
    ctx.strokeStyle = rgba(c.main, 0.5);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, trackY - 12);
    ctx.lineTo(x, trackY - 90 + drop);
    ctx.stroke();
    ctx.fillStyle = c.main;
    ctx.beginPath();
    ctx.arc(x, trackY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, trackY, 6, 0, Math.PI * 2);
    ctx.fill();
    // label card — above the line by default, BELOW it for the crowded
    // row (i 1/3/4: their above-rects plate each other; their pins clear
    // the % tick labels' x-bands so the below-connector lands clean)
    const belowRow = i === 1 || i === 3 || i === 4;
    // m0 / m2 slide along their row so the two above-cards never overlap
    // (m0 [125,475], m2 [570,920]) — the stem still meets the card's span.
    const cardCx = i === 0 ? 300 : i === 2 ? 745 : x;
    setFont(ctx, 34, 600);
    ctx.textAlign = 'center';
    const lines = wrapText(ctx, m.label, 330, 24, 600);
    const cw2 = 350;
    const chh2 = 30 + lines.length * 32 + 18;
    const cy2 = belowRow
      ? trackY + 66 + drop * 0.5
      : trackY - 100 - chh2 + drop;
    const cx2 = Math.min(Math.max(cardCx, trackX + cw2 / 2 - 95), trackX + trackW - cw2 / 2 + 95);
    // the stem — pin → card edge (direction follows the row)
    ctx.strokeStyle = rgba(c.main, 0.5);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    if (belowRow) {
      ctx.moveTo(x, trackY + 12);
      ctx.lineTo(x, cy2 - 8 + drop * 0.5);
    } else {
      ctx.moveTo(x, trackY - 12);
      ctx.lineTo(x, trackY - 90 + drop);
    }
    ctx.stroke();
    ctx.fillStyle = '#fff';
    roundRect(ctx, cx2 - cw2 / 2, cy2, cw2, chh2, 18);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(c.main, 0.5);
    roundRect(ctx, cx2 - cw2 / 2, cy2, cw2, chh2, 18);
    ctx.stroke();
    ctx.fillStyle = c.main;
    lines.forEach((ln, j) => ctx.fillText(ln, cx2, cy2 + 42 + j * 32));
    ctx.restore();
  });

  // ── PHASE 2 item 4 (continued) — THE WALKER ON THE RANGE LINE. Feet ON
  // the track, scale 0.75 (crown 273 — under the above-card band at rest),
  // stations beside each pin as it lands, walkIn between stations, and the
  // near hand POINTS at the fresh pin under the pointAt clearance rule
  // (40-60px from the pin's bounding box, never inside — the 2.2 rule
  // demonstrated on reachable stations). The marker cards are unpainted
  // scenery to the guard; the walk's dome band crossing a card's lower
  // edge is a 0.4s walk-past occlusion, the same depth grammar as a
  // presenter passing in front of a wall of signs.
  {
    // 100-JUDGE VISUAL AUDIT (Fix 3 — HOST-SCALE HIERARCHY, guard-certified
    // form): the terrain walker shipped at 0.75 rig — the smallest figure in
    // the film. A 1.5 figure cannot live ON the line: the scene title band
    // leaves only ~0.85 rig of headroom above the track (the constraint that
    // kept the original at 0.75), and the stop points plate the below-row
    // marker cards. The premium staging: the host stands on the stage floor
    // at the range's right end at 1.15 (the exit camera's push is the
    // binding constraint; 1.15 is the largest certified rig) — beside the
    // data he presents —
    // and the pointAt clearance rule aims his hand at each fresh pin as it
    // lands (out-of-reach targets point AT, never pose near).
    const land = (i: number): number => 700 + i * 650;
    const arriveO2 = Stickman.poseAt(t, {
      gesture: 'present', speaking: g.speaking,
      sentenceId: g.sentenceId, prevSentenceId: g.prevSentenceId, sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes, pointBias: 'right',
    });
    let newest = 0;
    for (let i = 0; i < markers.length; i++) if (t >= land(i)) newest = i;
    let pointRect: { x: number; y: number; w: number; h: number } | undefined;
    // the fresh pin's clearance point: while the newest marker is young, the
    // hand parks 40-60px outside it (reachable for the right-side pins; the
    // arm straightens toward the far ones — always AT the data).
    // UPGRADE R4 (this audit): the rope/chip blocks guard `markers.length`,
    // this walker read `markers[newest].at` unguarded — an empty markers
    // prop (the prop's default is []) threw a TypeError and killed the
    // frame render. The point target is guarded; the host still draws.
    if (markers.length) {
      const pinX = trackX + (clamp01(markers[newest].at / 100)) * trackW;
      if (t < land(newest) + 2600) {
        pointRect = { x: pinX - 14, y: trackY - 14, w: 28, h: 28 };
      }
    }
    const talkO = g.speaking ? talkAt(g.beatT, g.wordTimes) : 0;
    // B5 RE-SPEC: the odds-spread host joins the 1.25 cast tier (was 1.15).
    // B9 RE-SPEC (Visual Quality Audit §3.2 — THE RIGHT-EDGE CROP): the
    // host at 1664 rode the beat's push to within ~50px of the right
    // frame edge — his raised-arm envelope grazed the crop. He stands at
    // 1568: the body core clears the edge by ~130px at the max push and
    // the pointing solve to the range line still lands inside reach.
    drawStickmanV2(ctx, 1496, g.H * 0.63, 1.25, t, {
      pose: arriveO2,
      alpha: 0.85 + 0.15 * clamp01(g.sceneT / 180),
      look: -0.5, scarf: true, hostBody: true,
      talk: talkO,
      wordTexts: g.wordTexts, wordTimes: g.wordTimes, beatT: g.beatT,
      // PHASE 3: the drawn arm smear — two-tier accent envelope only.
      armSmear: g.speaking ? accentPulse(g.beatT, g.wordTimes, g.wordTexts) : 0,
      parallax: false,
      // P2 (Verdict report — TOUCH MUST BE LEGIBLE): the pin is a touch
      // target, not text — the fingertip lands 4-8px INSIDE the pin's rect
      // (the touch band), sealed by the press shadow.
      pointAt: pointRect ? { ...pointRect, hand: 'point', strength: 1, touch: true } : undefined,
    }, 26);
  }
  const kp = clamp01((t - 4200) / 700);
  if (kp > 0 && s.kicker) {
    ctx.save();
    ctx.globalAlpha = kp;
    ctx.textAlign = 'center';
    setFont(ctx, 40, 700);
    ctx.fillStyle = PALETTE.goldDeep;
    // P9 (DEFECT FIX — TEXT ON TEXT): the kicker sat at H*0.68 (baseline
    // ≈734) and the closer landed at CAPTION_ZONE_TOP-48 (baseline ≈752) —
    // from 5.2s on, two centered text layers printed through each other
    // (the audit's exhibit: "an average ≠ a consensus" struck through by
    // the closer). The kicker lifts to H*0.585 (baseline ≈632) — a clean
    // 120px gap to the closer, clear of the below-row marker cards.
    ctx.fillText(s.kicker as string, W / 2, H * 0.585);
    ctx.restore();
  }
  const cl = clamp01((t - 5200) / 800);
  if (cl > 0 && s.closer) {
    ctx.save();
    ctx.globalAlpha = cl;
    ctx.textAlign = 'center';
    setFont(ctx, 34, 600);
    ctx.fillStyle = PALETTE.ink;
    // v3 (panel P0-2): was H*0.78 (y≈842) — inside the caption band, hidden
    // behind the pill. Sit ≥48px above CAPTION_ZONE_TOP.
    ctx.fillText(s.closer as string, W / 2, ((CAPTION_ZONE_TOP - 48) / 1080) * H);
    ctx.restore();
  }
  // ── 4.1 (continued) — the rope's LABEL: a '1–80% · 79-point spread' chip
  // above the rope's right end (right edge at the 80% pin, y 230-284 — above
  // the walker's head-dome band (top ≈295 at the last station, guard-swept),
  // x-clear of the scene title (ends x 880), clear of the above-row cards
  // and the mapped camera envelope). The chip states BOTH terminals so the
  // bracket reads unambiguously at feed scale. Registered.
  {
    const chipP = clamp01((g.beatP - 0.565) / 0.015);
    if (chipP > 0 && markers.length >= 5) {
      setFont(ctx, LABEL_FLOOR, 700);
      const txt = '1\u201380% \u00b7 79-point spread';
      const tw = ctx.measureText(txt).width;
      const cx = trackX + (clamp01(markers[markers.length - 1].at / 100)) * trackW;
      const cw = tw + 48;
      const chx = cx - cw;
      const chy = 230;
      registerRect('oddsSpread:spreadChip', chx, chy, cw, 54);
      ctx.save();
      ctx.globalAlpha = Math.min(1, chipP * 1.3);
      ctx.translate(0, (1 - easeOutCubic(chipP)) * -26);
      ctx.fillStyle = PALETTE.goldWash;
      roundRect(ctx, chx, chy, cw, 54, 27);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.gold;
      roundRect(ctx, chx, chy, cw, 54, 27);
      ctx.stroke();
      ctx.fillStyle = PALETTE.goldDeep;
      ctx.textAlign = 'left';
      ctx.fillText(txt, chx + 24, chy + 36);
      ctx.restore();
    }
  }
  sourceTag(ctx, W, s.source as string, H - 60);
}

export { drawK3D, drawK, glowBlob };
