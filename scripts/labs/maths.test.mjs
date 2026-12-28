import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../public/golf/labs/maths/geometry.js';
import * as L from '../../public/golf/labs/maths/landmarks.js';
import * as F from '../../public/golf/labs/maths/filter.js';
import * as M from '../../public/golf/labs/maths/metrics.js';
import { PHASES, proposePhases } from '../../public/golf/labs/maths/phases.js';
import { W, H, TORSO, body, track, swing, swingAngle } from './synthetic.mjs';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not within ${e} of ${b}`);
const polar = (deg, r = 100) => ({ x: r * Math.cos((deg * Math.PI) / 180), y: r * Math.sin((deg * Math.PI) / 180) });
const range = (n, dt) => Array.from({ length: n }, (_, i) => i * dt);
const metric = (id) => M.METRICS.find((m) => m.id === id);
const pose = (frames, extra = {}) => {
  const px = L.toPixels(track(frames), W, H);
  return { track: px, world: px, times: range(frames.length, 1000 / 60), width: W, height: H, view: 'face-on', lead: 'left', ...extra };
};

test('joint angle: every whole degree, any rotation and unequal lengths', () => {
  const o = { x: 0, y: 0 };
  for (let d = 0; d <= 180; d++) for (const r of [0, 33, 171]) near(G.jointAngle(polar(r, 5), o, polar(r + d, 900)), d, 1e-9);
});
test('joint angle: 3D, straight limb and undefined limb', () => {
  near(G.jointAngle({ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 3 }), 90);
  near(G.jointAngle({ x: 1, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: Math.SQRT2 }), 45);
  near(G.flexion({ x: 0, y: 0 }, { x: 0, y: 5 }, { x: 0, y: 9 }), 0);
  assert.equal(G.jointAngle({ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 2 }), null);
});
test('lean and elevation signs', () => {
  near(G.leanFromVertical({ x: 0, y: 100 }, { x: 0, y: 0 }), 0);
  near(G.leanFromVertical({ x: 0, y: 100 }, { x: 100, y: 0 }), 45);
  near(G.elevation({ x: 0, y: 0 }, { x: 100, y: -100 }), 45);
  near(G.elevation({ x: 0, y: 0 }, { x: -100, y: 100 }), -45);
  near(G.wrapDegrees(359), -1); near(G.wrapDegrees(-190), 170);
});

test('normalisation: angles are right only after conversion to pixels', () => {
  const pts = body({ 11: [300, 300], 13: [300, 800], 15: [800, 800] });
  const raw = track([pts]), px = L.toPixels(raw, W, H);
  const angle = (t) => G.jointAngle(...[11, 13, 15].map((i) => L.landmark(t, 0, i)));
  near(angle(px), 90, 1e-3);
  const skew = track([body({ 11: [300, 300], 13: [300, 800], 15: [600, 500] })]);
  near(angle(L.toPixels(skew, W, H)), 45, 1e-3);
  assert.ok(Math.abs(angle(skew) - 45) > 10, 'raw normalised coordinates must distort this angle');
});
test('counterpart is its own inverse and swaps named sides', () => {
  for (let i = 0; i < 33; i++) {
    assert.equal(L.counterpart(L.counterpart(i)), i);
    const swapped = L.NAMES[i].includes('left') ? L.NAMES[i].replace('left', 'right') : L.NAMES[i].replace('right', 'left');
    assert.equal(L.NAMES[L.counterpart(i)], swapped);
  }
});
test('mirrored footage gives the same measurements as the original', () => {
  const pts = body({ 11: [630, 680], 13: [700, 850], 15: [560, 990] });
  // A mirror flips x, and the model then names the golfer's left side as right.
  const flipped = pts.map((_, i) => { const [x, y] = pts[L.counterpart(i)]; return [W - x, y]; });
  const a = pose([pts]), b = pose([pts]);
  b.track = L.toPixels(track([flipped]), W, H, true);
  for (const m of M.METRICS.filter((x) => x.basis === 'projected' && !x.change)) {
    const [u, v] = [M.series(m, a, TORSO, 0)[0], M.series(m, b, TORSO, 0)[0]];
    if (Number.isNaN(u)) assert.ok(Number.isNaN(v)); else near(u, v, 0.01);
  }
  const world = L.unmirrorWorld(L.unmirrorWorld(a.track));
  assert.deepEqual(Array.from(world), Array.from(a.track));
});
test('left-handed golfer: same signs relative to the target', () => {
  const lean = body({ 11: [660, 700], 12: [500, 700] }); // shoulders 40 px to image right
  const rh = pose([lean]);
  near(M.series(metric('spine'), rh, TORSO, 0)[0], (Math.atan2(40, 400) * 180) / Math.PI, 1e-3);
  const lh = pose([lean.map((_, i) => { const [x, y] = lean[L.counterpart(i)]; return [W - x, y]; })], { lead: 'right' });
  for (const id of ['spine', 'shoulder_tilt', 'hip_tilt', 'elbow_lead_2d']) {
    near(M.series(metric(id), lh, TORSO, 0)[0], M.series(metric(id), rh, TORSO, 0)[0], 1e-3);
  }
});
test('camera orientation: turning the stored frame does not change the measurement', () => {
  const pts = body();
  const expected = M.series(metric('elbow_lead_2d'), pose([pts]), TORSO, 0)[0];
  for (const turn of [0, 90, 180, 270]) {
    const [sw, sh] = turn % 180 ? [H, W] : [W, H];
    // Where each upright point sits in the stored frame, then back again.
    const stored = pts.map(([x, y]) => L.rotatePoint(x, y, W, H, 360 - turn));
    const upright = stored.map((q) => { const r = L.rotatePoint(q.x, q.y, sw, sh, turn); return [r.x, r.y]; });
    upright.forEach(([x, y], i) => { near(x, pts[i][0]); near(y, pts[i][1]); });
    near(M.series(metric('elbow_lead_2d'), pose([upright]), TORSO, 0)[0], expected, 1e-3);
  }
  // Landscape picture, same pixel geometry, different aspect ratio.
  const wide = L.toPixels(track([pts], 0.95, 1920, 1080), 1920, 1080);
  near(G.flexion(...[11, 13, 15].map((i) => L.landmark(wide, 0, i))), expected, 1e-3);
});

test('missing, low-confidence and out-of-picture landmarks are never measured', () => {
  const cases = [null, [610, 850, 0, 0.3], [1200, 850], [610, NaN]];
  for (const bad of cases) {
    const p = pose([body({ 13: bad })]);
    if (bad === null) { // body() cannot hold null, so blank it directly
      p.track.fill(NaN, 13 * 4, 14 * 4);
    }
    assert.ok(Number.isNaN(M.series(metric('elbow_lead_2d'), p, TORSO, 0)[0]));
    assert.equal(M.reliability(metric('elbow_lead_2d'), p, 0).level, 'unusable');
    assert.ok(Number.isFinite(M.series(metric('spine'), p, TORSO, 0)[0]), 'other measurements still work');
  }
  const fair = pose([body({ 13: [610, 850, 0, 0.6] })]);
  assert.equal(M.reliability(metric('elbow_lead_2d'), fair, 0).level, 'fair');
});
test('2D measurements ignore the model depth completely', () => {
  const deep = body().map(([x, y], i) => [x, y, ((i * 37) % 11 - 5) * 90]);
  for (const view of ['face-on', 'down-the-line']) {
    const flat = pose([body(), body()], { view }), p = pose([deep, body()], { view });
    near(M.torsoLength(p), TORSO, 1e-3);
    for (const m of M.METRICS.filter((x) => x.basis === 'projected' && x.views[view])) {
      near(M.series(m, p, TORSO, 1)[0], M.series(m, flat, TORSO, 1)[0], 1e-3);
    }
  }
});
test('a 3D value is withheld when the joint is hidden in the picture', () => {
  const p = pose([body({ 25: [610, 1350, 0, 0.2] })]);
  p.world = L.toPixels(track([body()]), W, H);
  assert.ok(Number.isNaN(M.series(metric('knee_lead_3d'), p, TORSO, 0)[0]));
});
test('metrics are unavailable from the wrong camera view', () => {
  const p = pose([body()]);
  assert.ok(Number.isNaN(M.series(metric('knee_trail_2d'), p, TORSO, 0)[0]));
  p.view = 'down-the-line';
  assert.ok(Number.isFinite(M.series(metric('knee_trail_2d'), p, TORSO, 0)[0]));
  assert.ok(Number.isNaN(M.series(metric('shoulder_tilt'), p, TORSO, 0)[0]));
});
test('a shoulder line pointing at the camera has no tilt', () => {
  const p = pose([body({ 11: [545, 690], 12: [535, 700] })]);
  assert.ok(Number.isNaN(M.series(metric('shoulder_tilt'), p, TORSO, 0)[0]));
});
test('a limb pointing at the camera has no 2D angle', () => {
  const p = pose([body({ 13: [610, 760] })]); // upper arm only 61 px long
  assert.ok(Number.isNaN(M.series(metric('elbow_lead_2d'), p, TORSO, 0)[0]));
});
test('displacement is relative to address, in torso lengths, target positive', () => {
  const moved = body().map(([x, y]) => [x + 40, y - 20]);
  const p = pose([body(), moved]);
  near(M.torsoLength(p), TORSO, 1e-3);
  near(M.series(metric('pelvis_x'), p, TORSO, 0)[1], 10, 1e-3);
  near(M.series(metric('head_y'), p, TORSO, 0)[1], 5, 1e-3);
  assert.ok(Number.isNaN(M.series(metric('pelvis_x'), p, TORSO, null)[1]), 'no address, no displacement');
  p.lead = 'right';
  near(M.series(metric('pelvis_x'), p, TORSO, 0)[1], -10, 1e-3);
});
test('displacement does not depend on image size', () => {
  const p = pose([body(), body().map(([x, y]) => [x + 40, y])]);
  const half = { ...p, track: p.track.map((v, i) => (i % 4 === 3 ? v : v / 2)), width: W / 2, height: H / 2 };
  near(M.series(metric('pelvis_x'), half, M.torsoLength(half), 0)[1], 10, 1e-3);
});
test('3D turn: known yaw, including across the 180 degree wrap', () => {
  const at = (deg) => body({ 11: [540 + 80 * Math.cos((deg * Math.PI) / 180), 700, 80 * Math.sin((deg * Math.PI) / 180)], 12: [540 - 80 * Math.cos((deg * Math.PI) / 180), 700, -80 * Math.sin((deg * Math.PI) / 180)] });
  const p = pose([at(0), at(90), at(170), at(-170)]);
  const s = M.series(metric('shoulder_turn_3d'), p, TORSO, 0);
  near(s[1], 90, 1e-2); near(s[2], 170, 1e-2);
  near(M.series(metric('shoulder_turn_3d'), p, TORSO, 2)[3], 20, 1e-2);
});

test('filter reproduces quadratics exactly on uneven frame intervals', () => {
  const t = [0, 17, 33, 51, 66, 100, 116, 134, 150, 171, 183];
  const f = (x) => 3 + 0.4 * x - 0.002 * x * x;
  const s = F.smooth(t, t.map(f), 60);
  let checked = 0;
  t.forEach((x, i) => { if (Number.isFinite(s[i])) { near(s[i], f(x), 1e-6); checked++; } });
  assert.ok(checked >= 9);
});
test('filter never fills gaps or alters its input', () => {
  const t = range(20, 16.7), y = t.map((x) => x * 2);
  y[8] = NaN; y[9] = NaN;
  const copy = [...y], s = F.smooth(t, y, 60);
  assert.ok(Number.isNaN(s[8]) && Number.isNaN(s[9]));
  assert.ok(Number.isFinite(s[7]) && Number.isFinite(s[10]));
  assert.deepEqual(y, copy);
  assert.ok(F.smooth([0, 17, 33], [1, 2, 3], 60).every(Number.isNaN), 'too few neighbours is not a measurement');
});
test('filter reduces noise', () => {
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const t = range(600, 1000 / 60), y = t.map(rnd), sd = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
  const s = Array.from(F.smooth(t, y, F.defaultHalfWindow(t))).filter(Number.isFinite);
  assert.ok(sd(s) < 0.9 * sd(y));
});
test('filter keeps the fast part of a swing, with no lag', () => {
  for (const [fps, limit] of [[30, 0.05], [60, 0.01], [120, 0.01]]) {
    const t = range(Math.round(2.6 * fps), 1000 / fps), x = t.map((v) => -Math.sin((swingAngle(v) * Math.PI) / 180));
    const s = F.smooth(t, x, F.defaultHalfWindow(t));
    let worst = 0;
    t.forEach((_, i) => { if (Number.isFinite(s[i])) worst = Math.max(worst, Math.abs(s[i] - x[i])); });
    assert.ok(worst < limit, `${fps} fps: error ${worst.toFixed(4)} arm lengths`);
    console.log(`    ${fps} fps: worst smoothing error ${(worst * 100).toFixed(2)}% of arm length`);
  }
});
test('speed uses real intervals', () => {
  const t = [0, 10, 40, 50, 90], x = t.map((v) => v * 2);
  F.speed(t, x, x.map(() => 0)).slice(1, 4).forEach((v) => near(v, 2000));
});

test('phases: synthetic swing with known events, uneven frames, both hands', () => {
  for (const fps of [30, 60, 120]) for (const lead of ['left', 'right']) {
    const dt = 1000 / fps;
    const t = range(Math.round(3 * fps), dt).map((v, i) => v + (i % 3 === 1 ? dt * 0.2 : 0));
    let frames = swing(t);
    if (lead === 'right') frames = frames.map((p) => p.map((_, i) => { const [x, y] = p[L.counterpart(i)]; return [W - x, y]; }));
    const px = F.smoothTrack(L.toPixels(track(frames), W, H), t, F.defaultHalfWindow(t));
    const r = proposePhases({ track: px, times: t, bounds: { width: W, height: H }, torso: TORSO, lead });
    const at = (id) => { assert.ok(r.phases[id], `${id} missing at ${fps} fps: ${r.notes}`); return t[r.phases[id].frame]; };
    near(at('P4'), 1500, 1.6 * dt + 12);
    const solve = (deg, a, b) => { while (b - a > 0.01) { const m = (a + b) / 2; if ((swingAngle(m) - deg) * (swingAngle(a) - deg) <= 0) b = m; else a = m; } return a; };
    near(at('P3'), solve(90, 600, 1500), 1.5 * dt);
    near(at('P5'), solve(90, 1500, 2300), 1.5 * dt);
    near(at('P9'), solve(-90, 1500, 2300), 1.5 * dt);
    assert.ok(at('P1') >= 550 && at('P1') < 850, `P1 at ${at('P1')}`);
    near(t[r.handsReturn], solve(0, 1500, 2300), 1.5 * dt);
    for (const id of ['P2', 'P6', 'P7', 'P8']) assert.equal(r.phases[id], undefined);
  }
});
test('phases: nothing is proposed when the hands are hidden around the top', () => {
  const t = range(180, 1000 / 60), frames = swing(t);
  const px = L.toPixels(track(frames), W, H);
  for (let f = 86; f < 92; f++) for (const i of [15, 16]) px[(f * 33 + i) * 4 + 3] = 0.2;
  const r = proposePhases({ track: px, times: t, bounds: { width: W, height: H }, torso: TORSO, lead: 'left' });
  assert.deepEqual(r.phases, {});
  assert.match(r.notes[0], /hidden/);
});
test('phases: nothing is proposed without a swing', () => {
  const t = range(120, 1000 / 60), bounds = { width: W, height: H };
  const still = L.toPixels(track(t.map(() => body())), W, H);
  assert.deepEqual(proposePhases({ track: still, times: t, bounds, torso: TORSO, lead: 'left' }).phases, {});
  assert.deepEqual(proposePhases({ track: L.emptyTrack(120), times: t, bounds, torso: TORSO, lead: 'left' }).phases, {});
  assert.deepEqual(PHASES.filter((p) => !p.auto).map((p) => p.id), ['P2', 'P6', 'P7', 'P8']);
});

test('timing: exact values and worst-case bounds contain every true swing', () => {
  const t = range(200, 1000 / 60), dt = 1000 / 60;
  const r = M.timing(t, { P1: { frame: 10 }, P4: { frame: 58 }, P7: { frame: 74 }, P10: { frame: 120 } });
  near(r.backswing.value, 48 * dt); near(r.downswing.value, 16 * dt); near(r.tempo.value, 3); near(r.backswing.error, 2 * dt);
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const c of [-1, 0, 1]) {
    const tempo = (48 + b - a) / (16 + c - b);
    assert.ok(tempo >= r.tempo.low - 1e-9 && tempo <= r.tempo.high + 1e-9);
  }
  console.log(`    3:1 tempo at 60 fps reads 3.0, bounds ${r.tempo.low.toFixed(2)} to ${r.tempo.high.toFixed(2)}`);
});
test('timing: unavailable without the frames it needs, or in the wrong order', () => {
  const t = range(100, 33);
  const r = M.timing(t, { P1: { frame: 10 }, P4: { frame: 40 } });
  assert.ok(r.backswing); assert.equal(r.downswing, null); assert.equal(r.tempo, null); assert.equal(r.swing, null);
  assert.equal(M.timing(t, { P1: { frame: 40 }, P4: { frame: 10 } }).backswing, null);
});
test('still noise ignores slow sway and needs enough frames', () => {
  const t = range(30, 16.7);
  near(M.stillNoise(t, t.map((x) => 5 + x * 0.01), 25), 0, 1e-9);
  assert.ok(M.stillNoise(t, t.map((_, i) => (i % 2 ? 1 : -1)), 25) > 0.9);
  assert.equal(M.stillNoise(t, t, 3), null);
});
