// Package 51: the web shop and top-up page for Crown of Dynasties.
//
// A small Node server (Node 18 or newer, no packages to install) that serves the page in public/ and
// sits between the buyer's browser, the payment provider and the game server:
//
//   1. The buyer types their Top-up ID (shown in the game: Shop > Gems). The page shows whose castle
//      it is, so they can check before paying.
//   2. They pick a pack. This server makes an order and asks the payment provider for a checkout page.
//   3. The provider tells this server the order is paid (its webhook). Only then does this server sign
//      the order with COD_WEB_TOPUP_SECRET and send it to the game (web_topup_paid). The buyer's
//      browser never sees the account id or the secret.
//   4. The player opens Shop > Gems in the game and taps Add to collect it.
//
// The payment provider is not chosen yet. providers/README.md says what an adapter does; the only
// adapter here is "test", which pays every order at once and works only with COD_WEB_TEST_PAYMENTS=true.
//
// Settings (environment):
//   PORT                     default 8080
//   COD_NAKAMA_URL           default http://127.0.0.1:7350
//   COD_HTTP_KEY             the Nakama runtime http key (default: the local dev key)
//   COD_WEB_TOPUP_SECRET     the same secret as the game server's (default on a local dev server)
//   COD_PAYMENT_PROVIDER     the adapter in providers/ to use (default: none, checkout is closed)
//   COD_WEB_TEST_PAYMENTS    "true" allows the test adapter (never on a real shop)
//   COD_WEB_ORDERS_FILE      where orders are kept (default data/orders.json)
//   COD_WEB_PRICES           optional JSON {"cod.gems.80": {"currency":"IDR","amount":16000}, ...};
//                            without it the page shows the game's US$ list price

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = process.env;
const PORT = Number(env.PORT || 8080);
const NAKAMA = (env.COD_NAKAMA_URL || 'http://127.0.0.1:7350').replace(/\/$/, '');
const HTTP_KEY = env.COD_HTTP_KEY || 'defaulthttpkey';
const SECRET = env.COD_WEB_TOPUP_SECRET || 'local-dev-web-secret';
const ORDERS_FILE = env.COD_WEB_ORDERS_FILE || path.join(here, 'data', 'orders.json');
const PRICES = env.COD_WEB_PRICES ? JSON.parse(env.COD_WEB_PRICES) : {};
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

// ---------------------------------------------------------------- provider

async function loadProvider() {
  const name = env.COD_PAYMENT_PROVIDER || '';
  if (!name) return null;
  if (!/^[a-z0-9_-]+$/.test(name)) throw new Error('COD_PAYMENT_PROVIDER must be a file name in providers/.');
  if (name === 'test' && env.COD_WEB_TEST_PAYMENTS !== 'true') throw new Error('The test provider needs COD_WEB_TEST_PAYMENTS=true.');
  const mod = await import(path.join(here, 'providers', name + '.mjs'));
  return mod.default;
}

// ---------------------------------------------------------------- orders

function readOrders() {
  try { return JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf8')); } catch { return {}; }
}

function writeOrders(orders) {
  fs.mkdirSync(path.dirname(ORDERS_FILE), { recursive: true });
  const tmp = ORDERS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(orders, null, 1));
  fs.renameSync(tmp, ORDERS_FILE);
}

function newOrderId() {
  return 'web_' + Date.now().toString(36) + '_' + crypto.randomBytes(6).toString('hex');
}

// The same signature as the game server's webOrderSignature (commerce.ts).
function signOrder(orderId, userId, productId) {
  return crypto.createHmac('sha256', SECRET).update(`${orderId}|${userId}|${productId}`).digest('base64');
}

// ---------------------------------------------------------------- game server

async function nakama(rpc, body) {
  const res = await fetch(`${NAKAMA}/v2/rpc/${rpc}?http_key=${encodeURIComponent(HTTP_KEY)}&unwrap`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  if (!res.ok) {
    const msg = data && data.message ? String(data.message).replace(/^Error: /, '').replace(/ at .*$/, '') : `Game server error ${res.status}`;
    const err = new Error(msg);
    err.status = res.status >= 500 ? 400 : res.status;
    throw err;
  }
  return data;
}

async function catalog() {
  const c = await nakama('web_shop_catalog', {});
  return {
    open: c.open,
    offers: c.offers.map((o) => ({ sku: o.sku, name: o.name, description: o.description, gems: o.gems, price: PRICES[o.sku] || { currency: 'USD', amount: o.usd } }))
  };
}

// Tells the game an order is paid. Safe to call twice for the same order.
async function deliver(order) {
  await nakama('web_topup_paid', { orderId: order.orderId, userId: order.userId, productId: order.sku, signature: signOrder(order.orderId, order.userId, order.sku) });
}

// Called by a provider adapter when its webhook says an order is paid (or refunded).
export async function markPaid(orderId, providerRef) {
  const orders = readOrders();
  const o = orders[orderId];
  if (!o) throw new Error('Unknown order ' + orderId);
  if (o.status !== 'paid') {
    o.status = 'paid';
    o.paidAt = Date.now();
    o.providerRef = providerRef || o.providerRef || '';
    writeOrders(orders);
  }
  if (!o.delivered) {
    await deliver(o);
    const again = readOrders();
    again[orderId].delivered = true;
    writeOrders(again);
  }
  return o;
}

// ---------------------------------------------------------------- http

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string';
  res.writeHead(status, { 'Content-Type': isJson ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(isJson ? JSON.stringify(body) : body);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('Too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function serveStatic(req, res) {
  const url = new URL(req.url, 'http://x');
  let file = url.pathname === '/' ? '/index.html' : url.pathname;
  const full = path.join(here, 'public', path.normalize(file).replace(/^(\.\.[/\\])+/, ''));
  if (!full.startsWith(path.join(here, 'public')) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) return send(res, 404, { error: 'Not found' });
  res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(full).pipe(res);
}

export async function createServer() {
  const provider = await loadProvider();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      if (req.method === 'GET' && url.pathname === '/api/catalog') {
        const c = await catalog();
        return send(res, 200, { ...c, checkout: !!provider && c.open, provider: provider ? provider.label : '' });
      }
      if (req.method === 'POST' && url.pathname === '/api/lookup') {
        const body = JSON.parse((await readBody(req)) || '{}');
        const r = await nakama('web_topup_lookup', { topupId: body.topupId });
        return send(res, 200, r.found ? { found: true, topupId: r.topupId, castleName: r.castleName, nation: r.nation, castleLevel: r.castleLevel } : { found: false });
      }
      if (req.method === 'POST' && url.pathname === '/api/checkout') {
        if (!provider) return send(res, 503, { error: 'Payments are not set up yet.' });
        const body = JSON.parse((await readBody(req)) || '{}');
        const who = await nakama('web_topup_lookup', { topupId: body.topupId });
        if (!who.found) return send(res, 400, { error: 'That Top-up ID was not found.' });
        const c = await catalog();
        const offer = c.offers.find((o) => o.sku === body.sku);
        if (!offer) return send(res, 400, { error: 'That pack is not on sale.' });
        const order = { orderId: newOrderId(), topupId: who.topupId, userId: who.userId, sku: offer.sku, name: offer.name, price: offer.price, status: 'created', createdAt: Date.now(), delivered: false };
        const orders = readOrders();
        orders[order.orderId] = order;
        writeOrders(orders);
        const origin = `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`;
        const checkout = await provider.createCheckout(order, { origin, markPaid });
        return send(res, 200, { orderId: order.orderId, redirectUrl: checkout.redirectUrl });
      }
      if (req.method === 'GET' && url.pathname === '/api/order') {
        const o = readOrders()[String(url.searchParams.get('id') || '')];
        if (!o) return send(res, 404, { error: 'Order not found.' });
        return send(res, 200, { orderId: o.orderId, name: o.name, status: o.status, delivered: !!o.delivered });
      }
      if (url.pathname.startsWith('/api/webhook') && provider) {
        const raw = await readBody(req, 256 * 1024);
        const out = await provider.handleWebhook({ method: req.method, url, headers: req.headers, body: raw }, { markPaid, readOrders });
        return send(res, out.status || 200, out.body || { ok: true });
      }
      if (provider && provider.routes) {
        const handled = await provider.routes(req, res, url, { markPaid, readOrders, send });
        if (handled) return;
      }
      if (req.method === 'GET') return serveStatic(req, res);
      return send(res, 404, { error: 'Not found' });
    } catch (e) {
      return send(res, e.status || 400, { error: e.message || 'Something went wrong.' });
    }
  });
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await createServer();
  server.listen(PORT, () => console.log(`Crown of Dynasties web shop on http://127.0.0.1:${PORT}`));
}
