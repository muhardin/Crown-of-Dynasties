// Package 42, second set: Royal Highways, Buff Shrines and Neutral Tribes. Resets map tactics at the end.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [42b] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const guild = async (p, name) => (await call(p, 'guild_create', { name: `${name} ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 42b (highways, shrines, neutral tribes) ===');
  const [A, B] = await Promise.all([player('p42ba', 'germany'), player('p42bb', 'china')]);
  try {
    await call(A, 'dev_tactics', { reset: true });

    // --- Royal Highways: the road between the passes is 30% faster; a route inside one ring has none.
    const cross = await call(A, 'dev_tactics', { route: { from: { x: 300, y: 560 }, to: { x: 300, y: 330 } } });
    assert.ok(cross.path.length >= 4, JSON.stringify(cross.path));
    assert.ok(cross.highway.roadPercent > 0 && cross.highway.factor < 1, JSON.stringify(cross.highway));
    const local = await call(A, 'dev_tactics', { route: { from: { x: 300, y: 560 }, to: { x: 320, y: 560 } } });
    assert.equal(local.highway.factor, 1);
    pass(`Royal Highways: ${cross.highway.roadPercent}% of a route to the inner ring is on the road (travel ×${cross.highway.factor.toFixed(3)}); a local route has none`);

    // --- Shrines: spirits guard 150,000; a stronger strike takes it for the Guild for 8 hours.
    let v = await call(A, 'shrine', {});
    assert.equal(v.shrines.length, 2);
    assert.ok(v.shrines.every((s) => s.guard === 150000 && !s.tag));
    await call(A, 'dev_grant', { troops: 20000, food: 200000 });
    await refuse(A, 'shrine', { requestId: rid(), shrineId: 'shrine_wisdom', troops: { infantry: 100 } }, /Join a Guild/);
    const ga = await guild(A, 'Sage Order');
    const weak = await call(A, 'shrine', { requestId: rid(), shrineId: 'shrine_wisdom', troops: { infantry: 50 } });
    assert.equal(weak.result.taken, false);
    const strong = await call(A, 'shrine', { requestId: rid(), shrineId: 'shrine_wisdom', troops: { infantry: 15000 } });
    assert.equal(strong.result.taken, true, JSON.stringify(strong.result));
    assert.ok(strong.shrines.find((s) => s.id === 'shrine_wisdom').mine);
    await refuse(A, 'shrine', { requestId: rid(), shrineId: 'shrine_wisdom', troops: { infantry: 100 } }, /already holds/);
    const k = (await call(A, 'get_kingdom', {})).kingdom;
    assert.ok(k.shrineBuffs && k.shrineBuffs.shrine_wisdom > Date.now() / 1000, 'the castle carries the shrine buff');
    // Another Guild must beat the holder's winning strike.
    await guild(B, 'Tiger Banner');
    await call(B, 'dev_grant', { troops: 500 });
    const fail = await call(B, 'shrine', { requestId: rid(), shrineId: 'shrine_wisdom', troops: { infantry: 400 } });
    assert.equal(fail.result.taken, false);
    assert.equal(fail.result.guard, strong.result.power);
    const ov = (await call(B, 'map_view', { x: 300, y: 300, radius: 10 })).overlays.tactics;
    assert.equal(ov.shrines.find((s) => s.id === 'shrine_wisdom').tag, ga.tag);
    pass(`Shrines: a weak strike fails against the spirits, ${strong.result.power.toLocaleString()} power takes the Shrine of Wisdom; another Guild must beat that guard`);

    // --- Neutral Tribes: hidden villages, a rumor per village, found once by scouting near them.
    let tv = await call(A, 'tribe_scout', {});
    assert.equal(tv.tribes.total, 6);
    assert.equal(tv.tribes.found.length, 0);
    assert.equal(tv.tribes.rumors.length, 6);
    await refuse(A, 'tribe_scout', { requestId: rid(), x: 999, y: 0 }, /Choose a spot/);
    const empty = await call(A, 'tribe_scout', { requestId: rid(), x: 300, y: 300 });
    assert.equal(empty.result.found, null);
    const tribes = (await call(A, 'dev_tactics', { revealTribes: true })).tribes;
    const troopsTribe = tribes.find((t) => t.kind === 'troops');
    const inf0 = (await call(A, 'get_kingdom', {})).kingdom.troops.infantry;
    const hit = await call(A, 'tribe_scout', { requestId: rid(), x: troopsTribe.x + 5, y: troopsTribe.y });
    assert.equal(hit.result.found.id, troopsTribe.id);
    assert.equal(hit.kingdom.troops.infantry - inf0, 1200);
    const again = await call(A, 'tribe_scout', { requestId: rid(), x: troopsTribe.x, y: troopsTribe.y });
    assert.equal(again.result.found, null, 'found once');
    assert.equal(again.tribes.found.length, 1);
    assert.equal(again.scoutsLeft, 7);
    const ovA = (await call(A, 'map_view', { x: 300, y: 300, radius: 10 })).overlays.tactics;
    assert.equal(ovA.tribes.length, 1);
    const ovB = (await call(B, 'map_view', { x: 300, y: 300, radius: 10 })).overlays.tactics;
    assert.equal(ovB.tribes.length, 0, 'villages stay hidden from players who have not found them');
    pass(`Neutral Tribes: 6 hidden villages with rumors; the ${troopsTribe.name} gave 1,200 Infantry once; only the finder sees it`);
  } finally {
    await call(A, 'dev_tactics', { reset: true }).catch(() => {});
  }
  console.log(`=== package 42b passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
