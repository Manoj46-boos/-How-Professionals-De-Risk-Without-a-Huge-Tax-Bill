/**
 * qa-perceptual — F-38 / U6 (premium visual review): the two perceptual
 * gates the previous QA classes missed, both measured on RENDERED output.
 *
 *   --contrast <frame.png | dir>   the gold-contrast census: clusters the
 *       frame's pixels against the palette's gold text tokens and fails any
 *       text-like cluster that renders below the readability bar
 *       (raw gold #C9A227 = 1.91:1 on paper — never acceptable as text;
 *       goldDeep #8F6E12 = 3.76:1 — display type only, 3:1 large-text bar;
 *       goldText #7A5C0C = 4.8:1 — passes the 4.5:1 reading bar).
 *       Decorative strokes (bbox height < 20px) and solid fills
 *       (density > 0.6) are out of scope — the gate convicts TEXT only.
 *
 *   --figures --at <ms> [--cut first]  the figure-staging gate: draws one
 *       frame through the real engine, then reads the runtime registries
 *       (keepout.figureRects + collision.readingRects) and fails when
 *       (a) two figure envelopes overlap > 12% of the smaller one (the
 *       trio-tangle class) or (b) a figure envelope intersects a reading
 *       text rect (the D1 feet-over-label class).
 *
 * Exit 1 on any violation. Designed to join render-kaggle's --gate chain.
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont, loadImage } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');

const arg = (name, def = undefined) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const flag = (name) => process.argv.includes(`--${name}`);

function ensureBuild(extra = []) {
  if (fs.existsSync(path.join(BUILD, 'director.js'))) return;
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'cadence', 'scene-context', 'scene-props', 'scale-law', 'composition', 'stage', 'collision', 'perception',
    'scenes-host', 'scenes-data', 'scenes-text', 'scenes-finance', 'analytics', 'script-data',
    'timeline', 'director', 'thumbnail', 'shorts', 'performances',
    'expressions-v3', 'hands-v3', 'anti-bunch', ...extra,
  ].filter((f) => fs.existsSync(path.join(REPO, 'src', 'lib', 'engine', f + '.ts')))
    .map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(['node_modules/.bin/tsc', ...files, '--outDir', BUILD,
    '--module', 'commonjs', '--moduleResolution', 'node', '--target', 'es2022',
    '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO });
}

// ── mode A: the gold-contrast census ────────────────────────────────────────
const TOKENS = [
  { name: 'gold', rgb: [201, 162, 39], minRatio: 999 },        // never acceptable as text
  { name: 'goldDeep', rgb: [143, 110, 18], minRatio: 999, displayOk: 34 }, // display >=34px bbox ok
  { name: 'goldText', rgb: [122, 92, 12], minRatio: 0 },       // the reading-size gold — always ok
  { name: 'goldDisplay', rgb: [223, 185, 78], minRatio: 0 },   // declared display numerals — out of scope
];
const PAPER = [235, 228, 210];
const lum = (rgb) => {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
};
const ratioOf = (a, b) => {
  const L1 = lum(a), L2 = lum(b);
  return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
};
console.log('reference ratios on paper: gold %.2f, goldDeep %.2f, goldText %.2f',
  ratioOf([201, 162, 39], PAPER), ratioOf([143, 110, 18], PAPER), ratioOf([122, 92, 12], PAPER));

async function contrastCensus(file) {
  const img = await loadImage(file);
  const c = createCanvas(img.width, img.height);
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data;
  const W = img.width, H = img.height;
  // gold-family mask, downsampled 2x
  const gw = Math.floor(W / 2), gh = Math.floor(H / 2);
  const mask = new Uint8Array(gw * gh); // 0 none, 1+ = token index+1
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const i = ((y * 2) * W + (x * 2)) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (!(r > 110 && r > g + 15 && g > b + 15)) continue;
      // the rig's costume gold (#B08A1E vest, #DFB94E scarf facets) is
      // costume, not typography — pixels closer to the vest tone than to
      // any text token are out of scope
      const dv = Math.abs(r - 176) + Math.abs(g - 138) + Math.abs(b - 30);
      // nearest-token classification — goldText (#7A5C0C) sits within a
      // loose tolerance of goldDeep (#8F6E12); first-match would convict
      // the compliant token's own pixels
      let best = -1, bestD = 76;
      for (let tk = 0; tk < TOKENS.length; tk++) {
        const d = Math.abs(r - TOKENS[tk].rgb[0]) + Math.abs(g - TOKENS[tk].rgb[1]) + Math.abs(b - TOKENS[tk].rgb[2]);
        if (d < bestD) { bestD = d; best = tk; }
      }
      if (best >= 0 && dv >= bestD) mask[y * gw + x] = best + 1;
    }
  }
  // connected components (8-neighbour, iterative flood)
  const seen = new Uint8Array(gw * gh);
  const violations = [];
  const stack = [];
  for (let sy = 0; sy < gh; sy++) {
    for (let sx = 0; sx < gw; sx++) {
      const si = sy * gw + sx;
      if (!mask[si] || seen[si]) continue;
      const tk = mask[si] - 1;
      stack.length = 0; stack.push(si); seen[si] = 1;
      let count = 0, x0 = gw, x1 = 0, y0 = gh, y1 = 0;
      while (stack.length) {
        const ci = stack.pop();
        const cy = Math.floor(ci / gw), cx = ci % gw;
        count++;
        if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
        if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const ni = ny * gw + nx;
          if (mask[ni] === tk + 1 && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
        }
      }
      const bw = (x1 - x0) * 2, bh = (y1 - y0) * 2, px = count * 4;
      if (px < 260 || bh < 20) continue;            // noise + hairline decor out of scope
      const density = px / Math.max(1, bw * bh);
      if (density > 0.55) continue;                 // solid fills out of scope
      if (bw > W * 0.92 && bh > H * 0.6) continue;  // whole-frame merged wash — decor mix
      // border-ring detection: a card/keyline frame hugs its bbox edges —
      // sample the perimeter; >55% coverage = a frame, not text
      let peri = 0, periHit = 0;
      for (let x = x0; x <= x1; x++) {
        for (const yy of [y0, y1]) { peri++; if (mask[yy * gw + x] === tk + 1) periHit++; }
      }
      for (let y = y0; y <= y1; y++) {
        for (const xx of [x0, x1]) { peri++; if (mask[y * gw + xx] === tk + 1) periHit++; }
      }
      if (peri > 0 && periHit / peri > 0.55) continue; // frame/keyline — decor
      // hollow-core detection: rings (magnifier, funnel ring, seal) keep
      // their bbox CORE gold-free — text fills its core
      const cxm = Math.floor((x0 + x1) / 2), cym = Math.floor((y0 + y1) / 2);
      const coreW = Math.max(2, Math.floor((x1 - x0) * 0.25)), coreH = Math.max(2, Math.floor((y1 - y0) * 0.25));
      let coreGold = 0, coreTot = 0;
      for (let y = cym - coreH; y <= cym + coreH; y++) for (let x = cxm - coreW; x <= cxm + coreW; x++) {
        if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
        coreTot++; if (mask[y * gw + x] === tk + 1) coreGold++;
      }
      if (coreTot > 0 && coreGold / coreTot < 0.04) continue; // ring — decor
      // local-backdrop test: reading text sits on the paper family; a
      // chevron on an emerald button is chrome on a plate, out of scope
      const band = 6;
      let bgR = 0, bgG = 0, bgB = 0, bgN = 0;
      for (let y = Math.max(0, y0 * 2 - band); y < Math.min(H, (y1 + 1) * 2 + band); y += 3) {
        for (let x = Math.max(0, x0 * 2 - band); x < Math.min(W, (x1 + 1) * 2 + band); x += 3) {
          const inside = x >= x0 * 2 && x <= (x1 + 1) * 2 && y >= y0 * 2 && y <= (y1 + 1) * 2;
          if (inside) continue;
          const i = (y * W + x) * 4;
          bgR += data[i]; bgG += data[i + 1]; bgB += data[i + 2]; bgN++;
        }
      }
      if (bgN > 0) {
        const bg = [bgR / bgN, bgG / bgN, bgB / bgN];
        const paperish = bg[0] > 200 && bg[1] > 190 && bg[2] > 170 && bg[0] >= bg[2];
        if (!paperish) continue; // element on a colored plate — chrome, not reading text
      }
      const t = TOKENS[tk];
      if (t.name === 'gold') violations.push(`${path.basename(file)}: raw gold text-like component ${bw}x${bh}px (${px}px) at (${x0 * 2},${y0 * 2}) — 1.91:1, below every text bar`);
      else if (t.name === "goldDeep" && bh < 24) violations.push(`${path.basename(file)}: goldDeep component only ${bh}px tall at (${x0 * 2},${y0 * 2}) — reading-size gold must use goldText (4.9:1)`);
    }
  }
  return violations;
}

// ── mode B: the figure-staging gate ─────────────────────────────────────────
function figureGate() {
  ensureBuild();
  for (const [f, family, weight] of [
    ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
    ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
  ]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
  globalThis.document = { createElement: () => createCanvas(192, 192) };
  globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };
  const { SCRIPT, FIRST_UPLOAD_CUT } = require(path.join(BUILD, 'script-data.js'));
  const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
  const { drawFrame } = require(path.join(BUILD, 'director.js'));
  const keepout = require(path.join(BUILD, 'keepout.js'));
  const collision = require(path.join(BUILD, 'collision.js'));
  const sd = require(path.join(BUILD, 'script-data.js'));
  const CUT = flag('cut') ? arg('cut', 'first') : null;
  if (CUT === 'first') sd.SCRIPT = FIRST_UPLOAD_CUT;
  const at = Number(arg('at', 0));

  function estWords(text) {
    const words = text.split(/\s+/).filter(Boolean);
    const out = []; let t = 0;
    for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
    return { words: out, durMs: Math.round(t) };
  }
  const manifest = { lines: {} };
  (CUT === 'first' ? FIRST_UPLOAD_CUT : SCRIPT).forEach((chapter, ci) => {
    chapter.beats.forEach((beat, bi) => {
      const { splitSentences } = require(path.join(BUILD, 'easing.js'));
      splitSentences(beat.vo).forEach((text, si) => {
        const { words, durMs } = estWords(text);
        manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
      });
    });
  });
  const tl = buildTimeline(manifest, 30);
  const canvas = createCanvas(1920, 1080);
  const ctx = canvas.getContext('2d');
  drawFrame(ctx, tl, at, { captions: 'karaoke', channelName: 'The Data Desk', watermark: true, progressBar: true });

  const rawFigs = keepout.figureRects();
  // dedupe split-phase registrations of the same figure (far/rest draws the
  // same envelope twice; parallax may shift the two passes a few px) —
  // figures within 90px on the same label stem are ONE figure.
  const figs = [];
  for (const f of rawFigs) {
    const stem = f.label.split('@')[0];
    const dup = figs.find((g) => g.label.split('@')[0] === stem && Math.abs(g.x - f.x) < 90 && Math.abs(g.y - f.y) < 40);
    if (!dup) figs.push(f);
  }
  if (process.env.PERCEPTUAL_DEBUG) console.log('figures:', rawFigs.map((f) => `${f.label} [${Math.round(f.x)},${Math.round(f.y)} ${Math.round(f.w)}x${Math.round(f.h)}]`).join(' | '));
  const reads = collision.readingRects();
  const violations = [];
  for (let i = 0; i < figs.length; i++) {
    for (let j = i + 1; j < figs.length; j++) {
      const a = figs[i], b = figs[j];
      const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
      const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      const inter = ox * oy;
      const smaller = Math.min(a.w * a.h, b.w * b.h);
      if (smaller > 0 && inter / smaller > 0.12) {
        violations.push(`figures "${a.label}" and "${b.label}" overlap ${(100 * inter / smaller).toFixed(0)}% of the smaller envelope at t=${at}ms`);
      }
    }
    const f = figs[i];
    for (const r of reads) {
      const ox = Math.max(0, Math.min(f.x + f.w, r.x + r.w) - Math.max(f.x, r.x));
      const oy = Math.max(0, Math.min(f.y + f.h, r.y + r.h) - Math.max(f.y, r.y));
      if (ox * oy > 160) violations.push(`figure "${f.label}" plates reading text "${r.label}" (${Math.round(ox)}x${Math.round(oy)}px) at t=${at}ms`);
    }
  }
  console.log(`figure gate @${at}ms: ${figs.length} figure envelopes, ${reads.length} reading rects`);
  return violations;
}

// ── main ─────────────────────────────────────────────────────────────────────
(async () => {
  ensureBuild();
  const all = [];
  if (flag('contrast')) {
    const target = arg('contrast');
    const files = fs.existsSync(target) && fs.statSync(target).isDirectory()
      ? fs.readdirSync(target).filter((f) => f.endsWith('.png')).map((f) => path.join(target, f))
      : [target];
    for (const f of files) all.push(...await contrastCensus(f));
    console.log(`contrast census: ${files.length} frame(s) scanned`);
  }
  if (flag('figures')) all.push(...figureGate());
  if (all.length) {
    console.error(`\nPERCEPTUAL GATE FAILED — ${all.length} violation(s):`);
    for (const v of all) console.error('  !! ' + v);
    process.exit(1);
  }
  console.log('perceptual gate: CLEAN');
})();
