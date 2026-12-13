// Package 28 drills: load, reconnect/reward consistency, and backup restore.
// Requires the local stack from docker-compose.yml (containers cod_nakama and cod_postgres).
//   node ops_drills.mjs            all three drills
//   COD_LOAD_PLAYERS=120 node ops_drills.mjs
// The backup drill dumps the live database with pg_dump, restores it into a scratch database
// (nakama_restore_drill) in the same Postgres, compares it with the live data, then drops it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { authDevice, callRpc, rid, sleep, completeFirstPlayable } from './e2e_lib.mjs';

const pass = (msg) => console.log(`[PASS] [28-drill] ${msg}`);
const PLAYERS = Number(process.env.COD_LOAD_PLAYERS || 60);
const PG = process.env.COD_PG_CONTAINER || 'cod_postgres';

function pct(list, p) {
  const s = [...list].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

async function timed(times, errors, label, fn) {
  const t = performance.now();
  try {
    return await fn();
  } catch (e) {
    errors.push(`${label}: ${e.message.slice(0, 160)}`);
    return null;
  } finally {
    (times[label] ||= []).push(performance.now() - t);
  }
}

// --- Load: many players at once doing what a session start does.
async function loadDrill() {
  const times = {};
  const errors = [];
  const t0 = performance.now();
  await Promise.all(Array.from({ length: PLAYERS }, async (_, i) => {
    const a = await timed(times, errors, 'auth', () => authDevice(`load-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`));
    if (!a) return;
    const t = a.token;
    await timed(times, errors, 'choose_nation', () => callRpc(t, 'choose_nation', { nation: i % 2 ? 'malaysia' : 'indonesia' }));
    // A new player's session start (the map opens after Chapter 1, so it is not part of it).
    for (const rpc of ['get_kingdom', 'get_objective', 'get_city', 'daily_view', 'mail_list', 'shop_view', 'live_events', 'leaderboards', 'guild_list']) {
      await timed(times, errors, rpc, () => callRpc(t, rpc, {}));
    }
  }));
  const wall = (performance.now() - t0) / 1000;
  const all = Object.values(times).flat();
  const rows = Object.entries(times).map(([k, v]) => `${k} p50 ${pct(v, 50).toFixed(0)}ms p95 ${pct(v, 95).toFixed(0)}ms`);
  console.log(`  load: ${PLAYERS} players, ${all.length} calls in ${wall.toFixed(1)}s (${(all.length / wall).toFixed(0)} calls/s)`);
  for (const r of rows) console.log(`    ${r}`);
  assert.deepEqual(errors, [], 'no call failed under load');
  assert.ok(pct(all, 95) < 3000, `p95 under 3s (was ${pct(all, 95).toFixed(0)}ms)`);
  pass(`load: ${PLAYERS} concurrent players, ${all.length} calls, 0 errors, p95 ${pct(all, 95).toFixed(0)}ms`);
}

// --- Reconnect: a dropped response, a new session, the same request again.
async function reconnectDrill() {
  const device = `reconnect-${Date.now()}`;
  let t = (await authDevice(device)).token;
  await callRpc(t, 'choose_nation', { nation: 'indonesia' });
  await completeFirstPlayable(t);
  const mail = (await callRpc(t, 'mail_list', {})).mail.find((m) => m.hasRewards && !m.claimed);
  const gold0 = (await callRpc(t, 'get_kingdom', {})).kingdom.resources.gold;
  const id = rid();
  // The first claim's response is "lost": the client never reads it and signs in again.
  const lost = callRpc(t, 'mail_claim', { requestId: id, mailId: mail.id });
  t = (await authDevice(device)).token;
  await lost;
  const replay = await callRpc(t, 'mail_claim', { requestId: id, mailId: mail.id });
  assert.equal(replay.replayed, true, 'the retry after reconnect replays the first result');
  const gold1 = (await callRpc(t, 'get_kingdom', {})).kingdom.resources.gold;
  assert.ok(gold1 - gold0 < 2 * 1000 + 50, 'the reward landed once');
  // A running timer keeps its end time across a new session.
  await callRpc(t, 'dev_grant', { food: 50000, timber: 50000 });
  const train = await callRpc(t, 'train_troops', { troopType: 'infantry', amount: 20, requestId: rid() });
  const finishAt = train.kingdom.trainingQueue.finishAt;
  t = (await authDevice(device)).token;
  assert.equal((await callRpc(t, 'get_kingdom', {})).kingdom.trainingQueue.finishAt, finishAt);
  // Two devices on one account sending the same purchase at once pay once.
  const r = await callRpc(t, 'dev_test_receipt', { productId: 'cod.gems.80' });
  const t2 = (await authDevice(device)).token;
  const gems0 = (await callRpc(t, 'shop_view', {})).shop.gems;
  await Promise.allSettled([callRpc(t, 'shop_purchase', { offerId: 'gems_80', ...r }), callRpc(t2, 'shop_purchase', { offerId: 'gems_80', ...r })]);
  await callRpc(t, 'shop_purchase', { offerId: 'gems_80', ...r });
  assert.equal((await callRpc(t, 'shop_view', {})).shop.gems, gems0 + 80);
  pass('reconnect: a lost claim response replayed after signing in again (paid once); a training timer kept its end time; one purchase sent from two sessions paid once');
  return { device, userId: JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()).uid };
}

function psql(db, sql) {
  return execFileSync('docker', ['exec', PG, 'psql', '-U', 'postgres', '-d', db, '-tA', '-c', sql], { encoding: 'utf8' }).trim();
}

// --- Backup and restore: dump, restore elsewhere, compare, drop.
async function backupDrill(probe) {
  const counts = (db) => ({
    users: Number(psql(db, 'select count(*) from users')),
    storage: Number(psql(db, 'select count(*) from storage')),
    leaderboard_record: Number(psql(db, 'select count(*) from leaderboard_record')),
    kingdom: psql(db, `select md5(value::text) from storage where collection='kingdom_state' and user_id='${probe.userId}'`)
  });
  const live = counts('nakama');
  const t0 = performance.now();
  execFileSync('docker', ['exec', PG, 'sh', '-c', 'pg_dump -U postgres -Fc nakama > /tmp/cod_drill.dump']);
  const dumpSec = (performance.now() - t0) / 1000;
  const size = Number(execFileSync('docker', ['exec', PG, 'sh', '-c', 'stat -c %s /tmp/cod_drill.dump'], { encoding: 'utf8' }).trim());
  psql('nakama', 'drop database if exists nakama_restore_drill');
  psql('nakama', 'create database nakama_restore_drill');
  const t1 = performance.now();
  execFileSync('docker', ['exec', PG, 'sh', '-c', 'pg_restore -U postgres -d nakama_restore_drill /tmp/cod_drill.dump']);
  const restoreSec = (performance.now() - t1) / 1000;
  try {
    const restored = counts('nakama_restore_drill');
    assert.ok(restored.users >= 1 && restored.storage >= 1);
    // Players may still be writing during the drill; nothing that existed at the dump is missing.
    assert.ok(restored.users <= live.users + 5 && restored.users >= live.users, `users: live ${live.users}, restored ${restored.users}`);
    assert.ok(restored.storage >= live.storage, `storage rows: live ${live.storage}, restored ${restored.storage}`);
    assert.equal(restored.kingdom, live.kingdom, 'a known kingdom is byte-identical after restore');
    pass(`backup: dumped ${(size / 1e6).toFixed(1)} MB in ${dumpSec.toFixed(1)}s, restored in ${restoreSec.toFixed(1)}s; ${restored.users} accounts and ${restored.storage} storage rows back, a sample kingdom identical`);
  } finally {
    psql('nakama', 'drop database if exists nakama_restore_drill');
    execFileSync('docker', ['exec', PG, 'rm', '-f', '/tmp/cod_drill.dump']);
  }
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 28 drills ===');
  await loadDrill();
  const probe = await reconnectDrill();
  await sleep(500);
  await backupDrill(probe);
  console.log(`=== drills passed in ${((Date.now() - started) / 1000).toFixed(1)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
