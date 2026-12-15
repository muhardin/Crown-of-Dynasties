// Package 55: Gather Orders, Battlefield Gem Mines, Nemesis and Vengeance.
//
// - Gather Orders: put a standing order on a gathering march. When it gets home it goes out again
//   with the same troops, to the same tile or, when that one is taken or empty, to the nearest free
//   tile of the same kind within ORDER_SEARCH of the castle, up to ORDER_RUNS_MAX more times. Orders
//   are free for every lord: one, two from Castle Lv.10. An order goes out when the map is opened
//   (or the order list is), and a march that came home while you were away leaves from the moment it
//   got home, up to ORDER_BACKDATE_SEC back, so gathering keeps going while you sleep.
// - Battlefield Gem Mines: the third clash in one 50×50 area of the War Heat-Map within 24 hours
//   opens a Gem Mine there for MINE_SEC. Lords strike it from their castle (MINE_STRIKES each, 10% of
//   the troops sent are wounded) to take it; the holder earns 1 Gem every MINE_GEM_SEC held (up to
//   MINE_GEM_CAP each), and whoever holds it when it closes gets MINE_FINAL_GEMS more. Gems are
//   collected after the mine closes. A busy front draws other lords in.
// - Nemesis and Vengeance: a lord who attacks your castle NEMESIS_HITS times within NEMESIS_SEC
//   becomes your Nemesis. Your own attack on a Nemesis gains VENGEANCE_BONUS; a win settles it.

const ORDER_RUNS_MAX = 5;
const ORDER_BACKDATE_SEC = 12 * 3600;
const ORDER_SEARCH = 150;

const SPOILS_COLLECTION = 'war_spoils';
const MINE_CLASHES = 3;
const MINE_SEC = 6 * 3600;
const MINE_COOLDOWN_SEC = 12 * 3600; // one mine per area per 12 hours
const MINE_OPEN_MAX = 3;
const MINE_KEEP_SEC = 48 * 3600; // closed mines stay collectable this long
const MINE_GUARD = 15000; // the mine's own guard before anyone holds it
const MINE_GUARD_TIRE_PER_MIN = 0.01;
const MINE_GUARD_FLOOR = 0.5;
const MINE_STRIKES = 3;
const MINE_GEM_SEC = 300;
const MINE_GEM_CAP = 60;
const MINE_FINAL_GEMS = 10;

const NEMESIS_HITS = 2;
const NEMESIS_SEC = 72 * 3600;
const VENGEANCE_BONUS = 0.15;
const FOES_MAX = 10;

// ---------------------------------------------------------------- Gather Orders

interface GatherOrder {
  id: string;
  marchId: string;
  tileId: string;
  tileLabel: string;
  resource: string;
  troops: MarchTroops;
  runsLeft: number; // sends still to come
  runsDone: number; // marches back home under this order
  gathered: number;
  readyAt: number; // 0 while its march is out; else when it got home
  stopping: boolean; // its march was called home: the order ends when it arrives
  note: string;
  made: number;
}

function ordersOf(state: KingdomState): GatherOrder[] {
  return ((state as any).gatherOrders || []) as GatherOrder[];
}

function orderSlots(state: KingdomState): number {
  return state.buildings.castle.level >= 10 ? 2 : 1;
}

// Called by settleMarches for each march that got home under an order.
function noteOrderReturn(state: KingdomState, m: March): void {
  const id = (m as any).orderId;
  const list = ordersOf(state).slice();
  let i = -1;
  for (let k = 0; k < list.length; k++) if (list[k].id === id) i = k;
  if (i < 0) return;
  const o = shallowWith(list[i], {}) as GatherOrder;
  o.runsDone += 1;
  o.gathered += m.amount;
  o.tileId = m.tileId; // a turned march carries the order to its new tile
  o.tileLabel = m.tileLabel;
  const ended = m.recalled || o.stopping ? 'you called the march home' : o.runsLeft <= 0 ? '' : null;
  if (ended !== null) {
    list.splice(i, 1);
    addMail(state, { category: 'report', title: `Gather order finished: ${o.tileLabel}`, body: `${o.runsDone} march${o.runsDone === 1 ? '' : 'es'} brought home ${o.gathered.toLocaleString()} ${o.resource}${ended ? ` (it stopped because ${ended})` : ''}.` }, m.returnAt);
  } else {
    o.readyAt = m.returnAt;
    o.note = '';
    list[i] = o;
  }
  (state as any).gatherOrders = list;
}

function orderView(state: KingdomState, o: GatherOrder, now: number): any {
  const m = (state.marches || []).filter((x) => x.id === o.marchId)[0];
  return {
    id: o.id, marchId: o.marchId, tileId: o.tileId, tileLabel: o.tileLabel, resource: o.resource, troops: o.troops, troopCount: totalTroops(o.troops),
    runsLeft: o.runsLeft, runsDone: o.runsDone, gathered: o.gathered,
    status: o.readyAt ? 'waiting' : 'out', phase: m ? marchPhase(m, now) : '', returnAt: m ? m.returnAt : 0,
    stopping: o.stopping || !!(m && m.recalled), note: o.note
  };
}

function ordersView(state: KingdomState, now: number): any {
  return {
    orders: ordersOf(state).map((o) => orderView(state, o, now)),
    slots: orderSlots(state),
    rules: { runsMax: ORDER_RUNS_MAX, searchRange: ORDER_SEARCH, backdateHours: ORDER_BACKDATE_SEC / 3600, secondSlotCastle: 10 }
  };
}

// The order's own tile first, then the nearest free tiles of its kind near the castle.
function orderTileCandidates(state: KingdomState, o: GatherOrder, skip: string[]): string[] {
  const near = tilesInRadius(state.coords, ORDER_SEARCH)
    .filter((t) => t.kind === o.resource && t.id !== o.tileId)
    .sort((a, b) => distance(a, state.coords) - distance(b, state.coords) || (a.id < b.id ? -1 : 1))
    .map((t) => t.id);
  return [o.tileId].concat(near).filter((id) => skip.indexOf(id) < 0);
}

function pickOrderTile(nk: nkruntime.Nakama, state: KingdomState, o: GatherOrder, skip: string[], now: number): string {
  const ids = orderTileCandidates(state, o, skip).slice(0, 40);
  const stored = readTileStates(nk, ids, realmOfState(state));
  for (let i = 0; i < ids.length; i++) {
    const def = tileById(ids[i]);
    if (!def) continue;
    const s = effectiveTile(def, stored[ids[i]] ? stored[ids[i]].doc : undefined, now);
    if (!s.occupant && s.remaining > 0) return ids[i];
  }
  return '';
}

function hasTroops(state: KingdomState, t: MarchTroops): boolean {
  return t.infantry <= state.troops.infantry && t.ranged <= state.troops.ranged && t.cavalry <= state.troops.cavalry;
}

// Sends every order whose march is home. Returns the tile writes for commitKingdomAndTile; the
// caller saves the kingdom. One send per order per call: a send that is already home by now comes
// back on the next settle and goes out again on the next call.
function runGatherOrders(nk: nkruntime.Nakama, state: KingdomState, now: number): { tileId: string; doc: TileStateDoc; version: string }[] {
  const list = ordersOf(state).slice();
  if (!list.some((o) => o.readyAt > 0)) return [];
  const writes: { tileId: string; doc: TileStateDoc; version: string }[] = [];
  for (let i = 0; i < list.length; i++) {
    const o = shallowWith(list[i], {}) as GatherOrder;
    list[i] = o;
    if (!o.readyAt) continue;
    if (marchesInUse(state) >= marchSlots(state)) { o.note = 'Waiting for a free march slot.'; continue; }
    if (!hasTroops(state, o.troops)) { o.note = `Waiting for ${totalTroops(o.troops).toLocaleString()} troops to be home.`; continue; }
    const firstTile = o.tileId;
    const tileId = pickOrderTile(nk, state, o, writes.map((w) => w.tileId), now);
    if (!tileId) { o.note = `No free ${o.resource} tile within ${ORDER_SEARCH} of your castle. The order waits.`; continue; }
    let plan: MarchPlan;
    try {
      plan = planMarch(nk, state, tileId, o.troops, now);
    } catch (e) {
      o.note = (e as Error).message;
      continue;
    }
    const depart = Math.max(o.readyAt, now - ORDER_BACKDATE_SEC);
    const march: March = {
      id: nk.uuidv4(),
      userId: state.userId,
      ownerName: playerName(state),
      nation: state.nation || '',
      tileId: plan.tile.id,
      tileLabel: `${plan.tile.label} Lv.${plan.tile.level}`,
      resource: plan.tile.kind as GatherResource,
      troops: o.troops,
      path: plan.path,
      departAt: depart,
      arriveAt: depart + plan.travelSec,
      gatherEndAt: depart + plan.travelSec + plan.gatherSec,
      returnStartAt: depart + plan.travelSec + plan.gatherSec,
      returnFromProgress: 1,
      returnAt: depart + plan.totalSec,
      amount: plan.amount,
      boost: gatherBoost(state),
      recalled: false,
      kind: 'gather',
      hunt: null
    };
    (march as any).orderId = o.id;
    state.troops.infantry -= o.troops.infantry;
    state.troops.ranged -= o.troops.ranged;
    state.troops.cavalry -= o.troops.cavalry;
    state.marches = (state.marches || []).concat([march]);
    const remaining = plan.tileState.remaining - plan.amount;
    writes.push({
      tileId: plan.tile.id,
      doc: { remaining: remaining, depletedAt: remaining <= 0 ? march.gatherEndAt : undefined, occupant: { userId: state.userId, marchId: march.id, name: playerName(state), until: march.gatherEndAt } },
      version: plan.tileVersion
    });
    o.runsLeft -= 1;
    o.marchId = march.id;
    o.tileId = march.tileId;
    o.tileLabel = march.tileLabel;
    o.readyAt = 0;
    o.note = tileId === firstTile ? '' : `Sent to ${march.tileLabel}: the first tile was taken or empty.`;
  }
  (state as any).gatherOrders = list;
  return writes;
}

// gather_order: {} lists orders (and sends those ready); {marchId, runs, requestId} puts an order
// on a gathering march; {cancel: orderId, requestId} ends one (its march still comes home).
const rpcGatherOrder: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireMapUnlocked(state);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  let result: any = null;
  if (req.cancel) {
    const list = ordersOf(state);
    const o = list.filter((x) => x.id === req.cancel)[0];
    if (!o) throw new Error('That gather order has already ended.');
    (state as any).gatherOrders = list.filter((x) => x.id !== o.id);
    state.marches = (state.marches || []).map((m) => ((m as any).orderId === o.id ? shallowWith(m, { orderId: '' }) : m));
    result = { cancelled: o.id };
  } else if (req.marchId) {
    const m = (state.marches || []).filter((x) => x.id === req.marchId)[0];
    if (!m) throw new Error('That march is not out.');
    if (m.kind === 'hunt') throw new Error('Gather orders are for gathering marches.');
    const phase = marchPhase(m, now);
    if (m.recalled || (phase !== 'outbound' && phase !== 'gathering')) throw new Error('Only a march on its way out or gathering can take an order.');
    if ((m as any).orderId && ordersOf(state).some((o) => o.id === (m as any).orderId)) throw new Error('This march already has an order.');
    if (ordersOf(state).length >= orderSlots(state)) throw new Error(orderSlots(state) === 1 ? 'You have 1 gather order. A second opens at Castle Lv.10.' : `All ${orderSlots(state)} gather orders are in use.`);
    const runs = Math.max(1, Math.min(ORDER_RUNS_MAX, Math.floor(Number(req.runs) || ORDER_RUNS_MAX)));
    const o: GatherOrder = { id: nk.uuidv4(), marchId: m.id, tileId: m.tileId, tileLabel: m.tileLabel, resource: m.resource, troops: m.troops, runsLeft: runs, runsDone: 0, gathered: 0, readyAt: 0, stopping: false, note: '', made: now };
    (state as any).gatherOrders = ordersOf(state).concat([o]);
    state.marches = (state.marches || []).map((x) => (x.id === m.id ? shallowWith(x, { orderId: o.id }) : x));
    result = { order: orderView(state, o, now) };
  }
  const writes = runGatherOrders(nk, state, now);
  const view = ordersView(state, now);
  if (result) {
    logRequest(state, req.requestId, 'gather_order', result);
    commitKingdomAndTile(nk, state, null, null, '*', writes);
    return respond(state, shallowWith(result, view));
  }
  if (writes.length) commitKingdomAndTile(nk, state, null, null, '*', writes);
  return respond(state, shallowWith(view, { mine: myMarchesView(state, now) }));
};

// ---------------------------------------------------------------- Battlefield Gem Mines

interface MineHolder { userId: string; name: string; tag: string; guard: number; since: number }
interface GemMine {
  id: string;
  cell: string;
  x: number;
  y: number;
  openedAt: number;
  endsAt: number;
  holder: MineHolder | null;
  held: { [userId: string]: { name: string; sec: number } };
  strikes: { [userId: string]: number };
  claimed: { [userId: string]: boolean };
  closed: boolean;
  finalId: string;
  finalName: string;
}

function spoilsKey(realm: number): string {
  return realmKey(realm, 'mines');
}

function readMines(nk: nkruntime.Nakama, realm: number): { mines: GemMine[]; version: string } {
  const o = nk.storageRead([{ collection: SPOILS_COLLECTION, key: spoilsKey(realm), userId: SYSTEM_USER_ID }]);
  const v: any = o[0] ? o[0].value : {};
  return { mines: ((v.mines || []) as GemMine[]).map((m) => shallowWith(m, {}) as GemMine), version: o[0] ? o[0].version : '*' };
}

function minesWrite(realm: number, mines: GemMine[], version: string): nkruntime.StorageWriteRequest {
  return { collection: SPOILS_COLLECTION, key: spoilsKey(realm), userId: SYSTEM_USER_ID, value: { mines: mines }, version: version, permissionRead: 2, permissionWrite: 0 };
}

function bankMine(m: GemMine, until: number): void {
  if (!m.holder) return;
  const sec = Math.max(0, Math.min(until, m.endsAt) - m.holder.since);
  const prev = m.held[m.holder.userId];
  const held = shallowWith(m.held, {});
  held[m.holder.userId] = { name: m.holder.name, sec: (prev ? prev.sec : 0) + sec };
  m.held = held;
}

// Closes mines that ran out and drops the old ones. Returns the list to keep.
function settleMines(mines: GemMine[], now: number): GemMine[] {
  const out: GemMine[] = [];
  for (let i = 0; i < mines.length; i++) {
    const m = mines[i];
    if (m.endsAt < now - MINE_KEEP_SEC) continue;
    if (!m.closed && now >= m.endsAt) {
      bankMine(m, m.endsAt);
      m.finalId = m.holder ? m.holder.userId : '';
      m.finalName = m.holder ? m.holder.name : '';
      m.holder = null;
      m.closed = true;
    }
    out.push(m);
  }
  return out;
}

function mineGuard(m: GemMine, now: number): number {
  if (!m.holder) return MINE_GUARD;
  const minutes = Math.max(0, (Math.min(now, m.endsAt) - m.holder.since) / 60);
  return Math.round(m.holder.guard * Math.max(MINE_GUARD_FLOOR, 1 - MINE_GUARD_TIRE_PER_MIN * minutes));
}

function mineReward(m: GemMine, userId: string, now: number): { minutes: number; gems: number; final: boolean } {
  const h = m.held[userId];
  let sec = h ? h.sec : 0;
  if (!m.closed && m.holder && m.holder.userId === userId) sec += Math.max(0, Math.min(now, m.endsAt) - m.holder.since);
  const final = m.closed ? m.finalId === userId : false;
  return { minutes: Math.floor(sec / 60), gems: Math.min(MINE_GEM_CAP, Math.floor(sec / MINE_GEM_SEC)) + (final ? MINE_FINAL_GEMS : 0), final: final };
}

// Called after a clash is marked: the MINE_CLASHES-th clash in one area within a day opens a mine there.
function maybeOpenMine(nk: nkruntime.Nakama, realm: number, events: HeatEvent[], ev: HeatEvent): void {
  const cx = Math.floor(ev.x / HEAT_CELL);
  const cy = Math.floor(ev.y / HEAT_CELL);
  let count = 0;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.at > ev.at - HEAT_SEC && Math.floor(e.x / HEAT_CELL) === cx && Math.floor(e.y / HEAT_CELL) === cy) count++;
  }
  if (count < MINE_CLASHES) return;
  const cell = cx + '_' + cy;
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = readMines(nk, realm);
    const mines = settleMines(r.mines, ev.at);
    if (mines.some((m) => m.cell === cell && m.openedAt > ev.at - MINE_COOLDOWN_SEC)) return;
    if (mines.filter((m) => !m.closed).length >= MINE_OPEN_MAX) return;
    mines.push({ id: `mine_${cell}_${ev.at}`, cell: cell, x: cx * HEAT_CELL + HEAT_CELL / 2, y: cy * HEAT_CELL + HEAT_CELL / 2, openedAt: ev.at, endsAt: ev.at + MINE_SEC, holder: null, held: {}, strikes: {}, claimed: {}, closed: false, finalId: '', finalName: '' });
    try {
      nk.storageWrite([minesWrite(realm, mines, r.version)]);
      return;
    } catch (e) {
      // another clash opened or changed a mine at the same moment: read again
    }
  }
}

function mineView(m: GemMine, state: KingdomState, now: number): any {
  const rw = mineReward(m, state.userId, now);
  return {
    id: m.id, x: m.x, y: m.y, openedAt: m.openedAt, endsAt: m.endsAt, open: !m.closed && now < m.endsAt,
    holderName: m.holder ? m.holder.name : '', holderTag: m.holder ? m.holder.tag : '', mineHeld: !!(m.holder && m.holder.userId === state.userId),
    guard: m.closed ? 0 : mineGuard(m, now), strikesLeft: MINE_STRIKES - (m.strikes[state.userId] || 0),
    myMinutes: rw.minutes, myGems: rw.gems, final: rw.final, finalName: m.finalName,
    canCollect: m.closed && rw.gems > 0 && !m.claimed[state.userId], collected: !!m.claimed[state.userId],
    distance: Math.round(distance(m, state.coords))
  };
}

function minesViewOf(mines: GemMine[], state: KingdomState, now: number): any[] {
  return mines
    .filter((m) => !m.closed || (mineReward(m, state.userId, now).gems > 0 && !m.claimed[state.userId]))
    .map((m) => mineView(m, state, now))
    .sort((a, b) => (a.open === b.open ? a.endsAt - b.endsAt : a.open ? -1 : 1));
}

function warSpoilsOverlay(nk: nkruntime.Nakama, state: KingdomState, now: number): any[] {
  return settleMines(readMines(nk, realmOfState(state)).mines, now).filter((m) => !m.closed).map((m) => ({ id: m.id, x: m.x, y: m.y, endsAt: m.endsAt, holderName: m.holder ? m.holder.name : '', mine: !!(m.holder && m.holder.userId === state.userId) }));
}

function spoilsRules(): any {
  return { clashes: MINE_CLASHES, hours: MINE_SEC / 3600, strikes: MINE_STRIKES, gemMinutes: MINE_GEM_SEC / 60, gemCap: MINE_GEM_CAP, finalGems: MINE_FINAL_GEMS, startGuard: MINE_GUARD };
}

// war_spoils: {} lists mines; {mineId, troops, requestId} strikes one; {mineId, collect, requestId}
// collects the Gems from a closed one.
const rpcWarSpoils: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireMapUnlocked(state);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const r = readMines(nk, realm);
  const mines = settleMines(r.mines, now);
  if (logged) return respond(state, shallowWith(JSON.parse(logged.result), { replayed: true, mines: minesViewOf(mines, state, now), rules: spoilsRules() }));
  if (!req.mineId) return respond(state, { mines: minesViewOf(mines, state, now), rules: spoilsRules() });
  const m = mines.filter((x) => x.id === req.mineId)[0];
  if (!m) throw new Error('That Gem Mine has gone.');
  let result: any;
  let lostBy = '';
  if (req.collect) {
    if (!m.closed) throw new Error('Gems are collected when the mine closes.');
    if (m.claimed[state.userId]) throw new Error('You already collected from this mine.');
    const rw = mineReward(m, state.userId, now);
    if (rw.gems <= 0) throw new Error('You did not hold this mine long enough to earn a Gem.');
    m.claimed = shallowWith(m.claimed, {});
    m.claimed[state.userId] = true;
    state.resources.gems += rw.gems;
    econLog(state, 'gems', rw.gems, `war_spoils:${m.id}`, now);
    result = { collected: true, gems: rw.gems, minutes: rw.minutes, final: rw.final };
  } else {
    if (m.closed) throw new Error('This Gem Mine has closed.');
    if (m.holder && m.holder.userId === state.userId) throw new Error('You already hold this mine.');
    const used = m.strikes[state.userId] || 0;
    if (used >= MINE_STRIKES) throw new Error(`No strikes left on this mine (${MINE_STRIKES} each).`);
    const guard = mineGuard(m, now);
    const s = strikeWith(state, parseMix(req.troops), now, 'Battlefield Gem Mine');
    m.strikes = shallowWith(m.strikes, {});
    m.strikes[state.userId] = used + 1;
    if (s.power > guard) {
      const before = m.holder;
      bankMine(m, now);
      if (before) lostBy = before.userId;
      const g = state.guildId ? loadGuild(nk, state.guildId) : null;
      m.holder = { userId: state.userId, name: playerName(state), tag: g ? g.tag : '', guard: s.power, since: now };
      result = { taken: true, power: s.power, guard: guard, from: before ? before.name : '', wounded: s.wounded };
    } else result = { taken: false, power: s.power, guard: guard, wounded: s.wounded };
  }
  logRequest(state, req.requestId, 'war_spoils', { result: result });
  try {
    const acks = nk.storageWrite([minesWrite(realm, mines, r.version), kingdomWrite(state)]);
    for (let i = 0; i < acks.length; i++) if (acks[i].collection === KINGDOM_COLLECTION) state._version = acks[i].version;
  } catch (e) {
    throw new Error('The mine changed while you were sending this (another lord got there first). Retry with the same requestId.');
  }
  if (lostBy) pushNotifySafe(nk, logger, ctx.env, lostBy, 'events', 'meteor_lost', { name: playerName(state) }, now);
  return respond(state, { result: result, mines: minesViewOf(mines, state, now), rules: spoilsRules() });
};

// ---------------------------------------------------------------- Nemesis and Vengeance

interface Foe { name: string; x: number; y: number; hits: number[] }

function foesOf(state: KingdomState): { [userId: string]: Foe } {
  return ((state as any).foes || {}) as { [userId: string]: Foe };
}

function recentHits(f: Foe | undefined, at: number): number[] {
  return f ? (f.hits || []).filter((t) => t > at - NEMESIS_SEC && t <= at) : [];
}

function isNemesis(state: KingdomState, foeId: string, at: number): boolean {
  return recentHits(foesOf(state)[foeId], at).length >= NEMESIS_HITS;
}

// Marks an attack on `state` by `foeId`. Returns true when that attack made them a Nemesis.
function recordFoeHit(state: KingdomState, foeId: string, name: string, p: MapPoint, at: number): boolean {
  const foes = shallowWith(foesOf(state), {}) as { [userId: string]: Foe };
  const before = recentHits(foes[foeId], at);
  foes[foeId] = { name: name, x: Math.round(p.x), y: Math.round(p.y), hits: before.concat([at]) };
  const ids = Object.keys(foes).filter((k) => recentHits(foes[k], at).length > 0);
  ids.sort((a, b) => foes[b].hits[foes[b].hits.length - 1] - foes[a].hits[foes[a].hits.length - 1]);
  const kept: { [userId: string]: Foe } = {};
  for (let i = 0; i < ids.length && i < FOES_MAX; i++) kept[ids[i]] = foes[ids[i]];
  (state as any).foes = kept;
  return before.length + 1 === NEMESIS_HITS;
}

function settleVengeance(state: KingdomState, foeId: string): void {
  const foes = shallowWith(foesOf(state), {}) as { [userId: string]: Foe };
  delete foes[foeId];
  (state as any).foes = foes;
  (state as any).vengeanceServed = Number((state as any).vengeanceServed || 0) + 1;
}

function nemesesView(state: KingdomState, now: number): any[] {
  const foes = foesOf(state);
  const out: any[] = [];
  for (const id in foes) {
    const hits = recentHits(foes[id], now);
    if (hits.length < NEMESIS_HITS) continue;
    out.push({ userId: id, name: foes[id].name, x: foes[id].x, y: foes[id].y, hits: hits.length, until: hits[hits.length - NEMESIS_HITS] + NEMESIS_SEC });
  }
  out.sort((a, b) => a.until - b.until);
  return out;
}

// Local testing only: age every foe mark by `ageSec`, or clear foes and mines.
const rpcDevWarSpoils: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const realm = realmOfState(state);
  if (req.clearMines) {
    const r = readMines(nk, realm);
    nk.storageWrite([minesWrite(realm, [], r.version)]);
  }
  if (req.mineAgeSec) {
    const age = Math.floor(Number(req.mineAgeSec));
    const r = readMines(nk, realm);
    const aged = r.mines.map((m) => shallowWith(m, { openedAt: m.openedAt - age, endsAt: m.endsAt - age, holder: m.holder ? shallowWith(m.holder, { since: m.holder.since - age }) : null }) as GemMine);
    nk.storageWrite([minesWrite(realm, aged, r.version)]);
  }
  if (req.foeAgeSec) {
    const age = Math.floor(Number(req.foeAgeSec));
    const foes = foesOf(state);
    const out: { [userId: string]: Foe } = {};
    for (const id in foes) out[id] = { name: foes[id].name, x: foes[id].x, y: foes[id].y, hits: foes[id].hits.map((t) => t - age) };
    (state as any).foes = out;
    saveKingdom(nk, state.userId, state);
  }
  return JSON.stringify({ ok: true });
};
