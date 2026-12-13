// Public v1.0 suite — package 28 (Operations): GM console, audit log, crash telemetry, player
// support, server-driven events with rollback, and battle and economy logs.
// The load, reconnect and backup-restore drills are in ops_drills.mjs.
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [28] ${msg}`);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 28 (Operations) ===');
  const ids = await Promise.all([newPlayer('oa', 'indonesia'), newPlayer('ob', 'malaysia'), newPlayer('og', 'indonesia')]);
  const [A, B, GM] = await Promise.all(ids.map(signIn));
  await callRpc(GM.token, 'dev_make_moderator', {});
  const now = Math.floor(Date.now() / 1000);

  // --- GM console is for GMs only, and every look is audited.
  for (const rpc of ['gm_lookup', 'gm_battle_log', 'gm_economy_log', 'gm_grant', 'gm_audit', 'gm_telemetry', 'gm_tickets', 'gm_events_publish', 'ops_health']) {
    await expectRpcError(A.token, rpc, { userId: B.userId }, /Only GMs/);
  }
  const look = (await callRpc(GM.token, 'gm_lookup', { userId: A.userId })).player;
  assert.equal(look.userId, A.userId);
  assert.ok(look.castleLevel >= 1 && look.resources && look.troops);
  assert.equal(look.gemReconcile.drift, 0);
  const byName = (await callRpc(GM.token, 'gm_lookup', { castleName: look.castleName })).player;
  assert.ok(byName.userId);
  const battle = await callRpc(GM.token, 'gm_battle_log', { userId: A.userId });
  assert.ok(battle.battleRequests.some((r) => /siege_finish|campaign_finish/.test(r.rpc)), 'the opening siege and Chapter 1 are in the battle log');
  const econ = await callRpc(GM.token, 'gm_economy_log', { userId: A.userId });
  assert.equal(econ.gems.drift, 0);
  pass(`GM console refused to players; lookup by id and castle name; battle log shows ${battle.battleRequests.length} battles; economy log reconciles`);

  // --- A compensation grant goes by claim-once mail with a reason, and is audited.
  await expectRpcError(GM.token, 'gm_grant', { userId: A.userId, resources: { gold: 500 } }, /Write the reason/);
  await expectRpcError(GM.token, 'gm_grant', { userId: A.userId, resources: { gold: 10 ** 7 }, reason: 'Compensation for outage' }, /Grant 1 to/);
  const grant = await callRpc(GM.token, 'gm_grant', { userId: A.userId, resources: { gold: 500, gems: 50 }, reason: 'Compensation for the 10 Dec outage', title: 'Sorry for the outage' });
  const mail = (await callRpc(A.token, 'mail_list', {})).mail.find((m) => m.id === grant.mailId);
  assert.ok(mail && mail.hasRewards && !mail.claimed);
  await callRpc(A.token, 'mail_claim', { requestId: rid(), mailId: grant.mailId });
  await expectRpcError(A.token, 'mail_claim', { requestId: rid(), mailId: grant.mailId }, /Already claimed/);
  assert.equal((await callRpc(A.token, 'economy_view', {})).economy.gems.drift, 0, 'the granted Gems are in the ledger');
  const audit = (await callRpc(GM.token, 'gm_audit', { actorId: GM.userId })).audit;
  assert.ok(audit.some((a) => a.action === 'grant' && a.details.userId === A.userId && /outage/.test(a.details.reason)));
  assert.ok(audit.some((a) => a.action === 'lookup'));
  pass('a GM grant needs a reason, is capped, arrives as claim-once mail, and is in the audit log with the reason');

  // --- Crash telemetry: grouped per message, rate-limited per player.
  const msg = `NullReferenceException: test ${Date.now()}`;
  const t1 = await callRpc(A.token, 'telemetry_report', { events: [{ kind: 'crash', message: msg, stack: 'at KingdomScreen.Update ()', device: 'Pixel 6', appVersion: '0.9.0', scene: 'Kingdom' }] });
  assert.equal(t1.stored, 1);
  await callRpc(B.token, 'telemetry_report', { events: [{ kind: 'crash', message: msg }, { kind: 'perf', message: 'fps sample', fps: 29 }] });
  const many = Array.from({ length: 10 }, (_, i) => ({ kind: 'error', message: `spam ${i}` }));
  let dropped = 0;
  for (let i = 0; i < 4; i++) dropped += (await callRpc(B.token, 'telemetry_report', { events: many })).dropped;
  assert.ok(dropped >= 10, 'past 30 reports an hour, a player\'s reports are dropped');
  const tel = await callRpc(GM.token, 'gm_telemetry', { days: 1 });
  const grp = tel.groups.find((x) => x.message === msg);
  assert.equal(grp.count, 2);
  assert.equal(grp.players, 2);
  assert.match(grp.stack, /KingdomScreen/);
  assert.ok(tel.crashes >= 2);
  pass(`telemetry: one crash from two players grouped (count 2, stack kept); ${dropped} reports over the hourly limit dropped`);

  // --- Support: tickets, limits, GM reply by mail.
  await expectRpcError(A.token, 'support_ticket_create', { category: 'refund', text: 'Where are my gems please' }, /Choose account/);
  await expectRpcError(A.token, 'support_ticket_create', { category: 'purchase', text: 'gems?' }, /at least 10/);
  const tk = (await callRpc(A.token, 'support_ticket_create', { category: 'purchase', text: 'I bought 500 Gems and they did not arrive.', purchaseId: 'test:tx_1' })).ticket;
  await callRpc(A.token, 'support_ticket_create', { category: 'bug', text: 'The map froze after a march.' });
  await callRpc(A.token, 'support_ticket_create', { category: 'other', text: 'How do Guild Gifts work?' });
  await expectRpcError(A.token, 'support_ticket_create', { category: 'other', text: 'One more question here.' }, /3 open tickets/);
  const open = (await callRpc(GM.token, 'gm_tickets', { status: 'open' })).tickets;
  assert.ok(open.some((t) => t.id === tk.id && t.purchaseId === 'test:tx_1'));
  await callRpc(GM.token, 'gm_ticket_reply', { ticketId: tk.id, text: 'We found the purchase and restored your Gems.', close: true });
  const mine = (await callRpc(A.token, 'support_tickets', {})).tickets.find((t) => t.id === tk.id);
  assert.equal(mine.status, 'closed');
  assert.equal(mine.replies.length, 1);
  assert.ok((await callRpc(A.token, 'mail_list', {})).mail.some((m) => m.title === 'Support replied'));
  await callRpc(A.token, 'support_ticket_create', { category: 'other', text: 'Thanks, one more question.' });
  pass('support: tickets validated and limited to 3 open; the GM sees the purchase id, replies and closes; the player gets the reply by mail');

  // --- Server-driven events: published from the server, claimed once while live, rolled back.
  const first = [{ id: `harvest_${now}`, name: 'Harvest Festival', description: 'Claim a gift during the festival.', startAt: now - 60, endAt: now + 3600, reward: { resources: { food: 5000 }, items: { item_speedup_15m: 1 } } },
    { id: `later_${now}`, name: 'Moon Rally', startAt: now + 7200, endAt: now + 10800 }];
  await expectRpcError(GM.token, 'gm_events_publish', { events: [{ id: 'X', startAt: now, endAt: now + 1 }], reason: 'Weekly schedule' }, /lowercase/);
  await expectRpcError(GM.token, 'gm_events_publish', { events: [{ id: 'bad_end', startAt: now, endAt: now - 1 }], reason: 'Weekly schedule' }, /end after it starts/);
  await callRpc(GM.token, 'gm_events_publish', { events: first, reason: 'Weekly schedule v1' });
  let ev = (await callRpc(B.token, 'live_events', {})).liveEvents;
  assert.equal(ev.find((e) => e.id === first[0].id).phase, 'live');
  assert.equal(ev.find((e) => e.id === first[1].id).phase, 'upcoming');
  await expectRpcError(B.token, 'live_event_claim', { eventId: first[1].id }, /not started/);
  const cid = rid();
  const [e1, e2] = await Promise.all([callRpc(B.token, 'live_event_claim', { requestId: cid, eventId: first[0].id }), callRpc(B.token, 'live_event_claim', { requestId: cid, eventId: first[0].id })].map((p) => p.catch((e) => e)));
  assert.ok([e1, e2].some((r) => r && r.claimed));
  await expectRpcError(B.token, 'live_event_claim', { requestId: rid(), eventId: first[0].id }, /already claimed/);
  await callRpc(GM.token, 'gm_events_publish', { events: [{ id: `broken_${now}`, name: 'Wrong event', startAt: now - 60, endAt: now + 60 }], reason: 'Weekly schedule v2 (mistake)' });
  assert.ok(!(await callRpc(A.token, 'live_events', {})).liveEvents.some((e) => e.id === first[0].id));
  await callRpc(GM.token, 'gm_events_rollback', { reason: 'v2 was published by mistake' });
  ev = (await callRpc(A.token, 'live_events', {})).liveEvents;
  assert.ok(ev.some((e) => e.id === first[0].id && e.canClaim), 'after rollback the festival is back');
  await expectRpcError(GM.token, 'gm_events_rollback', { reason: 'second rollback attempt' }, /no earlier schedule/);
  const health = await callRpc(GM.token, 'ops_health', {});
  assert.ok(health.serverTime >= now && health.liveEvents === 2);
  pass('events: validated, published, shown live/upcoming, claimed once (a retried claim paid once); a bad schedule rolled back in one step');

  console.log(`=== package 28 passed in ${((Date.now() - started) / 1000).toFixed(1)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
