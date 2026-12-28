// @ts-check
import { LM, landmark } from './landmarks.js';
import { speed } from './filter.js';

export const PHASES = [
  { id: 'P1', name: 'Address', auto: true },
  { id: 'P2', name: 'Shaft parallel, takeaway', auto: false, why: 'Needs the club shaft' },
  { id: 'P3', name: 'Lead arm parallel, backswing', auto: true },
  { id: 'P4', name: 'Top of backswing', auto: true },
  { id: 'P5', name: 'Lead arm parallel, downswing', auto: true },
  { id: 'P6', name: 'Shaft parallel, before impact', auto: false, why: 'Needs the club shaft' },
  { id: 'P7', name: 'Impact', auto: false, why: 'Needs the club or ball' },
  { id: 'P8', name: 'Shaft parallel, after impact', auto: false, why: 'Needs the club shaft' },
  { id: 'P9', name: 'Lead arm parallel, follow-through', auto: true },
  { id: 'P10', name: 'Finish', auto: true },
];

/** @param {ArrayLike<number>} a @param {number} from @param {number} to @param {(v:number,best:number)=>boolean} better */
function pick(a, from, to, better) {
  let at = -1;
  for (let i = Math.max(0, from); i <= Math.min(a.length - 1, to); i++) {
    if (Number.isFinite(a[i]) && (at < 0 || better(a[i], a[at]))) at = i;
  }
  return at;
}

/**
 * Propose frames for the phases body landmarks can support. Each is a suggestion for the
 * user to confirm, with the evidence behind it. A phase without evidence is left out.
 *
 * @param {{track:Float32Array,times:ArrayLike<number>,bounds:{width:number,height:number},torso:number,lead:'left'|'right'}} input
 *   track: processed pixels. torso: median torso length in pixels.
 * @returns {{phases:Record<string,{frame:number,evidence:string}>,handsReturn:number|null,notes:string[]}}
 */
export function proposePhases({ track, times, bounds, torso, lead }) {
  const n = times.length;
  /** @type {Record<string,{frame:number,evidence:string}>} */
  const phases = {};
  /** @type {string[]} */
  const notes = [];
  const none = (/** @type {string} */ note) => ({ phases, handsReturn: null, notes: [...notes, note] });
  if (n < 12 || !(torso > 0)) return none('Too few usable frames to look for swing phases.');

  const wristIds = [LM.leftWrist, LM.rightWrist];
  const shoulder = lead === 'left' ? LM.leftShoulder : LM.rightShoulder;
  const wrist = lead === 'left' ? LM.leftWrist : LM.rightWrist;

  // Hands: one wrist throughout, the one seen most often. Swapping between wrists, or
  // averaging them only when both are visible, would create jumps that look like movement.
  const seen = wristIds.map((id) => {
    let count = 0;
    for (let f = 0; f < n; f++) if (landmark(track, f, id, bounds)) count++;
    return count;
  });
  const handId = wristIds[seen[1] > seen[0] ? 1 : 0];
  const hx = new Float64Array(n).fill(NaN), height = new Float64Array(n).fill(NaN);
  const arm = new Float64Array(n).fill(NaN);
  for (let f = 0; f < n; f++) {
    const h = landmark(track, f, handId, bounds);
    if (h) { hx[f] = h.x / torso; height[f] = (bounds.height - h.y) / torso; }
    const s = landmark(track, f, shoulder, bounds), w = landmark(track, f, wrist, bounds);
    if (s && w) arm[f] = (s.y - w.y) / torso; // positive: lead wrist above lead shoulder
  }
  const v = speed(times, hx, height);

  // The downswing is the fastest hand movement in a swing. Anchor on that.
  const fastest = pick(v, 0, n - 1, (a, b) => a > b);
  if (fastest < 0 || v[fastest] < 3) return none('No swing-like hand movement found.');

  const before = (/** @type {number} */ i, /** @type {number} */ ms) => {
    let k = i;
    while (k > 0 && times[i] - times[k - 1] <= ms) k--;
    return k;
  };
  const after = (/** @type {number} */ i, /** @type {number} */ ms) => {
    let k = i;
    while (k < n - 1 && times[k + 1] - times[i] <= ms) k++;
    return k;
  };

  // P4: highest hands in the 700 ms before peak speed, at a genuine turning point.
  const from = before(fastest, 700);
  const top = pick(height, from, fastest, (a, b) => a > b);
  // A gap here could hide the true top, so the highest frame that is left proves nothing.
  let hidden = 0, run = 0;
  for (let i = from; i <= fastest; i++) { run = Number.isFinite(height[i]) ? 0 : run + 1; hidden = Math.max(hidden, run); }
  if (hidden > 2) return none('The hands are hidden for part of the swing, so no positions are proposed. Set them yourself.');
  if (top <= from || top >= fastest || height[top] - height[fastest] < 0.3) {
    return none('The hands do not rise and reverse clearly before their fastest point, so no top of backswing is proposed.');
  }
  phases.P4 = { frame: top, evidence: 'Hands reach their highest point and reverse. The club may still be moving.' };

  // P1: walk back from the top to where the hands were last still.
  const still = 0.25; // torso lengths per second
  let address = -1;
  const earliest = before(top, 2500);
  for (let i = top - 1; i >= earliest; i--) {
    if (!Number.isFinite(v[i])) continue;
    if (v[i] < still && height[top] - height[i] > 0.5) { address = i; break; }
  }
  if (address >= 0) phases.P1 = { frame: address, evidence: 'Last frame with still hands before the backswing.' };
  else notes.push('No still address position found before the backswing.');

  // P3, P5, P9: lead wrist level with lead shoulder. Height differences survive projection from
  // any level camera, so this works from both views while the arm is visible.
  const cross = (/** @type {number} */ a, /** @type {number} */ b, /** @type {1|-1} */ direction) => {
    for (let i = Math.max(1, a + 1); i <= b; i++) {
      if (arm[i - 1] * direction < 0 && arm[i] * direction >= 0) {
        return Math.abs(arm[i - 1]) < Math.abs(arm[i]) ? i - 1 : i;
      }
    }
    return -1;
  };
  const armEvidence = 'Lead wrist level with lead shoulder in the picture.';
  const p3 = cross(address >= 0 ? address : earliest, top, 1);
  if (p3 >= 0) phases.P3 = { frame: p3, evidence: armEvidence };
  const p5 = cross(top, after(top, 600), -1);
  if (p5 >= 0) phases.P5 = { frame: p5, evidence: armEvidence };

  // Lowest hands after the top. A place to start looking for impact, not impact.
  const low = pick(height, top, after(top, 700), (a, b) => a < b);
  const handsReturn = low > top ? low : null;
  if (handsReturn !== null) {
    const p9 = cross(handsReturn, after(handsReturn, 900), 1);
    if (p9 >= 0) phases.P9 = { frame: p9, evidence: armEvidence };
    // P10: hands stay slow for 150 ms after the follow-through.
    for (let i = p9 >= 0 ? p9 : handsReturn + 1; i < n; i++) {
      const end = after(i, 150);
      if (times[end] - times[i] < 100) break;
      let settled = height[i] - height[handsReturn] > 0.5;
      for (let k = i; settled && k <= end; k++) settled = v[k] < 0.6;
      if (settled) { phases.P10 = { frame: i, evidence: 'Hands come to rest after the follow-through.' }; break; }
    }
  }
  return { phases, handsReturn, notes };
}
