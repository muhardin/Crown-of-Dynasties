// Public v1.0 package 26: Economy and shop.
//
// - A Gem ledger on every kingdom: each Gem source and sink is recorded in the same write as the
//   change, so `economy_view` can reconcile the balance (start + every logged change = balance).
// - A shop of cosmetics (castle skins, a hero skin, march trails) bought with Gems or directly
//   with a store purchase, plus Gem packs.
// - Store purchases are validated on the server (Google Play or App Store through Nakama, or a
//   signed test receipt on local development servers). Each transaction is recorded once under
//   its store id in the same write as the grant: a receipt can never pay twice or for two accounts.
// - Restore gives back owned cosmetics; a refund revokes the purchase (Gems are taken back, with
//   any shortfall kept as a debt that blocks Gem spending until repaid).
// - Paid progression (passes, VIP, hero packs, Gem convenience items) stays closed until the
//   economy review in remote config approves each category, and `fair_play_report` checks the
//   catalog against the fair-play rules before that review.

const PURCHASE_COLLECTION = 'purchases'; // system-owned, key `${store}:${transactionId}`
const PURCHASE_INDEX = 'purchase_index'; // user-owned, key = the same id (for restore)
const ECON_REVIEW_KEY = 'economy_review';
const ECON_LEDGER_KEEP = 100;
const TEST_STORE_KEY = 'cod-local-test-store';

type OfferCategory = 'cosmetic' | 'gems' | 'convenience' | 'pass' | 'vip' | 'hero_pack' | 'starter' | 'monthly' | 'banner';

interface ShopOffer {
  id: string;
  category: OfferCategory;
  name: string;
  description: string;
  gemPrice: number; // 0 = not sold for Gems
  sku: string; // '' = not sold in the store
  usd: number; // store list price, for display only (the store shows the local price)
  grants: { gems?: number; cosmetic?: string; items?: { [id: string]: number }; heroes?: string[]; combatStats?: boolean; exclusive?: boolean; monthlyDays?: number; dailyGems?: number };
  consumable: boolean;
  dailyLimit?: number;
}

interface CosmeticDef { id: string; slot: 'castle' | 'trail' | 'hero' | 'banner'; name: string; preview: string }

const COSMETICS: CosmeticDef[] = [
  { id: 'skin_castle_jade_palace', slot: 'castle', name: 'Jade Palace', preview: 'Green-tiled roofs and jade lanterns.' },
  { id: 'skin_castle_iron_keep', slot: 'castle', name: 'Iron Keep', preview: 'Black stone walls and iron gates.' },
  { id: 'skin_hero_admiral', slot: 'hero', name: 'Admiral of the Straits', preview: 'A naval coat for your lead hero.' },
  // Opened with a Dynasty Tailor Token (package 45).
  { id: 'skin_hero_batik_regalia', slot: 'hero', name: 'Batik Regalia', preview: 'A court coat in deep indigo batik.' },
  { id: 'skin_hero_moon_silk', slot: 'hero', name: 'Moon Silk', preview: 'Pale silk with silver thread.' },
  { id: 'skin_hero_amber_mail', slot: 'hero', name: 'Amber Mail', preview: 'Warm lacquered armor plates.' },
  { id: 'trail_golden_sparks', slot: 'trail', name: 'Golden Sparks', preview: 'Marches leave a line of gold sparks.' },
  { id: 'trail_cherry_petals', slot: 'trail', name: 'Cherry Petals', preview: 'Marches leave falling petals.' },
  // Earned in the Throne War (package 16); shown here so they can be equipped.
  { id: 'banner_throne_victor', slot: 'banner', name: 'Throne Victor Banner', preview: 'Earned by winning a Throne War.' },
  { id: 'banner_throne_contender', slot: 'banner', name: 'Throne Contender Banner', preview: 'Earned by fighting in a Throne War.' },
  // Package 34: comes with the first-purchase pack.
  { id: 'banner_founder', slot: 'banner', name: 'Founder Banner', preview: 'A gold-edged banner for early supporters.' }
];

const SHOP_OFFERS: ShopOffer[] = [
  { id: 'skin_castle_jade_palace', category: 'cosmetic', name: 'Jade Palace castle', description: 'Castle skin. No combat effect.', gemPrice: 800, sku: 'cod.skin.castle.jade', usd: 4.99, grants: { cosmetic: 'skin_castle_jade_palace' }, consumable: false },
  { id: 'skin_castle_iron_keep', category: 'cosmetic', name: 'Iron Keep castle', description: 'Castle skin. No combat effect.', gemPrice: 800, sku: '', usd: 0, grants: { cosmetic: 'skin_castle_iron_keep' }, consumable: false },
  { id: 'skin_hero_admiral', category: 'cosmetic', name: 'Admiral of the Straits', description: 'Hero skin. No combat effect.', gemPrice: 600, sku: '', usd: 0, grants: { cosmetic: 'skin_hero_admiral' }, consumable: false },
  { id: 'trail_golden_sparks', category: 'cosmetic', name: 'Golden Sparks trail', description: 'March trail. No combat effect.', gemPrice: 400, sku: 'cod.trail.golden', usd: 1.99, grants: { cosmetic: 'trail_golden_sparks' }, consumable: false },
  { id: 'trail_cherry_petals', category: 'cosmetic', name: 'Cherry Petals trail', description: 'March trail. No combat effect.', gemPrice: 400, sku: '', usd: 0, grants: { cosmetic: 'trail_cherry_petals' }, consumable: false },
  { id: 'gems_80', category: 'gems', name: '80 Gems', description: 'Gems for cosmetics.', gemPrice: 0, sku: 'cod.gems.80', usd: 0.99, grants: { gems: 80 }, consumable: true },
  { id: 'gems_500', category: 'gems', name: '500 Gems', description: 'Gems for cosmetics.', gemPrice: 0, sku: 'cod.gems.500', usd: 4.99, grants: { gems: 500 }, consumable: true },
  { id: 'gems_1200', category: 'gems', name: '1,200 Gems', description: 'Gems for cosmetics.', gemPrice: 0, sku: 'cod.gems.1200', usd: 9.99, grants: { gems: 1200 }, consumable: true },
  // Proposed; closed until the economy review approves the category.
  { id: 'speedup_15m_gems', category: 'convenience', name: 'Speedup (15m)', description: 'Convenience. Also earned from quests and chests.', gemPrice: 30, sku: '', usd: 0, grants: { items: { item_speedup_15m: 1 } }, consumable: true, dailyLimit: 10 },
  { id: 'shield_4h_gems', category: 'convenience', name: 'Peace Shield (4h)', description: 'Convenience. Also earned from events.', gemPrice: 150, sku: '', usd: 0, grants: { items: { item_peace_shield_4h: 1 } }, consumable: true, dailyLimit: 2 },
  { id: 'battle_pass_s1', category: 'pass', name: 'Battle Pass — Season 1', description: 'Proposed. Cosmetic track plus resources.', gemPrice: 0, sku: 'cod.pass.s1', usd: 9.99, grants: { cosmetic: 'trail_cherry_petals', items: { item_speedup_15m: 20 } }, consumable: false },
  { id: 'vip_month', category: 'vip', name: 'VIP month', description: 'Proposed. Extra queue and faster Help.', gemPrice: 0, sku: 'cod.vip.month', usd: 4.99, grants: { items: { item_speedup_15m: 10 } }, consumable: true },
  // Package 34: the offer ladder (first purchase, then the monthly card). Each opens after its review.
  { id: 'starter_pack', category: 'starter', name: 'First-purchase pack', description: 'Once per account, before any other purchase: 300 Gems, 10 Speedups and the Founder Banner.', gemPrice: 0, sku: 'cod.starter', usd: 0.99, grants: { gems: 300, items: { item_speedup_15m: 10 }, cosmetic: 'banner_founder' }, consumable: false },
  { id: 'monthly_card', category: 'monthly', name: 'Monthly card', description: '300 Gems now, then 60 Gems to claim each day for 30 days.', gemPrice: 0, sku: 'cod.monthly', usd: 4.99, grants: { gems: 300, monthlyDays: 30, dailyGems: 60 }, consumable: true },
  { id: 'hero_pack_gajah_mada', category: 'hero_pack', name: 'Gajah Mada pack', description: 'Proposed. Hero shards and a cosmetic.', gemPrice: 0, sku: 'cod.hero.gajahmada', usd: 9.99, grants: { heroes: ['id_gajah_mada'], cosmetic: 'skin_hero_admiral' }, consumable: false }
];

const ALWAYS_OPEN: OfferCategory[] = ['cosmetic', 'gems'];

function offerById(id: string): ShopOffer | null {
  return SHOP_OFFERS.filter((o) => o.id === id)[0] || null;
}

function cosmeticById(id: string): CosmeticDef | null {
  return COSMETICS.filter((c) => c.id === id)[0] || null;
}

// ---------------------------------------------------------------- ledger
interface EconEntry { at: number; res: string; delta: number; balance: number; source: string; ref?: string }
interface EconState { base: { [res: string]: number }; entries: EconEntry[]; totals: { [key: string]: number }; debt: number; daily: { day: number; bought: { [offerId: string]: number } } }

function econOf(state: KingdomState): EconState {
  const e = (state as any).econ as EconState | undefined;
  return e || { base: {}, entries: [], totals: {}, debt: 0, daily: { day: 0, bought: {} } };
}

// Records a change that was just applied to state.resources[res]. Call after the change.
function econLog(state: KingdomState, res: string, delta: number, source: string, now: number, ref?: string): void {
  if (!delta) return;
  const e = econOf(state);
  const balance = (state.resources as any)[res] || 0;
  if (e.base[res] === undefined) {
    const b: { [k: string]: number } = {};
    for (const k in e.base) b[k] = e.base[k];
    b[res] = balance - delta;
    e.base = b;
  }
  const entries = e.entries.slice();
  entries.unshift({ at: now, res: res, delta: delta, balance: balance, source: source, ref: ref });
  while (entries.length > ECON_LEDGER_KEEP) entries.pop();
  e.entries = entries;
  const t: { [k: string]: number } = {};
  for (const k in e.totals) t[k] = e.totals[k];
  t[`${res}:${source}`] = (t[`${res}:${source}`] || 0) + delta;
  e.totals = t;
  (state as any).econ = e;
}

function reconcile(state: KingdomState, res: string): { start: number; logged: number; balance: number; drift: number; sources: any[]; sinks: any[] } {
  const e = econOf(state);
  const balance = (state.resources as any)[res] || 0;
  const start = e.base[res] !== undefined ? e.base[res] : balance;
  let logged = 0;
  const sources: any[] = [];
  const sinks: any[] = [];
  for (const k in e.totals) {
    if (k.indexOf(res + ':') !== 0) continue;
    const v = e.totals[k];
    logged += v;
    (v >= 0 ? sources : sinks).push({ source: k.slice(res.length + 1), amount: v });
  }
  return { start: start, logged: logged, balance: balance, drift: balance - (start + logged), sources: sources, sinks: sinks };
}

// ---------------------------------------------------------------- review and fair play
function economyReview(nk: nkruntime.Nakama): { approved: string[]; note: string } {
  const objs = nk.storageRead([{ collection: 'remote_config', key: ECON_REVIEW_KEY, userId: SYSTEM_USER_ID }]);
  const v = objs.length ? (objs[0].value as any) : null;
  return { approved: v && v.approved ? v.approved : [], note: v && v.note ? v.note : '' };
}

function categoryOpen(nk: nkruntime.Nakama, cat: OfferCategory): boolean {
  return ALWAYS_OPEN.indexOf(cat) >= 0 || economyReview(nk).approved.indexOf(cat) >= 0;
}

// Checks every offer against the fair-play rules (§10 of the design): what money buys must not be
// exclusive combat power. Returns one row per check; `pass` false lists the offending offers.
function fairPlayChecks(): { id: string; rule: string; pass: boolean; offenders: string[] }[] {
  const freeItems: { [id: string]: boolean } = { item_speedup_15m: true, item_peace_shield_4h: true, item_anti_scout_8h: true, bronze_scrap: true };
  const out: { id: string; rule: string; pass: boolean; offenders: string[] }[] = [];
  const paid = SHOP_OFFERS.filter((o) => o.sku || o.gemPrice > 0);
  out.push({ id: 'cosmetics_no_stats', rule: 'Cosmetics give no combat stats.', pass: true, offenders: paid.filter((o) => o.category === 'cosmetic' && !!o.grants.combatStats).map((o) => o.id) });
  out.push({ id: 'items_earnable', rule: 'Every item sold can also be earned in play.', pass: true, offenders: paid.filter((o) => { for (const k in o.grants.items || {}) if (!freeItems[k]) return true; return false; }).map((o) => o.id) });
  out.push({ id: 'heroes_earnable', rule: 'Heroes in packs are not sold as the only way to get them (hero packs stay closed while any is premium-only).', pass: true,
    offenders: paid.filter((o) => (o.grants.heroes || []).some((h) => { const d = LAUNCH_HEROES.filter((x) => x.id === h)[0]; return !d || d.acquisition === 'premium_pack'; })).map((o) => o.id) });
  out.push({ id: 'no_exclusive_power', rule: 'No offer grants exclusive combat power.', pass: true, offenders: paid.filter((o) => !!o.grants.exclusive).map((o) => o.id) });
  // Package 33: every banner Legendary also has a path without draws (its Guild Shop shard).
  out.push({ id: 'banner_heroes_earnable', rule: 'Every banner Legendary can also be earned without draws (Guild Shop shard).', pass: true,
    offenders: GUILD_SHOP_ITEMS.some((it) => !!it.bannerHero) ? [] : ['banner'] });
  out.push({ id: 'convenience_capped', rule: 'Gem convenience items have a daily limit.', pass: true, offenders: paid.filter((o) => o.category === 'convenience' && !o.dailyLimit).map((o) => o.id) });
  out.push({ id: 'gem_sinks_cosmetic', rule: 'At launch Gems buy only cosmetics (convenience opens after review).', pass: true, offenders: paid.filter((o) => o.gemPrice > 0 && ALWAYS_OPEN.indexOf(o.category) >= 0 && o.category !== 'cosmetic').map((o) => o.id) });
  out.push({ id: 'vip_convenience_only', rule: 'VIP perks are convenience only (builders, Help, chest, discount) and add no combat power.', pass: true, offenders: vipFairPlayOffenders() });
  for (let i = 0; i < out.length; i++) out[i].pass = out[i].offenders.length === 0;
  return out;
}

// A category that fails a fair-play check cannot be approved.
function categoryBlockedBy(cat: OfferCategory): string[] {
  const offerIds = SHOP_OFFERS.filter((o) => o.category === cat).map((o) => o.id).concat([cat]);
  return fairPlayChecks().filter((c) => c.offenders.some((id) => offerIds.indexOf(id) >= 0)).map((c) => c.rule);
}

// ---------------------------------------------------------------- grants
function ownsCosmetic(state: KingdomState, id: string): boolean {
  return (state.cosmetics || []).indexOf(id) >= 0;
}

function grantOffer(state: KingdomState, o: ShopOffer, source: string, now: number, ref?: string): any {
  const out: any = {};
  if (o.grants.gems) {
    state.resources.gems += o.grants.gems;
    econLog(state, 'gems', o.grants.gems, source, now, ref);
    out.gems = o.grants.gems;
    payGemDebt(state, now);
  }
  if (o.grants.cosmetic && !ownsCosmetic(state, o.grants.cosmetic)) {
    state.cosmetics = (state.cosmetics || []).concat([o.grants.cosmetic]);
    out.cosmetic = o.grants.cosmetic;
  }
  if (o.grants.items) {
    addItems(state, o.grants.items);
    out.items = o.grants.items;
  }
  if (o.category === 'pass') (state as any).passBoughtAt = now; // package 32: opens the premium track
  if (o.grants.monthlyDays) {
    // Package 34: a new card starts when the current one ends, so renewing early loses no days.
    const mc = monthlyOf(state);
    const start = Math.max(now, mc.until);
    (state as any).monthlyCard = { until: start + o.grants.monthlyDays * 86400, dailyGems: o.grants.dailyGems || 0, lastClaimDay: mc.lastClaimDay, purchaseKey: ref || '' };
    out.monthlyUntil = start + o.grants.monthlyDays * 86400;
  }
  return out;
}

// ---------------------------------------------------------------- package 34: the offer ladder
interface MonthlyCard { until: number; dailyGems: number; lastClaimDay: number; purchaseKey: string }
const MONTHLY_RENEW_DAYS = 3;
const LADDER: string[] = ['starter_pack', 'monthly_card', 'battle_pass_s1', 'hero_pack_gajah_mada'];

function monthlyOf(state: KingdomState): MonthlyCard {
  const m = (state as any).monthlyCard as MonthlyCard | undefined;
  return m || { until: 0, dailyGems: 0, lastClaimDay: 0, purchaseKey: '' };
}

function monthlyView(state: KingdomState, now: number): any {
  const m = monthlyOf(state);
  const active = m.until > now;
  const day = dailyDayOf(now);
  return { active: active, until: m.until, daysLeft: active ? Math.ceil((m.until - now) / 86400) : 0, dailyGems: m.dailyGems, claimedToday: m.lastClaimDay === day, canClaim: active && m.lastClaimDay !== day };
}

// Package 26: the VIP Shop discount applies to Gem convenience items only (never cosmetics or store items).
function offerGemPrice(state: KingdomState, o: ShopOffer): number {
  if (o.category !== 'convenience' || o.gemPrice <= 0) return o.gemPrice;
  return Math.ceil((o.gemPrice * (100 - vipPerksOf(state).shopDiscount)) / 100);
}

function priceText(o: ShopOffer): string {
  if (o.sku) return `US$${o.usd.toFixed(2)} (the store charges the same tier in your currency)`;
  return o.gemPrice > 0 ? `${o.gemPrice} Gems` : '';
}

// Why this player cannot buy the offer now, or '' when they can.
function ineligibleReason(nk: nkruntime.Nakama, state: KingdomState, o: ShopOffer, now: number, purchases?: any[]): string {
  if (!categoryOpen(nk, o.category)) return 'Closed until the economy and fair-play review approves it.';
  if (o.id === 'starter_pack') {
    const list = purchases || myPurchases(nk, state.userId);
    if (list.some((p) => p.offerId === 'starter_pack')) return 'Already bought on this account.';
    if (list.length > 0) return 'Only offered before your first purchase.';
  }
  if (o.grants.monthlyDays) {
    const mv = monthlyView(state, now);
    if (mv.active && mv.daysLeft > MONTHLY_RENEW_DAYS) return `Your card has ${mv.daysLeft} days left. Renew in its last ${MONTHLY_RENEW_DAYS} days.`;
  }
  if (!o.consumable && o.grants.cosmetic && ownsCosmetic(state, o.grants.cosmetic) && o.category === 'cosmetic') return 'You already own that.';
  return '';
}

function ladderView(nk: nkruntime.Nakama, state: KingdomState, now: number): any[] {
  const purchases = myPurchases(nk, state.userId);
  return LADDER.map((id, i) => {
    const o = offerById(id)!;
    const reason = ineligibleReason(nk, state, o, now, purchases);
    const bought = purchases.some((p) => p.offerId === id && p.status === 'granted');
    return { step: i + 1, id: o.id, name: o.name, description: o.description, category: o.category, priceText: priceText(o), usd: o.usd, sku: o.sku,
      open: categoryOpen(nk, o.category), eligible: reason === '', reason: reason, bought: bought };
  });
}

// Gems that arrive while a refund left a debt pay the debt first.
function payGemDebt(state: KingdomState, now: number): void {
  const e = econOf(state);
  if (e.debt <= 0) return;
  const pay = Math.min(e.debt, state.resources.gems);
  if (pay <= 0) return;
  state.resources.gems -= pay;
  econLog(state, 'gems', -pay, 'refund_debt', now);
  const e2 = econOf(state);
  e2.debt -= pay;
  (state as any).econ = e2;
}

function equippedOf(state: KingdomState): { [slot: string]: string } {
  return (state as any).equippedCosmetics || {};
}

function shopView(ctx: nkruntime.Context, nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const review = economyReview(nk);
  const e = econOf(state);
  const day = Math.floor(now / 86400);
  const bought = e.daily.day === day ? e.daily.bought : {};
  return {
    gems: state.resources.gems,
    gemDebt: e.debt,
    offers: SHOP_OFFERS.map((o) => {
      const open = categoryOpen(nk, o.category);
      const owned = !o.consumable && !!o.grants.cosmetic && ownsCosmetic(state, o.grants.cosmetic);
      return {
        id: o.id, category: o.category, name: o.name, description: o.description, gemPrice: offerGemPrice(state, o), listGemPrice: o.gemPrice, sku: o.sku, usd: o.usd,
        cosmetic: o.grants.cosmetic || '', gems: o.grants.gems || 0, open: open, owned: owned,
        closedReason: open ? '' : 'Closed until the economy and fair-play review approves it.',
        dailyLimit: o.dailyLimit || 0, boughtToday: bought[o.id] || 0
      };
    }),
    cosmetics: COSMETICS.map((c) => ({ id: c.id, slot: c.slot, name: c.name, preview: c.preview, owned: ownsCosmetic(state, c.id), equipped: equippedOf(state)[c.slot] === c.id })),
    equipped: equippedOf(state),
    approvedCategories: (ALWAYS_OPEN as string[]).concat(review.approved),
    ladder: ladderView(nk, state, now),
    monthly: monthlyView(state, now),
    vipDiscount: vipPerksOf(state).shopDiscount,
    ab: abExpose(nk, state), // package 32: offer A/B variants (exposure counted once per player)
    web: webShopView(nk, state), // package 51: Top-up ID and web orders to add
    testStore: !!ctx.env && ctx.env['COD_DEV_TOOLS'] === 'true'
  };
}

// ---------------------------------------------------------------- receipts
interface CheckedReceipt { store: string; transactionId: string; productId: string; environment: string }

function testReceiptSignature(nk: nkruntime.Nakama, productId: string, transactionId: string): string {
  return nk.sha256Hash(`${TEST_STORE_KEY}|${productId}|${transactionId}`);
}

function validateReceipt(ctx: nkruntime.Context, nk: nkruntime.Nakama, store: string, receipt: string): CheckedReceipt {
  if (!receipt || receipt.length > 20000) throw new Error('Missing store receipt.');
  if (store === 'test') {
    if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Test receipts are refused on this server.');
    let r: any;
    try { r = JSON.parse(receipt); } catch (e) { throw new Error('The receipt could not be read.'); }
    if (!r.productId || !r.transactionId || r.signature !== testReceiptSignature(nk, String(r.productId), String(r.transactionId))) throw new Error('The receipt signature is not valid.');
    return { store: 'test', transactionId: String(r.transactionId), productId: String(r.productId), environment: 'sandbox' };
  }
  if (store === 'web') return validateWebOrder(ctx, nk, receipt); // package 45: web top-up
  if (store !== 'google' && store !== 'apple') throw new Error('Choose Google Play or the App Store.');
  let res: nkruntime.ValidatePurchaseResponse;
  try {
    res = store === 'google' ? nk.purchaseValidateGoogle(ctx.userId as string, receipt, true) : nk.purchaseValidateApple(ctx.userId as string, receipt, true);
  } catch (e) {
    throw new Error(`The ${store === 'google' ? 'Google Play' : 'App Store'} purchase could not be validated. Nothing was charged in the game; try again later.`);
  }
  const p = (res.validatedPurchases || [])[0];
  if (!p) throw new Error('The store returned no purchase for that receipt.');
  if (p.refundTime && p.refundTime > 0) throw new Error('That purchase was refunded.');
  return { store: store, transactionId: p.transactionId, productId: p.productId, environment: String(p.environment) };
}

// ---------------------------------------------------------------- RPCs
const rpcShopView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const view = shopView(ctx, nk, state, nowSeconds());
  return respond(state, { shop: view });
};

// Gem purchases (cosmetics; convenience after review).
const rpcShopBuy: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const o = offerById(String(req.offerId || ''));
  if (!o || o.gemPrice <= 0) throw new Error('That offer is not sold for Gems.');
  const price = offerGemPrice(state, o);
  if (!categoryOpen(nk, o.category)) throw new Error('That offer is closed until the economy review approves it.');
  const e = econOf(state);
  if (e.debt > 0) throw new Error(`A refunded purchase left ${e.debt} Gems owing. Gem purchases reopen once it is repaid.`);
  if (!o.consumable && o.grants.cosmetic && ownsCosmetic(state, o.grants.cosmetic)) throw new Error('You already own that.');
  const day = Math.floor(now / 86400);
  const bought: { [k: string]: number } = e.daily.day === day ? shallowWith(e.daily.bought, {}) : {};
  if (o.dailyLimit && (bought[o.id] || 0) >= o.dailyLimit) throw new Error(`You can buy ${o.dailyLimit} of these a day.`);
  if (state.resources.gems < price) throw new Error(`You need ${price} Gems (you have ${state.resources.gems}).`);
  state.resources.gems -= price;
  econLog(state, 'gems', -price, `shop:${o.id}`, now);
  const granted = grantOffer(state, o, 'shop', now);
  bought[o.id] = (bought[o.id] || 0) + 1;
  const e2 = econOf(state);
  e2.daily = { day: day, bought: bought };
  (state as any).econ = e2;
  const result = { bought: o.id, spent: price, granted: granted };
  logRequest(state, req.requestId, 'shop_buy', result);
  saveKingdom(nk, state.userId, state);
  return respond(state, shallowWith(result, { shop: shopView(ctx, nk, state, now) }));
};

// Store purchases: validate, record the transaction once, grant, and send the Guild a gift.
const rpcShopPurchase: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  refuseBlitz(state, 'The store');
  const req = parsePayload(payload);
  const now = nowSeconds();
  const o = offerById(String(req.offerId || ''));
  if (!o || !o.sku) throw new Error('That offer is not sold in the store.');
  if (!categoryOpen(nk, o.category)) throw new Error('That offer is closed until the economy review approves it.');
  const r = validateReceipt(ctx, nk, String(req.store || ''), String(req.receipt || ''));
  if (r.productId !== o.sku) throw new Error('That receipt is for another product.');
  const why = (o.category === 'starter' || o.category === 'monthly') ? ineligibleReason(nk, state, o, now) : '';
  const key = `${r.store}:${r.transactionId}`;
  const prior = nk.storageRead([{ collection: PURCHASE_COLLECTION, key: key, userId: SYSTEM_USER_ID }]);
  if (prior.length) {
    const p = prior[0].value as any;
    if (p.userId !== state.userId) {
      logger.warn('purchase receipt reuse: %s by %s (owner %s)', key, state.userId, p.userId);
      opsAudit(nk, 'fraud', state.userId, 'receipt_reuse', { key: key, owner: p.userId }, now);
      acRecordReceiptReuse(nk, state.userId, p.userId, key, now); // package 37
      throw new Error('That receipt belongs to another account.');
    }
    return respond(state, { purchase: { id: key, offerId: p.offerId, status: p.status }, already: true, shop: shopView(ctx, nk, state, now) });
  }
  // The client offers only eligible steps; a receipt for one that is not is refused before granting.
  if (why) throw new Error(why);
  const granted = grantOffer(state, o, `purchase:${o.id}`, now, key);
  const record = { userId: state.userId, offerId: o.id, sku: o.sku, store: r.store, transactionId: r.transactionId, environment: r.environment, at: now, status: 'granted', granted: granted, consumable: o.consumable, creator: purchaseCreatorCode(nk, state) };
  const extra: nkruntime.StorageWriteRequest[] = [
    { collection: PURCHASE_COLLECTION, key: key, userId: SYSTEM_USER_ID, value: record, version: '*', permissionRead: 0, permissionWrite: 0 },
    { collection: PURCHASE_INDEX, key: key, userId: state.userId, value: { offerId: o.id, at: now }, permissionRead: 1, permissionWrite: 0 }
  ];
  // Guild Gifts come from purchases (design §Guilds): every member gets one, the buyer included.
  const g = guildOf(nk, state);
  if (g) addGuildGift(g, 'purchase', `${playerName(state)} supported the Guild`, { resources: { gems: 10 }, items: { item_speedup_15m: 1 } }, now);
  try {
    commitGuild(nk, g, [state], extra);
  } catch (e) {
    throw new Error('That purchase is being recorded by another request. Check the shop again in a moment.');
  }
  acRecordPurchase(nk, state.userId, now); // package 37: top-up velocity
  abConvert(nk, state); // package 32: A/B conversion
  return respond(state, { purchase: { id: key, offerId: o.id, status: 'granted' }, granted: granted, guildGift: !!g, shop: shopView(ctx, nk, state, now) });
};

function myPurchases(nk: nkruntime.Nakama, userId: string): any[] {
  const out: any[] = [];
  let cursor: string | undefined = undefined;
  for (let page = 0; page < 10; page++) {
    const res = nk.storageList(userId, PURCHASE_INDEX, 100, cursor);
    const keys = (res.objects || []).map((o) => ({ collection: PURCHASE_COLLECTION, key: o.key, userId: SYSTEM_USER_ID }));
    if (keys.length) {
      const recs = nk.storageRead(keys);
      for (let i = 0; i < recs.length; i++) out.push(shallowWith(recs[i].value, { id: recs[i].key }));
    }
    cursor = res.cursor;
    if (!cursor) break;
  }
  return out;
}

// Restore: owned cosmetics from purchases that were not refunded come back (a reinstall, or a
// kingdom that lost them). Gems are consumable and are never restored.
const rpcShopRestore: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  refuseBlitz(state, 'The store');
  const now = nowSeconds();
  const list = myPurchases(nk, state.userId);
  const restored: string[] = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p.status !== 'granted') continue;
    const o = offerById(p.offerId);
    // Package 34: a monthly card still running comes back with its remaining days.
    if (o && o.grants.monthlyDays && monthlyOf(state).until <= now && p.at + o.grants.monthlyDays * 86400 > now) {
      (state as any).monthlyCard = { until: p.at + o.grants.monthlyDays * 86400, dailyGems: o.grants.dailyGems || 0, lastClaimDay: monthlyOf(state).lastClaimDay, purchaseKey: p.id };
      restored.push('monthly_card');
    }
    if (!o || o.consumable || !o.grants.cosmetic) continue;
    if (!ownsCosmetic(state, o.grants.cosmetic)) {
      state.cosmetics = (state.cosmetics || []).concat([o.grants.cosmetic]);
      restored.push(o.grants.cosmetic);
    }
  }
  if (restored.length) saveKingdom(nk, state.userId, state);
  return respond(state, { restored: restored, purchases: list.map((p) => ({ id: p.id, offerId: p.offerId, status: p.status, at: p.at })), shop: shopView(ctx, nk, state, now) });
};

// A refund (from the store's voided-purchase notice, entered by support): revoke once.
function refundPurchase(nk: nkruntime.Nakama, key: string, by: string, now: number): any {
  const objs = nk.storageRead([{ collection: PURCHASE_COLLECTION, key: key, userId: SYSTEM_USER_ID }]);
  if (!objs.length) throw new Error('No purchase with that store transaction.');
  const p = objs[0].value as any;
  if (p.status === 'refunded') return { already: true, purchase: p };
  const state = loadKingdom(nk, p.userId);
  if (!state) throw new Error('The buyer has no kingdom.');
  const o = offerById(p.offerId);
  const revoked: any = {};
  if (o && o.grants.gems) {
    const take = Math.min(state.resources.gems, o.grants.gems);
    state.resources.gems -= take;
    econLog(state, 'gems', -take, `refund:${o.id}`, now, key);
    const e = econOf(state);
    e.debt += o.grants.gems - take;
    (state as any).econ = e;
    revoked.gems = take;
    revoked.debt = o.grants.gems - take;
  }
  if (o && o.grants.monthlyDays) {
    const mc = monthlyOf(state);
    if (mc.purchaseKey === key && mc.until > now) {
      (state as any).monthlyCard = { until: now, dailyGems: mc.dailyGems, lastClaimDay: mc.lastClaimDay, purchaseKey: mc.purchaseKey };
      revoked.monthlyCard = 'ended';
    }
  }
  if (o && o.grants.cosmetic && !o.consumable) {
    state.cosmetics = (state.cosmetics || []).filter((c) => c !== o.grants.cosmetic);
    const eq = shallowWith(equippedOf(state), {});
    for (const slot in eq) if (eq[slot] === o.grants.cosmetic) delete eq[slot];
    (state as any).equippedCosmetics = eq;
    revoked.cosmetic = o.grants.cosmetic;
  }
  addMail(state, { category: 'system', title: 'Purchase refunded', body: `Your store refund for ${o ? o.name : p.offerId} was processed and the purchase was removed.${revoked.debt ? ` ${revoked.debt} Gems were already spent; new Gems repay them first.` : ''}` }, now);
  const rec = shallowWith(p, { status: 'refunded', refundedAt: now, refundedBy: by, revoked: revoked });
  try {
    nk.storageWrite([
      { collection: PURCHASE_COLLECTION, key: key, userId: SYSTEM_USER_ID, value: rec, version: objs[0].version, permissionRead: 0, permissionWrite: 0 },
      kingdomWrite(state)
    ]);
  } catch (e) {
    throw new Error('The purchase or kingdom changed during the refund. Run it again.');
  }
  acRecordRefund(nk, p.userId, now); // package 37: repeated refunds
  return { refunded: true, purchase: rec };
}

const rpcCosmeticEquip: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const slot = String(req.slot || '');
  const id = String(req.id || '');
  if (['castle', 'trail', 'hero', 'banner'].indexOf(slot) < 0) throw new Error('Choose a castle, trail, hero or banner slot.');
  const eq = shallowWith(equippedOf(state), {});
  if (!id) delete eq[slot];
  else {
    const c = cosmeticById(id);
    if (!c || c.slot !== slot) throw new Error('That cosmetic does not fit there.');
    if (!ownsCosmetic(state, id)) throw new Error('You do not own that cosmetic.');
    eq[slot] = id;
  }
  (state as any).equippedCosmetics = eq;
  saveKingdom(nk, state.userId, state);
  return respond(state, { equipped: eq, shop: shopView(ctx, nk, state, nowSeconds()) });
};

const rpcEconomyView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const e = econOf(state);
  return respond(state, { economy: { gems: reconcile(state, 'gems'), entries: e.entries.slice(0, 50), debt: e.debt } });
};

const rpcFairPlayReport: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const review = economyReview(nk);
  const cats: OfferCategory[] = ['cosmetic', 'gems', 'convenience', 'pass', 'vip', 'hero_pack', 'starter', 'monthly', 'banner'];
  return respond(state, {
    fairPlay: {
      checks: fairPlayChecks(),
      categories: cats.map((c) => ({ category: c, open: categoryOpen(nk, c), blockedBy: categoryBlockedBy(c), offers: SHOP_OFFERS.filter((o) => o.category === c).map((o) => o.id) })),
      review: review
    }
  });
};

// Product (GM) approves or closes a paid-progression category after the balance review. A
// category with a failing fair-play check cannot be approved.
function setEconomyReview(nk: nkruntime.Nakama, cat: string, approve: boolean, note: string): any {
  const cats = ['convenience', 'pass', 'vip', 'hero_pack', 'starter', 'monthly', 'banner'];
  if (cats.indexOf(cat) < 0) throw new Error('Review convenience, pass, vip, hero_pack, starter, monthly or banner.');
  if (approve) {
    const blocked = categoryBlockedBy(cat as OfferCategory);
    if (blocked.length) throw new Error(`Cannot approve ${cat}: ${blocked.join(' ')}`);
  }
  const cur = economyReview(nk);
  let approved = cur.approved.filter((c) => c !== cat);
  if (approve) approved = approved.concat([cat]);
  nk.storageWrite([{ collection: 'remote_config', key: ECON_REVIEW_KEY, userId: SYSTEM_USER_ID, value: { approved: approved, note: note }, permissionRead: 0, permissionWrite: 0 }]);
  return { approved: approved };
}

// Local development only: sign a test receipt (what the store would return to the device).
const rpcDevTestReceipt: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const req = parsePayload(payload);
  if (req.dropCosmetic) {
    // Test only: lose a cosmetic, as a reinstall on a fresh account copy would, to check restore.
    const state = requireKingdom(ctx, nk);
    state.cosmetics = (state.cosmetics || []).filter((c) => c !== req.dropCosmetic);
    saveKingdom(nk, state.userId, state);
    return JSON.stringify({ cosmetics: state.cosmetics });
  }
  const productId = String(req.productId || '');
  const transactionId = String(req.transactionId || nk.uuidv4());
  return JSON.stringify({ store: 'test', receipt: JSON.stringify({ productId: productId, transactionId: transactionId, signature: testReceiptSignature(nk, productId, transactionId) }) });
};

// Package 34: the monthly card's daily Gems, once per day while it runs.
const rpcMonthlyCardClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const mv = monthlyView(state, now);
  if (!mv.active) throw new Error('No monthly card is running.');
  if (mv.claimedToday) throw new Error('Already claimed today. Come back tomorrow.');
  const mc = monthlyOf(state);
  state.resources.gems += mc.dailyGems;
  econLog(state, 'gems', mc.dailyGems, 'monthly_card', now, mc.purchaseKey);
  payGemDebt(state, now);
  (state as any).monthlyCard = { until: mc.until, dailyGems: mc.dailyGems, lastClaimDay: dailyDayOf(now), purchaseKey: mc.purchaseKey };
  const result = { claimed: mc.dailyGems };
  logRequest(state, req.requestId, 'monthly_card_claim', result);
  saveKingdom(nk, state.userId, state);
  return respond(state, shallowWith(result, { shop: shopView(ctx, nk, state, now) }));
};
