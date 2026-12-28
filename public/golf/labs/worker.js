// @ts-check
// Decodes the clip frame by frame and runs the pose model, away from the interface.
import { readMp4 } from './mp4.js';
import { COUNT, STRIDE, rotatePoint } from './maths/landmarks.js';

const VENDOR = new URL('./vendor/1.5.0/', import.meta.url).href;
const MAX_SIDE = 1280; // The model works on a 256 px crop, so more than this adds time, not detail.

// The library reports usage to Google by default. Answer those calls here instead.
let blocked = 0;
const realFetch = self.fetch.bind(self);
self.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), self.location.href);
  if (url.origin === self.location.origin) return realFetch(input, init);
  blocked++;
  return Promise.resolve(new Response(null, { status: 204 }));
};

const send = (/** @type {any} */ message, /** @type {Transferable[]} */ transfer = []) =>
  /** @type {any} */ (self).postMessage(message, transfer);

/** @type {any} */ let landmarker = null;
let loaded = '';
/** @type {{delegate:string,model:string,loadMs:number,note:string|null}} */
let engine = { delegate: '', model: '', loadMs: 0, note: null };

/** @param {string} model @param {string} wanted @param {string} mode */
async function load(model, wanted, mode) {
  const key = `${model}/${wanted}/${mode}`;
  if (landmarker && loaded === key) return;
  landmarker?.close();
  landmarker = null;
  const began = performance.now();
  const response = await fetch(new URL(`./models/pose_landmarker_${model}_v1.task`, import.meta.url));
  if (!response.ok || !response.body) throw new Error('The pose model could not be downloaded.');
  const total = Number(response.headers.get('content-length')) || 0;
  const parts = [], reader = response.body.getReader();
  for (let got = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    send({ type: 'loading', fraction: total ? Math.min(1, got / total) : null });
  }
  const asset = new Uint8Array(await new Blob(/** @type {BlobPart[]} */ (parts)).arrayBuffer());
  const { FilesetResolver, PoseLandmarker } = await import(`${VENDOR}vision_bundle.js`);
  const files = await FilesetResolver.forVisionTasks(VENDOR.replace(/\/$/, ''), true);
  let note = null;
  for (const delegate of wanted === 'CPU' ? ['CPU'] : ['GPU', 'CPU']) {
    try {
      // IMAGE mode treats each frame on its own. VIDEO mode smooths landmarks inside the
      // library, so its output would not be raw data.
      landmarker = await PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetBuffer: asset.slice(), delegate }, runningMode: mode, numPoses: 1,
      });
      const blank = new OffscreenCanvas(64, 64);
      blank.getContext('2d')?.fillRect(0, 0, 64, 64);
      if (mode === 'IMAGE') landmarker.detect(blank); // Finds a broken GPU path before real work starts.
      engine = { delegate, model, loadMs: performance.now() - began, note };
      loaded = key;
      return;
    } catch (error) {
      landmarker?.close?.();
      landmarker = null;
      note = `${delegate} not usable: ${error instanceof Error ? error.message : error}`;
    }
  }
  throw new Error(note ?? 'The pose model could not start.');
}

/** Collects per-frame results in flat arrays. @param {number} capacity */
function store(capacity) {
  let raw = new Float32Array(capacity * COUNT * STRIDE).fill(NaN), world = raw.slice();
  /** @type {number[]} */ const times = [];
  /** @type {number[]} */ const inference = [];
  return {
    times,
    /** @param {any} result @param {number} time @param {number} ms */
    add(result, time, ms) {
      const f = times.length, base = f * COUNT * STRIDE;
      if (base >= raw.length) {
        for (const grow of [0, 1]) {
          const old = grow ? world : raw, bigger = new Float32Array(old.length * 2).fill(NaN);
          bigger.set(old);
          if (grow) world = bigger; else raw = bigger;
        }
      }
      const image = result.landmarks[0], three = result.worldLandmarks[0];
      for (let i = 0; image && i < COUNT; i++) {
        raw.set([image[i].x, image[i].y, image[i].z, image[i].visibility], base + i * STRIDE);
        if (three) world.set([three[i].x, three[i].y, three[i].z, three[i].visibility], base + i * STRIDE);
      }
      times.push(time);
      inference.push(ms);
    },
    finish() {
      const end = times.length * COUNT * STRIDE;
      return { raw: raw.slice(0, end), world: world.slice(0, end), times: Float64Array.from(times), inference: Float32Array.from(inference) };
    },
  };
}

/** One canvas, reused, holding the upright frame at analysis size. @param {number} width @param {number} height @param {number} turn */
function upright(width, height, turn) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const swap = turn % 180 !== 0;
  const w = Math.round((swap ? height : width) * scale), h = Math.round((swap ? width : height) * scale);
  const canvas = new OffscreenCanvas(w, h), g = canvas.getContext('2d', { alpha: false });
  if (!g) throw new Error('This browser cannot prepare frames for analysis.');
  return {
    canvas,
    /** @param {CanvasImageSource} source */
    draw(source) {
      const sw = swap ? h : w, sh = swap ? w : h, o = rotatePoint(0, 0, sw, sh, turn);
      const x = rotatePoint(1, 0, sw, sh, turn), y = rotatePoint(0, 1, sw, sh, turn);
      g.setTransform(x.x - o.x, x.y - o.y, y.x - o.x, y.y - o.y, o.x, o.y);
      g.drawImage(source, 0, 0, sw, sh);
    },
  };
}

/** @param {HTMLCanvasElement|OffscreenCanvas} canvas @param {string} mode @param {number} time */
function infer(canvas, mode, time) {
  const began = performance.now();
  const result = mode === 'VIDEO' ? landmarker.detectForVideo(canvas, time) : landmarker.detect(canvas);
  return { result, ms: performance.now() - began };
}

/** Exact path: every stored frame, with its own timestamp. @param {any} job */
async function analyseFile({ file, start, end, mode }) {
  if (typeof VideoDecoder === 'undefined') throw new Error('No frame decoder in this browser');
  const { config, turn, samples } = await readMp4(file);
  if (!(await VideoDecoder.isConfigSupported(config)).supported) throw new Error(`No decoder for ${config.codec}`);
  const inside = (/** @type {number} */ t) => t >= start - 0.01 && t <= end + 0.01;
  const expected = samples.filter((s) => inside(s.time)).length;
  if (!expected) throw new Error('No frames in the chosen range');
  let first = samples.findIndex((s) => inside(s.time));
  while (first > 0 && !samples[first].key) first--;
  const last = samples.findLastIndex((s) => inside(s.time));

  const results = store(expected);
  /** @type {VideoFrame[]} */ const ready = [];
  /** @type {Error|null} */ let failure = null;
  let wake = () => {};
  const decoder = new VideoDecoder({
    output(frame) { ready.push(frame); wake(); },
    error(error) { failure = error; wake(); },
  });
  decoder.addEventListener?.('dequeue', () => wake());
  /** @type {ReturnType<typeof upright>|null} */ let picture = null;
  let size = { width: 0, height: 0 }, decodeWait = 0, next = first, flushed = false, resized = false;
  try {
    decoder.configure(config);
    for (;;) {
      if (failure) throw failure;
      // Phones stall if too many decoded frames are held, so keep only a few in flight.
      while (next <= last && decoder.decodeQueueSize < 6 && ready.length < 3) {
        const s = samples[next++];
        const data = await file.slice(s.offset, s.offset + s.size).arrayBuffer();
        if (failure) throw failure;
        decoder.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: Math.round(s.time * 1000), data }));
      }
      if (next > last && !flushed) {
        flushed = true;
        decoder.flush().then(() => { flushed = true; next = Infinity; wake(); }, (e) => { failure = e; wake(); });
      }
      const frame = ready.shift();
      if (!frame) {
        if (next === Infinity) break;
        const began = performance.now();
        await new Promise((resolve) => { wake = () => resolve(undefined); setTimeout(resolve, 250); });
        decodeWait += performance.now() - began;
        continue;
      }
      try {
        const time = frame.timestamp / 1000;
        if (!inside(time)) continue;
        const { displayWidth: w, displayHeight: h } = frame;
        if (!picture) { picture = upright(w, h, turn); size = { width: w, height: h }; }
        else if (w !== size.width || h !== size.height) resized = true;
        picture.draw(frame);
        frame.close();
        const { result, ms } = infer(picture.canvas, mode, time);
        results.add(result, time, ms);
        if (results.times.length % 4 === 0) send({ type: 'progress', done: results.times.length, total: expected });
      } finally { frame.close(); }
    }
  } finally {
    ready.forEach((f) => f.close());
    if (decoder.state !== 'closed') decoder.close();
  }
  const swap = turn % 180 !== 0;
  return {
    ...results.finish(), expected, decodeWait, resized, turn, codec: config.codec, method: 'exact',
    width: swap ? size.height : size.width, height: swap ? size.width : size.height,
    analysisWidth: picture?.canvas.width ?? 0, analysisHeight: picture?.canvas.height ?? 0,
  };
}

/** Fallback path: the page seeks and sends pictures one at a time. */
/** @type {{results:ReturnType<typeof store>,picture:ReturnType<typeof upright>|null,width:number,height:number}|null} */
let sampling = null;

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'analyse') {
      const began = performance.now();
      await load(data.model, data.delegate, data.mode ?? 'IMAGE');
      const ready = performance.now();
      const out = await analyseFile({ mode: 'IMAGE', ...data });
      finish(out, began, ready);
    } else if (data.type === 'sample-start') {
      await load(data.model, data.delegate, 'IMAGE');
      sampling = { results: store(256), picture: null, width: 0, height: 0 };
      send({ type: 'sample-next' });
    } else if (data.type === 'sample' && sampling) {
      const bitmap = /** @type {ImageBitmap} */ (data.bitmap);
      sampling.picture ??= upright(bitmap.width, bitmap.height, 0);
      sampling.width ||= data.width;
      sampling.height ||= data.height;
      sampling.picture.draw(bitmap);
      bitmap.close();
      const { result, ms } = infer(sampling.picture.canvas, 'IMAGE', data.time);
      sampling.results.add(result, data.time, ms);
      send({ type: 'sample-next' });
    } else if (data.type === 'sample-end' && sampling) {
      const { results, picture, width, height } = sampling;
      sampling = null;
      if (!results.times.length) throw new Error('No frames could be read from this clip.');
      finish({
        ...results.finish(), expected: null, decodeWait: null, resized: false, turn: 0, codec: null, method: 'seek',
        width, height, analysisWidth: picture?.canvas.width, analysisHeight: picture?.canvas.height,
      }, data.began, data.began);
    }
  } catch (error) {
    send({ type: 'error', message: error instanceof Error ? error.message : String(error), stage: landmarker ? 'analyse' : 'load' });
  }
};

/** @param {any} out @param {number} began @param {number} ready */
function finish(out, began, ready) {
  const now = performance.now();
  send({ type: 'done', result: { ...out, engine, blockedReports: blocked, totalMs: now - began, analyseMs: now - ready } },
    [out.raw.buffer, out.world.buffer, out.times.buffer, out.inference.buffer]);
}
