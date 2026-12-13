// Milestone C acceptance suite — package 18 (Guild Operations Board).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);
const board = async (who) => (await retrying(who.token, 'guild_view', {})).guild.board;
const troops = { infantry: 30, ranged: 30, cavalry: 30 };

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone C package 18 (Guild Operations Board) ===');
  const ids = await Promise.all([newPlayer('bl', 'indonesia'), newPlayer('bo', 'malaysia'), newPlayer('bm', 'indonesia')]);
  const [L, O, M] = await Promise.all(ids.map(signIn));
  await Promise.all([L, O, M].map((p) => callRpc(p.token, 'dev_grant', { gold: 2000, food: 5000, troops: 90 })));
  const g = (await callRpc(L.token, 'guild_create', { name: `Ops ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
  await callRpc(O.token, 'guild_join', { guildId: g.id });
  await callRpc(M.token, 'guild_join', { guildId: g.id });
  await retrying(L.token, 'guild_set_role', { userId: O.userId, role: 'officer' });

  // --- Permissions: members read only; Officers post notices and pin; only the Leader sets rules.
  await expectRpcError(M.token, 'guild_notice_post', { text: 'hi' }, /Leader and Officers can post notices/);
  await expectRpcError(M.token, 'guild_op_pin', { kind: 'defense', title: 'x', startAt: 0 }, /Leader and Officers can pin operations/);
  await expectRpcError(O.token, 'guild_rules_set', { rules: 'Be nice' }, /Only the Leader can edit the Guild rules/);
  await retrying(L.token, 'guild_rules_set', { rules: '1. Help every timer.\n2. RSVP to every operation.' });
  const noticeReq = rid();
  await retrying(O.token, 'guild_notice_post', { requestId: noticeReq, text: 'Citadel rally tonight, keep troops home.' });
  await retrying(O.token, 'guild_notice_post', { requestId: noticeReq, text: 'Citadel rally tonight, keep troops home.' });
  let mb = await board(M);
  assert.equal(mb.notices.length, 1, 'a replayed notice is posted once');
  assert.match(mb.rules, /RSVP to every operation/);
  assert.equal(mb.canNotice, false);
  assert.equal((await board(O)).canNotice, true);
  assert.equal((await board(O)).canRules, false);
  pass('[18]', 'members cannot post, pin or set rules; Officers post notices; only the Leader sets rules; a replayed notice posts once');

  // --- Pin a rally, RSVP, reconnect.
  const r = (await retrying(O.token, 'rally_start', { requestId: rid(), citadelId: 'citadel_n', waitSec: 300, troops })).citadel.rally;
  await retrying(O.token, 'guild_op_pin', { requestId: rid(), kind: 'rally', rallyId: r.id });
  await expectRpcError(L.token, 'guild_op_pin', { kind: 'rally', rallyId: r.id }, /already on the board/);
  mb = await board(M);
  const op = mb.ops.find((o) => o.rallyId === r.id);
  assert.equal(op.status, 'scheduled');
  assert.equal(op.startAt, r.departAt, 'operation start is the rally departure');
  assert.equal(mb.unanswered, 1);
  await retrying(M.token, 'guild_op_rsvp', { opId: op.id, answer: 'yes' });
  await retrying(M.token, 'guild_op_rsvp', { opId: op.id, answer: 'maybe' });
  const M2 = await signIn(ids[2]);
  mb = await board(M2);
  const op2 = mb.ops.find((o) => o.id === op.id);
  assert.equal(op2.myRsvp, 'maybe', 'RSVP kept after reconnect');
  assert.equal(op2.yes, 1);
  assert.equal(op2.maybe, 1);
  assert.equal(mb.unanswered, 0);
  assert.equal(mb.notices[0].text, 'Citadel rally tonight, keep troops home.');
  pass('[18]', 'an Officer pinned the gathering rally (start = departure); RSVP yes then maybe is kept after reconnect');

  // --- The rally is cancelled outside the board: the board follows, after reconnect too.
  await retrying(L.token, 'rally_cancel', { requestId: rid(), rallyId: r.id });
  const O2 = await signIn(ids[1]);
  const ob = await board(O2);
  const cancelled = ob.ops.find((o) => o.id === op.id);
  assert.equal(cancelled.status, 'cancelled');
  assert.match(cancelled.cancelReason, /Cancelled by/);
  await expectRpcError(M2.token, 'guild_op_rsvp', { opId: op.id, answer: 'yes' }, /was cancelled/);
  pass('[18]', `a rally cancelled from the Citadel tab shows as cancelled on every member's board after reconnect ("${cancelled.cancelReason}"), and RSVPs close`);

  // --- Cancelling a pinned rally from the board cancels the rally and returns troops.
  const r2 = (await retrying(L.token, 'rally_start', { requestId: rid(), citadelId: 'citadel_e', waitSec: 300, troops })).citadel.rally;
  const pinned = (await retrying(L.token, 'guild_op_pin', { requestId: rid(), kind: 'rally', rallyId: r2.id })).opId;
  await expectRpcError(M2.token, 'guild_op_cancel', { opId: pinned }, /Leader and Officers can cancel operations/);
  await retrying(O2.token, 'guild_op_cancel', { requestId: rid(), opId: pinned, reason: 'Not enough members online' });
  const cv = (await retrying(L.token, 'citadel_view', {})).citadel;
  assert.equal(cv.rally && cv.rally.id === r2.id ? cv.rally.status : 'none', 'none', 'the rally itself was cancelled');
  assert.equal(cv.history[0].status, 'cancelled');
  const st = (await callRpc(L.token, 'troop_status', {})).status;
  assert.equal(st.rally.infantry || 0, 0, 'no troops left reserved');
  const lb = (await board(L)).ops.find((o) => o.id === pinned);
  assert.equal(lb.status, 'cancelled');
  assert.match(lb.cancelReason, /Not enough members online/);
  pass('[18]', 'an Officer cancelled a pinned rally from the board: the rally was cancelled too and the Leader\'s troops came home');

  // --- A scheduled defense with a Food supply goal: contributions are capped at the goal.
  const startAt = Math.floor(Date.now() / 1000) + 3600;
  const def = (await retrying(O2.token, 'guild_op_pin', { requestId: rid(), kind: 'defense', title: 'Hold the north gate', startAt, x: 280, y: 200, supplyGoal: 500 })).opId;
  const tBefore = (await retrying(L.token, 'guild_view', {})).guild.treasury.food;
  await retrying(M2.token, 'guild_op_contribute', { requestId: rid(), opId: def, food: 300 });
  const capped = await retrying(M2.token, 'guild_op_contribute', { requestId: rid(), opId: def, food: 400 });
  assert.equal(capped.contributed, 200, 'capped at the goal');
  await expectRpcError(L.token, 'guild_op_contribute', { opId: def, food: 10 }, /goal is already met/);
  const gv = (await retrying(L.token, 'guild_view', {})).guild;
  const dop = gv.board.ops.find((o) => o.id === def);
  assert.equal(dop.supplied, 500);
  assert.equal(dop.contributors[0].food, 500);
  assert.equal(gv.treasury.food, tBefore + 500);
  await expectRpcError(O2.token, 'guild_op_pin', { kind: 'gather', title: 'Too soon', startAt: Math.floor(Date.now() / 1000) }, /between 1 minute and 7 days/);
  pass('[18]', 'a defense operation with a 500 Food goal took 300 + 200 (capped) into the treasury and refused more');

  // --- A pinned rally that returns shows as done.
  const r3 = (await retrying(O2.token, 'rally_start', { requestId: rid(), citadelId: 'citadel_n', waitSec: 60, troops })).citadel.rally;
  const done = (await retrying(O2.token, 'guild_op_pin', { requestId: rid(), kind: 'rally', rallyId: r3.id })).opId;
  await retrying(M2.token, 'rally_join', { requestId: rid(), rallyId: r3.id, troops });
  await callRpc(L.token, 'dev_guild_advance', { seconds: 61 });
  await retrying(L.token, 'guild_view', {});
  await callRpc(L.token, 'dev_guild_advance', { seconds: 61 });
  const fin = (await board(M2)).ops.find((o) => o.id === done);
  assert.equal(fin.status, 'done');
  assert.match(fin.cancelReason, /^(Victory|Defeat)\.$/);
  assert.ok((await board(L)).ops.some((o) => o.id === def && o.status === 'scheduled'), 'other operations unaffected');
  pass('[18]', 'a pinned rally that came back shows as done on the board with its result');

  console.log(`=== ALL PACKAGE 18 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
