// Package 44: Castle 26–30, Tier 5, Hero Awakening, capture and ransom, battle replays, the
// returning-player event and the Kingdom Gazette. Each part has a GM switch; the suite turns them
// on for its run and puts the previous switches back at the end.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [44] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const node = (v, id) => v.research.branches.flatMap((b) => b.nodes).find((n) => n.id === id);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 44 (progression and world expansion) ===');
  const [A, D, W, GM] = await Promise.all([player('x44a', 'indonesia'), player('x44d', 'malaysia'), player('x44w', 'china'), player('x44gm', 'japan')]);
  await call(GM, 'dev_make_moderator', {});
  const before = (await call(GM, 'gm_expansion', {})).flags;
  try {
    await call(GM, 'gm_expansion', { flags: { castle30: false, t5: false, awakening: false, capture: false, replays: false, comeback: false, gazette: false }, reason: 'package 44 suite: start closed' });

    // --- Closed by default.
    await call(A, 'dev_set_building', { building: 'castle', level: 25 });
    assert.equal((await call(A, 'get_city', {})).city.maxLevel, 25);
    await refuse(A, 'hero_awaken', { heroId: 'id_pattimura' }, /not open yet/);
    await refuse(A, 'kingdom_gazette', {}, /not published yet/);
    pass('every part stays closed until a GM opens it');

    await call(GM, 'gm_expansion', { flags: { castle30: true, t5: true, awakening: true, capture: true, replays: true, comeback: true, gazette: true }, reason: 'package 44 suite' });

    // --- Castle 26–30 and Tier 5.
    assert.equal((await call(A, 'get_city', {})).city.maxLevel, 30);
    await call(A, 'dev_set_building', { building: 'wall', level: 25 });
    await call(A, 'dev_progression', { research: { res_infantry_atk: 10, mil_tier_infantry: 3 } });
    await call(A, 'dev_set_building', { building: 'academy', level: 25 });
    let v = (await call(A, 'progression_view', {})).progression;
    assert.equal(node(v, 'mil_tier_infantry').maxLevel, 3, 'Tier 5 waits for Castle 30');
    await call(A, 'dev_set_building', { building: 'castle', level: 30 });
    await call(A, 'dev_grant', { gold: 100000, food: 100000 });
    v = (await call(A, 'progression_view', {})).progression;
    assert.equal(node(v, 'mil_tier_infantry').maxLevel, 4);
    assert.equal(node(v, 'mil_tier_infantry').canResearch, true, node(v, 'mil_tier_infantry').reason);
    await call(A, 'research_start', { researchId: 'mil_tier_infantry', requestId: rid() });
    v = (await call(A, 'dev_progression', { finish: true })).progression;
    assert.equal(v.research.tiers.infantry, 5);
    pass('Castle and buildings go to Lv.30; Tier 5 Infantry opens at Castle 30 and Academy 25');

    // --- Hero Awakening.
    await refuse(A, 'hero_awaken', { heroId: 'id_pattimura' }, /needs 5 stars/);
    await call(A, 'dev_hero', { heroId: 'id_pattimura', stars: 5, level: 60, shards: 100 });
    await call(A, 'dev_grant', { gold: 60000 });
    const aw = await call(A, 'hero_awaken', { heroId: 'id_pattimura' });
    assert.equal(aw.levelCap, 70);
    const card = (await call(A, 'hero_roster', {})).roster.nations.flatMap((n) => n.heroes).find((h) => h.id === 'id_pattimura');
    assert.equal(card.awakened, true);
    assert.equal(card.levelCap, 70);
    await call(A, 'hero_level_up', { heroId: 'id_pattimura' });
    await refuse(A, 'hero_awaken', { heroId: 'id_pattimura' }, /already Mythic/);
    pass('Awakening: a 5-star Lv.60 hero becomes Mythic (cap 70), paid once in shards and Gold');

    // --- Capture, ransom and a shareable replay.
    for (const p of [A, D]) await call(p, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
    await call(A, 'dev_grant', { troops: 3000 });
    await call(A, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: 2000, ranged: 2000, cavalry: 2000 }, dropProtection: true });
    await call(A, 'dev_pvp_arrive', { targetUserId: D.userId });
    const rep = (await call(A, 'pvp_status', {})).pvp.reports.find((r) => r.kind === 'attack');
    assert.equal(rep.outcome, 'victory');
    assert.ok(rep.lines.some((l) => /was captured/.test(l)), rep.lines.join(' | '));
    assert.ok(rep.replayId, 'the report links its replay');
    const replay = (await call(W, 'replay_view', { id: rep.replayId })).replay;
    assert.equal(replay.victory, true);
    assert.equal(replay.rounds.length, 5);
    assert.ok(replay.rounds[4].defender < replay.rounds[0].defender);
    await refuse(W, 'replay_view', { id: 'r_nothing_here' }, /no longer exists/);
    const held = (await call(D, 'hero_ransom', {})).captive;
    assert.ok(held && held.byId === A.userId, 'the defender sees who holds the hero');
    await call(D, 'dev_grant', { gold: held.ransomGold });
    const goldA = (await call(A, 'get_kingdom', {})).kingdom.resources.gold;
    const paid = await call(D, 'hero_ransom', { pay: true });
    assert.equal(paid.paid, held.ransomGold);
    assert.equal((await call(D, 'hero_ransom', {})).captive, null);
    const claim = await call(A, 'ransom_claim', {});
    assert.equal(claim.claimed, held.ransomGold);
    const gained = claim.kingdom.resources.gold - goldA; // passive Gold income can add a little between the two reads
    assert.ok(gained >= held.ransomGold && gained <= held.ransomGold + 50, `${gained} vs ${held.ransomGold}`);
    assert.equal((await call(A, 'ransom_claim', {})).claimed, 0, 'collected once');
    pass('a winning attack captures the lead hero; the ransom frees it and reaches the captor once; the replay opens for anyone with the id');

    // --- Returning players.
    await call(W, 'dev_expansion', { awayDays: 20 });
    const k = await call(W, 'get_kingdom', {});
    assert.ok(k.initialized);
    let cb = (await call(W, 'comeback', {})).comeback;
    assert.ok(cb && cb.awayDays >= 20 && cb.today === 1, JSON.stringify(cb));
    const food0 = (await call(W, 'get_kingdom', {})).kingdom.resources.food;
    const c1 = await call(W, 'comeback', { day: 1 });
    assert.equal(c1.kingdom.resources.food - food0 >= 20000, true);
    assert.equal((await call(W, 'comeback', { day: 1 })).already, true);
    await refuse(W, 'comeback', { day: 2 }, /opens tomorrow/);
    await call(W, 'dev_expansion', { comebackShiftDays: 1 });
    await call(W, 'comeback', { day: 2 });
    cb = (await call(W, 'comeback', {})).comeback;
    assert.deepEqual(cb.days.filter((d) => d.claimed).map((d) => d.day), [1, 2]);
    pass('after 14 days away, a 7-day welcome-back event opens one gift a day, each claimed once');

    // --- Kingdom Gazette.
    const gz = (await call(A, 'kingdom_gazette', {})).gazette;
    assert.equal(gz.realm, (await call(A, 'get_kingdom', {})).kingdom.realm || 1);
    assert.ok(gz.headline && Array.isArray(gz.news) && Array.isArray(gz.mightLeaders) && gz.newLords >= 1, JSON.stringify(gz).slice(0, 300));
    pass(`Kingdom Gazette issue ${gz.issue}: ${gz.news.length} news, ${gz.mightLeaders.length} Might leaders, ${gz.newLords} new lords this week`);
  } finally {
    await call(GM, 'gm_expansion', { flags: before, reason: 'package 44 suite cleanup' });
  }
  console.log(`=== ALL PACKAGE 44 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
