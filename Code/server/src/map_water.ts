// Package 42, third set (design §16.6, §17): repairable bridges, coastal harbours and sea routes.
//   Bridges: one before each Imperial gate. Every route through that gate crosses it. A Guild member
//     can break a bridge (a strike stronger than its guard): routes over it are 40% slower for 6 hours
//     or until someone repairs it. Repairing (Timber and Stone) gives the repairer's Guild a 15%
//     shortcut there for 12 hours. One sabotage per player every 4 hours.
//   Harbours: four on the coast. A march sent "by sea" rides to the nearest useful harbour, sails
//     round the coast at 3x speed and lands at another. The Guild holding either harbour sails 20%
//     faster; a harbour is taken by a strike (like a shrine) and held for 8 hours.
//   Monsoon winds at either harbour make the sailing part 25% faster (design: monsoon buffs Naval).
// Travel time is fixed when a march leaves, so later changes never move marches already out.

const BRIDGE_BROKEN_SEC = 6 * 3600;
const BRIDGE_SHORTCUT_SEC = 12 * 3600;
const BRIDGE_SABOTAGE_WAIT_SEC = 4 * 3600;
const BRIDGE_GUARD = 10000;
const BRIDGE_REPAIR = { timber: 5000, stone: 3000 };
const BRIDGE_RADIUS = 105;
const HARBOUR_SEC = 8 * 3600;
const HARBOUR_GUARD = 15000;
const HARBOUR_RADIUS = 285;
const SEA_LANE_RADIUS = 296;
const SEA_SPEED = 3;

interface BridgeState { status: 'broken' | 'shortcut'; guildId: string; tag: string; by: string; until: number }
interface HarbourHold { guildId: string; tag: string; guard: number; until: number; by: string }

const WATER_SIDES = ['East', 'North', 'West', 'South'];

function sidePoint(i: number, radius: number): MapPoint {
  const a = (90 * i * Math.PI) / 180;
  return { x: round1(MAP_CENTER + radius * Math.cos(a)), y: round1(MAP_CENTER + radius * Math.sin(a)) };
}

function bridgeList(): { id: string; name: string; gate: string; x: number; y: number }[] {
  return WATER_SIDES.map((s, i) => { const p = sidePoint(i, BRIDGE_RADIUS); return { id: 'bridge_' + i, name: `${s} Bridge`, gate: 'pass_inner_' + i, x: p.x, y: p.y }; });
}

function harbourList(): { id: string; name: string; x: number; y: number }[] {
  return WATER_SIDES.map((s, i) => { const p = sidePoint(i, HARBOUR_RADIUS); return { id: 'harbour_' + i, name: `${s} Harbour`, x: p.x, y: p.y }; });
}

function liveBridge(doc: TacticsDoc, id: string, now: number): BridgeState | null {
  const b = ((doc as any).bridges || {})[id] as BridgeState | undefined;
  return b && b.until > now ? b : null;
}

function liveHarbour(doc: TacticsDoc, id: string, now: number): HarbourHold | null {
  const h = ((doc as any).harbours || {})[id] as HarbourHold | undefined;
  return h && h.until > now ? h : null;
}

// The bridge a route crosses (a route passes at most one Imperial gate) and what it does to the trip.
function bridgeEffect(doc: TacticsDoc, state: KingdomState, path: MapPoint[], now: number): { factor: number; note: string } {
  const gates = passPoints().filter((p) => p.wall === 90);
  for (let i = 1; i < path.length - 1; i++) {
    const gate = gates.filter((g) => Math.abs(g.x - path[i].x) < 0.5 && Math.abs(g.y - path[i].y) < 0.5)[0];
    if (!gate) continue;
    const def = bridgeList().filter((b) => b.gate === gate.id)[0];
    const b = liveBridge(doc, def.id, now);
    if (b && b.status === 'broken') return { factor: 1.4, note: `${def.name} is broken: 40% slower` };
    if (b && state.guildId && b.guildId === state.guildId) return { factor: 0.85, note: `${def.name} shortcut: 15% faster` };
    return { factor: 1, note: '' };
  }
  return { factor: 1, note: '' };
}

// ---------------------------------------------------------------- sea routes

function atSea(p: MapPoint): boolean {
  return distance(p, { x: MAP_CENTER, y: MAP_CENTER }) >= HARBOUR_RADIUS - 1;
}

function atHarbour(p: MapPoint): number {
  const list = harbourList();
  for (let i = 0; i < list.length; i++) if (Math.abs(list[i].x - p.x) < 0.5 && Math.abs(list[i].y - p.y) < 0.5) return i;
  return -1;
}

// Points of the sea lane from harbour a to harbour b, the short way round (45 degree steps).
function seaLane(a: number, b: number): MapPoint[] {
  const steps = ((b - a + 4) % 4) * 2;
  const dir = steps <= 4 ? 1 : -1;
  const n = steps <= 4 ? steps : 8 - steps;
  const out: MapPoint[] = [sidePoint(a, HARBOUR_RADIUS)];
  for (let i = 0; i <= n; i++) out.push(sidePoint(a + (dir * i) / 2, SEA_LANE_RADIUS));
  out.push(sidePoint(b, HARBOUR_RADIUS));
  return out;
}

// The harbour-to-harbour part of a path: [first index, last index], or null for a land route.
// Marches only use two harbours as waypoints when they sail, and never start or end on one.
function seaSpan(path: MapPoint[]): { from: number; to: number; a: number; b: number } | null {
  let first = -1, last = -1;
  for (let i = 1; i < path.length - 1; i++) if (atHarbour(path[i]) >= 0) { if (first < 0) first = i; last = i; }
  if (first < 0 || last === first) return null;
  for (let i = first; i <= last; i++) if (!atSea(path[i])) return null;
  return { from: first, to: last, a: atHarbour(path[first]), b: atHarbour(path[last]) };
}

function seaSpeedOf(doc: TacticsDoc, realm: number, state: KingdomState, a: number, b: number, now: number): { speed: number; notes: string[] } {
  const list = harbourList();
  let speed = SEA_SPEED;
  const notes: string[] = [];
  const held = [a, b].map((i) => ({ i: i, h: liveHarbour(doc, list[i].id, now) })).filter((x) => x.h && state.guildId && x.h.guildId === state.guildId)[0];
  if (held) { speed *= 1.2; notes.push(`Your Guild holds the ${list[held.i].name}: 20% faster at sea`); }
  if (weatherAt(doc, realm, list[a], now) === 'monsoon' || weatherAt(doc, realm, list[b], now) === 'monsoon') { speed *= 1.25; notes.push('Monsoon winds: 25% faster at sea'); }
  return { speed: speed, notes: notes };
}

// Factor for the sea and highway parts of a route that sails.
function seaFactor(doc: TacticsDoc, realm: number, state: KingdomState, path: MapPoint[], now: number): { factor: number; notes: string[] } | null {
  const span = seaSpan(path);
  if (!span) return null;
  const s = seaSpeedOf(doc, realm, state, span.a, span.b, now);
  let total = 0, cost = 0;
  for (let i = 1; i < path.length; i++) {
    const d = distance(path[i - 1], path[i]);
    total += d;
    if (i - 1 >= span.from && i <= span.to) cost += d / s.speed;
    else cost += onHighwayPoint(path[i - 1]) && onHighwayPoint(path[i]) ? d / HIGHWAY_SPEED : d;
  }
  const list = harbourList();
  return { factor: total > 0 ? cost / total : 1, notes: [`By sea: ${list[span.a].name} to ${list[span.b].name}`].concat(s.notes) };
}

// The fastest route that sails between two harbours.
function seaRouteBetween(from: MapPoint, to: MapPoint): MapPoint[] {
  let best: MapPoint[] = [];
  let bestCost = Infinity;
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
    if (a === b) continue;
    const inLeg = routeBetween(from, sidePoint(a, HARBOUR_RADIUS));
    const lane = seaLane(a, b);
    const outLeg = routeBetween(sidePoint(b, HARBOUR_RADIUS), to);
    const cost = pathLength(inLeg) + pathLength(lane) / SEA_SPEED + pathLength(outLeg);
    if (cost < bestCost) { bestCost = cost; best = inLeg.concat(lane.slice(1)).concat(outLeg.slice(1)); }
  }
  return best;
}

// The route a march takes: by land, or by sea when the player asks for it.
function routeFor(from: MapPoint, to: MapPoint, bySea: any): MapPoint[] {
  return bySea ? seaRouteBetween(from, to) : routeBetween(from, to);
}

// Both choices for the same march, for the preview and the Harbours page.
function routeChoices(nk: nkruntime.Nakama, state: KingdomState, to: MapPoint, speed: number, now: number): { landSec: number; seaSec: number; notes: string[] } {
  const doc = readTactics(nk, realmOfState(state)).doc;
  const one = (path: MapPoint[]) => { const t = marchTactics(doc, realmOfState(state), state, path, now); return { sec: Math.max(1, Math.ceil(Math.max(1, Math.ceil(pathLength(path) / speed)) * t.factor)), notes: t.notes }; };
  const land = one(routeBetween(state.coords, to));
  const sea = one(seaRouteBetween(state.coords, to));
  return { landSec: land.sec, seaSec: sea.sec, notes: sea.notes };
}

// ---------------------------------------------------------------- views and actions

function waterOverlay(doc: TacticsDoc, state: KingdomState, now: number): any {
  return {
    bridges: bridgeList().map((d) => {
      const b = liveBridge(doc, d.id, now);
      return { id: d.id, name: d.name, x: d.x, y: d.y, status: b ? b.status : 'open', tag: b ? b.tag : '', mine: !!(b && state.guildId && b.guildId === state.guildId), until: b ? b.until : 0 };
    }),
    harbours: harbourList().map((d) => {
      const h = liveHarbour(doc, d.id, now);
      return { id: d.id, name: d.name, x: d.x, y: d.y, tag: h ? h.tag : '', mine: !!(h && state.guildId && h.guildId === state.guildId), until: h ? h.until : 0, guard: h ? h.guard : HARBOUR_GUARD };
    })
  };
}

function waterView(doc: TacticsDoc, state: KingdomState, now: number): any {
  const v = waterOverlay(doc, state, now);
  v.repairCost = BRIDGE_REPAIR;
  v.bridgeGuard = BRIDGE_GUARD;
  v.sabotageReadyAt = Number((state as any).sabotageReadyAt || 0);
  return v;
}

const rpcWaterView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  return respond(state, { water: waterView(readTactics(nk, realmOfState(state)).doc, state, nowSeconds()) });
};

// { bridgeId, action: 'sabotage' | 'repair', troops?, requestId }
const rpcBridge: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireMapUnlocked(state);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const d = bridgeList().filter((b) => b.id === String(req.bridgeId || ''))[0];
  if (!d) throw new Error('Choose one of the bridges.');
  const g = state.guildId ? loadGuild(nk, state.guildId) : null;
  if (!g) throw new Error('Join a Guild to fight over the bridges.');
  const t = readTactics(nk, realm);
  const cur = liveBridge(t.doc, d.id, now);
  let result: any;
  if (req.action === 'sabotage') {
    if (cur && cur.status === 'broken') throw new Error(`The ${d.name} is already broken.`);
    if (cur && cur.guildId === g.id) throw new Error('Your own Guild repaired this bridge.');
    const ready = Number((state as any).sabotageReadyAt || 0);
    if (ready > now) throw new Error(`Your saboteurs are ready again in ${formatDuration(ready - now)}.`);
    const s = strikeWith(state, parseMix(req.troops), now, d.name);
    (state as any).sabotageReadyAt = now + BRIDGE_SABOTAGE_WAIT_SEC;
    const broken = s.power > BRIDGE_GUARD;
    result = { action: 'sabotage', done: broken, power: s.power, guard: BRIDGE_GUARD, wounded: totalTroops(s.wounded) };
    if (broken) {
      (t.doc as any).bridges = shallowWith((t.doc as any).bridges || {}, { [d.id]: { status: 'broken', guildId: g.id, tag: g.tag, by: playerName(state), until: now + BRIDGE_BROKEN_SEC } });
      chronicleAdd(nk, realm, { key: `${d.id}_${now}`, kind: 'kingdom', text: `[${g.tag}] broke the ${d.name}.` }, now);
    }
  } else if (req.action === 'repair') {
    if (!cur || cur.status !== 'broken') throw new Error(`The ${d.name} needs no repair.`);
    if (state.resources.timber < BRIDGE_REPAIR.timber || state.resources.stone < BRIDGE_REPAIR.stone) throw new Error(`Repairs cost ${BRIDGE_REPAIR.timber.toLocaleString()} Timber and ${BRIDGE_REPAIR.stone.toLocaleString()} Stone.`);
    state.resources.timber -= BRIDGE_REPAIR.timber;
    state.resources.stone -= BRIDGE_REPAIR.stone;
    (t.doc as any).bridges = shallowWith((t.doc as any).bridges || {}, { [d.id]: { status: 'shortcut', guildId: g.id, tag: g.tag, by: playerName(state), until: now + BRIDGE_SHORTCUT_SEC } });
    result = { action: 'repair', done: true };
  } else throw new Error('Choose sabotage or repair.');
  logRequest(state, req.requestId, 'bridge', { result: result });
  commitTactics(nk, state, t.doc, t.version);
  return respond(state, { result: result, water: waterView(t.doc, state, now) });
};

// { harbourId, troops, requestId }
const rpcHarbour: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireMapUnlocked(state);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const d = harbourList().filter((h) => h.id === String(req.harbourId || ''))[0];
  if (!d) throw new Error('Choose one of the harbours.');
  const g = state.guildId ? loadGuild(nk, state.guildId) : null;
  if (!g) throw new Error('Join a Guild to take a harbour.');
  const t = readTactics(nk, realm);
  const held = liveHarbour(t.doc, d.id, now);
  if (held && held.guildId === g.id) throw new Error(`Your Guild already holds the ${d.name}.`);
  const guard = held ? held.guard : HARBOUR_GUARD;
  const s = strikeWith(state, parseMix(req.troops), now, d.name);
  const taken = s.power > guard;
  if (taken) {
    (t.doc as any).harbours = shallowWith((t.doc as any).harbours || {}, { [d.id]: { guildId: g.id, tag: g.tag, guard: s.power, until: now + HARBOUR_SEC, by: playerName(state) } });
    chronicleAdd(nk, realm, { key: `${d.id}_${now}`, kind: 'kingdom', text: `[${g.tag}] took the ${d.name}${held ? ` from [${held.tag}]` : ''}.` }, now);
  }
  const result = { taken: taken, power: s.power, guard: guard, until: taken ? now + HARBOUR_SEC : 0, wounded: totalTroops(s.wounded) };
  logRequest(state, req.requestId, 'harbour', { result: result });
  commitTactics(nk, state, t.doc, t.version);
  return respond(state, { result: result, water: waterView(t.doc, state, now) });
};
