// Package 57: rivalry between Kingdoms (rivalry.ts): Spirit of Resistance, Kingdom Relics after a KvK,
// the Win-Streak Hall of Fame, the Kings' Council with Non-Aggression Pacts, and Underdog Resistance in
// a Tri-Realm War. Run against a local Nakama started with COD_DEV_TOOLS=true. The suite turns the GM
// switch `rivalry` on and puts the switches back at the end.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { callRpc, expectRpcError, rid } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [57] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => retrying((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const council = (p, extra = {}) => call(p, 'kings_council', extra);
const front = async (p, kind) => (await call(p, 'front_view', { kind })).front;
const send = (p, kind, fortId, n) => call(p, 'front_send', { kind, fortId, troops: { infantry: n } });

const mod = {};
vm.createContext(mod);
vm.runInContext(fs.readFileSync(new URL('./data/modules/index.js', import.meta.url), 'utf8'), mod);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 57 (Spirit of Resistance, Kingdom Relics, Kings\' Council) ===');
  const [A1, A2, B1, B2, C1, P, Q, GM] = await Promise.all([
    player('r57a1', 'indonesia'), player('r57a2', 'indonesia'), player('r57b1', 'malaysia'), player('r57b2', 'malaysia'),
    player('r57c1', 'china'), player('r57p', 'japan'), player('r57q', 'germany'), player('r57gm', 'japan')]);
  await call(GM, 'dev_make_moderator', {});
  const before = (await call(GM, 'gm_expansion', {})).flags;
  const ra = 5000000 + Math.floor(Math.random() * 1e5) * 10, rb = ra + 3, rc = ra + 6;
  const setFlags = (on, why) => call(GM, 'gm_expansion', { flags: Object.assign({}, before, { rivalry: on }), reason: `package 57 suite: ${why}` });
  try {
    await call(GM, 'dev_rivalry', { clearCouncil: true });
    for (const m of ['tri_realm']) await call(GM, 'gm_war_mode_abort', { mode: m, reason: 'Suite reset before the run' }).catch(() => {});

    // --- Switch off: nothing changes.
    await setFlags(false, 'rivalry off');
    let v = await council(P);
    assert.equal(v.council.on, false);
    await refuse(P, 'kings_council', { requestId: rid(), text: 'hello' }, /opens later/);
    assert.equal(mod.resistancePercent({ expansionFlags: { rivalry: false }, resistanceUntil: Date.now() / 1000 + 999 }), 0);
    pass('with the switch off the Council is closed and Spirit of Resistance adds nothing');
    await setFlags(true, 'rivalry on');

    // --- Spirit of Resistance: a fallen castle defends 15% stronger for 24 hours.
    await call(P, 'dev_grant', { troops: 6000 });
    await call(Q, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
    await call(P, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: Q.userId, troops: { infantry: 5000, ranged: 0, cavalry: 0 }, dropProtection: true });
    await call(P, 'dev_pvp_arrive', { targetUserId: Q.userId });
    const qRep = (await call(Q, 'pvp_status', {})).pvp.reports.find((r) => r.kind === 'defense');
    assert.equal(qRep.outcome, 'defeat', 'the castle fell');
    assert.ok(qRep.lines.some((l) => /Spirit of Resistance: your home defense is 15% stronger for the next 24 hours/.test(l)));
    let qk = await kingdom(Q);
    const nowS = Math.floor(Date.now() / 1000);
    assert.ok(qk.resistanceUntil > nowS + 86000 && qk.resistanceUntil <= nowS + 86500, 'resistance lasts 24 hours');
    v = await council(Q);
    assert.equal(v.rivalry.resistance.active, true);
    const dk = Object.assign({}, qk, { expansionFlags: { rivalry: true } });
    const withR = mod.defensePower(Object.assign({}, dk, { resistanceUntil: nowS + 3600 }), []).garrison;
    const without = mod.defensePower(Object.assign({}, dk, { resistanceUntil: 0 }), []).garrison;
    assert.ok(without > 0 && withR > without && withR / without > 1.08 && withR / without <= 1.16, `garrison ${without} -> ${withR}`);
    await call(Q, 'dev_rivalry', { resistanceAgeSec: 86400 });
    assert.equal((await council(Q)).rivalry.resistance.active, false, 'it ends after 24 hours');
    pass(`a fallen castle gets Spirit of Resistance for 24 hours (garrison ${without} → ${withR}), named in the defense report`);

    // --- KvK: the winner claims the loser's Relic for 14 days; the Hall of Fame counts the streak.
    for (const p of [A1, A2]) await call(p, 'dev_front', { realm: ra });
    for (const p of [B1, B2]) await call(p, 'dev_front', { realm: rb });
    await call(C1, 'dev_front', { realm: rc });
    for (const p of [A1, A2, B1, B2, C1]) await call(p, 'dev_grant', { troops: 8000 });
    const mm = await call(GM, 'gm_kvk_match', { realms: [String(ra), String(rb)], prepSec: 300, battleSec: 1800, travelSec: 0 });
    assert.deepEqual(mm.realms.map(Number).sort((x, y) => x - y), [ra, rb]);
    for (const p of [A1, B1]) await call(p, 'front_register', { kind: 'kvk' });
    await call(GM, 'dev_front', { kind: 'kvk', shift: 301 });
    await send(A1, 'kvk', 'fort_crown', 3000);
    await call(GM, 'dev_front', { kind: 'kvk', shift: 1900 });
    const kv = await front(A1, 'kvk');
    assert.equal(kv.phase, 'ended');
    v = await council(A2);
    const relicB = v.rivalry.relics.held.find((r) => r.realm === rb);
    assert.ok(relicB, 'the winner holds the loser\'s Relic');
    assert.ok(relicB.until > nowS + 13 * 86400, 'for 14 days');
    assert.equal(v.rivalry.relics.pct, 10, 'own Relic plus the claimed one');
    const vb = await council(B2);
    assert.equal(vb.rivalry.relics.stolenBy, ra);
    assert.equal(vb.rivalry.relics.held.length, 0, 'the loser has no Relic at home');
    assert.equal(vb.rivalry.relics.pct, 0);
    const hofA = v.rivalry.hallOfFame.find((h) => h.realm === ra);
    const hofB = v.rivalry.hallOfFame.find((h) => h.realm === rb);
    assert.ok(hofA && hofA.wins === 1 && hofA.streak === 1 && hofA.best === 1);
    // The Hall of Fame shows the top 10 by best streak. On a test server full of earlier KvK winners a
    // realm with no win can fall off the list, so the loser's row is checked only when it is shown.
    if (hofB) assert.ok(hofB.losses === 1 && hofB.streak === 0);
    else assert.ok(v.rivalry.hallOfFame.length === 10 && v.rivalry.hallOfFame.every((h) => h.best >= 1), 'the loser is missing only from a full list');
    assert.ok(v.rivalry.recent.some((r) => r.winner === ra && r.loser === rb && r.relic));
    const a2k = await kingdom(A2);
    assert.equal(a2k.relics.pct, 10, 'the castle carries the Relic bonus');
    assert.equal(mod.relicPercent(a2k), 10);
    // Settling again changes nothing.
    await front(B1, 'kvk');
    assert.equal((await council(A2)).rivalry.hallOfFame.find((h) => h.realm === ra).wins, 1);
    pass(`KvK ${ra} beat ${rb}: claimed the ${relicB.name} for 14 days (+10% Gold and gathering, the loser 0%); Hall of Fame streak 1, counted once`);

    await call(GM, 'dev_rivalry', { relicAgeSec: 15 * 86400 });
    assert.equal((await council(B2)).rivalry.relics.stolenBy, 0, 'after 14 days the Relic is home');
    assert.equal((await council(B2)).rivalry.relics.pct, 5);
    pass('after 14 days the Relic goes home');

    // --- Kings' Council.
    await call(A1, 'dev_royal', { kingId: A1.userId });
    await call(B1, 'dev_royal', { kingId: B1.userId });
    v = await council(A1);
    assert.equal(v.council.king.me, true);
    await council(B1);
    v = await council(A1);
    assert.deepEqual(v.council.kings.map((k) => k.realm).filter((r) => r === ra || r === rb).sort((x, y) => x - y), [ra, rb], 'both Kings sit in the Council');
    await call(A1, 'kings_council', { requestId: rid(), text: 'Greetings from the south.' });
    assert.equal((await council(B1)).council.messages[0].text, 'Greetings from the south.');
    const outsider = await council(A2);
    assert.equal(outsider.council.messages.length, 0);
    assert.match(outsider.council.readNote, /Only the reigning Kings/);
    await refuse(A2, 'kings_council', { requestId: rid(), text: 'hi' }, /Only a reigning King/);
    await refuse(A1, 'kings_council', { requestId: rid(), propose: rc }, /has no King/);
    await refuse(A1, 'kings_council', { requestId: rid(), text: 'x'.repeat(201) }, /200 characters/);
    pass('Kings join the Council, read and post; other lords see only the pacts');

    // --- Tri-Realm War with a pact between ra and rb.
    await call(GM, 'gm_war_mode_start', { mode: 'tri_realm', realms: [ra, rb, rc], registerSec: 60, battleSec: 1800, travelSec: 0 });
    for (const p of [A1, B1, C1]) await call(p, 'front_register', { kind: 'tri_realm' });
    await call(GM, 'dev_front', { kind: 'tri_realm', shift: 61 });
    await send(A1, 'tri_realm', 'fort_crown', 3000);
    const offer = await call(A1, 'kings_council', { requestId: rid(), propose: rb });
    const pactId = offer.done.proposed;
    await refuse(A1, 'kings_council', { requestId: rid(), propose: rb }, /already a pact or an offer/);
    await refuse(A1, 'kings_council', { requestId: rid(), accept: pactId }, /other King answers/);
    let bv = await council(B1);
    assert.equal(bv.council.pacts.find((p) => p.id === pactId).canAccept, true);
    await call(B1, 'kings_council', { requestId: rid(), accept: pactId });
    let pv = (await council(A2)).council.pacts.find((p) => p.id === pactId);
    assert.equal(pv.status, 'active', 'the pact is public');
    assert.ok(pv.endAt > nowS + 4 * 3600 - 300);
    await refuse(B1, 'front_send', { kind: 'tri_realm', fortId: 'fort_crown', troops: { infantry: 100 } }, /Non-Aggression Pact/);
    await call(B1, 'kings_council', { requestId: rid(), breakPact: pactId });
    pv = (await council(A1)).council.pacts.find((p) => p.id === pactId);
    assert.equal(pv.status, 'breaking');
    assert.ok(pv.endAt <= Math.floor(Date.now() / 1000) + 1800 + 5 && pv.brokenBy === rb, '30-minute warning');
    await refuse(B1, 'front_send', { kind: 'tri_realm', fortId: 'fort_crown', troops: { infantry: 100 } }, /Non-Aggression Pact/);
    await refuse(A1, 'kings_council', { requestId: rid(), breakPact: pactId }, /already breaking/);
    await call(GM, 'dev_rivalry', { pactShift: 1900 });
    assert.equal((await council(A1)).council.pacts.filter((p) => p.id === pactId).length, 0, 'the pact is over');
    pass('a 4-hour pact is offered and signed; it blocks strikes on the other Kingdom\'s fort and still does during the 30-minute warning');

    // --- Underdog Resistance: struck by both rivals within 10 minutes.
    await send(B1, 'tri_realm', 'fort_crown', 100);
    let tv = await front(A1, 'tri_realm');
    assert.ok(!tv.log.some((l) => /Underdog Resistance/.test(l.text)), 'one rival is not a gang-up');
    await send(C1, 'tri_realm', 'fort_crown', 100);
    tv = await front(A1, 'tri_realm');
    assert.ok(tv.log.some((l) => /Underdog Resistance: Kingdom \d+ defends Crown Citadel with \+25%|Underdog Resistance: .+ defends .+ with \+25%/.test(l.text)), JSON.stringify(tv.log));
    assert.equal(tv.forts.find((f) => f.id === 'fort_crown').holder, `Kingdom ${ra}`);
    pass('two rivals striking the same Kingdom within 10 minutes trigger Underdog Resistance (+25%)');
  } finally {
    await call(GM, 'gm_war_mode_abort', { mode: 'tri_realm', reason: 'package 57 suite cleanup' }).catch(() => {});
    for (const p of [A1, B1]) await call(p, 'dev_royal', { clear: true }).catch(() => {});
    await call(GM, 'dev_rivalry', { clearCouncil: true }).catch(() => {});
    await call(GM, 'gm_expansion', { flags: before, reason: 'package 57 suite cleanup' });
  }
  console.log(`=== package 57 passed in ${((Date.now() - started) / 1000).toFixed(1)}s ===`);
}

main().catch((e) => { console.error(e); process.exit(1); });
