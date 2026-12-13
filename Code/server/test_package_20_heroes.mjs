// Public v1.0 suite — package 20 (nations and heroes: acquisition, stars, level caps, passives, lore).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { authDevice, callRpc as rawRpc, expectRpcError as rawExpect, rid, sleep, completeFirstPlayable, randTag } from './e2e_lib.mjs';

const pass = (msg) => console.log(`[PASS] [20] ${msg}`);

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

const roster = async () => (await call('hero_roster')).roster;
const hero = (r, id) => r.nations.flatMap((n) => n.heroes).find((h) => h.id === id);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 20 (Nations and heroes) ===');
  device = `heroes20-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  token = (await authDevice(device)).token;
  await rawRpc(token, 'choose_nation', { nation: 'indonesia' });
  await completeFirstPlayable(token);
  await renew();
  await call('dev_grant', { gold: 300000, food: 100000, timber: 100000 });

  // --- The roster: 25 heroes, five nations, 18 earnable, 7 proposed premium with no active offer.
  let r = await roster();
  assert.deepEqual(r.nations.map((n) => n.name), ['Indonesia', 'Malaysia', 'China', 'Japan', 'Germany']);
  assert.ok(r.nations.every((n) => n.heroes.length === 5));
  assert.equal(r.total, 25);
  assert.equal(r.earnableTotal, 18);
  const all = r.nations.flatMap((n) => n.heroes);
  assert.equal(all.filter((h) => h.premium).length, 7);
  assert.ok(all.filter((h) => h.premium).every((h) => /Not on sale/.test(h.howToGet)));
  assert.deepEqual(r.offers, [], 'no premium offer is active');
  assert.ok(all.every((h) => h.skills.ultimateName && h.skills.passiveText && h.lore[0].text), 'every hero has an ultimate, a passive and lore');
  assert.equal(r.owned, 1);
  assert.equal(r.leadHeroId, 'id_pattimura');
  await refused('hero_recruit', { heroId: 'id_gajah_mada' }, /proposed premium hero and is not on sale/);
  await refused('tavern_exchange', { heroId: 'my_hang_tuah', mode: 'daily', requestId: rid() }, /not on sale/);
  pass('25 heroes in five nations; 18 earnable with a named path each; the 7 premium heroes are listed but cannot be bought');

  // --- The Tavern: free daily pick and Gold shards for other nations' starters, then recruiting.
  await refused('tavern_exchange', { heroId: 'cn_qin_shi_huang', mode: 'daily', requestId: rid() }, /Build the Tavern/);
  await call('dev_set_building', { building: 'tavern', level: 1 });
  const daily = await call('tavern_exchange', { heroId: 'cn_qin_shi_huang', mode: 'daily', requestId: rid() });
  assert.equal(daily.exchanged.shards, 2);
  await refused('tavern_exchange', { heroId: 'jp_hideyoshi', mode: 'daily', requestId: rid() }, /free pick is taken/);
  await refused('tavern_exchange', { heroId: 'id_raden_wijaya', mode: 'gold', shards: 1, requestId: rid() }, /starting heroes only/);
  const g0 = (await call('get_kingdom')).kingdom.resources.gold;
  await call('tavern_exchange', { heroId: 'cn_qin_shi_huang', mode: 'gold', shards: 8, requestId: rid() });
  assert.ok((await call('get_kingdom')).kingdom.resources.gold <= g0 - 16000 + 20);
  await refused('tavern_exchange', { heroId: 'cn_qin_shi_huang', mode: 'gold', shards: 3, requestId: rid() }, /2 Gold shards left today/);
  const bag = (await call('inventory')).inventory.items.find((i) => i.id === 'shard_cn_qin_shi_huang');
  assert.equal(bag.count, 10);
  assert.match(bag.name, /Qin Shi Huang Shard/);
  const m0 = (await call('get_kingdom')).kingdom.might;
  r = (await call('hero_recruit', { heroId: 'cn_qin_shi_huang' })).roster;
  assert.equal(hero(r, 'cn_qin_shi_huang').owned, true);
  assert.equal(hero(r, 'cn_qin_shi_huang').shards, 0);
  assert.ok((await call('get_kingdom')).kingdom.might > m0, 'a new hero adds Might');
  await refused('hero_recruit', { heroId: 'cn_qin_shi_huang' }, /already serves you/);
  pass('Tavern: 2 free shards a day, Gold shards for other starters (10 a day); 10 shards recruit Qin Shi Huang and add Might');

  // --- Campaign shards go to the chosen campaign hero; Guild Merit buys Guild hero shards.
  assert.equal(r.campaignTarget, 'id_raden_wijaya');
  const start = await call('campaign_start', { stageId: 'c2_id_landing' });
  await sleep(start.config.minDurationSec * 1000 + 1200);
  const win = await call('campaign_finish', { requestId: rid(), sessionId: start.session.sessionId, wavesCleared: start.config.waves.length, outcome: 'victory', gateHp: 800, bossDefeated: true, guardAlive: true });
  assert.deepEqual(win.rewards.heroShards, { heroId: 'id_raden_wijaya', shards: 5 });
  await refused('hero_campaign_target', { heroId: 'id_raden_patah' }, /campaign hero/);
  await call('dev_hero', { heroId: 'id_raden_wijaya', shards: 5 });
  await call('hero_recruit', { heroId: 'id_raden_wijaya' });
  await refused('tavern_exchange', { heroId: 'id_raden_patah', mode: 'merit', shards: 1, requestId: rid() }, /Needs 5 Guild Merit/);
  await call('dev_hero', { merit: 10 });
  await refused('tavern_exchange', { heroId: 'cn_guan_yu', mode: 'merit', shards: 1, requestId: rid() }, /Guild heroes only/);
  const merit = await call('tavern_exchange', { heroId: 'id_raden_patah', mode: 'merit', shards: 2, requestId: rid() });
  assert.equal(hero(merit.roster, 'id_raden_patah').shards, 2);
  assert.equal(merit.roster.tavern.merit, 0);
  // Merit comes from real Guild donations: 1 per 1,000 donated, once per request.
  await call('guild_create', { name: `Merit ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' });
  const gift = { resource: 'food', amount: 5000, requestId: rid() };
  assert.equal((await call('guild_donate', gift)).merit, 5);
  await call('guild_donate', gift);
  assert.equal((await roster()).tavern.merit, 5, 'a retried donation pays Merit once');
  await call('tavern_exchange', { heroId: 'id_raden_patah', mode: 'merit', shards: 1, requestId: rid() });
  assert.equal((await roster()).tavern.merit, 0);
  pass('a campaign first clear gives 5 shards to the chosen hero (Raden Wijaya recruited); Guild Merit buys Guild hero shards only');

  // --- Stars raise the level cap and the passive; lore opens with level and stars.
  let p = hero(await roster(), 'id_pattimura');
  assert.equal(p.levelCap, 20);
  assert.equal(p.lore[1].open, false);
  await call('dev_hero', { heroId: 'id_pattimura', level: 20 });
  await refused('hero_level_up', { heroId: 'id_pattimura' }, /Lv\.20 cap for 1 stars/);
  await refused('level_up_hero', { heroId: 'id_pattimura' }, /Lv\.20 cap/);
  await refused('hero_star_up', { heroId: 'id_pattimura' }, /needs 10 Pattimura shards/);
  await call('dev_hero', { heroId: 'id_pattimura', shards: 30 });
  r = (await call('hero_star_up', { heroId: 'id_pattimura' })).roster;
  p = hero(r, 'id_pattimura');
  assert.equal(p.stars, 2);
  assert.equal(p.levelCap, 30);
  assert.equal(p.skills.passivePercent, 13, '10% x 1.25 at 2 stars');
  assert.equal(p.lore[1].open, true, 'chapter 2 opens at Lv.5');
  assert.equal(p.lore[2].open, false);
  const lv = await call('hero_level_up', { heroId: 'id_pattimura' });
  assert.equal(lv.level, 21);
  r = (await call('hero_star_up', { heroId: 'id_pattimura' })).roster;
  assert.equal(hero(r, 'id_pattimura').lore[2].open, true, 'chapter 3 opens at 3 stars');
  assert.ok(hero(r, 'id_pattimura').lore[2].text.length > 10);
  pass('stars 1-5 from shards raise the level cap (20, 30, ...) and the passive; lore chapter 2 at Lv.5, chapter 3 at 3 stars');

  // --- Passives: army passives while leading marches, city passives while Governor.
  const boar = (await call('map_search', { kind: 'monster', minLevel: 1, maxLevel: 1 })).results[0];
  const plan = async () => (await call('battle_plan', { tileId: boar.id, troops: { infantry: 10, ranged: 0, cavalry: 0 } })).plan;
  const pl = await plan();
  assert.ok(pl.explanation.some((l) => /10 Infantry x 34\.5 \(hero\)/.test(l)), 'Pattimura (3 stars) leads: +15% Infantry');
  assert.ok(pl.explanation.some((l) => /hero passive Infantry \+15%/.test(l)));
  await call('hero_assign', { heroId: 'cn_qin_shi_huang', slot: 'lead' });
  const pl2 = await plan();
  assert.ok(pl2.explanation.some((l) => /10 Infantry x 30 = 300/.test(l)), 'a city-passive hero adds nothing to marches');
  const cBefore = (await call('timer_breakdown')).timers.queues.find((q) => q.id === 'construction').preview;
  assert.ok(!cBefore.reductions.some((x) => x.source === 'hero'));
  await call('hero_assign', { heroId: 'id_raden_wijaya', slot: 'governor' });
  const cAfter = (await call('timer_breakdown')).timers.queues.find((q) => q.id === 'construction').preview;
  assert.ok(cAfter.reductions.some((x) => x.label === 'Governor Raden Wijaya' && x.percent === 15), 'Raden Wijaya governs: 15% faster construction');
  await refused('hero_assign', { heroId: 'de_bismarck', slot: 'governor' }, /Recruit the hero first/);
  await call('hero_assign', { heroId: 'id_pattimura', slot: 'lead' });
  r = await roster();
  assert.equal(r.leadHeroId, 'id_pattimura');
  assert.equal(r.governorHeroId, 'id_raden_wijaya');
  assert.equal(r.owned, 3);
  assert.ok(r.heroMight > 0);
  pass('Pattimura leading adds +15% Infantry; Qin Shi Huang leading adds none; Raden Wijaya as Governor cuts construction 15%');

  console.log(`All package 20 checks passed in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
}

main().catch((e) => {
  console.error('[FAIL] [20]', e);
  process.exit(1);
});
