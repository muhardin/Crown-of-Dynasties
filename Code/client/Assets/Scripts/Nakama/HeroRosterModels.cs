using System;

namespace CrownOfDynasties.Models
{
    // Package 20 — the hero roster (hero_roster and the hero_* / tavern_exchange calls).
    [Serializable]
    public class RosterSkills
    {
        public string ultimateName, ultimateDesc, passiveType, passiveSlot, passiveText;
        public int passivePercent;
    }

    [Serializable] public class RosterLore { public int chapter; public string text, needs; public bool open; }

    [Serializable]
    public class RosterHero
    {
        public string id, name, title, nation, rarity, role, acquisition, howToGet, quote;
        public bool premium, earnable, owned, canRecruit, canStar, isLead, isGovernor, awakened; // awakened: package 44
        public int level, stars, levelCap, might, shards, shardsToRecruit, shardsToStar, levelCost;
        public RosterSkills skills;
        public RosterLore[] lore;
    }

    [Serializable] public class RosterNation { public string id, name; public RosterHero[] heroes; }

    [Serializable]
    public class RosterTavern
    {
        public int level, dailyShards, goldPerShard, goldShardsLeft, meritPerShard, merit;
        public bool dailyPickDone, inGuild;
    }

    [Serializable]
    public class HeroRosterInfo
    {
        public RosterNation[] nations;
        public int owned, total, earnableTotal, heroMight, campaignShardsLeft;
        public string leadHeroId, governorHeroId, campaignTarget;
        public RosterTavern tavern;
        public string[] offers;

        public RosterHero Find(string id)
        {
            if (nations == null) return null;
            foreach (var n in nations) foreach (var h in n.heroes) if (h.id == id) return h;
            return null;
        }
    }

    [Serializable] public class HeroRosterResponse : FtueResponse { public HeroRosterInfo roster; }

    [Serializable] internal class HeroIdRequest { public string heroId; }
    [Serializable] internal class HeroAssignRequest { public string heroId, slot; }
    [Serializable] internal class TavernRequest { public string heroId, mode, requestId; public int shards; }
}
