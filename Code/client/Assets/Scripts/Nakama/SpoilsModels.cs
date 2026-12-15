using System;

namespace CrownOfDynasties.Models
{
    // Package 55 — Gather Orders, Battlefield Gem Mines, Nemesis and Vengeance (war_spoils.ts).
    // Field names match the server JSON.

    [Serializable] public class GatherOrderView
    {
        public string id, marchId, tileId, tileLabel, resource, status, phase, note;
        public MarchTroops troops; public int troopCount, runsLeft, runsDone, gathered; public long returnAt; public bool stopping;
    }
    [Serializable] public class GatherOrderRules { public int runsMax, searchRange, backdateHours, secondSlotCastle; }
    [Serializable] public class GatherOrdersResponse : FtueResponse
    {
        public GatherOrderView order; public string cancelled; public GatherOrderView[] orders; public int slots; public GatherOrderRules rules; public MyMarches mine;
    }

    [Serializable] public class GemMineView
    {
        public string id, holderName, holderTag, finalName; public float x, y; public long openedAt, endsAt;
        public bool open, mineHeld, final, canCollect, collected; public int guard, strikesLeft, myMinutes, myGems, distance;
    }
    [Serializable] public class GemMineRules { public int clashes, hours, strikes, gemMinutes, gemCap, finalGems, startGuard; }
    [Serializable] public class WarSpoilsResult { public bool taken, collected, final; public int power, guard, gems, minutes; public string from; }
    [Serializable] public class WarSpoilsResponse : FtueResponse { public WarSpoilsResult result; public GemMineView[] mines; public GemMineRules rules; public bool replayed; }

    // On the map (overlays.tactics.spoils): the open mines.
    [Serializable] public class MapGemMine { public string id, holderName; public float x, y; public long endsAt; public bool mine; }

    [Serializable] public class NemesisView { public string userId, name; public float x, y; public int hits; public long until; }
}
