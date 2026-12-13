// Milestone C acceptance suite — package 16 (First Throne War and Event Hub).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
// The war is one shared document: this suite resets it with dev_throne_schedule.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag, assertPlusIncome } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);
const hub = async (who) => (await retrying(who.token, 'event_hub', {})).war;
const advance = (who, seconds) => retrying(who.token, 'dev_throne_advance', { seconds });
const march = (who, troops) => retrying(who.token, 'throne_march', { requestId: rid(), troops });
const owned = async (who) => (await callRpc(who.token, 'troop_status', {})).status.totalCount;
const tag = () => randTag();

async function guildOf(leader, member, name) {
  const g = (await callRpc(leader.token, 'guild_create', { name: `${name} ${Date.now().toString(36)}`, tag: tag(), joinPolicy: 'open' })).created;
  await callRpc(member.token, 'guild_join', { guildId: g.id });
  return g;
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone C package 16 (First Throne War) ===');
  const ids = await Promise.all([newPlayer('tla', 'indonesia'), newPlayer('tma', 'indonesia'), newPlayer('tlb', 'malaysia'), newPlayer('tmb', 'malaysia'), newPlayer('tlc', 'indonesia'), newPlayer('tmc', 'malaysia')]);
  const [LA, MA, LB, MB, LC, MC] = await Promise.all(ids.map(signIn));
  await Promise.all([LA, MA, LB, MB, LC].map((p) => callRpc(p.token, 'dev_grant', { gold: 2000, troops: 300 })));
  const gA = await guildOf(LA, MA, 'Nusantara');
  const gB = await guildOf(LB, MB, 'Semenanjung');
  await guildOf(LC, MC, 'Latecomers');
  await callRpc(LA.token, 'dev_throne_schedule', { startIn: 600, duration: 600, travelSec: 10 });

  // --- Event Hub and registration.
  let w = await hub(MA);
  assert.equal(w.phase, 'registration');
  assert.equal(w.canRegister, false, 'members cannot register');
  assert.equal((await hub(LA)).canRegister, true);
  assert.ok(w.battleStartAt > w.now && w.battleEndAt - w.battleStartAt === 600, 'schedule in unix seconds for local display');
  await expectRpcError(MA.token, 'throne_register', {}, /Leader and Officers can register/);
  await retrying(LA.token, 'throne_register', { requestId: rid() });
  await retrying(LB.token, 'throne_register', { requestId: rid() });
  await expectRpcError(LC.token, 'throne_register', {}, /both places are taken/);
  await expectRpcError(LA.token, 'throne_register', {}, /already registered/);
  await expectRpcError(LA.token, 'throne_march', { troops: { infantry: 10 } }, /has not started/);
  w = await hub(MB);
  assert.deepEqual(w.guilds.map((g) => g.guildId), [gA.id, gB.id]);
  pass('[16]', 'Event Hub shows the schedule; only Leaders and Officers register; two Guilds take both places; no marching before the start');

  // --- Battle: A occupies, B takes the Wonder, scores follow the holder.
  const before = { LA: await owned(LA), LB: await owned(LB), MA: await owned(MA) };
  await advance(LA, 600);
  assert.equal((await hub(LA)).phase, 'battle');
  await expectRpcError(LC.token, 'throne_march', { troops: { infantry: 10 } }, /registered Guild/);
  await march(LA, { infantry: 50, ranged: 0, cavalry: 0 });
  await advance(LA, 10);
  w = await hub(LA);
  assert.equal(w.holder.guildId, gA.id, 'A occupied the empty Wonder');
  await advance(LA, 100);
  await march(LB, { infantry: 200, ranged: 200, cavalry: 200 });
  await advance(LB, 10);
  w = await hub(LB);
  assert.equal(w.holder.guildId, gB.id, 'B took the Wonder');
  const sA = w.guilds.find((g) => g.guildId === gA.id).score;
  assert.ok(sA >= 110 && sA <= 115, `A scored while holding (${sA})`);
  const la = (await retrying(LA.token, 'pvp_status', {})).pvp.marches.find((m) => m.kind === 'wonder');
  assert.equal(la.status, 'returning');
  assert.equal(la.outcome, 'driven out');
  assert.ok(la.wounded.infantry > 0);
  // A counter-attack with too little power is repelled.
  await march(MA, { infantry: 20, ranged: 0, cavalry: 0 });
  await advance(MA, 10);
  w = await hub(MA);
  assert.equal(w.holder.guildId, gB.id, 'B held');
  assert.equal((await retrying(MA.token, 'pvp_status', {})).pvp.marches.find((m) => m.kind === 'wonder').outcome, 'repelled');
  assert.ok(w.log.some((l) => /took the Wonder from/.test(l.text)) && w.log.some((l) => /held the Wonder against/.test(l.text)));
  pass('[16]', `control traded: A occupied and scored ${sA}, B took the Wonder (A's troops driven out, wounded), A's weak counter-attack was repelled`);

  // --- Closing arrivals: a march arriving at or after the close does not fight.
  const left = w.battleEndAt - w.now;
  await advance(MB, left - 5);
  await expectRpcError(LC.token, 'throne_claim', {}, /when the war is over/);
  await march(MA, { infantry: 100, ranged: 100, cavalry: 0 }); // arrives 5 s after the close
  await advance(MA, 30);
  w = await hub(LA);
  assert.equal(w.phase, 'ended');
  const maPvp = (await retrying(MA.token, 'pvp_status', {})).pvp;
  const late = maPvp.reports.find((r) => r.outcome === 'closed');
  assert.ok(late, 'late march turned home');
  assert.match(late.title, /after the war closed/);
  assert.ok(!maPvp.marches.some((m) => m.status === 'stationed'), 'nothing stationed after the close');
  assert.equal(w.winner.guildId, gB.id);
  assert.match(w.winner.reason, /scored/);
  assert.equal(w.garrison.length, 0, 'garrison sent home at the close');
  pass('[16]', `a march arriving after the close turned home unharmed; B won (${w.winner.reason})`);

  // --- Troops return; the Wonder takes the winner's national form.
  for (const p of [LA, LB, MA]) await callRpc(p.token, 'dev_advance_marches', { seconds: 120 });
  for (const [p, k] of [[LA, 'LA'], [LB, 'LB'], [MA, 'MA']]) {
    const st = await retrying(p.token, 'pvp_status', {});
    assert.equal(st.pvp.marches.filter((m) => m.kind === 'wonder').length, 0, `${k} has no Wonder march left`);
    const now = await owned(p);
    const lostLine = st.pvp.reports.length; // reports exist; losses only come from Hospital overflow
    assert.ok(now <= before[k] && now >= before[k] - 200, `${k} troops accounted for (${before[k]} → ${now}, ${lostLine} reports)`);
  }
  assert.equal(w.wonder.nation, 'malaysia');
  assert.match(w.wonder.label, /Istana Mahkota/);
  const mv = await callRpc(LC.token, 'map_view', {});
  assert.match(mv.map.wonder.label, /Istana Mahkota/, 'the map shows the national Wonder');
  pass('[16]', `every troop came home; the Wonder became "${w.wonder.label}" on the map for everyone`);

  // --- Rewards settle once per player.
  await expectRpcError(LC.token, 'throne_claim', {}, /Only members of the registered Guilds/);
  const goldBefore = (await callRpc(LB.token, 'troop_status', {})).kingdom.resources.gold;
  const claim = await retrying(LB.token, 'throne_claim', { requestId: rid() });
  assert.equal(claim.claimed.kind, 'victor');
  assert.equal(claim.kingdom.title, 'Throne Holder');
  assert.ok(claim.kingdom.cosmetics.includes('banner_throne_victor'));
  assertPlusIncome(claim.kingdom.resources.gold, goldBefore, 2000, 1, 'the victor Gold is paid once');
  await expectRpcError(LB.token, 'throne_claim', {}, /already claimed/);
  const claimA = await retrying(MA.token, 'throne_claim', { requestId: rid() });
  assert.equal(claimA.claimed.kind, 'contender');
  assert.equal((await hub(MA)).myReward.claimed, true);
  pass('[16]', 'B\'s Leader claimed the victor\'s title, banner and Gold once; A\'s member got the contender reward; outsiders get nothing');

  // --- Second war: a tie goes to the Guild holding the Wonder at the close.
  await callRpc(LA.token, 'dev_throne_schedule', { startIn: 60, duration: 600, travelSec: 10 });
  await retrying(LB.token, 'throne_register', { requestId: rid() });
  await retrying(LA.token, 'throne_register', { requestId: rid() });
  await advance(LA, 60);
  await march(LA, { infantry: 20, ranged: 0, cavalry: 0 });
  await advance(LA, 10);
  assert.equal((await hub(LA)).holder.guildId, gA.id);
  const scores = {};
  scores[gA.id] = 300;
  scores[gB.id] = 300;
  await callRpc(LA.token, 'dev_throne_set', { scores, endNow: true });
  w = await hub(LB);
  assert.equal(w.winner.guildId, gA.id);
  assert.match(w.winner.reason, /Tied on 300 points; \[.*\] held the Wonder at the close/);
  assert.equal(w.wonder.nation, 'indonesia');
  assert.match(w.wonder.label, /Candi Agung/);
  pass('[16]', `tie 300–300 went to the holder at the close (A); the Wonder became "${w.wonder.label}"`);

  // --- The next weekly war: opens a day after the close, keeps the Wonder's form and unclaimed rewards.
  assert.equal(w.nextRegistrationAt, w.battleEndAt + 86400);
  await advance(LA, 86400 - 60);
  assert.equal((await hub(LA)).phase, 'ended', 'the result stays on show for a day');
  await advance(LA, 120);
  w = await hub(LB);
  assert.equal(w.phase, 'registration');
  assert.equal(w.name, 'Throne War 2');
  assert.equal(w.guilds.length, 0, 'both places are free again');
  assert.equal(w.canRegister, true);
  const start = new Date(w.battleStartAt * 1000);
  assert.equal(start.getUTCMinutes() + start.getUTCSeconds(), 0, 'the battle starts on a weekly slot');
  assert.ok(w.battleStartAt - w.now >= 2 * 86400 - 5 && w.battleStartAt - w.now <= 9 * 86400, 'two to nine days to register');
  assert.equal(w.lastWar.winnerTag, gA.tag);
  assert.match(w.wonder.label, /Candi Agung/, 'the Wonder keeps the last winner\'s form');
  assert.equal(w.myReward.claimed, false, 'last war\'s reward waits');
  const lastClaim = await retrying(LB.token, 'throne_claim', { requestId: rid() });
  assert.equal(lastClaim.claimed.kind, 'contender');
  await expectRpcError(LB.token, 'throne_claim', {}, /already claimed/);
  await expectRpcError(LC.token, 'throne_claim', {}, /when the war is over/);
  await retrying(LC.token, 'throne_register', { requestId: rid() });
  assert.equal((await hub(LC)).registered, true);
  pass('[16]', `the next war opened a day later (battle ${start.toUTCString()}); the Wonder kept its form; last war's reward was claimed once; a new Guild registered`);

  console.log(`=== ALL PACKAGE 16 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
