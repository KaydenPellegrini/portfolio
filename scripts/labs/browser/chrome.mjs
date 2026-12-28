// Minimal Chrome driver over the DevTools protocol, so the browser checks need no packages.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

export async function launch(flags = []) {
  const profile = mkdtempSync(path.join(tmpdir(), 'fairway-chrome-'));
  const child = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--autoplay-policy=no-user-gesture-required', ...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((resolve, reject) => {
    let text = '';
    child.stderr.on('data', (d) => { text += d; const m = text.match(/ws:\/\/\S+/); if (m) resolve(m[0]); });
    child.on('exit', () => reject(new Error(`Chrome did not start: ${text}`)));
  });
  const socket = new WebSocket(address);
  await new Promise((r) => { socket.onopen = r; });
  let id = 0;
  const waiting = new Map(), listeners = [];
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (m.error) w.reject(new Error(m.error.message)); else w.resolve(m.result); }
    else listeners.forEach((l) => l(m));
  };
  const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
  return {
    async page({ width = 428, height = 926, mobile = true } = {}) {
      const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
      const send = (m, p) => call(m, p, sessionId), problems = [], requests = [];
      const sessions = new Set([sessionId]);
      listeners.push((m) => {
        if (!sessions.has(m.sessionId)) return;
        if (m.method === 'Target.attachedToTarget') {
          sessions.add(m.params.sessionId);
          for (const d of ['Runtime.enable', 'Network.enable', 'Log.enable']) void call(d, {}, m.params.sessionId).catch(() => {});
          void call('Runtime.runIfWaitingForDebugger', {}, m.params.sessionId);
        }
        if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
        if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(`console: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
        if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(`log: ${m.params.entry.text} ${m.params.entry.url ?? ''}`);
        if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
      });
      for (const d of ['Page.enable', 'Runtime.enable', 'Network.enable', 'Log.enable', 'DOM.enable']) await send(d);
      await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile });
      const evaluate = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
      };
      const until = async (expression, ms = 30000) => {
        for (const end = Date.now() + ms; Date.now() < end;) {
          if (await evaluate(`Boolean(${expression})`).catch(() => false)) return;
          await new Promise((r) => setTimeout(r, 60));
        }
        throw new Error(`Timed out waiting for ${expression}`);
      };
      return {
        send, evaluate, until, problems, requests,
        goto: async (url) => { await send('Page.navigate', { url }); await until('document.readyState === "complete" && location.href !== "about:blank"'); },
        click: (s) => evaluate(`(() => { const e = document.querySelector(${JSON.stringify(s)}); if (!e || e.disabled) throw new Error('cannot click ' + ${JSON.stringify(s)}); e.click(); })()`),
        file: async (selector, file) => {
          const { root } = await send('DOM.getDocument');
          const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector });
          await send('DOM.setFileInputFiles', { nodeId, files: [file] });
        },
        shot: async (file) => {
          const { writeFileSync } = await import('node:fs');
          writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
        },
        downloads: (dir) => call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }),
      };
    },
    async close() {
      const gone = new Promise((r) => child.on('exit', r));
      await call('Browser.close').catch(() => {});
      await gone;
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows may hold it briefly */ }
    },
  };
}
