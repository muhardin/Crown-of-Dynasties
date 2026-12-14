// Milestone B acceptance suite — package 17 (Battle Planner).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { authDevice, callRpc, expectRpcError, rid, completeFirstPlayable } from './e2e_lib.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);
const sum = (t) => t.infantry + t.ranged + t.cavalry;

async function signIn(deviceId) {
  const a = await authDevice(deviceId);
  return { ...a, deviceId, userId: JSON.parse(Buffer.from(a.token.split('.')[1], 'base64url').toString()).uid };
}

async function newPlayer(tag, nation) {
  const deviceId = `pln-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const auth = await authDevice(deviceId);
  await callRpc(auth.token, 'choose_nation', { nation });
  await completeFirstPlayable(auth.token);
  return deviceId;
}

const plan = async (token, req) => (await callRpc(token, 'battle_plan', req)).plan;

async function huntAndReturn(token, tileId, troops) {
  const m = (await callRpc(token, 'march_dispatch', { requestId: rid(), tileId, troops })).march;
  await callRpc(token, 'dev_advance_marches', { seconds: m.returnAt - m.departAt + 1 });
  return (await callRpc(token, 'report_list', {})).reports.find((r) => r.id === m.id);
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone B package 17 (Battle Planner) ===');
  const [p0, q0] = await Promise.all([newPlayer('a', 'indonesia'), newPlayer('b', 'malaysia')]);
  const P = await signIn(p0);
  const Q = await signIn(q0);

  // --- Presets: save, rename, limit, delete.
  const all = (await callRpc(P.token, 'preset_save', { name: 'Balanced', troops: { infantry: 10, ranged: 10, cavalry: 10 } })).preset;
  const cav = (await callRpc(P.token, 'preset_save', { name: 'Cavalry', troops: { cavalry: 10 } })).preset;
  await callRpc(P.token, 'preset_save', { name: 'Spare 1', troops: { infantry: 1 } });
  const spare = (await callRpc(P.token, 'preset_save', { name: 'Spare 2', troops: { ranged: 1 } })).preset;
  await expectRpcError(P.token, 'preset_save', { name: 'Fifth', troops: { infantry: 1 } }, /keep 4 presets/);
  await expectRpcError(P.token, 'preset_save', { name: '', troops: { infantry: 1 } }, /name of 1 to 20/);
  await expectRpcError(P.token, 'preset_save', { name: 'Empty', troops: {} }, /at least one troop/);
  const renamed = (await callRpc(P.token, 'preset_save', { presetId: cav.id, name: 'Heavy Cavalry', troops: { cavalry: 40 } })).preset;
  assert.equal(renamed.id, cav.id);
  await callRpc(P.token, 'preset_delete', { presetId: spare.id });
  const list = (await callRpc(P.token, 'preset_list', {})).presets;
  assert.deepEqual(list.map((p) => p.name), ['Balanced', 'Heavy Cavalry', 'Spare 1']);
  pass('[17]', 'presets: 4 kept, fifth refused, renamed in place, deleted');

  // --- Planner: a saved preset applied to a monster; the prediction is the fight the server runs.
  await callRpc(P.token, 'dev_grant', { troops: 40, gold: 20000, food: 20000 });
  const boars = (await callRpc(P.token, 'map_search', { kind: 'monster', minLevel: 1, maxLevel: 1 })).results;
  const noIntel = await plan(P.token, { tileId: boars[0].id, presetId: all.id });
  assert.equal(noIntel.intel.status, 'none');
  await callRpc(P.token, 'scout_tile', { requestId: rid(), tileId: boars[0].id });
  const p1 = await plan(P.token, { tileId: boars[0].id, presetId: all.id });
  assert.equal(p1.intel.status, 'fresh');
  assert.equal(p1.preset.id, all.id);
  assert.deepEqual(p1.applied, { infantry: 10, ranged: 10, cavalry: 10 });
  assert.equal(p1.unavailable.length, 0);
  // 950 troop power + Pattimura's Infantry passive (+10% of 300), then the monster's terrain (package 49).
  const tp = p1.factors.terrainPercents;
  assert.ok(tp && p1.factors.terrain, 'the plan carries the fight\'s terrain');
  const per = (t, base, hero) => Math.round(base * (1 + hero / 100) * (1 + tp[t] / 100) * 100) / 100;
  assert.equal(p1.factors.basePower, Math.round(10 * per('infantry', 30, 10) + 10 * per('ranged', 30, 0) + 10 * per('cavalry', 35, 0)), '950 troop power + Pattimura\'s Infantry passive, on the monster\'s terrain');
  assert.equal(p1.prediction.victory, true);
  assert.ok(p1.explanation.some((l) => /Troop power: 10 Infantry x 33 \(hero\) = 330/.test(l)));
  assert.ok(p1.hints.length > 0);
  const rep1 = await huntAndReturn(P.token, boars[0].id, p1.applied);
  const own1 = (await callRpc(P.token, 'report_view', { reportId: rep1.id })).report;
  assert.equal(own1.victory, p1.prediction.victory);
  assert.deepEqual(own1.woundedTroops, p1.prediction.wounded, 'wounds as predicted');
  assert.equal(own1.power, p1.prediction.power);
  pass('[17]', `preset "Balanced" planned power ${p1.prediction.power} vs ${p1.prediction.monsterPower}: predicted ${p1.prediction.woundedTotal} wounded, the fight gave ${own1.wounded}`);

  // --- Scout intel goes stale: the monster was slain since, and later the report is old.
  const p2 = await plan(P.token, { tileId: boars[0].id, presetId: all.id });
  assert.equal(p2.intel.status, 'stale');
  assert.ok(p2.intel.flags.includes('changed'));
  assert.match(p2.intel.note, /slain since this scout/);
  await callRpc(P.token, 'scout_tile', { requestId: rid(), tileId: boars[1].id });
  await callRpc(P.token, 'dev_advance_marches', { seconds: 11 * 60 });
  const p3 = await plan(P.token, { tileId: boars[1].id, presetId: all.id });
  assert.equal(p3.intel.status, 'stale');
  assert.ok(p3.intel.flags.includes('old'));
  pass('[17]', `stale intel flagged: "${p2.intel.note}" / "${p3.intel.note}"`);

  // --- Private intel: another player's scout report, unshared then shared.
  const qScout = (await callRpc(Q.token, 'scout_tile', { requestId: rid(), tileId: boars[1].id })).report;
  const priv = await plan(P.token, { tileId: boars[1].id, presetId: all.id, scoutReportId: qScout.id, scoutOwnerId: Q.userId });
  assert.equal(priv.intel.status, 'private');
  assert.match(priv.intel.note, /private/);
  assert.equal(priv.intel.monsterPower, undefined);
  await callRpc(Q.token, 'report_share', { reportId: qScout.id });
  const shared = await plan(P.token, { tileId: boars[1].id, presetId: all.id, scoutReportId: qScout.id, scoutOwnerId: Q.userId });
  assert.ok(shared.intel.flags.includes('private'));
  assert.equal(shared.intel.monsterPower, 600);
  assert.equal(shared.intel.verdict, '', "the owner's verdict stays private");
  pass('[17]', 'private intel: an unshared report gives nothing; a shared one gives the monster but not the owner\'s odds');

  // --- Unavailable units are flagged with the reason.
  const home = (await callRpc(P.token, 'troop_status', {})).status.home;
  const away = (await callRpc(P.token, 'march_dispatch', { requestId: rid(), tileId: boars[2].id, troops: { infantry: 0, ranged: 0, cavalry: home.cavalry } })).march;
  const p4 = await plan(P.token, { tileId: boars[3].id, presetId: renamed.id });
  assert.equal(p4.applied.cavalry, 0);
  assert.equal(p4.unavailable[0].type, 'cavalry');
  assert.equal(p4.unavailable[0].missing, 40);
  assert.match(p4.unavailable[0].reason, /marching/);
  assert.equal(p4.prediction.power, 0);
  pass('[17]', `unavailable: Heavy Cavalry wants 40, 0 at home (${p4.unavailable[0].reason})`);
  await callRpc(P.token, 'dev_advance_marches', { seconds: away.returnAt - away.departAt + 1 });

  // --- A lost fight: explained from its recorded factors.
  const bear = (await callRpc(P.token, 'map_search', { kind: 'monster', minLevel: 3, maxLevel: 3 })).results[0];
  const lostPlan = await plan(P.token, { tileId: bear.id, presetId: all.id });
  assert.equal(lostPlan.prediction.victory, false);
  assert.ok(lostPlan.hints.some((h) => /Short by \d+ power/.test(h)));
  const lost = await huntAndReturn(P.token, bear.id, lostPlan.applied);
  const ex = (await callRpc(P.token, 'battle_explain', { reportId: lost.id })).explain;
  assert.equal(ex.victory, false);
  assert.equal(ex.factors.power, lostPlan.prediction.power);
  assert.ok(ex.lines.some((l) => /ratio 0\.\d\d/.test(l)));
  assert.ok(ex.lines.some((l) => /A loss wounds 60%/.test(l)));
  assert.ok(ex.hints.some((h) => /Short by/.test(h)));
  pass('[17]', `explained: ${ex.lines[3]}`);

  // --- Replay with a different mix, under the recorded conditions; nothing in the kingdom changes.
  const before = (await callRpc(P.token, 'troop_status', {})).kingdom;
  const heroId = ex.factors.heroId;
  await callRpc(P.token, 'level_up_hero', { heroId });
  const same = (await callRpc(P.token, 'battle_replay', { reportId: lost.id, troops: ex.factors.troops })).replay;
  assert.equal(same.replay.power, same.original.power, 'replay uses the hero level recorded at the fight');
  assert.equal(same.outcome, 'Still a defeat');
  const nowPlan = await plan(P.token, { tileId: bear.id, troops: ex.factors.troops });
  assert.ok(nowPlan.prediction.power > same.original.power, 'a new plan uses the hero as he is now');
  const win = (await callRpc(P.token, 'battle_replay', { reportId: lost.id, troops: { infantry: 0, ranged: 0, cavalry: 200 } })).replay;
  assert.equal(win.outcome, 'This mix would have won');
  assert.equal(win.replay.victory, true);
  assert.ok(win.powerChange > 0);
  assert.equal(win.unavailableNow[0].type, 'cavalry', 'troops not at home now are flagged');
  const afterK = (await callRpc(P.token, 'troop_status', {})).kingdom;
  assert.deepEqual(afterK.troops, before.troops);
  assert.ok(afterK.resources.gold < before.resources.gold, 'only the hero level-up spent gold');
  await expectRpcError(P.token, 'battle_replay', { reportId: rep1.id.replace(/.$/, 'x'), troops: { cavalry: 1 } }, /your combat reports/);
  await expectRpcError(P.token, 'battle_plan', { tileId: (await callRpc(P.token, 'map_search', { kind: 'food', minLevel: 1 })).results[0].id }, /plans monster hunts/);
  pass('[17]', `replay: same mix ${same.original.power} power (recorded hero), 80 Cavalry ${win.replay.power} -> "${win.outcome}"`);

  // --- Reconnect keeps presets.
  const again = await signIn(P.deviceId);
  const list2 = (await callRpc(again.token, 'preset_list', {})).presets;
  assert.deepEqual(list2, list);
  pass('[17]', 'reconnect: presets unchanged');

  console.log(`=== ALL PACKAGE 17 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
