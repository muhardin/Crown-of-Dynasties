// Public v1.0 suite — package 41: Guild and hero social systems.
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [41] ${msg}`);
const kingdom = async (who) => (await callRpc(who.token, 'get_kingdom', {})).kingdom;
const social = async (who) => (await callRpc(who.token, 'guild_social_view', {})).social;
const guildBonus = async (who, queue) => {
  const q = (await callRpc(who.token, 'timer_breakdown', {})).timers.queues.find((x) => x.id === queue);
  const r = q.preview ? q.preview.reductions.find((x) => x.source === 'guild') : null;
  return r ? r.percent : 0;
};

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 41 Guild and hero social systems ===');
  const ids = await Promise.all([newPlayer('sl', 'indonesia'), newPlayer('sm', 'malaysia'), newPlayer('sn', 'malaysia'), newPlayer('so', 'indonesia')]);
  const [L, M, N, O] = await Promise.all(ids.map(signIn));
  const tag = randTag();
  const g = (await callRpc(L.token, 'guild_create', { name: `Social ${Date.now().toString(36)}`, tag, joinPolicy: 'open' })).created;
  for (const p of [M, N]) await callRpc(p.token, 'guild_join', { guildId: g.id });
  for (const p of [L, M, N]) await callRpc(p.token, 'dev_grant', { food: 300000, timber: 300000, gold: 300000, troops: 2000 });

  // ---------------------------------------------------------------- Guild Fortress
  await expectRpcError(M.token, 'guild_fortress', { action: 'start' }, /Only the Leader and Officers/);
  await expectRpcError(M.token, 'guild_fortress', { timber: 1000 }, /lays the foundation first/);
  await callRpc(L.token, 'guild_fortress', { action: 'start' });
  const timber0 = (await kingdom(M)).resources.timber;
  const f1 = await callRpc(M.token, 'guild_fortress', { timber: 60000, gold: 40000 });
  assert.equal(f1.added, 1000);
  assert.equal(f1.levelled, true);
  assert.equal(f1.social.fortress.level, 1);
  assert.equal((await kingdom(M)).resources.timber, timber0 - 60000);
  assert.equal(await guildBonus(L, 'training'), 1, 'the Leader got the Fortress bonus without opening anything');
  await expectRpcError(N.token, 'guild_fortress', { timber: 50 }, /at least 100/);
  pass('only the Leader/Officers lay the foundation; a member\'s 100,000 resources made Lv.1; every member got +1% timers');

  // ---------------------------------------------------------------- Alliance Tech
  await expectRpcError(M.token, 'guild_tech', { techId: 'masonry' }, /Only the Leader and Officers/);
  await expectRpcError(L.token, 'guild_tech', { techId: 'masonry' }, /needs 20000 Gold in the Guild treasury/);
  await callRpc(L.token, 'dev_guild_social', { treasuryGold: 20000 });
  const t1 = await callRpc(L.token, 'guild_tech', { techId: 'masonry' });
  assert.equal(t1.researching, 'masonry');
  await expectRpcError(L.token, 'guild_tech', { techId: 'drill' }, /already researching/);
  assert.equal(await guildBonus(M, 'construction'), 1, 'research not done yet');
  await callRpc(L.token, 'dev_guild_social', { finishTech: true });
  assert.equal(await guildBonus(M, 'construction'), 3, 'Fortress 1% + Masonry Lv.1 2%');
  assert.equal(await guildBonus(M, 'training'), 1);
  // Leaving the Guild ends the bonus at once.
  await callRpc(N.token, 'guild_leave', {});
  assert.equal(await guildBonus(N, 'construction'), 0, 'no Guild bonus after leaving');
  await callRpc(N.token, 'guild_join', { guildId: g.id });
  pass('Alliance Tech: officers only, paid from the treasury, one at a time; Masonry reached members; the bonus stops on leaving');

  // ---------------------------------------------------------------- chat translation
  await callRpc(M.token, 'guild_chat_send', { requestId: rid(), text: 'Attack the citadel now please' });
  await callRpc(L.token, 'guild_chat_send', { requestId: rid(), text: 'Tolong bantu di sini' });
  const chat = (await callRpc(L.token, 'guild_view', {})).guild.chat;
  const enMsg = chat.find((c) => c.text === 'Attack the citadel now please');
  const idMsg = chat.find((c) => c.text === 'Tolong bantu di sini');
  const tId = (await callRpc(L.token, 'guild_chat_translate', { messageId: enMsg.id, to: 'id' })).translation;
  assert.equal(tId.text, 'serang benteng sekarang tolong');
  assert.equal(tId.from, 'en');
  const tMs = (await callRpc(N.token, 'guild_chat_translate', { messageId: enMsg.id, to: 'ms' })).translation;
  assert.equal(tMs.text, 'serang kubu sekarang tolong');
  const tEn = (await callRpc(M.token, 'guild_chat_translate', { messageId: idMsg.id, to: 'en' })).translation;
  assert.equal(tEn.text, 'please help here');
  assert.equal(tEn.from, 'id');
  assert.equal((await callRpc(M.token, 'guild_chat_translate', { messageId: idMsg.id, to: 'en' })).translation.cached, true);
  await expectRpcError(O.token, 'guild_chat_translate', { messageId: idMsg.id, to: 'en' }, /Join a Guild/);
  pass(`chat translation (phrasebook): "${enMsg.text}" → ID "${tId.text}", MS "${tMs.text}"; "${idMsg.text}" → "${tEn.text}"; cached; outsiders cannot read it`);

  // ---------------------------------------------------------------- auto-join rallies
  await expectRpcError(M.token, 'guild_autojoin', { on: true, troops: {} }, /Choose the troops/);
  await callRpc(M.token, 'guild_autojoin', { on: true, troops: { infantry: 100 }, perDay: 1 });
  const inf0 = (await kingdom(M)).troops.infantry;
  const r1 = await callRpc(L.token, 'rally_start', { requestId: rid(), citadelId: 'citadel_n', waitSec: 60, troops: { infantry: 100 } });
  assert.equal(r1.autoJoined, 1);
  const mk = await kingdom(M);
  assert.equal(mk.rally.rallyId, r1.started);
  assert.equal(mk.troops.infantry, inf0 - 100);
  assert.ok(r1.citadel.rally.participants.some((p) => p.userId === M.userId));
  await callRpc(L.token, 'rally_leave', { requestId: rid(), rallyId: r1.started }); // the opener withdrawing cancels it
  assert.equal((await kingdom(M)).troops.infantry, inf0, 'cancelling the rally sent the auto-joined troops home');
  const r2 = await callRpc(L.token, 'rally_start', { requestId: rid(), citadelId: 'citadel_n', waitSec: 60, troops: { infantry: 100 } });
  assert.equal(r2.autoJoined, 0, 'the daily auto-join limit (1) is used up');
  await callRpc(L.token, 'rally_leave', { requestId: rid(), rallyId: r2.started });
  pass('auto-join: a saved mix joined a new rally by itself, went home when it was cancelled, and stopped at the daily limit');

  // ---------------------------------------------------------------- hero lending
  const lk = await kingdom(L);
  const lendId = lk.unlockedHeroes.map((h) => h.heroId).find((id) => !mk.unlockedHeroes.some((h) => h.heroId === id));
  await expectRpcError(L.token, 'hero_lend', { action: 'offer', heroId: 'cn_lu_bu' }, /a hero you own/);
  await callRpc(L.token, 'hero_lend', { action: 'offer', heroId: lendId });
  await expectRpcError(L.token, 'hero_lend', { action: 'borrow', lenderId: L.userId }, /your own hero/);
  await expectRpcError(O.token, 'hero_lend', { action: 'borrow', lenderId: L.userId }, /Join a Guild/);
  await expectRpcError(M.token, 'arena_team_set', { heroIds: [lendId] }, /own or have borrowed/);
  await callRpc(M.token, 'hero_lend', { action: 'borrow', lenderId: L.userId });
  await expectRpcError(N.token, 'hero_lend', { action: 'borrow', lenderId: L.userId }, /Someone else is borrowing/);
  await expectRpcError(L.token, 'hero_lend', { action: 'withdraw' }, /out on loan/);
  await callRpc(M.token, 'arena_team_set', { heroIds: [lendId] });
  let ar = (await callRpc(M.token, 'arena_view', {})).arena;
  const lentUnit = ar.team.units.find((u) => u.heroId === lendId);
  assert.ok(lentUnit && lentUnit.lentBy, 'the borrowed hero fights in the Arena, marked as lent');
  await callRpc(M.token, 'hero_lend', { action: 'return' });
  ar = (await callRpc(M.token, 'arena_view', {})).arena;
  assert.ok(!ar.team.units.some((u) => u.heroId === lendId && !u.loan), 'returned: the hero left the team');
  await callRpc(L.token, 'hero_lend', { action: 'withdraw' });
  pass(`hero lending: ${lendId} lent to a Guildmate only, one borrower at a time, used in the Arena, returned, then withdrawn`);

  // ---------------------------------------------------------------- historical hero bonds
  for (const h of ['my_mat_kilau', 'my_tok_janggut']) {
    await callRpc(M.token, 'dev_hero', { heroId: h, shards: 10 });
    await callRpc(M.token, 'hero_recruit', { heroId: h });
  }
  await callRpc(M.token, 'arena_team_set', { heroIds: ['my_mat_kilau'] });
  const solo = (await callRpc(M.token, 'arena_view', {})).arena.team.units.find((u) => u.heroId === 'my_mat_kilau');
  await callRpc(M.token, 'arena_team_set', { heroIds: ['my_mat_kilau', 'my_tok_janggut'] });
  const pair = (await callRpc(M.token, 'arena_view', {})).arena.team;
  const bonded = pair.units.find((u) => u.heroId === 'my_mat_kilau');
  assert.deepEqual(pair.bonds, ['Malayan Resistance']);
  assert.equal(bonded.atk, Math.round(solo.atk * 1.1));
  assert.equal(bonded.def, Math.round(solo.def * 1.1));
  pass(`hero bonds: Mat Kilau with Tok Janggut forms "Malayan Resistance" (Attack ${solo.atk} → ${bonded.atk})`);

  // ---------------------------------------------------------------- mentorship
  await expectRpcError(L.token, 'guild_mentor', { action: 'offer', menteeId: N.userId }, /Castle level 10/);
  await callRpc(L.token, 'dev_set_building', { building: 'castle', level: 10 });
  await callRpc(N.token, 'dev_referral', { ageDays: 30 });
  await expectRpcError(L.token, 'guild_mentor', { action: 'offer', menteeId: N.userId }, /first 14 days/);
  await callRpc(N.token, 'dev_referral', { ageDays: 2 });
  await callRpc(L.token, 'guild_mentor', { action: 'offer', menteeId: N.userId });
  await expectRpcError(M.token, 'guild_mentor', { action: 'accept', mentorId: L.userId }, /No mentor offer/);
  await callRpc(N.token, 'guild_mentor', { action: 'accept', mentorId: L.userId });
  await callRpc(N.token, 'dev_set_building', { building: 'castle', level: 8 });
  await Promise.all([social(N), social(L)]).catch(() => {});
  await social(N);
  await social(L);
  const lMail = (await callRpc(L.token, 'mail_list', {})).mail.filter((m) => m.title === 'Mentor reward');
  const nMail = (await callRpc(N.token, 'mail_list', {})).mail.filter((m) => m.title === 'Mentee reward');
  assert.equal(lMail.length, 2, 'Castle 6 and 8 each paid the mentor once');
  assert.equal(nMail.length, 2, 'and the mentee once');
  const s = await social(N);
  assert.deepEqual(s.mentors[0].paid.sort(), [6, 8]);
  pass('mentorship: mentor needs Castle 10, mentee under 14 days, mentee accepts; milestones 6 and 8 paid once to each side even with views racing');

  console.log(`=== ALL PACKAGE 41 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
