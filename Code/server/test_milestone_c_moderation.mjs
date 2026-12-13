// Milestone C finishing pass — moderation of Guild chat reports.
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone C moderation ===');
  const [L, X, Y, M] = await Promise.all(['l', 'x', 'y', 'm'].map(async (t, i) => signIn(await newPlayer(`md${t}`, i % 2 ? 'malaysia' : 'indonesia'))));
  await callRpc(L.token, 'dev_grant', { gold: 2000 });
  const g = (await callRpc(L.token, 'guild_create', { name: `Court ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
  await callRpc(X.token, 'guild_join', { guildId: g.id });
  await callRpc(Y.token, 'guild_join', { guildId: g.id });

  // Two reports on X's message; it stays visible (three hide it automatically).
  const chat = (await callRpc(X.token, 'guild_chat_send', { requestId: rid(), text: 'You are all useless, quit the game' })).guild.chat;
  const msg = chat.find((c) => c.text.startsWith('You are all useless'));
  await callRpc(L.token, 'guild_chat_report', { messageId: msg.id, reason: 'abuse' });
  await callRpc(Y.token, 'guild_chat_report', { messageId: msg.id, reason: 'harassment' });

  await expectRpcError(M.token, 'mod_reports', {}, /Only moderators/);
  await callRpc(M.token, 'dev_make_moderator', {});
  const mv = await callRpc(M.token, 'map_view', {}).catch(() => null);
  if (mv) assert.equal(mv.moderator, true, 'the map tells the client this player moderates');
  const list = (await callRpc(M.token, 'mod_reports', {})).reports;
  const entry = list.find((r) => r.messageId === msg.id && r.guildId === g.id);
  assert.ok(entry, 'the reported message is listed');
  assert.equal(entry.reports, 2);
  assert.deepEqual(entry.reasons.sort(), ['abuse', 'harassment']);
  assert.equal(entry.hidden, false);
  pass('[mod]', 'reports are grouped per message (2 reports, 2 reasons) and only moderators can read them');

  // Hide and mute for an hour: X gets mail and cannot chat; the reports close.
  await expectRpcError(M.token, 'mod_resolve', { guildId: g.id, messageId: msg.id, action: 'ban' }, /hide, restore or dismiss/);
  await expectRpcError(M.token, 'mod_resolve', { guildId: g.id, messageId: msg.id, action: 'hide', muteHours: 5 }, /0, 1 or 24/);
  const r = await callRpc(M.token, 'mod_resolve', { guildId: g.id, messageId: msg.id, action: 'hide', muteHours: 1 });
  assert.equal(r.resolved, 2);
  const seen = (await callRpc(Y.token, 'guild_view', {})).guild.chat.find((c) => c.id === msg.id);
  assert.equal(seen.hidden, true, 'the message is hidden for everyone');
  await expectRpcError(X.token, 'guild_chat_send', { text: 'hello again' }, /muted in Guild chat/);
  const mail = (await callRpc(X.token, 'mail_list', {})).mail || (await callRpc(X.token, 'mail_list', {})).items;
  assert.ok(JSON.stringify(mail).includes('Guild chat moderation'), 'the author was told by mail');
  assert.equal((await callRpc(M.token, 'mod_reports', {})).reports.filter((x) => x.messageId === msg.id && x.guildId === g.id).length, 0, 'no longer open');
  const all = (await callRpc(M.token, 'mod_reports', { includeResolved: true })).reports.find((x) => x.messageId === msg.id && x.guildId === g.id);
  assert.equal(all.status, 'resolved');
  assert.equal(all.action, 'hide');
  pass('[mod]', 'hide + 1h mute: hidden for all, author muted and mailed, reports resolved');

  // A false alarm: three reports hid Y's message automatically; the moderator restores it.
  const ychat = (await callRpc(Y.token, 'guild_chat_send', { requestId: rid(), text: 'Rally at 20:00, bring cavalry' })).guild.chat;
  const ym = ychat.find((c) => c.text.startsWith('Rally at 20:00'));
  for (const who of [L, X]) await callRpc(who.token, 'guild_chat_report', { messageId: ym.id, reason: 'spam' });
  const Z = await signIn(await newPlayer('mdz', 'malaysia'));
  await callRpc(Z.token, 'guild_join', { guildId: g.id });
  await callRpc(Z.token, 'guild_chat_report', { messageId: ym.id, reason: 'spam' });
  assert.equal((await callRpc(L.token, 'guild_view', {})).guild.chat.find((c) => c.id === ym.id).hidden, true, 'three reports hid it');
  await callRpc(M.token, 'mod_resolve', { guildId: g.id, messageId: ym.id, action: 'restore' });
  const back = (await callRpc(L.token, 'guild_view', {})).guild.chat.find((c) => c.id === ym.id);
  assert.equal(back.hidden, false);
  assert.equal(back.reports, 0, 'its reports are cleared');
  await callRpc(Y.token, 'guild_chat_send', { requestId: rid(), text: 'thanks' });
  pass('[mod]', 'restore: a message hidden by three reports is shown again, reports cleared, author not muted');

  console.log(`=== ALL MODERATION CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('FAILED:', e && e.stack ? e.stack : e); process.exit(1); });
