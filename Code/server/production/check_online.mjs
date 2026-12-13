// Checks a running online server from the outside, before any player gets the address.
// Usage: node check_online.mjs https://game.example.com <SERVER_KEY>
// It makes one test account. For a local trial with a self-made certificate, set NODE_EXTRA_CA_CERTS.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const [base, key] = process.argv.slice(2);
if (!/^https:\/\//.test(base || '') || !key) { console.error('Usage: node check_online.mjs https://<domain> <SERVER_KEY>'); process.exit(2); }
const pass = (m) => console.log(`[PASS] ${m}`);
const basic = (k) => 'Basic ' + Buffer.from(`${k}:`).toString('base64');
const signIn = (k) => fetch(`${base}/v2/account/authenticate/device?create=true`, {
  method: 'POST', headers: { Authorization: basic(k), 'Content-Type': 'application/json' }, body: JSON.stringify({ id: `check-${randomUUID()}` }) });

assert.equal((await fetch(`${base}/healthcheck`)).status, 200);
pass('the server answers over HTTPS');
assert.equal((await signIn('defaultkey')).status, 401);
pass('the public default key is refused');
const res = await signIn(key);
assert.equal(res.status, 200, 'sign in with the real key');
const { token } = await res.json();
const rpc = async (id, body = {}) => {
  const r = await fetch(`${base}/v2/rpc/${id}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(JSON.stringify(body)) });
  const text = await r.text();
  return { ok: r.ok, status: r.status, text, data: r.ok ? JSON.parse(JSON.parse(text).payload || '{}') : null };
};
const made = await rpc('choose_nation', { nation: 'indonesia' });
assert.ok(made.ok, made.text);
const k = await rpc('get_kingdom');
assert.equal(k.data.kingdom.nation, 'indonesia');
pass(`a new player can start (Kingdom ${k.data.kingdom.realm})`);

const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const ids = [...main.matchAll(/registerRpc\('([a-z0-9_]+)'/g)].map((m) => m[1]);
const dev = ids.filter((id) => id.startsWith('dev_'));
assert.ok(dev.length > 20);
for (const id of dev) {
  const r = await rpc(id, { food: 1000, gems: 1000, building: 'castle', level: 25 });
  assert.ok(!r.ok && /Not available|Dev tools are off|not available/i.test(r.text), `${id} must be refused: ${r.status} ${r.text.slice(0, 200)}`);
}
pass(`all ${dev.length} developer cheats are refused`);
const gm = ids.filter((id) => id.startsWith('gm_'));
for (const id of gm) {
  const r = await rpc(id);
  assert.ok(!r.ok && /moderator|Only GMs/i.test(r.text), `${id} must be refused: ${r.status} ${r.text.slice(0, 200)}`);
}
pass(`all ${gm.length} game-master tools are refused to a normal player`);

// A cheater could otherwise make their own kingdom before choosing a nation, or read other players' data.
const fresh = { Authorization: `Bearer ${(await (await signIn(key)).json()).token}`, 'Content-Type': 'application/json' };
for (const [method, path, body] of [
  ['PUT', '/v2/storage', { objects: [{ collection: 'kingdom_state', key: 'profile', value: '{"resources":{"gems":999999}}', permission_read: 2, permission_write: 1 }] }],
  ['PUT', '/v2/storage/delete', { object_ids: [{ collection: 'kingdom_state', key: 'profile' }] }],
  ['POST', '/v2/storage', { object_ids: [{ collection: 'kingdom_state', key: 'profile' }] }],
  ['GET', '/v2/storage/kingdom_state'], ['POST', '/v2/group', { name: `check-${randomUUID()}` }], ['PUT', '/v2/account', { display_name: 'x' }],
]) {
  const r = await fetch(base + path, { method, headers: fresh, body: body && JSON.stringify(body) });
  assert.ok(r.status >= 400, `${method} ${path} must be refused, got ${r.status}`);
}
pass('a player cannot write, delete or read the stored data directly');

assert.ok([401, 403, 404].includes((await fetch(`${base}/v2/rpc/get_kingdom?http_key=defaulthttpkey&unwrap`, { method: 'POST', body: '{}' })).status));
for (const path of ['/', '/v2/console/authenticate', '/console', '/metrics'])
  assert.ok((await fetch(base + path, { method: 'POST' })).status >= 400, `${path} must not answer`);
pass('the default service key and the admin console do not work from the internet');
console.log('=== ONLINE SERVER CHECK PASSED ===');
