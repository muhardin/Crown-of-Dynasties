// Packages 29 + 30: the Dynasty Siege as a permanent mode (Daily and Endless) and the
// one-tap "Quick Play" entry for short sessions. Design: _CrownofDynasties.md §20.2.
//
// Every Daily round is built from data (siege_variants). The live list is remote config in
// Nakama storage; publishing a new list needs no app update, a bad list is refused before it
// goes live, and the previous list can be restored with one call. With no published list the
// built-in DEFAULT_SIEGE_VARIANTS are used (the same content as server/config/siege_variants.json).

const SIEGE_CONFIG_COLLECTION = 'remote_config';
const SIEGE_CONFIG_KEY = 'siege_variants';
const SIEGE_STATS_COLLECTION = 'siege_stats';
const ENDLESS_LEADERBOARD = 'endless_siege';
const ENDLESS_WAVES = 25;
const ENDLESS_WAVE_GAP_SEC = 12;
const SIEGE_REWARD_CAP = 5000; // per resource, for a Daily first clear
const FAST_FORWARD = 2; // the battle screen's fast-forward; waves can arrive at most this much sooner

type SiegeEnemyKind = 'spear' | 'raider' | 'shield' | 'boss';

interface SiegeVariantWave {
  at: number; // seconds after the start
  interval: number; // seconds between spawns
  enemies: { kind: SiegeEnemyKind; count: number }[];
}

interface SiegeVariant {
  id: string;
  name: string;
  tagline: string;
  terrain: 'nation' | 'indonesia' | 'malaysia';
  winCondition: 'boss_defeated_gate_standing' | 'final_wave_gate_standing';
  rules: {
    towers: boolean;
    startGold: number;
    goldPerSec: number;
    gateHp: number;
    guards: number; // 0-2 Gate Guards
    timeLimitSec: number;
    heroLevel?: number; // fixed hero level for a fair challenge; omitted = the player's own
    hpScale?: number; // enemy HP multiplier, default 1
  };
  waves: SiegeVariantWave[];
  reward: { food?: number; timber?: number; stone?: number; gold?: number };
}

interface SiegeConfigDoc {
  version: number;
  publishedAt: number;
  note: string;
  variants: SiegeVariant[];
  previous: { version: number; publishedAt: number; note: string; variants: SiegeVariant[] } | null;
}

interface SiegeModeState {
  day: number;
  dailyVariant: string;
  dailyCleared: boolean;
  dailyAttempts: number;
  dailyClears: number; // lifetime
  endlessBest: number;
  endlessRuns: number;
  mode: string; // the mode of the active battle session: daily | endless | ''
}

const SIEGE_ENEMIES: { [kind: string]: { enemyId: string; name: string; hp: number; speed: number; damage: number; gold: number } } = {
  spear: { enemyId: 'rebel_spear', name: 'Rebel Spearman', hp: 760, speed: 1.3, damage: 18, gold: 15 },
  raider: { enemyId: 'rebel_raider', name: 'Rebel Raider', hp: 470, speed: 2.4, damage: 15, gold: 12 },
  shield: { enemyId: 'rebel_escort', name: 'Warlord Escort', hp: 1100, speed: 1.1, damage: 24, gold: 25 },
  boss: { enemyId: 'rebel_warlord', name: 'Rebel Warlord', hp: 8500, speed: 0.75, damage: 70, gold: 0 }
};

// One shipped per day of the week; the live list is the remote config.
const DEFAULT_SIEGE_VARIANTS: SiegeVariant[] = [
  {
    id: 'raider_rush', name: 'Raider Rush', tagline: 'Fast raiders only. Can you hold the gate for 40 seconds?',
    terrain: 'nation', winCondition: 'boss_defeated_gate_standing',
    rules: { towers: true, startGold: 160, goldPerSec: 3, gateHp: 1000, guards: 2, timeLimitSec: 90, hpScale: 0.9 },
    waves: [
      { at: 2, interval: 0.8, enemies: [{ kind: 'raider', count: 8 }] },
      { at: 12, interval: 0.7, enemies: [{ kind: 'raider', count: 10 }] },
      { at: 22, interval: 0.8, enemies: [{ kind: 'raider', count: 6 }, { kind: 'boss', count: 1 }] }
    ],
    reward: { food: 1200, timber: 1200 }
  },
  {
    id: 'no_towers', name: 'Hero Alone', tagline: 'No towers. Only your hero and the Ultimate stand in the way.',
    terrain: 'nation', winCondition: 'boss_defeated_gate_standing',
    rules: { towers: false, startGold: 0, goldPerSec: 0, gateHp: 1400, guards: 2, timeLimitSec: 90, hpScale: 0.6 },
    waves: [
      { at: 2, interval: 1.4, enemies: [{ kind: 'spear', count: 5 }] },
      { at: 14, interval: 1.2, enemies: [{ kind: 'spear', count: 4 }, { kind: 'raider', count: 3 }] },
      { at: 26, interval: 1.2, enemies: [{ kind: 'shield', count: 2 }, { kind: 'boss', count: 1 }] }
    ],
    reward: { timber: 1500, gold: 300 }
  },
  {
    id: 'shield_wall', name: 'Shield Wall', tagline: 'Armoured escorts march slowly. Spend gold on Cannons.',
    terrain: 'nation', winCondition: 'boss_defeated_gate_standing',
    rules: { towers: true, startGold: 200, goldPerSec: 3, gateHp: 1000, guards: 2, timeLimitSec: 100 },
    waves: [
      { at: 2, interval: 1.6, enemies: [{ kind: 'shield', count: 4 }] },
      { at: 16, interval: 1.4, enemies: [{ kind: 'shield', count: 4 }, { kind: 'spear', count: 3 }] },
      { at: 30, interval: 1.4, enemies: [{ kind: 'shield', count: 3 }, { kind: 'boss', count: 1 }] }
    ],
    reward: { food: 1000, stone: 600 }
  },
  {
    id: 'lone_gate', name: 'Last Gate', tagline: 'No Gate Guards. The gate is all you have.',
    terrain: 'nation', winCondition: 'boss_defeated_gate_standing',
    rules: { towers: true, startGold: 180, goldPerSec: 2.5, gateHp: 900, guards: 0, timeLimitSec: 90, hpScale: 0.9 },
    waves: [
      { at: 2, interval: 1.2, enemies: [{ kind: 'spear', count: 6 }] },
      { at: 14, interval: 1.0, enemies: [{ kind: 'raider', count: 6 }] },
      { at: 26, interval: 1.2, enemies: [{ kind: 'spear', count: 3 }, { kind: 'boss', count: 1 }] }
    ],
    reward: { food: 1500, gold: 250 }
  },
  {
    id: 'harbor_landing', name: 'Harbor Landing', tagline: 'Four waves come ashore. Stop every last one.',
    terrain: 'malaysia', winCondition: 'final_wave_gate_standing',
    rules: { towers: true, startGold: 150, goldPerSec: 3, gateHp: 1000, guards: 2, timeLimitSec: 100, hpScale: 0.85 },
    waves: [
      { at: 2, interval: 1.0, enemies: [{ kind: 'spear', count: 5 }] },
      { at: 12, interval: 0.9, enemies: [{ kind: 'raider', count: 6 }] },
      { at: 22, interval: 1.0, enemies: [{ kind: 'spear', count: 4 }, { kind: 'shield', count: 2 }] },
      { at: 32, interval: 1.0, enemies: [{ kind: 'raider', count: 4 }, { kind: 'boss', count: 1 }] }
    ],
    reward: { timber: 1200, stone: 500 }
  },
  {
    id: 'equal_footing', name: 'Equal Footing', tagline: 'Every hero fights at Lv.5. Pure skill decides it.',
    terrain: 'indonesia', winCondition: 'boss_defeated_gate_standing',
    rules: { towers: true, startGold: 150, goldPerSec: 2.5, gateHp: 1000, guards: 2, timeLimitSec: 90, heroLevel: 5 },
    waves: [
      { at: 2, interval: 1.2, enemies: [{ kind: 'spear', count: 6 }] },
      { at: 14, interval: 1.0, enemies: [{ kind: 'spear', count: 4 }, { kind: 'raider', count: 4 }] },
      { at: 26, interval: 1.2, enemies: [{ kind: 'shield', count: 3 }, { kind: 'boss', count: 1 }] }
    ],
    reward: { food: 1000, timber: 1000, gold: 200 }
  },
  {
    id: 'warlord_hunt', name: 'Warlord Hunt', tagline: 'The Warlord comes early. Aim the Ultimate well.',
    terrain: 'nation', winCondition: 'boss_defeated_gate_standing',
    rules: { towers: true, startGold: 220, goldPerSec: 2, gateHp: 1100, guards: 2, timeLimitSec: 80, hpScale: 0.8 },
    waves: [
      { at: 2, interval: 1.0, enemies: [{ kind: 'spear', count: 4 }] },
      { at: 10, interval: 1.0, enemies: [{ kind: 'shield', count: 2 }, { kind: 'boss', count: 1 }] },
      { at: 18, interval: 0.9, enemies: [{ kind: 'raider', count: 6 }] }
    ],
    reward: { gold: 600 }
  }
];

// ---------------------------------------------------------------- variants (remote config)

function validateSiegeVariant(v: any): string | null {
  if (!v || typeof v !== 'object') return 'a variant is not an object';
  const id = String(v.id || '');
  if (!/^[a-z0-9_]{3,40}$/.test(id)) return 'variant id "' + id + '" must be 3-40 lowercase letters, digits or _';
  if (!v.name || String(v.name).length > 40) return id + ': name is required (max 40 characters)';
  if (!v.tagline || String(v.tagline).length > 120) return id + ': tagline is required (max 120 characters)';
  if (['nation', 'indonesia', 'malaysia'].indexOf(v.terrain) < 0) return id + ': terrain must be nation, indonesia or malaysia';
  if (['boss_defeated_gate_standing', 'final_wave_gate_standing'].indexOf(v.winCondition) < 0) return id + ': unknown winCondition';
  const r = v.rules;
  if (!r) return id + ': rules are required';
  if (typeof r.towers !== 'boolean') return id + ': rules.towers must be true or false';
  if (!(r.gateHp >= 200 && r.gateHp <= 3000)) return id + ': rules.gateHp must be 200-3000';
  if (!(r.timeLimitSec >= 30 && r.timeLimitSec <= 120)) return id + ': rules.timeLimitSec must be 30-120';
  if (!(r.startGold >= 0 && r.startGold <= 1000) || !(r.goldPerSec >= 0 && r.goldPerSec <= 10)) return id + ': gold rules out of range';
  if ([0, 1, 2].indexOf(r.guards) < 0) return id + ': rules.guards must be 0, 1 or 2';
  if (r.heroLevel !== undefined && !(r.heroLevel >= 1 && r.heroLevel <= 60)) return id + ': rules.heroLevel must be 1-60';
  if (r.hpScale !== undefined && !(r.hpScale >= 0.3 && r.hpScale <= 3)) return id + ': rules.hpScale must be 0.3-3';
  const waves = v.waves;
  if (!Array.isArray(waves) || waves.length < 3 || waves.length > 5) return id + ': 3-5 waves are required';
  let lastAt = -1;
  let bosses = 0;
  for (let i = 0; i < waves.length; i++) {
    const w = waves[i];
    if (!(w.at > lastAt) || w.at > 45) return id + ': wave ' + (i + 1) + ' must start after the previous one and by 45s';
    lastAt = w.at;
    if (!(w.interval >= 0.3 && w.interval <= 5)) return id + ': wave ' + (i + 1) + ' interval must be 0.3-5s';
    if (!Array.isArray(w.enemies) || w.enemies.length === 0) return id + ': wave ' + (i + 1) + ' has no enemies';
    for (let j = 0; j < w.enemies.length; j++) {
      const e = w.enemies[j];
      if (!SIEGE_ENEMIES[e.kind]) return id + ': unknown enemy kind "' + e.kind + '"';
      if (!(e.count >= 1 && e.count <= 30)) return id + ': enemy count must be 1-30';
      if (e.kind === 'boss') bosses += e.count;
    }
  }
  if (bosses !== 1) return id + ': exactly one boss is required';
  const reward = v.reward || {};
  let any = 0;
  const keys = ['food', 'timber', 'stone', 'gold'];
  for (const k in reward) {
    if (keys.indexOf(k) < 0) return id + ': reward can only hold food, timber, stone or gold';
    if (!(reward[k] >= 0 && reward[k] <= SIEGE_REWARD_CAP)) return id + ': reward.' + k + ' must be 0-' + SIEGE_REWARD_CAP;
    any += reward[k];
  }
  if (any <= 0) return id + ': a first-clear reward is required';
  return null;
}

function validateSiegeVariants(list: any): string | null {
  if (!Array.isArray(list) || list.length === 0) return 'variants must be a non-empty list';
  if (list.length > 60) return 'at most 60 variants';
  const seen: { [id: string]: boolean } = {};
  for (let i = 0; i < list.length; i++) {
    const err = validateSiegeVariant(list[i]);
    if (err) return err;
    if (seen[list[i].id]) return 'duplicate variant id "' + list[i].id + '"';
    seen[list[i].id] = true;
  }
  return null;
}

function readSiegeConfig(nk: nkruntime.Nakama): { doc: SiegeConfigDoc | null; storageVersion: string } {
  const objs = nk.storageRead([{ collection: SIEGE_CONFIG_COLLECTION, key: SIEGE_CONFIG_KEY, userId: SYSTEM_USER_ID }]);
  if (!objs || objs.length === 0) return { doc: null, storageVersion: '*' };
  return { doc: objs[0].value as SiegeConfigDoc, storageVersion: objs[0].version };
}

// The live variants: the published list when it is valid, otherwise the built-in ones.
function liveSiegeVariants(nk: nkruntime.Nakama): { version: number; variants: SiegeVariant[] } {
  try {
    const doc = readSiegeConfig(nk).doc;
    if (doc && !validateSiegeVariants(doc.variants)) return { version: doc.version, variants: doc.variants };
  } catch (e) {
    // fall through to the built-in list
  }
  return { version: 0, variants: DEFAULT_SIEGE_VARIANTS };
}

function dailyVariantFor(variants: SiegeVariant[], day: number): SiegeVariant {
  return variants[((day % variants.length) + variants.length) % variants.length];
}

// ---------------------------------------------------------------- battle configs

function siegeSpawn(kind: SiegeEnemyKind, count: number, hpScale: number): EnemySpawnDef {
  const e = SIEGE_ENEMIES[kind];
  return {
    enemyId: e.enemyId, name: e.name, count: count, hp: Math.round(e.hp * hpScale), speed: e.speed, damage: e.damage,
    targetsAllies: false, isBoss: kind === 'boss', kind: kind, gold: e.gold
  };
}

function siegeGuards(count: number): AllyDef[] {
  const guards: AllyDef[] = [];
  if (count >= 1) guards.push({ id: 'guard_north', name: 'Gate Guard', hp: 400, x: 1.6, y: 0.75, required: false, attack: 30, blockRadius: 0.9 });
  if (count >= 2) guards.push({ id: 'guard_south', name: 'Gate Guard', hp: 400, x: 1.6, y: -0.75, required: false, attack: 30, blockRadius: 0.9 });
  return guards;
}

function siegeDefensePoints(): DefensePointDef[] {
  return [
    { id: 'north_tower', label: 'North Tower', x: 1.6, y: 2.4 },
    { id: 'south_tower', label: 'South Tower', x: 1.6, y: -2.4 },
    { id: 'ridge', label: 'Ridge', x: 7, y: 1.0 },
    { id: 'ford', label: 'River Ford', x: 7, y: -1.2 }
  ];
}

function siegeHero(state: KingdomState, fixedLevel?: number): BattleHeroDef[] {
  const starter = starterHeroOf(state);
  if (!starter) throw new Error('No starter hero unlocked.');
  return [battleHero(starter.heroId, fixedLevel || starter.level, false)];
}

function buildDailySiegeConfig(state: KingdomState, v: SiegeVariant): BattleConfig & { mode: string; variantId: string; terrain: string } {
  const scale = v.rules.hpScale || 1;
  const bossWave = v.winCondition === 'final_wave_gate_standing' ? 'Stop every wave' : 'Defeat the Rebel Warlord';
  return {
    battleId: 'daily_' + v.id,
    kind: 'siege',
    mode: 'daily',
    variantId: v.id,
    terrain: v.terrain === 'nation' ? (state.nation || 'indonesia') : v.terrain,
    title: 'Daily Siege — ' + v.name,
    location: v.tagline,
    winCondition: v.winCondition,
    winText: bossWave + ' while the gate still stands.',
    loseText: 'You lose if the gate falls or time runs out (' + v.rules.timeLimitSec + 's).',
    bonusText: v.rules.towers ? 'Build towers with battle gold. Keep the gate above 70% for 3 stars.' : 'No towers today. Keep the gate above 70% for 3 stars.',
    gateMaxHp: v.rules.gateHp,
    laneLength: 18,
    timeLimitSec: v.rules.timeLimitSec,
    minDurationSec: 10,
    defensePoints: siegeDefensePoints(),
    heroes: siegeHero(state, v.rules.heroLevel).concat(mentorHeroes(state, v.id)),
    allies: siegeGuards(v.rules.guards),
    paths: SIEGE_PATHS,
    towers: v.rules.towers ? SIEGE_TOWERS : [],
    startGold: v.rules.towers ? v.rules.startGold : 0,
    goldPerSec: v.rules.towers ? v.rules.goldPerSec : 0,
    waves: v.waves.map((w, i) => ({
      index: i + 1, startAtSec: w.at, spawnIntervalSec: w.interval,
      spawns: w.enemies.map((e) => siegeSpawn(e.kind, e.count, scale))
    })),
    dialogue: []
  };
}

// Endless: 25 escalating waves, a Warlord every fifth. Score = waves cleared before the gate falls.
function buildEndlessSiegeConfig(state: KingdomState): BattleConfig & { mode: string; variantId: string; terrain: string } {
  const waves: WaveDef[] = [];
  for (let i = 0; i < ENDLESS_WAVES; i++) {
    const n = i + 1;
    const scale = 0.7 + 0.12 * i;
    const spawns: EnemySpawnDef[] = [siegeSpawn('spear', 3 + Math.floor(i / 2), scale)];
    if (n >= 2) spawns.push(siegeSpawn('raider', 2 + Math.floor(i / 3), scale));
    if (n >= 4) spawns.push(siegeSpawn('shield', 1 + Math.floor(i / 4), scale));
    if (n % 5 === 0) spawns.push(siegeSpawn('boss', 1, 0.35 + 0.08 * i));
    waves.push({ index: n, startAtSec: 2 + i * ENDLESS_WAVE_GAP_SEC, spawnIntervalSec: Math.max(0.4, 1.1 - i * 0.03), spawns: spawns });
  }
  return {
    battleId: 'endless_siege',
    kind: 'siege',
    mode: 'endless',
    variantId: 'endless',
    terrain: state.nation || 'indonesia',
    title: 'Endless Siege',
    location: 'Waves grow stronger until the gate falls.',
    winCondition: 'final_wave_gate_standing',
    winText: 'Hold as many waves as you can. Every cleared wave counts.',
    loseText: 'The run ends when the gate falls.',
    bonusText: 'Your best run goes on the Endless leaderboard.',
    gateMaxHp: 1500,
    laneLength: 18,
    timeLimitSec: 2 + ENDLESS_WAVES * ENDLESS_WAVE_GAP_SEC + 90,
    minDurationSec: 10,
    defensePoints: siegeDefensePoints(),
    heroes: siegeHero(state),
    allies: siegeGuards(2),
    paths: SIEGE_PATHS,
    towers: SIEGE_TOWERS,
    startGold: 200,
    goldPerSec: 3,
    waves: waves,
    dialogue: []
  };
}

// ---------------------------------------------------------------- player state

function siegeModeOf(state: KingdomState, now: number, variants: SiegeVariant[]): SiegeModeState {
  const day = dailyDayOf(now);
  const cur = (state as any).siegeMode as SiegeModeState | undefined;
  const todays = dailyVariantFor(variants, day).id;
  if (!cur) {
    (state as any).siegeMode = { day: day, dailyVariant: todays, dailyCleared: false, dailyAttempts: 0, dailyClears: 0, endlessBest: 0, endlessRuns: 0, mode: '' };
  } else if (cur.day !== day) {
    (state as any).siegeMode = {
      day: day, dailyVariant: todays, dailyCleared: false, dailyAttempts: 0, dailyClears: cur.dailyClears || 0,
      endlessBest: cur.endlessBest || 0, endlessRuns: cur.endlessRuns || 0, mode: cur.mode || ''
    };
  }
  return (state as any).siegeMode as SiegeModeState;
}

// Storage-backed objects do not keep nested changes: always assign a fresh object.
function setSiegeMode(state: KingdomState, patch: Partial<SiegeModeState>): SiegeModeState {
  const cur = (state as any).siegeMode as SiegeModeState;
  const next: SiegeModeState = {
    day: cur.day, dailyVariant: cur.dailyVariant, dailyCleared: cur.dailyCleared, dailyAttempts: cur.dailyAttempts,
    dailyClears: cur.dailyClears, endlessBest: cur.endlessBest, endlessRuns: cur.endlessRuns, mode: cur.mode
  };
  for (const k in patch) (next as any)[k] = (patch as any)[k];
  (state as any).siegeMode = next;
  return next;
}

function requireSiegeUnlocked(state: KingdomState): void {
  if (!ftueOf(state).siegeVictory) throw new Error('Win the opening Dynasty Siege first.');
}

// Variant-level counters for tuning and ad-creative picks (best effort: never blocks play).
function bumpSiegeStat(nk: nkruntime.Nakama, logger: nkruntime.Logger, variantId: string, field: 'starts' | 'wins' | 'losses'): void {
  try {
    const objs = nk.storageRead([{ collection: SIEGE_STATS_COLLECTION, key: variantId, userId: SYSTEM_USER_ID }]);
    const cur: any = objs && objs.length ? objs[0].value : {};
    const next: any = { starts: cur.starts || 0, wins: cur.wins || 0, losses: cur.losses || 0 };
    next[field] += 1;
    nk.storageWrite([{
      collection: SIEGE_STATS_COLLECTION, key: variantId, userId: SYSTEM_USER_ID, value: next,
      version: objs && objs.length ? objs[0].version : '*', permissionRead: 0, permissionWrite: 0
    }]);
  } catch (e) {
    logger.warn('siege stat %s %s not recorded: %s', variantId, field, String(e));
  }
  logger.info('siege_analytics variant=%s event=%s', variantId, field);
}

function siegeStatsOf(nk: nkruntime.Nakama, variantId: string): { starts: number; wins: number; losses: number } {
  const objs = nk.storageRead([{ collection: SIEGE_STATS_COLLECTION, key: variantId, userId: SYSTEM_USER_ID }]);
  const v: any = objs && objs.length ? objs[0].value : {};
  return { starts: v.starts || 0, wins: v.wins || 0, losses: v.losses || 0 };
}

function ensureEndlessLeaderboard(nk: nkruntime.Nakama): void {
  // Ranks must be enabled when the board is created; an early board made without them is
  // replaced once (it is marked by metadata.ranks).
  try {
    const found = nk.leaderboardsGetId([ENDLESS_LEADERBOARD]);
    if (found.length && !(found[0].metadata && (found[0].metadata as any).ranks)) nk.leaderboardDelete(ENDLESS_LEADERBOARD);
  } catch (e) {
    // not created yet
  }
  try {
    nk.leaderboardCreate(ENDLESS_LEADERBOARD, true, nkruntime.SortOrder.DESCENDING, nkruntime.Operator.BEST, null, { ranks: true }, true);
  } catch (e) {
    // already exists
  }
}

function endlessBoard(nk: nkruntime.Nakama, userId: string): { top: { rank: number; name: string; waves: number; you: boolean }[]; yourRank: number } {
  const top: { rank: number; name: string; waves: number; you: boolean }[] = [];
  let yourRank = 0;
  try {
    const list = nk.leaderboardRecordsList(ENDLESS_LEADERBOARD, [userId], 10, undefined, 0);
    const recs = list.records || [];
    for (let i = 0; i < recs.length; i++) {
      top.push({ rank: recs[i].rank, name: recs[i].username || 'Lord', waves: recs[i].score, you: recs[i].ownerId === userId });
    }
    const mine = list.ownerRecords || [];
    if (mine.length) yourRank = mine[0].rank;
  } catch (e) {
    // no records yet
  }
  return { top: top, yourRank: yourRank };
}

function rewardLine(r: { food?: number; timber?: number; stone?: number; gold?: number }): string {
  const parts: string[] = [];
  if (r.food) parts.push('+' + r.food.toLocaleString() + ' Food');
  if (r.timber) parts.push('+' + r.timber.toLocaleString() + ' Timber');
  if (r.stone) parts.push('+' + r.stone.toLocaleString() + ' Stone');
  if (r.gold) parts.push('+' + r.gold.toLocaleString() + ' Gold');
  return parts.join(' · ');
}

function siegeModesView(nk: nkruntime.Nakama, state: KingdomState, userId: string, now: number) {
  const live = liveSiegeVariants(nk);
  const sm = siegeModeOf(state, now, live.variants);
  const v = live.variants.filter((x) => x.id === sm.dailyVariant)[0] || dailyVariantFor(live.variants, sm.day);
  const tomorrow = dailyVariantFor(live.variants, sm.day + 1);
  const board = endlessBoard(nk, userId);
  const rules: string[] = [];
  rules.push(v.waves.length + ' waves');
  rules.push(v.rules.towers ? 'Towers allowed' : 'No towers');
  rules.push(v.rules.guards === 0 ? 'No Gate Guards' : v.rules.guards + ' Gate Guard' + (v.rules.guards > 1 ? 's' : ''));
  if (v.rules.heroLevel) rules.push('Heroes fight at Lv.' + v.rules.heroLevel);
  rules.push(v.rules.timeLimitSec + 's limit');
  return {
    unlocked: !!ftueOf(state).siegeVictory,
    configVersion: live.version,
    resetAt: (sm.day + 1) * 86400 - DAILY_TZ_OFFSET_SEC,
    daily: {
      variantId: v.id, name: v.name, tagline: v.tagline, rules: rules.join(' · '),
      reward: v.reward, rewardText: rewardLine(v.reward), cleared: sm.dailyCleared, attempts: sm.dailyAttempts,
      tomorrow: tomorrow.name,
      practiceWrits: (state.inventory || {})['item_siege_practice_writ'] || 0, // Siege Practice Writ (package 45)
      mentorTokens: (state.inventory || {})['item_mentor_summon_token'] || 0,
      mentorHero: (state as any).borrowedHero && (state as any).borrowedHero.until > now ? heroName((state as any).borrowedHero.heroId) : ''
    },
    endless: { best: sm.endlessBest, runs: sm.endlessRuns, waves: ENDLESS_WAVES, top: board.top, yourRank: board.yourRank },
    lifetimeDailyClears: sm.dailyClears
  };
}

// ---------------------------------------------------------------- RPCs

const rpcSiegeModes: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  const view = siegeModesView(nk, state, ctx.userId as string, nowSeconds());
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { modes: view });
};

const rpcDailySiegeStart: nkruntime.RpcFunction = function (ctx, logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  requireSiegeUnlocked(state);
  const live = liveSiegeVariants(nk);
  const sm = siegeModeOf(state, nowSeconds(), live.variants);
  // The variant is fixed for the day once seen, even if a new list is published mid-day.
  const v = live.variants.filter((x) => x.id === sm.dailyVariant)[0] || dailyVariantFor(live.variants, sm.day);
  armMentor(state, parsePayload(payload).mentor ? v.id : ''); // Mentor Summon Token (package 45)
  const config = buildDailySiegeConfig(state, v);
  const session = startBattle(nk, state, config);
  setSiegeMode(state, { dailyVariant: v.id, dailyAttempts: sm.dailyAttempts + 1, mode: 'daily' });
  saveKingdom(nk, ctx.userId as string, state);
  bumpSiegeStat(nk, logger, v.id, 'starts');
  return respond(state, { session: session, config: config, rewardAvailable: !sm.dailyCleared, rewardText: rewardLine(v.reward) });
};

const rpcDailySiegeFinish: nkruntime.RpcFunction = function (ctx, logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: BattleResultReport & { requestId?: string } = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);

  const f = ftueOf(state);
  const live = liveSiegeVariants(nk);
  const sm = siegeModeOf(state, nowSeconds(), live.variants);
  const active = f.activeBattle;
  if (!active || active.battleId.indexOf('daily_') !== 0) throw new Error('Battle session not found. Start the battle again.');
  const variantId = active.battleId.substring(6);
  const v = live.variants.filter((x) => x.id === variantId)[0]
    || DEFAULT_SIEGE_VARIANTS.filter((x) => x.id === variantId)[0];
  if (!v) throw new Error('This Daily Siege is no longer available. Start today\'s battle.');
  const config = buildDailySiegeConfig(state, v);
  const check = validateBattleReport(state, config, req, nk);
  f.activeBattle = null;
  delete (state as any).mentorRun; // the Mentor Summon Token lasts one run

  let reward: any = null;
  // Rewards once per day, for today's variant only (a run started before the daily reset earns nothing).
  if (check.victory && !sm.dailyCleared && variantId === sm.dailyVariant) {
    const r = v.reward;
    state.resources.food += r.food || 0;
    state.resources.timber += r.timber || 0;
    state.resources.stone += r.stone || 0;
    state.resources.gold += r.gold || 0;
    reward = { food: r.food || 0, timber: r.timber || 0, stone: r.stone || 0, gold: r.gold || 0 };
    setSiegeMode(state, { dailyCleared: true, dailyClears: sm.dailyClears + 1, mode: '' });
  } else {
    setSiegeMode(state, { mode: '' });
  }
  const stars = check.victory ? siegeStars(config, req) : 0;
  const result = {
    victory: check.victory, variantId: v.id, name: v.name, reward: reward, rewardText: reward ? rewardLine(reward) : '',
    rewardAlreadyClaimed: check.victory && reward === null, stars: stars, elapsedSec: check.elapsed,
    tomorrow: dailyVariantFor(live.variants, sm.day + 1).name
  };
  if (check.victory) trackQuest(state, 'battle', 1);
  logRequest(state, req.requestId, 'daily_siege_finish', result);
  saveKingdom(nk, ctx.userId as string, state);
  bumpSiegeStat(nk, logger, v.id, check.victory ? 'wins' : 'losses');
  return respond(state, result);
};

// Mentor Summon Token (package 45): the hero borrowed from a Guildmate joins one Daily Siege run.
function armMentor(state: KingdomState, variantId: string): void {
  delete (state as any).mentorRun;
  if (!variantId) return;
  if (((state.inventory || {})['item_mentor_summon_token'] || 0) < 1) throw new Error('You have no Mentor Summon Token.');
  const b = (state as any).borrowedHero;
  if (!b || b.until <= nowSeconds()) throw new Error('Borrow a Guildmate\'s hero first (Guild → Hero Lending).');
  addItems(state, { item_mentor_summon_token: -1 });
  (state as any).mentorRun = { heroId: b.heroId, level: b.level || 1, lenderName: b.lenderName, variantId: variantId };
}

function mentorHeroes(state: KingdomState, variantId: string): BattleHeroDef[] {
  const m = (state as any).mentorRun;
  if (!m || m.variantId !== variantId) return [];
  const starter = starterHeroOf(state);
  if (starter && starter.heroId === m.heroId) return [];
  return [shallowWith(battleHero(m.heroId, m.level, true), { title: `Mentor from ${m.lenderName}` }) as BattleHeroDef];
}

// Siege Practice Writ (package 45): tomorrow's Daily Siege with a trial lineup (hero Lv.30), no rewards.
function buildPracticeSiegeConfig(state: KingdomState, v: SiegeVariant): BattleConfig & { mode: string; variantId: string; terrain: string } {
  const c = buildDailySiegeConfig(state, v);
  return shallowWith(c, { battleId: 'practice_' + v.id, mode: 'practice', title: 'Siege Practice — ' + v.name, heroes: siegeHero(state, 30).map((h) => shallowWith(h, { trial: true })).concat(TRIAL_LEGENDARY_ENABLED ? [battleHero(trialHeroIdFor(state.nation), 30, true)] : []) }) // trial lineup: the starter hero and the nation's trial Legendary, both at Lv.30 as any;
}

const rpcSiegePracticeStart: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  requireSiegeUnlocked(state);
  if (((state.inventory || {})['item_siege_practice_writ'] || 0) < 1) throw new Error('You have no Siege Practice Writ.');
  const live = liveSiegeVariants(nk);
  const sm = siegeModeOf(state, nowSeconds(), live.variants);
  const v = dailyVariantFor(live.variants, sm.day + 1);
  addItems(state, { item_siege_practice_writ: -1 });
  const config = buildPracticeSiegeConfig(state, v);
  const session = startBattle(nk, state, config);
  setSiegeMode(state, { mode: 'practice' });
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { session: session, config: config, rewardAvailable: false, rewardText: 'Practice: no rewards.' });
};

const rpcSiegePracticeFinish: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: BattleResultReport & { requestId?: string } = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const f = ftueOf(state);
  const active = f.activeBattle;
  if (!active || active.battleId.indexOf('practice_') !== 0) throw new Error('Battle session not found. Start the practice again.');
  const variantId = active.battleId.substring(9);
  const live = liveSiegeVariants(nk);
  const v = live.variants.filter((x) => x.id === variantId)[0] || DEFAULT_SIEGE_VARIANTS.filter((x) => x.id === variantId)[0];
  if (!v) throw new Error('This practice siege is no longer available.');
  const config = buildPracticeSiegeConfig(state, v);
  const check = validateBattleReport(state, config, req, nk);
  f.activeBattle = null;
  setSiegeMode(state, { mode: '' });
  const result = { victory: check.victory, variantId: v.id, name: v.name, reward: null, rewardText: '', practice: true, stars: check.victory ? siegeStars(config, req) : 0, elapsedSec: check.elapsed };
  logRequest(state, req.requestId, 'siege_practice_finish', result);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, result);
};

function siegeStars(config: BattleConfig, report: BattleResultReport): number {
  const gate = config.gateMaxHp > 0 ? (report.gateHp || 0) / config.gateMaxHp : 1;
  const guardsOk = report.guardAlive || config.allies.length === 0;
  if (gate >= 0.7 && guardsOk) return 3;
  if (gate >= 0.35) return 2;
  return 1;
}

const rpcEndlessSiegeStart: nkruntime.RpcFunction = function (ctx, logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  refuseBlitz(state, 'The Endless Siege');
  requireSiegeUnlocked(state);
  const live = liveSiegeVariants(nk);
  const sm = siegeModeOf(state, nowSeconds(), live.variants);
  const config = buildEndlessSiegeConfig(state);
  const session = startBattle(nk, state, config);
  setSiegeMode(state, { endlessRuns: sm.endlessRuns + 1, mode: 'endless' });
  saveKingdom(nk, ctx.userId as string, state);
  bumpSiegeStat(nk, logger, 'endless', 'starts');
  return respond(state, { session: session, config: config, best: sm.endlessBest });
};

const rpcEndlessSiegeFinish: nkruntime.RpcFunction = function (ctx, logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: BattleResultReport & { requestId?: string } = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);

  const f = ftueOf(state);
  if (!f.activeBattle || f.activeBattle.battleId !== 'endless_siege') throw new Error('Battle session not found. Start the battle again.');
  const live = liveSiegeVariants(nk);
  const sm = siegeModeOf(state, nowSeconds(), live.variants);
  const config = buildEndlessSiegeConfig(state);
  const check = validateBattleReport(state, config, req, nk);
  const waves = Math.floor(req.wavesCleared || 0);
  // A wave cannot be cleared before it arrives (even on fast-forward).
  if (waves > 0 && check.elapsed < config.waves[waves - 1].startAtSec / FAST_FORWARD) {
    throw new Error('Battle result arrived too early to be valid.');
  }
  f.activeBattle = null;
  const newBest = waves > sm.endlessBest;
  setSiegeMode(state, { endlessBest: Math.max(sm.endlessBest, waves), mode: '' });
  if (waves > 0) {
    try {
      const account = nk.accountGetId(ctx.userId as string);
      nk.leaderboardRecordWrite(ENDLESS_LEADERBOARD, ctx.userId as string, account.user.username, waves, 0, { nation: state.nation });
    } catch (e) {
      logger.warn('endless leaderboard write failed: %s', String(e));
    }
  }
  const board = endlessBoard(nk, ctx.userId as string);
  const result = {
    victory: check.victory, waves: waves, best: Math.max(sm.endlessBest, waves), newBest: newBest,
    yourRank: board.yourRank, top: board.top, elapsedSec: check.elapsed
  };
  if (waves >= 3) trackQuest(state, 'battle', 1);
  logRequest(state, req.requestId, 'endless_siege_finish', result);
  saveKingdom(nk, ctx.userId as string, state);
  bumpSiegeStat(nk, logger, 'endless', check.victory ? 'wins' : 'losses');
  return respond(state, result);
};

// ---------------------------------------------------------------- remote config (ops)

function requireSiegeOps(ctx: nkruntime.Context): void {
  // Ops tool: dev servers only until the GM console has roles.
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
}

const rpcSiegeConfigView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  requireSiegeOps(ctx);
  const live = liveSiegeVariants(nk);
  const doc = readSiegeConfig(nk).doc;
  const stats: any = {};
  for (let i = 0; i < live.variants.length; i++) stats[live.variants[i].id] = siegeStatsOf(nk, live.variants[i].id);
  stats['endless'] = siegeStatsOf(nk, 'endless');
  return JSON.stringify({
    version: live.version, source: live.version > 0 ? 'remote' : 'built-in', note: doc ? doc.note : '',
    variants: live.variants.map((v) => v.id), canRollback: !!(doc && doc.previous), stats: stats
  });
};

const rpcSiegeConfigPublish: nkruntime.RpcFunction = function (ctx, logger, nk, payload) {
  requireSiegeOps(ctx);
  const req: { variants?: any; note?: string } = parsePayload(payload);
  const err = validateSiegeVariants(req.variants);
  if (err) throw new Error('Config refused, nothing changed: ' + err);
  const cur = readSiegeConfig(nk);
  const prev = cur.doc;
  const doc: SiegeConfigDoc = {
    version: (prev ? prev.version : 0) + 1,
    publishedAt: nowSeconds(),
    note: String(req.note || '').substring(0, 200),
    variants: req.variants,
    previous: prev ? { version: prev.version, publishedAt: prev.publishedAt, note: prev.note, variants: prev.variants } : null
  };
  nk.storageWrite([{ collection: SIEGE_CONFIG_COLLECTION, key: SIEGE_CONFIG_KEY, userId: SYSTEM_USER_ID, value: doc, version: cur.storageVersion, permissionRead: 0, permissionWrite: 0 }]);
  logger.info('siege_variants published v%d (%d variants)', doc.version, doc.variants.length);
  return JSON.stringify({ version: doc.version, variants: doc.variants.map((v) => v.id) });
};

const rpcSiegeConfigRollback: nkruntime.RpcFunction = function (ctx, logger, nk, _payload) {
  requireSiegeOps(ctx);
  const cur = readSiegeConfig(nk);
  if (!cur.doc || !cur.doc.previous) throw new Error('There is no earlier config to restore.');
  const p = cur.doc.previous;
  const doc: SiegeConfigDoc = { version: cur.doc.version + 1, publishedAt: nowSeconds(), note: 'Rollback to v' + p.version, variants: p.variants, previous: null };
  nk.storageWrite([{ collection: SIEGE_CONFIG_COLLECTION, key: SIEGE_CONFIG_KEY, userId: SYSTEM_USER_ID, value: doc, version: cur.storageVersion, permissionRead: 0, permissionWrite: 0 }]);
  logger.info('siege_variants rolled back to v%d content as v%d', p.version, doc.version);
  return JSON.stringify({ version: doc.version, restored: p.version, variants: doc.variants.map((v) => v.id) });
};

// Clears the published config so the built-in variants are live again (tests and local dev).
const rpcDevSiegeConfigReset: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  requireSiegeOps(ctx);
  nk.storageDelete([{ collection: SIEGE_CONFIG_COLLECTION, key: SIEGE_CONFIG_KEY, userId: SYSTEM_USER_ID }]);
  return JSON.stringify({ reset: true });
};

// ---------------------------------------------------------------- package 30: Quick Play

// The single best thing to do right now that needs no timer: today's Daily Siege, a reward
// waiting to be claimed, a free builder with an affordable upgrade, or an Endless run.
function quickPlayFor(nk: nkruntime.Nakama, state: KingdomState, now: number) {
  const f = ftueOf(state);
  const o = nextObjective(state);
  if (!f.siegeVictory || !isTutorialRebuildDone(state)) {
    return { action: 'objective', screen: o.screen, title: o.title, detail: o.detail, minutes: 2 };
  }
  const live = liveSiegeVariants(nk);
  const sm = siegeModeOf(state, now, live.variants);
  if (!sm.dailyCleared) {
    const v = live.variants.filter((x) => x.id === sm.dailyVariant)[0] || dailyVariantFor(live.variants, sm.day);
    return { action: 'daily_siege', screen: 'daily_siege', title: 'Daily Siege: ' + v.name, detail: v.tagline + ' First clear: ' + rewardLine(v.reward) + '.', minutes: 1 };
  }
  const daily = dailyView(nk, state, now);
  if (daily.claimable > 0) {
    return { action: 'claim', screen: 'quests', title: 'Claim ' + daily.claimable + ' reward' + (daily.claimable > 1 ? 's' : ''), detail: 'Finished quests are waiting in Quests.', minutes: 1 };
  }
  const city = cityView(state, now);
  const builders = city.builders;
  if (builders.busy < builders.total) {
    const ready = city.buildings.filter((b: any) => b.canUpgrade).sort((a: any, b: any) => a.seconds - b.seconds)[0];
    if (ready) {
      return { action: 'build', screen: 'city', building: ready.key, title: (ready.level === 0 ? 'Build the ' : 'Upgrade the ') + ready.name, detail: 'A builder is free and you can afford it.', minutes: 1 };
    }
  }
  return { action: 'endless', screen: 'endless_siege', title: 'Endless Siege', detail: sm.endlessBest > 0 ? 'Beat your best: ' + sm.endlessBest + ' waves.' : 'How many waves can you hold?', minutes: 3 };
}

const rpcQuickPlay: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  settleCity(state, now);
  const quick = quickPlayFor(nk, state, now);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { quick: quick });
};

// Local dev: makes the next call behave as a new day for this player's Daily Siege.
const rpcDevSiegeNewDay: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  requireSiegeOps(ctx);
  const state = requireKingdom(ctx, nk);
  const live = liveSiegeVariants(nk);
  const sm = siegeModeOf(state, nowSeconds(), live.variants);
  setSiegeMode(state, { day: sm.day - 1 });
  saveKingdom(nk, ctx.userId as string, state);
  return JSON.stringify({ ok: true });
};

// The config of the Dynasty Siege the player is in, rebuilt the way its finish RPC rebuilds it.
function siegeConfigForSession(nk: nkruntime.Nakama, state: KingdomState, battleId: string): BattleConfig | null {
  if (battleId === 'ftue_siege') return buildSiegeConfig(state);
  if (battleId === 'endless_siege') return buildEndlessSiegeConfig(state);
  const live = liveSiegeVariants(nk);
  const find = (id: string) => live.variants.filter((x) => x.id === id)[0] || DEFAULT_SIEGE_VARIANTS.filter((x) => x.id === id)[0];
  if (battleId.indexOf('daily_') === 0) { const v = find(battleId.substring(6)); return v ? buildDailySiegeConfig(state, v) : null; }
  if (battleId.indexOf('practice_') === 0) { const v = find(battleId.substring(9)); return v ? buildPracticeSiegeConfig(state, v) : null; }
  return null;
}

// Dev tools (COD_DEV_TOOLS=true): plays the active Dynasty Siege with a test bot and returns the
// report a client would send (with its battle record), so server tests can finish real battles.
// { bot: 'builder' (default) | 'smart' | 'idle', stopAtStep?: number, untilWaves?: number }
const rpcDevBattleAutoplay: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Dev tools are off.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const session = ftueOf(state).activeBattle;
  if (!session) throw new Error('No battle in progress.');
  const config = siegeConfigForSession(nk, state, session.battleId);
  if (!config) throw new Error('Autoplay is for Dynasty Siege battles.');
  const sim = autoplaySiege(config, session.seed, String(req.bot || 'builder'), Number(req.stopAtStep) || 0, Number(req.untilWaves) || 0);
  const r = sim.report();
  return JSON.stringify({ report: shallowWith(r, { sessionId: session.sessionId, inputs: sim.inputs }), stars: sim.outcome === 'victory' ? siegeStars(config, r) : 0, seed: session.seed, config: config });
};
