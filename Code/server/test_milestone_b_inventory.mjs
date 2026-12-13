// Milestone B acceptance suite — package 11 (Inventory).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_grant / dev_advance_marches).
import assert from 'node:assert/strict';
import { authDevice, callRpc, expectRpcError, rid, completeFirstPlayable, assertPlusIncome } from './e2e_lib.mjs';

const pass = (scope, msg) => console.log(`[PASS] ${scope} ${msg}`);
const ALL = { infantry: 10, ranged: 10, cavalry: 10 };

async function newPlayer(tag, nation) {
  const auth = await authDevice(`inv-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  await callRpc(auth.token, 'choose_nation', { nation });
  return auth;
}

// Sends the same call until it is not told to retry (what the client does on a write conflict).
async function withRetry(fn) {
  for (let i = 0; i < 6; i++) {
    try {
      return await fn();
    } catch (e) {
      if (!/another request|retry with the same requestId/i.test(String(e))) throw e;
    }
  }
  throw new Error('still conflicting after 6 tries');
}

const count = (inv, id) => (inv.items.find((i) => i.id === id) || { count: 0 }).count;
const item = (inv, id) => inv.items.find((i) => i.id === id);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — Milestone B package 11 (Inventory) ===');
  const P = await newPlayer('a', 'malaysia');
  await completeFirstPlayable(P.token);

  // --- Grant: the Bag starter kit arrives once, even when the Bag is opened three times at once.
  const opens = await Promise.all([1, 2, 3].map(() => withRetry(() => callRpc(P.token, 'inventory', {}))));
  const inv0 = (await callRpc(P.token, 'inventory', {})).inventory;
  assert.equal(count(inv0, 'item_food_pack_1k'), 2, 'kit: 2 Food Packs, granted once');
  assert.equal(count(inv0, 'item_timber_pack_1k'), 2);
  assert.equal(count(inv0, 'item_march_recall'), 1);
  assert.equal(count(inv0, 'item_peace_shield_4h'), 1, 'starter shield');
  assert.equal(count(inv0, 'item_speedup_15m'), 2);
  assert.ok(opens.every((o) => o.inventory.items.length > 0));
  pass('[11]', `Bag starter kit granted once across 3 simultaneous opens (${inv0.items.length} item kinds)`);

  // --- Display: every item explains itself and says whether it can be used now.
  for (const i of inv0.items) {
    assert.ok(i.name && i.effect && i.categoryName, `${i.id} has name, effect and category`);
    assert.equal(typeof i.usable, 'boolean');
    if (!i.usable) assert.ok(i.reason.length > 0, `${i.id} says why it cannot be used`);
  }
  assert.equal(item(inv0, 'item_anti_scout_8h').usable, true, 'Anti-Scout works since PvP (package 14)');
  assert.equal(item(inv0, 'item_speedup_15m').usable, false);
  assert.match(item(inv0, 'item_speedup_15m').reason, /Nothing is training, healing, building or researching/);
  assert.equal(item(inv0, 'item_march_recall').usable, false);
  assert.match(item(inv0, 'item_march_recall').reason, /no marches out/);
  assert.equal(item(inv0, 'item_food_pack_1k').usable, true);
  pass('[11]', 'items show name, effect, source and a reason when they cannot be used');

  // --- Resource Packs: several at once.
  const k0 = (await callRpc(P.token, 'inventory', {})).kingdom;
  const food = await callRpc(P.token, 'item_use', { requestId: rid(), itemId: 'item_food_pack_1k', quantity: 2 });
  assert.equal(food.used.quantity, 2);
  assert.ok(food.kingdom.resources.food >= k0.resources.food + 2000);
  assert.equal(count(food.inventory, 'item_food_pack_1k'), 0);
  pass('[11]', `2 Food Packs used: ${food.used.effect}`);

  // --- Invalid uses leave stock intact.
  const before = (await callRpc(P.token, 'inventory', {})).inventory;
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'item_food_pack_1k' }, /You have 0 Food Pack/);
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'item_timber_pack_1k', quantity: 3 }, /You have 2 Timber Pack, not 3/);
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'item_timber_pack_1k', quantity: 0 }, /between 1 and/);
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'item_peace_shield_4h', quantity: 2 }, /one at a time/);
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'item_anti_scout_8h', quantity: 2 }, /one at a time/);
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'item_speedup_15m' }, /Nothing is training, healing, building or researching/);
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'item_march_recall', marchId: 'nope' }, /no marches out/);
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'item_gold_mountain' }, /Unknown item/);
  const after = (await callRpc(P.token, 'inventory', {})).inventory;
  assert.deepEqual(after.items.map((i) => [i.id, i.count]), before.items.map((i) => [i.id, i.count]), 'stock unchanged by failed uses');
  pass('[11]', '8 invalid uses rejected with a reason; stock unchanged');

  // --- Simultaneous retries of one use consume once; two different uses of the last item: one wins.
  const timberBefore = (await callRpc(P.token, 'inventory', {})).kingdom.resources.timber;
  const same = rid();
  const tries = await Promise.all([1, 2, 3].map(() => withRetry(() => callRpc(P.token, 'item_use', { requestId: same, itemId: 'item_timber_pack_1k' }))));
  assert.equal(tries.filter((t) => t.replayed).length, 2, 'two of three answers are replays');
  const inv1 = await callRpc(P.token, 'inventory', {});
  assert.equal(count(inv1.inventory, 'item_timber_pack_1k'), 1, 'one pack used, not three');
  assert.ok(inv1.kingdom.resources.timber < timberBefore + 2000, 'timber added once');
  const race = await Promise.all([1, 2].map(() => withRetry(() => callRpc(P.token, 'item_use', { requestId: rid(), itemId: 'item_timber_pack_1k' })).catch((e) => ({ error: String(e) }))));
  assert.equal(race.filter((r) => !r.error).length, 1, 'only one of two different uses gets the last pack');
  assert.match(race.find((r) => r.error).error, /You have 0 Timber Pack/);
  assert.equal(count((await callRpc(P.token, 'inventory', {})).inventory, 'item_timber_pack_1k'), 0);
  pass('[11]', 'same use sent 3x at once consumes 1; two uses racing for the last pack: one wins, one is refused');

  // --- Peace Shields: up, then refused while more than 1 hour is left.
  const sh = await callRpc(P.token, 'item_use', { requestId: rid(), itemId: 'item_peace_shield_4h' });
  assert.ok(sh.inventory.effects.shieldUntil >= sh.inventory.now + 4 * 3600 - 2);
  await callRpc(P.token, 'dev_grant', { items: { item_peace_shield_8h: 1 } });
  const inv2 = (await callRpc(P.token, 'inventory', {})).inventory;
  assert.equal(item(inv2, 'item_peace_shield_8h').usable, false);
  assert.match(item(inv2, 'item_peace_shield_8h').reason, /already up/);
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'item_peace_shield_8h' }, /already up/);
  assert.equal(count((await callRpc(P.token, 'inventory', {})).inventory, 'item_peace_shield_8h'), 1);
  pass('[11]', `Peace Shield active (${sh.used.effect}); a second shield is refused and kept`);

  // --- March Recall: a gathering march comes home instantly; its tile frees up.
  const tile = (await callRpc(P.token, 'map_search', { kind: 'food', minLevel: 1 })).results[0];
  const march = (await callRpc(P.token, 'march_dispatch', { requestId: rid(), tileId: tile.id, troops: { infantry: 5, ranged: 5, cavalry: 5 } })).march;
  const inv3 = (await callRpc(P.token, 'inventory', {})).inventory;
  assert.equal(item(inv3, 'item_march_recall').usable, true);
  assert.equal(inv3.marches[0].id, march.id);
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'item_march_recall', marchId: 'not-a-march' }, /Choose one of your marches/);
  const rec = await callRpc(P.token, 'item_use', { requestId: rid(), itemId: 'item_march_recall', marchId: march.id });
  assert.match(rec.used.effect, /is home/);
  assert.equal(rec.kingdom.marches.length, 0, 'march settled at once');
  assert.equal(rec.kingdom.troops.infantry + rec.kingdom.troops.ranged + rec.kingdom.troops.cavalry, 30, 'troops home');
  assert.equal(count(rec.inventory, 'item_march_recall'), 0);
  const freed = (await callRpc(P.token, 'map_view', { x: tile.x, y: tile.y, radius: 5 })).tiles.find((t) => t.id === tile.id);
  assert.ok(!freed.occupiedBy || !freed.occupiedBy.userId, 'tile is free again');
  pass('[11]', 'March Recall brought the march home instantly and freed the tile');

  // --- Speedups: shorten Hospital healing after a hunt.
  const boar = (await callRpc(P.token, 'map_search', { kind: 'monster', minLevel: 1, maxLevel: 1 })).results[0];
  const hunt = (await callRpc(P.token, 'march_dispatch', { requestId: rid(), tileId: boar.id, troops: ALL })).march;
  await callRpc(P.token, 'dev_advance_marches', { seconds: hunt.returnAt - hunt.departAt + 1 });
  const heal = await callRpc(P.token, 'hospital_heal', { requestId: rid() });
  const inv4 = (await callRpc(P.token, 'inventory', {})).inventory;
  assert.equal(item(inv4, 'item_speedup_15m').usable, true);
  assert.equal(inv4.effects.speedupTarget, 'Hospital healing');
  assert.equal(item(inv4, 'forge_token').usable, false, 'materials are not used from the Bag');
  await expectRpcError(P.token, 'item_use', { requestId: rid(), itemId: 'forge_token' }, /spent in the Forge/);
  const sp = await callRpc(P.token, 'item_use', { requestId: rid(), itemId: 'item_speedup_15m' });
  assert.match(sp.used.effect, /Hospital healing sped up/);
  const kt = sp.kingdom.troops;
  assert.equal(kt.infantry + kt.ranged + kt.cavalry, 30, `healing (${heal.healing.finishAt - heal.healing.startAt}s) finished by the speedup`);
  assert.equal(count(sp.inventory, 'item_speedup_15m'), 1);
  pass('[11]', 'Speedup finished Hospital healing; Forge materials refuse Bag use');

  // --- A replay after the fact returns the original answer and uses nothing.
  const rq = rid();
  await callRpc(P.token, 'dev_grant', { items: { item_stone_pack_500: 1 } });
  const first = await callRpc(P.token, 'item_use', { requestId: rq, itemId: 'item_stone_pack_500' });
  const again = await callRpc(P.token, 'item_use', { requestId: rq, itemId: 'item_stone_pack_500' });
  assert.ok(again.replayed);
  assert.deepEqual(again.used, first.used);
  assertPlusIncome(again.kingdom.resources.stone, first.kingdom.resources.stone, 0, 2, 'the replay adds no pack');
  pass('[11]', 'replaying a finished use returns the same answer and consumes nothing');

  console.log(`=== ALL PACKAGE 11 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
