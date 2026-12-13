// Package 46: a small load test for the local server. N players sign up at once (castle placement,
// Kingdom choice), then every player makes R rounds of read calls at once (kingdom, world map
// around the castle, Kingdom list, leaderboards; one player's calls in sequence). Prints latency percentiles and errors.
//   node load_test_kingdoms.mjs [players=100] [rounds=3]
// This measures one local Nakama on this machine. It is not a production capacity number.
import { authDevice, callRpc } from './e2e_lib.mjs';

const N = Number(process.argv[2] || 100);
const R = Number(process.argv[3] || 3);
const NATIONS = ['indonesia', 'malaysia', 'china', 'japan', 'germany'];
const stats = {};

async function timed(name, fn) {
  const t = performance.now();
  try {
    const r = await fn();
    (stats[name] ||= { ms: [], errors: 0, firstError: '' }).ms.push(performance.now() - t);
    return r;
  } catch (e) {
    const s = (stats[name] ||= { ms: [], errors: 0, firstError: '' });
    s.errors++;
    if (!s.firstError) s.firstError = String(e.message || e).slice(0, 160);
    return null;
  }
}

const pct = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))] : 0);

async function main() {
  const run = Date.now();
  console.log(`=== load test: ${N} players, ${R} read rounds ===`);
  const t0 = performance.now();
  const tokens = await Promise.all([...Array(N)].map((_, i) => timed('auth', async () => (await authDevice(`load-${run}-${i}`)).token)));
  const live = tokens.filter(Boolean);
  const kingdoms = await Promise.all(live.map((t, i) => timed('choose_nation', () => callRpc(t, 'choose_nation', { nation: NATIONS[i % NATIONS.length] }))));
  const signupSec = (performance.now() - t0) / 1000;
  const realms = {};
  for (const k of kingdoms) if (k) realms[k.kingdom.realm] = (realms[k.kingdom.realm] || 0) + 1;
  const t1 = performance.now();
  for (let r = 0; r < R; r++) {
    // Players in parallel; one player's calls in sequence, as the client sends them.
    await Promise.all(live.map(async (t) => {
      await timed('get_kingdom', () => callRpc(t, 'get_kingdom', {}));
      await timed('get_world_map', () => callRpc(t, 'get_world_map', {}));
      await timed('kingdom_info', () => callRpc(t, 'kingdom_info', {}));
      await timed('leaderboards', () => callRpc(t, 'leaderboards', {}));
    }));
  }
  const readSec = (performance.now() - t1) / 1000;
  console.log(`sign-up of ${live.length} players: ${signupSec.toFixed(1)} s; Kingdoms: ${JSON.stringify(realms)}`);
  console.log(`${R} read rounds (${live.length * 4 * R} calls): ${readSec.toFixed(1)} s, ${((live.length * 4 * R) / readSec).toFixed(0)} calls/s`);
  console.log('call            n     p50 ms  p95 ms  max ms  errors');
  let failed = 0;
  for (const [name, s] of Object.entries(stats)) {
    const a = s.ms.sort((x, y) => x - y);
    failed += s.errors;
    console.log(`${name.padEnd(15)} ${String(a.length).padStart(5)} ${pct(a, 50).toFixed(0).padStart(8)} ${pct(a, 95).toFixed(0).padStart(7)} ${(a[a.length - 1] || 0).toFixed(0).padStart(7)} ${String(s.errors).padStart(7)}${s.firstError ? '  ' + s.firstError : ''}`);
  }
  if (failed) { console.log(`=== ${failed} calls failed ===`); process.exit(1); }
  console.log('=== load test finished without errors ===');
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
