// Package 55: Gather Orders, Battlefield Gem Mines, Nemesis and Vengeance (war_spoils.ts).
// Run against a local Nakama started with COD_DEV_TOOLS=true.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { callRpc, expectRpcError, rid } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [55] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const H = 3600;

const mod = {};
vm.createContext(mod);
vm.runInContext(fs.readFileSync(new URL('./data/modules/index.js', import.meta.url), 'utf8'), mod);

async function attack(A, D, troops) {
  await call(A, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: troops, ranged: 0, cavalry: 0 }, dropProtection: true });
  await call(A, 'dev_pvp_arrive', { targetUserId: D.userId });
  await call(D, 'pvp_status', {});
  return (await call(A, 'pvp_status', {})).pvp.reports.find((r) => r.kind === 'attack');
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 55 (Gather Orders, Gem Mines, Nemesis) ===');
  const [W, B, A, D] = await Promise.all([player('p55w', 'indonesia'), player('p55b', 'china'), player('p55a', 'japan'), player('p55d', 'germany')]);
  await call(W, 'dev_grant', { troops: 3000 });
  await call(B, 'dev_grant', { troops: 1000 });
  for (const p of [A, D]) await call(p, 'dev_grant', { troops: 6000 });

  // --- Gather Orders.
  const total0 = (await call(W, 'troop_status', {})).status.totalCount;
  const food = (await call(W, 'map_search', { kind: 'food', minLevel: 1 })).results[0];
  const sent = await call(W, 'march_dispatch', { requestId: rid(), tileId: food.id, troops: { infantry: 400, ranged: 0, cavalry: 0 } });
  const orderId = rid();
  const made = await call(W, 'gather_order', { requestId: orderId, marchId: sent.march.id, runs: 2 });
  assert.equal(made.order.runsLeft, 2);
  assert.equal(made.order.status, 'out');
  assert.equal(made.slots, 1);
  assert.equal((await call(W, 'gather_order', { requestId: orderId, marchId: sent.march.id, runs: 2 })).order.id, made.order.id, 'replay');
  assert.ok((await call(W, 'map_view', { radius: 5 })).mine.marches.find((m) => m.id === sent.march.id).ordered);
  const timber = (await call(W, 'map_search', { kind: 'timber', minLevel: 1 })).results[0];
  const second = await call(W, 'march_dispatch', { requestId: rid(), tileId: timber.id, troops: { infantry: 100, ranged: 0, cavalry: 0 } });
  await refuse(W, 'gather_order', { requestId: rid(), marchId: second.march.id }, /1 gather order. A second opens at Castle Lv.10/);
  await refuse(W, 'gather_order', { requestId: rid(), marchId: sent.march.id }, /already has an order|gather orders/);
  await call(W, 'march_recall', { requestId: rid(), marchId: second.march.id });
  await call(W, 'dev_advance_marches', { seconds: 30 });
  const monster = (await call(W, 'map_search', { kind: 'monster', minLevel: 1 })).results[0];
  const hunt = await call(W, 'march_dispatch', { requestId: rid(), tileId: monster.id, troops: { infantry: 300, ranged: 0, cavalry: 0 } });
  await refuse(W, 'gather_order', { requestId: rid(), marchId: hunt.march.id }, /for gathering marches/);
  await call(W, 'march_recall', { requestId: rid(), marchId: hunt.march.id });
  await call(W, 'dev_advance_marches', { seconds: 30 });
  assert.equal((await call(W, 'map_view', { radius: 5 })).mine.marches.length, 1, 'only the ordered march is out');
  pass('an order goes on a gathering march (replay safe); one order slot at this castle; hunts take none');

  // Home after 6 hours; someone else takes the tile; opening the map sends the march again elsewhere,
  // leaving from the moment it got home.
  const out1 = (await call(W, 'map_view', { radius: 5 })).mine.marches.find((m) => m.id === sent.march.id);
  await call(W, 'dev_advance_marches', { seconds: out1.returnAt - Math.floor(Date.now() / 1000) + 5 });
  const rep1 = (await kingdom(W)).marchReports.find((r) => r.marchId === sent.march.id);
  assert.ok(rep1 && rep1.amount > 0);
  try { await call(B, 'march_dispatch', { requestId: rid(), tileId: food.id, troops: { infantry: 50, ranged: 0, cavalry: 0 } }); } catch (e) { /* depleted is fine too */ }
  const mv = await call(W, 'map_view', { radius: 5 });
  const run2 = mv.mine.marches.find((m) => m.ordered);
  assert.ok(run2, 'the order sent the march again');
  assert.notEqual(run2.tileId, food.id, 'the first tile was taken or empty');
  assert.equal(run2.departAt, rep1.at, 'left the moment it got home');
  assert.equal(run2.troopCount, 400);
  let v = await call(W, 'gather_order', {});
  assert.equal(v.orders.length, 1);
  assert.equal(v.orders[0].runsLeft, 1);
  assert.equal(v.orders[0].runsDone, 1);
  assert.equal(v.orders[0].gathered, rep1.amount);
  assert.match(v.orders[0].note, /Sent to .+ first tile was taken or empty/);
  pass(`the order resent 400 troops to ${run2.tileLabel} from the moment they got home (${rep1.amount} food in so far)`);

  await call(W, 'dev_advance_marches', { seconds: 6 * H });
  await call(W, 'map_view', { radius: 5 });
  await call(W, 'dev_advance_marches', { seconds: 6 * H });
  await call(W, 'map_view', { radius: 5 });
  v = await call(W, 'gather_order', {});
  assert.equal(v.orders.length, 0, 'the order ended after its runs');
  const k = await kingdom(W);
  const runs = k.marchReports.filter((r) => r.resource === 'food' && r.amount > 0 && r.marchId !== hunt.march.id);
  assert.ok(runs.length >= 3, `three food runs, got ${runs.length}`);
  const mail = (await call(W, 'mail_list', {}));
  const box = JSON.stringify(mail);
  assert.match(box, /Gather order finished/);
  const st = (await call(W, 'troop_status', {})).status;
  assert.equal((st.marches || []).length, 0, 'every march is home');
  assert.equal(st.totalCount, total0, 'no troop lost or made by orders');
  pass('the order ran its 2 extra marches, ended with a mail, and every troop is home');

  // Cancel: the march comes home and is not sent again.
  const s3 = await call(W, 'march_dispatch', { requestId: rid(), tileId: (await call(W, 'map_search', { kind: 'timber', minLevel: 1 })).results[0].id, troops: { infantry: 200, ranged: 0, cavalry: 0 } });
  const o3 = await call(W, 'gather_order', { requestId: rid(), marchId: s3.march.id });
  assert.equal(o3.order.runsLeft, 5, 'default 5 runs');
  await call(W, 'gather_order', { requestId: rid(), cancel: o3.order.id });
  await call(W, 'dev_advance_marches', { seconds: 6 * H });
  const mv3 = await call(W, 'map_view', { radius: 5 });
  assert.equal(mv3.mine.marches.length, 0, 'a cancelled order sends nothing');
  pass('a cancelled order lets its march come home and stops');

  // --- Battlefield Gem Mines.
  await call(A, 'dev_war_front', { clear: true });
  await call(A, 'dev_war_spoils', { clearMines: true });
  const ac = (await kingdom(A)).coords;
  const spot = { x: Math.floor(ac.x / 50) * 50 + 10, y: Math.floor(ac.y / 50) * 50 + 10 };
  await call(A, 'dev_war_front', { seed: { x: spot.x, y: spot.y, count: 2 } });
  assert.equal((await call(A, 'war_spoils', {})).mines.length, 0, 'two clashes open nothing');
  await call(A, 'dev_war_front', { seed: { x: spot.x, y: spot.y, count: 1 } });
  let sp = await call(A, 'war_spoils', {});
  assert.equal(sp.mines.length, 1, 'the third clash opens a Gem Mine');
  const mine = sp.mines[0];
  assert.equal(mine.x, Math.floor(spot.x / 50) * 50 + 25);
  assert.ok(mine.open && mine.guard === 15000 && mine.strikesLeft === 3);
  assert.equal(mine.endsAt - mine.openedAt, 6 * H);
  const ov = (await call(A, 'map_view', { radius: 5 })).overlays.tactics.spoils;
  assert.ok(ov.find((m) => m.id === mine.id), 'shown on the map');
  assert.ok((await call(A, 'war_front', {})).mines.find((m) => m.id === mine.id), 'listed on the Front');
  await call(A, 'dev_war_front', { seed: { x: spot.x, y: spot.y, count: 3 } });
  assert.equal((await call(A, 'war_spoils', {})).mines.length, 1, 'one mine per area per 12 hours');
  pass('the third clash in one area opens one Gem Mine for 6 hours, on the map and the Front');

  const weak = await call(A, 'war_spoils', { requestId: rid(), mineId: mine.id, troops: { infantry: 1, ranged: 0, cavalry: 0 } });
  assert.equal(weak.result.taken, false);
  const takeId = rid();
  const take = await call(A, 'war_spoils', { requestId: takeId, mineId: mine.id, troops: { infantry: 2000, ranged: 0, cavalry: 0 } });
  assert.equal(take.result.taken, true, JSON.stringify(take.result));
  assert.equal((await call(A, 'war_spoils', { requestId: takeId, mineId: mine.id, troops: { infantry: 2000, ranged: 0, cavalry: 0 } })).replayed, true);
  await refuse(A, 'war_spoils', { requestId: rid(), mineId: mine.id, troops: { infantry: 1, ranged: 0, cavalry: 0 } }, /already hold/);
  await refuse(A, 'war_spoils', { requestId: rid(), mineId: mine.id, troops: { infantry: 1, ranged: 0, cavalry: 0 } }, /already hold/);
  const bTry = await call(B, 'war_spoils', { requestId: rid(), mineId: mine.id, troops: { infantry: 1, ranged: 0, cavalry: 0 } });
  assert.equal(bTry.result.taken, false);
  assert.ok(bTry.result.guard >= take.result.power * 0.99, 'the holder guards with their strike');
  await refuse(B, 'war_spoils', { requestId: rid(), mineId: mine.id, collect: true }, /when the mine closes/);
  await call(A, 'dev_war_spoils', { mineAgeSec: 2 * H });
  let mineNow = (await call(A, 'war_spoils', {})).mines.find((m) => m.id === mine.id);
  assert.ok(mineNow.mineHeld && mineNow.myMinutes >= 119 && mineNow.myGems === 24, JSON.stringify(mineNow));
  await call(A, 'dev_war_spoils', { mineAgeSec: 5 * H });
  mineNow = (await call(A, 'war_spoils', {})).mines.find((m) => m.id === mine.id);
  assert.ok(!mineNow.open && mineNow.final && mineNow.canCollect);
  const gems0 = (await kingdom(A)).resources.gems;
  const got = await call(A, 'war_spoils', { requestId: rid(), mineId: mine.id, collect: true });
  assert.equal(got.result.gems, 70, 'capped 60 for holding plus 10 for the final holder');
  assert.equal((await kingdom(A)).resources.gems, gems0 + 70);
  await refuse(A, 'war_spoils', { requestId: rid(), mineId: mine.id, collect: true }, /already collected/);
  await refuse(B, 'war_spoils', { requestId: rid(), mineId: mine.id, collect: true }, /long enough/);
  pass('the holder earned a Gem every 5 minutes (24 after 2 hours), and collected 60 + 10 when it closed');

  // --- Nemesis and Vengeance.
  await call(D, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  await attack(A, D, 1000);
  assert.equal((await call(D, 'war_front', {})).nemeses.length, 0, 'one attack is not a Nemesis');
  await call(D, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  await attack(A, D, 1000);
  const dRep = (await call(D, 'pvp_status', {})).pvp.reports.find((r) => r.kind === 'defense');
  assert.match(dRep.lines[0], /attacked you 2 times in 72 hours and is now your Nemesis/);
  const dFront = await call(D, 'war_front', {});
  assert.equal(dFront.nemeses.length, 1);
  assert.equal(dFront.nemeses[0].userId, A.userId);
  assert.equal(dFront.nemeses[0].hits, 2);
  assert.equal(dFront.rules.vengeancePercent, 15);
  assert.equal((await call(A, 'war_front', {})).nemeses.length, 0);
  pass(`${dFront.nemeses[0].name} attacked twice and became the defender's Nemesis`);

  await call(A, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  await call(D, 'dev_grant', { troops: 20000 });
  const veng = await attack(D, A, 20000);
  const f = veng.factors;
  assert.equal(f.vengeance, true);
  assert.match(veng.lines[0], /Vengeance: .+ is your Nemesis, so your attack gained 15%/);
  const expect = Math.round(f.power * 1.15) / f.defense.total;
  assert.ok(Math.abs(f.ratio - Math.round(expect * 100) / 100) < 0.011, `ratio ${f.ratio} vs ${expect}`);
  const after = await call(D, 'war_front', {});
  if (f.victory) {
    assert.equal(after.nemeses.length, 0, 'vengeance served');
    assert.equal(after.vengeanceServed, 1);
    assert.ok(after.feed.find((x) => x.kind === 'vengeance'), 'the Front shows the vengeance');
    assert.match(veng.lines[0], /Vengeance served/);
  } else {
    assert.equal(after.nemeses.length, 1, 'a lost vengeance leaves the Nemesis');
    assert.match(veng.lines[0], /stay your Nemesis/);
  }
  assert.equal((await call(A, 'war_front', {})).nemeses.length, 0, 'one strike back does not make a Nemesis');
  const plain = await attack(B, D, 500).catch(() => null);
  if (plain && plain.factors) assert.ok(!plain.factors.vengeance, 'no vengeance on a stranger');
  pass(`the strike back gained 15% (${f.victory ? 'won: vengeance served' : 'lost: the Nemesis stays'})`);

  // A Nemesis fades after 72 hours (server functions).
  const s = {};
  mod.recordFoeHit(s, 'x', 'X', { x: 1, y: 2 }, 1000);
  assert.equal(mod.recordFoeHit(s, 'x', 'X', { x: 1, y: 2 }, 2000), true);
  assert.equal(mod.isNemesis(s, 'x', 2000 + 72 * H - 1001), true);
  assert.equal(mod.isNemesis(s, 'x', 1000 + 72 * H), false);
  assert.equal(mod.recordFoeHit(s, 'x', 'X', { x: 1, y: 2 }, 1000 + 80 * H), false, 'old hits do not count');
  pass('a Nemesis needs 2 attacks within 72 hours and fades after');

  console.log(`=== ALL PACKAGE 55 CHECKS PASSED (${((Date.now() - started) / 1000).toFixed(1)}s) ===`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
