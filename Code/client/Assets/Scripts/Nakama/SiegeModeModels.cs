using System;

namespace CrownOfDynasties.Models
{
    // Packages 29 + 30: Daily and Endless Siege, Quick Play (server: siege_modes.ts).
    [Serializable]
    public class DailySiegeInfo
    {
        public string variantId;
        public string name;
        public string tagline;
        public string rules;
        public string rewardText;
        public bool cleared;
        public int attempts;
        public string tomorrow;
        public int practiceWrits;
        public int mentorTokens;
        public string mentorHero;
    }

    [Serializable]
    public class EndlessRank
    {
        public int rank;
        public string name;
        public int waves;
        public bool you;
    }

    [Serializable]
    public class EndlessSiegeInfo
    {
        public int best;
        public int runs;
        public int waves;
        public EndlessRank[] top;
        public int yourRank;
    }

    [Serializable]
    public class SiegeModesInfo
    {
        public bool unlocked;
        public int configVersion;
        public long resetAt;
        public DailySiegeInfo daily;
        public EndlessSiegeInfo endless;
        public int lifetimeDailyClears;
    }

    [Serializable]
    public class SiegeModesResponse : FtueResponse
    {
        public SiegeModesInfo modes;
    }

    [Serializable]
    public class SiegeModeReward
    {
        public int food;
        public int timber;
        public int stone;
        public int gold;
    }

    [Serializable]
    public class DailySiegeFinishResponse : FtueResponse
    {
        public bool victory;
        public string variantId;
        public string name;
        public SiegeModeReward reward;
        public string rewardText;
        public bool rewardAlreadyClaimed;
        public int stars;
        public string tomorrow;
        public bool practice;
    }

    [Serializable]
    public class EndlessSiegeFinishResponse : FtueResponse
    {
        public bool victory;
        public int waves;
        public int best;
        public bool newBest;
        public int yourRank;
        public EndlessRank[] top;
    }

    [Serializable]
    public class QuickPlayInfo
    {
        public string action; // objective | daily_siege | claim | build | endless
        public string screen;
        public string building;
        public string title;
        public string detail;
        public int minutes;
    }

    [Serializable]
    public class QuickPlayResponse : FtueResponse
    {
        public QuickPlayInfo quick;
    }
}
