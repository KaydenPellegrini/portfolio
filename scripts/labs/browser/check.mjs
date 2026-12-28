// End-to-end checks in desktop Chrome against a running production build.
//   node scripts/labs/browser/render.mjs <clips>
//   npx next start -p 3105
//   node scripts/labs/browser/check.mjs <clips> [http://localhost:3105] [scenario]
// Scenarios: camera, face-on, dtl, fallback, cpu, lite, tracked. Default: all, in parallel.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launch } from './chrome.mjs';

const clips = path.resolve(process.argv[2]), origin = process.argv[3] ?? 'http://localhost:3105', only = process.argv[4];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function saved(dir, ext) {
  for (let i = 0; i < 100; i++) {
    const f = readdirSync(dir).find((n) => n.endsWith(ext));
    if (f && statSync(path.join(dir, f)).size) return path.join(dir, f);
    await wait(100);
  }
  throw new Error(`No ${ext} was saved`);
}
function clean(page) {
  const outside = page.requests.filter((u) => /^https?:/.test(u) && !u.startsWith(origin));
  assert.deepEqual(outside, [], 'a request left this site');
  // The library prints its own start-up notes as errors.
  assert.deepEqual(page.problems.filter((p) => !/^(log|console): INFO:/.test(p)), [], 'browser errors');
}
async function exportJson(page, dir) {
  await page.downloads(dir);
  await page.click('#export');
  await page.evaluate(`[...document.querySelectorAll('dialog[open] button')].find(b => b.textContent.includes('JSON')).click()`);
  const file = await saved(dir, '.json');
  // Recalculated by separate code from the raw landmarks. Throws on any mismatch.
  execFileSync(process.env.PYTHON ?? 'python', [path.resolve(import.meta.dirname, '../recompute.py'), file]);
  return JSON.parse(readFileSync(file, 'utf8'));
}
async function analyse(page) {
  await page.until(`!document.querySelector('#analyse').disabled`);
  await page.click('#analyse');
  await page.until(`!document.querySelector('#after').hidden || !document.querySelector('#clipError').hidden`, 90000);
  assert.equal(await page.evaluate(`document.querySelector('#after').hidden && document.querySelector('#clipError').textContent`), false);
}
/** Pixel error of processed landmarks against the mannequin's true joints, as a share of torso length. */
function compare(data, truth, joints) {
  const out = {};
  for (const j of joints) {
    const e = [];
    data.frameTimesMs.forEach((t, f) => {
      const k = Math.round((t / 1000) * truth.fps), p = data.processed.pixels[f][j], q = truth.joints[k]?.[j];
      if (p[0] !== null && q) e.push(Math.hypot(p[0] - q[0], p[1] - q[1]) / data.parameters.torsoPixels);
    });
    e.sort((a, b) => a - b);
    out[data.landmarks[j]] = e.length ? `${(e[e.length >> 1] * 100).toFixed(0)}% usual, ${(e[Math.floor(e.length * .95)] * 100).toFixed(0)}% 95th, ${e.length} frames` : 'never usable';
  }
  return out;
}

/** 2D metric error against the angle drawn by the mannequin's true joints, using a separate formula. */
function angleError(data, truth) {
  const deg = 180 / Math.PI, bend = (a, b, c) => 180 - Math.acos(((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])) / (Math.hypot(a[0] - b[0], a[1] - b[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]))) * deg;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const exact = {
    spine: (j) => { const h = mid(j[23], j[24]), s = mid(j[11], j[12]); return Math.atan((s[0] - h[0]) / (h[1] - s[1])) * deg; },
    elbow_lead_2d: (j) => bend(j[11], j[13], j[15]), elbow_trail_2d: (j) => bend(j[12], j[14], j[16]), knee_trail_2d: (j) => bend(j[24], j[26], j[28]),
  };
  return Object.fromEntries(Object.entries(exact).flatMap(([id, f]) => {
    const m = data.metrics.find((x) => x.id === id);
    if (!m.values) return [];
    const e = data.frameTimesMs.flatMap((t, i) => { const j = truth.joints[Math.round((t / 1000) * truth.fps)]; return m.values[i] === null || !j ? [] : [Math.abs(m.values[i] - f(j))]; }).sort((a, b) => a - b);
    return [[id, e.length ? `${e[e.length >> 1].toFixed(0)} deg usual, ${e[Math.floor(e.length * .95)].toFixed(0)} deg 95th, ${e.length} frames` : 'none']];
  }));
}

async function clip(name, { view = 'face-on', file = 'face-on', before = '', patch = '' } = {}) {
  const dir = mkdtempSync(path.join(clips, `run-${name}-`)), chrome = await launch(['--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']);
  try {
    const page = await chrome.page();
    if (patch) await page.send('Page.addScriptToEvaluateOnNewDocument', { source: patch });
    await page.goto(`${origin}/golf/labs`);
    if (before) await page.evaluate(before);
    await page.click(`[data-view="${view}"]`);
    await page.file('#file', path.join(clips, `${file}.mp4`));
    await analyse(page);
    await wait(500);
    await page.shot(path.join(dir, 'result.png'));
    const data = await exportJson(page, dir);
    clean(page);
    return { data, page, chrome, dir, truth: JSON.parse(readFileSync(path.join(clips, `${file}.json`), 'utf8')) };
  } catch (e) { await chrome.close(); throw e; }
}
const summary = ({ data, truth }, joints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26]) => ({
  source: data.video.frameSource, frames: data.frameTimesMs.length, engine: `${data.model.delegate} ${data.model.name}`,
  inference: data.diagnostics.medianInferenceMs.toFixed(1), seconds: (data.diagnostics.processingMs / 1000).toFixed(1), blocked: data.diagnostics.blockedUsageReports,
  phases: data.phases.filter((p) => p.frame !== null).map((p) => `${p.id}@${Math.round(p.timeMs)}`).join(' '), warnings: data.diagnostics.warnings, error: compare(data, truth, joints), angles: angleError(data, truth),
});

const scenarios = {
  async 'face-on'() {
    const run = await clip('face-on');
    const { data, page, dir } = run;
    assert.equal(data.video.frameSource, 'exact');
    assert.equal(data.frameTimesMs.length, 192);
    // Every frame button press must land on the frame it names.
    await page.evaluate(`document.querySelector('#diagnostics').open = true`);
    for (let i = 0; i < 12; i++) { await page.click('#next'); await wait(130); }
    const where = await page.evaluate(`document.querySelector('#where').textContent`);
    const start = data.phases.find((p) => p.id === 'P1').frame ?? 0;
    assert.match(where, new RegExp(`^Frame ${start + 13} of`), where);
    assert.equal(await page.evaluate(`document.querySelector('#screen').getBoundingClientRect().width <= innerWidth && document.documentElement.scrollWidth <= innerWidth`), true, 'page scrolls sideways');
    // Setting impact by hand gives a tempo. Before that there is none.
    assert.equal(data.timingMs.tempo, null);
    await page.evaluate(`[...document.querySelectorAll('#phases button')].find(b => b.textContent.startsWith('P7')).click()`);
    await page.evaluate(`[...document.querySelectorAll('#phaseCard button')].find(b => b.textContent.includes('lowest')).click()`);
    await wait(400);
    await page.evaluate(`[...document.querySelectorAll('#phaseCard button')].find(b => b.textContent.startsWith('Set')).click()`);
    const timing = await page.evaluate(`document.querySelector('#timing').innerText`);
    assert.match(timing, /to 1/);
    await page.evaluate(`document.querySelector('#phaseCard').scrollIntoView()`);
    await page.shot(path.join(dir, 'marked.png'));
    const sync = await page.evaluate(`[...document.querySelectorAll('#diagBody tr')].find(r => r.textContent.startsWith('Overlay sync')).textContent`);
    return { ...summary(run), where, sync, timing: timing.replace(/\s+/g, ' '), dir };
  },
  async dtl() { const run = await clip('dtl', { view: 'down-the-line', file: 'dtl' }); return { ...summary(run), dir: run.dir }; },
  async fallback() {
    const run = await clip('fallback', { patch: `
      const Real = Worker; window.Worker = class extends Real { postMessage(m, t) { if (m.type === 'analyse') { const e = new MessageEvent('message', { data: { type: 'error', message: 'Test: exact path off', stage: 'analyse' } }); setTimeout(() => this.onmessage(e)); return; } super.postMessage(m, t); } };` });
    assert.equal(run.data.video.frameSource, 'seek');
    return { ...summary(run), dir: run.dir };
  },
  async cpu() { return summary(await clip('cpu', { before: `document.querySelector('#delegate').value='CPU';document.querySelector('#delegate').dispatchEvent(new Event('change'))` })); },
  async lite() { return summary(await clip('lite', { before: `document.querySelector('#model').value='lite';document.querySelector('#model').dispatchEvent(new Event('change'))` })); },
  // Not offered in the app. Shows what the library's own smoothing would do to "raw" data.
  async tracked() { return summary(await clip('tracked', { patch: `const P = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, t) { return P.call(this, m.type === 'analyse' ? { ...m, mode: 'VIDEO' } : m, t); };` })); },
  async camera() {
    const dir = mkdtempSync(path.join(clips, 'run-camera-'));
    const chrome = await launch(['--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(clips, 'camera.mjpeg')}`]);
    const page = await chrome.page();
    await page.goto(`${origin}/golf/labs`);
    await page.shot(path.join(dir, 'start.png'));
    await page.click('[data-view="face-on"]');
    await page.until(`!document.querySelector('#shutter').disabled`);
    await wait(1600);
    await page.shot(path.join(dir, 'camera.png'));
    await page.send('Emulation.setDeviceMetricsOverride', { width: 926, height: 428, deviceScaleFactor: 2, mobile: true });
    await wait(300);
    await page.shot(path.join(dir, 'landscape.png'));
    await page.send('Emulation.setDeviceMetricsOverride', { width: 428, height: 926, deviceScaleFactor: 2, mobile: true });
    const delivered = await page.evaluate(`document.querySelector('#delivered').textContent`);
    await page.evaluate(`document.querySelector('#countdown').value='3';document.querySelector('#countdown').dispatchEvent(new Event('change'))`);
    await page.click('#shutter'); await wait(400);
    await page.click('#shutter'); // Cancel, then start again.
    assert.equal(await page.evaluate(`document.querySelector('#count').hidden`), true);
    await page.click('#shutter');
    await page.until(`document.querySelector('#shutter').dataset.on === 'recording'`, 6000);
    await page.evaluate(`window.live = document.querySelector('#preview').srcObject.getTracks()[0]`);
    await wait(4000);
    await page.shot(path.join(dir, 'recording.png'));
    await page.click('#shutter');
    await page.until(`document.body.dataset.stage === 'clip'`);
    assert.equal(await page.evaluate(`window.live.readyState`), 'ended', 'camera left on');
    await page.until(`!document.querySelector('#analyse').disabled`);
    await page.shot(path.join(dir, 'review.png'));
    await analyse(page);
    const data = await exportJson(page, dir);
    await page.click('#export');
    await page.evaluate(`[...document.querySelectorAll('dialog[open] button')].find(b => b.textContent.includes('video')).click()`);
    const video = await Promise.any([saved(dir, '.mp4'), saved(dir, '.webm')]);
    const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=codec_name,width,height,nb_read_packets', '-of', 'csv=p=0', video]).toString().trim();
    clean(page);
    await chrome.close();
    return { delivered, probe, source: data.video, capture: data.capture, frames: data.frameTimesMs.length, warnings: data.diagnostics.warnings, dir };
  },
};

assert.ok(existsSync(path.join(clips, 'face-on.mp4')), 'Run render.mjs first');
mkdirSync(clips, { recursive: true });
const names = only ? only.split(',') : Object.keys(scenarios);
let bad = 0;
await Promise.all(names.map(async (name) => {
  const began = Date.now();
  try {
    const r = await scenarios[name]();
    console.log(`\nPASS ${name} (${((Date.now() - began) / 1000).toFixed(0)} s)`, JSON.stringify(r, null, 1));
    writeFileSync(path.join(clips, `${name}-report.json`), JSON.stringify(r));
  } catch (e) { bad++; console.log(`\nFAIL ${name}`, e.stack); }
}));
process.exit(bad ? 1 : 0);
