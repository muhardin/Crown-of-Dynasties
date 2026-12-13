using System;

namespace CrownOfDynasties.Models
{
    // Package 23 response models (server/src/daily.ts and chapters.ts). Rewards arrive as ready-made
    // text (rewardText) because JsonUtility cannot read the server's item maps.

    [Serializable]
    public class DailyQuest
    {
        public string id;
        public string title;
        public int target;
        public int progress;
        public int points;
        public string screen;
        public string rewardText;
        public bool boosted;
        public bool done;
        public bool claimed;
    }

    [Serializable]
    public class DailyChest
    {
        public int tier;
        public int points;
        public string rewardText;
        public bool claimed;
        public bool canClaim;
    }

    [Serializable]
    public class DailyEventBonus
    {
        public string id;
        public string title;
        public int target;
        public int progress;
        public string rewardText;
        public string screen;
        public bool done;
        public bool claimed;
    }

    [Serializable]
    public class DailyEvent
    {
        public string id;
        public string name;
        public string icon;
        public string description;
        public DailyEventBonus bonus;
    }

    [Serializable]
    public class CalendarDay
    {
        public string id;
        public string name;
        public string icon;
        public string description;
        public double startsAt;
        public bool today;
    }

    [Serializable]
    public class AchievementView
    {
        public string id;
        public string title;
        public string detail;
        public int value;
        public int tier;
        public int tiers;
        public int target;
        public bool canClaim;
        public string rewardText;
    }

    [Serializable]
    public class TreasuryView
    {
        public double since;
        public int elapsedSec;
        public int capSec;
        public bool full;
        public bool canClaim;
        public bool boosted;
        public string pendingText;
    }

    [Serializable]
    public class DailyView
    {
        public int day;
        public double resetAt;
        public DailyQuest[] quests;
        public int points;
        public DailyChest[] chests;
        public DailyEvent @event;
        public CalendarDay[] calendar;
        public AchievementView[] achievements;
        public TreasuryView treasury;
        public int claimable;
    }

    [Serializable]
    public class DailyResponse : FtueResponse
    {
        public DailyView daily;
        public string grantedText;
    }

    [Serializable]
    public class CampaignStageReward
    {
        public int heroExp;
        public int timber;
        public int food;
        public int gold;
    }

    [Serializable]
    public class CampaignStageView
    {
        public string id;
        public int chapter;
        public string title;
        public string location;
        public string story;
        public bool unlocked;
        public bool firstClear;
        public int stars;
        public int attempts;
        public CampaignStageReward reward;
        public CampaignStageReward replayReward;
        public int heroLevel;
    }

    [Serializable]
    public class CampaignListResponse : FtueResponse
    {
        public CampaignStageView[] stages;
    }
}
