// Public v1.0 suite — package 23 (daily quests, activity chest, achievements, Royal Treasury, events).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { authDevice, callRpc, expectRpcError, rid, sleep, completeFirstPlayable } from './e2e_lib.mjs';

const pass = (msg) => console.log(`[PASS] [23] ${msg}`);

const devices = new Map();
async function newPlayer(tag, nation) {
  const deviceId = `daily-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const auth = await authDevice(deviceId);
  await callRpc(auth.token, 'choose_nation', { nation });
  await completeFirstPlayable(auth.token);
  const fresh = (await authDevice(deviceId)).token;
  devices.set(fresh, deviceId);
  return fresh;
}
const refresh = async (t) => (await authDevice(devices.get(t))).token;

// Plays one campaign stage as the client reports it.
async function playStage(token, stageId, report) {
  const start = await callRpc(token, 'campaign_start', { stageId });
  await sleep(start.config.minDurationSec * 1000 + 1200);
  return callRpc(token, 'campaign_finish', {
    requestId: rid(), sessionId: start.session.sessionId, wavesCleared: start.config.waves.length, ...report,
  });
}

const view = async (t) => (await callRpc(t, 'daily_view', {})).daily;

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 23 (Campaign and daily play) ===');
  const [A, B] = await Promise.all([newPlayer('a', 'indonesia'), newPlayer('b', 'malaysia')]);

  // --- Today's list: check-in plus four quests; the check-in completes on the first visit.
  const d0 = await view(A);
  assert.equal(d0.quests.length, 5);
  assert.equal(d0.quests[0].id, 'checkin');
  assert.equal(d0.quests[0].done, true);
  assert.ok(!d0.quests.some((q) => q.id === 'help' || q.id === 'donate'), 'no Guild quests without a Guild');
  // Guild Unity Day boosts a Guild quest, which a player without a Guild is not offered.
  if (d0.calendar[0].id !== 'unity') assert.ok(d0.quests.some((q) => q.boosted), "today's event quest is on the list");
  else assert.ok(!d0.quests.some((q) => q.boosted), 'Guild Unity Day: no boosted quest without a Guild');
  assert.equal(d0.calendar.length, 7);
  assert.equal(new Set(d0.calendar.map((e) => e.id)).size, 7, 'seven different events in the week');
  assert.ok(d0.resetAt > Date.now() / 1000);
  pass('daily list: check-in done on first visit, four quests, no Guild quests outside a Guild, event quest included, 7-day calendar');

  // The same day gives the same list; another player may get another list.
  const d0b = await view(A);
  assert.deepEqual(d0b.quests.map((q) => q.id), d0.quests.map((q) => q.id));
  pass('the list is stable for the day');

  // --- Claims: only finished quests, only once; rewards land; points fill the chest.
  const c1 = await callRpc(A, 'daily_claim', { questId: 'checkin' });
  assert.equal(c1.granted.food, 1000);
  assert.equal(c1.daily.points, 20);
  await expectRpcError(A, 'daily_claim', { questId: 'checkin' }, /already claimed/);
  const unfinished = c1.daily.quests.find((q) => !q.done);
  if (unfinished) await expectRpcError(A, 'daily_claim', { questId: unfinished.id }, /not finished/);
  await expectRpcError(A, 'daily_claim', { questId: 'not_a_quest' }, /not on today/);
  pass('claim once, only when finished, unknown quests refused');

  // Do the work (dev counter) for every quest, claim them all, then open all three chests.
  const track = {};
  for (const q of c1.daily.quests) track[q.id === 'checkin' ? 'checkin' : q.id] = q.target;
  await callRpc(A, 'dev_daily', { track });
  let d = await view(A);
  for (const q of d.quests) if (!q.claimed) {
    const r = await callRpc(A, 'daily_claim', { questId: q.id });
    if (q.boosted) assert.deepEqual(r.granted, q.reward, 'event quest pays double');
    d = r.daily;
  }
  assert.equal(d.points, 100);
  for (let i = 0; i < 3; i++) {
    const r = await callRpc(A, 'daily_chest', { tier: i });
    assert.ok(r.granted.items.item_speedup_15m >= 1);
    assert.equal(r.granted.gems || 0, [0, 10, 20][i], 'approved free Gems');
    d = r.daily;
  }
  await expectRpcError(A, 'daily_chest', { tier: 0 }, /already opened/);
  assert.ok(d.chests.every((c) => c.claimed));
  pass('all five quests claimed for 100 points, the event quest pays double, three chests open once each');

  // Chest locked without points.
  await view(B);
  await expectRpcError(B, 'daily_chest', { tier: 1 }, /activity points/);
  pass('chests stay shut until the points are earned');

  // --- Real actions count: training and a building upgrade.
  const before = (await view(B)).quests;
  const k = (await callRpc(B, 'get_kingdom', {}));
  const kingdom = k.kingdom || k;
  await callRpc(B, 'dev_grant', { food: 50000, timber: 50000 });
  if (!kingdom.trainingQueue) await callRpc(B, 'train_troops', { troopType: 'infantry', amount: 60 });
  const after = await view(B);
  const statsTrain = after.achievements.find((a) => a.id === 'drill').value;
  assert.ok(statsTrain >= 60, 'training counts toward the Drillmaster achievement');
  const tq = after.quests.find((q) => q.id === 'train');
  if (tq) assert.equal(tq.progress, Math.min(tq.target, 60 + (before.find((q) => q.id === 'train')?.progress || 0)));
  pass('training troops moves the daily quest and the lifetime achievement');

  // --- Event bonus task.
  const ev = d.event;
  const key = { event_harvest: 'gather', event_drills: 'train', event_builders: 'build', event_hunters: 'hunt', event_unity: 'help', event_siege: 'battle', event_market: 'march' }[ev.bonus.id];
  await callRpc(A, 'dev_daily', { track: { [key]: ev.bonus.target } });
  const e1 = await callRpc(A, 'daily_claim', { questId: ev.bonus.id });
  assert.equal(e1.daily.event.bonus.claimed, true);
  await expectRpcError(A, 'daily_claim', { questId: ev.bonus.id }, /already claimed/);
  pass(`event "${ev.name}": bonus task claimed once`);

  // --- Achievements: tier by tier, once each.
  const a0 = (await view(A)).achievements.find((a) => a.id === 'devoted');
  assert.ok(a0.value >= 5, 'five daily quests completed');
  const ar = await callRpc(A, 'achievement_claim', { achievementId: 'devoted' });
  assert.equal(ar.granted.gems, 20);
  const a1 = ar.daily.achievements.find((a) => a.id === 'devoted');
  assert.equal(a1.tier, 1);
  assert.equal(a1.target, 30);
  await expectRpcError(A, 'achievement_claim', { achievementId: 'devoted' }, /Not reached/);
  await expectRpcError(A, 'achievement_claim', { achievementId: 'nope' }, /Unknown/);
  pass('achievements pay tier 1 once, then show the next target');

  // --- Royal Treasury: fills over time, capped at 8 hours, claim resets it.
  await expectRpcError(B, 'treasury_claim', {}, /still empty/);
  await callRpc(B, 'dev_daily', { treasuryAgoSec: 2 * 3600 });
  const t2 = (await view(B)).treasury;
  assert.ok(Math.abs(t2.pending.food - 2 * t2.perHour.food) <= t2.perHour.food * 0.01 + 1);
  await callRpc(B, 'dev_daily', { treasuryAgoSec: 30 * 3600 });
  const t30 = (await view(B)).treasury;
  assert.equal(t30.full, true);
  assert.equal(t30.pending.food, 8 * t30.perHour.food, 'capped at 8 hours');
  const tc = await callRpc(B, 'treasury_claim', {});
  assert.equal(tc.granted.food, t30.pending.food);
  assert.ok(tc.daily.treasury.elapsedSec < 5);
  await expectRpcError(B, 'treasury_claim', {}, /still empty/);
  pass('Royal Treasury: 2 h fills 2 h of income, 30 h is capped at 8 h, claiming empties it');

  // --- Campaign Chapter 2: listed after Chapter 1, unlocked in order, stars kept, replays pay a little.
  const C = await refresh(B);
  const stages = (await callRpc(C, 'campaign_list', {})).stages;
  assert.equal(stages.length, 4);
  assert.equal(stages[0].chapter, 1);
  assert.equal(stages[0].firstClear, true);
  assert.deepEqual(stages.slice(1).map((x) => x.id), ['c2_my_godowns', 'c2_my_hill', 'c2_my_fleet']);
  assert.equal(stages[1].unlocked, true);
  assert.equal(stages[2].unlocked, false);
  await expectRpcError(C, 'campaign_start', { stageId: 'c2_my_hill' }, /before this one/);
  await expectRpcError(C, 'campaign_start', { stageId: 'c2_id_landing' }, /not available/);
  pass('Chapter 2: three Malaysian stages after Chapter 1; only the next one is open; other nations\' stages refused');

  const k0 = (await callRpc(C, 'get_kingdom', {}));
  const timber0 = (k0.kingdom || k0).resources.timber;
  const lost = await playStage(C, 'c2_my_godowns', { outcome: 'defeat', gateHp: 0, bossDefeated: false });
  assert.equal(lost.victory, false);
  assert.equal(lost.stars, 0);
  const D2 = await refresh(B);
  const win = await playStage(D2, 'c2_my_godowns', { outcome: 'victory', gateHp: 500, bossDefeated: true, guardAlive: false });
  assert.equal(win.victory, true);
  assert.equal(win.stars, 2, 'gate at 50% gives 2 stars');
  assert.equal(win.rewards.timber, 1500);
  assert.equal(win.rewards.heroExp, 200);
  assert.ok(win.stages.find((x) => x.id === 'c2_my_hill').unlocked, 'next stage opens');
  const k1 = (await callRpc(await refresh(B), 'get_kingdom', {}));
  assert.ok((k1.kingdom || k1).resources.timber >= timber0 + 1500, 'Timber landed');
  const E2 = await refresh(B);
  const again = await playStage(E2, 'c2_my_godowns', { outcome: 'victory', gateHp: 900, bossDefeated: true, guardAlive: true });
  assert.equal(again.stars, 3);
  assert.equal(again.rewards.timber, 300, 'replay pays 300 Timber');
  assert.equal(again.rewards.heroExp, 0);
  assert.equal(again.stages.find((x) => x.id === 'c2_my_godowns').stars, 3, 'best stars kept');
  const daily = await view(await refresh(B));
  assert.ok(daily.achievements.find((a) => a.id === 'warlord').value >= 2, 'campaign wins count as battles');
  pass('Chapter 2 stage: defeat 0 stars, first win 2 stars with full rewards, replay 3 stars for 300 Timber, best stars kept, wins counted');

  console.log(`\nAll package 23 checks passed in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
