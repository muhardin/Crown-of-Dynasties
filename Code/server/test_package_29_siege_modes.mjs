// Public v1.0 suite — packages 29 + 30 (Daily Siege, Endless Siege, remote siege variants, Quick Play).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* and siege_config_* RPCs).
import assert from 'node:assert/strict';
import { authDevice, callRpc as rawRpc, expectRpcError as rawExpect, rid, sleep, winSiege, completeFirstPlayable } from './e2e_lib.mjs';

// Players are known by device; a token that has expired during the run is renewed.
const deviceOf = new Map();
const current = new Map();
async function live(token) {
  return current.get(token) || token;
}
async function renew(token) {
  const fresh = (await authDevice(deviceOf.get(token))).token;
  current.set(token, fresh);
  return fresh;
}
async function callRpc(token, id, payload) {
  try {
    return await rawRpc(await live(token), id, payload);
  } catch (e) {
    if (!/401/.test(String(e)) || !deviceOf.has(token)) throw e;
    return rawRpc(await renew(token), id, payload);
  }
}
async function expectRpcError(token, id, payload, pattern) {
  if (deviceOf.has(token)) await renew(token);
  return rawExpect(await live(token), id, payload, pattern);
}

const pass = (msg) => console.log(`[PASS] [29] ${msg}`);

async function newPlayer(tag, nation, full = true) {
  const deviceId = `siege29-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const auth = await authDevice(deviceId);
  await callRpc(auth.token, 'choose_nation', { nation });
  if (full) await completeFirstPlayable(auth.token);
  const token = (await authDevice(deviceId)).token;
  deviceOf.set(token, deviceId);
  return token;
}

const autoReport = async (t, opts = {}) => (await callRpc(t, 'dev_battle_autoplay', opts)).report;
const modes = async (t) => (await callRpc(t, 'siege_modes', {})).modes;
const quick = async (t) => (await callRpc(t, 'quick_play', {})).quick;
const res = async (t) => (await callRpc(t, 'get_kingdom', {})).kingdom.resources;

async function winDaily(token, extra = {}) {
  const start = await callRpc(token, 'daily_siege_start', {});
  const report = await autoReport(token); // a real battle record: the server replays it
  assert.equal(report.outcome, 'victory', 'the tower-building test bot wins the Daily');
  await sleep(start.config.minDurationSec * 1000 + 800);
  const requestId = rid();
  const result = await callRpc(token, 'daily_siege_finish', { ...report, requestId, sessionId: start.session.sessionId, ...extra });
  return { start, result, requestId, report };
}

function variant(id, bosses = 1) {
  return {
    id, name: 'Test ' + id.slice(-4), tagline: 'A published test variant.', terrain: 'nation', winCondition: 'boss_defeated_gate_standing',
    rules: { towers: true, startGold: 100, goldPerSec: 2, gateHp: 800, guards: 1, timeLimitSec: 60 },
    waves: [
      { at: 2, interval: 1, enemies: [{ kind: 'spear', count: 3 }] },
      { at: 10, interval: 1, enemies: [{ kind: 'raider', count: 3 }] },
      { at: 18, interval: 1, enemies: [{ kind: 'boss', count: bosses }] },
    ],
    reward: { stone: 777 },
  };
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — packages 29 + 30 (Dynasty Siege modes, Quick Play) ===');
  const anyToken = (await authDevice(`siege29-ops-${Date.now()}`)).token;
  await callRpc(anyToken, 'dev_siege_config_reset', {});

  // --- Locked until the opening siege is won; Quick Play points at the story first.
  const N = await newPlayer('new', 'indonesia', false);
  assert.equal((await modes(N)).unlocked, false);
  await expectRpcError(N, 'daily_siege_start', {}, /opening Dynasty Siege/);
  await expectRpcError(N, 'endless_siege_start', {}, /opening Dynasty Siege/);
  assert.equal((await quick(N)).action, 'objective');
  await winSiege(await live(N));
  assert.equal((await modes(N)).unlocked, true, 'a new player can play the Daily right after the opening siege');
  const qn = await quick(N);
  assert.equal(qn.action, 'objective', 'during the guided rebuild Quick Play keeps the story first');
  pass('modes unlock after the opening siege; Quick Play follows the story until the rebuild is done');

  const [A, B] = await Promise.all([newPlayer('a', 'indonesia'), newPlayer('b', 'malaysia')]);

  // --- Today's variant comes from the built-in list; the view explains the rules and reward.
  const m0 = await modes(A);
  assert.equal(m0.configVersion, 0);
  assert.equal(m0.unlocked, true);
  assert.ok(m0.daily.name && m0.daily.tagline && m0.daily.rules.includes('waves'));
  assert.ok(m0.daily.rewardText.startsWith('+'));
  assert.equal(m0.daily.cleared, false);
  assert.ok(m0.daily.tomorrow && m0.resetAt > Date.now() / 1000);
  assert.equal(m0.endless.best, 0);
  assert.equal(m0.endless.waves, 25);
  assert.equal((await modes(B)).daily.variantId, m0.daily.variantId, 'everyone plays the same Daily variant');
  pass(`today's Daily Siege is "${m0.daily.name}" for every player, with rules, reward and tomorrow's variant`);

  // --- Quick Play: today's Daily Siege first.
  const q0 = await quick(A);
  assert.equal(q0.action, 'daily_siege');
  assert.ok(q0.title.includes(m0.daily.name));
  assert.ok(q0.minutes <= 3);
  pass('Quick Play offers the Daily Siege while it is unplayed');

  // --- A round: free to start, 30-60s design, data-built config, refused if reported too early.
  const before = await res(A);
  const s1 = await callRpc(A, 'daily_siege_start', {});
  assert.equal(s1.config.mode, 'daily');
  assert.equal(s1.config.battleId, 'daily_' + m0.daily.variantId);
  assert.ok(s1.config.waves.length >= 3 && s1.config.waves.length <= 5);
  assert.ok(s1.config.waves[s1.config.waves.length - 1].startAtSec <= 45, 'the last wave arrives within 45 seconds');
  assert.ok(s1.config.timeLimitSec <= 120);
  assert.equal(s1.config.waves.flatMap((w) => w.spawns).filter((s) => s.isBoss).length, 1);
  assert.equal(s1.rewardAvailable, true);
  const after = await res(A);
  for (const k of ['food', 'timber', 'stone', 'gold']) assert.ok(after[k] >= before[k], `starting a Daily costs no ${k}`);
  const early = await autoReport(A);
  await expectRpcError(A, 'daily_siege_finish', { ...early, requestId: rid(), sessionId: s1.session.sessionId }, /too early/);
  const lost = await callRpc(A, 'daily_siege_finish', { requestId: rid(), sessionId: s1.session.sessionId, outcome: 'defeat', gateHp: 0, wavesCleared: 1 });
  assert.equal(lost.victory, false);
  assert.equal(lost.reward, null);
  pass('Daily rounds are free, built from the variant (3-5 waves, one boss, last wave by 45s); early wins refused; a loss pays nothing');

  // --- First clear pays once a day; replays are free practice.
  const res0 = await res(A);
  const w1 = await winDaily(A);
  assert.equal(w1.result.victory, true);
  assert.ok(w1.result.reward, 'first clear pays');
  assert.equal(w1.result.stars, 3);
  const res1 = await res(A);
  for (const k of ['food', 'timber', 'stone', 'gold']) assert.ok(res1[k] >= res0[k] + (w1.result.reward[k] || 0) - 5, `${k} reward landed`);
  const again = await callRpc(A, 'daily_siege_finish', { requestId: w1.requestId, sessionId: 'x', outcome: 'victory' });
  assert.equal(again.replayed, true, 'a retried finish returns the original result');
  const w2 = await winDaily(A);
  assert.equal(w2.result.reward, null);
  assert.equal(w2.result.rewardAlreadyClaimed, true);
  const m1 = await modes(A);
  assert.equal(m1.daily.cleared, true);
  assert.equal(m1.lifetimeDailyClears, 1);
  pass('the first clear pays once per day, retries replay the same result, later wins are free practice');

  // --- Quick Play moves on to something else that needs no timer.
  const q1 = await quick(A);
  assert.ok(['claim', 'build', 'endless'].includes(q1.action), 'after the Daily: claim, build or Endless');
  pass(`after the Daily, Quick Play offers "${q1.title}" (${q1.action})`);

  // --- A new day: a new chance at the reward.
  await callRpc(A, 'dev_siege_new_day', {});
  const m2 = await modes(A);
  assert.equal(m2.daily.cleared, false);
  assert.equal(m2.lifetimeDailyClears, 1);
  pass('the next day the Daily reward is open again; lifetime clears are kept');

  // --- Endless: escalating waves, score = waves cleared, checked against time, leaderboard.
  const e1 = await callRpc(A, 'endless_siege_start', {});
  assert.equal(e1.config.mode, 'endless');
  assert.equal(e1.config.waves.length, 25);
  assert.ok(e1.config.waves[24].spawns[0].hp > e1.config.waves[0].spawns[0].hp, 'waves grow stronger');
  assert.equal(e1.config.waves.filter((w) => w.spawns.some((s) => s.isBoss)).length, 5, 'a Warlord every fifth wave');
  const six = await autoReport(A, { untilWaves: 6 });
  assert.ok(six.wavesCleared >= 6, 'the test bot holds six waves');
  await expectRpcError(A, 'endless_siege_finish', { ...six, requestId: rid(), sessionId: e1.session.sessionId, outcome: 'defeat' }, /too early/);
  const one = await autoReport(A, { untilWaves: 1 });
  // Score = waves the server's replay cleared: claiming more than the record shows does not count.
  await sleep(1300);
  const er1 = await callRpc(A, 'endless_siege_finish', { ...one, requestId: rid(), sessionId: e1.session.sessionId, outcome: 'defeat', gateHp: 0, wavesCleared: 9 });
  assert.equal(er1.waves, 1, 'an endless score is the waves the server replay cleared, not the claimed 9');
  assert.equal(er1.newBest, true);
  assert.ok(er1.yourRank >= 1);

  const e2 = await callRpc(B, 'endless_siege_start', {});
  const two = await autoReport(B, { untilWaves: 2 });
  await sleep(7600);
  const er2 = await callRpc(B, 'endless_siege_finish', { ...two, requestId: rid(), sessionId: e2.session.sessionId, outcome: 'defeat', gateHp: 0, wavesCleared: 2 });
  assert.equal(er2.best, 2);
  const e3 = await callRpc(A, 'endless_siege_start', {});
  assert.equal(e3.best, 1);
  const er3 = await callRpc(A, 'endless_siege_finish', { requestId: rid(), sessionId: e3.session.sessionId, outcome: 'defeat', gateHp: 0, wavesCleared: 0 });
  assert.equal(er3.best, 1, 'a worse run keeps the personal best');
  assert.equal(er3.newBest, false);
  const mA = await modes(A);
  const mB = await modes(B);
  assert.equal(mA.endless.best, 1);
  assert.equal(mA.endless.runs, 2);
  assert.ok(mB.endless.yourRank < mA.endless.yourRank, 'more waves rank higher');
  // The board is shared with earlier test runs: the player shows in the top list only when ranked inside it.
  if (mA.endless.yourRank <= mA.endless.top.length) assert.ok(mA.endless.top.some((r) => r.you && r.waves === 1));
  else assert.ok(mA.endless.yourRank > 0, 'ranked on the shared board');
  pass('Endless: 25 growing waves, score checked against time, personal best kept, leaderboard ranks by waves');

  // --- Remote config: a bad list is refused, a good one goes live without an app update, rollback restores.
  const ops0 = await callRpc(A, 'siege_config_view', {});
  assert.equal(ops0.source, 'built-in');
  assert.equal(ops0.variants.length, 7);
  await expectRpcError(A, 'siege_config_publish', { variants: [variant('bad_two_bosses', 2)] }, /refused, nothing changed: .*exactly one boss/);
  await expectRpcError(A, 'siege_config_publish', { variants: [{ ...variant('bad_reward'), reward: { gems: 99 } }] }, /refused/);
  assert.equal((await callRpc(A, 'siege_config_view', {})).source, 'built-in', 'a refused list changes nothing');

  const newId = 'week_' + Math.random().toString(36).slice(2, 8);
  const pub = await callRpc(A, 'siege_config_publish', { variants: [variant(newId)], note: 'test week' });
  assert.equal(pub.version, 1);
  const C = await newPlayer('c', 'indonesia');
  const mC = await modes(C);
  assert.equal(mC.daily.variantId, newId, 'a published variant is live for new players without a client update');
  assert.equal(mC.configVersion, 1);
  assert.equal((await modes(A)).daily.variantId, newId, 'a variant taken off the list is withdrawn at once, even mid-day');
  const wc = await winDaily(C);
  assert.equal(wc.result.reward.stone, 777, 'the reward comes from the published variant');
  const ops1 = await callRpc(A, 'siege_config_view', {});
  assert.equal(ops1.source, 'remote');
  assert.ok(ops1.stats[newId].starts >= 1 && ops1.stats[newId].wins >= 1, 'variant-level starts and wins are tracked');
  assert.equal(ops1.canRollback, false, 'the first publish has nothing earlier to restore');

  const pub2 = await callRpc(A, 'siege_config_publish', { variants: [variant(newId), variant(newId + '_b')], note: 'second' });
  assert.equal(pub2.version, 2);
  const rb = await callRpc(A, 'siege_config_rollback', {});
  assert.equal(rb.restored, 1);
  assert.deepEqual(rb.variants, [newId]);
  await expectRpcError(A, 'siege_config_rollback', {}, /no earlier config/);
  await callRpc(A, 'dev_siege_config_reset', {});
  assert.equal((await callRpc(A, 'siege_config_view', {})).source, 'built-in');
  pass('remote config: invalid lists refused, published variants go live with their rewards, stats tracked, rollback restores the previous list');

  console.log(`All package 29 + 30 checks passed in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
}

main().catch((e) => {
  console.error('[FAIL] [29]', e);
  process.exit(1);
});
