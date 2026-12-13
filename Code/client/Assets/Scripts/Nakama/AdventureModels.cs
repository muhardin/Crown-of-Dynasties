using System;

namespace CrownOfDynasties.Models
{
    // Packages 42–44: Guardian Beasts, Trial of Ages, Hall of Relics, festivals, the world boss and
    // the Kingdom Gazette / comeback gifts. Field names match the server JSON. JsonUtility fills a
    // missing object with an empty one, so "none" shows as an empty id or a zero time.

    [Serializable] public class BeastRow { public string id, nation, name, skill, effectText; public bool yours; }
    [Serializable] public class BeastMine { public string id, name, skill, effect; public int level, exp, expToNext, maxLevel; }
    [Serializable] public class BeastCost { public long food, gold; }
    [Serializable] public class BeastView { public bool sanctuaryOpen; public int sanctuaryCastle; public BeastCost hatchCost; public BeastRow[] beasts; public BeastMine mine; }
    [Serializable] public class BeastResponse : FtueResponse { public BeastView beast; }

    [Serializable] public class TrialTeam { public long power; }
    [Serializable] public class TrialView { public int best, next, floors, attemptsLeft; public long enemyPower; public TrialTeam team; }
    [Serializable] public class TrialReward { public long gold; public string relic; }
    [Serializable] public class TrialResult { public int floor; public bool victory; public long yourPower, enemyPower; public TrialReward reward; }
    [Serializable] public class TrialResponse : FtueResponse { public TrialView trial; public TrialResult result; }

    [Serializable] public class RelicRow { public string id, name, nation, story; public bool owned; }
    [Serializable] public class RelicRuin { public long until; }
    [Serializable] public class RelicHall { public RelicRow[] relics; public int owned, total; public RelicRuin ruin; }
    [Serializable] public class RelicResult { public string found, ruin; }
    [Serializable] public class RelicsResponse : FtueResponse { public RelicHall hall; public RelicResult result; }

    [Serializable] public class FestivalRow { public string id, nation, name; public long start, end; public bool active, home, claimedToday; }
    [Serializable] public class FestivalResponse : FtueResponse { public FestivalRow[] festivals; public string claimed; public int multiplier; public bool already; }

    [Serializable] public class BossRank { public string name; public long damage; }
    [Serializable] public class BossView { public string id; public int level, attacksLeft; public long hp, maxHp, killedAt; public BossRank[] ranking; }
    [Serializable] public class BossResult { public long damage, gold; public int wounded; public bool slain; }
    [Serializable] public class BossResponse : FtueResponse { public BossView boss; public BossResult result; }

    [Serializable] public class GazetteNews { public long at; public string kind, text; }
    [Serializable] public class GazetteView { public string headline; public GazetteNews[] news; public int newLords; }
    [Serializable] public class GazetteResponse : FtueResponse { public GazetteView gazette; }

    [Serializable] public class ComebackDay { public int day; public bool claimed, open; }
    [Serializable] public class ComebackView { public long startedAt, endsAt; public int awayDays, today; public ComebackDay[] days; }
    [Serializable] public class ComebackResponse : FtueResponse { public ComebackView comeback; public int claimedDay; public bool already; }
}
