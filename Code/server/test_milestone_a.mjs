// Milestone A (first playable) acceptance suite — server contracts.
// Covers §12 and §14 of the design: opening Siege, exact tutorial budget, first troop batch,
// counter practice, Campaign Chapter 1, one-time rewards, retries, simultaneous requests and reconnect.
// Run against a local Nakama: node test_milestone_a.mjs
import assert from 'node:assert/strict';
import { authDevice, autoReport, callRpc, expectRpcError, rid, sleep, winSiege } from './e2e_lib.mjs';

let passed = 0;
const pass = (who, msg) => {
  passed += 1;
  console.log(`[PASS] ${who} ${msg}`);
};

// Balance changes between two snapshots must come only from passive production (no reward/charge).
function assertOnlyProduction(before, after, label) {
  const dt = after.lastResourceSync - before.lastResourceSync;
  const expectFood = before.resources.food + dt * 5 * before.buildings.farm.level;
  const expectTimber = before.resources.timber + dt * 3 * before.buildings.lumberMill.level;
  assert.equal(after.resources.food, expectFood, `${label}: food changed by more than production`);
  assert.equal(after.resources.timber, expectTimber, `${label}: timber changed by more than production`);
}

async function runNation(nation, castleName, starterHeroId, stageId, otherStageId) {
  const who = nation === 'indonesia' ? '[ID]' : '[MY]';
  const deviceId = `ma-${nation}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  let token = (await authDevice(deviceId)).token;

  // --- Account creation -----------------------------------------------------------------------
  const blocked = await callRpc(token, 'get_kingdom', {});
  assert.equal(blocked.initialized, false);
  await expectRpcError(token, 'choose_nation', { nation: 'atlantis' }, /Invalid nation/); // package 20: all five nations are playable

  // Two simultaneous taps on the nation button create exactly one kingdom and one castle.
  const [c1, c2] = await Promise.all([
    callRpc(token, 'choose_nation', { nation, castleName }),
    callRpc(token, 'choose_nation', { nation, castleName }),
  ]);
  assert.equal([c1, c2].filter((c) => c.alreadyInitialized === false).length, 1, 'exactly one nation choice creates the kingdom');
  const map = await callRpc(token, 'get_world_map', {});
  const myCastles = map.tiles.filter((t) => t.ownerUserId === (c1.kingdom.userId || c2.kingdom.userId));
  assert.equal(myCastles.length, 1, 'one castle tile per account');

  let k = await callRpc(token, 'get_kingdom', {});
  assert.equal(k.kingdom.resources.food, 0);
  assert.equal(k.kingdom.resources.timber, 0);
  assert.deepEqual(
    [k.kingdom.troops.infantry, k.kingdom.troops.ranged, k.kingdom.troops.cavalry],
    [0, 0, 0]
  );
  assert.equal(k.kingdom.unlockedHeroes[0].heroId, starterHeroId);
  assert.equal(k.objective.id, 'siege');
  pass(who, 'new account: zero Food/Timber/troops, starter hero, objective = siege, double choose_nation safe');

  // --- Gates before the Siege ----------------------------------------------------------------
  await expectRpcError(token, 'rebuild_step', { step: 'castle_wall', requestId: rid() }, /Win the Dynasty Siege/);
  await expectRpcError(token, 'campaign_start', {}, /first Barracks training/);
  await expectRpcError(token, 'train_troops', { troopType: 'infantry', amount: 10 }, /first Barracks training order/);

  // --- Dynasty Siege: defeat, early result, retry, one-time reward -----------------------------
  const s1 = await callRpc(token, 'siege_start', {});
  assert.equal(s1.config.heroes[0].heroId, starterHeroId);
  assert.ok(s1.config.waves.length >= 3 && s1.config.waves[s1.config.waves.length - 1].spawns.some((e) => e.isBoss));
  assert.equal(s1.config.gateMaxHp, 1000);
  assert.ok(s1.config.defensePoints.length >= 2, 'selectable hero positions');
  assert.equal(s1.config.heroes.length, 2, 'the trial Legendary fights beside the starter');
  assert.equal(s1.config.heroes[1].heroId, nation === 'malaysia' ? 'my_hang_tuah' : 'id_gajah_mada');
  assert.equal(s1.config.heroes[1].trial, true);
  assert.equal(s1.config.heroes[0].trial, false);
  const early = await autoReport(token);
  assert.equal(early.outcome, 'victory', 'the test bot wins the opening siege');
  await expectRpcError(token, 'siege_finish', { ...early, requestId: rid(), sessionId: s1.session.sessionId }, /too early/);
  // A forged victory (no battle record, or a record that loses) is refused.
  await expectRpcError(token, 'siege_finish', {
    requestId: rid(), sessionId: s1.session.sessionId, outcome: 'victory', gateHp: 900, wavesCleared: 3, bossDefeated: true,
  }, /no battle record/);
  const partial = await autoReport(token, { stopAtStep: 200 }); // the first 10 seconds of the battle only
  assert.notEqual(partial.outcome, 'victory');
  await expectRpcError(token, 'siege_finish', {
    ...partial, requestId: rid(), sessionId: s1.session.sessionId, outcome: 'victory', gateHp: 900, wavesCleared: 3, bossDefeated: true,
  }, /does not match a victory/);
  const defeat = await callRpc(token, 'siege_finish', {
    requestId: rid(), sessionId: s1.session.sessionId, outcome: 'defeat', gateHp: 0, wavesCleared: 2, bossDefeated: false,
  });
  assert.equal(defeat.victory, false);
  assert.equal(defeat.reward, null);
  assert.equal(defeat.kingdom.resources.timber, 0);
  assert.equal(defeat.objective.id, 'siege', 'defeat offers retry');
  await expectRpcError(token, 'siege_finish', {
    requestId: rid(), sessionId: s1.session.sessionId, outcome: 'victory', gateHp: 500, wavesCleared: 3, bossDefeated: true,
  }, /session not found/);
  pass(who, 'siege: trial Legendary in the lineup; forged victories refused by the server replay; defeat grants nothing, early victory and reused session rejected, retry offered');

  const winReq = rid();
  const win = await winSiege(token, winReq);
  assert.equal(win.victory, true);
  assert.deepEqual(win.reward, { timber: 150, food: 100 });
  assert.equal(win.kingdom.resources.timber, 150);
  assert.equal(win.kingdom.resources.food, 100);
  assert.equal(win.objective.id, 'rebuild_castle_wall');

  // Retry of the same request (e.g. lost response) replays the result without a second reward.
  const replay = await callRpc(token, 'siege_finish', { requestId: winReq, sessionId: 'whatever', outcome: 'victory' });
  assert.equal(replay.replayed, true);
  assert.deepEqual(replay.reward, { timber: 150, food: 100 });
  assert.equal(replay.kingdom.resources.timber, 150);

  // Replaying the Siege later does not grant the reward again.
  const again = await winSiege(token);
  assert.equal(again.victory, true);
  assert.equal(again.reward, null);
  assert.equal(again.rewardAlreadyClaimed, true);
  assert.equal(again.kingdom.resources.timber, 150);
  assert.equal(again.kingdom.resources.food, 100);
  pass(who, 'siege victory: exactly +150 Timber +100 Food once (retry replays, re-win grants nothing)');

  // --- Castle rebuild with the exact tutorial budget -------------------------------------------
  await expectRpcError(token, 'rebuild_step', { step: 'barracks', requestId: rid() }, /Follow the advisor/);
  const cwReq = rid();
  const cw = await callRpc(token, 'rebuild_step', { step: 'castle_wall', requestId: cwReq });
  assert.equal(cw.kingdom.resources.timber, 100);
  const cwRetry = await callRpc(token, 'rebuild_step', { step: 'castle_wall', requestId: cwReq });
  assert.equal(cwRetry.replayed, true);
  assert.equal(cwRetry.kingdom.resources.timber, 100, 'retried repair charges once');

  // Simultaneous taps with different request ids: only one activation succeeds.
  const farmTaps = await Promise.allSettled([
    callRpc(token, 'rebuild_step', { step: 'farm', requestId: rid() }),
    callRpc(token, 'rebuild_step', { step: 'farm', requestId: rid() }),
  ]);
  assert.equal(farmTaps.filter((r) => r.status === 'fulfilled').length, 1, 'one farm activation');
  const lm = await callRpc(token, 'rebuild_step', { step: 'lumber_mill', requestId: rid() });
  assert.equal(lm.kingdom.resources.timber, 50);
  const br = await callRpc(token, 'rebuild_step', { step: 'barracks', requestId: rid() });
  assert.equal(br.kingdom.resources.timber, 0, 'rebuild costs exactly 150 Timber');
  assert.equal(br.kingdom.resources.food, 100);
  for (const b of ['castle', 'wall', 'farm', 'lumberMill', 'barracks']) {
    assert.ok(br.kingdom.buildings[b].level >= 1, `${b} open`);
  }
  assert.equal(br.objective.id, 'first_training');
  pass(who, 'rebuild: Castle+Wall 50, Farm 25, Lumber Mill 25, Barracks 50 — exactly 150 Timber, ordered, retry/simultaneous safe');

  // --- First troop batch, closing the app during training ---------------------------------------
  const trainTaps = await Promise.allSettled([
    callRpc(token, 'train_first_batch', { requestId: rid() }),
    callRpc(token, 'train_first_batch', { requestId: rid() }),
  ]);
  assert.equal(trainTaps.filter((r) => r.status === 'fulfilled').length, 1, 'one first training order');
  const order = trainTaps.find((r) => r.status === 'fulfilled').value;
  assert.equal(order.kingdom.resources.food, 0, 'first order costs exactly 100 Food');
  assert.equal(order.objective.id, 'first_training_wait');
  await expectRpcError(token, 'complete_training', {}, /not finished yet/);

  // "Close the app": drop the session, wait past the 5s timer, sign in again on the same device.
  token = null;
  await sleep(6500);
  token = (await authDevice(deviceId)).token;
  const back = await callRpc(token, 'get_kingdom', {});
  const t = back.kingdom.troops;
  assert.deepEqual([t.infantry, t.ranged, t.cavalry], [10, 10, 10]);
  assert.equal(t.infantry + t.ranged + t.cavalry, 30, 'exactly 30 troops in the garrison');
  assert.equal(back.kingdom.trainingQueue, null);
  assert.equal(back.kingdom.ftue.firstBatchDelivered, true);
  assert.equal(back.objective.id, 'practice_counters');
  const back2 = await callRpc(token, 'get_kingdom', {});
  assert.equal(back2.kingdom.troops.infantry + back2.kingdom.troops.ranged + back2.kingdom.troops.cavalry, 30, 'no duplicate delivery');
  pass(who, 'first batch: 100 Food, 10/10/10 delivered once after app close + reconnect, objective = practice');

  // --- Counter practice and Campaign Chapter 1 -----------------------------------------------
  const prac = await callRpc(token, 'practice_complete', {});
  assert.equal(prac.objective.id, 'campaign_ch1');
  assert.equal(prac.kingdom.troops.infantry, 10, 'practice leaves the garrison unchanged');
  await expectRpcError(token, 'campaign_start', { stageId: otherStageId }, /not available for your nation/);

  const garrison = { ...prac.kingdom.troops };

  // Defeat first: retry without losing city troops.
  const cDefStart = await callRpc(token, 'campaign_start', {});
  assert.equal(cDefStart.config.battleId, stageId);
  assert.ok(cDefStart.config.dialogue.length >= 3, 'opening dialogue');
  assert.ok(cDefStart.config.winText && cDefStart.config.loseText && cDefStart.config.bonusText, 'objectives shown before combat');
  const cDef = await callRpc(token, 'campaign_finish', {
    requestId: rid(), sessionId: cDefStart.session.sessionId, outcome: 'defeat', gateHp: 0, wavesCleared: 1, bossDefeated: false,
  });
  assert.equal(cDef.victory, false);
  assert.deepEqual(cDef.kingdom.troops, garrison, 'campaign defeat costs no city troops');

  // First clear without the guard: 100 EXP + 50 Timber, no dossier.
  const c1s = await callRpc(token, 'campaign_start', {});
  await sleep(c1s.config.minDurationSec * 1000 + 1200);
  const firstReq = rid();
  const gateHp = c1s.config.gateMaxHp > 0 ? Math.floor(c1s.config.gateMaxHp / 2) : 0;
  const before = (await callRpc(token, 'get_kingdom', {})).kingdom;
  const first = await callRpc(token, 'campaign_finish', {
    requestId: firstReq, sessionId: c1s.session.sessionId, outcome: 'victory', gateHp,
    wavesCleared: c1s.config.waves.length, bossDefeated: true, requiredAllyAlive: true, guardAlive: false,
  });
  assert.equal(first.victory, true);
  assert.deepEqual(first.rewards, { heroExp: 100, timber: 50, heritageDossier: false });
  assert.deepEqual(
    { level: first.heroProgress.level, exp: first.heroProgress.exp, expToNext: first.heroProgress.expToNext },
    { level: 1, exp: 100, expToNext: 150 }
  );
  const dt = first.kingdom.lastResourceSync - before.lastResourceSync;
  assert.equal(first.kingdom.resources.timber, before.resources.timber + dt * 3 * before.buildings.lumberMill.level + 50, 'exactly +50 Timber');
  assert.equal(first.objective.id, 'gathering');
  assert.equal(first.objective.optional[0].done, false);

  const firstReplay = await callRpc(token, 'campaign_finish', { requestId: firstReq });
  assert.equal(firstReplay.replayed, true);
  assertOnlyProduction(first.kingdom, firstReplay.kingdom, 'campaign finish retry');
  assert.equal(firstReplay.kingdom.unlockedHeroes[0].exp, 100, 'EXP granted once');
  pass(who, 'campaign first clear: +100 Hero EXP (100/150) and +50 Timber once; defeat keeps troops; retry replays');

  // Replay with the guard alive: one Heritage Dossier, no repeat first-clear reward.
  const r1s = await callRpc(token, 'campaign_start', {});
  await sleep(r1s.config.minDurationSec * 1000 + 1200);
  const beforeR1 = (await callRpc(token, 'get_kingdom', {})).kingdom;
  const r1 = await callRpc(token, 'campaign_finish', {
    requestId: rid(), sessionId: r1s.session.sessionId, outcome: 'victory', gateHp,
    wavesCleared: r1s.config.waves.length, bossDefeated: true, requiredAllyAlive: true, guardAlive: true,
  });
  assert.deepEqual(r1.rewards, { heroExp: 0, timber: 0, heritageDossier: true });
  assertOnlyProduction(beforeR1, r1.kingdom, 'campaign replay');
  assert.deepEqual(r1.kingdom.ftue.heritageDossiers, [stageId]);
  assert.equal(r1.objective.optional[0].done, true);

  const r2s = await callRpc(token, 'campaign_start', {});
  await sleep(r2s.config.minDurationSec * 1000 + 1200);
  const r2 = await callRpc(token, 'campaign_finish', {
    requestId: rid(), sessionId: r2s.session.sessionId, outcome: 'victory', gateHp,
    wavesCleared: r2s.config.waves.length, bossDefeated: true, requiredAllyAlive: true, guardAlive: true,
  });
  assert.equal(r2.rewards.heritageDossier, false);
  assert.deepEqual(r2.kingdom.ftue.heritageDossiers, [stageId], 'exactly one dossier');
  pass(who, 'campaign replay: one Heritage Dossier with guard alive; second bonus win grants none');

  // --- Reconnect: everything persisted ---------------------------------------------------------
  token = (await authDevice(deviceId)).token;
  const final = await callRpc(token, 'get_kingdom', {});
  const f = final.kingdom;
  assert.equal(f.ftue.siegeRewardClaimed, true);
  assert.equal(f.ftue.campaign[stageId].firstClear, true);
  assert.equal(f.ftue.campaign[stageId].dossier, true);
  assert.equal(f.unlockedHeroes[0].exp, 100);
  assert.equal(f.troops.infantry + f.troops.ranged + f.troops.cavalry, 30);
  assert.equal(f.requestLog, undefined, 'request log is not exposed to clients');
  pass(who, 'reconnect: siege, rebuild, troops, campaign clear, EXP and dossier all persisted');
}

async function main() {
  console.log('=== Crown of Dynasties — Milestone A server acceptance suite ===');
  const hc = await fetch('http://127.0.0.1:7350/healthcheck');
  assert.equal(hc.status, 200);
  const started = Date.now();

  // Simultaneous sign-ups from many players must not erase each other's castles.
  const n = 30;
  const tokens = await Promise.all([...Array(n)].map((_, i) => authDevice(`ma-race-${started}-${i}`).then((a) => a.token)));
  const created = await Promise.all(tokens.map((t, i) => callRpc(t, 'choose_nation', { nation: i % 2 ? 'malaysia' : 'indonesia' })));
  // get_world_map returns the castles around the caller, so each player checks their own.
  const maps = await Promise.all(tokens.map((t) => callRpc(t, 'get_world_map', {})));
  const placed = created.filter((r, i) => maps[i].tiles.some((t) => t.ownerUserId === r.kingdom.userId && t.x === r.kingdom.coords.x && t.y === r.kingdom.coords.y));
  assert.equal(placed.length, n, 'every simultaneous sign-up has its castle on the map');
  pass('[ALL]', `${n} simultaneous sign-ups: every castle placed at its kingdom coordinates`);

  await Promise.all([
    runNation('indonesia', 'Majapahit MA', 'id_pattimura', 'c1_id_palapa_oath', 'c1_my_defense_of_melaka'),
    runNation('malaysia', 'Melaka MA', 'my_parameswara', 'c1_my_defense_of_melaka', 'c1_id_palapa_oath'),
  ]);
  console.log(`=== ALL ${passed} MILESTONE A CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((err) => {
  console.error('[FAIL]', err.message);
  process.exit(1);
});
