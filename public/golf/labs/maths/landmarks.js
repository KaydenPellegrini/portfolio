// @ts-check
// Landmark storage and coordinate transforms.
//
// A track is a Float32Array of frames x 33 x 4 (x, y, z, visibility).
// A landmark the model did not return is NaN in every field. It is never zero.

export const COUNT = 33;
export const STRIDE = 4;

export const NAMES = [
  'nose', 'left_eye_inner', 'left_eye', 'left_eye_outer', 'right_eye_inner', 'right_eye', 'right_eye_outer',
  'left_ear', 'right_ear', 'mouth_left', 'mouth_right', 'left_shoulder', 'right_shoulder', 'left_elbow',
  'right_elbow', 'left_wrist', 'right_wrist', 'left_pinky', 'right_pinky', 'left_index', 'right_index',
  'left_thumb', 'right_thumb', 'left_hip', 'right_hip', 'left_knee', 'right_knee', 'left_ankle', 'right_ankle',
  'left_heel', 'right_heel', 'left_foot_index', 'right_foot_index',
];

export const LM = {
  nose: 0, leftEar: 7, rightEar: 8, leftShoulder: 11, rightShoulder: 12, leftElbow: 13, rightElbow: 14,
  leftWrist: 15, rightWrist: 16, leftHip: 23, rightHip: 24, leftKnee: 25, rightKnee: 26, leftAnkle: 27, rightAnkle: 28,
};

export const BONES = [
  [11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32], [27, 29], [28, 30],
];

// The model's visibility score is not a calibrated probability. These cut-offs are conventions.
export const USABLE = 0.5;
export const GOOD = 0.8;

/** @param {number} frames */
export const emptyTrack = (frames) => new Float32Array(frames * COUNT * STRIDE).fill(NaN);

/** @param {number} i left/right counterpart of a landmark index */
export function counterpart(i) {
  if (i === 0) return 0;
  if (i <= 3) return i + 3;
  if (i <= 6) return i - 3;
  return i % 2 ? i + 1 : i - 1;
}

/**
 * Normalised (0 to 1) coordinates to upright image pixels. Angles must never be taken
 * before this: x and y are divided by different lengths, so angles would be distorted.
 * z uses the same scale as x (model convention). For mirrored footage this also restores
 * the true left and right, because the model names sides from the picture it sees.
 * @param {Float32Array} normalised @param {number} width @param {number} height @param {boolean} [mirrored]
 */
export function toPixels(normalised, width, height, mirrored = false) {
  const out = new Float32Array(normalised.length);
  for (let base = 0; base < normalised.length; base += COUNT * STRIDE) {
    for (let i = 0; i < COUNT; i++) {
      const from = base + i * STRIDE;
      const to = base + (mirrored ? counterpart(i) : i) * STRIDE;
      out[to] = (mirrored ? 1 - normalised[from] : normalised[from]) * width;
      out[to + 1] = normalised[from + 1] * height;
      out[to + 2] = normalised[from + 2] * width;
      out[to + 3] = normalised[from + 3];
    }
  }
  return out;
}

/** World (metric-like, model-inferred) landmarks for mirrored footage. @param {Float32Array} world */
export function unmirrorWorld(world) {
  const out = new Float32Array(world.length);
  for (let base = 0; base < world.length; base += COUNT * STRIDE) {
    for (let i = 0; i < COUNT; i++) {
      const from = base + i * STRIDE, to = base + counterpart(i) * STRIDE;
      out[to] = -world[from];
      out.set(world.subarray(from + 1, from + STRIDE), to + 1);
    }
  }
  return out;
}

/**
 * Rotate a point from stored-frame pixels to upright pixels.
 * `turn` is the clockwise rotation, in degrees, needed to make the stored frame upright.
 * @param {number} x @param {number} y @param {number} width stored width @param {number} height stored height
 * @param {number} turn
 */
export function rotatePoint(x, y, width, height, turn) {
  switch (((turn % 360) + 360) % 360) {
    case 90: return { x: height - y, y: x };
    case 180: return { x: width - x, y: height - y };
    case 270: return { x: y, y: width - x };
    default: return { x, y };
  }
}

/**
 * Read one landmark, or null when it is missing, outside the picture, or below the
 * visibility cut-off. Landmarks outside the picture are extrapolated by the model.
 * @param {Float32Array} track @param {number} frame @param {number} index
 * @param {{width:number,height:number,min?:number}} [bounds]
 */
export function landmark(track, frame, index, bounds) {
  const o = (frame * COUNT + index) * STRIDE;
  const x = track[o], y = track[o + 1], z = track[o + 2], visibility = track[o + 3];
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (!(visibility >= (bounds?.min ?? USABLE))) return null;
  if (bounds && (x < 0 || y < 0 || x > bounds.width || y > bounds.height)) return null;
  return { x, y, z, visibility };
}
