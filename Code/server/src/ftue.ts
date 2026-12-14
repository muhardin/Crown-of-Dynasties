// Milestone A — First playable on a phone.
// Dynasty Siege, Castle rebuild, first troop batch, counter practice, Campaign Chapter 1,
// guided objectives, one-time rewards and request replay (idempotency).
//
// Design references: _CrownofDynasties.md §4 (combat rules), §12 (FTUE), §14 (rebuild & training).

// Package 20: all five nations are playable (Chapter 1 and 2 for each).
const FTUE_NATIONS: NationId[] = ['indonesia', 'malaysia', 'china', 'japan', 'germany'];
const REQUEST_LOG_LIMIT = 40;
const BATTLE_SESSION_TTL_SEC = 30 * 60;

// Release decision: the trial Legendary is added after the starter-only flow passes.
// The starter-only flow passed (Milestone A, 2026-12-09), so the Legendary now fights beside the
// starter in the first Dynasty Siege (design §12: "alongside their Starter Hero + a Trial Legendary
// Hero ... assisting for 1 battle") and in Siege Practice. It is not added to the player's heroes.
const TRIAL_LEGENDARY_ENABLED = true;

// §14 Castle Rebuild & First Troop Training — exact tutorial budget.
const SIEGE_FIRST_VICTORY_REWARD = { timber: 150, food: 100 };
const FIRST_BATCH = { foodCost: 100, perType: 10, durationSec: 5 };
const CAMPAIGN_FIRST_CLEAR_REWARD = { heroExp: 100, timber: 50 };

interface RebuildStepDefinition {
  id: string;
  label: string;
  timberCost: number;
  buildings: ('castle' | 'wall' | 'farm' | 'lumberMill' | 'barracks')[];
}

const REBUILD_STEPS: RebuildStepDefinition[] = [
  { id: 'castle_wall', label: 'Repair the Castle and Wall', timberCost: 50, buildings: ['castle', 'wall'] },
  { id: 'farm', label: 'Activate the Farm', timberCost: 25, buildings: ['farm'] },
  { id: 'lumber_mill', label: 'Activate the Lumber Mill', timberCost: 25, buildings: ['lumberMill'] },
  { id: 'barracks', label: 'Open the Barracks', timberCost: 50, buildings: ['barracks'] }
];

interface BattleSession {
  sessionId: string;
  battleId: string;
  startedAt: number;
  minDurationSec: number;
  seed: number;
}

interface CampaignStageProgress {
  firstClear: boolean;
  dossier: boolean;
  attempts: number;
  victories: number;
  stars?: number;
}

interface FtueState {
  introSeen: boolean;
  siegeAttempts: number;
  siegeVictory: boolean;
  siegeRewardClaimed: boolean;
  rebuild: { [stepId: string]: boolean };
  firstBatchOrdered: boolean;
  firstBatchDelivered: boolean;
  practiceDone: boolean;
  campaign: { [stageId: string]: CampaignStageProgress };
  heritageDossiers: string[];
  activeBattle: BattleSession | null;
  firstGatherDone?: boolean;
  firstHuntVictory?: boolean;
  forgeTokenGranted?: boolean;
  firstForgeDone?: boolean;
  firstEquipDone?: boolean;
  firstRallyMailId?: string;
  bagKitGranted?: boolean;
}

interface RequestLogEntry {
  id: string;
  rpc: string;
  result: string; // JSON of the original response, without the kingdom snapshot
}

function newFtueState(): FtueState {
  return {
    introSeen: false,
    siegeAttempts: 0,
    siegeVictory: false,
    siegeRewardClaimed: false,
    rebuild: {},
    firstBatchOrdered: false,
    firstBatchDelivered: false,
    practiceDone: false,
    campaign: {},
    heritageDossiers: [],
    activeBattle: null
  };
}

// Accounts created before Milestone A skip the guided opening (they already have a full economy).
function migrateKingdomState(state: KingdomState): void {
  const b = state.buildings as any;
  if (!b.wall) b.wall = { level: 1, upgradeFinishAt: 0, helpedBy: [] };
  if (!b.lumberMill) b.lumberMill = { level: 1, upgradeFinishAt: 0, helpedBy: [] };
  if (!b.watchtower) b.watchtower = { level: 1, upgradeFinishAt: 0, helpedBy: [] };
  if (!b.embassy) b.embassy = { level: 1, upgradeFinishAt: 0, helpedBy: [] };
  ensureCityBuildings(state);
  if (!state.requestLog) state.requestLog = [];
  for (let i = 0; i < state.unlockedHeroes.length; i++) {
    if (typeof state.unlockedHeroes[i].exp !== 'number') state.unlockedHeroes[i].exp = 0;
  }
  if (!state.ftue) {
    const done = newFtueState();
    done.introSeen = true;
    done.siegeVictory = true;
    done.siegeRewardClaimed = true;
    for (let i = 0; i < REBUILD_STEPS.length; i++) done.rebuild[REBUILD_STEPS[i].id] = true;
    done.firstBatchOrdered = true;
    done.firstBatchDelivered = true;
    done.practiceDone = true;
    state.ftue = done;
  }
}

function ftueOf(state: KingdomState): FtueState {
  if (!state.ftue) migrateKingdomState(state);
  return state.ftue as FtueState;
}

// Delivers a due training order exactly once. Called on every load path that syncs the kingdom,
// so troops arrive even if the app was closed while training.
function settleDueTraining(state: KingdomState, now: number): boolean {
  const q = state.trainingQueue;
  if (!q || now < q.finishAt) return false;
  if (q.batch) {
    state.troops.infantry += q.batch.infantry;
    state.troops.cavalry += q.batch.cavalry;
    state.troops.ranged += q.batch.ranged;
    state.troops.siege += q.batch.siege;
  } else {
    state.troops[q.troopType] += q.amount;
  }
  state.might += q.amount * 2;
  if (q.firstBatch) {
    const f = ftueOf(state);
    f.firstBatchDelivered = true;
    // Passive production starts from the moment the first troops arrive.
    state.lastResourceSync = Math.max(state.lastResourceSync, q.finishAt);
  }
  state.trainingQueue = null;
  return true;
}

function isTutorialRebuildDone(state: KingdomState): boolean {
  const f = ftueOf(state);
  for (let i = 0; i < REBUILD_STEPS.length; i++) {
    if (!f.rebuild[REBUILD_STEPS[i].id]) return false;
  }
  return true;
}

function nextRebuildStep(state: KingdomState): RebuildStepDefinition | null {
  const f = ftueOf(state);
  for (let i = 0; i < REBUILD_STEPS.length; i++) {
    if (!f.rebuild[REBUILD_STEPS[i].id]) return REBUILD_STEPS[i];
  }
  return null;
}

function kingdomView(state: KingdomState): any {
  const view: any = {};
  for (const k in state) {
    if (k === 'requestLog' || k === '_version' || k === 'mail') continue; // mail has its own RPCs
    view[k] = (state as any)[k];
  }
  // UI Kit v1 (§22.4) HUD facts, read-only: per-hour production, VIP level and the Kingdom number.
  const rate = productionPerSecond(state);
  view.production = { food: Math.floor(rate.food * 3600), timber: Math.floor(rate.timber * 3600), stone: Math.floor(rate.stone * 3600), ore: Math.floor(rate.ore * 3600), gold: Math.floor(rate.gold * 3600), gems: 0 };
  view.vipLevel = vipLevelOf(state.vipPoints || 0);
  view.realm = Number((state as any).realm || 1);
  // Package 26: storage caps (production stops at the cap) and VIP state.
  view.caps = storageCapsOf(state);
  view.vipNextAt = view.vipLevel < VIP_THRESHOLDS.length ? VIP_THRESHOLDS[view.vipLevel] : 0;
  view.phone = phoneNotices(state, nowSeconds()); // package 27: notices the phone shows by itself
  return view;
}


function starterHeroOf(state: KingdomState): { heroId: string; level: number; stars: number; exp?: number } | null {
  // Package 20: the chosen lead hero, if any; otherwise the starting hero.
  const lead = (state as any).leadHeroId as string | undefined;
  if (lead) for (let i = 0; i < state.unlockedHeroes.length; i++) if (state.unlockedHeroes[i].heroId === lead) return state.unlockedHeroes[i];
  for (let i = 0; i < state.unlockedHeroes.length; i++) {
    const def = ALL_HEROES.filter((h) => h.id === state.unlockedHeroes[i].heroId)[0];
    if (def && def.acquisition === 'free_starter') return state.unlockedHeroes[i];
  }
  return state.unlockedHeroes.length > 0 ? state.unlockedHeroes[0] : null;
}

function heroExpToNext(level: number): number {
  return 150 * level;
}

function campaignStageIdFor(nation: NationId | null): string | null {
  if (nation === 'indonesia') return 'c1_id_palapa_oath';
  if (nation === 'malaysia') return 'c1_my_defense_of_melaka';
  if (nation === 'china') return 'c1_cn_border_pass';
  if (nation === 'japan') return 'c1_jp_castle_night';
  if (nation === 'germany') return 'c1_de_rhine_ford';
  if (nation === 'thailand') return 'c1_th_border_town';
  if (nation === 'vietnam') return 'c1_vn_lam_son';
  if (nation === 'turkey') return 'c1_tr_frontier';
  if (nation === 'britain') return 'c1_gb_old_road';
  return null;
}

// ---------------------------------------------------------------------------
// Guided objective path (§12). Completion is read from saved gameplay state only,
// so actions done outside the guide count and reopening never grants a second reward.
// ---------------------------------------------------------------------------
interface Objective {
  id: string;
  title: string;
  detail: string;
  screen: string; // client screen to open
  step: number;
  totalSteps: number;
  optional: { id: string; title: string; done: boolean }[];
}

function nextObjective(state: KingdomState): Objective {
  const f = ftueOf(state);
  const stageId = campaignStageIdFor(state.nation);
  const stage = stageId ? f.campaign[stageId] : undefined;
  const optional = stageId
    ? [{ id: 'heritage_dossier', title: 'Win Chapter 1 with the allied guard alive to earn a Heritage Dossier', done: !!(stage && stage.dossier) }]
    : [];
  const total = 15;
  const mk = (id: string, title: string, detail: string, screen: string, step: number): Objective => ({
    id: id,
    title: title,
    detail: detail,
    screen: screen,
    step: step,
    totalSteps: total,
    optional: optional
  });

  if (!f.siegeVictory) {
    return mk('siege', 'Defend the burning fortress', 'Win the opening Dynasty Siege: defeat the boss while the gate still stands.', 'siege', 1);
  }
  const rebuild = nextRebuildStep(state);
  if (rebuild) {
    const idx = REBUILD_STEPS.indexOf(rebuild);
    return mk('rebuild_' + rebuild.id, rebuild.label, `Costs ${rebuild.timberCost} Timber. Paid from your siege reward.`, 'city', 2 + idx);
  }
  if (!f.firstBatchDelivered) {
    if (f.firstBatchOrdered) {
      return mk('first_training_wait', 'Your first troops are training', '10 Infantry, 10 Ranged and 10 Cavalry join the garrison when training finishes.', 'barracks', 6);
    }
    return mk('first_training', 'Train your first troops', `Costs ${FIRST_BATCH.foodCost} Food for 10 Infantry, 10 Ranged and 10 Cavalry.`, 'barracks', 6);
  }
  if (!f.practiceDone) {
    return mk('practice_counters', 'Learn troop counters', 'Infantry beats Ranged, Ranged beats Cavalry, Cavalry beats Infantry. Practice uses loaned squads.', 'practice', 7);
  }
  if (!stage || !stage.firstClear) {
    return mk('campaign_ch1', 'Campaign Chapter 1', 'Clear your nation\'s first Campaign stage.', 'campaign', 8);
  }
  if (!f.firstGatherDone) {
    return mk('gathering', 'Gather on the Kingdom map', 'Send troops to a Food or Timber tile and bring the load home.', 'kingdom', 9);
  }
  if (!f.firstHuntVictory) {
    return mk('hunt', 'Hunt a monster', 'Send troops against a Lv.1 monster on the map. Your first victory always drops a Forge Token.', 'kingdom', 10);
  }
  if (!f.firstForgeDone) {
    return mk('forge', 'Forge a Bronze Bracer', 'Open the Forge and turn your Forge Token and Bronze Scraps into a Bronze Bracer.', 'forge', 11);
  }
  if (!f.firstEquipDone) {
    return mk('equip', 'Equip the Bronze Bracer', 'Put the Bracer on your hero: marches they lead hit 5% harder.', 'forge', 12);
  }
  if (!f.firstRallyMailId) {
    if (!state.guildId) return mk('first_guild', 'Join or found a Guild', 'Open the Guild directory. A Dark Citadel rally needs at least two Guild members.', 'kingdom', 13);
    if (state.rally) return mk('first_rally_wait', 'Await your rally result', 'Keep your troops reserved through departure and return. Check the Citadel tab for timing.', 'kingdom', 14);
    return mk('first_rally', 'Participate in a Dark Citadel rally', 'Join an open rally with troops, or open one if you are an officer. Invite a second member before departure.', 'kingdom', 14);
  }
  if ((state.mail || []).some((m) => m.id === f.firstRallyMailId && !m.read))
    return mk('first_rally_report', 'Review your rally result', 'Open Guild Mail to review the outcome and claim any victory rewards.', 'kingdom', 15);
  return mk('explore', 'Expand your Kingdom', 'Gather, hunt stronger monsters and explore the three rings with your Guild.', 'kingdom', 15);
}

// ---------------------------------------------------------------------------
// Battle definitions (shared by the client simulation). Coordinates: the gate sits at x = 0,
// enemies spawn at x = laneLength and walk toward the gate; y spans lanes from -3 to 3.
// ---------------------------------------------------------------------------
interface UltimateDef {
  name: string;
  description: string;
  shape: 'line' | 'circle';
  damageMultiplier: number;
  radius: number; // circle radius or line half-width
  length: number; // line length (0 for circles)
  castRange: number;
  cooldownSec: number;
  initialChargeSec: number;
  stunSec: number;
  attackBuffPercent: number;
  buffSec: number;
}

interface BattleHeroDef {
  heroId: string;
  name: string;
  title: string;
  trial: boolean;
  attack: number;
  attackSpeed: number;
  range: number;
  ultimate: UltimateDef;
}

interface EnemySpawnDef {
  enemyId: string;
  name: string;
  count: number;
  hp: number;
  speed: number;
  damage: number; // damage per second when attacking the gate or an ally
  targetsAllies: boolean;
  isBoss: boolean;
  kind?: 'spear' | 'raider' | 'shield' | 'boss'; // look on the field
  gold?: number; // battle gold for the kill
}

interface WaveDef {
  index: number;
  startAtSec: number;
  spawnIntervalSec: number;
  spawns: EnemySpawnDef[];
}

interface AllyDef {
  id: string;
  name: string;
  hp: number;
  x: number;
  y: number;
  required: boolean; // losing a required ally loses the battle
  attack?: number; // damage per hit, one hit a second; 0 = does not fight
  blockRadius?: number; // enemies passing this close stop and fight; 0 = does not block
}

interface PathDef {
  id: string;
  points: { x: number; y: number }[]; // camp first, gate last
}

interface TowerDef {
  id: string;
  name: string;
  description: string;
  cost: number[]; // cost[0] builds level 1, cost[n] upgrades to level n+1
  damage: number[]; // per level
  attackSpeed: number;
  range: number;
  splash: number; // 0 = single target
}

interface DefensePointDef {
  id: string;
  label: string;
  x: number;
  y: number;
}

interface BattleConfig {
  battleId: string;
  kind: 'siege' | 'campaign';
  title: string;
  location: string;
  winCondition: 'boss_defeated_gate_standing' | 'commander_defeated_ally_alive' | 'final_wave_gate_standing';
  winText: string;
  loseText: string;
  bonusText: string;
  gateMaxHp: number; // 0 = no gate in this battle
  laneLength: number;
  timeLimitSec: number;
  minDurationSec: number;
  defensePoints: DefensePointDef[];
  heroes: BattleHeroDef[];
  allies: AllyDef[];
  waves: WaveDef[];
  dialogue: { speaker: string; line: string }[];
  paths?: PathDef[];
  towers?: TowerDef[];
  startGold?: number;
  goldPerSec?: number;
}

// Dynasty Siege roads: north, centre and south, winding from the rebel camp (x = 18) to the gate.
const SIEGE_PATHS: PathDef[] = [
  { id: 'north', points: [{ x: 18, y: 2.2 }, { x: 13, y: 2.9 }, { x: 9, y: 1.7 }, { x: 5, y: 2.4 }, { x: 2.2, y: 1.2 }, { x: 0.6, y: 0.6 }] },
  { id: 'centre', points: [{ x: 18, y: 0 }, { x: 14, y: -0.7 }, { x: 10, y: 0.5 }, { x: 6, y: -0.4 }, { x: 3, y: 0.2 }, { x: 0.6, y: 0 }] },
  { id: 'south', points: [{ x: 18, y: -2.2 }, { x: 13, y: -2.9 }, { x: 9, y: -1.5 }, { x: 5, y: -2.6 }, { x: 2.2, y: -1.2 }, { x: 0.6, y: -0.6 }] }
];

// Tuned with the client balance bots: Ultimates alone win with 2 stars; towers are needed for 3.
const SPEAR_W1 = 7, SPEAR_W2 = 7, RAIDER_W2 = 6, RAIDER_W3 = 5, ESCORT_W3 = 5, BOSS_HP = 8500;
// With the trial Legendary on the field the opening siege would be won with no towers and
// no Ultimates at all. The trial hero fights at half Attack (it is a borrowed Lv.1 hero) and
// the rebels get 80% more HP, so the lesson stays the same: aim Ultimates to win, build
// towers for 3 stars. Checked over 25 seeds per nation with the autoplay bots.
const TRIAL_ATTACK_SHARE = 0.5;
const TRIAL_SIEGE_HP_SCALE = 1.8;
// Some starter and trial pairs clear the opening siege more easily than the rest (Qin Shi Huang with
// Lu Bu, Hideyoshi with Oda Nobunaga, Osman with Gajah Mada), so the trial hero's share is lower there
// to keep 3 stars about as rare in every nation (balance_proposal.md, part 3, section 16).
const TRIAL_ATTACK_SHARE_BY_NATION: { [nation: string]: number } = { china: 0.35, japan: 0.47, turkey: 0.45 };

const SIEGE_TOWERS: TowerDef[] = [
  {
    id: 'archer',
    name: 'Archer Tower',
    description: 'Fast arrows at one enemy.',
    cost: [90, 110, 160],
    damage: [70, 115, 180],
    attackSpeed: 1.25,
    range: 4.4,
    splash: 0
  },
  {
    id: 'cannon',
    name: 'Bronze Cannon',
    description: 'Slow shots that hit a whole group.',
    cost: [130, 150, 210],
    damage: [150, 240, 370],
    attackSpeed: 0.4,
    range: 4.8,
    splash: 1.1
  }
];

// Battle damage = hero Attack x damageMultiplier. Multipliers are 4x the design's skill % so one
// Ultimate decides a fight in these short tutorial battles (balance verified by the Unity EditMode tests).
const STARTER_ULTIMATES: { [heroId: string]: UltimateDef } = {
  // Pattimura — Parang Salawaku: an aimed charge that cuts through a line of enemies.
  id_pattimura: {
    name: 'Parang Salawaku',
    description: 'Charge along the aimed line, striking every enemy in it for 210% damage and stunning them for 1s.',
    shape: 'line',
    damageMultiplier: 8.4,
    radius: 1.1,
    length: 9,
    castRange: 9,
    cooldownSec: 9,
    initialChargeSec: 4,
    stunSec: 1,
    attackBuffPercent: 0,
    buffSec: 0
  },
  // Parameswara — Royal Harbor Decree: calls the harbor guard onto an aimed area and inspires heroes.
  my_parameswara: {
    name: 'Royal Harbor Decree',
    description: 'The harbor guard strikes the aimed area for 160% damage, and heroes gain +15% Attack for 8s.',
    shape: 'circle',
    damageMultiplier: 6.4,
    radius: 2.6,
    length: 0,
    castRange: 11,
    cooldownSec: 10,
    initialChargeSec: 4,
    stunSec: 0,
    attackBuffPercent: 15,
    buffSec: 8
  },
  id_gajah_mada: {
    name: 'Sumpah Palapa',
    description: 'Slam the aimed area for 280% damage and stun enemies for 2.5s.',
    shape: 'circle',
    damageMultiplier: 11.2,
    radius: 2.2,
    length: 0,
    castRange: 10,
    cooldownSec: 14,
    initialChargeSec: 6,
    stunSec: 2.5,
    attackBuffPercent: 0,
    buffSec: 0
  },
  // Package 20: the China, Japan and Germany starters.
  // Qin Shi Huang — Terracotta Vanguard: stone guardians rise in the aimed area, strike and hold the enemy.
  cn_qin_shi_huang: {
    name: 'Terracotta Vanguard',
    description: 'Stone guardians rise in the aimed area, strike for 180% damage and hold enemies for 1.5s.',
    shape: 'circle',
    damageMultiplier: 7.2,
    radius: 2.4,
    length: 0,
    castRange: 10,
    cooldownSec: 11,
    initialChargeSec: 5,
    stunSec: 1.5,
    attackBuffPercent: 0,
    buffSec: 0
  },
  // Toyotomi Hideyoshi — Sunomata Miracle: a fort raised overnight; strikes the aimed area and rallies heroes.
  jp_hideyoshi: {
    name: 'Sunomata Miracle',
    description: 'Raises a field fort on the aimed area: 160% damage there, and heroes gain +15% Attack for 8s.',
    shape: 'circle',
    damageMultiplier: 6.4,
    radius: 2.6,
    length: 0,
    castRange: 11,
    cooldownSec: 10,
    initialChargeSec: 4,
    stunSec: 0,
    attackBuffPercent: 15,
    buffSec: 8
  },
  // Siegfried — Balmung Strike: one great cleave along the aimed line.
  de_siegfried: {
    name: 'Balmung Strike',
    description: 'Cleaves every enemy along the aimed line for 220% damage and staggers them for 0.5s.',
    shape: 'line',
    damageMultiplier: 8.8,
    radius: 1.1,
    length: 9,
    castRange: 9,
    cooldownSec: 9,
    initialChargeSec: 4,
    stunSec: 0.5,
    attackBuffPercent: 0,
    buffSec: 0
  },
  my_hang_tuah: {
    name: 'Keris Taming Sari',
    description: 'Five rapid Silat strikes along the aimed line for 350% damage.',
    shape: 'line',
    damageMultiplier: 14,
    radius: 0.9,
    length: 8,
    castRange: 8,
    cooldownSec: 14,
    initialChargeSec: 6,
    stunSec: 0,
    attackBuffPercent: 0,
    buffSec: 0
  }
};

// Heroes without a hand-made Ultimate fight with one that fits their role, under their own name for it.
function roleUltimate(def: HeroDefinition): UltimateDef {
  const line = def.role === 'cavalry' || def.role === 'infantry';
  const help = def.role === 'support' || def.role === 'commander';
  return {
    name: def.skills.ultimateName,
    description: def.role === 'cavalry' ? 'Charge along the aimed line and stun every enemy in it.'
      : def.role === 'infantry' ? 'Strike every enemy along the aimed line.'
        : def.role === 'ranged' ? 'A volley hits every enemy in the aimed circle.'
          : 'Strikes the aimed circle and raises the attack of all towers and allies.',
    shape: line ? 'line' : 'circle',
    damageMultiplier: def.role === 'infantry' ? 8.4 : def.role === 'cavalry' ? 7.6 : def.role === 'ranged' ? 8 : 5,
    radius: line ? 1.1 : def.role === 'ranged' ? 2.2 : 2.4,
    length: line ? 9 : 0,
    castRange: 9,
    cooldownSec: help ? 11 : 9,
    initialChargeSec: 4,
    stunSec: def.role === 'cavalry' ? 1.2 : def.role === 'infantry' ? 0.6 : 0,
    attackBuffPercent: help ? 20 : 0,
    buffSec: help ? 5 : 0
  };
}

function battleHero(heroId: string, level: number, trial: boolean): BattleHeroDef {
  const def = ALL_HEROES.filter((h) => h.id === heroId)[0];
  if (!def) throw new Error('Unknown hero ' + heroId);
  const ult = STARTER_ULTIMATES[heroId] || roleUltimate(def);
  return {
    heroId: def.id,
    name: def.name,
    title: def.title,
    trial: trial,
    attack: Math.floor(def.stats.attack * (1 + 0.05 * (level - 1))),
    attackSpeed: def.stats.attackSpeed,
    range: 8,
    ultimate: ult
  };
}

// One Legendary of the player's own nation. Nations without a Legendary yet borrow Gajah Mada.
const TRIAL_LEGENDARY_BY_NATION: { [nation: string]: string } = {
  indonesia: 'id_gajah_mada', malaysia: 'my_hang_tuah', china: 'cn_lu_bu', japan: 'jp_oda_nobunaga', germany: 'de_charlemagne'
};

function trialHeroIdFor(nation: NationId | null): string {
  const id = TRIAL_LEGENDARY_BY_NATION[String(nation || '')] || 'id_gajah_mada';
  return ALL_HEROES.some((h) => h.id === id) ? id : 'id_gajah_mada';
}

function buildSiegeConfig(state: KingdomState): BattleConfig {
  const starter = starterHeroOf(state);
  if (!starter) throw new Error('No starter hero unlocked.');
  const heroes = [battleHero(starter.heroId, starter.level, false)];
  if (TRIAL_LEGENDARY_ENABLED) {
    const trial = battleHero(trialHeroIdFor(state.nation), 1, true);
    const override = TRIAL_ATTACK_SHARE_BY_NATION[String(state.nation || '')];
    const share = override !== undefined ? override : TRIAL_ATTACK_SHARE;
    trial.attack = Math.floor(trial.attack * share);
    heroes.push(trial);
  }
  const hpScale = TRIAL_LEGENDARY_ENABLED ? TRIAL_SIEGE_HP_SCALE : 1;
  const hp = (base: number) => Math.round(base * hpScale);
  return {
    battleId: 'ftue_siege',
    kind: 'siege',
    title: 'Dynasty Siege — The Burning Frontier',
    location: 'Frontier fortress',
    winCondition: 'boss_defeated_gate_standing',
    winText: 'Defeat the Rebel Warlord while the gate still stands.',
    loseText: 'You lose if the gate falls.',
    bonusText: 'Build towers with battle gold and keep both Gate Guards alive for 3 stars.',
    gateMaxHp: 1000,
    laneLength: 18,
    timeLimitSec: 180,
    minDurationSec: 20,
    defensePoints: [
      { id: 'north_tower', label: 'North Tower', x: 1.6, y: 2.4 },
      { id: 'south_tower', label: 'South Tower', x: 1.6, y: -2.4 },
      { id: 'ridge', label: 'Ridge', x: 7, y: 1.0 },
      { id: 'ford', label: 'River Ford', x: 7, y: -1.2 }
    ],
    heroes: heroes,
    allies: [
      { id: 'guard_north', name: 'Gate Guard', hp: 400, x: 1.6, y: 0.75, required: false, attack: 30, blockRadius: 0.9 },
      { id: 'guard_south', name: 'Gate Guard', hp: 400, x: 1.6, y: -0.75, required: false, attack: 30, blockRadius: 0.9 }
    ],
    paths: SIEGE_PATHS,
    towers: SIEGE_TOWERS,
    startGold: 120,
    goldPerSec: 2,
    waves: [
      {
        index: 1,
        startAtSec: 3,
        spawnIntervalSec: 1.4,
        spawns: [{ enemyId: 'rebel_spear', name: 'Rebel Spearman', count: SPEAR_W1, hp: hp(760), speed: 1.3, damage: 18, targetsAllies: false, isBoss: false, kind: 'spear', gold: 15 }]
      },
      {
        index: 2,
        startAtSec: 18,
        spawnIntervalSec: 1.0,
        spawns: [
          { enemyId: 'rebel_spear', name: 'Rebel Spearman', count: SPEAR_W2, hp: hp(760), speed: 1.3, damage: 18, targetsAllies: false, isBoss: false, kind: 'spear', gold: 15 },
          { enemyId: 'rebel_raider', name: 'Rebel Raider', count: RAIDER_W2, hp: hp(470), speed: 2.4, damage: 15, targetsAllies: false, isBoss: false, kind: 'raider', gold: 12 }
        ]
      },
      {
        index: 3,
        startAtSec: 36,
        spawnIntervalSec: 1.3,
        spawns: [
          { enemyId: 'rebel_raider', name: 'Rebel Raider', count: RAIDER_W3, hp: hp(470), speed: 2.4, damage: 15, targetsAllies: false, isBoss: false, kind: 'raider', gold: 12 },
          { enemyId: 'rebel_escort', name: 'Warlord Escort', count: ESCORT_W3, hp: hp(1100), speed: 1.1, damage: 24, targetsAllies: false, isBoss: false, kind: 'shield', gold: 25 },
          { enemyId: 'rebel_warlord', name: 'Rebel Warlord', count: 1, hp: hp(BOSS_HP), speed: 0.75, damage: 70, targetsAllies: false, isBoss: true, kind: 'boss', gold: 0 }
        ]
      }
    ],
    dialogue: [
      { speaker: 'Advisor', line: 'The Crown of Ages has shattered. Rebels are at the gate!' },
      { speaker: 'Advisor', line: 'Place your hero on a tower. Aim the Ultimate when it is ready.' },
      { speaker: 'Advisor', line: 'Defeat their Warlord before the gate falls.' }
    ]
  };
}

function buildCampaignConfig(state: KingdomState, stageId: string): BattleConfig {
  const starter = starterHeroOf(state);
  if (!starter) throw new Error('No starter hero unlocked.');
  const heroes = [battleHero(starter.heroId, starter.level, false)];

  if (stageId === 'c1_id_palapa_oath') {
    return {
      battleId: stageId,
      kind: 'campaign',
      title: 'Chapter 1 — The Palapa Oath',
      location: 'Majapahit outpost',
      winCondition: 'commander_defeated_ally_alive',
      winText: 'Defeat the enemy commander and keep the courier alive.',
      loseText: 'You lose if the courier falls.',
      bonusText: 'Keep the allied guard alive to earn a Heritage Dossier.',
      gateMaxHp: 0,
      laneLength: 18,
      timeLimitSec: 180,
      minDurationSec: 15,
      defensePoints: [
        { id: 'outpost_wall', label: 'Outpost Wall', x: 2.2, y: 1.8 },
        { id: 'watch_post', label: 'Watch Post', x: 2.2, y: -1.8 }
      ],
      heroes: heroes,
      allies: [
        { id: 'courier', name: 'Royal Courier', hp: 1400, x: 1.0, y: 0, required: true },
        { id: 'guard', name: 'Bhayangkara Guard', hp: 700, x: 4.5, y: 1.2, required: false }
      ],
      waves: [
        {
          index: 1,
          startAtSec: 2,
          spawnIntervalSec: 1.5,
          spawns: [{ enemyId: 'raider', name: 'Outpost Raider', count: 5, hp: 760, speed: 1.6, damage: 32, targetsAllies: true, isBoss: false }]
        },
        {
          index: 2,
          startAtSec: 14,
          spawnIntervalSec: 1.3,
          spawns: [{ enemyId: 'raider', name: 'Outpost Raider', count: 6, hp: 760, speed: 1.6, damage: 32, targetsAllies: true, isBoss: false }]
        },
        {
          index: 3,
          startAtSec: 26,
          spawnIntervalSec: 1.5,
          spawns: [
            { enemyId: 'raider', name: 'Outpost Raider', count: 2, hp: 760, speed: 1.6, damage: 32, targetsAllies: true, isBoss: false },
            { enemyId: 'commander', name: 'Rival Commander', count: 1, hp: 5400, speed: 0.8, damage: 60, targetsAllies: true, isBoss: true }
          ]
        }
      ],
      dialogue: [
        { speaker: 'Pattimura', line: 'A royal courier carries the oath to the outpost. Rival raiders are closing in.' },
        { speaker: 'Courier', line: 'If I fall, the message is lost. Hold them back!' },
        { speaker: 'Pattimura', line: 'Stay behind me. Their commander will not reach you.' }
      ]
    };
  }
  if (stageId === 'c1_my_defense_of_melaka') {
    return {
      battleId: stageId,
      kind: 'campaign',
      title: 'Chapter 1 — Defense of Melaka',
      location: 'Melaka harbor entrance',
      winCondition: 'final_wave_gate_standing',
      winText: 'Stop the final wave while the harbor gate still stands.',
      loseText: 'You lose if the harbor gate falls.',
      bonusText: 'Keep the allied guard alive to earn a Heritage Dossier.',
      gateMaxHp: 800,
      laneLength: 18,
      timeLimitSec: 180,
      minDurationSec: 15,
      defensePoints: [
        { id: 'harbor_tower', label: 'Harbor Tower', x: 1.6, y: 2.2 },
        { id: 'pier_bastion', label: 'Pier Bastion', x: 1.6, y: -2.2 }
      ],
      heroes: heroes,
      allies: [{ id: 'guard', name: 'Harbor Guard', hp: 700, x: 4.0, y: -1.0, required: false }],
      waves: [
        {
          index: 1,
          startAtSec: 2,
          spawnIntervalSec: 1.4,
          spawns: [{ enemyId: 'pirate', name: 'Harbor Pirate', count: 5, hp: 760, speed: 1.5, damage: 18, targetsAllies: false, isBoss: false }]
        },
        {
          index: 2,
          startAtSec: 14,
          spawnIntervalSec: 1.2,
          spawns: [
            { enemyId: 'pirate', name: 'Harbor Pirate', count: 3, hp: 760, speed: 1.5, damage: 18, targetsAllies: false, isBoss: false },
            { enemyId: 'boarder', name: 'Boarding Raider', count: 3, hp: 600, speed: 2.2, damage: 27, targetsAllies: true, isBoss: false }
          ]
        },
        {
          index: 3,
          startAtSec: 26,
          spawnIntervalSec: 1.2,
          spawns: [
            { enemyId: 'boarder', name: 'Boarding Raider', count: 3, hp: 600, speed: 2.2, damage: 27, targetsAllies: true, isBoss: false },
            { enemyId: 'pirate_captain', name: 'Pirate Captain', count: 1, hp: 4500, speed: 0.8, damage: 53, targetsAllies: false, isBoss: true }
          ]
        }
      ],
      dialogue: [
        { speaker: 'Parameswara', line: 'Pirate ships are forcing the harbor entrance.' },
        { speaker: 'Harbor Guard', line: 'We will hold the pier, my lord. Keep the gate standing.' },
        { speaker: 'Parameswara', line: 'Stop the last wave and Melaka stays free.' }
      ]
    };
  }
  const chapter = chapterStageDef(stageId);
  if (chapter) return buildChapterConfig(state, chapter);
  throw new Error('Unknown campaign stage.');
}

// ---------------------------------------------------------------------------
// Request replay. Clients send a requestId per player action and reuse it on retries;
// the first result is stored in the same storage write as the state change, so a retry
// returns the original result instead of charging or rewarding twice.
// ---------------------------------------------------------------------------
function findLoggedRequest(state: KingdomState, requestId: string | undefined): RequestLogEntry | null {
  if (!requestId || !state.requestLog) return null;
  for (let i = 0; i < state.requestLog.length; i++) {
    if (state.requestLog[i].id === requestId) return state.requestLog[i];
  }
  return null;
}

function logRequest(state: KingdomState, requestId: string | undefined, rpc: string, result: any): void {
  if (!requestId) return;
  if (!state.requestLog) state.requestLog = [];
  state.requestLog.push({ id: requestId, rpc: rpc, result: JSON.stringify(result) });
  while (state.requestLog.length > REQUEST_LOG_LIMIT) state.requestLog.shift();
}

function replayResponse(state: KingdomState, entry: RequestLogEntry): string {
  const result = JSON.parse(entry.result);
  result.replayed = true;
  result.kingdom = kingdomView(state);
  result.objective = nextObjective(state);
  return JSON.stringify(result);
}

function respond(state: KingdomState, result: any): string {
  result.kingdom = kingdomView(state);
  result.objective = nextObjective(state);
  return JSON.stringify(result);
}

function parsePayload(payload: string): any {
  if (!payload) return {};
  try {
    return JSON.parse(payload);
  } catch (e) {
    throw new Error('Invalid JSON payload');
  }
}

// Calls from the first prototype that no game screen uses. Some pay rewards with no real limit (the
// old Gem Bank, colosseum and cargo ship), so they only answer on a server with dev tools on.
function prototypeOnly(ctx: nkruntime.Context): void {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('This old feature is closed. Please use the current game screens.');
}

function requireKingdom(ctx: nkruntime.Context, nk: nkruntime.Nakama): KingdomState {
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state || !state.nation) throw new Error('Kingdom not initialized. Call choose_nation first.');
  syncPassiveResources(state);
  syncExpansionFlags(nk, state); // package 44 switches
  return state;
}

function newSessionId(nk: nkruntime.Nakama): string {
  return nk.uuidv4();
}

function startBattle(nk: nkruntime.Nakama, state: KingdomState, config: BattleConfig): BattleSession {
  const session: BattleSession = {
    sessionId: newSessionId(nk),
    battleId: config.battleId,
    startedAt: nowSeconds(),
    minDurationSec: config.minDurationSec,
    seed: Math.floor(Math.random() * 2147483647)
  };
  ftueOf(state).activeBattle = session;
  return session;
}

interface BattleResultReport {
  sessionId?: string;
  outcome?: string;
  gateHp?: number;
  wavesCleared?: number;
  bossDefeated?: boolean;
  requiredAllyAlive?: boolean;
  guardAlive?: boolean;
  ultimatesUsed?: number;
  // Dynasty Siege record (battle_sim.ts): every player action and the step it happened on, and the
  // number of simulation steps the client ran.
  inputs?: BattleInput[];
  steps?: number;
}

// How far a phone's battle may drift from the server's replay and still count (float rounding on
// some phones can differ slightly): at most this share of the enemy HP may still be standing.
const SIEGE_REPLAY_TOLERANCE = 0.05;

// Dynasty Siege results are decided on the server: the recorded actions are replayed with the
// session's seed and the replay's gate, waves, boss and guard results replace the client's, so a
// changed report earns nothing extra. A victory the replay does not reach is refused, unless the
// replay is within the tolerance of winning (then the replay's gate and waves still count).
// While a new release rolls out, phones on the previous version send siege results with no battle
// record. A GM can open a short window (remote_config 'siege_legacy_reports': {enabled, until}) in
// which such a victory falls back to the older range checks in validateBattleReport. Off by default.
function siegeLegacyReportsAllowed(nk: nkruntime.Nakama | undefined, now: number): boolean {
  if (!nk) return false;
  const cfg = readConfig(nk, 'siege_legacy_reports');
  return !!(cfg && cfg.enabled === true && Number(cfg.until) > now);
}

function validateSiegeReplay(config: BattleConfig, seed: number, report: BattleResultReport, legacyOk?: boolean): void {
  const claimsVictory = report.outcome === 'victory';
  const claimedWaves = Math.floor(report.wavesCleared || 0);
  if (!claimsVictory && claimedWaves <= 0) return; // nothing to check in a defeat with no waves
  if (!Array.isArray(report.inputs) || report.inputs.length === 0) {
    if (claimsVictory && legacyOk) return; // transition window: the range checks below still apply
    if (claimsVictory) throw new Error('This battle result has no battle record. Update the game and play the battle again.');
    report.wavesCleared = 0; // a defeat without a record counts no waves
    return;
  }
  const sim = replaySiege(config, seed, report.inputs, Number(report.steps) || 0);
  const r = sim.report();
  if (claimsVictory) {
    if (r.outcome !== 'victory') {
      const near = sim.outcome === 'in_progress' && sim.remainingShare() <= SIEGE_REPLAY_TOLERANCE && (config.gateMaxHp <= 0 || r.gateHp > 0) && r.requiredAllyAlive;
      if (!near) throw new Error('The battle record does not match a victory. Play the battle again.');
      r.bossDefeated = true;
      r.wavesCleared = config.winCondition === 'final_wave_gate_standing' ? config.waves.length : r.wavesCleared;
    }
    report.gateHp = config.gateMaxHp > 0 ? Math.max(1, r.gateHp) : 0;
    report.bossDefeated = r.bossDefeated;
    report.requiredAllyAlive = r.requiredAllyAlive;
    report.guardAlive = r.guardAlive;
    report.wavesCleared = r.wavesCleared;
  } else {
    // A defeat keeps the waves the replay cleared; the next wave counts too when it was all but cleared.
    let waves = r.wavesCleared;
    if (claimedWaves > waves && waves < config.waves.length && sim.remainingShare(waves) <= SIEGE_REPLAY_TOLERANCE) waves += 1;
    report.wavesCleared = Math.min(claimedWaves, waves);
    report.gateHp = Math.min(Math.floor(report.gateHp || 0), r.gateHp);
  }
  report.ultimatesUsed = r.ultimatesUsed;
}

// Validates a client battle report against the server-issued session and battle rules.
// The client simulates combat; the server rejects impossible or premature results, and replays
// every Dynasty Siege (story, Daily, Practice, Endless) to decide its results (validateSiegeReplay).
function validateBattleReport(state: KingdomState, config: BattleConfig, report: BattleResultReport, nk?: nkruntime.Nakama): { victory: boolean; elapsed: number } {
  const f = ftueOf(state);
  const session = f.activeBattle;
  if (!session || session.sessionId !== report.sessionId || session.battleId !== config.battleId) {
    throw new Error('Battle session not found. Start the battle again.');
  }
  const now = nowSeconds();
  const elapsed = now - session.startedAt;
  if (elapsed > BATTLE_SESSION_TTL_SEC) {
    f.activeBattle = null;
    throw new Error('Battle session expired. Start the battle again.');
  }
  if (report.outcome !== 'victory' && report.outcome !== 'defeat') {
    throw new Error('outcome must be victory or defeat.');
  }
  const gateHp = Math.floor(report.gateHp || 0);
  if (gateHp < 0 || gateHp > config.gateMaxHp) {
    throw new Error('Invalid gate HP.');
  }
  const waves = Math.floor(report.wavesCleared || 0);
  if (waves < 0 || waves > config.waves.length) {
    throw new Error('Invalid waves cleared.');
  }
  if (config.kind === 'siege') validateSiegeReplay(config, session.seed, report, siegeLegacyReportsAllowed(nk, now));
  if (report.outcome === 'defeat') {
    return { victory: false, elapsed: elapsed };
  }
  if (elapsed < session.minDurationSec) {
    throw new Error('Battle result arrived too early to be valid.');
  }
  if (!report.bossDefeated) {
    throw new Error('Victory requires defeating the boss.');
  }
  if (config.winCondition === 'boss_defeated_gate_standing' && gateHp <= 0) {
    throw new Error('Victory requires the gate to stand.');
  }
  if (config.winCondition === 'final_wave_gate_standing' && (gateHp <= 0 || waves < config.waves.length)) {
    throw new Error('Victory requires stopping every wave while the gate stands.');
  }
  if (config.winCondition === 'commander_defeated_ally_alive' && !report.requiredAllyAlive) {
    throw new Error('Victory requires the courier to survive.');
  }
  return { victory: true, elapsed: elapsed };
}

// ---------------------------------------------------------------------------
// RPCs
// ---------------------------------------------------------------------------

const rpcGetObjective: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, {});
};

const rpcFtueIntroSeen: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state) return JSON.stringify({ introSeen: true, initialized: false });
  const f = ftueOf(state);
  if (!f.introSeen) {
    f.introSeen = true;
    saveKingdom(nk, ctx.userId, state);
  }
  return respond(state, { introSeen: true });
};

const rpcSiegeStart: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  const config = buildSiegeConfig(state);
  const session = startBattle(nk, state, config);
  ftueOf(state).siegeAttempts += 1;
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { session: session, config: config, rewardAvailable: !ftueOf(state).siegeRewardClaimed });
};

const rpcSiegeFinish: nkruntime.RpcFunction = function (ctx, logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: BattleResultReport & { requestId?: string } = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);

  const config = buildSiegeConfig(state);
  const check = validateBattleReport(state, config, req, nk);
  const f = ftueOf(state);
  f.activeBattle = null;

  let reward: { timber: number; food: number } | null = null;
  if (check.victory) {
    f.siegeVictory = true;
    if (!f.siegeRewardClaimed) {
      f.siegeRewardClaimed = true;
      state.resources.timber += SIEGE_FIRST_VICTORY_REWARD.timber;
      state.resources.food += SIEGE_FIRST_VICTORY_REWARD.food;
      state.might += 200;
      reward = { timber: SIEGE_FIRST_VICTORY_REWARD.timber, food: SIEGE_FIRST_VICTORY_REWARD.food };
    }
  }
  const result = {
    victory: check.victory,
    reward: reward,
    rewardAlreadyClaimed: check.victory && reward === null,
    attempts: f.siegeAttempts,
    elapsedSec: check.elapsed
  };
  if (check.victory) trackQuest(state, 'battle', 1);
  logRequest(state, req.requestId, 'siege_finish', result);
  saveKingdom(nk, ctx.userId as string, state);
  logger.info(`siege_finish ${ctx.userId} victory=${check.victory} reward=${reward ? 'granted' : 'none'}`);
  return respond(state, result);
};

const rpcRebuildStep: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { step?: string; requestId?: string } = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);

  const f = ftueOf(state);
  if (!f.siegeRewardClaimed) throw new Error('Win the Dynasty Siege first.');
  const step = REBUILD_STEPS.filter((s) => s.id === req.step)[0];
  if (!step) throw new Error('Invalid step. Use: castle_wall, farm, lumber_mill, barracks');
  if (f.rebuild[step.id]) throw new Error(step.label + ' is already done.');
  const expected = nextRebuildStep(state);
  if (!expected || expected.id !== step.id) {
    throw new Error('Follow the advisor: next step is ' + (expected ? expected.label : 'none') + '.');
  }
  if (state.resources.timber < step.timberCost) {
    throw new Error(`Not enough Timber. Need ${step.timberCost}.`);
  }

  state.resources.timber -= step.timberCost;
  f.rebuild[step.id] = true;
  for (let i = 0; i < step.buildings.length; i++) {
    const b = state.buildings[step.buildings[i]];
    if (b.level < 1) b.level = 1;
  }
  state.might += 50;
  const result = { step: step.id, charged: { timber: step.timberCost } };
  trackQuest(state, 'build', 1);
  logRequest(state, req.requestId, 'rebuild_step', result);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, result);
};

const rpcTrainFirstBatch: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { requestId?: string } = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);

  const f = ftueOf(state);
  if (!f.rebuild['barracks']) throw new Error('Open the Barracks first.');
  if (f.firstBatchOrdered) throw new Error('The first training order was already placed.');
  if (state.trainingQueue) throw new Error('Barracks is already training troops.');
  if (state.resources.food < FIRST_BATCH.foodCost) throw new Error(`Not enough Food. Need ${FIRST_BATCH.foodCost}.`);

  state.resources.food -= FIRST_BATCH.foodCost;
  f.firstBatchOrdered = true;
  const batchNow = nowSeconds();
  const finishAt = batchNow + startTimer(state, 'training', 'training', 'First Barracks order (30 troops)', FIRST_BATCH.durationSec, batchNow);
  state.trainingQueue = {
    troopType: 'infantry',
    amount: FIRST_BATCH.perType * 3,
    finishAt: finishAt,
    batch: { infantry: FIRST_BATCH.perType, ranged: FIRST_BATCH.perType, cavalry: FIRST_BATCH.perType, siege: 0 },
    firstBatch: true
  };
  const result = { finishAt: finishAt, charged: { food: FIRST_BATCH.foodCost } };
  trackQuest(state, 'train', FIRST_BATCH.perType * 3);
  logRequest(state, req.requestId, 'train_first_batch', result);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, result);
};

// Counter practice runs entirely with loaned squads on the client; the server only records completion.
const rpcPracticeComplete: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  const f = ftueOf(state);
  if (!f.firstBatchDelivered) throw new Error('Train your first troops first.');
  if (!f.practiceDone) {
    f.practiceDone = true;
  }
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { practiceDone: true });
};

const rpcCampaignStart: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { stageId?: string } = parsePayload(payload);
  const f = ftueOf(state);
  if (!f.firstBatchDelivered) throw new Error('Complete your first Barracks training to unlock Campaign Chapter 1.');
  const stageId = req.stageId || campaignStageIdFor(state.nation);
  if (!stageId || campaignStagesFor(state.nation).indexOf(stageId) < 0) {
    throw new Error('This stage is not available for your nation.');
  }
  if (!campaignStageUnlocked(state, stageId)) throw new Error('Clear the stage before this one first.');
  const config = buildCampaignConfig(state, stageId);
  const session = startBattle(nk, state, config);
  if (!f.campaign[stageId]) f.campaign[stageId] = { firstClear: false, dossier: false, attempts: 0, victories: 0 };
  f.campaign[stageId].attempts += 1;
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { session: session, config: config, progress: f.campaign[stageId] });
};

const rpcCampaignFinish: nkruntime.RpcFunction = function (ctx, logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: BattleResultReport & { requestId?: string; stageId?: string } = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);

  const f = ftueOf(state);
  const stageId = f.activeBattle ? f.activeBattle.battleId : '';
  if (!stageId || campaignStagesFor(state.nation).indexOf(stageId) < 0) {
    throw new Error('Battle session not found. Start the battle again.');
  }
  const config = buildCampaignConfig(state, stageId);
  const check = validateBattleReport(state, config, req, nk);
  f.activeBattle = null;
  const progress = f.campaign[stageId];

  const rewards: { heroExp: number; timber: number; food?: number; gold?: number; heritageDossier: boolean } = { heroExp: 0, timber: 0, heritageDossier: false };
  let heroProgress: any = null;
  const chapterDef = chapterStageDef(stageId);
  const stars = campaignStars(config, req, check.victory);
  if (stars > (progress.stars || 0)) progress.stars = stars;
  if (check.victory) {
    progress.victories += 1;
    const hero = starterHeroOf(state);
    if (progress.firstClear && chapterDef) {
      state.resources.timber += CAMPAIGN_REPLAY_REWARD.timber;
      rewards.timber = CAMPAIGN_REPLAY_REWARD.timber;
    }
    if (!progress.firstClear) {
      progress.firstClear = true;
      const first = chapterDef ? chapterDef.reward : { heroExp: CAMPAIGN_FIRST_CLEAR_REWARD.heroExp, timber: CAMPAIGN_FIRST_CLEAR_REWARD.timber, food: 0, gold: 0 };
      state.resources.timber += first.timber;
      state.resources.food += first.food;
      state.resources.gold += first.gold;
      rewards.timber = first.timber;
      if (first.food) rewards.food = first.food;
      if (first.gold) rewards.gold = first.gold;
      if (hero) {
        hero.exp = (hero.exp || 0) + first.heroExp;
        while ((hero.exp as number) >= heroExpToNext(hero.level) && hero.level < heroCapOf(hero)) {
          hero.exp = (hero.exp as number) - heroExpToNext(hero.level);
          hero.level += 1;
          state.might += 100;
        }
        rewards.heroExp = first.heroExp;
      }
      state.might += 150;
    }
    // Package 20: hero shards for the chosen campaign hero.
    // Chapter stages only: the guided opening's rewards stay as they were.
    if (chapterDef) (rewards as any).heroShards = grantCampaignShards(state, progress.victories === 1, nowSeconds());
    if (req.guardAlive && !progress.dossier && (!chapterDef || chapterDef.chapter === 1)) {
      progress.dossier = true;
      if (f.heritageDossiers.indexOf(stageId) === -1) f.heritageDossiers.push(stageId);
      rewards.heritageDossier = true;
    }
    if (hero) {
      heroProgress = { heroId: hero.heroId, level: hero.level, exp: hero.exp, expToNext: heroExpToNext(hero.level) };
    }
  }
  const result = {
    stageId: stageId,
    victory: check.victory,
    rewards: rewards,
    heroProgress: heroProgress,
    progress: progress,
    stars: stars,
    stages: campaignListView(state),
    elapsedSec: check.elapsed
  };
  if (check.victory) trackQuest(state, 'battle', 1);
  logRequest(state, req.requestId, 'campaign_finish', result);
  saveKingdom(nk, ctx.userId as string, state);
  logger.info(`campaign_finish ${ctx.userId} ${stageId} victory=${check.victory} exp=${rewards.heroExp} dossier=${rewards.heritageDossier}`);
  return respond(state, result);
};

// Local development only: enabled by running Nakama with --runtime.env COD_DEV_TOOLS=true.
// Used by the E2E suite to fund pre-Milestone-A systems for new accounts.
const rpcDevGrant: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req: { food?: number; timber?: number; stone?: number; ore?: number; gold?: number; troops?: number } = parsePayload(payload);
  state.resources.food += Math.max(0, Math.floor(req.food || 0));
  state.resources.timber += Math.max(0, Math.floor(req.timber || 0));
  state.resources.stone += Math.max(0, Math.floor(req.stone || 0));
  state.resources.ore += Math.max(0, Math.floor(req.ore || 0));
  state.resources.gold += Math.max(0, Math.floor(req.gold || 0));
  const devGems = Math.max(0, Math.floor((req as any).gems || 0));
  if (devGems) {
    state.resources.gems += devGems;
    econLog(state, 'gems', devGems, 'dev_grant', nowSeconds());
  }
  const t = Math.max(0, Math.floor(req.troops || 0));
  state.troops.infantry += t;
  state.troops.cavalry += t;
  state.troops.ranged += t;
  const items = (req as any).items;
  if (items && typeof items === 'object') {
    const add: { [id: string]: number } = {};
    for (const k in items) add[k] = Math.max(0, Math.floor(Number(items[k]) || 0));
    addItems(state, add);
  }
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { granted: true });
};
