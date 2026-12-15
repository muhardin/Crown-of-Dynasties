// Package 52: map events (map_events.ts): the 24-hour weather forecast, the Gold Rush meteor and the
// Wandering Merchant. Run against a local Nakama started with COD_DEV_TOOLS=true.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [52] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const now = () => Math.floor(Date.now() / 1000);

function checkSpans(spans, label) {
  assert.ok(spans.length >= 1, `${label}: at least one span`);
  assert.ok(Math.abs(spans[0].from - now()) <= 5, `${label}: starts now`);
  assert.ok(Math.abs(spans[spans.length - 1].until - (spans[0].from + 86400)) <= 1, `${label}: covers 24 hours`);
  for (let i = 0; i < spans.length; i++) {
    assert.ok(['clear', 'fog', 'monsoon'].includes(spans[i].kind), `${label}: kind ${spans[i].kind}`);
    assert.ok(spans[i].until > spans[i].from);
    if (i > 0) {
      assert.equal(spans[i].from, spans[i - 1].until, `${label}: no gaps`);
      assert.ok(spans[i].kind !== spans[i - 1].kind || spans[i].horn !== spans[i - 1].horn, `${label}: equal spans merged`);
    }
    if (!spans[i].horn && i > 0 && !spans[i - 1].horn) assert.equal(spans[i].from % 7200, 0, `${label}: weather changes on the 2-hour marks`);
  }
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 52 (forecast, Gold Rush, Wandering Merchant) ===');
  const [X, Y, Z] = await Promise.all([player('p52x', 'indonesia'), player('p52y', 'malaysia'), player('p52z', 'china')]);
  try {
    await call(X, 'dev_tactics', { reset: true });
    await call(X, 'dev_map_events', { reset: true });
    for (const p of [X, Y]) await call(p, 'dev_grant', { troops: 3000, gold: 50000, items: { item_weather_horn: 1 } });

    // --- Forecast: the next 24 hours at the castle, in the Field panel and for any point on the map.
    const field = (await call(X, 'field_view', {})).field;
    checkSpans(field.forecast, 'castle');
    assert.equal(field.forecast[0].kind, field.weather, 'the first span is the weather now');
    const ev = (await call(X, 'map_events', {})).events;
    assert.deepEqual(ev.forecast.spans.map((s) => [s.kind, s.until]), field.forecast.map((s) => [s.kind, s.until]), 'the same forecast in both places');
    const far = (await call(X, 'map_events', { forecastAt: { x: 20, y: 580 } })).events.forecast;
    assert.equal(far.x, 20);
    checkSpans(far.spans, 'a far point');
    await refuse(X, 'map_events', { forecastAt: { x: 900, y: 10 } }, /point on the map/);
    await call(X, 'weather_horn', { requestId: rid(), kind: 'monsoon' });
    const horned = (await call(X, 'field_view', {})).field.forecast;
    checkSpans(horned, 'after a horn');
    assert.equal(horned[0].kind, 'monsoon');
    assert.equal(horned[0].horn, true);
    assert.ok(Math.abs(horned[0].until - (now() + 7200)) <= 5, 'the horn span ends when the horn does');
    pass(`forecast: ${field.forecast.length} spans over 24 hours (${field.forecast.map((s) => s.kind).join(', ')}); a Weather Horn shows as monsoon for 2 hours`);

    // --- Gold Rush: a meteor in the Guild Zones; strikes against its guard.
    await call(X, 'dev_map_events', { rushNow: true });
    let rush = (await call(X, 'map_events', {})).events.rush;
    assert.equal(rush.active, true);
    const r = Math.hypot(rush.x - 300, rush.y - 300);
    assert.ok(r >= 100 && r < 180, `the meteor falls in the Guild Zones (r=${r.toFixed(1)})`);
    assert.equal(rush.guard, 30000);
    assert.equal(rush.strikesLeft, 3);
    assert.equal(rush.holder, null);
    const ov = (await call(X, 'map_view', { x: rush.x, y: rush.y, radius: 10 })).overlays.tactics.events;
    assert.ok(ov.rush && ov.rush.x === rush.x, 'the map shows the meteor');

    const weak = await call(X, 'gold_rush', { requestId: rid(), troops: { infantry: 1, ranged: 0, cavalry: 0 } });
    assert.equal(weak.result.taken, false, `1 Infantry (power ${weak.result.power}) does not beat 30,000`);
    const strongId = rid();
    const strong = await call(X, 'gold_rush', { requestId: strongId, troops: { infantry: 2000, ranged: 0, cavalry: 0 } });
    assert.equal(strong.result.taken, true, `power ${strong.result.power} beats ${strong.result.guard}`);
    assert.equal(strong.result.wounded.infantry, 200, '10% of the troops sent come home wounded');
    const replay = await call(X, 'gold_rush', { requestId: strongId, troops: { infantry: 2000, ranged: 0, cavalry: 0 } });
    assert.deepEqual(replay.result, strong.result, 'the same requestId answers again without a second strike');
    assert.equal(replay.events.rush.strikesLeft, 1);
    await refuse(X, 'gold_rush', { requestId: rid(), troops: { infantry: 10, ranged: 0, cavalry: 0 } }, /already hold/);
    rush = (await call(Y, 'map_events', {})).events.rush;
    assert.equal(rush.holder.name.length > 0, true);
    assert.equal(rush.holder.mine, false);
    assert.equal(rush.guard, strong.result.power);
    pass(`a weak strike fails; ${strong.result.power.toLocaleString()} power takes the meteor; the guard is the winning strike`);

    // The holder tires: 10 minutes later the guard is 90%. Y takes it, X hears it by push.
    await call(X, 'push_register', { token: `fcm-test-token-52x-${Date.now().toString(36)}-abcdefghijklmnop`, platform: 'android', lang: 'id' });
    await call(X, 'notify_set', { quietStart: 0, quietEnd: 0 });
    await call(X, 'dev_map_events', { holderSince: 600 });
    rush = (await call(Y, 'map_events', {})).events.rush;
    assert.equal(rush.guard, Math.round(strong.result.power * 0.9), 'the guard tires 1% a minute');
    const yTake = await call(Y, 'gold_rush', { requestId: rid(), troops: { infantry: 2000, ranged: 0, cavalry: 0 } });
    assert.equal(yTake.result.taken, true, `${yTake.result.power} vs ${yTake.result.guard}`);
    assert.equal(yTake.events.rush.holder.mine, true);
    const pl = (await call(X, 'dev_push', {})).log;
    assert.equal(pl[0].title, 'Gold Rush');
    assert.match(pl[0].body, /merebut meteor darimu/);
    assert.equal((await call(X, 'map_events', {})).events.rush.heldMinutes, 10);
    pass(`after 10 minutes the guard is 90%; Y takes the meteor; X gets "${pl[0].title}: ${pl[0].body}"`);

    // Three strikes each.
    await call(X, 'gold_rush', { requestId: rid(), troops: { infantry: 1, ranged: 0, cavalry: 0 } });
    await refuse(X, 'gold_rush', { requestId: rid(), troops: { infantry: 1, ranged: 0, cavalry: 0 } }, /No strikes left/);
    pass('three strikes per lord per meteor');

    // --- It burns out: rewards to collect.
    await call(Y, 'dev_map_events', { holderSince: 300 });
    await call(Y, 'dev_map_events', { burnOut: true });
    const gx0 = (await kingdom(X)).resources.gold;
    const evX = (await call(X, 'map_events', {})).events.rush;
    assert.deepEqual(evX.toCollect, { gold: 10 * 1500, minutes: 10, final: false, speedups60m: 0 });
    const cx = await call(X, 'gold_rush', { requestId: rid(), collect: true });
    assert.ok(cx.kingdom.resources.gold - gx0 >= 15000 && cx.kingdom.resources.gold - gx0 < 15000 + 2000, 'X gets 10 minutes of Gold (plus income)');
    await refuse(X, 'gold_rush', { requestId: rid(), collect: true }, /Nothing to collect/);
    const ky0 = await kingdom(Y);
    const cy = await call(Y, 'gold_rush', { requestId: rid(), collect: true });
    assert.equal(cy.result.minutes, 5);
    assert.equal(cy.result.final, true);
    assert.equal(cy.result.gold, 5 * 1500 + 20000);
    assert.equal((cy.kingdom.inventory.item_speedup_60m || 0) - (ky0.inventory.item_speedup_60m || 0), 2);
    await refuse(Z, 'gold_rush', { requestId: rid(), collect: true }, /did not hold/);
    await refuse(Z, 'gold_rush', { requestId: rid(), troops: { infantry: 1, ranged: 0, cavalry: 0 } }, /No meteor is burning|You do not have/);
    pass(`burnt out: X collects ${cx.result.gold.toLocaleString()} Gold for 10 minutes; Y, the last holder, ${cy.result.gold.toLocaleString()} Gold and 2 Speedups (60m); once each`);

    // --- Wandering Merchant: 4 offers for Gold, each once per visit.
    await call(X, 'dev_map_events', { merchantNow: true });
    const m = (await call(X, 'map_events', {})).events.merchant;
    assert.equal(m.open, true);
    assert.equal(m.offers.length, 4);
    assert.equal(new Set(m.offers.map((o) => o.id)).size, 4, 'four different offers');
    for (const o of m.offers) assert.ok(!/item_/.test(o.name), `offer names are readable: ${o.name}`);
    const mr = Math.hypot(m.x - 300, m.y - 300);
    assert.ok(mr >= 180 && mr < 290, `the merchant camps in the Starter Lands (r=${mr.toFixed(1)})`);
    assert.ok((await call(Y, 'map_view', { x: m.x, y: m.y, radius: 10 })).overlays.tactics.events.merchant, 'the map shows the merchant');
    const offer = m.offers[0];
    const k0 = await kingdom(X);
    const buyId = rid();
    const bought = await call(X, 'merchant_buy', { requestId: buyId, offerId: offer.id });
    assert.ok(k0.resources.gold - bought.kingdom.resources.gold >= offer.gold - 2000 && k0.resources.gold - bought.kingdom.resources.gold <= offer.gold, `${offer.gold} Gold paid`);
    for (const id of Object.keys(bought.result.items)) assert.equal((bought.kingdom.inventory[id] || 0) - (k0.inventory[id] || 0), bought.result.items[id], `${id} added`);
    assert.equal(bought.events.merchant.offers[0].bought, true);
    const again = await call(X, 'merchant_buy', { requestId: buyId, offerId: offer.id });
    assert.deepEqual(again.result, bought.result, 'the same requestId does not buy twice');
    await refuse(X, 'merchant_buy', { requestId: rid(), offerId: offer.id }, /already bought/);
    await refuse(X, 'merchant_buy', { requestId: rid(), offerId: 'm_nothing' }, /does not have that offer/);
    const poorGold = (await kingdom(Z)).resources.gold;
    const dear = m.offers.filter((o) => o.gold > poorGold + 5000)[0];
    if (dear) await refuse(Z, 'merchant_buy', { requestId: rid(), offerId: dear.id }, /You need/);
    pass(`merchant: ${m.offers.map((o) => `${o.name} for ${o.gold.toLocaleString()} Gold`).join('; ')}; each once per visit${dear ? '; too little Gold is refused' : ''}`);
  } finally {
    await call(X, 'dev_map_events', { reset: true }).catch(() => {});
    await call(X, 'dev_tactics', { reset: true }).catch(() => {});
  }
  console.log(`=== package 52 passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error(e); process.exit(1); });
