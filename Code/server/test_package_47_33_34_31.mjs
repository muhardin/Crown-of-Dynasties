// Public v1.0 suite — packages 47 (Guild Credits and Guild Shop), 33 (Hero Banner), 34 (offer ladder)
// and 31 (share cards and referrals).
// Requires the local Nakama from docker-compose.yml (COD_DEV_TOOLS=true for dev_* RPCs).
// It opens the banner, starter and monthly categories for its run and closes them again at the end.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (pkg, msg) => console.log(`[PASS] [${pkg}] ${msg}`);
const kingdom = async (who) => (await callRpc(who.token, 'get_kingdom', {})).kingdom;
const inv = async (who, id) => ((await kingdom(who)).inventory || {})[id] || 0;
const review = (GM, category, approve) => callRpc(GM.token, 'gm_economy_review', { category, approve, reason: 'package 47/33/34/31 suite' });
const buyInStore = async (who, offerId, sku) => {
  const r = await callRpc(who.token, 'dev_test_receipt', { productId: sku });
  return { res: await callRpc(who.token, 'shop_purchase', { offerId, store: r.store, receipt: r.receipt }), tx: JSON.parse(r.receipt).transactionId };
};

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — packages 47, 33, 34 and 31 ===');
  const ids = await Promise.all([newPlayer('gsa', 'indonesia'), newPlayer('gsb', 'malaysia'), newPlayer('gsc', 'indonesia'), newPlayer('gsg', 'malaysia')]);
  const [A, B, C, GM] = await Promise.all(ids.map(signIn));
  await callRpc(GM.token, 'dev_make_moderator', {});
  try {
    // ============================================================ 47 Guild Credits and Guild Shop
    const tag = randTag();
    const g = (await callRpc(A.token, 'guild_create', { name: `Credit ${Date.now().toString(36)}`, tag, joinPolicy: 'open' })).created;
    await callRpc(B.token, 'guild_join', { guildId: g.id });
    await expectRpcError(C.token, 'guild_shop_view', {}, /Guild/);
    let shop = (await callRpc(A.token, 'guild_shop_view', {})).guildShop;
    assert.equal(shop.balance, 0);
    assert.equal(shop.dailyCap, 200);

    // Donation: credits once per request, even when the request is retried.
    await callRpc(A.token, 'dev_grant', { food: 400000, timber: 50000, gold: 50000 });
    const dreq = rid();
    const d1 = await callRpc(A.token, 'guild_donate', { requestId: dreq, resource: 'gold', amount: 5000 });
    assert.equal(d1.credits, 5);
    await callRpc(A.token, 'guild_donate', { requestId: dreq, resource: 'gold', amount: 5000 });
    shop = (await callRpc(A.token, 'guild_shop_view', {})).guildShop;
    assert.equal(shop.balance, 5, 'a retried donation pays once');
    // Help: B helps A's training once.
    await callRpc(A.token, 'train_troops', { troopType: 'infantry', amount: 300 });
    await callRpc(A.token, 'guild_help_request', { target: 'training' });
    await retrying(B.token, 'guild_help_all', {});
    await retrying(B.token, 'guild_help_all', {});
    let bShop = (await callRpc(B.token, 'guild_shop_view', {})).guildShop;
    assert.equal(bShop.balance, 5, 'one Help, counted once');
    assert.equal(bShop.history[0].kind, 'help');
    // The daily cap: big donations stop paying at 200 a day.
    for (let i = 0; i < 25; i++) await callRpc(A.token, 'guild_donate', { requestId: rid(), resource: 'food', amount: 10000 });
    shop = (await callRpc(A.token, 'guild_shop_view', {})).guildShop;
    assert.equal(shop.today, 200);
    assert.ok(shop.cappedToday > 0, 'credits past the cap are counted as capped');
    pass(47, `credits: donation ${d1.credits} (once on retry), Help 5 (once), capped at ${shop.today} a day (${shop.cappedToday} over the cap not paid)`);

    // Redeem: idempotent by requestId, weekly limits, history.
    const breq = rid();
    const speed0 = await inv(A, 'item_speedup_15m');
    const r1 = await callRpc(A.token, 'guild_shop_buy', { requestId: breq, itemId: 'gs_speedup' });
    const r1b = await callRpc(A.token, 'guild_shop_buy', { requestId: breq, itemId: 'gs_speedup' });
    assert.equal(r1b.replayed, true);
    assert.equal(r1b.guildShop.balance, r1.guildShop.balance, 'a retried redemption is charged once');
    assert.equal(await inv(A, 'item_speedup_15m'), speed0 + 1);
    await callRpc(A.token, 'guild_shop_buy', { requestId: rid(), itemId: 'gs_shield' });
    await expectRpcError(A.token, 'guild_shop_buy', { requestId: rid(), itemId: 'gs_shield' }, /1 of these a week/);
    await expectRpcError(A.token, 'guild_shop_buy', { requestId: rid(), itemId: 'gs_shard_featured' }, /Opens with the Hero Banner/);
    await expectRpcError(B.token, 'guild_shop_buy', { requestId: rid(), itemId: 'gs_shield' }, /costs 120 Guild Credits; you have 5/);
    shop = (await callRpc(A.token, 'guild_shop_view', {})).guildShop;
    assert.equal(shop.balance, 200 - 20 - 120);
    assert.equal(shop.history.filter((h) => h.kind === 'buy').length, 2);
    pass(47, `shop: redemption charged once on retry; weekly limit; balance ${shop.balance}; history ${shop.history.length} entries; the featured shard waits for the banner`);

    // ============================================================ 33 Hero Banner
    let banner = (await callRpc(A.token, 'banner_view', {})).banner;
    assert.equal(banner.open, false);
    await expectRpcError(A.token, 'banner_draw', { requestId: rid(), count: 1, pay: 'scroll' }, /closed until the economy review/);
    await expectRpcError(A.token, 'hero_recruit', { heroId: banner.featured }, /not on sale/);
    await review(GM, 'banner', true);
    banner = (await callRpc(A.token, 'banner_view', {})).banner;
    assert.equal(banner.open, true);
    assert.equal(banner.odds.reduce((s, o) => s + o.percent, 0), 100, 'published odds add up to 100%');
    assert.equal(banner.pityCap, 80);
    await callRpc(A.token, 'dev_banner', { reset: true, scrolls: 12 });
    // A ten-draw with scrolls; the pity counter advances and persists.
    const t1 = await callRpc(A.token, 'banner_draw', { requestId: rid(), count: 10, pay: 'scroll' });
    assert.equal(t1.draws.length, 10);
    const legs = t1.draws.filter((d) => d.tier === 'legendary').length;
    banner = (await callRpc(A.token, 'banner_view', {})).banner;
    assert.equal(banner.total, 10);
    if (legs === 0) assert.equal(banner.pity, 10);
    assert.equal(banner.history.length, 10, 'draws are saved on the account');
    // Pity: set to 79, the next draw is a Legendary of the featured hero.
    await callRpc(A.token, 'dev_banner', { pity: 79 });
    const dreq2 = rid();
    const p = await callRpc(A.token, 'banner_draw', { requestId: dreq2, count: 1, pay: 'scroll' });
    assert.equal(p.draws[0].tier, 'legendary');
    assert.equal(p.draws[0].pity, true);
    assert.equal(p.draws[0].heroId, banner.featured);
    const p2 = await callRpc(A.token, 'banner_draw', { requestId: dreq2, count: 1, pay: 'scroll' });
    assert.equal(p2.replayed, true);
    assert.equal(p2.banner.total, 11, 'a retried draw is not drawn again');
    assert.equal(p2.banner.pity, 0, 'pity restarts after a Legendary');
    await callRpc(A.token, 'hero_recruit', { heroId: banner.featured });
    // Gem draws and the earnable counter in the Guild Shop.
    await expectRpcError(A.token, 'banner_draw', { requestId: rid(), count: 10, pay: 'gems' }, /1350 Gems/);
    shop = (await callRpc(A.token, 'guild_shop_view', {})).guildShop;
    const feat = shop.items.find((i) => i.id === 'gs_shard_featured');
    assert.equal(feat.available, true);
    assert.equal(feat.heroId, banner.featured);
    const fp = (await callRpc(A.token, 'fair_play_report', {})).fairPlay;
    assert.ok(fp.checks.find((c) => c.id === 'banner_heroes_earnable').pass);
    pass(33, `banner of ${banner.featuredName}: odds published (${banner.odds.map((o) => `${o.tier} ${o.percent}%`).join(', ')}); 10 draws saved; draw 80 guaranteed a Legendary and reset pity; retry not redrawn; recruited from shards; Guild Shop sells the featured shard`);

    // ============================================================ 34 Offer ladder
    let s = (await callRpc(C.token, 'shop_view', {})).shop;
    assert.equal(s.ladder[0].id, 'starter_pack');
    assert.equal(s.ladder[0].open, false);
    await review(GM, 'starter', true);
    await review(GM, 'monthly', true);
    s = (await callRpc(C.token, 'shop_view', {})).shop;
    assert.ok(s.ladder[0].eligible && s.ladder[1].eligible);
    assert.match(s.ladder[0].priceText, /US\$0\.99/);
    const st = await buyInStore(C, 'starter_pack', 'cod.starter');
    assert.equal(st.res.granted.gems, 300);
    s = (await callRpc(C.token, 'shop_view', {})).shop;
    assert.equal(s.ladder[0].eligible, false);
    assert.match(s.ladder[0].reason, /Already bought/);
    // B bought nothing before, then something: the starter pack is gone for B.
    await buyInStore(B, 'gems_80', 'cod.gems.80');
    const sb = (await callRpc(B.token, 'shop_view', {})).shop;
    assert.match(sb.ladder[0].reason, /before your first purchase/);
    // Monthly card: 300 now, 60 a day, renew only near the end; refund ends it; restore brings it back.
    const mc = await buyInStore(C, 'monthly_card', 'cod.monthly');
    assert.ok(mc.res.granted.monthlyUntil > 0);
    s = (await callRpc(C.token, 'shop_view', {})).shop;
    assert.equal(s.monthly.active, true);
    assert.equal(s.monthly.daysLeft, 30);
    assert.match(s.ladder[1].reason, /Renew in its last 3 days/);
    const gems0 = (await kingdom(C)).resources.gems;
    const creq = rid();
    await callRpc(C.token, 'monthly_card_claim', { requestId: creq });
    await callRpc(C.token, 'monthly_card_claim', { requestId: creq });
    await expectRpcError(C.token, 'monthly_card_claim', { requestId: rid() }, /Already claimed today/);
    assert.equal((await kingdom(C)).resources.gems, gems0 + 60);
    const econ = (await callRpc(C.token, 'economy_view', {})).economy;
    assert.equal(econ.gems.drift, 0, 'the ladder Gems are in the ledger');
    await callRpc(GM.token, 'gm_refund', { purchaseId: `test:${mc.tx}`, reason: 'Store refund notice (suite)' });
    s = (await callRpc(C.token, 'shop_view', {})).shop;
    assert.equal(s.monthly.active, false, 'a refund ends the card');
    const rs = await callRpc(C.token, 'shop_restore', {});
    assert.ok(!rs.restored.includes('monthly_card'), 'a refunded card is not restored');
    assert.equal((await callRpc(C.token, 'fair_play_report', {})).fairPlay.checks.filter((c) => c.id !== 'heroes_earnable').every((c) => c.pass), true);
    pass(34, 'ladder: first-purchase pack once and only before any purchase; monthly card 300 + 60 a day (claimed once), renew window, refund ends it and restore does not bring it back; ledger reconciles; fair play holds');

    // ============================================================ 31 Share and referral
    await expectRpcError(A.token, 'share_card', { kind: 'banner' }, /Agree to sharing first/);
    await callRpc(A.token, 'share_consent', { agree: true });
    const card = (await callRpc(A.token, 'share_card', { kind: 'banner' })).card;
    assert.match(card.title, /joins/);
    assert.ok(card.platforms.find((x) => x.id === 'whatsapp').url.startsWith('https://wa.me/?text='));
    assert.equal(card.platforms.find((x) => x.id === 'tiktok').androidPackage, 'com.zhiliaoapp.musically');
    assert.equal(card.platforms.find((x) => x.id === 'discord').mode, 'copy');
    assert.ok(card.text.includes(card.code));
    await expectRpcError(A.token, 'share_card', { kind: 'arena' }, /Arena match first/);
    pass(31, `share card "${card.title}" with WhatsApp link, TikTok share sheet and Discord copy; consent needed first`);

    // New accounts first (each plays its opening), then fresh sessions: the run outlives a token.
    const [nId, oldId, ...farm] = await Promise.all([newPlayer('gsn', 'indonesia'), newPlayer('gso', 'indonesia')].concat(Array.from({ length: 6 }, (_, i) => newPlayer(`gsf${i}`, 'malaysia'))));
    for (const [who, i] of [[A, 0], [B, 1], [GM, 3]]) Object.assign(who, await signIn(ids[i]));
    // Referrals: a new account enters A's code once; rewards wait for Castle 5, then pay both once.
    const refA = (await callRpc(A.token, 'referral_view', {})).referral;
    assert.equal(refA.code.length, 7);
    const N = await signIn(nId);
    await expectRpcError(N.token, 'referral_redeem', { code: 'ZZZZZZZ' }, /No player has that code/);
    const old = await signIn(oldId);
    await callRpc(old.token, 'dev_referral', { ageDays: 10 });
    await expectRpcError(old.token, 'referral_redeem', { code: refA.code }, /first 7 days/);
    await expectRpcError(A.token, 'referral_redeem', { code: refA.code }, /your own code/);
    const j = await callRpc(N.token, 'referral_redeem', { code: refA.code });
    assert.equal(j.joined, refA.code);
    await expectRpcError(N.token, 'referral_redeem', { code: refA.code }, /already joined/);
    assert.ok((await callRpc(N.token, 'mail_list', {})).mail.some((m) => m.title === 'Welcome, friend'));
    let ra = (await callRpc(A.token, 'referral_view', {})).referral;
    assert.equal(ra.invitees.length, 1);
    assert.equal(ra.invitees[0].rewarded, false, 'nothing paid before Castle 5');
    await callRpc(N.token, 'dev_set_building', { building: 'castle', level: 5 });
    await Promise.all([callRpc(A.token, 'referral_view', {}), callRpc(N.token, 'referral_view', {}), callRpc(A.token, 'referral_view', {})]);
    ra = (await callRpc(A.token, 'referral_view', {})).referral;
    assert.equal(ra.paid, 1);
    assert.equal(ra.invitees[0].rewarded, true);
    const aMail = (await callRpc(A.token, 'mail_list', {})).mail.filter((m) => m.title === 'Referral reward');
    const nMail = (await callRpc(N.token, 'mail_list', {})).mail.filter((m) => m.title === 'Referral reward');
    assert.equal(aMail.length, 1, 'the referrer is paid once, even with views racing');
    assert.equal(nMail.length, 1, 'the invitee is paid once');
    pass(31, `referral ${refA.code}: unknown, own and too-old codes refused; one code per account; rewards only after Castle 5, paid once to each side`);

    // Farming: six redemptions in a day raise an anti-cheat alert for the referrer.
    const refB = (await callRpc(B.token, 'referral_view', {})).referral;
    for (const id of farm) { const f = await signIn(id); await callRpc(f.token, 'referral_redeem', { code: refB.code }); }
    const alerts = (await callRpc(GM.token, 'gm_ac_alerts', { kind: 'referral_farm' })).alerts;
    assert.ok(alerts.some((a) => a.userId === B.userId && a.linked.length >= 5));
    pass(31, 'six accounts on one code in a day raised a referral-farm alert for GM review');
  } finally {
    Object.assign(GM, await signIn(ids[3]));
    for (const c of ['banner', 'starter', 'monthly']) await review(GM, c, false).catch(() => {});
  }
  console.log(`=== ALL PACKAGE 47/33/34/31 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
