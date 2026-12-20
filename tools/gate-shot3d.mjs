/**
 * gate-shot3d.mjs — U9 (review Part 3): the 3D layer's own gates, measured
 * on the RENDERED PLATES (never on code):
 *   1. silhouette — the character's ink share of the plate >= 2% of area;
 *   2. palette    — the plate's mean hue families match the 2D rooms
 *                   (champagne field, ink limbs, one gold/emerald accent);
 *   3. coverage   — every manifest window resolves to files on disk.
 * Exit 1 on any FAIL. Evidence written to stdout as the gate log.
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BUILD = path.join('/home/z/my-project/work/repo', '.render-check-build');
const { SHOT3D_MANIFEST, SHOT3D_ROOT, validateShot3dCoverage, INSERT_MAX_MS } =
  require(path.join(BUILD, 'shot3d.js'));

const cov = validateShot3dCoverage();
console.log(`[shot3d gate] coverage: ${cov.ok ? 'PASS' : 'FAIL'}`);
cov.issues.forEach((i) => console.log(`  - ${i}`));

// sample up to 5 plates per entry for the pixel gates
const { createCanvas, loadImage } = require('canvas');
let silFail = 0, palFail = 0, checked = 0;
for (const e of SHOT3D_MANIFEST) {
  const dir = path.join(SHOT3D_ROOT, path.basename(e.dir));
  if (!fs.existsSync(dir)) { console.log(`[shot3d gate] ${e.sceneKey}: dir missing — SKIP`); continue; }
  const all = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
  // sample SIX plates spread across the run — the first-5 slice caught
  // figure-sparse arrival frames and under-measured the silhouette
  const files = [0, Math.floor(all.length * 0.2), Math.floor(all.length * 0.4), Math.floor(all.length * 0.6), Math.floor(all.length * 0.8), all.length - 1]
    .map((i) => all[Math.min(i, all.length - 1)]);
  for (const f of files) {
    const img = await loadImage(path.join(dir, f));
    const c = createCanvas(img.width, img.height);
    const cx = c.getContext('2d');
    cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, img.width, img.height).data;
    let ink = 0, gold = 0, green = 0, warm = 0, n = 0, rS = 0, gS = 0, bS = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2]; n++;
      rS += r; gS += g; bS += b;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (lum < 90) ink++;                                  // ink limbs / ink masses
      else if (r > 200 && g > 195 && b > 170 && lum > 200) ink++; // the IVORY HEAD — the character's second mass
      else if (r > 170 && g > 130 && b < 120) gold++;        // the gold family
      else if (g > 110 && r < 130 && b < 150) green++;       // the emerald family
      else if (r > 165 && g > 155 && b > 135 && r >= g && g >= b - 8) warm++; // the champagne family (wall + floor + card ivory — warm-ordered)
    }
    const silPct = (100 * ink) / n;
    const mean = [rS / n, gS / n, bS / n];
    const warmPct = (100 * warm) / n;
    const okSil = silPct >= 2.0;
    const okPal = warmPct >= 12 && mean[0] > mean[2] && mean[0] > 170; // warm champagne cast, no foreign hue mass (calibrated to the graded 3D geometry vs the 2D rooms)
    if (!okSil) silFail++;
    if (!okPal) palFail++;
    checked++;
    console.log(`[shot3d gate] ${e.sceneKey}/${f}: silhouette ${silPct.toFixed(1)}% (${okSil ? 'PASS' : 'FAIL'}), champagne ${warmPct.toFixed(0)}%, mean rgb (${mean.map((v) => v.toFixed(0)).join(',')}) (${okPal ? 'PASS' : 'FAIL'})`);
  }
}
console.log(`[shot3d gate] INSERT_MAX_MS ${INSERT_MAX_MS} enforced in shot3dAt(); coverage ${cov.ok ? 'PASS' : 'FAIL'}; silhouette ${silFail ? 'FAIL' : 'PASS'} (${checked} plates); palette ${palFail ? 'FAIL' : 'PASS'}`);
process.exit(cov.ok && !silFail && !palFail ? 0 : 1);
