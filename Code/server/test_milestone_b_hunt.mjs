// Milestone B acceptance suite — package 10 (Monster Hunt and Forge).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_advance_marches).
import assert from 'node:assert/strict';
import { authDevice, callRpc, expectRpcError, rid, completeFirstPlayable, randTag } from './e2e_lib.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);
const ALL = { infantry: 10, ranged: 10, cavalry: 10 };

async function newPlayer(tag, nation) {
  const deviceId = `mh-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const auth = await authDevice(deviceId);
  await callRpc(auth.token, 'choose_nation', { nation });
  return { ...auth, deviceId };
}

// Step 9 (first gather) comes before the hunt objective.
async function firstGather(token) {
  // Two new players can pick the same free tile at the same moment; the loser looks again, as the client does.
  for (let i = 0; ; i++) {
    const tile = (await callRpc(token, 'map_search', { kind: 'food', minLevel: 1 })).results[0];
    try {
      await callRpc(token, 'march_dispatch', { requestId: rid(), tileId: tile.id, troops: { infantry: 1, ranged: 0, cavalry: 0 } });
      break;
    } catch (e) {
      if (i >= 4 || !/another request|occupied|already/i.test(e.message)) throw e;
    }
  }
  await callRpc(token, 'dev_advance_marches', { seconds: 4 * 3600 });
  const v = await callRpc(token, 'map_view', {});
  assert.equal(v.objective.id, 'hunt');
}

const inv = (k, id) => (k.inventory && k.inventory[id]) || 0;

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone B package 10 (Monster Hunt and Forge) ===');
  const [A, B] = await Promise.all([newPlayer('a', 'indonesia'), newPlayer('b', 'malaysia')]);
  await Promise.all([completeFirstPlayable(A.token), completeFirstPlayable(B.token)]);
  await Promise.all([firstGather(A.token), firstGather(B.token)]);
  pass('[10]', 'objective after the first gather: Hunt a monster (step 10/15)');

  // Monsters on the map and in the radar.
  const found = await callRpc(A.token, 'map_search', { kind: 'monster', minLevel: 1, maxLevel: 1 });
  assert.ok(found.results.length > 0, 'radar finds monsters');
  const boar = found.results[0];
  assert.ok(found.results.every((t) => t.level === 1 && t.kind === 'monster'), 'level filter');
  assert.ok(boar, 'a Lv.1 starter monster near the castle');
  assert.equal(boar.kind, 'monster');
  assert.equal(boar.label, 'Jungle Boar');
  assert.equal(boar.power, 600);
  assert.ok(boar.alive);
  const plain = await callRpc(A.token, 'map_search', { minLevel: 1 });
  assert.ok(plain.results.every((t) => t.kind !== 'monster'), 'resource radar does not list monsters');
  const view = await callRpc(A.token, 'map_view', { x: boar.x, y: boar.y, radius: 5 });
  assert.ok(view.tiles.some((t) => t.id === boar.id && t.kind === 'monster'), 'monster drawn on the map');
  pass('[10]', `radar finds ${boar.label} Lv.${boar.level} (power ${boar.power}) ${boar.distance}u away`);

  // Preview: the full garrison wins, a handful loses.
  const pv = await callRpc(A.token, 'march_preview', { tileId: boar.id, troops: ALL });
  assert.ok(pv.hunt.victory, 'full garrison beats the starter monster');
  assert.ok(pv.hunt.power > pv.hunt.monsterPower);
  assert.ok(pv.hunt.woundedTotal > 0 && pv.hunt.woundedTotal < 30, 'some wounded, none dead');
  assert.equal(pv.hunt.loot.bronze_scrap, 5);
  assert.equal(pv.hunt.loot.gold, 150);
  assert.equal(pv.hunt.forgeTokenGuaranteed, true, 'first victory guarantees a Forge Token');
  const weak = await callRpc(A.token, 'march_preview', { tileId: boar.id, troops: { infantry: 5, ranged: 0, cavalry: 0 } });
  assert.equal(weak.hunt.victory, false);
  assert.equal(weak.hunt.forgeTokenChance, 0);
  pass('[10]', `preview: 30 troops power ${pv.hunt.power} vs ${pv.hunt.monsterPower} → victory, ${pv.hunt.woundedTotal} wounded; 5 infantry → defeat`);

  // Forging before having the token fails and spends nothing.
  await expectRpcError(A.token, 'forge_craft', { requestId: rid(), recipeId: 'bronze_bracer' }, /need 1 more Forge Token/);

  // Two players race for the same monster: exactly one hunt is accepted.
  const reqA = rid();
  const [ra, rb] = await Promise.allSettled([
    callRpc(A.token, 'march_dispatch', { requestId: reqA, tileId: boar.id, troops: ALL }),
    callRpc(B.token, 'march_dispatch', { requestId: rid(), tileId: boar.id, troops: ALL }),
  ]);
  const winners = [ra, rb].filter((r) => r.status === 'fulfilled');
  assert.equal(winners.length, 1, 'only one hunt reserves the monster');
  const hunterIsA = ra.status === 'fulfilled';
  const H = hunterIsA ? A : B;
  const O = hunterIsA ? B : A;
  const march = winners[0].value.march;
  assert.equal(march.kind, 'hunt');
  await expectRpcError(O.token, 'march_dispatch', { requestId: rid(), tileId: boar.id, troops: ALL }, /already hunting this monster/);
  pass('[10]', 'two players hunting the same monster: one accepted, the other told who is hunting it');

  // Replay of the same request returns the same march and sends nobody twice.
  if (hunterIsA) {
    const again = await callRpc(A.token, 'march_dispatch', { requestId: reqA, tileId: boar.id, troops: ALL });
    assert.equal(again.march.id, march.id);
    assert.ok(again.replayed);
  }
  const hv = await callRpc(H.token, 'map_view', {});
  assert.equal(hv.mine.marches.length, 1);
  assert.equal(hv.mine.troopsHome.infantry + hv.mine.troopsHome.ranged + hv.mine.troopsHome.cavalry, 0);

  // The return: loot and wounds applied once, also across parallel reloads.
  const before = (await callRpc(H.token, 'armory', {})).kingdom;
  await callRpc(H.token, 'dev_advance_marches', { seconds: march.returnAt - march.departAt + 1 });
  const loads = await Promise.all([callRpc(H.token, 'map_view', {}), callRpc(H.token, 'map_view', {}), callRpc(H.token, 'armory', {})]);
  const after = (await callRpc(H.token, 'armory', {}));
  const k = after.kingdom;
  assert.equal(inv(k, 'forge_token'), 1, 'one Forge Token');
  assert.equal(inv(k, 'bronze_scrap'), 5, 'five Bronze Scraps');
  assert.equal(k.resources.gold - before.resources.gold >= 150, true, 'gold loot');
  const wounded = after.armory.wounded.infantry + after.armory.wounded.ranged + after.armory.wounded.cavalry;
  assert.equal(wounded, pv.hunt.woundedTotal, 'wounded go to the Hospital');
  assert.equal(k.troops.infantry + k.troops.ranged + k.troops.cavalry, 30 - wounded, 'the rest return to the garrison');
  assert.equal(after.objective.id, 'forge');
  const report = loads[0].mine.reports.find((r) => r.marchId === march.id);
  assert.ok(report && report.kind === 'hunt' && report.victory && report.loot.forge_token === 1);
  pass('[10]', `hunt returned: 1 Forge Token, 5 Bronze Scraps, ${wounded} wounded; reloads credit it once; objective → forge`);

  // The slain monster cannot be hunted until it returns.
  const slain = (await callRpc(O.token, 'map_view', { x: boar.x, y: boar.y, radius: 5 })).tiles.find((t) => t.id === boar.id);
  assert.equal(slain.alive, false);
  assert.ok(slain.respawnAt > 0);
  await expectRpcError(O.token, 'march_preview', { tileId: boar.id, troops: ALL }, /has been slain/);
  pass('[10]', 'slain monster is gone for everyone until it respawns');

  // Forge: one craft from the replayed request; the second attempt lacks materials.
  const forgeReq = rid();
  // Same request sent twice at once (double tap / network retry). A request that loses the write
  // race is told to retry with the same requestId; the retry replays the first craft.
  const craft = () => callRpc(H.token, 'forge_craft', { requestId: forgeReq, recipeId: 'bronze_bracer' }).catch((e) => ({ error: String(e) }));
  let tries = await Promise.all([craft(), craft()]);
  for (let i = 0; i < tries.length; i++) {
    if (tries[i].error) {
      assert.match(tries[i].error, /retry with the same requestId/);
      tries[i] = await craft();
    }
  }
  const forged = tries[0].forged;
  assert.ok(forged && forged.name === 'Bronze Bracer');
  assert.equal(tries[1].forged.uid, forged.uid, 'both answers describe the same Bracer');
  await expectRpcError(H.token, 'forge_craft', { requestId: rid(), recipeId: 'bronze_bracer' }, /need 1 more Forge Token/);
  const arm = await callRpc(H.token, 'armory', {});
  assert.equal(arm.armory.gear.length, 1, 'exactly one Bracer');
  assert.equal(inv(arm.kingdom, 'forge_token'), 0);
  assert.equal(inv(arm.kingdom, 'bronze_scrap'), 0);
  assert.equal(arm.objective.id, 'equip');
  pass('[10]', 'Bronze Bracer forged once (same request sent twice); token and scraps spent; objective → equip');

  // Equip: hero shows the Bracer and marches they lead get stronger.
  const target = (await callRpc(H.token, 'map_search', { kind: 'monster', minLevel: 1, maxLevel: 1 })).results[0];
  const pBefore = await callRpc(H.token, 'march_preview', { tileId: target.id, troops: { infantry: 4, ranged: 0, cavalry: 0 } });
  const eq = await callRpc(H.token, 'gear_equip', { uid: forged.uid });
  const hero = eq.armory.heroes[0];
  assert.deepEqual(hero.gear, ['bronze_bracer'], 'hero wears the Bracer');
  assert.equal(eq.armory.gear[0].heroId, hero.heroId);
  assert.equal(eq.objective.id, 'first_guild');
  const pAfter = await callRpc(H.token, 'march_preview', { tileId: target.id, troops: { infantry: 4, ranged: 0, cavalry: 0 } });
  assert.ok(pAfter.hunt.power > pBefore.hunt.power, 'gear raises hunt power');
  pass('[10]', `${hero.name} wears the Bronze Bracer; march power ${pBefore.hunt.power} → ${pAfter.hunt.power}; objective → first_guild`);

  // Reconnect: a new session sees the same loot, wounds and equipment.
  const re = await authDevice(H.deviceId);
  const arm2 = await callRpc(re.token, 'armory', {});
  assert.deepEqual(arm2.armory.heroes[0].gear, ['bronze_bracer']);
  assert.deepEqual(arm2.armory.wounded, arm.armory.wounded);
  pass('[10]', 'after reconnect: Bracer still equipped, wounded still waiting in the Hospital');

  // Hospital: heal once, troops rejoin the garrison.
  const heal = await callRpc(H.token, 'hospital_heal', { requestId: rid() });
  assert.ok(heal.healing.finishAt > heal.healing.startAt);
  await expectRpcError(H.token, 'hospital_heal', { requestId: rid() }, /already healing|No wounded/);
  await callRpc(H.token, 'dev_advance_marches', { seconds: heal.healing.finishAt - heal.healing.startAt + 1 });
  const healed = await callRpc(H.token, 'armory', {});
  const kt = healed.kingdom.troops;
  assert.equal(kt.infantry + kt.ranged + kt.cavalry, 30, 'all 30 troops back');
  assert.equal(healed.armory.healing, null);
  pass('[10]', `Hospital healed ${wounded} troops for ${heal.cost.food} Food`);

  // A losing hunt: more wounded, no loot, the monster survives.
  const lose = await callRpc(H.token, 'march_dispatch', { requestId: rid(), tileId: target.id, troops: { infantry: 2, ranged: 0, cavalry: 0 } });
  assert.equal(lose.march.kind, 'hunt');
  await callRpc(H.token, 'dev_advance_marches', { seconds: lose.march.returnAt - lose.march.departAt + 1 });
  const lv = await callRpc(H.token, 'map_view', { x: target.x, y: target.y, radius: 5 });
  const lr = lv.mine.reports.find((r) => r.marchId === lose.march.id);
  assert.equal(lr.victory, false);
  assert.equal(lr.loot, null);
  assert.ok(lv.tiles.find((t) => t.id === target.id).alive, 'monster survives a defeat');
  assert.equal(inv(lv.kingdom, 'forge_token'), 0);
  pass('[10]', `defeat vs ${target.label}: ${lr.wounded} wounded, no loot, monster still there`);

  // Recall before the fight: no battle, monster freed for others.
  const rec = await callRpc(H.token, 'march_dispatch', { requestId: rid(), tileId: target.id, troops: { infantry: 5, ranged: 5, cavalry: 5 } });
  await expectRpcError(O.token, 'march_preview', { tileId: target.id, troops: ALL }, /already hunting/);
  const recalled = await callRpc(H.token, 'march_recall', { requestId: rid(), marchId: rec.march.id });
  assert.ok(recalled.march.recalled);
  await callRpc(O.token, 'march_preview', { tileId: target.id, troops: ALL });
  await callRpc(H.token, 'dev_advance_marches', { seconds: 3600 });
  const rv = await callRpc(H.token, 'armory', {});
  const rr = (await callRpc(H.token, 'map_view', {})).mine.reports.find((r) => r.marchId === rec.march.id);
  assert.equal(rr.wounded, 0);
  assert.equal(rr.loot, null);
  const w2 = rv.armory.wounded;
  assert.equal(w2.infantry + w2.ranged + w2.cavalry, lr.wounded, 'only the lost fight left wounded troops');
  pass('[10]', 'recalled hunt: no fight, no wounds, monster free for others immediately');

  // Continue the same account through the post-Forge rally guide, including reconnect and mail.
  await callRpc(H.token, 'dev_grant', { gold: 2500, troops: 40 });
  await callRpc(O.token, 'dev_grant', { troops: 40 });
  const tag = randTag();
  const created = await callRpc(H.token, 'guild_create', {
    requestId: rid(), name: `Tutorial ${Date.now().toString(36)}`, tag, joinPolicy: 'open'
  });
  assert.equal(created.objective.id, 'first_rally');
  await callRpc(O.token, 'guild_join', { requestId: rid(), guildId: created.created.id });
  const openRally = () => callRpc(H.token, 'rally_start', {
    requestId: rid(), citadelId: 'citadel_n', waitSec: 60, troops: { infantry: 20 }
  });
  const solo = await openRally();
  assert.equal(solo.objective.id, 'first_rally_wait');
  await callRpc(H.token, 'dev_guild_advance', { seconds: 61 });
  const cancelled = await callRpc(H.token, 'citadel_view', {});
  assert.equal(cancelled.objective.id, 'first_rally', 'a cancellation offers the same step again');
  assert.equal(cancelled.citadel.history[0].status, 'cancelled');

  const opened = await openRally();
  await callRpc(O.token, 'rally_join', {
    requestId: rid(), rallyId: opened.citadel.rally.id, troops: { infantry: 20 }
  });
  const resumed = await authDevice(H.deviceId);
  const waiting = await callRpc(resumed.token, 'citadel_view', {});
  assert.equal(waiting.objective.id, 'first_rally_wait');
  assert.equal(waiting.citadel.rally.participants.length, 2);
  await callRpc(resumed.token, 'dev_guild_advance', { seconds: 121 });
  const returned = await callRpc(resumed.token, 'citadel_view', {});
  assert.equal(returned.objective.id, 'first_rally_report');
  assert.equal(returned.citadel.history[0].status, 'returned');
  const resultMailId = returned.kingdom.ftue.firstRallyMailId;
  const mail = await callRpc(resumed.token, 'mail_list', {});
  assert.ok(mail.mail.some((entry) => entry.id === resultMailId && entry.category === 'guild' && !entry.read));
  const read = await callRpc(resumed.token, 'mail_read', { mailId: resultMailId });
  assert.equal(read.objective.id, 'explore');
  pass('[FTUE]', 'Guild creation, cancelled rally retry, troop reservation, reconnect, settlement, and report reading completed the guide');

  console.log(`=== ALL PACKAGE 10 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
