// @ts-check
// Turns the worker's output into a session: pixels, smoothed landmarks, phases, metrics,
// warnings and the export. Pure functions of their input, with no page access.
import { COUNT, LM, NAMES, STRIDE, USABLE, GOOD, landmark, toPixels, unmirrorWorld } from './maths/landmarks.js';
import { defaultHalfWindow, medianInterval, smoothTrack } from './maths/filter.js';
import { METRICS, SHORTEST, median, reliability, series, stillNoise, timing, torsoLength } from './maths/metrics.js';
import { PHASES, proposePhases } from './maths/phases.js';

/** @typedef {{raw:Float32Array,world:Float32Array,times:Float64Array,inference:Float32Array,width:number,height:number,
 *  analysisWidth:number,analysisHeight:number,expected:number|null,method:'exact'|'seek',turn:number,codec:string|null,
 *  decodeWait:number|null,resized:boolean,engine:any,blockedReports:number,totalMs:number,analyseMs:number}} Result */
/** @typedef {{view:'face-on'|'down-the-line',hand:'right'|'left',mirrored:boolean}} Setup */
/** @typedef {Record<string,{frame:number,source:'suggested'|'manual',evidence?:string}>} Marks */

/** @param {Result} result @param {Setup} setup @param {Marks} [manual] phases the user has set or cleared */
export function analyse(result, setup, manual = {}) {
  const { times, width, height } = result;
  /** @type {'left'|'right'} */
  const lead = setup.hand === 'right' ? 'left' : 'right';
  const rawPixels = toPixels(result.raw, width, height, setup.mirrored);
  const rawWorld = setup.mirrored ? unmirrorWorld(result.world) : result.world;
  const halfWindow = defaultHalfWindow(times);
  const base = { times, width, height, view: setup.view, lead };
  const raw = { ...base, track: rawPixels, world: rawWorld };
  const processed = { ...base, track: smoothTrack(rawPixels, times, halfWindow), world: smoothTrack(rawWorld, times, halfWindow) };
  const torso = torsoLength(processed);
  const proposal = proposePhases({ track: processed.track, times, bounds: { width, height }, torso, lead });
  /** @type {Marks} */
  const marks = {};
  for (const [id, p] of Object.entries(proposal.phases)) marks[id] = { ...p, source: 'suggested' };
  for (const [id, p] of Object.entries(manual)) if (p.frame < 0) delete marks[id]; else marks[id] = p;

  const address = marks.P1?.frame ?? null;
  const metrics = METRICS.map((m) => {
    const values = series(m, processed, torso, address);
    const rawValues = series(m, raw, torso, address);
    const seen = values.reduce((n, v) => n + (Number.isFinite(v) ? 1 : 0), 0);
    return {
      metric: m, values, rawValues, coverage: seen / times.length,
      noise: address === null ? null : stillNoise(times, rawValues, address),
      note: m.views[setup.view] ?? null, why: m.views[setup.view] ? null : m.why ?? 'Not observable from this view.',
    };
  });
  const session = { result, setup, lead, halfWindow, torso, raw, processed, marks, handsReturn: proposal.handsReturn, metrics, timing: timing(times, marks) };
  return { ...session, warnings: [...proposal.notes, ...warnings(session)] };
}
/** @typedef {ReturnType<typeof analyse>} Session */

/** Gaps longer than one and a half normal intervals. @param {ArrayLike<number>} times */
export function gaps(times) {
  const usual = medianInterval(times);
  let missing = 0, longest = 0;
  for (let i = 1; i < times.length; i++) {
    const d = times[i] - times[i - 1];
    longest = Math.max(longest, d);
    if (d > 1.5 * usual) missing += Math.round(d / usual) - 1;
  }
  return { usual, missing, longest };
}

/** @param {any} s */
function warnings(s) {
  const { result, processed, torso, setup } = s, out = [], n = result.times.length;
  const { usual, missing } = gaps(result.times);
  if (result.method === 'seek') out.push('Frames were read by seeking, not decoded exactly. Some may be missing.');
  if (result.expected !== null && n < result.expected) out.push(`${result.expected - n} stored frames could not be decoded.`);
  if (missing) out.push(`About ${missing} frames look missing from the recording.`);
  if (usual > 25) out.push(`About ${Math.round(1000 / usual)} fps. A downswing gets very few frames, so timing is coarse.`);
  if (result.resized) out.push('The picture changed size during the clip. Treat measurements as unreliable.');
  if (result.engine.note) out.push(`Pose model: ${result.engine.note}`);
  if (!(torso > 0)) { out.push('No complete torso was found, so displacement cannot be measured.'); return out; }
  if (torso < 0.12 * result.height) out.push('The golfer is small in the picture. Move the phone closer for steadier landmarks.');

  const widths = [];
  let jumps = 0, previous = null;
  for (let f = 0; f < n; f++) {
    const l = landmark(processed.track, f, LM.leftShoulder, processed), r = landmark(processed.track, f, LM.rightShoulder, processed);
    const a = landmark(s.raw.track, f, LM.leftHip, processed), b = landmark(s.raw.track, f, LM.rightHip, processed);
    if (l && r && (s.marks.P1 ? Math.abs(f - s.marks.P1.frame) < 10 : f < n / 5)) widths.push(Math.abs(l.x - r.x) / torso);
    if (!a || !b) { previous = null; continue; }
    const hip = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (previous && Math.hypot(hip.x - previous.x, hip.y - previous.y) > 0.6 * torso) jumps++;
    previous = hip;
  }
  if (jumps) out.push(`The body jumped position ${jumps} time${jumps > 1 ? 's' : ''}. Another person may be in the picture.`);
  const ratio = median(widths);
  if (setup.view === 'face-on' && ratio < 0.35) out.push('This looks like a down-the-line view, but face-on is selected.');
  if (setup.view === 'down-the-line' && ratio > 0.6) out.push('This looks like a face-on view, but down the line is selected.');
  return out;
}

/** Share of frames where each landmark is usable, and its mean visibility. @param {Session} s */
export function visibility(s) {
  const n = s.result.times.length;
  return NAMES.map((name, i) => {
    let usable = 0, total = 0, found = 0;
    for (let f = 0; f < n; f++) {
      const v = s.raw.track[(f * COUNT + i) * STRIDE + 3];
      if (Number.isFinite(v)) { total += v; found++; }
      if (landmark(s.raw.track, f, i, s.raw)) usable++;
    }
    return { name, usable: usable / n, mean: found ? total / found : null };
  });
}

/** @param {Float32Array} track @param {number} frames */
function rows(track, frames) {
  return Array.from({ length: frames }, (_, f) => Array.from({ length: COUNT }, (_, i) => {
    const o = (f * COUNT + i) * STRIDE;
    return Array.from(track.subarray(o, o + STRIDE), (v) => (Number.isFinite(v) ? Number(v.toPrecision(8)) : null));
  }));
}
const tidy = (/** @type {number|null|undefined} */ v) => (v != null && Number.isFinite(v) ? v : null);

/** Everything needed to repeat the calculations elsewhere. @param {Session} s @param {any} capture */
export function exportSession(s, capture) {
  const { result: r } = s, n = r.times.length;
  return {
    format: 'fairway-labs-session', version: 1, created: new Date().toISOString(),
    readme: 'Landmark rows are [x, y, z, visibility]; null is missing. raw.normalised is the untouched model output. processed is raw converted to upright pixels, unmirrored, then smoothed. World values are the model’s 3D estimate from one camera, not measurements. Metric values come from processed landmarks; rawValues from raw. See docs/fairway-labs.md.',
    setup: s.setup, leadSide: s.lead, capture,
    video: { width: r.width, height: r.height, rotationApplied: r.turn, codec: r.codec, frameSource: r.method },
    model: { library: '@mediapipe/tasks-vision 1.5.0', name: `pose_landmarker_${r.engine.model} float16 v1`, runningMode: 'IMAGE', ...r.engine },
    parameters: { usableVisibility: USABLE, goodVisibility: GOOD, shortestLimbInTorsos: SHORTEST, smoothingHalfWindowMs: s.halfWindow, torsoPixels: tidy(s.torso) },
    diagnostics: { ...diagnostics(s), warnings: s.warnings },
    landmarks: NAMES, frameTimesMs: Array.from(r.times), inferenceMs: Array.from(r.inference),
    raw: { normalised: rows(r.raw, n), world: rows(r.world, n) },
    processed: { pixels: rows(s.processed.track, n), world: rows(s.processed.world, n) },
    phases: PHASES.map((p) => ({ id: p.id, name: p.name, ...(s.marks[p.id] ? { ...s.marks[p.id], timeMs: r.times[s.marks[p.id].frame] } : { frame: null, reason: p.why ?? 'Not found' }) })),
    timingMs: s.timing,
    metrics: s.metrics.map(({ metric: m, values, rawValues, coverage, noise, note, why }) => ({
      id: m.id, label: m.label, unit: m.unit, basis: why ? 'unavailable' : m.basis, relativeToAddress: Boolean(m.change), note: note ?? why, coverage, stillNoise: noise,
      ...(why ? {} : { values: Array.from(values, tidy), rawValues: Array.from(rawValues, tidy), reliability: Array.from({ length: n }, (_, f) => reliability(m, s.processed, f).level) }),
    })),
  };
}

/** @param {Session} s */
export function diagnostics(s) {
  const r = s.result, n = r.times.length, g = gaps(r.times);
  return {
    videoSize: `${r.width} × ${r.height}`, analysedAt: `${r.analysisWidth} × ${r.analysisHeight}`,
    framesAnalysed: n, framesStored: r.expected, framesLikelyMissing: g.missing,
    framesWithBody: Array.from({ length: n }, (_, f) => Number.isFinite(r.raw[f * COUNT * STRIDE])).filter(Boolean).length,
    medianIntervalMs: g.usual, longestIntervalMs: g.longest, frameRate: 1000 / g.usual,
    processingMs: r.analyseMs, modelLoadMs: r.engine.loadMs, waitingForDecoderMs: r.decodeWait,
    medianInferenceMs: median(r.inference), slowestInferenceMs: Math.max(...r.inference), analysedPerSecond: (n * 1000) / r.analyseMs,
    processor: r.engine.delegate, frameSource: r.method, blockedUsageReports: r.blockedReports,
  };
}
