using System;

namespace CrownOfDynasties.Models
{
    // Package 60: War Report Cards, the Supreme Emperor and the Grand Emperor's reign (war_glory.ts).
    [Serializable]
    public class WarCardInfo
    {
        public string eventId, name, mode, side, title, share;
        public long at; public int place; public int sides; public bool won; public bool draw;
        public int sideScore; public int contrib; public int captures; public int sent; public int wounded; public int rank; public int members;
    }
    [Serializable] public class WarReportCardResponse : FtueResponse { public bool on; public WarCardInfo[] cards; }

    [Serializable] public class EmperorInfo { public string userId, name; public int realm; public long since; public long until; public long festivalUntil; public bool festivalUsed; }
    [Serializable] public class SupremeInfo { public string userId, name; public int realm; public int[] realms; public long until; }
    [Serializable] public class EmperorLeft { public int titles; public int debuffs; public int gifts; }
    [Serializable] public class ImperialTitleInfo { public string id, name, kind, effect; }
    [Serializable] public class MyImperialTitle { public string id, name, effect, by; public long until; }
    [Serializable] public class HallEntry { public string userId, name, eventId, kind; public int realm; public long at; }
    [Serializable]
    public class ReignInfo
    {
        public bool on; public EmperorInfo emperor; public SupremeInfo supreme; public bool mine; public EmperorLeft left;
        public ImperialTitleInfo[] titles; public MyImperialTitle myTitle; public HallEntry[] hall; public string[] rules;
    }
    [Serializable] public class GrandEmperorResponse : FtueResponse { public ReignInfo reign; }
}
