// Public v1.0 suite — package 26 (Economy and shop).
// Gem ledger reconciliation, cosmetic purchases with Gems, store purchase validation (signed test
// receipts on the local server), receipt reuse, restore, refund with a Gem debt, cosmetic equip,
// and fair-play gating of paid progression.
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [26] ${msg}`);
const shop = async (who) => (await callRpc(who.token, 'shop_view', {})).shop;
const gems = async (who) => (await callRpc(who.token, 'shop_view', {})).shop.gems;
const ledger = async (who) => (await callRpc(who.token, 'economy_view', {})).economy;
const receipt = async (who, productId, transactionId) => callRpc(who.token, 'dev_test_receipt', { productId, transactionId });
const buyStore = async (who, offerId, r) => callRpc(who.token, 'shop_purchase', { offerId, store: r.store, receipt: r.receipt });

async function assertReconciled(who, label) {
  const l = await ledger(who);
  assert.equal(l.gems.drift, 0, `${label}: Gem balance = start + every logged change (${JSON.stringify(l.gems)})`);
  return l;
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 26 (Economy and shop) ===');
  const ids = await Promise.all([newPlayer('ea', 'indonesia'), newPlayer('eb', 'malaysia'), newPlayer('gm', 'indonesia')]);
  const [A, B, GM] = await Promise.all(ids.map(signIn));
  await callRpc(GM.token, 'dev_make_moderator', {});
  await callRpc(A.token, 'dev_grant', { gold: 2000 });
  const g = (await callRpc(A.token, 'guild_create', { name: `Market ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
  await callRpc(B.token, 'guild_join', { guildId: g.id });

  try {
    // --- Catalog: cosmetics and Gem packs are open; paid progression is closed pending review.
    const s0 = await shop(A);
    const cat = (c) => s0.offers.filter((o) => o.category === c);
    assert.ok(cat('cosmetic').length >= 5 && cat('cosmetic').every((o) => o.open));
    assert.ok(cat('gems').length >= 3 && cat('gems').every((o) => o.open && o.sku));
    for (const c of ['convenience', 'pass', 'vip', 'hero_pack']) assert.ok(cat(c).every((o) => !o.open && /review/.test(o.closedReason)), `${c} closed`);
    await expectRpcError(A.token, 'shop_buy', { offerId: 'speedup_15m_gems' }, /closed until the economy review/);
    await expectRpcError(A.token, 'shop_purchase', { offerId: 'battle_pass_s1', store: 'test', receipt: 'x' }, /closed until the economy review/);
    pass(`catalog: ${cat('cosmetic').length} cosmetics and ${cat('gems').length} Gem packs open; convenience, pass, VIP and hero packs closed pending review`);

    // --- Gem purchases: price checked, owned once, equipped only when owned.
    await expectRpcError(A.token, 'shop_buy', { offerId: 'skin_castle_jade_palace' }, /You need 800 Gems/);
    await callRpc(A.token, 'dev_grant', { gems: 1000 });
    const g0 = await gems(A);
    const bid = rid();
    const [p1, p2] = await Promise.all([callRpc(A.token, 'shop_buy', { requestId: bid, offerId: 'skin_castle_jade_palace' }), callRpc(A.token, 'shop_buy', { requestId: bid, offerId: 'skin_castle_jade_palace' })]).catch(async () => {
      // the two may race on the kingdom version; the retry with the same requestId replays
      return [await callRpc(A.token, 'shop_buy', { requestId: bid, offerId: 'skin_castle_jade_palace' }), { replayed: true }];
    });
    assert.ok(p1 && p2);
    assert.equal(await gems(A), g0 - 800, 'charged once');
    await expectRpcError(A.token, 'shop_buy', { requestId: rid(), offerId: 'skin_castle_jade_palace' }, /already own/);
    await expectRpcError(A.token, 'cosmetic_equip', { slot: 'castle', id: 'skin_castle_iron_keep' }, /do not own/);
    await expectRpcError(A.token, 'cosmetic_equip', { slot: 'trail', id: 'skin_castle_jade_palace' }, /does not fit/);
    const eq = await callRpc(A.token, 'cosmetic_equip', { slot: 'castle', id: 'skin_castle_jade_palace' });
    assert.equal(eq.equipped.castle, 'skin_castle_jade_palace');
    assert.equal(eq.kingdom.equippedCosmetics.castle, 'skin_castle_jade_palace');
    await assertReconciled(A, 'after a Gem purchase');
    pass('Jade Palace bought once for 800 Gems (a retried request charged once), equipped; unowned and wrong-slot equips refused; ledger reconciles');

    // --- Store purchases: validated receipts grant once; reuse, forgery and wrong products refused.
    const tx = `tx_${Date.now()}`;
    const r500 = await receipt(A, 'cod.gems.500', tx);
    const before = await gems(A);
    const results = await Promise.allSettled([buyStore(A, 'gems_500', r500), buyStore(A, 'gems_500', r500)]);
    assert.ok(results.some((r) => r.status === 'fulfilled'));
    const again = await buyStore(A, 'gems_500', r500);
    assert.equal(again.already, true, 'the same receipt again is recognised, not paid');
    assert.equal(await gems(A), before + 500, 'one receipt paid 500 Gems exactly once, even sent twice at once');
    await expectRpcError(B.token, 'shop_purchase', { offerId: 'gems_500', store: r500.store, receipt: r500.receipt }, /belongs to another account/);
    const forged = JSON.parse(r500.receipt);
    forged.transactionId = `${tx}_forged`;
    await expectRpcError(A.token, 'shop_purchase', { offerId: 'gems_500', store: 'test', receipt: JSON.stringify(forged) }, /signature is not valid/);
    const r80 = await receipt(A, 'cod.gems.80', `${tx}_80`);
    await expectRpcError(A.token, 'shop_purchase', { offerId: 'gems_500', store: r80.store, receipt: r80.receipt }, /another product/);
    await expectRpcError(A.token, 'shop_purchase', { offerId: 'gems_500', store: 'google', receipt: '{}' }, /could not be validated/);
    pass('a validated receipt paid once (two at once, then a third); another account, a forged signature, a wrong product and an unconfigured Google receipt were refused');

    // --- A purchase sends the Guild a gift.
    const gp = (await callRpc(B.token, 'guild_progress', {})).progress;
    assert.ok(gp.gifts.some((x) => x.source === 'purchase'));
    pass('the purchase sent every Guild member a Guild Gift');

    // --- A cosmetic bought in the store, restored after it is lost.
    const rTrail = await receipt(A, 'cod.trail.golden', `${tx}_trail`);
    await buyStore(A, 'trail_golden_sparks', rTrail);
    await callRpc(A.token, 'cosmetic_equip', { slot: 'trail', id: 'trail_golden_sparks' });
    await callRpc(A.token, 'dev_test_receipt', { dropCosmetic: 'trail_golden_sparks' });
    assert.ok(!(await shop(A)).cosmetics.find((c) => c.id === 'trail_golden_sparks').owned);
    const rest = await callRpc(A.token, 'shop_restore', {});
    assert.deepEqual(rest.restored, ['trail_golden_sparks']);
    assert.ok(rest.purchases.length >= 2);
    assert.deepEqual((await callRpc(A.token, 'shop_restore', {})).restored, [], 'restoring twice gives nothing more');
    pass('restore: the lost Golden Sparks trail came back once; Gem packs (consumable) are never restored');

    // --- Refunds: Gems taken back, with a debt if already spent; cosmetics removed and unequipped.
    await expectRpcError(A.token, 'gm_refund', { purchaseId: `test:${tx}`, reason: 'player request' }, /Only GMs/);
    await callRpc(A.token, 'shop_buy', { requestId: rid(), offerId: 'skin_castle_iron_keep' }); // spends 800 of the bought Gems
    const left = await gems(A);
    assert.ok(left < 500, `fewer Gems left (${left}) than the pack gave`);
    await expectRpcError(GM.token, 'gm_refund', { purchaseId: `test:${tx}`, reason: 'no' }, /Write the reason/);
    const ref = await callRpc(GM.token, 'gm_refund', { purchaseId: `test:${tx}`, reason: 'Store refund notice #1' });
    assert.equal(ref.purchase.status, 'refunded');
    assert.equal(ref.purchase.revoked.gems, left);
    assert.equal(ref.purchase.revoked.debt, 500 - left);
    assert.equal((await callRpc(GM.token, 'gm_refund', { purchaseId: `test:${tx}`, reason: 'Store refund notice #1' })).already, true, 'a refund is applied once');
    assert.equal(await gems(A), 0);
    const s1 = await shop(A);
    assert.equal(s1.gemDebt, 500 - left);
    await expectRpcError(A.token, 'shop_buy', { offerId: 'trail_cherry_petals' }, /owing/);
    await callRpc(A.token, 'dev_grant', { gems: 1000 });
    // dev_grant does not repay; the next store Gems do.
    const r80b = await receipt(A, 'cod.gems.80', `${tx}_80b`);
    await buyStore(A, 'gems_80', r80b);
    const s2 = await shop(A);
    assert.equal(s2.gemDebt, Math.max(0, 500 - left - 1080));
    await callRpc(GM.token, 'gm_refund', { purchaseId: `test:${tx}_trail`, reason: 'Store refund notice #2' });
    const s3 = await shop(A);
    assert.equal(s3.cosmetics.find((c) => c.id === 'trail_golden_sparks').owned, false);
    assert.equal(s3.equipped.trail, undefined, 'a refunded cosmetic is unequipped');
    assert.deepEqual((await callRpc(A.token, 'shop_restore', {})).restored, [], 'a refunded cosmetic is not restored');
    const mail = (await callRpc(A.token, 'mail_list', {})).mail.filter((m) => m.title === 'Purchase refunded');
    assert.equal(mail.length, 2);
    pass(`refunds: Gems taken back (${left}) with a ${500 - left}-Gem debt that blocked Gem spending until repaid; the trail was removed, unequipped and not restorable; one mail per refund`);

    // --- Ledger: every Gem change since the first logged one is accounted for.
    const l = await assertReconciled(A, 'after purchases, refunds and debt repayment');
    const src = Object.fromEntries(l.gems.sources.map((x) => [x.source, x.amount]));
    const sink = Object.fromEntries(l.gems.sinks.map((x) => [x.source, x.amount]));
    assert.equal(src['purchase:gems_500'], 500);
    assert.equal(sink['shop:skin_castle_jade_palace'], -800);
    assert.ok(sink['refund:gems_500'] < 0);
    pass(`ledger reconciles: start ${l.gems.start} + logged ${l.gems.logged} = balance ${l.gems.balance}; sources ${Object.keys(src).join(', ')}; sinks ${Object.keys(sink).join(', ')}`);

    // --- Fair play: categories that break a rule cannot be approved; approved convenience has limits.
    const fp = (await callRpc(A.token, 'fair_play_report', {})).fairPlay;
    const heroRule = fp.checks.find((c) => c.id === 'heroes_earnable');
    assert.equal(heroRule.pass, false);
    assert.deepEqual(heroRule.offenders, ['hero_pack_gajah_mada'], 'Gajah Mada is premium-only, so his pack fails the rule');
    assert.ok(fp.checks.filter((c) => c.id !== 'heroes_earnable').every((c) => c.pass));
    await expectRpcError(GM.token, 'gm_economy_review', { category: 'hero_pack', approve: true, reason: 'balance review done' }, /Cannot approve hero_pack/);
    await expectRpcError(A.token, 'gm_economy_review', { category: 'convenience', approve: true, reason: 'balance review done' }, /Only GMs/);
    await callRpc(GM.token, 'gm_economy_review', { category: 'convenience', approve: true, reason: 'Balance review 1 approved speedups' });
    await callRpc(B.token, 'dev_grant', { gems: 1000 });
    for (let i = 0; i < 10; i++) await callRpc(B.token, 'shop_buy', { requestId: rid(), offerId: 'speedup_15m_gems' });
    await expectRpcError(B.token, 'shop_buy', { requestId: rid(), offerId: 'speedup_15m_gems' }, /10 of these a day/);
    assert.equal((await callRpc(B.token, 'inventory', {})).kingdom.inventory.item_speedup_15m >= 10, true);
    await assertReconciled(B, 'after convenience purchases');
    const audit = (await callRpc(GM.token, 'gm_audit', { kind: 'gm' })).audit;
    assert.ok(audit.some((a) => a.action === 'economy_approve' && a.details.category === 'convenience'));
    assert.ok(audit.some((a) => a.action === 'refund'));
    const fraud = (await callRpc(GM.token, 'gm_audit', { kind: 'fraud' })).audit;
    assert.ok(fraud.some((a) => a.action === 'receipt_reuse' && a.actorId === B.userId));
    pass('fair play: the hero pack (premium-only hero) cannot be approved; convenience approved by a GM opens with a 10-a-day limit; approvals, refunds and the reused receipt are in the audit log');
  } finally {
    await callRpc(GM.token, 'gm_economy_review', { category: 'convenience', approve: false, reason: 'Closing again after the test' });
  }
  console.log(`=== package 26 passed in ${((Date.now() - started) / 1000).toFixed(1)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL]', e);
  process.exit(1);
});
