using System;

namespace CrownOfDynasties.Models
{
    // Package 52 — map events: the 24-hour weather forecast, the Gold Rush meteor and the Wandering
    // Merchant. Field names match the server JSON. JsonUtility turns a JSON null into an empty object,
    // so the helpers below test a field instead of comparing with null.

    // One stretch of the same weather; horn is true when a Weather Horn called it.
    [Serializable] public class ForecastSpan { public long from, until; public string kind; public bool horn; }
    [Serializable] public class ForecastView { public float x, y; public ForecastSpan[] spans; }

    [Serializable] public class RushHolderView { public string name, tag; public long since; public bool mine; public bool Held => !string.IsNullOrEmpty(name); }
    [Serializable] public class RushBonus { public long gold; public int speedups60m; }
    [Serializable] public class RushCollect { public long gold; public int minutes, speedups60m; public bool final; public bool Any => gold > 0 || final; }
    [Serializable] public class RushView
    {
        public bool active; public float x, y; public long until, nextAt, guard, goldPerMinute;
        public RushHolderView holder; public int strikesLeft, heldMinutes; public RushBonus finalBonus;
        public RushCollect toCollect; public string lastHolder;
    }

    [Serializable] public class MerchantOfferView { public string id, name; public long gold; public bool bought; }
    [Serializable] public class MerchantView { public bool open; public float x, y; public long until, nextAt; public MerchantOfferView[] offers; }

    [Serializable] public class MapEventsView { public RushView rush; public MerchantView merchant; public ForecastView forecast; }

    // gold_rush answers with a strike (taken, power, guard, from) or a collect (collected, gold, minutes, final);
    // merchant_buy with bought and gold.
    [Serializable] public class MapEventsResult { public bool taken, collected, final; public long power, guard, gold; public int minutes; public string from, bought; }
    [Serializable] public class MapEventsResponse : FtueResponse { public MapEventsView events; public MapEventsResult result; }

    // The map overlay (map_view overlays.tactics.events): until is 0 when nothing is there.
    [Serializable] public class MapRushMarker { public float x, y; public long until; public string holder; public bool mine; }
    [Serializable] public class MapMerchantMarker { public float x, y; public long until; }
    [Serializable] public class MapEventsOverlay { public MapRushMarker rush; public MapMerchantMarker merchant; }
}

namespace CrownOfDynasties.Models
{
    // Package 53 — Ambush Camps, day and night, castle banners (server ambush.ts).
    [Serializable] public class DaylightView { public bool night; public long changesAt; public int ambushBonusPercent; }
    [Serializable] public class ForestSpot { public float x, y; }
    [Serializable] public class AmbushStrike { public long at, cut; public string from; }
    [Serializable] public class AmbushCampView { public float x, y; public MarchTroops troops; public long power, until; public int strikesLeft; public AmbushStrike[] struck; public bool Active => until > 0; }
    [Serializable] public class AmbushRules { public int range, radius, hours, minTroops, strikes, capPercent, nightCapPercent; }
    [Serializable] public class AmbushView { public AmbushCampView camp; public DaylightView daylight; public ForestSpot[] forestSpots; public AmbushRules rules; }
    [Serializable] public class AmbushResult { public bool camped, dismissed; public float x, y; public long until; public MarchTroops troops; }
    [Serializable] public class AmbushResponse : FtueResponse { public AmbushView ambush; public AmbushResult result; }

    [Serializable] public class BannerKind { public string id, text; }
    [Serializable] public class BannerInfo { public string kind, text; public long until; }
    [Serializable] public class BannerResponse : FtueResponse { public BannerInfo banner; public BannerKind[] kinds; }

    // map_view overlays.tactics: your own camp (until 0 when none) and the time of day.
    [Serializable] public class MapAmbushMarker { public float x, y; public long until; }
}
