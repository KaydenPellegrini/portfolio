// @ts-check
import { COUNT, STRIDE, USABLE, emptyTrack } from './landmarks.js';

/**
 * Local quadratic least-squares smoothing on real timestamps.
 *
 * For each sample, fit p(t) = a + b.d + c.d^2 (d = time from the sample) to its neighbours,
 * weighted by a tricube kernel, and take a. It is centred, so it adds no lag, it reproduces
 * constant velocity and constant acceleration exactly, and it copes with uneven frame intervals.
 *
 * A sample without a valid raw value stays NaN: gaps are never filled. A sample with too few
 * valid neighbours is NaN too, rather than quietly passing the raw value through.
 *
 * @param {ArrayLike<number>} times milliseconds, increasing
 * @param {ArrayLike<number>} values NaN marks a missing sample
 * @param {number} halfWindow milliseconds
 */
export function smooth(times, values, halfWindow) {
  const n = times.length, out = new Float64Array(n).fill(NaN);
  let start = 0;
  for (let i = 0; i < n; i++) {
    while (times[i] - times[start] >= halfWindow) start++;
    if (!Number.isFinite(values[i])) continue;
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0, used = 0;
    for (let j = start; j < n && times[j] - times[i] < halfWindow; j++) {
      const y = values[j];
      if (!Number.isFinite(y)) continue;
      const d = (times[j] - times[i]) / halfWindow;
      const w = (1 - Math.abs(d) ** 3) ** 3;
      const d2 = d * d;
      s0 += w; s1 += w * d; s2 += w * d2; s3 += w * d2 * d; s4 += w * d2 * d2;
      y0 += w * y; y1 += w * y * d; y2 += w * y * d2;
      used++;
    }
    if (used < 4) continue;
    // Cramer's rule for the constant term of the 3x3 normal equations.
    const c0 = s2 * s4 - s3 * s3, c1 = s1 * s4 - s2 * s3, c2 = s1 * s3 - s2 * s2;
    const det = s0 * c0 - s1 * c1 + s2 * c2;
    if (Math.abs(det) < 1e-12) continue;
    out[i] = (y0 * c0 - y1 * c1 + y2 * c2) / det;
  }
  return out;
}

/** @param {ArrayLike<number>} times */
export function medianInterval(times) {
  const gaps = [];
  for (let i = 1; i < times.length; i++) gaps.push(times[i] - times[i - 1]);
  gaps.sort((a, b) => a - b);
  return gaps.length ? gaps[gaps.length >> 1] : NaN;
}

/**
 * Narrowest window that still averages: under three frames each side, and at least 45 ms.
 * @param {ArrayLike<number>} times
 */
export function defaultHalfWindow(times) {
  const dt = medianInterval(times);
  return Number.isFinite(dt) ? Math.max(45, 2.6 * dt) : 45;
}

/**
 * Smooth every landmark of a track. The input is not changed. Visibility is copied, not smoothed.
 * @param {Float32Array} track @param {ArrayLike<number>} times @param {number} halfWindow
 */
export function smoothTrack(track, times, halfWindow) {
  const n = times.length, out = emptyTrack(n), values = new Float64Array(n);
  for (let i = 0; i < COUNT; i++) {
    for (let axis = 0; axis < 3; axis++) {
      for (let f = 0; f < n; f++) {
        const o = (f * COUNT + i) * STRIDE;
        values[f] = track[o + 3] >= USABLE ? track[o + axis] : NaN;
      }
      const s = smooth(times, values, halfWindow);
      for (let f = 0; f < n; f++) out[(f * COUNT + i) * STRIDE + axis] = s[f];
    }
    for (let f = 0; f < n; f++) {
      const o = (f * COUNT + i) * STRIDE + 3;
      out[o] = track[o];
    }
  }
  return out;
}

/**
 * Speed in units per second by central difference. NaN when a neighbour is missing.
 * @param {ArrayLike<number>} times @param {ArrayLike<number>} xs @param {ArrayLike<number>} ys
 */
export function speed(times, xs, ys) {
  const n = times.length, out = new Float64Array(n).fill(NaN);
  for (let i = 1; i < n - 1; i++) {
    const dt = (times[i + 1] - times[i - 1]) / 1000;
    if (dt > 0) out[i] = Math.hypot(xs[i + 1] - xs[i - 1], ys[i + 1] - ys[i - 1]) / dt;
  }
  return out;
}
