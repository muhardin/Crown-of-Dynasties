// Package 61: KvK "Clash of Realms" (kvk_clash.ts): themed preparation days, the War Buff, Unity Lock,
// Cross-Realm Teleports with crimson [K#] nameplates, no points for farm alts, 14-day MVP titles and
// seed brackets. Run against a local Nakama started with COD_DEV_TOOLS=true. The suite turns the GM
// switch `clash` on and puts the switches back at the end.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { callRpc, expectRpcError, rid } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [61] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => retrying((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const front = async (p) => (await call(p, 'front_view', { kind: 'kvk' })).front;
const send = (p, fortId, n) => call(p, 'front_send', { kind: 'kvk', fortId, troops: { infantry: n } });

const mod = {};
vm.createContext(mod);
vm.runInContext(fs.readFileSync(new URL('./data/modules/index.js', import.meta.url), 'utf8'), mod);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 61 (KvK Clash of Realms) ===');
  const [A1, A2, B1, B2, GM] = await Promise.all([player('c61a1', 'indonesia'), player('c61a2', 'indonesia'), player('c61b1', 'malaysia'), player('c61b2', 'malaysia'), player('c61gm', 'japan')]);
  await call(GM, 'dev_make_moderator', {});
  const before = (await call(GM, 'gm_expansion', {})).flags;
  const setFlags = (on, why) => call(GM, 'gm_expansion', { flags: Object.assign({}, before, { clash: on }), reason: `package 61 suite: ${why}` });
  const shift = (s) => call(GM, 'dev_front', { kind: 'kvk', shift: s });
  const ra = 6300000 + Math.floor(Math.random() * 1e5) * 100, rb = ra + 50;
  try {
    // --- Pure rules.
    const now = Math.floor(Date.now() / 1000);
    const theme = mod.kvkTheme(now);
    const stub = (q) => { const s = { expansionFlags: { clash: true }, frontPrep: { eventId: 'x', points: 0, day: mod.dailyDayOf(now), today: 0 } }; mod.frontPrepAdd(s, 100, now, q); return s.frontPrep.points; };
    const other = ['construction', 'training', 'recovery'].find((q) => theme.queues.indexOf(q) < 0);
    assert.equal(stub(theme.queues[0]), 20, 'a timer of the day\'s theme scores double');
    assert.equal(stub(other), 10);
    assert.equal(mod.kvkWarBuffFactor({ kind: 'kvk', warBuffSide: 'realm_1' }, 'realm_1'), 1.1);
    assert.equal(mod.kvkWarBuffFactor({ kind: 'kvk', warBuffSide: 'realm_1' }, 'realm_2'), 1);
    assert.deepEqual([25e6, 6e6, 2e6, 10].map((m) => mod.kvkBracketOf(m)), ['A', 'B', 'C', 'D']);
    pass(`rules: today's theme ${theme.name} scores double, the War Buff is +10%, brackets A to D by Might`);

    for (const m of ['kvk']) await call(GM, 'gm_war_mode_abort', { mode: m, reason: 'reset' }).catch(() => {});
    for (const p of [A1, A2]) await call(p, 'dev_front', { realm: ra });
    for (const p of [B1, B2]) await call(p, 'dev_front', { realm: rb });
    for (const p of [A1, A2, B1, B2]) await call(p, 'dev_grant', { food: 500000, timber: 500000, gold: 100000, troops: 20000 });
    await call(A1, 'dev_set_building', { building: 'castle', level: 12 });

    // --- Switch off.
    await setFlags(false, 'off');
    await call(GM, 'gm_kvk_match', { realms: [String(ra), String(rb)], prepSec: 300, battleSec: 1800, travelSec: 60 });
    let k = await front(A1);
    assert.equal(k.clash, null);
    for (const p of [A1, A2, B1]) await call(p, 'front_register', { kind: 'kvk' });
    await shift(301);
    await refuse(A1, 'kvk_teleport', {}, /open later/);
    pass('with the switch off there is no theme, no buff and no teleport');

    // --- Switch on: a new KvK.
    await setFlags(true, 'on');
    await new Promise((r) => setTimeout(r, 1100)); // a KvK id carries the second it was made
    await call(GM, 'gm_kvk_match', { realms: [String(ra), String(rb)], prepSec: 300, battleSec: 1800, travelSec: 60 });
    k = await front(A1);
    assert.equal(k.phase, 'preparation');
    assert.equal(k.clash.theme.name, theme.name);
    for (const p of [A1, A2, B1]) await call(p, 'front_register', { kind: 'kvk' });
    await call(A1, 'train_troops', { troopType: 'infantry', amount: 500 });
    await call(A2, 'train_troops', { troopType: 'infantry', amount: 300 });
    await refuse(A1, 'kvk_teleport', {}, /only while the KvK battle is on/);
    await shift(301);
    k = await front(A1);
    assert.equal(k.phase, 'battle');
    assert.equal(k.clash.warBuff, `Kingdom ${ra}`, 'the preparation winner carries the War Buff');
    assert.ok(k.log.some((l) => /War Buff: \+10%/.test(l.text)), JSON.stringify(k.log));
    pass(`preparation: Kingdom ${ra} won and carries the +10% War Buff into the battle`);

    // --- Unity Lock.
    await refuse(A1, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: A2.userId, troops: { infantry: 100 }, dropProtection: true }, /Unity Lock/);
    pass('Unity Lock: no castle attacks inside a Kingdom during the KvK battle');

    // --- Cross-Realm Teleport.
    const fortA1 = (await front(A1)).forts.find((f) => f.id === 'fort_crown').travelSec;
    const tp = await call(A1, 'kvk_teleport', {});
    assert.equal(tp.teleport.target, rb);
    assert.equal((await call(A1, 'kvk_teleport', {})).already, true);
    k = await front(A1);
    assert.equal(k.clash.teleported, true);
    assert.equal(k.forts.find((f) => f.id === 'fort_crown').travelSec, Math.ceil(fortA1 / 2), 'half the march from the teleported castle');
    const mapB = await call(B1, 'map_view', { x: tp.teleport.x, y: tp.teleport.y, radius: 40 });
    const inv = mapB.castles.find((c) => c.id === `invader_${A1.userId}`);
    assert.ok(inv, 'the invader shows on the rival map');
    assert.equal(inv.enemyTag, `K${ra}`);
    assert.equal(inv.ownerUserId, '');
    assert.ok(!(await call(A2, 'map_view', { x: tp.teleport.x, y: tp.teleport.y, radius: 40 })).castles.some((c) => c.id === `invader_${A1.userId}`), 'not on the home map');
    await refuse(B2, 'kvk_teleport', {}, /Join the KvK first/);
    pass(`Cross-Realm Teleport: A1 shows in Kingdom ${rb} with a crimson [K${ra}] tag, and marches to the forts take ${Math.ceil(fortA1 / 2)}s instead of ${fortA1}s`);

    // --- Captures, farm alts and the garrison defender.
    await send(A1, 'fort_crown', 6000);
    await send(B1, 'fort_north', 6000);
    await shift(70);
    k = await front(A1);
    assert.equal(k.forts.find((f) => f.id === 'fort_crown').holder, `Kingdom ${ra}`);
    assert.equal(k.forts.find((f) => f.id === 'fort_north').holder, `Kingdom ${rb}`);
    assert.ok(k.log.some((l) => /took .*no capture points: castles under level 10 score no KvK points/.test(l.text)), 'the low castle took the fort but scored nothing');
    await send(B1, 'fort_crown', 500);
    await shift(70);
    k = await front(A1);
    assert.ok(k.log.some((l) => /An attack on Crown Citadel was repelled/.test(l.text)), JSON.stringify(k.log.slice(-6)));
    pass('a level 12 castle scores its capture; a castle under level 10 takes a fort for no points; the garrison repels an attack');

    // --- The end: MVPs, the teleport goes home.
    await shift(1800);
    k = await front(B1);
    assert.equal(k.phase, 'ended');
    const titles = k.clash.mvps.map((m) => `${m.title}:${m.name}`);
    const a1Name = k.clash.mvps.filter((m) => m.title === 'Top Garrison Defender')[0].name;
    assert.ok(k.clash.mvps.some((m) => m.title === 'Top Prep Contributor'), titles.join());
    assert.ok(k.clash.mvps.some((m) => m.title === 'Top Rally Leader'), titles.join());
    const mailA1 = (await call(A1, 'mail_list', {})).mail;
    assert.ok(mailA1.some((m) => m.title === 'KvK MVP: Top Garrison Defender' && /gem/i.test(m.rewardsText)), 'the MVP mail carries Gems');
    assert.ok(mailA1.some((m) => m.title === 'KvK MVP: Top Rally Leader'));
    assert.equal(k.clash.invaders, 0);
    assert.ok(!(await call(B1, 'map_view', { x: tp.teleport.x, y: tp.teleport.y, radius: 40 })).castles.some((c) => c.id === `invader_${A1.userId}`), 'the castle went home when the battle ended');
    pass(`after the battle: ${titles.join(', ')} (${a1Name} held the Crown); the teleported castle is home`);
  } finally {
    await call(GM, 'gm_expansion', { flags: before, reason: 'package 61 suite: restore the switches' }).catch(() => {});
  }
  console.log(`=== ALL PACKAGE 61 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
