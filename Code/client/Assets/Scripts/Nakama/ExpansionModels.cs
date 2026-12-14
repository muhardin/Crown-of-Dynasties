using System;

namespace CrownOfDynasties.Models
{
    // The five features of the last expansion. Field names match the server JSON.
    //   42 (third set)  bridges, harbours and sea routes          rpc water_view, bridge, harbour
    //   43              the Living Throne Room                    rpc throne_room, throne_respect
    //   44              Blitz Kingdoms                            rpc blitz_view, blitz_enter, blitz_claim
    //   45 (last set)   bounties, lanterns, fireworks, Royal Marks rpc bounties, lantern_gift, fireworks_gift, royal_mark

    // ---------------------------------------------------------------- 42 water
    [Serializable] public class MapBridge { public string id, name, status, tag; public float x, y; public bool mine; public long until; public bool Broken => status == "broken"; public bool Shortcut => status == "shortcut"; }
    [Serializable] public class MapHarbour { public string id, name, tag; public float x, y; public bool mine; public long until; public int guard; public bool Held => !string.IsNullOrEmpty(tag); }
    [Serializable] public class MapWater { public MapBridge[] bridges; public MapHarbour[] harbours; }
    [Serializable] public class WaterCost { public int timber, stone; }
    [Serializable] public class WaterInfo { public MapBridge[] bridges; public MapHarbour[] harbours; public WaterCost repairCost; public int bridgeGuard; public long sabotageReadyAt; }
    [Serializable] public class WaterResult { public string action; public bool done, taken; public int power, guard, wounded; public long until; }
    [Serializable] public class WaterResponse : FtueResponse { public WaterInfo water; public WaterResult result; }
    // march_preview's choice of way: the land march and the sea route (0 = no sea route from here).
    [Serializable] public class SeaRoutes { public int landSec, seaSec; public string[] notes; public bool HasSea => seaSec > 0; }

    // ---------------------------------------------------------------- 45 lanterns and fireworks on the map
    [Serializable] public class MapLantern { public float x, y; public string by; public long until; public bool mine, claimed; }
    [Serializable] public class MapFirework { public string id, by; public float x, y; public long until; public int left; public bool mine, claimed; }

    // ---------------------------------------------------------------- 43 Living Throne Room
    [Serializable] public class RoomHero { public string id, name, title, nation, role, quote; public int level, stars, might; public bool awakened; }
    [Serializable] public class RoomRelic { public string id, name, nation, story; }
    [Serializable] public class RoomChoice { public string id, name; public bool shown; }
    [Serializable]
    public class LivingRoomInfo
    {
        public string owner, userId, nation;
        public int castle, might;
        public bool mine, canRespect;
        public RoomHero[] heroes;
        public RoomRelic[] relics;
        public int heroSeats, relicStands, respectsToday, respectsTotal, respectGold;
        public RoomChoice[] allHeroes, allRelics;
    }
    [Serializable] public class ThroneRoomResponse : FtueResponse { public LivingRoomInfo room; public int gold; }

    // ---------------------------------------------------------------- 44 Blitz Kingdoms
    [Serializable] public class BlitzRow { public int rank, might; public string name, nation; public bool mine; }
    [Serializable] public class BlitzItem { public string id; public int count; }
    [Serializable] public class BlitzReward { public string name; public int gems; public BlitzItem[] items; public bool Present => !string.IsNullOrEmpty(name); }
    [Serializable] public class BlitzDue { public int season, rank, might; public BlitzReward reward; }
    [Serializable]
    public class BlitzInfo
    {
        public int season; public bool live; public long startAt, endAt; public int speed;
        public bool joined; public int minCastle; public bool canJoin;
        public BlitzRow[] top; public int myRank, myMight;
        public BlitzReward[] rewards; public int rewardMight; public BlitzDue[] due;
    }
    [Serializable] public class BlitzClaimed { public int season, rank, gems; public string name; public BlitzItem[] items; }
    [Serializable] public class BlitzResponse : FtueResponse { public BlitzInfo blitz; public BlitzClaimed claimed; }
    // blitz_enter: a session for the Blitz castle. Never saved to disk.
    [Serializable] public class BlitzEnterResponse { public string token; public long endAt; public int season; }

    // ---------------------------------------------------------------- 45 bounties and gifts
    [Serializable] public class BountyRow { public string userId, name; public float x, y; public int gold; public long until; public bool mine; }
    [Serializable] public class BountyPlaced { public string id, targetId, targetName; public int gold; public long until; public bool Present => !string.IsNullOrEmpty(targetId); }
    [Serializable] public class RecentRaider { public string userId, name; public long at; }
    [Serializable] public class BountiesResponse : FtueResponse { public BountyRow[] bounties; public BountyPlaced placed; public RecentRaider[] raiders; }
    [Serializable] public class GiftResponse : FtueResponse { public string gift; public int leftToday; }
    // signature_items "choices": what the four items that need a choice can pick from.
    [Serializable] public class ItemChoice { public string id, name; }
    [Serializable] public class SignatureChoices { public RecentRaider[] raiders; public int bountyMin, bountyMax; public ItemChoice[] outfits, patterns; }
    // Royal Marks on the Royal Court (royal_view / royal_mark).
    [Serializable] public class RoyalMarkInfo { public string userId, name, mark, markName, effect; public long until; }
    [Serializable] public class RoyalMarkKind { public string id, name, effect; }
}
