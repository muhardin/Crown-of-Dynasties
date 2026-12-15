// Package 52: map events from the design's map list (§17.3, §17.6) that were still missing.
//   * Weather forecast: weather regions change every 2 hours from a fixed roll, so the next 24 hours
//     are known. A Weather Horn already blown counts; a horn blown later can still change it.
//   * Gold Rush: every 4 hours a meteor falls in the Guild Zones and burns for 90 minutes. A lord takes
//     it with one strike stronger than the holder's guard (10% of the troops sent come home wounded, as
//     at a shrine). The holder's guard tires 1% a minute, down to half, so it can be won back. Each lord
//     has 3 strikes per meteor. Gold is earned for every minute held; whoever holds it when it burns out
//     also gets a bonus. Rewards are collected after the meteor burns out.
//   * Wandering Merchant: every 6 hours a merchant camps in the Starter Lands for 2 hours with 4 offers
//     for Gold. Each lord can buy each offer once per visit.

const MAP_EVENTS_COLLECTION = 'map_events';
const RUSH_PERIOD_SEC = 4 * 3600;
const RUSH_BURN_SEC = 90 * 60;
const RUSH_STRIKES = 3;
const RUSH_GOLD_PER_MIN = 1500;
const RUSH_FINAL_BONUS = { gold: 20000, items: { item_speedup_60m: 2 } as { [id: string]: number } };
const RUSH_START_GUARD = 30000; // the meteor's own heat before anyone holds it
const RUSH_GUARD_TIRE_PER_MIN = 0.01;
const RUSH_GUARD_FLOOR = 0.5;
const MERCHANT_PERIOD_SEC = 6 * 3600;
const MERCHANT_STAY_SEC = 2 * 3600;
const MERCHANT_OFFERS = 4;
const FORECAST_SEC = 24 * 3600;

interface MerchantOffer { id: string; items: { [id: string]: number }; gold: number }
const MERCHANT_POOL: MerchantOffer[] = [
  { id: 'm_speedup', items: { item_speedup_60m: 1 }, gold: 12000 },
  { id: 'm_food', items: { item_food_pack_1k: 5 }, gold: 3000 },
  { id: 'm_timber', items: { item_timber_pack_1k: 5 }, gold: 3000 },
  { id: 'm_stone', items: { item_stone_pack_500: 4 }, gold: 4000 },
  { id: 'm_shield', items: { item_peace_shield_4h: 1 }, gold: 20000 },
  { id: 'm_horn', items: { item_weather_horn: 1 }, gold: 15000 },
  { id: 'm_lure', items: { item_monster_lure: 1 }, gold: 10000 },
  { id: 'm_hawk', items: { item_scout_hawk: 1 }, gold: 8000 },
  { id: 'm_recall', items: { item_march_recall: 1 }, gold: 10000 }
];

interface RushHolder { userId: string; name: string; tag: string; guard: number; since: number }
interface RushDoc {
  period: number;
  until: number; // when it burns out
  holder: RushHolder | null;
  held: { [userId: string]: { name: string; sec: number } };
  strikes: { [userId: string]: number };
}
interface RushResult { period: number; endedAt: number; held: { [userId: string]: { name: string; sec: number } }; finalId: string; finalName: string; claimed: { [userId: string]: boolean } }
interface MapEventsDoc { rush: RushDoc | null; last: RushResult | null; merchantForcedUntil?: number; rushForcedPeriod?: number }

function mapEventsKey(realm: number): string {
  return realmKey(realm, 'events');
}

function readMapEvents(nk: nkruntime.Nakama, realm: number): { doc: MapEventsDoc; version: string } {
  const o = nk.storageRead([{ collection: MAP_EVENTS_COLLECTION, key: mapEventsKey(realm), userId: SYSTEM_USER_ID }]);
  const v = (o[0] ? o[0].value : {}) as any;
  return { doc: { rush: v.rush || null, last: v.last || null, merchantForcedUntil: v.merchantForcedUntil || 0, rushForcedPeriod: v.rushForcedPeriod || 0 }, version: o[0] ? o[0].version : '*' };
}

function mapEventsWrite(realm: number, doc: MapEventsDoc, version: string): nkruntime.StorageWriteRequest {
  return { collection: MAP_EVENTS_COLLECTION, key: mapEventsKey(realm), userId: SYSTEM_USER_ID, value: doc, version: version, permissionRead: 2, permissionWrite: 0 };
}

// The events document and the castle in one write: both change or neither does.
function commitMapEvents(nk: nkruntime.Nakama, state: KingdomState | null, realm: number, doc: MapEventsDoc, version: string): void {
  const writes = [mapEventsWrite(realm, doc, version)];
  if (state) writes.push(kingdomWrite(state));
  try {
    const acks = nk.storageWrite(writes);
    if (state) for (let i = 0; i < acks.length; i++) if (acks[i].collection === KINGDOM_COLLECTION) state._version = acks[i].version;
  } catch (e) {
    throw new Error('The map changed while you were sending this (another request or player got there first). Retry with the same requestId.');
  }
}

// ---------------------------------------------------------------- weather forecast

// The weather at one point for the next 24 hours, as spans of one kind ("clear", "fog", "monsoon").
// Changes come at the 2-hour marks and when a Weather Horn already blown runs out.
function weatherForecast(doc: TacticsDoc, realm: number, p: MapPoint, now: number): { from: number; until: number; kind: string; horn: boolean }[] {
  const end = now + FORECAST_SEC;
  const marks: number[] = [now, end];
  for (let t = (Math.floor(now / WEATHER_PERIOD_SEC) + 1) * WEATHER_PERIOD_SEC; t < end; t += WEATHER_PERIOD_SEC) marks.push(t);
  const r = regionOf(p);
  for (const h of doc.horns) if (h.rx === r.rx && h.ry === r.ry && h.until > now && h.until < end) marks.push(h.until);
  marks.sort((a, b) => a - b);
  const out: { from: number; until: number; kind: string; horn: boolean }[] = [];
  for (let i = 0; i + 1 < marks.length; i++) {
    const a = marks[i], b = marks[i + 1];
    if (b <= a) continue;
    const kind = weatherAt(doc, realm, p, a);
    const horn = doc.horns.some((h) => h.rx === r.rx && h.ry === r.ry && h.until > a);
    const prev = out[out.length - 1];
    if (prev && prev.kind === kind && prev.horn === horn) prev.until = b;
    else out.push({ from: a, until: b, kind: kind, horn: horn });
  }
  return out;
}

// ---------------------------------------------------------------- Gold Rush

function rushPeriodOf(now: number): number {
  return Math.floor(now / RUSH_PERIOD_SEC);
}

// Where a meteor falls: somewhere in the Guild Zones (ring 2), away from the ring walls.
function rushPoint(realm: number, period: number): MapPoint {
  const h = hash4(realm + 11, period, 52, 3);
  const angle = ((h % 3600) / 10) * (Math.PI / 180);
  const radius = 105 + ((Math.floor(h / 3600) % 60));
  return { x: round1(MAP_CENTER + radius * Math.cos(angle)), y: round1(MAP_CENTER + radius * Math.sin(angle)) };
}

function rushGuard(r: RushDoc, now: number): number {
  if (!r.holder) return RUSH_START_GUARD;
  const minutes = Math.max(0, (Math.min(now, r.until) - r.holder.since) / 60);
  return Math.round(r.holder.guard * Math.max(RUSH_GUARD_FLOOR, 1 - RUSH_GUARD_TIRE_PER_MIN * minutes));
}

function bankHolder(r: RushDoc, until: number): void {
  if (!r.holder) return;
  const sec = Math.max(0, Math.min(until, r.until) - r.holder.since);
  const prev = r.held[r.holder.userId];
  r.held[r.holder.userId] = { name: r.holder.name, sec: (prev ? prev.sec : 0) + sec };
}

// Brings the document up to date: a burnt-out meteor becomes the result to collect, and the meteor of
// the current 4 hours appears while it burns. Returns true when something changed.
function settleRush(doc: MapEventsDoc, now: number): boolean {
  let changed = false;
  if (doc.rush && now >= doc.rush.until) {
    const r = doc.rush;
    bankHolder(r, r.until);
    doc.last = { period: r.period, endedAt: r.until, held: r.held, finalId: r.holder ? r.holder.userId : '', finalName: r.holder ? r.holder.name : '', claimed: {} };
    doc.rush = null;
    changed = true;
  }
  const period = rushPeriodOf(now);
  const start = period * RUSH_PERIOD_SEC;
  const burning = now < start + RUSH_BURN_SEC || doc.rushForcedPeriod === period;
  if (!doc.rush && burning && !(doc.last && doc.last.period === period)) {
    doc.rush = { period: period, until: doc.rushForcedPeriod === period ? Math.max(now + RUSH_BURN_SEC, start + RUSH_BURN_SEC) : start + RUSH_BURN_SEC, holder: null, held: {}, strikes: {} };
    changed = true;
  }
  return changed;
}

function rushReward(res: RushResult, userId: string): { gold: number; items: { [id: string]: number }; minutes: number; final: boolean } {
  const h = res.held[userId];
  const minutes = h ? Math.floor(h.sec / 60) : 0;
  const final = res.finalId === userId;
  return { gold: minutes * RUSH_GOLD_PER_MIN + (final ? RUSH_FINAL_BONUS.gold : 0), items: final ? RUSH_FINAL_BONUS.items : {}, minutes: minutes, final: final };
}

function rushView(doc: MapEventsDoc, state: KingdomState, realm: number, now: number): any {
  const period = rushPeriodOf(now);
  const r = doc.rush;
  const next = (period + 1) * RUSH_PERIOD_SEC;
  const p = rushPoint(realm, r ? r.period : period + 1);
  const me = r && r.held[state.userId];
  let mineSec = me ? me.sec : 0;
  if (r && r.holder && r.holder.userId === state.userId) mineSec += Math.max(0, Math.min(now, r.until) - r.holder.since);
  const last = doc.last;
  const reward = last && !last.claimed[state.userId] ? rushReward(last, state.userId) : null;
  return {
    active: !!r,
    x: p.x,
    y: p.y,
    until: r ? r.until : 0,
    nextAt: r ? next : (now < period * RUSH_PERIOD_SEC + RUSH_BURN_SEC ? period * RUSH_PERIOD_SEC : next),
    holder: r && r.holder ? { name: r.holder.name, tag: r.holder.tag, since: r.holder.since, mine: r.holder.userId === state.userId } : null,
    guard: r ? rushGuard(r, now) : RUSH_START_GUARD,
    strikesLeft: r ? RUSH_STRIKES - (r.strikes[state.userId] || 0) : RUSH_STRIKES,
    heldMinutes: Math.floor(mineSec / 60),
    goldPerMinute: RUSH_GOLD_PER_MIN,
    finalBonus: { gold: RUSH_FINAL_BONUS.gold, speedups60m: RUSH_FINAL_BONUS.items.item_speedup_60m },
    toCollect: reward && (reward.gold > 0 || reward.final) ? { gold: reward.gold, minutes: reward.minutes, final: reward.final, speedups60m: reward.items.item_speedup_60m || 0 } : null,
    lastHolder: last ? last.finalName : ''
  };
}

// ---------------------------------------------------------------- Wandering Merchant

function merchantVisitOf(now: number): number {
  return Math.floor(now / MERCHANT_PERIOD_SEC);
}

function merchantOpen(doc: MapEventsDoc, now: number): boolean {
  const visit = merchantVisitOf(now);
  return now < visit * MERCHANT_PERIOD_SEC + MERCHANT_STAY_SEC || (doc.merchantForcedUntil || 0) > now;
}

function merchantPoint(realm: number, visit: number): MapPoint {
  const h = hash4(realm + 23, visit, 52, 9);
  const angle = ((h % 3600) / 10) * (Math.PI / 180);
  const radius = 195 + (Math.floor(h / 3600) % 70);
  return { x: round1(MAP_CENTER + radius * Math.cos(angle)), y: round1(MAP_CENTER + radius * Math.sin(angle)) };
}

function merchantOffers(realm: number, visit: number): MerchantOffer[] {
  const pool = MERCHANT_POOL.slice();
  const out: MerchantOffer[] = [];
  for (let i = 0; i < MERCHANT_OFFERS && pool.length; i++) {
    const k = hash4(realm + 29, visit, i, 52) % pool.length;
    out.push(pool.splice(k, 1)[0]);
  }
  return out;
}

function merchantBought(state: KingdomState, visit: number): string[] {
  const b = (state as any).merchantBuys as { visit: number; ids: string[] } | undefined;
  return b && b.visit === visit ? b.ids : [];
}

// Signature items (Weather Horn, Monster Lure, Scout Hawk, March Recall) keep their names in their own list.
function offerItemName(id: string): string {
  const n = itemName(id);
  if (n !== id) return n;
  const sig = SIGNATURE_DEFS.filter((d) => d.id === id)[0];
  return sig ? sig.name : id;
}

function merchantView(doc: MapEventsDoc, state: KingdomState, realm: number, now: number): any {
  const visit = merchantVisitOf(now);
  const open = merchantOpen(doc, now);
  const p = merchantPoint(realm, open ? visit : visit + 1);
  const bought = merchantBought(state, visit);
  const stayEnd = visit * MERCHANT_PERIOD_SEC + MERCHANT_STAY_SEC;
  return {
    open: open,
    x: p.x,
    y: p.y,
    until: open ? Math.max(stayEnd, doc.merchantForcedUntil || 0) : 0,
    nextAt: open ? (visit + 1) * MERCHANT_PERIOD_SEC : (now < stayEnd ? visit * MERCHANT_PERIOD_SEC : (visit + 1) * MERCHANT_PERIOD_SEC),
    offers: open ? merchantOffers(realm, visit).map((o) => ({
      id: o.id,
      name: Object.keys(o.items).map((k) => `${o.items[k]}× ${offerItemName(k)}`).join(', '),
      gold: o.gold,
      bought: bought.indexOf(o.id) >= 0
    })) : []
  };
}

// ---------------------------------------------------------------- views

function mapEventsOverlay(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const realm = realmOfState(state);
  const doc = readMapEvents(nk, realm).doc;
  settleRush(doc, now); // shown up to date; written on the next strike or collect
  const rush = rushView(doc, state, realm, now);
  const merchant = merchantView(doc, state, realm, now);
  return {
    rush: rush.active ? { x: rush.x, y: rush.y, until: rush.until, holder: rush.holder ? (rush.holder.tag ? `[${rush.holder.tag}] ` : '') + rush.holder.name : '', mine: !!(rush.holder && rush.holder.mine) } : null,
    merchant: merchant.open ? { x: merchant.x, y: merchant.y, until: merchant.until } : null
  };
}

function mapEventsResponse(nk: nkruntime.Nakama, state: KingdomState, doc: MapEventsDoc, now: number, at?: MapPoint): any {
  const realm = realmOfState(state);
  const tactics = readTactics(nk, realm).doc;
  const point = at || state.coords;
  return {
    rush: rushView(doc, state, realm, now),
    merchant: merchantView(doc, state, realm, now),
    forecast: { x: point.x, y: point.y, spans: weatherForecast(tactics, realm, point, now) }
  };
}

const rpcMapEvents: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const doc = readMapEvents(nk, realmOfState(state)).doc;
  settleRush(doc, now);
  let at: MapPoint | undefined;
  if (req.forecastAt) {
    const x = Number(req.forecastAt.x), y = Number(req.forecastAt.y);
    if (!isFinite(x) || !isFinite(y) || x < 0 || y < 0 || x > 600 || y > 600) throw new Error('Choose a point on the map.');
    at = { x: x, y: y };
  }
  return respond(state, { events: mapEventsResponse(nk, state, doc, now, at) });
};

// A replayed request answers with what it did then and the events as they stand now.
function replayWithEvents(nk: nkruntime.Nakama, state: KingdomState, logged: RequestLogEntry): string {
  const out = JSON.parse(replayResponse(state, logged));
  const now = nowSeconds();
  const doc = readMapEvents(nk, realmOfState(state)).doc;
  settleRush(doc, now);
  out.events = mapEventsResponse(nk, state, doc, now);
  return JSON.stringify(out);
}

// Strike the meteor ({troops}) or collect what the last one earned ({collect: true}).
const rpcGoldRush: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayWithEvents(nk, state, logged);
  requireMapUnlocked(state);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const ev = readMapEvents(nk, realm);
  const doc = ev.doc;
  settleRush(doc, now);
  let result: any;
  let lostBy: { userId: string } | null = null;
  if (req.collect) {
    const last = doc.last;
    if (!last || last.claimed[state.userId]) throw new Error('Nothing to collect from the last Gold Rush.');
    const rw = rushReward(last, state.userId);
    if (rw.gold <= 0 && !rw.final) throw new Error('You did not hold the last meteor.');
    last.claimed[state.userId] = true;
    state.resources.gold += rw.gold;
    if (Object.keys(rw.items).length) addItems(state, rw.items);
    result = { collected: true, gold: rw.gold, minutes: rw.minutes, final: rw.final, items: rw.items };
  } else {
    const r = doc.rush;
    if (!r) throw new Error('No meteor is burning now. The next Gold Rush starts at the next 4-hour mark.');
    if (r.holder && r.holder.userId === state.userId) throw new Error('You already hold the meteor.');
    const used = r.strikes[state.userId] || 0;
    if (used >= RUSH_STRIKES) throw new Error(`No strikes left on this meteor (${RUSH_STRIKES} each).`);
    const guard = rushGuard(r, now);
    const s = strikeWith(state, parseMix(req.troops), now, 'Gold Rush meteor');
    r.strikes[state.userId] = used + 1;
    const g = state.guildId ? loadGuild(nk, state.guildId) : null;
    if (s.power > guard) {
      const before = r.holder;
      bankHolder(r, now);
      if (before) lostBy = { userId: before.userId };
      r.holder = { userId: state.userId, name: playerName(state), tag: g ? g.tag : '', guard: s.power, since: now };
      result = { taken: true, power: s.power, guard: guard, from: before ? before.name : '', wounded: s.wounded };
    } else result = { taken: false, power: s.power, guard: guard, wounded: s.wounded };
  }
  logRequest(state, req.requestId, 'gold_rush', { result: result });
  commitMapEvents(nk, state, realm, doc, ev.version);
  if (lostBy) pushNotifySafe(nk, logger, ctx.env, lostBy.userId, 'events', 'meteor_lost', { name: playerName(state) }, now);
  return respond(state, { result: result, events: mapEventsResponse(nk, state, doc, now) });
};

const rpcMerchantBuy: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayWithEvents(nk, state, logged);
  requireMapUnlocked(state);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const doc = readMapEvents(nk, realm).doc;
  if (!merchantOpen(doc, now)) throw new Error('The Wandering Merchant has moved on. The next visit starts at the next 6-hour mark.');
  const visit = merchantVisitOf(now);
  const offer = merchantOffers(realm, visit).filter((o) => o.id === req.offerId)[0];
  if (!offer) throw new Error('The merchant does not have that offer on this visit.');
  const bought = merchantBought(state, visit);
  if (bought.indexOf(offer.id) >= 0) throw new Error('You already bought that offer on this visit.');
  if (state.resources.gold < offer.gold) throw new Error(`You need ${offer.gold.toLocaleString()} Gold.`);
  state.resources.gold -= offer.gold;
  addItems(state, offer.items);
  (state as any).merchantBuys = { visit: visit, ids: bought.concat([offer.id]) };
  const result = { bought: offer.id, gold: offer.gold, items: offer.items };
  logRequest(state, req.requestId, 'merchant_buy', { result: result });
  saveKingdom(nk, state.userId, state);
  return respond(state, { result: result, events: mapEventsResponse(nk, state, doc, now) });
};

// Local dev only: make the meteor or the merchant appear now, burn the meteor out, or set its guard.
const rpcDevMapEvents: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Dev tools are off.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const ev = readMapEvents(nk, realm);
  const doc = ev.doc;
  if (req.reset) { doc.rush = null; doc.last = null; doc.rushForcedPeriod = 0; doc.merchantForcedUntil = 0; }
  if (req.rushNow) {
    doc.rushForcedPeriod = rushPeriodOf(now);
    if (doc.last && doc.last.period === doc.rushForcedPeriod) doc.last = null;
  }
  settleRush(doc, now);
  if (req.burnOut && doc.rush) {
    // The meteor burns out now: the holder banks the time held so far, then it becomes the result.
    doc.rush.until = now;
    doc.rushForcedPeriod = 0;
    settleRush(doc, now + 1);
  }
  if (req.holderSince && doc.rush && doc.rush.holder) doc.rush.holder.since = now - Number(req.holderSince);
  if (req.merchantNow) doc.merchantForcedUntil = now + MERCHANT_STAY_SEC;
  commitMapEvents(nk, null, realm, doc, ev.version);
  return JSON.stringify({ ok: true, rushPoint: rushPoint(realm, rushPeriodOf(now)), events: mapEventsResponse(nk, state, doc, now) });
};
