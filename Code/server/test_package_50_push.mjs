// Package 50: push notifications for what happens while the game is closed (push.ts).
//   An attack or scout on the castle, a Guild rally and Guild mail reach the player's registered phones
//   through Firebase Cloud Messaging, following the player's own notification settings: types on or
//   off, quiet hours that hold a notice until they end (attacks come through), several held notices
//   sent as one, and the phone's language. The local server has no FCM account, so every notice is
//   decided and logged with the result no_provider; that is what this suite checks.
// Run against a local Nakama started with COD_DEV_TOOLS=true.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [50] ${msg}`);
const TOKEN = (tag) => `fcm-test-token-${tag}-${Date.now().toString(36)}-abcdefghijklmnop`;
const log = async (who, extra = {}) => callRpc(who.token, 'dev_push', extra);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 50 (push notifications) ===');
  const [A, B, C, D, P, Q] = await Promise.all([newPlayer('pa', 'indonesia'), newPlayer('pb', 'indonesia'), newPlayer('pc', 'malaysia'), newPlayer('pd', 'indonesia'), newPlayer('pp', 'malaysia'), newPlayer('pq', 'malaysia')].map(async (p) => signIn(await p)));
  for (const who of [A, B, C]) await callRpc(who.token, 'dev_grant', { troops: 200, food: 5000 });

  // --- Registering a phone.
  await expectRpcError(D.token, 'push_register', { token: 'short', platform: 'android' }, /not a notification token/);
  await expectRpcError(D.token, 'push_register', { token: TOKEN('d'), platform: 'windows' }, /android or ios/);
  const reg = await callRpc(D.token, 'push_register', { token: TOKEN('d'), platform: 'android', lang: 'id' });
  assert.equal(reg.push.devices, 1);
  assert.equal(reg.push.provider, false, 'the local server has no FCM account');
  await callRpc(D.token, 'notify_set', { quietStart: 0, quietEnd: 0 }); // no quiet hours
  pass('a phone registers its token; a bad token or platform is refused');

  // --- An attack reaches the defender in their language; a scout too; a type turned off stays quiet.
  await callRpc(A.token, 'dev_grant', { troops: 200, food: 5000 });
  await callRpc(D.token, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  await callRpc(A.token, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: 50, ranged: 0, cavalry: 0 }, dropProtection: true });
  let l = (await log(D)).log;
  assert.equal(l[0].category, 'attacks');
  assert.equal(l[0].title, 'Kastilmu diserang', JSON.stringify(l[0]));
  assert.match(l[0].body, /menyerang kastilmu dan tiba dalam \d+ menit/);
  assert.equal(l[0].result, 'no_provider');
  await callRpc(D.token, 'notify_set', { categories: { attacks: false } });
  await callRpc(A.token, 'pvp_dispatch', { requestId: rid(), kind: 'scout', targetUserId: D.userId, troops: { infantry: 0, ranged: 0, cavalry: 0 }, dropProtection: true });
  l = (await log(D)).log;
  assert.equal(l[0].title, 'Pengintai di kastilmu');
  assert.equal(l[0].result, 'off', 'attacks turned off: decided, not sent');
  await callRpc(D.token, 'notify_set', { categories: { attacks: true } });
  pass(`an attack on the castle: "${l[l.length - 1].title}: ${l[l.length - 1].body}"; turned off, nothing is sent`);

  // --- Guild: a rally during quiet hours is held, then sent when they end; Guild mail has a cooldown.
  await callRpc(P.token, 'dev_grant', { gold: 2000, troops: 40 });
  const g = (await callRpc(P.token, 'guild_create', { name: `Push ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
  await callRpc(Q.token, 'guild_join', { guildId: g.id });
  await callRpc(Q.token, 'push_register', { token: TOKEN('q'), platform: 'ios', lang: 'en' });
  const nowMin = Math.floor(Date.now() / 60000) % 1440;
  await callRpc(Q.token, 'notify_set', { tzOffsetMin: 0, quietStart: (nowMin + 1380) % 1440, quietEnd: (nowMin + 60) % 1440 });
  const homeP = (await callRpc(P.token, 'troop_status', {})).status.home;
  await callRpc(P.token, 'rally_start', { requestId: rid(), citadelId: 'citadel_n', waitSec: 300, troops: homeP });
  let q = await log(Q);
  assert.equal(q.log[0].title, 'Guild rally');
  assert.equal(q.log[0].result, 'held', 'quiet hours hold a Guild notice');
  assert.ok(q.held >= 1);
  q = await log(Q, { sweep: true, advanceSec: 2 * 3600 });
  assert.equal(q.held, 0, 'the sweep after quiet hours sends it');
  assert.equal(q.log[0].result, 'flushed_no_provider');
  assert.match(q.log[0].body, /opened a rally on .* Departure in 5 min/);
  pass(`a Guild rally in quiet hours waits until they end: "${q.log[0].body}"`);

  await callRpc(Q.token, 'notify_set', { quietStart: 0, quietEnd: 0 });
  await callRpc(P.token, 'guild_mail_send', { requestId: rid(), title: 'War tonight', body: 'Shields up at 20:00.' });
  await callRpc(P.token, 'guild_mail_send', { requestId: rid(), title: 'Again', body: 'Reminder.' });
  q = await log(Q);
  assert.equal(q.log[1].title, 'Guild mail');
  assert.match(q.log[1].body, /: War tonight$/);
  assert.equal(q.log[1].result, 'no_provider');
  assert.equal(q.log[0].result, 'cooldown', 'a second Guild mail within 10 minutes is not pushed');
  pass('Guild mail is pushed once per 10 minutes');

  // --- Several held notices for one morning arrive as one.
  await callRpc(D.token, 'notify_set', { tzOffsetMin: 0, quietStart: (nowMin + 1380) % 1440, quietEnd: (nowMin + 60) % 1440, attacksDuringQuiet: false });
  for (let i = 0; i < 2; i++) await callRpc(B.token, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: 5, ranged: 0, cavalry: 0 }, dropProtection: true });
  let d = await log(D);
  assert.equal(d.log[0].result, 'held', 'with attacks held in quiet hours too');
  assert.equal(d.held, 2);
  d = await log(D, { sweep: true, advanceSec: 2 * 3600 });
  assert.equal(d.held, 0);
  assert.equal(d.log[0].body, '2 hal terjadi selama kamu pergi.');
  pass('two notices held for one morning arrive as one: "' + d.log[0].body + '"');

  // --- Unregistering stops it.
  const un = await callRpc(D.token, 'push_unregister', {});
  assert.equal(un.push.devices, 0);
  const before = (await log(D)).log.length;
  await callRpc(C.token, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: 5, ranged: 0, cavalry: 0 }, dropProtection: true });
  assert.equal((await log(D)).log.length, before, 'no phone, no notice');
  pass('after the phone unregisters nothing is queued or logged');

  console.log(`=== package 50 passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL] [50]', e);
  process.exit(1);
});
