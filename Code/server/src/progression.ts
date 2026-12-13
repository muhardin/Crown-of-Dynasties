// Package 22: research and combat progression.
//
//   * Research: four branches (Economy, Military, Monster Hunt, Siege & Wonder), 15 nodes. The first
//     node of each branch is open from the start; the rest need Academy levels and earlier nodes.
//     Research finishes on its own when its time is up (like construction, package 21).
//   * Troop tiers: Military research opens T2, T3 and T4 for Infantry, Ranged and Cavalry. A type
//     fights at its highest open tier (the Barracks retrains that type's garrison when a tier opens),
//     and training it costs more and takes longer at higher tiers.
//   * Specialists: Siege Engineers (Siege Workshop) add power to castle attacks; Tacticians (War
//     Pavilion) strengthen every troop type and speed construction and research.
//   * Lord Talents: three trees, points from Castle levels and research.
//   * Gear: rarity grades (Common to Mythic), combining four items into the next grade with hunt
//     materials, ring gear for building and research, and Builder / Research / War presets.
// Every bonus is applied where the game already computes it: troop power (hunts, PvP, rallies,
// Throne War), castle defense, hunt loot and wounds, production and the timer breakdown.

// ---------------------------------------------------------------- research tree

interface ResearchGate {
  academy: number;
  requires?: { id: string; level: number }[];
}

interface ResearchNode extends ResearchDefinition {
  summary: string;
  unit: string; // how bonusPerLevelPercent reads: "% Food and Timber production"
  gate: (level: number) => ResearchGate; // what level `level` needs
  foodCostPerLevel: number;
}

const TIER_ACADEMY = [1, 5, 10, 25]; // Tier 5 (package 44) also needs Castle 30
const TIER_DRILL = [2, 4, 6, 10];

function tierNode(id: string, type: string, name: string): ResearchNode {
  return {
    id: id, branch: 'military', name: name, maxLevel: 3, goldCostPerLevel: 1500, foodCostPerLevel: 4000, durationSecPerLevel: 60, bonusPerLevelPercent: 0,
    summary: `Opens Tier 2, 3 and 4 ${type}. Your whole ${type} garrison fights at the highest open tier.`, unit: 'tier',
    gate: (l) => ({ academy: TIER_ACADEMY[l - 1], requires: [{ id: 'res_infantry_atk', level: TIER_DRILL[l - 1] }] })
  };
}

const RESEARCH_TREE: ResearchNode[] = [
  // Economy
  { id: 'res_harvest', branch: 'economy', name: 'Nusantara Irrigation', maxLevel: 10, goldCostPerLevel: 150, foodCostPerLevel: 0, durationSecPerLevel: 5, bonusPerLevelPercent: 5,
    summary: 'Canals and terraces for richer fields.', unit: '% Food and Timber production', gate: () => ({ academy: 0 }) },
  { id: 'eco_masonry', branch: 'economy', name: 'Masonry', maxLevel: 10, goldCostPerLevel: 300, foodCostPerLevel: 600, durationSecPerLevel: 20, bonusPerLevelPercent: 3,
    summary: 'Better tools and trained builders.', unit: '% faster construction', gate: () => ({ academy: 1, requires: [{ id: 'res_harvest', level: 1 }] }) },
  { id: 'eco_scholarship', branch: 'economy', name: 'Scholarship', maxLevel: 10, goldCostPerLevel: 300, foodCostPerLevel: 600, durationSecPerLevel: 20, bonusPerLevelPercent: 3,
    summary: 'Scribes copy the great texts.', unit: '% faster research', gate: () => ({ academy: 1, requires: [{ id: 'res_harvest', level: 2 }] }) },
  { id: 'eco_stonecutting', branch: 'economy', name: 'Stonecutting', maxLevel: 10, goldCostPerLevel: 400, foodCostPerLevel: 800, durationSecPerLevel: 30, bonusPerLevelPercent: 5,
    summary: 'Deeper quarries and mines.', unit: '% Stone and Ore production', gate: () => ({ academy: 3, requires: [{ id: 'eco_masonry', level: 2 }] }) },
  // Military
  { id: 'res_infantry_atk', branch: 'military', name: 'Drill Yard', maxLevel: 10, goldCostPerLevel: 200, foodCostPerLevel: 0, durationSecPerLevel: 5, bonusPerLevelPercent: 2,
    summary: 'Daily drill for every soldier.', unit: '% troop attack (all types)', gate: () => ({ academy: 0 }) },
  { id: 'mil_shields', branch: 'military', name: 'Shield Craft', maxLevel: 10, goldCostPerLevel: 350, foodCostPerLevel: 700, durationSecPerLevel: 25, bonusPerLevelPercent: 3,
    summary: 'Layered rattan and bronze shields.', unit: '% castle garrison defense', gate: () => ({ academy: 1, requires: [{ id: 'res_infantry_atk', level: 1 }] }) },
  tierNode('mil_tier_infantry', 'Infantry', 'Infantry Tiers'),
  tierNode('mil_tier_ranged', 'Ranged', 'Ranged Tiers'),
  tierNode('mil_tier_cavalry', 'Cavalry', 'Cavalry Tiers'),
  // Monster Hunt
  { id: 'res_monster_dmg', branch: 'monster_hunt', name: 'Beast Slayer', maxLevel: 10, goldCostPerLevel: 180, foodCostPerLevel: 0, durationSecPerLevel: 5, bonusPerLevelPercent: 5,
    summary: 'Hunters learn each beast\'s weak spot.', unit: '% power against monsters', gate: () => ({ academy: 0 }) },
  { id: 'hunt_loot', branch: 'monster_hunt', name: 'Keen Eye', maxLevel: 10, goldCostPerLevel: 300, foodCostPerLevel: 500, durationSecPerLevel: 20, bonusPerLevelPercent: 10,
    summary: 'Nothing useful is left on the field.', unit: '% hunt Gold and Bronze Scrap', gate: () => ({ academy: 1, requires: [{ id: 'res_monster_dmg', level: 1 }] }) },
  { id: 'hunt_medic', branch: 'monster_hunt', name: 'Field Medicine', maxLevel: 10, goldCostPerLevel: 300, foodCostPerLevel: 500, durationSecPerLevel: 20, bonusPerLevelPercent: 5,
    summary: 'Healers march with the hunters.', unit: '% fewer troops wounded in hunts', gate: () => ({ academy: 2, requires: [{ id: 'res_monster_dmg', level: 2 }] }) },
  // Siege & Wonder
  { id: 'res_wonder_march', branch: 'siege', name: 'Imperial Siegecraft', maxLevel: 10, goldCostPerLevel: 220, foodCostPerLevel: 0, durationSecPerLevel: 5, bonusPerLevelPercent: 3,
    summary: 'Drills for storming the Central Wonder.', unit: '% power in Throne War marches', gate: () => ({ academy: 0 }) },
  { id: 'siege_walls', branch: 'siege', name: 'Fortification', maxLevel: 10, goldCostPerLevel: 350, foodCostPerLevel: 700, durationSecPerLevel: 25, bonusPerLevelPercent: 2,
    summary: 'Thicker walls and better gatehouses.', unit: '% Wall defense bonus', gate: () => ({ academy: 1, requires: [{ id: 'res_wonder_march', level: 1 }] }) },
  { id: 'siege_engineering', branch: 'siege', name: 'Siege Engineering', maxLevel: 10, goldCostPerLevel: 400, foodCostPerLevel: 800, durationSecPerLevel: 30, bonusPerLevelPercent: 10,
    summary: 'Stronger rams and catapults for your Siege Engineers.', unit: '% Siege Engineer effect', gate: () => ({ academy: 2, requires: [{ id: 'siege_walls', level: 1 }] }) }
];

function researchNode(id: string): ResearchNode | null {
  return RESEARCH_TREE.filter((r) => r.id === id)[0] || null;
}

function researchLevel(state: KingdomState, id: string): number {
  return state.research ? state.research[id] || 0 : 0;
}

// Total bonus of a node (level x bonus per level).
function researchPercent(state: KingdomState, id: string): number {
  const n = researchNode(id);
  return n ? n.bonusPerLevelPercent * researchLevel(state, id) : 0;
}

// Level 1 is quick; each level after takes 2.2 times longer, at most a day. Troop tiers take 2, 8 and
// 24 hours. Approved 2026-12-12 (balance_proposal.md).
const RESEARCH_TIME_GROWTH = 2.2;
const RESEARCH_MAX_SEC = 24 * 3600;
const TIER_RESEARCH_SEC = [2 * 3600, 8 * 3600, RESEARCH_MAX_SEC];

function researchSeconds(n: ResearchNode, level: number): number {
  if (n.unit === 'tier') return TIER_RESEARCH_SEC[Math.min(level, TIER_RESEARCH_SEC.length) - 1];
  return Math.min(RESEARCH_MAX_SEC, Math.round(n.durationSecPerLevel * Math.pow(RESEARCH_TIME_GROWTH, level - 1)));
}

function researchCost(n: ResearchNode, level: number): { gold: number; food: number } {
  return { gold: n.goldCostPerLevel * level, food: n.foodCostPerLevel * level };
}

function academyLevel(state: KingdomState): number {
  const a = (state.buildings as any).academy;
  return a ? a.level : 0;
}

function researchBlockReason(state: KingdomState, n: ResearchNode): string {
  const level = researchLevel(state, n.id);
  if (state.ftue && !state.ftue.firstBatchDelivered) return 'Finish the opening first.';
  if (level >= researchMaxLevelOf(state, n)) return n.unit === 'tier' && level === 3 && expansionOn(state, 't5') ? 'Tier 5 needs Castle Lv.30.' : 'Already at the maximum level.';
  const g = n.gate(level + 1);
  if (academyLevel(state) < g.academy) return `Needs the Academy at Lv.${g.academy}.`;
  const reqs = g.requires || [];
  for (let i = 0; i < reqs.length; i++) {
    if (researchLevel(state, reqs[i].id) < reqs[i].level) {
      const r = researchNode(reqs[i].id);
      return `Needs ${r ? r.name : reqs[i].id} Lv.${reqs[i].level}.`;
    }
  }
  if (state.activeResearch) return 'The Academy is already researching.';
  const cost = researchCost(n, level + 1);
  if (state.resources.gold < cost.gold || state.resources.food < cost.food) {
    return `Not enough resources. Needs ${cost.gold.toLocaleString()} Gold${cost.food ? ' and ' + cost.food.toLocaleString() + ' Food' : ''}.`;
  }
  return '';
}

// Completes research whose time is up. Returns the node id that completed, if any.
function settleResearch(state: KingdomState, now: number): string | null {
  const ar = state.activeResearch;
  if (!ar || ar.finishAt > now) return null;
  finishResearch(state);
  return ar.researchId;
}

function finishResearch(state: KingdomState): number {
  const ar = state.activeResearch as { researchId: string; finishAt: number };
  const map: { [id: string]: number } = {};
  for (const k in state.research) map[k] = state.research[k];
  map[ar.researchId] = (map[ar.researchId] || 0) + 1;
  state.research = map;
  state.activeResearch = null;
  const n = researchNode(ar.researchId);
  state.might += n && n.unit === 'tier' ? 1500 : 300;
  refreshTalentPoints(state);
  return map[ar.researchId];
}

function researchView(state: KingdomState, now: number) {
  const branches = [
    { id: 'economy', name: 'Economy' },
    { id: 'military', name: 'Military' },
    { id: 'monster_hunt', name: 'Monster Hunt' },
    { id: 'siege', name: 'Siege & Wonder' }
  ];
  const ar = state.activeResearch;
  return {
    academy: academyLevel(state),
    active: ar ? { researchId: ar.researchId, name: (researchNode(ar.researchId) || { name: ar.researchId }).name, finishAt: ar.finishAt, secondsLeft: Math.max(0, ar.finishAt - now) } : null,
    branches: branches.map((b) => ({
      id: b.id, name: b.name,
      nodes: RESEARCH_TREE.filter((n) => n.branch === b.id).map((n) => {
        const level = researchLevel(state, n.id);
        const nMax = researchMaxLevelOf(state, n);
        const next = Math.min(nMax, level + 1);
        const g = n.gate(next);
        const reason = researchBlockReason(state, n);
        const cost = researchCost(n, next);
        const reqText = (g.academy > 0 ? [`Academy Lv.${g.academy}`] : []).concat((g.requires || []).map((r) => `${(researchNode(r.id) as ResearchNode).name} Lv.${r.level}`));
        return {
          id: n.id, name: n.name, summary: n.summary, level: level, maxLevel: nMax,
          effectNow: researchEffectText(n, level), effectNext: level < nMax ? researchEffectText(n, level + 1) : '',
          requirement: reqText.join(' · '), cost: { gold: cost.gold, food: cost.food }, seconds: timerBreakdown(state, 'research', researchSeconds(n, next)).reducedSeconds,
          canResearch: reason === '', reason: reason, researching: !!(ar && ar.researchId === n.id),
          locked: level === 0 && (academyLevel(state) < g.academy || (g.requires || []).some((r) => researchLevel(state, r.id) < r.level))
        };
      })
    })),
    tiers: { infantry: troopTier(state, 'infantry'), ranged: troopTier(state, 'ranged'), cavalry: troopTier(state, 'cavalry') }
  };
}

function researchEffectText(n: ResearchNode, level: number): string {
  if (n.unit === 'tier') return level === 0 ? 'Tier 1' : `Tier ${level + 1} open`;
  return level === 0 ? 'No bonus yet' : `+${n.bonusPerLevelPercent * level}${n.unit}`;
}

// ---------------------------------------------------------------- troop tiers

const TIER_POWER = [1, 1.4, 1.9, 2.5, 3.2];
const TIER_COST = [1, 1.6, 2.4, 3.4, 4.6];
const TIER_TIME = [1, 1.3, 1.6, 2, 2.5];

function troopTier(state: KingdomState, type: string): number {
  return 1 + Math.min(4, researchLevel(state, 'mil_tier_' + type));
}

function tierMults(state: KingdomState): { infantry: number; ranged: number; cavalry: number } {
  return {
    infantry: TIER_POWER[troopTier(state, 'infantry') - 1],
    ranged: TIER_POWER[troopTier(state, 'ranged') - 1],
    cavalry: TIER_POWER[troopTier(state, 'cavalry') - 1]
  };
}

// ---------------------------------------------------------------- specialists

const SPECIALISTS: { [kind: string]: { name: string; building: string; buildingName: string; food: number; timber: number; gold: number; secPerUnit: number } } = {
  siege: { name: 'Siege Engineers', building: 'siegeWorkshop', buildingName: 'Siege Workshop', food: 30, timber: 40, gold: 10, secPerUnit: 0.2 },
  support: { name: 'Tacticians', building: 'warPavilion', buildingName: 'War Pavilion', food: 40, timber: 20, gold: 20, secPerUnit: 0.25 }
};
const SIEGE_PERCENT_PER_10 = 1; // castle-attack power per 10 Siege Engineers
const SIEGE_PERCENT_CAP = 30;
const SUPPORT_POWER_PER_20 = 1; // troop power per 20 Tacticians
const SUPPORT_POWER_CAP = 10;
const SUPPORT_SPEED_PER_40 = 1; // construction and research speed per 40 Tacticians
const SUPPORT_SPEED_CAP = 10;

function specialistCount(state: KingdomState, kind: string): number {
  return kind === 'siege' ? state.troops.siege || 0 : (state.troops as any).support || 0;
}

// Castle attacks only: Siege Engineers batter walls and gates.
function siegeAttackPercent(state: KingdomState): number {
  const n = specialistCount(state, 'siege');
  const raw = Math.floor(n / 10) * SIEGE_PERCENT_PER_10 * (1 + researchPercent(state, 'siege_engineering') / 100);
  return Math.min(SIEGE_PERCENT_CAP, Math.round(raw));
}

function supportPowerPercent(state: KingdomState): number {
  return Math.min(SUPPORT_POWER_CAP, Math.floor(specialistCount(state, 'support') / 20) * SUPPORT_POWER_PER_20);
}

function supportSpeedPercent(state: KingdomState): number {
  return Math.min(SUPPORT_SPEED_CAP, Math.floor(specialistCount(state, 'support') / 40) * SUPPORT_SPEED_PER_40);
}

function settleSpecialists(state: KingdomState, now: number): boolean {
  const q = (state as any).specialistQueue as { kind: string; amount: number; finishAt: number } | null;
  if (!q || q.finishAt > now) return false;
  const troops: any = { infantry: state.troops.infantry, ranged: state.troops.ranged, cavalry: state.troops.cavalry, siege: state.troops.siege || 0, support: (state.troops as any).support || 0 };
  troops[q.kind] += q.amount;
  state.troops = troops;
  (state as any).specialistQueue = null;
  state.might += q.amount * 4;
  return true;
}

// ---------------------------------------------------------------- Lord Talents

interface TalentDef {
  key: string;
  tree: 'war' | 'economy' | 'hunt';
  name: string;
  maxLevel: number;
  perLevel: number;
  unit: string;
  requires?: { key: string; level: number };
}

const LORD_TALENTS: TalentDef[] = [
  { key: 'war_attack', tree: 'war', name: 'Warlord', maxLevel: 5, perLevel: 2, unit: '% troop attack' },
  { key: 'war_defense', tree: 'war', name: 'Bulwark', maxLevel: 5, perLevel: 3, unit: '% castle garrison defense', requires: { key: 'war_attack', level: 2 } },
  { key: 'econ_construction', tree: 'economy', name: 'Master Builder', maxLevel: 5, perLevel: 3, unit: '% faster construction' },
  { key: 'econ_research', tree: 'economy', name: 'Patron of Scholars', maxLevel: 5, perLevel: 3, unit: '% faster research', requires: { key: 'econ_construction', level: 2 } },
  { key: 'econ_gathering', tree: 'economy', name: 'Steward', maxLevel: 5, perLevel: 4, unit: '% Food and Timber production' },
  { key: 'hunt_power', tree: 'hunt', name: 'Beastmaster', maxLevel: 5, perLevel: 4, unit: '% power against monsters' },
  { key: 'hunt_loot', tree: 'hunt', name: 'Trophy Hunter', maxLevel: 5, perLevel: 8, unit: '% hunt Gold and Bronze Scrap', requires: { key: 'hunt_power', level: 2 } }
];
const TALENT_START_POINTS = 5;
const TALENT_RESET_GOLD = 1000;

function talentLevel(state: KingdomState, key: string): number {
  return state.talents ? (state.talents as any)[key] || 0 : 0;
}

function talentPercent(state: KingdomState, key: string): number {
  const d = LORD_TALENTS.filter((t) => t.key === key)[0];
  return d ? d.perLevel * talentLevel(state, key) : 0;
}

function researchTotal(state: KingdomState): number {
  let n = 0;
  for (const k in state.research || {}) n += state.research[k];
  return n;
}

// Points come from the Castle (1 a level above 1) and research (1 per 5 levels finished).
function talentPointsEarned(state: KingdomState): number {
  return TALENT_START_POINTS + Math.max(0, state.buildings.castle.level - 1) + Math.floor(researchTotal(state) / 5);
}

function talentPointsSpent(state: KingdomState): number {
  let n = 0;
  for (let i = 0; i < LORD_TALENTS.length; i++) n += talentLevel(state, LORD_TALENTS[i].key);
  return n;
}

function refreshTalentPoints(state: KingdomState): void {
  state.talentPoints = Math.max(0, talentPointsEarned(state) - talentPointsSpent(state));
}

function talentsView(state: KingdomState) {
  refreshTalentPoints(state);
  return {
    points: state.talentPoints,
    earned: talentPointsEarned(state),
    resetGold: TALENT_RESET_GOLD,
    talents: LORD_TALENTS.map((t) => {
      const level = talentLevel(state, t.key);
      let reason = '';
      if (level >= t.maxLevel) reason = 'Already at the maximum level.';
      else if (t.requires && talentLevel(state, t.requires.key) < t.requires.level) {
        const r = LORD_TALENTS.filter((x) => x.key === (t.requires as any).key)[0];
        reason = `Needs ${r.name} Lv.${t.requires.level}.`;
      } else if (state.talentPoints <= 0) reason = 'No talent points left. Raise the Castle or finish research for more.';
      return {
        key: t.key, tree: t.tree, name: t.name, level: level, maxLevel: t.maxLevel,
        effectNow: level > 0 ? `+${t.perLevel * level}${t.unit}` : 'No bonus yet', effectNext: level < t.maxLevel ? `+${t.perLevel * (level + 1)}${t.unit}` : '',
        canUpgrade: reason === '', reason: reason
      };
    })
  };
}

// ---------------------------------------------------------------- gear rarity, crafting and presets

const GEAR_RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
const GEAR_RARITY_NAMES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'];
const GEAR_RARITY_MULT = [1, 1.5, 2, 3, 4.5, 6];
const GEAR_COMBINE_FORGE = [0, 1, 3, 6, 10, 15]; // Forge level to make each grade
const GEAR_COMBINE_SCRAP = [0, 10, 25, 50, 100, 200];
const GEAR_COMBINE_GOLD = [0, 500, 1500, 4000, 10000, 25000];
const GEAR_PRESETS = ['war', 'builder', 'research'];

function rarityIndex(item: GearItem): number {
  const i = GEAR_RARITIES.indexOf((item as any).rarity || 'common');
  return i < 0 ? 0 : i;
}

function gearStat(item: GearItem): { stat: string; percent: number } {
  const r = FORGE_RECIPES.filter((x) => x.id === item.recipeId)[0];
  if (!r) return { stat: 'attack', percent: 0 };
  const stat = (r as any).stat || 'attack';
  const base = stat === 'attack' ? r.attackPercent : (r as any).statPercent || 0;
  return { stat: stat, percent: Math.round(base * GEAR_RARITY_MULT[rarityIndex(item)]) };
}

// Bonus of one stat from the gear a hero wears.
function heroGearPercent(state: KingdomState, heroId: string, stat: string): number {
  let pct = 0;
  const items = state.gearItems || [];
  for (let i = 0; i < items.length; i++) {
    if (items[i].heroId !== heroId) continue;
    const s = gearStat(items[i]);
    if (s.stat === stat) pct += s.percent;
  }
  return pct;
}

// Building and research gear count while worn by the lead hero.
function leadGearPercent(state: KingdomState, stat: string): number {
  const h = starterHeroOf(state);
  return h ? heroGearPercent(state, h.heroId, stat) : 0;
}

function copyGear(list: GearItem[]): GearItem[] {
  return list.map((g) => ({ uid: g.uid, recipeId: g.recipeId, heroId: g.heroId, rarity: (g as any).rarity || 'common' } as any));
}

function gearView(state: KingdomState) {
  const presets = ((state as any).gearPresets || {}) as { [name: string]: { heroId: string; uids: string[] } };
  return {
    forge: (state.buildings as any).forge ? (state.buildings as any).forge.level : 0,
    rarities: GEAR_RARITY_NAMES.map((name, i) => ({ id: GEAR_RARITIES[i], name: name, multiplier: GEAR_RARITY_MULT[i], forge: GEAR_COMBINE_FORGE[i], scrap: GEAR_COMBINE_SCRAP[i], gold: GEAR_COMBINE_GOLD[i] })),
    items: (state.gearItems || []).map((g) => {
      const r = FORGE_RECIPES.filter((x) => x.id === g.recipeId)[0];
      const s = gearStat(g);
      return { uid: g.uid, recipeId: g.recipeId, name: r ? r.name : g.recipeId, slot: r ? r.slot : '', rarity: GEAR_RARITIES[rarityIndex(g)], rarityName: GEAR_RARITY_NAMES[rarityIndex(g)], stat: s.stat, percent: s.percent, heroId: g.heroId };
    }),
    presets: GEAR_PRESETS.map((p) => ({ name: p, saved: !!presets[p], heroId: presets[p] ? presets[p].heroId : '', count: presets[p] ? presets[p].uids.length : 0 }))
  };
}

// ---------------------------------------------------------------- the progression view

function progressionView(state: KingdomState, now: number) {
  return {
    research: researchView(state, now),
    talents: talentsView(state),
    specialists: ['siege', 'support'].map((k) => {
      const s = SPECIALISTS[k];
      const b = (state.buildings as any)[s.building];
      const level = b ? b.level : 0;
      const q = (state as any).specialistQueue;
      return {
        kind: k, name: s.name, building: s.buildingName, buildingLevel: level, count: specialistCount(state, k),
        cost: { food: s.food, timber: s.timber, gold: s.gold }, capacity: level * 50,
        effect: k === 'siege' ? `+${siegeAttackPercent(state)}% power in castle attacks (1% per 10, up to ${SIEGE_PERCENT_CAP}%)`
          : `+${supportPowerPercent(state)}% troop power, ${supportSpeedPercent(state)}% faster construction and research`,
        training: q && q.kind === k ? { amount: q.amount, finishAt: q.finishAt } : null
      };
    }),
    tiers: [
      { type: 'infantry', tier: troopTier(state, 'infantry'), power: TIER_POWER[troopTier(state, 'infantry') - 1], cost: TIER_COST[troopTier(state, 'infantry') - 1] },
      { type: 'ranged', tier: troopTier(state, 'ranged'), power: TIER_POWER[troopTier(state, 'ranged') - 1], cost: TIER_COST[troopTier(state, 'ranged') - 1] },
      { type: 'cavalry', tier: troopTier(state, 'cavalry'), power: TIER_POWER[troopTier(state, 'cavalry') - 1], cost: TIER_COST[troopTier(state, 'cavalry') - 1] }
    ],
    gear: gearView(state)
  };
}

function settleProgression(state: KingdomState, now: number): string | null {
  settleSpecialists(state, now);
  return settleResearch(state, now);
}

// ---------------------------------------------------------------- RPCs

const rpcProgressionView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const completed = settleProgression(state, now);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { progression: progressionView(state, now), completedResearch: completed });
};

const rpcResearchStart: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { researchId?: string; requestId?: string } = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  settleProgression(state, now);
  const n = researchNode(req.researchId || '');
  if (!n) throw new Error('Unknown research.');
  const reason = researchBlockReason(state, n);
  if (reason) throw new Error(reason);
  const level = researchLevel(state, n.id) + 1;
  const cost = researchCost(n, level);
  state.resources.gold -= cost.gold;
  state.resources.food -= cost.food;
  const finishAt = now + startTimer(state, 'research', 'research', `${n.name} Lv.${level}`, researchSeconds(n, level), now);
  state.activeResearch = { researchId: n.id, finishAt: finishAt };
  trackQuest(state, 'research', 1);
  const result = { researchId: n.id, level: level, finishAt: finishAt, charged: cost };
  logRequest(state, req.requestId, 'research_start', result);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { started: result, progression: progressionView(state, now) });
};

const rpcTalentUpgrade: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { talent?: string } = parsePayload(payload);
  const view = talentsView(state);
  const t = view.talents.filter((x) => x.key === req.talent)[0];
  if (!t) throw new Error('Unknown talent.');
  if (!t.canUpgrade) throw new Error(t.reason);
  const map: any = {};
  for (const k in state.talents) map[k] = (state.talents as any)[k];
  map[t.key] = (map[t.key] || 0) + 1;
  state.talents = map;
  refreshTalentPoints(state);
  state.might += 100;
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { talent: t.key, level: map[t.key], talents: talentsView(state) });
};

const rpcTalentReset: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  if (talentPointsSpent(state) === 0) throw new Error('No talent points are spent.');
  if (state.resources.gold < TALENT_RESET_GOLD) throw new Error(`Resetting talents costs ${TALENT_RESET_GOLD.toLocaleString()} Gold.`);
  state.resources.gold -= TALENT_RESET_GOLD;
  const map: any = {};
  for (let i = 0; i < LORD_TALENTS.length; i++) map[LORD_TALENTS[i].key] = 0;
  state.might -= 100 * talentPointsSpent(state);
  state.talents = map;
  refreshTalentPoints(state);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { talents: talentsView(state) });
};

const rpcSpecialistTrain: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { kind?: string; amount?: number; requestId?: string } = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  settleProgression(state, now);
  const s = SPECIALISTS[req.kind || ''];
  if (!s) throw new Error('Choose siege or support.');
  const b = (state.buildings as any)[s.building];
  const level = b ? b.level : 0;
  if (level < 1) throw new Error(`Build the ${s.buildingName} first.`);
  if ((state as any).specialistQueue) throw new Error(`The ${s.buildingName} is already training.`);
  const amount = Math.floor(req.amount || 0);
  const room = level * 50 - specialistCount(state, req.kind as string);
  if (amount < 1) throw new Error('Train at least one.');
  if (amount > room) throw new Error(`${s.buildingName} Lv.${level} holds ${level * 50} ${s.name}; room for ${Math.max(0, room)} more.`);
  const cost = { food: s.food * amount, timber: s.timber * amount, gold: s.gold * amount };
  if (state.resources.food < cost.food || state.resources.timber < cost.timber || state.resources.gold < cost.gold) {
    throw new Error(`Not enough resources. Needs ${cost.food} Food, ${cost.timber} Timber and ${cost.gold} Gold.`);
  }
  state.resources.food -= cost.food;
  state.resources.timber -= cost.timber;
  state.resources.gold -= cost.gold;
  const sec = startTimer(state, 'specialists', 'training', `${amount} ${s.name}`, Math.max(1, Math.ceil(amount * s.secPerUnit)), now);
  (state as any).specialistQueue = { kind: req.kind, amount: amount, finishAt: now + sec };
  trackQuest(state, 'train', amount);
  const result = { kind: req.kind, amount: amount, finishAt: now + sec, charged: cost };
  logRequest(state, req.requestId, 'specialist_train', result);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { training: result, progression: progressionView(state, now) });
};

// Four unequipped items of the same recipe and grade, plus Bronze Scrap and Gold, make one of the next grade.
const rpcGearCombine: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { uids?: string[]; requestId?: string } = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const uids = req.uids || [];
  if (uids.length !== 4 || uids.filter((u, i) => uids.indexOf(u) === i).length !== 4) throw new Error('Choose four different items.');
  const list = copyGear(state.gearItems || []);
  const picked = uids.map((u) => list.filter((g) => g.uid === u)[0]);
  if (picked.some((g) => !g)) throw new Error('You do not own all of those items.');
  if (picked.some((g) => g.heroId)) throw new Error('Unequip the items first.');
  const recipeId = picked[0].recipeId;
  const grade = rarityIndex(picked[0]);
  if (picked.some((g) => g.recipeId !== recipeId || rarityIndex(g) !== grade)) throw new Error('All four items must be the same gear of the same grade.');
  if (grade >= GEAR_RARITIES.length - 1) throw new Error('Mythic is the highest grade.');
  const next = grade + 1;
  const forge = (state.buildings as any).forge ? (state.buildings as any).forge.level : 0;
  if (forge < GEAR_COMBINE_FORGE[next]) throw new Error(`${GEAR_RARITY_NAMES[next]} gear needs the Forge at Lv.${GEAR_COMBINE_FORGE[next]}.`);
  const inv = state.inventory || {};
  if ((inv['bronze_scrap'] || 0) < GEAR_COMBINE_SCRAP[next] || state.resources.gold < GEAR_COMBINE_GOLD[next]) {
    throw new Error(`Combining into ${GEAR_RARITY_NAMES[next]} needs ${GEAR_COMBINE_SCRAP[next]} Bronze Scrap and ${GEAR_COMBINE_GOLD[next].toLocaleString()} Gold.`);
  }
  addItems(state, { bronze_scrap: -GEAR_COMBINE_SCRAP[next] });
  state.resources.gold -= GEAR_COMBINE_GOLD[next];
  const made: any = { uid: nk.uuidv4(), recipeId: recipeId, heroId: null, rarity: GEAR_RARITIES[next] };
  state.gearItems = list.filter((g) => uids.indexOf(g.uid) < 0).concat([made]);
  state.might += 200 * next;
  trackQuest(state, 'forge', 1);
  const s = gearStat(made);
  const result = { made: { uid: made.uid, recipeId: recipeId, rarity: made.rarity, rarityName: GEAR_RARITY_NAMES[next], percent: s.percent, stat: s.stat } };
  logRequest(state, req.requestId, 'gear_combine', result);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { made: result.made, gear: gearView(state) });
};

const rpcGearPresetSave: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { name?: string; heroId?: string } = parsePayload(payload);
  if (GEAR_PRESETS.indexOf(req.name || '') < 0) throw new Error('Presets are war, builder and research.');
  const heroId = req.heroId || (starterHeroOf(state) || { heroId: '' }).heroId;
  if (!state.unlockedHeroes.some((h) => h.heroId === heroId)) throw new Error('Unknown hero.');
  const uids = (state.gearItems || []).filter((g) => g.heroId === heroId).map((g) => g.uid);
  if (uids.length === 0) throw new Error('This hero wears no gear to save.');
  const presets: any = {};
  const cur = (state as any).gearPresets || {};
  for (const k in cur) presets[k] = cur[k];
  presets[req.name as string] = { heroId: heroId, uids: uids };
  (state as any).gearPresets = presets;
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { gear: gearView(state) });
};

// One tap: equip the saved items (each replaces whatever is in its slot).
const rpcGearPresetApply: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { name?: string } = parsePayload(payload);
  const p = ((state as any).gearPresets || {})[req.name || ''] as { heroId: string; uids: string[] } | undefined;
  if (!p) throw new Error('That preset is not saved yet.');
  const owned = (state.gearItems || []).map((g) => g.uid);
  let applied = 0;
  const missing: number = p.uids.filter((u) => owned.indexOf(u) < 0).length;
  for (let i = 0; i < p.uids.length; i++) {
    if (owned.indexOf(p.uids[i]) < 0) continue; // combined or gone
    setGearOwner(state, p.uids[i], p.heroId);
    applied++;
  }
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { applied: applied, missing: missing, gear: gearView(state) });
};

// Local dev: finish research and specialist training now, or set research levels.
const rpcDevProgression: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req: { finish?: boolean; research?: { [id: string]: number }; gear?: { recipeId: string; rarity?: string; count?: number } } = parsePayload(payload);
  const now = nowSeconds();
  if (req.finish) {
    if (state.activeResearch) state.activeResearch = { researchId: state.activeResearch.researchId, finishAt: now };
    const q = (state as any).specialistQueue;
    if (q) (state as any).specialistQueue = { kind: q.kind, amount: q.amount, finishAt: now };
  }
  if (req.research) {
    const map: { [id: string]: number } = {};
    for (const k in state.research) map[k] = state.research[k];
    for (const k in req.research) if (researchNode(k)) map[k] = Math.max(0, Math.min((researchNode(k) as ResearchNode).maxLevel, Math.floor(req.research[k])));
    state.research = map;
  }
  if (req.gear) {
    const list = copyGear(state.gearItems || []);
    for (let i = 0; i < (req.gear.count || 1); i++) list.push({ uid: nk.uuidv4(), recipeId: req.gear.recipeId, heroId: null, rarity: req.gear.rarity || 'common' } as any);
    state.gearItems = list;
  }
  settleProgression(state, now);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { progression: progressionView(state, now) });
};
