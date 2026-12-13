type NationId = 'indonesia' | 'malaysia' | 'china' | 'japan' | 'germany' | 'thailand' | 'vietnam' | 'turkey' | 'britain';
type HeroRole = 'infantry' | 'cavalry' | 'ranged' | 'support' | 'commander';
type HeroRarity = 'starter' | 'rare' | 'epic' | 'legendary';
type AcquisitionType = 'free_starter' | 'free_campaign' | 'free_guild' | 'premium_pack';

interface HeroDefinition {
  id: string;
  nation: NationId;
  name: string;
  title: string;
  rarity: HeroRarity;
  role: HeroRole;
  acquisition: AcquisitionType;
  basePower: number;
  quote: string;
  stats: {
    hp: number;
    attack: number;
    defense: number;
    critRate: number;
    attackSpeed: number;
  };
  skills: {
    ultimateName: string;
    ultimateDesc: string;
    armyBuffType: string;
    armyBuffPercent: number;
  };
  lore: {
    chapter1: string;
    chapter2: string;
    chapter3: string;
  };
}

const LAUNCH_HEROES: HeroDefinition[] = [
  // ================= INDONESIA (5) =================
  {
    id: 'id_pattimura',
    nation: 'indonesia',
    name: 'Pattimura',
    title: 'Defender of Maluku',
    rarity: 'starter',
    role: 'infantry',
    acquisition: 'free_starter',
    basePower: 500,
    quote: 'Though old men fall, young warriors will rise to guard these shores.',
    stats: { hp: 2800, attack: 260, defense: 240, critRate: 0.1, attackSpeed: 1.1 },
    skills: {
      ultimateName: 'Parang Salawaku',
      ultimateDesc: 'Strikes frontline enemies for 210% damage and raises Infantry Defense by 15%.',
      armyBuffType: 'infantry_attack',
      armyBuffPercent: 10
    },
    lore: {
      chapter1: 'Born Thomas Matulessy in Saparua, he trained local militias to defend the spice islands.',
      chapter2: 'Leading a daring dawn assault, he captured Fort Duurstede against overwhelming odds.',
      chapter3: 'His unwavering courage became an enduring symbol of resistance across the archipelago.'
    }
  },
  {
    id: 'id_raden_wijaya',
    nation: 'indonesia',
    name: 'Raden Wijaya',
    title: 'Founder of Majapahit',
    rarity: 'rare',
    role: 'support',
    acquisition: 'free_campaign',
    basePower: 750,
    quote: 'From the bitter maja fruit, a golden empire shall bloom.',
    stats: { hp: 2400, attack: 210, defense: 230, critRate: 0.06, attackSpeed: 1.0 },
    skills: {
      ultimateName: 'Tarik Forest Decree',
      ultimateDesc: 'Shields all allies and boosts energy recovery for 6 seconds.',
      armyBuffType: 'construction_speed',
      armyBuffPercent: 15
    },
    lore: {
      chapter1: 'Surviving the fall of Singhasari, Raden Wijaya cleared the Tarik forest to build a new capital.',
      chapter2: 'With brilliant diplomacy and timing, he outmaneuvered invading fleets and united East Java.',
      chapter3: 'Crowned first monarch of Majapahit, he laid the foundation for a maritime golden age.'
    }
  },
  {
    id: 'id_cut_nyak_dien',
    nation: 'indonesia',
    name: 'Cut Nyak Dien',
    title: 'Lioness of Aceh',
    rarity: 'epic',
    role: 'ranged',
    acquisition: 'free_campaign',
    basePower: 950,
    quote: 'We will never surrender a single step of our homeland.',
    stats: { hp: 2200, attack: 340, defense: 180, critRate: 0.18, attackSpeed: 1.25 },
    skills: {
      ultimateName: 'Rencong Ambush',
      ultimateDesc: 'Deals 310% single-target damage with guaranteed critical strike in forest terrain.',
      armyBuffType: 'ranged_attack',
      armyBuffPercent: 20
    },
    lore: {
      chapter1: 'Raised in a noble Acehnese family, she rallied warriors across northern Sumatra.',
      chapter2: 'Commanding guerrilla columns from mountain strongholds, she outlasted siege after siege.',
      chapter3: 'Her fierce resolve inspired generations of defenders across Nusantara.'
    }
  },
  {
    id: 'id_raden_patah',
    nation: 'indonesia',
    name: 'Raden Patah',
    title: 'Sultan of Demak',
    rarity: 'epic',
    role: 'support',
    acquisition: 'free_guild',
    basePower: 950,
    quote: 'Wisdom and faith build walls stronger than stone.',
    stats: { hp: 2600, attack: 220, defense: 260, critRate: 0.07, attackSpeed: 1.0 },
    skills: {
      ultimateName: 'Light of Demak',
      ultimateDesc: 'Heals all allied heroes for 25% Max HP and cleanses debuffs.',
      armyBuffType: 'research_speed',
      armyBuffPercent: 18
    },
    lore: {
      chapter1: 'A scholar-prince who established Demak as a center of learning and maritime trade.',
      chapter2: 'He united coastal ports into a thriving network of scholarship and naval defense.',
      chapter3: 'His legacy shines in the Great Mosque of Demak and centuries of cultural harmony.'
    }
  },
  {
    id: 'id_gajah_mada',
    nation: 'indonesia',
    name: 'Gajah Mada',
    title: 'Mahapatih of Majapahit',
    rarity: 'legendary',
    role: 'infantry',
    acquisition: 'premium_pack',
    basePower: 1200,
    quote: 'I will not taste palapa until the Nusantara is united.',
    stats: { hp: 4500, attack: 320, defense: 410, critRate: 0.08, attackSpeed: 1.0 },
    skills: {
      ultimateName: 'Sumpah Palapa',
      ultimateDesc: 'Slams the ground for 280% AoE damage and stuns enemies for 2.5 seconds.',
      armyBuffType: 'infantry_hp',
      armyBuffPercent: 25
    },
    lore: {
      chapter1: 'Rising through the Bhayangkara royal guard, Gajah Mada proved unmatched in loyalty and strategy.',
      chapter2: 'Before the Majapahit court, he swore the legendary Sumpah Palapa to unite the archipelago.',
      chapter3: 'Under his command, Majapahit reached its zenith across Southeast Asian seas.'
    }
  },

  // ================= MALAYSIA (5) =================
  {
    id: 'my_parameswara',
    nation: 'malaysia',
    name: 'Parameswara',
    title: 'Founder of Melaka',
    rarity: 'starter',
    role: 'commander',
    acquisition: 'free_starter',
    basePower: 500,
    quote: 'Where a mouse-deer stands tall against hounds, there a great kingdom shall rise.',
    stats: { hp: 2700, attack: 240, defense: 250, critRate: 0.08, attackSpeed: 1.0 },
    skills: {
      ultimateName: 'Royal Harbor Decree',
      ultimateDesc: 'Inspires allies, increasing Attack and Defense by 15% for 8 seconds.',
      armyBuffType: 'gathering_speed',
      armyBuffPercent: 15
    },
    lore: {
      chapter1: 'Witnessing a brave mousedeer outwit his hunting dogs, he chose the Bertam river mouth for a new city.',
      chapter2: 'He transformed a quiet fishing village into the richest crossroads of maritime trade.',
      chapter3: 'Melaka grew into a legendary sultanate linking East and West.'
    }
  },
  {
    id: 'my_tok_janggut',
    nation: 'malaysia',
    name: 'Tok Janggut',
    title: 'Defender of Pasir Puteh',
    rarity: 'rare',
    role: 'ranged',
    acquisition: 'free_campaign',
    basePower: 750,
    quote: 'Honor is worth more than silver or gold.',
    stats: { hp: 2150, attack: 300, defense: 185, critRate: 0.14, attackSpeed: 1.15 },
    skills: {
      ultimateName: 'Kelantan Volley',
      ultimateDesc: 'Fires a piercing volley dealing 240% damage to backline targets.',
      armyBuffType: 'ranged_attack',
      armyBuffPercent: 15
    },
    lore: {
      chapter1: 'A respected elder and martial master from Kelantan who stood up for his people.',
      chapter2: 'Leading villagers from Pasir Puteh, he held the frontier with fierce determination.',
      chapter3: 'His name remains honored as a symbol of courage and dignity.'
    }
  },
  {
    id: 'my_tun_perak',
    nation: 'malaysia',
    name: 'Tun Perak',
    title: 'Bendahara of Melaka',
    rarity: 'epic',
    role: 'support',
    acquisition: 'free_campaign',
    basePower: 950,
    quote: 'A wise strategist wins the war before drawing a single blade.',
    stats: { hp: 2550, attack: 230, defense: 270, critRate: 0.07, attackSpeed: 1.0 },
    skills: {
      ultimateName: 'Torchlight Stratagem',
      ultimateDesc: 'Confuses enemy formations, reducing enemy Attack by 25% for 6 seconds.',
      armyBuffType: 'garrison_defense',
      armyBuffPercent: 20
    },
    lore: {
      chapter1: 'Summoned from Klang, Tun Perak brought families alongside his warriors to inspire them to fight.',
      chapter2: 'He famously lined coastal hills with torches at night, deceiving an entire invading fleet.',
      chapter3: 'Serving four Sultans, he guided Melaka through its golden age.'
    }
  },
  {
    id: 'my_mat_kilau',
    nation: 'malaysia',
    name: 'Mat Kilau',
    title: 'Warrior of Pahang',
    rarity: 'epic',
    role: 'cavalry',
    acquisition: 'free_guild',
    basePower: 950,
    quote: 'Move like river water, strike like lightning.',
    stats: { hp: 3100, attack: 330, defense: 260, critRate: 0.13, attackSpeed: 1.15 },
    skills: {
      ultimateName: 'Pahang Counter-Strike',
      ultimateDesc: 'Dashes through enemy lines for 260% damage and boosts Cavalry speed.',
      armyBuffType: 'cavalry_attack',
      armyBuffPercent: 20
    },
    lore: {
      chapter1: 'Master of Silat from Pulau Tawar, trained since youth in jungle navigation.',
      chapter2: 'He led swift raids across Pahang rivers, vanishing before pursuers could regroup.',
      chapter3: 'His legend endures across the Malay Peninsula.'
    }
  },
  {
    id: 'my_hang_tuah',
    nation: 'malaysia',
    name: 'Hang Tuah',
    title: 'Laksamana of Melaka',
    rarity: 'legendary',
    role: 'infantry',
    acquisition: 'premium_pack',
    basePower: 1200,
    quote: 'Takkan Melayu hilang di dunia — Malay shall never vanish from the earth.',
    stats: { hp: 4100, attack: 420, defense: 350, critRate: 0.16, attackSpeed: 1.25 },
    skills: {
      ultimateName: 'Keris Taming Sari',
      ultimateDesc: 'Unleashes 5 rapid Silat strikes for 350% damage and grants 3s invulnerability.',
      armyBuffType: 'infantry_attack',
      armyBuffPercent: 25
    },
    lore: {
      chapter1: 'Raised in Kampung Duyong with four sworn brothers, his Silat mastery earned royal notice.',
      chapter2: 'Wielding the mystical keris Taming Sari, he guarded Melaka on land and sea.',
      chapter3: 'His loyalty and martial brilliance made him the greatest Laksamana in history.'
    }
  },

  // ================= CHINA (5) =================
  {
    id: 'cn_qin_shi_huang',
    nation: 'china',
    name: 'Qin Shi Huang',
    title: 'First Emperor',
    rarity: 'starter',
    role: 'commander',
    acquisition: 'free_starter',
    basePower: 500,
    quote: 'One script, one road, one empire beneath Heaven.',
    stats: { hp: 2800, attack: 250, defense: 260, critRate: 0.08, attackSpeed: 1.0 },
    skills: {
      ultimateName: 'Terracotta Vanguard',
      ultimateDesc: 'Summons stone guardians that absorb 20% damage for the team.',
      armyBuffType: 'construction_speed',
      armyBuffPercent: 15
    },
    lore: {
      chapter1: 'Ascending the Qin throne young, he envisioned uniting seven warring states.',
      chapter2: 'He standardized laws, currency, and built the Great Wall across northern ridges.',
      chapter3: 'His terracotta legions still stand watch over his monumental legacy.'
    }
  },
  {
    id: 'cn_hua_mulan',
    nation: 'china',
    name: 'Hua Mulan',
    title: 'Blade of the Frontier',
    rarity: 'rare',
    role: 'ranged',
    acquisition: 'free_campaign',
    basePower: 750,
    quote: 'Duty knows no fear on the northern wind.',
    stats: { hp: 2250, attack: 310, defense: 195, critRate: 0.15, attackSpeed: 1.2 },
    skills: {
      ultimateName: 'Moonlight Arrow',
      ultimateDesc: 'Fires a volley of 3 arrows dealing 250% damage in a cone.',
      armyBuffType: 'ranged_attack',
      armyBuffPercent: 15
    },
    lore: {
      chapter1: 'Taking her aging father’s armor and bow, she rode to the northern frontier.',
      chapter2: 'Through twelve years of harsh campaigns, her archery and courage won every honor.',
      chapter3: 'Refusing high office, she returned home as a timeless legend.'
    }
  },
  {
    id: 'cn_guan_yu',
    nation: 'china',
    name: 'Guan Yu',
    title: 'Lord of the Crescent Blade',
    rarity: 'epic',
    role: 'infantry',
    acquisition: 'free_campaign',
    basePower: 950,
    quote: 'A true warrior never abandons his sworn oath.',
    stats: { hp: 3600, attack: 350, defense: 310, critRate: 0.12, attackSpeed: 1.05 },
    skills: {
      ultimateName: 'Green Dragon Cleave',
      ultimateDesc: 'Sweeps his Guan Dao for 290% AoE damage and reduces enemy Defense.',
      armyBuffType: 'infantry_attack',
      armyBuffPercent: 20
    },
    lore: {
      chapter1: 'Sworn brother of Liu Bei and Zhang Fei in the Peach Garden.',
      chapter2: 'Wielding the Green Dragon Crescent Blade, he broke enemy lines single-handedly.',
      chapter3: 'Revered for centuries as the paragon of loyalty and righteousness.'
    }
  },
  {
    id: 'cn_zhuge_liang',
    nation: 'china',
    name: 'Zhuge Liang',
    title: 'Sleeping Dragon',
    rarity: 'legendary',
    role: 'support',
    acquisition: 'premium_pack',
    basePower: 1150,
    quote: 'Borrow the east wind, and victory is already yours.',
    stats: { hp: 2700, attack: 380, defense: 250, critRate: 0.12, attackSpeed: 1.1 },
    skills: {
      ultimateName: 'Eight Trigrams Formation',
      ultimateDesc: 'Summons a storm dealing 300% AoE damage and silencing enemies for 2s.',
      armyBuffType: 'research_speed',
      armyBuffPercent: 25
    },
    lore: {
      chapter1: 'Visited three times in his thatched cottage, he unveiled the grand strategy of three realms.',
      chapter2: 'At Red Cliffs, his mastery of wind and fire shattered an armada.',
      chapter3: 'His name remains synonymous with supreme tactical genius.'
    }
  },
  {
    id: 'cn_lu_bu',
    nation: 'china',
    name: 'Lu Bu',
    title: 'God of War',
    rarity: 'legendary',
    role: 'cavalry',
    acquisition: 'premium_pack',
    basePower: 1250,
    quote: 'Among men, Lu Bu; among steeds, Red Hare!',
    stats: { hp: 4000, attack: 450, defense: 320, critRate: 0.18, attackSpeed: 1.2 },
    skills: {
      ultimateName: 'Sky Piercer Rampage',
      ultimateDesc: 'Charges through all enemies for 360% damage and gains lifesteal.',
      armyBuffType: 'cavalry_attack',
      armyBuffPercent: 28
    },
    lore: {
      chapter1: 'Unmatched with halberd and bow, he rode the legendary Red Hare across battlefields.',
      chapter2: 'At Hulao Pass, three famed brothers fought together just to hold him back.',
      chapter3: 'No warrior of the Three Kingdoms ever matched his raw battlefield fury.'
    }
  },

  // ================= JAPAN (5) =================
  {
    id: 'jp_hideyoshi',
    nation: 'japan',
    name: 'Toyotomi Hideyoshi',
    title: 'The Great Unifier',
    rarity: 'starter',
    role: 'commander',
    acquisition: 'free_starter',
    basePower: 500,
    quote: 'Build a castle in one night, and the realm will bow by dawn.',
    stats: { hp: 2650, attack: 230, defense: 245, critRate: 0.08, attackSpeed: 1.0 },
    skills: {
      ultimateName: 'Sunomata Miracle',
      ultimateDesc: 'Fortifies allies, granting a shield and +15% Attack Speed.',
      armyBuffType: 'construction_speed',
      armyBuffPercent: 18
    },
    lore: {
      chapter1: 'Starting as a humble sandal-bearer, his wit won the trust of Oda Nobunaga.',
      chapter2: 'He famously raised Sunomata Castle overnight to secure a vital river crossing.',
      chapter3: 'He unified Japan through diplomacy, engineering, and bold ambition.'
    }
  },
  {
    id: 'jp_tomoe_gozen',
    nation: 'japan',
    name: 'Tomoe Gozen',
    title: 'Onna-Musha Legend',
    rarity: 'rare',
    role: 'ranged',
    acquisition: 'free_campaign',
    basePower: 750,
    quote: 'A warrior worth a thousand rides into the storm.',
    stats: { hp: 2200, attack: 315, defense: 190, critRate: 0.16, attackSpeed: 1.2 },
    skills: {
      ultimateName: 'Crimson Naginata & Bow',
      ultimateDesc: 'Fires precision arrows for 250% damage and pierces armor.',
      armyBuffType: 'ranged_attack',
      armyBuffPercent: 15
    },
    lore: {
      chapter1: 'Famed as a fearless archer and rider during the Genpei War.',
      chapter2: 'Leading the vanguard, she rode down rival champions against impossible odds.',
      chapter3: 'Chronicled in epic tales as the greatest female samurai of her age.'
    }
  },
  {
    id: 'jp_tokugawa_ieyasu',
    nation: 'japan',
    name: 'Tokugawa Ieyasu',
    title: 'Lord of Patience',
    rarity: 'epic',
    role: 'infantry',
    acquisition: 'free_campaign',
    basePower: 950,
    quote: 'Wait until the nightingale sings, and the peace of centuries begins.',
    stats: { hp: 4100, attack: 270, defense: 390, critRate: 0.06, attackSpeed: 0.95 },
    skills: {
      ultimateName: 'Edo Bastion',
      ultimateDesc: 'Taunts nearby enemies and boosts team Defense by 35% for 6 seconds.',
      armyBuffType: 'infantry_hp',
      armyBuffPercent: 22
    },
    lore: {
      chapter1: 'Enduring years as a political hostage, he mastered patience and statecraft.',
      chapter2: 'At Sekigahara, his calculated alliances secured supremacy over all clans.',
      chapter3: 'He founded the Edo Shogunate, bringing 250 years of peace.'
    }
  },
  {
    id: 'jp_miyamoto_musashi',
    nation: 'japan',
    name: 'Miyamoto Musashi',
    title: 'Sword Saint',
    rarity: 'legendary',
    role: 'infantry',
    acquisition: 'premium_pack',
    basePower: 1180,
    quote: 'Perceive that which cannot be seen with the eye.',
    stats: { hp: 3800, attack: 435, defense: 310, critRate: 0.2, attackSpeed: 1.3 },
    skills: {
      ultimateName: 'Niten Ichi-ryu',
      ultimateDesc: 'Dual-blade flurry dealing 340% damage and ignoring 40% Defense.',
      armyBuffType: 'infantry_attack',
      armyBuffPercent: 24
    },
    lore: {
      chapter1: 'Undefeated in over sixty duels, Musashi wandered Japan seeking mastery.',
      chapter2: 'He pioneered the two-sword style and defeated famed rivals at Ganryu Island.',
      chapter3: 'He penned The Book of Five Rings, immortalizing his philosophy of strategy.'
    }
  },
  {
    id: 'jp_oda_nobunaga',
    nation: 'japan',
    name: 'Oda Nobunaga',
    title: 'Demon King of the Sixth Heaven',
    rarity: 'legendary',
    role: 'ranged',
    acquisition: 'premium_pack',
    basePower: 1220,
    quote: 'Tenka Fubu — Rule the realm by force of arms.',
    stats: { hp: 3300, attack: 440, defense: 270, critRate: 0.16, attackSpeed: 1.15 },
    skills: {
      ultimateName: 'Nagashino Matchlock Volley',
      ultimateDesc: 'Commands rotating riflemen to deal 330% AoE damage and stun Cavalry.',
      armyBuffType: 'rally_attack',
      armyBuffPercent: 25
    },
    lore: {
      chapter1: 'Mocked as the Fool of Owari, Nobunaga shattered expectations with bold tactics.',
      chapter2: 'At Nagashino, his rotating matchlock volleys crushed the finest cavalry in Japan.',
      chapter3: 'He swept away old barriers and ignited the unification of the Sengoku era.'
    }
  },

  // ================= GERMANY (5) =================
  {
    id: 'de_siegfried',
    nation: 'germany',
    name: 'Siegfried',
    title: 'The Dragon Slayer',
    rarity: 'starter',
    role: 'infantry',
    acquisition: 'free_starter',
    basePower: 500,
    quote: 'No dragon’s fire can melt a fearless heart.',
    stats: { hp: 2900, attack: 265, defense: 255, critRate: 0.1, attackSpeed: 1.05 },
    skills: {
      ultimateName: 'Balmung Strike',
      ultimateDesc: 'Cleaves enemies for 220% damage and grants a damage-reduction shield.',
      armyBuffType: 'infantry_attack',
      armyBuffPercent: 12
    },
    lore: {
      chapter1: 'Forging the legendary blade Balmung, Siegfried ventured into the Rhine valleys.',
      chapter2: 'He slew the fearsome dragon Fafnir, gaining near-invulnerable skin.',
      chapter3: 'His heroic saga became the cornerstone of Germanic legend.'
    }
  },
  {
    id: 'de_hildegard',
    nation: 'germany',
    name: 'Hildegard von Bingen',
    title: 'Voice of Light',
    rarity: 'rare',
    role: 'support',
    acquisition: 'free_campaign',
    basePower: 750,
    quote: 'Knowledge heals both body and kingdom.',
    stats: { hp: 2450, attack: 205, defense: 235, critRate: 0.06, attackSpeed: 1.0 },
    skills: {
      ultimateName: 'Rhine Sanctuary',
      ultimateDesc: 'Heals all allies for 24% Max HP and boosts Defense by 15%.',
      armyBuffType: 'hospital_healing',
      armyBuffPercent: 20
    },
    lore: {
      chapter1: 'A polymath, healer, and composer along the banks of the Rhine.',
      chapter2: 'Her medical treatises and remedies saved countless soldiers and townsfolk.',
      chapter3: 'Remembered across Europe as a beacon of wisdom and healing.'
    }
  },
  {
    id: 'de_bismarck',
    nation: 'germany',
    name: 'Otto von Bismarck',
    title: 'The Iron Chancellor',
    rarity: 'epic',
    role: 'support',
    acquisition: 'free_campaign',
    basePower: 950,
    quote: 'Great questions are decided by iron and blood.',
    stats: { hp: 2900, attack: 260, defense: 300, critRate: 0.08, attackSpeed: 1.0 },
    skills: {
      ultimateName: 'Iron Diplomacy',
      ultimateDesc: 'Buffs allied Army Attack by 25% and reduces enemy Armor.',
      armyBuffType: 'gold_production',
      armyBuffPercent: 25
    },
    lore: {
      chapter1: 'A master statesman who reshaped European alliances through sharp strategy.',
      chapter2: 'He united fragmented states into a single industrial and military powerhouse.',
      chapter3: 'His realpolitik remains studied by leaders around the world.'
    }
  },
  {
    id: 'de_barbarossa',
    nation: 'germany',
    name: 'Frederick Barbarossa',
    title: 'Redbeard Emperor',
    rarity: 'epic',
    role: 'cavalry',
    acquisition: 'free_guild',
    basePower: 980,
    quote: 'Ride beneath the Imperial Eagle and never yield.',
    stats: { hp: 3500, attack: 340, defense: 310, critRate: 0.12, attackSpeed: 1.1 },
    skills: {
      ultimateName: 'Gothic Knight Charge',
      ultimateDesc: 'Heavy cavalry charge dealing 280% damage and knocking back foes.',
      armyBuffType: 'cavalry_hp',
      armyBuffPercent: 22
    },
    lore: {
      chapter1: 'Chosen King of Germany, he sought to restore imperial glory across Europe.',
      chapter2: 'Leading armored knights, he campaigned from the Alps to distant frontiers.',
      chapter3: 'Legend says the Redbeard Emperor still sleeps beneath the Kyffhäuser mountain.'
    }
  },
  {
    id: 'de_charlemagne',
    nation: 'germany',
    name: 'Charlemagne',
    title: 'Father of Europe',
    rarity: 'legendary',
    role: 'commander',
    acquisition: 'premium_pack',
    basePower: 1220,
    quote: 'To have another language is to possess a second soul.',
    stats: { hp: 4300, attack: 370, defense: 390, critRate: 0.12, attackSpeed: 1.05 },
    skills: {
      ultimateName: 'Paladin Crusade',
      ultimateDesc: 'Rallies all heroes with +30% Attack and deals 300% radiant AoE damage.',
      armyBuffType: 'rally_capacity',
      armyBuffPercent: 20
    },
    lore: {
      chapter1: 'Inheriting the Frankish crown, he expanded his realm from the Rhine to the Pyrenees.',
      chapter2: 'Crowned Emperor in Aachen, he sparked a renaissance of learning, law, and chivalry.',
      chapter3: 'His Twelve Paladins and golden crown became the ideal of medieval kingship.'
    }
  }
];
