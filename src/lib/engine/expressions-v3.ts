/**
 * expressions-v3 — six-register face library for the host rig (F-12 / U1).
 *
 * WHY: stickman-v2.ts ships exactly two expression registers ('focus' |
 * 'shock') for a 40-minute host — the flat personality the review convicts
 * (report flaw F-12). The face machinery in the rig already consumes five
 * derived channels (surprise / concerned / squint / pupil / per-eye scale)
 * plus brow deltas; this module adds the FOUR MISSING REGISTERS as channel
 * recipes + a narration-text classifier so every sentence gets a face
 * automatically, no hand-tagging of 190 beats.
 *
 * Integration:
 *   - stickman-v2.ts DrawOpts.expression accepts every name below;
 *   - the face register block consumes REG_CHANNELS[reg] to bias the
 *     derived channels and brow geometry;
 *   - director.ts classifies the active caption words with
 *     expressionForLine() and ships the register on SceneCtx;
 *   - scenes-host.ts falls back to it when a beat names no explicit one
 *     (reaction windows keep their 'shock').
 */

export type Reg = 'focus' | 'shock' | 'wry' | 'warm' | 'concern' | 'deadpan';

/** Channel biases per register — consumed by the face register block.
 *  surprise/concerned/regSquint set the derived eye channels directly;
 *  regPupil scales pupil radius; eyeL/eyeR scale each eye's silhouette
 *  (asymmetry reads as skepticism); smileK/browRaiseK/browAngleK are
 *  deltas added to the pose scalars the mouth and brows consume. */
export const REG_CHANNELS: Record<Reg, {
  surprise: number; concerned: number; regSquint: number; regPupil: number;
  eyeL: number; eyeR: number;
  smileK: number; browRaiseK: number; browAngleK: number;
}> = {
  // existing registers — rendering preserved
  focus:   { surprise: 0,    concerned: 0,    regSquint: 0.14, regPupil: 1.12, eyeL: 1,    eyeR: 1,    smileK: 0,     browRaiseK: 0,     browAngleK: 0 },
  shock:   { surprise: 1,    concerned: 0,    regSquint: 0,    regPupil: 1,    eyeL: 1,    eyeR: 1,    smileK: 0,     browRaiseK: 0,     browAngleK: 0 },
  // new registers (F-12)
  wry:     { surprise: 0,    concerned: 0.1,  regSquint: 0.18, regPupil: 0.95, eyeL: 0.62, eyeR: 1.12, smileK: 0.18,  browRaiseK: -0.04, browAngleK: -3 },
  warm:    { surprise: 0,    concerned: 0,    regSquint: 0.08, regPupil: 1.06, eyeL: 1.1,  eyeR: 1.1,  smileK: 0.5,   browRaiseK: 0.08,  browAngleK: 1 },
  concern: { surprise: 0,    concerned: 0.62, regSquint: 0.05, regPupil: 1.02, eyeL: 1.06, eyeR: 1.06, smileK: -0.2,  browRaiseK: 0.06,  browAngleK: 6 },
  deadpan: { surprise: 0,    concerned: 0.05, regSquint: 0.24, regPupil: 0.9,  eyeL: 0.9,  eyeR: 0.9,  smileK: -0.05, browRaiseK: -0.12, browAngleK: 0 },
};

export const REG_NAMES: Reg[] = ['focus', 'shock', 'wry', 'warm', 'concern', 'deadpan'];

/** Emotion-cue classification from the narration text. Deterministic — the
 *  same line always renders the same face, so QA frames are reproducible. */
const CUES: Array<[RegExp, Reg]> = [
  [/\b(what|how|why|really|so —|so,|the only question)\b/i, 'wry'],
  [/million|billion|percent|%|\$|\bcost\b|\bprice\b|\bfee\b/i, 'focus'],
  [/loss|crash|wipe|wrong|risk|collapse|gone|never recover|catastroph|zero/i, 'concern'],
  [/never|always|the point|truth|simple|write this down/i, 'deadpan'],
  [/welcome|thanks|good|easy|exactly|smart/i, 'warm'],
  [/\b(shock|suddenly|passed|slammed|coin flip)\b/i, 'shock'],
];

export function expressionForLine(text: string): Reg {
  for (const [re, reg] of CUES) if (re.test(text)) return reg;
  return 'focus';
}
