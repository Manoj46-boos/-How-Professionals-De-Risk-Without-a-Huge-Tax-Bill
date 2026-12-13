/**
 * pace-audit — the R1 dead-window gate (visual audit report).
 * Builds the timeline exactly like the render (synthetic or real audio),
 * assembles every beat's event stream (declared scene events + sentence
 * starts), runs auditPace and reports. --strict exits 1 on any issue.
 *
 * Usage: node scripts/pace-audit.mjs [--strict] [--cut first|full]
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const STRICT = process.argv.includes('--strict');
const CUT = process.argv.includes('--full') ? 'full' : 'first';

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'scene-context', 'scene-props', 'scale-law', 'composition', 'stage', 'collision', 'perception',
    'scenes-host', 'scenes-data', 'scenes-text', 'scenes-finance', 'analytics', 'script-data',
    'timeline', 'director', 'thumbnail', 'shorts', 'performances', 'pace',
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
const { auditPace } = require(path.join(BUILD, 'pace.js'));

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => chapter.beats.forEach((beat, bi) => splitSentences(beat.vo).forEach((text, si) => {
  const { words, durMs } = estWords(text);
  manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
})));

const tl = buildTimeline(manifest, 30);
// cut filter (mirror rebase-timeline's beat set for the audited cut)
let beats = tl.beats;
if (CUT === 'first') {
  const FIRST_CHAPTERS = new Set([0, 1, 2, 3]);
  beats = beats.filter((b) => FIRST_CHAPTERS.has(b.chapter));
}

const inputs = beats.map((b) => {
  const evs = [];
  for (const s of b.sentences) evs.push({ tS: (s.startMs - b.startMs) / 1000, dS: s.audioDurMs / 1000, label: 'sentence' });
  const declared = Array.isArray(b.beat.scene.events);
  if (declared) {
    for (const ev of b.beat.scene.events) {
      const [ms, label, dS] = Array.isArray(ev) ? ev : [ev, 'scene', 0];
      evs.push({ tS: ms / 1000, dS: (dS || 0) / 1000, label: String(label) });
    }
  }
  return {
    id: `${b.beat.scene.sceneKey}#${b.beatIndex} (${b.beat.scene.type})`,
    durS: (b.endMs - b.startMs) / 1000,
    events: evs,
    declared,
  };
});

const { issues, warns } = auditPace(inputs);
console.log(`pace audit (${CUT} cut): ${inputs.length} beats audited`);
const longBeats = inputs.filter((b) => b.durS > 8);
console.log(`beats over the 8s hold cap: ${longBeats.length}, with declared scene events: ${longBeats.filter((b) => b.declared).length}`);
for (const w of warns) console.log('  WARN ' + w);
for (const i of issues) console.log('  FAIL ' + i);
console.log(issues.length ? `GATE: FAIL (${issues.length} dead windows)` : 'GATE: PASS — no window exceeds 3.2s');
if (STRICT && issues.length) process.exit(1);
