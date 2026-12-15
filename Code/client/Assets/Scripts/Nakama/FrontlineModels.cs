using System;

namespace CrownOfDynasties.Models
{
    // Package 54 — the living front: turn a march on its way, the Champion Duel and the War Heat-Map.
    // Field names match the server JSON (frontline.ts). JsonUtility turns a JSON null into an empty
    // object, so "no hottest area" arrives with count 0.

    // A free tile the march can turn to, with the time from where the march is now.
    [Serializable] public class RedirectOption : MapTile { public int travelSec; public bool win; }
    [Serializable] public class RedirectOptionsResponse { public string marchId; public MapPoint from; public string family; public int range; public RedirectOption[] options; }
    [Serializable] public class RedirectResponse : MarchResponse { public string from; }

    [Serializable] public class WarHeatCell { public float x, y; public int count; }
    [Serializable] public class WarHeatOverlay { public int cell; public WarHeatCell[] cells; }
    [Serializable] public class WarHottest { public float x, y; public int count, distance; public string ring; public bool Any => count > 0; }
    [Serializable] public class WarClash { public float x, y; public long at; public string kind, text; public bool mine; }
    [Serializable] public class DuelRecord { public int won, lost; }
    [Serializable] public class WarFrontRules { public int redirectRange, duelPercent, hours, vengeancePercent, nemesisHits, nemesisHours; public GemMineRules mine; }
    [Serializable] public class WarFrontResponse
    {
        public long now; public int cell; public WarHeatCell[] cells; public WarHottest hottest; public int clashes24h;
        public WarClash[] feed; public DuelRecord duels; public WarFrontRules rules;
        public GemMineView[] mines; public NemesisView[] nemeses; public int vengeanceServed; // package 55
    }
}
