// Milestone C acceptance suite — package 12 (Guilds).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { authDevice, callRpc, expectRpcError, rid, sleep, completeFirstPlayable, randTag, assertPlusIncome } from './e2e_lib.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);

export async function signIn(deviceId) {
  const a = await authDevice(deviceId);
  return { ...a, deviceId, userId: JSON.parse(Buffer.from(a.token.split('.')[1], 'base64url').toString()).uid };
}

export async function newPlayer(tag, nation) {
  const deviceId = `gld-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const auth = await authDevice(deviceId);
  await callRpc(auth.token, 'choose_nation', { nation });
  await completeFirstPlayable(auth.token);
  return deviceId;
}

// Retries a call the server refused because another request changed the guild first, with the
// same payload (and requestId), as the client does.
export async function retrying(token, rpc, payload) {
  for (let i = 0; ; i++) {
    try {
      return await callRpc(token, rpc, payload);
    } catch (e) {
      if (i >= 4 || !/another request/.test(e.message)) throw e;
      await sleep(50 + Math.random() * 150);
    }
  }
}

const view = async (token) => (await callRpc(token, 'guild_view', {})).guild;

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone C package 12 (Guilds) ===');
  const ids = await Promise.all([newPlayer('p', 'indonesia'), newPlayer('q', 'malaysia'), newPlayer('r', 'indonesia'), newPlayer('s', 'malaysia')]);
  let [P, Q, R, S] = await Promise.all(ids.map(signIn));

  // --- Create: fee, name and tag rules.
  await callRpc(P.token, 'dev_grant', { gold: 5000 });
  const name = `Majapahit ${Date.now().toString(36)}`;
  const tag = randTag();
  const goldBefore = (await callRpc(P.token, 'troop_status', {})).kingdom.resources.gold;
  await expectRpcError(P.token, 'guild_create', { name: 'ab', tag }, /3 to 24/);
  await expectRpcError(P.token, 'guild_create', { name, tag: 'TOOLONG' }, /2 to 4 letters/);
  const created = await callRpc(P.token, 'guild_create', { requestId: rid(), name, tag, joinPolicy: 'approval', description: 'Test guild' });
  assert.equal(created.guild.myRole, 'leader');
  assertPlusIncome(created.kingdom.resources.gold, goldBefore, -500, 1, 'founding costs 500 Gold once');
  const gid = created.created.id;
  await callRpc(Q.token, 'dev_grant', { gold: 5000 });
  await expectRpcError(Q.token, 'guild_create', { name: name.toUpperCase(), tag: randTag() }, /name is taken/);
  await expectRpcError(Q.token, 'guild_create', { name: name + 'x', tag }, /tag is taken/);
  pass('[12]', `created [${tag}] ${name} for 500 Gold; duplicate name and tag refused`);

  // --- Directory and application.
  const listStart = Date.now();
  assert.ok((await callRpc(Q.token, 'guild_list', {})).guilds.length <= 50);
  assert.ok(Date.now() - listStart < 3000, 'the directory opens fast with many Guilds');
  const dir = (await callRpc(Q.token, 'guild_list', { query: name.slice(-6) })).guilds;
  assert.equal(dir.length, 1);
  assert.equal(dir[0].joinPolicy, 'approval');
  const applied = await callRpc(Q.token, 'guild_join', { guildId: gid });
  assert.equal(applied.applied, true);
  assert.equal(applied.guild, null);
  assert.equal((await callRpc(Q.token, 'guild_list', { query: name.slice(-6) })).guilds[0].applied, true);
  const apps = (await view(P.token)).applications;
  assert.deepEqual(apps.map((a) => a.userId), [Q.userId]);
  await callRpc(P.token, 'guild_decide', { userId: Q.userId, accept: true });
  assert.equal((await view(Q.token)).myRole, 'member');
  await callRpc(P.token, 'guild_edit', { joinPolicy: 'open' });
  await callRpc(R.token, 'guild_join', { guildId: gid });
  await callRpc(S.token, 'guild_join', { guildId: gid });
  await expectRpcError(S.token, 'guild_join', { guildId: gid }, /Leave your Guild/);
  assert.equal((await view(P.token)).members.length, 4);
  pass('[12]', 'directory search, application accepted by the Leader, open joins; one Guild at a time');

  // --- Role permissions.
  await expectRpcError(Q.token, 'guild_kick', { userId: R.userId }, /Only the Leader and Officers/);
  await expectRpcError(Q.token, 'guild_pin_add', { x: 100, y: 100, label: 'Rally' }, /Only the Leader and Officers/);
  await expectRpcError(Q.token, 'guild_set_role', { userId: R.userId, role: 'officer' }, /Only the Leader/);
  await expectRpcError(Q.token, 'guild_mail_send', { body: 'hi' }, /Only the Leader and Officers/);
  await callRpc(P.token, 'guild_set_role', { userId: Q.userId, role: 'officer' });
  const qv = await view(Q.token);
  assert.equal(qv.myRole, 'officer');
  assert.ok(qv.permissions.includes('kick') && !qv.permissions.includes('promote'));
  await expectRpcError(Q.token, 'guild_kick', { userId: P.userId }, /cannot remove a Leader/);
  await expectRpcError(Q.token, 'guild_set_role', { userId: R.userId, role: 'officer' }, /Only the Leader/);
  await callRpc(Q.token, 'guild_pin_add', { x: 160, y: 86, label: 'Muster point' });
  pass('[12]', 'members cannot kick, pin, promote or mail; an Officer can pin but not promote or remove the Leader');

  // --- Chat: links, duplicate sends, filter, mute, hide, reports.
  const sendId = rid();
  await callRpc(P.token, 'guild_chat_send', { requestId: sendId, text: 'Rally at the pin', link: { x: 160, y: 86, label: 'Muster point' } });
  await callRpc(P.token, 'guild_chat_send', { requestId: sendId, text: 'Rally at the pin' });
  await sleep(1100);
  await callRpc(R.token, 'guild_chat_send', { requestId: rid(), text: 'what the fuck' });
  let chat = (await view(S.token)).chat.filter((c) => !c.system);
  assert.equal(chat.length, 2, 'the retried send is one message');
  assert.deepEqual(chat[0].link, { x: 160, y: 86, label: 'Muster point' });
  assert.equal(chat[1].text, 'what the ****');
  await callRpc(Q.token, 'guild_mute', { userId: R.userId, minutes: 10 });
  await expectRpcError(R.token, 'guild_chat_send', { text: 'hello' }, /muted in Guild chat/);
  await expectRpcError(R.token, 'guild_mute', { userId: S.userId, minutes: 10 }, /Only the Leader and Officers/);
  await callRpc(Q.token, 'guild_mute', { userId: R.userId, minutes: 0 });
  await sleep(1100);
  await callRpc(R.token, 'guild_chat_send', { requestId: rid(), text: 'sorry' });
  await callRpc(Q.token, 'guild_chat_hide', { messageId: chat[1].id });
  assert.equal((await view(S.token)).chat.find((c) => c.id === chat[1].id).text, '[hidden by moderation]');
  assert.equal((await view(Q.token)).chat.find((c) => c.id === chat[1].id).text, 'what the ****', 'Officers still read hidden messages');
  const sorry = (await view(S.token)).chat.find((c) => c.text === 'sorry');
  await expectRpcError(R.token, 'guild_chat_report', { messageId: sorry.id }, /your own message/);
  for (const who of [P, Q]) await callRpc(who.token, 'guild_chat_report', { messageId: sorry.id, reason: 'spam' });
  const again = await callRpc(P.token, 'guild_chat_report', { messageId: sorry.id });
  assert.equal(again.already, true);
  assert.equal((await view(S.token)).chat.find((c) => c.id === sorry.id).hidden, false);
  const third = await callRpc(S.token, 'guild_chat_report', { messageId: sorry.id });
  assert.equal(third.hidden, true, 'three reports hide a message');
  pass('[12]', 'chat links, one message per requestId, word filter, mute/unmute, Officer hide, one report each, hidden at three reports');

  // --- Guild Help: every other member helps a request once.
  await callRpc(P.token, 'dev_grant', { food: 200000, timber: 200000 });
  await callRpc(P.token, 'train_troops', { troopType: 'infantry', amount: 500 });
  const req = await callRpc(P.token, 'guild_help_request', { target: 'training' });
  const h = req.guild.helps.find((x) => x.mine);
  assert.equal(h.max, 3);
  const dupReq = await callRpc(P.token, 'guild_help_request', { target: 'training' });
  assert.equal(dupReq.already, true);
  await expectRpcError(P.token, 'guild_help_request', { target: 'research' }, /not running/);
  const own = await callRpc(P.token, 'guild_help_all', {});
  assert.equal(own.helped, 0, 'no Help on your own request');
  // Q and R help at the same moment; both count once.
  const [hq, hr] = await Promise.all([retrying(Q.token, 'guild_help_all', {}), retrying(R.token, 'guild_help_all', {})]);
  assert.equal(hq.helped + hr.helped, 2);
  const qAgain = await callRpc(Q.token, 'guild_help_all', {});
  assert.equal(qAgain.helped, 0, 'one Help per member');
  await callRpc(S.token, 'guild_help_all', {});
  const tb = (await callRpc(P.token, 'timer_breakdown', {})).timers;
  const tr = tb.queues.find((q) => q.id === 'training').running[0];
  assert.equal(tr.shortcuts.filter((s) => s.source === 'guild_help').length, 3);
  assert.equal(tr.finishAt, tr.startAt + tr.reducedSeconds - tr.shortcutSeconds);
  const afterHelp = await view(P.token);
  assert.equal(afterHelp.helps.length, 0, 'request closed after every member helped');
  const qm = afterHelp.members.find((m) => m.userId === Q.userId);
  assert.equal(qm.helps, 1);
  assert.equal(qm.points, 10);
  pass('[12]', `Guild Help: 3 members x 1 Help each (${tr.shortcutSeconds}s off training), simultaneous Helps counted once, request closed`);

  // --- Donations and contribution records.
  await callRpc(R.token, 'dev_grant', { food: 5000 });
  const donateId = rid();
  await callRpc(R.token, 'guild_donate', { requestId: donateId, resource: 'food', amount: 1000 });
  await callRpc(R.token, 'guild_donate', { requestId: donateId, resource: 'food', amount: 1000 });
  await expectRpcError(R.token, 'guild_donate', { resource: 'gems', amount: 1000 }, /Food, Timber or Gold/);
  const dv = await view(P.token);
  assert.equal(dv.treasury.food, 1000, 'a retried donation counts once');
  const rm = dv.members.find((m) => m.userId === R.userId);
  assert.equal(rm.donated, 1000);
  assert.equal(rm.points, 20, '10 for Help + 10 for 1000 Food');
  assert.ok(dv.log.some((l) => l.kind === 'donate') && dv.log.some((l) => l.kind === 'help'));
  pass('[12]', 'donation once per requestId; contribution records: helps, donated, points and log');

  // --- Guild mail from an Officer reaches every member.
  const mailRes = await callRpc(Q.token, 'guild_mail_send', { requestId: rid(), title: 'War council', body: 'Muster at the pin tonight.' });
  assert.equal(mailRes.sent, 4);
  const rMail = await callRpc(R.token, 'mail_list', {});
  assert.ok(rMail.mail.some((m) => m.category === 'guild' && m.title === `[${tag}] War council`));
  assert.equal(rMail.guildMailEnabled, true);
  pass('[12]', 'Officer Guild mail delivered to all 4 members');

  // --- Leaving, kicks, leadership and disbanding.
  await expectRpcError(P.token, 'guild_leave', {}, /Make another member Leader/);
  await callRpc(Q.token, 'guild_kick', { userId: S.userId });
  assert.equal(await view(S.token), null, 'a kicked player sees no Guild');
  await callRpc(R.token, 'guild_leave', {});
  assert.equal(await view(R.token), null);
  assert.equal((await callRpc(R.token, 'troop_status', {})).kingdom.guildId, '');
  // Reconnect: membership and records come back from the server.
  Q = await signIn(Q.deviceId);
  const qr = await view(Q.token);
  assert.equal(qr.myRole, 'officer');
  assert.equal(qr.members.length, 2);
  await callRpc(P.token, 'guild_set_role', { userId: Q.userId, role: 'leader' });
  assert.equal((await view(P.token)).myRole, 'officer');
  await callRpc(P.token, 'guild_leave', {});
  const last = await callRpc(Q.token, 'guild_leave', {});
  assert.equal(last.disbanded, true);
  assert.equal((await callRpc(R.token, 'guild_list', { query: name.slice(-6) })).guilds.length, 0);
  await callRpc(R.token, 'dev_grant', { gold: 1000 });
  const reborn = await callRpc(R.token, 'guild_create', { name, tag });
  assert.equal(reborn.guild.myRole, 'leader', 'name and tag are free again');
  await callRpc(R.token, 'guild_leave', {});
  pass('[12]', 'kick, leave, reconnect, leadership handover, last member disbands and frees the name');

  console.log(`=== ALL PACKAGE 12 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error('[FAIL]', e);
    process.exit(1);
  });
}
