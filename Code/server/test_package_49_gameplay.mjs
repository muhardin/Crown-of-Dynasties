// Package 49: gameplay improvements on top of the five expansion features.
//   Terrain in map combat (terrain.ts), the trial Legendary in the opening Dynasty Siege, the siege
//   rebalance that comes with it, the server replay of Dynasty Siege records (battle_sim.ts), and the
//   balance pass values (Trial of Ages, Speedup (60m)). Naval Armada travel is checked in package 40;
//   beasts, shrines, tribes and the world boss in packages 42, 42b and 43.
// Run against a local Nakama started with COD_DEV_TOOLS=true.
import assert from 'node:assert/strict';
import { authDevice, callRpc, expectRpcError, rid, sleep, autoReport } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [49] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);

// The table in terrain.ts, as a player reads it (percent per troop type).
const TERRAIN = {
  plains: { infantry: 0, ranged: 0, cavalry: 10 },
  forest: { infantry: 10, ranged: -15, cavalry: -10 },
  swamp: { infantry: -10, ranged: 5, cavalry: -25 },
  river: { infantry: -10, ranged: 10, cavalry: -20 },
  hill: { infantry: 0, ranged: 10, cavalry: -15 }
};

async function terrainChecks() {
  const A = { deviceId: await newPlayer('p49t', 'malaysia') };
  // Every terrain exists on the map.
  const grid = [];
  for (let x = 0; x <= 600; x += 25) for (let y = 0; y <= 600; y += 25) grid.push({ x, y });
  const scan = await call(A, 'dev_tactics', { terrainAt: grid, terrainScan: { radius: 120 } });
  const seen = new Set(scan.terrain);
  for (const id of Object.keys(TERRAIN)) assert.ok(seen.has(id), `the map has ${id} (saw ${[...seen].join(', ')})`);
  pass(`terrain: all five kinds appear on the map (${[...seen].join(', ')})`);

  // The hunt preview fights on the monster's terrain, with the table's modifiers.
  const byTerrain = {};
  for (const m of scan.monsters) if (m.level <= 2 && !byTerrain[m.terrain]) byTerrain[m.terrain] = m;
  const kinds = Object.keys(byTerrain);
  assert.ok(kinds.length >= 2, `monsters on at least two terrains near the castle: ${JSON.stringify(scan.monsters.slice(0, 5))}`);
  await call(A, 'dev_grant', { troops: 500 });
  const troops = { infantry: 0, ranged: 0, cavalry: 40 };
  const powers = {};
  for (const id of kinds) {
    const pv = await call(A, 'march_preview', { tileId: byTerrain[id].tileId, troops });
    assert.ok(pv.hunt && pv.hunt.terrain, JSON.stringify(pv.hunt));
    assert.equal(pv.hunt.terrain.id, id);
    assert.equal(pv.hunt.terrain.cavalry, TERRAIN[id].cavalry, `${id} cavalry modifier`);
    powers[id] = pv.hunt.power;
  }
  const [a, b] = kinds;
  if (TERRAIN[a].cavalry !== TERRAIN[b].cavalry) {
    const ratio = powers[a] / powers[b];
    const want = (1 + TERRAIN[a].cavalry / 100) / (1 + TERRAIN[b].cavalry / 100);
    assert.ok(Math.abs(ratio - want) < 0.02, `cavalry power ${a} ${powers[a]} vs ${b} ${powers[b]}: ratio ${ratio.toFixed(3)}, expected ${want.toFixed(3)}`);
  }
  pass(`terrain: the same 40 Cavalry hunt with ${kinds.map((k) => `${powers[k]} power on ${k}`).join(', ')}`);

  // The Field panel shows how the garrison fights at home.
  const fv = await call(A, 'field_view', {});
  const home = fv.field.terrain;
  assert.ok(home && TERRAIN[home.id], JSON.stringify(home));
  assert.equal(home.id, scan.castle);
  pass(`terrain: the castle stands on ${home.name}, shown in the Field panel`);
}

async function siegeChecks() {
  for (const [nation, trialId] of [['indonesia', 'id_gajah_mada'], ['malaysia', 'my_hang_tuah']]) {
    const token = (await authDevice(`p49s-${nation}-${Date.now()}`)).token;
    await callRpc(token, 'choose_nation', { nation });
    const start = await callRpc(token, 'siege_start', {});
    const c = start.config;
    assert.equal(c.heroes.length, 2, 'starter hero plus the trial Legendary');
    assert.equal(c.heroes[1].heroId, trialId);
    assert.equal(c.heroes[1].trial, true);
    assert.ok(c.heroes[1].attack < c.heroes[0].attack * 1.5, `the trial hero fights at half Attack (${c.heroes[1].attack} vs starter ${c.heroes[0].attack})`);
    assert.equal(c.waves[0].spawns[0].hp, 1368, 'rebel HP +80% with the trial Legendary');
    const boss = c.waves[c.waves.length - 1].spawns.find((s) => s.isBoss);
    assert.equal(boss.hp, 15300);

    // A defeat record claimed as a victory is refused; the real record wins.
    const idle = await autoReport(token, { bot: 'idle' });
    assert.equal(idle.outcome, 'defeat');
    await sleep(c.minDurationSec * 1000 + 1200);
    await expectRpcError(token, 'siege_finish', { ...idle, outcome: 'victory', gateHp: 1000, bossDefeated: true, wavesCleared: 3, requestId: rid(), sessionId: start.session.sessionId }, /does not match a victory/);
    const real = await autoReport(token, { bot: 'builder' });
    assert.equal(real.outcome, 'victory');
    assert.ok(real.inputs.length > 1 && real.steps > 0);
    const won = await callRpc(token, 'siege_finish', { ...real, requestId: rid(), sessionId: start.session.sessionId });
    assert.equal(won.victory, true);
    pass(`[${nation}] opening siege: ${c.heroes[0].name} with trial ${c.heroes[1].name}; a defeat claimed as a victory is refused, the replayed record wins`);
  }
}

// Phones on the previous release send siege victories with no battle record. They are refused unless a
// GM opens the short transition window (remote_config siege_legacy_reports), which always closes itself.
async function legacyChecks() {
  const gmDevice = await newPlayer('p49gm', 'indonesia');
  await callRpc((await signIn(gmDevice)).token, 'dev_make_moderator', {});
  const gm = async () => (await signIn(gmDevice)).token;
  const setLegacy = async (value) => callRpc(await gm(), 'gm_config_set', { key: 'siege_legacy_reports', value, reason: 'package 49 suite: legacy siege window' });
  await expectRpcError(await gm(), 'gm_config_set', { key: 'siege_legacy_reports', value: { enabled: true }, reason: 'no end' }, /needs until/);
  await expectRpcError(await gm(), 'gm_config_set', { key: 'siege_legacy_reports', value: { enabled: true, until: Math.floor(Date.now() / 1000) + 90 * 86400 }, reason: 'too long' }, /30 days/);

  const token = (await authDevice(`p49l-${Date.now()}`)).token;
  await callRpc(token, 'choose_nation', { nation: 'indonesia' });
  const start = await callRpc(token, 'siege_start', {});
  const real = await autoReport(token, { bot: 'builder' });
  assert.equal(real.outcome, 'victory');
  const old = { ...real, sessionId: start.session.sessionId };
  delete old.inputs;
  delete old.steps;
  await sleep(start.config.minDurationSec * 1000 + 1200);
  try {
    await expectRpcError(token, 'siege_finish', { ...old, requestId: rid() }, /no battle record/);
    await setLegacy({ enabled: true, until: Math.floor(Date.now() / 1000) + 3600 });
    const won = await callRpc(token, 'siege_finish', { ...old, requestId: rid() });
    assert.equal(won.victory, true);
  } finally {
    await setLegacy(null);
  }
  pass('a victory from an older game version is refused by default and counts only while a GM keeps the window open');
}

async function balanceChecks() {
  const A = { deviceId: await newPlayer('p49b', 'germany') };
  let tr = (await call(A, 'trial_of_ages', {})).trial;
  assert.equal(tr.enemyPower, 3000, 'floor 1 keeps its approved power');
  await call(A, 'dev_pve', { trialBest: 99 });
  tr = (await call(A, 'trial_of_ages', {})).trial;
  assert.equal(tr.next, 100);
  assert.equal(tr.enemyPower, Math.round(3000 * Math.pow(1.057, 99)), 'floors grow 5.7%');
  pass(`Trial of Ages: floor 1 at 3,000 power, floor 100 at ${tr.enemyPower.toLocaleString()}`);

  await call(A, 'dev_grant', { items: { item_speedup_60m: 1 } });
  const inv = (await call(A, 'inventory', {})).inventory;
  const it = inv.items.find((i) => i.id === 'item_speedup_60m');
  assert.ok(it && it.name === 'Speedup (60m)' && it.categoryName, JSON.stringify(it));
  pass('Speedup (60m) exists in the Bag, so Blitz and tribe rewards arrive');
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 49 (terrain, trial Legendary, siege replay, balance pass) ===');
  await terrainChecks();
  await siegeChecks();
  await legacyChecks();
  await balanceChecks();
  console.log(`=== package 49 passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL] [49]', e);
  process.exit(1);
});
