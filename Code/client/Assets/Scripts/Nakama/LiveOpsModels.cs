using System;

namespace CrownOfDynasties.Models
{
    // Packages 24–28: Guild progression, Kingdom Chronicle and leaderboards, the shop, live events
    // and support. Field names match the server JSON (JsonUtility).

    // ---------------------------------------------------------------- 24 Guild progression
    [Serializable] public class GuildEmblem { public string shape; public string color; public string symbol; }
    [Serializable] public class EmblemSymbol { public string id; public string name; public int level; public bool unlocked; }
    [Serializable] public class EmblemOptions { public string[] shapes; public string[] colors; public EmblemSymbol[] symbols; }
    [Serializable] public class GuildRankRow { public string userId; public string name; public int rank; public string rankName; }
    [Serializable] public class GuildGiftInfo { public string id; public string source; public string label; public long at; public long expiresAt; public string rewardsText; }
    [Serializable] public class FestTier { public int tier; public int points; public string rewardsText; public bool reached; public bool claimed; public bool canClaim; }
    [Serializable] public class FestTop { public string userId; public string name; public int points; }
    [Serializable] public class GuildFestInfo { public int week; public long endsAt; public int points; public int myPoints; public FestTier[] tiers; public FestTop[] top; }
    [Serializable] public class CitadelProgressRow { public string id; public string label; public int level; public int clears; public bool unlocked; }
    [Serializable] public class SignatureUnit { public string nation; public string unit; public bool rallyEligible; }
    [Serializable] public class UnitedDynastyInfo { public bool enabled; public string[] eligible; public SignatureUnit[] units; public int needed; public int bonusPercent; }

    [Serializable]
    public class GuildProgressInfo
    {
        public int level;
        public int maxLevel;
        public int xp;
        public int levelXp;
        public int nextXp;
        public int rallyCapacity;
        public int myRank;
        public string myRankName;
        public bool canSetRanks;
        public GuildRankRow[] ranks;
        public GuildEmblem emblem;
        public bool canEditEmblem;
        public EmblemOptions emblemOptions;
        public GuildGiftInfo[] gifts;
        public int giftsWaiting;
        public GuildFestInfo fest;
        public CitadelProgressRow[] citadel;
        public UnitedDynastyInfo unitedDynasty;
    }

    [Serializable]
    public class GuildProgressResponse : FtueResponse
    {
        public GuildProgressInfo progress;
        public string grantedText;
    }

    // ---------------------------------------------------------------- 25 Chronicle and leaderboards
    [Serializable] public class ChronicleEntryInfo { public string key; public string kind; public int day; public long at; public string text; public bool mine; }
    [Serializable] public class HallWin { public string guildId; public string name; public string tag; public string nation; public int wins; public int rank; }
    [Serializable] public class HallOfFame { public HallWin[] wins; }
    [Serializable] public class ChronicleInfo { public long startedAt; public int day; public ChronicleEntryInfo[] entries; public int total; public HallOfFame hallOfFame; public string notYet; public TerritoryTimelapse timelapse; }
    [Serializable] public class TimelapseCell { public float x; public float y; public string tag; public string nation; }
    [Serializable] public class TimelapseFrame { public int day; public long at; public TimelapseCell[] cells; }
    [Serializable] public class TerritoryTimelapse { public float size; public TimelapseFrame[] frames; }
    [Serializable] public class ChronicleResponse : FtueResponse { public ChronicleInfo chronicle; }

    [Serializable] public class BoardMeta { public string nation; public string guildTag; public string name; public string tag; }
    [Serializable] public class BoardRow { public int rank; public string ownerId; public string name; public long score; public long subscore; public BoardMeta meta; }
    [Serializable] public class BoardInfoRow { public string id; public string title; public BoardRow[] top; public BoardRow mine; }
    [Serializable] public class LeaderboardsResponse : FtueResponse { public BoardInfoRow[] boards; }

    // ---------------------------------------------------------------- 26 Shop
    [Serializable]
    public class ShopOfferInfo
    {
        public string id;
        public string category;
        public string name;
        public string description;
        public int gemPrice;
        public string sku;
        public float usd;
        public string cosmetic;
        public int gems;
        public bool open;
        public bool owned;
        public string closedReason;
        public int dailyLimit;
        public int boughtToday;
    }

    [Serializable] public class CosmeticInfo { public string id; public string slot; public string name; public string preview; public bool owned; public bool equipped; }

    [Serializable]
    public class ShopInfo
    {
        public int gems;
        public int gemDebt;
        public ShopOfferInfo[] offers;
        public CosmeticInfo[] cosmetics;
        public bool testStore;
        public LadderStep[] ladder;   // package 34
        public MonthlyCardInfo monthly;
        public WebShopInfo web;       // package 51
    }

    // Package 51: the web top-up page. The Top-up ID names this account on the page; paid web orders
    // wait here until the player adds them.
    [Serializable] public class WebOrderInfo { public string orderId; public string offerId; public string name; public long paidAt; }
    [Serializable] public class WebShopInfo { public bool open; public string topupId; public WebOrderInfo[] pending; }

    [Serializable] public class ShopPurchaseInfo { public string id; public string offerId; public string status; }
    [Serializable] public class ShopResponse : FtueResponse { public ShopInfo shop; public string[] restored; public ShopPurchaseInfo purchase; public bool already; }
    [Serializable] public class TestReceipt { public string store; public string receipt; }

    // ---------------------------------------------------------------- 28 Live events and support
    [Serializable] public class LiveEventInfo { public string id; public string name; public string description; public long startAt; public long endAt; public string phase; public string rewardsText; public bool claimed; public bool canClaim; }
    [Serializable] public class LiveEventsResponse : FtueResponse { public LiveEventInfo[] liveEvents; public string grantedText; }

    [Serializable] public class TicketReply { public long at; public string by; public string text; }
    [Serializable] public class SupportTicket { public string id; public string category; public string text; public string status; public long at; public TicketReply[] replies; }
    [Serializable] public class SupportResponse : FtueResponse { public SupportTicket[] tickets; public string[] categories; }
}
