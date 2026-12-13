// Public v1.0 suite — package 24 (Guild progression).
// Ranks and their permissions, emblem, Guild XP and levels, rally capacity, Guild Gifts, the weekly
// Guild Fest, Dark Citadel progression and the United Dynasty combo.
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [24] ${msg}`);
const prog = async (t) => (await callRpc(t, 'guild_progress', {})).progress;
const cit = async (t) => (await retrying(t, 'citadel_view', {})).citadel;


async function runRally(L, members, citadelId) {
  const homeL = (await callRpc(L.token, 'troop_status', {})).status.home;
  const r = (await retrying(L.token, 'rally_start', { requestId: rid(), citadelId, waitSec: 60, troops: homeL })).citadel.rally;
  for (const m of members) {
    const home = (await callRpc(m.token, 'troop_status', {})).status.home;
    await retrying(m.token, 'rally_join', { requestId: rid(), rallyId: r.id, troops: home });
  }
  await callRpc(L.token, 'dev_guild_advance', { seconds: 61 });
  const dep = (await cit(L.token)).rally;
  await callRpc(L.token, 'dev_guild_advance', { seconds: 61 });
  await retrying(L.token, 'guild_view', {});
  return dep;
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 24 (Guild progression) ===');
  const ids = await Promise.all([newPlayer('ga', 'indonesia'), newPlayer('gb', 'malaysia'), newPlayer('gc', 'indonesia'), newPlayer('gd', 'malaysia')]);
  const [A, B, C, D] = await Promise.all(ids.map(signIn));
  await callRpc(A.token, 'dev_grant', { gold: 2000 });
  const tag = randTag();
  const g = (await callRpc(A.token, 'guild_create', { name: `Progress ${Date.now().toString(36)}`, tag, joinPolicy: 'open' })).created;
  await callRpc(B.token, 'guild_join', { guildId: g.id });
  await callRpc(C.token, 'guild_join', { guildId: g.id });
  for (const who of [A, B, C]) await callRpc(who.token, 'dev_grant', { troops: 60, food: 5000 });

  try {
    // --- Level 1 starting point.
    const p0 = await prog(A.token);
    assert.equal(p0.level, 1);
    assert.equal(p0.xp, 0);
    assert.equal(p0.rallyCapacity, 10, 'a new Guild keeps the 10-member rally of package 13');
    assert.equal(p0.myRank, 5);
    assert.equal(p0.ranks.find((r) => r.userId === B.userId).rank, 1);
    assert.deepEqual(p0.emblem, { shape: 'shield', color: 'crimson', symbol: 'crown' });
    assert.equal((await callRpc(B.token, 'guild_list', { query: tag })).guilds[0].level, 1, 'the directory shows the level');
    pass('a new Guild is level 1, rallies take 10, the Leader is R5 and members R1, default emblem');

    // --- Ranks: Leader and Officers set R1–R3; R3 may open a Citadel rally.
    await expectRpcError(B.token, 'guild_set_rank', { userId: C.userId, rank: 3 }, /Only the Leader and Officers/);
    await expectRpcError(A.token, 'guild_set_rank', { userId: C.userId, rank: 4 }, /R1, R2 or R3/);
    await expectRpcError(C.token, 'rally_start', { citadelId: 'citadel_n', waitSec: 60, troops: { infantry: 1 } }, /Only the Leader and Officers/);
    await callRpc(A.token, 'guild_set_rank', { requestId: rid(), userId: C.userId, rank: 3 });
    const pc = await prog(C.token);
    assert.equal(pc.myRank, 3);
    assert.match(pc.myRankName, /R3/);
    assert.ok((await callRpc(C.token, 'guild_view', {})).guild.permissions.includes('start_citadel'));
    const cr = (await retrying(C.token, 'rally_start', { requestId: rid(), citadelId: 'citadel_n', waitSec: 60, troops: { infantry: 1 } })).citadel.rally;
    await retrying(C.token, 'rally_cancel', { requestId: rid(), rallyId: cr.id });
    await callRpc(A.token, 'guild_set_role', { userId: B.userId, role: 'officer' });
    await expectRpcError(A.token, 'guild_set_rank', { userId: B.userId, rank: 2 }, /Officers are R4/);
    assert.equal((await prog(B.token)).myRank, 4);
    await callRpc(A.token, 'guild_set_role', { userId: B.userId, role: 'member' });
    pass('ranks: only Leader/Officers set R1–R3, R3 opens Citadel rallies, Officers are R4');

    // --- XP from donations; emblem symbols unlock with level.
    const don = await callRpc(B.token, 'guild_donate', { requestId: rid(), resource: 'food', amount: 1000 });
    assert.equal(don.guild.guild.level, 1);
    assert.equal((await prog(A.token)).xp, 10, '1,000 Food donated = 10 XP');
    await expectRpcError(B.token, 'guild_emblem_set', { shape: 'banner', color: 'teal', symbol: 'keris' }, /Only the Leader/);
    await expectRpcError(A.token, 'guild_emblem_set', { shape: 'banner', color: 'teal', symbol: 'dragon' }, /unlocks at Guild level 3/);
    await expectRpcError(A.token, 'guild_emblem_set', { shape: 'hex', color: 'teal', symbol: 'keris' }, /shield, banner or round/);
    await callRpc(A.token, 'guild_emblem_set', { requestId: rid(), shape: 'banner', color: 'teal', symbol: 'keris' });
    await callRpc(A.token, 'dev_guild_progress', { xp: 2990 });
    const p3 = await prog(A.token);
    assert.equal(p3.level, 3);
    assert.equal(p3.rallyCapacity, 12, 'rally capacity grows with level');
    assert.ok(p3.emblemOptions.symbols.find((s) => s.id === 'dragon').unlocked);
    await callRpc(A.token, 'guild_emblem_set', { requestId: rid(), shape: 'round', color: 'gold', symbol: 'dragon' });
    assert.deepEqual((await callRpc(B.token, 'guild_list', { query: tag })).guilds[0].emblem, { shape: 'round', color: 'gold', symbol: 'dragon' });
    const chat = (await callRpc(A.token, 'guild_view', {})).guild.chat.map((c) => c.text).join(' | ');
    assert.match(chat, /reached level 3/);
    pass('donations give XP; level 3 raises rally capacity to 12 and unlocks the Dragon emblem; members see the new emblem');

    // --- Guild Fest: points per member, tiers on the Guild total, one claim per member per tier.
    const f0 = (await prog(B.token)).fest;
    assert.equal(f0.myPoints, 10, 'the donation earned 10 Fest points');
    await expectRpcError(B.token, 'guild_fest_claim', { tier: 0 }, /needs 300 Fest points/);
    await callRpc(A.token, 'dev_guild_progress', { festPoints: 300 });
    const fid = rid();
    const [c1, c2] = await Promise.all([retrying(B.token, 'guild_fest_claim', { requestId: fid, tier: 0 }), retrying(B.token, 'guild_fest_claim', { requestId: fid, tier: 0 })]);
    assert.ok(c1.granted && c2.granted);
    await expectRpcError(B.token, 'guild_fest_claim', { requestId: rid(), tier: 0 }, /already claimed/);
    await expectRpcError(C.token, 'guild_fest_claim', { tier: 0 }, /Earn at least one Fest point/);
    await expectRpcError(B.token, 'guild_fest_claim', { tier: 1 }, /needs 1000/);
    const fB = (await prog(B.token)).fest;
    assert.equal(fB.tiers[0].claimed, true);
    assert.ok(fB.top[0].points >= 300);
    pass(`Guild Fest: ${fB.points} points this week, tier 1 claimed once (a retried claim paid once), non-contributors refused`);

    // --- United Dynasty: off by default (only Indonesia and Malaysia are playable, so only two
    // signature units are eligible), on once ops lists a third nation's unit.
    const off = (await prog(A.token)).unitedDynasty;
    assert.equal(off.enabled, false);
    assert.deepEqual(off.eligible, ['indonesia', 'malaysia']);
    await callRpc(C.token, 'dev_guild_progress', { nation: 'china' }); // C plays China for this check
    const dep1 = await runRally(A, [B, C], 'citadel_n');
    assert.equal(dep1.result.unitedDynasty, false, 'switched off until three nations have eligible signature units, even with a Chinese member');
    const on = (await callRpc(A.token, 'dev_guild_progress', { eligible: ['indonesia', 'malaysia', 'china'] })).unitedDynasty;
    assert.equal(on.enabled, true);
    for (const who of [A, B, C]) await callRpc(who.token, 'dev_grant', { troops: 60 });
    const xpBefore = (await prog(A.token)).xp;
    const festBefore = (await prog(C.token)).fest.myPoints;
    const dep2 = await runRally(A, [B, C], 'citadel_n');
    const sumPower = dep2.participants.reduce((a, p) => a + p.power, 0);
    assert.equal(dep2.result.unitedDynasty, true);
    assert.deepEqual([...dep2.result.nations].sort(), ['china', 'indonesia', 'malaysia']);
    assert.equal(dep2.result.power, Math.round(sumPower * 1.1), 'three nations: +10% rally power');
    assert.equal(dep2.result.victory, true);
    const after = await prog(A.token);
    assert.equal(after.xp - xpBefore, 250, 'a Lv.1 Citadel clear gives 250 XP');
    assert.ok(after.citadel.find((c) => c.level === 1).clears >= 2);
    assert.equal((await prog(C.token)).fest.myPoints - festBefore, 20 + 50, 'Fest points for marching and for the win');
    const mailC = (await callRpc(C.token, 'mail_list', {})).mail.find((m) => /Victory/.test(m.title) && /United Dynasty/.test(m.body));
    assert.ok(mailC, 'the report mail names the United Dynasty bonus');
    pass(`United Dynasty: off by default (2 playable nations); with a third unit listed in remote config, on for Indonesia, Malaysia and China in one rally (power ${sumPower} → ${dep2.result.power})`);

    // --- Guild Gifts: one per member per victory, claimed once; late joiners cannot claim older gifts.
    const gifts = (await prog(B.token)).gifts;
    assert.ok(gifts.length >= 2, 'one gift per Citadel victory');
    const gid = rid();
    const [o1, o2] = await Promise.all([retrying(B.token, 'guild_gift_claim', { requestId: gid, giftId: 'all' }), retrying(B.token, 'guild_gift_claim', { requestId: gid, giftId: 'all' })]);
    assert.deepEqual(o1.opened, o2.opened);
    assert.equal((await prog(B.token)).giftsWaiting, 0);
    await expectRpcError(B.token, 'guild_gift_claim', { requestId: rid(), giftId: 'all' }, /No gifts are waiting/);
    await expectRpcError(B.token, 'guild_gift_claim', { requestId: rid(), giftId: gifts[0].id }, /already opened/);
    await callRpc(D.token, 'guild_join', { guildId: g.id });
    assert.equal((await prog(D.token)).giftsWaiting, 0);
    await expectRpcError(D.token, 'guild_gift_claim', { requestId: rid(), giftId: gifts[0].id }, /before you joined/);
    pass(`Guild Gifts: ${gifts.length} gifts opened once (a retried claim paid once); a late joiner cannot open older gifts`);

    // --- Dark Citadel progression: level 4 opens after a level 3 clear.
    const v = await cit(A.token);
    const bastion = v.citadels.find((c) => c.level === 4);
    assert.equal(bastion.unlocked, false);
    assert.match(bastion.lockReason, /Lv\.3/);
    await expectRpcError(A.token, 'rally_start', { citadelId: bastion.id, waitSec: 60, troops: { infantry: 1 } }, /opens once your Guild clears a Lv\.3/);
    await callRpc(A.token, 'dev_guild_progress', { clear: 3 });
    assert.equal((await cit(A.token)).citadels.find((c) => c.level === 4).unlocked, true);
    assert.equal((await cit(A.token)).citadels.find((c) => c.level === 5).unlocked, false);
    const br = (await retrying(A.token, 'rally_start', { requestId: rid(), citadelId: bastion.id, waitSec: 60, troops: { infantry: 1 } })).citadel.rally;
    assert.equal(br.citadelPower, 48000);
    await retrying(A.token, 'rally_cancel', { requestId: rid(), rallyId: br.id });
    pass('Citadel progression: the Lv.4 Shattered Bastion stays locked until a Lv.3 clear, then opens (Lv.5 still locked)');

    // --- A new week starts the Fest from zero.
    await callRpc(A.token, 'dev_guild_progress', { festWeekBack: 1 });
    const nw = (await prog(B.token)).fest;
    assert.equal(nw.points, 0);
    assert.equal(nw.tiers[0].claimed, false);
    await expectRpcError(B.token, 'guild_fest_claim', { tier: 0 }, /needs 300/);
    pass('a new Fest week starts empty');
  } finally {
    await callRpc(A.token, 'dev_guild_progress', { eligible: 'default' });
  }
  console.log(`=== package 24 passed in ${((Date.now() - started) / 1000).toFixed(1)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
