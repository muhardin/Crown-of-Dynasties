// Package 56: Outer Sanctums in the Throne War, the King's Heritage Blessing and Royal Reward Chests (royal_realm.ts).
// Run against a local Nakama started with COD_DEV_TOOLS=true. The war is one shared document: this
// suite resets it with dev_throne_schedule and puts the GM switches back at the end.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [56] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => retrying((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const hub = async (p) => (await call(p, 'event_hub', {})).war;
const advance = (p, seconds) => call(p, 'dev_throne_advance', { seconds });
const march = (p, troops, target) => call(p, 'throne_march', { requestId: rid(), troops, target });
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const sanctum = (w, id) => w.sanctums.find((s) => s.id === id);

const mod = {};
vm.createContext(mod);
vm.runInContext(fs.readFileSync(new URL('./data/modules/index.js', import.meta.url), 'utf8'), mod);

async function guildOf(leader, member, name) {
  const g = (await call(leader, 'guild_create', { name: `${name} ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
  await call(member, 'guild_join', { guildId: g.id });
  return g;
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 56 (Outer Sanctums, King\'s Blessing, Royal Reward Chests) ===');
  const [LA, MA, LB, MB, X, GM] = await Promise.all([player('k56la', 'indonesia'), player('k56ma', 'indonesia'), player('k56lb', 'malaysia'), player('k56mb', 'malaysia'), player('k56x', 'china'), player('k56gm', 'japan')]);
  await call(GM, 'dev_make_moderator', {});
  const before = (await call(GM, 'gm_expansion', {})).flags;
  try {
    await Promise.all([LA, MA, LB, MB].map((p) => call(p, 'dev_grant', { gold: 2000, troops: 400 })));
    const gA = await guildOf(LA, MA, 'Sanctum A');
    const gB = await guildOf(LB, MB, 'Sanctum B');
    await call(LA, 'dev_throne_schedule', { startIn: 600, duration: 600, travelSec: 10 });
    await call(LA, 'throne_register', { requestId: rid() });
    await call(LB, 'throne_register', { requestId: rid() });

    // --- Four Sanctums on the Guild Zones ring, shown in the Event Hub and on the map.
    let w = await hub(MA);
    assert.equal(w.sanctums.length, 4);
    assert.deepEqual(w.sanctums.map((s) => s.name), ['North Sanctum', 'East Sanctum', 'South Sanctum', 'West Sanctum']);
    assert.ok(w.sanctums.every((s) => s.holderTag === '' && s.garrison === 0 && s.travelSec > 0));
    assert.match(w.sanctumRule, /half a point/);
    const mv = await call(X, 'map_view', {});
    assert.equal(mv.map.wonder.sanctums.length, 4);
    const north = mv.map.wonder.sanctums.find((s) => s.id === 'sanctum_north');
    assert.equal(north.x, mv.map.wonder.x);
    assert.equal(mv.map.wonder.y - north.y, 115);
    pass('Event Hub and map list the North, East, South and West Sanctums, 115 from the Wonder, all empty');

    // --- Marching on a Sanctum: occupy, score half, lose it to a stronger march, withdraw.
    await advance(LA, 600);
    await refuse(MA, 'throne_march', { troops: { infantry: 10 }, target: 'sanctum_middle' }, /Wonder or one of the four Outer Sanctums/);
    const m1 = await march(MA, { infantry: 50, ranged: 0, cavalry: 0 }, 'sanctum_north');
    assert.equal(m1.march.targetId, 'sanctum_north');
    assert.equal(m1.march.targetName, 'North Sanctum');
    await march(LA, { infantry: 50, ranged: 0, cavalry: 0 });
    await advance(LA, 10);
    w = await hub(MA);
    assert.equal(sanctum(w, 'sanctum_north').holderGuildId, gA.id);
    assert.equal(sanctum(w, 'sanctum_north').myTroops, 50);
    assert.equal(w.holder.guildId, gA.id);
    await advance(LA, 100);
    w = await hub(LA);
    const sA = w.guilds.find((g) => g.guildId === gA.id).score;
    assert.ok(sA >= 148 && sA <= 160, `Wonder 1 a second plus the Sanctum half a second (${sA})`);
    pass(`A holds the Wonder and the North Sanctum: ${sA} points after 100 seconds of holding both (Wonder 100, Sanctum 50)`);

    await march(LB, { infantry: 300, ranged: 0, cavalry: 0 }, 'sanctum_north');
    await advance(LB, 10);
    w = await hub(LB);
    assert.equal(sanctum(w, 'sanctum_north').holderGuildId, gB.id);
    const ma = (await call(MA, 'pvp_status', {})).pvp.marches.find((m) => m.kind === 'wonder');
    assert.equal(ma.outcome, 'driven out');
    assert.ok(ma.wounded.infantry > 0);
    assert.ok(w.log.some((l) => /took the North Sanctum from/.test(l.text)));
    await march(MB, { infantry: 100, ranged: 0, cavalry: 0 }, 'sanctum_east');
    await advance(MB, 10);
    const bBefore = (await hub(MB)).guilds.find((g) => g.guildId === gB.id).score;
    await advance(MB, 40);
    w = await hub(MB);
    const bGain = w.guilds.find((g) => g.guildId === gB.id).score - bBefore;
    assert.ok(bGain >= 38 && bGain <= 42, `two Sanctums score a point a second together (${bGain})`);
    await call(MB, 'throne_withdraw', { requestId: rid() });
    w = await hub(MB);
    assert.equal(sanctum(w, 'sanctum_east').holderGuildId, '');
    assert.ok(w.log.some((l) => /left the East Sanctum empty/.test(l.text)));
    pass('B took the North Sanctum (A driven out, wounded), held two Sanctums for a point a second, then left the East Sanctum empty');

    // --- Close: every Sanctum garrison comes home; A wins on points.
    await advance(LA, w.battleEndAt - w.now + 5);
    w = await hub(LA);
    assert.equal(w.phase !== 'battle', true);
    assert.equal(w.winner.guildId, gA.id, JSON.stringify(w.winner));
    assert.ok(w.sanctums.every((s) => s.garrison === 0));
    const lb = (await call(LB, 'pvp_status', {})).pvp.marches.find((m) => m.kind === 'wonder' && m.targetId === 'sanctum_north');
    assert.ok(lb.status === 'returning' || lb.status === 'done', lb.status);
    pass(`the war closed: [${w.winner.tag}] won (${w.winner.reason}); the Sanctum garrisons are marching home`);

    // --- King's Heritage Blessing: off until the GM turns it on, then Indonesia's for everyone.
    await call(GM, 'gm_expansion', { flags: Object.assign({}, before, { blessings: false }), reason: 'package 56 suite: blessings off' });
    let rr = await call(X, 'royal_realm', {});
    assert.equal(rr.blessing.on, false);
    assert.equal(rr.blessing.active, null);
    assert.equal(rr.blessing.all.length, 9);
    await call(GM, 'gm_expansion', { flags: Object.assign({}, before, { blessings: true }), reason: 'package 56 suite' });
    rr = await call(X, 'royal_realm', {});
    assert.equal(rr.blessing.on, true);
    assert.equal(rr.blessing.active.nation, 'indonesia');
    assert.equal(rr.blessing.active.name, 'Maritime Blessing');
    assert.equal(rr.king.name.length > 0, true);
    const xk = await kingdom(X);
    assert.equal(xk.blessing.pct.march, 10);
    assert.equal(xk.blessing.pct.gather, 15);
    pass(`the GM switch turns the King's Heritage Blessing on: ${rr.blessing.active.name} (${rr.blessing.active.effect}) for a Chinese lord too`);

    // Blessing effects on the server functions.
    const ms = { blessing: { pct: { gold: 10, garrison: 10 } }, buildings: { farm: { level: 2 }, lumberMill: { level: 1 } } };
    assert.equal(mod.blessingPercent(ms, 'gold'), 10);
    assert.equal(mod.blessingPercent(ms, 'march'), 0);
    const jp = { blessing: { pct: { infantry: 10, training: 10 } } };
    assert.equal(Math.round(mod.blessingAttackFactor(jp, { infantry: 50, ranged: 50, cavalry: 0 }) * 1000), 1050);
    assert.equal(mod.blessingAttackFactor({ blessing: null }, { infantry: 50, ranged: 0, cavalry: 0 }), 1);
    assert.equal(mod.blessingNation({ settled: false, winner: null, last: { winner: { guildId: 'g', nation: 'japan' } } }), 'japan');
    assert.equal(mod.blessingNation({ settled: true, winner: { guildId: '', nation: '' }, last: { winner: { guildId: 'g', nation: 'japan' } } }), 'japan');
    assert.equal(mod.blessingNation({ settled: true, winner: { guildId: 'h', nation: 'germany' }, last: null }), 'germany');
    pass('Bushido adds 5% to a half-Infantry march; a war with no winner keeps the last winner\'s blessing');

    // --- Royal Reward Chests: the King gives five, one per fighter.
    await call(LA, 'dev_royal', { clear: true }).catch(() => {});
    rr = await call(LA, 'royal_realm', {});
    assert.equal(rr.king.me, true, JSON.stringify(rr.king));
    assert.equal(rr.chests.left, 5);
    const names = rr.chests.candidates.map((c) => c.userId);
    assert.ok(names.includes(MA.userId) && names.includes(LB.userId) && names.includes(MB.userId) && !names.includes(LA.userId), JSON.stringify(rr.chests.candidates));
    await refuse(LB, 'royal_realm', { chestTo: MB.userId, requestId: rid() }, /Only the King/);
    await refuse(LA, 'royal_realm', { chestTo: X.userId, requestId: rid() }, /fought in your Throne War/);
    await refuse(LA, 'royal_realm', { chestTo: LA.userId, requestId: rid() }, /to others/);
    const maBefore = (await kingdom(MA)).resources;
    const req = rid();
    const g1 = await call(LA, 'royal_realm', { chestTo: MA.userId, requestId: req });
    assert.equal(g1.chests.left, 4);
    assert.equal(g1.gave.contents.gems, 20);
    const again = await call(LA, 'royal_realm', { chestTo: MA.userId, requestId: req });
    assert.equal(again.gave.name, g1.gave.name, 'a replay returns the same gift');
    const maAfter = await kingdom(MA);
    assert.equal(maAfter.resources.gems - maBefore.gems, 20);
    assert.ok(maAfter.resources.gold - maBefore.gold >= 2000);
    assert.match(JSON.stringify(await call(MA, 'mail_list', {})), /Royal Reward Chest/);
    await refuse(LA, 'royal_realm', { chestTo: MA.userId, requestId: rid() }, /already has a chest/);
    rr = await call(LA, 'royal_realm', {});
    assert.equal(rr.chests.given.length, 1);
    assert.equal(rr.chests.candidates.find((c) => c.userId === MA.userId).given, true);
    pass('the King gave a Royal Reward Chest (2,000 Gold, 5,000 Food and Timber, 20 Gems) once; others and outsiders are refused');
  } finally {
    await call(GM, 'gm_expansion', { flags: before, reason: 'package 56 suite cleanup' });
  }
  console.log(`=== ALL PACKAGE 56 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
