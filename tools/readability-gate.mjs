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

// U6 (premium review — THE CHIP CONTRAST FLOOR): the top-rail claim chips
// shipped 0.20 fill / 0.62 ink on cream (~1.9:1 — invisible at feed scale).
// The gate now parses the certified alphas out of theme.ts's tape block and
// computes the real WCAG contrast of the chip text against its composited
// plate; below 3.0:1 (WCAG 1.4.11 non-text at UI scale) the build fails,
// so the chrome cannot silently fade back to wallpaper.
{
  const theme = fs.readFileSync(path.join(ENGINE, 'theme.ts'), 'utf8');
  const fillA = Number((theme.match(/ctx\.fillStyle = rgba\(col, (0\.\d+)\)/) || [])[1]);
  const inkA = Number((theme.match(/ctx\.fillStyle = rgba\(PALETTE\.ink, (0\.\d+)\);\n\s*ctx\.textAlign = 'center';/) || [])[1]);
  const hexLum = (hex) => {
    const c = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map((i) => {
      const v = parseInt(c.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const cream = (theme.match(/bgTop: '(#[0-9A-Fa-f]{6})'/) || theme.match(/cream: '(#[0-9A-Fa-f]{6})'/) || [])[1] || '#F4EFE1';
  const ink = (theme.match(/ink: '(#[0-9A-Fa-f]{6})'/) || [])[1] || '#1A1A1A';
  const sage = (theme.match(/sage: '(#[0-9A-Fa-f]{6})'/) || [])[1] || '#6F8259';
  if (fillA && inkA) {
    const mix = (fg, bg, a) => {
      const p = (h) => [0, 2, 4].map((i) => parseInt(h.replace('#', '').slice(i, i + 2), 16));
      const [fr, fgc, fb] = p(fg), [br, bgc, bb] = p(bg);
      const m = [fr * a + br * (1 - a), fgc * a + bgc * (1 - a), fb * a + bb * (1 - a)];
      return '#' + m.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
    };
    const plate = mix(sage, cream, fillA);        // the weakest chip colour on cream
    const textOn = mix(ink, plate, inkA);         // the text composited on the plate
    const L1 = hexLum(textOn), L2 = hexLum(plate);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    if (fillA < 0.28 || inkA < 0.85 || ratio < 3.0) {
      console.error(`READABILITY GATE FAILED — top-rail chip contrast ${ratio.toFixed(2)}:1 (fill ${fillA}, ink ${inkA}) is under the 3.0:1 chrome floor.`);
      process.exit(1);
    }
    console.log(`chip contrast ${ratio.toFixed(2)}:1 — over the 3.0:1 chrome floor.`);
  }
}
console.log(`readability gate passed — no setFont below ${FLOOR}px outside the caption engine.`);
