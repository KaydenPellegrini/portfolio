// Copies the pose library out of node_modules so Labs can serve it from this site.
// Runs before `npm run dev` and `npm run build`. The copies are not committed.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const from = path.join(root, 'node_modules/@mediapipe/tasks-vision');
const { version } = JSON.parse(fs.readFileSync(path.join(from, 'package.json'), 'utf8'));
const used = fs.readFileSync(path.join(root, 'public/golf/labs/worker.js'), 'utf8').match(/vendor\/([\d.]+)\//)?.[1];
if (used !== version) throw new Error(`worker.js expects tasks-vision ${used} but ${version} is installed. Update them together.`);

const vendor = path.join(root, 'public/golf/labs/vendor');
const to = path.join(vendor, version);
fs.rmSync(vendor, { recursive: true, force: true });
fs.mkdirSync(to, { recursive: true });
for (const file of ['vision_bundle.mjs', 'wasm/vision_wasm_module_internal.js', 'wasm/vision_wasm_module_internal.wasm', 'LICENSE', 'NOTICE']) {
  // .js so every host serves it with a JavaScript content type
  fs.copyFileSync(path.join(from, file), path.join(to, path.basename(file).replace('.mjs', '.js')));
}
