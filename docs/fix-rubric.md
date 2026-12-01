# Fix Rubric — one pass/fail check per flaw (S/V) and upgrade (U)

Score = checks passed / total. A **flaw** passes when the problem no longer appears in the
after-render at the same scene/timestamp; an **upgrade** passes when the after-render shows the
new capability working. Motion items are verified with a two-frame delta; the rest with single
frames. Every design choice below follows a benchmark named in the Part-3 research base
(Alan Becker's published animation standard; Kurzgesagt-style scene-cap pacing; the finance-niche
feed norm that numbers are screenshots and must carry correct units; platform retention data —
55% lost in 60 s, good = 40–50% for 10–30 min videos).

## Flaws / bugs (Part 2)

| ID | Check (pass condition) | Design choice | Benchmark |
|----|------------------------|---------------|-----------|
| S1 | `e6-decay`/`e3-decay` render a real line chart (axes, series, legend, host pointing) — no host-card fallback, no K-economy kicker | New `decayCurvesScene` drawer + registry entry + beat props | Finance-explainer norm: the cited evidence appears on screen when cited |
| S2 | Watermark text ends ≥30px inside the right frame edge on every sampled frame | Measure-then-draw lockup (ingot + text) right-aligned | Brand mark must never clip (premium template test) |
| S3 | No host beat shows "Markets near record highs…" or "THE K-SHAPED ECONOMY" | Derive-or-omit fallbacks; empty chip/sub simply not drawn | Wrong-film copy = template tell (report S3) |
| S4 | Kill card items/hazards come from the beat; items never overflow the slab | `items`/`hazards` props + pitch derived from item count | Retention device must match narration (report S4) |
| S5 | Bessembinder counter prints "N of 100" with N=4; band cradles 4 dots | Counter/band read `total`/`highlight` props | Data correctness at feed scale |
| S6 | statCards hero = declared `hero` prop; no truncated chip; no chip duplicating the hero | Explicit hero flag + biggest-$ fallback + run-continuity; chips drop duplicates | Focal point = narration's number |
| S7 | Money/bp bars print `$…`/`bp` (no stray "+…%") | `valueText` pass-through in `barRow` | Units are the product in the top-CPM niche |
| S8 | Chapter-card map shows 9 numerals, current one gold | Map uses real `totalChapters` | Navigation must not contradict the rail |
| S9 | Comment bubbles are film-scoped; none plates the question/sub | `comments` prop + bubble row moved below the sub band | CTA frame must be clean |
| S10 | No ledger label/value overlap on any sampled card | Collision-aware label clamp (measure both runs) | Numbers readable |
| S11 | Each chapter has a firing hero camera move (2-frame pixel delta > threshold at the hero window) | HERO_MOVES re-keyed to this film's scene types | One signature gesture per chapter |
| S12 | Room rails are exit-themed on 3 sampled chapters; no "+18%/72 ODDS" text | `chapterFamily` re-map + 6 compact rail families | Ambient furniture = world-building, not re-skin |
| S13 | Held-object prop draws on driftChart/appleCase/ruleChange/poolFund; coinStack on lockup | Ledger entries added | Character-to-object contact coverage |
| S14 | No K glyphs in sparkles/chapter flanks/tile seals — ingot everywhere | `drawIngot` replaces `drawK` at brand sites | One mark, repeated (brand system) |
| S15 | Signpost walk completes (foot planted) before card fade-out | Walk window 700 ms ≤ visible card time | A walk whose landing is unseen reads as a glitch |
| S16 | U20 block hoisted out of the cut-time loop (grep) | Code-only | — |
| S17 | Exit style and dissolve style share one rotation (grep + boundary frame) | Single modulo base | Transitions calibrated |
| S18 | Save-prompt chip visible (not under the caption pill) | Chip moved to the top chip row | The ask must be seen |
| S19 | Statement beats suppress near-duplicate captions | Dedup threshold 0.35 on statement types | One idea, one voice per frame |
| S20 | e2-punch / e6-point carry the dotPayoff payload (dots visible) | Prop wired on two beats | Density payload on statement frames |
| S21 | No TYPE_FLOOR clamp warning on co-deal; source line fits | Width/sizing fix | Floors hold |
| S22 | End screen badge shows the film's stat; tagline from config; "NEXT" | Props replace hardcoded old-film strings | Last frame is screenshotted |

Scene-level fixes (Part 2 §4.2): V1 crossChart axis $ + endpoint labels; V2 UNH x-dates; V3 stamp
semantics (negative stamps lose the teal check); V4/V5 distBars numeral + explainer placement; V6
dotGrid host contact; V7 taxStack host off the verdict; V8 conveyor dated cards; V9 quote kicker
collision; V10 lockup duplicate chip; V11 poolFund label wrap + slice clipping; V12 driftChart
endpoint labels on tips; V13 explodeGrid count label + explode origin; V14 napkin spacing; V15
payoff $ axis + ceiling chip; V17 flowCharity node labels; V18 lsLeverage duplicate kicker; V19
appleCase ledger fit; V20 sequenceStack tone; V21 decisionTable baselines + chip; V22 exitTiles
tile-6 subtitle; V23 srcCite pillar floors.

## Upgrades (Part 3)

| ID | Check | Benchmark |
|----|-------|-----------|
| U1 | Identity/data layer shows no wrong-film content in the sampled sweep (S1–S13 frames clean) | Template-vs-own-film test |
| U2 | Reaction close-up (camera push + DOF veil) fires on ≥3 new keys | Reaction shots on hero numbers |
| U3 | Cold-open conflict numerals in the first 2 s; statement beats carry payloads; save ask visible | Conflict-first hook; visible change every few seconds |
| U4 | Ingot burst + ingot chapter flanks on 3 frames | One owned mark |
| U5 | Hand-anchored props visible on ≥3 scenes; walk-out completes on an editorial exit | Character touches what it explains |
| U6 | Finishing pass (S15/S22/S19) renders clean | Polish |
| U7 | `scripts/render-kaggle.mjs` renders an mp4 headless in this sandbox (smoke) | Kaggle CPU + HF path |
| U8 | `frame-dump --nocaps` thumbnail has no caption pill | Thumbnail-first frames |
