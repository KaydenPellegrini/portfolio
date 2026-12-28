// @ts-check
// Interface for Swing Labs: choose a view, record, analyse, inspect, export.
import { MAX_SECONDS, beeper, closeCamera, controls, describe, explain, measureRate, openCamera, record, support, watchLevel } from './camera.js';
import { analyse, diagnostics, exportSession, visibility } from './analysis.js';
import { createPlayer } from './player.js';
import { sample } from './sampler.js';
import { reliability } from './maths/metrics.js';
import { NAMES } from './maths/landmarks.js';
import { PHASES } from './maths/phases.js';

const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const say = (/** @type {string} */ text) => { $('say').textContent = text; };
/** Build an element without HTML strings. @param {string} tag @param {any} [props] @param {...(Node|string)} kids */
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const stage = (/** @type {string} */ name) => { document.body.dataset.stage = name; scrollTo(0, 0); };
const fail = (/** @type {any} */ box, /** @type {string} */ text) => { box.textContent = text; box.hidden = !text; };

// Preferences only. No video or results are ever stored.
const KEY = 'fairway.labs.v1';
const prefs = { hand: 'right', countdown: '5', stopAfter: '8', priority: 'rate', model: 'full', delegate: 'GPU' };
try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* defaults */ }
for (const [id, value] of Object.entries(prefs)) {
  $(id).value = value;
  if (!$(id).value) $(id).selectedIndex = 0;
  $(id).addEventListener('change', () => {
    /** @type {any} */ (prefs)[id] = $(id).value;
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private mode */ }
    if (id === 'priority') void startCamera();
  });
}

/** @type {'face-on'|'down-the-line'} */ let view = 'face-on';
/** @type {Awaited<ReturnType<typeof openCamera>>|null} */ let camera = null;
/** @type {ReturnType<typeof record>|null} */ let recording = null;
/** @type {{roll:number,pitch:number}|null} */ let tilt = null;
/** @type {(()=>void)|null} */ let stopLevel = null;
/** @type {any} */ let wakeLock = null;
/** @type {ReturnType<typeof setTimeout>|undefined} */ let tipTimer;
let stopRate = () => {}, measured = 0, opening = 0, busy = false;
const sound = beeper();

const TIPS = {
  'face-on': 'Phone level at hand height, three to four metres away, pointing at your chest.',
  'down-the-line': 'Phone level at hand height, three to four metres behind your hands, pointing at the target.',
};

// ── Camera ─────────────────────────────────────────────────────────────

/** @param {string} [deviceId] */
async function startCamera(deviceId) {
  const turn = ++opening;
  stopCamera();
  opening = turn;
  $('delivered').textContent = 'Starting camera';
  $('shutter').disabled = true;
  try {
    const next = await openCamera({ priority: /** @type {'rate'|'detail'} */ (prefs.priority), deviceId });
    if (turn !== opening || document.body.dataset.stage !== 'camera') { closeCamera(next.stream); return; }
    camera = next;
    $('preview').srcObject = next.stream;
    await $('preview').play().catch(() => {});
    next.track.addEventListener('ended', () => { if (camera === next) lostCamera(); });
    $('device').replaceChildren(...next.cameras.map((c) => el('option', { value: c.id, textContent: c.label, selected: c.id === next.track.getSettings().deviceId })));
    measured = 0;
    showDelivered();
    stopRate = measureRate($('preview'), (fps) => { measured = fps; showDelivered(); });
    const c = /** @type {any} */ (next.capabilities);
    $('offers').textContent = [
      c.width?.max && `Up to ${c.width.max} × ${c.height.max}`, c.frameRate?.max && `up to ${Math.round(c.frameRate.max)} fps`,
      ...controls(c), next.note,
    ].filter(Boolean).join('. ') || 'This browser does not say.';
    $('shutter').disabled = false;
  } catch (error) {
    if (turn !== opening) return;
    stopCamera();
    stage('start');
    fail($('startError'), explain(error));
  }
}
function showDelivered() {
  if (!camera) return;
  const d = describe(camera.track);
  $('delivered').textContent = `${d.width} × ${d.height}, ${measured ? `${Math.round(measured)} fps` : d.frameRate ? `${Math.round(d.frameRate)} fps set` : 'measuring'}`;
}
function stopCamera() {
  opening++;
  stopRate(); stopRate = () => {};
  closeCamera(camera?.stream);
  camera = null;
  $('preview').srcObject = null;
}
function lostCamera() {
  void finishRecording('The camera was interrupted.');
  stopCamera();
  if (document.body.dataset.stage === 'camera' && !recording) { stage('start'); fail($('startError'), 'The camera stopped. Choose a view to start it again.'); }
}

for (const button of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-view]'))) {
  button.addEventListener('click', () => {
    const missing = support();
    if (missing.length) { fail($('startError'), `This browser is missing ${missing.join(' and ')}.`); return; }
    view = /** @type {any} */ (button.dataset.view);
    sound.unlock(); // Sound needs a tap before iPhone allows it.
    fail($('startError'), '');
    $('tip').textContent = TIPS[view];
    $('tip').classList.remove('gone');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => $('tip').classList.add('gone'), 9000); // It covers the golfer's legs.
    stage('camera');
    void startCamera();
  });
}
$('leave').addEventListener('click', () => { cancelCountdown(); void finishRecording(null); stopCamera(); stage('start'); });
$('openSettings').addEventListener('click', () => $('settings').showModal());
$('closeSettings').addEventListener('click', () => $('settings').close());
$('device').addEventListener('change', () => void startCamera($('device').value));
$('levelButton').addEventListener('click', async () => {
  try {
    stopLevel?.();
    stopLevel = await watchLevel((t) => {
      tilt = t;
      const text = `Tilt ${t.roll.toFixed(1)}°, pitch ${t.pitch.toFixed(1)}°`;
      if ($('level').textContent !== text) $('level').textContent = text;
      $('level').dataset.ok = String(t.roll < 1 && t.pitch < 3);
    });
    $('level').removeAttribute('role'); // Changes constantly, so do not announce it.
    $('settings').close();
  } catch (error) { $('levelButton').textContent = error instanceof Error ? error.message : 'Level not available'; }
});

// Guides sit on the real picture, whatever its shape.
$('preview').addEventListener('resize', () => {
  const { videoWidth: w, videoHeight: h } = $('preview');
  if (!w) return;
  $('frame').style.setProperty('--shape', `${w} / ${h}`);
  $('frame').style.width = `min(100vw, ${(100 * w) / h}svh)`;
});

// ── Recording ──────────────────────────────────────────────────────────

/** @type {ReturnType<typeof setTimeout>|undefined} */ let ticking;
let startedAt = 0, warned = '';
const counting = () => ticking !== undefined && !recording;

function cancelCountdown() {
  clearTimeout(ticking); ticking = undefined;
  $('count').hidden = true;
  $('shutter').dataset.on = '';
  $('shutter').setAttribute('aria-label', 'Start recording');
}
/** @param {number} left */
function countDown(left) {
  if (!left) { begin(); return; }
  $('count').hidden = false;
  $('count').textContent = left;
  sound.beep(left > 3 ? 520 : 780);
  ticking = setTimeout(() => countDown(left - 1), 1000);
}
function begin() {
  ticking = undefined;
  if (!camera) { cancelCountdown(); return; }
  try { recording = record(camera.stream); } catch (error) {
    cancelCountdown(); stopCamera(); stage('start');
    fail($('startError'), `Recording could not start. ${error instanceof Error ? error.message : ''}`); return;
  }
  sound.beep(1100, 0.4);
  startedAt = performance.now(); warned = '';
  $('shutter').dataset.on = 'recording';
  $('shutter').setAttribute('aria-label', 'Stop recording');
  say('Recording');
  const limit = Number(prefs.stopAfter) || MAX_SECONDS;
  const tick = () => {
    const s = (performance.now() - startedAt) / 1000;
    $('count').hidden = false;
    $('count').textContent = `${s.toFixed(1)} s`;
    if (s >= limit) void finishRecording(''); else ticking = setTimeout(tick, 100);
  };
  tick();
}
/** Stop and keep the clip; null throws it away. @param {string|null} warning */
async function finishRecording(warning) {
  const current = recording;
  if (!current) return;
  recording = null;
  cancelCountdown();
  const settings = camera ? describe(camera.track) : null;
  const capture = {
    source: 'Labs camera', requestedView: view, settings, measuredPreviewFps: measured || null, mimeType: current.mimeType,
    videoBitsPerSecond: current.videoBitsPerSecond, tiltAtStart: tilt, screen: screen.orientation?.type ?? null, userAgent: navigator.userAgent,
  };
  if (warning !== null) sound.beep(520, 0.4);
  try {
    const blob = await current.stop();
    if (warning === null) return;
    stopCamera();
    openClip(blob, capture, [warned, warning].filter(Boolean).join(' '));
  } catch (error) {
    if (warning === null) return;
    stopCamera(); stage('start');
    fail($('startError'), error instanceof Error ? error.message : 'Recording failed.');
  }
}
$('shutter').addEventListener('click', () => {
  sound.unlock();
  if (recording) void finishRecording('');
  else if (counting()) cancelCountdown();
  else {
    $('shutter').dataset.on = 'counting';
    $('shutter').setAttribute('aria-label', 'Cancel countdown');
    void /** @type {any} */ (navigator).wakeLock?.request('screen').then((/** @type {any} */ l) => { wakeLock = l; }).catch(() => {});
    countDown(Number(prefs.countdown));
  }
});
const turned = () => {
  if (recording) { warned = 'The phone was turned while recording. Record again for reliable angles.'; void finishRecording(''); }
  else if (camera) setTimeout(showDelivered, 400);
};
screen.orientation?.addEventListener?.('change', turned);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (counting()) cancelCountdown();
    if (recording) void finishRecording('Recording stopped because Labs was no longer on screen.');
    else stopCamera();
  } else if (document.body.dataset.stage === 'camera' && !camera && !recording) void startCamera();
});
$('file').addEventListener('change', () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file || recording) return;
  cancelCountdown(); stopCamera();
  openClip(file, { source: 'Opened video', requestedView: view, fileType: file.type, fileBytes: file.size, userAgent: navigator.userAgent }, '');
});

// ── Clip ───────────────────────────────────────────────────────────────

/** @type {{blob:Blob,url:string,capture:any,warning:string}|null} */ let clip = null;
/** @type {import('./analysis.js').Result|null} */ let result = null;
/** @type {import('./analysis.js').Session|null} */ let session = null;
/** @type {import('./analysis.js').Marks} */ let manual = {};
/** @type {Worker|null} */ let worker = null;
let selected = 'P1', duration = 0, job = 0;
const video = /** @type {HTMLVideoElement} */ ($('playback'));
const player = createPlayer(video, $('overlay'), ({ time }) => {
  if (document.activeElement !== $('scrub') || !video.paused) $('scrub').value = time;
  showFrame();
});
const seconds = (/** @type {number} */ ms) => `${(ms / 1000).toFixed(2)} s`;

/** @param {Blob} blob @param {any} capture @param {string} warning */
function openClip(blob, capture, warning) {
  closeClip();
  void wakeLock?.release?.(); wakeLock = null;
  clip = { blob, url: URL.createObjectURL(blob), capture, warning };
  $('viewSelect').value = view; $('handSelect').value = prefs.hand; $('mirrored').checked = false;
  $('before').hidden = false; $('after').hidden = true; $('export').hidden = false; $('analyse').disabled = true;
  fail($('clipError'), warning);
  $('captured').textContent = 'Opening video';
  stage('clip');
  video.src = clip.url;
  video.load();
}
video.addEventListener('loadedmetadata', async () => {
  const mine = clip;
  if (!mine) return;
  // Some recordings carry no length until the end has been visited.
  if (!Number.isFinite(video.duration)) {
    await new Promise((resolve) => { video.addEventListener('durationchange', resolve, { once: true }); video.currentTime = 1e7; setTimeout(resolve, 3000); });
    if (clip !== mine) return;
  }
  duration = Number.isFinite(video.duration) ? video.duration * 1000 : MAX_SECONDS * 1000;
  for (const id of ['scrub', 'from', 'to']) $(id).max = duration;
  $('from').value = 0; $('to').value = duration;
  video.currentTime = 0.001; // iPhone shows nothing until a seek.
  video.playbackRate = Number($('rate').value);
  const s = mine.capture.settings;
  $('captured').textContent = `${video.videoWidth} × ${video.videoHeight}, ${seconds(duration)}${s ? `. Camera delivered about ${Math.round(mine.capture.measuredPreviewFps ?? s.frameRate ?? 0)} fps.` : '.'}`;
  $('analyse').disabled = false;
  showTrim(); showFrame();
});
video.addEventListener('error', () => { if (clip) { fail($('clipError'), 'This video cannot be opened here.'); $('captured').textContent = ''; } });

function closeClip() {
  cancelJob();
  video.pause();
  player.setSession(null);
  session = null; result = null; manual = {}; selected = 'P1';
  if (clip) { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(clip.url); clip = null; }
}
$('retake').addEventListener('click', () => {
  if (clip && !confirm('Discard this video? It is not saved unless you exported it.')) return;
  closeClip();
  stage('camera');
  void startCamera();
});

function showTrim() { $('fromOut').value = seconds(+$('from').value); $('toOut').value = seconds(+$('to').value); }
for (const id of ['from', 'to']) $(id).addEventListener('input', () => {
  const gap = Math.min(300, duration);
  if (id === 'from') $('from').value = Math.min(+$('from').value, +$('to').value - gap);
  else $('to').value = Math.max(+$('to').value, +$('from').value + gap);
  video.pause(); player.seek(+$(id).value); showTrim();
});

$('scrub').addEventListener('input', () => { video.pause(); player.seek(+$('scrub').value); });
$('prev').addEventListener('click', () => player.step(-1));
$('next').addEventListener('click', () => player.step(1));
$('play').addEventListener('click', () => {
  if (!video.paused) { video.pause(); return; }
  if (session && player.time >= session.result.times[session.result.times.length - 1] - 30) player.goTo(session.marks.P1?.frame ?? 0);
  video.playbackRate = Number($('rate').value);
  void video.play().catch(() => {});
});
for (const type of ['play', 'pause', 'ended']) video.addEventListener(type, () => { $('play').textContent = video.paused ? 'Play' : 'Pause'; });
$('rate').addEventListener('change', () => { video.playbackRate = Number($('rate').value); });

// ── Analysis ───────────────────────────────────────────────────────────

function cancelJob() {
  job++;
  if (busy) { worker?.terminate(); worker = null; }
  busy = false;
  $('working').hidden = true; $('analyse').hidden = false;
}
$('cancel').addEventListener('click', () => { cancelJob(); say('Analysis cancelled'); });
$('analyse').addEventListener('click', () => void runAnalysis());

async function runAnalysis() {
  if (!clip || busy) return;
  const mine = ++job, { blob, url, capture } = clip, start = +$('from').value, end = +$('to').value;
  busy = true;
  video.pause();
  fail($('clipError'), '');
  $('working').hidden = false; $('analyse').hidden = true;
  const progress = (/** @type {string} */ text, /** @type {number|null} */ fraction) => {
    if (mine !== job) return;
    if ($('workingText').textContent !== text) $('workingText').textContent = text;
    if (fraction === null) $('progress').removeAttribute('value'); else $('progress').value = fraction;
  };
  progress('Loading the pose model', null);
  try {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') throw new Error('Swing analysis needs a newer version of this browser. You can still export the video.');
    worker ??= new Worker('/golf/labs/worker.js', { type: 'module' });
    const engine = worker;
    /** @type {string|null} */ let fallback = null;
    const run = (/** @type {()=>void} */ begin) => new Promise((resolve, reject) => {
      engine.onmessage = ({ data }) => {
        if (data.type === 'loading') progress('Loading the pose model', data.fraction);
        else if (data.type === 'progress') progress('Finding your body in each frame', data.done / data.total);
        else if (data.type === 'done') resolve(data.result);
        else if (data.type === 'error') reject(Object.assign(new Error(data.message), { stage: data.stage }));
      };
      engine.onerror = (e) => reject(Object.assign(new Error(e.message || 'The analysis could not start.'), { stage: 'load' }));
      begin();
    });
    let out;
    try {
      out = await run(() => engine.postMessage({ type: 'analyse', file: blob, start, end, model: prefs.model, delegate: prefs.delegate }));
    } catch (error) {
      if (mine !== job) return;
      if (/** @type {any} */ (error).stage === 'load') throw error;
      fallback = error instanceof Error ? error.message : String(error);
      progress('Reading frames the slower way', 0);
      out = await run(() => void sample({
        url, start, end, frameRate: capture.settings?.frameRate ?? 60, worker: engine, model: prefs.model, delegate: prefs.delegate,
        progress: (f) => progress('Reading frames the slower way', f), cancelled: () => mine !== job,
      }).catch((e) => engine.onmessage?.(new MessageEvent('message', { data: { type: 'error', message: e.message, stage: 'analyse' } }))));
    }
    if (mine !== job) return;
    result = out;
    capture.exactDecodingProblem = fallback;
    busy = false;
    $('working').hidden = true; $('analyse').hidden = false;
    if (!result?.raw.some(Number.isFinite)) throw new Error('No body was found in this video. Check the whole golfer is in the picture and well lit.');
    $('before').hidden = true; $('after').hidden = false;
    refresh();
    say('Analysis ready');
    selected = session?.marks.P1 ? 'P1' : session?.marks.P4 ? 'P4' : 'P1';
    player.goTo(session?.marks[selected]?.frame ?? 2); // Smoothing has too few neighbours before frame 2.
    showPhases();
  } catch (error) {
    if (mine !== job) return;
    worker?.terminate(); worker = null; busy = false;
    $('working').hidden = true; $('analyse').hidden = false;
    fail($('clipError'), error instanceof Error ? error.message : 'The analysis failed.');
  }
}

/** Recalculate from stored landmarks. The pose model is not run again. */
function refresh() {
  if (!result) return;
  session = analyse(result, { view: $('viewSelect').value, hand: $('handSelect').value, mirrored: $('mirrored').checked }, manual);
  player.setSession(session);
  const notes = [clip?.warning, clip?.capture.exactDecodingProblem && `Exact decoding was not possible: ${clip.capture.exactDecodingProblem}.`, ...session.warnings].filter(Boolean);
  $('warnings').hidden = !notes.length;
  $('warnings').replaceChildren(...notes.map((t) => el('li', { textContent: t })));
  showPhases(); showTiming(); buildMetrics(); showFrame();
  if ($('diagnostics').open) showDiagnostics();
}
for (const id of ['viewSelect', 'handSelect', 'mirrored']) $(id).addEventListener('change', refresh);

function showPhases() {
  if (!session) return;
  const { marks } = session;
  const held = document.activeElement?.closest('#phases') ? selected : null;
  $('phases').replaceChildren(...PHASES.map((p) => {
    const m = marks[p.id];
    const b = el('button', { onclick: () => { selected = p.id; if (m) player.goTo(m.frame); showPhases(); } }, el('b', { textContent: p.id }),
      el('small', { textContent: m ? (m.source === 'manual' ? 'Set by you' : 'Suggested') : 'Not set' }));
    b.setAttribute('aria-pressed', String(p.id === selected));
    b.setAttribute('aria-label', `${p.id}, ${p.name}, ${m ? (m.source === 'manual' ? 'set by you' : 'suggested') : 'not set'}`);
    if (held === p.id) queueMicrotask(() => b.focus({ preventScroll: true }));
    return b;
  }));
  const p = PHASES.find((x) => x.id === selected), m = marks[selected];
  if (!p) return;
  const text = m ? (m.source === 'manual' ? 'You set this frame.' : `Suggested. ${m.evidence}`) : p.auto ? 'Not found automatically. Find the frame and set it.' : `${p.why}, which Labs does not track. Find the frame and set it.`;
  const set = (/** @type {number} */ frame) => { manual[selected] = { frame, source: 'manual' }; refresh(); };
  const buttons = [el('button', { textContent: 'Set to this frame', className: 'primary', onclick: () => set(player.frame) })];
  if (p.id === 'P7' && session.handsReturn !== null) {
    const f = session.handsReturn;
    buttons.push(el('button', { textContent: 'Go to lowest hands', className: 'wide', onclick: () => player.goTo(f) }));
  }
  if (m) buttons.push(el('button', { textContent: 'Clear', className: 'wide', onclick: () => set(-1) }));
  $('phaseCard').replaceChildren(el('b', { textContent: `${p.id} ${p.name}` }), el('p', { textContent: text }),
    ...(p.id === 'P7' && !m ? [el('p', { className: 'quiet', textContent: 'Lowest hands is only a place to start looking. It is not impact.' })] : []), ...buttons);
}

function showTiming() {
  if (!session) return;
  const { backswing, downswing, swing, tempo } = session.timing;
  const row = (/** @type {string} */ label, /** @type {string|null} */ value, /** @type {string} */ note) =>
    el('div', { className: 'reading' }, el('span', { textContent: label }), el('b', { textContent: value ?? 'Unavailable' }), el('small', { textContent: note }));
  const span = (/** @type {any} */ s) => s && `${(s.value / 1000).toFixed(2)} s ± ${(s.error / 1000).toFixed(2)}`;
  $('timing').replaceChildren(
    row('Backswing', span(backswing), backswing ? 'P1 to P4' : 'Set P1 and P4'),
    row('Downswing', span(downswing), downswing ? 'P4 to P7' : 'Set P4, and P7 for impact'),
    row('Tempo', tempo && `${tempo.value.toFixed(1)} to 1`, tempo ? (tempo.high ? `Could be ${tempo.low.toFixed(1)} to ${tempo.high.toFixed(1)}` : 'Too few frames to bound this') : 'Needs P1, P4 and P7'),
    row('Whole swing', span(swing), swing ? 'P1 to P10' : 'Set P1 and P10'),
    el('p', { className: 'quiet', textContent: 'From real frame times. The ± covers each position being one frame out.' }));
}

/** @type {{m:import('./analysis.js').Session['metrics'][number],value:HTMLElement,state:HTMLElement}[]} */
let readings = [];
function buildMetrics() {
  if (!session) return;
  readings = [];
  const group = (/** @type {string} */ basis, /** @type {string} */ title, /** @type {string} */ text) => {
    const list = session?.metrics.filter((m) => !m.why && m.metric.basis === basis) ?? [];
    return el('section', {}, el('h3', { textContent: title }), el('p', { className: 'quiet', textContent: text }), ...list.map((m) => {
      const value = el('b'), state = el('small');
      readings.push({ m, value, state });
      return el('details', { className: 'reading' }, el('summary', {}, el('span', { textContent: m.metric.label }), value, state),
        el('p', { className: 'quiet', textContent: `${m.note} Measured on ${Math.round(m.coverage * 100)}% of frames.${m.noise === null ? '' : ` Scatter while standing still: ±${m.noise.toFixed(1)}${m.metric.unit === '°' ? '°' : '%'}.`}` }));
    }));
  };
  const missing = session.metrics.filter((m) => m.why);
  $('metrics').replaceChildren(
    group('projected', 'In the picture', 'Flat, two-dimensional angles and distances. They change if the phone moves or is not square to you.'),
    group('inferred', '3D estimates', 'The model’s guess at depth from one camera. Not verified. Do not rely on the number.'),
    ...(missing.length ? [el('section', {}, el('h3', { textContent: 'Not available from this view' }), ...missing.map((m) => el('p', { className: 'quiet', textContent: `${m.metric.label}. ${m.why}` })))] : []));
}
function showFrame() {
  if (!session) { $('where').textContent = duration ? `${seconds(player.time)} of ${seconds(duration)}` : ''; return; }
  const f = player.frame, { times } = session.result;
  const inside = Math.abs(times[f] - player.time) <= 60;
  $('where').textContent = inside ? `Frame ${f + 1} of ${times.length}, ${seconds(times[f])}` : 'Outside the analysed part';
  for (const { m, value, state } of readings) {
    const v = inside ? m.values[f] : NaN, ok = Number.isFinite(v);
    value.textContent = ok ? `${Math.round(v) || 0}${m.metric.unit === '°' ? '°' : '%'}` : 'Unavailable';
    const seen = reliability(m.metric, session.processed, f).level;
    state.textContent = ok ? (seen === 'good' ? 'Model is confident' : 'Model is less certain') : !inside ? '' : seen === 'unusable' ? 'Joint hidden or out of picture' : m.metric.change && !session.marks.P1 ? 'Set P1 first' : 'Cannot be measured here';
  }
  if ($('diagnostics').open && video.paused) showDiagnostics();
}

// ── Overlay, diagnostics, export ───────────────────────────────────────

for (const box of /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('[data-show]'))) {
  box.addEventListener('change', () => player.setShow({ [String(box.dataset.show)]: box.checked }));
}
$('diagnostics').addEventListener('toggle', () => { if ($('diagnostics').open) showDiagnostics(); });
/** @param {string[]} head @param {string[][]} rows */
const table = (head, rows) => el('div', { className: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { textContent: h })))),
  el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c) => el('td', { textContent: c })))))));
const fixed = (/** @type {number|null} */ n, d = 1) => (n !== null && Number.isFinite(n) ? n.toFixed(d) : 'none');
function showDiagnostics() {
  if (!session || !clip) return;
  const d = diagnostics(session), s = clip.capture.settings, f = player.frame, r = session.result, c = player.coordinates();
  $('diagBody').replaceChildren(
    table(['Capture and processing', ''], [
      ['Camera setting', s ? `${s.width} × ${s.height} at ${fixed(s.frameRate, 0)} fps` : 'Opened video'],
      ['Preview measured', clip.capture.measuredPreviewFps ? `${fixed(clip.capture.measuredPreviewFps)} fps` : 'none'],
      ['Video size', d.videoSize], ['Analysed at', d.analysedAt], ['Codec', `${r.codec ?? 'unknown'}, turned ${r.turn}°`],
      ['Frames', `${d.framesAnalysed} analysed, ${d.framesStored ?? 'unknown'} stored, ${d.framesLikelyMissing} likely missing`],
      ['Frames with a body', String(d.framesWithBody)],
      ['Frame rate from timestamps', `${fixed(d.frameRate)} fps`], ['Interval', `${fixed(d.medianIntervalMs, 2)} ms usual, ${fixed(d.longestIntervalMs, 2)} ms longest`],
      ['Frame source', d.frameSource === 'exact' ? 'Exact decode' : 'Seeking'], ['Processor', `${d.processor}, ${r.engine.model} model`],
      ['Processing', `${fixed(d.processingMs / 1000)} s, ${fixed(d.analysedPerSecond)} frames a second`],
      ['Pose model', `${fixed(d.medianInferenceMs)} ms usual, ${fixed(d.slowestInferenceMs)} ms slowest`], ['Model start', `${fixed(d.modelLoadMs / 1000)} s`],
      ['Smoothing window', `±${fixed(session.halfWindow)} ms`], ['Torso ruler', `${fixed(session.torso)} px`],
      ['Overlay sync error', `${fixed(player.syncError, 2)} ms worst`], ['Phone tilt', clip.capture.tiltAtStart ? `${fixed(clip.capture.tiltAtStart.roll)}° tilt, ${fixed(clip.capture.tiltAtStart.pitch)}° pitch` : 'not checked'],
      ['Usage reports blocked', String(d.blockedUsageReports)],
    ]),
    table([`Frame ${f + 1}, ${fixed(r.times[f], 3)} ms`, 'Raw x, y px', 'Smoothed x, y px', 'Raw z', 'Vis.'], NAMES.map((name, i) => [
      name.replaceAll('_', ' '), `${fixed(c[i].raw[0])}, ${fixed(c[i].raw[1])}`, `${fixed(c[i].processed[0])}, ${fixed(c[i].processed[1])}`, fixed(c[i].raw[2]), fixed(c[i].raw[3], 2)])),
    table(['Landmark over the clip', 'Usable', 'Mean vis.'], visibility(session).map((v) => [v.name.replaceAll('_', ' '), `${Math.round(v.usable * 100)}%`, fixed(v.mean, 2)])),
    el('details', {}, el('summary', { textContent: 'All frame times' }), el('p', { className: 'quiet mono', textContent: Array.from(r.times, (t) => t.toFixed(2)).join('  ') })),
  );
}

/** @param {Blob} blob @param {string} name */
async function give(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob), link = el('a', { href: url, download: name });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
$('export').addEventListener('click', () => {
  if (!clip) return;
  const mine = clip, stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const box = /** @type {HTMLDialogElement} */ (el('dialog', {}, el('h2', { textContent: 'Export' })));
  const close = () => { box.close(); box.remove(); };
  const type = mine.blob.type;
  box.append(
    el('button', { className: 'wide', textContent: 'Original video', onclick: () => { void give(mine.blob, `fairway-swing-${stamp}.${type.includes('webm') ? 'webm' : type.includes('quicktime') ? 'mov' : 'mp4'}`); close(); } }),
    ...(session ? [el('button', { className: 'wide', textContent: 'Analysis data (JSON)', onclick: () => {
      if (session) void give(new Blob([JSON.stringify(exportSession(session, { ...mine.capture, overlaySyncErrorMs: player.syncError }))], { type: 'application/json' }), `fairway-swing-${stamp}.json`);
      close();
    } })] : []),
    el('p', { className: 'quiet', textContent: 'The video is saved without the overlay.' }), el('button', { className: 'wide', textContent: 'Cancel', onclick: close }));
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
});

addEventListener('pageshow', (event) => { if (event.persisted && document.body.dataset.stage === 'camera' && !camera) void startCamera(); });
addEventListener('pagehide', (event) => {
  void finishRecording(null);
  stopCamera(); stopLevel?.(); stopLevel = null; sound.close();
  if (!event.persisted) closeClip();
  worker?.terminate(); worker = null;
});
