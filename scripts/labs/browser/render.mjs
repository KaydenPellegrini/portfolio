// Renders the mannequin clips used by check.mjs. Usage: node render.mjs <output folder>
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { launch } from './chrome.mjs';

const out = path.resolve(process.argv[2]), here = import.meta.dirname, three = path.resolve(here, '../../../node_modules/three/build');
const jobs = [['face-on', 720, 1280, 60, 'face'], ['dtl', 720, 1280, 60, 'dtl']];
mkdirSync(out, { recursive: true });
await Promise.all(jobs.map(async ([name, w, h, fps, view]) => {
  // One browser each: Chrome slows down tabs that are not in front.
  const chrome = await launch(['--ignore-gpu-blocklist']);
  const dir = path.join(out, `${name}-frames`);
  mkdirSync(dir, { recursive: true });
  const server = http.createServer(async (req, res) => {
    const url = req.url.split('?')[0];
    if (req.method === 'POST') {
      const parts = []; for await (const c of req) parts.push(c);
      writeFileSync(url === '/truth' ? path.join(out, `${name}.json`) : path.join(dir, `${url.split('/')[2].padStart(4, '0')}.jpg`), Buffer.concat(parts));
      res.end(); return;
    }
    if (url === '/') { res.setHeader('Content-Type', 'text/html'); res.end(readFileSync(path.join(here, 'mannequin.html'))); return; }
    try { const body = readFileSync(path.join(three, path.basename(url))); res.setHeader('Content-Type', 'text/javascript'); res.end(body); } catch { res.statusCode = 404; res.end(); }
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const page = await chrome.page({ width: w, height: h, mobile: false });
  await page.goto(`http://127.0.0.1:${server.address().port}/?w=${w}&h=${h}&fps=${fps}&view=${view}`);
  await page.until('window.render', 10000).catch((e) => { throw new Error(`${e.message}: ${page.problems.join('\n')}`); });
  await page.evaluate('render()');
  server.close();
  await chrome.close();
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(fps), '-i', path.join(dir, '%04d.jpg'), '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', path.join(out, `${name}.mp4`)]);
  if (name === 'face-on') execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(fps), '-i', path.join(dir, '%04d.jpg'), '-c:v', 'mjpeg', '-q:v', '3', '-pix_fmt', 'yuvj420p', path.join(out, 'camera.mjpeg')]);
  writeFileSync(path.join(out, `${name}-still.jpg`), readFileSync(path.join(dir, '0090.jpg')));
  rmSync(dir, { recursive: true, force: true });
}));
