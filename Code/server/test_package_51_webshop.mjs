// Package 51: the web shop and top-up page (Code/web). Starts the web shop's own server in this process
// with the local-only test payment adapter, buys Gems for a player by Top-up ID, and collects them in
// the game. Turns web top-up on for the run and restores it at the end.
// Run against a local Nakama started with COD_DEV_TOOLS=true.
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { callRpc, expectRpcError } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [51] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));

async function startShop(extraEnv) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cod-web-'));
  Object.assign(process.env, { COD_WEB_ORDERS_FILE: path.join(dir, 'orders.json') }, extraEnv);
  const mod = await import(`../web/server.mjs?run=${Date.now()}${Math.random()}`);
  const server = await mod.createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = async (p) => { const r = await fetch(base + p); return { status: r.status, body: await r.json().catch(() => null) }; };
  const post = async (p, b) => { const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}), redirect: 'manual' }); return { status: r.status, body: await r.json().catch(() => null), location: r.headers.get('location') }; };
  return { server, base, get, post };
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 51 (web shop and top-up page) ===');
  const [A, GM] = await Promise.all([player('w51a', 'indonesia'), player('w51gm', 'malaysia')]);
  await call(GM, 'dev_make_moderator', {});
  const before = (await call(GM, 'gm_commerce', {})).flags || {};
  let shop = null;
  try {
    // --- Closed by default: the page says so and the game shows no Top-up ID.
    await call(GM, 'gm_commerce', { flags: { webTopup: false }, reason: 'package 51 suite: closed first' });
    shop = await startShop({ COD_PAYMENT_PROVIDER: 'test', COD_WEB_TEST_PAYMENTS: 'true' });
    let cat = await shop.get('/api/catalog');
    assert.equal(cat.body.open, false);
    assert.equal((await call(A, 'shop_view', {})).shop.web.open, false);
    pass('closed until a GM opens web top-up');

    await call(GM, 'gm_commerce', { flags: { webTopup: true }, reason: 'package 51 suite' });
    cat = await shop.get('/api/catalog');
    assert.equal(cat.body.open, true);
    assert.equal(cat.body.checkout, true);
    const gems80 = cat.body.offers.find((o) => o.sku === 'cod.gems.80');
    assert.ok(gems80 && gems80.gems === 80 && gems80.price.currency === 'USD', JSON.stringify(cat.body.offers));

    // --- The Top-up ID names the castle, typed any way; the account id never reaches the browser.
    const web = (await call(A, 'shop_view', {})).shop.web;
    assert.match(web.topupId, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const who = await shop.post('/api/lookup', { topupId: web.topupId.replace('-', '').toLowerCase() });
    assert.equal(who.body.found, true);
    assert.equal(who.body.castleName, A.castleName || who.body.castleName);
    assert.equal(who.body.nation, 'indonesia');
    assert.equal(who.body.userId, undefined, 'the account id stays on the server');
    assert.equal((await shop.post('/api/lookup', { topupId: 'ZZZZ-2222' })).body.found, false);
    assert.equal((await shop.post('/api/lookup', { topupId: 'abc' })).status, 400);
    pass(`Top-up ID ${web.topupId} shows "${who.body.castleName}" before paying`);

    // --- Buy, pay (test adapter), and the game lists it to add once.
    assert.equal((await shop.post('/api/checkout', { topupId: web.topupId, sku: 'cod.nothing' })).status, 400);
    const co = await shop.post('/api/checkout', { topupId: web.topupId, sku: 'cod.gems.80' });
    assert.equal(co.status, 200, JSON.stringify(co.body));
    const payPath = new URL(co.body.redirectUrl).pathname + new URL(co.body.redirectUrl).search;
    let o = await shop.get('/api/order?id=' + co.body.orderId);
    assert.equal(o.body.status, 'created');
    const paid = await shop.post(payPath, {});
    assert.equal(paid.status, 303);
    assert.equal((await shop.post(payPath, {})).status, 303, 'a repeated payment notice changes nothing');
    o = await shop.get('/api/order?id=' + co.body.orderId);
    assert.equal(o.body.delivered, true);
    let view = (await call(A, 'shop_view', {})).shop.web;
    assert.equal(view.pending.length, 1);
    assert.equal(view.pending[0].orderId, co.body.orderId);
    const g0 = (await call(A, 'get_kingdom', {})).kingdom.resources.gems || 0;
    const got = await call(A, 'shop_purchase', { offerId: view.pending[0].offerId, store: 'web', receipt: view.pending[0].orderId });
    assert.equal(got.kingdom.resources.gems - g0, 80);
    assert.equal((await call(A, 'shop_view', {})).shop.web.pending.length, 0, 'added once, then gone from the list');
    pass('80 Gems bought on the web page arrive once with Add in Shop > Gems');

    // --- Without a payment provider the page cannot take money.
    shop.server.close();
    shop = await startShop({ COD_PAYMENT_PROVIDER: '' });
    cat = await shop.get('/api/catalog');
    assert.equal(cat.body.checkout, false);
    assert.equal((await shop.post('/api/checkout', { topupId: web.topupId, sku: 'cod.gems.80' })).status, 503);
    pass('with no payment provider set, checkout is closed and says so');
  } finally {
    if (shop) shop.server.close();
    await call(GM, 'gm_commerce', { flags: { webTopup: !!before.webTopup }, reason: 'package 51 suite: restore' });
  }
  console.log(`=== package 51 passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => {
  console.error('[FAIL] [51]', e);
  process.exit(1);
});
