// Milestone C acceptance suite — package 13 (Dark Citadel).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);
const sum = (t) => t.infantry + t.ranged + t.cavalry;
const cit = async (token) => (await retrying(token, 'citadel_view', {})).citadel;
const status = async (token) => (await callRpc(token, 'troop_status', {})).status;

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone C package 13 (Dark Citadel) ===');
  const ids = await Promise.all([newPlayer('cp', 'indonesia'), newPlayer('cq', 'malaysia'), newPlayer('cr', 'indonesia')]);
  let [P, Q, R] = await Promise.all(ids.map(signIn));
  await callRpc(P.token, 'dev_grant', { gold: 2000 });
  const tag = randTag();
  const g = (await callRpc(P.token, 'guild_create', { name: `Citadel ${Date.now().toString(36)}`, tag, joinPolicy: 'open' })).created;
  await callRpc(Q.token, 'guild_join', { guildId: g.id });
  await callRpc(R.token, 'guild_join', { guildId: g.id });
  for (const who of [P, Q, R]) await callRpc(who.token, 'dev_grant', { troops: 40 });

  // --- Opening a rally: Officers and the Leader only; troops reserved at once.
  const homeP = (await status(P.token)).home;
  await expectRpcError(Q.token, 'rally_start', { citadelId: 'citadel_n', waitSec: 60, troops: homeP }, /Only the Leader and Officers/);
  await expectRpcError(P.token, 'rally_start', { citadelId: 'citadel_n', waitSec: 42, troops: homeP }, /1, 5 or 15 minutes/);
  const startId = rid();
  const s1 = await callRpc(P.token, 'rally_start', { requestId: startId, citadelId: 'citadel_n', waitSec: 60, troops: homeP });
  const again = await callRpc(P.token, 'rally_start', { requestId: startId, citadelId: 'citadel_n', waitSec: 60, troops: homeP });
  assert.equal(again.replayed, true, 'a retried start opens one rally');
  const rally = s1.citadel.rally;
  assert.equal(rally.status, 'gathering');
  assert.equal(rally.citadelPower, 6000);
  const stP = await status(P.token);
  assert.equal(sum(stP.home), 0, 'reserved troops leave the castle');
  assert.equal(sum(stP.rally), sum(homeP));
  assert.equal(stP.totalCount, sum(homeP) + sum(stP.wounded), 'reserved troops still count as yours');
  const mapP = (await callRpc(P.token, 'map_view', { x: 300, y: 300, radius: 40 }));
  assert.equal(mapP.mine.rally.rallyId, rally.id, 'the rally holds a march slot');
  await expectRpcError(P.token, 'rally_start', { citadelId: 'citadel_e', waitSec: 60, troops: { infantry: 1 } }, /already has a rally/);
  pass('[13]', `rally on ${rally.label} opened by the Leader (${sum(homeP)} troops reserved, one slot held); members cannot open one`);

  // --- Joining, withdrawing, reconnecting.
  const homeQ = (await status(Q.token)).home;
  await callRpc(Q.token, 'rally_join', { requestId: rid(), rallyId: rally.id, troops: homeQ });
  const dupJoin = await callRpc(Q.token, 'rally_join', { requestId: rid(), rallyId: rally.id, troops: homeQ });
  assert.equal(dupJoin.already, true);
  const homeR = (await status(R.token)).home;
  await callRpc(R.token, 'rally_join', { requestId: rid(), rallyId: rally.id, troops: { infantry: 10 } });
  assert.equal((await status(R.token)).home.infantry, homeR.infantry - 10);
  await expectRpcError(R.token, 'guild_leave', {}, /in a Guild rally/);
  await callRpc(R.token, 'rally_leave', { requestId: rid(), rallyId: rally.id });
  assert.deepEqual((await status(R.token)).home, homeR, 'withdrawing releases the reservation');
  Q = await signIn(Q.deviceId);
  const qv = await cit(Q.token);
  assert.equal(qv.rally.joined, true);
  assert.equal(qv.rally.participants.length, 2);
  assert.equal(sum((await status(Q.token)).rally), sum(homeQ));
  pass('[13]', 'two members joined; a third joined and withdrew with every troop back; the rally is intact after reconnect');

  // --- Departure, seen first by a member who is not in the rally.
  await callRpc(P.token, 'dev_guild_advance', { seconds: 61 });
  const dep = await cit(R.token);
  assert.equal(dep.rally.status, 'marching');
  assert.equal(dep.rally.result.victory, true);
  assert.equal(dep.rally.result.power, dep.rally.participants.reduce((a, p) => a + p.power, 0));
  assert.equal(sum((await status(Q.token)).home), 0, 'troops stay out until they return');
  pass('[13]', `departed: power ${dep.rally.result.power} vs ${dep.rally.result.citadelPower}, ratio ${dep.rally.result.ratio}, ${dep.rally.result.wounded} wounded`);

  // --- Return: both participants look at once; each is settled exactly once.
  await callRpc(P.token, 'dev_guild_advance', { seconds: 61 });
  await Promise.all([retrying(P.token, 'guild_view', {}), retrying(Q.token, 'citadel_view', {})]);
  for (const [who, home] of [[P, homeP], [Q, homeQ]]) {
    const st = await status(who.token);
    const part = dep.rally.participants.find((p) => p.userId === who.userId);
    assert.equal(sum(st.rally), 0);
    assert.equal(sum(st.home), sum(home) - sum(part.wounded), 'unwounded troops home once');
    assert.ok(sum(st.wounded) + sum(st.overflow) >= sum(part.wounded), 'wounded admitted');
  }
  const after = await cit(P.token);
  assert.equal(after.rally, null);
  assert.equal(after.history[0].status, 'returned');
  const mail = (await callRpc(Q.token, 'mail_list', {})).mail.find((m) => m.title.startsWith('Victory: Dark Citadel'));
  assert.ok(mail && mail.hasRewards);
  const goldBefore = (await callRpc(Q.token, 'troop_status', {})).kingdom.resources.gold;
  const claimId = rid();
  await Promise.all([1, 2].map(() => retrying(Q.token, 'mail_claim', { requestId: claimId, mailId: mail.id })));
  await expectRpcError(Q.token, 'mail_claim', { requestId: rid(), mailId: mail.id }, /Already claimed/);
  const gained = (await callRpc(Q.token, 'troop_status', {})).kingdom.resources.gold - goldBefore;
  assert.ok(gained >= 300 && gained < 310, `claimed 300 Gold once (passive income adds a little): +${gained}`);
  assert.equal((await callRpc(P.token, 'guild_view', {})).guild.treasury.gold, 500);
  pass('[13]', 'returned: troops and wounds settled once for each member, rewards claimed once, Guild treasury +500 Gold');

  // --- Underfilled: departs with one member, so it is cancelled and released.
  const homeP2 = (await status(P.token)).home;
  await callRpc(P.token, 'rally_start', { requestId: rid(), citadelId: 'citadel_e', waitSec: 60, troops: { infantry: homeP2.infantry } });
  await callRpc(P.token, 'dev_guild_advance', { seconds: 61 });
  const under = await cit(Q.token);
  assert.equal(under.rally, null);
  assert.equal(under.history[0].status, 'cancelled');
  assert.match(under.history[0].cancelReason, /Not enough members/);
  assert.deepEqual((await status(P.token)).home, homeP2, 'reservation released');
  assert.ok((await callRpc(P.token, 'mail_list', {})).mail.some((m) => m.title.startsWith('Rally cancelled')));
  pass('[13]', 'underfilled rally cancelled at departure; reservation released with a mail');

  // --- Cancelled by an Officer before departure.
  await callRpc(P.token, 'guild_set_role', { userId: R.userId, role: 'officer' });
  const homeQ2 = (await status(Q.token)).home;
  const r3 = (await callRpc(P.token, 'rally_start', { requestId: rid(), citadelId: 'citadel_s', waitSec: 300, troops: { infantry: 5 } })).citadel.rally;
  await callRpc(Q.token, 'rally_join', { requestId: rid(), rallyId: r3.id, troops: { cavalry: homeQ2.cavalry } });
  await expectRpcError(Q.token, 'rally_cancel', { rallyId: r3.id }, /Only the Leader and Officers/);
  await callRpc(R.token, 'rally_cancel', { requestId: rid(), rallyId: r3.id });
  assert.deepEqual((await status(Q.token)).home, homeQ2);
  assert.equal((await cit(Q.token)).history[0].cancelReason, `Cancelled by ${(await callRpc(R.token, 'guild_view', {})).guild.members.find((m) => m.userId === R.userId).name}.`);
  pass('[13]', 'an Officer cancelled a gathering rally; members cannot; every reservation released');

  console.log(`=== ALL PACKAGE 13 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
