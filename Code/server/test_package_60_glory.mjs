// Package 60: the glory of the great wars (war_glory.ts): War Report Cards, Rally Break, Truce badges,
// the Golden Tri-Realm Trophy and the Supreme Emperor after a Tri-Realm War, and the Grand Emperor's
// 90-day reign (Royal Titles, Global Festival, Gift Chests, Hall of Emperors). Run against a local Nakama
// started with COD_DEV_TOOLS=true. The suite turns the GM switches `glory`, `emperor` and `rivalry` on
// and puts the switches back at the end.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [60] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => retrying((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const front = async (p, kind) => (await call(p, 'front_view', { kind })).front;
const send = (p, kind, fortId, n) => call(p, 'front_send', { kind, fortId, troops: { infantry: n } });
const mails = async (p) => (await call(p, 'mail_list', {})).mail || [];
const reign = async (p) => (await call(p, 'grand_emperor', {})).reign;
const parts = async (p) => (((await kingdom(p)).glory || { parts: [] }).parts || []).map((x) => x.label);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 60 (War Report Cards, Rally Break, Trophy, Supreme and Grand Emperor) ===');
  const [A, B, C, GM] = await Promise.all([player('g60a', 'indonesia'), player('g60b', 'malaysia'), player('g60c', 'china'), player('g60gm', 'japan')]);
  await call(GM, 'dev_make_moderator', {});
  const before = (await call(GM, 'gm_expansion', {})).flags;
  const ra = 6100000 + Math.floor(Math.random() * 1e5) * 10, rb = ra + 3, rc = ra + 6;
  const setFlags = (on, why) => call(GM, 'gm_expansion', { flags: Object.assign({}, before, { glory: on, emperor: on, rivalry: on }), reason: `package 60 suite: ${why}` });
  const shift = (kind, s) => call(GM, 'dev_front', { kind, shift: s });
  try {
    for (const m of ['tri_realm', 'grand_emperor']) await call(GM, 'gm_war_mode_abort', { mode: m, reason: 'Suite reset before the run' }).catch(() => {});
    await call(GM, 'dev_glory', { clear: true });
    await call(A, 'dev_front', { realm: ra });
    await call(B, 'dev_front', { realm: rb });
    await call(C, 'dev_front', { realm: rc });
    for (const p of [A, B, C]) await call(p, 'dev_grant', { troops: 30000 });

    // --- Switches off: no cards, no reign, nothing on the map.
    await setFlags(false, 'off');
    assert.equal((await call(A, 'war_report_card', {})).on, false);
    assert.equal((await reign(A)).on, false);
    await refuse(A, 'grand_emperor', { requestId: rid(), festival: true }, /opens later/);
    const mv0 = await call(A, 'map_view', {});
    assert.equal(mv0.glory.trophy, null);
    assert.equal(mv0.glory.notice, '');
    pass('with the switches off there are no cards, no reign and nothing on the map');

    await setFlags(true, 'on');
    await call(A, 'dev_royal', { kingId: A.userId });
    await call(B, 'dev_royal', { kingId: B.userId });

    // --- Tri-Realm War: Rally Break.
    await call(GM, 'gm_war_mode_start', { mode: 'tri_realm', realms: [ra, rb, rc], registerSec: 60, battleSec: 1800, travelSec: 0 });
    for (const p of [A, B, C]) await call(p, 'front_register', { kind: 'tri_realm' });
    await shift('tri_realm', 61);
    await send(A, 'tri_realm', 'fort_crown', 3000);
    await send(B, 'tri_realm', 'fort_hill', 3000);
    await shift('tri_realm', 120);
    let f = await front(A, 'tri_realm');
    const sideA = f.sides.find((s) => s.name === `Kingdom ${ra}`), sideB = f.sides.find((s) => s.name === `Kingdom ${rb}`);
    assert.ok(sideB.score > 0, 'Kingdom B has points to lose');
    const crown = f.forts.find((x) => x.id === 'fort_crown');
    await send(B, 'tri_realm', 'fort_crown', 2200);
    f = await front(A, 'tri_realm');
    const a1 = f.sides.find((s) => s.id === sideA.id), b1 = f.sides.find((s) => s.id === sideB.id);
    const stolen = Math.max(1, Math.floor(sideB.score * 0.1));
    assert.equal(b1.score, sideB.score - stolen, `B lost 10%: ${JSON.stringify(f.log.slice(0, 3))}`);
    assert.equal(a1.score, sideA.score + stolen, 'A took the 10%');
    assert.ok(f.log.some((l) => /broke .* rally and took \d+ points \(10%\)/.test(l.text || l)), JSON.stringify(f.log));
    assert.equal(f.forts.find((x) => x.id === 'fort_crown').holder, `Kingdom ${ra}`, 'the Crown held');
    await send(B, 'tri_realm', 'fort_crown', 2200);
    f = await front(A, 'tri_realm');
    assert.equal(f.sides.find((s) => s.id === sideB.id).score, b1.score, 'only once every 10 minutes');
    await send(C, 'tri_realm', 'fort_crown', 300);
    f = await front(A, 'tri_realm');
    assert.equal(f.sides.find((s) => s.name === `Kingdom ${rc}`).score, 0, 'a weak attack (under half the garrison) steals nothing, and C had nothing');
    pass(`Rally Break: holding the Crown (${crown.power} power), Kingdom A broke B's rally and took ${stolen} points (10%), once in 10 minutes`);

    // --- Truce badges from a Kings' Council pact.
    const offer = await call(A, 'kings_council', { requestId: rid(), propose: rb });
    await call(B, 'kings_council', { requestId: rid(), accept: offer.done.proposed });
    f = await front(A, 'tri_realm');
    const tb = f.sides.find((s) => s.id === sideB.id);
    assert.equal(tb.truce, 'active');
    assert.ok(tb.truceEndsAt > f.battleStartAt, 'the truce shows when it ends');
    assert.equal(f.sides.find((s) => s.name === `Kingdom ${rc}`).truce, '');
    assert.equal(f.sides.find((s) => s.id === sideA.id).truce, '', 'no badge on my own side');
    await call(A, 'kings_council', { requestId: rid(), breakPact: offer.done.proposed });
    f = await front(B, 'tri_realm');
    assert.equal(f.sides.find((s) => s.id === sideA.id).truce, 'breaking', 'the betrayal countdown shows');
    pass('Truce badges: a pact shows on the rival side with its end time, and "breaking" once a King breaks it');

    // --- End of the war: report cards, the Trophy and the Supreme Emperor.
    await shift('tri_realm', 2000);
    f = await front(B, 'tri_realm');
    assert.equal(f.phase, 'ended');
    assert.equal(f.winner, `Kingdom ${ra}`, f.reason);
    const cardsA = (await call(A, 'war_report_card', {})).cards;
    const ca = cardsA.find((x) => x.eventId === f.id);
    assert.ok(ca, 'A has a card for the war');
    assert.equal(ca.place, 1); assert.equal(ca.sides, 3); assert.equal(ca.won, true);
    assert.equal(ca.members, 3);
    assert.match(ca.share, /Tri-Realm War: Kingdom \d+ finished 1st of 3 and won/);
    const cb = (await call(B, 'war_report_card', {})).cards.find((x) => x.eventId === f.id);
    assert.equal(cb.won, false); assert.ok(cb.place >= 2);
    assert.ok(['War Hero', 'Vanguard', 'Soldier', 'Reserve'].indexOf(cb.title) >= 0);
    const mvA = await call(A, 'map_view', {});
    assert.ok(mvA.glory.trophy && mvA.glory.trophy.name === 'Golden Tri-Realm Trophy', 'the Trophy stands in the winner\'s capital');
    assert.ok(mvA.glory.trophy.until > f.battleEndAt + 29 * 86400);
    const myCastle = mvA.castles.find((c) => c.ownerUserId === A.userId);
    if (myCastle) assert.equal(myCastle.skin, 'supreme');
    assert.equal((await call(B, 'map_view', {})).glory.trophy, null, 'no Trophy in the losing Kingdom');
    const r1 = await reign(B);
    assert.equal(r1.supreme.userId, A.userId, 'Kingdom A\'s King is Supreme Emperor');
    assert.deepEqual(r1.supreme.realms.slice().sort(), [ra, rb, rc].sort());
    assert.ok((await parts(B)).some((l) => /Supreme Emperor .*blessing/.test(l)), 'the blessing reaches the other Kingdoms');
    assert.match((await call(C, 'map_view', {})).glory.notice, /Supreme Emperor/);
    const chron = JSON.stringify(await call(B, 'chronicle_view', {}));
    assert.match(chron, /won the Tri-Realm War/);
    pass(`after the war: War Report Cards (A ${ca.title}, B ${cb.title}, ${cb.place}${cb.place === 2 ? 'nd' : 'rd'}), the Golden Trophy in Kingdom A for 30 days, A Supreme Emperor blessing all three Kingdoms`);

    // --- The Grand Emperor's reign.
    await call(GM, 'gm_war_mode_start', { mode: 'grand_emperor', realms: [ra, rb], registerSec: 60, battleSec: 1800, travelSec: 0 });
    for (const p of [A, B]) await call(p, 'front_register', { kind: 'grand_emperor' });
    await shift('grand_emperor', 61);
    await send(B, 'grand_emperor', 'imperial_throne', 3000);
    await shift('grand_emperor', 2000);
    const fg = await front(A, 'grand_emperor');
    assert.equal(fg.grandEmperor.userId, B.userId, fg.reason);
    let rv = await reign(B);
    assert.equal(rv.emperor.userId, B.userId);
    assert.equal(rv.mine, true);
    assert.ok(rv.emperor.until >= fg.battleEndAt + 89 * 86400, '90 days');
    assert.deepEqual(rv.left, { titles: 5, debuffs: 2, gifts: 10 });
    assert.ok(rv.hall.some((h) => h.kind === 'grand' && h.userId === B.userId) && rv.hall.some((h) => h.kind === 'supreme' && h.userId === A.userId), 'Hall of Emperors');
    await refuse(A, 'grand_emperor', { requestId: rid(), title: 'imperial_favour', userId: C.userId }, /Only the reigning Grand Emperor/);
    await refuse(B, 'grand_emperor', { requestId: rid(), title: 'imperial_favour', userId: B.userId }, /other lords only/);
    await refuse(B, 'grand_emperor', { requestId: rid(), title: 'lord_of_chaos', userId: A.userId }, /Choose a Royal Title/);
    await call(B, 'grand_emperor', { requestId: rid(), title: 'imperial_favour', userId: A.userId });
    assert.ok((await parts(A)).some((l) => l === 'Royal Title: Imperial Favour'));
    assert.ok((await mails(A)).some((m) => m.title === 'Royal Title: Imperial Favour'));
    await call(B, 'grand_emperor', { requestId: rid(), title: 'court_jester', userId: C.userId });
    await call(B, 'grand_emperor', { requestId: rid(), title: 'court_jester', userId: A.userId });
    await refuse(B, 'grand_emperor', { requestId: rid(), title: 'court_jester', userId: C.userId }, /2 debuff titles today/);
    assert.ok((await parts(A)).some((l) => l === 'Royal Title: Court Jester'), 'a new title replaces the old one');
    await call(C, 'dev_glory', { titleAgeSec: 90000 });
    assert.ok(!(await parts(C)).some((l) => /Court Jester/.test(l)), 'a title lasts 24 hours');
    pass('Global Royal Titles: buffs and funny debuffs for lords of any Kingdom, 2 debuffs a day, for 24 hours');

    const giftId = rid();
    const mailBefore = (await mails(C)).filter((m) => m.title === 'Emperor Gift Chest').length;
    await call(B, 'grand_emperor', { requestId: giftId, gift: true, userId: C.userId });
    await call(B, 'grand_emperor', { requestId: giftId, gift: true, userId: C.userId });
    const gifts = (await mails(C)).filter((m) => m.title === 'Emperor Gift Chest');
    assert.equal(gifts.length, mailBefore + 1, 'a retried request sends one chest');
    assert.ok(gifts[0].hasRewards && /5,?000 Gold/.test(gifts[0].rewardsText), gifts[0].rewardsText);
    assert.equal((await reign(B)).left.gifts, 9);
    await call(B, 'grand_emperor', { requestId: rid(), festival: true });
    await refuse(B, 'grand_emperor', { requestId: rid(), festival: true }, /held already/);
    assert.ok((await parts(C)).some((l) => l === 'Global Festival'), 'the Festival reaches every Kingdom');
    const mvC = await call(C, 'map_view', {});
    assert.match(mvC.glory.notice, /Grand Emperor .* reigns over every Kingdom · Global Festival/);
    const mvB = await call(B, 'map_view', {});
    const bCastle = mvB.castles.find((c) => c.ownerUserId === B.userId);
    if (bCastle) assert.equal(bCastle.skin, 'emperor');
    await call(GM, 'dev_glory', { festivalAgeSec: 90000 });
    assert.ok(!(await parts(C)).some((l) => l === 'Global Festival'), 'the Festival lasts 24 hours');
    pass('Emperor Gift Chests (5,000 Gold and speed-ups, once per request), one Global Festival for every Kingdom, the emperor\'s castle skin and notice on every map');
  } finally {
    await call(GM, 'gm_expansion', { flags: before, reason: 'package 60 suite: restore the switches' }).catch(() => {});
    for (const p of [A, B]) await call(p, 'dev_royal', { clear: true }).catch(() => {});
    for (const m of ['tri_realm', 'grand_emperor']) await call(GM, 'gm_war_mode_abort', { mode: m, reason: 'Suite cleanup' }).catch(() => {});
  }
  console.log(`=== ALL PACKAGE 60 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
