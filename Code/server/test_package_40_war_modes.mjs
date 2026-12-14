// Public v1.0 suite — package 40: Larger war modes (pilots of all eight on the war-front engine).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [40] ${msg}`);
const kingdom = async (who) => (await callRpc(who.token, 'get_kingdom', {})).kingdom;
const home = async (who) => { const t = (await kingdom(who)).troops; return t.infantry + t.ranged + t.cavalry; };
const view = async (who, kind) => (await callRpc(who.token, 'front_view', { kind })).front;
const fort = (f, id) => f.forts.find((x) => x.id === id);
const send = (who, kind, fortId, n) => callRpc(who.token, 'front_send', { kind, fortId, troops: { infantry: n } });

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 40 Larger war modes ===');
  const ids = await Promise.all([newPlayer('wa', 'indonesia'), newPlayer('wb', 'malaysia'), newPlayer('wc', 'indonesia'), newPlayer('wd', 'malaysia'), newPlayer('wg', 'indonesia')]);
  const [A, B, C, D, GM] = await Promise.all(ids.map(signIn));
  await callRpc(GM.token, 'dev_make_moderator', {});
  const base = 700 + Math.floor(Math.random() * 100);
  const [ra, rb, rc] = [base, base + 1000, base + 2000];
  await callRpc(A.token, 'dev_front', { realm: ra });
  await callRpc(B.token, 'dev_front', { realm: rb });
  await callRpc(C.token, 'dev_front', { realm: rc });
  for (const p of [A, B, C, D]) await callRpc(p.token, 'dev_grant', { troops: 30000 });
  const gm = (mode, extra = {}) => callRpc(GM.token, 'gm_war_mode_start', { mode, registerSec: 60, battleSec: 1800, travelSec: 0, ...extra });
  const shift = (kind, s) => callRpc(GM.token, 'dev_front', { kind, shift: s });
  const finish = async (kind) => { await shift(kind, 2000); };
  // Close anything a previous run left open.
  for (const m of ['tri_realm', 'grand_emperor', 'guild_arena', 'nations_cup', 'naval_armada', 'equalized', 'blood_moon', 'imperial_invasion']) {
    await callRpc(GM.token, 'gm_war_mode_abort', { mode: m, reason: 'Suite reset before the run' }).catch(() => {});
  }
  await expectRpcError(A.token, 'gm_war_mode_start', { mode: 'tri_realm', realms: [ra, rb, rc] }, /Only GMs/);
  await expectRpcError(GM.token, 'gm_war_mode_start', { mode: 'shadow_war' }, /Choose a war mode/);

  // ---------------------------------------------------------------- Tri-Realm
  await expectRpcError(GM.token, 'gm_war_mode_start', { mode: 'tri_realm', realms: [ra, rb] }, /needs 3 Kingdoms/);
  await gm('tri_realm', { realms: [ra, rb, rc] });
  await expectRpcError(GM.token, 'gm_war_mode_start', { mode: 'tri_realm', realms: [ra, rb, rc] }, /already running/);
  for (const p of [A, B, C]) await callRpc(p.token, 'front_register', { kind: 'tri_realm' });
  await expectRpcError(D.token, 'front_register', { kind: 'tri_realm' }, /not in this event/);
  await shift('tri_realm', 61);
  await send(A, 'tri_realm', 'fort_crown', 3000);
  await send(B, 'tri_realm', 'fort_hill', 3000);
  await send(C, 'tri_realm', 'fort_north', 3000);
  await finish('tri_realm');
  let f = await view(A, 'tri_realm');
  assert.equal(f.phase, 'ended');
  assert.equal(f.sides.length, 3);
  assert.equal(f.winner, `Kingdom ${ra}`, f.reason);
  const scores = f.sides.map((s) => s.score).sort((x, y) => y - x);
  assert.ok(scores[0] > scores[1] && scores[1] > scores[2], 'Crown > Hill > North');
  for (const p of [A, B, C]) { await callRpc(p.token, 'front_claim', { kind: 'tri_realm' }); assert.equal((await callRpc(p.token, 'front_claim', { kind: 'tri_realm' })).already, true); }
  pass(`Tri-Realm: three Kingdoms only, one at a time; ${f.reason}; each side claimed once`);

  // ---------------------------------------------------------------- Grand Emperor
  await gm('grand_emperor', { realms: [ra, rb] });
  for (const p of [A, B]) await callRpc(p.token, 'front_register', { kind: 'grand_emperor' });
  await shift('grand_emperor', 61);
  f = await view(A, 'grand_emperor');
  assert.ok(fort(f, 'imperial_throne'), 'the Imperial Throne replaces the Crown Citadel');
  await send(A, 'grand_emperor', 'imperial_throne', 3000);
  await finish('grand_emperor');
  f = await view(B, 'grand_emperor');
  assert.equal(f.grandEmperor.userId, A.userId);
  pass(`Grand Emperor: the Imperial Throne decided it (${f.reason}); ${f.grandEmperor.name} proclaimed Grand Emperor`);

  // ---------------------------------------------------------------- Guild War Arena (a tie)
  // Three-letter tags collide with Guilds left by earlier runs now and then: try another tag.
  const mk = async (who, pre) => {
    for (let i = 0; ; i++) {
      try { return (await callRpc(who.token, 'guild_create', { name: `${pre} ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created; }
      catch (e) { if (i >= 5 || !/tag is taken/.test(String(e))) throw e; }
    }
  };
  await mk(A, 'Garuda'); await mk(B, 'Harimau'); await mk(C, 'Elang');
  await gm('guild_arena');
  await callRpc(A.token, 'front_register', { kind: 'guild_arena' });
  await callRpc(B.token, 'front_register', { kind: 'guild_arena' });
  await expectRpcError(C.token, 'front_register', { kind: 'guild_arena' }, /full \(2 Guilds\)/);
  await shift('guild_arena', 61);
  await Promise.all([send(A, 'guild_arena', 'arena_west', 2000), send(B, 'guild_arena', 'arena_east', 2000)]);
  await finish('guild_arena');
  f = await view(A, 'guild_arena');
  assert.equal(f.winner, '');
  assert.match(f.reason, /A draw on \d+ points/);
  const ga = await callRpc(A.token, 'front_claim', { kind: 'guild_arena' });
  assert.ok(!/Banner Scroll/.test(ga.granted), 'no winner bonus in a draw');
  pass(`Guild War Arena: two Guilds only; equal forts at the same moment → ${f.reason}; rewards without a winner bonus`);

  // ---------------------------------------------------------------- Nations Cup (aborted)
  await gm('nations_cup', { nations: ['indonesia', 'malaysia'] });
  await callRpc(A.token, 'front_register', { kind: 'nations_cup' });
  await callRpc(B.token, 'front_register', { kind: 'nations_cup' });
  f = await view(A, 'nations_cup');
  assert.deepEqual(f.sides.map((s) => s.name).sort(), ['Indonesia', 'Malaysia']);
  assert.equal(f.sides.find((s) => s.mine).name, 'Indonesia');
  await shift('nations_cup', 61);
  const aHome = await home(A);
  await send(A, 'nations_cup', 'fort_north', 3000); // takes it, 10% wounded
  await view(A, 'nations_cup');
  await expectRpcError(A.token, 'gm_war_mode_abort', { mode: 'nations_cup', reason: 'x' }, /Only GMs/);
  const ab = await callRpc(GM.token, 'gm_war_mode_abort', { mode: 'nations_cup', reason: 'Server maintenance window' });
  assert.ok(ab.returned >= 3000);
  assert.equal(await home(A), aHome, 'an abort brings every troop home, the wounded included');
  await expectRpcError(A.token, 'front_claim', { kind: 'nations_cup' }, /aborted/);
  assert.ok((await callRpc(A.token, 'mail_list', {})).mail.some((m) => m.title === 'Nations Cup aborted'));
  pass('Nations Cup: sides by nation; a GM abort returned all troops (wounded too), mailed players and paid no rewards');

  // ---------------------------------------------------------------- Naval Armada (travel and reconnect)
  await callRpc(GM.token, 'gm_war_mode_start', { mode: 'naval_armada', realms: [ra, rb], registerSec: 60, battleSec: 1800 });
  await callRpc(A.token, 'front_register', { kind: 'naval_armada' });
  await shift('naval_armada', 61);
  const before = fort(await view(A, 'naval_armada'), 'harbour_isle');
  assert.ok(before.travelSec >= 120 && before.travelSec <= 600 && before.route, `each harbour shows its own sailing time from the real coast: ${JSON.stringify(before)}`);
  const sail = await send(A, 'naval_armada', 'harbour_isle', 3000);
  const sailSec = sail.sent.arriveAt - Math.floor(Date.now() / 1000);
  assert.ok(Math.abs(sail.sent.travelSec - before.travelSec) <= 1 && sailSec >= before.travelSec - 3, `the fleet sails for the time the view showed (${sailSec}s vs ${before.travelSec}s)`);
  Object.assign(A, await signIn(ids[0])); // reconnect
  f = await view(A, 'naval_armada');
  assert.equal(f.marching.length, 1, 'after reconnecting the fleet is still at sea');
  await shift('naval_armada', sail.sent.travelSec + 1);
  f = await view(A, 'naval_armada');
  assert.equal(fort(f, 'harbour_isle').mine, true);
  assert.equal(f.marching.length, 0);
  await finish('naval_armada');
  pass('Naval Armada: sailing time from the real harbours and sea lanes; a reconnect kept the fleet at sea and it landed on time');

  // ---------------------------------------------------------------- Equalized Championship
  await gm('equalized');
  await callRpc(A.token, 'front_register', { kind: 'equalized' });
  await callRpc(B.token, 'front_register', { kind: 'equalized' });
  await shift('equalized', 61);
  const eq = await send(A, 'equalized', 'fort_north', 1000);
  assert.equal(eq.sent.power, 30000, 'every troop counts 30, whatever the research and heroes');
  await finish('equalized');
  pass('Equalized Championship: 1,000 troops = 30,000 power for everyone');

  // ---------------------------------------------------------------- Blood Moon
  await gm('blood_moon', { realms: [ra] });
  await callRpc(A.token, 'front_register', { kind: 'blood_moon' });
  await shift('blood_moon', 61);
  f = await view(A, 'blood_moon');
  assert.equal(fort(f, 'fort_north').power, 4500, 'guards three times as strong');
  assert.equal(fort(f, 'fort_north').capture, 60, 'double points');
  await send(A, 'blood_moon', 'fort_north', 50);
  f = await view(A, 'blood_moon');
  assert.equal(fort(f, 'fort_north').mine, false);
  assert.match(f.log[0].text, /repelled/);
  await finish('blood_moon');
  await expectRpcError(A.token, 'front_revive', { kind: 'blood_moon' }, /no revival/);
  pass('Blood Moon: triple guards and double points; a weak attack was repelled; no revival');

  // ---------------------------------------------------------------- Imperial Invasion
  await gm('imperial_invasion', { waveSec: 600, wavePower: 150000 });
  await callRpc(A.token, 'front_register', { kind: 'imperial_invasion' });
  await callRpc(B.token, 'front_register', { kind: 'imperial_invasion' });
  await shift('imperial_invasion', 61);
  f = await view(A, 'imperial_invasion');
  assert.ok(f.forts.every((x) => x.holder === 'The Empire'), 'the Empire holds every fort at the start');
  await send(A, 'imperial_invasion', 'fort_north', 3000);
  await send(B, 'imperial_invasion', 'fort_crown', 9000);
  f = await view(A, 'imperial_invasion');
  assert.equal(fort(f, 'fort_north').mine, true);
  assert.equal(fort(f, 'fort_crown').mine, true);
  await shift('imperial_invasion', 600);
  f = await view(A, 'imperial_invasion');
  assert.equal(fort(f, 'fort_north').holder, 'The Empire', 'the wave retook the weaker garrison');
  assert.equal(fort(f, 'fort_crown').mine, true, 'the strong garrison held');
  assert.ok(f.log.some((l) => /imperial wave/.test(l.text)));
  assert.ok(f.wounded > 0);
  await finish('imperial_invasion');
  f = await view(B, 'imperial_invasion');
  assert.equal(f.phase, 'ended');
  const inv = await callRpc(B.token, 'front_claim', { kind: 'imperial_invasion' });
  pass(`Imperial Invasion: everyone against the Empire; a 150,000-power wave retook the weak fort and broke on the strong one; ${f.reason}; reward "${inv.granted}"`);

  console.log(`=== ALL PACKAGE 40 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
