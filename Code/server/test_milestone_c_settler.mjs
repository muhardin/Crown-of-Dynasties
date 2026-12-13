// Milestone C finishing pass — background settlement.
// Castle arrivals and Dark Citadel rallies settle on the server's own clock: nobody involved has to
// open a screen. Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true).
import assert from 'node:assert/strict';
import { callRpc, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SWEEP_WAIT_MS = 5000; // the settler sweeps every 3 seconds

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone C background settlement ===');
  const [A, D, P] = await Promise.all([newPlayer('sta', 'indonesia'), newPlayer('std', 'malaysia'), newPlayer('stp', 'indonesia')].map(async (p) => signIn(await p)));
  await callRpc(A.token, 'dev_grant', { troops: 200, food: 5000 });
  await callRpc(D.token, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });

  // --- A castle attack resolves while both players are away.
  const sent = await callRpc(A.token, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: 50, ranged: 0, cavalry: 0 }, dropProtection: true });
  assert.ok(sent, 'attack sent');
  assert.ok((await callRpc(A.token, 'pvp_status', {})).pvp.marches.some((m) => m.kind === 'attack' && m.status === 'outbound'));
  await callRpc(A.token, 'dev_pvp_arrive', { targetUserId: D.userId });
  await sleep(SWEEP_WAIT_MS);
  const after = (await callRpc(A.token, 'dev_settle_now', {})).settled;
  assert.equal(after.castles, 0, 'the background settler already resolved the arrival');
  const aView = (await callRpc(A.token, 'pvp_status', {})).pvp;
  const report = aView.reports.find((r) => r.kind === 'attack');
  assert.ok(report, 'the attacker has a battle report');
  const dView = (await callRpc(D.token, 'pvp_status', {})).pvp;
  assert.ok(dView.reports.some((r) => r.kind === 'defense'), 'the defender has the battle report too');
  pass('[settle]', `an attack resolved with nobody looking: ${report.title}`);

  // --- A rally that reaches departure with too few members is cancelled on time.
  await callRpc(P.token, 'dev_grant', { troops: 50, gold: 2000 });
  await callRpc(P.token, 'guild_create', { name: `Clock ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' });
  await callRpc(P.token, 'rally_start', { requestId: rid(), citadelId: 'citadel_n', waitSec: 60, troops: { infantry: 20 } });
  await callRpc(P.token, 'dev_guild_advance', { seconds: 61 });
  await sleep(SWEEP_WAIT_MS);
  assert.equal((await callRpc(P.token, 'dev_settle_now', {})).settled.rallies, 0, 'the background settler already handled the departure');
  const c = (await callRpc(P.token, 'citadel_view', {})).citadel;
  assert.ok(!c.rally || c.rally.status !== 'gathering', 'the rally is no longer gathering');
  pass('[settle]', 'a rally that reached departure was settled with nobody looking');

  console.log(`=== ALL BACKGROUND SETTLEMENT CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('FAILED:', e && e.stack ? e.stack : e); process.exit(1); });
