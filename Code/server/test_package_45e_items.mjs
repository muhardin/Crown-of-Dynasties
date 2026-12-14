// Package 45, fifth item set: Tactical Retrain Scroll (#18), Wall Trap Blueprint (#20) and Siege
// Practice Writ (#36).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, sleep } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [45e] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const use = (p, itemId, extra = {}) => call(p, 'item_use', { requestId: rid(), itemId, ...extra });
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 45e (Tactical Retrain, Wall Trap, Siege Practice) ===');
  const [A, D1, D2] = await Promise.all([player('p45ea', 'germany'), player('p45ed', 'japan'), player('p45ee', 'china')]);

  const cat = await call(A, 'signature_items', {});
  for (const id of ['item_tactical_retrain_scroll', 'item_wall_trap_blueprint', 'item_siege_practice_writ']) assert.ok(cat.items.some((x) => x.itemId === id && x.enabled), id);
  pass(`catalog: ${cat.enabled}/${cat.total} items enabled`);

  // --- #18 Tactical Retrain: 15% of one type becomes another; it changes back when the time ends.
  await call(A, 'dev_grant', { troops: 1000, items: { item_tactical_retrain_scroll: 2 } });
  const k0 = await kingdom(A);
  await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_tactical_retrain_scroll', from: 'infantry', to: 'infantry' }, /Choose a troop type/);
  const r = await use(A, 'item_tactical_retrain_scroll', { from: 'infantry', to: 'cavalry' });
  const count = Math.floor(k0.troops.infantry * 0.15);
  assert.equal(r.kingdom.troops.infantry, k0.troops.infantry - count);
  assert.equal(r.kingdom.troops.cavalry, k0.troops.cavalry + count);
  await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_tactical_retrain_scroll', from: 'ranged', to: 'cavalry' }, /already running/);
  await call(A, 'dev_tactics', { retrainEnds: true });
  const k1 = await kingdom(A);
  assert.equal(k1.troops.infantry, k0.troops.infantry);
  assert.equal(k1.troops.cavalry, k0.troops.cavalry);
  assert.ok(!k1.retrain);
  pass(`Tactical Retrain: ${count} Infantry fight as Cavalry, a second scroll waits, and they change back when it ends`);

  // --- #20 Wall Trap: the next attack loses 15% of its power at the gate, once.
  for (const p of [A, D1, D2]) await call(p, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  await call(D1, 'dev_grant', { items: { item_wall_trap_blueprint: 2 } });
  await use(D1, 'item_wall_trap_blueprint');
  await refuse(D1, 'item_use', { requestId: rid(), itemId: 'item_wall_trap_blueprint' }, /already set/);
  const attack = async (D, castle) => {
    await call(A, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: 200, ranged: 0, cavalry: 0 }, dropProtection: true });
    await call(A, 'dev_pvp_arrive', { targetUserId: D.userId });
    for (let i = 0; i < 20; i++) {
      await call(D, 'get_kingdom', {});
      const rep = (await call(A, 'pvp_status', {})).pvp.reports.filter((x) => x.kind === 'attack' && x.factors && x.factors.targetName === castle);
      if (rep.length) return rep;
      await sleep(500);
    }
    throw new Error(`no report against ${castle}`);
  };
  const trapRep = (await attack(D1, 'JAPAN Citadel'))[0];
  const m = /cut the attack from (\d+) to (\d+)/.exec(trapRep.lines[0]);
  assert.ok(m, trapRep.lines[0]);
  assert.equal(Number(m[2]), Math.round(Number(m[1]) * 0.85));
  assert.ok(!(await kingdom(D1)).wallTrapArmed, 'the trap is used up');
  const plain = (await attack(D2, 'CHINA Citadel'))[0];
  assert.ok(!/Oil Gate/.test(plain.lines[0]));
  pass(`Wall Trap: the attack on the trapped castle fell from ${m[1]} to ${m[2]} power; the trap is used up; an untrapped castle takes the full attack`);

  // --- #36 Siege Practice Writ: tomorrow's Daily Siege, hero Lv.30, no rewards.
  await refuse(A, 'siege_practice_start', {}, /no Siege Practice Writ/);
  await call(A, 'dev_grant', { items: { item_siege_practice_writ: 1 } });
  await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_siege_practice_writ' }, /Daily Siege/);
  const modes = (await call(A, 'siege_modes', {})).modes;
  const own = (await call(A, 'daily_siege_start', {})).config.heroes[0];
  const st = await call(A, 'siege_practice_start', {});
  assert.equal(st.config.mode, 'practice');
  assert.equal(st.config.heroes[0].trial, true);
  assert.ok(st.config.heroes[0].attack > own.attack, `${st.config.heroes[0].attack} vs ${own.attack}`);
  assert.ok(!st.kingdom.inventory || !st.kingdom.inventory.item_siege_practice_writ, 'the writ is used');
  if (modes.daily && modes.daily.tomorrow) assert.match(st.config.title, new RegExp(modes.daily.tomorrow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const res0 = (await kingdom(A)).resources;
  assert.equal(st.config.heroes.length, 2, 'the practice lineup has the trial Legendary too');
  assert.equal(st.config.heroes[1].trial, true);
  const rec = (await call(A, 'dev_battle_autoplay', {})).report; // a real battle record (the server replays it)
  await sleep(st.config.minDurationSec * 1000 + 800);
  const fin = await call(A, 'siege_practice_finish', { ...rec, requestId: rid(), sessionId: st.session.sessionId });
  assert.equal(fin.victory, true);
  assert.equal(fin.reward, null);
  assert.equal(fin.kingdom.resources.gold - res0.gold <= 50, true, 'no reward (passive income only)');
  pass(`Siege Practice: "${st.config.title}" with the hero at Lv.30 (attack ${st.config.heroes[0].attack} vs ${own.attack}), won with no reward; the writ is used up`);

  console.log(`=== package 45e passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
