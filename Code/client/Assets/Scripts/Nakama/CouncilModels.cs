using System;

namespace CrownOfDynasties.Models
{
    // Package 57: the Kings' Council, pacts, Spirit of Resistance, Kingdom Relics and the Hall of Fame (kings_council).
    [Serializable] public class CouncilKing { public int realm; public string name; public string guildTag; public bool me; }
    [Serializable] public class CouncilMessage { public long at; public int realm; public string name; public string text; }
    [Serializable] public class CouncilPact { public string id; public int a; public int b; public string status; public long endAt; public long breakAt; public int brokenBy; public long offerEndsAt; public bool mine; public bool canAccept; public bool canBreak; }
    [Serializable] public class CouncilInfo { public bool on; public string rule; public int realm; public RealmKing king; public CouncilKing[] kings; public CouncilMessage[] messages; public string readNote; public CouncilPact[] pacts; }
    [Serializable] public class ResistanceInfo { public bool active; public long until; public int pct; public string rule; }
    [Serializable] public class RelicInfo { public int realm; public string name; public long until; }
    [Serializable] public class RelicsInfo { public string own; public int stolenBy; public long stolenUntil; public RelicInfo[] held; public int pct; public string rule; }
    [Serializable] public class HallOfFameRow { public int realm; public int streak; public int best; public int wins; public int losses; public int draws; public int relics; }
    [Serializable] public class KvkResultInfo { public string eventId; public long at; public int winner; public int loser; public bool draw; public string relic; }
    [Serializable] public class RivalryInfo { public bool on; public ResistanceInfo resistance; public RelicsInfo relics; public HallOfFameRow[] hallOfFame; public KvkResultInfo[] recent; }
    [Serializable] public class KingsCouncilResponse : FtueResponse { public CouncilInfo council; public RivalryInfo rivalry; }
}
