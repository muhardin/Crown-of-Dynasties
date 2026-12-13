// Public v1.0 acceptance suite — package 21 (City progression).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, sleep } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);
const city = async (who) => (await callRpc(who.token, 'get_city', {}));
const bld = (c, key) => c.city.buildings.find((b) => b.key === key);
const setLevel = (who, building, level) => callRpc(who.token, 'dev_set_building', { building, level });
const PLANNED = ['castle', 'wall', 'watchtower', 'farm', 'lumberMill', 'barracks', 'hospital', 'embassy', 'quarry', 'vault',
  'academy', 'oreMine', 'forge', 'tavern', 'market', 'siegeWorkshop', 'warPavilion', 'monument'];

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Public v1.0 package 21 (City progression) ===');
  const ids = await Promise.all(['a', 'b', 'c', 'd', 'd2'].map((t, i) => newPlayer(`ct${t}`, i % 2 ? 'malaysia' : 'indonesia')));
  const [A, B, C, D, D2] = await Promise.all(ids.map(signIn));

  // --- Every planned building is listed with its Castle unlock level; level 25 is the cap.
  let c = await city(A);
  assert.deepEqual(c.city.buildings.map((b) => b.key).sort(), PLANNED.slice().sort());
  assert.equal(c.city.maxLevel, 25);
  assert.equal(c.city.builders.total, 2);
  assert.equal(bld(c, 'vault').unlockCastle, 4);
  assert.equal(bld(c, 'monument').unlockCastle, 15);
  assert.equal(bld(c, 'vault').level, 0);
  assert.equal(bld(c, 'vault').unlocked, false);
  assert.match(bld(c, 'vault').reason, /Unlocks at Castle Lv\.4/);
  for (const b of c.city.buildings) assert.ok(b.effectNext.length > 0, `${b.key} describes its next level`);
  pass('[21]', `${c.city.buildings.length} buildings listed, unlocks from Castle Lv.1 to Lv.15, cap Lv.25, 2 builders`);

  // --- Gates: nothing above the Castle; the Castle needs the Wall at its level.
  await callRpc(A.token, 'dev_grant', { food: 2000000, timber: 2000000, stone: 2000000, gold: 2000000 });
  await expectRpcError(A.token, 'upgrade_building', { building: 'farm' }, /Raise the Castle to Lv\.2/);
  await expectRpcError(A.token, 'upgrade_building', { building: 'vault' }, /Unlocks at Castle Lv\.4/);
  await setLevel(A, 'castle', 3);
  await setLevel(A, 'wall', 2);
  await expectRpcError(A.token, 'upgrade_building', { building: 'castle' }, /Raise the Wall to Lv\.3/);
  c = await city(A);
  assert.equal(bld(c, 'castle').requirement, 'Wall Lv.3');
  pass('[21]', 'Farm Lv.2 waits for Castle Lv.2, the Vault for Castle Lv.4, Castle Lv.4 for Wall Lv.3');

  // --- Building a new plot from level 0, with exact Food/Timber charged.
  const before = (await city(A)).city.resources;
  const quarryCost = bld(c, 'quarry').cost;
  assert.deepEqual(quarryCost, { food: 500, timber: 400, stone: 0, gold: 0 });
  const q = await callRpc(A.token, 'upgrade_building', { building: 'quarry' });
  assert.ok(q.finishAt > 0);
  c = await city(A);
  assert.ok(c.city.resources.food <= before.food - 500 + 5 * 3600 && c.city.resources.food >= before.food - 500 - 1, 'Food charged');
  assert.equal(bld(c, 'quarry').upgrading, true);
  assert.equal(c.city.builders.busy, 1);

  // --- Two builders: a second construction runs, a third waits.
  await callRpc(A.token, 'upgrade_building', { building: 'wall' });
  await expectRpcError(A.token, 'upgrade_building', { building: 'barracks' }, /Both builders are busy \(2\/2\)/);
  pass('[21]', 'Quarry built from level 0 for 500 Food + 400 Timber; Wall upgrades alongside; a third order waits for a builder');

  // --- Durable completion: the server completes finished work when the city loads; complete_building stays safe.
  await sleep(21000);
  c = await city(A);
  assert.ok(c.completed.includes('quarry') && c.completed.includes('wall'), `completed: ${c.completed}`);
  assert.equal(bld(c, 'quarry').level, 1);
  assert.equal(bld(c, 'wall').level, 3);
  assert.match(bld(c, 'quarry').effectNow, /Stone per hour/);
  assert.equal(c.city.builders.busy, 0);
  const again = await callRpc(A.token, 'complete_building', { building: 'wall' });
  assert.equal(again.newLevel, 3);
  await expectRpcError(A.token, 'complete_building', { building: 'wall' }, /not upgrading/);
  pass('[21]', 'finished constructions complete on load (Quarry Lv.1, Wall Lv.3); a late complete_building is answered once, then refused');

  // --- Costs grow: Stone from level 5, Gold from level 10; reconnecting keeps a running queue.
  await setLevel(A, 'castle', 12);
  await setLevel(A, 'farm', 4);
  await setLevel(A, 'barracks', 10);
  c = await city(A);
  assert.equal(bld(c, 'farm').cost.stone, 0);
  assert.equal(bld(c, 'farm').cost.gold, 0);
  await setLevel(A, 'farm', 5);
  c = await city(A);
  assert.ok(bld(c, 'farm').cost.stone > 0 && bld(c, 'farm').cost.gold === 0, 'Stone from Lv.5');
  assert.ok(bld(c, 'barracks').cost.gold > 0 && bld(c, 'barracks').cost.food > bld(c, 'farm').cost.food, 'Gold from Lv.10, rising costs');
  // The approved curve (balance_proposal.md): costs grow 25% a level from 5; times a third a level from 5 minutes.
  assert.equal(bld(c, 'barracks').cost.food, Math.round(500 * 10 * 1.25 ** 6));
  const r0 = c.city.resources;
  const bc = bld(c, 'barracks').cost;
  const up = await callRpc(A.token, 'upgrade_building', { building: 'barracks' });
  const running = (await callRpc(A.token, 'timer_breakdown', {})).timers.queues.find((x) => x.id === 'construction').running.find((x) => x.key === 'construction:barracks');
  assert.equal(running.base, Math.round(300 * 1.333 ** 6), 'Lv.10 to 11 takes about 28 minutes');
  const A2 = await signIn(ids[0]);
  c = await city(A2);
  assert.equal(bld(c, 'barracks').upgrading, true);
  assert.equal(bld(c, 'barracks').finishAt, up.finishAt, 'same finish time after signing in again');
  assert.ok(c.city.resources.stone <= r0.stone - bc.stone + 3600 && c.city.resources.gold <= r0.gold - bc.gold + 3600, 'Stone and Gold charged');
  pass('[21]', `Farm Lv.5 costs Stone, Barracks Lv.10 costs ${bc.gold} Gold; the running order survives a fresh sign-in`);

  // --- Every building can be raised to the v1.0 cap and no further.
  await setLevel(A, 'castle', 25);
  c = await city(A);
  for (const b of c.city.buildings) assert.equal(b.unlocked, true, `${b.key} unlocked at Castle Lv.25`);
  for (const key of PLANNED) await setLevel(A, key, 25);
  c = await city(A);
  for (const b of c.city.buildings) {
    if (b.upgrading) continue;
    assert.equal(b.level, 25);
    assert.match(b.reason, /v1\.0 maximum/);
  }
  assert.match(bld(c, 'castle').effectNow, /Buildings up to Lv\.25/);
  await expectRpcError(A.token, 'upgrade_building', { building: 'castle' }, /v1\.0 maximum/);
  pass('[21]', 'Castle Lv.25 unlocks everything; all 18 buildings stop at Lv.25');

  // --- The Academy speeds research (shown in the timer breakdown).
  await setLevel(B, 'castle', 5);
  await setLevel(B, 'academy', 5);
  const t = await callRpc(B.token, 'timer_breakdown', {});
  const research = t.timers.queues.find((x) => x.id === 'research').preview;
  assert.ok(research.reductions.some((r) => r.label === 'Academy Lv.5' && r.percent === 10));
  pass('[21]', 'Academy Lv.5: research 10% faster in the timer breakdown');

  // --- The Vault keeps resources out of a raid's reach.
  await callRpc(C.token, 'dev_grant', { troops: 500, food: 5000 });
  for (const who of [D, D2]) await callRpc(who.token, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  await setLevel(D, 'castle', 4);
  await setLevel(D, 'vault', 4);
  await callRpc(D2.token, 'dev_grant', { food: 15000, timber: 15000, gold: 15000 });
  const dRes = (await city(D)).city;
  assert.equal(dRes.vaultProtected, 20000);
  assert.ok(dRes.resources.food < 20000 && dRes.resources.gold < 20000, 'D holds less than the Vault protects');
  const loot = [];
  for (const target of [D, D2]) {
    await callRpc(C.token, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: target.userId, troops: { infantry: 200, ranged: 200, cavalry: 200 }, dropProtection: true });
    await callRpc(C.token, 'dev_pvp_arrive', { targetUserId: target.userId });
    const p = (await retrying(C.token, 'pvp_status', {})).pvp;
    const m = p.marches.filter((x) => x.kind === 'attack' && x.targetId === target.userId).pop();
    assert.equal(m.outcome, 'victory', 'the raid wins');
    loot.push(m.loot);
    const back = p.marches.filter((x) => x.status === 'returning');
    if (back.length) await callRpc(C.token, 'dev_advance_marches', { seconds: Math.max(...back.map((x) => x.returnAt - p.now)) + 1 });
  }
  assert.deepEqual(loot[0], { food: 0, timber: 0, gold: 0 }, 'Vault Lv.4 protected everything');
  assert.ok(loot[1].food + loot[1].timber + loot[1].gold > 0, 'an unprotected castle loses resources');
  pass('[21]', `Vault Lv.4 protects 20,000 of each: raid on D took nothing, raid on D2 took ${JSON.stringify(loot[1])}`);

  console.log(`=== package 21 passed in ${((Date.now() - started) / 1000).toFixed(1)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
