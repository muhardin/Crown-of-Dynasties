using System;
using System.Collections.Generic;

namespace CrownOfDynasties.Models
{
    [Serializable]
    public class Coords
    {
        public int x;
        public int y;
    }

    [Serializable]
    public class ResourceWallet
    {
        public int food;
        public int timber;
        public int stone;
        public int ore;
        public int gold;
        public int gems;
    }

    [Serializable]
    public class BuildingState
    {
        public int level;
        public long upgradeFinishAt;
        public long upgradeStartAt; // 0 on upgrades started before it was recorded
    }

    [Serializable]
    public class BuildingsMap
    {
        public BuildingState castle;
        public BuildingState wall;
        public BuildingState barracks;
        public BuildingState farm;
        public BuildingState lumberMill;
        public BuildingState hospital;
        public BuildingState watchtower; // package 14
        public BuildingState embassy;    // package 14
        // Package 21: the rest of the city (null until the server has them)
        public BuildingState quarry, vault, academy, oreMine, forge, tavern, market, siegeWorkshop, warPavilion, monument;
    }

    [Serializable]
    public class TroopRoster
    {
        public int infantry;
        public int cavalry;
        public int ranged;
        public int siege;
    }

    [Serializable]
    public class TrainingQueue
    {
        public string troopType;
        public int amount;
        public long finishAt;
        public long startAt;
        public TroopRoster batch;
        public bool firstBatch;
    }

    [Serializable]
    public class UnlockedHero
    {
        public string heroId;
        public int level;
        public int stars;
        public int exp;
    }

    [Serializable]
    public class KingdomState
    {
        public string userId;
        public int rev; // goes up with every save on the server
        public string nation;
        public string castleName;
        public string guildId;
        public string guildTag;
        public int might;
        public Coords coords;
        public long lastResourceSync;
        public ResourceWallet resources;
        public BuildingsMap buildings;
        public TroopRoster troops;
        public TrainingQueue trainingQueue;
        public List<UnlockedHero> unlockedHeroes;
        public FtueState ftue;
        public KingdomGearItem[] gearItems; // package 10
        public ActiveBuffs activeBuffs;
        public KingdomProtection protection; // package 15
        public ResourceRates production; // UI Kit v1 HUD: per-hour production (view only)
        public int vipLevel;
        public long vipNextAt;           // package 26: points for the next VIP level (0 at the top)
        public ResourceRates caps;       // package 26: storage caps (production stops at the cap)
        public int realm;
        public PhonePlan phone;          // package 27: notices the phone shows by itself
    }

    [Serializable] public class ResourceRates { public long food; public long timber; public long stone; public long ore; public long gold; public long gems; }

    [Serializable] public class KingdomProtection { public long beginnerUntil; public long postDefeatUntil; }

    [Serializable] public class ActiveBuffs { public long shieldUntil; public long antiScoutUntil; public bool guardiansSealArmed; }

    [Serializable] public class KingdomGearItem { public string uid; public string recipeId; public string heroId; }

    [Serializable]
    public class HeroStats
    {
        public int hp;
        public int attack;
        public int defense;
        public float critRate;
        public float attackSpeed;
    }

    [Serializable]
    public class HeroSkills
    {
        public string ultimateName;
        public string ultimateDesc;
        public string armyBuffType;
        public int armyBuffPercent;
    }

    [Serializable]
    public class HeroLore
    {
        public string chapter1;
        public string chapter2;
        public string chapter3;
    }

    [Serializable]
    public class HeroDefinition
    {
        public string id;
        public string nation;
        public string name;
        public string title;
        public string rarity;
        public string role;
        public string acquisition;
        public int basePower;
        public string quote;
        public HeroStats stats;
        public HeroSkills skills;
        public HeroLore lore;
    }

    [Serializable]
    public class WorldTile
    {
        public string id;
        public string type;
        public int x;
        public int y;
        public string label;
        public int level;
        public string ownerUserId;
        public string nation;
    }

    [Serializable]
    public class ChooseNationResponse
    {
        public bool alreadyInitialized;
        public KingdomState kingdom;
        public HeroDefinition starterHero;
    }

    [Serializable]
    public class GetKingdomResponse
    {
        public bool initialized;
        public KingdomState kingdom;
        public Objective objective;
    }

    [Serializable]
    public class ListHeroesResponse
    {
        public int count;
        public List<HeroDefinition> heroes;
    }

    [Serializable]
    public class WorldMapResponse
    {
        public int kingdomId;
        public int tileCount;
        public List<WorldTile> tiles;
    }

    [Serializable]
    public class LevelUpHeroResponse
    {
        public UnlockedHero hero;
        public HeroLore unlockedLore;
        public KingdomState kingdom;
    }
}
