// Public v1.0 suite — packages 27 + 38 (server side: account recovery, notification settings, quiet hours).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { BASE_URL, authDevice, callRpc, expectRpcError, rid, completeFirstPlayable } from './e2e_lib.mjs';

const pass = (msg) => console.log(`[PASS] [27] ${msg}`);
const BASIC = 'Basic ' + Buffer.from(`${process.env.COD_SERVER_KEY || 'defaultkey'}:`).toString('base64');

// Signs in with a recovery code the way the phone does: custom ID, never creating an account.
async function signInWithCode(code) {
  const id = 'cod-recovery-' + code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const res = await fetch(`${BASE_URL}/v2/account/authenticate/custom?create=false`, {
    method: 'POST', headers: { Authorization: BASIC, 'Content-Type': 'application/json' }, body: JSON.stringify({ id }),
  });
  return { status: res.status, body: await res.json() };
}

async function linkDevice(token, deviceId) {
  const res = await fetch(`${BASE_URL}/v2/account/link/device`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: deviceId }),
  });
  assert.equal(res.status, 200, 'link the new phone');
}

// Seconds since UTC midnight for a local clock time, for a fixed day.
const DAY = 86400 * 20500; // a whole number of days
const at = (h, m, tz) => DAY + h * 3600 + m * 60 - tz * 60;

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — packages 27 + 38 (Mobile experience, server side) ===');
  const device = `mobile27-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let session = await authDevice(device);
  let T = session.token;
  await callRpc(T, 'choose_nation', { nation: 'malaysia' });
  await completeFirstPlayable(T);
  T = (await authDevice(device)).token;
  const userId = session.user_id || JSON.parse(Buffer.from(T.split('.')[1], 'base64url').toString()).uid;

  // --- Account recovery: a one-time code signs in on a new phone; a new code retires the old one.
  assert.equal((await callRpc(T, 'recovery_status')).recovery.hasCode, false);
  const made = await callRpc(T, 'recovery_code_create');
  assert.match(made.code, /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/);
  assert.equal((await callRpc(T, 'recovery_status')).recovery.hasCode, true);
  await expectRpcError(T, 'recovery_code_create', {}, /Wait a moment/);
  const wrong = await signInWithCode('AAAA-BBBB-CCCC-DDDD');
  assert.notEqual(wrong.status, 200, 'a wrong code signs in to nothing');
  const typed = made.code.toLowerCase().replace(/-/g, ' ');
  const back = await signInWithCode(typed);
  assert.equal(back.status, 200, 'the code works typed in lower case with spaces');
  const newToken = back.body.token;
  const newUid = JSON.parse(Buffer.from(newToken.split('.')[1], 'base64url').toString()).uid;
  assert.equal(newUid, userId, 'the code opens the same account');
  const newPhone = `mobile27-newphone-${Date.now()}`;
  await linkDevice(newToken, newPhone);
  const viaPhone = await authDevice(newPhone);
  assert.equal(JSON.parse(Buffer.from(viaPhone.token.split('.')[1], 'base64url').toString()).uid, userId, 'the new phone signs in by itself afterwards');
  const k = (await callRpc(viaPhone.token, 'get_kingdom')).kingdom;
  assert.equal(k.nation, 'malaysia', 'same kingdom on the new phone');
  pass(`a recovery code (shown once, e.g. ${made.code.slice(0, 4)}-...) signs in on a new phone; the phone is linked and signs in by itself afterwards; wrong codes fail`);

  await new Promise((r) => setTimeout(r, 31000));
  const second = await callRpc(viaPhone.token, 'recovery_code_create');
  assert.notEqual(second.code, made.code);
  assert.notEqual((await signInWithCode(made.code)).status, 200, 'the old code is retired');
  assert.equal((await signInWithCode(second.code)).status, 200);
  await callRpc(viaPhone.token, 'recovery_code_revoke');
  assert.notEqual((await signInWithCode(second.code)).status, 200, 'a removed code no longer works');
  await expectRpcError(viaPhone.token, 'recovery_code_revoke', {}, /no recovery code/);
  pass('a new code retires the old one; removing the code stops it working');

  // --- Notification settings and quiet hours.
  T = viaPhone.token;
  let n = await callRpc(T, 'notify_get');
  assert.equal(n.notify.enabled, true);
  assert.equal(n.notify.quietStart, 22 * 60);
  assert.equal(n.notify.quietEnd, 7 * 60);
  await expectRpcError(T, 'notify_set', { quietStart: 1500 }, /time of day/);
  await expectRpcError(T, 'notify_set', { categories: { spam: true } }, /Unknown notification type/);
  n = await callRpc(T, 'notify_set', { categories: { training: false }, quietStart: 23 * 60, quietEnd: 6 * 60 + 30, tzOffsetMin: 480 });
  assert.equal(n.notify.categories.find((c) => c.id === 'training').on, false);
  assert.equal(n.notify.tzOffsetMin, 480);

  await callRpc(T, 'dev_grant', { food: 50000, timber: 50000, gold: 50000 });
  await callRpc(T, 'train_troops', { troopType: 'infantry', amount: 50 });
  await callRpc(T, 'upgrade_building', { building: 'castle' });
  const due = (await callRpc(T, 'notify_get')).due;
  const train = due.items.find((i) => i.category === 'training');
  const build = due.items.find((i) => i.category === 'construction');
  assert.match(build.title, /Castle Lv\.\d+ is finished/);
  assert.ok(train && build);
  assert.equal(train.send, false, 'training notifications are off');
  assert.equal(build.send, true);
  const localMin = Math.floor((((build.readyAt + 480 * 60) % 86400) + 86400) % 86400 / 60);
  const quiet = localMin >= 23 * 60 || localMin < 6 * 60 + 30;
  assert.equal(build.heldForQuiet, quiet);
  if (quiet) assert.equal(((build.deliverAt + 480 * 60) % 86400) / 60, 6 * 60 + 30, 'held until quiet hours end');
  else assert.equal(build.deliverAt, build.readyAt);
  pass(`settings saved and checked; training muted; the Castle finishing at ${String(Math.floor(localMin / 60)).padStart(2, '0')}:${String(localMin % 60).padStart(2, '0')} local is ${quiet ? 'held to 06:30' : 'sent on time'}`);

  // Every kingdom answer carries the plan the phone shows by itself.
  const phone = (await callRpc(T, 'get_kingdom')).kingdom.phone;
  assert.ok(Math.abs(phone.now - Date.now() / 1000) < 30, 'server time is included');
  assert.equal(phone.tzOffsetMin, 480);
  assert.ok(!phone.items.some((i) => /trained/.test(i.title)), 'muted training is not in the plan');
  if (!quiet) assert.ok(phone.items.some((i) => i.title === build.title && i.at === build.deliverAt), 'the Castle upgrade is in the plan');
  assert.ok(due.items.some((i) => i.category === 'attacks' && /protection ends in 30 minutes/.test(i.title)), 'a new castle hears before its protection ends');
  pass('every kingdom answer carries the phone plan: the Castle is in it, muted training is not');

  // Quiet-hours rule over a whole day, through the same server path (time zone moved so the
  // Farm's finish time lands in or out of the window).
  const finish = build.readyAt;
  const utcMin = Math.floor((((finish % 86400) + 86400) % 86400) / 60);
  for (const [want, label] of [[2 * 60, 'inside'], [12 * 60, 'outside']]) {
    let tz = want - utcMin;
    while (tz > 840) tz -= 1440;
    while (tz < -720) tz += 1440;
    const d = (await callRpc(T, 'notify_set', { tzOffsetMin: tz, quietStart: 23 * 60, quietEnd: 6 * 60 + 30 })).due.items.find((i) => i.category === 'construction');
    if (label === 'inside') {
      assert.equal(d.heldForQuiet, true);
      assert.ok(Math.abs(d.deliverAt - finish - (4 * 3600 + 30 * 60)) <= 60, '02:00 waits until 06:30');
    } else assert.equal(d.deliverAt, d.readyAt);
  }
  // Two things held for the same morning become one notice.
  let tzIn = 2 * 60 - utcMin;
  while (tzIn > 840) tzIn -= 1440;
  while (tzIn < -720) tzIn += 1440;
  const night = await callRpc(T, 'notify_set', { tzOffsetMin: tzIn, categories: { training: true } });
  const heldSame = night.due.items.filter((i) => i.send && i.heldForQuiet && i.deliverAt === night.due.items.find((x) => x.category === 'construction').deliverAt);
  assert.ok(heldSame.length >= 2, 'Castle and troops are both held');
  assert.equal(night.kingdom.phone.items.filter((i) => i.at === heldSame[0].deliverAt).length, 1);
  assert.ok(night.kingdom.phone.items.some((i) => i.title === `${heldSame.length} things are ready in your kingdom.`));
  pass(`${heldSame.length} notices held for one morning arrive as one`);

  const offRes = await callRpc(T, 'notify_set', { enabled: false });
  const off = offRes.due.items;
  assert.ok(off.every((i) => !i.send), 'all notifications off');
  assert.equal(offRes.kingdom.phone.items.length, 0, 'the phone plan is empty');
  pass('a notice due at 02:00 local is held 4h30 to 06:30; one at 12:00 goes on time; turning notifications off silences all');

  console.log(`All package 27 + 38 server checks passed in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
}

main().catch((e) => {
  console.error('[FAIL] [27]', e);
  process.exit(1);
});
