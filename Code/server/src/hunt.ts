// Milestone B — package 10 (Monster Hunt and Forge).
//
// Monsters sit on map cells that have no resource tile. A hunt is a march (same slots, routes,
// reservation and recall as gathering, package 09). The fight is resolved from the troops and the
// leading hero when the march is dispatched, applied when the march returns home: loot goes to the
// inventory, wounded troops go to the Hospital instead of the garrison. The first victory always
// carries a Forge Token, which (with the Bronze Scraps from the same hunt) forges a Bronze Bracer.
// Everything a reconnect needs — loot, wounds, healing and equipped gear — is in the kingdom object.

const MONSTER_NAMES = ['Jungle Boar', 'Estuary Crocodile', 'Sun Bear Matriarch', 'Pirate Raiders', 'Komodo Warlord', 'Swamp Naga'];
const MONSTER_POWER = [600, 1300, 4000, 12000, 35000, 100000]; // approved 2026-12-12
const MONSTER_GOLD = [150, 300, 750, 1800, 4000, 9000];
const MONSTER_CELL_PERCENT = 16; // of the cells without a resource tile
const TROOP_POWER: { [t: string]: number } = { infantry: 30, ranged: 30, cavalry: 35 };
const HUNT_TOKEN_CHANCE = 20; // percent, after the guaranteed first token
const HEAL_SEC_PER_TROOP = 3; // at Hospital level 1; each level heals faster
const HEAL_FOOD_PER_TROOP = 4;

interface HuntLoot {
  gold: number;
  bronze_scrap: number;
  forge_token: number;
}

interface HuntResult {
  monster: string;
  level: number;
  power: number;
  monsterPower: number;
  victory: boolean;
  wounded: MarchTroops;
  loot: HuntLoot;
  guaranteedToken?: boolean;
  factors?: HuntFactors; // package 17: what decided the fight
}

// The conditions a fight is decided under, recorded so a report can be explained and replayed.
interface HuntConditions {
  heroId: string;
  heroName: string;
  heroLevel: number;
  heroPercent: number;
  gearPercent: number;
  // Package 20: the lead hero's army passive, by troop type (optional, as below).
  heroTypePercents?: { infantry: number; ranged: number; cavalry: number };
  // Package 22 (optional so older saved conditions still replay):
  tiers?: { infantry: number; ranged: number; cavalry: number };
  researchPercent?: number;
  talentPercent?: number;
  supportPercent?: number;
  huntPercent?: number;
  lootPercent?: number;
  medicPercent?: number;
  // Terrain of the fight (terrain.ts); absent in fights saved before terrain existed.
  terrain?: string;
  terrainPercents?: { infantry: number; ranged: number; cavalry: number };
}

interface HuntFactors extends HuntConditions {
  troops: MarchTroops;
  troopPower: MarchTroops; // power contributed by each type (count x power per troop)
  basePower: number;
  bonusPercent: number;
  power: number;
  monsterPower: number;
  ratio: number;
  woundPercent: number;
}

interface GearItem {
  uid: string;
  recipeId: string;
  heroId: string | null;
  rarity?: string; // package 22: common .. mythic (missing = common)
}

interface ForgeRecipe {
  id: string;
  name: string;
  slot: string;
  items: { [itemId: string]: number };
  gold: number;
  attackPercent: number;
  description: string;
  stat?: 'attack' | 'construction' | 'research'; // package 22; missing = attack
  statPercent?: number; // for construction and research gear
  forge?: number; // Forge level needed to craft
  pattern?: boolean; // locked until a Forge Pattern Voucher opens it (items_final.ts)
}

const FORGE_RECIPES: ForgeRecipe[] = [
  {
    id: 'bronze_bracer',
    name: 'Bronze Bracer',
    slot: 'bracer',
    items: { forge_token: 1, bronze_scrap: 5 },
    gold: 300,
    attackPercent: 5,
    description: '+5% attack for marches led by the hero who wears it.'
  },
  // Package 22: ring gear for the War, Builder and Research presets.
  { id: 'war_seal', name: 'War Seal', slot: 'ring', items: { bronze_scrap: 10 }, gold: 400, attackPercent: 3, forge: 1,
    description: '+3% attack for marches led by the hero who wears it.' },
  { id: 'architect_signet', name: "Architect's Signet", slot: 'ring', items: { bronze_scrap: 10 }, gold: 400, attackPercent: 0, stat: 'construction', statPercent: 4, forge: 1,
    description: '4% faster construction while your lead hero wears it.' },
  { id: 'scholar_signet', name: "Scholar's Signet", slot: 'ring', items: { bronze_scrap: 10 }, gold: 400, attackPercent: 0, stat: 'research', statPercent: 4, forge: 1,
    description: '4% faster research while your lead hero wears it.' },
  // Patterns: the same strength as the open gear, for the bracer slot (a choice, not more power).
  { id: 'mason_bracer', name: "Mason's Bracer", slot: 'bracer', items: { forge_token: 1, bronze_scrap: 8 }, gold: 500, attackPercent: 0, stat: 'construction', statPercent: 3, forge: 1, pattern: true,
    description: '3% faster construction while your lead hero wears it.' },
  { id: 'sage_bracer', name: "Sage's Bracer", slot: 'bracer', items: { forge_token: 1, bronze_scrap: 8 }, gold: 500, attackPercent: 0, stat: 'research', statPercent: 3, forge: 1, pattern: true,
    description: '3% faster research while your lead hero wears it.' }
];

const ITEM_NAMES: { [id: string]: string } = {
  forge_token: 'Forge Token',
  bronze_scrap: 'Bronze Scrap'
};

function itemName(id: string): string {
  if (ITEM_NAMES[id]) return ITEM_NAMES[id];
  if (id === 'guild_merit') return 'Guild Merit';
  if (id.indexOf('shard_') === 0) {
    const h = ALL_HEROES.filter((x) => x.id === id.slice(6))[0];
    if (h) return `${h.name} Shard`;
  }
  const def = ITEM_CATALOG.filter((i) => i.id === id)[0];
  if (def) return def.name;
  const inv = INVENTORY_DEFS.filter((i) => i.id === id)[0]; // bag items such as the Banner Scroll
  return inv ? inv.name : id;
}

function monsterPower(level: number): number {
  return MONSTER_POWER[Math.max(1, Math.min(MONSTER_POWER.length, level)) - 1];
}

function monsterForCell(cx: number, cy: number): MapTileDef | null {
  if (hash2(cx, cy, 29) % 100 >= MONSTER_CELL_PERCENT) return null;
  const x = cx * CELL + 2 + (hash2(cx, cy, 31) % (CELL - 4));
  const y = cy * CELL + 2 + (hash2(cx, cy, 37) % (CELL - 4));
  const ring = ringOf({ x: x, y: y });
  if (ring < 1) return null;
  const r = distance({ x: x, y: y }, { x: MAP_CENTER, y: MAP_CENTER });
  if (Math.abs(r - 90) < 4 || Math.abs(r - 180) < 4) return null;
  const base = ring === 3 ? 1 : ring === 2 ? 3 : 5;
  // Starter Lands are mostly Lv.1 so every new castle has a starter hunt close by.
  const level = base + (hash2(cx, cy, 41) % 10 < (ring === 3 ? 3 : 5) ? 1 : 0);
  return { id: 'm_' + cx + '_' + cy, kind: 'monster', x: x, y: y, level: level, ring: ring, label: MONSTER_NAMES[level - 1], capacity: 1 };
}

// ---------------------------------------------------------------------------
// Combat
// ---------------------------------------------------------------------------
function leadHero(state: KingdomState): { heroId: string; level: number } | null {
  const h = starterHeroOf(state);
  if (h && leadHeroCaptured(state, h.heroId, nowSeconds())) return null; // held for ransom (package 44)
  return h ? { heroId: h.heroId, level: h.level } : null;
}

function gearAttackPercent(state: KingdomState, heroId: string): number {
  return heroGearPercent(state, heroId, 'attack'); // rarity included (package 22)
}

function withBeastCavalry(state: KingdomState, p: { infantry: number; ranged: number; cavalry: number }): { infantry: number; ranged: number; cavalry: number } {
  const c = beastPercent(state, 'cavalry'); // Rhine Griffin (package 43)
  return c ? { infantry: p.infantry, ranged: p.ranged, cavalry: p.cavalry + c } : p;
}

function huntConditions(state: KingdomState): HuntConditions {
  const hero = leadHero(state);
  // Package 22: tiers, research, talents and Tacticians. Old saved conditions lack these and
  // replay as before.
  const extra = {
    heroTypePercents: withBeastCavalry(state, leadTypePercents(state)),
    tiers: tierMults(state),
    researchPercent: researchPercent(state, 'res_infantry_atk'),
    talentPercent: talentPercent(state, 'war_attack'),
    supportPercent: supportPowerPercent(state) + beastPercent(state, 'attack') + (shrineActive(state, 'shrine_valor') ? 5 : 0), // Guardian Beast (43), Shrine of Valor (42)
    huntPercent: researchPercent(state, 'res_monster_dmg') + talentPercent(state, 'hunt_power'),
    lootPercent: researchPercent(state, 'hunt_loot') + talentPercent(state, 'hunt_loot'),
    medicPercent: researchPercent(state, 'hunt_medic')
  };
  if (!hero) return { heroId: '', heroName: '', heroLevel: 0, heroPercent: 0, gearPercent: 0, ...extra } as HuntConditions;
  // Soul Link Stone (package 45): the lead hero fights at the level of the highest-level hero.
  const level = itemEffectActive(state, 'soul_link_stone', nowSeconds()) ? Math.max(hero.level, ...((state.unlockedHeroes || []) as any[]).map((h) => Number(h.level) || 1)) : hero.level;
  return { heroId: hero.heroId, heroName: heroName(hero.heroId), heroLevel: level, heroPercent: 2 * (level - 1), gearPercent: gearAttackPercent(state, hero.heroId), ...extra } as HuntConditions;
}

// Power of one troop of a type at its tier.
function perTroopPower(cond: HuntConditions, type: string): number {
  const tiers: any = cond.tiers || {};
  const hero: any = cond.heroTypePercents || {};
  const ground: any = cond.terrainPercents || {};
  return Math.round(TROOP_POWER[type] * (tiers[type] || 1) * (1 + (hero[type] || 0) / 100) * (1 + (ground[type] || 0) / 100) * 100) / 100;
}

function bonusPercentOf(cond: HuntConditions, hunt: boolean): number {
  return cond.heroPercent + cond.gearPercent + (cond.researchPercent || 0) + (cond.talentPercent || 0) + (cond.supportPercent || 0) + (hunt ? cond.huntPercent || 0 : 0);
}

function basePowerWith(cond: HuntConditions, troops: MarchTroops): number {
  let base = 0;
  for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) base += (troops as any)[MARCH_TROOP_TYPES[i]] * perTroopPower(cond, MARCH_TROOP_TYPES[i]);
  return Math.round(base);
}

function powerWith(cond: HuntConditions, troops: MarchTroops, hunt?: boolean): number {
  return Math.round(basePowerWith(cond, troops) * (1 + bonusPercentOf(cond, !!hunt) / 100));
}

function huntPower(state: KingdomState, troops: MarchTroops): number {
  return powerWith(huntConditions(state), troops);
}

// Deterministic: the same troops against the same monster always give the same result, so the
// preview the player sees is the fight they get.
function resolveHunt(state: KingdomState, tile: MapTileDef, troops: MarchTroops): HuntResult {
  return simulateHunt(withTerrain(huntConditions(state), terrainAt(tile)), tile.level, tile.label, troops); // terrain.ts
}

// The one fight formula: used by dispatch, the planner and replays.
function simulateHunt(cond: HuntConditions, level: number, label: string, troops: MarchTroops): HuntResult {
  const tile = { level: level, label: label };
  const power = powerWith(cond, troops, true);
  const mp = monsterPower(tile.level);
  const ratio = power / mp;
  const victory = ratio >= 1;
  const medic = 1 - Math.min(50, cond.medicPercent || 0) / 100;
  const frac = (victory ? Math.max(0.05, Math.min(0.3, 0.3 / ratio)) : 0.6) * medic;
  const loot = 1 + (cond.lootPercent || 0) / 100;
  const wounded: MarchTroops = { infantry: 0, ranged: 0, cavalry: 0 };
  for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) {
    const t = MARCH_TROOP_TYPES[i];
    (wounded as any)[t] = Math.min((troops as any)[t], Math.round((troops as any)[t] * frac));
  }
  return {
    monster: tile.label,
    level: tile.level,
    power: power,
    monsterPower: mp,
    victory: victory,
    wounded: wounded,
    loot: victory ? { gold: Math.round(MONSTER_GOLD[Math.max(1, Math.min(MONSTER_GOLD.length, tile.level)) - 1] * loot), bronze_scrap: Math.round(5 * tile.level * loot), forge_token: 0 } : { gold: 0, bronze_scrap: 0, forge_token: 0 },
    factors: {
      heroId: cond.heroId, heroName: cond.heroName, heroLevel: cond.heroLevel, heroPercent: cond.heroPercent, gearPercent: cond.gearPercent,
      heroTypePercents: cond.heroTypePercents, tiers: cond.tiers, researchPercent: cond.researchPercent, talentPercent: cond.talentPercent, supportPercent: cond.supportPercent,
      huntPercent: cond.huntPercent, lootPercent: cond.lootPercent, medicPercent: cond.medicPercent,
      terrain: cond.terrain, terrainPercents: cond.terrainPercents,
      troops: { infantry: troops.infantry, ranged: troops.ranged, cavalry: troops.cavalry },
      troopPower: { infantry: Math.round(troops.infantry * perTroopPower(cond, 'infantry')), ranged: Math.round(troops.ranged * perTroopPower(cond, 'ranged')), cavalry: Math.round(troops.cavalry * perTroopPower(cond, 'cavalry')) },
      basePower: basePowerWith(cond, troops),
      bonusPercent: bonusPercentOf(cond, true),
      power: power,
      monsterPower: mp,
      ratio: Math.round(ratio * 100) / 100,
      woundPercent: Math.round(frac * 100)
    }
  };
}

function guaranteedTokenPending(state: KingdomState): boolean {
  const f = state.ftue;
  if (f && f.forgeTokenGranted) return false;
  const list = state.marches || [];
  for (let i = 0; i < list.length; i++) if (list[i].hunt && list[i].hunt!.guaranteedToken) return false;
  return true;
}

// Called on dispatch. The first victory carries the guaranteed token; later ones roll a chance
// seeded by the march id (fixed now, so retries and reconnects cannot re-roll it).
function grantHuntTokenIfFirst(state: KingdomState, march: March, hunt: HuntResult): void {
  if (!hunt.victory) return;
  if (guaranteedTokenPending(state)) {
    hunt.loot.forge_token = 1;
    hunt.guaranteedToken = true;
  } else if (hashString(march.id) % 100 < HUNT_TOKEN_CHANCE) {
    hunt.loot.forge_token = 1;
  }
}

function huntPreview(hunt: HuntResult, state: KingdomState): any {
  const tokenGuaranteed = hunt.victory && guaranteedTokenPending(state);
  const f: any = hunt.factors || {};
  return {
    terrain: f.terrain ? terrainView(f.terrain, f.heroId || '') : null,
    monster: hunt.monster,
    level: hunt.level,
    power: hunt.power,
    monsterPower: hunt.monsterPower,
    victory: hunt.victory,
    wounded: hunt.wounded,
    woundedTotal: totalTroops(hunt.wounded),
    loot: hunt.loot,
    forgeTokenGuaranteed: tokenGuaranteed,
    forgeTokenChance: !hunt.victory ? 0 : tokenGuaranteed ? 100 : HUNT_TOKEN_CHANCE
  };
}

function addItems(state: KingdomState, add: { [id: string]: number }): void {
  const inv: { [id: string]: number } = {};
  const cur = state.inventory || {};
  for (const k in cur) inv[k] = cur[k];
  for (const k in add) if (add[k]) inv[k] = (inv[k] || 0) + add[k];
  state.inventory = inv;
}

function woundedOf(state: KingdomState): MarchTroops {
  const w = state.wounded;
  return { infantry: w ? w.infantry : 0, ranged: w ? w.ranged : 0, cavalry: w ? w.cavalry : 0 };
}

// Applied once, when the hunting march is settled at home.
// Wounds go to the Hospital up to its capacity; the rest join the starter overflow queue or are lost.
function applyHuntResult(state: KingdomState, hunt: HuntResult, now: number): { hospital: MarchTroops; overflow: MarchTroops; lost: MarchTroops } {
  const admitted = admitWounded(state, hunt.wounded, now, `Hunt: ${hunt.monster}`);
  if (!hunt.victory) return admitted;
  state.resources.gold += hunt.loot.gold;
  trackQuest(state, 'hunt', 1);
  countHuntVictory(state); // fifth victory: Forge Pattern Voucher
  const incense = itemEffectActive(state, 'fortune_incense', now) ? 2 : 1; // Fortune Incense (package 45)
  addItems(state, { bronze_scrap: hunt.loot.bronze_scrap * incense, forge_token: hunt.loot.forge_token });
  state.might += 20 * hunt.level;
  if (state.ftue) {
    state.ftue.firstHuntVictory = true;
    if (hunt.guaranteedToken) state.ftue.forgeTokenGranted = true;
  }
  return admitted;
}

// ---------------------------------------------------------------------------
// Hospital (minimal recovery for hunt wounds; package 15 extends it)
// ---------------------------------------------------------------------------
function settleHealing(state: KingdomState, now: number): boolean {
  const h = state.healing;
  if (!h || now < h.finishAt) return false;
  state.troops.infantry += h.troops.infantry;
  state.troops.ranged += h.troops.ranged;
  state.troops.cavalry += h.troops.cavalry;
  state.healing = null;
  return true;
}

function healCost(state: KingdomState, troops: MarchTroops): { food: number; seconds: number } {
  const n = totalTroops(troops);
  return { food: n * HEAL_FOOD_PER_TROOP, seconds: n > 0 ? timerBreakdown(state, 'recovery', recoveryBase(n)).reducedSeconds : 0 };
}

const rpcHospitalHeal: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  if (state.healing) throw new Error('The Hospital is already healing troops.');
  const w = woundedOf(state);
  if (totalTroops(w) <= 0) throw new Error('No wounded troops to heal.');
  const cost = healCost(state, w);
  if (state.resources.food < cost.food) throw new Error(`Healing costs ${cost.food} Food.`);
  state.resources.food -= cost.food;
  state.wounded = { infantry: 0, ranged: 0, cavalry: 0 };
  const healSec = startTimer(state, 'recovery', 'recovery', `Healing ${totalTroops(w)} troops`, recoveryBase(totalTroops(w)), now);
  state.healing = { troops: w, startAt: now, finishAt: now + healSec };
  const result = { healing: state.healing, cost: cost };
  trackQuest(state, 'heal', totalTroops(w));
  logRequest(state, req.requestId, 'hospital_heal', result);
  saveKingdom(nk, state.userId, state);
  return respond(state, result);
};

// ---------------------------------------------------------------------------
// Forge and gear
// ---------------------------------------------------------------------------
function heroName(heroId: string): string {
  const d = ALL_HEROES.filter((h) => h.id === heroId)[0];
  return d ? d.name : heroId;
}

function armoryView(state: KingdomState): any {
  const inv = state.inventory || {};
  const items: any[] = [];
  for (const k in inv) if (inv[k] > 0) items.push({ id: k, name: itemName(k), count: inv[k] });
  const now = nowSeconds();
  return {
    items: items,
    recipes: FORGE_RECIPES.map((r) => {
      const missing: string[] = patternOpen(state, r) ? [] : ['a Forge Pattern Voucher'];
      for (const k in r.items) if ((inv[k] || 0) < r.items[k]) missing.push(`${r.items[k] - (inv[k] || 0)} ${ITEM_NAMES[k] || k}`);
      if (state.resources.gold < r.gold) missing.push(`${r.gold - state.resources.gold} Gold`);
      const costs: any[] = [];
      for (const k in r.items) costs.push({ id: k, name: ITEM_NAMES[k] || k, count: r.items[k], have: inv[k] || 0 });
      return { id: r.id, name: r.name, slot: r.slot, gold: r.gold, costs: costs, attackPercent: r.attackPercent, description: r.description, canForge: missing.length === 0, missing: missing, locked: !patternOpen(state, r) };
    }),
    gear: (state.gearItems || []).map((g) => {
      const r = FORGE_RECIPES.filter((x) => x.id === g.recipeId)[0];
      const s = gearStat(g);
      return { uid: g.uid, recipeId: g.recipeId, name: r ? r.name : g.recipeId, slot: r ? r.slot : '', attackPercent: s.stat === 'attack' ? s.percent : 0, stat: s.stat, percent: s.percent, rarity: GEAR_RARITIES[rarityIndex(g)], rarityName: GEAR_RARITY_NAMES[rarityIndex(g)], heroId: g.heroId, heroName: g.heroId ? heroName(g.heroId) : '' };
    }),
    heroes: state.unlockedHeroes.map((h) => {
      const worn = (state.gearItems || []).filter((g) => g.heroId === h.heroId).map((g) => g.recipeId);
      return { heroId: h.heroId, name: heroName(h.heroId), level: h.level, gear: worn, attackPercent: 2 * (h.level - 1) + gearAttackPercent(state, h.heroId) };
    }),
    wounded: woundedOf(state),
    healing: state.healing || null,
    healCost: healCost(state, woundedOf(state)),
    now: now
  };
}

const rpcArmory: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  return respond(state, { armory: armoryView(state) });
};

const rpcForgeCraft: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const recipe = FORGE_RECIPES.filter((r) => r.id === req.recipeId)[0];
  if (!recipe) throw new Error('Unknown recipe.');
  if (!patternOpen(state, recipe)) throw new Error(`Open the ${recipe.name} pattern with a Forge Pattern Voucher first.`);
  const forgeLevel = (state.buildings as any).forge ? (state.buildings as any).forge.level : 0;
  if ((recipe.forge || 0) > forgeLevel) throw new Error(`${recipe.name} needs the Forge at Lv.${recipe.forge}.`);
  const inv = state.inventory || {};
  const missing: string[] = [];
  for (const k in recipe.items) if ((inv[k] || 0) < recipe.items[k]) missing.push(`${recipe.items[k] - (inv[k] || 0)} more ${ITEM_NAMES[k] || k}`);
  if (state.resources.gold < recipe.gold) missing.push(`${recipe.gold - state.resources.gold} more Gold`);
  if (missing.length > 0) throw new Error(`Cannot forge ${recipe.name}: need ${missing.join(', ')}.`);
  const spend: { [id: string]: number } = {};
  for (const k in recipe.items) spend[k] = -recipe.items[k];
  addItems(state, spend);
  state.resources.gold -= recipe.gold;
  const item: GearItem = { uid: nk.uuidv4(), recipeId: recipe.id, heroId: null, rarity: 'common' };
  const list = copyGear(state.gearItems || []);
  list.push(item);
  state.gearItems = list;
  if (state.ftue) state.ftue.firstForgeDone = true;
  const result = { forged: { uid: item.uid, recipeId: recipe.id, name: recipe.name } };
  trackQuest(state, 'forge', 1);
  logRequest(state, req.requestId, 'forge_craft', result);
  saveKingdom(nk, state.userId, state);
  return respond(state, { forged: result.forged, armory: armoryView(state) });
};

function setGearOwner(state: KingdomState, uid: string, heroId: string | null): GearItem {
  const list = copyGear(state.gearItems || []);
  const item = list.filter((g) => g.uid === uid)[0];
  if (!item) throw new Error('You do not own that item.');
  if (heroId) {
    const recipe = FORGE_RECIPES.filter((r) => r.id === item.recipeId)[0];
    // One item per slot per hero: the old one goes back to the armory.
    for (let i = 0; i < list.length; i++) {
      const r = FORGE_RECIPES.filter((x) => x.id === list[i].recipeId)[0];
      if (list[i].uid !== uid && list[i].heroId === heroId && r && recipe && r.slot === recipe.slot) list[i].heroId = null;
    }
  }
  item.heroId = heroId;
  state.gearItems = list;
  return item;
}

const rpcGearEquip: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const lead = leadHero(state);
  const heroId = req.heroId || (lead ? lead.heroId : null);
  if (!heroId || state.unlockedHeroes.filter((h) => h.heroId === heroId).length === 0) throw new Error('You do not have that hero.');
  setGearOwner(state, String(req.uid || ''), heroId);
  if (state.ftue) state.ftue.firstEquipDone = true;
  saveKingdom(nk, state.userId, state);
  return respond(state, { armory: armoryView(state) });
};

const rpcGearUnequip: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  setGearOwner(state, String(req.uid || ''), null);
  saveKingdom(nk, state.userId, state);
  return respond(state, { armory: armoryView(state) });
};
