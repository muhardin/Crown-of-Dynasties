// Public v1.0 suite — package 25 (Kingdom objectives: Kingdom Chronicle and leaderboards).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
// The Throne War is one shared document: this suite resets it with dev_throne_schedule.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [25] ${msg}`);
const tag = () => randTag();
const chronicle = async (who, kind) => (await callRpc(who.token, 'chronicle_view', kind ? { kind } : {})).chronicle;
const boards = async (who) => Object.fromEntries((await callRpc(who.token, 'leaderboards', { limit: 50 })).boards.map((b) => [b.id, b]));

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 25 (Kingdom Chronicle and leaderboards) ===');
  const ids = await Promise.all([newPlayer('ka', 'indonesia'), newPlayer('kb', 'malaysia'), newPlayer('kc', 'indonesia')]);
  const [A, B, C] = await Promise.all(ids.map(signIn));
  await Promise.all([A, B].map((p) => callRpc(p.token, 'dev_grant', { gold: 2000, troops: 200 })));
  const gA = (await callRpc(A.token, 'guild_create', { name: `Chronicle ${Date.now().toString(36)}`, tag: tag(), joinPolicy: 'open' })).created;
  await callRpc(C.token, 'guild_join', { guildId: gA.id });
  const gB = (await callRpc(B.token, 'guild_create', { name: `Annals ${Date.now().toString(36)}`, tag: tag(), joinPolicy: 'open' })).created;

  // --- The Chronicle exists and records the Kingdom's first Guild once.
  const c0 = await chronicle(A);
  assert.ok(c0.day >= 1);
  const first = c0.entries.filter((e) => e.key === 'guild_first');
  assert.equal(first.length, 1, 'the first Guild is recorded once, however many Guilds are founded');
  assert.match(c0.notYet, /Outer Sanctums/);
  pass(`Chronicle open on day ${c0.day} with ${c0.total} entries; "first Guild" recorded once`);

  // --- Entries are keyed: the same milestone twice is one entry; racing writers all land.
  const k = `test_${Date.now().toString(36)}`;
  const once = await Promise.all([1, 2, 3].map(() => callRpc(A.token, 'dev_chronicle', { key: k, text: 'A test milestone' })));
  assert.equal(once.filter((r) => r.added).length, 1, 'the same key is written once');
  const many = await Promise.all([1, 2, 3, 4, 5].map((i) => callRpc(B.token, 'dev_chronicle', { key: `${k}_${i}`, text: `Milestone ${i}` })));
  assert.equal(many.filter((r) => r.added).length, 5, 'five different milestones written at once all land');
  const c1 = await chronicle(B);
  for (let i = 1; i <= 5; i++) assert.ok(c1.entries.some((e) => e.key === `${k}_${i}`));
  pass('three racing writes of one milestone made one entry; five racing different milestones all landed');

  // --- Castle milestones: the first castle at level 10 is recorded once, by name.
  await callRpc(A.token, 'dev_set_building', { building: 'castle', level: 10 });
  await callRpc(A.token, 'get_kingdom', {});
  await callRpc(A.token, 'get_kingdom', {});
  const castleEntries = (await chronicle(A, 'castle')).entries.filter((e) => e.text.includes('level 10'));
  assert.equal(castleEntries.length, 1, 'the "first to level 10" entry is written once');
  pass(`castle milestone: "${castleEntries[0].text}"`);

  // --- Leaderboards: Might, Castle level and Guild level, with the player's own row.
  await callRpc(A.token, 'dev_guild_progress', { xp: 1200 });
  const b0 = await boards(A);
  assert.ok(b0.might.top.length >= 1);
  assert.ok(b0.might.mine && b0.might.mine.ownerId === A.userId);
  assert.equal(b0.castle.mine.score, 10);
  assert.ok(b0.castle.top.some((r) => r.ownerId === A.userId));
  assert.ok(b0.guild.mine && b0.guild.mine.ownerId === gA.id);
  assert.equal(b0.guild.mine.score, 2, 'Guild level 2 after 1,200 XP');
  for (let i = 1; i < b0.might.top.length; i++) assert.ok(b0.might.top[i - 1].score >= b0.might.top[i].score, 'sorted by Might');
  const bB = await boards(B);
  assert.ok(bB.might.mine.ownerId === B.userId);
  assert.ok(bB.might.top.some((r) => r.ownerId === A.userId) || b0.might.top.length >= 50, 'other players appear on the same board');
  pass(`leaderboards: Might #${b0.might.mine.rank}, Castle #${b0.castle.mine.rank} (level 10), Guild #${b0.guild.mine.rank} (level 2)`);

  // --- A Throne War result goes into the Chronicle and the Hall of Fame, once.
  await callRpc(A.token, 'dev_throne_schedule', { startIn: 60, duration: 60, travelSec: 5 });
  await retrying(A.token, 'throne_register', { requestId: rid() });
  await retrying(B.token, 'throne_register', { requestId: rid() });
  await retrying(A.token, 'dev_throne_advance', { seconds: 60 });
  await retrying(A.token, 'throne_march', { requestId: rid(), troops: { infantry: 100, ranged: 0, cavalry: 0 } });
  await retrying(A.token, 'dev_throne_advance', { seconds: 5 });
  await retrying(A.token, 'dev_throne_advance', { seconds: 60 });
  const war = (await retrying(B.token, 'event_hub', {})).war;
  assert.equal(war.winner.guildId, gA.id);
  await Promise.all([retrying(A.token, 'event_hub', {}), retrying(B.token, 'event_hub', {})]);
  const c2 = await chronicle(C, 'throne');
  const wars = c2.entries.filter((e) => e.text.includes(gA.tag));
  assert.equal(wars.length, 1, 'one entry per war');
  assert.equal(wars[0].mine, true, "a member sees their Guild's entry marked");
  const hall = c2.hallOfFame.wins.find((w) => w.guildId === gA.id);
  assert.equal(hall.wins, 1);
  const b1 = await boards(C);
  assert.ok(b1.throne.top.some((r) => r.ownerId === gA.id && r.score === 1));
  pass(`Throne War: "${wars[0].text.slice(0, 80)}…" recorded once; Hall of Fame and the Throne board show 1 win for [${gA.tag}]`);

  console.log(`=== package 25 passed in ${((Date.now() - started) / 1000).toFixed(1)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
