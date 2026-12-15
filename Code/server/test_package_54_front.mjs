// Package 54: turn a march, Champion Duel, War Heat-Map (frontline.ts).
// Run against a local Nakama started with COD_DEV_TOOLS=true.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { callRpc, expectRpcError, rid } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [54] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const sum = (t) => t.infantry + t.ranged + t.cavalry;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// The server's own march geometry, loaded from the built module.
const mod = {};
vm.createContext(mod);
vm.runInContext(fs.readFileSync(new URL('./data/modules/index.js', import.meta.url), 'utf8'), mod);
const posAt = (m, now) => mod.marchPosition(m, now);

async function attack(A, D, duel) {
  await call(A, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: 1000, ranged: 0, cavalry: 0 }, dropProtection: true, duel: duel || undefined });
  await call(A, 'dev_pvp_arrive', { targetUserId: D.userId });
  await call(D, 'pvp_status', {});
  return (await call(A, 'pvp_status', {})).pvp.reports.find((r) => r.kind === 'attack');
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 54 (turn a march, Champion Duel, War Heat-Map) ===');
  const [A, B, D, W] = await Promise.all([player('p54a', 'indonesia'), player('p54b', 'malaysia'), player('p54d', 'malaysia'), player('p54w', 'china')]);
  for (const p of [A, B, D]) await call(p, 'dev_grant', { troops: 5000 });
  await call(W, 'dev_grant', { troops: 3000 });
  await call(D, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });

  // --- Turn a gathering march on its way.
  const total0 = (await call(W, 'troop_status', {})).status.totalCount;
  const far = (await call(W, 'map_search', { kind: 'food', minLevel: 1 })).results;
  const first = far[far.length - 1];
  const sent = await call(W, 'march_dispatch', { requestId: rid(), tileId: first.id, troops: { infantry: 500, ranged: 0, cavalry: 0 } });
  const travel = sent.march.arriveAt - sent.march.departAt;
  assert.ok(travel >= 4, `travel ${travel}s`);
  await call(W, 'dev_advance_marches', { seconds: Math.floor(travel / 2) });
  const opts = await call(W, 'march_redirect', { marchId: sent.march.id });
  assert.equal(opts.family, 'gather');
  assert.ok(opts.options.length >= 1, 'free tiles to turn to');
  for (const o of opts.options) {
    assert.ok(o.kind === 'food' || o.kind === 'timber');
    assert.notEqual(o.id, first.id);
    assert.ok(o.distance <= 120 && o.remaining > 0 && !o.occupiedBy);
    assert.ok(o.travelSec >= 1);
  }
  const before = (await call(W, 'map_view', { radius: 5 })).mine.marches.find((m) => m.id === sent.march.id);
  const target = opts.options[0];
  const turnId = rid();
  const turned = await call(W, 'march_redirect', { requestId: turnId, marchId: sent.march.id, tileId: target.id });
  const m = turned.march;
  assert.equal(m.tileId, target.id);
  assert.equal(turned.from, sent.march.tileLabel);
  assert.equal(m.phase, 'outbound');
  const nowS = Math.floor(Date.now() / 1000);
  assert.ok(dist(posAt(m, nowS), posAt(before, nowS)) < 3, 'the march turns where it is');
  assert.ok(Math.abs(m.arriveAt - nowS - target.travelSec) <= 2, 'arrives when the preview said');
  assert.ok(dist(m.path[m.path.length - 1], target) < 0.5 && dist(m.path[0], (await kingdom(W)).coords) < 0.5, 'the path still starts at home');
  const replay = await call(W, 'march_redirect', { requestId: turnId, marchId: sent.march.id, tileId: target.id });
  assert.equal(replay.march.tileId, target.id);
  await refuse(W, 'march_redirect', { requestId: rid(), marchId: sent.march.id, tileId: opts.options[1] ? opts.options[1].id : first.id }, /already turned once/);
  // The old tile is free again; the new one is held.
  const oldPreview = await call(B, 'march_preview', { tileId: first.id, troops: { infantry: 10, ranged: 0, cavalry: 0 } });
  assert.equal(oldPreview.tileId, first.id);
  await refuse(B, 'march_preview', { tileId: target.id, troops: { infantry: 10, ranged: 0, cavalry: 0 } }, /already gathering/);
  pass(`a march halfway to ${first.label} turned to ${target.label} ${target.distance} units away; the old tile is free and the new one held`);

  // Refusals: wrong kind, too far, a returning march.
  const monster = (await call(W, 'map_search', { kind: 'monster', minLevel: 1 })).results[0];
  await refuse(W, 'march_redirect', { requestId: rid(), marchId: sent.march.id, tileId: monster.id }, /already turned once/);
  const hunt = await call(W, 'march_dispatch', { requestId: rid(), tileId: monster.id, troops: { infantry: 500, ranged: 0, cavalry: 0 } });
  await refuse(W, 'march_redirect', { requestId: rid(), marchId: hunt.march.id, tileId: first.id }, /only turn to another monster/);
  const huntOpts = await call(W, 'march_redirect', { marchId: hunt.march.id });
  assert.equal(huntOpts.family, 'monster');
  for (const o of huntOpts.options) { assert.equal(o.kind, 'monster'); assert.equal(typeof o.win, 'boolean'); }
  const wc = (await kingdom(W)).coords;
  const awayX = wc.x > 300 ? wc.x - 250 : wc.x + 250;
  const farMonster = (await call(W, 'map_search', { kind: 'monster', minLevel: 1, maxLevel: 99, x: awayX, y: wc.y })).results.find((t) => dist(t, wc) > 160);
  assert.ok(farMonster, 'a monster far away');
  await refuse(W, 'march_redirect', { requestId: rid(), marchId: hunt.march.id, tileId: farMonster.id }, /within 120/);
  await call(W, 'march_recall', { requestId: rid(), marchId: hunt.march.id });
  await refuse(W, 'march_redirect', { requestId: rid(), marchId: hunt.march.id, tileId: monster.id }, /still on its way/);
  pass(`refusals: a gathering march cannot turn twice, a hunt only turns to monsters (${huntOpts.options.length} offered), a returning march cannot turn`);

  // The turned march gathers at the new tile and brings its load home.
  await call(W, 'dev_advance_marches', { seconds: 6 * 3600 });
  const k = await kingdom(W);
  const rep = (k.marchReports || []).find((r) => r.marchId === sent.march.id);
  assert.ok(rep, 'report for the turned march');
  assert.equal(rep.tileId, target.id);
  assert.equal(rep.amount, m.amount);
  assert.ok(m.amount > 0);
  const st = (await call(W, 'troop_status', {})).status;
  assert.equal(st.totalCount, total0, 'no troop lost or made');
  assert.equal((st.marches || []).length, 0, 'every march is home');
  pass(`the turned march brought ${rep.amount} ${rep.resource} home from ${rep.tileLabel}; troops all home`);

  // --- Champion Duel: opt-in at dispatch, the winner's side gains 10%.
  const plain = await attack(A, D, false);
  assert.ok(!plain.lines.join(' ').includes('Champion Duel'));
  assert.ok(!plain.factors.duel);
  await call(D, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  const duelRep = await attack(B, D, true);
  const f = duelRep.factors;
  assert.ok(f.duel && (f.duel.winner === 'attacker' || f.duel.winner === 'defender'), JSON.stringify(f.duel));
  assert.match(duelRep.lines[0], /Champion Duel: .+ beat .+ gains 10%/);
  const expectRatio = (f.duel.winner === 'attacker' ? Math.round(f.power * 1.1) : f.power) / f.defense.total;
  assert.ok(Math.abs(f.ratio - Math.round(expectRatio * 100) / 100) < 0.011, `ratio ${f.ratio} vs ${expectRatio}`);
  const dRep = (await call(D, 'pvp_status', {})).pvp.reports.find((r) => r.kind === 'defense');
  assert.match(dRep.lines[0], /Champion Duel/);
  const bFront = await call(B, 'war_front', {});
  const dFront = await call(D, 'war_front', {});
  assert.equal(bFront.duels.won + bFront.duels.lost, 1);
  assert.equal(dFront.duels.won + dFront.duels.lost, 1);
  assert.equal(bFront.duels.won, dFront.duels.lost);
  // A challenger with no defending hero wins by walkover; no challenger hero, no duel.
  const walk = mod.championDuel({ unlockedHeroes: [{ heroId: 'id_pattimura', level: 5, stars: 2 }] }, { unlockedHeroes: [] }, 'seed');
  assert.equal(walk.winner, 'attacker');
  assert.equal(mod.championDuel({ unlockedHeroes: [] }, { unlockedHeroes: [{ heroId: 'id_pattimura', level: 1, stars: 1 }] }, 'seed').winner, '');
  pass(`Champion Duel: ${f.duel.attackerHero} vs ${f.duel.defenderHero}, ${f.duel.winner} won; ratio ${f.ratio} includes the 10%; records ${bFront.duels.won}-${bFront.duels.lost} and ${dFront.duels.won}-${dFront.duels.lost}`);

  // --- War Heat-Map: the battles mark the map for 24 hours; everyone sees it.
  const dc = (await kingdom(D)).coords;
  const front = await call(W, 'war_front', {});
  assert.ok(front.clashes24h >= 3, `clashes ${front.clashes24h}`);
  const cell = front.cells.find((c) => Math.abs(c.x - dc.x) <= 25 && Math.abs(c.y - dc.y) <= 25);
  assert.ok(cell && cell.count >= 3, JSON.stringify(front.cells));
  assert.ok(front.hottest && front.hottest.count >= cell.count);
  assert.ok(dFront.feed.some((e) => e.mine && e.kind === 'duel'), 'the defender sees the duel in the feed');
  assert.ok(dFront.feed.some((e) => e.mine && e.kind === 'attack' && /attacked/.test(e.text)));
  assert.ok(!front.feed.some((e) => e.mine), 'not marked as mine for a bystander');
  const ov = (await call(W, 'map_view', { radius: 5 })).overlays.tactics.heat;
  assert.equal(ov.cell, 50);
  assert.ok(ov.cells.some((c) => c.x === cell.x && c.y === cell.y));
  await call(W, 'dev_war_front', { ageSec: 25 * 3600 });
  const cold = await call(W, 'war_front', {});
  assert.equal(cold.clashes24h, 0);
  assert.equal(cold.hottest, null);
  pass(`War Heat-Map: ${front.clashes24h} clashes in 24h, ${cell.count} at X:${cell.x} Y:${cell.y}; a day later the map is cold`);

  console.log(`=== package 54 passed in ${((Date.now() - started) / 1000).toFixed(1)}s ===`);
}

main().catch((e) => { console.error('[FAIL] [54]', e); process.exit(1); });
