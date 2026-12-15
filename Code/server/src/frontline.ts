// Package 54: The living front (design §17 "Redirect marches mid-way", "War Heat-Map",
// and the §11 war twist "1v1 Champion Duel").
//
// - Turn a march: a gathering or hunting march that is still on its way can change course once,
//   to another free tile of the same kind within 120 units of where it is now. It leaves the old
//   tile free and keeps walking from where it is.
// - Champion Duel: an attacker can challenge the defender's lead hero. The two heroes fight one
//   short duel before the battle; the winner's side gains 10% (attack or defense). Losing the duel
//   costs the attacker the same. Without a defending hero the challenger wins by walkover.
// - War Heat-Map: every castle battle, ambush and duel of the last 24 hours marks the map. The
//   map shows the hottest areas and the Front tab lists the latest clashes, so players find the war.

const REDIRECT_RANGE = 120;
const REDIRECT_OPTIONS = 5;
const DUEL_BONUS = 0.1;
const DUEL_SWING = 0.3; // each hero's might is rolled between 85% and 115%
const HEAT_COLLECTION = 'war_heat';
const HEAT_SEC = 24 * 3600;
const HEAT_LIMIT = 150;
const HEAT_CELL = 50;
const HEAT_FEED = 8;

interface HeatEvent { x: number; y: number; at: number; kind: string; a: string; d: string; aId: string; dId: string; winner: string; ap?: number; dp?: number; aw?: number; dw?: number; ah?: string; dh?: string; an?: string; dn?: string }

// ---------------------------------------------------------------- turn a march

function redirectFamily(m: March): string {
  return m.kind === 'hunt' ? 'monster' : 'gather';
}

function tileFitsFamily(t: MapTileDef, family: string): boolean {
  return family === 'monster' ? t.kind === 'monster' : t.kind === 'food' || t.kind === 'timber';
}

// Where the march is now, and the part of its path behind it (castle -> here).
function marchSoFar(m: March, now: number): { here: MapPoint; behind: MapPoint[]; progress: number } {
  const progress = Math.max(0, Math.min(1, (now - m.departAt) / Math.max(1, m.arriveAt - m.departAt)));
  const behind = subPath(m.path, progress);
  return { here: pointAlong(m.path, progress), behind: behind, progress: progress };
}

function redirectableMarch(state: KingdomState, marchId: string, now: number): March {
  settleMarches(state, now);
  const m = (state.marches || []).filter((x) => x.id === marchId)[0];
  if (!m) throw new Error('That march has already returned.');
  if (m.recalled || marchPhase(m, now) !== 'outbound') throw new Error('Only a march still on its way can turn.');
  if ((m as any).redirected) throw new Error('This march has already turned once.');
  return m;
}

function turnRoute(nk: nkruntime.Nakama, state: KingdomState, m: March, tile: MapTileDef, now: number): { path: MapPoint[]; travelSec: number; fullSec: number } {
  const so = marchSoFar(m, now);
  const ahead = routeBetween(so.here, tile);
  const path = so.behind.slice(0, so.behind.length - 1).concat(ahead);
  const aheadLen = pathLength(ahead);
  const baseSec = Math.max(1, Math.ceil(aheadLen / marchSpeed(m.troops)));
  const travelSec = Math.max(1, tacticalTravel(nk, state, ahead, baseSec, now).travelSec);
  // The whole path takes as long per unit as the part ahead, so the march's position, recall and
  // the walk home all follow the same timeline.
  const total = pathLength(path);
  const fullSec = Math.max(travelSec, Math.ceil(travelSec * (total / Math.max(1, aheadLen))));
  return { path: path, travelSec: travelSec, fullSec: fullSec };
}

function redirectOptions(nk: nkruntime.Nakama, state: KingdomState, m: March, now: number): any[] {
  const here = marchSoFar(m, now).here;
  const family = redirectFamily(m);
  const defs = tilesInRadius(here, REDIRECT_RANGE).filter((d) => tileFitsFamily(d, family) && d.id !== m.tileId);
  defs.sort((a, b) => distance(a, here) - distance(b, here));
  const near = defs.slice(0, 30);
  const states = readTileStates(nk, near.map((d) => d.id), realmOfState(state));
  const out: any[] = [];
  for (let i = 0; i < near.length && out.length < REDIRECT_OPTIONS; i++) {
    const s = effectiveTile(near[i], states[near[i].id] ? states[near[i].id].doc : undefined, now);
    if (s.remaining <= 0 || s.occupant) continue;
    const v = tileView(near[i], s, now);
    v.distance = Math.round(distance(near[i], here));
    v.travelSec = turnRoute(nk, state, m, near[i], now).travelSec;
    if (family === 'monster') v.win = resolveHunt(state, near[i], m.troops).victory;
    out.push(v);
  }
  return out;
}

const rpcMarchRedirect: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireMapUnlocked(state);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const m = redirectableMarch(state, String(req.marchId || ''), now);
  const here = marchSoFar(m, now).here;
  if (!req.tileId) {
    return JSON.stringify({ marchId: m.id, from: { x: Math.round(here.x), y: Math.round(here.y) }, family: redirectFamily(m), range: REDIRECT_RANGE, options: redirectOptions(nk, state, m, now) });
  }
  const tile = tileById(String(req.tileId));
  if (!tile) throw new Error('That tile does not exist.');
  if (tile.id === m.tileId) throw new Error('The march is already heading there.');
  if (!tileFitsFamily(tile, redirectFamily(m))) throw new Error(m.kind === 'hunt' ? 'A hunting march can only turn to another monster.' : 'A gathering march can only turn to another Food or Timber tile.');
  if (distance(tile, here) > REDIRECT_RANGE) throw new Error(`The march can only turn to a tile within ${REDIRECT_RANGE} of where it is now.`);
  const stored = readTileStates(nk, [tile.id], realmOfState(state))[tile.id];
  const s = effectiveTile(tile, stored ? stored.doc : undefined, now);
  if (s.occupant) throw new Error(s.occupant.userId === state.userId ? 'Your troops are already there.' : `${s.occupant.name} is already there.`);
  if (s.remaining <= 0) throw new Error(tile.kind === 'monster' ? 'This monster has been slain. Another appears here later.' : 'This tile is depleted. It regrows later.');

  // Free the old tile exactly as a recall would, using a copy so this march keeps walking.
  const oldTile = recallMarch(nk, shallowWith(m, {}), now, realmOfState(state));
  const route = turnRoute(nk, state, m, tile, now);
  const arriveAt = now + route.travelSec;
  const oldLabel = m.tileLabel;
  m.tileId = tile.id;
  m.tileLabel = `${tile.label} Lv.${tile.level}`;
  m.path = route.path;
  m.departAt = arriveAt - route.fullSec;
  m.arriveAt = arriveAt;
  (m as any).redirected = true;
  let remaining = 0;
  if (tile.kind === 'monster') {
    const hunt = resolveHunt(state, tile, m.troops);
    grantHuntTokenIfFirst(state, m, hunt);
    m.hunt = hunt;
    m.amount = 0;
    m.gatherEndAt = arriveAt;
    remaining = hunt.victory ? 0 : 1;
  } else {
    m.resource = tile.kind as GatherResource;
    m.boost = gatherBoost(state);
    m.amount = Math.min(marchCapacity(m.troops), s.remaining);
    m.gatherEndAt = arriveAt + Math.max(1, Math.ceil(m.amount / (gatherRate(m.troops, tile.level) * m.boost)));
    remaining = s.remaining - m.amount;
  }
  m.returnStartAt = m.gatherEndAt;
  m.returnFromProgress = 1;
  m.returnAt = m.gatherEndAt + route.fullSec;
  const tileDoc: TileStateDoc = {
    remaining: remaining,
    depletedAt: remaining <= 0 ? m.gatherEndAt : undefined,
    occupant: { userId: state.userId, marchId: m.id, name: playerName(state), until: m.gatherEndAt }
  };
  const result = { march: marchView(m, now), from: oldLabel };
  logRequest(state, req.requestId, 'march_redirect', result);
  commitKingdomAndTile(nk, state, tile.id, tileDoc, stored ? stored.version : '*', oldTile ? [oldTile] : []);
  return respond(state, { march: result.march, from: oldLabel, mine: myMarchesView(state, now) });
};

// ---------------------------------------------------------------- Champion Duel

function duelSide(state: KingdomState): { name: string; might: number } | null {
  const h = leadHero(state);
  if (!h) return null;
  const owned = ownedHero(state, h.heroId);
  const d = heroDef(h.heroId);
  if (!owned || !d) return null;
  return { name: heroName(h.heroId), might: heroMight(d, owned) };
}

function duelRoll(seed: string): number {
  return 1 - DUEL_SWING / 2 + ((hashString(seed) % 1000) / 1000) * DUEL_SWING;
}

// Fought when a challenge arrives at the gate. winner is 'attacker', 'defender' or '' (no duel).
function championDuel(attacker: KingdomState, defender: KingdomState, seed: string): { winner: string; line: string; attackerHero: string; defenderHero: string; attackerMight: number; defenderMight: number } {
  const a = duelSide(attacker);
  const d = duelSide(defender);
  const none = { winner: '', line: '', attackerHero: a ? a.name : '', defenderHero: d ? d.name : '', attackerMight: 0, defenderMight: 0 };
  if (!a) return shallowWith(none, { line: 'Champion Duel: you had no lead hero free to fight, so there was no duel.' });
  if (!d) return { winner: 'attacker', line: `Champion Duel: ${a.name} stood at the gate and no hero came out. The attack gains 10%.`, attackerHero: a.name, defenderHero: '', attackerMight: a.might, defenderMight: 0 };
  const aRoll = Math.round(a.might * duelRoll(seed + ':a'));
  const dRoll = Math.round(d.might * duelRoll(seed + ':d'));
  const atkWins = aRoll >= dRoll;
  const line = atkWins
    ? `Champion Duel: ${a.name} beat ${d.name} (${aRoll.toLocaleString()} to ${dRoll.toLocaleString()}). The attack gains 10%.`
    : `Champion Duel: ${d.name} beat ${a.name} (${dRoll.toLocaleString()} to ${aRoll.toLocaleString()}). The defense gains 10%.`;
  return { winner: atkWins ? 'attacker' : 'defender', line: line, attackerHero: a.name, defenderHero: d.name, attackerMight: aRoll, defenderMight: dRoll };
}

function addDuelRecord(state: KingdomState, won: boolean): void {
  const r = (state as any).duels || { won: 0, lost: 0 };
  (state as any).duels = { won: (r.won || 0) + (won ? 1 : 0), lost: (r.lost || 0) + (won ? 0 : 1) };
}

// ---------------------------------------------------------------- War Heat-Map

function heatKey(realm: number): string {
  return realmKey(realm, 'heat');
}

function readHeat(nk: nkruntime.Nakama, realm: number): { events: HeatEvent[]; version: string } {
  const o = nk.storageRead([{ collection: HEAT_COLLECTION, key: heatKey(realm), userId: SYSTEM_USER_ID }]);
  const v: any = o[0] ? o[0].value : {};
  return { events: (v.events || []) as HeatEvent[], version: o[0] ? o[0].version : '*' };
}

// Best effort: a lost mark never blocks a battle.
function recordClash(nk: nkruntime.Nakama, realm: number, ev: HeatEvent): void {
  for (let attempt = 0; attempt < 3; attempt++) {
    const h = readHeat(nk, realm);
    const list = [ev].concat(h.events.filter((e) => e.at > ev.at - HEAT_SEC)).slice(0, HEAT_LIMIT);
    try {
      nk.storageWrite([{ collection: HEAT_COLLECTION, key: heatKey(realm), userId: SYSTEM_USER_ID, value: { events: list }, version: h.version, permissionRead: 2, permissionWrite: 0 }]);
      maybeOpenMine(nk, realm, list, ev); // package 55: a busy front opens a Gem Mine
      return;
    } catch (e) {
      // someone else marked the map at the same moment: read again
    }
  }
}

function heatCells(events: HeatEvent[], now: number): { x: number; y: number; count: number }[] {
  const cells: { [k: string]: { x: number; y: number; count: number } } = {};
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.at <= now - HEAT_SEC) continue;
    const cx = Math.floor(e.x / HEAT_CELL);
    const cy = Math.floor(e.y / HEAT_CELL);
    const k = cx + '_' + cy;
    if (!cells[k]) cells[k] = { x: cx * HEAT_CELL + HEAT_CELL / 2, y: cy * HEAT_CELL + HEAT_CELL / 2, count: 0 };
    cells[k].count++;
  }
  const out: { x: number; y: number; count: number }[] = [];
  for (const k in cells) out.push(cells[k]);
  out.sort((a, b) => b.count - a.count || a.x - b.x || a.y - b.y);
  return out;
}

function warHeatOverlay(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  return { cell: HEAT_CELL, cells: heatCells(readHeat(nk, realmOfState(state)).events, now).slice(0, 12) };
}

function clashLine(e: HeatEvent): string {
  if (e.kind === 'ambush') return `${e.d}'s Ambush Camp struck ${e.a}'s march`;
  if (e.kind === 'vengeance') return `${e.a} took vengeance on ${e.d}`;
  if (e.kind === 'duel') return `${e.winner === 'attacker' ? e.a : e.d} won a Champion Duel at ${e.d}'s gate`;
  return `${e.a} attacked ${e.d}: ${e.winner === 'attacker' ? e.a : e.d} won`;
}

const rpcWarFront: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  requireMapUnlocked(state);
  const now = nowSeconds();
  const events = readHeat(nk, realmOfState(state)).events.filter((e) => e.at > now - HEAT_SEC);
  const cells = heatCells(events, now);
  const hot = cells[0] || null;
  const r = (state as any).duels || { won: 0, lost: 0 };
  return JSON.stringify({
    now: now,
    cell: HEAT_CELL,
    cells: cells.slice(0, 12),
    hottest: hot ? { x: hot.x, y: hot.y, count: hot.count, ring: RING_NAMES[ringOf(hot)] || 'Sea', distance: Math.round(distance(hot, state.coords)) } : null,
    clashes24h: events.length,
    feed: events.slice(0, HEAT_FEED).map((e) => ({ x: Math.round(e.x), y: Math.round(e.y), at: e.at, kind: e.kind, text: clashLine(e), mine: e.aId === state.userId || e.dId === state.userId })),
    duels: { won: r.won || 0, lost: r.lost || 0 },
    mines: minesViewOf(settleMines(readMines(nk, realmOfState(state)).mines, now), state, now), // package 55
    nemeses: nemesesView(state, now),
    vengeanceServed: Number((state as any).vengeanceServed || 0),
    rules: { redirectRange: REDIRECT_RANGE, duelPercent: Math.round(DUEL_BONUS * 100), hours: HEAT_SEC / 3600, vengeancePercent: Math.round(VENGEANCE_BONUS * 100), nemesisHits: NEMESIS_HITS, nemesisHours: NEMESIS_SEC / 3600, mine: spoilsRules() }
  });
};

// Local testing only: clear the heat map, or age every mark by `ageSec`.
const rpcDevWarFront: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  if (req.seed) {
    // {seed: {x, y, count}} marks `count` clashes there now, through recordClash (opens mines too)
    const n = Math.max(1, Math.min(10, Math.floor(Number(req.seed.count) || 1)));
    const now = nowSeconds();
    for (let i = 0; i < n; i++) recordClash(nk, realmOfState(state), { x: Number(req.seed.x), y: Number(req.seed.y), at: now - (n - 1 - i), kind: 'attack', a: 'Test lord', d: 'Test castle', aId: '', dId: '', winner: 'attacker' });
    return JSON.stringify({ seeded: n });
  }
  const h = readHeat(nk, realmOfState(state));
  const age = Math.max(0, Math.floor(Number(req.ageSec) || 0));
  const list = req.clear ? [] : h.events.map((e) => shallowWith(e, { at: e.at - age }));
  nk.storageWrite([{ collection: HEAT_COLLECTION, key: heatKey(realmOfState(state)), userId: SYSTEM_USER_ID, value: { events: list }, version: h.version, permissionRead: 2, permissionWrite: 0 }]);
  return JSON.stringify({ events: list.length });
};
