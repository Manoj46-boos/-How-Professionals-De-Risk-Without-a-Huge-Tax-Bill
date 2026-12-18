/**
 * chapter-cuts — U9 (premium review Part 3): one render, three products.
 * Emits the chapter cut ranges (6-8 min chapter uploads), the Shorts
 * window (the crossing-chart hook) and YouTube chapter timestamps from
 * the built timeline — assembly, not new animation (the report's own
 * wording). The ranges drive render-kaggle's existing chunk renderer and
 * the upload kit; nothing here changes the film.
 *
 * Usage: node scripts/chapter-cuts.mjs [--out .render-check-build/cuts.json] [--shorts]
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const outIdx = process.argv.indexOf('--out');
const OUT = outIdx >= 0 ? process.argv[outIdx + 1] : path.join(BUILD, 'cuts.json');
const WITH_SHORTS = process.argv.includes('--shorts');

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'scene-context', 'scene-props', 'scale-law', 'composition', 'stage', 'collision', 'perception',
    'scenes-host', 'scenes-data', 'scenes-text', 'scenes-finance', 'analytics', 'script-data',
    'timeline', 'director', 'thumbnail', 'shorts',
  ].filter((f) => fs.existsSync(path.join(REPO, 'src', 'lib', 'engine', f + '.ts')))
    .map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  require('child_process').execSync(
    ['node_modules/.bin/tsc', ...files, '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
     '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO });
}

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => chapter.beats.forEach((beat, bi) => splitSentences(beat.vo).forEach((text, si) => {
  const est = estWords(text);
  manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: est.durMs, words: est.words };
})));
const tl = buildTimeline(manifest, 30);

const fmt = (ms) => {
  const s = Math.round(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

// one cut per chapter (the film's own 9 chapters); ranges snap to the
// chapter boundaries the timeline already computes
const cuts = tl.chapters.map((ch) => ({
  index: ch.index,
  title: ch.title,
  startMs: ch.startMs,
  endMs: ch.endMs,
  frames: [Math.floor(ch.startMs / 1000 * 30), Math.floor(ch.endMs / 1000 * 30)],
  durationMin: +((ch.endMs - ch.startMs) / 60000).toFixed(1),
}));

// the Shorts window: the crossing-chart hook. The report's U9 spec is a
// 30-45s vertical Short of the hook (figures riding the curves, "one
// decision made the difference"); the story spans the whole co-cross
// chapter group plus the decision-table cold open, so the window is the
// film's first 45s — shorts.ts reframes it 9:16.
const shortsWindow = { title: 'The decision that made $100B', startMs: 0, durationMs: Math.min(45000, tl.durationMs) };

const result = { generatedAt: new Date().toISOString(), timelineMin: +(tl.durationMs / 60000).toFixed(1), chapterCuts: cuts, shorts: WITH_SHORTS ? shortsWindow : undefined };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
console.log(`chapter cuts -> ${OUT}`);
console.log(`YouTube timestamps:`);
cuts.forEach((c) => console.log(`  ${fmt(c.startMs)} ${c.title.replace(/^[^a-zA-Z]*/, '').trim().slice(0, 60)}`));
if (WITH_SHORTS && shortsWindow) console.log(`shorts window: ${fmt(shortsWindow.startMs)} +${Math.round(shortsWindow.durationMs / 1000)}s`);
