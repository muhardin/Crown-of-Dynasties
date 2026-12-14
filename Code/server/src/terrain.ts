// Terrain in map battles (hunts, castle attacks and castle defense).
//
// Every point of the 600x600 map has one terrain. It changes how strong each troop type fights
// there, for both sides of a castle battle, so the right mix depends on where the fight is:
//   plains  open ground            Cavalry +10%
//   forest  trees and cover        Infantry +10%, Ranged -15%, Cavalry -10%
//   swamp   mud and reeds          Infantry -10%, Ranged +5%, Cavalry -25%
//   river   the moat round the Imperial wall (the four bridges stand on it)
//                                  Infantry -10%, Ranged +10%, Cavalry -20%
//   hill    high ground (tactics.ts, 50x50 cells)
//                                  Ranged +10%, Cavalry -15%; a castle on a hill also keeps its
//                                  +10% garrison defense (pvp.ts)
// Cut Nyak Dien (Rencong Ambush) leads ambushes from the trees: in forest her march's Ranged lose
// nothing and gain 10% instead.
// The terrain is part of the saved fight conditions, so a replay or an explanation of an old fight
// uses the terrain that fight had.

type TerrainId = 'plains' | 'forest' | 'swamp' | 'river' | 'hill';

const TERRAIN_CELL = 25;
const RIVER_RADIUS = 105; // the bridges' ring (map_water.ts BRIDGE_RADIUS)
const RIVER_HALF_WIDTH = 5;
const FOREST_RANGER_HERO = 'id_cut_nyak_dien';

const TERRAIN_DEFS: { [id: string]: { name: string; mods: { infantry: number; ranged: number; cavalry: number } } } = {
  plains: { name: 'Plains', mods: { infantry: 0, ranged: 0, cavalry: 10 } },
  forest: { name: 'Forest', mods: { infantry: 10, ranged: -15, cavalry: -10 } },
  swamp: { name: 'Swamp', mods: { infantry: -10, ranged: 5, cavalry: -25 } },
  river: { name: 'River', mods: { infantry: -10, ranged: 10, cavalry: -20 } },
  hill: { name: 'Hill', mods: { infantry: 0, ranged: 10, cavalry: -15 } }
};

function terrainAt(p: MapPoint): TerrainId {
  const r = distance(p, { x: MAP_CENTER, y: MAP_CENTER });
  if (Math.abs(r - RIVER_RADIUS) <= RIVER_HALF_WIDTH) return 'river';
  if (onHighGround(p)) return 'hill';
  const v = hash4(11, Math.floor(p.x / TERRAIN_CELL), Math.floor(p.y / TERRAIN_CELL), 3) % 10;
  if (v < 3) return 'forest';
  if (v === 3 && r >= 90) return 'swamp'; // no swamps inside the Imperial wall
  return 'plains';
}

function terrainName(id: string): string {
  return TERRAIN_DEFS[id] ? TERRAIN_DEFS[id].name : 'Plains';
}

// Percent change per troop type on this terrain, for a march led by `heroId`.
function terrainMods(id: string, heroId: string): { infantry: number; ranged: number; cavalry: number } {
  const d = TERRAIN_DEFS[id] || TERRAIN_DEFS.plains;
  const m = { infantry: d.mods.infantry, ranged: d.mods.ranged, cavalry: d.mods.cavalry };
  if (id === 'forest' && heroId === FOREST_RANGER_HERO) m.ranged = 10;
  return m;
}

// The same conditions, fighting on this terrain.
function withTerrain(cond: HuntConditions, id: TerrainId): HuntConditions {
  const out: any = {};
  for (const k in cond) out[k] = (cond as any)[k];
  out.terrain = id;
  out.terrainPercents = terrainMods(id, cond.heroId);
  return out as HuntConditions;
}

// "Forest: Infantry +10%, Ranged -15%, Cavalry -10%" (and the hero line when it applies).
function terrainNote(id: string, heroId: string): string {
  const m = terrainMods(id, heroId);
  const parts: string[] = [];
  const names: any = { infantry: 'Infantry', ranged: 'Ranged', cavalry: 'Cavalry' };
  for (const t of ['infantry', 'ranged', 'cavalry']) {
    const v = (m as any)[t];
    if (v) parts.push(`${names[t]} ${v > 0 ? '+' : ''}${v}%`);
  }
  const ambush = id === 'forest' && heroId === FOREST_RANGER_HERO ? ' (Cut Nyak Dien: Rencong Ambush)' : '';
  return `${terrainName(id)}: ${parts.length ? parts.join(', ') : 'no change'}${ambush}`;
}

function terrainView(id: TerrainId, heroId: string): { id: string; name: string; infantry: number; ranged: number; cavalry: number; note: string } {
  const m = terrainMods(id, heroId);
  return { id: id, name: terrainName(id), infantry: m.infantry, ranged: m.ranged, cavalry: m.cavalry, note: terrainNote(id, heroId) };
}

// Power multiplier for troops that were valued without terrain (reinforcements, old marches).
function terrainFactorFor(troops: MarchTroops, id: TerrainId, heroId: string): number {
  const m = terrainMods(id, heroId);
  let base = 0, mod = 0;
  for (const t of MARCH_TROOP_TYPES) {
    const p = (troops as any)[t] * TROOP_POWER[t];
    base += p;
    mod += p * (1 + (m as any)[t] / 100);
  }
  return base > 0 ? mod / base : 1;
}
