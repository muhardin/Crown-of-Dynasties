// Package 43: Guardian Beasts, Trial of Ages, Hall of Relics (Relic Compass ruins), Royal Decrees
// and cultural festivals. Clears the test King's decree and the dev reign at the end.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, assertPlusIncome } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [43] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const research = async (p) => (await call(p, 'timer_breakdown', {})).timers;

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 43 (PvE and collection) ===');
  const [A, K, GM] = await Promise.all([player('p43a', 'china'), player('p43k', 'germany'), player('p43gm', 'indonesia')]);
  await call(GM, 'dev_make_moderator', {});

  // --- Guardian Beasts.
  await refuse(A, 'beast', { action: 'hatch' }, /opens at Castle Lv\.15/);
  await call(A, 'dev_set_building', { building: 'castle', level: 15 });
  await call(A, 'dev_grant', { food: 200000, gold: 50000 });
  let b = (await call(A, 'beast', { action: 'hatch' })).beast;
  assert.equal(b.mine.id, 'qinglong', 'China raises the Azure Dragon');
  await refuse(A, 'beast', { action: 'hatch' }, /already raises/);
  b = (await call(A, 'beast', { action: 'feed', times: 15 })).beast;
  assert.ok(b.mine.level >= 2, JSON.stringify(b.mine));
  const t = await call(A, 'timer_breakdown', {});
  const q = t.timers.queues.find((x) => x.id === 'research');
  assert.equal(b.mine.percentPerLevel, 1, 'research beasts give +1% a level (balance pass 2026-12-14)');
  assert.ok(q.preview.reductions.some((r) => r.source === 'beast' && r.percent === b.mine.level), JSON.stringify(q.preview.reductions));
  pass(`Guardian Beast: Sanctuary at Castle 15, one beast of your Nation, fed to Lv.${b.mine.level} = +${b.mine.level}% research speed`);

  // --- Trial of Ages.
  let tr = (await call(A, 'trial_of_ages', {})).trial;
  assert.equal(tr.floors, 100);
  assert.equal(tr.next, 1);
  assert.equal(tr.enemyPower, 3000, 'floor 1');
  assert.equal(tr.nextReward.gold, 500);
  await call(A, 'dev_hero', { heroId: 'cn_li_jing', level: 1 }).catch(() => {});
  const r1 = await call(A, 'trial_of_ages', { challenge: true, requestId: rid() });
  assert.equal(r1.result.floor, 1);
  if (!r1.result.victory) throw new Error(`floor 1 lost: ${r1.result.yourPower} vs ${r1.result.enemyPower}`);
  assert.equal(r1.trial.next, 2, 'after a win the next floor is 2');
  const req = rid();
  const again = await call(A, 'trial_of_ages', { challenge: true, requestId: req });
  const same = await call(A, 'trial_of_ages', { challenge: true, requestId: req });
  assert.deepEqual(same.result, again.result, 'a retried request is not fought twice');
  await call(A, 'dev_pve', { trialBest: 9 });
  const heroes = (await call(A, 'get_kingdom', {})).kingdom.unlockedHeroes || [];
  for (const h of heroes) await call(A, 'dev_hero', { heroId: h.heroId, level: 20 });
  const f10 = await call(A, 'trial_of_ages', { challenge: true, requestId: rid() });
  assert.equal(f10.result.floor, 10);
  assert.ok(f10.result.victory, `${f10.result.yourPower} vs ${f10.result.enemyPower}`);
  assert.equal(f10.result.reward.relic, 'relic_spice_drum', 'every 10th floor brings a relic');
  await call(A, 'dev_pve', { trialAttempts: 10 });
  await refuse(A, 'trial_of_ages', { challenge: true, requestId: rid() }, /No attempts left/);
  pass('Trial of Ages: 100 floors, 10 attempts a day, retries answer once, floor 10 gives a relic');

  // --- Hall of Relics and a private Ancient Ruin.
  await refuse(A, 'relics', { action: 'explore', requestId: rid() }, /no Ancient Ruin/);
  await refuse(A, 'relics', { action: 'compass', requestId: rid() }, /no Relic Compass/);
  await call(A, 'dev_grant', { items: { item_relic_compass: 1 } });
  await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_relic_compass' }, /Hall of Relics/);
  const c = await call(A, 'relics', { action: 'compass', requestId: rid() });
  assert.ok(c.hall.ruin);
  const ex = await call(A, 'relics', { action: 'explore', requestId: rid() });
  assert.ok(ex.result.found && ex.result.found !== 'relic_spice_drum', JSON.stringify(ex.result));
  assert.equal(ex.hall.owned, 2);
  await refuse(A, 'relics', { action: 'explore', requestId: rid() }, /no Ancient Ruin/);
  await refuse(A, 'relics', { action: 'claim_set', nation: 'malaysia', requestId: rid() }, /0 of 2 relics/);
  pass(`Hall of Relics: ${ex.hall.owned} of ${ex.hall.total} relics; the Relic Compass opens one private ruin, explored once`);

  // --- Royal Decrees.
  try {
    await call(K, 'dev_pve', { clearDecree: true });
    await refuse(A, 'royal_decree', { decree: 'scholarly_era' }, /Only the King/);
    await call(K, 'dev_royal', { kingId: K.userId, reignId: 'reign_' + Date.now().toString(36) });
    const d = await call(K, 'royal_decree', { decree: 'scholarly_era' });
    assert.equal(d.decree.id, 'scholarly_era');
    await refuse(K, 'royal_decree', { decree: 'martial_law' }, /hours from now/);
    const q2 = (await call(A, 'timer_breakdown', {})).timers.queues.find((x) => x.id === 'research');
    assert.ok(q2.preview.reductions.some((r) => r.source === 'decree' && r.percent === 10), 'every lord of the Kingdom researches 10% faster');
    pass('Royal Decrees: only the King proclaims, 24 hours long, 72-hour cooldown, applied to the whole Kingdom');
  } finally {
    await call(K, 'dev_pve', { clearDecree: true });
    await call(K, 'dev_royal', { clear: true }).catch(() => {});
  }

  // --- Cultural festivals (a GM opens a window now for the test).
  const now = Math.floor(Date.now() / 1000);
  await refuse(A, 'gm_festival', { id: 'mid_autumn', start: now, end: now + 3600, reason: 'test' }, /Only GMs/);
  await call(GM, 'gm_festival', { id: 'mid_autumn', start: now - 60, end: now + 3600, reason: 'package 43 suite' });
  const fl = (await call(A, 'festival', {})).festivals;
  assert.ok(fl.find((f) => f.id === 'mid_autumn').active);
  const s0 = (await call(A, 'get_kingdom', {})).kingdom.resources.stone;
  const cl = await call(A, 'festival', { claim: 'mid_autumn' });
  assert.equal(cl.multiplier, 2, 'your own Nation\'s festival gives double');
  assertPlusIncome(cl.kingdom.resources.stone, s0, 8000, 100, 'the festival Stone is paid once');
  assert.equal((await call(A, 'festival', { claim: 'mid_autumn' })).already, true);
  const kc = await call(K, 'festival', { claim: 'mid_autumn' });
  assert.equal(kc.multiplier, 1, 'other Nations join in at the normal gift');
  await call(GM, 'gm_festival', { id: 'mid_autumn', start: now - 7200, end: now - 3600, reason: 'package 43 suite: close test window' });
  await refuse(A, 'festival', { claim: 'mid_autumn' }, /not on right now/);
  pass('festivals: five Nation festivals, one gift a day while on, double for the home Nation, windows set by GMs');

  console.log(`=== ALL PACKAGE 43 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
