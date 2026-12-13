// Package 21 — City progression.
// The full v1.0 city: Castle through level 25 and every planned building, each unlocked by a
// Castle level. Rules:
//   * No building may rise above the Castle's level; the Castle needs the Wall at its level.
//   * Two builders: at most two constructions run at once.
//   * Costs grow with level: Food and Timber always, Stone from level 5, Gold from level 10.
//   * A finished construction completes on its own the next time the city loads (get_city /
//     get_kingdom), so a queue that ends while the app is closed is never lost. complete_building
//     still works and is safe to call after that.
//   * The Vault protects part of Food, Timber and Gold from castle raids.
// Effects of buildings whose system is not built yet say so ("Opens with ...") instead of
// promising a bonus the server does not apply.

const CITY_MAX_LEVEL = 25;
const CITY_BUILDERS = 2;
// Package 26: VIP 6 adds a third builder (convenience, no combat power).
function cityBuildersOf(state: KingdomState): number {
  return CITY_BUILDERS + vipPerksOf(state).extraBuilders + (itemEffectActive(state, 'builder_contract', nowSeconds()) ? 1 : 0); // 2nd Builder Contract (package 45)
}
const VAULT_PROTECT_PER_LEVEL = 5000; // of each of Food, Timber and Gold
const ACADEMY_RESEARCH_PERCENT = 2; // research time per Academy level
const QUARRY_STONE_PER_LEVEL = 2; // per second, on top of the base trickle
const ORE_MINE_PER_LEVEL = 2;

type CityGroup = 'core' | 'military' | 'resource' | 'landmark';

interface CityBuildingDef {
  key: string;
  name: string;
  group: CityGroup;
  unlockCastle: number;
  summary: string;
  effect: (level: number) => string;
}

const CITY_BUILDINGS: CityBuildingDef[] = [
  { key: 'castle', name: 'Castle', group: 'core', unlockCastle: 1, summary: 'The heart of the city. Its level caps every other building.',
    effect: (l) => `Buildings up to Lv.${l} · ${l >= 5 ? 3 : 2} march slots · research ${Math.min(75, RESEARCH_CASTLE_PERCENT * Math.max(0, l - 1))}% faster` },
  { key: 'wall', name: 'Wall & Gate', group: 'core', unlockCastle: 1, summary: 'Defends the garrison against castle attacks.',
    effect: (l) => `Garrison defense +${WALL_BONUS_PERCENT * Math.max(0, l - 1)}% · allows Castle Lv.${l + 1}` },
  { key: 'watchtower', name: 'Watchtower', group: 'core', unlockCastle: 1, summary: 'Early warning for scouts and attacks.',
    effect: (l) => l >= 3 ? 'Shows attackers, troop counts, reinforcements and heroes' : l >= 2 ? 'Shows who is coming and troops by type' : 'Warns of incoming marches' },
  { key: 'farm', name: 'Farm', group: 'resource', unlockCastle: 1, summary: 'Grows Food outside the wall.',
    effect: (l) => `${(5 * l * 3600).toLocaleString()} Food per hour` },
  { key: 'lumberMill', name: 'Lumber Mill', group: 'resource', unlockCastle: 1, summary: 'Cuts Timber outside the wall.',
    effect: (l) => `${(3 * l * 3600).toLocaleString()} Timber per hour` },
  { key: 'barracks', name: 'Barracks', group: 'military', unlockCastle: 1, summary: 'Trains Infantry, Cavalry and Ranged troops.',
    effect: (l) => `Training ${TRAINING_BARRACKS_PERCENT * Math.max(0, l - 1)}% faster` },
  { key: 'hospital', name: 'Hospital', group: 'military', unlockCastle: 1, summary: 'Holds and heals wounded troops.',
    effect: (l) => `${HOSPITAL_CAPACITY_PER_LEVEL * Math.max(1, l)} beds · healing ${Math.round(100 * (1 - 1 / Math.max(1, l)))}% faster` },
  { key: 'embassy', name: 'Embassy', group: 'core', unlockCastle: 1, summary: 'Houses Guild reinforcements.',
    effect: (l) => `Holds ${EMBASSY_PER_LEVEL * Math.max(1, l)} reinforcing troops` },
  { key: 'quarry', name: 'Quarry', group: 'resource', unlockCastle: 3, summary: 'Cuts Stone for higher-level construction.',
    effect: (l) => `+${(QUARRY_STONE_PER_LEVEL * l * 3600).toLocaleString()} Stone per hour` },
  { key: 'vault', name: 'Vault', group: 'core', unlockCastle: 4, summary: 'Keeps part of your resources safe from raids.',
    effect: (l) => `Protects ${(VAULT_PROTECT_PER_LEVEL * l).toLocaleString()} each of Food, Timber and Gold` },
  { key: 'academy', name: 'Academy', group: 'core', unlockCastle: 5, summary: 'Home of the research trees.',
    effect: (l) => `Research ${ACADEMY_RESEARCH_PERCENT * l}% faster · opens research up to Academy Lv.${l} (T3 at Lv.5, T4 at Lv.10)` },
  { key: 'oreMine', name: 'Ore Mine', group: 'resource', unlockCastle: 6, summary: 'Digs Ore for gear and late upgrades.',
    effect: (l) => `+${(ORE_MINE_PER_LEVEL * l * 3600).toLocaleString()} Ore per hour` },
  { key: 'forge', name: 'Forge', group: 'core', unlockCastle: 6, summary: 'Crafts hero gear from hunted materials.',
    effect: (l) => `Ring gear and combining up to ${['Common', 'Uncommon', 'Uncommon', 'Rare', 'Rare', 'Rare', 'Epic', 'Epic', 'Epic', 'Epic', 'Legendary', 'Legendary', 'Legendary', 'Legendary', 'Legendary', 'Mythic'][Math.min(15, l)]} grade` },
  { key: 'tavern', name: 'Tavern', group: 'core', unlockCastle: 7, summary: 'Where heroes are recruited.',
    effect: (_l) => 'Free daily hero shard pick, Gold shards for other nations\' starters, Guild Merit shards for Guild heroes' },
  { key: 'market', name: 'Market', group: 'core', unlockCastle: 8, summary: 'Send resources to Guild members.',
    effect: (_l) => 'Opens with Guild resource sending (Guild progression)' },
  { key: 'siegeWorkshop', name: 'Siege Workshop', group: 'military', unlockCastle: 9, summary: 'Trains Siege Engineers for castle attacks.',
    effect: (l) => `Holds ${50 * l} Siege Engineers (+1% castle-attack power per 10)` },
  { key: 'warPavilion', name: 'War Pavilion', group: 'military', unlockCastle: 10, summary: 'Trains Tacticians who support every troop.',
    effect: (l) => `Holds ${50 * l} Tacticians (+1% troop power per 20, +1% build and research speed per 40)` },
  { key: 'monument', name: 'Kingdom Monument', group: 'landmark', unlockCastle: 15, summary: 'The Kingdom Chronicle and Hall of Relics.',
    effect: (_l) => 'Kingdom Chronicle opens with Throne War results' }
];

function cityDef(key: string): CityBuildingDef | null {
  for (let i = 0; i < CITY_BUILDINGS.length; i++) if (CITY_BUILDINGS[i].key === key) return CITY_BUILDINGS[i];
  return null;
}

// Adds any building a kingdom does not have yet (level 0 = not built).
function ensureCityBuildings(state: KingdomState): void {
  const b = state.buildings as any;
  for (let i = 0; i < CITY_BUILDINGS.length; i++) {
    const k = CITY_BUILDINGS[i].key;
    if (!b[k]) b[k] = { level: 0, upgradeFinishAt: 0, helpedBy: [] };
  }
}

function cityBuilding(state: KingdomState, key: string): BuildingState {
  return (state.buildings as any)[key] as BuildingState;
}

// Cost to go from `level` to `level + 1` (level 0 = build it).
function cityCost(level: number): { food: number; timber: number; stone: number; gold: number } {
  const l = Math.max(1, level);
  // Approved 2026-12-12 (balance_proposal.md): 25% a level. Growth stops at level 25, so the Castle
  // 26-30 expansion still fits in what a Castle and Vault can store.
  const growth = l < 5 ? 1 : Math.pow(1.25, Math.min(l, 25) - 4);
  return {
    food: Math.round(500 * l * growth),
    timber: Math.round(400 * l * growth),
    stone: l >= 5 ? Math.round(200 * l * growth) : 0,
    gold: l >= 10 ? Math.round(100 * l * growth) : 0
  };
}

function cityBuildersBusy(state: KingdomState, now: number): number {
  let busy = 0;
  for (let i = 0; i < CITY_BUILDINGS.length; i++) {
    const b = cityBuilding(state, CITY_BUILDINGS[i].key);
    if (b && b.upgradeFinishAt > 0) busy++;
  }
  return busy;
}

// Why `key` cannot start its next level now, or '' when it can (resources included).
function cityBlockReason(state: KingdomState, key: string, now: number): string {
  const def = cityDef(key);
  const b = cityBuilding(state, key);
  if (!def || !b) return 'Unknown building.';
  if (!isTutorialRebuildDone(state)) return 'Finish the guided Castle rebuild first.';
  const castle = state.buildings.castle.level;
  if (b.upgradeFinishAt > 0) return 'Already under construction.';
  if (b.level >= cityMaxLevel(state)) return cityMaxLevel(state) > 25 ? `Already at the maximum (Lv.${cityMaxLevel(state)}).` : 'Lv.25 is the v1.0 maximum.'; // Lv.30 with package 44
  if (castle < def.unlockCastle) return `Unlocks at Castle Lv.${def.unlockCastle}.`;
  if (key === 'castle') {
    if (state.buildings.wall.level < castle) return `Raise the Wall to Lv.${castle} first.`;
  } else if (b.level + 1 > castle) {
    return `Raise the Castle to Lv.${b.level + 1} first.`;
  }
  const builders = cityBuildersOf(state);
  if (cityBuildersBusy(state, now) >= builders) return builders === 2 ? 'Both builders are busy (2/2).' : `All builders are busy (${builders}/${builders}).`;
  const c = cityCost(b.level);
  const r = state.resources;
  const missing: string[] = [];
  if (r.food < c.food) missing.push(`${c.food.toLocaleString()} Food`);
  if (r.timber < c.timber) missing.push(`${c.timber.toLocaleString()} Timber`);
  if (r.stone < c.stone) missing.push(`${c.stone.toLocaleString()} Stone`);
  if (r.gold < c.gold) missing.push(`${c.gold.toLocaleString()} Gold`);
  if (missing.length) return `Not enough resources. Need ${missing.join(', ')}.`;
  return '';
}

// Starts the next level of `key` (throws with the reason when it cannot). Returns the finish time.
function cityStartUpgrade(state: KingdomState, key: string): number {
  const now = nowSeconds();
  const why = cityBlockReason(state, key, now);
  if (why) throw new Error(why);
  const b = cityBuilding(state, key);
  const c = cityCost(b.level);
  state.resources.food -= c.food;
  state.resources.timber -= c.timber;
  state.resources.stone -= c.stone;
  state.resources.gold -= c.gold;
  const def = cityDef(key) as CityBuildingDef;
  const label = b.level === 0 ? `Build ${def.name}` : `${def.name} to Lv.${b.level + 1}`;
  const durationSec = startTimer(state, `construction:${key}`, 'construction', label, constructionBase(Math.max(1, b.level)), now);
  b.upgradeFinishAt = now + durationSec;
  b.upgradeStartAt = now;
  b.helpedBy = [];
  if (state.cityCompleted) delete state.cityCompleted[key];
  trackQuest(state, 'build', 1);
  return b.upgradeFinishAt;
}

// Raises a building one level after its construction ends.
function cityFinish(state: KingdomState, key: string): void {
  const b = cityBuilding(state, key);
  b.level += 1;
  b.upgradeFinishAt = 0;
  b.helpedBy = [];
  state.might += 250 * b.level;
}

// Completes every construction whose time is up (durable queue completion).
function settleCity(state: KingdomState, now: number): string[] {
  ensureCityBuildings(state);
  const done: string[] = [];
  for (let i = 0; i < CITY_BUILDINGS.length; i++) {
    const k = CITY_BUILDINGS[i].key;
    const b = cityBuilding(state, k);
    if (b.upgradeFinishAt > 0 && now >= b.upgradeFinishAt) {
      cityFinish(state, k);
      if (!state.cityCompleted) state.cityCompleted = {};
      state.cityCompleted[k] = b.level;
      done.push(k);
    }
  }
  return done;
}

// Resources the Vault keeps out of a raid's reach.
function vaultProtected(state: KingdomState): number {
  const v = cityBuilding(state, 'vault');
  return VAULT_PROTECT_PER_LEVEL * (v ? v.level : 0);
}

function academyResearchPercent(state: KingdomState): number {
  const a = cityBuilding(state, 'academy');
  return ACADEMY_RESEARCH_PERCENT * (a ? a.level : 0);
}

function cityView(state: KingdomState, now: number): any {
  const castle = state.buildings.castle.level;
  const busy = cityBuildersBusy(state, now);
  const buildings = CITY_BUILDINGS.map((def) => {
    const b = cityBuilding(state, def.key);
    const unlocked = castle >= def.unlockCastle;
    const maxed = b.level >= cityMaxLevel(state);
    const reason = cityBlockReason(state, def.key, now);
    return {
      key: def.key, name: def.name, group: def.group, summary: def.summary,
      level: b.level, maxLevel: cityMaxLevel(state), unlockCastle: def.unlockCastle, unlocked: unlocked,
      upgrading: b.upgradeFinishAt > 0, startAt: b.upgradeStartAt || 0, finishAt: b.upgradeFinishAt,
      effectNow: b.level > 0 ? def.effect(b.level) : '',
      effectNext: maxed ? '' : def.effect(b.level + 1),
      cost: maxed ? { food: 0, timber: 0, stone: 0, gold: 0 } : cityCost(b.level),
      seconds: maxed ? 0 : timerBreakdown(state, 'construction', constructionBase(Math.max(1, b.level))).reducedSeconds,
      canUpgrade: reason === '', reason: reason,
      requirement: def.key === 'castle' ? `Wall Lv.${castle}` : b.level + 1 <= castle ? '' : `Castle Lv.${b.level + 1}`
    };
  });
  return {
    castleLevel: castle, maxLevel: cityMaxLevel(state), builders: { busy: busy, total: cityBuildersOf(state) },
    vaultProtected: vaultProtected(state),
    buildings: buildings,
    resources: state.resources
  };
}

const rpcGetCity: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  syncPassiveResources(state);
  const now = nowSeconds();
  const completed = settleCity(state, now);
  saveKingdom(nk, state.userId, state);
  return respond(state, { city: cityView(state, now), completed: completed });
};
