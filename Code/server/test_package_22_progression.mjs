// Public v1.0 suite — package 22 (research, troop tiers, specialists, Lord Talents, gear rarity, presets).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { authDevice, callRpc as rawRpc, expectRpcError as rawExpect, rid, completeFirstPlayable } from './e2e_lib.mjs';

const pass = (msg) => console.log(`[PASS] [22] ${msg}`);

// The player is known by device; an expired token is renewed.
let device = '';
let token = '';
async function renew() { token = (await authDevice(device)).token; }
async function call(id, payload = {}) {
  try { return await rawRpc(token, id, payload); } catch (e) {
    if (!/401/.test(String(e))) throw e;
    await renew();
    return rawRpc(token, id, payload);
  }
}
async function refused(id, payload, pattern) { await renew(); return rawExpect(token, id, payload, pattern); }

const view = async () => (await call('progression_view')).progression;
const node = (v, id) => v.research.branches.flatMap((b) => b.nodes).find((n) => n.id === id);
const setBuilding = (building, level) => call('dev_set_building', { building, level });
const queue = async (id) => (await call('timer_breakdown')).timers.queues.find((q) => q.id === id);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 22 (Research and combat progression) ===');
  device = `prog22-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  token = (await authDevice(device)).token;
  await rawRpc(token, 'choose_nation', { nation: 'indonesia' });
  await completeFirstPlayable(token);
  await renew();
  await call('dev_grant', { gold: 200000, food: 400000, timber: 200000, troops: 30, items: { bronze_scrap: 400 } });

  // --- The tree: four branches; each opens with one node, the rest need the Academy.
  const v0 = await view();
  assert.deepEqual(v0.research.branches.map((b) => b.name), ['Economy', 'Military', 'Monster Hunt', 'Siege & Wonder']);
  assert.equal(v0.research.branches.flatMap((b) => b.nodes).length, 15);
  for (const id of ['res_harvest', 'res_infantry_atk', 'res_monster_dmg', 'res_wonder_march']) assert.equal(node(v0, id).canResearch, true, `${id} is open`);
  assert.match(node(v0, 'eco_masonry').reason, /Academy at Lv\.1/);
  assert.equal(node(v0, 'eco_masonry').locked, true);
  assert.deepEqual(v0.research.tiers, { infantry: 1, ranged: 1, cavalry: 1 });
  await refused('research_start', { researchId: 'eco_masonry' }, /Academy at Lv\.1/);
  await refused('research_start', { researchId: 'nope' }, /Unknown research/);
  pass('four branches, 15 nodes; the first node of each branch is open, the rest wait for the Academy');

  // --- Research: charged once, one at a time, completes on its own, raises troop power.
  const boar = (await call('map_search', { kind: 'monster', minLevel: 1, maxLevel: 1 })).results[0];
  const plan = async () => (await call('battle_plan', { tileId: boar.id, troops: { infantry: 10, ranged: 0, cavalry: 0 } })).plan;
  const p0 = await plan();
  const g0 = (await call('get_kingdom')).kingdom.resources.gold;
  const s1 = await call('research_start', { researchId: 'res_infantry_atk', requestId: rid() });
  assert.equal(s1.started.charged.gold, 200);
  assert.ok(s1.kingdom.resources.gold <= g0 - 200 + 5);
  await refused('research_start', { researchId: 'res_harvest' }, /already researching/);
  const v1 = (await call('dev_progression', { finish: true })).progression;
  assert.equal(node(v1, 'res_infantry_atk').level, 1);
  assert.equal(v1.research.active, null);
  const p1 = await plan();
  assert.ok(p1.prediction.power > p0.prediction.power, 'Drill Yard raises troop power');
  assert.ok(p1.explanation.some((l) => /Drill Yard research \+2%/.test(l)));
  pass(`research is charged once, runs one at a time, completes on its own; Drill Yard Lv.1 lifts 10 Infantry from ${p0.prediction.power} to ${p1.prediction.power}`);

  // --- Troop tiers through T4: Academy and Drill Yard gates, power and training cost.
  await setBuilding('academy', 1);
  await refused('research_start', { researchId: 'mil_tier_infantry' }, /Drill Yard Lv\.2/);
  await call('dev_progression', { research: { res_infantry_atk: 5 } });
  await call('dev_grant', { gold: 5000 });
  await call('research_start', { researchId: 'res_infantry_atk', requestId: rid() });
  assert.equal((await queue('research')).running[0].base, Math.round(5 * 2.2 ** 5), 'each research level takes 2.2 times longer');
  await call('dev_progression', { finish: true });
  await call('research_start', { researchId: 'mil_tier_infantry', requestId: rid() });
  assert.equal((await queue('research')).running[0].base, 2 * 3600, 'Tier 2 takes 2 hours before bonuses');
  let v = (await call('dev_progression', { finish: true })).progression;
  assert.equal(v.research.tiers.infantry, 2);
  await refused('research_start', { researchId: 'mil_tier_infantry' }, /Academy at Lv\.5/);
  await setBuilding('academy', 10);
  for (let i = 0; i < 2; i++) {
    await call('research_start', { researchId: 'mil_tier_infantry', requestId: rid() });
    v = (await call('dev_progression', { finish: true })).progression;
  }
  assert.equal(v.research.tiers.infantry, 4);
  assert.equal(node(v, 'mil_tier_infantry').canResearch, false, 'T4 is the top tier');
  const p4 = await plan();
  assert.ok(p4.explanation.some((l) => /10 Infantry x 82\.5 \(tier\) = 825/.test(l)), 'T4 Infantry fight at 2.5x (x1.1 from Pattimura\'s Infantry passive)');
  await call('train_troops', { troopType: 'infantry', amount: 100 });
  const tq = (await queue('training')).running[0];
  assert.equal(tq.base, 600, 'T4 training takes twice as long (300s base for 100 troops x 2)');
  assert.match(tq.label, /T4 infantry/);
  pass('Infantry Tiers open T2-T4 behind Academy Lv.1/5/10 and Drill Yard; T4 fights at 2.5x and trains at 2x time');

  // --- Lord Talents: points from Castle and research, prerequisites, reset.
  let t = (await call('progression_view')).progression.talents;
  assert.equal(t.earned, 5 + ((await call('get_kingdom')).kingdom.buildings.castle.level - 1) + Math.floor(Object.values((await call('get_kingdom')).kingdom.research).reduce((a, b) => a + b, 0) / 5));
  await refused('talent_upgrade', { talent: 'war_defense' }, /Warlord Lv\.2/);
  await call('talent_upgrade', { talent: 'war_attack' });
  const up = await call('talent_upgrade', { talent: 'war_attack' });
  assert.equal(up.level, 2);
  assert.equal(up.talents.points, t.points - 2);
  const p5 = await plan();
  assert.ok(p5.explanation.some((l) => /Warlord talent \+4%/.test(l)));
  while ((await view()).talents.points > 0) {
    const open = (await view()).talents.talents.find((x) => x.canUpgrade);
    if (!open) break;
    await call('talent_upgrade', { talent: open.key });
  }
  await refused('talent_upgrade', { talent: 'econ_gathering' }, /No talent points|maximum/);
  const reset = await call('talent_reset');
  assert.equal(reset.talents.points, reset.talents.earned);
  assert.ok(reset.talents.talents.every((x) => x.level === 0));
  pass(`Lord Talents: ${t.earned} points from Castle and research, prerequisites enforced, Warlord adds attack, reset returns every point`);

  // --- Specialists: Siege Engineers (castle attacks) and Tacticians (power and speed).
  await refused('specialist_train', { kind: 'siege', amount: 10 }, /Build the Siege Workshop first/);
  await setBuilding('siegeWorkshop', 1);
  await refused('specialist_train', { kind: 'siege', amount: 60 }, /holds 50/);
  await call('specialist_train', { kind: 'siege', amount: 50, requestId: rid() });
  v = (await call('dev_progression', { finish: true })).progression;
  const siege = v.specialists.find((s) => s.kind === 'siege');
  assert.equal(siege.count, 50);
  assert.match(siege.effect, /\+5% power in castle attacks/);
  await call('dev_progression', { research: { res_wonder_march: 1, siege_walls: 1, siege_engineering: 10 } });
  assert.match((await view()).specialists.find((s) => s.kind === 'siege').effect, /\+10% power/, 'Siege Engineering doubles their effect');
  await setBuilding('warPavilion', 2);
  await call('specialist_train', { kind: 'support', amount: 80, requestId: rid() });
  await call('dev_progression', { finish: true });
  const c = (await queue('construction')).preview;
  assert.ok(c.reductions.some((r) => r.label === 'Tacticians' && r.percent === 2), '80 Tacticians: 2% faster construction');
  const p6 = await plan();
  assert.ok(p6.explanation.some((l) => /Tacticians \+4%/.test(l)), '80 Tacticians: +4% troop power');
  pass('Siege Engineers (+5%, doubled by research) for castle attacks; Tacticians speed construction and add troop power');

  // --- Research and talents in the timer breakdown; monster research in hunts.
  await call('dev_progression', { research: { res_harvest: 2, eco_scholarship: 3, res_monster_dmg: 4 } });
  const rp = (await queue('research')).preview;
  assert.ok(rp.reductions.some((r) => r.label === 'Scholarship Lv.3' && r.percent === 9));
  const p7 = await plan();
  assert.ok(p7.explanation.some((l) => /monster research and talents \+20%/.test(l)));
  pass('Scholarship shows in the research timer; Beast Slayer adds power against monsters');

  // --- Gear: ring gear needs the Forge, rarity grades by combining four, presets swap sets.
  await refused('forge_craft', { recipeId: 'architect_signet', requestId: rid() }, /Forge at Lv\.1/);
  await setBuilding('forge', 3);
  const signet = (await call('forge_craft', { recipeId: 'architect_signet', requestId: rid() })).forged;
  await call('gear_equip', { uid: signet.uid });
  assert.ok((await queue('construction')).preview.reductions.some((r) => r.label === 'Builder gear' && r.percent === 4));
  await call('gear_preset_save', { name: 'builder' });

  let gear = (await call('dev_progression', { gear: { recipeId: 'war_seal', count: 4 } })).progression.gear;
  const seals = gear.items.filter((i) => i.recipeId === 'war_seal' && i.rarity === 'common').map((i) => i.uid);
  await refused('gear_combine', { uids: seals.slice(0, 3).concat([signet.uid]), requestId: rid() }, /same gear|Unequip/);
  const made = (await call('gear_combine', { uids: seals, requestId: rid() })).made;
  assert.equal(made.rarity, 'uncommon');
  assert.equal(made.percent, 5, 'Uncommon War Seal: 3% x 1.5 = 5%');
  await refused('gear_combine', { uids: seals, requestId: rid() }, /do not own/);
  gear = (await call('dev_progression', { gear: { recipeId: 'war_seal', rarity: 'uncommon', count: 3 } })).progression.gear;
  const unc = gear.items.filter((i) => i.recipeId === 'war_seal' && i.rarity === 'uncommon').map((i) => i.uid);
  assert.equal(unc.length, 4);
  const rare = (await call('gear_combine', { uids: unc, requestId: rid() })).made;
  assert.equal(rare.rarity, 'rare');
  gear = (await call('dev_progression', { gear: { recipeId: 'war_seal', rarity: 'rare', count: 3 } })).progression.gear;
  const rares = gear.items.filter((i) => i.recipeId === 'war_seal' && i.rarity === 'rare').map((i) => i.uid);
  await refused('gear_combine', { uids: rares, requestId: rid() }, /Epic gear needs the Forge at Lv\.6/);

  await call('gear_equip', { uid: rare.uid }); // same ring slot: the signet comes off
  await call('gear_preset_save', { name: 'war' });
  assert.ok(!(await queue('construction')).preview.reductions.some((r) => r.label === 'Builder gear'));
  const ab = await call('gear_preset_apply', { name: 'builder' });
  assert.equal(ab.applied, 1);
  assert.ok((await queue('construction')).preview.reductions.some((r) => r.label === 'Builder gear'), 'Builder preset puts the signet back');
  await call('gear_preset_apply', { name: 'war' });
  const p8 = await plan();
  assert.ok(p8.explanation.some((l) => /Gear: \+\d+%/.test(l)), 'War preset: the Rare War Seal adds attack');
  await refused('gear_preset_apply', { name: 'research' }, /not saved/);
  pass('ring gear needs the Forge; four of a grade make the next (Uncommon 5%, Rare), Epic waits for Forge Lv.6; Builder/War presets swap in one tap');

  console.log(`All package 22 checks passed in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
}

main().catch((e) => {
  console.error('[FAIL] [22]', e);
  process.exit(1);
});
