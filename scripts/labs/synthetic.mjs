// A made-up golfer with known geometry, used only by tests. Never shown in the app.
import { COUNT, STRIDE, emptyTrack } from '../../public/golf/labs/maths/landmarks.js';

export const W = 1080, H = 1920, TORSO = 400;

/** Fixed body in upright pixels, face-on. Overrides replace points. Visibility 0.95. */
export function body(overrides = {}) {
  const p = {
    0: [540, 560], 7: [575, 555], 8: [505, 555], 11: [620, 700], 12: [460, 700], 13: [610, 850], 14: [470, 850],
    15: [545, 1000], 16: [535, 1000], 23: [590, 1100], 24: [490, 1100], 25: [610, 1350], 26: [470, 1350],
    27: [620, 1600], 28: [460, 1600], ...overrides,
  };
  return Array.from({ length: COUNT }, (_, i) => p[i] ?? [540, 1000]);
}

/** Frames of pixel points to a normalised track. */
export function track(frames, visibility = 0.95, w = W, h = H) {
  const out = emptyTrack(frames.length);
  frames.forEach((points, f) => points.forEach((q, i) => {
    if (q) out.set([q[0] / w, q[1] / h, (q[2] ?? 0) / w, q[3] ?? visibility], (f * COUNT + i) * STRIDE);
  }));
  return out;
}

/**
 * Hands swing on a circle about the lead shoulder. angle: 0 is hanging down, positive is the
 * backswing. Takeaway starts at 600 ms and the top is at 1500 ms. The hands are back at the
 * bottom about 250 ms later, as in a real downswing, and stop at 2015 ms.
 */
export function swingAngle(t) {
  const ease = (x) => x * x * x * (10 - 15 * x + 6 * x * x);
  const part = (a, b) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
  return t <= 1500 ? 150 * part(600, 1500) : 150 - 310 * part(1500, 2015);
}
export function swing(times) {
  return times.map((t) => {
    const a = (swingAngle(t) * Math.PI) / 180, r = 300;
    const hand = [620 - r * Math.sin(a), 700 + r * Math.cos(a)];
    const elbow = [620 - (r / 2) * Math.sin(a), 700 + (r / 2) * Math.cos(a)];
    return body({ 13: elbow, 15: hand, 16: hand });
  });
}
