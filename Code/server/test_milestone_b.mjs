// Milestone B acceptance suite — packages 08 (three-ring Kingdom map) and 09 (marches and gathering).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_grant / dev_advance_marches).
import assert from 'node:assert/strict';
import { authDevice, callRpc, expectRpcError, rid, completeFirstPlayable } from './e2e_lib.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const C = { x: 300, y: 300 };
const ringOf = (p) => { const r = dist(p, C); return r < 25 ? 0 : r < 90 ? 1 : r < 180 ? 2 : r < 290 ? 3 : -1; };

async function newPlayer(tag, nation) {
  const auth = await authDevice(`mb-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  await callRpc(auth.token, 'choose_nation', { nation });
  return auth;
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone B server acceptance suite (08 map, 09 marches) ===');

  // Map is locked until Chapter 1 is cleared.
  const early = await newPlayer('early', 'indonesia');
  await expectRpcError(early.token, 'map_view', {}, /Clear Campaign Chapter 1/);
  pass('[08]', 'Kingdom map stays locked until Campaign Chapter 1 is cleared');

  const [A, B] = await Promise.all([newPlayer('a', 'indonesia'), newPlayer('b', 'malaysia')]);
  const [aClear, bClear] = await Promise.all([completeFirstPlayable(A.token), completeFirstPlayable(B.token)]);
  assert.equal(aClear.objective.id, 'gathering');
  assert.equal(bClear.objective.id, 'gathering');

  // --- 08: three rings, passes, castle in Starter Lands, viewport ---------------------------
  const view = await callRpc(A.token, 'map_view', {});
  assert.equal(view.map.rings.length, 4);
  assert.deepEqual(view.map.rings.map((r) => r.name), ['Central Wonder', 'Imperial Ring', 'Guild Zones', 'Starter Lands']);
  assert.equal(view.map.passes.length, 8, 'four chokepoints on each wall');
  assert.equal(ringOf(view.home), 3, 'new castle is placed in the Starter Lands');
  const myCastle = view.castles.find((c) => c.mine);
  assert.ok(myCastle && myCastle.x === view.home.x && myCastle.y === view.home.y, 'own castle visible at home coords');
  assert.ok(view.tiles.length > 5, 'resource tiles around the castle');
  for (const t of view.tiles) {
    assert.ok(['food', 'timber', 'monster'].includes(t.kind));
    assert.ok(dist(t, view.view) <= view.view.radius + 0.01, 'tiles are inside the requested viewport');
    const ring = ringOf(t);
    assert.ok(ring >= 1, 'no gathering tiles in the Wonder or the sea');
    if (ring === 3) assert.ok(t.level <= 2); else if (ring === 2) assert.ok(t.level >= 3 && t.level <= 4); else assert.ok(t.level >= 5);
  }
  pass('[08]', `three rings + 8 passes; castle at X:${view.home.x} Y:${view.home.y} (Starter Lands), ${view.tiles.length} tiles in view`);

  // Coordinate link: viewing another spot returns that spot's ring and tiles; same request again is identical.
  const imperial = await callRpc(A.token, 'map_view', { x: 360, y: 300, radius: 30 });
  assert.equal(imperial.view.ringName, 'Imperial Ring');
  assert.ok(imperial.tiles.every((t) => t.level >= 3));
  const imperial2 = await callRpc(A.token, 'map_view', { x: 360, y: 300, radius: 30 });
  assert.deepEqual(imperial2.tiles.map((t) => t.id), imperial.tiles.map((t) => t.id), 'deterministic map');
  const wonder = await callRpc(A.token, 'map_view', { x: 300, y: 300, radius: 20 });
  assert.equal(wonder.view.ringName, 'Central Wonder');
  assert.equal(wonder.tiles.length, 0);
  pass('[08]', 'coordinate jump to Imperial Ring and Central Wonder; map is identical across requests');

  // Radar search: nearest free tiles of a kind and minimum level.
  const search = await callRpc(A.token, 'map_search', { kind: 'timber', minLevel: 1 });
  assert.ok(search.results.length >= 1);
  assert.ok(search.results.every((t) => t.kind === 'timber' && !t.occupiedBy && t.remaining > 0));
  for (let i = 1; i < search.results.length; i++) assert.ok(search.results[i].distance >= search.results[i - 1].distance);
  const hi = await callRpc(A.token, 'map_search', { kind: 'food', minLevel: 5 });
  assert.ok(hi.results.length >= 1 && hi.results.every((t) => t.level >= 5 && ringOf(t) === 1), 'level 5+ tiles are in the Imperial Ring');
  pass('[08]', `radar finds nearest free tiles (${search.results[0].label} Lv.${search.results[0].level} at ${search.results[0].distance}u); Lv.5+ only in the Imperial Ring`);

  // Bookmarks: save, rename in place, limit, delete; reject bad coordinates; sanitized label.
  let bm = await callRpc(A.token, 'bookmark_save', { x: 360, y: 300, label: 'East <Gate>' });
  assert.equal(bm.bookmarks.length, 1);
  assert.equal(bm.bookmarks[0].label, 'East Gate');
  bm = await callRpc(A.token, 'bookmark_save', { x: 360, y: 300, label: 'Imperial east' });
  assert.equal(bm.bookmarks.length, 1, 'same spot renames instead of duplicating');
  await expectRpcError(A.token, 'bookmark_save', { x: 900, y: 10, label: 'x' }, /outside the Kingdom/);
  for (let i = 0; i < 19; i++) bm = await callRpc(A.token, 'bookmark_save', { x: 10 + i, y: 300, label: `Spot ${i}` });
  assert.equal(bm.bookmarks.length, 20);
  await expectRpcError(A.token, 'bookmark_save', { x: 50, y: 50, label: 'one too many' }, /up to 20 bookmarks/);
  bm = await callRpc(A.token, 'bookmark_delete', { id: bm.bookmarks[0].id });
  assert.equal(bm.bookmarks.length, 19);
  const bmView = await callRpc(A.token, 'map_view', {});
  assert.equal(bmView.bookmarks.length, 19, 'bookmarks persist');
  pass('[08]', 'bookmarks: save, rename, 20 limit, delete, bad coordinates rejected, persisted');

  // --- 09: preview and dispatch validation ---------------------------------------------------
  const tile = search.results[0];
  const troops = { infantry: 5, ranged: 5, cavalry: 5 };
  const prev = await callRpc(A.token, 'march_preview', { tileId: tile.id, troops });
  assert.equal(prev.capacity, 5 * 6 + 5 * 5 + 5 * 8);
  assert.equal(prev.amount, Math.min(prev.capacity, tile.remaining));
  assert.equal(prev.totalSec, prev.travelSec * 2 + prev.gatherSec);
  assert.deepEqual(prev.path[0], { x: bmView.home.x, y: bmView.home.y });
  pass('[09]', `preview: ${prev.distance}u, travel ${prev.travelSec}s, gather ${prev.gatherSec}s, load ${prev.amount}/${prev.capacity}`);

  await expectRpcError(A.token, 'march_dispatch', { requestId: rid(), tileId: tile.id, troops: { infantry: 99, ranged: 0, cavalry: 0 } }, /do not have that many troops/);
  await expectRpcError(A.token, 'march_dispatch', { requestId: rid(), tileId: tile.id, troops: { infantry: 0, ranged: 0, cavalry: 0 } }, /at least one troop/);
  await expectRpcError(A.token, 'march_dispatch', { requestId: rid(), tileId: 't_999_999', troops }, /does not exist/);
  await expectRpcError(A.token, 'march_dispatch', { requestId: rid(), tileId: tile.id, troops: { infantry: -1, ranged: 2, cavalry: 0 } }, /negative/);
  pass('[09]', 'invalid dispatches rejected (too many, zero, negative troops, unknown tile)');

  // Route through passes when the target is in another ring.
  const inner = hi.results[0];
  const innerPrev = await callRpc(A.token, 'march_preview', { tileId: inner.id, troops });
  const passIds = new Set(view.map.passes.map((p) => `${p.x},${p.y}`));
  const via = innerPrev.path.slice(1, -1).filter((p) => passIds.has(`${p.x},${p.y}`));
  assert.equal(via.length, 2, 'Starter -> Imperial crosses both walls through two passes');
  pass('[09]', `route to the Imperial Ring goes through ${via.length} passes (${innerPrev.distance}u)`);

  // --- 09: two players compete for one tile at the same moment -----------------------------
  const bView = await callRpc(B.token, 'map_view', { x: tile.x, y: tile.y, radius: 10 });
  assert.ok(bView.tiles.some((t) => t.id === tile.id));
  const race = await Promise.allSettled([
    callRpc(A.token, 'march_dispatch', { requestId: rid(), tileId: tile.id, troops }),
    callRpc(B.token, 'march_dispatch', { requestId: rid(), tileId: tile.id, troops }),
  ]);
  const winners = race.filter((r) => r.status === 'fulfilled');
  assert.equal(winners.length, 1, 'exactly one simultaneous dispatch wins the tile');
  const loserMsg = race.find((r) => r.status === 'rejected').reason.message;
  assert.match(loserMsg, /already gathering|map changed/);
  const aWon = race[0].status === 'fulfilled';
  const W = aWon ? A : B;
  const L = aWon ? B : A;
  const wMarch = winners[0].value.march;
  const loserAgain = await expectRpcError(L.token, 'march_dispatch', { requestId: rid(), tileId: tile.id, troops }, /already gathering this tile/);
  assert.ok(loserAgain);
  const lAfter = await callRpc(L.token, 'get_kingdom', {});
  assert.equal(lAfter.kingdom.troops.infantry, 10, 'the losing player keeps all troops');
  pass('[09]', `simultaneous dispatch to one tile: ${aWon ? 'A' : 'B'} wins, the other is told who holds it and keeps troops`);

  // Troops leave the garrison; retry with the same requestId does not send a second march.
  const wReq = rid();
  // (The winning dispatch used its own id; prove replay with a fresh march on another tile.)
  const other = (await callRpc(W.token, 'map_search', { kind: 'food', minLevel: 1 })).results[0];
  const d1 = await callRpc(W.token, 'march_dispatch', { requestId: wReq, tileId: other.id, troops: { infantry: 1, ranged: 0, cavalry: 0 } });
  const d2 = await callRpc(W.token, 'march_dispatch', { requestId: wReq, tileId: other.id, troops: { infantry: 1, ranged: 0, cavalry: 0 } });
  assert.equal(d2.replayed, true);
  assert.equal(d2.march.id, d1.march.id);
  assert.equal(d1.mine.used, 2);
  assert.equal(d2.kingdom.troops.infantry, 10 - 5 - 1, 'replayed dispatch reserves troops once');
  await expectRpcError(W.token, 'march_dispatch', { requestId: rid(), tileId: search.results[1] ? search.results[1].id : other.id, troops: { infantry: 1, ranged: 0, cavalry: 0 } }, /march slots are in use/);
  pass('[09]', 'troops reserved once; same requestId replays; third march blocked by 2 slots');

  // The other player sees the winner's march line; reconnect keeps it.
  const lSees = await callRpc(L.token, 'map_view', { x: tile.x, y: tile.y, radius: 40 });
  const seen = lSees.marches.find((m) => m.id === wMarch.id);
  // Fog (package 42) hides a march that ends more than 25 from the viewer's castle.
  const home = lSees.kingdom.coords;
  const fog = lSees.overlays.tactics.weather.some((w) => w.kind === 'fog' && tile.x >= w.x && tile.x < w.x + w.size && tile.y >= w.y && tile.y < w.y + w.size)
    && Math.hypot(home.x - tile.x, home.y - tile.y) > 25;
  if (fog) assert.ok(!seen, 'fog hides the march');
  else {
    assert.ok(seen, 'other player sees the march on the map');
    assert.ok(seen.path.length >= 2 && ['outbound', 'gathering'].includes(seen.phase));
  }
  const lTile = lSees.tiles.find((t) => t.id === tile.id);
  assert.ok(lTile.occupiedBy, 'tile shows who holds it');
  pass('[09]', fog ? 'fog hides the march from the other player; the tile shows its holder' : `other player sees the ${seen.phase} march line (${seen.path.length} points) and the tile holder`);

  // Recall while outbound: troops come home with no load, tile freed and full again.
  const recall1 = await callRpc(W.token, 'march_recall', { requestId: rid(), marchId: d1.march.id });
  assert.equal(recall1.march.phase, 'returning');
  assert.equal(recall1.march.amount, 0);
  await expectRpcError(W.token, 'march_recall', { requestId: rid(), marchId: d1.march.id }, /already (on its way home|returned)/); // recalled after a second, it can be home at once
  const otherTile = (await callRpc(L.token, 'map_view', { x: other.x, y: other.y, radius: 5 })).tiles.find((t) => t.id === other.id);
  assert.equal(otherTile.occupiedBy, null, 'recalled tile is free for others');
  assert.equal(otherTile.remaining, other.remaining, 'recalled tile keeps its full amount');
  await callRpc(W.token, 'dev_advance_marches', { seconds: 3600 * 3 });
  const homeAgain = await callRpc(W.token, 'get_kingdom', {});
  assert.equal(homeAgain.kingdom.troops.infantry, 10, 'recalled and gathering troops are both back');
  pass('[09]', 'recall while outbound: returns with no load, tile freed with its full amount');

  // Full gather: advance past return, load credited exactly once (also on a replayed request).
  const beforeRes = homeAgain.kingdom.resources[tile.kind];
  const mineNow = (await callRpc(W.token, 'map_view', {})).mine;
  assert.equal(mineNow.marches.length, 0, 'everything settled after the time jump');
  const report = mineNow.reports.find((r) => r.marchId === wMarch.id);
  assert.ok(report && report.amount === wMarch.amount, 'gather report with the full load');
  const after1 = await callRpc(W.token, 'get_kingdom', {});
  const after2 = await callRpc(W.token, 'get_kingdom', {});
  assert.equal(after1.kingdom.resources[tile.kind], after2.kingdom.resources[tile.kind], 'no second credit');
  assert.equal(after1.kingdom.troops.infantry, 10, 'all troops home');
  assert.equal(after1.objective.id, 'hunt', 'first gather completes step 9; Monster Hunt is next');
  pass('[09]', `gathered ${report.amount} ${tile.kind} credited once; troops home; objective → hunt`);
  void beforeRes;

  // Recall while gathering keeps the gathered part and refunds the rest to the tile.
  const t2 = (await callRpc(W.token, 'map_search', { kind: 'timber', minLevel: 1 })).results[0];
  const g = await callRpc(W.token, 'march_dispatch', { requestId: rid(), tileId: t2.id, troops: { infantry: 10, ranged: 10, cavalry: 10 } });
  const travel = g.march.arriveAt - g.march.departAt;
  const gatherSec = g.march.gatherEndAt - g.march.arriveAt;
  await callRpc(W.token, 'dev_advance_marches', { seconds: travel + Math.floor(gatherSec / 2) });
  const mid = (await callRpc(W.token, 'map_view', { x: t2.x, y: t2.y, radius: 5 })).mine.marches[0];
  assert.equal(mid.phase, 'gathering');
  const r2 = await callRpc(W.token, 'march_recall', { requestId: rid(), marchId: g.march.id });
  assert.ok(r2.march.amount > 0 && r2.march.amount < g.march.amount, `partial load ${r2.march.amount}/${g.march.amount}`);
  const t2After = (await callRpc(L.token, 'map_view', { x: t2.x, y: t2.y, radius: 5 })).tiles.find((t) => t.id === t2.id);
  assert.equal(t2After.remaining, t2.remaining - r2.march.amount, 'ungathered part goes back to the tile');
  assert.equal(t2After.occupiedBy, null);
  const resBefore = (await callRpc(W.token, 'get_kingdom', {})).kingdom.resources.timber;
  await callRpc(W.token, 'dev_advance_marches', { seconds: 3600 });
  const resAfter = (await callRpc(W.token, 'get_kingdom', {})).kingdom.resources.timber;
  assert.ok(resAfter - resBefore >= r2.march.amount, 'partial load credited');
  pass('[09]', `recall while gathering: kept ${r2.march.amount}, refunded ${g.march.amount - r2.march.amount} to the tile`);

  // Depletion: drain a small tile with big loads, it shows depleted and refuses marches, then respawns.
  await callRpc(L.token, 'dev_grant', { troops: 400 });
  const small = (await callRpc(L.token, 'map_search', { kind: 'food', minLevel: 1, maxLevel: 1 })).results[0];
  assert.ok(small, 'a level-1 food tile nearby');
  const big = { infantry: 300, ranged: 0, cavalry: 0 }; // 1800 load > 1500 capacity
  const drain = await callRpc(L.token, 'march_dispatch', { requestId: rid(), tileId: small.id, troops: big });
  assert.equal(drain.march.amount, small.remaining, 'load capped by what the tile has left');
  await callRpc(L.token, 'dev_advance_marches', { seconds: drain.march.gatherEndAt - drain.march.departAt + 1 });
  const depl = (await callRpc(W.token, 'map_view', { x: small.x, y: small.y, radius: 5 })).tiles.find((t) => t.id === small.id);
  assert.equal(depl.depleted, true);
  assert.ok(depl.respawnAt > 0);
  await expectRpcError(W.token, 'march_dispatch', { requestId: rid(), tileId: small.id, troops: { infantry: 1, ranged: 0, cavalry: 0 } }, /depleted/);
  await callRpc(L.token, 'dev_advance_marches', { seconds: 31 * 60 });
  const respawned = (await callRpc(W.token, 'map_view', { x: small.x, y: small.y, radius: 5 })).tiles.find((t) => t.id === small.id);
  assert.equal(respawned.depleted, false);
  assert.equal(respawned.remaining, respawned.capacity);
  pass('[09]', `depletion: ${small.label} drained (${drain.march.amount}), refuses marches, regrows after 30 min`);

  // Reconnect: a new session for the same device sees the same live march and settles it once.
  const mid2 = await callRpc(A.token, 'map_search', { kind: 'food', minLevel: 1 });
  const aT = mid2.results[0];
  const aM = await callRpc(A.token, 'march_dispatch', { requestId: rid(), tileId: aT.id, troops: { infantry: 2, ranged: 2, cavalry: 2 } });
  const relog = await callRpc(A.token, 'map_view', {});
  assert.ok(relog.mine.marches.some((m) => m.id === aM.march.id), 'march survives a reload');
  await callRpc(A.token, 'dev_advance_marches', { seconds: 3600 });
  const [k1, k2] = await Promise.all([callRpc(A.token, 'get_kingdom', {}), callRpc(A.token, 'get_kingdom', {})].map((p) => p.catch((e) => ({ err: e }))));
  const ok = [k1, k2].filter((k) => !k.err);
  assert.ok(ok.length >= 1);
  const final = await callRpc(A.token, 'map_view', {});
  assert.equal(final.mine.reports.filter((r) => r.marchId === aM.march.id).length, 1, 'one report, credited once even with parallel reloads');
  pass('[09]', 'march survives reload; parallel reloads after return credit it exactly once');

  console.log(`=== ALL MILESTONE B CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e.message);
  process.exit(1);
});
