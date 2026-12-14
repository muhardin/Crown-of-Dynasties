// Package 45g: the last eight signature items (#14, 16, 23, 30, 33, 34, 35, 38). 40 of 40 are live.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, sleep, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [45g] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const guild = async (p, name) => (await call(p, 'guild_create', { name: `${name} ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
const now = () => Date.now() / 1000;
const use = (p, itemId, extra = {}) => call(p, 'item_use', { requestId: rid(), itemId, ...extra });

// `each` troops of every type: the defenders hold all three types behind the Wall, so infantry alone loses.
async function attack(A, D, each) {
  await call(A, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: each, ranged: each, cavalry: each }, dropProtection: true });
  const n = (await call(A, 'pvp_status', {})).pvp.reports.filter((x) => x.kind === 'attack').length;
  await call(A, 'dev_pvp_arrive', { targetUserId: D.userId });
  for (let i = 0; i < 20; i++) {
    const list = (await call(A, 'pvp_status', {})).pvp.reports.filter((x) => x.kind === 'attack');
    if (list.length > n) return list.sort((a, b) => b.at - a.at)[0];
    await sleep(400);
  }
  throw new Error('no attack report');
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 45g (the last eight items) ===');
  const [A, B, C] = await Promise.all([player('p45ga', 'germany'), player('p45gb', 'japan'), player('p45gc', 'china')]);
  try {
    await call(A, 'dev_tactics', { reset: true });
    const all = {};
    for (const i of ['bounty_warrant', 'festival_lantern', 'pardon_decree', 'triumph_fireworks', 'chameleon_banner', 'siege_engineers_kit', 'tailor_token', 'forge_voucher']) all[`item_${i}`] = 2;
    for (const p of [A, B, C]) {
      await call(p, 'dev_grant', { troops: 3000, gold: 50000, items: all });
      await call(p, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
    }
    const cat = await call(A, 'signature_items', {});
    assert.equal(cat.enabled, 40);
    assert.ok(cat.items.every((i) => i.enabled && i.itemId && !i.needs));
    pass('catalog: 40/40 items enabled');

    // --- #14 Bounty Warrant and #34 the Wall
    await refuse(B, 'item_use', { requestId: rid(), itemId: 'item_bounty_warrant', targetUserId: A.userId, gold: 5000 }, /beat your castle/);
    await refuse(B, 'item_use', { requestId: rid(), itemId: 'item_siege_engineers_kit' }, /Wall is whole/);
    // B defends with 3,000 of each troop type plus the Wall, so the raid needs a real army to win.
    await call(A, 'dev_grant', { troops: 6000 });
    const won = await attack(A, B, 9000);
    assert.equal(won.outcome, 'victory', JSON.stringify(won.lines));
    assert.equal((await call(B, 'pvp_status', {})).pvp.wallHp, 70);
    const kit = await use(B, 'item_siege_engineers_kit');
    assert.match(kit.used.effect, /from 70% to 100%/);
    await call(B, 'dev_items_final', { wallDamage: 80 });
    await refuse(B, 'item_use', { requestId: rid(), itemId: 'item_siege_engineers_kit' }, /ready again/);
    await call(B, 'dev_items_final', { siegeKitReady: true });
    assert.match((await use(B, 'item_siege_engineers_kit')).used.effect, /from 20% to 70%/);
    pass("Siege Engineer's Kit: a lost attack took 30% of the Wall; the kit gives 50% back and then rests");

    await refuse(B, 'item_use', { requestId: rid(), itemId: 'item_bounty_warrant', targetUserId: C.userId, gold: 5000 }, /Choose a lord who beat/);
    await refuse(B, 'item_use', { requestId: rid(), itemId: 'item_bounty_warrant', targetUserId: A.userId, gold: 100 }, /A bounty is/);
    const g0 = (await kingdom(B)).resources.gold;
    const req = { requestId: rid(), itemId: 'item_bounty_warrant', targetUserId: A.userId, gold: 10000 };
    await call(B, 'item_use', req);
    await call(B, 'item_use', req);
    const kb = await kingdom(B);
    assert.ok(g0 - kb.resources.gold > 9500 && g0 - kb.resources.gold <= 10000, 'the Gold leaves once');
    assert.equal(kb.inventory.item_bounty_warrant, 1);
    const list = await call(C, 'bounties', {});
    assert.ok(list.bounties.some((b) => b.userId === A.userId && b.gold === 10000), JSON.stringify(list.bounties));
    const home = (await kingdom(A)).coords;
    assert.equal((await call(C, 'map_view', { x: home.x, y: home.y, radius: 10 })).castles.find((c) => c.ownerUserId === A.userId).bountyGold, 10000);
    await call(C, 'dev_grant', { troops: 20000 });
    const claim = await attack(C, A, 20000);
    assert.equal(claim.outcome, 'victory', JSON.stringify(claim.lines));
    assert.ok(claim.lines.some((l) => /Bounty claimed: 9,?000 Gold/.test(l)), JSON.stringify(claim.lines));
    assert.ok(!(await kingdom(B)).bountyPlaced, 'the issuer holds no open bounty');
    assert.ok(!(await call(C, 'bounties', {})).bounties.some((b) => b.userId === A.userId));
    pass('Bounty Warrant: only a recent raider can be named; the Gold is paid once (90%) to the lord who beat them');

    // An unclaimed bounty comes back: C beat A, so A can name C.
    const a0 = (await kingdom(A)).resources.gold;
    await use(A, 'item_bounty_warrant', { targetUserId: C.userId, gold: 5000 });
    await call(A, 'dev_items_final', { bountyEnds: true });
    assert.ok((await kingdom(A)).resources.gold >= a0, 'the Gold is home again');
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_bounty_warrant', targetUserId: C.userId, gold: 5000 }, /already a bounty|cannot be named/);
    pass('An unclaimed bounty comes back, and the same lord cannot be named again at once');

    // --- #16 Festival Lantern
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_festival_lantern' }, /Join a Guild/);
    const g = await guild(A, 'Lantern Hall');
    await call(B, 'guild_join', { guildId: g.id });
    await use(A, 'item_festival_lantern');
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_festival_lantern' }, /still burns/);
    assert.equal((await kingdom(A)).inventory.item_festival_lantern, 1, 'a refused use keeps the item');
    const food = (await call(C, 'map_search', { kind: 'food' })).results[0];
    const troops = { infantry: 100, ranged: 0, cavalry: 0 };
    const lit = await call(B, 'march_preview', { tileId: food.id, troops });
    const dark = await call(C, 'march_preview', { tileId: food.id, troops });
    assert.equal(lit.amount, dark.amount);
    assert.ok(lit.gatherSec < dark.gatherSec, `${lit.gatherSec} vs ${dark.gatherSec}`);
    const gift = await call(B, 'lantern_gift', {});
    assert.match(gift.gift, /3,?000 Food/);
    await refuse(B, 'lantern_gift', {}, /already took/);
    await refuse(C, 'lantern_gift', {}, /Join a Guild/);
    pass(`Festival Lantern: Guildmates gather faster (${lit.gatherSec}s vs ${dark.gatherSec}s) and take one gift each`);

    // --- #30 Triumph Fireworks
    await use(A, 'item_triumph_fireworks');
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_triumph_fireworks' }, /One show a day/);
    const show = (await call(B, 'map_view', { x: home.x, y: home.y, radius: 10 })).overlays.tactics.fireworks.find((f) => f.by && !f.mine && f.left === 10);
    assert.ok(show);
    await refuse(A, 'fireworks_gift', { id: show.id }, /for other lords/);
    await call(B, 'dev_set_building', { building: 'castle', level: 4 });
    await refuse(B, 'fireworks_gift', { id: show.id }, /Castle Lv\.5/);
    await call(B, 'dev_set_building', { building: 'castle', level: 8 });
    const gems = (await kingdom(B)).resources.gems;
    assert.equal((await call(B, 'fireworks_gift', { id: show.id })).gift, '5 Gems');
    assert.equal((await kingdom(B)).resources.gems, gems + 5);
    await refuse(B, 'fireworks_gift', { id: show.id }, /already caught/);
    pass('Triumph Fireworks: one show a day; other lords from Castle Lv.5 catch one gift each');

    // --- #33 Chameleon Banner
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_chameleon_banner', nation: 'germany' }, /already your flag/);
    await use(A, 'item_chameleon_banner', { nation: 'japan' });
    const seen = async (p) => (await call(p, 'map_view', { x: home.x, y: home.y, radius: 10 })).castles.find((c) => c.ownerUserId === A.userId).nation;
    assert.equal(await seen(C), 'japan');
    assert.equal(await seen(B), 'germany', 'Guildmates see the real flag');
    assert.equal(await seen(A), 'germany');
    assert.equal((await call(C, 'castle_view', { userId: A.userId })).castle.nation, 'japan');
    pass('Chameleon Banner: strangers see another flag on the map and the castle card; the owner and their Guild see the real one');

    // --- #23 Royal Marks and the Pardon Decree
    await refuse(B, 'item_use', { requestId: rid(), itemId: 'item_pardon_decree' }, /no Royal Mark/);
    await call(C, 'dev_royal', { kingId: C.userId, reignId: `reign_${Date.now()}` });
    await refuse(A, 'royal_mark', { userId: B.userId, mark: 'outlaw' }, /Only the King/);
    const m = await call(C, 'royal_mark', { userId: B.userId, mark: 'outlaw' });
    assert.equal(m.court.marks.length, 1);
    const marked = await call(B, 'march_preview', { tileId: food.id, troops });
    assert.ok(marked.gatherSec > lit.gatherSec);
    await use(B, 'item_pardon_decree');
    assert.equal((await call(B, 'march_preview', { tileId: food.id, troops })).gatherSec, lit.gatherSec);
    assert.equal((await call(C, 'royal_view', {})).court.marks.length, 0);
    await refuse(C, 'royal_mark', { userId: B.userId, mark: 'idle_captain' }, /once a week/);
    pass('Pardon Decree: the King marked a lord (gathering slower); the decree lifted it; the same lord is safe for a week');

    // --- #35 Dynasty Tailor Token, #38 Forge Pattern Voucher
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_tailor_token', cosmeticId: 'skin_castle_iron_keep' }, /hero outfit/);
    await use(A, 'item_tailor_token', { cosmeticId: 'skin_hero_moon_silk' });
    const eq = await call(A, 'cosmetic_equip', { slot: 'hero', id: 'skin_hero_moon_silk' });
    assert.equal(eq.equipped.hero, 'skin_hero_moon_silk');
    await call(A, 'dev_set_building', { building: 'forge', level: 1 }); // Mason's Bracer needs a Forge
    await call(A, 'dev_grant', { items: { forge_token: 1, bronze_scrap: 20 } });
    await refuse(A, 'forge_craft', { requestId: rid(), recipeId: 'mason_bracer' }, /Forge Pattern Voucher/);
    await use(A, 'item_forge_voucher', { recipeId: 'mason_bracer' });
    const forged = await call(A, 'forge_craft', { requestId: rid(), recipeId: 'mason_bracer' });
    assert.equal(forged.forged.recipeId, 'mason_bracer');
    assert.equal(forged.armory.recipes.find((r) => r.id === 'sage_bracer').locked, true);
    pass('Tailor Token unlocked an outfit that can be worn; the Voucher opened one pattern and the Forge made it');
  } finally {
    await call(C, 'dev_royal', { clear: true }).catch(() => {});
    await call(A, 'dev_tactics', { reset: true }).catch(() => {});
  }
  console.log(`=== package 45g passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
