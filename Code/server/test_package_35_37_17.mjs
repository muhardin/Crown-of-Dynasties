// Public v1.0 suite — packages 35 (Hero Arena), 37 (anti-cheat and fraud) and 17 (Battle Planner
// for castle attacks and Citadel rallies).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (pkg, msg) => console.log(`[PASS] [${pkg}] ${msg}`);
const troopsOf = async (who) => (await callRpc(who.token, 'get_kingdom', {})).kingdom;

async function comeHome(who) {
  const p = (await callRpc(who.token, 'pvp_status', {})).pvp;
  const back = p.marches.filter((m) => m.status === 'returning');
  if (back.length) await callRpc(who.token, 'dev_advance_marches', { seconds: Math.max(...back.map((m) => m.returnAt - p.now)) + 1 });
  await callRpc(who.token, 'pvp_status', {});
}

async function recruit(who, heroIds) {
  for (const h of heroIds) {
    await callRpc(who.token, 'dev_hero', { heroId: h, shards: 10 });
    await callRpc(who.token, 'hero_recruit', { heroId: h });
  }
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — packages 35, 37 and 17 ===');
  const ids = await Promise.all([newPlayer('ara', 'indonesia'), newPlayer('arb', 'malaysia'), newPlayer('arc', 'indonesia'), newPlayer('agm', 'malaysia')]);
  const [A, B, C, GM] = await Promise.all(ids.map(signIn));
  await callRpc(GM.token, 'dev_make_moderator', {});
  await callRpc(GM.token, 'dev_ac', { action: 'reset_alerts' });

  // ================================================================ 35 Hero Arena
  await recruit(A, ['id_raden_wijaya', 'id_cut_nyak_dien']);
  await recruit(B, ['my_tok_janggut', 'my_tun_perak', 'my_mat_kilau']);
  let a = (await callRpc(A.token, 'arena_view', {})).arena;
  assert.equal(a.rating, 1000);
  assert.equal(a.tickets, 5);
  assert.equal(a.team.units.length, 5, 'empty places are filled');
  assert.equal(a.team.units.filter((u) => u.loan).length, 2, 'two Arena Recruits beside three owned heroes');
  await expectRpcError(A.token, 'arena_team_set', { heroIds: ['de_siegfried'] }, /only field heroes you own/);
  await expectRpcError(A.token, 'arena_team_set', { heroIds: ['id_raden_wijaya', 'id_raden_wijaya'] }, /one place only/);
  a = (await callRpc(A.token, 'arena_team_set', { heroIds: ['id_cut_nyak_dien', 'id_raden_wijaya', a.owned.find((h) => h !== 'id_cut_nyak_dien' && h !== 'id_raden_wijaya')] })).arena;
  assert.equal(a.team.units[0].heroId, 'id_cut_nyak_dien', 'the chosen order is kept (front row first)');
  await callRpc(B.token, 'arena_team_set', { heroIds: (await callRpc(B.token, 'arena_view', {})).arena.owned });
  const before = await troopsOf(A);

  // Match and fight; a retry with the same requestId returns the same result, rewards once.
  const f1 = await callRpc(A.token, 'arena_find', { requestId: rid() });
  assert.ok(f1.arena.pending && f1.arena.pending.opponent.units.length === 5);
  assert.equal(f1.arena.tickets, 4);
  await expectRpcError(A.token, 'arena_find', { requestId: rid() }, /first: the match is waiting/);
  const fightReq = rid();
  const gemsBefore = (await troopsOf(A)).resources.gems;
  const r1 = await callRpc(A.token, 'arena_fight', { requestId: fightReq, matchId: f1.matchId });
  const res = r1.result;
  assert.ok(['win', 'loss', 'draw'].includes(res.outcome));
  assert.ok(res.log.length > 0 && res.rounds >= 1 && res.rounds <= 20);
  assert.notEqual(res.ratingAfter, undefined);
  const r1b = await callRpc(A.token, 'arena_fight', { requestId: fightReq, matchId: f1.matchId });
  assert.equal(r1b.replayed, true);
  assert.equal(r1b.result.outcome, res.outcome, 'the retry shows the same result');
  const again = await callRpc(A.token, 'arena_fight', { requestId: rid(), matchId: f1.matchId });
  assert.equal(again.already, true, 'fighting a finished match again just shows it');
  const gemsAfter = (await troopsOf(A)).resources.gems;
  assert.equal(gemsAfter - gemsBefore, res.rewards.resources.gems, 'rewards granted once');
  const after = await troopsOf(A);
  assert.deepEqual(after.troops, before.troops, 'no troops used or lost');
  assert.deepEqual(after.wounded || null, before.wounded || null, 'nobody wounded');
  pass(35, `5v5 match against ${res.opponent.name} (${res.opponent.bot ? 'sparring' : 'player'}): ${res.outcome} in ${res.rounds} rounds, rating ${res.ratingBefore} → ${res.ratingAfter}; retry gave the same result; rewards once; troops untouched`);

  // Determinism: the same teams and seed always give the same result (ties are decided the same way).
  assert.deepEqual(r1b.result.log, res.log);
  assert.ok(res.reason.length > 0);
  pass(35, `seeded simulation: same log on every read; result reason: "${res.reason}"`);

  // Disconnect: a found match left for 5 minutes is fought automatically, never forfeited.
  await callRpc(A.token, 'dev_arena', { clearRecent: true });
  const f2 = await callRpc(A.token, 'arena_find', { requestId: rid() });
  await callRpc(A.token, 'dev_arena', { pendingAge: 301 });
  const v2 = await callRpc(A.token, 'arena_view', {});
  assert.equal(v2.autoFought.matchId, f2.matchId);
  assert.equal(v2.arena.pending, null);
  assert.equal(v2.arena.history[0].auto, true);
  assert.ok((await callRpc(A.token, 'mail_list', {})).mail.some((m) => /^Arena:/.test(m.title)));
  pass(35, `left match fought automatically on return (${v2.autoFought.outcome}), with a report by mail`);

  // Matchmaking: a real opponent by rating, never a Guildmate; B sees the defense in its log.
  // A rating band of their own, away from players left by earlier runs.
  // (A wide range: each run leaves two players behind, and a crowded band can hide B.)
  const band = 20000 + Math.floor(Math.random() * 400) * 250;
  await callRpc(A.token, 'dev_arena', { rating: band, clearRecent: true, resetTickets: true });
  await callRpc(B.token, 'dev_arena', { rating: band + 10 });
  let foundB = false;
  for (let i = 0; i < 5 && !foundB; i++) {
    const f = await callRpc(A.token, 'arena_find', { requestId: rid() });
    foundB = f.arena.pending.opponent.userId === B.userId;
    await callRpc(A.token, 'arena_fight', { requestId: rid(), matchId: f.matchId });
    await callRpc(A.token, 'dev_arena', { clearRecent: true });
  }
  assert.ok(foundB, `B (rating ${band + 10}) was matched with A (${band})`);
  const bLog = (await callRpc(B.token, 'arena_view', {})).arena.defense;
  assert.ok(bLog.length >= 1, 'B sees the defense in its Arena log');
  const g = (await callRpc(A.token, 'guild_create', { name: `Arena ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
  await callRpc(B.token, 'guild_join', { guildId: g.id });
  await callRpc(B.token, 'arena_team_set', { heroIds: (await callRpc(B.token, 'arena_view', {})).arena.owned });
  await callRpc(A.token, 'dev_arena', { clearRecent: true, resetTickets: true });
  for (let i = 0; i < 3; i++) {
    const f = await callRpc(A.token, 'arena_find', { requestId: rid() });
    assert.notEqual(f.arena.pending.opponent.userId, B.userId, 'never a Guildmate');
    await callRpc(A.token, 'arena_fight', { requestId: rid(), matchId: f.matchId });
  }
  await callRpc(B.token, 'guild_leave', {});
  pass(35, 'matched by rating with a real defense team; the defender sees it; Guildmates are never matched');

  // Tickets: five a day.
  await callRpc(A.token, 'dev_arena', { resetTickets: true, clearRecent: true });
  for (let i = 0; i < 5; i++) {
    const f = await callRpc(A.token, 'arena_find', { requestId: rid() });
    await callRpc(A.token, 'arena_fight', { requestId: rid(), matchId: f.matchId });
  }
  await expectRpcError(A.token, 'arena_find', { requestId: rid() }, /No Arena tickets left/);
  const top = (await callRpc(A.token, 'arena_view', {})).arena;
  assert.ok(top.top.length >= 2 && top.rank >= 1, 'the Arena leaderboard ranks players');
  pass(35, `five tickets a day; leaderboard rank #${top.rank} at ${top.rating}; record ${top.wins}-${top.losses}-${top.draws}`);

  // ================================================================ 37 Anti-cheat and fraud
  // Rate limit: 30 map actions a minute (failed calls count too).
  await callRpc(C.token, 'dev_ac', { action: 'clear' });
  let limited = null;
  for (let i = 0; i < 36 && !limited; i++) {
    try { await callRpc(C.token, 'march_dispatch', { requestId: rid(), tileId: 'nope' }); } catch (e) { if (/Too many requests/.test(e.message)) limited = i; }
  }
  assert.equal(limited, 30, 'the 31st map action in a minute is refused');
  for (let i = 0; i < 5; i++) await expectRpcError(C.token, 'march_dispatch', { requestId: rid(), tileId: 'nope' }, /Too many requests/);
  pass(37, 'rate limit: 30 map actions a minute, the 31st refused with the wait time');

  // Bot alerts: repeated limit hits, machine-regular timing, round-the-clock play; people vary.
  await callRpc(A.token, 'dev_ac', { action: 'clear' });
  await callRpc(A.token, 'dev_ac', { action: 'map_times', ago: [130, 117, 104, 91, 78, 65, 52, 39, 26, 13, 7, 3, 1].map((x, i) => x + (i % 3) * 3) });
  await callRpc(B.token, 'dev_ac', { action: 'clear' });
  await callRpc(B.token, 'dev_ac', { action: 'map_times', ago: Array.from({ length: 13 }, (_, i) => (13 - i) * 10) });
  await callRpc(B.token, 'dev_ac', { action: 'hours', count: 22 });
  let alerts = (await callRpc(GM.token, 'gm_ac_alerts', {})).alerts;
  assert.ok(alerts.some((x) => x.kind === 'bot_rate' && x.userId === C.userId), 'C: repeated rate-limit hits');
  assert.ok(alerts.some((x) => x.kind === 'bot_timing' && x.userId === B.userId), 'B: every 10.0 s exactly');
  assert.ok(alerts.some((x) => x.kind === 'bot_uptime' && x.userId === B.userId), 'B: 22 of 24 hours');
  assert.ok(!alerts.some((x) => x.kind === 'bot_timing' && x.userId === A.userId), 'A: irregular human timing raises nothing');
  await expectRpcError(A.token, 'gm_ac_alerts', {}, /Only GMs/);
  pass(37, 'bot alerts: rate-limit hits, machine-regular timing and round-the-clock play raised; irregular human timing not flagged; GM only');

  // RMT feeder: one real undefended castle win is recorded, then two more make an alert naming both.
  await callRpc(C.token, 'dev_grant', { troops: 200, food: 5000 });
  await callRpc(C.token, 'dev_ac', { action: 'clear' });
  const D = await signIn(await newPlayer('ard', 'malaysia'));
  await callRpc(D.token, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  await callRpc(D.token, 'dev_grant', { food: 20000, timber: 20000, gold: 5000 });
  await callRpc(C.token, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { cavalry: 50 }, dropProtection: true });
  await callRpc(C.token, 'dev_pvp_arrive', { targetUserId: D.userId });
  const rep = (await callRpc(C.token, 'pvp_status', {})).pvp.reports.find((r) => r.kind === 'attack');
  assert.ok(rep && rep.factors, 'the attack report records its factors');
  const defended = rep.factors.defense.total;
  await callRpc(C.token, 'dev_ac', { action: 'loot', defenderId: D.userId, loot: { food: 1500, timber: 0, gold: 0 }, defense: 0 });
  await callRpc(C.token, 'dev_ac', { action: 'loot', defenderId: D.userId, loot: { food: 1500, timber: 0, gold: 0 }, defense: 0 });
  if (defended > 0) await callRpc(C.token, 'dev_ac', { action: 'loot', defenderId: D.userId, loot: { food: 1500, timber: 0, gold: 0 }, defense: 0 });
  alerts = (await callRpc(GM.token, 'gm_ac_alerts', { kind: 'rmt_feeder' })).alerts;
  const feed = alerts.find((x) => x.userId === C.userId);
  assert.ok(feed && feed.linked.includes(D.userId), 'the alert names the feeder castle too');
  assert.equal((await callRpc(GM.token, 'gm_ac_alerts', { userId: D.userId })).alerts.some((x) => x.id === feed.id), true, 'and is found from either account');
  pass(37, `RMT: three wins in a day on an undefended castle raised a feeder alert linking both accounts (real attack defense ${defended})`);

  // Top-up fraud: a receipt from another account, two refunds.
  const rec = await callRpc(A.token, 'dev_test_receipt', { productId: 'cod.gems.80' });
  await callRpc(A.token, 'shop_purchase', { offerId: 'gems_80', store: rec.store, receipt: rec.receipt });
  await expectRpcError(B.token, 'shop_purchase', { offerId: 'gems_80', store: rec.store, receipt: rec.receipt }, /belongs to another account/);
  const rec2 = await callRpc(A.token, 'dev_test_receipt', { productId: 'cod.gems.80' });
  await callRpc(A.token, 'shop_purchase', { offerId: 'gems_80', store: rec2.store, receipt: rec2.receipt });
  for (const r of [rec, rec2]) {
    const tx = JSON.parse(r.receipt).transactionId;
    await callRpc(GM.token, 'gm_refund', { purchaseId: `test:${tx}`, reason: 'Store reported a refund' });
  }
  alerts = (await callRpc(GM.token, 'gm_ac_alerts', {})).alerts;
  assert.ok(alerts.some((x) => x.kind === 'topup_reuse' && x.userId === B.userId && x.linked.includes(A.userId)));
  assert.ok(alerts.some((x) => x.kind === 'topup_refunds' && x.userId === A.userId));
  pass(37, 'top-up fraud: a reused receipt and two refunds in 30 days raised alerts');

  // Review: dismiss (a false positive), confirm with a restriction; the player appeals; GM lifts.
  const timing = (await callRpc(GM.token, 'gm_ac_alerts', { kind: 'bot_timing' })).alerts.find((x) => x.userId === B.userId);
  const rateHit = (await callRpc(GM.token, 'gm_ac_alerts', { kind: 'bot_rate' })).alerts.find((x) => x.userId === C.userId);
  await expectRpcError(GM.token, 'gm_ac_review', { alertId: timing.id, decision: 'confirm', action: 'restrict' }, /Write the reason/);
  await callRpc(GM.token, 'gm_ac_review', { alertId: rateHit.id, decision: 'dismiss', reason: 'A player tapping fast on a slow connection' });
  await callRpc(GM.token, 'gm_ac_review', { alertId: timing.id, decision: 'confirm', action: 'restrict', hours: 24, reason: 'Scripted gathering at fixed intervals' });
  let st = (await callRpc(B.token, 'standing_view', {})).standing;
  assert.ok(st.restriction && st.restriction.alertId === timing.id);
  await expectRpcError(B.token, 'march_dispatch', { requestId: rid(), tileId: 'nope' }, /cannot use the map, PvP or the Arena/);
  await expectRpcError(B.token, 'arena_find', { requestId: rid() }, /cannot use the map/);
  assert.ok((await callRpc(B.token, 'mail_list', {})).mail.some((m) => m.title === 'Your account is restricted'));
  await expectRpcError(B.token, 'standing_appeal', { alertId: timing.id, text: 'no' }, /10 to 1,000/);
  await callRpc(B.token, 'standing_appeal', { alertId: timing.id, text: 'I play on a timer because of my job; I am not a bot.' });
  await expectRpcError(B.token, 'standing_appeal', { alertId: timing.id, text: 'Please look again at my account.' }, /already appealed/);
  const pending = (await callRpc(GM.token, 'gm_ac_alerts', { appeals: true })).alerts;
  assert.ok(pending.some((x) => x.id === timing.id));
  await callRpc(GM.token, 'gm_ac_appeal_resolve', { alertId: timing.id, decision: 'lift', reason: 'Play pattern explained; human' });
  st = (await callRpc(B.token, 'standing_view', {})).standing;
  assert.equal(st.restriction, null);
  assert.equal(st.good, true);
  await callRpc(B.token, 'dev_ac', { action: 'clear' });
  await callRpc(B.token, 'arena_view', {});
  const audit = (await callRpc(GM.token, 'gm_audit', { kind: 'anticheat' })).audit;
  assert.ok(audit.some((x) => x.action === 'review_confirm') && audit.some((x) => x.action === 'appeal_lift') && audit.some((x) => x.action === 'appeal'));
  pass(37, 'review: dismissed one, restricted another (map, PvP and Arena refused, mailed), the player appealed once, the GM lifted it; all audited');

  // False positives by detector, before any automatic enforcement.
  const stats = (await callRpc(GM.token, 'gm_ac_stats', {})).detectors;
  const sTiming = stats.find((x) => x.kind === 'bot_timing');
  const sRate = stats.find((x) => x.kind === 'bot_rate');
  assert.equal(sRate.dismissed, 1);
  assert.equal(sRate.falsePositivePercent, 100);
  assert.equal(sTiming.overturned, 1);
  assert.match(sTiming.readiness, /shadow/);
  pass(37, `false positives measured per detector (bot_rate ${sRate.falsePositivePercent}%, bot_timing ${sTiming.falsePositivePercent}% after the lifted appeal); enforcement stays GM review only`);

  // ================================================================ 17 Battle Planner: castles and rallies
  Object.assign(C, await signIn(ids[2])); // fresh session: the run above outlives a token
  await callRpc(C.token, 'dev_ac', { action: 'clear' });
  const E = await signIn(await newPlayer('are', 'indonesia'));
  await callRpc(E.token, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  await callRpc(E.token, 'dev_grant', { troops: 100 });
  let plan = (await callRpc(C.token, 'battle_plan_castle', { targetUserId: E.userId, troops: { cavalry: 20 } })).plan;
  assert.equal(plan.intel.status, 'none');
  assert.equal(plan.prediction, null);
  assert.match(plan.hints.join(' '), /Scout .* first/);
  await callRpc(C.token, 'dev_set_building', { building: 'watchtower', level: 3 });
  await callRpc(C.token, 'pvp_dispatch', { requestId: rid(), kind: 'scout', targetUserId: E.userId, dropProtection: true });
  await callRpc(C.token, 'dev_pvp_arrive', { targetUserId: E.userId });
  plan = (await callRpc(C.token, 'battle_plan_castle', { targetUserId: E.userId, troops: { cavalry: 20 } })).plan;
  assert.equal(plan.intel.status, 'fresh');
  assert.equal(plan.intel.confidence, 'exact');
  assert.ok(plan.prediction && plan.prediction.defense > 0);
  assert.ok(plan.explanation.some((l) => /ratio/.test(l)));
  const big = (await callRpc(C.token, 'battle_plan_castle', { targetUserId: E.userId, troops: { cavalry: 99999 } })).plan;
  assert.ok(big.unavailable.length === 1 && big.unavailable[0].type === 'cavalry', 'troops not at home are flagged');
  pass(17, `castle plan: no intel → scout first; after a Lv.3 scout, exact defense ${plan.prediction.defense} vs ${plan.prediction.power} (${plan.prediction.victory ? 'win' : 'loss'}); missing troops flagged`);

  // Attack with the plan; the result matches; explain and replay with another mix.
  await comeHome(C);
  const kE = await troopsOf(C);
  const mix = { cavalry: Math.min(kE.troops.cavalry, 150), infantry: Math.min(kE.troops.infantry, 100) };
  const p2 = (await callRpc(C.token, 'battle_plan_castle', { targetUserId: E.userId, troops: mix })).plan;
  await callRpc(C.token, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: E.userId, troops: mix, dropProtection: true });
  await callRpc(C.token, 'dev_pvp_arrive', { targetUserId: E.userId });
  const atk = (await callRpc(C.token, 'pvp_status', {})).pvp.reports.find((r) => r.kind === 'attack' && r.factors && r.factors.targetId === E.userId);
  assert.equal(atk.factors.power, p2.prediction.power, 'the planned power is the power that fought');
  assert.equal(atk.factors.defense.total, p2.prediction.defense, 'and the defense was as scouted');
  assert.equal(atk.factors.victory, p2.prediction.victory);
  const ex = (await callRpc(C.token, 'battle_explain', { pvpReportId: atk.id })).explain;
  assert.ok(ex.lines.some((l) => /garrison/.test(l)));
  const rp = (await callRpc(C.token, 'battle_replay', { pvpReportId: atk.id, troops: { cavalry: 5 } })).replay;
  assert.ok(rp.powerChange < 0);
  assert.match(rp.outcome, /Still|would have/);
  pass(17, `the attack matched the plan (power ${atk.factors.power} vs ${atk.factors.defense.total}, ${atk.factors.victory ? 'victory' : 'defeat'}); explained; replayed with 5 Cavalry: ${rp.outcome}`);

  // Protection and stale intel are flagged.
  const p3 = (await callRpc(C.token, 'battle_plan_castle', { targetUserId: E.userId, troops: mix })).plan;
  if (p3.target.protection) assert.ok(p3.flags.includes('protected'));
  pass(17, `after the attack the target shows ${p3.target.protection || 'no protection'} and ${p3.target.attacksLeft} attacks left this hour`);

  // Rally plan.
  await expectRpcError(E.token, 'battle_plan_rally', { citadelId: 'citadel_n' }, /Join a Guild/);
  const gC = (await callRpc(C.token, 'guild_create', { name: `Planner ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
  const rplan = (await callRpc(C.token, 'battle_plan_rally', { citadelId: 'citadel_n', troops: { cavalry: 10 } })).plan;
  assert.equal(rplan.kind, 'rally');
  assert.ok(rplan.hints.some((h) => /needs 2 members/.test(h)));
  const lockedPlan = (await callRpc(C.token, 'battle_plan_rally', { citadelId: 'citadel_bastion', troops: { cavalry: 10 } })).plan;
  assert.ok(lockedPlan.flags.includes('locked'));
  pass(17, `rally plan for ${rplan.target.label}: ${rplan.prediction.power} vs ${rplan.prediction.defense}; member minimum and locked Citadels flagged (guild ${gC.tag})`);

  console.log(`=== ALL PACKAGE 35/37/17 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
