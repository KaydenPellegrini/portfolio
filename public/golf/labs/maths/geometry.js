// @ts-check
// Vector geometry in image pixels. y grows downwards, as in the image.
// Every function returns null when the answer is not defined. Nothing is guessed.

/** @typedef {{x:number,y:number,z?:number}} Point */

const DEG = 180 / Math.PI;

/** @param {Point} a @param {Point} b */
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));

/** @param {Point} a @param {Point} b @returns {Point} */
export const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2 });

/**
 * Interior angle at b, in degrees, 0 to 180. Works in 2D and 3D.
 * atan2(|u x v|, u.v) stays accurate near 0 and 180, where acos does not.
 * @param {Point} a @param {Point} b @param {Point} c
 */
export function jointAngle(a, b, c) {
  const ux = a.x - b.x, uy = a.y - b.y, uz = (a.z ?? 0) - (b.z ?? 0);
  const vx = c.x - b.x, vy = c.y - b.y, vz = (c.z ?? 0) - (b.z ?? 0);
  if (Math.hypot(ux, uy, uz) < 1e-9 || Math.hypot(vx, vy, vz) < 1e-9) return null;
  const cross = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  return Math.atan2(cross, ux * vx + uy * vy + uz * vz) * DEG;
}

/** Flexion: 0 is a straight limb. @param {Point} a @param {Point} b @param {Point} c */
export function flexion(a, b, c) {
  const angle = jointAngle(a, b, c);
  return angle === null ? null : 180 - angle;
}

/**
 * Lean of the line from `low` to `high` away from image vertical, in degrees.
 * Positive leans towards +x. @param {Point} low @param {Point} high
 */
export function leanFromVertical(low, high) {
  const dx = high.x - low.x, up = low.y - high.y;
  return Math.hypot(dx, up) < 1e-9 ? null : Math.atan2(dx, up) * DEG;
}

/**
 * Elevation of the line from a to b above image horizontal, -90 to 90 degrees.
 * Positive means b is higher than a. Left/right direction does not matter.
 * @param {Point} a @param {Point} b
 */
export function elevation(a, b) {
  const dx = b.x - a.x, up = a.y - b.y;
  return Math.hypot(dx, up) < 1e-9 ? null : Math.atan2(up, Math.abs(dx)) * DEG;
}

/** Wrap a difference of angles into -180 to 180. @param {number} d */
export const wrapDegrees = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
