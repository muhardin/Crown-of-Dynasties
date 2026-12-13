// Public v1.0 suite — package 48: Royal appointment schedule.
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
// It sets a dev reign for its run and clears it at the end.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [48] ${msg}`);
const trainingPreview = async (who) => (await callRpc(who.token, 'timer_breakdown', {})).timers.queues.find((q) => q.id === 'training').preview;

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 48 Royal appointments ===');
  const ids = await Promise.all([newPlayer('rk', 'indonesia'), newPlayer('rs', 'malaysia'), newPlayer('ra', 'indonesia'), newPlayer('rb', 'malaysia')]);
  const [K, S, A, B] = await Promise.all(ids.map(signIn));
  try {
    const reign1 = 'reign_' + Date.now().toString(36);
    await callRpc(K.token, 'dev_royal', { kingId: K.userId, reignId: reign1 });
    let v = (await callRpc(A.token, 'royal_view', {})).court;
    assert.equal(v.king.userId, K.userId);
    assert.equal(v.role, 'subject');
    assert.equal(v.posts.length, 4);

    // Two time zones: Jakarta (UTC+7) and New York (UTC-5) pick the same absolute hour.
    const now = Math.floor(Date.now() / 1000);
    const slot = Math.ceil(now / 3600) * 3600 + 3600;
    const a1 = await callRpc(A.token, 'royal_apply', { position: 'marshal', start: slot, tzOffsetMin: 420 });
    const b1 = await callRpc(B.token, 'royal_apply', { position: 'marshal', start: slot, tzOffsetMin: -300 });
    assert.match(a1.applied.label, /UTC\+7/);
    assert.match(b1.applied.label, /UTC-5/);
    assert.notEqual(a1.applied.label, b1.applied.label, 'each applicant sees the hour on their own clock');
    await expectRpcError(A.token, 'royal_apply', { position: 'scholar', start: slot, tzOffsetMin: 420 }, /already hold or applied for a post in that hour/);
    await expectRpcError(A.token, 'royal_apply', { position: 'scholar', start: slot + 60 }, /starts on the hour/);
    await expectRpcError(A.token, 'royal_apply', { position: 'scholar', start: slot - 3 * 3600 }, /passed/);
    await expectRpcError(A.token, 'royal_apply', { position: 'scholar', start: slot + 80 * 3600 }, /72 hours/);
    await expectRpcError(A.token, 'royal_apply', { position: 'jester', start: slot }, /Choose a royal post/);
    pass(`applications from UTC+7 and UTC-5 for the same hour (${a1.applied.label} / ${b1.applied.label}); bad hours and a second post in one hour refused`);

    // Permissions: subjects cannot decide; the King names a Steward, who can.
    await expectRpcError(A.token, 'royal_decide', { bookingId: a1.applied.id, approve: true }, /Only the King or a Royal Steward/);
    await expectRpcError(S.token, 'royal_steward', { userId: A.userId }, /Only the King/);
    await callRpc(K.token, 'royal_steward', { userId: S.userId });
    v = (await callRpc(S.token, 'royal_view', { tzOffsetMin: 0 })).court;
    assert.equal(v.role, 'steward');
    assert.equal(v.pending.length, 2);
    assert.equal(v.pending[0].start, v.pending[1].start, 'both applications are for one absolute slot');
    const dec = await callRpc(S.token, 'royal_decide', { bookingId: a1.applied.id, approve: true });
    assert.equal(dec.decided, 'approved');
    v = (await callRpc(B.token, 'royal_view', {})).court;
    assert.equal(v.mine[0].status, 'rejected', 'the other application for that post and hour is turned down');
    await expectRpcError(B.token, 'royal_apply', { position: 'marshal', start: slot }, /already taken/);
    assert.equal((await callRpc(K.token, 'royal_decide', { bookingId: b1.applied.id, approve: true })).already, true, 'a decided application stays decided');
    pass('subjects cannot decide; the King named a Steward who approved; the overlapping booking was rejected and cannot be re-booked');

    // The bonus runs for exactly its hour.
    let p = await trainingPreview(A);
    assert.ok(!p.reductions.some((r) => r.source === 'royal'), 'no bonus before the slot starts');
    const toStart = slot - Math.floor(Date.now() / 1000) + 10;
    await callRpc(A.token, 'dev_royal', { shiftHolds: toStart });
    p = await trainingPreview(A);
    const r = p.reductions.find((x) => x.source === 'royal');
    assert.ok(r && r.percent === 10 && r.label === 'Grand Marshal', 'the Grand Marshal trains 10% faster during the slot');
    await callRpc(A.token, 'dev_royal', { shiftHolds: 3600 });
    p = await trainingPreview(A);
    assert.ok(!p.reductions.some((x) => x.source === 'royal'), 'the bonus ends with the hour');
    pass('the Grand Marshal bonus appeared when the slot started and was gone when the hour ended');

    // A new reign clears appointments that have not started.
    const b2 = await callRpc(B.token, 'royal_apply', { position: 'scholar', start: slot + 3600, tzOffsetMin: -300 });
    await callRpc(K.token, 'royal_decide', { bookingId: b2.applied.id, approve: true });
    assert.equal((await callRpc(B.token, 'get_kingdom', {})).kingdom.royalHolds?.length ?? 1, 1);
    await callRpc(K.token, 'dev_royal', { kingId: A.userId, reignId: reign1 + '_2' });
    v = (await callRpc(B.token, 'royal_view', {})).court;
    assert.equal(v.king.userId, A.userId);
    assert.equal(v.mine[0].status, 'cleared');
    assert.equal(v.schedule.length, 0);
    const mail = (await callRpc(B.token, 'mail_list', {})).mail;
    assert.ok(mail.some((m) => m.title === 'Royal appointment cleared'));
    await expectRpcError(S.token, 'royal_decide', { bookingId: b2.applied.id, approve: true }, /Only the King or a Royal Steward/);
    pass('a new reign cleared the unstarted appointment (holder mailed) and the old Steward lost the power to decide');
  } finally {
    await callRpc(K.token, 'dev_royal', { clear: true }).catch(() => {});
  }
  console.log(`=== ALL PACKAGE 48 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
