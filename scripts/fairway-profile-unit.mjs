// No browser or live provider required. Run with node scripts/fairway-profile-unit.mjs.
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const storage = new Map([['fairway.activeProfile', JSON.stringify('u1')], ['fairway.v1', 'guest-data']]);
const initial = {rounds: [], prices: {}, plan: {names: []}};
let revision = 0, data = null, applied, status;
const context = {
  window: {},
  localStorage: {
    getItem: k => storage.get(k) || null,
    setItem: (k,v) => storage.set(k,v),
    removeItem: k => storage.delete(k)
  },
  setTimeout, clearTimeout,
  fetch: async (url, opts) => {
    assert.equal(url, '/golf/account');
    if (!opts?.body) return {ok: true, json: async () => ({available: true, user: {id: 'u1', email: 'friend@example.test'}, revision, data})};
    const body = JSON.parse(opts.body);
    assert.equal(body.action, 'save');
    if (body.revision !== revision) return {ok: false, status: 409, json: async () => ({error: 'conflict'})};
    revision++;
    data = body.data;
    return {ok: true, json: async () => ({revision})};
  }
};
vm.runInNewContext(fs.readFileSync(new URL('../public/golf/profile.js', import.meta.url), 'utf8'), context);
const p = context.window.fairwayProfile({
  apply: d => applied = d, snapshot: () => initial, empty: () => initial, status: s => status = s
});
await p.restore();
assert(p.active());
assert.equal(JSON.stringify(applied), JSON.stringify(initial));
p.save({...initial, rounds: [{i:1}], outings: [{id:'test',paid:{0:1234}}]});
await new Promise(r => setTimeout(r, 500));
assert.equal(revision, 1);
assert.equal(data.rounds[0].i, 1);
assert.equal(data.outings[0].paid[0], 1234);
await p.restore();
assert.equal(applied.outings[0].paid[0], 1234);
assert.equal(status, 'Saved to your account');
revision++;
p.save({...initial, rounds: [{i:2}]});
await new Promise(r => setTimeout(r, 500));
assert.match(status, /Sync conflict/);
assert.equal(JSON.parse(storage.get('fairway.profile.v1:u1')).data.rounds[0].i, 2);
assert.equal(storage.get('fairway.v1'), 'guest-data');
console.log('PASS mocked profile controller: restore, save, conflict retention, guest separation');
