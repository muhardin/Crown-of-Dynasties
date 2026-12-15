// Package 58: a living map (design §17 "Complete Interactive Map Features").
//   Burn and cooldown  a castle that falls smokes on the map for 1 hour; every castle shows its shield
//                      or protection timer.
//   Hero and flag      each march on the map carries its lead hero and its nation.
//   Guild territory    every 50×50 area where a Guild has the most castles (at least 2) is that Guild's
//                      territory, drawn in the Guild Leader's nation colours (Dynamic Cultural Territory
//                      Style). Recomputed at most every 10 minutes. With the GM switch `territory`, a
//                      lord whose castle stands in their own Guild's territory defends with +5%.
//   Territory timelapse  one frame of the borders a day, the last 10 days, for the Kingdom Chronicle.
//   Live clash HUD     castle battles of the last 5 minutes, with both sides' power, heroes and losses.
//   Trophy statue      the reigning King's castle carries a statue on the map.

const TERRITORY_CELL = 50;
const TERRITORY_MIN = 2;
const TERRITORY_REFRESH_SEC = 600;
const TERRITORY_FRAMES = 10;
const TERRITORY_GUILD_LIMIT = 300;
const TERRITORY_DEFENSE_PCT = 5;
const BURN_SEC = 3600;
const LIVE_CLASH_SEC = 300;

interface TerritoryCell { x: number; y: number; guildId: string; tag: string; nation: string; castles: number }
interface TerritoryFrame { day: number; at: number; cells: { x: number; y: number; tag: string; nation: string }[] }
interface TerritoryDoc { computedAt: number; cells: TerritoryCell[]; frames: TerritoryFrame[] }

function territoryCellOf(p: MapPoint): { x: number; y: number } {
  return { x: Math.floor(p.x / TERRITORY_CELL) * TERRITORY_CELL, y: Math.floor(p.y / TERRITORY_CELL) * TERRITORY_CELL };
}

function readTerritory(nk: nkruntime.Nakama, realm: number): { doc: TerritoryDoc; version: string } {
  const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: realmKey(realm, 'territory'), userId: SYSTEM_USER_ID }]);
  const v = (o[0] ? o[0].value : {}) as any;
  return { doc: { computedAt: v.computedAt || 0, cells: v.cells || [], frames: v.frames || [] }, version: o[0] ? o[0].version : '*' };
}

function readInChunks(nk: nkruntime.Nakama, collection: string, keys: string[], userIdOf: (k: string) => string): nkruntime.StorageObject[] {
  const out: nkruntime.StorageObject[] = [];
  for (let i = 0; i < keys.length; i += 100) {
    const part = keys.slice(i, i + 100);
    const objs = nk.storageRead(part.map((k) => ({ collection: collection, key: k, userId: userIdOf(k) })));
    for (let j = 0; j < objs.length; j++) out.push(objs[j]);
  }
  return out;
}

function computeTerritory(nk: nkruntime.Nakama, realm: number): TerritoryCell[] {
  const guildIds = realmGuildIds(nk, realm).slice(0, TERRITORY_GUILD_LIMIT);
  const guilds = readInChunks(nk, GUILD_COLLECTION, guildIds, () => SYSTEM_USER_ID).map((o) => o.value as Guild).filter((g) => g && g.members && g.members.length > 0);
  const owner: { [userId: string]: Guild } = {};
  const ids: string[] = [];
  for (const g of guilds) for (const m of g.members) { owner[m.userId] = g; ids.push(m.userId); }
  const castles = readInChunks(nk, CASTLE_COLLECTION, ids, () => SYSTEM_USER_ID).map((o) => o.value as WorldTile);
  const leaderNation: { [guildId: string]: string } = {};
  const counts: { [cell: string]: { [guildId: string]: number } } = {};
  for (const t of castles) {
    if (!t || !t.ownerUserId || realmOfTile(t) !== realm) continue;
    const g = owner[t.ownerUserId];
    if (!g) continue;
    if (g.leaderId === t.ownerUserId) leaderNation[g.id] = t.nation || '';
    const c = territoryCellOf(t);
    const k = `${c.x}_${c.y}`;
    const row = counts[k] || {};
    row[g.id] = (row[g.id] || 0) + 1;
    counts[k] = row;
  }
  const byId: { [id: string]: Guild } = {};
  for (const g of guilds) byId[g.id] = g;
  const cells: TerritoryCell[] = [];
  for (const k in counts) {
    const row = counts[k];
    let best = '', bestN = 0, tie = false;
    for (const gid in row) {
      if (row[gid] > bestN) { best = gid; bestN = row[gid]; tie = false; }
      else if (row[gid] === bestN) tie = true;
    }
    if (!best || tie || bestN < TERRITORY_MIN) continue;
    const parts = k.split('_');
    const g = byId[best];
    cells.push({ x: Number(parts[0]), y: Number(parts[1]), guildId: best, tag: g.tag, nation: leaderNation[best] || '', castles: bestN });
  }
  cells.sort((a, b) => a.y - b.y || a.x - b.x);
  return cells;
}

function realmOfTile(t: WorldTile): number {
  const r = Number((t as any).realm || 1);
  return r > 0 ? r : 1;
}

// The Kingdom's borders, recomputed when older than 10 minutes (or when forced), with today's frame.
function territoryOf(nk: nkruntime.Nakama, realm: number, now: number, force?: boolean): TerritoryDoc {
  const cur = readTerritory(nk, realm);
  if (!force && cur.doc.computedAt + TERRITORY_REFRESH_SEC > now) return cur.doc;
  const cells = computeTerritory(nk, realm);
  const day = Math.floor(now / 86400);
  const frame: TerritoryFrame = { day: day, at: now, cells: cells.map((c) => ({ x: c.x, y: c.y, tag: c.tag, nation: c.nation })) };
  const frames = cur.doc.frames.filter((f) => f.day !== day).concat([frame]).sort((a, b) => a.day - b.day).slice(-TERRITORY_FRAMES);
  const next: TerritoryDoc = { computedAt: now, cells: cells, frames: frames };
  try {
    nk.storageWrite([{ collection: EVENTS_COLLECTION, key: realmKey(realm, 'territory'), userId: SYSTEM_USER_ID, value: next, version: cur.version, permissionRead: 0, permissionWrite: 0 }]);
  } catch (_e) { /* another request computed it at the same moment */ }
  return next;
}

function territoryOverlay(nk: nkruntime.Nakama, state: KingdomState, center: MapPoint, radius: number, now: number): any {
  const doc = territoryOf(nk, realmOfState(state), now);
  const reach = radius + TERRITORY_CELL;
  return {
    size: TERRITORY_CELL,
    cells: doc.cells.filter((c) => Math.abs(c.x + TERRITORY_CELL / 2 - center.x) <= reach && Math.abs(c.y + TERRITORY_CELL / 2 - center.y) <= reach)
      .map((c) => ({ x: c.x, y: c.y, tag: c.tag, nation: c.nation, castles: c.castles, mine: !!state.guildId && c.guildId === state.guildId })),
    bonus: expansionOn(state, 'territory') ? `Castles inside their own Guild's territory defend with +${TERRITORY_DEFENSE_PCT}%.` : ''
  };
}

function territoryTimelapse(nk: nkruntime.Nakama, realm: number, now: number): any {
  const doc = territoryOf(nk, realm, now);
  return { size: TERRITORY_CELL, frames: doc.frames };
}

// Copied onto the castle when it loads (from syncExpansionFlags), so the defense can read it.
function syncTerritory(nk: nkruntime.Nakama, state: KingdomState): void {
  if (!expansionOn(state, 'territory') || !state.guildId || !state.coords) { (state as any).territory = null; return; }
  const c = territoryCellOf(state.coords);
  const cell = territoryOf(nk, realmOfState(state), nowSeconds()).cells.filter((x) => x.x === c.x && x.y === c.y)[0];
  (state as any).territory = cell && cell.guildId === state.guildId ? { tag: cell.tag, nation: cell.nation, pct: TERRITORY_DEFENSE_PCT } : null;
}

function territoryPercent(state: KingdomState): number {
  const t = (state as any).territory as { pct: number } | null;
  return t ? t.pct : 0;
}

// ---------------------------------------------------------------- burn and shield timers

function protectedUntilOf(state: KingdomState, now: number): number {
  const p = protectionOf(state, now);
  return Math.max(shieldUntil(state), p.beginnerUntil || 0, p.postDefeatUntil || 0);
}

// Called when a castle falls: smoke for an hour and the new protection timer on the map.
function markCastleAftermath(nk: nkruntime.Nakama, state: KingdomState, at: number): void {
  for (let attempt = 0; attempt < 3; attempt++) {
    const objs = nk.storageRead([{ collection: CASTLE_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID }]);
    if (!objs.length) return;
    const t = shallowWith(objs[0].value, { burnUntil: at + BURN_SEC, shieldUntil: protectedUntilOf(state, at) });
    try {
      nk.storageWrite([{ collection: CASTLE_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID, value: t, version: objs[0].version, permissionRead: 2, permissionWrite: 0 }]);
      return;
    } catch (_e) { /* read again */ }
  }
}

function castleLifeView(c: any, now: number, kingId: string): any {
  return {
    burningUntil: c.burnUntil && c.burnUntil > now ? c.burnUntil : 0,
    shieldUntil: c.shieldUntil && c.shieldUntil > now ? c.shieldUntil : 0,
    statue: !!kingId && c.ownerUserId === kingId ? 'king' : ''
  };
}

// ---------------------------------------------------------------- live clashes

function liveClashes(nk: nkruntime.Nakama, realm: number, center: MapPoint, radius: number, now: number): any[] {
  const events = readHeat(nk, realm).events as any[];
  return events.filter((e) => e.kind === 'attack' && e.at > now - LIVE_CLASH_SEC && Math.abs(e.x - center.x) <= radius + 5 && Math.abs(e.y - center.y) <= radius + 5)
    .slice(0, 10)
    .map((e) => ({
      x: e.x, y: e.y, at: e.at, winner: e.winner, attacker: e.a, defender: e.d,
      attackPower: e.ap || 0, defensePower: e.dp || 0, attackerLossPercent: e.aw || 0, defenderLossPercent: e.dw || 0,
      attackerHero: e.ah || '', defenderHero: e.dh || '', attackerNation: e.an || '', defenderNation: e.dn || ''
    }));
}

function heroNameOf(state: KingdomState): string {
  const h = leadHero(state);
  const d = h ? heroDef(h.heroId) : null;
  return d ? d.name : '';
}

// Dev only: recompute the borders now, or move the stored frames back by whole days.
const rpcDevTerritory: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const req = parsePayload(payload);
  const state = requireKingdom(ctx, nk);
  const realm = realmOfState(state);
  const now = nowSeconds();
  if (req.placeAt) {
    // Move the caller's castle to the first free spot near a Starter Lands point of its own Kingdom.
    const want = { x: Math.floor(Number(req.placeAt.x)), y: Math.floor(Number(req.placeAt.y)) };
    let placed: MapPoint | null = null;
    for (let r = 0; r <= 24 && !placed; r += 6) {
      for (let dx = -r; dx <= r && !placed; dx += 6) for (let dy = -r; dy <= r && !placed; dy += 6) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const p = { x: want.x + dx, y: want.y + dy };
        if (ringOf(p) !== 3) continue;
        if (state.coords && p.x === state.coords.x && p.y === state.coords.y) { placed = p; break; }
        if (claimCastleSpotChecked(nk, p, state.userId, realm)) { releaseCastleCell(nk, p, state.userId, realm); placed = p; }
      }
    }
    if (!placed) throw new Error('No free spot there.');
    moveCastleToRealm(nk, state, realm, placed);
    saveKingdom(nk, state.userId, state);
    return JSON.stringify({ coords: state.coords });
  }
  if (req.shiftDays) {
    const cur = readTerritory(nk, realm);
    const s = Math.floor(Number(req.shiftDays));
    const frames = cur.doc.frames.map((f) => ({ day: f.day - s, at: f.at - s * 86400, cells: f.cells }));
    nk.storageWrite([{ collection: EVENTS_COLLECTION, key: realmKey(realm, 'territory'), userId: SYSTEM_USER_ID, value: { computedAt: 0, cells: cur.doc.cells, frames: frames }, version: cur.version, permissionRead: 0, permissionWrite: 0 }]);
  }
  const doc = territoryOf(nk, realm, now, !!req.recompute || !!req.shiftDays);
  return JSON.stringify({ cells: doc.cells, frames: doc.frames.length });
};
