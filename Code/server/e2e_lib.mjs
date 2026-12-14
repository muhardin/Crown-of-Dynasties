// Shared helpers for the Crown of Dynasties E2E suites (talks to a local Nakama over HTTP).
import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import net from 'node:net';

export const BASE_URL = process.env.COD_NAKAMA_URL || 'http://127.0.0.1:7350';
const SERVER_KEY = process.env.COD_SERVER_KEY || 'defaultkey';
const BASIC_AUTH = 'Basic ' + Buffer.from(`${SERVER_KEY}:`).toString('base64');

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const rid = () => randomUUID();

// A random 4-character Guild tag. Tags are unique on the server and test Guilds stay in the local
// database, so 2 or 3 random characters collide after enough runs ("That tag is taken").
// No vowels: a random tag can then never spell a word the chat filter refuses.
const TAG_CHARS = 'BCDFGHJKLMNPQRSTVWXYZ0123456789';
export const randTag = () => Array.from({ length: 4 }, () => TAG_CHARS[randomInt(TAG_CHARS.length)]).join('');

// One suite at a time per server. The suites share the Kingdom registry, GM switches and the map, so
// a second runner (another terminal or session) makes both fail at random: its sign-ups land in the
// Kingdom this suite just opened. Holding a local port is the lock: only one process can, and the
// system frees it when that process ends, even after a crash. COD_TEST_LOCK=off skips it.
async function holdSuiteLock() {
  if (process.env.COD_TEST_LOCK === 'off') return;
  const port = Number(process.env.COD_TEST_LOCK_PORT) || 17350;
  for (let waited = 0; ; waited++) {
    const error = await new Promise((resolve) => {
      const server = net.createServer((socket) => socket.destroy());
      server.once('error', resolve);
      server.listen({ port, host: '127.0.0.1', exclusive: true }, () => { server.unref(); resolve(null); });
    });
    if (!error) return;
    if (error.code !== 'EADDRINUSE') throw error;
    if (waited === 0) console.log(`Another suite is using this server (lock port ${port}). Waiting for it to finish...`);
    await sleep(1000);
  }
}
await holdSuiteLock();

export async function authDevice(deviceId) {
  const res = await fetch(`${BASE_URL}/v2/account/authenticate/device?create=true`, {
    method: 'POST',
    headers: { Authorization: BASIC_AUTH, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: deviceId }),
  });
  assert.equal(res.status, 200, `Auth failed for ${deviceId}`);
  const data = await res.json();
  assert.ok(data.token, 'Missing session token');
  return data;
}

export async function callRpc(token, rpcId, payloadObj = null) {
  const res = await fetch(`${BASE_URL}/v2/rpc/${rpcId}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: payloadObj !== null ? JSON.stringify(JSON.stringify(payloadObj)) : '""',
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`RPC ${rpcId} failed (${res.status}): ${text}`);
  }
  const outer = JSON.parse(text);
  return outer.payload ? JSON.parse(outer.payload) : outer;
}

export async function expectRpcError(token, rpcId, payloadObj, pattern) {
  try {
    await callRpc(token, rpcId, payloadObj);
  } catch (e) {
    if (pattern) assert.match(e.message, pattern);
    return e;
  }
  assert.fail(`Expected ${rpcId} to fail${pattern ? ` with ${pattern}` : ''}`);
}

// The report a client would send for the active Dynasty Siege, with its battle record: the server
// replays the record (battle_sim.ts), so tests play real battles with a dev-tools bot.
// opts: { bot: 'builder' | 'smart' | 'idle', stopAtStep, untilWaves }
export async function autoReport(token, opts = {}) {
  return (await callRpc(token, 'dev_battle_autoplay', opts)).report;
}

// Plays the opening Dynasty Siege as a client would: start, wait for the battle, report victory.
export async function winSiege(token, requestId = rid()) {
  const start = await callRpc(token, 'siege_start', {});
  const report = await autoReport(token);
  await sleep(start.config.minDurationSec * 1000 + 1200);
  return callRpc(token, 'siege_finish', { ...report, requestId, sessionId: start.session.sessionId });
}

// Runs the guided opening up to the first troops arriving in the garrison.
export async function completeOpening(token) {
  await winSiege(token);
  for (const step of ['castle_wall', 'farm', 'lumber_mill', 'barracks']) {
    await callRpc(token, 'rebuild_step', { step, requestId: rid() });
  }
  await callRpc(token, 'train_first_batch', { requestId: rid() });
  await sleep(6000);
  return callRpc(token, 'get_kingdom', {});
}

// Finishes the whole first playable: opening, counter practice and Campaign Chapter 1.
export async function completeFirstPlayable(token) {
  await completeOpening(token);
  await callRpc(token, 'practice_complete', {});
  const start = await callRpc(token, 'campaign_start', {});
  await sleep(start.config.minDurationSec * 1000 + 1200);
  return callRpc(token, 'campaign_finish', {
    requestId: rid(), sessionId: start.session.sessionId, outcome: 'victory',
    gateHp: start.config.gateMaxHp > 0 ? Math.floor(start.config.gateMaxHp / 2) : 0,
    wavesCleared: start.config.waves.length, bossDefeated: true, requiredAllyAlive: true, guardAlive: true,
  });
}

// A resource change that happens while the city keeps earning: exactly `change`, plus at most 30
// seconds of income at `perSec`. A second payment or charge still fails.
export function assertPlusIncome(after, before, change, perSec, message) {
  const extra = after - before - change;
  if (!(extra >= 0 && extra <= 30 * perSec)) throw new Error(`${message}: expected a change of ${change} (plus up to ${30 * perSec} income), got ${after - before}`);
}
