// Package 23: Campaign Chapter 2. Three stages per starter nation, played with roads, defence
// towers and battle gold like the Dynasty Siege. Each stage unlocks when the one before it is
// first cleared (Chapter 1 opens Chapter 2). First clears pay hero EXP and resources; replays pay
// a small Timber reward. Best stars are kept per stage.
//
// The stories are original fiction set in the game's world; they are not historical accounts.

interface ChapterStageDef {
  id: string;
  chapter: number;
  nation: NationId;
  title: string;
  location: string;
  story: string;
  enemy: { spear: string; raider: string; shield: string; boss: string };
  paths: PathDef[];
  waves: { at: number; interval: number; spear: number; raider: number; shield: number; boss: boolean }[];
  bossHp: number;
  hpScale: number;
  startGold: number;
  gateMaxHp: number;
  reward: { heroExp: number; timber: number; food: number; gold: number };
  dialogue: { speaker: string; line: string }[];
}

const CH2_TWO_ROADS: PathDef[] = [
  { id: 'north', points: [{ x: 18, y: 2.6 }, { x: 14, y: 1.4 }, { x: 10, y: 2.8 }, { x: 6, y: 1.6 }, { x: 3, y: 1.0 }, { x: 0.6, y: 0.4 }] },
  { id: 'south', points: [{ x: 18, y: -2.6 }, { x: 14, y: -1.2 }, { x: 10, y: -2.8 }, { x: 6, y: -1.8 }, { x: 3, y: -1.0 }, { x: 0.6, y: -0.4 }] }
];
const CH2_RIVER_ROADS: PathDef[] = [
  { id: 'north', points: [{ x: 18, y: 1.6 }, { x: 15, y: 3.0 }, { x: 11, y: 2.2 }, { x: 7, y: 3.0 }, { x: 3.5, y: 1.4 }, { x: 0.6, y: 0.6 }] },
  { id: 'centre', points: [{ x: 18, y: 0.4 }, { x: 13, y: 0.9 }, { x: 9, y: -0.6 }, { x: 5, y: 0.5 }, { x: 2.5, y: -0.2 }, { x: 0.6, y: 0 }] },
  { id: 'south', points: [{ x: 18, y: -1.6 }, { x: 15, y: -3.0 }, { x: 11, y: -2.0 }, { x: 7, y: -3.0 }, { x: 3.5, y: -1.4 }, { x: 0.6, y: -0.6 }] }
];
const CH2_FORTRESS_ROADS: PathDef[] = [
  { id: 'north', points: [{ x: 18, y: 3.0 }, { x: 13, y: 3.0 }, { x: 11, y: 1.0 }, { x: 7, y: 1.2 }, { x: 4, y: 2.4 }, { x: 0.6, y: 0.6 }] },
  { id: 'centre', points: [{ x: 18, y: 0 }, { x: 12, y: 0 }, { x: 9, y: 0.8 }, { x: 5, y: -0.8 }, { x: 2.4, y: 0 }, { x: 0.6, y: 0 }] },
  { id: 'south', points: [{ x: 18, y: -3.0 }, { x: 13, y: -3.0 }, { x: 11, y: -1.0 }, { x: 7, y: -1.2 }, { x: 4, y: -2.4 }, { x: 0.6, y: -0.6 }] }
];

const CHAPTER_2: ChapterStageDef[] = [
  // ----- Indonesia: The Clove Isles (Pattimura)
  {
    id: 'c2_id_landing', chapter: 2, nation: 'indonesia', title: 'Chapter 2-1 — Landing on the Clove Isles', location: 'Saparua beach',
    story: 'Raiders have come ashore to seize the clove harvest. Hold the beach road before they reach the village.',
    enemy: { spear: 'Beach Raider', raider: 'Skiff Runner', shield: 'Shield Bearer', boss: 'Raider Chief' },
    paths: CH2_TWO_ROADS, waves: [
      { at: 3, interval: 1.5, spear: 6, raider: 0, shield: 0, boss: false },
      { at: 18, interval: 1.1, spear: 4, raider: 6, shield: 0, boss: false },
      { at: 34, interval: 1.3, spear: 3, raider: 4, shield: 2, boss: true }
    ], bossHp: 6500, hpScale: 0.95, startGold: 130, gateMaxHp: 1000,
    reward: { heroExp: 200, timber: 1500, food: 2000, gold: 300 },
    dialogue: [
      { speaker: 'Pattimura', line: 'Their boats are on the sand. The village is behind us.' },
      { speaker: 'Advisor', line: 'Two roads lead up from the beach. Build towers where they meet the palms.' },
      { speaker: 'Pattimura', line: 'Not one clove leaves this island.' }
    ]
  },
  {
    id: 'c2_id_groves', chapter: 2, nation: 'indonesia', title: 'Chapter 2-2 — The Clove Groves', location: 'Hill groves above the bay',
    story: 'The raiders regroup in the groves with shield bearers. Break their line on the three hill paths.',
    enemy: { spear: 'Grove Raider', raider: 'Skiff Runner', shield: 'Shield Bearer', boss: 'Shield Captain' },
    paths: CH2_RIVER_ROADS, waves: [
      { at: 3, interval: 1.3, spear: 7, raider: 2, shield: 0, boss: false },
      { at: 18, interval: 1.1, spear: 4, raider: 5, shield: 3, boss: false },
      { at: 36, interval: 1.2, spear: 3, raider: 4, shield: 5, boss: true }
    ], bossHp: 8500, hpScale: 1.0, startGold: 140, gateMaxHp: 1000,
    reward: { heroExp: 300, timber: 2500, food: 2500, gold: 500 },
    dialogue: [
      { speaker: 'Advisor', line: 'Shield bearers shrug off arrows. Cannon towers break them.' },
      { speaker: 'Pattimura', line: 'Then we give them cannon. Hold the hill paths!' }
    ]
  },
  {
    id: 'c2_id_fort', chapter: 2, nation: 'indonesia', title: 'Chapter 2-3 — The Rebel Lord\'s Fort', location: 'Stone fort on the point',
    story: 'The Rebel Lord leads his last charge from the stone fort. Stop him and the Clove Isles are free.',
    enemy: { spear: 'Fort Spearman', raider: 'Fort Rider', shield: 'Iron Shield', boss: 'Rebel Lord' },
    paths: CH2_FORTRESS_ROADS, waves: [
      { at: 3, interval: 1.2, spear: 8, raider: 3, shield: 0, boss: false },
      { at: 18, interval: 1.0, spear: 5, raider: 6, shield: 3, boss: false },
      { at: 36, interval: 1.1, spear: 4, raider: 5, shield: 5, boss: true }
    ], bossHp: 10500, hpScale: 1.05, startGold: 160, gateMaxHp: 1000,
    reward: { heroExp: 450, timber: 4000, food: 4000, gold: 800 },
    dialogue: [
      { speaker: 'Rebel Lord', line: 'Your island is mine, little captain.' },
      { speaker: 'Pattimura', line: 'Come and take it, then. We are waiting.' },
      { speaker: 'Advisor', line: 'Upgrade your towers before his last charge.' }
    ]
  },
  // ----- Malaysia: Straits of Fortune (Parameswara)
  {
    id: 'c2_my_godowns', chapter: 2, nation: 'malaysia', title: 'Chapter 2-1 — Night Raid on the Godowns', location: 'Melaka riverside warehouses',
    story: 'Thieves strike the riverside warehouses by night. Guard both lanes to the spice stores.',
    enemy: { spear: 'Night Thief', raider: 'Rooftop Runner', shield: 'Hired Guard', boss: 'Thief Master' },
    paths: CH2_TWO_ROADS, waves: [
      { at: 3, interval: 1.5, spear: 6, raider: 0, shield: 0, boss: false },
      { at: 18, interval: 1.1, spear: 4, raider: 6, shield: 0, boss: false },
      { at: 34, interval: 1.3, spear: 3, raider: 4, shield: 2, boss: true }
    ], bossHp: 6500, hpScale: 0.95, startGold: 130, gateMaxHp: 1000,
    reward: { heroExp: 200, timber: 1500, food: 2000, gold: 300 },
    dialogue: [
      { speaker: 'Parameswara', line: 'Lanterns out along the river. They come in the dark.' },
      { speaker: 'Advisor', line: 'Two lanes lead to the stores. Towers at the corners will light them up.' }
    ]
  },
  {
    id: 'c2_my_hill', chapter: 2, nation: 'malaysia', title: 'Chapter 2-2 — The Hill Watch', location: 'Watch hill over the harbour',
    story: 'From the hill you can see the whole strait. The pirates want it for their signal fires.',
    enemy: { spear: 'Pirate Boarder', raider: 'Sea Runner', shield: 'Buckler Pirate', boss: 'Signal Captain' },
    paths: CH2_RIVER_ROADS, waves: [
      { at: 3, interval: 1.3, spear: 7, raider: 2, shield: 0, boss: false },
      { at: 18, interval: 1.1, spear: 4, raider: 5, shield: 3, boss: false },
      { at: 36, interval: 1.2, spear: 3, raider: 4, shield: 5, boss: true }
    ], bossHp: 8500, hpScale: 1.0, startGold: 140, gateMaxHp: 1000,
    reward: { heroExp: 300, timber: 2500, food: 2500, gold: 500 },
    dialogue: [
      { speaker: 'Harbor Guard', line: 'Buckler pirates on all three paths, my lord!' },
      { speaker: 'Parameswara', line: 'Cannon on the bends. Let none light a fire on this hill.' }
    ]
  },
  {
    id: 'c2_my_fleet', chapter: 2, nation: 'malaysia', title: 'Chapter 2-3 — The Pirate King\'s Fleet', location: 'Melaka harbour mouth',
    story: 'The Pirate King lands his whole fleet. Break him at the harbour mouth and the straits belong to Melaka.',
    enemy: { spear: 'Fleet Boarder', raider: 'Sea Runner', shield: 'Iron Buckler', boss: 'Pirate King' },
    paths: CH2_FORTRESS_ROADS, waves: [
      { at: 3, interval: 1.2, spear: 8, raider: 3, shield: 0, boss: false },
      { at: 18, interval: 1.0, spear: 5, raider: 6, shield: 3, boss: false },
      { at: 36, interval: 1.1, spear: 4, raider: 5, shield: 5, boss: true }
    ], bossHp: 10500, hpScale: 1.05, startGold: 160, gateMaxHp: 1000,
    reward: { heroExp: 450, timber: 4000, food: 4000, gold: 800 },
    dialogue: [
      { speaker: 'Pirate King', line: 'Melaka will pay tribute to the sea, or burn.' },
      { speaker: 'Parameswara', line: 'Melaka pays nothing. Archers, ready!' }
    ]
  }
];


// ----- Package 20: China, Japan and Germany open. Chapter 1 is one guided stage with roads and
// towers (same rewards as the first two nations' Chapter 1); Chapter 2 has three stages each.
// Original fiction set in the game's world, not historical accounts.
function nationStage(id: string, chapter: number, nation: NationId, title: string, location: string, story: string,
  enemy: { spear: string; raider: string; shield: string; boss: string }, paths: PathDef[], tier: number,
  dialogue: { speaker: string; line: string }[]): ChapterStageDef {
  const waves = tier === 0
    ? [{ at: 3, interval: 1.6, spear: 5, raider: 0, shield: 0, boss: false }, { at: 18, interval: 1.3, spear: 3, raider: 3, shield: 0, boss: false }, { at: 32, interval: 1.4, spear: 2, raider: 2, shield: 1, boss: true }]
    : tier === 1
      ? [{ at: 3, interval: 1.5, spear: 6, raider: 0, shield: 0, boss: false }, { at: 18, interval: 1.1, spear: 4, raider: 6, shield: 0, boss: false }, { at: 34, interval: 1.3, spear: 3, raider: 4, shield: 2, boss: true }]
      : tier === 2
        ? [{ at: 3, interval: 1.3, spear: 7, raider: 2, shield: 0, boss: false }, { at: 18, interval: 1.1, spear: 4, raider: 5, shield: 2, boss: false }, { at: 35, interval: 1.2, spear: 4, raider: 4, shield: 4, boss: true }]
        : [{ at: 3, interval: 1.2, spear: 8, raider: 3, shield: 0, boss: false }, { at: 18, interval: 1.0, spear: 5, raider: 6, shield: 3, boss: false }, { at: 36, interval: 1.1, spear: 4, raider: 5, shield: 5, boss: true }];
  const rewards = [{ heroExp: 100, timber: 50, food: 0, gold: 0 }, { heroExp: 200, timber: 1500, food: 2000, gold: 300 }, { heroExp: 300, timber: 2500, food: 3000, gold: 500 }, { heroExp: 450, timber: 4000, food: 4000, gold: 800 }];
  return {
    id: id, chapter: chapter, nation: nation, title: title, location: location, story: story, enemy: enemy, paths: paths, waves: waves,
    bossHp: [4200, 6500, 8200, 10500][tier], hpScale: [0.8, 0.95, 1.0, 1.05][tier], startGold: [150, 130, 150, 160][tier], gateMaxHp: 1000,
    reward: rewards[tier], dialogue: dialogue
  };
}

const NEW_NATION_STAGES: ChapterStageDef[] = [
  // ----- China (Qin Shi Huang)
  nationStage('c1_cn_border_pass', 1, 'china', 'Chapter 1 — The Border Pass', 'Mountain pass below the watchtowers',
    'Warlord raiders climb toward the pass. Hold the gate until the beacon fires are lit.',
    { spear: 'Pass Raider', raider: 'Hill Rider', shield: 'Bronze Shield', boss: 'Raider Warlord' }, CH2_TWO_ROADS, 0, [
      { speaker: 'Qin Shi Huang', line: 'Seven quarrelling realms, and every one of them sends raiders to my pass.' },
      { speaker: 'Advisor', line: 'Two roads climb the ridge. Towers where they meet will hold them.' },
      { speaker: 'Qin Shi Huang', line: 'Light the beacons. The pass does not fall.' }]),
  nationStage('c2_cn_canal', 2, 'china', 'Chapter 2-1 — The Grain Canal', 'Barge locks on the new canal',
    'Rebels want to burn the grain barges. Keep the locks open and the barges moving.',
    { spear: 'Canal Rebel', raider: 'Reed Runner', shield: 'Lock Breaker', boss: 'Rebel Captain' }, CH2_RIVER_ROADS, 1, [
      { speaker: 'Advisor', line: 'The barges carry the army\'s rice. Lose them and the frontier starves.' },
      { speaker: 'Qin Shi Huang', line: 'Then no torch reaches the water.' }]),
  nationStage('c2_cn_wall', 2, 'china', 'Chapter 2-2 — The Unfinished Wall', 'A gap in the northern wall',
    'The wall is not yet closed. Horsemen ride for the gap before the builders can seal it.',
    { spear: 'Steppe Spear', raider: 'Steppe Rider', shield: 'Hide Shield', boss: 'Horde Khan' }, CH2_TWO_ROADS, 2, [
      { speaker: 'Builder', line: 'Three more days, my lord, and the gap is stone.' },
      { speaker: 'Qin Shi Huang', line: 'You will have them. The army stands in the gap until then.' }]),
  nationStage('c2_cn_capital', 2, 'china', 'Chapter 2-3 — Siege of the Old Capital', 'Gates of the last rival capital',
    'The last rival king rides out with everything he has. Break him and the realms are one.',
    { spear: 'Royal Guard', raider: 'Chariot', shield: 'Halberd Wall', boss: 'Rival King' }, CH2_FORTRESS_ROADS, 3, [
      { speaker: 'Rival King', line: 'One emperor for all under Heaven? Never.' },
      { speaker: 'Qin Shi Huang', line: 'One road, one script, one law. Advance!' }]),
  // ----- Japan (Toyotomi Hideyoshi)
  nationStage('c1_jp_castle_night', 1, 'japan', 'Chapter 1 — The One-Night Castle', 'Riverbank fort raised overnight',
    'The fort went up in a single night. Rival samurai attack before dawn to prove it was only paper.',
    { spear: 'Ashigaru', raider: 'Mounted Scout', shield: 'Shield Ashigaru', boss: 'Rival Daimyo' }, CH2_TWO_ROADS, 0, [
      { speaker: 'Toyotomi Hideyoshi', line: 'They laughed at a sandal-bearer building a castle. Let them laugh at dawn.' },
      { speaker: 'Advisor', line: 'Two paths lead from the ford. Towers there, my lord.' },
      { speaker: 'Toyotomi Hideyoshi', line: 'The walls stand. So do we.' }]),
  nationStage('c2_jp_rice', 2, 'japan', 'Chapter 2-1 — Rice Before the Storm', 'Terraced paddies by the castle town',
    'Bandits come for the harvest while the lords quarrel. Guard the terraces.',
    { spear: 'Bandit', raider: 'Ronin Runner', shield: 'Straw Shield', boss: 'Bandit Lord' }, CH2_RIVER_ROADS, 1, [
      { speaker: 'Farmer', line: 'Without this rice the town will not see spring.' },
      { speaker: 'Toyotomi Hideyoshi', line: 'Then the rice is the castle we defend today.' }]),
  nationStage('c2_jp_pass', 2, 'japan', 'Chapter 2-2 — The Mountain Road', 'Pine pass on the eastern road',
    'A rival clan blocks the road to the capital. Clear the pass before the snow closes it.',
    { spear: 'Clan Spear', raider: 'Clan Horse', shield: 'Clan Bulwark', boss: 'Clan General' }, CH2_TWO_ROADS, 2, [
      { speaker: 'Advisor', line: 'The snow comes in days. After that the road is shut until spring.' },
      { speaker: 'Toyotomi Hideyoshi', line: 'Then we march today.' }]),
  nationStage('c2_jp_unify', 2, 'japan', 'Chapter 2-3 — The Last Holdout', 'Mountain castle of the last rival',
    'The last rival lord holds his mountain castle. Take the gate and the islands are one.',
    { spear: 'Castle Guard', raider: 'Cavalry Charge', shield: 'Iron Shield', boss: 'Last Warlord' }, CH2_FORTRESS_ROADS, 3, [
      { speaker: 'Last Warlord', line: 'A peasant will not rule these islands.' },
      { speaker: 'Toyotomi Hideyoshi', line: 'A peasant already does. Open the gate.' }]),
  // ----- Germany (Siegfried)
  nationStage('c1_de_rhine_ford', 1, 'germany', 'Chapter 1 — The Rhine Ford', 'Stone ford below the river castle',
    'Raiders wade the ford by moonlight. Hold the gate until the river guard arrives.',
    { spear: 'Ford Raider', raider: 'River Rider', shield: 'Oak Shield', boss: 'Raider Jarl' }, CH2_TWO_ROADS, 0, [
      { speaker: 'Siegfried', line: 'The river is low and the raiders are bold. They will learn.' },
      { speaker: 'Advisor', line: 'Two banks, two roads. Towers at each.' },
      { speaker: 'Siegfried', line: 'Not one of them crosses.' }]),
  nationStage('c2_de_forest', 2, 'germany', 'Chapter 2-1 — The Black Forest Road', 'Charcoal road through the forest',
    'Outlaws ambush the iron carts in the deep forest. Keep the road open to the forges.',
    { spear: 'Outlaw', raider: 'Forest Runner', shield: 'Bark Shield', boss: 'Outlaw Baron' }, CH2_RIVER_ROADS, 1, [
      { speaker: 'Smith', line: 'No iron, no swords. The carts must get through.' },
      { speaker: 'Siegfried', line: 'Then I walk beside them.' }]),
  nationStage('c2_de_mine', 2, 'germany', 'Chapter 2-2 — The Silver Mine', 'Mine gate in the Harz hills',
    'A robber knight seizes the silver mine. Retake the gate before the miners are driven out.',
    { spear: 'Robber Pike', raider: 'Robber Horse', shield: 'Mine Bulwark', boss: 'Robber Knight' }, CH2_TWO_ROADS, 2, [
      { speaker: 'Robber Knight', line: 'The silver is mine by the right of my sword.' },
      { speaker: 'Siegfried', line: 'Then your sword will answer for it.' }]),
  nationStage('c2_de_kaiserburg', 2, 'germany', 'Chapter 2-3 — Storm on the Kaiserburg', 'Gates of the imperial castle',
    'Rebel dukes storm the imperial castle. Break the assault and the Rhine is yours.',
    { spear: 'Duke\'s Pike', raider: 'Duke\'s Knight', shield: 'Tower Shield', boss: 'Rebel Duke' }, CH2_FORTRESS_ROADS, 3, [
      { speaker: 'Rebel Duke', line: 'The crown goes to the strongest duke.' },
      { speaker: 'Siegfried', line: 'Then come and see who is strongest.' }]),
  // ----- Package 44, switch nations4 (draft texts). Thailand (King Ramkhamhaeng)
  nationStage('c1_th_border_town', 1, 'thailand', 'Chapter 1 — The Border Town', 'Market gate on the Ping river',
    'A rival lord sends raiders against the border town. Hold the gate until the elephants arrive.',
    { spear: 'Border Raider', raider: 'River Scout', shield: 'Rattan Shield', boss: 'Rival Lord' }, CH2_TWO_ROADS, 0, [
      { speaker: 'King Ramkhamhaeng', line: 'The bell at the gate is ringing. Somebody needs us.' },
      { speaker: 'Advisor', line: 'Two roads lead to the market. Towers where they meet.' },
      { speaker: 'King Ramkhamhaeng', line: 'Then let them find the gate closed.' }]),
  nationStage('c2_th_rice', 2, 'thailand', 'Chapter 2-1 — Rice in the Fields', 'Flooded paddies below the town',
    'Bandits come for the harvest by boat. Guard the three dikes.',
    { spear: 'Paddy Bandit', raider: 'Boat Runner', shield: 'Reed Shield', boss: 'Bandit Chief' }, CH2_RIVER_ROADS, 1, [
      { speaker: 'Farmer', line: 'There is fish in the water and rice in the fields, my lord. And bandits on the dike.' },
      { speaker: 'King Ramkhamhaeng', line: 'Two of those three may stay.' }]),
  nationStage('c2_th_pass', 2, 'thailand', 'Chapter 2-2 — The Teak Pass', 'Forest road in the western hills',
    'An army marches through the teak forest. Stop it before it reaches the plain.',
    { spear: 'Hill Spear', raider: 'Forest Rider', shield: 'Teak Shield', boss: 'War Captain' }, CH2_TWO_ROADS, 2, [
      { speaker: 'Advisor', line: 'They bring war elephants through the pass.' },
      { speaker: 'King Ramkhamhaeng', line: 'So do we. Ours know the way.' }]),
  nationStage('c2_th_city', 2, 'thailand', 'Chapter 2-3 — Dawn at the City Gate', 'Brick walls of the old city',
    'The rival lord brings his whole army to the city gate. Break him at dawn.',
    { spear: 'Royal Spear', raider: 'Elephant Guard', shield: 'Brass Shield', boss: 'Rival Lord' }, CH2_FORTRESS_ROADS, 3, [
      { speaker: 'Rival Lord', line: 'Open the gate, and I will be a kind master.' },
      { speaker: 'King Ramkhamhaeng', line: 'This city has no master. It has a king who listens.' }]),
  // ----- Vietnam (Le Loi)
  nationStage('c1_vn_lam_son', 1, 'vietnam', 'Chapter 1 — The Hills of Lam Son', 'Bamboo stockade in the hills',
    'An army comes to end the rising before it begins. Hold the stockade.',
    { spear: 'Garrison Spear', raider: 'Patrol Rider', shield: 'Lacquer Shield', boss: 'Garrison General' }, CH2_TWO_ROADS, 0, [
      { speaker: 'Le Loi', line: 'They have an army. We have hills, and friends.' },
      { speaker: 'Advisor', line: 'Two paths climb to the stockade. Put towers at the bends.' },
      { speaker: 'Le Loi', line: 'Nobody takes Lam Son today.' }]),
  nationStage('c2_vn_river', 2, 'vietnam', 'Chapter 2-1 — Stakes in the River', 'Tidal river mouth',
    'A supply fleet lands on the mud banks. Hold the three landing places until the tide turns.',
    { spear: 'Fleet Spear', raider: 'Landing Runner', shield: 'Deck Shield', boss: 'Fleet Captain' }, CH2_RIVER_ROADS, 1, [
      { speaker: 'Fisherman', line: 'The water goes out fast here. Ships do not like that.' },
      { speaker: 'Le Loi', line: 'Then we will wait for the tide, together.' }]),
  nationStage('c2_vn_road', 2, 'vietnam', 'Chapter 2-2 — The Mountain Gate', 'Narrow pass on the northern road',
    'A relief army rides for the pass. Close it.',
    { spear: 'Relief Spear', raider: 'Relief Rider', shield: 'Iron Shield', boss: 'Relief General' }, CH2_TWO_ROADS, 2, [
      { speaker: 'Advisor', line: 'If they get through, the siege is over.' },
      { speaker: 'Le Loi', line: 'They will not get through.' }]),
  nationStage('c2_vn_capital', 2, 'vietnam', 'Chapter 2-3 — The Last Garrison', 'Walls of the eastern capital',
    'The last garrison breaks out with all its strength. Win here and the long war is over.',
    { spear: 'Wall Guard', raider: 'Wall Rider', shield: 'Great Shield', boss: 'Grand General' }, CH2_FORTRESS_ROADS, 3, [
      { speaker: 'Grand General', line: 'Ten years, and you are still here.' },
      { speaker: 'Le Loi', line: 'We live here. Go home in peace, and we will give you the boats.' }]),
  // ----- Ottoman / Turkey (Osman I)
  nationStage('c1_tr_frontier', 1, 'turkey', 'Chapter 1 — The Frontier Camp', 'Summer camp below the hill fort',
    'Raiders from the hill fort attack the summer camp. Hold the camp gate.',
    { spear: 'Fort Raider', raider: 'Hill Rider', shield: 'Wicker Shield', boss: 'Fort Captain' }, CH2_TWO_ROADS, 0, [
      { speaker: 'Osman I', line: 'We came here for grass and water, not for a quarrel.' },
      { speaker: 'Advisor', line: 'They are bringing the quarrel on two roads, my bey.' },
      { speaker: 'Osman I', line: 'Then we will return it to them.' }]),
  nationStage('c2_tr_caravan', 2, 'turkey', 'Chapter 2-1 — The Caravan Road', 'Stone inn on the silk road',
    'Robbers hunt the caravans. Protect the inn and everyone in it.',
    { spear: 'Road Robber', raider: 'Dust Rider', shield: 'Hide Shield', boss: 'Robber Chief' }, CH2_RIVER_ROADS, 1, [
      { speaker: 'Merchant', line: 'Silk, saffron and forty tired camels. Please keep the gate shut.' },
      { speaker: 'Osman I', line: 'Sleep well. A guest is safe here.' }]),
  nationStage('c2_tr_bridge', 2, 'turkey', 'Chapter 2-2 — The River Bridge', 'Old stone bridge in the valley',
    'A neighbouring lord wants the bridge and its toll. Keep it open for all.',
    { spear: 'Toll Spear', raider: 'Valley Rider', shield: 'Iron Shield', boss: 'Valley Lord' }, CH2_TWO_ROADS, 2, [
      { speaker: 'Valley Lord', line: 'Everyone who crosses will pay me.' },
      { speaker: 'Osman I', line: 'Start with us. You may try to collect.' }]),
  nationStage('c2_tr_city', 2, 'turkey', 'Chapter 2-3 — The Green City', 'Gates under the great mountain',
    'The city under the mountain is the last prize. Defeat its champion before the gate.',
    { spear: 'City Guard', raider: 'City Knight', shield: 'Tower Shield', boss: 'City Champion' }, CH2_FORTRESS_ROADS, 3, [
      { speaker: 'City Champion', line: 'You lived in tents. What will you do with a city?' },
      { speaker: 'Osman I', line: 'Plant a tree in it.' }]),
  // ----- Britain (King Arthur)
  nationStage('c1_gb_old_road', 1, 'britain', 'Chapter 1 — The Old Roman Road', 'Ruined fort on the old road',
    'Sea raiders march up the old road. Hold the ruined fort through the night.',
    { spear: 'Sea Raider', raider: 'Moor Runner', shield: 'Round Shield', boss: 'Raider Chief' }, CH2_TWO_ROADS, 0, [
      { speaker: 'King Arthur', line: 'The walls are broken. The men behind them are not.' },
      { speaker: 'Advisor', line: 'Two roads meet at the gate, sire. Towers there.' },
      { speaker: 'King Arthur', line: 'Light the fires. Let them see we are home.' }]),
  nationStage('c2_gb_forest', 2, 'britain', 'Chapter 2-1 — The Deep Wood', 'Three tracks through the old wood',
    'Outlaws in the pay of a false king block the wood. Clear the tracks.',
    { spear: 'Wood Outlaw', raider: 'Track Runner', shield: 'Oak Shield', boss: 'Outlaw Knight' }, CH2_RIVER_ROADS, 1, [
      { speaker: 'Villager', line: 'They take the flour, my lord, and then they take the mill.' },
      { speaker: 'King Arthur', line: 'Today they will give both back.' }]),
  nationStage('c2_gb_tor', 2, 'britain', 'Chapter 2-2 — The Misty Hill', 'Causeway through the marsh',
    'The enemy crosses the marsh in the morning mist. Hold the causeway.',
    { spear: 'Marsh Spear', raider: 'Mist Rider', shield: 'Bog Shield', boss: 'Black Knight' }, CH2_TWO_ROADS, 2, [
      { speaker: 'Black Knight', line: 'None shall pass.' },
      { speaker: 'King Arthur', line: 'You have that the wrong way round.' }]),
  nationStage('c2_gb_camelot', 2, 'britain', 'Chapter 2-3 — The Gates of Camelot', 'White walls on the hill',
    'The false king brings every sword he could buy. Defend Camelot.',
    { spear: 'Hired Spear', raider: 'Hired Knight', shield: 'Kite Shield', boss: 'False King' }, CH2_FORTRESS_ROADS, 3, [
      { speaker: 'False King', line: 'A sword in a stone does not make a king.' },
      { speaker: 'King Arthur', line: 'No. What he does afterwards does.' }])
];
for (let i = 0; i < NEW_NATION_STAGES.length; i++) CHAPTER_2.push(NEW_NATION_STAGES[i]);

const CAMPAIGN_REPLAY_REWARD = { timber: 300 };

function chapterStageDef(stageId: string): ChapterStageDef | null {
  return CHAPTER_2.filter((s) => s.id === stageId)[0] || null;
}

// Chapter 1's single stage, then Chapter 2 in order.
function campaignStagesFor(nation: NationId | null): string[] {
  const first = campaignStageIdFor(nation);
  if (!first) return [];
  return [first].concat(CHAPTER_2.filter((s) => s.nation === nation && s.chapter >= 2).map((s) => s.id));
}

function campaignStageUnlocked(state: KingdomState, stageId: string): boolean {
  const f = ftueOf(state);
  const list = campaignStagesFor(state.nation);
  const i = list.indexOf(stageId);
  if (i < 0) return false;
  if (i === 0) return !!f.firstBatchDelivered;
  const prev = f.campaign[list[i - 1]];
  return !!(prev && prev.firstClear);
}

function buildChapterConfig(state: KingdomState, s: ChapterStageDef): BattleConfig {
  const starter = starterHeroOf(state);
  if (!starter) throw new Error('No starter hero unlocked.');
  const spear = (n: number): EnemySpawnDef => ({ enemyId: 'c_spear', name: s.enemy.spear, count: n, hp: Math.round(760 * s.hpScale), speed: 1.3, damage: 18, targetsAllies: false, isBoss: false, kind: 'spear', gold: 15 });
  const raider = (n: number): EnemySpawnDef => ({ enemyId: 'c_raider', name: s.enemy.raider, count: n, hp: Math.round(470 * s.hpScale), speed: 2.4, damage: 15, targetsAllies: false, isBoss: false, kind: 'raider', gold: 12 });
  const shield = (n: number): EnemySpawnDef => ({ enemyId: 'c_shield', name: s.enemy.shield, count: n, hp: Math.round(1100 * s.hpScale), speed: 1.1, damage: 24, targetsAllies: false, isBoss: false, kind: 'shield', gold: 25 });
  const waves = s.waves.map((w, i) => {
    const spawns: EnemySpawnDef[] = [];
    if (w.spear) spawns.push(spear(w.spear));
    if (w.raider) spawns.push(raider(w.raider));
    if (w.shield) spawns.push(shield(w.shield));
    if (w.boss) spawns.push({ enemyId: 'c_boss', name: s.enemy.boss, count: 1, hp: s.bossHp, speed: 0.75, damage: 70, targetsAllies: false, isBoss: true, kind: 'boss', gold: 0 });
    return { index: i + 1, startAtSec: w.at, spawnIntervalSec: w.interval, spawns: spawns };
  });
  return {
    battleId: s.id,
    kind: 'campaign',
    title: s.title,
    location: s.location,
    winCondition: 'boss_defeated_gate_standing',
    winText: `Defeat the ${s.enemy.boss} while the gate still stands.`,
    loseText: 'You lose if the gate falls.',
    bonusText: 'Keep the gate above 70% and both guards alive for 3 stars.',
    gateMaxHp: s.gateMaxHp,
    laneLength: 18,
    timeLimitSec: 210,
    minDurationSec: 20,
    defensePoints: [
      { id: 'north_tower', label: 'North Tower', x: 1.8, y: 2.3 },
      { id: 'south_tower', label: 'South Tower', x: 1.8, y: -2.3 },
      { id: 'ridge', label: 'Ridge', x: 7.5, y: 0.9 },
      { id: 'ford', label: 'Ford', x: 7.5, y: -1.1 }
    ],
    heroes: [battleHero(starter.heroId, starter.level, false)],
    allies: [
      { id: 'guard_north', name: 'Gate Guard', hp: 400, x: 1.6, y: 0.75, required: false, attack: 30, blockRadius: 0.9 },
      { id: 'guard_south', name: 'Gate Guard', hp: 400, x: 1.6, y: -0.75, required: false, attack: 30, blockRadius: 0.9 }
    ],
    paths: s.paths,
    towers: SIEGE_TOWERS,
    startGold: s.startGold,
    goldPerSec: 2,
    waves: waves,
    dialogue: s.dialogue
  };
}

function campaignStars(config: BattleConfig, report: BattleResultReport, victory: boolean): number {
  if (!victory) return 0;
  if (config.gateMaxHp <= 0) return report.guardAlive ? 3 : 2;
  const gate = Math.floor(report.gateHp || 0) / config.gateMaxHp;
  if (gate >= 0.7 && report.guardAlive) return 3;
  if (gate >= 0.35) return 2;
  return 1;
}

function campaignListView(state: KingdomState) {
  const f = ftueOf(state);
  const hero = starterHeroOf(state);
  return campaignStagesFor(state.nation).map((id) => {
    const def = chapterStageDef(id);
    const p = f.campaign[id];
    const ch1 = !def; // the first two nations' bespoke Chapter 1 stages have no ChapterStageDef
    return {
      id: id,
      chapter: ch1 ? 1 : def!.chapter,
      title: ch1 ? (state.nation === 'malaysia' ? 'Chapter 1 — Defense of Melaka' : 'Chapter 1 — The Palapa Oath') : def!.title,
      location: ch1 ? (state.nation === 'malaysia' ? 'Melaka harbor entrance' : 'Majapahit outpost') : def!.location,
      story: ch1 ? (state.nation === 'malaysia' ? 'Pirate ships force the harbour entrance. Keep the harbour gate standing.' : 'A royal courier carries the oath to the outpost. Keep the courier alive.') : def!.story,
      unlocked: campaignStageUnlocked(state, id),
      firstClear: !!(p && p.firstClear),
      stars: p && p.stars ? p.stars : 0,
      attempts: p ? p.attempts : 0,
      reward: ch1 ? { heroExp: CAMPAIGN_FIRST_CLEAR_REWARD.heroExp, timber: CAMPAIGN_FIRST_CLEAR_REWARD.timber, food: 0, gold: 0 } : def!.reward,
      replayReward: CAMPAIGN_REPLAY_REWARD,
      heroLevel: hero ? hero.level : 1
    };
  });
}

const rpcCampaignList: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  return respond(state, { stages: campaignListView(state) });
};
