using System;

namespace CrownOfDynasties.Models
{
    // Package 22 — research, troop tiers, specialists, Lord Talents and gear (progression_view).
    [Serializable] public class ResearchCost { public int gold; public int food; }

    [Serializable]
    public class ResearchNodeInfo
    {
        public string id, name, summary, effectNow, effectNext, requirement, reason;
        public int level, maxLevel, seconds;
        public ResearchCost cost;
        public bool canResearch, researching, locked;
    }

    [Serializable] public class ResearchBranchInfo { public string id, name; public ResearchNodeInfo[] nodes; }
    // JsonUtility turns a null "active" into an empty object, so check Running, not null.
    [Serializable] public class ActiveResearchInfo { public string researchId, name; public long finishAt; public int secondsLeft; public bool Running => !string.IsNullOrEmpty(researchId); }

    [Serializable]
    public class ResearchInfo
    {
        public int academy;
        public ActiveResearchInfo active;
        public ResearchBranchInfo[] branches;
    }

    [Serializable]
    public class TalentInfo
    {
        public string key, tree, name, effectNow, effectNext, reason;
        public int level, maxLevel;
        public bool canUpgrade;
    }

    [Serializable] public class TalentsInfo { public int points, earned, resetGold; public TalentInfo[] talents; }

    [Serializable] public class SpecialistCost { public int food, timber, gold; }
    [Serializable] public class SpecialistTraining { public int amount; public long finishAt; }

    [Serializable]
    public class SpecialistInfo
    {
        public string kind, name, building, effect;
        public int buildingLevel, count, capacity;
        public SpecialistCost cost;
        public SpecialistTraining training;
    }

    [Serializable] public class TroopTierInfo { public string type; public int tier; public float power, cost; }

    [Serializable]
    public class GearItemInfo
    {
        public string uid, recipeId, name, slot, rarity, rarityName, stat, heroId;
        public int percent;
    }

    [Serializable] public class GearRarityInfo { public string id, name; public float multiplier; public int forge, scrap, gold; }
    [Serializable] public class GearPresetInfo { public string name, heroId; public bool saved; public int count; }

    [Serializable]
    public class GearSetInfo
    {
        public int forge;
        public GearRarityInfo[] rarities;
        public GearItemInfo[] items;
        public GearPresetInfo[] presets;
    }

    [Serializable]
    public class ProgressionInfo
    {
        public ResearchInfo research;
        public TalentsInfo talents;
        public SpecialistInfo[] specialists;
        public TroopTierInfo[] tiers;
        public GearSetInfo gear;
    }

    [Serializable]
    public class ProgressionResponse : FtueResponse
    {
        public ProgressionInfo progression;
        public string completedResearch;
    }

    [Serializable] public class GearResponse : FtueResponse { public GearSetInfo gear; public int applied, missing; }
    [Serializable] public class TalentsResponse : FtueResponse { public TalentsInfo talents; }

    [Serializable] internal class ResearchStartRequest { public string researchId, requestId; }
    [Serializable] internal class TalentRequest { public string talent; }
    [Serializable] internal class SpecialistRequest { public string kind, requestId; public int amount; }
    [Serializable] internal class GearCombineRequest { public string[] uids; public string requestId; }
    [Serializable] internal class GearPresetRequest { public string name; }
}
