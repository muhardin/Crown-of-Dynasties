type GearSlot = 'weapon' | 'armor' | 'shield';
type GearGrade = 'common' | 'rare' | 'epic' | 'legendary';

interface GearDefinition {
  id: string;
  name: string;
  slot: GearSlot;
  grade: GearGrade;
  materialCost: {
    garudaFeather: number;
    ironIngot: number;
  };
  bonusType: string;
  bonusPercent: number;
}

interface ItemDefinition {
  id: string;
  name: string;
  category: 'protection' | 'stealth' | 'speedup' | 'energy';
  durationSec: number;
  description: string;
}

interface SiegeStageDefinition {
  stage: number;
  name: string;
  enemyPower: number;
  rewardGold: number;
  rewardHeroExp: number;
  rewardMaterial: 'garudaFeather' | 'ironIngot';
  rewardMaterialQty: number;
}

const GEAR_CATALOG: GearDefinition[] = [
  {
    id: 'gear_keris_majapahit',
    name: 'Keris Majapahit',
    slot: 'weapon',
    grade: 'epic',
    materialCost: { garudaFeather: 2, ironIngot: 3 },
    bonusType: 'infantry_attack',
    bonusPercent: 12
  },
  {
    id: 'gear_taming_sari',
    name: 'Keris Taming Sari',
    slot: 'weapon',
    grade: 'legendary',
    materialCost: { garudaFeather: 4, ironIngot: 5 },
    bonusType: 'infantry_attack',
    bonusPercent: 20
  },
  {
    id: 'gear_gothic_plate',
    name: 'Gothic Plate Armor',
    slot: 'armor',
    grade: 'rare',
    materialCost: { garudaFeather: 1, ironIngot: 4 },
    bonusType: 'cavalry_defense',
    bonusPercent: 10
  },
  {
    id: 'gear_nusantara_shield',
    name: 'Perisai Nusantara',
    slot: 'shield',
    grade: 'rare',
    materialCost: { garudaFeather: 2, ironIngot: 2 },
    bonusType: 'ranged_defense',
    bonusPercent: 10
  }
];

const ITEM_CATALOG: ItemDefinition[] = [
  {
    id: 'item_peace_shield_4h',
    name: 'Peace Shield (4h)',
    category: 'protection',
    durationSec: 4 * 3600,
    description: 'Protects your castle from all attacks and scouts for 4 hours.'
  },
  {
    id: 'item_anti_scout_8h',
    name: 'Anti-Scout (8h)',
    category: 'stealth',
    durationSec: 8 * 3600,
    description: 'Blocks enemy scouts from viewing your troops and resources for 8 hours.'
  },
  {
    id: 'item_guardians_seal',
    name: "Guardian's Seal (Auto-Shield)",
    category: 'protection',
    durationSec: 4 * 3600,
    description: 'Automatically activates a 4h Peace Shield if your castle is attacked while offline.'
  },
  {
    id: 'item_speedup_15m',
    name: 'Speedup (15m)',
    category: 'speedup',
    durationSec: 900,
    description: 'Reduces active building or training timer by 15 minutes.'
  }
];

const SIEGE_STAGES: SiegeStageDefinition[] = [
  {
    stage: 1,
    name: 'Frontier Outpost',
    enemyPower: 800,
    rewardGold: 300,
    rewardHeroExp: 100,
    rewardMaterial: 'ironIngot',
    rewardMaterialQty: 2
  },
  {
    stage: 2,
    name: 'Rebel Gatehouse',
    enemyPower: 1400,
    rewardGold: 500,
    rewardHeroExp: 200,
    rewardMaterial: 'garudaFeather',
    rewardMaterialQty: 2
  },
  {
    stage: 3,
    name: 'Shattered Warlord',
    enemyPower: 2200,
    rewardGold: 900,
    rewardHeroExp: 350,
    rewardMaterial: 'garudaFeather',
    rewardMaterialQty: 3
  }
];

interface ResearchDefinition {
  id: string;
  branch: 'economy' | 'military' | 'monster_hunt' | 'siege';
  name: string;
  maxLevel: number;
  goldCostPerLevel: number;
  durationSecPerLevel: number;
  bonusPerLevelPercent: number;
}

// The research tree is RESEARCH_TREE in progression.ts (package 22).


