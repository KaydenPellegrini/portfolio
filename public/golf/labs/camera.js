// @ts-check
// Camera access and local recording. Nothing here leaves the device.

const TYPES = ['video/mp4;codecs=avc1.640033', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
export const MAX_SECONDS = 30;

export function support() {
  const missing = [];
  if (!window.isSecureContext) missing.push('a secure (https) address');
  if (!navigator.mediaDevices?.getUserMedia) missing.push('camera access');
  if (typeof MediaRecorder === 'undefined') missing.push('video recording');
  return missing;
}

/** @param {unknown} error */
export function explain(error) {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return 'Camera access is off. Allow the camera for this site in Safari or iPhone Settings, then try again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No suitable camera was found on this device.';
  if (name === 'NotReadableError' || name === 'AbortError') return 'The camera is in use by another app. Close it and try again.';
  return `The camera could not start. ${error instanceof Error ? error.message : ''}`.trim();
}

/**
 * Open the camera, then ask for the most its own capabilities report.
 * @param {{priority:'rate'|'detail',deviceId?:string}} options
 */
export async function openCamera({ priority, deviceId }) {
  const long = priority === 'rate' ? 1280 : 1920, short = priority === 'rate' ? 720 : 1080;
  const choose = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } };
  // Real sensor frames where the browser allows the choice: no cropping, scaling or dropped frames.
  const whole = /** @type {any} */ ({ resizeMode: 'none' });
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { ...choose, ...whole, width: { ideal: long }, height: { ideal: short }, frameRate: { ideal: 60 } },
  });
  const track = stream.getVideoTracks()[0];
  /** @type {any} */
  const capabilities = track.getCapabilities?.() ?? {};
  const max = capabilities.frameRate?.max;
  /** @type {string|null} */
  let note = null;
  if (max > 60) {
    try {
      await track.applyConstraints({ ...whole, width: { ideal: long }, height: { ideal: short }, frameRate: { ideal: max } });
    } catch { note = `The camera reports ${Math.round(max)} fps but refused it.`; }
  }
  const cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
    .map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` }));
  return { stream, track, capabilities, cameras, note };
}

/** @param {MediaStream|null|undefined} stream */
export const closeCamera = (stream) => stream?.getTracks().forEach((t) => t.stop());

/** What the camera is really delivering. @param {MediaStreamTrack} track */
export function describe(track) {
  const s = track.getSettings();
  return { width: s.width ?? null, height: s.height ?? null, frameRate: s.frameRate ?? null, facing: s.facingMode ?? null, label: track.label };
}

/** Controls the browser exposes for this camera. @param {any} capabilities */
export const controls = (capabilities) =>
  ['zoom', 'torch', 'focusMode', 'focusDistance', 'exposureMode', 'exposureTime', 'exposureCompensation', 'iso', 'whiteBalanceMode', 'colorTemperature']
    .filter((k) => k in capabilities)
    .map((k) => {
      const c = capabilities[k];
      return `${k}: ${Array.isArray(c) ? c.join(', ') : typeof c === 'object' ? `${c.min} to ${c.max}` : c}`;
    });

/**
 * Measure delivered frames on the live preview. Stops when the returned function is called.
 * @param {HTMLVideoElement} video @param {(fps:number)=>void} report
 */
export function measureRate(video, report) {
  if (!('requestVideoFrameCallback' in video)) return () => {};
  let handle = 0, since = 0, frames = 0;
  const tick = (/** @type {number} */ now, /** @type {VideoFrameCallbackMetadata} */ meta) => {
    if (!since) { since = now; frames = meta.presentedFrames; }
    if (now - since > 1000) {
      report(((meta.presentedFrames - frames) * 1000) / (now - since));
      since = now; frames = meta.presentedFrames;
    }
    handle = video.requestVideoFrameCallback(tick);
  };
  handle = video.requestVideoFrameCallback(tick);
  return () => video.cancelVideoFrameCallback(handle);
}

/** @param {MediaStream} stream */
export function record(stream) {
  const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  const { width = 1280, height = 720, frameRate = 30 } = stream.getVideoTracks()[0].getSettings();
  // About 0.15 bits per pixel: enough that compression does not smear fast hands.
  const videoBitsPerSecond = Math.min(40e6, Math.max(8e6, Math.round(width * height * frameRate * 0.15)));
  const recorder = new MediaRecorder(stream, { ...(mimeType && { mimeType }), videoBitsPerSecond });
  /** @type {Blob[]} */
  const parts = [];
  recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const finished = new Promise((resolve, reject) => {
    recorder.onstop = () => (parts.length ? resolve(new Blob(parts, { type: recorder.mimeType || mimeType })) : reject(new Error('Nothing was recorded.')));
    recorder.onerror = (e) => reject(/** @type {any} */ (e).error ?? new Error('Recording failed.'));
  });
  recorder.start();
  return {
    mimeType: recorder.mimeType || mimeType || 'unknown',
    videoBitsPerSecond,
    stop() { if (recorder.state !== 'inactive') recorder.stop(); return /** @type {Promise<Blob>} */ (finished); },
  };
}

/** The screen faces away from the golfer, so the countdown has to be heard. */
export function beeper() {
  /** @type {AudioContext|null} */
  let audio = null;
  return {
    unlock() { try { audio ??= new AudioContext(); void audio.resume(); } catch { audio = null; } },
    /** @param {number} pitch @param {number} [seconds] */
    beep(pitch, seconds = 0.12) {
      if (!audio) return;
      const tone = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime;
      tone.frequency.value = pitch;
      gain.gain.setValueAtTime(0.4, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
      tone.connect(gain).connect(audio.destination);
      tone.start(t); tone.stop(t + seconds);
    },
    close() { void audio?.close(); audio = null; },
  };
}

/**
 * Tilt from gravity. Reported as distance from level, so it does not depend on which way
 * round the phone is or on the sign conventions that differ between phones.
 * @param {(tilt:{roll:number,pitch:number})=>void} report
 */
export async function watchLevel(report) {
  const Motion = /** @type {any} */ (window.DeviceMotionEvent);
  if (!Motion) throw new Error('This device has no level sensor.');
  if (Motion.requestPermission && (await Motion.requestPermission()) !== 'granted') throw new Error('Motion access was not allowed.');
  const read = (/** @type {DeviceMotionEvent} */ e) => {
    const { x, y, z } = e.accelerationIncludingGravity ?? {};
    if (x == null || y == null || z == null) return;
    const g = Math.hypot(x, y, z);
    if (!g) return;
    const angle = (Math.atan2(x, y) * 180) / Math.PI;
    report({ roll: Math.abs(angle - Math.round(angle / 90) * 90), pitch: Math.abs((Math.asin(z / g) * 180) / Math.PI) });
  };
  addEventListener('devicemotion', read);
  return () => removeEventListener('devicemotion', read);
}
