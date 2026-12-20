/**
 * shot3d.ts — U1 (review Part 3): THE 3D HERO LAYER.
 *
 * The film's inserts come from the bpy-rendered 3D signature shot
 * (scripts/blender_stickman_3d.py): PNG frame runs on disk, one directory
 * per shot. drawFrame() consults the manifest at render time and, when a
 * beat's window maps to a 3D shot AND its frames are available, draws the
 * 3D plate OVER the painted stage (the 2D scene still runs underneath for
 * the guard registries; captions, grain and vignette composite on top).
 * Wherever frames are missing — a browser studio run, a cold cache — the
 * lookup returns null and the shipped 2D scene renders unchanged, so the
 * hybrid is strictly additive.
 *
 * U9 (review Part 3): the 3D layer carries its own three gates —
 *   1. SHOT-LENGTH: no insert window exceeds INSERT_MAX_MS (1.15 s);
 *   2. COVERAGE: every manifest entry names a frame run that exists on
 *      disk and covers its window at 30 fps;
 *   3. SILHOUETTE: the character occupies >= SILHOUETTE_MIN_PCT of the
 *      plate's area (measured on the ink mask by tools/gate-shot3d.mjs,
 *      which also runs the palette-family check against the 2D rooms).
 */

import fs from 'node:fs';
import path from 'node:path';

export const FPS = 30;
/** U9 gate 1: no 3D insert runs longer than this (the report's intercut rule). */
export const INSERT_MAX_MS = 1150;
/** U9 gate 3: the character's ink share of the plate (the silhouette floor). */
export const SILHOUETTE_MIN_PCT = 2.0;

export interface Shot3dEntry {
  /** the film sceneKey this insert replaces */
  sceneKey: string;
  /** window INSIDE the beat (ms from the beat's start) */
  localStartMs: number;
  localEndMs: number;
  /** directory of rendered PNG frames (f%06d.png) */
  dir: string;
  /** the demo-shot frame index that plays at localStartMs */
  firstFrame: number;
  /** rendered plate scale (the script writes 0.5 = 960x540; drawn upscaled) */
  scale: number;
}

/**
 * The intercut manifest. Windows are keyed to the verified timeline:
 *   co-bill     16.1-19.7s  (the $3.7M verdict lands)   -> demo 0.85-2.00s
 *   co-question 19.7-23.5s  (the reaction close-up)    -> demo 8.57-9.70s
 * Frame runs live in SHOT3D_ROOT (env override), committed runs under
 * /kaggle/working/shot3d_int or the repo-relative shot3d_int/.
 */
export const SHOT3D_MANIFEST: Shot3dEntry[] = [
  {
    sceneKey: 'co-bill',
    localStartMs: 2850,
    localEndMs: 3516,
    dir: 'shot3d_int/hook',
    firstFrame: 40,
    scale: 0.5,
  },
  {
    sceneKey: 'co-question',
    localStartMs: 2833,
    localEndMs: 3766,
    dir: 'shot3d_int/closeup',
    firstFrame: 262,
    scale: 0.5,
  },
];

export const SHOT3D_ROOT =
  process.env.SHOT3D_ROOT ||
  process.env.SHOT3D_DIR ||
  path.join(process.cwd(), 'shot3d_int');

/** The insert active at (sceneKey, localMs), or null. U9 gate 1 enforced here. */
export function shot3dAt(sceneKey: string, localMs: number): Shot3dEntry | null {
  for (const e of SHOT3D_MANIFEST) {
    if (e.sceneKey !== sceneKey) continue;
    if (localMs < e.localStartMs || localMs >= e.localEndMs) continue;
    if (e.localEndMs - e.localStartMs > INSERT_MAX_MS) return null; // gate 1
    return e;
  }
  return null;
}

/** The frame file an entry wants at (localMs), resolved against the root. */
export function shot3dFrameFile(e: Shot3dEntry, localMs: number): string | null {
  const idx = e.firstFrame + Math.floor(((localMs - e.localStartMs) / 1000) * FPS);
  if (idx < e.firstFrame) return null;
  const p = path.join(SHOT3D_ROOT, path.basename(e.dir), `f${String(idx).padStart(5, "0")}.png`);
  return fs.existsSync(p) ? p : null;
}

// ── the async frame cache (drawFrame is synchronous) ────────────────────────
type Img = unknown;
const cache = new Map<string, Img>();
let loader: ((p: string) => Promise<Img>) | null = null;

/** Register the platform's image loader (node-canvas loadImage / Image). */
export function setShot3dLoader(fn: (p: string) => Promise<Img>): void {
  loader = fn;
}

/** Warm the cache for every frame the manifest can want (render startup). */
export function preloadShot3d(): number {
  if (!loader) return 0;
  let n = 0;
  for (const e of SHOT3D_MANIFEST) {
    for (let i = e.firstFrame; i <= e.firstFrame + Math.ceil(((e.localEndMs - e.localStartMs) / 1000) * FPS); i++) {
      const p = path.join(SHOT3D_ROOT, path.basename(e.dir), `f${String(i).padStart(5, "0")}.png`);
      if (cache.has(p) || !fs.existsSync(p)) continue;
      cache.set(p, null as unknown as Img); // placeholder: in-flight
      loader(p)
        .then((img) => cache.set(p, img))
        .catch(() => cache.delete(p));
      n++;
    }
  }
  return n;
}

/** The cached plate for a path, or null (cache cold -> 2D fallback). */
export function shot3dPlate(p: string): Img | null {
  const img = cache.get(p);
  return img || null;
}

/** How many manifest frames are still queued/decoding (0 = warm cache). */
export function pendingShot3d(): number {
  let n = 0;
  for (const v of cache.values()) if (!v) n++;
  return n;
}

/** U9 gate 2: every manifest entry's window is covered by files on disk. */
export function validateShot3dCoverage(root = SHOT3D_ROOT): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  for (const e of SHOT3D_MANIFEST) {
    if (e.localEndMs - e.localStartMs > INSERT_MAX_MS) {
      issues.push(`${e.sceneKey}: window ${(e.localEndMs - e.localStartMs) / 1000}s exceeds INSERT_MAX_MS`);
      continue;
    }
    const need = Math.ceil(((e.localEndMs - e.localStartMs) / 1000) * FPS);
    const dir = path.join(root, path.basename(e.dir));
    for (let i = 0; i < need; i++) {
      const f = path.join(dir, `f${String(e.firstFrame + i).padStart(5, "0")}.png`);
      if (!fs.existsSync(f)) {
        issues.push(`${e.sceneKey}: missing ${path.basename(f)} (insert falls back to 2D)`);
        break;
      }
    }
  }
  return { ok: issues.length === 0, issues };
}
