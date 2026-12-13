// Public v1.0 suite — package 39: Weekly Fortress War and two-Kingdom KvK.
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
// It schedules its own Fortress War and KvK; run it on its own (it resets the current events).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, randTag, assertPlusIncome } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [39] ${msg}`);
const kingdom = async (who) => (await callRpc(who.token, 'get_kingdom', {})).kingdom;
const home = async (who) => { const t = (await kingdom(who)).troops; return t.infantry + t.ranged + t.cavalry; };
const view = async (who, kind = 'fortress') => (await callRpc(who.token, 'front_view', { kind })).front;
const fort = (f, id) => f.forts.find((x) => x.id === id);
const send = (who, fortId, n, kind = 'fortress') => callRpc(who.token, 'front_send', { kind, fortId, troops: { infantry: n } });

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 39 Fortress War and KvK ===');
  const ids = await Promise.all([newPlayer('fl1', 'indonesia'), newPlayer('fm1', 'indonesia'), newPlayer('fl2', 'malaysia'), newPlayer('fgm', 'malaysia')]);
  const [L1, M1, L2, GM] = await Promise.all(ids.map(signIn));
  await callRpc(GM.token, 'dev_make_moderator', {});
  for (const p of [L1, M1, L2]) await callRpc(p.token, 'dev_grant', { troops: 20000 });

  // ============================================================ Fortress War
  const tag1 = randTag();
  const tag2 = randTag();
  const g1 = (await callRpc(L1.token, 'guild_create', { name: `Fort ${Date.now().toString(36)}`, tag: tag1, joinPolicy: 'open' })).created;
  await callRpc(M1.token, 'guild_join', { guildId: g1.id });
  await callRpc(L2.token, 'guild_create', { name: `Wall ${Date.now().toString(36)}`, tag: tag2, joinPolicy: 'open' });
  await callRpc(L1.token, 'dev_front', { schedule: true, startIn: 120, duration: 7200, travelSec: 0 });
  let f = await view(L1);
  assert.equal(f.phase, 'registration');
  assert.equal(f.forts.length, 5);
  await expectRpcError(M1.token, 'front_register', { kind: 'fortress' }, /leader or an Officer registers/);
  await callRpc(L1.token, 'front_register', { kind: 'fortress' });
  await callRpc(M1.token, 'front_register', { kind: 'fortress' });
  await callRpc(L2.token, 'front_register', { kind: 'fortress' });
  await expectRpcError(L1.token, 'front_send', { kind: 'fortress', fortId: 'fort_north', troops: { infantry: 10 } }, /while the battle is on/);
  await callRpc(L1.token, 'dev_front', { shift: 121 });
  f = await view(L1);
  assert.equal(f.phase, 'battle');
  assert.equal(f.sides.length, 2);
  pass('a member cannot register the Guild; leaders registered two Guilds; marches wait for the battle');

  const before = { L1: await home(L1), M1: await home(M1), L2: await home(L2) };
  // Neutral fort: taking it pays the capture points.
  await send(L1, 'fort_north', 3000);
  f = await view(L1);
  assert.equal(fort(f, 'fort_north').mine, true);
  const s1 = f.sides.find((s) => s.mine).score;
  assert.equal(s1, 30);
  // A crushing attack on a tiny garrison takes the fort but pays nothing (anti-point-trading).
  await send(M1, 'fort_north', 500); // reinforce
  await send(L2, 'fort_north', 15000);
  f = await view(L2);
  assert.equal(fort(f, 'fort_north').mine, true);
  assert.equal(f.sides.find((s) => s.mine).score, 0, 'a capture against a garrison under 30% of the attacker pays nothing');
  assert.match(f.log[0].text, /under 30%/);
  // A fair fight, but within 10 minutes of the side's last paid capture: no points.
  const g2Power = fort(f, 'fort_north').power;
  await callRpc(L1.token, 'dev_grant', { troops: 20000 });
  await send(L1, 'fort_north', Math.round(fort(f, 'fort_north').garrison * 1.3));
  f = await view(L1);
  assert.equal(fort(f, 'fort_north').mine, true);
  assert.match(f.log[0].text, /last 10 minutes/);
  assert.ok(g2Power > 0);
  // After the cooldown, retakes pay, but only twice against the same side.
  const paid = [];
  let attacker = L2;
  for (let i = 0; i < 6; i++) {
    await callRpc(L1.token, 'dev_front', { shift: 601 });
    const cur = await view(attacker);
    await callRpc(attacker.token, 'dev_grant', { troops: 30000 });
    await send(attacker, 'fort_north', Math.round(fort(cur, 'fort_north').garrison * 1.3));
    const after = await view(attacker);
    assert.equal(fort(after, 'fort_north').mine, true, 'the stronger march takes the fort');
    paid.push(!/no capture points/.test(after.log[0].text));
    attacker = attacker === L2 ? L1 : L2;
  }
  assert.deepEqual(paid, [true, true, true, true, false, false], 'each attacker is paid at most twice against the same side');
  pass(`anti-point-trading: tiny garrison not paid, 10-minute cooldown, and at most two paid captures per attacker against one side (${paid.join(', ')})`);

  // Auto-return, revival and rewards.
  await callRpc(L1.token, 'dev_front', { shift: 7200 });
  f = await view(L1);
  assert.equal(f.phase, 'ended');
  assert.ok(f.forts.every((x) => x.garrison === 0), 'every garrison went home');
  assert.ok(f.winner, f.reason);
  const m1now = await home(M1);
  assert.equal(m1now, before.M1 - (await view(M1)).wounded, 'M1: home troops are what was there less the wounded');
  const m1v = await view(M1);
  const m1Before = await home(M1);
  const rev = await callRpc(M1.token, 'front_revive', { kind: 'fortress' });
  assert.equal(rev.revivedTroops, Math.round(m1v.wounded * 0.85));
  assert.equal(await home(M1), m1Before + rev.revivedTroops);
  assert.equal((await callRpc(M1.token, 'front_revive', { kind: 'fortress' })).already, true);
  const gold0 = (await kingdom(L1)).resources.gold;
  const cl = await callRpc(L1.token, 'front_claim', { kind: 'fortress' });
  assert.match(cl.granted, /Gold/);
  assert.equal((await callRpc(L1.token, 'front_claim', { kind: 'fortress' })).already, true);
  const gold1 = (await kingdom(L1)).resources.gold;
  assertPlusIncome(gold1, gold0, Number(cl.granted.match(/(\d+) Gold/)[1]), 1, 'the reward is paid once, exactly as recorded');
  pass(`battle over (${f.reason}); all troops home, M1's home count = before − wounded; ${rev.revivedTroops} revived once (85%); reward "${cl.granted}" claimed once`);

  // ============================================================ KvK
  const ids2 = await Promise.all([newPlayer('k1a', 'indonesia'), newPlayer('k1b', 'indonesia'), newPlayer('k2a', 'malaysia'), newPlayer('k2b', 'malaysia')]);
  const [A1, A2, B1, B2] = await Promise.all(ids2.map(signIn));
  Object.assign(GM, await signIn(ids[3]));
  // Realm numbers persist between runs, so draw from a wide range to avoid an earlier run's realms.
  const ra = 100000 + Math.floor(Math.random() * 1e6) * 100, rb = ra + 50;
  for (const p of [A1, A2]) await callRpc(p.token, 'dev_front', { realm: ra });
  for (const p of [B1, B2]) await callRpc(p.token, 'dev_front', { realm: rb });
  await expectRpcError(A1.token, 'gm_kvk_match', { realms: [String(ra), String(rb)] }, /Only GMs/);
  const lonely = ra + 25;
  await callRpc(GM.token, 'dev_front', { realm: lonely });
  const mm = await callRpc(GM.token, 'gm_kvk_match', { realms: [String(ra), String(rb), String(lonely)], prepSec: 300, battleSec: 1800, travelSec: 0 });
  assert.deepEqual(mm.realms.sort(), [String(ra), String(rb)].sort());
  assert.ok(mm.skipped.includes(String(lonely)), 'a Kingdom with too few players is not matched');
  let k = await view(A1, 'kvk');
  assert.equal(k.phase, 'preparation');
  for (const p of [A1, A2, B1]) await callRpc(p.token, 'front_register', { kind: 'kvk' });
  await expectRpcError(GM.token, 'front_register', { kind: 'kvk' }, /not in this KvK/);
  // Preparation: real timers started count (base minutes, capped per day).
  for (const p of [A1, A2, B1]) await callRpc(p.token, 'dev_grant', { food: 500000, timber: 500000, gold: 100000, troops: 5000 });
  await callRpc(A1.token, 'train_troops', { troopType: 'infantry', amount: 500 });
  await callRpc(A2.token, 'train_troops', { troopType: 'infantry', amount: 500 });
  await callRpc(B1.token, 'train_troops', { troopType: 'infantry', amount: 200 });
  k = await view(A1, 'kvk');
  assert.ok(k.me.prep > 0, 'training scored preparation points');
  await expectRpcError(A1.token, 'front_send', { kind: 'kvk', fortId: 'fort_crown', troops: { infantry: 10 } }, /while the battle is on/);
  await callRpc(GM.token, 'dev_front', { kind: 'kvk', shift: 301 });
  k = await view(A1, 'kvk');
  assert.equal(k.phase, 'battle');
  const sideA = k.sides.find((s) => s.mine);
  const sideB = k.sides.find((s) => !s.mine);
  assert.ok(sideA.prep > sideB.prep);
  assert.equal(sideA.score, 100, 'the preparation winner starts with 100 points');
  await send(B1, 'fort_crown', 4000, 'kvk');
  await callRpc(GM.token, 'dev_front', { kind: 'kvk', shift: 120 });
  k = await view(A1, 'kvk');
  const bScore = k.sides.find((s) => !s.mine).score;
  assert.equal(bScore, 80 + 2 * 5, 'capture 80 plus 5 a minute for two minutes');
  await callRpc(GM.token, 'dev_front', { kind: 'kvk', shift: 1800 });
  k = await view(B1, 'kvk');
  assert.equal(k.phase, 'ended');
  assert.ok(k.reason);
  const kc = await callRpc(B1.token, 'front_claim', { kind: 'kvk' });
  assert.match(kc.granted, /Gold/);
  await expectRpcError(B2.token, 'front_claim', { kind: 'kvk' }, /no contribution/);
  pass(`KvK: GM matched Kingdoms ${mm.realms.join(' and ')} on Might (a 1-player Kingdom skipped); preparation from real timers (${sideA.prep} to ${sideB.prep}), prep winner +100; fort scoring; auto-return and claim once; non-participants get nothing`);

  await callRpc(GM.token, 'dev_front', { reset: true, kind: 'fortress' });
  console.log(`=== ALL PACKAGE 39 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
