// Checks the MP4 reader against ffprobe on generated clips. Needs ffmpeg on the PATH.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, openAsBlob, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readMp4 } from '../../public/golf/labs/mp4.js';

let ffmpeg = true;
try { execFileSync('ffprobe', ['-version'], { stdio: 'ignore' }); } catch { ffmpeg = false; }
const dir = mkdtempSync(path.join(tmpdir(), 'fairway-labs-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));

const source = ['-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=60:duration=1.5'];
const cases = {
  'ordinary, B-frames': ['-c:v', 'libx264', '-bf', '3', '-pix_fmt', 'yuv420p'],
  'fragmented': ['-c:v', 'libx264', '-bf', '0', '-pix_fmt', 'yuv420p', '-g', '20', '-movflags', 'frag_keyframe+empty_moov+default_base_moof'],
  'fragmented, B-frames': ['-c:v', 'libx264', '-bf', '2', '-pix_fmt', 'yuv420p', '-g', '20', '-movflags', 'frag_keyframe+empty_moov'],
  'uneven intervals': ['-vf', "select='not(eq(mod(n,7),3))'", '-fps_mode', 'vfr', '-c:v', 'libx264', '-pix_fmt', 'yuv420p'],
  'HEVC': ['-c:v', 'libx265', '-x265-params', 'log-level=none', '-tag:v', 'hvc1', '-pix_fmt', 'yuv420p'],
};
for (const [name, args] of Object.entries(cases)) {
  test(`mp4: ${name}`, { skip: !ffmpeg && 'ffmpeg not found' }, async () => {
    const file = path.join(dir, `${name.replace(/\W+/g, '_')}.mp4`);
    execFileSync('ffmpeg', ['-v', 'error', ...source, ...args, file]);
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time,size,pos,flags', '-of', 'json', file]));
    const { samples, config } = await readMp4(await openAsBlob(file));
    assert.equal(samples.length, probe.packets.length);
    probe.packets.forEach((p, i) => {
      assert.ok(Math.abs(samples[i].time - p.pts_time * 1000) < 0.01, `frame ${i}: ${samples[i].time} against ${p.pts_time}`);
      assert.equal(samples[i].size, Number(p.size));
      assert.equal(samples[i].offset, Number(p.pos));
      assert.equal(samples[i].key, p.flags.startsWith('K'));
    });
    assert.match(config.codec, name === 'HEVC' ? /^hvc1\.1\.6\.L\d+/ : /^avc1\.[0-9a-f]{6}$/);
  });
}
test('mp4: rotation flag', { skip: !ffmpeg && 'ffmpeg not found' }, async () => {
  const plain = path.join(dir, 'plain.mp4');
  execFileSync('ffmpeg', ['-v', 'error', ...source, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', plain]);
  for (const turn of [0, 90, 180, 270]) {
    const out = path.join(dir, `turn${turn}.mp4`);
    // ffmpeg's display_rotation is anticlockwise.
    execFileSync('ffmpeg', ['-v', 'error', '-display_rotation', String((360 - turn) % 360), '-i', plain, '-c', 'copy', out]);
    assert.equal((await readMp4(await openAsBlob(out))).turn, turn);
  }
});
test('mp4: refuses other files', async () => {
  await assert.rejects(readMp4(new Blob([new Uint8Array(64).fill(7)])));
  await assert.rejects(readMp4(new Blob([])));
});
