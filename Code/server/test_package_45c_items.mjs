// Package 45, third item set: Royal Ceasefire Pact (#12) and Supply Drop Beacon (#32).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [45c] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const use = (p, itemId, extra = {}) => call(p, 'item_use', { requestId: rid(), itemId, ...extra });
const guild = async (p, name) => (await call(p, 'guild_create', { name: `${name} ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 45c (Royal Ceasefire Pact, Supply Drop Beacon) ===');
  const [A, B, M, N] = await Promise.all([player('p45ca', 'indonesia'), player('p45cb', 'japan'), player('p45cm', 'malaysia'), player('p45cn', 'china')]);
  const cat = await call(A, 'signature_items', {});
  assert.ok(cat.items.some((x) => x.itemId === 'item_ceasefire_pact' && x.enabled));
  assert.ok(cat.items.some((x) => x.itemId === 'item_supply_drop_beacon' && x.enabled));
  pass(`catalog: ${cat.enabled}/${cat.total} items enabled`);

  // --- #12 Royal Ceasefire Pact.
  const ga = await guild(A, 'Lotus Court');
  const gb = await guild(B, 'Iron Crane');
  await call(M, 'guild_join', { guildId: ga.id });
  await call(N, 'guild_join', { guildId: gb.id });
  await refuse(A, 'ceasefire', { action: 'propose', guildId: gb.id }, /no Royal Ceasefire Pact/);
  await call(A, 'dev_grant', { items: { item_ceasefire_pact: 1 } });
  await call(M, 'dev_grant', { items: { item_ceasefire_pact: 1 } });
  await refuse(M, 'ceasefire', { action: 'propose', guildId: gb.id }, /Only the Guild Leader/);
  await refuse(A, 'ceasefire', { action: 'propose', guildId: ga.id }, /another Guild/);
  const p = await call(A, 'ceasefire', { action: 'propose', guildId: gb.id });
  assert.equal(p.ceasefires[0].status, 'pending');
  await refuse(A, 'ceasefire', { action: 'accept', guildId: gb.id }, /No pact from that Guild/);
  const offerMail = (await call(B, 'mail_list', {})).mail.find((x) => x.title.startsWith('Ceasefire offered by'));
  assert.ok(offerMail, 'the other leader got the offer by mail');
  const acc = await call(B, 'ceasefire', { action: 'accept', guildId: ga.id });
  assert.equal(acc.ceasefires[0].status, 'active');
  await call(M, 'dev_grant', { troops: 500 });
  await refuse(M, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: N.userId, troops: { infantry: 100 }, dropProtection: true }, /Royal Ceasefire Pact .* holds/);
  await refuse(N, 'pvp_dispatch', { requestId: rid(), kind: 'scout', targetUserId: A.userId, troops: {}, dropProtection: true }, /Royal Ceasefire Pact/);
  const view = await call(N, 'ceasefire', {});
  assert.equal(view.ceasefires.length, 1);
  pass('Royal Ceasefire Pact: leader-only offer, mailed, accepted by the other leader; attacks and scouts between the Guilds are refused');

  // --- #32 Supply Drop Beacon.
  await call(A, 'dev_grant', { items: { item_supply_drop_beacon: 1 } });
  const d = await use(A, 'item_supply_drop_beacon');
  assert.match(d.used.effect, /supply crate landed/);
  const drops = (await call(M, 'supply_drop', {})).drops;
  assert.equal(drops.length, 1);
  assert.equal(drops[0].left, 5);
  const food0 = (await call(M, 'get_kingdom', {})).kingdom.resources.food;
  const c = await call(M, 'supply_drop', { claim: drops[0].id });
  assert.ok(c.kingdom.resources.food - food0 >= 5000);
  await refuse(M, 'supply_drop', { claim: drops[0].id }, /already took your share/);
  assert.equal((await call(N, 'supply_drop', {})).drops.length, 0, 'other Guilds do not see the crate');
  await refuse(N, 'supply_drop', { claim: drops[0].id }, /crate is gone/);
  const after = (await call(A, 'supply_drop', {})).drops[0];
  assert.equal(after.left, 4);
  pass('Supply Drop Beacon: one crate for the Guild, a share per member once, invisible to other Guilds');
  console.log(`=== package 45c passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
