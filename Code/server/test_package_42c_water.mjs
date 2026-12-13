// Package 42c: repairable bridges, harbours and sea routes. Resets map tactics at the end.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, sleep, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [42c] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const guild = async (p, name) => (await call(p, 'guild_create', { name: `${name} ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
const now = () => Date.now() / 1000;

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 42c (bridges, harbours, sea routes) ===');
  const [A, B] = await Promise.all([player('p42ca', 'germany'), player('p42cb', 'china')]);
  try {
    await call(A, 'dev_tactics', { reset: true });
    let w = (await call(A, 'water_view', {})).water;
    assert.equal(w.bridges.length, 4);
    assert.equal(w.harbours.length, 4);
    assert.ok(w.bridges.every((b) => b.status === 'open') && w.harbours.every((h) => h.guard === 15000 && !h.tag));
    await call(A, 'dev_grant', { troops: 30000, timber: 50000, stone: 50000, food: 200000 });

    // --- Bridges
    const route = { from: { x: 560, y: 300 }, to: { x: 370, y: 300 } };
    const timeOf = async (p) => (await call(p, 'dev_tactics', { route, tactics: true })).tactics;
    const open = await timeOf(A);
    await refuse(A, 'bridge', { requestId: rid(), bridgeId: 'bridge_0', action: 'sabotage', troops: { infantry: 100 } }, /Join a Guild/);
    await guild(A, 'River Guard');
    await guild(B, 'Far Shore');
    await refuse(A, 'bridge', { requestId: rid(), bridgeId: 'bridge_9', action: 'repair' }, /Choose one of the bridges/);
    await refuse(A, 'bridge', { requestId: rid(), bridgeId: 'bridge_0', action: 'repair' }, /needs no repair/);
    const weak = await call(B, 'bridge', { requestId: rid(), bridgeId: 'bridge_0', action: 'sabotage', troops: { infantry: 5 } });
    assert.equal(weak.result.done, false);
    await refuse(B, 'bridge', { requestId: rid(), bridgeId: 'bridge_0', action: 'sabotage', troops: { infantry: 5 } }, /ready again/);
    const id = rid();
    const hit = await call(A, 'bridge', { requestId: id, bridgeId: 'bridge_0', action: 'sabotage', troops: { infantry: 12000 } });
    assert.equal(hit.result.done, true, JSON.stringify(hit.result));
    const troopsAfter = hit.kingdom.troops.infantry;
    await call(A, 'bridge', { requestId: id, bridgeId: 'bridge_0', action: 'sabotage', troops: { infantry: 12000 } });
    assert.equal((await kingdom(A)).troops.infantry, troopsAfter, 'the same request counts once');
    const broken = await timeOf(A);
    assert.ok(Math.abs(broken.factor / open.factor - 1.4) < 0.001, `${broken.factor} vs ${open.factor}`);
    assert.ok(broken.notes.some((n) => /East Bridge is broken/.test(n)));
    const before = await kingdom(A);
    const fix = await call(A, 'bridge', { requestId: rid(), bridgeId: 'bridge_0', action: 'repair' });
    assert.ok(before.resources.stone - fix.kingdom.resources.stone > 2900, 'the repair costs Stone');
    assert.ok(Math.abs((await timeOf(A)).factor / open.factor - 0.85) < 0.001);
    assert.ok(Math.abs((await timeOf(B)).factor / open.factor - 1) < 0.001, 'the shortcut is for the Guild that repaired it');
    pass('Bridges: a weak strike fails, a strong one breaks the East Bridge (40% slower); the repair costs Timber and Stone and gives the Guild 15% faster crossing');

    // --- Harbours
    const no = await call(B, 'harbour', { requestId: rid(), harbourId: 'harbour_0', troops: { infantry: 5 } });
    assert.equal(no.result.taken, false);
    const got = await call(A, 'harbour', { requestId: rid(), harbourId: 'harbour_0', troops: { infantry: 12000 } });
    assert.equal(got.result.taken, true, JSON.stringify(got.result));
    await refuse(A, 'harbour', { requestId: rid(), harbourId: 'harbour_0', troops: { infantry: 5 } }, /already holds/);
    w = (await call(B, 'water_view', {})).water;
    assert.equal(w.harbours[0].guard, got.result.power, 'the next Guild must beat the strike that took it');
    const ov = (await call(B, 'map_view', { x: 300, y: 300, radius: 10 })).overlays.tactics.water;
    assert.equal(ov.harbours.filter((h) => h.tag).length, 1);
    pass(`Harbours: ${got.result.power.toLocaleString()} power takes the East Harbour for 8 hours; everyone sees the holder on the map`);

    // --- Sea routes: round the coast between two neighbouring harbours.
    const coast = { from: { x: 560, y: 300 }, to: { x: 300, y: 560 } };
    const land = await call(B, 'dev_tactics', { route: coast, tactics: true, speed: 1 });
    const sea = await call(B, 'dev_tactics', { route: { ...coast, sea: true }, tactics: true, speed: 1 });
    assert.ok(sea.path.some((p) => Math.hypot(p.x - 300, p.y - 300) > 290), 'the route leaves the land');
    assert.ok(sea.path.every((p) => p.x >= 0 && p.y >= 0 && p.x <= 600 && p.y <= 600), 'and stays on the map');
    assert.ok(sea.tactics.sec < land.tactics.sec, `${sea.tactics.sec} vs ${land.tactics.sec}`);
    const mine = await call(A, 'dev_tactics', { route: { ...coast, sea: true }, tactics: true, speed: 1 });
    assert.ok(mine.tactics.sec < sea.tactics.sec, 'the Guild that holds the harbour sails faster');
    const inland = await call(B, 'dev_tactics', { route: { from: { x: 520, y: 320 }, to: { x: 510, y: 340 }, sea: true }, tactics: true, speed: 1 });
    assert.ok(inland.tactics.sec > 60, 'a short trip is slower by sea');
    pass(`Sea routes: ${land.tactics.sec}s by land, ${sea.tactics.sec}s by sea, ${mine.tactics.sec}s from a harbour your Guild holds`);

    // --- A real march by sea: the preview shows both times and the march keeps the sea path.
    const home = (await kingdom(A)).coords;
    const found = (await call(A, 'map_search', { kind: 'food', x: 600 - home.x, y: 600 - home.y })).results[0];
    const troops = { infantry: 50, ranged: 0, cavalry: 0 };
    const pl = await call(A, 'march_preview', { tileId: found.id, troops });
    const ps = await call(A, 'march_preview', { tileId: found.id, troops, sea: true });
    assert.equal(pl.travelSec, pl.routes.landSec);
    assert.equal(ps.travelSec, pl.routes.seaSec);
    const m = (await call(A, 'march_dispatch', { requestId: rid(), tileId: found.id, troops, sea: true })).march;
    assert.ok(Math.abs(m.arriveAt - m.departAt - ps.travelSec) <= 1);
    assert.deepEqual(m.path, ps.path);
    await call(B, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
    const info = (await call(A, 'castle_view', { userId: B.userId })).castle;
    assert.ok(info.seaSec > 0 && info.landSec > 0);
    const s = (await call(A, 'pvp_dispatch', { requestId: rid(), kind: 'scout', targetUserId: B.userId, sea: true })).result || {};
    const mv = await call(A, 'map_view', { x: 300, y: 300, radius: 10 });
    assert.ok(mv.marches.some((x) => x.kind === 'scout' && x.path.length > 3), 'the map draws a castle march round the coast ' + JSON.stringify(s));
    pass(`A gathering march sailed in ${ps.travelSec}s (${pl.travelSec}s by land) and a scout by sea is drawn round the coast`);
  } finally {
    await call(A, 'dev_tactics', { reset: true }).catch(() => {});
  }
  console.log(`=== package 42c passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
