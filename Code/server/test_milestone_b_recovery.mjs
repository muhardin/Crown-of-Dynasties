// Milestone B acceptance suite — package 15 (Recovery and reports).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { authDevice, callRpc, expectRpcError, rid, completeFirstPlayable } from './e2e_lib.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);
const sum = (t) => t.infantry + t.ranged + t.cavalry;
const troops = (n) => ({ infantry: n, ranged: n, cavalry: n });

async function newPlayer(tag, nation) {
  const deviceId = `rec-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const auth = await authDevice(deviceId);
  await callRpc(auth.token, 'choose_nation', { nation });
  await completeFirstPlayable(auth.token);
  return { ...auth, deviceId };
}

async function withRetry(fn) {
  for (let i = 0; i < 6; i++) {
    try {
      return await fn();
    } catch (e) {
      if (!/another request|retry with the same requestId/i.test(String(e))) throw e;
    }
  }
  throw new Error('still conflicting after 6 tries');
}

const status = async (token) => (await callRpc(token, 'troop_status', {})).status;

// Sends a losing hunt at each of `groups` (different monsters of `level`), then lets them all return.
async function losingHunts(token, level, groups) {
  const found = (await callRpc(token, 'map_search', { kind: 'monster', minLevel: level, maxLevel: level })).results;
  assert.ok(found.length >= groups.length, `need ${groups.length} Lv.${level} monsters, found ${found.length}`);
  const marches = [];
  for (let i = 0; i < groups.length; i++) {
    const r = await callRpc(token, 'march_dispatch', { requestId: rid(), tileId: found[i].id, troops: groups[i] });
    assert.equal(r.march.hunt ? r.march.hunt.victory : false, false, 'this hunt is meant to be lost');
    marches.push(r.march);
  }
  const longest = Math.max(...marches.map((m) => m.returnAt - m.departAt));
  await callRpc(token, 'dev_advance_marches', { seconds: longest + 1 });
  return marches;
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone B package 15 (Recovery and reports) ===');
  const [p0, q0] = await Promise.all([newPlayer('a', 'indonesia'), newPlayer('b', 'malaysia')]);
  // Sessions last 60 s locally: sign in again after the long setup.
  const signIn = async (x) => {
    const a = await authDevice(x.deviceId);
    return { ...a, deviceId: x.deviceId, userId: JSON.parse(Buffer.from(a.token.split('.')[1], 'base64url').toString()).uid };
  };
  const P = await signIn(p0);
  const Q = await signIn(q0);

  // --- Troop status: every troop is somewhere, and the total does not drift.
  const s0 = await status(P.token);
  assert.equal(s0.totalCount, 30);
  assert.equal(sum(s0.home), 30);
  assert.equal(s0.hospital.capacity, 10);
  assert.equal(s0.protection.starter, true);
  assert.equal(s0.protection.source, 'beginner');
  const left = s0.protection.until - s0.now;
  assert.ok(left > 71 * 3600 && left <= 72 * 3600, `beginner protection: 72h from the start (${left}s left)`);
  const food = (await callRpc(P.token, 'map_search', { kind: 'food', minLevel: 1 })).results[0];
  const g = (await callRpc(P.token, 'march_dispatch', { requestId: rid(), tileId: food.id, troops: troops(5) })).march;
  const s1 = await status(P.token);
  assert.equal(sum(s1.home), 15);
  assert.equal(sum(s1.marching), 15);
  assert.equal(s1.marches[0].id, g.id);
  assert.equal(s1.totalCount, 30);
  pass('[15]', 'troop status: 15 home + 15 marching = 30; beginner protection 72h');

  // --- Recall retries: the same recall sent three times at once recalls once.
  const rq = rid();
  const recalls = await Promise.all([1, 2, 3].map(() => withRetry(() => callRpc(P.token, 'march_recall', { requestId: rq, marchId: g.id }))));
  assert.equal(recalls.filter((r) => r.replayed).length, 2);
  await callRpc(P.token, 'dev_advance_marches', { seconds: 600 });
  const s2 = await status(P.token);
  assert.equal(sum(s2.home), 30);
  assert.equal(s2.totalCount, 30);
  pass('[15]', 'recall sent 3x at once: one recall, two replays; troops home');

  // --- Hospital capacity and the starter overflow queue, recovered in order.
  await callRpc(P.token, 'dev_grant', { troops: 30, food: 5000 });
  await losingHunts(P.token, 3, [troops(20), troops(10)]);
  const s3 = await status(P.token);
  assert.equal(s3.hospital.used, 10, 'Hospital full');
  assert.equal(sum(s3.wounded), 10);
  assert.equal(s3.overflowQueue.length, 2, 'two overflow entries');
  const [e1, e2] = s3.overflowQueue;
  assert.equal(e1.count, 26, '36 wounded - 10 beds');
  assert.equal(e2.count, 18, 'second hunt: no beds left');
  assert.equal(e2.readyAt, e1.readyAt + 18 * 10, 'second entry starts after the first');
  assert.equal(s3.totalCount, 120, 'no troop lost while a starter');
  await callRpc(P.token, 'dev_advance_marches', { seconds: e1.readyAt - s3.now + 1 });
  const s4 = await status(P.token);
  assert.equal(s4.overflowQueue.length, 1);
  assert.equal(s4.overflowQueue[0].id, e2.id, 'first entry home first');
  assert.equal(sum(s4.home), sum(s3.home) + 26);
  await callRpc(P.token, 'dev_advance_marches', { seconds: 18 * 10 + 1 });
  const s5 = await status(P.token);
  assert.equal(s5.overflowQueue.length, 0);
  assert.equal(s5.totalCount, 120);
  pass('[15]', `Hospital holds 10; 26 then 18 overflow troops came home in order; total stays 120`);

  // --- Heal retries: one heal sent twice at once charges Food once.
  const foodBefore = (await callRpc(P.token, 'troop_status', {})).kingdom.resources.food;
  const hq = rid();
  const heals = await Promise.all([1, 2].map(() => withRetry(() => callRpc(P.token, 'hospital_heal', { requestId: hq }))));
  assert.equal(heals.filter((h) => h.replayed).length, 1);
  const k1 = (await callRpc(P.token, 'troop_status', {})).kingdom;
  assert.ok(k1.resources.food <= foodBefore - 40 + 50 && k1.resources.food >= foodBefore - 80, `heal charged once (${foodBefore} -> ${k1.resources.food})`);
  await callRpc(P.token, 'dev_advance_marches', { seconds: 60 });
  const s6 = await status(P.token);
  assert.equal(sum(s6.wounded) + (s6.healing ? 1 : 0), 0);
  assert.equal(sum(s6.home), 120);
  pass('[15]', 'heal sent 2x at once: one charge; all 120 troops home');

  // --- Combat reports: full detail for the owner, viewer-safe for others, private until shared.
  const reports = (await callRpc(P.token, 'report_list', {})).reports;
  const combat = reports.find((r) => r.type === 'combat');
  assert.ok(combat && combat.victory === false);
  assert.ok(combat.troops && sum(combat.troops) > 0 && combat.toOverflow > 0 && combat.monsterPower > 0);
  await expectRpcError(Q.token, 'report_view', { ownerId: P.userId, reportId: combat.id }, /not available/);
  await expectRpcError(Q.token, 'report_view', { ownerId: P.userId, reportId: 'made-up' }, /not available/);
  await callRpc(P.token, 'report_share', { reportId: combat.id });
  const guest = (await callRpc(Q.token, 'report_view', { ownerId: P.userId, reportId: combat.id })).report;
  assert.equal(guest.redacted, true);
  assert.equal(guest.victory, false);
  for (const hidden of ['troops', 'woundedTroops', 'toOverflow', 'lost', 'loot', 'power', 'heroId', 'tileId']) assert.equal(guest[hidden], undefined, `guest cannot see ${hidden}`);
  const own = (await callRpc(P.token, 'report_view', { reportId: combat.id })).report;
  assert.equal(own.redacted, false);
  assert.deepEqual(own.troops, combat.troops);
  pass('[15]', 'combat report: owner sees troops/wounds/overflow; guest sees outcome only, and only once shared');

  // --- Scout report, charged once on retry.
  const lair = (await callRpc(P.token, 'map_search', { kind: 'monster', minLevel: 1, maxLevel: 1 })).results[0];
  const sq = rid();
  const k2 = (await callRpc(P.token, 'troop_status', {})).kingdom;
  const sc = await callRpc(P.token, 'scout_tile', { requestId: sq, tileId: lair.id });
  const sc2 = await callRpc(P.token, 'scout_tile', { requestId: sq, tileId: lair.id });
  assert.ok(sc2.replayed);
  assert.equal(sc.report.type, 'scout');
  assert.match(sc.report.verdict, /would win/);
  assert.ok(sc2.kingdom.resources.food <= k2.resources.food - 50 + 20 && sc2.kingdom.resources.food > k2.resources.food - 100, 'scout charged once');
  await expectRpcError(P.token, 'scout_tile', { requestId: rid(), tileId: 'x_1_2' }, /Choose a monster or resource tile/);
  pass('[15]', `scout report: ${sc.report.verdict}`);

  // --- Mail: welcome letter once, claim once, safe retries.
  const opens = await Promise.all([1, 2, 3].map(() => withRetry(() => callRpc(Q.token, 'mail_list', {}))));
  const box = await callRpc(Q.token, 'mail_list', {});
  const welcome = box.mail.filter((m) => m.title === 'Welcome to the Kingdom');
  assert.equal(welcome.length, 1, 'welcome letter sent once across 3 simultaneous opens');
  assert.ok(opens.every((o) => o.mail.length >= 1));
  assert.equal(welcome[0].hasRewards, true);
  assert.match(welcome[0].rewardsText, /500 Food/);
  await expectRpcError(Q.token, 'mail_delete', { mailId: welcome[0].id }, /Claim the rewards/);
  const qFood = box.kingdom.resources.food;
  const cq = rid();
  const claims = await Promise.all([1, 2, 3].map(() => withRetry(() => callRpc(Q.token, 'mail_claim', { requestId: cq, mailId: welcome[0].id }))));
  assert.equal(claims.filter((c) => c.replayed).length, 2);
  const after = await callRpc(Q.token, 'mail_list', {});
  assert.ok(after.kingdom.resources.food >= qFood + 500 && after.kingdom.resources.food < qFood + 1000, 'Food added once');
  assert.equal(after.kingdom.inventory.item_speedup_15m, 3, 'starter shield kit 2 + 1 from mail');
  await expectRpcError(Q.token, 'mail_claim', { requestId: rid(), mailId: welcome[0].id }, /Already claimed/);
  await expectRpcError(Q.token, 'mail_claim', { requestId: rid(), all: true }, /nothing to claim/);
  await expectRpcError(Q.token, 'guild_mail_send', { body: 'hi' }, /Join a Guild/);
  await callRpc(Q.token, 'mail_read', { all: true });
  await callRpc(Q.token, 'mail_delete', { mailId: welcome[0].id });
  pass('[15]', 'welcome mail once; claim sent 3x at once pays once; re-claim refused; Guild mail waits for Guilds');

  // --- Combat reports reach the mailbox.
  const pBox = await callRpc(P.token, 'mail_list', {});
  assert.ok(pBox.mail.some((m) => m.category === 'report' && /^Defeat:/.test(m.title) && /starter recovery queue/.test(m.body)));
  assert.ok(pBox.mail.some((m) => m.category === 'report' && /^Scout report/.test(m.title)));
  pass('[15]', `report mail: ${pBox.mail.filter((m) => m.category === 'report').length} reports in the mailbox`);

  // --- After beginner protection: overflow is lost, post-defeat protection applies.
  const defeatWhileBeginner = await callRpc(Q.token, 'dev_castle_defeat', {});
  assert.equal(defeatWhileBeginner.protection.source, 'beginner', 'beginner protection is longer, kept');
  const ended = await callRpc(Q.token, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  assert.equal(ended.protection.protected, false);
  await losingHunts(Q.token, 3, [troops(10)]);
  const q1 = await status(Q.token);
  assert.equal(sum(q1.wounded), 10);
  assert.equal(q1.overflowQueue.length, 0);
  assert.equal(q1.totalCount, 22, '8 troops lost without beginner protection');
  const lostReport = (await callRpc(Q.token, 'report_list', {})).reports.find((r) => r.type === 'combat');
  assert.equal(lostReport.lost, 8);
  const defeated = await callRpc(Q.token, 'dev_castle_defeat', { attacker: 'Sir Test' });
  assert.equal(defeated.protection.source, 'post_defeat');
  assert.ok(Math.abs(defeated.protection.until - (Math.floor(Date.now() / 1000) + 7200)) < 10);
  const qBox = await callRpc(Q.token, 'mail_list', {});
  assert.ok(qBox.mail.some((m) => m.title === 'Your castle was defeated' && /2 hours/.test(m.body)));
  pass('[15]', 'after beginner protection: 8 troops over capacity lost; a defeat grants 2h post-defeat protection + mail');

  // --- Reconnect: a new session sees the same troops, mail and reports.
  const again = await authDevice(P.deviceId);
  const s7 = await status(again.token);
  assert.equal(s7.totalCount, 120);
  const box2 = await callRpc(again.token, 'mail_list', {});
  assert.equal(box2.mail.length, pBox.mail.length);
  assert.ok((await callRpc(again.token, 'report_view', { reportId: combat.id })).report.shared);
  pass('[15]', 'reconnect: troop status, mail and shared report unchanged');

  console.log(`=== ALL PACKAGE 15 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
