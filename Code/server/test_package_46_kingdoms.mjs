// Package 46 (part): Kingdom overflow. When the open Kingdom is full, sign-ups go to the next
// Kingdom, which has its own map, Guilds, PvP targets, leaderboards and Chronicle.
// The test sets a castle cap with the GM tool and puts the registry back at the end.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [46] ${msg}`);
// Setting up a player takes ~45 s (siege and campaign), longer than a local session lasts, so each
// call signs the player in again first.
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 46 (Kingdom overflow) ===');
  const GM = await player('k46gm', 'indonesia');
  await call(GM, 'dev_make_moderator', {});
  await refuse(await player('k46x', 'malaysia'), 'gm_kingdoms', {}, /Only GMs/);

  const before = await call(GM, 'gm_kingdoms', {});
  const open = before.open;
  // A new Kingdom opens after the highest one ever opened (merged Kingdoms are skipped).
  const merged = before.merged || {};
  let next = Math.max(open, ...before.kingdoms.map((k) => k.realm), ...Object.keys(merged).map(Number)) + 1;
  while (merged[String(next)]) next++;
  try {
    // --- A castle cap fills the open Kingdom; the next sign-up opens the next Kingdom.
    const here = before.kingdoms.find((k) => k.realm === open).castles;
    await call(GM, 'gm_kingdoms', { cap: here + 2, reason: 'package 46 test' });
    const [P1, P2] = await Promise.all([player('k46a', 'indonesia'), player('k46b', 'malaysia')]);
    const P3 = await player('k46c', 'japan');
    const [k1, k2, k3] = await Promise.all([P1, P2, P3].map(kingdom));
    assert.equal(k1.realm, open, 'first sign-up joins the open Kingdom');
    assert.equal(k2.realm, open, 'second sign-up fills it to the cap');
    assert.equal(k3.realm, next, 'the next sign-up goes to the next Kingdom');
    const reg = await call(GM, 'gm_kingdoms', {});
    assert.equal(reg.open, next, 'the next Kingdom is now open');
    assert.ok(reg.kingdoms.find((k) => k.realm === next).castles >= 1);
    pass(`cap ${here + 2} reached in Kingdom ${open}: the third sign-up opened Kingdom ${next}`);

    // --- Simultaneous sign-ups in the new Kingdom stay apart.
    const many = await Promise.all([...Array(8)].map((_, i) => player(`k46m${i}`, i % 2 ? 'germany' : 'china')));
    const ks = await Promise.all(many.map(kingdom));
    assert.ok(ks.every((k) => k.realm === next), 'all go to the open Kingdom');
    const pts = ks.map((k) => k.coords).concat([k3.coords]);
    let gap = 1e9;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) gap = Math.min(gap, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    assert.ok(gap >= 5, `castles stay at least 5 apart (closest ${gap.toFixed(2)})`);
    pass(`8 simultaneous sign-ups all in Kingdom ${next}, at least 5 apart`);

    // --- Each Kingdom sees only its own castles, on the same coordinates.
    const v3 = await call(P3, 'map_view', { radius: 20 });
    assert.ok(v3.castles.some((c) => c.mine), 'my castle is on my map');
    const v1At3 = await call(P1, 'map_view', { x: k3.coords.x, y: k3.coords.y, radius: 20 });
    assert.ok(!v1At3.castles.some((c) => c.ownerUserId === k3.userId), 'another Kingdom\'s castle is not on my map');
    const v3At1 = await call(P3, 'map_view', { x: k1.coords.x, y: k1.coords.y, radius: 20 });
    assert.ok(!v3At1.castles.some((c) => c.ownerUserId === k1.userId));
    const w3 = await call(P3, 'get_world_map', {});
    assert.ok(w3.tiles.some((t) => t.ownerUserId === k3.userId) && !w3.tiles.some((t) => t.ownerUserId === k1.userId));
    pass('map_view and get_world_map show only the caller\'s Kingdom');

    // --- No PvP, Guilds or rankings across Kingdoms.
    await refuse(P3, 'pvp_dispatch', { kind: 'scout', targetUserId: k1.userId, troops: { infantry: 1 } }, /another Kingdom/);
    await call(P1, 'dev_grant', { gold: 3000 });
    const tag = randTag();
    const g = (await call(P1, 'guild_create', { name: `Border ${Date.now().toString(36)}`, tag, joinPolicy: 'open' })).created;
    await refuse(P3, 'guild_join', { guildId: g.id }, /another Kingdom/);
    const list3 = (await call(P3, 'guild_list', {})).guilds;
    assert.ok(!list3.some((x) => x.id === g.id), 'the Guild list shows this Kingdom\'s Guilds only');
    await call(P2, 'guild_join', { guildId: g.id });
    const b1 = (await call(P1, 'leaderboards', {})).boards.find((b) => b.id === 'might');
    const b3 = (await call(P3, 'leaderboards', {})).boards.find((b) => b.id === 'might');
    assert.ok(!b1.top.some((r) => r.ownerId === k3.userId), 'the new Kingdom\'s players are not ranked in the old one');
    assert.ok(b3.mine && b3.mine.ownerId === k3.userId, 'my Might is ranked in my Kingdom');
    assert.ok(!b3.top.some((r) => r.ownerId === k1.userId), 'another Kingdom\'s players are not ranked in mine');
    pass('no PvP, Guild joining or leaderboard rows across Kingdoms; same-Kingdom Guilds still work');
  } catch (e) {
    console.error('[FAIL] (before cleanup)', e.message);
    throw e;
  } finally {
    await call(GM, 'gm_kingdoms', { cap: 0, open, reason: 'package 46 test cleanup' });
  }
  const reset = await call(GM, 'gm_kingdoms', {});
  assert.equal(reset.open, open);
  assert.equal(reset.cap, 0);
  pass(`registry restored (open Kingdom ${open}, no cap)`);
  console.log(`=== ALL PACKAGE 46 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
