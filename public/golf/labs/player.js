// @ts-check
// Playback with an overlay drawn on a separate canvas. The footage is never altered.
import { BONES, COUNT, GOOD, LM, STRIDE, landmark } from './maths/landmarks.js';

const INK = { bone: '#f6ead5', good: '#f6ead5', fair: '#e3b773', lead: '#e3b773', trail: '#7fd1ae', guide: '#ffffffa0' };

/** Nearest index in an increasing list. @param {ArrayLike<number>} a @param {number} v */
export function nearest(a, v) {
  let lo = 0, hi = a.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; }
  return lo > 0 && v - a[lo - 1] <= a[lo] - v ? lo - 1 : lo;
}

/** @param {HTMLVideoElement} video @param {HTMLCanvasElement} canvas @param {(state:{frame:number,time:number})=>void} changed */
export function createPlayer(video, canvas, changed) {
  /** @type {import('./analysis.js').Session|null} */
  let session = null;
  let show = { skeleton: true, joints: true, trails: true, guides: true, raw: false };
  let frame = 0, shown = 0, worst = 0, handle = 0;
  /** @type {number|null} */ let waiting = null;
  const exact = typeof video.requestVideoFrameCallback === 'function';

  /** @param {number} ms */
  function display(ms) {
    shown = ms;
    if (session) {
      const { times } = session.result;
      frame = nearest(times, ms);
      if (ms >= times[0] && ms <= times[times.length - 1]) worst = Math.max(worst, Math.abs(times[frame] - ms));
    }
    draw();
    changed({ frame, time: ms });
  }
  const watch = () => {
    if (!exact) return;
    video.cancelVideoFrameCallback(handle);
    const tick = (/** @type {number} */ _, /** @type {VideoFrameCallbackMetadata} */ meta) => {
      display(meta.mediaTime * 1000); // The picture really on screen, not the requested time.
      handle = video.requestVideoFrameCallback(tick);
    };
    handle = video.requestVideoFrameCallback(tick);
  };
  const seeked = () => {
    if (!exact) display(video.currentTime * 1000);
    if (waiting !== null) { const t = waiting; waiting = null; video.currentTime = t; }
  };
  const clock = () => { if (!exact) display(video.currentTime * 1000); };
  video.addEventListener('seeked', seeked);
  video.addEventListener('timeupdate', clock);
  const resize = new ResizeObserver(() => draw());
  resize.observe(video);
  watch();

  /** One seek at a time: phones stall when scrubbing queues many. @param {number} ms */
  function seek(ms) {
    const t = Math.max(0, ms / 1000);
    if (video.seeking) waiting = t; else video.currentTime = t;
  }
  /** Aim inside the frame's display time, so rounding cannot land on its neighbour. @param {number} f */
  function goTo(f) {
    video.pause();
    if (!session) return;
    const { times } = session.result, k = Math.min(times.length - 1, Math.max(0, f));
    const gap = k + 1 < times.length ? times[k + 1] - times[k] : 10;
    seek(times[k] + Math.min(gap / 2, 8));
  }

  function draw() {
    const ratio = Math.min(3, devicePixelRatio || 1), w = video.clientWidth, h = video.clientHeight;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    }
    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (!session) return;
    const { result: r, marks } = session;
    if (Math.abs(r.times[frame] - shown) > 60) return; // Outside the analysed part: draw nothing.
    const pose = show.raw ? session.raw : session.processed;
    const scale = Math.min(w / r.width, h / r.height), ox = (w - r.width * scale) / 2, oy = (h - r.height * scale) / 2;
    const mirror = session.setup.mirrored;
    const px = (/** @type {{x:number,y:number}} */ p) => /** @type {[number,number]} */ ([ox + (mirror ? r.width - p.x : p.x) * scale, oy + p.y * scale]);
    const get = (/** @type {number} */ i, f = frame) => landmark(pose.track, f, i, pose);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.lineCap = g.lineJoin = 'round';

    if (show.guides && marks.P1) {
      const f = marks.P1.frame, ls = get(11, f), rs = get(12, f), lh = get(23, f), rh = get(24, f), le = get(7, f), re = get(8, f);
      g.strokeStyle = INK.guide; g.lineWidth = 1.5; g.setLineDash([6, 6]);
      if (ls && rs && lh && rh) {
        const hip = { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 }, neck = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
        const far = { x: hip.x + (neck.x - hip.x) * 1.6, y: hip.y + (neck.y - hip.y) * 1.6 };
        g.beginPath(); g.moveTo(...px(hip)); g.lineTo(...px(far));
        g.moveTo(px(hip)[0], oy); g.lineTo(px(hip)[0], oy + r.height * scale); g.stroke();
      }
      if (le && re) {
        g.beginPath(); g.arc(...px({ x: (le.x + re.x) / 2, y: (le.y + re.y) / 2 }), session.torso * scale * 0.3, 0, 7); g.stroke();
      }
      g.setLineDash([]);
    }
    if (show.trails) {
      const from = marks.P1?.frame ?? 0;
      for (const [id, colour] of /** @type {[number,string][]} */ ([
        [session.lead === 'left' ? LM.leftWrist : LM.rightWrist, INK.lead], [session.lead === 'left' ? LM.rightWrist : LM.leftWrist, INK.trail]])) {
        g.strokeStyle = colour; g.lineWidth = 2.5; g.beginPath();
        let open = false;
        for (let f = from; f <= frame; f++) {
          const p = get(id, f);
          if (!p) { open = false; continue; } // Break the line. Do not bridge missing frames.
          if (open) g.lineTo(...px(p)); else g.moveTo(...px(p));
          open = true;
        }
        g.stroke();
      }
    }
    if (show.skeleton) {
      g.lineWidth = 3;
      for (const [a, b] of BONES) {
        const p = get(a), q = get(b);
        if (!p || !q) continue;
        const sure = Math.min(p.visibility, q.visibility) >= GOOD;
        g.strokeStyle = sure ? INK.bone : INK.fair;
        g.setLineDash(sure ? [] : [5, 6]);
        g.beginPath(); g.moveTo(...px(p)); g.lineTo(...px(q)); g.stroke();
      }
      g.setLineDash([]);
    }
    if (show.joints) {
      for (const i of [0, 7, 8, ...Array.from({ length: 6 }, (_, k) => 11 + k), ...Array.from({ length: 10 }, (_, k) => 23 + k)]) {
        const p = get(i);
        if (!p) continue;
        const sure = p.visibility >= GOOD;
        g.beginPath(); g.arc(...px(p), 4.5, 0, 7);
        g.fillStyle = sure ? INK.good : '#0b0d10'; g.strokeStyle = sure ? '#0b0d10' : INK.fair; g.lineWidth = 2;
        g.fill(); g.stroke();
      }
    }
  }

  return {
    seek, goTo, draw,
    get frame() { return frame; },
    get time() { return shown; },
    /** Largest difference between a displayed frame and an analysed one, in ms. */
    get syncError() { return worst; },
    /** @param {number} by */
    step(by) { if (session) goTo(frame + by); else { video.pause(); seek(video.currentTime * 1000 + (by * 1000) / 60); } },
    /** @param {import('./analysis.js').Session|null} next */
    setSession(next) { session = next; worst = 0; if (next) frame = nearest(next.result.times, shown); draw(); },
    /** @param {Partial<typeof show>} next */
    setShow(next) { show = { ...show, ...next }; draw(); },
    /** Landmarks at the current frame, for diagnostics. */
    coordinates() {
      if (!session) return [];
      const { raw, processed } = session;
      return Array.from({ length: COUNT }, (_, i) => {
        const o = (frame * COUNT + i) * STRIDE;
        return { raw: Array.from(raw.track.subarray(o, o + 4)), processed: Array.from(processed.track.subarray(o, o + 2)) };
      });
    },
  };
}
