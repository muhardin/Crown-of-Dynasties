using System;

namespace CrownOfDynasties.Models
{
    // Package 26 (VIP) and package 32 (Battle Pass, weekly chapters). Field names match the server JSON.

    [Serializable] public class VipLevelRow { public int level; public long points; public string[] perks; public bool current; }
    [Serializable] public class VipGranted { public int vipPoints; public long gold; }

    [Serializable]
    public class VipInfo
    {
        public int level, maxLevel, streak, todayPoints;
        public long points, nextAt;
        public bool canClaim, chestClaimed;
        public string[] perkText;
        public VipLevelRow[] levels;
        public string note;
    }

    [Serializable] public class VipResponse : FtueResponse { public VipInfo vip; public VipGranted granted; public bool levelUp; }

    [Serializable] public class PassTierRow { public int tier, xp; public bool reached, freeClaimed, premiumClaimed; public string free, premium; }
    [Serializable] public class PassChallenge { public string id, title; public int target, progress, xp; public bool claimed; }
    [Serializable] public class PassChapter { public string title, story; public bool cleared; public PassChallenge[] challenges; }
    [Serializable] public class PassChapterRow { public int week; public string title; public bool cleared, current; }
    [Serializable] public class PassSeason { public string id, name; public int daysLeft, week, weeks; }
    [Serializable] public class PassFinale { public string reward; public bool canClaim, claimed; }

    [Serializable]
    public class PassInfo
    {
        public PassSeason season;
        public int xp, tier, xpPerTier, maxTier;
        public PassTierRow[] tiers;
        public bool premium;
        public string premiumOffer, howToEarn;
        public PassChapter chapter;
        public PassChapterRow[] chapters;
        public PassFinale finale;
    }

    [Serializable] public class PassResponse : FtueResponse { public PassInfo pass; public string grantedText; public bool chapterCleared; }
}
