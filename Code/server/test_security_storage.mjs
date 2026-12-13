// A signed-in player must not reach Nakama's storage directly: only the game's own commands may.
import assert from 'node:assert/strict';
import { BASE_URL, authDevice, callRpc } from './e2e_lib.mjs';

const { token } = await authDevice(`storage-${Date.now()}-${Math.random()}`);
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
const id = { collection: 'kingdom_state', key: 'profile' };
const tries = [
  ['PUT', '/v2/storage', { objects: [{ ...id, value: '{"resources":{"gems":999999}}', permission_read: 2, permission_write: 1 }] }],
  ['PUT', '/v2/storage/delete', { object_ids: [id] }],
  ['POST', '/v2/storage', { object_ids: [id] }],
  ['GET', '/v2/storage/kingdom_state'],
];
const refused = async () => {
  for (const [method, path, body] of tries) {
    const r = await fetch(BASE_URL + path, { method, headers, body: body && JSON.stringify(body) });
    assert.match(await r.text(), /Not available/, `${method} ${path} must be refused`);
    assert.ok(r.status >= 400);
  }
};
await refused();
assert.equal((await callRpc(token, 'get_kingdom', {})).initialized, false, 'no kingdom was made');
console.log('[PASS] a new player cannot make their own kingdom by writing storage');
await callRpc(token, 'choose_nation', { nation: 'japan' });
const gems = (await callRpc(token, 'get_kingdom', {})).kingdom.resources.gems;
await refused();
assert.equal((await callRpc(token, 'get_kingdom', {})).kingdom.resources.gems, gems);
console.log('[PASS] an existing kingdom cannot be read, changed or deleted directly; the game itself still works');
