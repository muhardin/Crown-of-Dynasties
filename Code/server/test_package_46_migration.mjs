// Package 46 (part): Border Charter migration, Kingdom merge and rollback, a Fortress War per
// Kingdom, and account links. Opens a fresh Kingdom for the test and puts the registry back.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [46] ${msg}`);
// Setting up a player takes ~45 s, longer than a local session lasts: sign in again before each call.
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const DEFAULT_RULES = { maxMight: 5000000, minDaysInKingdom: 7, cooldownDays: 30 };

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 46 (migration, merge, rollback) ===');
  const GM = await player('m46gm', 'indonesia');
  await call(GM, 'dev_make_moderator', {});
  const before = await call(GM, 'gm_kingdoms', {});
  const home = (await kingdom(GM)).realm;
  const N = Math.max(...before.kingdoms.map((k) => k.realm)) + 1;
  try {
    // --- A fresh Kingdom N for this test.
    await call(GM, 'gm_kingdoms', { open: N, reason: 'package 46 migration test' });
    const [A, B, C] = await Promise.all([player('m46a', 'indonesia'), player('m46b', 'malaysia'), player('m46c', 'china')]);
    await call(GM, 'gm_kingdoms', { open: before.open, reason: 'package 46 migration test: new players back to the old Kingdom' });
    for (const p of [A, B, C]) assert.equal((await kingdom(p)).realm, N);
    pass(`fresh Kingdom ${N} with three lords; new players go to Kingdom ${before.open} again`);

    // --- Border Charter: needed, limited, and it moves the castle.
    let info = await call(A, 'kingdom_info', {});
    let row = info.kingdoms.find((k) => k.realm === home);
    assert.equal(info.realm, N);
    assert.ok(!row.canMove && /Border Charter|days/.test(row.reason), `refused without a charter or before 7 days (${row.reason})`);
    await call(GM, 'gm_kingdoms', { migration: { minDaysInKingdom: 0, cooldownDays: 30 }, reason: 'test' });
    await refuse(A, 'kingdom_migrate', { realm: home, requestId: rid() }, /Border Charter/);
    await call(A, 'dev_grant', { items: { item_border_charter: 2 } });
    info = await call(A, 'kingdom_info', {});
    assert.equal(info.charters, 2);
    assert.ok(info.kingdoms.find((k) => k.realm === home).canMove);
    const req = rid();
    const moved = await call(A, 'kingdom_migrate', { realm: home, requestId: req });
    assert.equal(moved.moved.from, N);
    assert.equal(moved.moved.to, home);
    const again = await call(A, 'kingdom_migrate', { realm: home, requestId: req });
    assert.deepEqual(again.moved, moved.moved, 'a repeated request answers the same and spends one charter');
    const ka = await kingdom(A);
    assert.equal(ka.realm, home);
    assert.equal(ka.inventory.item_border_charter, 1);
    const va = await call(A, 'map_view', { radius: 10 });
    assert.ok(va.castles.some((c) => c.mine), 'my castle stands in the new Kingdom');
    const vb = await call(B, 'map_view', { x: ka.coords.x, y: ka.coords.y, radius: 10 });
    assert.ok(!vb.castles.some((c) => c.ownerUserId === ka.userId), 'and is gone from the old one');
    await refuse(A, 'kingdom_migrate', { realm: N, requestId: rid() }, /move again/);
    await call(GM, 'gm_kingdoms', { migration: { maxMight: 1 }, reason: 'test' });
    await call(C, 'dev_grant', { items: { item_border_charter: 1 } });
    await refuse(C, 'kingdom_migrate', { realm: home, requestId: rid() }, /Might can move/);
    await call(GM, 'gm_kingdoms', { migration: DEFAULT_RULES, reason: 'test: defaults back' });
    pass('Border Charter: needs a charter, respects Might and cooldown limits, moves the castle once per request');

    // --- Guild members must leave first; each Kingdom has its own Fortress War.
    await call(B, 'dev_grant', { gold: 3000, items: { item_border_charter: 1 } });
    const tag = randTag();
    const g = (await call(B, 'guild_create', { name: `Frontier ${Date.now().toString(36)}`, tag, joinPolicy: 'open' })).created;
    await call(GM, 'gm_kingdoms', { migration: { minDaysInKingdom: 0 }, reason: 'test' });
    await refuse(B, 'kingdom_migrate', { realm: home, requestId: rid() }, /Leave your Guild/);
    await call(C, 'dev_front', { schedule: true, startIn: 600, duration: 600 });
    const fc = (await call(C, 'front_view', { kind: 'fortress' })).front;
    const fg = (await call(GM, 'front_view', { kind: 'fortress' })).front;
    assert.ok(fc && fc.id && fc.id.indexOf('fortress_dev_') === 0, 'Kingdom N has the Fortress War its lord scheduled');
    assert.ok(!fg || fg.id !== fc.id, 'another Kingdom does not see it');
    pass('Guild members cannot move; the Fortress War is per Kingdom');

    // --- Merge Kingdom N into the home Kingdom, then roll it back.
    const dry = await call(GM, 'gm_kingdom_merge', { from: N, into: home, dryRun: true });
    assert.equal(dry.castles, 2, 'dry run counts what would move');
    const bBefore = (await kingdom(B)).coords;
    const m = await call(GM, 'gm_kingdom_merge', { from: N, into: home, reason: 'package 46 test' });
    assert.ok(m.done && m.movedTotal === 2 && m.remaining === 0, JSON.stringify(m));
    const kb = await kingdom(B);
    assert.equal(kb.realm, home);
    assert.equal((await kingdom(C)).realm, home);
    const listB = (await call(B, 'guild_list', { query: tag })).guilds;
    assert.ok(listB.some((x) => x.id === g.id), 'the Guild came along');
    await call(C, 'guild_join', { guildId: g.id }); // same Kingdom now, so C may join
    await call(C, 'guild_leave', {});
    let reg = await call(GM, 'gm_kingdoms', {});
    assert.equal(reg.merged[String(N)], home);
    info = await call(C, 'kingdom_info', {});
    assert.ok(!info.kingdoms.some((k) => k.realm === N), 'a merged Kingdom is no longer listed');
    pass(`merge: Kingdom ${N}'s castles and Guild joined Kingdom ${home}`);

    const rb = await call(GM, 'gm_kingdom_merge_rollback', { from: N, into: home });
    assert.ok(rb.rolledBack && rb.restored === 2, JSON.stringify(rb));
    const kb2 = await kingdom(B);
    assert.equal(kb2.realm, N);
    assert.deepEqual(kb2.coords, bBefore, 'the castle is back on its old spot');
    assert.equal((await kingdom(C)).realm, N);
    assert.ok((await call(B, 'guild_list', { query: tag })).guilds.some((x) => x.id === g.id), 'the Guild went back too');
    await refuse(A, 'guild_join', { guildId: g.id }, /another Kingdom/);
    reg = await call(GM, 'gm_kingdoms', {});
    assert.ok(!reg.merged[String(N)], 'Kingdom N is its own again');
    pass('rollback: castles back on their old spots, Guild back, Kingdom reopened');

    // --- Cross-save: the account knows its sign-in methods.
    const links = await call(A, 'account_links', {});
    assert.ok(links.devices >= 1 && links.platforms.includes('phone') && links.steam === false, JSON.stringify(links));
    pass('account_links lists the phone sign-in; Steam is not linked');
  } finally {
    await call(GM, 'gm_kingdoms', { open: before.open, cap: before.cap, migration: DEFAULT_RULES, reason: 'package 46 migration test cleanup' });
  }
  const reset = await call(GM, 'gm_kingdoms', {});
  assert.equal(reset.open, before.open);
  pass(`registry restored (open Kingdom ${before.open}, default migration limits)`);
  console.log(`=== ALL PACKAGE 46 MIGRATION CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
