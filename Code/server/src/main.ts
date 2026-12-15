const KINGDOM_COLLECTION = 'kingdom_state';
const KINGDOM_KEY = 'profile';
const WORLD_COLLECTION = 'world_map';
const WORLD_KEY = 'kingdom_1';
const SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000000';

type TroopType = 'infantry' | 'cavalry' | 'ranged' | 'siege';

interface BuildingState {
  level: number;
  upgradeFinishAt: number; // Unix timestamp (seconds), 0 = idle
  upgradeStartAt?: number; // when the current upgrade began (progress bars)
  helpedBy?: string[];
}

interface TrainingQueue {
  troopType: TroopType;
  amount: number;
  finishAt: number;
  startAt?: number;
  // Milestone A: a mixed batch (first Barracks order trains 10 of each core type).
  batch?: { infantry: number; cavalry: number; ranged: number; siege: number };
  firstBatch?: boolean;
}

interface KingdomState {
  realm?: number; // Kingdom number (missing = 1)
  userId: string;
  rev?: number; // goes up with every save; the client drops an answer older than the one it shows
  nation: NationId | null;
  castleName: string;
  might: number;
  coords: { x: number; y: number };
  lastResourceSync: number;
  siegeStageCleared: number;
  resources: {
    food: number;
    timber: number;
    stone: number;
    ore: number;
    gold: number;
    gems: number;
  };
  materials: {
    garudaFeather: number;
    ironIngot: number;
  };
  inventory: { [itemId: string]: number };
  activeBuffs: {
    shieldUntil: number;
    antiScoutUntil: number;
    guardiansSealArmed: boolean;
  };
  ownedGear: string[];
  equippedGear: {
    weapon: string | null;
    armor: string | null;
    shield: string | null;
  };
  cityCompleted?: { [key: string]: number }; // package 21: constructions finished by the server
  buildings: {
    castle: BuildingState;
    wall: BuildingState;
    barracks: BuildingState;
    farm: BuildingState;
    lumberMill: BuildingState;
    hospital: BuildingState;
  };
  troops: {
    infantry: number;
    cavalry: number;
    ranged: number;
    siege: number;
  };
  trainingQueue: TrainingQueue | null;
  research: { [researchId: string]: number };
  activeResearch: { researchId: string; finishAt: number } | null;
  talentPoints: number;
  talents: {
    war_attack: number;
    econ_construction: number;
    econ_gathering: number;
  };
  gemBank: {
    deposited: number;
    unlockAt: number;
    interestRatePercent: number;
  } | null;
  kvkRevivalPool: number;
  lastDailyClaimDay: number;
  vipPoints: number;
  colosseumRank: number;
  unlockedHeroes: {
    heroId: string;
    level: number;
    stars: number;
    exp?: number;
  }[];
  // Milestone A: first-time user experience, one-time rewards and request replay log.
  ftue?: FtueState;
  requestLog?: RequestLogEntry[];
  // Milestone B: Kingdom map marches, their reports and saved map bookmarks.
  marches?: March[];
  marchReports?: MarchReport[];
  bookmarks?: Bookmark[];
  // Milestone B package 10: hunt wounds, the Hospital queue and forged gear.
  wounded?: MarchTroops;
  healing?: { troops: MarchTroops; startAt: number; finishAt: number } | null;
  gearItems?: GearItem[];
  // Milestone B package 15: protection, starter overflow queue, mail and scout reports.
  protection?: Protection;
  overflow?: OverflowEntry[];
  overflowSeq?: number;
  mail?: MailEntry[];
  mailSeq?: number;
  scoutReports?: ScoutReport[];
  scoutSeq?: number;
  // Milestone B package 19: the time breakdown saved when each queue started.
  timers?: { [key: string]: TimerSnapshot };
  // Milestone B package 17: saved march presets.
  presets?: MarchPreset[];
  presetSeq?: number;
  // Milestone C package 12: Guild membership cache (the guild document is the source of truth).
  guildId?: string;
  guildRole?: string;
  guildApplications?: string[];
  // Package 13: troops reserved for a Dark Citadel rally (taken from `troops` until it returns).
  rally?: RallyReservation | null;
  // Package 14: PvP marches, reports and recent attacks (repeat-attack protection).
  pvpMarches?: PvpMarch[];
  pvpReports?: PvpReport[];
  pvpReportSeq?: number;
  pvpHistory?: { targetId: string; at: number }[];
  guildTag?: string;
  // Package 16: Throne War cosmetics and title.
  cosmetics?: string[];
  title?: string;
  // Package 23: daily quests, achievements, the Royal Treasury and event calendar.
  daily?: DailyState;
  // Storage object version captured on load; used for optimistic locking on save. Never persisted.
  _version?: string;
}

interface WorldTile {
  id: string;
  type: 'castle' | 'resource' | 'monster';
  x: number;
  y: number;
  label: string;
  level: number;
  ownerUserId?: string;
  nation?: NationId;
}

interface WorldMapState {
  kingdomId: number;
  tiles: WorldTile[];
}

const VALID_NATIONS: NationId[] = ['indonesia', 'malaysia', 'china', 'japan', 'germany'];
const VALID_TROOPS: TroopType[] = ['infantry', 'cavalry', 'ranged', 'siege'];

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function loadKingdom(nk: nkruntime.Nakama, userId: string): KingdomState | null {
  const objects = nk.storageRead([
    {
      collection: KINGDOM_COLLECTION,
      key: KINGDOM_KEY,
      userId: userId
    }
  ]);
  if (objects.length === 0) {
    return null;
  }
  const state = objects[0].value as KingdomState;
  migrateKingdomState(state);
  state._version = objects[0].version;
  return state;
}

// Writes with optimistic locking: if another request saved this kingdom after we loaded it,
// the write is rejected instead of silently overwriting (prevents double charges/rewards).
// A brand-new kingdom (no _version) is only written if none exists yet.
// Call before every write of a kingdom.
function bumpRev(state: KingdomState): void {
  state.rev = (state.rev || 0) + 1;
}

function saveKingdom(nk: nkruntime.Nakama, userId: string, state: KingdomState): void {
  const version = state._version ? state._version : '*';
  delete state._version;
  bumpRev(state);
  try {
    const acks = nk.storageWrite([
      {
        collection: KINGDOM_COLLECTION,
        key: KINGDOM_KEY,
        userId: userId,
        value: state,
        version: version,
        permissionRead: 1,
        permissionWrite: 0
      }
    ]);
    if (acks.length > 0) {
      state._version = acks[0].version;
    }
  } catch (e) {
    throw new Error('Kingdom was changed by another request. Refresh and retry with the same requestId.');
  }
}

function loadOrCreateWorldMap(nk: nkruntime.Nakama, center?: { x: number; y: number }, radius?: number, realm?: number): WorldMapState {
  const objects = nk.storageRead([
    {
      collection: WORLD_COLLECTION,
      key: WORLD_KEY,
      userId: SYSTEM_USER_ID
    }
  ]);
  if (objects.length > 0) {
    return withCastles(nk, objects[0].value as WorldMapState, center, radius, realm);
  }

  const initialMap: WorldMapState = {
    kingdomId: 1,
    tiles: [
      { id: 'res_1', type: 'resource', x: 12, y: 15, label: 'Fertile Rice Farm', level: 2 },
      { id: 'res_2', type: 'resource', x: 18, y: 22, label: 'Teak Lumber Forest', level: 2 },
      { id: 'res_3', type: 'resource', x: 25, y: 19, label: 'Gold Vein', level: 3 },
      { id: 'mon_1', type: 'monster', x: 16, y: 14, label: 'Garuda', level: 1 },
      { id: 'mon_2', type: 'monster', x: 22, y: 28, label: 'Naga Tasik Chini', level: 2 },
      { id: 'mon_3', type: 'monster', x: 30, y: 25, label: 'Nian Beast', level: 2 }
    ]
  };

  nk.storageWrite([
    {
      collection: WORLD_COLLECTION,
      key: WORLD_KEY,
      userId: SYSTEM_USER_ID,
      value: initialMap,
      permissionRead: 2,
      permissionWrite: 0
    }
  ]);
  return withCastles(nk, initialMap, center, radius, realm);
}

// Base map tiles plus the player castles near `center` (legacy castles stored in the base map are
// kept). Castles are read with one bounded SQL query, never by listing every castle.
function withCastles(nk: nkruntime.Nakama, map: WorldMapState, center?: { x: number; y: number }, radius?: number, realm?: number): WorldMapState {
  if (!center) return map;
  const castles = castleTilesNear(nk, center, radius || 60, realm || 1);
  const ids: { [id: string]: boolean } = {};
  for (let i = 0; i < map.tiles.length; i++) ids[map.tiles[i].id] = true;
  for (let i = 0; i < castles.length; i++) {
    if (!ids[castles[i].id]) map.tiles.push(castles[i]);
  }
  return map;
}

// Castles live in their own storage objects (one per player, owned by the system user), so
// simultaneous sign-ups never write the same document. get_world_map merges them into the map.
const CASTLE_COLLECTION = 'world_castles';
const MAP_SIZE = 80;

// Select `value::text AS value`: text arrives as a string and is parsed at once. Plain JSONB arrives as bytes,
// and joining those one by one here took over 15 seconds for 1,000 Guilds.
function sqlJson(v: any): any {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return JSON.parse(v);
  if (typeof v === 'object' && typeof v.length === 'number' && typeof v[0] === 'number') {
    let t = '';
    for (let i = 0; i < v.length; i++) t += String.fromCharCode(v[i]);
    return JSON.parse(decodeURIComponent(escape(t)));
  }
  return v;
}

// Castles within `radius` of `center`: a bounding-box query in Postgres, then an exact distance check.
function castleTilesNear(nk: nkruntime.Nakama, center: { x: number; y: number }, radius: number, realm: number): WorldTile[] {
  const rows = nk.sqlQuery(
    "SELECT value::text AS value FROM storage WHERE collection = $1 AND user_id = $2 AND COALESCE((value->>'realm')::int, 1) = $7 AND (value->>'x')::float BETWEEN $3 AND $4 AND (value->>'y')::float BETWEEN $5 AND $6",
    [CASTLE_COLLECTION, SYSTEM_USER_ID, center.x - radius, center.x + radius, center.y - radius, center.y + radius, realm]
  );
  const out: WorldTile[] = [];
  for (let i = 0; i < rows.length; i++) {
    const t = sqlJson(rows[i].value) as WorldTile;
    const dx = t.x - center.x, dy = t.y - center.y;
    if (dx * dx + dy * dy <= radius * radius) out.push(t);
  }
  return out;
}

// The castle whose name matches (case-insensitive), or null.
function castleTileByLabel(nk: nkruntime.Nakama, label: string): WorldTile | null {
  const rows = nk.sqlQuery(
    "SELECT value::text AS value FROM storage WHERE collection = $1 AND user_id = $2 AND lower(value->>'label') = $3 AND value->>'ownerUserId' IS NOT NULL LIMIT 1",
    [CASTLE_COLLECTION, SYSTEM_USER_ID, label.toLowerCase()]
  );
  return rows.length ? (sqlJson(rows[0].value) as WorldTile) : null;
}

// Owner ids of up to `limit` castles, and the total castle count.
function castleOwnerSample(nk: nkruntime.Nakama, limit: number): { owners: string[]; total: number } {
  const rows = nk.sqlQuery('SELECT key FROM storage WHERE collection = $1 AND user_id = $2 ORDER BY key LIMIT $3', [CASTLE_COLLECTION, SYSTEM_USER_ID, limit]);
  const count = nk.sqlQuery('SELECT count(*) AS n FROM storage WHERE collection = $1 AND user_id = $2', [CASTLE_COLLECTION, SYSTEM_USER_ID]);
  return { owners: rows.map((r: any) => String(r.key)), total: count.length ? Number(count[0].n) : 0 };
}

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h;
}

// Adds (or reuses) the player's castle. Spawn cell comes from a hash of the user id, probing
// past occupied cells. Creating with version '*' makes a repeated request reuse the first tile.
function placeCastleOnMap(nk: nkruntime.Nakama, userId: string, label: string, nation: NationId): { x: number; y: number; realm: number } {
  const read = () => nk.storageRead([{ collection: CASTLE_COLLECTION, key: userId, userId: SYSTEM_USER_ID }]);
  const mine = read();
  if (mine.length > 0) {
    const t = mine[0].value as WorldTile;
    return { x: t.x, y: t.y, realm: Math.max(1, Number((t as any).realm) || 1) };
  }
  // The open Kingdom, or the next one when its Starter Lands are full (cell index: no castle scan).
  const placed = claimSignupSpot(nk, userId);
  const spot = placed.spot;
  const realm = placed.realm;
  const x = spot.x;
  const y = spot.y;
  const tile: WorldTile = { id: `castle_${userId}`, type: 'castle', x: x, y: y, label: label, level: 1, ownerUserId: userId, nation: nation };
  (tile as any).realm = realm;
  try {
    nk.storageWrite([
      { collection: CASTLE_COLLECTION, key: userId, userId: SYSTEM_USER_ID, value: tile, version: '*', permissionRead: 2, permissionWrite: 0 }
    ]);
    return { x: x, y: y, realm: realm };
  } catch (e) {
    const again = read();
    if (again.length > 0) {
      const t = again[0].value as WorldTile;
      const tRealm = Math.max(1, Number((t as any).realm) || 1);
      if (t.x !== x || t.y !== y || tRealm !== realm) releaseCastleCell(nk, spot, userId, realm); // a repeated request placed it first
      return { x: t.x, y: t.y, realm: tRealm };
    }
    throw new Error('Could not place your castle. Please try again.');
  }
}

function saveWorldMap(nk: nkruntime.Nakama, map: WorldMapState): void {
  nk.storageWrite([
    {
      collection: WORLD_COLLECTION,
      key: WORLD_KEY,
      userId: SYSTEM_USER_ID,
      value: map,
      permissionRead: 2,
      permissionWrite: 0
    }
  ]);
}

// Passive production per second (also shown on the HUD resource chips as a per-hour rate).
function productionPerSecond(state: KingdomState): { food: number; timber: number; stone: number; ore: number; gold: number } {
  // Package 22: Irrigation research and the Steward talent raise Food and Timber; Stonecutting Stone and Ore.
  const grow = 1 + (researchPercent(state, 'res_harvest') + talentPercent(state, 'econ_gathering') + governorPercent(state, 'gathering_speed') + (decreeActive(state, 'harvest_festival') ? 10 : 0)) / 100; // decree: package 43
  const dig = 1 + researchPercent(state, 'eco_stonecutting') / 100;
  const quarry = (state.buildings as any).quarry ? (state.buildings as any).quarry.level : 0;
  const oreMine = (state.buildings as any).oreMine ? (state.buildings as any).oreMine.level : 0;
  const fast = blitzSpeed(state); // package 44: 5 in a Blitz Kingdom
  return {
    food: fast * 5 * state.buildings.farm.level * grow * (1 + blessingPercent(state, 'food') / 100), // package 56
    timber: fast * 3 * state.buildings.lumberMill.level * grow,
    stone: fast * ((2 + QUARRY_STONE_PER_LEVEL * quarry) * dig),
    ore: fast * ((2 + ORE_MINE_PER_LEVEL * oreMine) * dig),
    gold: fast * (1 + (governorPercent(state, 'gold_production') + blessingPercent(state, 'gold') + relicPercent(state)) / 100) // blessing: package 56; relics: package 57
  };
}

function syncPassiveResources(state: KingdomState): KingdomState {
  const now = nowSeconds();
  settleDueTraining(state, now);
  settleHealing(state, now); // frees Hospital beds before returning marches bring new wounds
  settleMarches(state, now);
  settlePvpReturns(state, now);
  settleOverflow(state, now);
  protectionOf(state, now);
  // During the guided opening, balances come only from the guaranteed tutorial rewards,
  // so every tutorial cost is covered exactly. Production starts once the first troops arrive.
  if (state.ftue && !state.ftue.firstBatchDelivered) {
    state.lastResourceSync = now;
    return state;
  }
  const elapsed = Math.max(0, now - state.lastResourceSync);
  if (elapsed > 0) {
    const rate = productionPerSecond(state);
    // Package 26: idle production stops at the storage cap; nothing above it is taken away.
    const caps = storageCapsOf(state);
    state.resources.food += roomFor(state, caps, 'food', Math.floor(elapsed * rate.food));
    state.resources.timber += roomFor(state, caps, 'timber', Math.floor(elapsed * rate.timber));
    state.resources.stone += roomFor(state, caps, 'stone', Math.floor(elapsed * rate.stone));
    state.resources.ore += roomFor(state, caps, 'ore', Math.floor(elapsed * rate.ore));
    state.resources.gold += roomFor(state, caps, 'gold', Math.floor(elapsed * rate.gold));
    state.lastResourceSync = now;
  }
  return state;
}

// RPC: choose_nation
const rpcChooseNation: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }

  let req: { nation?: string; castleName?: string } = {};
  try {
    req = payload ? JSON.parse(payload) : {};
  } catch (e) {
    throw new Error('Invalid JSON payload');
  }

  const nation = (req.nation || '').toLowerCase() as NationId;
  const open = nationsOn(readExpansionFlags(nk));
  if (open.indexOf(nation) === -1) {
    throw new Error(`Invalid nation. Choose: ${open.join(', ')}`);
  }

  const existing = loadKingdom(nk, ctx.userId);
  if (existing && existing.nation) {
    return JSON.stringify({ alreadyInitialized: true, kingdom: kingdomView(existing) });
  }

  const starterHero = ALL_HEROES.filter(
    (h) => h.nation === nation && h.acquisition === 'free_starter'
  )[0];

  const castleName = req.castleName || `${nation.toUpperCase()} Citadel`;
  // Place the castle first: the shared map is updated with optimistic locking and the
  // player's tile is reused on repeats, so simultaneous sign-ups never erase each other.
  const spawn = placeCastleOnMap(nk, ctx.userId, castleName, nation);
  const spawnX = spawn.x;
  const spawnY = spawn.y;

  const now = nowSeconds();
  const state: KingdomState = {
    userId: ctx.userId,
    nation: nation,
    castleName: castleName,
    might: 1000 + (starterHero ? starterHero.basePower : 0),
    coords: { x: spawnX, y: spawnY },
    realm: spawn.realm, // the Kingdom the castle was placed in (package 46 overflow)
    lastResourceSync: now,
    siegeStageCleared: 0,
    // The guided opening is funded only by the Dynasty Siege reward (150 Timber, 100 Food).
    resources: {
      food: 0,
      timber: 0,
      stone: 0,
      ore: 0,
      gold: 1000,
      gems: 500
    },
    materials: {
      garudaFeather: 2,
      ironIngot: 3
    },
    inventory: {
      item_peace_shield_4h: 1,
      item_anti_scout_8h: 1,
      item_guardians_seal: 1,
      item_speedup_15m: 2
    },
    activeBuffs: {
      shieldUntil: 0,
      antiScoutUntil: 0,
      guardiansSealArmed: false
    },
    ownedGear: [],
    equippedGear: {
      weapon: null,
      armor: null,
      shield: null
    },
    // Castle and Wall start damaged; Farm, Lumber Mill and Barracks are opened by the tutorial rebuild.
    buildings: {
      castle: { level: 1, upgradeFinishAt: 0, helpedBy: [] },
      wall: { level: 1, upgradeFinishAt: 0, helpedBy: [] },
      barracks: { level: 0, upgradeFinishAt: 0, helpedBy: [] },
      farm: { level: 0, upgradeFinishAt: 0, helpedBy: [] },
      lumberMill: { level: 0, upgradeFinishAt: 0, helpedBy: [] },
      hospital: { level: 1, upgradeFinishAt: 0, helpedBy: [] }
    },
    troops: {
      infantry: 0,
      cavalry: 0,
      ranged: 0,
      siege: 0
    },
    trainingQueue: null,
    research: {},
    activeResearch: null,
    talentPoints: 5,
    talents: {
      war_attack: 0,
      econ_construction: 0,
      econ_gathering: 0
    },
    gemBank: null,
    kvkRevivalPool: 0,
    lastDailyClaimDay: 0,
    vipPoints: 100,
    colosseumRank: 500,
    unlockedHeroes: starterHero
      ? [{ heroId: starterHero.id, level: 1, stars: 1, exp: 0 }]
      : [],
    ftue: newFtueState(),
    requestLog: []
  };

  // Create the kingdom (fails if a simultaneous request already created it).
  try {
    saveKingdom(nk, ctx.userId, state);
  } catch (e) {
    const created = loadKingdom(nk, ctx.userId);
    if (created && created.nation) {
      return JSON.stringify({ alreadyInitialized: true, kingdom: kingdomView(created) });
    }
    throw e;
  }
  logger.info(`Player ${ctx.userId} chose ${nation} at (${spawnX},${spawnY}), unlocked ${starterHero ? starterHero.name : 'none'}`);

  return JSON.stringify({ alreadyInitialized: false, kingdom: kingdomView(state), starterHero: starterHero });
};

// RPC: get_kingdom
const rpcGetKingdom: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  const state = loadKingdom(nk, ctx.userId);
  if (!state) {
    return JSON.stringify({ initialized: false });
  }
  syncPassiveResources(state);
  syncExpansionFlags(nk, state); // package 44
  touchComeback(state, nowSeconds());
  settleCity(state, nowSeconds());
  settleProgression(state, nowSeconds());
  settleAmbush(state, nowSeconds()); // package 53: an Ambush Camp that ended comes home
  syncKingdomBoards(nk, _logger, state, nowSeconds()); // package 25: leaderboard rows and Chronicle milestones
  saveKingdom(nk, ctx.userId, state);
  return JSON.stringify({ initialized: true, kingdom: kingdomView(state), objective: nextObjective(state) });
};

// RPC: list_heroes
const rpcListHeroes: nkruntime.RpcFunction = function (
  _ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  let req: { nation?: string } = {};
  if (payload) {
    try {
      req = JSON.parse(payload);
    } catch (e) {
      throw new Error('Invalid JSON payload');
    }
  }
  const released = heroesOn(readExpansionFlags(nk));
  const nationFilter = req.nation ? req.nation.toLowerCase() : null;
  const heroes = nationFilter
    ? released.filter((h) => h.nation === nationFilter)
    : released;

  return JSON.stringify({ count: heroes.length, heroes: heroes });
};

// RPC: upgrade_building
const rpcUpgradeBuilding: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  const state = loadKingdom(nk, ctx.userId);
  if (!state) {
    throw new Error('Kingdom not initialized. Call choose_nation first.');
  }
  syncPassiveResources(state);

  ensureCityBuildings(state);
  settleCity(state, nowSeconds());
  settleProgression(state, nowSeconds());
  const req: { building?: string } = payload ? JSON.parse(payload) : {};
  const bKey = String(req.building || '');
  if (!cityDef(bKey)) {
    throw new Error('Invalid building name. Use: ' + CITY_BUILDINGS.map((d) => d.key).join(', '));
  }
  const building = cityBuilding(state, bKey);
  cityStartUpgrade(state, bKey);

  saveKingdom(nk, ctx.userId, state);
  return JSON.stringify({ building: bKey, finishAt: building.upgradeFinishAt, kingdom: state });
};

// RPC: complete_building
const rpcCompleteBuilding: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  const state = loadKingdom(nk, ctx.userId);
  if (!state) {
    throw new Error('Kingdom not initialized.');
  }

  ensureCityBuildings(state);
  const req: { building?: string } = payload ? JSON.parse(payload) : {};
  const bKey = String(req.building || '');
  if (!cityDef(bKey)) {
    throw new Error('Invalid building name.');
  }

  const building = cityBuilding(state, bKey);
  if (building.upgradeFinishAt === 0) {
    // The server may already have completed it when the city loaded (durable completion).
    if (state.cityCompleted && state.cityCompleted[bKey] === building.level) {
      delete state.cityCompleted[bKey];
      saveKingdom(nk, ctx.userId, state);
      return JSON.stringify({ completed: bKey, newLevel: building.level, kingdom: state });
    }
    throw new Error('Building is not upgrading.');
  }

  const now = nowSeconds();
  if (now < building.upgradeFinishAt) {
    const remaining = building.upgradeFinishAt - now;
    throw new Error(`Upgrade not finished yet. ${remaining}s remaining.`);
  }

  cityFinish(state, bKey);
  if (state.cityCompleted) delete state.cityCompleted[bKey];

  saveKingdom(nk, ctx.userId, state);
  return JSON.stringify({ completed: bKey, newLevel: building.level, kingdom: state });
};

// RPC: train_troops
const rpcTrainTroops: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  const state = loadKingdom(nk, ctx.userId);
  if (!state) {
    throw new Error('Kingdom not initialized.');
  }
  syncPassiveResources(state);

  if (state.trainingQueue !== null) {
    throw new Error('Barracks is already training troops.');
  }
  if (state.ftue && !state.ftue.firstBatchDelivered) {
    throw new Error('Complete the first Barracks training order first.');
  }
  if (state.buildings.barracks.level < 1) {
    throw new Error('Open the Barracks first.');
  }

  const req: { troopType?: string; amount?: number } = payload ? JSON.parse(payload) : {};
  const troopType = (req.troopType || '').toLowerCase() as TroopType;
  const amount = Math.floor(req.amount || 0);

  if (VALID_TROOPS.indexOf(troopType) === -1) {
    throw new Error('Invalid troopType. Use: infantry, cavalry, ranged, siege');
  }
  if (amount <= 0 || amount > 500) {
    throw new Error('Amount must be between 1 and 500.');
  }

  // Package 22: higher tiers cost more and take longer.
  const tier = troopType === 'siege' ? 1 : troopTier(state, troopType);
  const foodCost = Math.round(amount * 10 * TIER_COST[tier - 1]);
  const timberCost = Math.round(amount * 5 * TIER_COST[tier - 1]);
  if (state.resources.food < foodCost || state.resources.timber < timberCost) {
    throw new Error(`Not enough resources. Need ${foodCost} food and ${timberCost} timber.`);
  }

  state.resources.food -= foodCost;
  state.resources.timber -= timberCost;
  const trainNow = nowSeconds();
  const durationSec = startTimer(state, 'training', 'training', `${amount} T${tier} ${troopType}`, Math.round(trainingBase(amount) * TIER_TIME[tier - 1]), trainNow);
  const finishAt = trainNow + durationSec;

  state.trainingQueue = { troopType: troopType, amount: amount, finishAt: finishAt, startAt: trainNow };
  trackQuest(state, 'train', amount);
  saveKingdom(nk, ctx.userId, state);

  return JSON.stringify({ trainingQueue: state.trainingQueue, kingdom: state });
};

// RPC: complete_training
const rpcCompleteTraining: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  const state = loadKingdom(nk, ctx.userId);
  if (!state) {
    throw new Error('Kingdom not initialized.');
  }
  if (!state.trainingQueue) {
    throw new Error('No active troop training.');
  }

  const now = nowSeconds();
  if (now < state.trainingQueue.finishAt) {
    throw new Error(`Training not finished yet. ${state.trainingQueue.finishAt - now}s remaining.`);
  }

  const { troopType, amount } = state.trainingQueue;
  settleDueTraining(state, now);

  saveKingdom(nk, ctx.userId, state);
  return JSON.stringify({ trained: troopType, amount: amount, kingdom: kingdomView(state), objective: nextObjective(state) });
};

// RPC: level_up_hero
const rpcLevelUpHero: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  const state = loadKingdom(nk, ctx.userId);
  if (!state) {
    throw new Error('Kingdom not initialized.');
  }
  syncPassiveResources(state);

  const req: { heroId?: string } = payload ? JSON.parse(payload) : {};
  if (!req.heroId) {
    throw new Error('Missing heroId.');
  }

  const owned = state.unlockedHeroes.filter((h) => h.heroId === req.heroId)[0];
  if (!owned) {
    throw new Error('Hero is not unlocked yet.');
  }

  if (owned.level >= heroCapOf(owned)) {
    throw new Error(`Hero is at the Lv.${heroCapOf(owned)} cap. Add a star to raise it.`);
  }
  const goldCost = 200 * owned.level;
  if (state.resources.gold < goldCost) {
    throw new Error(`Not enough gold. Need ${goldCost} gold.`);
  }

  state.resources.gold -= goldCost;
  owned.level += 1;
  state.might += 50;

  const def = ALL_HEROES.filter((h) => h.id === req.heroId)[0];
  const unlockedLore = {
    chapter1: def ? def.lore.chapter1 : '',
    chapter2: owned.level >= 5 && def ? def.lore.chapter2 : null,
    chapter3: owned.level >= 10 && def ? def.lore.chapter3 : null
  };

  saveKingdom(nk, ctx.userId, state);
  return JSON.stringify({ hero: owned, unlockedLore: unlockedLore, kingdom: state });
};

// RPC: get_world_map
const rpcGetWorldMap: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  // Base tiles plus the castles around the caller's own castle (not every castle in the Kingdom).
  const me = loadKingdom(nk, ctx.userId);
  const map = loadOrCreateWorldMap(nk, me ? me.coords : { x: 300, y: 300 }, 60, realmOfState(me));
  return JSON.stringify({ kingdomId: map.kingdomId, tileCount: map.tiles.length, tiles: map.tiles });
};

// RPC: march_to_tile (Monster Hunts & Resource Gathering)
const rpcMarchToTile: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  const state = loadKingdom(nk, ctx.userId);
  if (!state) {
    throw new Error('Kingdom not initialized.');
  }
  syncPassiveResources(state);

  const req: { tileId?: string } = payload ? JSON.parse(payload) : {};
  if (!req.tileId) {
    throw new Error('Missing tileId.');
  }

  if (req.tileId.indexOf('castle_') === 0) {
    throw new Error('PvP castle attacks require War mode.');
  }
  const map = loadOrCreateWorldMap(nk);
  const tile = map.tiles.filter((t) => t.id === req.tileId)[0];
  if (!tile) {
    throw new Error('Tile not found.');
  }
  if (tile.type === 'castle') {
    throw new Error('PvP castle attacks require War mode.');
  }

  let report = '';
  if (tile.type === 'monster') {
    const featherGain = tile.level;
    const goldGain = 250 * tile.level;
    state.materials.garudaFeather += featherGain;
    state.resources.gold += goldGain;
    state.might += 30 * tile.level;
    report = `Hunted ${tile.label} (Lv.${tile.level})! Earned ${featherGain} Garuda Feathers and ${goldGain} Gold.`;
  } else {
    const resGain = 400 * tile.level;
    state.resources.food += resGain;
    state.resources.timber += resGain;
    report = `Gathered ${tile.label} (Lv.${tile.level})! Earned ${resGain} Food & Timber.`;
  }

  saveKingdom(nk, ctx.userId, state);
  return JSON.stringify({ tileId: tile.id, outcome: 'victory', report: report, kingdom: state });
};

// RPC: play_dynasty_siege (Hero Defense Stages)
const rpcPlayDynastySiege: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  const state = loadKingdom(nk, ctx.userId);
  if (!state) {
    throw new Error('Kingdom not initialized.');
  }

  const req: { stage?: number } = payload ? JSON.parse(payload) : {};
  const stageNum = Math.floor(req.stage || 1);
  const stageDef = SIEGE_STAGES.filter((s) => s.stage === stageNum)[0];
  if (!stageDef) {
    throw new Error('Invalid Dynasty Siege stage.');
  }
  if (stageNum > state.siegeStageCleared + 1) {
    throw new Error(`Clear Stage ${state.siegeStageCleared + 1} first.`);
  }

  let squadPower = 500;
  for (let i = 0; i < state.unlockedHeroes.length; i++) {
    const owned = state.unlockedHeroes[i];
    const def = ALL_HEROES.filter((h) => h.id === owned.heroId)[0];
    squadPower += (def ? def.basePower : 500) + owned.level * 100;
  }

  const victory = squadPower >= stageDef.enemyPower;
  if (!victory) {
    return JSON.stringify({
      stage: stageNum,
      victory: false,
      squadPower: squadPower,
      enemyPower: stageDef.enemyPower,
      message: 'Defeated! Level up your Heroes or forge Gear.'
    });
  }

  state.resources.gold += stageDef.rewardGold;
  state.materials[stageDef.rewardMaterial] += stageDef.rewardMaterialQty;
  if (stageNum > state.siegeStageCleared) {
    state.siegeStageCleared = stageNum;
    state.might += 200;
  }

  saveKingdom(nk, ctx.userId, state);
  return JSON.stringify({
    stage: stageNum,
    victory: true,
    squadPower: squadPower,
    rewards: {
      gold: stageDef.rewardGold,
      material: stageDef.rewardMaterial,
      qty: stageDef.rewardMaterialQty
    },
    kingdom: state
  });
};

// RPC: forge_gear
const rpcForgeGear: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  const state = loadKingdom(nk, ctx.userId);
  if (!state) {
    throw new Error('Kingdom not initialized.');
  }

  const req: { gearId?: string } = payload ? JSON.parse(payload) : {};
  const gear = GEAR_CATALOG.filter((g) => g.id === req.gearId)[0];
  if (!gear) {
    throw new Error('Invalid gearId.');
  }
  if (state.ownedGear.indexOf(gear.id) !== -1) {
    throw new Error('You already own this gear.');
  }
  if (
    state.materials.garudaFeather < gear.materialCost.garudaFeather ||
    state.materials.ironIngot < gear.materialCost.ironIngot
  ) {
    throw new Error('Not enough crafting materials.');
  }

  state.materials.garudaFeather -= gear.materialCost.garudaFeather;
  state.materials.ironIngot -= gear.materialCost.ironIngot;
  state.ownedGear.push(gear.id);
  state.might += 150;

  saveKingdom(nk, ctx.userId, state);
  return JSON.stringify({ forged: gear, kingdom: state });
};

// RPC: equip_gear
const rpcEquipGear: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  const state = loadKingdom(nk, ctx.userId);
  if (!state) {
    throw new Error('Kingdom not initialized.');
  }

  const req: { gearId?: string } = payload ? JSON.parse(payload) : {};
  const gear = GEAR_CATALOG.filter((g) => g.id === req.gearId)[0];
  if (!gear) {
    throw new Error('Invalid gearId.');
  }
  if (state.ownedGear.indexOf(gear.id) === -1) {
    throw new Error('You do not own this gear yet.');
  }

  state.equippedGear[gear.slot] = gear.id;
  state.might += 100;
  saveKingdom(nk, ctx.userId, state);

  return JSON.stringify({ equippedSlot: gear.slot, gearId: gear.id, kingdom: state });
};

// RPC: use_item
const rpcUseItem: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) {
    throw new Error('Unauthorized');
  }
  const state = loadKingdom(nk, ctx.userId);
  if (!state) {
    throw new Error('Kingdom not initialized.');
  }

  const req: { itemId?: string; targetBuilding?: keyof KingdomState['buildings'] } = payload ? JSON.parse(payload) : {};
  const item = ITEM_CATALOG.filter((it) => it.id === req.itemId)[0];
  if (!item) {
    throw new Error('Invalid itemId.');
  }
  const count = state.inventory[item.id] || 0;
  if (count <= 0) {
    throw new Error(`You have 0 of ${item.name}.`);
  }

  const now = nowSeconds();
  if (item.id === 'item_peace_shield_4h') {
    state.activeBuffs.shieldUntil = Math.max(now, state.activeBuffs.shieldUntil) + item.durationSec;
  } else if (item.id === 'item_anti_scout_8h') {
    state.activeBuffs.antiScoutUntil = Math.max(now, state.activeBuffs.antiScoutUntil) + item.durationSec;
  } else if (item.id === 'item_guardians_seal') {
    state.activeBuffs.guardiansSealArmed = true;
  } else if (item.id === 'item_speedup_15m') {
    const bKey = req.targetBuilding || 'farm';
    const b = state.buildings[bKey];
    if (!b || b.upgradeFinishAt === 0) {
      throw new Error('Target building is not currently upgrading.');
    }
    const sp = cutFinish(b.upgradeFinishAt, item.durationSec, now);
    b.upgradeFinishAt = sp.finishAt;
    recordShortcut(state, `construction:${bKey}`, 'speedup', item.name, sp.taken, now);
  }

  state.inventory[item.id] = count - 1;
  saveKingdom(nk, ctx.userId, state);

  return JSON.stringify({ usedItem: item.id, remaining: state.inventory[item.id], kingdom: state });
};

// Nakama lets every signed-in client use its storage directly. A new player could then write their own
// kingdom (any amount of Gems) before choosing a nation. The game only talks through RPCs, so the
// direct storage calls are refused; server code (nk.storageWrite) is not affected.
const refuseWriteStorage: nkruntime.BeforeHookFunction<nkruntime.WriteStorageObjectsRequest> = function () {
  throw new Error('Not available.');
};
const refuseDeleteStorage: nkruntime.BeforeHookFunction<nkruntime.DeleteStorageObjectsRequest> = function () {
  throw new Error('Not available.');
};
const refuseReadStorage: nkruntime.BeforeHookFunction<nkruntime.ReadStorageObjectsRequest> = function () {
  throw new Error('Not available.');
};
const refuseListStorage: nkruntime.BeforeHookFunction<nkruntime.ListStorageObjectsRequest> = function () {
  throw new Error('Not available.');
};

function InitModule(
  _ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  _nk: nkruntime.Nakama,
  initializer: nkruntime.Initializer
): void {
  initializer.registerBeforeWriteStorageObjects(refuseWriteStorage);
  initializer.registerBeforeDeleteStorageObjects(refuseDeleteStorage);
  initializer.registerBeforeReadStorageObjects(refuseReadStorage);
  initializer.registerBeforeListStorageObjects(refuseListStorage);
  // Index castles placed before the cell index (once), so the first sign-ups after a deploy stay fast.
  try { ensureCastleCells(_nk); } catch (e) { logger.warn('castle cell index: %s', String(e)); }
  initializer.registerRpc('choose_nation', rpcChooseNation);
  initializer.registerRpc('get_kingdom', rpcGetKingdom);
  initializer.registerRpc('list_heroes', rpcListHeroes);
  initializer.registerRpc('upgrade_building', rpcUpgradeBuilding);
  initializer.registerRpc('get_city', rpcGetCity);
  initializer.registerRpc('complete_building', rpcCompleteBuilding);
  initializer.registerRpc('train_troops', rpcTrainTroops);
  initializer.registerRpc('complete_training', rpcCompleteTraining);
  initializer.registerRpc('level_up_hero', rpcLevelUpHero);
  initializer.registerRpc('get_world_map', rpcGetWorldMap);
  initializer.registerRpc('guild_help', rpcGuildHelp);
  initializer.registerRpc('march_to_tile', rpcAcMarchToTile); // package 37: rate limits and restrictions
  initializer.registerRpc('play_dynasty_siege', rpcPlayDynastySiege);
  initializer.registerRpc('forge_gear', rpcForgeGear);
  initializer.registerRpc('armory', rpcArmory);
  initializer.registerRpc('forge_craft', rpcForgeCraft);
  initializer.registerRpc('gear_equip', rpcGearEquip);
  initializer.registerRpc('gear_unequip', rpcGearUnequip);
  initializer.registerRpc('hospital_heal', rpcHospitalHeal);
  initializer.registerRpc('inventory', rpcInventory);
  initializer.registerRpc('item_use', rpcItemUse);
  initializer.registerRpc('troop_status', rpcTroopStatus);
  initializer.registerRpc('mail_list', rpcMailList);
  initializer.registerRpc('mail_read', rpcMailRead);
  initializer.registerRpc('mail_claim', rpcMailClaim);
  initializer.registerRpc('mail_delete', rpcMailDelete);
  initializer.registerRpc('guild_mail_send', rpcGuildMailSend);
  initializer.registerRpc('report_list', rpcReportList);
  initializer.registerRpc('report_view', rpcReportView);
  initializer.registerRpc('report_share', rpcReportShare);
  initializer.registerRpc('scout_tile', rpcAcScoutTile); // package 37: rate limits and restrictions
  initializer.registerRpc('dev_castle_defeat', rpcDevCastleDefeat);
  initializer.registerRpc('timer_breakdown', rpcTimerBreakdown);
  initializer.registerRpc('preset_list', rpcPresetList);
  initializer.registerRpc('preset_save', rpcPresetSave);
  initializer.registerRpc('preset_delete', rpcPresetDelete);
  initializer.registerRpc('battle_plan', rpcBattlePlan);
  initializer.registerRpc('battle_explain', rpcBattleExplain);
  initializer.registerRpc('battle_replay', rpcBattleReplay);
  initializer.registerRpc('guild_create', rpcGuildCreate);
  initializer.registerRpc('guild_list', rpcGuildList);
  initializer.registerRpc('guild_view', rpcGuildView);
  initializer.registerRpc('guild_join', rpcGuildJoin);
  initializer.registerRpc('guild_decide', rpcGuildDecide);
  initializer.registerRpc('guild_leave', rpcGuildLeave);
  initializer.registerRpc('guild_kick', rpcGuildKick);
  initializer.registerRpc('guild_set_role', rpcGuildSetRole);
  initializer.registerRpc('guild_edit', rpcGuildEdit);
  initializer.registerRpc('guild_chat_send', rpcAcGuildChatSend); // package 37: rate limits and restrictions
  initializer.registerRpc('guild_chat_report', rpcGuildChatReport);
  initializer.registerRpc('guild_chat_hide', rpcGuildChatHide);
  initializer.registerRpc('guild_mute', rpcGuildMute);
  initializer.registerRpc('guild_help_request', rpcGuildHelpRequest);
  initializer.registerRpc('guild_help_all', rpcGuildHelpAll);
  initializer.registerRpc('guild_donate', rpcAcGuildDonate); // package 37: rate limits and restrictions
  initializer.registerRpc('guild_pin_add', rpcGuildPinAdd);
  initializer.registerRpc('guild_pin_remove', rpcGuildPinRemove);
  initializer.registerRpc('dev_guild_bot', rpcDevGuildBot);
  initializer.registerRpc('citadel_view', rpcCitadelView);
  initializer.registerRpc('rally_start', rpcAcRallyStart); // package 37: rate limits and restrictions
  initializer.registerRpc('rally_join', rpcAcRallyJoin); // package 37: rate limits and restrictions
  initializer.registerRpc('rally_leave', rpcRallyLeave);
  initializer.registerRpc('rally_cancel', rpcRallyCancel);
  initializer.registerRpc('dev_guild_advance', rpcDevGuildAdvance);
  initializer.registerRpc('guild_rules_set', rpcGuildRulesSet);
  initializer.registerRpc('guild_notice_post', rpcGuildNoticePost);
  initializer.registerRpc('guild_notice_remove', rpcGuildNoticeRemove);
  initializer.registerRpc('guild_op_pin', rpcGuildOpPin);
  initializer.registerRpc('guild_op_rsvp', rpcGuildOpRsvp);
  initializer.registerRpc('guild_op_contribute', rpcGuildOpContribute);
  initializer.registerRpc('guild_op_cancel', rpcGuildOpCancel);
  initializer.registerRpc('event_hub', rpcEventHub);
  initializer.registerRpc('daily_view', rpcDailyView);
  initializer.registerRpc('campaign_list', rpcCampaignList);
  initializer.registerRpc('daily_claim', rpcDailyClaim);
  initializer.registerRpc('daily_chest', rpcDailyChest);
  initializer.registerRpc('achievement_claim', rpcAchievementClaim);
  initializer.registerRpc('treasury_claim', rpcTreasuryClaim);
  initializer.registerRpc('dev_daily', rpcDevDaily);
  initializer.registerRpc('dev_settle_now', rpcDevSettleNow);
  initializer.registerRpc('push_register', rpcPushRegister); // package 50
  initializer.registerRpc('push_unregister', rpcPushUnregister);
  initializer.registerRpc('dev_push', rpcDevPush);
  initializer.registerRpc('dev_map_events', rpcDevMapEvents);
  initializer.registerRpc('dev_ambush', rpcDevAmbush);
  initializer.registerRpc('dev_war_front', rpcDevWarFront);
  initializer.registerRpc('dev_war_spoils', rpcDevWarSpoils);
  initializer.registerRpc('mod_reports', rpcModReports);
  initializer.registerRpc('mod_resolve', rpcModResolve);
  initializer.registerRpc('dev_make_moderator', rpcDevMakeModerator);
  initializer.registerMatch(SETTLER_MODULE, {
    matchInit: settlerInit,
    matchJoinAttempt: settlerJoinAttempt,
    matchJoin: settlerJoin,
    matchLeave: settlerLeave,
    matchLoop: settlerLoop,
    matchTerminate: settlerTerminate,
    matchSignal: settlerSignal
  });
  try {
    ensureSettler(_nk, logger); // settles castle arrivals, rallies and the Throne War in the background
  } catch (e) {
    logger.error('could not start the settler: %s', String(e));
  }
  initializer.registerRpc('throne_register', rpcThroneRegister);
  initializer.registerRpc('throne_march', rpcThroneMarch);
  initializer.registerRpc('throne_withdraw', rpcThroneWithdraw);
  initializer.registerRpc('throne_claim', rpcThroneClaim);
  initializer.registerRpc('dev_throne_schedule', rpcDevThroneSchedule);
  initializer.registerRpc('dev_throne_advance', rpcDevThroneAdvance);
  initializer.registerRpc('dev_throne_set', rpcDevThroneSet);
  initializer.registerRpc('pvp_status', rpcPvpStatus);
  initializer.registerRpc('castle_view', rpcCastleView);
  initializer.registerRpc('pvp_dispatch', rpcAcPvpDispatch); // package 37: rate limits and restrictions
  initializer.registerRpc('pvp_recall', rpcPvpRecall);
  initializer.registerRpc('dev_set_building', rpcDevSetBuilding);
  initializer.registerRpc('dev_pvp_arrive', rpcDevPvpArrive);
  initializer.registerRpc('equip_gear', rpcEquipGear);
  initializer.registerRpc('use_item', rpcUseItem);
  initializer.registerRpc('start_research', rpcStartResearch);
  initializer.registerRpc('complete_research', rpcCompleteResearch);
  initializer.registerRpc('upgrade_talent', rpcUpgradeTalent);
  initializer.registerRpc('deposit_gem_bank', rpcDepositGemBank);
  initializer.registerRpc('claim_gem_bank', rpcClaimGemBank);
  initializer.registerRpc('trigger_hunting_trap', rpcTriggerHuntingTrap);
  initializer.registerRpc('rally_hunting_trap', rpcRallyHuntingTrap);
  initializer.registerRpc('attack_wonder', rpcAttackWonder);
  initializer.registerRpc('get_wonder_status', rpcGetWonderStatus);
  initializer.registerRpc('get_kvk_status', rpcGetKvkStatus);
  initializer.registerRpc('submit_kvk_prep', rpcSubmitKvkPrep);
  initializer.registerRpc('kvk_battle_clash', rpcKvkBattleClash);
  initializer.registerRpc('revive_kvk_troops', rpcReviveKvkTroops);
  initializer.registerRpc('get_mail_inbox', rpcGetMailInbox);
  initializer.registerRpc('claim_daily_quest', rpcClaimDailyQuest);
  initializer.registerRpc('play_colosseum', rpcPlayColosseum);
  initializer.registerRpc('trade_cargo_ship', rpcTradeCargoShip);
  // Milestone A — first playable
  initializer.registerRpc('get_objective', rpcGetObjective);
  initializer.registerRpc('ftue_intro_seen', rpcFtueIntroSeen);
  initializer.registerRpc('siege_start', rpcSiegeStart);
  initializer.registerRpc('siege_finish', rpcSiegeFinish);
  initializer.registerRpc('rebuild_step', rpcRebuildStep);
  initializer.registerRpc('train_first_batch', rpcTrainFirstBatch);
  initializer.registerRpc('practice_complete', rpcPracticeComplete);
  initializer.registerRpc('campaign_start', rpcCampaignStart);
  initializer.registerRpc('campaign_finish', rpcCampaignFinish);
  initializer.registerRpc('dev_grant', rpcDevGrant);
  // Package 26 additions: VIP ladder (storage caps live in syncPassiveResources)
  initializer.registerRpc('vip_view', rpcVipView);
  initializer.registerRpc('vip_claim', rpcVipClaim);
  // Package 32: live-ops engine
  initializer.registerRpc('pass_view', rpcPassView);
  initializer.registerRpc('pass_claim', rpcPassClaim);
  initializer.registerRpc('pass_challenge_claim', rpcPassChallengeClaim);
  initializer.registerRpc('season_finale_claim', rpcSeasonFinaleClaim);
  initializer.registerRpc('liveops_config', rpcLiveopsConfig);
  initializer.registerRpc('gm_config_get', rpcGmConfigGet);
  initializer.registerRpc('gm_config_set', rpcGmConfigSet);
  initializer.registerRpc('gm_economy_dashboard', rpcGmEconomyDashboard);
  initializer.registerRpc('gm_kingdoms', rpcGmKingdoms); // package 46: Kingdom overflow
  initializer.registerRpc('gm_kingdom_merge', rpcGmKingdomMerge);
  initializer.registerRpc('gm_kingdom_merge_rollback', rpcGmKingdomMergeRollback);
  initializer.registerRpc('kingdom_info', rpcKingdomInfo);
  initializer.registerRpc('kingdom_migrate', rpcKingdomMigrate);
  initializer.registerRpc('account_links', rpcAccountLinks);
  initializer.registerRpc('signature_items', rpcSignatureCatalog);
  initializer.registerRpc('web_topup_paid', rpcWebTopupPaid);
  initializer.registerRpc('web_shop_catalog', rpcWebShopCatalog); // package 51
  initializer.registerRpc('web_topup_lookup', rpcWebTopupLookup);
  // Package 52: weather forecast, Gold Rush meteor, Wandering Merchant
  initializer.registerRpc('map_events', rpcMapEvents);
  initializer.registerRpc('ambush_camp', rpcAmbushCamp);
  initializer.registerRpc('castle_banner', rpcCastleBanner);
  // Package 54: turn a march, Champion Duel (pvp_dispatch duel:true), War Heat-Map
  initializer.registerRpc('march_redirect', rpcMarchRedirect);
  initializer.registerRpc('war_front', rpcWarFront);
  initializer.registerRpc('gather_order', rpcGatherOrder);
  initializer.registerRpc('war_spoils', rpcWarSpoils);
  initializer.registerRpc('royal_realm', rpcRoyalRealm); // package 56
  initializer.registerRpc('kings_council', rpcKingsCouncil); // package 57
  initializer.registerRpc('dev_rivalry', rpcDevRivalry); // package 57
  initializer.registerRpc('dev_territory', rpcDevTerritory); // package 58
  initializer.registerRpc('tribe_alliance', rpcTribeAlliance); // package 59
  initializer.registerRpc('front_tribe_bid', rpcFrontTribeBid); // package 59
  initializer.registerRpc('behemoth', rpcBehemoth); // package 59
  initializer.registerRpc('behemoth_summon', rpcBehemothSummon); // package 59
  initializer.registerRpc('dev_behemoth', rpcDevBehemoth); // package 59
  initializer.registerRpc('war_report_card', rpcWarReportCard); // package 60
  initializer.registerRpc('grand_emperor', rpcGrandEmperor); // package 60
  initializer.registerRpc('dev_glory', rpcDevGlory); // package 60
  initializer.registerRpc('kvk_teleport', rpcKvkTeleport); // package 61
  initializer.registerRpc('gold_rush', rpcGoldRush);
  initializer.registerRpc('merchant_buy', rpcMerchantBuy);
  initializer.registerRpc('creator_code', rpcCreatorCode);
  initializer.registerRpc('gm_commerce', rpcGmCommerce);
  initializer.registerRpc('dev_web_order', rpcDevWebOrder);
  initializer.registerRpc('hero_awaken', rpcHeroAwaken);
  initializer.registerRpc('hero_ransom', rpcHeroRansom);
  initializer.registerRpc('ransom_claim', rpcRansomClaim);
  initializer.registerRpc('replay_view', rpcReplayView);
  initializer.registerRpc('comeback', rpcComeback);
  initializer.registerRpc('kingdom_gazette', rpcKingdomGazette);
  initializer.registerRpc('gm_expansion', rpcGmExpansion);
  initializer.registerRpc('gm_blitz', rpcGmBlitz);
  initializer.registerRpc('blitz_view', rpcBlitzView);
  initializer.registerRpc('blitz_enter', rpcBlitzEnter);
  initializer.registerRpc('blitz_claim', rpcBlitzClaim);
  initializer.registerRpc('throne_room', rpcThroneRoom);
  initializer.registerRpc('throne_respect', rpcThroneRespect);
  initializer.registerRpc('dev_expansion', rpcDevExpansion);
  initializer.registerRpc('beast', rpcBeast);
  initializer.registerRpc('trial_of_ages', rpcTrial);
  initializer.registerRpc('relics', rpcRelics);
  initializer.registerRpc('royal_decree', rpcRoyalDecree);
  initializer.registerRpc('festival', rpcFestival);
  initializer.registerRpc('gm_festival', rpcGmFestival);
  initializer.registerRpc('dev_pve', rpcDevPve);
  initializer.registerRpc('weather_horn', rpcWeatherHorn);
  initializer.registerRpc('outpost_claim', rpcOutpostClaim);
  initializer.registerRpc('world_boss', rpcWorldBoss);
  initializer.registerRpc('monster_lure', rpcMonsterLure);
  initializer.registerRpc('caravan', rpcCaravan);
  initializer.registerRpc('field_view', rpcFieldView);
  initializer.registerRpc('boosts_resume', rpcBoostsResume);
  initializer.registerRpc('guild_muster', rpcGuildMuster);
  initializer.registerRpc('ceasefire', rpcCeasefire);
  initializer.registerRpc('supply_drop', rpcSupplyDrop);
  initializer.registerRpc('shrine', rpcShrine);
  initializer.registerRpc('tribe_scout', rpcTribeScout);
  initializer.registerRpc('water_view', rpcWaterView);
  initializer.registerRpc('bridge', rpcBridge);
  initializer.registerRpc('harbour', rpcHarbour);
  initializer.registerRpc('bounties', rpcBounties);
  initializer.registerRpc('lantern_gift', rpcLanternGift);
  initializer.registerRpc('fireworks_gift', rpcFireworksGift);
  initializer.registerRpc('royal_mark', rpcRoyalMark);
  initializer.registerRpc('dev_items_final', rpcDevItemsFinal);
  initializer.registerRpc('dev_tactics', rpcDevTactics);
  initializer.registerRpc('dev_battle_autoplay', rpcDevBattleAutoplay);
  initializer.registerRpc('dev_vip', rpcDevVip);
  initializer.registerRpc('dev_pass', rpcDevPass);
  // Packages 29 + 30 — Daily and Endless Siege, remote siege variants, Quick Play
  ensureEndlessLeaderboard(_nk);
  initializer.registerRpc('siege_modes', rpcSiegeModes);
  initializer.registerRpc('daily_siege_start', rpcDailySiegeStart);
  initializer.registerRpc('daily_siege_finish', rpcDailySiegeFinish);
  initializer.registerRpc('siege_practice_start', rpcSiegePracticeStart);
  initializer.registerRpc('siege_practice_finish', rpcSiegePracticeFinish);
  initializer.registerRpc('endless_siege_start', rpcEndlessSiegeStart);
  initializer.registerRpc('endless_siege_finish', rpcEndlessSiegeFinish);
  initializer.registerRpc('siege_config_view', rpcSiegeConfigView);
  initializer.registerRpc('siege_config_publish', rpcSiegeConfigPublish);
  initializer.registerRpc('siege_config_rollback', rpcSiegeConfigRollback);
  initializer.registerRpc('dev_siege_config_reset', rpcDevSiegeConfigReset);
  initializer.registerRpc('quick_play', rpcQuickPlay);
  // Package 22 — research, troop tiers, specialists, Lord Talents, gear rarity and presets
  initializer.registerRpc('progression_view', rpcProgressionView);
  initializer.registerRpc('research_start', rpcResearchStart);
  initializer.registerRpc('talent_upgrade', rpcTalentUpgrade);
  initializer.registerRpc('talent_reset', rpcTalentReset);
  initializer.registerRpc('specialist_train', rpcSpecialistTrain);
  initializer.registerRpc('gear_combine', rpcGearCombine);
  initializer.registerRpc('gear_preset_save', rpcGearPresetSave);
  initializer.registerRpc('gear_preset_apply', rpcGearPresetApply);
  initializer.registerRpc('dev_progression', rpcDevProgression);
  // Package 20 — hero roster: acquisition, stars, lead and Governor slots, lore
  initializer.registerRpc('hero_roster', rpcHeroRoster);
  initializer.registerRpc('hero_recruit', rpcHeroRecruit);
  initializer.registerRpc('hero_star_up', rpcHeroStarUp);
  initializer.registerRpc('hero_level_up', rpcHeroLevelUp);
  initializer.registerRpc('hero_assign', rpcHeroAssign);
  initializer.registerRpc('tavern_exchange', rpcTavernExchange);
  initializer.registerRpc('hero_campaign_target', rpcHeroCampaignTarget);
  initializer.registerRpc('dev_hero', rpcDevHero);
  // Packages 27 + 38 — notification settings, quiet hours, account recovery
  initializer.registerRpc('notify_get', rpcNotifyGet);
  initializer.registerRpc('notify_set', rpcNotifySet);
  initializer.registerRpc('recovery_status', rpcRecoveryStatus);
  initializer.registerRpc('recovery_code_create', rpcRecoveryCreate);
  initializer.registerRpc('recovery_code_revoke', rpcRecoveryRevoke);
  initializer.registerRpc('dev_siege_new_day', rpcDevSiegeNewDay);
  // Milestone B — Kingdom map, marches and gathering
  initializer.registerRpc('map_view', rpcMapView);
  initializer.registerRpc('map_search', rpcMapSearch);
  initializer.registerRpc('march_preview', rpcMarchPreview);
  initializer.registerRpc('march_dispatch', rpcAcMarchDispatch); // package 37: rate limits and restrictions
  initializer.registerRpc('march_recall', rpcMarchRecall);
  initializer.registerRpc('bookmark_save', rpcBookmarkSave);
  initializer.registerRpc('bookmark_delete', rpcBookmarkDelete);
  initializer.registerRpc('dev_advance_marches', rpcDevAdvanceMarches);
  // Package 24: Guild progression
  initializer.registerRpc('guild_progress', rpcGuildProgress);
  initializer.registerRpc('guild_set_rank', rpcGuildSetRank);
  initializer.registerRpc('guild_emblem_set', rpcGuildEmblemSet);
  initializer.registerRpc('guild_gift_claim', rpcGuildGiftClaim);
  initializer.registerRpc('guild_fest_claim', rpcGuildFestClaim);
  initializer.registerRpc('dev_guild_progress', rpcDevGuildProgress);
  // Package 25: Kingdom Chronicle and leaderboards
  initializer.registerRpc('chronicle_view', rpcChronicleView);
  initializer.registerRpc('leaderboards', rpcLeaderboards);
  initializer.registerRpc('dev_chronicle', rpcDevChronicle);
  // Package 26: Economy and shop
  initializer.registerRpc('shop_view', rpcShopView);
  initializer.registerRpc('shop_buy', rpcShopBuy);
  initializer.registerRpc('shop_purchase', rpcAcShopPurchase); // package 37: rate limits and restrictions
  initializer.registerRpc('shop_restore', rpcShopRestore);
  initializer.registerRpc('cosmetic_equip', rpcCosmeticEquip);
  initializer.registerRpc('economy_view', rpcEconomyView);
  initializer.registerRpc('fair_play_report', rpcFairPlayReport);
  initializer.registerRpc('dev_test_receipt', rpcDevTestReceipt);
  // Package 28: Operations
  initializer.registerRpc('gm_lookup', rpcGmLookup);
  initializer.registerRpc('gm_battle_log', rpcGmBattleLog);
  initializer.registerRpc('gm_economy_log', rpcGmEconomyLog);
  initializer.registerRpc('gm_grant', rpcGmGrant);
  initializer.registerRpc('gm_refund', rpcGmRefund);
  initializer.registerRpc('gm_economy_review', rpcGmEconomyReview);
  initializer.registerRpc('gm_audit', rpcGmAudit);
  initializer.registerRpc('gm_telemetry', rpcGmTelemetry);
  initializer.registerRpc('gm_tickets', rpcGmTickets);
  initializer.registerRpc('gm_ticket_reply', rpcGmTicketReply);
  initializer.registerRpc('gm_events_publish', rpcGmEventsPublish);
  initializer.registerRpc('gm_events_rollback', rpcGmEventsRollback);
  initializer.registerRpc('ops_health', rpcOpsHealth);
  initializer.registerRpc('telemetry_report', rpcTelemetryReport);
  // Package 35: Hero Arena
  initializer.registerRpc('arena_view', rpcArenaView);
  initializer.registerRpc('arena_team_set', rpcArenaTeamSet);
  initializer.registerRpc('arena_find', rpcAcArenaFind);
  initializer.registerRpc('arena_fight', rpcAcArenaFight);
  initializer.registerRpc('dev_arena', rpcDevArena);
  // Package 37: anti-cheat and fraud
  initializer.registerRpc('gm_ac_alerts', rpcGmAcAlerts);
  initializer.registerRpc('gm_ac_review', rpcGmAcReview);
  initializer.registerRpc('gm_ac_appeal_resolve', rpcGmAcAppealResolve);
  initializer.registerRpc('gm_ac_stats', rpcGmAcStats);
  initializer.registerRpc('standing_view', rpcStandingView);
  initializer.registerRpc('standing_appeal', rpcStandingAppeal);
  initializer.registerRpc('dev_ac', rpcDevAc);
  // Package 17: Battle Planner for castle attacks and Citadel rallies
  initializer.registerRpc('battle_plan_castle', rpcBattlePlanCastle);
  initializer.registerRpc('battle_plan_rally', rpcBattlePlanRally);
  // Packages 47, 33, 34 and 31: Guild Shop, Hero Banner, monthly card, share cards and referrals.
  initializer.registerRpc('guild_shop_view', rpcGuildShopView);
  initializer.registerRpc('guild_shop_buy', rpcGuildShopBuy);
  initializer.registerRpc('banner_view', rpcBannerView);
  initializer.registerRpc('banner_draw', rpcBannerDraw);
  initializer.registerRpc('monthly_card_claim', rpcMonthlyCardClaim);
  initializer.registerRpc('share_consent', rpcShareConsent);
  initializer.registerRpc('share_card', rpcShareCard);
  initializer.registerRpc('referral_view', rpcReferralView);
  initializer.registerRpc('referral_redeem', rpcReferralRedeem);
  initializer.registerRpc('dev_guild_credits', rpcDevGuildCredits);
  initializer.registerRpc('dev_banner', rpcDevBanner);
  initializer.registerRpc('dev_referral', rpcDevReferral);
  // Package 48: Royal appointment schedule.
  initializer.registerRpc('royal_view', rpcRoyalView);
  initializer.registerRpc('royal_apply', rpcRoyalApply);
  initializer.registerRpc('royal_decide', rpcRoyalDecide);
  initializer.registerRpc('royal_steward', rpcRoyalSteward);
  initializer.registerRpc('dev_royal', rpcDevRoyal);
  // Package 39: Weekly Fortress War and two-Kingdom KvK.
  initializer.registerRpc('front_view', rpcFrontView);
  initializer.registerRpc('front_register', rpcFrontRegister);
  initializer.registerRpc('front_send', rpcFrontSend);
  initializer.registerRpc('front_revive', rpcFrontRevive);
  initializer.registerRpc('front_claim', rpcFrontClaim);
  initializer.registerRpc('gm_kvk_match', rpcGmKvkMatch);
  initializer.registerRpc('dev_front', rpcDevFront);
  // Package 41: Guild and hero social systems.
  initializer.registerRpc('guild_social_view', rpcGuildSocialView);
  initializer.registerRpc('guild_fortress', rpcGuildFortress);
  initializer.registerRpc('guild_tech', rpcGuildTech);
  initializer.registerRpc('guild_chat_translate', rpcGuildChatTranslate);
  initializer.registerRpc('guild_autojoin', rpcGuildAutoJoin);
  initializer.registerRpc('hero_lend', rpcHeroLend);
  initializer.registerRpc('guild_mentor', rpcGuildMentor);
  initializer.registerRpc('dev_guild_social', rpcDevGuildSocial);
  // Package 40: Larger war modes (on the package 39 war-front engine).
  initializer.registerRpc('gm_war_mode_start', rpcGmWarModeStart);
  initializer.registerRpc('gm_war_mode_abort', rpcGmWarModeAbort);
  initializer.registerRpc('support_ticket_create', rpcSupportTicketCreate);
  initializer.registerRpc('support_tickets', rpcSupportTickets);
  initializer.registerRpc('live_events', rpcLiveEvents);
  initializer.registerRpc('live_event_claim', rpcLiveEventClaim);
  logger.info('Crown of Dynasties Nakama module loaded (25 Launch Heroes, 32 RPCs + Milestone A first-playable RPCs).');
}
