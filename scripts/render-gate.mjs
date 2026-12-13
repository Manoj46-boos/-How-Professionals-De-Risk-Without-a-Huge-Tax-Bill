/**
 * render-gate — U7 (audit report — THE CAPTION-BAND LAW, MECHANICAL).
 * Sweeps a cut with the collision guard and FAILS (exit 1) when any content
 * rect crosses the caption pill band or the fixed furniture — the classes
 * the audit counted in the tens of thousands. Declared figure-vs-plot
 * contact staging is measured by the existing 'host' class and is NOT a
 * gate failure.
 *
 * Usage: node scripts/render-gate.mjs <buildDir> <cut> [--every N]
 */
import path from 'node:path';
import { createRequire } from 'node:module';

const [buildDirArg, cutArg, , everyArg] = process.argv.slice(2);
const buildDir = path.resolve(process.cwd(), buildDirArg || '.render-check-build');
const cut = cutArg || 'first';
const every = Number(everyArg || process.argv[5] || 3);
const req = createRequire(path.join(process.cwd(), 'package.json'));
const { createCanvas, registerFont } = req('canvas');
for (const [f, fam, w] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(process.cwd(), 'public', 'fonts', f), { family: fam, weight: String(w) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { buildCutTimeline } = await import(path.join(process.cwd(), 'scripts', 'rebase-timeline.mjs'));
const { drawFrame } = req(path.join(buildDir, 'director.js'));
const { collisionGuard } = req(path.join(buildDir, 'collision.js'));
const { tl } = buildCutTimeline({ buildDir, cut, audioDir: null });

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
const OPTS = { captions: 'karaoke', channelName: 'The Data Desk', nextVideoTitle: 'The Zero-Cost Collar, Explained in 12 Minutes', watermark: true, progressBar: true };
collisionGuard.enabled = true;

let bad = 0, checked = 0;
const seen = new Map();
for (let f = 0; f < tl.totalFrames; f += every) {
  const ms = Math.min((f / 30) * 1000, tl.durationMs - 1);
  drawFrame(ctx, tl, ms, OPTS);
  checked++;
  for (const v of collisionGuard.violations || []) {
    const id = String(v.id || '');
    const kind = String(v.kind || '');
    const isLaw = kind === 'pill' || kind === 'fixed'
      || /pill|caption|chapterslug|:slab|footer|fundSplit:callback/i.test(id);
    if (!isLaw) continue;
    bad++;
    seen.set(id, (seen.get(id) || 0) + 1);
    if (bad <= 15) console.log(`  violation @${Math.round(ms)}ms: ${id}`);
  }
}
console.log(`gate: checked ${checked} frames (every ${every}), law violations: ${bad}`);
if (bad > 0) {
  console.log('top offenders:');
  [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
    .forEach(([id, n]) => console.log(`  ${n}  ${id}`));
  process.exit(1);
}
console.log('gate passed — the caption band is clean.');
