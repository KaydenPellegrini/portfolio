// @ts-check
import { GOOD, LM, landmark } from './landmarks.js';
import { distance, elevation, flexion, leanFromVertical, midpoint, wrapDegrees } from './geometry.js';

/**
 * What kind of claim a number makes.
 * observed: frame timestamps. projected: 2D angles or lengths in the picture, from estimated
 * landmarks. inferred: the model's 3D guess from one camera.
 * @typedef {'observed'|'projected'|'inferred'|'unavailable'} Basis
 * @typedef {'face-on'|'down-the-line'} View
 * @typedef {{track:Float32Array,world:Float32Array,times:ArrayLike<number>,width:number,height:number,view:View,lead:'left'|'right'}} Pose
 */

/** @param {ArrayLike<number>} a */
export function median(a) {
  const s = Array.from(a).filter(Number.isFinite).sort((x, y) => x - y);
  if (!s.length) return NaN;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Median torso length in pixels. This is the ruler for displacement. @param {Pose} p */
export function torsoLength(p) {
  const lengths = [];
  for (let f = 0; f < p.times.length; f++) {
    const t = trunk(p, f);
    if (t) lengths.push(distance(t.hips, t.shoulders));
  }
  return median(lengths);
}

/**
 * A landmark in the picture: x and y only. The model's depth is dropped here, so it can
 * never leak into a two-dimensional angle or length.
 * @param {Pose} p @param {number} f @param {number} i
 */
function at(p, f, i) {
  const q = landmark(p.track, f, i, p);
  return q && { x: q.x, y: q.y };
}

/** @param {Pose} p @param {number} f */
function trunk(p, f) {
  const ls = at(p, f, LM.leftShoulder), rs = at(p, f, LM.rightShoulder);
  const lh = at(p, f, LM.leftHip), rh = at(p, f, LM.rightHip);
  return ls && rs && lh && rh ? { shoulders: midpoint(ls, rs), hips: midpoint(lh, rh) } : null;
}

/** +1 when the target (face-on) or the ball (down the line) is to the image right. @param {Pose} p */
export const towards = (p) => (p.lead === 'left' ? 1 : -1);

/** @param {Pose} p @param {'lead'|'trail'} side */
const sideOf = (p, side) => ((side === 'lead') === (p.lead === 'left') ? 'left' : 'right');

/** @param {Pose} p @param {'lead'|'trail'} side @param {'arm'|'leg'} limb */
function chain(p, side, limb) {
  const left = sideOf(p, side) === 'left';
  if (limb === 'arm') return left ? [11, 13, 15] : [12, 14, 16];
  return left ? [23, 25, 27] : [24, 26, 28];
}

/**
 * Shortest limb section, in torso lengths, that still gives an angle. An upper arm is about
 * 0.6 torso lengths, so below this it points mostly at the camera and a small landmark error
 * becomes a very large angle error.
 */
export const SHORTEST = 0.35;

/** @param {'lead'|'trail'} side @param {'arm'|'leg'} limb */
const flex2D = (side, limb) => (/** @type {Pose} */ p, /** @type {number} */ f, /** @type {number} */ torso) => {
  const [a, b, c] = chain(p, side, limb).map((i) => at(p, f, i));
  if (!a || !b || !c || !(Math.min(distance(a, b), distance(b, c)) >= SHORTEST * torso)) return null;
  return flexion(a, b, c);
};

/** The image landmarks gate the 3D estimate: a hidden joint has no usable 3D position either.
 * @param {'lead'|'trail'} side @param {'arm'|'leg'} limb */
const flex3D = (side, limb) => (/** @type {Pose} */ p, /** @type {number} */ f) => {
  const ids = chain(p, side, limb);
  if (!ids.every((i) => at(p, f, i))) return null;
  const [a, b, c] = ids.map((i) => landmark(p.world, f, i, undefined));
  return a && b && c ? flexion(a, b, c) : null;
};

/** Line tilt from trail to lead side. Undefined when the line points at the camera.
 * @param {number} left @param {number} right */
const tilt = (left, right) => (/** @type {Pose} */ p, /** @type {number} */ f, /** @type {number} */ torso) => {
  const l = at(p, f, left), r = at(p, f, right);
  if (!l || !r || !(distance(l, r) > 0.2 * torso)) return null;
  return p.lead === 'left' ? elevation(r, l) : elevation(l, r);
};

/** Yaw of the left-right line about the vertical, from model depth. Relative use only.
 * @param {number} left @param {number} right */
const yaw = (left, right) => (/** @type {Pose} */ p, /** @type {number} */ f) => {
  if (!at(p, f, left) || !at(p, f, right)) return null;
  const l = landmark(p.world, f, left, undefined), r = landmark(p.world, f, right, undefined);
  return l && r && Number.isFinite(l.z) && Number.isFinite(r.z)
    ? (Math.atan2(l.z - r.z, l.x - r.x) * 180) / Math.PI : null;
};

/** @param {(p:Pose,f:number)=>{x:number,y:number}|null} point @param {'x'|'y'} axis */
const position = (point, axis) => (/** @type {Pose} */ p, /** @type {number} */ f, /** @type {number} */ torso) => {
  const q = point(p, f);
  if (!q || !(torso > 0)) return null;
  return ((axis === 'x' ? q.x * towards(p) : -q.y) / torso) * 100;
};
/** Ears are steadier than the nose when the head turns; both must be seen. @param {Pose} p @param {number} f */
const head = (p, f) => {
  const l = at(p, f, LM.leftEar), r = at(p, f, LM.rightEar);
  return l && r ? midpoint(l, r) : null;
};
/** @param {Pose} p @param {number} f */
const pelvis = (p, f) => trunk(p, f)?.hips ?? null;

/** @param {number} left @param {number} right */
const widthRatio = (left, right) => (/** @type {Pose} */ p, /** @type {number} */ f, /** @type {number} */ torso) => {
  const l = at(p, f, left), r = at(p, f, right);
  return l && r && torso > 0 ? (Math.abs(l.x - r.x) / torso) * 100 : null;
};

const ARM_2D = 'Right only when the arm lies flat to the picture. Hidden when the arm points at the camera.';
const BEHIND = 'The far limb is usually hidden from this side.';

/**
 * Metric definitions. `change` means the value is reported relative to address.
 * `views` lists where a metric is defined; elsewhere it is unavailable, with `why`.
 * @type {{id:string,label:string,unit:string,basis:Basis,views:Partial<Record<View,string>>,why?:string,change?:'plain'|'angle',ids:(p:Pose)=>number[],value:(p:Pose,f:number,torso:number)=>number|null}[]}
 */
export const METRICS = [
  {
    id: 'spine', label: 'Spine inclination', unit: '°', basis: 'projected',
    views: { 'face-on': 'Side bend in the picture. Positive leans towards the target.', 'down-the-line': 'Forward bend in the picture. Positive leans towards the ball.' },
    ids: () => [11, 12, 23, 24],
    value: (p, f) => { const t = trunk(p, f); const a = t && leanFromVertical(t.hips, t.shoulders); return a === null ? null : a * towards(p); },
  },
  { id: 'knee_trail_2d', label: 'Trail knee flexion', unit: '°', basis: 'projected', views: { 'down-the-line': 'The leg nearest the camera, bending across the picture.' }, why: 'Face-on, the knee bends towards the camera, so the picture cannot show the angle.', ids: (p) => chain(p, 'trail', 'leg'), value: flex2D('trail', 'leg') },
  { id: 'knee_lead_2d', label: 'Lead knee flexion', unit: '°', basis: 'projected', views: { 'down-the-line': BEHIND }, why: 'Face-on, the knee bends towards the camera, so the picture cannot show the angle.', ids: (p) => chain(p, 'lead', 'leg'), value: flex2D('lead', 'leg') },
  { id: 'elbow_lead_2d', label: 'Lead elbow flexion', unit: '°', basis: 'projected', views: { 'face-on': ARM_2D, 'down-the-line': `${ARM_2D} ${BEHIND}` }, ids: (p) => chain(p, 'lead', 'arm'), value: flex2D('lead', 'arm') },
  { id: 'elbow_trail_2d', label: 'Trail elbow flexion', unit: '°', basis: 'projected', views: { 'face-on': ARM_2D, 'down-the-line': ARM_2D }, ids: (p) => chain(p, 'trail', 'arm'), value: flex2D('trail', 'arm') },
  { id: 'shoulder_tilt', label: 'Shoulder line tilt', unit: '°', basis: 'projected', views: { 'face-on': 'Positive means the lead shoulder is higher.' }, why: 'Down the line, one shoulder is behind the other.', ids: () => [11, 12], value: tilt(11, 12) },
  { id: 'hip_tilt', label: 'Hip line tilt', unit: '°', basis: 'projected', views: { 'face-on': 'Positive means the lead hip is higher.' }, why: 'Down the line, one hip is behind the other.', ids: () => [23, 24], value: tilt(23, 24) },
  { id: 'head_x', label: 'Head sideways', unit: '% torso', basis: 'projected', change: 'plain', views: { 'face-on': 'Change since address. Positive is towards the target.', 'down-the-line': 'Change since address. Positive is towards the ball.' }, ids: () => [7, 8], value: position(head, 'x') },
  { id: 'head_y', label: 'Head height', unit: '% torso', basis: 'projected', change: 'plain', views: { 'face-on': 'Change since address. Positive is up.', 'down-the-line': 'Change since address. Positive is up.' }, ids: () => [7, 8], value: position(head, 'y') },
  { id: 'pelvis_x', label: 'Pelvis sideways', unit: '% torso', basis: 'projected', change: 'plain', views: { 'face-on': 'Change since address. Positive is towards the target.', 'down-the-line': 'Change since address. Positive is towards the ball.' }, ids: () => [11, 12, 23, 24], value: position(pelvis, 'x') },
  { id: 'pelvis_y', label: 'Pelvis height', unit: '% torso', basis: 'projected', change: 'plain', views: { 'face-on': 'Change since address. Positive is up.', 'down-the-line': 'Change since address. Positive is up.' }, ids: () => [11, 12, 23, 24], value: position(pelvis, 'y') },
  { id: 'shoulder_width', label: 'Shoulder width in picture', unit: '% torso', basis: 'projected', views: { 'face-on': 'Narrows as the shoulders turn. It cannot tell which way, and barely changes in the first 20° of turn.' }, why: 'Needs a face-on view.', ids: () => [11, 12, 23, 24], value: widthRatio(11, 12) },
  { id: 'hip_width', label: 'Hip width in picture', unit: '% torso', basis: 'projected', views: { 'face-on': 'Narrows as the hips turn. It cannot tell which way, and barely changes in the first 20° of turn.' }, why: 'Needs a face-on view.', ids: () => [11, 12, 23, 24], value: widthRatio(23, 24) },
  ...(/** @type {const} */ (['lead', 'trail'])).flatMap((side) => (/** @type {const} */ (['leg', 'arm'])).map((limb) => ({
    id: `${limb === 'leg' ? 'knee' : 'elbow'}_${side}_3d`,
    label: `${side === 'lead' ? 'Lead' : 'Trail'} ${limb === 'leg' ? 'knee' : 'elbow'} flexion, 3D`,
    unit: '°', basis: /** @type {Basis} */ ('inferred'),
    views: { 'face-on': 'Uses the model’s guess at depth.', 'down-the-line': 'Uses the model’s guess at depth.' },
    ids: (/** @type {Pose} */ p) => chain(p, side, limb), value: flex3D(side, limb),
  }))),
  { id: 'shoulder_turn_3d', label: 'Shoulder turn, 3D', unit: '°', basis: 'inferred', change: 'angle', views: { 'face-on': 'Size of turn since address, from the model’s guess at depth.', 'down-the-line': 'Size of turn since address, from the model’s guess at depth.' }, ids: () => [11, 12], value: yaw(11, 12) },
  { id: 'hip_turn_3d', label: 'Hip turn, 3D', unit: '°', basis: 'inferred', change: 'angle', views: { 'face-on': 'Size of turn since address, from the model’s guess at depth.', 'down-the-line': 'Size of turn since address, from the model’s guess at depth.' }, ids: () => [23, 24], value: yaw(23, 24) },
];

/**
 * Evaluate one metric on every frame. NaN marks frames where it is not observable.
 * @param {typeof METRICS[number]} metric @param {Pose} pose @param {number} torso @param {number|null} address
 */
export function series(metric, pose, torso, address) {
  const n = pose.times.length, out = new Float64Array(n).fill(NaN);
  if (!metric.views[pose.view]) return out;
  for (let f = 0; f < n; f++) out[f] = metric.value(pose, f, torso) ?? NaN;
  if (!metric.change) return out;
  const zero = address === null ? NaN : out[address];
  for (let f = 0; f < n; f++) {
    const d = out[f] - zero;
    out[f] = metric.change === 'angle' ? Math.abs(wrapDegrees(d)) : d;
  }
  return out;
}

/**
 * Lowest visibility among the landmarks a metric needs, as good / fair / unusable.
 * @param {typeof METRICS[number]} metric @param {Pose} pose @param {number} f
 */
export function reliability(metric, pose, f) {
  let low = 1;
  for (const i of metric.ids(pose)) {
    const q = landmark(pose.track, f, i, pose);
    if (!q) return { level: 'unusable', visibility: null };
    low = Math.min(low, q.visibility);
  }
  return { level: low >= GOOD ? 'good' : 'fair', visibility: low };
}

/**
 * Frame-to-frame scatter while the golfer stands still, from raw values: the standard
 * deviation about a straight line, so slow sway is not counted. This is repeatability,
 * not accuracy. @param {ArrayLike<number>} times @param {ArrayLike<number>} values @param {number} address
 */
export function stillNoise(times, values, address) {
  const t = [], y = [];
  for (let i = address; i >= 0 && times[address] - times[i] <= 400; i--) {
    if (Number.isFinite(values[i])) { t.push(times[i]); y.push(values[i]); }
  }
  const n = t.length;
  if (n < 6) return null;
  const mt = t.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let tt = 0, ty = 0;
  for (let i = 0; i < n; i++) { tt += (t[i] - mt) ** 2; ty += (t[i] - mt) * (y[i] - my); }
  const slope = tt ? ty / tt : 0;
  let rss = 0;
  for (let i = 0; i < n; i++) rss += (y[i] - my - slope * (t[i] - mt)) ** 2;
  return Math.sqrt(rss / (n - 2));
}

/**
 * Durations and tempo from marked frames. A marked frame says the event happened within one
 * frame interval of it, so every figure carries worst-case bounds.
 * @param {ArrayLike<number>} times @param {Partial<Record<string,{frame:number}>>} phases
 */
export function timing(times, phases) {
  const event = (/** @type {string} */ id) => {
    const f = phases[id]?.frame;
    if (f === undefined) return null;
    const gaps = [];
    if (f > 0) gaps.push(times[f] - times[f - 1]);
    if (f < times.length - 1) gaps.push(times[f + 1] - times[f]);
    return { t: times[f], e: Math.max(...gaps) };
  };
  const p1 = event('P1'), p4 = event('P4'), p7 = event('P7'), p10 = event('P10');
  /** @param {{t:number,e:number}|null} a @param {{t:number,e:number}|null} b */
  const span = (a, b) => (a && b && b.t > a.t ? { value: b.t - a.t, error: a.e + b.e } : null);
  const backswing = span(p1, p4), downswing = span(p4, p7);
  let tempo = null;
  if (p1 && p4 && p7 && backswing && downswing) {
    // P4 is shared: moving it later lengthens the backswing and shortens the downswing.
    const slack = downswing.value - p4.e - p7.e;
    tempo = {
      value: backswing.value / downswing.value,
      low: Math.max(0, backswing.value - p1.e - p4.e) / (downswing.value + p4.e + p7.e),
      high: slack > 0 ? (backswing.value + p1.e + p4.e) / slack : null,
    };
  }
  return { backswing, downswing, swing: span(p1, p10), toImpact: span(p1, p7), tempo };
}
