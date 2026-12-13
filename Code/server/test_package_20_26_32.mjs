// Packages 20, 26 and 32 (second pass):
//   20: China, Japan and Germany are playable (opening, Chapter 1, Chapter 2).
//   26: storage caps (production stops at the cap; the Vault raises it) and the VIP ladder
//       (daily streak points, chest, extra builder, shop discount, fair play).
//   32: live-ops engine (Battle Pass free and premium tracks, weekly chapters, season finale,
//       remote config, offer A/B tests, economy dashboard).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, sleep } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (pkg, msg) => console.log(`[PASS] [${pkg}] ${msg}`);
const kingdom = async (t) => (await callRpc(t, 'get_kingdom', {})).kingdom;

async function playStage(token, stageId) {
  const start = await callRpc(token, 'campaign_start', { stageId });
  await sleep(start.config.minDurationSec * 1000 + 1200);
  return callRpc(token, 'campaign_finish', {
    requestId: rid(), sessionId: start.session.sessionId, outcome: 'victory',
    gateHp: Math.floor(start.config.gateMaxHp * 0.8), wavesCleared: start.config.waves.length,
    bossDefeated: true, requiredAllyAlive: true, guardAlive: true,
  });
}

async function nations() {
  const expect = {
    china: { hero: 'cn_qin_shi_huang', ch1: 'c1_cn_border_pass', ch2: ['c2_cn_canal', 'c2_cn_wall', 'c2_cn_capital'] },
    japan: { hero: 'jp_hideyoshi', ch1: 'c1_jp_castle_night', ch2: ['c2_jp_rice', 'c2_jp_pass', 'c2_jp_unify'] },
    germany: { hero: 'de_siegfried', ch1: 'c1_de_rhine_ford', ch2: ['c2_de_forest', 'c2_de_mine', 'c2_de_kaiserburg'] },
  };
  const players = await Promise.all(Object.keys(expect).map(async (n) => ({ n, who: await signIn(await newPlayer(`n${n.slice(0, 2)}`, n)) })));
  for (const { n, who } of players) {
    const e = expect[n];
    const k = await kingdom(who.token);
    assert.equal(k.nation, n);
    assert.ok(k.unlockedHeroes.some((h) => h.heroId === e.hero), `${n} starts with ${e.hero}`);
    const list = (await callRpc(who.token, 'campaign_list', {})).stages;
    assert.deepEqual(list.map((s) => s.id), [e.ch1, ...e.ch2]);
    assert.ok(list[0].firstClear, `${n} Chapter 1 cleared in the first-playable flow`);
    assert.ok(list[1].unlocked && !list[2].unlocked, 'Chapter 2 opens in order');
    assert.ok(list.every((s) => s.title && s.story && s.location));
    const f = (await kingdom(who.token)).ftue;
    assert.ok(f.campaign[e.ch1].dossier, `${n} Chapter 1 pays the Heritage Dossier like the first two nations`);
  }
  // One full Chapter 2 stage per new nation, in parallel.
  await Promise.all(players.map(async ({ n, who }) => {
    const before = await kingdom(who.token);
    const r = await playStage(who.token, expect[n].ch2[0]);
    assert.ok(r.victory !== false, `${n} 2-1 won`);
    const after = await kingdom(who.token);
    assert.ok(after.resources.food > before.resources.food, `${n} 2-1 first clear pays Food`);
    const list = (await callRpc(who.token, 'campaign_list', {})).stages;
    assert.ok(list[2].unlocked, `${n} 2-2 opens after 2-1`);
  }));
  await expectRpcError(players[0].who.token, 'campaign_start', { stageId: 'c2_jp_rice' }, /not available/);
  pass(20, 'China, Japan and Germany: chosen, opening + Chapter 1 cleared with the right starter hero and Heritage Dossier, Chapter 2-1 won and 2-2 opened; other nations\' stages refused');
  return players[0].who;
}

async function caps(who) {
  const t = who.token;
  let k = await kingdom(t);
  assert.ok(k.caps && k.caps.food > 0 && k.caps.gold === k.caps.food, 'caps for every capped resource');
  assert.equal(k.caps.gems, undefined, 'Gems have no cap');
  const cap = k.caps.food;
  // Fill Food above the cap (rewards and grants may exceed it); Timber stays below.
  await callRpc(t, 'dev_grant', { food: cap + 5000 - k.resources.food });
  k = await kingdom(t);
  const food0 = k.resources.food, timber0 = k.resources.timber;
  assert.ok(food0 > cap, 'a grant may go over the cap');
  await sleep(4000);
  k = await kingdom(t);
  assert.equal(k.resources.food, food0, 'production does not add Food above the cap, and nothing is taken away');
  assert.ok(k.resources.timber > timber0, 'Timber below its cap keeps producing');
  await callRpc(t, 'dev_set_building', { building: 'castle', level: 4 });
  await callRpc(t, 'dev_set_building', { building: 'vault', level: 2 });
  const k2 = await kingdom(t);
  assert.equal(k2.caps.food, 20000 + 20000 * 4 + 50000 * 2, 'cap = 20,000 + 20,000 x Castle + 50,000 x Vault');
  pass(26, `storage cap ${cap.toLocaleString()} at the start: Food over the cap stopped producing (and kept its surplus) while Timber produced; Castle 4 + Vault 2 raise it to ${k2.caps.food.toLocaleString()}`);
}

async function vip(who, GM) {
  const t = who.token;
  let v = (await callRpc(t, 'vip_view', {})).vip;
  assert.equal(v.level, 2, 'new players start at VIP 2 (100 points)');
  assert.equal(v.levels.length, 15);
  assert.ok(v.canClaim && v.todayPoints === 30);
  const k0 = await kingdom(t);
  const c1 = await callRpc(t, 'vip_claim', { requestId: rid() });
  assert.equal(c1.granted.vipPoints, 30);
  assert.equal(c1.kingdom.vipPoints, k0.vipPoints + 30);
  assert.ok(c1.kingdom.resources.gold >= k0.resources.gold + 1000, 'VIP chest Gold');
  await expectRpcError(t, 'vip_claim', { requestId: rid() }, /already claimed today/);
  await callRpc(t, 'dev_vip', { backDays: 1 });
  const c2 = await callRpc(t, 'vip_claim', { requestId: rid() });
  assert.equal(c2.granted.vipPoints, 40, 'day 2 of a streak pays 40');
  assert.equal(c2.vip.streak, 2);
  await callRpc(t, 'dev_vip', { backDays: 3 });
  const c3 = await callRpc(t, 'vip_claim', { requestId: rid() });
  assert.equal(c3.granted.vipPoints, 30, 'a missed day restarts the streak');
  pass(26, 'VIP: 30 points + chest on day 1, once a day, 40 on a 2-day streak, back to 30 after a missed day');

  await callRpc(t, 'dev_vip', { points: 1999 });
  assert.equal((await callRpc(t, 'vip_view', {})).vip.level, 5);
  await callRpc(t, 'dev_vip', { points: 2000 });
  const city = (await callRpc(t, 'get_city', {})).city;
  assert.equal(city.builders.total, 3, 'VIP 6 adds a third builder');
  await callRpc(t, 'dev_vip', { points: 34999 });
  assert.equal((await callRpc(t, 'vip_view', {})).vip.level, 14);
  await callRpc(t, 'dev_vip', { points: 35000 }); // about a year of daily logins
  v = (await callRpc(t, 'vip_view', {})).vip;
  assert.equal(v.level, 15);
  assert.equal(v.perks.shopDiscount, 5);
  assert.equal(v.perks.combatPower, 0);
  const shop = (await callRpc(t, 'shop_view', {})).shop;
  const sp = shop.offers.find((o) => o.id === 'speedup_15m_gems');
  assert.equal(sp.listGemPrice, 30);
  assert.equal(sp.gemPrice, 29, '5% VIP discount on Gem convenience items (rounded up)');
  assert.ok(shop.offers.filter((o) => o.category === 'cosmetic').every((o) => o.gemPrice === o.listGemPrice), 'no discount on cosmetics');
  const fp = (await callRpc(t, 'fair_play_report', {})).fairPlay;
  const row = fp.checks.find((c) => c.id === 'vip_convenience_only');
  assert.ok(row && row.pass, 'fair-play check: VIP is convenience only');
  pass(26, 'VIP 6 gives 3 builders; VIP 15 gives 5% off Gem convenience items (30 → 29), not cosmetics; fair-play report confirms VIP adds no combat power');
}

async function liveops(who, GM) {
  const t = who.token;
  let p = (await callRpc(t, 'pass_view', {})).pass;
  assert.ok(p.season.id && p.season.name && p.season.daysLeft > 0 && p.season.daysLeft <= 28);
  assert.equal(p.tiers.length, 30);
  assert.equal(p.premium, false);
  const xp0 = p.xp;
  // Daily quests feed the pass: the check-in quest (20 points) is worth 40 XP.
  const d = (await callRpc(t, 'daily_view', {})).daily;
  if (!d.quests.find((q) => q.id === 'checkin').claimed) {
    await callRpc(t, 'daily_claim', { questId: 'checkin' });
    p = (await callRpc(t, 'pass_view', {})).pass;
    assert.equal(p.xp, xp0 + 40, 'check-in quest gives 40 pass XP');
  }
  p = (await callRpc(t, 'dev_pass', { xp: 450 - p.xp })).pass;
  assert.equal(p.tier, 2);
  const g1 = await callRpc(t, 'pass_claim', { tier: 1, track: 'free' });
  assert.ok(g1.grantedText.length > 0);
  await expectRpcError(t, 'pass_claim', { tier: 1, track: 'free' }, /Already claimed/);
  await expectRpcError(t, 'pass_claim', { tier: 3, track: 'free' }, /Reach tier 3/);
  await expectRpcError(t, 'pass_claim', { tier: 1, track: 'premium' }, /needs this season's Battle Pass/);
  pass(32, `Battle Pass ${p.season.id} "${p.season.name}": daily quests give XP, free tier 1 claimed once, tier 3 locked, premium needs the pass`);

  // Weekly chapter: three challenges measured from lifetime stats.
  p = (await callRpc(t, 'dev_pass', { restartWeek: true })).pass;
  const ch = p.chapter;
  assert.equal(ch.challenges.length, 3);
  await expectRpcError(t, 'pass_challenge_claim', { challengeId: ch.challenges[0].id }, /not finished/);
  const stats = {};
  for (const c of ch.challenges) stats[c.id === 'gather' ? 'gather' : c.id] = c.target;
  // challenge ids equal their stat keys in this build
  const bump = {};
  for (const c of ch.challenges) bump[c.id] = (bump[c.id] || 0) + c.target;
  await callRpc(t, 'dev_pass', { stats: bump });
  let cleared = false;
  const xpBefore = (await callRpc(t, 'pass_view', {})).pass.xp;
  for (const c of ch.challenges) {
    const r = await callRpc(t, 'pass_challenge_claim', { challengeId: c.id });
    cleared = cleared || r.chapterCleared;
  }
  p = (await callRpc(t, 'pass_view', {})).pass;
  assert.ok(cleared && p.chapter.cleared, 'all three challenges clear the chapter');
  assert.equal(p.xp, Math.min(6000, xpBefore + 900), 'each challenge pays 300 XP');
  await expectRpcError(t, 'season_finale_claim', {}, /all four chapters/);
  pass(32, `weekly chapter "${ch.title}": 3 challenges from real stats (+900 XP), chapter cleared; finale waits for all four chapters`);

  // Premium track after buying the pass (category opened by a GM review, closed again after).
  GM.refresh && (await GM.refresh());
  await callRpc(GM.token, 'gm_economy_review', { category: 'pass', approve: true, reason: 'package 32 suite: premium track' });
  try {
    const r = await callRpc(t, 'dev_test_receipt', { productId: 'cod.pass.s1' });
    await callRpc(t, 'shop_purchase', { offerId: 'battle_pass_s1', store: r.store, receipt: r.receipt });
    p = (await callRpc(t, 'pass_view', {})).pass;
    assert.equal(p.premium, true, 'buying the pass opens the premium track for this season');
    const g2 = await callRpc(t, 'pass_claim', { tier: 1, track: 'premium' });
    assert.ok(g2.grantedText.length > 0);
  } finally {
    await callRpc(GM.token, 'gm_economy_review', { category: 'pass', approve: false, reason: 'package 32 suite: closing again' });
  }
  pass(32, 'pass bought with a validated receipt: premium track open, premium tier 1 claimed; the pass category closed again after');

  // Remote config and A/B.
  const cfg = await callRpc(t, 'liveops_config', {});
  assert.ok(['control', 'value_first'].includes(cfg.ab.shop_ladder_order));
  const shop = (await callRpc(t, 'shop_view', {})).shop;
  assert.equal(shop.ab.shop_ladder_order, cfg.ab.shop_ladder_order, 'the shop reports the same variant');
  await expectRpcError(t, 'gm_config_set', { key: 'ab_tests', value: null, reason: 'not a GM' }, /Only GMs/);
  await expectRpcError(GM.token, 'gm_config_set', { key: 'economy_review', value: {}, reason: 'wrong key test' }, /Only these keys/);
  await expectRpcError(GM.token, 'gm_config_set', { key: 'ab_tests', value: { tests: [{ id: 'x', variants: ['a'] }] }, reason: 'bad test' }, /at least two variants/);
  await callRpc(GM.token, 'gm_config_set', { key: 'ab_tests', value: { tests: [{ id: 'shop_ladder_order', variants: ['control', 'value_first'], active: true }, { id: 'pass_banner', variants: ['a', 'b', 'c'], active: true }] }, reason: 'package 32 suite: add a test' });
  const cfg2 = await callRpc(t, 'liveops_config', {});
  assert.ok(['a', 'b', 'c'].includes(cfg2.ab.pass_banner), 'a new test reaches players with no app update');
  await callRpc(GM.token, 'gm_config_set', { key: 'ab_tests', value: null, reason: 'package 32 suite: restore default' });
  const got = await callRpc(GM.token, 'gm_config_get', {});
  assert.equal(got.config.ab_tests, null);
  pass(32, `A/B: player in "${cfg.ab.shop_ladder_order}" (same in the shop); GM-only config with key and shape checks; a new test went live and the default was restored`);

  // The event week and the Throne War slot are set by GMs, with no app update.
  const setCfg = (key, value) => callRpc(GM.token, 'gm_config_set', { key, value, reason: 'package 32 suite: schedule' });
  await expectRpcError(GM.token, 'gm_config_set', { key: 'event_calendar', value: { order: ['harvest'] }, reason: 'bad order' }, /7 event ids/);
  await expectRpcError(GM.token, 'gm_config_set', { key: 'throne_schedule', value: { weekday: 9 }, reason: 'bad day' }, /weekday must be/);
  const week0 = (await callRpc(t, 'daily_view', {})).daily.calendar.map((e) => e.id);
  await setCfg('event_calendar', { order: Array(7).fill('siege') });
  try {
    const week1 = (await callRpc(t, 'daily_view', {})).daily.calendar.map((e) => e.id);
    assert.equal(week1[0], week0[0], 'today keeps its event');
    assert.deepEqual(week1.slice(1), Array(6).fill('siege'), 'the new order starts tomorrow');
  } finally {
    await setCfg('event_calendar', null);
  }
  assert.deepEqual((await callRpc(t, 'daily_view', {})).daily.calendar.map((e) => e.id), week0, 'the built-in week is back');
  const slot = await setCfg('throne_schedule', { weekday: 0, hourUtc: 13, durationMin: 90 });
  assert.equal(slot.value.durationMin, 90);
  await setCfg('throne_schedule', null);
  pass(32, 'GMs reorder the event week (from tomorrow, today unchanged) and move the Throne War slot; bad values refused; defaults restored');

  const dash = await callRpc(GM.token, 'gm_economy_dashboard', {});
  assert.ok(dash.players >= 4 && dash.active24h >= 1);
  assert.ok(dash.gems.sources.length > 0);
  assert.ok(dash.revenue.purchases >= 1 && dash.revenue.totalUsd > 0);
  const mix = dash.payerMix;
  assert.equal(mix.nonPayer + mix.minnow + mix.dolphin + mix.whale, dash.players);
  assert.ok(dash.pass.premiumOwners >= 1);
  const ab = dash.abTests.find((x) => x.id === 'shop_ladder_order');
  assert.ok(ab.variants.reduce((s, v) => s + v.exposed, 0) >= 1, 'exposures counted');
  pass(32, `economy dashboard: ${dash.players} players, ${dash.active24h} active, ${dash.gems.sources.length} Gem sources / ${dash.gems.sinks.length} sinks, US$${dash.revenue.totalUsd} revenue, ARPDAU ${dash.revenue.arpdau}, payer mix adds up, ${dash.pass.premiumOwners} pass owners, A/B exposures counted`);
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — packages 20, 26, 32 (nations, caps + VIP, live-ops) ===');
  const gmDevice = await newPlayer('lgm', 'indonesia');
  await callRpc((await signIn(gmDevice)).token, 'dev_make_moderator', {});
  const GM = { get token() { return this._t; } };
  const who = await nations();
  await caps(who);
  GM._t = (await signIn(gmDevice)).token;
  await vip(await signIn(who.deviceId), GM);
  GM._t = (await signIn(gmDevice)).token;
  GM.refresh = async () => { GM._t = (await signIn(gmDevice)).token; };
  await liveops(await signIn(who.deviceId), GM);
  console.log(`=== All checks passed in ${((Date.now() - started) / 1000).toFixed(1)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
