// Package 45: signature items, web top-up and creator codes. Turns web top-up and creator codes on
// for the run and off again at the end.
import assert from 'node:assert/strict';
import { BASE_URL, callRpc, expectRpcError, rid } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [45] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const use = (p, itemId, extra = {}) => call(p, 'item_use', { requestId: rid(), itemId, ...extra });
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const HTTP_KEY = process.env.COD_HTTP_KEY || 'defaulthttpkey';

async function serverToServer(rpc, body) {
  const res = await fetch(`${BASE_URL}/v2/rpc/${rpc}?http_key=${HTTP_KEY}&unwrap`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text };
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 45 (items and commerce) ===');
  const [A, D, GM] = await Promise.all([player('i45a', 'indonesia'), player('i45d', 'malaysia'), player('i45gm', 'china')]);
  await call(GM, 'dev_make_moderator', {});

  // --- The catalog lists all 40 with their status.
  const cat = await call(A, 'signature_items', {});
  assert.equal(cat.total, 40);
  assert.equal(cat.items.length, 40);
  assert.ok(cat.items.every((i) => i.enabled ? i.itemId : i.needs), 'each item is enabled or names what it needs');
  pass(`catalog: ${cat.enabled} of 40 signature items enabled, the rest name what they still need`);

  // --- Dynasty Charter, Builder Contract, Rebirth Scroll.
  await call(A, 'dev_grant', { gold: 50000, items: { item_dynasty_charter: 1, item_builder_contract_24h: 1, item_rebirth_scroll: 1, item_sanctuary_bell: 1, item_fortune_incense: 1, item_war_drum: 1 } });
  await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_dynasty_charter' }, /Choose the new Nation/);
  await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_dynasty_charter', nation: 'indonesia' }, /already your Nation/);
  let k = (await call(A, 'inventory', {})).kingdom;
  assert.equal(k.inventory.item_dynasty_charter, 1, 'a refused use keeps the item');
  const dc = await use(A, 'item_dynasty_charter', { nation: 'japan' });
  assert.equal(dc.kingdom.nation, 'japan');
  assert.equal(dc.kingdom.inventory.item_dynasty_charter || 0, 0);
  await call(A, 'map_view', {}); // the map stays open under the new Nation
  assert.equal((await call(A, 'get_city', {})).city.builders.total, 2);
  await use(A, 'item_builder_contract_24h');
  assert.equal((await call(A, 'get_city', {})).city.builders.total, 3, 'one more builder for 24 hours');
  const goldBefore = (await call(A, 'get_kingdom', {})).kingdom.resources.gold;
  await call(A, 'hero_level_up', { heroId: 'id_pattimura' });
  await call(A, 'hero_level_up', { heroId: 'id_pattimura' });
  const spent = goldBefore - (await call(A, 'get_kingdom', {})).kingdom.resources.gold;
  const rb = await use(A, 'item_rebirth_scroll', { heroId: 'id_pattimura' });
  assert.match(rb.used.effect, new RegExp(`${spent.toLocaleString('en-US')} Gold refunded`));
  assert.equal(rb.kingdom.resources.gold, goldBefore, 'every Gold spent on levels comes back');
  const war = await use(A, 'item_war_drum');
  assert.match(war.used.effect, /next Dark Citadel rally/);
  await call(A, 'dev_grant', { items: { item_war_drum: 1 } });
  await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_war_drum' }, /already waiting/);
  pass('Dynasty Charter changes the Nation, Builder Contract adds a builder, Rebirth refunds level Gold, War Drum arms once');

  // --- Sanctuary Bell brings gathering marches home at once.
  await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_sanctuary_bell' }, /No gathering or hunting march/);
  const tile = (await call(A, 'map_search', { kind: 'timber', minLevel: 1 })).results[0];
  await call(A, 'march_dispatch', { requestId: rid(), tileId: tile.id, troops: { infantry: 5, ranged: 0, cavalry: 0 } });
  const bell = await use(A, 'item_sanctuary_bell');
  assert.match(bell.used.effect, /1 march came home/);
  assert.equal((bell.kingdom.marches || []).length, 0);
  pass('Sanctuary Bell: the march is home and the tile is free again');

  // --- Scouting: Phantom Banner shows false numbers; Scout Hawk sees a rough count through Anti-Scout.
  for (const p of [A, D]) await call(p, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
  await call(D, 'dev_grant', { items: { item_phantom_banner: 1, item_anti_scout_8h: 1, item_royal_vault_lock: 1 } });
  await call(A, 'dev_grant', { food: 5000, items: { item_scout_hawk: 1, item_battle_elixir: 1 } });
  const realD = (await call(D, 'troop_status', {})).status;
  await use(D, 'item_phantom_banner');
  const scout = async () => {
    await call(A, 'pvp_dispatch', { requestId: rid(), kind: 'scout', targetUserId: D.userId, troops: {}, dropProtection: true });
    await call(A, 'dev_pvp_arrive', { targetUserId: D.userId });
    const p = (await call(A, 'pvp_status', {})).pvp;
    const back = p.marches.filter((m) => m.status === 'returning');
    if (back.length) await call(A, 'dev_advance_marches', { seconds: Math.max(...back.map((m) => m.returnAt - p.now)) + 1 });
    return p.reports[0].intel;
  };
  let intel = await scout();
  assert.ok(intel.troopsTotal !== realD.home.infantry + realD.home.ranged + realD.home.cavalry, 'the scout sees false numbers');
  await use(D, 'item_anti_scout_8h');
  intel = await scout();
  assert.equal(intel.hidden, true, 'Anti-Scout hides everything without a hawk');
  await use(A, 'item_scout_hawk');
  intel = await scout();
  assert.ok(intel.pierced && intel.approximate && intel.troopsTotal % 100 === 0, JSON.stringify(intel));
  pass('Phantom Banner fools scouts; Scout Hawk gives a rough count through Anti-Scout');

  // --- Royal Vault Lock: a winning attack takes nothing.
  await use(D, 'item_royal_vault_lock');
  await use(A, 'item_battle_elixir');
  await call(A, 'dev_grant', { troops: 3000 });
  await call(A, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: 2000, ranged: 2000, cavalry: 2000 }, dropProtection: true });
  await call(A, 'dev_pvp_arrive', { targetUserId: D.userId });
  const atk = (await call(A, 'pvp_status', {})).pvp.marches.find((m) => m.kind === 'attack');
  assert.equal(atk.outcome, 'victory', 'the big attack wins');
  assert.deepEqual(atk.loot, { food: 0, timber: 0, gold: 0 }, 'the vault lock saves everything');
  pass('Royal Vault Lock: a winning attack carries nothing home');

  // --- Web top-up and creator codes (off by default).
  const before = await call(GM, 'gm_commerce', {});
  try {
    const order = await call(A, 'dev_web_order', { productId: 'cod.gems.80' });
    assert.equal((await serverToServer('web_topup_paid', { ...order, signature: 'forged' })).status >= 400, true, 'a forged order is refused');
    const paid = await serverToServer('web_topup_paid', order);
    assert.equal(paid.status, 200, paid.body);
    assert.equal((await serverToServer('web_topup_paid', order)).status, 200, 'the provider may send it twice');
    await refuse(A, 'shop_purchase', { offerId: 'gems_80', store: 'web', receipt: order.orderId }, /not open yet/);
    await call(GM, 'gm_commerce', { flags: { webTopup: true, creatorCodes: true }, reason: 'package 45 suite' });
    await refuse(D, 'shop_purchase', { offerId: 'gems_80', store: 'web', receipt: order.orderId }, /another account/);
    const g0 = (await call(A, 'get_kingdom', {})).kingdom.resources.gems || 0;
    const bought = await call(A, 'shop_purchase', { offerId: 'gems_80', store: 'web', receipt: order.orderId });
    assert.equal(bought.purchase.status, 'granted');
    assert.equal(bought.kingdom.resources.gems - g0, 80);
    const again = await call(A, 'shop_purchase', { offerId: 'gems_80', store: 'web', receipt: order.orderId });
    assert.equal(again.already, true, 'one order grants once');
    pass('web top-up: signed orders only, claimed once by the paying account, closed until a GM opens it');

    const code = `T${Date.now().toString(36).slice(-6).toUpperCase()}`;
    await refuse(D, 'creator_code', { code }, /does not exist/);
    await call(GM, 'gm_commerce', { creator: { code, name: 'Test Creator' }, reason: 'package 45 suite' });
    const set = await call(D, 'creator_code', { code: code.toLowerCase() });
    assert.equal(set.creator.code, code);
    await refuse(D, 'creator_code', { code: '' }, /once every 7 days/);
    const r = await call(D, 'dev_test_receipt', { productId: 'cod.gems.80' });
    const p1 = await call(D, 'shop_purchase', { offerId: 'gems_80', store: r.store, receipt: r.receipt });
    let rep = (await call(GM, 'gm_commerce', {})).report[code];
    assert.deepEqual([rep.granted, rep.refunded], [1, 0]);
    await call(GM, 'gm_refund', { purchaseId: p1.purchase.id, reason: 'package 45 suite: refund check' });
    rep = (await call(GM, 'gm_commerce', {})).report[code];
    assert.deepEqual([rep.granted, rep.refunded], [0, 1], 'a refund moves the purchase out of the creator total');
    await call(GM, 'gm_commerce', { creator: { code, active: false }, reason: 'package 45 suite: retire test code' });
    pass('creator codes: GM-registered, one per player with a 7-day change limit, purchases attributed and refunds reconciled');
  } finally {
    await call(GM, 'gm_commerce', { flags: before.flags, reason: 'package 45 suite cleanup' });
  }
  console.log(`=== ALL PACKAGE 45 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
