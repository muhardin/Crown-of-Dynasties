// Package 45: web top-up and creator codes. Both stay off until a GM turns them on after the
// economy review (`gm_commerce`, audited).
//
// Web top-up: the web shop's payment provider calls `web_topup_paid` server-to-server (Nakama http
// key) with an order signed by the shared secret `COD_WEB_TOPUP_SECRET`. The order is stored as
// paid for one account. The player then claims it in the game with `shop_purchase { store: 'web',
// receipt: orderId }`, which runs the normal purchase path: one grant per order, receipts of
// another account refused, refunds revoke.
//
// Creator codes: a GM registers a code; a player supports one creator at a time; each store or web
// purchase records the code it was made under, and the GM report reconciles granted and refunded
// purchases per code.

const COMMERCE_COLLECTION = 'commerce';
const COMMERCE_FLAGS_KEY = 'flags';
const WEB_ORDER_COLLECTION = 'web_orders';
const CREATOR_COLLECTION = 'creator_codes';
const CREATOR_CHANGE_COOLDOWN_SEC = 7 * 86400;

interface CommerceFlags { webTopup: boolean; creatorCodes: boolean }

function commerceFlags(nk: nkruntime.Nakama): CommerceFlags {
  const o = nk.storageRead([{ collection: COMMERCE_COLLECTION, key: COMMERCE_FLAGS_KEY, userId: SYSTEM_USER_ID }]);
  const v = (o[0] ? o[0].value : {}) as any;
  return { webTopup: !!v.webTopup, creatorCodes: !!v.creatorCodes };
}

function webOrderSignature(nk: nkruntime.Nakama, secret: string, orderId: string, userId: string, productId: string): string {
  return nk.base64Encode(nk.hmacSha256Hash(`${orderId}|${userId}|${productId}`, secret));
}

// The shared secret; a local dev server without one uses a fixed dev secret.
function webTopupSecret(ctx: nkruntime.Context): string {
  const env = ctx.env || {};
  return env['COD_WEB_TOPUP_SECRET'] || (env['COD_DEV_TOOLS'] === 'true' ? 'local-dev-web-secret' : '');
}

// Called by the payment provider (server-to-server, http key). Idempotent per orderId.
const rpcWebTopupPaid: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  if (ctx.userId) throw new Error('This call is for the payment provider only.');
  const secret = webTopupSecret(ctx);
  if (!secret) throw new Error('Web top-up is not configured on this server.');
  const req = parsePayload(payload);
  const orderId = String(req.orderId || '');
  const userId = String(req.userId || '');
  const productId = String(req.productId || '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(orderId) || !userId || !productId) throw new Error('Order id, account and product are required.');
  if (String(req.signature || '') !== webOrderSignature(nk, secret, orderId, userId, productId)) {
    logger.warn('web top-up: bad signature for order %s', orderId);
    throw new Error('The order signature is not valid.');
  }
  const prior = nk.storageRead([{ collection: WEB_ORDER_COLLECTION, key: orderId, userId: SYSTEM_USER_ID }]);
  if (prior.length) return JSON.stringify({ ok: true, already: true });
  const o = INITIAL_OFFERS_FOR_SKU(productId);
  if (!o) throw new Error('Unknown product.');
  try {
    nk.accountGetId(userId);
  } catch (e) {
    throw new Error('Unknown account.');
  }
  nk.storageWrite([{ collection: WEB_ORDER_COLLECTION, key: orderId, userId: SYSTEM_USER_ID, value: { orderId: orderId, userId: userId, productId: productId, paidAt: nowSeconds(), status: 'paid' }, version: '*', permissionRead: 0, permissionWrite: 0 }]);
  return JSON.stringify({ ok: true });
};

function INITIAL_OFFERS_FOR_SKU(sku: string): ShopOffer | null {
  return SHOP_OFFERS.filter((o) => o.sku === sku)[0] || null;
}

// shop_purchase with store 'web': the receipt is the order id paid for this account.
function validateWebOrder(ctx: nkruntime.Context, nk: nkruntime.Nakama, orderId: string): CheckedReceipt {
  if (!commerceFlags(nk).webTopup) throw new Error('Web top-up is not open yet.');
  const o = nk.storageRead([{ collection: WEB_ORDER_COLLECTION, key: orderId, userId: SYSTEM_USER_ID }]);
  if (!o.length) throw new Error('That web order has not been paid yet. Try again in a minute.');
  const v = o[0].value as any;
  if (v.userId !== ctx.userId) throw new Error('That web order was paid for another account.');
  if (v.status !== 'paid') throw new Error('That web order was refunded.');
  return { store: 'web', transactionId: orderId, productId: String(v.productId), environment: 'web' };
}

// ---------------------------------------------------------------- creator codes

interface CreatorCode { code: string; name: string; active: boolean; createdAt: number }

function normCreatorCode(c: any): string {
  return String(c || '').trim().toUpperCase();
}

function readCreator(nk: nkruntime.Nakama, code: string): CreatorCode | null {
  if (!code) return null;
  const o = nk.storageRead([{ collection: CREATOR_COLLECTION, key: code, userId: SYSTEM_USER_ID }]);
  return o.length ? (o[0].value as CreatorCode) : null;
}

// The code a purchase is made under, or '' (inactive codes are not credited).
function purchaseCreatorCode(nk: nkruntime.Nakama, state: KingdomState): string {
  const code = (state as any).creatorCode as string | undefined;
  if (!code || !commerceFlags(nk).creatorCodes) return '';
  const c = readCreator(nk, code);
  return c && c.active ? c.code : '';
}

const rpcCreatorCode: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  refuseBlitz(state, 'The creator code');
  const req = parsePayload(payload);
  const now = nowSeconds();
  const cur = ((state as any).creatorCode as string) || '';
  if (req.code === undefined) {
    const c = readCreator(nk, cur);
    return respond(state, { creator: { code: cur, name: c ? c.name : '', active: !!(c && c.active), open: commerceFlags(nk).creatorCodes } });
  }
  if (!commerceFlags(nk).creatorCodes) throw new Error('Creator codes are not open yet.');
  const code = normCreatorCode(req.code);
  if (code === cur) return respond(state, { creator: { code: cur, already: true } });
  if (code) {
    const c = readCreator(nk, code);
    if (!c || !c.active) throw new Error('That creator code does not exist.');
  }
  const last = Number((state as any).creatorCodeAt || 0);
  if (cur && now - last < CREATOR_CHANGE_COOLDOWN_SEC) throw new Error(`You can change the creator you support once every 7 days.`);
  (state as any).creatorCode = code;
  (state as any).creatorCodeAt = now;
  saveKingdom(nk, state.userId, state);
  return respond(state, { creator: { code: code, name: code ? (readCreator(nk, code) as CreatorCode).name : '' } });
};

// GM: commerce switches, creator codes and the attribution report.
const rpcGmCommerce: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  if (req.flags) {
    const reason = gmReason(req);
    const f = commerceFlags(nk);
    if (req.flags.webTopup !== undefined) f.webTopup = !!req.flags.webTopup;
    if (req.flags.creatorCodes !== undefined) f.creatorCodes = !!req.flags.creatorCodes;
    nk.storageWrite([{ collection: COMMERCE_COLLECTION, key: COMMERCE_FLAGS_KEY, userId: SYSTEM_USER_ID, value: f, permissionRead: 0, permissionWrite: 0 }]);
    opsAudit(nk, 'gm', gm.userId, 'commerce_flags', { flags: f, reason: reason }, now);
  }
  if (req.creator) {
    const reason = gmReason(req);
    const code = normCreatorCode(req.creator.code);
    if (!/^[A-Z0-9]{3,16}$/.test(code)) throw new Error('A creator code is 3 to 16 letters or digits.');
    const old = readCreator(nk, code);
    const c: CreatorCode = { code: code, name: String(req.creator.name || (old ? old.name : code)).slice(0, 40), active: req.creator.active !== false, createdAt: old ? old.createdAt : now };
    nk.storageWrite([{ collection: CREATOR_COLLECTION, key: code, userId: SYSTEM_USER_ID, value: c, permissionRead: 0, permissionWrite: 0 }]);
    opsAudit(nk, 'gm', gm.userId, 'creator_code', { creator: c, reason: reason }, now);
  }
  const creators = nk.sqlQuery('SELECT value::text AS value FROM storage WHERE collection = $1 AND user_id = $2 ORDER BY key LIMIT 200', [CREATOR_COLLECTION, SYSTEM_USER_ID]).map((r: any) => sqlJson(r.value) as CreatorCode);
  // Attribution: purchases made under each code, granted and refunded counted apart.
  const rows = nk.sqlQuery(
    "SELECT value->>'creator' AS code, value->>'status' AS status, value->>'sku' AS sku, count(*) AS n FROM storage WHERE collection = $1 AND user_id = $2 AND COALESCE(value->>'creator','') <> '' GROUP BY 1, 2, 3",
    [PURCHASE_COLLECTION, SYSTEM_USER_ID]
  );
  const report: { [code: string]: { granted: number; refunded: number; usdGranted: number; usdRefunded: number } } = {};
  for (const r of rows as any[]) {
    const e = report[r.code] || (report[r.code] = { granted: 0, refunded: 0, usdGranted: 0, usdRefunded: 0 });
    const n = Number(r.n) || 0;
    const o = INITIAL_OFFERS_FOR_SKU(String(r.sku));
    const usd = o ? o.usd * n : 0;
    if (r.status === 'refunded') { e.refunded += n; e.usdRefunded += usd; } else { e.granted += n; e.usdGranted += usd; }
  }
  return JSON.stringify({ flags: commerceFlags(nk), creators: creators, report: report });
};

// Local dev only: a signed web order, as the payment provider would send it.
const rpcDevWebOrder: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Dev tools are off.');
  const secret = webTopupSecret(ctx);
  const req = parsePayload(payload);
  const orderId = String(req.orderId || `web_${nk.uuidv4().slice(0, 12)}`);
  const userId = String(req.userId || ctx.userId || '');
  const productId = String(req.productId || '');
  return JSON.stringify({ orderId: orderId, userId: userId, productId: productId, signature: webOrderSignature(nk, secret, orderId, userId, productId) });
};
