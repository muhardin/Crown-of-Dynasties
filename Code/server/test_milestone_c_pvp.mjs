// Milestone C acceptance suite — package 14 (PvP scouting and defense).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);
const sum = (t) => t.infantry + t.ranged + t.cavalry;
const pvp = async (who) => (await retrying(who.token, 'pvp_status', {})).pvp;
const status = async (who) => (await callRpc(who.token, 'troop_status', {})).status;
const owned = (st) => st.totalCount; // home + away + wounded + healing + overflow + rally
const send = (who, kind, target, troops) => callRpc(who.token, 'pvp_dispatch', { requestId: rid(), kind, targetUserId: target.userId, troops, dropProtection: true });
const arrive = (who, target) => callRpc(who.token, 'dev_pvp_arrive', { targetUserId: target.userId });
async function comeHome(who) {
  const p = await pvp(who);
  const back = p.marches.filter((m) => m.status === 'returning');
  if (back.length) await callRpc(who.token, 'dev_advance_marches', { seconds: Math.max(...back.map((m) => m.returnAt - p.now)) + 1 });
  return pvp(who);
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone C package 14 (PvP scouting and defense) ===');
  const tags = ['a', 'b', 'd', 'e', 'f', 'd2', 'd3', 'd4'];
  const ids = await Promise.all(tags.map((t, i) => newPlayer(`pv${t}`, i % 2 ? 'malaysia' : 'indonesia')));
  const [A, B, D, E, F, D2, D3, D4] = await Promise.all(ids.map(signIn));
  await Promise.all([callRpc(A.token, 'dev_grant', { troops: 200, food: 5000 }), callRpc(B.token, 'dev_grant', { troops: 200, food: 5000 }), callRpc(D4.token, 'dev_grant', { troops: 500 })]);

  // --- Beginner protection closes castles; attacking ends your own.
  await expectRpcError(A.token, 'pvp_dispatch', { kind: 'attack', targetUserId: D.userId, troops: { infantry: 10 } }, /beginner protection/);
  for (const who of [D, D2, D3, D4]) await callRpc(who.token, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  await expectRpcError(A.token, 'pvp_dispatch', { kind: 'attack', targetUserId: D.userId, troops: { infantry: 10 } }, /Send again with dropProtection/);
  pass('[14]', 'protected castles refuse attacks; attacking ends your own beginner protection only when confirmed');

  // --- Guild and Embassy: reinforcements stay their owner's; a full Embassy refuses more.
  await callRpc(D.token, 'dev_grant', { gold: 2000, items: { item_anti_scout_8h: 1 } });
  const g = (await callRpc(D.token, 'guild_create', { name: `Bastion ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
  await callRpc(E.token, 'guild_join', { guildId: g.id });
  await callRpc(F.token, 'guild_join', { guildId: g.id });
  await expectRpcError(A.token, 'pvp_dispatch', { kind: 'reinforce', targetUserId: D.userId, troops: { infantry: 5 } }, /members of your Guild/);
  await expectRpcError(E.token, 'pvp_dispatch', { kind: 'attack', targetUserId: D.userId, troops: { infantry: 5 } }, /member of your Guild/);
  await callRpc(E.token, 'dev_grant', { troops: 60 });
  await callRpc(F.token, 'dev_grant', { troops: 60 });
  const eOwned = owned(await status(E));
  await send(E, 'reinforce', D, { infantry: 60, ranged: 0, cavalry: 0 });
  await expectRpcError(F.token, 'pvp_dispatch', { kind: 'reinforce', targetUserId: D.userId, troops: { infantry: 50 } }, /Embassy is full: 60\/100/);
  await arrive(D, D);
  const dp = await pvp(D);
  assert.equal(dp.embassy.length, 1);
  assert.equal(dp.embassyUsed, 60);
  assert.equal((await pvp(E)).marches[0].status, 'stationed');
  assert.equal(owned(await status(E)), eOwned, 'stationed troops still count as E\'s');
  await expectRpcError(D.token, 'pvp_recall', { marchId: (await pvp(E)).marches[0].id }, /already on its way home/);
  pass('[14]', 'Embassy: 60/100 stationed, a second 50 refused while full, troops stay their owner\'s and only the owner can recall them');

  // --- Scouting: Watchtower levels set what each side learns; Anti-Scout hides the castle.
  await send(A, 'scout', D);
  assert.equal((await pvp(D)).incoming.find((i) => i.kind === 'scout').fromName, 'Unknown', 'Watchtower Lv.1 does not name the scout');
  const aMap = await callRpc(A.token, 'map_view', { radius: 60 });
  const aLine = aMap.marches.find((m) => m.kind === 'scout' && m.userId === A.userId);
  assert.ok(aLine && aLine.phase === 'outbound' && aLine.path.length === 2, 'the scout is drawn on the sender\'s map');
  const dLine = (await callRpc(D.token, 'map_view', { radius: 60 })).marches.find((m) => m.kind === 'scout' && m.userId === A.userId);
  assert.ok(dLine, 'the incoming scout is drawn on the defender\'s map');
  assert.equal(dLine.ownerName, 'Unknown');
  assert.equal(dLine.troopCount, 0);
  assert.ok(Array.isArray(aMap.overlays.citadels) && aMap.overlays.citadels.length === 6, 'Citadels on the map (levels 1–5; package 24 added the Shattered Bastion and the Obsidian Throne Fort)');
  assert.ok(Array.isArray((await callRpc(D.token, 'map_view', {})).overlays.pins), 'Guild pins on the map');
  await arrive(A, D);
  let rep = (await pvp(A)).reports[0];
  assert.equal(rep.intel.approximate, true);
  assert.equal(rep.intel.troops, undefined, 'Lv.1 intel has no troops by type');
  await comeHome(A);
  await callRpc(D.token, 'dev_set_building', { building: 'watchtower', level: 2 });
  await callRpc(A.token, 'dev_set_building', { building: 'watchtower', level: 3 });
  await send(A, 'scout', D);
  assert.notEqual((await pvp(D)).incoming.find((i) => i.kind === 'scout').fromName, 'Unknown', 'Watchtower Lv.2 names the scout');
  await arrive(A, D);
  rep = (await pvp(A)).reports[0];
  assert.equal(rep.intel.reinforcements, 60);
  assert.ok(rep.intel.troops.infantry >= 0);
  await comeHome(A);
  await callRpc(D.token, 'item_use', { requestId: rid(), itemId: 'item_anti_scout_8h' });
  await send(A, 'scout', D);
  await arrive(A, D);
  rep = (await pvp(A)).reports[0];
  assert.equal(rep.intel.hidden, true);
  assert.match(rep.lines[0], /Anti-Scout/);
  assert.equal((await pvp(D)).reports[0].kind, 'scouted');
  await comeHome(A);
  pass('[14]', 'scout intel by Watchtower (Lv.1 rounded, Lv.3 reinforcements), incoming scouts named from Lv.2, Anti-Scout hides everything');

  // --- Castle battle with reinforcements: wounds go to each owner.
  const dBefore = await status(D);
  const eBefore = await status(E);
  const aBefore = await status(A);
  const army = { infantry: 200, ranged: 200, cavalry: 200 };
  await send(A, 'attack', D, army);
  await arrive(A, D);
  const atk = (await pvp(A)).marches.find((m) => m.kind === 'attack');
  assert.equal(atk.outcome, 'victory');
  const dAfter = await status(D);
  assert.ok(sum(dAfter.home) < sum(dBefore.home), 'garrison took wounds');
  const defRep = (await pvp(D)).reports.find((r) => r.kind === 'defense');
  const lostN = Number((defRep.lines.join(' ').match(/(\d+) lost/) || [0, 0])[1]);
  assert.equal(owned(dAfter), owned(dBefore) - lostN, 'defender wounds go to the Hospital; only those beyond its space are lost, and the report says so');
  const eAfter = await status(E);
  assert.ok(sum(eAfter.wounded) + sum(eAfter.overflow) > sum(eBefore.wounded) + sum(eBefore.overflow), 'reinforcement wounds went to E');
  assert.equal(owned(eAfter), owned(eBefore), 'E still owns every troop');
  assert.ok((await pvp(D)).embassyUsed < 60);
  assert.equal(dAfter.protection.source, 'post_defeat');
  assert.ok((await pvp(D)).reports.some((r) => r.kind === 'defense' && r.outcome === 'defeat'));
  assert.ok((await pvp(E)).reports.some((r) => /Your reinforcement fought/.test(r.title)));
  await comeHome(A);
  const aAfter = await status(A);
  // Terrain at D's castle (package 49) changes how many are wounded; any beyond the free beds are lost.
  const aFree = Math.max(0, aBefore.hospital.capacity - aBefore.hospital.used);
  const aLost = Math.max(0, sum(atk.wounded) - aFree); // a starter castle queues them instead (still owned)
  assert.ok([owned(aBefore), owned(aBefore) - aLost].includes(owned(aAfter)), 'attacker wounded come home to the Hospital (only those beyond its free beds are lost)');
  assert.ok((await callRpc(A.token, 'troop_status', {})).kingdom.resources.food > 0);
  pass('[14]', `castle battle won by A: D's garrison and E's reinforcements wounded to their own Hospitals; D under post-defeat protection; loot ${JSON.stringify(atk.loot)}`);

  // --- Simultaneous attacks: same second, dispatch order; the second hits post-defeat protection.
  await send(A, 'attack', D2, { infantry: 100, ranged: 0, cavalry: 0 });
  await send(B, 'attack', D2, { infantry: 100, ranged: 0, cavalry: 0 });
  await arrive(B, D2);
  const [pa, pb] = await Promise.all([pvp(A), pvp(B)]);
  const ma = pa.marches.find((m) => m.targetId === D2.userId);
  const mb = pb.marches.find((m) => m.targetId === D2.userId);
  assert.equal(ma.arriveAt, mb.arriveAt, 'both arrived in the same second');
  assert.equal(ma.outcome, 'victory');
  assert.equal(mb.outcome, 'shielded', 'the second attack bounced off post-defeat protection');
  assert.equal(sum(mb.wounded), 0);
  await comeHome(A);
  await comeHome(B);
  pass('[14]', 'two attacks in one second resolved in dispatch order: the first won, the second bounced with no losses');

  // --- Shield raised mid-march.
  await callRpc(D3.token, 'dev_grant', { items: { item_peace_shield_4h: 1 } });
  const bHome = sum((await status(B)).home);
  await send(B, 'attack', D3, { infantry: 50, ranged: 0, cavalry: 0 });
  await callRpc(D3.token, 'item_use', { requestId: rid(), itemId: 'item_peace_shield_4h' });
  await arrive(D3, D3);
  assert.equal((await pvp(B)).marches.find((m) => m.targetId === D3.userId).outcome, 'shielded');
  await comeHome(B);
  assert.equal(sum((await status(B)).home), bHome, 'every troop came home');
  await expectRpcError(B.token, 'pvp_dispatch', { kind: 'attack', targetUserId: D3.userId, troops: { infantry: 1 } }, /Peace Shield/);
  pass('[14]', 'a Peace Shield raised mid-march bounced the attack on arrival; new attacks are refused');

  // --- Repeat-attack protection: two attacks an hour on one castle.
  for (let i = 0; i < 2; i++) {
    await send(A, 'attack', D4, { infantry: 20, ranged: 0, cavalry: 0 });
    await arrive(A, D4);
    assert.equal((await pvp(A)).marches.find((m) => m.targetId === D4.userId).outcome, 'defeat');
    await comeHome(A);
  }
  await expectRpcError(A.token, 'pvp_dispatch', { kind: 'attack', targetUserId: D4.userId, troops: { infantry: 20 } }, /Repeat-attack protection/);
  pass('[14]', 'repeat-attack protection: a third attack on the same castle within the hour is refused');

  // --- Returning troops: the owner recalls reinforcements.
  const eLeft = (await pvp(E)).marches[0];
  await callRpc(E.token, 'pvp_recall', { marchId: eLeft.id });
  assert.equal((await pvp(D)).embassy.length, 0);
  await comeHome(E);
  assert.equal((await pvp(E)).marches.length, 0);
  assert.equal(owned(await status(E)), eOwned);
  pass('[14]', `E recalled ${sum(eLeft.troops)} surviving reinforcements; every troop accounted for`);

  console.log(`=== ALL PACKAGE 14 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
