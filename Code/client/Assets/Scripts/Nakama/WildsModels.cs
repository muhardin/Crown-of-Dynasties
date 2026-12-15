using System;

namespace CrownOfDynasties.Models
{
    // Package 59: tribe warbands and the Behemoth Lairs (wilds.ts).
    [Serializable] public class TribeInfo { public string id, name, kind; }
    [Serializable] public class TribeSquadInfo { public string tribeId, name; public int power; public long until; }
    [Serializable] public class TribeAllianceInfo { public bool on; public int hireGold; public int squadPower; public bool hiredToday; public TribeSquadInfo squad; public TribeInfo[] tribes; public string[] rules; }
    [Serializable] public class TribeAllianceResponse : FtueResponse { public TribeAllianceInfo alliance; public TribeSquadInfo hired; }

    [Serializable] public class LairHunter { public string name; public long damage; }
    [Serializable]
    public class LairInfo
    {
        public string id, name, summon, reward; public float x, y; public long hp, maxHp, huntUntil;
        public int hunters, strikesLeft; public bool tamed; public LairHunter[] ranking;
    }
    [Serializable] public class LairGuild { public string tag, name; }
    [Serializable] public class BehemothInfo { public bool on; public LairGuild guild; public int minHunters, huntSec, strikesPerHunt; public LairInfo[] lairs; public string[] rules; }
    [Serializable] public class BehemothClaim { public int gold, gems; }
    [Serializable]
    public class BehemothResponse : FtueResponse
    {
        public BehemothInfo behemoth; public long damage; public int gold; public int wounded; public int hunters; public bool tamed; public string note; public BehemothClaim claimed;
    }
    [Serializable] public class BehemothSummonResponse : FtueResponse { public string summoned; public string text; }
}
