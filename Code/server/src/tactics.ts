// Package 42: advanced map tactics (first pilot set). The 600x600 map has 36 weather regions
// (100x100) that change every 2 hours; high ground (hills) in 50x50 cells; Guild outposts on the
// eight passes; a world boss per Kingdom; lured monsters; and trade caravans between Guildmates.
//   * Monsoon: marches starting or ending in a monsoon region travel 25% slower.
//   * Fog: other players' marches heading into fog more than 25 from your castle are hidden on the
//     map (Watchtower 4 sees them; your own Guild always does).
//   * Hills: a castle on high ground gets +10% garrison defense.
//   * Outposts: a march through a pass your Guild holds travels 15% faster.
// Roads, shrines and tribes are in map_world.ts; bridges, harbours and sea routes in map_water.ts.

const TACTICS_COLLECTION = 'map_tactics';
const REGION = 100;
const WEATHER_PERIOD_SEC = 2 * 3600;
const HORN_SEC = 2 * 3600;
const FOG_SIGHT = 25;
const OUTPOST_SEC = 24 * 3600;
const LURE_SEC = 3600;
const BOSS_ATTACKS_PER_DAY = 5;
const BOSS_BASE_HP = 1000000;
const CARAVAN_MAX_LOAD = 50000;
const CARAVAN_COLLECTION = 'caravan_inbox';

interface TacticsDoc {
  horns: { rx: number; ry: number; kind: 'fog' | 'monsoon'; until: number; by: string }[];
  outposts: { [passId: string]: { guildId: string; tag: string; until: number } };
  lures: { id: string; ownerId: string; guildId: string; x: number; y: number; level: number; hp: number; maxHp: number; until: number; slainBy?: string }[];
  boss: { id: string; level: number; hp: number; maxHp: number; spawnedAt: number; killedAt: number; damage: { [userId: string]: { name: string; dmg: number } } } | null;
  flares: { guildId: string; x: number; y: number; by: string; label: string; until: number }[]; // Signal Flares (package 45)
  shrines?: { [id: string]: { guildId: string; tag: string; guard: number; until: number; by: string } }; // map_world.ts
  bridges?: { [id: string]: BridgeState }; // map_water.ts
  harbours?: { [id: string]: HarbourHold };
  lanterns?: { [guildId: string]: FestivalLantern }; // items_final.ts
  fireworks?: FireworkShow[];
  biome?: string; // package 59 (wilds.ts): read with the document, never relied on from storage
}

function tacticsKey(realm: number): string {
  return realmKey(realm, 'tactics');
}

function readTactics(nk: nkruntime.Nakama, realm: number): { doc: TacticsDoc; version: string } {
  const o = nk.storageRead([{ collection: TACTICS_COLLECTION, key: tacticsKey(realm), userId: SYSTEM_USER_ID }]);
  const v = (o[0] ? o[0].value : {}) as any;
  return { doc: { horns: v.horns || [], outposts: v.outposts || {}, lures: v.lures || [], boss: v.boss || null, flares: v.flares || [], shrines: v.shrines || {}, bridges: v.bridges || {}, harbours: v.harbours || {}, lanterns: v.lanterns || {}, fireworks: v.fireworks || [], biome: biomeForTactics(nk, realm) }, version: o[0] ? o[0].version : '*' };
}

// Drops everything that ended, so the Kingdom's document stays small.
function pruneTactics(doc: TacticsDoc, now: number): void {
  doc.horns = doc.horns.filter((h) => h.until > now);
  doc.lures = doc.lures.filter((l) => l.until > now - 600);
  doc.flares = (doc.flares || []).filter((f) => f.until > now);
  for (const k in doc.outposts) if (doc.outposts[k].until <= now) delete doc.outposts[k];
  const alive = (m: any): any => { const out: any = {}; for (const k in m || {}) if (m[k].until > now) out[k] = m[k]; return out; };
  doc.bridges = alive(doc.bridges);
  doc.harbours = alive(doc.harbours);
  doc.lanterns = alive(doc.lanterns);
  doc.fireworks = (doc.fireworks || []).filter((f) => f.until > now);
}

function tacticsWrite(realm: number, doc: TacticsDoc, version: string): nkruntime.StorageWriteRequest {
  return { collection: TACTICS_COLLECTION, key: tacticsKey(realm), userId: SYSTEM_USER_ID, value: doc, version: version, permissionRead: 2, permissionWrite: 0 };
}

// The map document and the castle in one write: both change or neither does.
function commitTactics(nk: nkruntime.Nakama, state: KingdomState, doc: TacticsDoc, version: string): void {
  pruneTactics(doc, nowSeconds());
  try {
    const acks = nk.storageWrite([tacticsWrite(realmOfState(state), doc, version), kingdomWrite(state)]);
    for (let i = 0; i < acks.length; i++) if (acks[i].collection === KINGDOM_COLLECTION) state._version = acks[i].version;
  } catch (e) {
    throw new Error('The map changed while you were sending this (another request or player got there first). Retry with the same requestId.');
  }
}

function writeTactics(nk: nkruntime.Nakama, realm: number, doc: TacticsDoc, version: string): void {
  pruneTactics(doc, nowSeconds());
  try {
    nk.storageWrite([tacticsWrite(realm, doc, version)]);
  } catch (e) {
    throw new Error('The map changed while you were sending this (another request or player got there first). Retry with the same requestId.');
  }
}

function hash4(a: number, b: number, c: number, d: number): number {
  let h = 17;
  for (const n of [a, b, c, d, a ^ c, b ^ d]) h = (h * 31 + (n | 0) + 7919) % 2147483647;
  h = (h * 48271) % 2147483647;
  return h;
}

function regionOf(p: MapPoint): { rx: number; ry: number } {
  return { rx: Math.max(0, Math.min(5, Math.floor(p.x / REGION))), ry: Math.max(0, Math.min(5, Math.floor(p.y / REGION))) };
}

function weatherAt(doc: TacticsDoc, realm: number, p: MapPoint, now: number): 'clear' | 'fog' | 'monsoon' {
  const r = regionOf(p);
  const horn = doc.horns.filter((h) => h.rx === r.rx && h.ry === r.ry && h.until > now)[0];
  if (horn) return horn.kind;
  const v = hash4(realm, r.rx, r.ry, Math.floor(now / WEATHER_PERIOD_SEC)) % 10;
  const b = doc.biome ? biomeWeather(doc.biome, v) : null; // package 59: the Kingdom's biome
  if (b) return b;
  return v < 2 ? 'fog' : v < 4 ? 'monsoon' : 'clear';
}

function onHighGround(p: MapPoint): boolean {
  return hash4(7, Math.floor(p.x / 50), Math.floor(p.y / 50), 0) % 5 === 0;
}

// Travel-time factor for a path (monsoon slows, a held pass speeds up) and the reasons.
function marchTactics(doc: TacticsDoc, realm: number, state: KingdomState, path: MapPoint[], now: number): { factor: number; notes: string[] } {
  let f = 1;
  const notes: string[] = [];
  if (path.length && (weatherAt(doc, realm, path[0], now) === 'monsoon' || weatherAt(doc, realm, path[path.length - 1], now) === 'monsoon')) {
    f *= 1.25;
    notes.push('Monsoon rain: 25% slower');
  }
  const br = bridgeEffect(doc, state, path, now); // map_water.ts
  if (br.note) { f *= br.factor; notes.push(br.note); }
  const sea = seaFactor(doc, realm, state, path, now);
  const hw = highwayFactor(path); // Royal Highways (map_world.ts)
  if (sea) { f *= sea.factor; sea.notes.forEach((n) => notes.push(n)); }
  else if (hw.roadPercent > 0) { f *= hw.factor; notes.push(`Royal Highway on ${hw.roadPercent}% of the route: 30% faster there`); }
  if (doc.biome) { const bt = biomeTravel(doc.biome, !!sea, !sea && hw.roadPercent > 0); if (bt.note) { f *= bt.factor; notes.push(bt.note); } } // package 59
  if (state.guildId) {
    const passes = passPoints();
    for (let i = 1; i < path.length - 1; i++) {
      const p = passes.filter((x) => Math.abs(x.x - path[i].x) < 0.5 && Math.abs(x.y - path[i].y) < 0.5)[0];
      const o = p ? doc.outposts[p.id] : null;
      if (o && o.guildId === state.guildId && o.until > now) { f *= 0.85; notes.push(`Guild outpost at ${p.label}: 15% faster`); break; }
    }
  }
  return { factor: f, notes: notes };
}

function tacticalTravel(nk: nkruntime.Nakama, state: KingdomState, path: MapPoint[], baseSec: number, now: number): { travelSec: number; notes: string[] } {
  const t = marchTactics(readTactics(nk, realmOfState(state)).doc, realmOfState(state), state, path, now);
  return { travelSec: Math.max(1, Math.ceil((baseSec * t.factor) / blitzSpeed(state))), notes: t.notes };
}

// Others' marches into fog are hidden unless the viewer has Watchtower 4 or shares the Guild.
function fogHides(doc: TacticsDoc, realm: number, viewer: KingdomState, m: March, now: number): boolean {
  if (watchtowerLevel(viewer) >= 4) return false;
  if (viewer.guildId && (m as any).guildId === viewer.guildId) return false;
  const end = m.path[m.path.length - 1];
  if (!end || weatherAt(doc, realm, end, now) !== 'fog') return false;
  // Fog shortens sight, it does not blind: marches heading within 25 of your castle stay visible.
  return distance(viewer.coords, end) > FOG_SIGHT;
}

function tacticsOverlay(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const realm = realmOfState(state);
  const doc = readTactics(nk, realm).doc;
  const weather: any[] = [];
  for (let rx = 0; rx < 6; rx++) for (let ry = 0; ry < 6; ry++) {
    const w = weatherAt(doc, realm, { x: rx * REGION + 50, y: ry * REGION + 50 }, now);
    if (w !== 'clear') weather.push({ x: rx * REGION, y: ry * REGION, size: REGION, kind: w });
  }
  const passes = passPoints();
  return {
    weather: weather,
    weatherChangesAt: (Math.floor(now / WEATHER_PERIOD_SEC) + 1) * WEATHER_PERIOD_SEC,
    highGround: onHighGround(state.coords),
    outposts: Object.keys(doc.outposts).filter((k) => doc.outposts[k].until > now).map((k) => {
      const p = passes.filter((x) => x.id === k)[0];
      return { passId: k, label: p ? p.label : k, x: p ? p.x : 0, y: p ? p.y : 0, tag: doc.outposts[k].tag, mine: doc.outposts[k].guildId === state.guildId, until: doc.outposts[k].until };
    }),
    lures: doc.lures.filter((l) => l.until > now && !l.slainBy && (l.ownerId === state.userId || (!!state.guildId && l.guildId === state.guildId))).map((l) => ({ id: l.id, x: l.x, y: l.y, level: l.level, hp: l.hp, maxHp: l.maxHp, until: l.until })),
    shrines: shrinesView(doc, state, now),
    water: waterOverlay(doc, state, now), // bridges and harbours
    lanterns: lanternsOverlay(doc, state, now), // items_final.ts
    fireworks: fireworksOverlay(doc, state, now),
    events: mapEventsOverlay(nk, state, now), // map_events.ts: Gold Rush meteor and Wandering Merchant
    daylight: daylightView(now),
    heat: warHeatOverlay(nk, state, now), // frontline.ts: where the war was in the last 24 hours
    spoils: warSpoilsOverlay(nk, state, now), // war_spoils.ts: Battlefield Gem Mines
    ambush: ambushCampOf(state) && (ambushCampOf(state) as AmbushCamp).until > now ? { x: (ambushCampOf(state) as AmbushCamp).x, y: (ambushCampOf(state) as AmbushCamp).y, until: (ambushCampOf(state) as AmbushCamp).until } : null, // ambush.ts: your own camp
    tribes: tribesView(state).found.map((t: any) => ({ id: t.id, name: t.name, kind: t.kind, x: t.x, y: t.y })),
    flares: (doc.flares || []).filter((f) => f.until > now && !!state.guildId && f.guildId === state.guildId).map((f) => ({ x: f.x, y: f.y, by: f.by, label: f.label, until: f.until })),
    boss: doc.boss && !doc.boss.killedAt ? { id: doc.boss.id, level: doc.boss.level, hp: doc.boss.hp, maxHp: doc.boss.maxHp, x: MAP_CENTER, y: MAP_CENTER - 120 } : null
  };
}

// ---------------------------------------------------------------- Weather Horn and outposts

const rpcWeatherHorn: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const kind = req.kind === 'fog' || req.kind === 'monsoon' ? req.kind : '';
  if (!kind) throw new Error('Choose Fog or Monsoon Rain.');
  if (((state.inventory || {})['item_weather_horn'] || 0) < 1) throw new Error('You have no Weather Horn.');
  const now = nowSeconds();
  const realm = realmOfState(state);
  const t = readTactics(nk, realm);
  const r = regionOf(state.coords);
  t.doc.horns = t.doc.horns.filter((h) => !(h.rx === r.rx && h.ry === r.ry)).concat([{ rx: r.rx, ry: r.ry, kind: kind, until: now + HORN_SEC, by: playerName(state) }]);
  writeTactics(nk, realm, t.doc, t.version);
  addItems(state, { item_weather_horn: -1 });
  saveKingdom(nk, state.userId, state);
  return respond(state, { weather: { kind: kind, region: r, until: now + HORN_SEC } });
};

const rpcOutpostClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const g = state.guildId ? loadGuild(nk, state.guildId) : null;
  if (!g) throw new Error('Join a Guild to plant an Outpost Banner.');
  const pass = passPoints().filter((p) => p.id === req.passId)[0];
  if (!pass) throw new Error('Choose one of the mountain passes.');
  if (((state.inventory || {})['item_outpost_banner'] || 0) < 1) throw new Error('You have no Outpost Banner.');
  const realm = realmOfState(state);
  const t = readTactics(nk, realm);
  const held = t.doc.outposts[pass.id];
  if (held && held.until > now && held.guildId !== g.id) throw new Error(`[${held.tag}] holds ${pass.label} for ${formatDuration(held.until - now)}.`);
  t.doc.outposts[pass.id] = { guildId: g.id, tag: g.tag, until: now + OUTPOST_SEC };
  writeTactics(nk, realm, t.doc, t.version);
  addItems(state, { item_outpost_banner: -1 });
  saveKingdom(nk, state.userId, state);
  return respond(state, { outpost: { passId: pass.id, label: pass.label, until: now + OUTPOST_SEC } });
};

// ---------------------------------------------------------------- world boss and lured monsters

function bossFor(realm: number, now: number, prevLevel: number): NonNullable<TacticsDoc['boss']> {
  const level = Math.min(10, prevLevel + 1);
  // Balance pass (2026-12-14): 200,000 x level fell to one strike from a mid-game player (10,000 Tier 2
  // troops strike for about 420,000), so the boss reached Lv.10 on its first day. A shared Kingdom boss
  // should take many players' attacks: Lv.1 has 1,000,000 HP and Lv.10 about 31.6 million, about three
  // days of a Kingdom's attacks to climb all ten levels. Gold per damage is unchanged.
  const hp = Math.round(BOSS_BASE_HP * Math.pow(level, 1.5));
  return { id: `boss_k${realm}_${now}`, level: level, hp: hp, maxHp: hp, spawnedAt: now, killedAt: 0, damage: {} };
}

// One fight: your troops strike once and come home with 10% wounded (to the Hospital).
function strikeWith(state: KingdomState, troops: MarchTroops, now: number, label: string): { power: number; wounded: MarchTroops } {
  if (totalTroops(troops) <= 0) throw new Error('Choose at least one troop to send.');
  if (troops.infantry > state.troops.infantry || troops.ranged > state.troops.ranged || troops.cavalry > state.troops.cavalry) throw new Error('You do not have that many troops in the castle.');
  const power = huntPower(state, troops);
  const wounded = { infantry: Math.floor(troops.infantry / 10), ranged: Math.floor(troops.ranged / 10), cavalry: Math.floor(troops.cavalry / 10) };
  state.troops.infantry -= wounded.infantry;
  state.troops.ranged -= wounded.ranged;
  state.troops.cavalry -= wounded.cavalry;
  admitWounded(state, wounded, now, label);
  return { power: power, wounded: wounded };
}

const rpcWorldBoss: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const t = readTactics(nk, realm);
  // A slain boss returns one level higher an hour later.
  if (!t.doc.boss || (t.doc.boss.killedAt && now - t.doc.boss.killedAt >= 3600)) {
    t.doc.boss = bossFor(realm, now, t.doc.boss ? t.doc.boss.level : 0);
    if (!req.troops) writeTactics(nk, realm, t.doc, t.version);
  }
  const boss = t.doc.boss as NonNullable<TacticsDoc['boss']>;
  const day = dailyDayOf(now);
  const used = (state as any).bossDay === day ? Number((state as any).bossAttacks || 0) : 0;
  const ranking = () => Object.keys(boss.damage).map((k) => ({ userId: k, name: boss.damage[k].name, damage: boss.damage[k].dmg })).sort((a, b) => b.damage - a.damage).slice(0, 10);
  if (!req.troops) return respond(state, { boss: { id: boss.id, level: boss.level, hp: boss.hp, maxHp: boss.maxHp, killedAt: boss.killedAt, attacksLeft: BOSS_ATTACKS_PER_DAY - used, ranking: ranking() } });
  if (boss.killedAt) throw new Error('The world boss has fallen. A stronger one returns within the hour.');
  if (used >= BOSS_ATTACKS_PER_DAY) throw new Error(`No attacks left today (${BOSS_ATTACKS_PER_DAY} a day).`);
  const s = strikeWith(state, parseMix(req.troops), now, `World boss Lv.${boss.level}`);
  const dmg = Math.min(boss.hp, s.power);
  boss.hp -= dmg;
  const prev = boss.damage[state.userId];
  boss.damage[state.userId] = { name: playerName(state), dmg: (prev ? prev.dmg : 0) + dmg };
  let reward = 200 * Math.ceil(dmg / 1000);
  if (boss.hp <= 0) { boss.killedAt = now; reward += 5000 * boss.level; chronicleAdd(nk, realm, { key: `boss_${boss.id}`, kind: 'kingdom', text: `${playerName(state)} struck the final blow on the Lv.${boss.level} world boss.` }, now); }
  state.resources.gold += reward;
  (state as any).bossDay = day;
  (state as any).bossAttacks = used + 1;
  writeTactics(nk, realm, t.doc, t.version);
  const result = { damage: dmg, gold: reward, wounded: totalTroops(s.wounded), slain: boss.hp <= 0 };
  logRequest(state, req.requestId, 'world_boss', { result: result });
  saveKingdom(nk, state.userId, state);
  return respond(state, { result: result, boss: { id: boss.id, level: boss.level, hp: boss.hp, maxHp: boss.maxHp, killedAt: boss.killedAt, attacksLeft: BOSS_ATTACKS_PER_DAY - used - 1, ranking: ranking() } });
};

const rpcMonsterLure: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const t = readTactics(nk, realm);
  let result: any;
  if (req.lureId) {
    const l = t.doc.lures.filter((x) => x.id === req.lureId)[0];
    if (!l || l.until <= now || l.slainBy) throw new Error('That monster is gone.');
    if (l.ownerId !== state.userId && !(state.guildId && l.guildId === state.guildId)) throw new Error('Only the lurer and their Guild can hunt it.');
    const s = strikeWith(state, parseMix(req.troops), now, `Lured monster Lv.${l.level}`);
    const dmg = Math.min(l.hp, s.power);
    l.hp -= dmg;
    if (l.hp <= 0) {
      l.slainBy = state.userId;
      state.resources.gold += 4000 * l.level;
      addItems(state, { bronze_scrap: 10 * l.level });
    }
    result = { damage: dmg, slain: l.hp <= 0, loot: l.hp <= 0 ? { gold: 4000 * l.level, bronze_scrap: 10 * l.level } : null };
  } else {
    if (((state.inventory || {})['item_monster_lure'] || 0) < 1) throw new Error('You have no Monster Lure.');
    const level = 5;
    const hp = 30000 * level;
    const l = { id: `lure_${state.userId.slice(0, 8)}_${now}`, ownerId: state.userId, guildId: state.guildId || '', x: Math.min(599, state.coords.x + 3), y: state.coords.y, level: level, hp: hp, maxHp: hp, until: now + LURE_SEC };
    t.doc.lures.push(l);
    addItems(state, { item_monster_lure: -1 });
    result = { lured: { id: l.id, x: l.x, y: l.y, level: level, hp: hp, until: l.until } };
  }
  writeTactics(nk, realm, t.doc, t.version);
  logRequest(state, req.requestId, 'monster_lure', { result: result });
  saveKingdom(nk, state.userId, state);
  return respond(state, { result: result });
};

// ---------------------------------------------------------------- trade caravans

const rpcCaravan: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  if (req.claim) {
    const list = (nk.storageList(state.userId, CARAVAN_COLLECTION, 100).objects || []).filter((o) => (o.value as any).arriveAt <= now);
    const got: { [k: string]: number } = {};
    for (const o of list) { const v = o.value as any; for (const k in v.resources) got[k] = (got[k] || 0) + v.resources[k]; }
    for (const k in got) (state.resources as any)[k] += got[k];
    const kVersion = state._version ? state._version : '*';
    delete state._version;
    bumpRev(state);
    nk.storageWrite([{ collection: KINGDOM_COLLECTION, key: KINGDOM_KEY, userId: state.userId, value: state, version: kVersion, permissionRead: 1, permissionWrite: 0 }]);
    if (list.length) nk.storageDelete(list.map((o) => ({ collection: CARAVAN_COLLECTION, key: o.key, userId: state.userId, version: o.version })));
    return respond(state, { received: got, caravans: list.length });
  }
  if (!req.toUserId) {
    const incoming = (nk.storageList(state.userId, CARAVAN_COLLECTION, 100).objects || []).map((o) => o.value);
    return respond(state, { incoming: incoming, maxLoad: CARAVAN_MAX_LOAD });
  }
  if (!state.guildId) throw new Error('Caravans travel between Guildmates.');
  const to = loadKingdom(nk, String(req.toUserId));
  if (!to || to.guildId !== state.guildId || to.userId === state.userId) throw new Error('Choose a member of your Guild.');
  if (((state.inventory || {})['item_caravan_permit'] || 0) < 1) throw new Error('You need a Merchant Caravan Permit.');
  const res: { [k: string]: number } = {};
  let load = 0;
  for (const k of ['food', 'timber', 'stone', 'gold']) {
    const n = Math.max(0, Math.floor(Number((req.resources || {})[k]) || 0));
    if (!n) continue;
    if ((state.resources as any)[k] < n) throw new Error(`You do not have ${n.toLocaleString()} ${k}.`);
    res[k] = n;
    load += n;
  }
  if (load <= 0) throw new Error('Load the caravan with some resources.');
  if (load > CARAVAN_MAX_LOAD) throw new Error(`A caravan carries up to ${CARAVAN_MAX_LOAD.toLocaleString()}.`);
  for (const k in res) (state.resources as any)[k] -= res[k];
  addItems(state, { item_caravan_permit: -1 });
  const path = routeFor(state.coords, to.coords, req.sea);
  const travel = tacticalTravel(nk, state, path, Math.ceil(pathLength(path) / 0.5), now).travelSec;
  const id = `caravan_${now}_${state.userId.slice(0, 6)}`;
  const doc = { id: id, from: playerName(state), fromId: state.userId, resources: res, departAt: now, arriveAt: now + travel };
  const kVersion = state._version ? state._version : '*';
  delete state._version;
  bumpRev(state);
  logRequest(state, req.requestId, 'caravan', { result: { caravan: doc } });
  nk.storageWrite([
    { collection: KINGDOM_COLLECTION, key: KINGDOM_KEY, userId: state.userId, value: state, version: kVersion, permissionRead: 1, permissionWrite: 0 },
    { collection: CARAVAN_COLLECTION, key: id, userId: to.userId, value: doc, version: '*', permissionRead: 1, permissionWrite: 0 }
  ]);
  return respond(state, { result: { caravan: doc } });
};

// One read for the client's Field tab: weather at home, passes and who holds them, your lures,
// incoming caravans, Guildmates you can send to, and the tactical items you own.
const rpcFieldView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const doc = readTactics(nk, realm).doc;
  const ov = tacticsOverlay(nk, state, now);
  const inv = state.inventory || {};
  const g = state.guildId ? loadGuild(nk, state.guildId) : null;
  const passes = passPoints().map((p) => {
    const o = doc.outposts[p.id];
    const live = o && o.until > now;
    return { id: p.id, label: p.label, tag: live ? o.tag : '', mine: !!(live && o.guildId === state.guildId), until: live ? o.until : 0 };
  });
  const incoming = (nk.storageList(state.userId, CARAVAN_COLLECTION, 100).objects || []).map((o) => o.value as any)
    .map((v) => ({ id: v.id, from: v.from, arriveAt: v.arriveAt, load: Object.keys(v.resources || {}).reduce((a, k) => a + (v.resources[k] || 0), 0) }));
  return respond(state, {
    field: {
      weather: weatherAt(doc, realm, state.coords, now),
      biome: biomeView(realm, !!doc.biome), // package 59
      weatherChangesAt: ov.weatherChangesAt,
      forecast: weatherForecast(doc, realm, state.coords, now), // map_events.ts: the next 24 hours at the castle
      highGround: !!ov.highGround,
      terrain: terrainView(terrainAt(state.coords), huntConditions(state).heroId), // terrain.ts: how your garrison fights at home
      passes: passes,
      lures: ov.lures,
      flares: ov.flares,
      incoming: incoming,
      maxLoad: CARAVAN_MAX_LOAD,
      guildmates: g ? g.members.filter((m) => m.userId !== state.userId).map((m) => ({ userId: m.userId, name: m.name })) : [],
      items: { horn: inv['item_weather_horn'] || 0, banner: inv['item_outpost_banner'] || 0, lure: inv['item_monster_lure'] || 0, permit: inv['item_caravan_permit'] || 0 }
    }
  });
};

// Local dev only: caravans waiting for the caller arrive now; clear the Kingdom's boss, lures and horns.
const rpcDevTactics: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Dev tools are off.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  if (req.caravansArrive) {
    const list = nk.storageList(state.userId, CARAVAN_COLLECTION, 100).objects || [];
    if (list.length) nk.storageWrite(list.map((o) => ({ collection: CARAVAN_COLLECTION, key: o.key, userId: state.userId, value: shallowWith(o.value, { arriveAt: now }), permissionRead: 1 as nkruntime.ReadPermissionValues, permissionWrite: 0 as nkruntime.WritePermissionValues })));
  }
  if (req.reset) {
    const t = readTactics(nk, realmOfState(state));
    writeTactics(nk, realmOfState(state), { horns: [], outposts: {}, lures: [], boss: null, flares: [] }, t.version);
  }
  if (req.route) {
    // The road share of a route between two points (Royal Highways), for tests.
    const path = routeFor(req.route.from, req.route.to, req.route.sea);
    let tactics: any = null;
    if (req.tactics) {
      tactics = marchTactics(readTactics(nk, realmOfState(state)).doc, realmOfState(state), state, path, now);
      tactics.sec = Math.ceil((pathLength(path) / (Number(req.speed) || 1)) * tactics.factor);
    }
    return JSON.stringify({ ok: true, path: path, highway: highwayFactor(path), tactics: tactics });
  }
  if (req.borrowHero) {
    // A borrowed hero for one hour (package 41 lending), for client tests of the Mentor Summon Token.
    (state as any).borrowedHero = { heroId: String(req.borrowHero.heroId), level: Number(req.borrowHero.level) || 1, stars: 1, lenderId: '', lenderName: 'Test Mentor', guildId: '', until: now + 3600 };
    saveKingdom(nk, state.userId, state);
    return JSON.stringify({ ok: true });
  }
  if (req.retrainEnds && (state as any).retrain) {
    // Ends a Tactical Retrain now (package 45), for tests; it changes back on the next load.
    (state as any).retrain.until = now - 1;
    saveKingdom(nk, state.userId, state);
    return JSON.stringify({ ok: true });
  }
  if (req.terrainAt || req.terrainScan) {
    // Terrain of points, and of the monsters near the castle (terrain.ts), for tests.
    const at = (req.terrainAt || []).map((p: any) => terrainAt({ x: Number(p.x), y: Number(p.y) }));
    const monsters = req.terrainScan ? tilesInRadius(state.coords, Number(req.terrainScan.radius) || 60).filter((t) => t.kind === 'monster').map((t) => ({ tileId: t.id, x: t.x, y: t.y, level: t.level, terrain: terrainAt(t) })) : [];
    return JSON.stringify({ ok: true, terrain: at, castle: terrainAt(state.coords), monsters: monsters });
  }
  if (req.revealTribes) {
    return JSON.stringify({ ok: true, tribes: tribesOf(realmOfState(state)) });
  }
  return JSON.stringify({ ok: true });
};
