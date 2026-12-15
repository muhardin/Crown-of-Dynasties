// Milestone B — packages 08 (three-ring Kingdom map) and 09 (marches and gathering).
//
// Map: 600 x 600 units, centre (300, 300). Rings by distance from the centre:
//   0 Central Wonder  r < 25
//   1 Imperial ring   25 <= r < 90
//   2 Guild zones     90 <= r < 180   (crossing into/out of it uses chokepoint passes)
//   3 Starter area    180 <= r < 290  (new castles are placed here)
// Beyond r = 290 is sea. Crossing the r=90 or r=180 walls is only possible through passes.
//
// Resource tiles are generated deterministically (no storage until touched). A touched tile has a
// system-owned storage object with its remaining amount and current occupant. Dispatching a march
// reserves the tile (first dispatch wins; optimistic locking makes simultaneous dispatches safe),
// so arrival never has to resolve a contest. The whole march timeline is fixed at dispatch and
// settled lazily on the owner's next request: the load is credited exactly once when it returns.

const MAP_W = 600;
const MAP_CENTER = 300;
const RING_RADII = [25, 90, 180, 290]; // outer edge of rings 0..3
const RING_NAMES = ['Central Wonder', 'Imperial Ring', 'Guild Zones', 'Starter Lands'];
const CELL = 12; // resource generation grid
const TILE_COLLECTION = 'kingdom_tiles';
const MARCH_INDEX_COLLECTION = 'kingdom_marches';
const TILE_RESPAWN_SEC = 30 * 60;
const MAX_VIEW_RADIUS = 80;
const BOOKMARK_LIMIT = 20;
const MARCH_REPORT_LIMIT = 20;

// Troop march stats: speed in map units per second, carrying capacity per troop.
const TROOP_SPEED: { [t: string]: number } = { infantry: 0.5, ranged: 0.5, cavalry: 0.75, siege: 0.3 };
const TROOP_LOAD: { [t: string]: number } = { infantry: 6, ranged: 5, cavalry: 8, siege: 12 };
const MARCH_TROOP_TYPES = ['infantry', 'ranged', 'cavalry'];

type GatherResource = 'food' | 'timber';
type TileKind = GatherResource | 'monster';

interface MapTileDef {
  id: string;
  kind: TileKind; // monsters (package 10) have capacity 1: alive or slain
  x: number;
  y: number;
  level: number;
  ring: number;
  label: string;
  capacity: number;
}

interface TileStateDoc {
  remaining: number;
  depletedAt?: number;
  occupant?: { userId: string; marchId: string; name: string; until: number } | null;
}

interface MapPoint {
  x: number;
  y: number;
}

interface MarchTroops {
  infantry: number;
  ranged: number;
  cavalry: number;
}

interface March {
  id: string;
  userId: string;
  ownerName: string;
  nation: string;
  tileId: string;
  tileLabel: string;
  resource: GatherResource;
  troops: MarchTroops;
  path: MapPoint[]; // castle -> tile (through passes)
  departAt: number;
  arriveAt: number;
  gatherEndAt: number;
  returnStartAt: number;
  returnFromProgress: number; // 1 = from the tile; < 1 = recalled while outbound
  returnAt: number;
  amount: number; // load carried home (fixed at dispatch, reduced on recall)
  recalled: boolean;
  kind?: 'gather' | 'hunt'; // missing = gather (marches saved before package 10)
  hunt?: HuntResult | null; // fixed at dispatch; applied when the march returns
  boost?: number; // gathering speed from a lantern or a Royal Mark (items_final.ts); missing = 1
}

interface MarchReport {
  marchId: string;
  tileLabel: string;
  resource: GatherResource;
  amount: number;
  recalled: boolean;
  at: number;
  kind?: 'gather' | 'hunt';
  victory?: boolean;
  wounded?: number;
  loot?: HuntLoot | null;
  // Package 15: full detail for the owner; guests see a shared report without these.
  tileId?: string;
  level?: number;
  troops?: MarchTroops;
  woundedTroops?: MarchTroops;
  toHospital?: number;
  toOverflow?: number;
  lost?: number;
  power?: number;
  monsterPower?: number;
  heroId?: string;
  shared?: boolean;
  factors?: HuntFactors; // package 17
}

interface Bookmark {
  id: string;
  x: number;
  y: number;
  label: string;
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------
function distance(a: MapPoint, b: MapPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function ringOf(p: MapPoint): number {
  const r = distance(p, { x: MAP_CENTER, y: MAP_CENTER });
  for (let i = 0; i < RING_RADII.length; i++) if (r < RING_RADII[i]) return i;
  return -1; // sea
}

// Passes through the ring walls. The Imperial wall (r=90) and the Guild-zone wall (r=180) each have
// four chokepoints, offset from each other so routes zigzag through the zones.
function passPoints(): { id: string; wall: number; x: number; y: number; label: string }[] {
  const out: { id: string; wall: number; x: number; y: number; label: string }[] = [];
  const outer = ['North-East Pass', 'North-West Pass', 'South-West Pass', 'South-East Pass'];
  const inner = ['East Gate', 'North Gate', 'West Gate', 'South Gate'];
  for (let i = 0; i < 4; i++) {
    const a1 = ((45 + 90 * i) * Math.PI) / 180;
    out.push({ id: 'pass_outer_' + i, wall: 180, x: round1(MAP_CENTER + 180 * Math.cos(a1)), y: round1(MAP_CENTER + 180 * Math.sin(a1)), label: outer[i] });
    const a2 = ((90 * i) * Math.PI) / 180;
    out.push({ id: 'pass_inner_' + i, wall: 90, x: round1(MAP_CENTER + 90 * Math.cos(a2)), y: round1(MAP_CENTER + 90 * Math.sin(a2)), label: inner[i] });
  }
  return out;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function nearestPass(wall: number, from: MapPoint, to: MapPoint): MapPoint {
  const passes = passPoints().filter((p) => p.wall === wall);
  let best = passes[0];
  let bestCost = Infinity;
  for (let i = 0; i < passes.length; i++) {
    const cost = distance(from, passes[i]) + distance(passes[i], to);
    if (cost < bestCost) {
      bestCost = cost;
      best = passes[i];
    }
  }
  return { x: best.x, y: best.y };
}

// Route between two points: straight inside a ring, through the nearest pass at each wall crossed.
// (Ring 0/1 boundary has no wall.)
function routeBetween(from: MapPoint, to: MapPoint): MapPoint[] {
  const path: MapPoint[] = [{ x: from.x, y: from.y }];
  let ring = Math.max(1, ringOf(from));
  const target = Math.max(1, ringOf(to));
  let cursor: MapPoint = from;
  while (ring !== target) {
    const wall = ring > target ? RING_RADII[ring - 1] : RING_RADII[ring];
    if (wall === 90 || wall === 180) {
      const p = nearestPass(wall, cursor, to);
      path.push(p);
      cursor = p;
    }
    ring += ring > target ? -1 : 1;
  }
  path.push({ x: to.x, y: to.y });
  return path;
}

function pathLength(path: MapPoint[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += distance(path[i - 1], path[i]);
  return total;
}

function pointAlong(path: MapPoint[], progress: number): MapPoint {
  const p = Math.max(0, Math.min(1, progress));
  const total = pathLength(path);
  let remaining = total * p;
  for (let i = 1; i < path.length; i++) {
    const seg = distance(path[i - 1], path[i]);
    if (remaining <= seg || i === path.length - 1) {
      const t = seg > 0 ? Math.min(1, remaining / seg) : 1;
      return { x: round1(path[i - 1].x + (path[i].x - path[i - 1].x) * t), y: round1(path[i - 1].y + (path[i].y - path[i - 1].y) * t) };
    }
    remaining -= seg;
  }
  return path[path.length - 1];
}

function subPath(path: MapPoint[], progress: number): MapPoint[] {
  // Points from the start up to `progress` along the path.
  const p = Math.max(0, Math.min(1, progress));
  const total = pathLength(path);
  let remaining = total * p;
  const out: MapPoint[] = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const seg = distance(path[i - 1], path[i]);
    if (remaining <= seg) {
      out.push(pointAlong(path, p));
      return out;
    }
    out.push(path[i]);
    remaining -= seg;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Deterministic tile generation
// ---------------------------------------------------------------------------
function hash2(a: number, b: number, salt: number): number {
  let h = (a * 374761393 + b * 668265263 + salt * 2147483647) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

const FOOD_LABELS = ['Rice Terraces', 'Sago Grove', 'Paddy Fields', 'Spice Garden'];
const TIMBER_LABELS = ['Teak Forest', 'Meranti Woods', 'Bamboo Thicket', 'Camphor Grove'];

function tileForCell(cx: number, cy: number): MapTileDef | null {
  return resourceForCell(cx, cy) || monsterForCell(cx, cy);
}

function resourceForCell(cx: number, cy: number): MapTileDef | null {
  const h = hash2(cx, cy, 7);
  const roll = h % 100;
  if (roll >= 34) return null;
  const kind: GatherResource = roll < 17 ? 'food' : 'timber';
  const x = cx * CELL + 2 + (hash2(cx, cy, 11) % (CELL - 4));
  const y = cy * CELL + 2 + (hash2(cx, cy, 13) % (CELL - 4));
  const ring = ringOf({ x: x, y: y });
  if (ring < 1) return null; // no gathering in the Wonder or the sea
  // Keep tiles off the wall lines so passes stay clear.
  const r = distance({ x: x, y: y }, { x: MAP_CENTER, y: MAP_CENTER });
  if (Math.abs(r - 90) < 4 || Math.abs(r - 180) < 4) return null;
  const base = ring === 3 ? 1 : ring === 2 ? 3 : 5;
  const level = base + (hash2(cx, cy, 17) % 2);
  const names = kind === 'food' ? FOOD_LABELS : TIMBER_LABELS;
  return {
    id: 't_' + cx + '_' + cy,
    kind: kind,
    x: x,
    y: y,
    level: level,
    ring: ring,
    label: names[hash2(cx, cy, 19) % names.length],
    capacity: 1500 * level
  };
}

function tileById(id: string): MapTileDef | null {
  const m = /^[tm]_(\d+)_(\d+)$/.exec(id || '');
  if (!m) return null;
  const t = tileForCell(parseInt(m[1], 10), parseInt(m[2], 10));
  return t && t.id === id ? t : null;
}

function tilesInRadius(center: MapPoint, radius: number): MapTileDef[] {
  const out: MapTileDef[] = [];
  const minCx = Math.max(0, Math.floor((center.x - radius) / CELL));
  const maxCx = Math.min(Math.floor(MAP_W / CELL) - 1, Math.floor((center.x + radius) / CELL));
  const minCy = Math.max(0, Math.floor((center.y - radius) / CELL));
  const maxCy = Math.min(Math.floor(MAP_W / CELL) - 1, Math.floor((center.y + radius) / CELL));
  for (let cx = minCx; cx <= maxCx; cx++) {
    for (let cy = minCy; cy <= maxCy; cy++) {
      const t = tileForCell(cx, cy);
      if (t && distance(t, center) <= radius) out.push(t);
    }
  }
  return out;
}

function isNearAnyTile(p: MapPoint, minDist: number): boolean {
  const near = tilesInRadius(p, minDist);
  return near.length > 0;
}

// ---------------------------------------------------------------------------
// Tile state storage
// ---------------------------------------------------------------------------
// Tile states live per Kingdom: Kingdom 1 keys are the tile ids, Kingdom N keys are `kN_<id>`.
function readTileStates(nk: nkruntime.Nakama, ids: string[], realm: number): { [id: string]: { doc: TileStateDoc; version: string } } {
  const out: { [id: string]: { doc: TileStateDoc; version: string } } = {};
  if (ids.length === 0) return out;
  const reads: nkruntime.StorageReadRequest[] = [];
  const idOf: { [key: string]: string } = {};
  for (let i = 0; i < ids.length; i++) {
    const key = realmKey(realm, ids[i]);
    idOf[key] = ids[i];
    reads.push({ collection: TILE_COLLECTION, key: key, userId: SYSTEM_USER_ID });
  }
  for (let start = 0; start < reads.length; start += 100) {
    const objs = nk.storageRead(reads.slice(start, start + 100));
    for (let i = 0; i < objs.length; i++) out[idOf[objs[i].key]] = { doc: objs[i].value as TileStateDoc, version: objs[i].version };
  }
  return out;
}

// Effective state of a tile at `now`: respawn after depletion, expire finished occupants.
function effectiveTile(def: MapTileDef, stored: TileStateDoc | undefined, now: number): TileStateDoc {
  if (!stored) return { remaining: def.capacity, occupant: null };
  const s: TileStateDoc = { remaining: stored.remaining, depletedAt: stored.depletedAt, occupant: stored.occupant || null };
  if (s.occupant && s.occupant.until <= now) s.occupant = null;
  if (s.remaining <= 0 && s.depletedAt && now >= s.depletedAt + TILE_RESPAWN_SEC && !s.occupant) {
    s.remaining = def.capacity;
    s.depletedAt = undefined;
  }
  return s;
}

function tileView(def: MapTileDef, s: TileStateDoc, now: number): any {
  return {
    id: def.id,
    kind: def.kind,
    x: def.x,
    y: def.y,
    level: def.level,
    ring: def.ring,
    label: def.label,
    capacity: def.capacity,
    remaining: s.remaining,
    depleted: s.remaining <= 0,
    respawnAt: s.remaining <= 0 && s.depletedAt ? s.depletedAt + TILE_RESPAWN_SEC : null,
    occupiedBy: s.occupant ? { userId: s.occupant.userId, name: s.occupant.name, until: s.occupant.until } : null,
    // A monster under attack still shows until the hunters arrive.
    power: def.kind === 'monster' ? monsterPower(def.level) : 0,
    alive: def.kind === 'monster' ? s.remaining > 0 || !!(s.occupant && s.occupant.until > now) : s.remaining > 0
  };
}

// ---------------------------------------------------------------------------
// Marches
// ---------------------------------------------------------------------------
function marchSlots(state: KingdomState): number {
  return state.buildings.castle.level >= 5 ? 3 : 2;
}

function marchSpeed(troops: MarchTroops): number {
  let speed = Infinity;
  for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) {
    const t = MARCH_TROOP_TYPES[i];
    if ((troops as any)[t] > 0) speed = Math.min(speed, TROOP_SPEED[t]);
  }
  return speed === Infinity ? TROOP_SPEED.infantry : speed;
}

function marchCapacity(troops: MarchTroops): number {
  let cap = 0;
  for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) {
    const t = MARCH_TROOP_TYPES[i];
    cap += (troops as any)[t] * TROOP_LOAD[t];
  }
  return cap;
}

function totalTroops(troops: MarchTroops): number {
  return troops.infantry + troops.ranged + troops.cavalry;
}

// Units gathered per second: grows with troops sent and tile level.
function gatherRate(troops: MarchTroops, level: number): number {
  return 1 + totalTroops(troops) * 0.05 * (1 + 0.1 * (level - 1));
}

function marchPhase(m: March, now: number): string {
  if (!m.recalled && now < m.arriveAt) return 'outbound';
  if (!m.recalled && now < m.gatherEndAt) return 'gathering';
  if (now < m.returnAt) return 'returning';
  return 'done';
}

function marchPosition(m: March, now: number): MapPoint {
  const phase = marchPhase(m, now);
  if (phase === 'outbound') return pointAlong(m.path, (now - m.departAt) / Math.max(1, m.arriveAt - m.departAt));
  if (phase === 'gathering') return m.path[m.path.length - 1];
  if (phase === 'returning') {
    const t = (now - m.returnStartAt) / Math.max(1, m.returnAt - m.returnStartAt);
    return pointAlong(m.path, m.returnFromProgress * (1 - t));
  }
  return m.path[0];
}

function marchView(m: March, now: number): any {
  const phase = marchPhase(m, now);
  return {
    id: m.id,
    userId: m.userId,
    ownerName: m.ownerName,
    nation: m.nation,
    tileId: m.tileId,
    tileLabel: m.tileLabel,
    resource: m.resource,
    troops: m.troops,
    troopCount: totalTroops(m.troops),
    path: m.recalled && m.returnFromProgress < 1 ? subPath(m.path, m.returnFromProgress) : m.path,
    phase: phase,
    position: marchPosition(m, now),
    departAt: m.departAt,
    arriveAt: m.arriveAt,
    gatherEndAt: m.gatherEndAt,
    returnStartAt: m.returnStartAt,
    returnFromProgress: m.returnFromProgress,
    returnAt: m.returnAt,
    amount: m.amount,
    recalled: m.recalled,
    kind: m.kind || 'gather',
    redirected: !!(m as any).redirected, // package 54: a march turns once
    ordered: !!(m as any).orderId, // package 55: a Gather Order sends it again
    heroId: (m.hunt && (m.hunt as any).heroId) || (m as any).heroId || '' // package 58: hero icon over the march
  };
}

// Credits every march that has returned home. Called from syncPassiveResources, so any request
// (including a reconnect) settles finished marches exactly once, in the same write.
function settleMarches(state: KingdomState, now: number): boolean {
  if (!state.marches || state.marches.length === 0) return false;
  let changed = false;
  const keep: March[] = [];
  for (let i = 0; i < state.marches.length; i++) {
    const m = state.marches[i];
    if (marchPhase(m, now) !== 'done') {
      keep.push(m);
      continue;
    }
    const hunt = m.kind === 'hunt' && !m.recalled && m.hunt ? m.hunt : null;
    const wounded: MarchTroops = hunt ? hunt.wounded : { infantry: 0, ranged: 0, cavalry: 0 };
    (state.resources as any)[m.resource] += m.amount;
    if (m.amount > 0) trackQuest(state, 'gather', m.amount);
    state.troops.infantry += m.troops.infantry - wounded.infantry;
    state.troops.ranged += m.troops.ranged - wounded.ranged;
    state.troops.cavalry += m.troops.cavalry - wounded.cavalry;
    const admitted = hunt ? applyHuntResult(state, hunt, now) : null;
    const hero = hunt ? leadHero(state) : null;
    // Build lists locally and assign once: storage-backed arrays in the Nakama JS runtime do not
    // keep pushes made through a freshly assigned property.
    const reports = (state.marchReports || []).slice();
    reports.unshift({
      marchId: m.id,
      tileLabel: m.tileLabel,
      resource: m.resource,
      amount: m.amount,
      recalled: m.recalled,
      at: m.returnAt,
      kind: m.kind || 'gather',
      victory: hunt ? hunt.victory : undefined,
      wounded: hunt ? totalTroops(hunt.wounded) : 0,
      loot: hunt && hunt.victory ? hunt.loot : null,
      tileId: m.tileId,
      level: hunt ? hunt.level : (tileById(m.tileId) || { level: 0 }).level,
      troops: m.troops,
      woundedTroops: wounded,
      toHospital: admitted ? totalTroops(admitted.hospital) : 0,
      toOverflow: admitted ? totalTroops(admitted.overflow) : 0,
      lost: admitted ? totalTroops(admitted.lost) : 0,
      power: hunt ? hunt.power : 0,
      monsterPower: hunt ? hunt.monsterPower : 0,
      heroId: hero ? hero.heroId : '',
      shared: false,
      factors: hunt && hunt.factors ? hunt.factors : undefined
    });
    while (reports.length > MARCH_REPORT_LIMIT) reports.pop();
    state.marchReports = reports;
    addMail(state, marchReportMail(m, hunt, admitted), m.returnAt);
    if (m.amount > 0 && state.ftue) state.ftue.firstGatherDone = true;
    if ((m as any).orderId) noteOrderReturn(state, m); // package 55: Gather Orders
    changed = true;
  }
  state.marches = keep;
  return changed;
}

function marchReportMail(m: March, hunt: HuntResult | null, admitted: { hospital: MarchTroops; overflow: MarchTroops; lost: MarchTroops } | null): { category: 'report'; title: string; body: string; reportId: string } {
  if (!hunt) {
    return { category: 'report', reportId: m.id, title: m.recalled ? `Recalled from ${m.tileLabel}` : `Gathered at ${m.tileLabel}`, body: `Your march brought home ${m.amount} ${m.resource}.` };
  }
  const parts: string[] = [hunt.victory ? `Your troops defeated the ${hunt.monster}.` : `The ${hunt.monster} drove your troops back.`];
  if (admitted) {
    const h = totalTroops(admitted.hospital), o = totalTroops(admitted.overflow), l = totalTroops(admitted.lost);
    if (h > 0) parts.push(`${h} wounded went to the Hospital.`);
    if (o > 0) parts.push(`${o} more had no Hospital bed and joined the starter recovery queue.`);
    if (l > 0) parts.push(`${l} had no Hospital bed and were lost.`);
  }
  if (hunt.victory) parts.push(`Loot: ${hunt.loot.gold} Gold, ${hunt.loot.bronze_scrap} Bronze Scrap${hunt.loot.forge_token ? ', 1 Forge Token' : ''}.`);
  return { category: 'report', reportId: m.id, title: `${hunt.victory ? 'Victory' : 'Defeat'}: ${hunt.monster} Lv.${hunt.level}`, body: parts.join(' ') };
}

function troopsAway(state: KingdomState): MarchTroops {
  const away: MarchTroops = { infantry: 0, ranged: 0, cavalry: 0 };
  const list = state.marches || [];
  for (let i = 0; i < list.length; i++) {
    away.infantry += list[i].troops.infantry;
    away.ranged += list[i].troops.ranged;
    away.cavalry += list[i].troops.cavalry;
  }
  return away;
}

function parseTroops(raw: any): MarchTroops {
  const t: MarchTroops = { infantry: 0, ranged: 0, cavalry: 0 };
  if (!raw || typeof raw !== 'object') return t;
  for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) {
    const k = MARCH_TROOP_TYPES[i];
    const v = Math.floor(Number(raw[k]) || 0);
    if (v < 0) throw new Error('Troop counts cannot be negative.');
    (t as any)[k] = v;
  }
  return t;
}

interface MarchPlan {
  tile: MapTileDef;
  path: MapPoint[];
  travelSec: number;
  capacity: number;
  amount: number;
  gatherSec: number;
  totalSec: number;
  tileState: TileStateDoc;
  tileVersion: string;
  hunt: HuntResult | null;
}

function planMarch(nk: nkruntime.Nakama, state: KingdomState, tileId: string, troops: MarchTroops, now: number, bySea?: any): MarchPlan {
  const tile = tileById(tileId);
  if (!tile) throw new Error('That tile does not exist.');
  if (totalTroops(troops) <= 0) throw new Error('Choose at least one troop to send.');
  if (troops.infantry > state.troops.infantry || troops.ranged > state.troops.ranged || troops.cavalry > state.troops.cavalry) {
    throw new Error('You do not have that many troops in the castle.');
  }
  const stored = readTileStates(nk, [tile.id], realmOfState(state))[tile.id];
  const s = effectiveTile(tile, stored ? stored.doc : undefined, now);
  const isMonster = tile.kind === 'monster';
  if (s.occupant) {
    if (isMonster) throw new Error(s.occupant.userId === state.userId ? 'Your troops are already hunting this monster.' : `${s.occupant.name} is already hunting this monster.`);
    throw new Error(s.occupant.userId === state.userId ? 'Your march is already gathering there.' : `${s.occupant.name} is already gathering this tile.`);
  }
  if (s.remaining <= 0) throw new Error(isMonster ? 'This monster has been slain. Another appears here later.' : 'This tile is depleted. It regrows later.');
  const path = routeFor(state.coords, tile, bySea);
  const travelSec = tacticalTravel(nk, state, path, Math.max(1, Math.ceil(pathLength(path) / (marchSpeed(troops) * (1 + blessingPercent(state, 'march') / 100)))), now).travelSec; // weather and outposts (package 42); blessing (package 56)
  const capacity = marchCapacity(troops);
  if (isMonster) {
    return {
      tile: tile,
      path: path,
      travelSec: travelSec,
      capacity: capacity,
      amount: 0,
      gatherSec: 0,
      totalSec: travelSec * 2,
      tileState: s,
      tileVersion: stored ? stored.version : '*',
      hunt: resolveHunt(state, tile, troops)
    };
  }
  const amount = Math.min(capacity, s.remaining);
  const gatherSec = Math.max(1, Math.ceil(amount / (gatherRate(troops, tile.level) * gatherBoost(state))));
  return {
    tile: tile,
    path: path,
    travelSec: travelSec,
    capacity: capacity,
    amount: amount,
    gatherSec: gatherSec,
    totalSec: travelSec * 2 + gatherSec,
    tileState: s,
    tileVersion: stored ? stored.version : '*',
    hunt: null
  };
}

function requireMapUnlocked(state: KingdomState): void {
  const stageId = campaignStageIdFor(state.nation);
  const f = state.ftue;
  if (f && stageId && !(f.campaign[stageId] && f.campaign[stageId].firstClear)) {
    throw new Error('Clear Campaign Chapter 1 to open the Kingdom map.');
  }
}

function playerName(state: KingdomState): string {
  return state.castleName || 'Lord';
}

// Writes the kingdom, an optional tile state and the public march index in one transaction.
function commitKingdomAndTile(nk: nkruntime.Nakama, state: KingdomState, tileId: string | null, tileDoc: TileStateDoc | null, tileVersion: string, extraTiles?: { tileId: string; doc: TileStateDoc; version: string }[], extraWrites?: nkruntime.StorageWriteRequest[]): void {
  const kVersion = state._version ? state._version : '*';
  delete state._version;
  bumpRev(state);
  const writes: nkruntime.StorageWriteRequest[] = [
    { collection: KINGDOM_COLLECTION, key: KINGDOM_KEY, userId: state.userId, value: state, version: kVersion, permissionRead: 1, permissionWrite: 0 },
    { collection: MARCH_INDEX_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID, value: { marches: publicMarchesOf(state), realm: realmOfState(state) }, permissionRead: 2, permissionWrite: 0 }
  ];
  // Package 45: Sanctuary Bell recalls several marches, so several tiles change in the same write.
  for (const t of extraTiles || []) {
    writes.push({ collection: TILE_COLLECTION, key: realmKey(realmOfState(state), t.tileId), userId: SYSTEM_USER_ID, value: t.doc, version: t.version, permissionRead: 2, permissionWrite: 0 });
  }
  for (const w of extraWrites || []) writes.push(w); // the map, a bounty's target and so on
  if (tileId && tileDoc) {
    writes.push({ collection: TILE_COLLECTION, key: realmKey(realmOfState(state), tileId), userId: SYSTEM_USER_ID, value: tileDoc, version: tileVersion, permissionRead: 2, permissionWrite: 0 });
  }
  try {
    const acks = nk.storageWrite(writes);
    for (let i = 0; i < acks.length; i++) if (acks[i].collection === KINGDOM_COLLECTION && acks[i].userId === state.userId) state._version = acks[i].version;
  } catch (e) {
    // "another request" lets clients retry automatically with the same requestId; the retry then
    // reports the real outcome (e.g. another player now holds the tile).
    throw new Error('The map changed while you were sending this (another request or player got there first). Retry with the same requestId.');
  }
}

// Marches as others may see them. Shadow Cloak (package 45) marks marches sent while it is active;
// the map hides them until 30 seconds before arrival.
function publicMarchesOf(state: KingdomState): March[] {
  const until = itemEffectUntil(state, 'shadow_cloak');
  return (state.marches || []).map((m) => {
    const out: any = until > m.departAt && !(m as any).cloaked ? shallowWith(m, { cloaked: true }) : m;
    return state.guildId && out.guildId !== state.guildId ? shallowWith(out, { guildId: state.guildId }) : out; // fog: Guildmates still see it
  });
}

function updateCastleTileInfo(nk: nkruntime.Nakama, state: KingdomState): void {
  const objs = nk.storageRead([{ collection: CASTLE_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID }]);
  if (objs.length === 0) return;
  const t = objs[0].value as WorldTile;
  const safe = protectedUntilOf(state, nowSeconds()); // package 58: the shield timer on the map
  if (t.level === state.buildings.castle.level && (t as any).might === state.might && ((t as any).shieldUntil || 0) === safe) return;
  t.level = state.buildings.castle.level;
  (t as any).might = state.might;
  (t as any).shieldUntil = safe;
  try {
    nk.storageWrite([{ collection: CASTLE_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID, value: t, version: objs[0].version, permissionRead: 2, permissionWrite: 0 }]);
  } catch (e) {
    // cosmetic info only; the next update retries
  }
}

// Castles placed before the three-ring map existed can sit in the sea; move them to the Starter Lands.
// Moves the castle to a free Starter Lands spot when it sits in the Central Wonder (old saves) or
// shares its spot with another castle (castles stacked by the old placement code).
function ensureCastleOnMap(nk: nkruntime.Nakama, state: KingdomState): boolean {
  const realm = realmOfState(state);
  if (ringOf(state.coords) >= 1 && !castleCellTakenByOther(nk, state.coords, state.userId, realm)) return false;
  if (state.marches && state.marches.length > 0) return false;
  const old = { x: state.coords.x, y: state.coords.y };
  const spot = claimStarterCastleSpot(nk, state.userId, realm);
  releaseCastleCell(nk, old, state.userId, realm);
  state.coords = { x: spot.x, y: spot.y };
  const objs = nk.storageRead([{ collection: CASTLE_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID }]);
  const tile: WorldTile = objs.length > 0
    ? (objs[0].value as WorldTile)
    : { id: `castle_${state.userId}`, type: 'castle', x: spot.x, y: spot.y, label: state.castleName, level: state.buildings.castle.level, ownerUserId: state.userId, nation: state.nation || undefined };
  tile.x = spot.x;
  tile.y = spot.y;
  (tile as any).realm = realm;
  nk.storageWrite([{ collection: CASTLE_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID, value: tile, permissionRead: 2, permissionWrite: 0 }]);
  return true;
}

// Public marches of one Kingdom (index docs without a realm are Kingdom 1).
function listPublicMarches(nk: nkruntime.Nakama, realm: number): March[] {
  // Most players have no march out, so Postgres skips them and the other Kingdoms.
  const docs = newestRecords(nk, MARCH_INDEX_COLLECTION, 5000,
    "jsonb_array_length(COALESCE(value->'marches', '[]'::jsonb)) > 0 AND GREATEST(1, COALESCE((value->>'realm')::int, 1)) = $4", [realm]);
  const out: March[] = [];
  for (let i = 0; i < docs.length; i++) {
    const list = (docs[i].value.marches || []) as March[];
    for (let j = 0; j < list.length; j++) out.push(list[j]);
  }
  return out;
}

function segmentNearCircle(path: MapPoint[], c: MapPoint, r: number): boolean {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const len2 = abx * abx + aby * aby;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((c.x - a.x) * abx + (c.y - a.y) * aby) / len2)) : 0;
    if (distance({ x: a.x + abx * t, y: a.y + aby * t }, c) <= r) return true;
  }
  return false;
}

function mapMeta(nk: nkruntime.Nakama, now: number, realm: number): any {
  return {
    width: MAP_W,
    height: MAP_W,
    center: { x: MAP_CENTER, y: MAP_CENTER },
    rings: RING_RADII.map((r, i) => ({ ring: i, name: RING_NAMES[i], outerRadius: r })),
    walls: [90, 180],
    passes: passPoints(),
    wonder: (function () { const war = readWar(nk, now, realm).war; const f = wonderForm(war); const st = wonderStatus(war, now); return { x: MAP_CENTER, y: MAP_CENTER, label: f.label, nation: f.nation, radius: RING_RADII[0], phase: st.phase, holderTag: st.holderTag, garrison: st.garrison, sanctums: sanctumsOverlay(war, now) }; })()
  };
}

function myMarchesView(state: KingdomState, now: number): any {
  const list = state.marches || [];
  return {
    slots: marchSlots(state),
    used: marchesInUse(state),
    rally: state.rally || null,
    marches: list.map((m) => marchView(m, now)),
    reports: state.marchReports || [],
    troopsHome: { infantry: state.troops.infantry, ranged: state.troops.ranged, cavalry: state.troops.cavalry },
    troopsAway: troopsAway(state),
    wounded: woundedOf(state),
    healing: state.healing || null
  };
}

function clampCoord(v: any, fallback: number): number {
  const n = Number(v);
  if (!isFinite(n)) return fallback;
  return Math.max(0, Math.min(MAP_W, n));
}

// ---------------------------------------------------------------------------
// RPCs
// ---------------------------------------------------------------------------
const rpcMapView: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireMapUnlocked(state);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const center: MapPoint = { x: clampCoord(req.x, state.coords.x), y: clampCoord(req.y, state.coords.y) };
  const radius = Math.max(5, Math.min(MAX_VIEW_RADIUS, Number(req.radius) || 40));

  settlePvpFor(nk, state, now); // arrivals at my castle and at the castles my marches reached
  const relocated = ensureCastleOnMap(nk, state);
  const settled = settleMarches(state, now);
  const campBack = settleAmbush(state, now); // package 53
  const ordered = runGatherOrders(nk, state, now); // package 55
  if (settled || relocated || campBack || ordered.length || ordersOf(state).some((o) => !!o.note)) commitKingdomAndTile(nk, state, null, null, '*', ordered);
  if (relocated && req.x === undefined) {
    center.x = state.coords.x;
    center.y = state.coords.y;
  }
  updateCastleTileInfo(nk, state);

  const defs = tilesInRadius(center, radius);
  const states = readTileStates(nk, defs.map((d) => d.id), realmOfState(state));
  const tiles = defs.map((d) => tileView(d, effectiveTile(d, states[d.id] ? states[d.id].doc : undefined, now), now));

  const reign = reignFromWar(nk, now, realmOfState(state)); // package 58: the King's statue
  const kingId = reign ? reign.kingId : '';
  const glory = gloryMapView(nk, state, now); // package 60: trophy, emperor notice, castle skins
  const castles = castleTilesNear(nk, center, radius + 2, realmOfState(state))
    .map((c) => shallowWith({ id: c.id, x: c.x, y: c.y, label: c.label, level: c.level, nation: shownNation(c.nation, (c as any).disguise, c.ownerUserId || '', state, now), bountyGold: (c as any).bounty && (c as any).bounty.until > now ? (c as any).bounty.gold : 0, ownerUserId: c.ownerUserId, might: (c as any).might || 0, mine: c.ownerUserId === state.userId, banner: castleBannerOf(c, now) }, shallowWith(castleLifeView(c, now, kingId), { skin: glory.skins[c.ownerUserId || ''] || '' })))
    .concat(kvkInvadersMapView(nk, state, now)); // package 61: teleported rival castles

  const tacticsDoc = readTactics(nk, realmOfState(state)).doc;
  const marches = listPublicMarches(nk, realmOfState(state))
    .filter((m) => m.userId !== state.userId && marchPhase(m, now) !== 'done' && segmentNearCircle(m.path, center, radius))
    .filter((m) => !(m as any).cloaked || m.arriveAt - now <= 30 || now >= m.arriveAt || watchtowerLevel(state) >= 5)
    .filter((m) => !fogHides(tacticsDoc, realmOfState(state), state, m, now)) // fog (package 42)
    .map((m) => marchView(m, now))
    .concat(pvpMapMarches(nk, state, now));

  return JSON.stringify({
    now: now,
    view: { x: center.x, y: center.y, radius: radius, ring: ringOf(center), ringName: RING_NAMES[ringOf(center)] || 'Sea' },
    map: mapMeta(nk, now, realmOfState(state)),
    home: state.coords,
    tiles: tiles,
    castles: castles,
    marches: marches,
    mine: myMarchesView(state, now),
    bookmarks: state.bookmarks || [],
    overlays: mapOverlays(nk, state),
    territory: territoryOverlay(nk, state, center, radius, now), // package 58
    clashes: liveClashes(nk, realmOfState(state), center, radius, now), // package 58
    lairs: lairsMapView(state), // package 59: Behemoth Lairs
    glory: { trophy: glory.trophy, notice: glory.notice }, // package 60
    moderator: isModerator(ctx, state),
    kingdom: kingdomView(state),
    objective: nextObjective(state)
  });
};

const rpcMapSearch: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireMapUnlocked(state);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const kind = req.kind === 'timber' || req.kind === 'food' || req.kind === 'monster' ? req.kind : null;
  const minLevel = Math.max(1, Math.floor(Number(req.minLevel) || 1));
  const maxLevel = Math.max(minLevel, Math.floor(Number(req.maxLevel) || 99));
  const from: MapPoint = { x: clampCoord(req.x, state.coords.x), y: clampCoord(req.y, state.coords.y) };
  const results: any[] = [];
  for (let radius = 30; radius <= 330 && results.length < 5; radius += 60) {
    const defs = tilesInRadius(from, radius).filter((d) => (!kind || d.kind === kind) && d.level >= minLevel && d.level <= maxLevel);
    defs.sort((a, b) => distance(a, from) - distance(b, from));
    const states = readTileStates(nk, defs.slice(0, 40).map((d) => d.id), realmOfState(state));
    results.length = 0;
    for (let i = 0; i < defs.length && i < 40 && results.length < 5; i++) {
      const s = effectiveTile(defs[i], states[defs[i].id] ? states[defs[i].id].doc : undefined, now);
      if (s.remaining > 0 && !s.occupant && (kind !== null || defs[i].kind !== 'monster')) {
        const v = tileView(defs[i], s, now);
        v.distance = Math.round(distance(defs[i], from));
        results.push(v);
      }
    }
  }
  return JSON.stringify({ from: from, kind: kind, minLevel: minLevel, maxLevel: maxLevel, results: results });
};

const rpcMarchPreview: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireMapUnlocked(state);
  const req = parsePayload(payload);
  const now = nowSeconds();
  settleMarches(state, now);
  const plan = planMarch(nk, state, req.tileId, parseTroops(req.troops), now, req.sea);
  return JSON.stringify({
    tileId: plan.tile.id,
    path: plan.path,
    distance: Math.round(pathLength(plan.path)),
    travelSec: plan.travelSec,
    routes: routeChoices(nk, state, plan.tile, marchSpeed(parseTroops(req.troops)), now), // land or sea (package 42)
    gatherSec: plan.gatherSec,
    totalSec: plan.totalSec,
    capacity: plan.capacity,
    amount: plan.amount,
    resource: plan.tile.kind,
    remaining: plan.tileState.remaining,
    slotsFree: marchSlots(state) - marchesInUse(state),
    hunt: plan.hunt ? huntPreview(plan.hunt, state) : null
  });
};

const rpcMarchDispatch: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireMapUnlocked(state);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  settleMarches(state, now);
  const active = (state.marches || []).slice();
  if (marchesInUse(state) >= marchSlots(state)) throw new Error(`All ${marchSlots(state)} march slots are in use${state.rally ? ' (one holds your Dark Citadel rally)' : ''}. Wait for a march to return or recall one.`);

  const troops = parseTroops(req.troops);
  const plan = planMarch(nk, state, req.tileId, troops, now, req.sea);
  const march: March = {
    id: nk.uuidv4(),
    userId: state.userId,
    ownerName: playerName(state),
    nation: state.nation || '',
    tileId: plan.tile.id,
    tileLabel: `${plan.tile.label} Lv.${plan.tile.level}`,
    resource: plan.tile.kind === 'monster' ? 'food' : plan.tile.kind,
    troops: troops,
    path: plan.path,
    departAt: now,
    arriveAt: now + plan.travelSec,
    gatherEndAt: now + plan.travelSec + plan.gatherSec,
    returnStartAt: now + plan.travelSec + plan.gatherSec,
    returnFromProgress: 1,
    returnAt: now + plan.totalSec,
    amount: plan.amount,
    boost: gatherBoost(state),
    recalled: false,
    kind: plan.hunt ? 'hunt' : 'gather',
    hunt: plan.hunt
  };
  const lead = leadHero(state); // package 58: the lead hero rides with the march on the map
  if (lead) (march as any).heroId = lead.heroId;
  if (plan.hunt) grantHuntTokenIfFirst(state, march, plan.hunt);
  state.troops.infantry -= troops.infantry;
  state.troops.ranged -= troops.ranged;
  state.troops.cavalry -= troops.cavalry;
  active.push(march);
  state.marches = active;
  trackQuest(state, 'march', 1);

  // A hunt reserves the monster until the hunters arrive; a victory slays it at arrival.
  const remaining = plan.hunt ? (plan.hunt.victory ? 0 : 1) : plan.tileState.remaining - plan.amount;
  const tileDoc: TileStateDoc = {
    remaining: remaining,
    depletedAt: remaining <= 0 ? march.gatherEndAt : undefined,
    occupant: { userId: state.userId, marchId: march.id, name: playerName(state), until: march.gatherEndAt }
  };
  const result = { march: marchView(march, now) };
  logRequest(state, req.requestId, 'march_dispatch', result);
  commitKingdomAndTile(nk, state, plan.tile.id, tileDoc, plan.tileVersion);
  return respond(state, { march: result.march, mine: myMarchesView(state, now) });
};

// Turns a march around now (shared by march_recall and the March Recall item). Returns the tile
// write that frees the tile or monster, or null when the tile needs no change.
function recallMarch(nk: nkruntime.Nakama, m: March, now: number, realm: number): { tileId: string; doc: TileStateDoc; version: string } | null {
  const phase = marchPhase(m, now);
  const def = tileById(m.tileId);
  const stored = readTileStates(nk, [m.tileId], realm)[m.tileId];
  let refund = 0;
  if (phase === 'outbound') {
    const progress = (now - m.departAt) / Math.max(1, m.arriveAt - m.departAt);
    m.returnFromProgress = Math.max(0, Math.min(1, progress));
    m.returnStartAt = now;
    m.returnAt = now + Math.max(1, now - m.departAt);
    refund = m.amount;
    m.amount = 0;
  } else {
    // gathering: keep what has been gathered so far, give the rest back to the tile
    const gathered = Math.min(m.amount, Math.floor(gatherRate(m.troops, def ? def.level : 1) * (m.boost || 1) * (now - m.arriveAt)));
    refund = m.amount - gathered;
    m.amount = gathered;
    m.returnFromProgress = 1;
    m.returnStartAt = now;
    m.returnAt = now + (m.arriveAt - m.departAt);
  }
  m.recalled = true;
  m.arriveAt = Math.min(m.arriveAt, now);
  m.gatherEndAt = now;
  if (m.kind === 'hunt') {
    // Recalled before the fight: no battle, no loot, no wounds; the monster is free again.
    m.hunt = null;
    if (!stored || !def) return null;
    const mine = !!(stored.doc.occupant && stored.doc.occupant.marchId === m.id);
    return mine ? { tileId: m.tileId, doc: { remaining: def.capacity, depletedAt: undefined, occupant: null }, version: stored.version } : null;
  }
  if (!stored || !def) return null;
  const doc = stored.doc;
  const remaining = doc.remaining + refund;
  const occupiedByMe = doc.occupant && doc.occupant.marchId === m.id;
  return {
    tileId: m.tileId,
    doc: { remaining: remaining, depletedAt: remaining <= 0 ? doc.depletedAt : undefined, occupant: occupiedByMe ? null : doc.occupant || null },
    version: stored.version
  };
}

const rpcMarchRecall: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  settleMarches(state, now);
  const m = (state.marches || []).filter((x) => x.id === req.marchId)[0];
  if (!m) throw new Error('That march has already returned.');
  if (marchPhase(m, now) === 'returning') throw new Error('That march is already on its way home.');
  const tile = recallMarch(nk, m, now, realmOfState(state));
  const result = { march: marchView(m, now) };
  logRequest(state, req.requestId, 'march_recall', result);
  commitKingdomAndTile(nk, state, tile ? tile.tileId : null, tile ? tile.doc : null, tile ? tile.version : '*');
  return respond(state, { march: result.march, mine: myMarchesView(state, now) });
};

const rpcBookmarkSave: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const x = Math.round(Number(req.x));
  const y = Math.round(Number(req.y));
  if (!isFinite(x) || !isFinite(y) || x < 0 || y < 0 || x > MAP_W || y > MAP_W) throw new Error('Coordinates are outside the Kingdom.');
  const label = String(req.label || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 24) || `X:${x} Y:${y}`;
  const list: Bookmark[] = (state.bookmarks || []).map((b) => ({ id: b.id, x: b.x, y: b.y, label: b.label }));
  const existing = list.filter((b) => b.x === x && b.y === y)[0];
  if (existing) {
    existing.label = label;
  } else {
    if (list.length >= BOOKMARK_LIMIT) throw new Error(`You can keep up to ${BOOKMARK_LIMIT} bookmarks. Delete one first.`);
    list.push({ id: nk.uuidv4(), x: x, y: y, label: label });
  }
  state.bookmarks = list;
  saveKingdom(nk, state.userId, state);
  return JSON.stringify({ bookmarks: state.bookmarks });
};

const rpcBookmarkDelete: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  state.bookmarks = (state.bookmarks || []).filter((b) => b.id !== req.id);
  saveKingdom(nk, state.userId, state);
  return JSON.stringify({ bookmarks: state.bookmarks });
};

// Local testing only: moves this player's march timeline (and its tile occupancy) back in time.
const rpcDevAdvanceMarches: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const sec = Math.max(0, Math.floor(Number(req.seconds) || 0));
  const list = state.marches || [];
  const tileIds = list.map((m) => m.tileId);
  const stored = readTileStates(nk, tileIds, realmOfState(state));
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    m.departAt -= sec;
    m.arriveAt -= sec;
    m.gatherEndAt -= sec;
    m.returnStartAt -= sec;
    m.returnAt -= sec;
    const s = stored[m.tileId];
    if (s && s.doc.occupant && s.doc.occupant.marchId === m.id) {
      s.doc.occupant.until -= sec;
      if (s.doc.depletedAt) s.doc.depletedAt -= sec;
      nk.storageWrite([{ collection: TILE_COLLECTION, key: realmKey(realmOfState(state), m.tileId), userId: SYSTEM_USER_ID, value: s.doc, version: s.version, permissionRead: 2, permissionWrite: 0 }]);
    }
  }
  if (state.healing) state.healing = { troops: state.healing.troops, startAt: state.healing.startAt - sec, finishAt: state.healing.finishAt - sec };
  if (state.trainingQueue) state.trainingQueue.finishAt -= sec;
  if (state.activeResearch) state.activeResearch = { researchId: state.activeResearch.researchId, finishAt: state.activeResearch.finishAt - sec };
  for (const bk in state.buildings) {
    const bs = (state.buildings as any)[bk];
    if (bs && bs.upgradeFinishAt > 0) bs.upgradeFinishAt -= sec;
  }
  shiftTimers(state, sec);
  if (state.pvpMarches) state.pvpMarches = state.pvpMarches.map((m) => (m.status === 'returning' ? shallowWith(m, { returnAt: m.returnAt - sec }) : m));
  if (state.scoutReports) state.scoutReports = state.scoutReports.map((r) => shallowWith(r, { at: r.at - sec }));
  if (state.overflow) state.overflow = state.overflow.map((e) => ({ id: e.id, troops: e.troops, addedAt: e.addedAt - sec, readyAt: e.readyAt - sec, source: e.source }));
  const now = nowSeconds();
  settleMarches(state, now);
  settleHealing(state, now);
  commitKingdomAndTile(nk, state, null, null, '*');
  return JSON.stringify({ advanced: sec, mine: myMarchesView(state, now), kingdom: kingdomView(state) });
};

// ---------------------------------------------------------------- castle cell index
// Castles keep at least CASTLE_MIN_GAP between them. A 3×3 cell can never hold two castles that
// far apart (its diagonal is 2.8), so each cell holds at most one castle, and a create-only
// write ('*') to the cell claims the spot atomically. Checking a spot reads the 5×5 block of
// cells around it (every castle closer than 5 is in that block) instead of listing every castle;
// candidates are checked in batches so even a nearly full Starter Lands answers quickly.
const CASTLE_CELL_COLLECTION = 'castle_cells';
const CASTLE_CELL = 3;
const CASTLE_MIN_GAP = 5;
const CASTLE_CELL_META = 'meta_v1';

function castleCellKey(cx: number, cy: number, realm: number): string { return realmKey(realm, `c_${cx}_${cy}`); }
function castleCellOf(p: MapPoint, realm: number): string { return castleCellKey(Math.floor(p.x / CASTLE_CELL), Math.floor(p.y / CASTLE_CELL), realm); }

// One-time index of the castles placed before the cell index existed.
function ensureCastleCells(nk: nkruntime.Nakama): void {
  if (nk.storageRead([{ collection: CASTLE_CELL_COLLECTION, key: CASTLE_CELL_META, userId: SYSTEM_USER_ID }]).length > 0) return;
  let cursor: string | undefined = undefined;
  for (let page = 0; page < 100000; page++) {
    const res: nkruntime.StorageObjectList = nk.storageList(SYSTEM_USER_ID, CASTLE_COLLECTION, 100, cursor);
    const objs = res.objects || [];
    const writes: nkruntime.StorageWriteRequest[] = [];
    for (let i = 0; i < objs.length; i++) {
      const t = objs[i].value as WorldTile;
      if (!t || typeof t.x !== 'number') continue;
      writes.push({ collection: CASTLE_CELL_COLLECTION, key: castleCellOf(t, Math.max(1, Number((t as any).realm) || 1)), userId: SYSTEM_USER_ID, value: { x: t.x, y: t.y, userId: t.ownerUserId }, permissionRead: 0, permissionWrite: 0 });
    }
    if (writes.length) nk.storageWrite(writes);
    if (!res.cursor) break;
    cursor = res.cursor;
  }
  try {
    nk.storageWrite([{ collection: CASTLE_CELL_COLLECTION, key: CASTLE_CELL_META, userId: SYSTEM_USER_ID, value: { at: nowSeconds() }, version: '*', permissionRead: 0, permissionWrite: 0 }]);
  } catch (e) {
    // another request finished the index first
  }
}

// Every cell of the index in one query (a few thousand small rows).
function allCastleCells(nk: nkruntime.Nakama, realm: number): { [key: string]: { x: number; y: number; userId: string } } {
  const prefix = realmKey(realm, 'c_');
  const rows = nk.sqlQuery('SELECT key, value::text AS value FROM storage WHERE collection = $1 AND user_id = $2 AND left(key, length($3)) = $3', [CASTLE_CELL_COLLECTION, SYSTEM_USER_ID, prefix]);
  const out: { [key: string]: { x: number; y: number; userId: string } } = {};
  for (let i = 0; i < rows.length; i++) {
    const k = String(rows[i].key);
    if (k !== CASTLE_CELL_META) out[k] = sqlJson(rows[i].value);
  }
  return out;
}

// True when p's cell is held by a different player (p's castle is stacked on someone else's).
function castleCellTakenByOther(nk: nkruntime.Nakama, p: MapPoint, userId: string, realm: number): boolean {
  const o = nk.storageRead([{ collection: CASTLE_CELL_COLLECTION, key: castleCellOf(p, realm), userId: SYSTEM_USER_ID }]);
  if (!o.length) {
    claimCastleCell(nk, p, userId, realm); // castle predates the index entry: index it now
    return false;
  }
  return (o[0].value as any).userId !== userId;
}

// How full the Starter Lands are: the share of 600 fixed sample spots where no castle may be placed.
// Opening a new Kingdom when this nears 100% belongs to package 46 (Kingdom health).
function starterLandsStatus(nk: nkruntime.Nakama, realm: number): { castles: number; fillPercent: number; nearlyFull: boolean } {
  const cells = allCastleCells(nk, realm);
  let castles = 0;
  for (const k in cells) if (ringOf(cells[k]) === 3) castles++;
  let usable = 0, blocked = 0;
  for (let i = 0; i < 600; i++) {
    const p = starterProbe(2654435761 + i * 40503, i);
    if (ringOf(p) !== 3 || isNearAnyTile(p, 4)) continue;
    usable++;
    const cx = Math.floor(p.x / CASTLE_CELL), cy = Math.floor(p.y / CASTLE_CELL);
    let clash = false;
    for (let dx = -2; dx <= 2 && !clash; dx++) for (let dy = -2; dy <= 2; dy++) {
      const c = cells[castleCellKey(cx + dx, cy + dy, realm)];
      if (c && distance(c, p) < CASTLE_MIN_GAP) { clash = true; break; }
    }
    if (clash) blocked++;
  }
  const fill = usable ? Math.round((blocked / usable) * 1000) / 10 : 0;
  return { castles: castles, fillPercent: fill, nearlyFull: fill >= 95 };
}

// Claims p's cell for userId; false if someone else got that cell first.
function claimCastleCell(nk: nkruntime.Nakama, p: MapPoint, userId: string, realm: number): boolean {
  try {
    nk.storageWrite([{ collection: CASTLE_CELL_COLLECTION, key: castleCellOf(p, realm), userId: SYSTEM_USER_ID, value: { x: p.x, y: p.y, userId: userId }, version: '*', permissionRead: 0, permissionWrite: 0 }]);
    return true;
  } catch (e) {
    const cur = nk.storageRead([{ collection: CASTLE_CELL_COLLECTION, key: castleCellOf(p, realm), userId: SYSTEM_USER_ID }]);
    return cur.length > 0 && (cur[0].value as any).userId === userId && (cur[0].value as any).x === p.x && (cur[0].value as any).y === p.y;
  }
}

// Claims p's cell, then reads the cells around it again: a sign-up running at the same moment may
// have claimed a neighbouring cell closer than CASTLE_MIN_GAP. Whoever sees such a neighbour gives
// its claim back (if both see each other, both move on), so two castles never keep spots too close.
function claimCastleSpotChecked(nk: nkruntime.Nakama, p: MapPoint, userId: string, realm: number): boolean {
  if (!claimCastleCell(nk, p, userId, realm)) return false;
  const cx = Math.floor(p.x / CASTLE_CELL), cy = Math.floor(p.y / CASTLE_CELL);
  const reads: nkruntime.StorageReadRequest[] = [];
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
    if (dx === 0 && dy === 0) continue;
    reads.push({ collection: CASTLE_CELL_COLLECTION, key: castleCellKey(cx + dx, cy + dy, realm), userId: SYSTEM_USER_ID });
  }
  const objs = nk.storageRead(reads);
  for (let i = 0; i < objs.length; i++) {
    const c = objs[i].value as { x: number; y: number; userId: string };
    if (c.userId !== userId && distance(c, p) < CASTLE_MIN_GAP) {
      releaseCastleCell(nk, p, userId, realm);
      return false;
    }
  }
  return true;
}

function releaseCastleCell(nk: nkruntime.Nakama, p: MapPoint, userId: string, realm: number): void {
  const cur = nk.storageRead([{ collection: CASTLE_CELL_COLLECTION, key: castleCellOf(p, realm), userId: SYSTEM_USER_ID }]);
  if (cur.length > 0 && (cur[0].value as any).userId === userId)
    nk.storageDelete([{ collection: CASTLE_CELL_COLLECTION, key: castleCellOf(p, realm), userId: SYSTEM_USER_ID }]);
}

// Probes Starter Lands spots in a fixed per-player order and claims the first free one. Candidates
// are checked in batches: one storage read covers the cells around a whole batch.
const STARTER_PROBES = 300; // then the full-ring scan below
const STARTER_PROBE_BATCH = 100;

// `probesOnly` is for sign-ups: when all probes are taken the Kingdom is about 99% full, and the caller opens
// the next one. Scanning the whole ring for the last gaps took seconds for each of many players joining at once.
function claimStarterCastleSpot(nk: nkruntime.Nakama, userId: string, realm: number, probesOnly?: boolean): MapPoint {
  ensureCastleCells(nk);
  const h = hashString(userId);
  for (let start = 0; start < STARTER_PROBES; start += STARTER_PROBE_BATCH) {
    const cands: MapPoint[] = [];
    for (let probe = start; probe < start + STARTER_PROBE_BATCH; probe++) {
      const p = starterProbe(h, probe);
      if (ringOf(p) === 3 && !isNearAnyTile(p, 4)) cands.push(p);
    }
    if (!cands.length) continue;
    const keys: { [k: string]: boolean } = {};
    const reads: nkruntime.StorageReadRequest[] = [];
    for (let i = 0; i < cands.length; i++) {
      const cx = Math.floor(cands[i].x / CASTLE_CELL), cy = Math.floor(cands[i].y / CASTLE_CELL);
      for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
        const k = castleCellKey(cx + dx, cy + dy, realm);
        if (keys[k]) continue;
        keys[k] = true;
        reads.push({ collection: CASTLE_CELL_COLLECTION, key: k, userId: SYSTEM_USER_ID });
      }
    }
    const near: MapPoint[] = [];
    for (let i = 0; i < reads.length; i += 500) {
      const objs = nk.storageRead(reads.slice(i, i + 500));
      for (let j = 0; j < objs.length; j++) {
        const c = objs[j].value as { x: number; y: number; userId: string };
        if (c.userId !== userId) near.push(c);
      }
    }
    for (let i = 0; i < cands.length; i++) {
      let clash = false;
      for (let j = 0; j < near.length; j++) if (distance(near[j], cands[i]) < CASTLE_MIN_GAP) { clash = true; break; }
      if (clash) continue;
      if (claimCastleSpotChecked(nk, cands[i], userId, realm)) return cands[i];
      near.push(cands[i]); // someone just took that cell: keep clear of it too
    }
  }
  // The sampled spots are taken: read the cell index once and scan the whole ring for a gap,
  // starting at the player's own angle so crowded sign-ups still spread out.
  const spot = probesOnly ? null : scanStarterLandsForGap(nk, userId, h, realm);
  if (spot) return spot;
  throw new Error('The Starter Lands are full. Please try again later.');
}

function scanStarterLandsForGap(nk: nkruntime.Nakama, userId: string, h: number, realm: number): MapPoint | null {
  const occupied: { [key: string]: MapPoint } = {};
  const cells = allCastleCells(nk, realm);
  for (const k in cells) if (cells[k].userId !== userId) occupied[k] = cells[k];
  const inner = RING_RADII[2] + 3, outer = RING_RADII[3] - 3;
  const startAngle = ((h % 3600) / 3600) * Math.PI * 2;
  // Walk outward ring by ring (radius step 2), and around each circle from the start angle.
  for (let r = inner; r <= outer; r += 2) {
    const steps = Math.ceil((2 * Math.PI * r) / 2);
    for (let k = 0; k < steps; k++) {
      const a = startAngle + (k / steps) * Math.PI * 2;
      const p = { x: Math.round(MAP_CENTER + r * Math.cos(a)), y: Math.round(MAP_CENTER + r * Math.sin(a)) };
      if (ringOf(p) !== 3 || isNearAnyTile(p, 4)) continue;
      const cx = Math.floor(p.x / CASTLE_CELL), cy = Math.floor(p.y / CASTLE_CELL);
      let clash = false;
      for (let dx = -2; dx <= 2 && !clash; dx++) for (let dy = -2; dy <= 2; dy++) {
        const c = occupied[castleCellKey(cx + dx, cy + dy, realm)];
        if (c && distance(c, p) < CASTLE_MIN_GAP) { clash = true; break; }
      }
      if (clash) continue;
      if (claimCastleSpotChecked(nk, p, userId, realm)) return p;
      occupied[castleCellOf(p, realm)] = p;
    }
  }
  return null;
}

function starterProbe(h: number, probe: number): MapPoint {
  const angle = (((h + probe * 137) % 3600) / 3600) * Math.PI * 2;
  const r = 195 + ((h >>> 8) + probe * 7) % 85;
  return { x: Math.round(MAP_CENTER + r * Math.cos(angle)), y: Math.round(MAP_CENTER + r * Math.sin(angle)) };
}

