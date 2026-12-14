#!/usr/bin/env node
/**
 * readability-gate — U6 (Part 3 upgrade): no reading text below the
 * READING_FLOOR (26px at 1080p) ships outside the caption engine.
 *
 * Sweeps the engine sources for setFont(ctx, <n>, ...) calls with n < 26.
 * textfx.ts is exempt (the caption pill's own internals size type from the
 * word-fit math), as are the numeric font-size VARIABLES the gate cannot
 * resolve statically (they are enumerated here as allow-listed sites).
 *
 * Run: node tools/readability-gate.mjs   (exit 1 on violations)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = path.join(REPO, 'src', 'lib', 'engine');
const FLOOR = 26;
// Sites where a < 26 literal is measured-correct (icon glyphs, floor-26
// loops whose shrink target is the FLOOR itself, caption internals).
const ALLOW = [
  /fitShrink/, // the fit-shrink helpers own their floors
];

const files = fs.readdirSync(ENGINE).filter((f) => f.endsWith('.ts'));
const violations = [];
for (const f of files) {
  if (f === 'textfx.ts') continue; // the caption engine owns its own sizing
  const src = fs.readFileSync(path.join(ENGINE, f), 'utf8');
  const lines = src.split('\n');
  lines.forEach((ln, i) => {
    const m = ln.match(/setFont\(\s*ctx\s*,\s*(\d+)\s*,/);
    if (!m) return;
    const size = Number(m[1]);
    if (size >= FLOOR) return;
    if (ALLOW.some((re) => re.test(ln))) return;
    violations.push(`${f}:${i + 1}  setFont size ${size} < ${FLOOR}  ${ln.trim().slice(0, 90)}`);
  });
}
if (violations.length) {
  console.error(`READABILITY GATE FAILED — ${violations.length} sub-${FLOOR}px setFont calls:`);
  for (const v of violations) console.error('  ' + v);
  process.exit(1);
}
console.log(`readability gate passed — no setFont below ${FLOOR}px outside the caption engine.`);
