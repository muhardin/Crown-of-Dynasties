// Milestone B acceptance suite — package 19 (Timer breakdown).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { authDevice, callRpc, expectRpcError, rid, completeFirstPlayable, randTag } from './e2e_lib.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);

async function signIn(deviceId) {
  const a = await authDevice(deviceId);
  return { ...a, deviceId, userId: JSON.parse(Buffer.from(a.token.split('.')[1], 'base64url').toString()).uid };
}

async function newPlayer(tag, nation, full = true) {
  const deviceId = `tmr-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const auth = await authDevice(deviceId);
  await callRpc(auth.token, 'choose_nation', { nation });
  if (full) await completeFirstPlayable(auth.token);
  return deviceId;
}

const timers = async (token) => (await callRpc(token, 'timer_breakdown', {})).timers;
const queue = (t, id) => t.queues.find((q) => q.id === id);
const expectedReduced = (base, percent) => Math.max(1, base - Math.round((base * percent) / 100));

// The saved breakdown explains the finish time exactly.
function assertConsistent(item, what) {
  assert.ok(item.snapshot, `${what}: breakdown saved at start`);
  assert.equal(item.finishAt, item.startAt + item.reducedSeconds - item.shortcutSeconds, `${what}: finish = start + reduced - shortcuts`);
  assert.equal(item.reducedSeconds, expectedReduced(item.base, item.percent), `${what}: reduced from base`);
}

// Uses one speedup on a named queue; returns the seconds it actually took off.
async function speedup(token, target) {
  const r = await callRpc(token, 'item_use', { requestId: rid(), itemId: 'item_speedup_15m', target });
  return r;
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone B package 19 (Timer breakdown) ===');
  const [fresh, p0, q0] = await Promise.all([newPlayer('new', 'malaysia', false), newPlayer('a', 'indonesia'), newPlayer('b', 'malaysia')]);
  const N = await signIn(fresh);
  const P = await signIn(p0);
  const Q = await signIn(q0);

  // --- Queues appear as they become available.
  const t0 = await timers(N.token);
  assert.equal(queue(t0, 'construction').status, 'locked');
  assert.match(queue(t0, 'construction').lockedReason, /guided Castle rebuild/);
  assert.equal(queue(t0, 'training').status, 'locked');
  assert.equal(queue(t0, 'research').status, 'locked');
  const t1 = await timers(P.token);
  for (const id of ['construction', 'training', 'research', 'recovery']) assert.equal(queue(t1, id).status, 'idle', `${id} open after the first playable`);
  const k1 = (await callRpc(P.token, 'timer_breakdown', {})).kingdom;
  const cPrev = queue(t1, 'construction').preview;
  assert.equal(cPrev.base, 10 * k1.buildings.castle.level);
  assert.equal(cPrev.reductions.length, 0);
  assert.equal(queue(t1, 'training').preview.base, 300, '100 troops: 300 s base');
  assert.equal(queue(t1, 'research').preview.base, 5);
  pass('[19]', 'new kingdom: construction, training, research locked; after the first playable all four queues open with base times');

  // --- A reduction shows in the preview: Construction talent 5 levels = 15%.
  for (let i = 0; i < 5; i++) await callRpc(P.token, 'upgrade_talent', { talent: 'econ_construction' });
  const t2 = await timers(P.token);
  const c2 = queue(t2, 'construction').preview;
  assert.equal(c2.percent, 15);
  assert.equal(c2.reductions[0].label, 'Construction talent Lv.5');
  assert.equal(c2.reducedSeconds, expectedReduced(c2.base, 15));
  pass('[19]', `construction preview: base ${c2.base}s, talent -15%, reduced ${c2.reducedSeconds}s`);

  // --- Construction: the breakdown is saved; Guild Help and a speedup are recorded as shortcuts.
  await callRpc(P.token, 'dev_grant', { food: 50000, timber: 50000, gold: 5000, items: { item_speedup_15m: 6 } });
  const castleLevel = k1.buildings.castle.level;
  const up = await callRpc(P.token, 'upgrade_building', { building: 'castle' });
  let t3 = await timers(P.token);
  let castle = queue(t3, 'construction').running.find((r) => r.key === 'construction:castle');
  assertConsistent(castle, 'castle upgrade');
  assert.equal(castle.finishAt, up.finishAt);
  assert.equal(castle.percent, 15);
  const tg = (await callRpc(P.token, 'guild_create', { name: `Timers ${Date.now()}`, tag: randTag(), joinPolicy: 'open' })).created;
  await callRpc(Q.token, 'guild_join', { guildId: tg.id });
  await callRpc(Q.token, 'guild_help', { targetUserId: P.userId, building: 'castle' });
  t3 = await timers(P.token);
  castle = queue(t3, 'construction').running.find((r) => r.key === 'construction:castle');
  assert.equal(castle.shortcuts[0].source, 'guild_help');
  assert.ok(castle.shortcuts[0].seconds > 0 && castle.shortcuts[0].seconds <= 5);
  assert.equal(castle.guildHelps, 1);
  assertConsistent(castle, 'castle after Guild Help');
  const sp = await speedup(P.token, 'construction:castle');
  assert.match(sp.used.effect, /Castle construction sped up/);
  t3 = await timers(P.token);
  castle = queue(t3, 'construction').running.find((r) => r.key === 'construction:castle');
  assert.equal(castle.shortcuts.length, 2);
  assert.ok(castle.ready);
  assertConsistent(castle, 'castle after speedup');
  assert.ok(castle.shortcuts[1].seconds < 900, 'a speedup only takes what was left');
  await callRpc(P.token, 'complete_building', { building: 'castle' });
  pass('[19]', `castle: base ${castle.base}s -> ${castle.reducedSeconds}s, Guild Help -${castle.shortcuts[0].seconds}s, speedup -${castle.shortcuts[1].seconds}s`);

  // --- Research now shows the Castle reduction.
  const t4 = await timers(P.token);
  const rPrev = queue(t4, 'research').preview;
  assert.equal(rPrev.reductions[0].label, `Castle Lv.${castleLevel + 1}`);
  assert.equal(rPrev.percent, 10 * castleLevel);
  await callRpc(P.token, 'start_research', { researchId: 'res_harvest' });
  const t5 = await timers(P.token);
  const res = queue(t5, 'research').running[0];
  assertConsistent(res, 'research');
  assert.equal(res.reducedSeconds, rPrev.reducedSeconds);
  pass('[19]', `research: base ${res.base}s, Castle -${res.percent}%, ${res.reducedSeconds}s`);

  // --- Training: a running timer keeps its breakdown when the Barracks improves mid-queue.
  await callRpc(P.token, 'train_troops', { troopType: 'infantry', amount: 500 });
  let t6 = await timers(P.token);
  const train0 = queue(t6, 'training').running[0];
  assert.equal(train0.base, 1500);
  assert.equal(train0.reductions.length, 0);
  assertConsistent(train0, 'training');
  await callRpc(P.token, 'upgrade_building', { building: 'barracks' });
  await speedup(P.token, 'construction:barracks');
  await callRpc(P.token, 'complete_building', { building: 'barracks' });
  t6 = await timers(P.token);
  const train1 = queue(t6, 'training').running[0];
  assert.deepEqual({ base: train1.base, reductions: train1.reductions, reducedSeconds: train1.reducedSeconds, startAt: train1.startAt },
    { base: train0.base, reductions: train0.reductions, reducedSeconds: train0.reducedSeconds, startAt: train0.startAt }, 'running training unchanged');
  const tPrev = queue(t6, 'training').preview;
  assert.equal(tPrev.reductions[0].label, 'Barracks Lv.2');
  assert.equal(tPrev.percent, 5);
  pass('[19]', `training: running 500 troops stays at ${train1.reducedSeconds}s after Barracks Lv.2; the next order previews -5%`);

  // --- Recovery: Hospital Lv.2 halves healing; a speedup is recorded.
  await callRpc(P.token, 'upgrade_building', { building: 'hospital' });
  await speedup(P.token, 'construction:hospital');
  await callRpc(P.token, 'complete_building', { building: 'hospital' });
  const strong = (await callRpc(P.token, 'map_search', { kind: 'monster', minLevel: 3, maxLevel: 3 })).results[0];
  const hunt = (await callRpc(P.token, 'march_dispatch', { requestId: rid(), tileId: strong.id, troops: { infantry: 10, ranged: 10, cavalry: 10 } })).march;
  await callRpc(P.token, 'dev_advance_marches', { seconds: hunt.returnAt - hunt.departAt + 1 });
  const t7 = await timers(P.token);
  const hPrev = queue(t7, 'recovery').preview;
  assert.equal(hPrev.reductions[0].label, 'Hospital Lv.2');
  assert.equal(hPrev.percent, 50);
  const heal = await callRpc(P.token, 'hospital_heal', { requestId: rid() });
  assert.equal(heal.healing.finishAt - heal.healing.startAt, hPrev.reducedSeconds, 'heal uses the previewed time');
  let t8 = await timers(P.token);
  const healing = queue(t8, 'recovery').running.find((r) => r.target === 'healing');
  assertConsistent(healing, 'healing');
  assert.equal(healing.base, hPrev.base);
  await speedup(P.token, 'healing');
  t8 = await timers(P.token);
  const healed = queue(t8, 'recovery').running.find((r) => r.target === 'healing');
  if (healed) assertConsistent(healed, 'healing after speedup');
  pass('[19]', `recovery: heal ${hPrev.base}s base, Hospital Lv.2 -50% -> ${hPrev.reducedSeconds}s`);

  // --- A speedup aimed at a queue that is not running is refused and kept.
  const before = (await callRpc(P.token, 'inventory', {})).inventory.items.find((i) => i.id === 'item_speedup_15m').count;
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'item_speedup_15m', target: 'construction:wall' }, /not running|Nothing is training/);
  const after = (await callRpc(P.token, 'inventory', {})).inventory.items.find((i) => i.id === 'item_speedup_15m').count;
  assert.equal(after, before);
  pass('[19]', 'a speedup for an idle queue is refused; the item is kept');

  // --- Reconnect: the same breakdowns.
  const t9 = await timers(P.token);
  const again = await signIn(P.deviceId);
  const t10 = await timers(again.token);
  const strip = (t) => t.queues.map((q) => ({ id: q.id, status: q.status, preview: q.preview, running: q.running.map((r) => { const c = { ...r }; delete c.remaining; delete c.ready; return c; }) }));
  assert.deepEqual(strip(t10), strip(t9));
  const running = t10.queues.flatMap((q) => q.running).filter((r) => r.target);
  for (const r of running) assertConsistent(r, `${r.key} after reconnect`);
  pass('[19]', `reconnect: ${running.length} running timer(s) and 4 previews unchanged`);

  console.log(`=== ALL PACKAGE 19 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
