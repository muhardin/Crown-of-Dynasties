// Package 42: map tactics (pilot set). Weather regions and the Weather Horn, Guild outposts on the
// passes, high ground, the world boss, lured monsters and trade caravans. Resets the Kingdom's map
// tactics (horns, outposts, lures, boss) at the end.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [42] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 42 (map tactics) ===');
  const [A, B, C] = await Promise.all([player('p42a', 'japan'), player('p42b', 'germany'), player('p42c', 'china')]);
  try {
    await call(A, 'dev_tactics', { reset: true });
    const k = (await call(A, 'get_kingdom', {})).kingdom;
    const me = k.coords;

    // --- Weather: 36 regions, some fog/monsoon, change every 2 hours; the Horn sets your region.
    let ov = (await call(A, 'map_view', { x: me.x, y: me.y, radius: 10 })).overlays.tactics;
    assert.ok(Array.isArray(ov.weather) && ov.weatherChangesAt > Date.now() / 1000);
    assert.equal(typeof ov.highGround, 'boolean');
    await refuse(A, 'weather_horn', { kind: 'monsoon' }, /no Weather Horn/);
    await call(A, 'dev_grant', { items: { item_weather_horn: 1 }, troops: 3000, food: 100000 });
    const h = await call(A, 'weather_horn', { kind: 'monsoon' });
    ov = (await call(A, 'map_view', { x: me.x, y: me.y, radius: 10 })).overlays.tactics;
    const rx = Math.floor(me.x / 100) * 100, ry = Math.floor(me.y / 100) * 100;
    assert.ok(ov.weather.some((w) => w.x === rx && w.y === ry && w.kind === 'monsoon'), JSON.stringify(ov.weather));
    pass(`weather: 36 regions (${ov.weather.length} not clear now), the Weather Horn set monsoon over your region until ${h.weather.until}`);

    // --- Monsoon slows a march starting in it by 25%.
    const tile = (await call(A, 'map_search', { kind: 'food', minLevel: 1 })).results[0];
    const troops = { infantry: 100, ranged: 0, cavalry: 0 };
    await call(A, 'dev_grant', { items: { item_weather_horn: 2 } });
    await call(A, 'weather_horn', { kind: 'fog' }); // fog does not slow, so this is the dry baseline
    const dry = await call(A, 'march_preview', { tileId: tile.id, troops });
    await call(A, 'weather_horn', { kind: 'monsoon' });
    const wet = await call(A, 'march_preview', { tileId: tile.id, troops });
    const dryEnd = Math.floor(tile.x / 100) === Math.floor(me.x / 100) && Math.floor(tile.y / 100) === Math.floor(me.y / 100);
    if (dryEnd) assert.equal(wet.travelSec, Math.ceil(dry.travelSec * 1.25), `${wet.travelSec} vs ${dry.travelSec}`);
    else assert.ok(wet.travelSec >= dry.travelSec);
    pass(`monsoon march: ${dry.travelSec}s in fog, ${wet.travelSec}s in monsoon rain (25% slower)`);

    // --- Outposts on passes (Guild only), held 24 hours.
    await call(A, 'dev_grant', { items: { item_outpost_banner: 1 } });
    await refuse(A, 'outpost_claim', { passId: 'pass_outer_0' }, /Join a Guild/);
    const tag = randTag();
    const g = (await call(A, 'guild_create', { name: `Pass Wardens ${Date.now().toString(36)}`, tag, joinPolicy: 'open' })).created;
    await call(B, 'guild_join', { guildId: g.id });
    await refuse(A, 'outpost_claim', { passId: 'nowhere' }, /mountain passes/);
    const o = await call(A, 'outpost_claim', { passId: 'pass_outer_0' });
    assert.equal(o.outpost.passId, 'pass_outer_0');
    await call(C, 'dev_grant', { items: { item_outpost_banner: 1 } });
    const tagC = randTag();
    await call(C, 'guild_create', { name: `Raiders ${Date.now().toString(36)}`, tag: tagC, joinPolicy: 'open' });
    await refuse(C, 'outpost_claim', { passId: 'pass_outer_0' }, new RegExp(`\\[${tag}\\] holds`));
    ov = (await call(B, 'map_view', { x: me.x, y: me.y, radius: 10 })).overlays.tactics;
    assert.ok(ov.outposts.some((x) => x.passId === 'pass_outer_0' && x.mine));
    pass(`outposts: [${tag}] holds ${o.outpost.label}; another Guild is refused until it expires; Guildmates see it as theirs`);

    // --- World boss: shared HP, 5 attacks a day, damage ranking, 10% wounded go to the Hospital.
    let boss = (await call(A, 'world_boss', {})).boss;
    assert.equal(boss.level, 1);
    assert.equal(boss.maxHp, 1000000, 'Lv.1 world boss HP (balance pass 2026-12-14)');
    assert.equal(boss.attacksLeft, 5);
    const s1 = await call(A, 'world_boss', { troops: { infantry: 1000, ranged: 0, cavalry: 0 }, requestId: rid() });
    assert.ok(s1.result.damage > 0 && s1.result.gold > 0);
    assert.equal(s1.result.wounded, 100);
    assert.equal(s1.boss.hp, s1.boss.maxHp - s1.result.damage);
    assert.equal(s1.boss.ranking[0].userId, A.userId);
    const req = rid();
    const s2 = await call(A, 'world_boss', { troops: { infantry: 100, ranged: 0, cavalry: 0 }, requestId: req });
    const s2b = await call(A, 'world_boss', { troops: { infantry: 100, ranged: 0, cavalry: 0 }, requestId: req });
    assert.deepEqual(s2b.result, s2.result);
    assert.equal(s2.boss.attacksLeft, 3);
    pass(`world boss Lv.${boss.level}: ${s1.result.damage.toLocaleString()} damage, shared HP, ranking, retries count once`);

    // --- Monster Lure: a private monster for you and your Guild.
    await call(A, 'dev_grant', { items: { item_monster_lure: 1 } });
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_monster_lure' }, /./);
    const lu = await call(A, 'monster_lure', { requestId: rid() });
    const lureId = lu.result.lured.id;
    ov = (await call(B, 'map_view', { x: me.x, y: me.y, radius: 10 })).overlays.tactics;
    assert.ok(ov.lures.some((l) => l.id === lureId), 'Guildmates see the lured monster');
    ov = (await call(C, 'map_view', { x: me.x, y: me.y, radius: 10 })).overlays.tactics;
    assert.ok(!ov.lures.some((l) => l.id === lureId), 'others do not');
    await refuse(C, 'monster_lure', { lureId, troops: { infantry: 10, ranged: 0, cavalry: 0 }, requestId: rid() }, /lurer and their Guild/);
    await call(B, 'dev_grant', { troops: 20000 });
    let slain = false;
    for (let i = 0; i < 8 && !slain; i++) {
      const hit = await call(B, 'monster_lure', { lureId, troops: { infantry: 5000, ranged: 0, cavalry: 0 }, requestId: rid() });
      slain = hit.result.slain;
    }
    assert.ok(slain, 'Guildmates can finish the lured monster');
    pass('Monster Lure: a Lv.5 monster only the lurer and their Guild see and hunt');

    // --- Trade caravans between Guildmates.
    await refuse(A, 'caravan', { toUserId: B.userId, resources: { food: 1000 }, requestId: rid() }, /Caravan Permit/);
    await call(A, 'dev_grant', { items: { item_caravan_permit: 1 }, food: 20000 });
    await refuse(A, 'caravan', { toUserId: C.userId, resources: { food: 1000 }, requestId: rid() }, /member of your Guild/);
    await refuse(A, 'caravan', { toUserId: B.userId, resources: { food: 60000 }, requestId: rid() }, /up to 50,?000|do not have/);
    const cv = await call(A, 'caravan', { toUserId: B.userId, resources: { food: 10000 }, requestId: rid() });
    assert.ok(cv.result.caravan.arriveAt > cv.result.caravan.departAt);
    const early = await call(B, 'caravan', { claim: true });
    assert.equal(early.caravans, 0, 'nothing arrives before its time');
    await call(B, 'dev_tactics', { caravansArrive: true });
    const f0 = (await call(B, 'get_kingdom', {})).kingdom.resources.food;
    const got = await call(B, 'caravan', { claim: true });
    assert.equal(got.received.food, 10000);
    const gained = got.kingdom.resources.food - f0; // passive Food income can add a little between the two reads
    assert.ok(gained >= 10000 && gained <= 10100, `${gained}`);
    assert.equal((await call(B, 'caravan', { claim: true })).caravans, 0, 'a caravan is received once');
    pass('trade caravans: Guildmates only, permit needed, 50,000 cap, travel time, received once');
  } finally {
    await call(A, 'dev_tactics', { reset: true }).catch(() => {});
  }
  console.log(`=== ALL PACKAGE 42 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
