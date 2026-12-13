using System;

namespace CrownOfDynasties.Models
{
    // Package 21 — the city as the server describes it (get_city).
    [Serializable]
    public class CityCost
    {
        public int food;
        public int timber;
        public int stone;
        public int gold;
    }

    [Serializable]
    public class CityBuildingInfo
    {
        public string key;
        public string name;
        public string group;
        public string summary;
        public int level;
        public int maxLevel;
        public int unlockCastle;
        public bool unlocked;
        public bool upgrading;
        public long startAt;
        public long finishAt;
        public string effectNow;
        public string effectNext;
        public CityCost cost;
        public int seconds;
        public bool canUpgrade;
        public string reason;
        public string requirement;
    }

    [Serializable]
    public class CityBuilders
    {
        public int busy;
        public int total;
    }

    [Serializable]
    public class CityInfo
    {
        public int castleLevel;
        public int maxLevel;
        public CityBuilders builders;
        public int vaultProtected;
        public CityBuildingInfo[] buildings;

        public CityBuildingInfo Find(string key)
        {
            if (buildings != null) foreach (var b in buildings) if (b.key == key) return b;
            return null;
        }
    }

    [Serializable]
    public class CityResponse : FtueResponse
    {
        public CityInfo city;
        public string[] completed;
    }
}
