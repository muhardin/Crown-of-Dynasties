using System;
using UnityEngine;

namespace CrownOfDynasties.Models
{
    // Milestone B response models (server/src/kingdom.ts). JsonUtility always creates nested
    // objects, so "no occupant" arrives as an occupant with an empty userId.

    [Serializable] public class MapPoint { public float x; public float y; public Vector2 V => new Vector2(x, y); }

    [Serializable] public class MarchTroops { public int infantry; public int ranged; public int cavalry; public int Total => infantry + ranged + cavalry; }

    [Serializable] public class MapRing { public int ring; public string name; public float outerRadius; }

    [Serializable] public class MapPass { public string id; public float wall; public float x; public float y; public string label; }

    [Serializable] public class MapWonder { public float x; public float y; public string label; public string nation; public float radius; public string phase; public string holderTag; public int garrison; public MapSanctum[] sanctums; }
    // Package 56: the four Outer Sanctums of the Throne War.
    [Serializable] public class MapSanctum { public string id; public string name; public float x; public float y; public string holderTag; public string holderNation; public string phase; }

    // Moderation of Guild chat reports (one entry per reported message).
    [Serializable] public class ModReportEntry { public string guildId; public string guildName; public string messageId; public string authorId; public string authorName; public string text; public int reports; public string[] reasons; public long lastAt; public string status; public string action; public bool inChat; public bool hidden; public long authorMutedUntil; }
    [Serializable] public class ModReportsResponse { public ModReportEntry[] reports; public int open; public long now; }

    // Milestone C: Guild pins and Dark Citadels drawn on the map.
    [Serializable] public class MapPin { public string id; public float x; public float y; public string label; public string by; public Vector2 V => new Vector2(x, y); }
    [Serializable] public class MapCitadel { public string id; public float x; public float y; public string label; public int level; public string rally; public Vector2 V => new Vector2(x, y); }
    // Package 42: weather, outposts, lures, the world boss and Guild Signal Flares (overlays.tactics).
    [Serializable] public class MapWeather { public float x, y, size; public string kind; }
    [Serializable] public class MapOutpost { public string passId, label, tag; public float x, y; public bool mine; public long until; }
    [Serializable] public class MapLure { public string id; public float x, y; public int level; public long hp, maxHp, until; }
    [Serializable] public class MapBoss { public string id; public int level; public long hp, maxHp; public float x, y; }
    [Serializable] public class MapFlare { public float x, y; public string by, label; public long until; }
    [Serializable] public class MapShrine { public string id, name, effect, tag; public float x, y; public bool mine; public long until, guard; }
    [Serializable] public class MapTribe { public string id, name, kind; public float x, y; }
    [Serializable] public class MapTactics { public MapWeather[] weather; public long weatherChangesAt; public bool highGround; public MapOutpost[] outposts; public MapLure[] lures; public MapBoss boss; public MapFlare[] flares; public MapShrine[] shrines; public MapTribe[] tribes; public MapWater water; public MapLantern[] lanterns; public MapFirework[] fireworks; public MapEventsOverlay events; public DaylightView daylight; public MapAmbushMarker ambush; public WarHeatOverlay heat; public MapGemMine[] spoils; }
    [Serializable] public class MapOverlays { public MapPin[] pins; public MapCitadel[] citadels; public MapTactics tactics; }

    [Serializable]
    public class MapMeta
    {
        public float width;
        public float height;
        public MapPoint center;
        public MapRing[] rings;
        public float[] walls;
        public MapPass[] passes;
        public MapWonder wonder;
    }

    [Serializable] public class TileHolder { public string userId; public string name; public long until; public bool Present => !string.IsNullOrEmpty(userId); }

    [Serializable]
    public class MapTile
    {
        public string id;
        public string kind; // food | timber | monster
        public float x;
        public float y;
        public int level;
        public int ring;
        public string label;
        public int capacity;
        public int remaining;
        public bool depleted;
        public long respawnAt;
        public TileHolder occupiedBy;
        public int distance; // search results only
        public int power; // monsters only
        public bool alive;
        public bool IsMonster => kind == "monster";
        public Vector2 V => new Vector2(x, y);
    }

    [Serializable]
    public class MapCastle
    {
        public string id;
        public float x;
        public float y;
        public string label;
        public int level;
        public string nation;
        public string ownerUserId;
        public int might;
        public bool mine;
        public int bountyGold; // package 45: a Bounty Warrant on this castle
        public string banner;  // package 53: recruiting, peace, war, trade, hunting, celebrate or empty
        public long burningUntil; // package 58: the castle fell and smokes until then
        public long shieldUntil;  // package 58: protection ends then (0 = none)
        public string statue;     // package 58: "king" when the reigning King lives here
        public string skin;       // package 60: "supreme" (Supreme Emperor) or "emperor" (Grand Emperor)
        public string enemyTag;   // package 61: "K12" on a rival castle teleported in for the KvK battle
        public Vector2 V => new Vector2(x, y);
    }

    [Serializable]
    public class MapMarch
    {
        public string id;
        public string userId;
        public string ownerName;
        public string nation;
        public string tileId;
        public string tileLabel;
        public string resource;
        public MarchTroops troops;
        public int troopCount;
        public MapPoint[] path;
        public string phase; // outbound | gathering | returning | done
        public MapPoint position;
        public long departAt;
        public long arriveAt;
        public long gatherEndAt;
        public long returnStartAt;
        public float returnFromProgress;
        public long returnAt;
        public int amount;
        public bool recalled;
        public string kind; // gather | hunt
        public bool redirected; // package 54: a march can turn once on its way
        public bool ordered; // package 55: a Gather Order sends it out again when it gets home
        public string heroId; // package 58: the hero who leads the march
        public bool IsHunt => kind == "hunt";

        public Vector2[] PathPoints()
        {
            var pts = new Vector2[path != null ? path.Length : 0];
            for (int i = 0; i < pts.Length; i++) pts[i] = path[i].V;
            return pts;
        }
    }

    [Serializable]
    public class MarchReport
    {
        public string marchId;
        public string tileLabel;
        public string resource;
        public int amount;
        public bool recalled;
        public long at;
        public string kind;
        public bool victory;
        public int wounded;
        public HuntLoot loot;
        public bool IsHunt => kind == "hunt";
    }

    [Serializable] public class HuntLoot { public int gold; public int bronze_scrap; public int forge_token; }

    [Serializable]
    public class HuntPreview
    {
        public string monster;
        public int level;
        public int power;
        public int monsterPower;
        public bool victory;
        public MarchTroops wounded;
        public int woundedTotal;
        public HuntLoot loot;
        public bool forgeTokenGuaranteed;
        public int forgeTokenChance;
        public TerrainInfo terrain;
    }

    // Terrain where a battle is fought. Percent changes to each troop type's strength (e.g. forest: infantry +10, cavalry -10).
    [Serializable]
    public class TerrainInfo
    {
        public string id;
        public string name;
        public int infantry;
        public int ranged;
        public int cavalry;
        public string note;

        public string Summary()
        {
            string Pct(int v) => v > 0 ? "+" + v + "%" : v + "%";
            return $"{name}: Infantry {Pct(infantry)}, Ranged {Pct(ranged)}, Cavalry {Pct(cavalry)}";
        }
    }

    [Serializable] public class HealingJob { public MarchTroops troops; public long startAt; public long finishAt; public bool Active => finishAt > 0; }

    [Serializable]
    public class MyMarches
    {
        public int slots;
        public int used;
        public MapMarch[] marches;
        public MarchReport[] reports;
        public MarchTroops troopsHome;
        public MarchTroops troopsAway;
        public MarchTroops wounded;
        public HealingJob healing;
    }

    [Serializable] public class MapBookmark { public string id; public float x; public float y; public string label; public Vector2 V => new Vector2(x, y); }

    [Serializable]
    public class MapViewInfo { public float x; public float y; public float radius; public int ring; public string ringName; }

    [Serializable]
    public class MapViewResponse : FtueResponse
    {
        public long now;
        public MapViewInfo view;
        public MapMeta map;
        public MapPoint home;
        public MapTile[] tiles;
        public MapCastle[] castles;
        public MapMarch[] marches;
        public MyMarches mine;
        public MapBookmark[] bookmarks;
        public MapOverlays overlays;
        public bool moderator;
        public TerritoryOverlay territory; // package 58
        public LiveClash[] clashes;        // package 58
        public MapLair[] lairs;            // package 59: Behemoth Lairs
        public MapGlory glory;             // package 60: the Golden Trophy and the emperor notice
    }

    [Serializable] public class MapTrophy { public string name; public float x; public float y; public long until; } // package 60
    [Serializable] public class MapGlory { public MapTrophy trophy; public string notice; } // package 60

    [Serializable] public class MapLair { public string id; public string name; public float x; public float y; } // package 59
    // Package 58: Guild borders and live battles on the map.
    [Serializable] public class TerritoryCell { public float x; public float y; public string tag; public string nation; public int castles; public bool mine; }
    [Serializable] public class TerritoryOverlay { public float size; public TerritoryCell[] cells; public string bonus; }
    [Serializable]
    public class LiveClash
    {
        public float x; public float y; public long at; public string winner; public string attacker; public string defender;
        public long attackPower; public long defensePower; public int attackerLossPercent; public int defenderLossPercent;
        public string attackerHero; public string defenderHero; public string attackerNation; public string defenderNation;
        public Vector2 V => new Vector2(x, y);
    }

    [Serializable] public class MapSearchResponse { public MapPoint from; public string kind; public int minLevel; public int maxLevel; public MapTile[] results; }

    [Serializable]
    public class MarchPreviewResponse
    {
        public string tileId;
        public MapPoint[] path;
        public int distance;
        public int travelSec;
        public int gatherSec;
        public int totalSec;
        public int capacity;
        public int amount;
        public string resource;
        public int remaining;
        public int slotsFree;
        public HuntPreview hunt;
        public SeaRoutes routes; // package 42: the land march and the sea route
        public bool IsHunt => hunt != null && hunt.monsterPower > 0;
    }

    // Package 10: Forge, gear and Hospital (rpc "armory").
    [Serializable] public class ArmoryItem { public string id; public string name; public int count; }
    [Serializable] public class RecipeCost { public string id; public string name; public int count; public int have; }

    [Serializable]
    public class ForgeRecipeInfo
    {
        public string id;
        public string name;
        public string slot;
        public int gold;
        public RecipeCost[] costs;
        public int attackPercent;
        public string description;
        public bool canForge;
        public string[] missing;
    }

    [Serializable] public class GearInfo { public string uid; public string recipeId; public string name; public string slot; public int attackPercent; public string heroId; public string heroName; public string rarity; public string rarityName; public string stat; public int percent; public bool Equipped => !string.IsNullOrEmpty(heroId); }
    [Serializable] public class ArmoryHero { public string heroId; public string name; public int level; public string[] gear; public int attackPercent; }
    [Serializable] public class HealCost { public int food; public int seconds; }

    [Serializable]
    public class ArmoryInfo
    {
        public ArmoryItem[] items;
        public ForgeRecipeInfo[] recipes;
        public GearInfo[] gear;
        public ArmoryHero[] heroes;
        public MarchTroops wounded;
        public HealingJob healing;
        public HealCost healCost;
        public long now;

        public int Count(string itemId)
        {
            if (items != null) foreach (var i in items) if (i.id == itemId) return i.count;
            return 0;
        }
    }

    [Serializable] public class ForgedInfo { public string uid; public string recipeId; public string name; }
    [Serializable] public class ArmoryResponse : FtueResponse { public ArmoryInfo armory; public ForgedInfo forged; }
    [Serializable] public class HealResponse : FtueResponse { public HealingJob healing; public HealCost cost; }

    // Package 11: Inventory (rpc "inventory" / "item_use").
    [Serializable]
    public class InventoryItem
    {
        public string id;
        public string name;
        public string category;
        public string categoryName;
        public int count;
        public string effect;
        public string source;
        public bool usable;
        public string reason;
        public bool multiUse;
        public bool needsMarch;
    }

    [Serializable] public class InventoryEffects { public long shieldUntil; public string speedupTarget; public long speedupFinishAt; }
    [Serializable] public class InventoryMarch { public string id; public string label; public string kind; public string phase; public long returnAt; }

    [Serializable]
    public class InventoryInfo
    {
        public InventoryItem[] items;
        public GearInfo[] gear;
        public InventoryEffects effects;
        public InventoryMarch[] marches;
        public bool marchRecallEnabled;
        public long now;

        public InventoryItem Find(string id)
        {
            if (items != null) foreach (var i in items) if (i.id == id) return i;
            return null;
        }

        public int Count(string id) { var i = Find(id); return i != null ? i.count : 0; }
    }

    [Serializable] public class ItemUsed { public string itemId; public string name; public int quantity; public string effect; }
    [Serializable] public class InventoryResponse : FtueResponse { public InventoryInfo inventory; public ItemUsed used; }

    // Package 15: Recovery and reports.
    [Serializable] public class StatusMarch { public string id; public string label; public string kind; public string phase; public MarchTroops troops; public long returnAt; }
    [Serializable] public class OverflowInfo { public string id; public MarchTroops troops; public int count; public long readyAt; public string source; }
    [Serializable] public class HospitalInfo { public int capacity; public int used; public HealCost healCost; }
    [Serializable] public class ProtectionSource { public string source; public string name; public long until; }

    [Serializable]
    public class ProtectionInfo
    {
        public bool @protected;
        public long until;
        public string source;
        public string name;
        public ProtectionSource[] sources;
        public long beginnerUntil;
        public string beginnerEndedReason;
        public int beginnerEndsAtCastle;
        public long postDefeatUntil;
        public long shieldUntil;
        public bool starter;
    }

    [Serializable]
    public class TroopStatus
    {
        public MarchTroops home;
        public MarchTroops marching;
        public StatusMarch[] marches;
        public MarchTroops wounded;
        public HealingJob healing;
        public MarchTroops overflow;
        public OverflowInfo[] overflowQueue;
        public MarchTroops training;
        public long trainingFinishAt;
        public MarchTroops total;
        public MarchTroops ambush; // package 53: troops in your Ambush Camp
        public int totalCount;
        public HospitalInfo hospital;
        public ProtectionInfo protection;
        public long now;
    }

    [Serializable] public class TroopStatusResponse : FtueResponse { public TroopStatus status; }

    [Serializable]
    public class MailItem
    {
        public string id;
        public string category;
        public string title;
        public string body;
        public long at;
        public bool read;
        public string reportId;
        public bool hasRewards;
        public bool claimed;
        public string rewardsText;
        public bool CanClaim => hasRewards && !claimed;
    }

    [Serializable]
    public class MailResponse : FtueResponse
    {
        public MailItem[] mail;
        public int unread;
        public int unclaimed;
        public bool guildMailEnabled;
        public string guildMailNote;
        public string[] claimed;
        public string rewardsText;

        public MailItem Find(string id)
        {
            if (mail != null) foreach (var m in mail) if (m.id == id) return m;
            return null;
        }
    }

    [Serializable]
    public class ReportInfo
    {
        public string id;
        public string type; // combat, gather, scout
        public string title;
        public string tileLabel;
        public string kind;
        public int level;
        public long at;
        public bool recalled;
        public bool victory;
        public bool shared;
        public string ownerId;
        public string ownerCastle;
        public string ownerNation;
        public string viewer;
        public bool redacted;
        // Owner only (empty for guests):
        public string tileId;
        public MarchTroops troops;
        public int amount;
        public string resource;
        public int wounded;
        public MarchTroops woundedTroops;
        public int toHospital;
        public int toOverflow;
        public int lost;
        public HuntLoot loot;
        public int power;
        public int monsterPower;
        public string heroId;
        public int yourPower;
        public int remaining;
        public bool occupied;
        public string verdict;
    }

    [Serializable] public class ReportListResponse : FtueResponse { public ReportInfo[] reports; }
    [Serializable] public class ReportResponse : FtueResponse { public ReportInfo report; }
    [Serializable] public class ReportShare { public string ownerId; public string reportId; }
    [Serializable] public class ReportShareResponse : FtueResponse { public ReportShare share; }

    // Package 19: Timer breakdown.
    [Serializable] public class TimerReduction { public string source; public string label; public int percent; public int seconds; }
    [Serializable] public class TimerShortcut { public string source; public string label; public int seconds; public long at; }

    [Serializable]
    public class TimerPreview
    {
        public string label;
        public int @base;
        public TimerReduction[] reductions;
        public int percent;
        public bool capped;
        public int reducedSeconds;
    }

    [Serializable]
    public class TimerRunning : TimerPreview
    {
        public string key;
        public long startAt;
        public long finishAt;
        public long remaining;
        public bool ready;
        public TimerShortcut[] shortcuts;
        public int shortcutSeconds;
        public bool snapshot;
        public string target;
        public int guildHelps;
        public string note;
    }

    [Serializable]
    public class TimerQueueInfo
    {
        public string id;
        public string name;
        public string status; // locked, idle, running
        public string lockedReason;
        public TimerRunning[] running;
        public TimerPreview preview;
        public string shortcuts;
    }

    [Serializable] public class TimerSpeedups { public string itemId; public int count; public int seconds; }

    [Serializable]
    public class TimerBreakdown
    {
        public TimerQueueInfo[] queues;
        public TimerSpeedups speedups;
        public long now;

        public TimerQueueInfo Queue(string id)
        {
            if (queues != null) foreach (var q in queues) if (q.id == id) return q;
            return null;
        }
    }

    [Serializable] public class TimerBreakdownResponse : FtueResponse { public TimerBreakdown timers; }

    // Package 17: Battle Planner.
    [Serializable] public class PresetInfo { public string id; public string name; public MarchTroops troops; }
    [Serializable] public class PresetListResponse : FtueResponse { public PresetInfo[] presets; public PresetInfo preset; public int limit; }
    [Serializable] public class PlanUnavailable { public string type; public string name; public int wanted; public int available; public int missing; public string reason; }

    [Serializable]
    public class HuntFactorsInfo
    {
        public string heroId;
        public string heroName;
        public int heroLevel;
        public int heroPercent;
        public int gearPercent;
        public MarchTroops troops;
        public MarchTroops troopPower;
        public int basePower;
        public int bonusPercent;
        public int power;
        public int monsterPower;
        public float ratio;
        public int woundPercent;
    }

    [Serializable]
    public class PlanPrediction
    {
        public bool victory;
        public int power;
        public int monsterPower;
        public float ratio;
        public MarchTroops wounded;
        public int woundedTotal;
        public int woundPercent;
        public HuntLoot loot;
    }

    [Serializable] public class ReplaySide : PlanPrediction { public MarchTroops troops; }

    [Serializable]
    public class PlanIntel
    {
        public string status; // none, fresh, stale, private
        public bool fresh;
        public string[] flags;
        public string reportId;
        public string ownerId;
        public long at;
        public long age;
        public int monsterPower;
        public string verdict;
        public string note;
    }

    [Serializable] public class PlanTarget { public string tileId; public string label; public int level; public int monsterPower; public bool alive; public float x; public float y; }

    [Serializable]
    public class BattlePlan
    {
        public PlanTarget target;
        public PresetInfo preset;
        public MarchTroops requested;
        public MarchTroops applied;
        public PlanUnavailable[] unavailable;
        public PlanPrediction prediction;
        public HuntFactorsInfo factors;
        public string[] explanation;
        public string[] hints;
        public PlanIntel intel;
        public PresetInfo[] presets;
        public MarchTroops home;
    }

    [Serializable] public class BattlePlanResponse : FtueResponse { public BattlePlan plan; }
    [Serializable] public class BattleExplain { public string reportId; public string title; public HuntFactorsInfo factors; public bool victory; public string[] lines; public string[] hints; }
    [Serializable] public class BattleExplainResponse : FtueResponse { public BattleExplain explain; }

    [Serializable]
    public class BattleReplay
    {
        public string reportId;
        public ReplaySide original;
        public ReplaySide replay;
        public int powerChange;
        public int woundedChange;
        public string outcome;
        public string[] explanation;
        public PlanUnavailable[] unavailableNow;
    }

    [Serializable] public class BattleReplayResponse : FtueResponse { public BattleReplay replay; }

    // Milestone C package 12: Guilds.
    [Serializable]
    public class GuildSummary
    {
        public string id;
        public string name;
        public string tag;
        public string description;
        public string joinPolicy;
        public int members;
        public int maxMembers;
        public string leaderName;
        public bool applied;
        public bool full;
    }

    [Serializable] public class GuildMemberInfo { public string userId; public string name; public string role; public string roleName; public long joinedAt; public int helps; public int donated; public int points; public bool muted; }
    [Serializable] public class GuildApplication { public string userId; public string name; public long at; }
    [Serializable] public class GuildLink { public float x; public float y; public string label; }

    [Serializable]
    public class GuildChatInfo
    {
        public string id;
        public string userId;
        public string name;
        public long at;
        public bool system;
        public GuildLink link;
        public string text;
        public bool hidden;
        public string hiddenBy;
        public int reports;
        public bool reportedByMe;
        public bool HasLink => link != null && (link.x != 0 || link.y != 0);
    }

    [Serializable] public class GuildHelpInfo { public string id; public string userId; public string name; public string label; public string target; public long finishAt; public int helps; public int max; public bool mine; public bool helpedByMe; }
    [Serializable] public class GuildPinInfo { public string id; public float x; public float y; public string label; public string by; public long at; }
    [Serializable] public class GuildLogInfo { public long at; public string userId; public string name; public string kind; public string text; public int points; }
    [Serializable] public class GuildTreasury { public int food; public int timber; public int gold; }

    [Serializable]
    public class GuildInfo
    {
        public GuildSummary guild;
        public string myRole;
        public string[] permissions;
        public long mutedUntil;
        public GuildMemberInfo[] members;
        public GuildApplication[] applications;
        public GuildChatInfo[] chat;
        public GuildHelpInfo[] helps;
        public GuildPinInfo[] pins;
        public GuildLogInfo[] log;
        public GuildTreasury treasury;
        public BoardInfo board;
        public bool Can(string perm) => permissions != null && Array.IndexOf(permissions, perm) >= 0;
        public int Rank => myRole == "leader" ? 3 : myRole == "officer" ? 2 : 1;
        public static int RankOf(string role) => role == "leader" ? 3 : role == "officer" ? 2 : 1;
    }

    // Milestone C package 18: Guild Operations Board.
    [Serializable] public class BoardNotice { public string id; public string text; public string by; public long at; }
    [Serializable] public class BoardRsvp { public string userId; public string name; public string answer; }
    [Serializable] public class BoardContributor { public string userId; public string name; public int food; }

    [Serializable]
    public class BoardOpInfo
    {
        public string id;
        public string kind; // rally, defense, gather
        public string title;
        public string rallyId;
        public float x;
        public float y;
        public long startAt;
        public string createdBy;
        public string status; // scheduled, cancelled, done
        public string cancelReason;
        public string rallyStatus;
        public string myRsvp;
        public int yes;
        public int maybe;
        public int no;
        public BoardRsvp[] rsvps;
        public int supplyGoal;
        public int supplied;
        public int myContribution;
        public BoardContributor[] contributors;
    }

    [Serializable]
    public class BoardInfo
    {
        public string rules;
        public string rulesBy;
        public long rulesAt;
        public BoardNotice[] notices;
        public BoardOpInfo[] ops;
        public int unanswered;
        public bool canRules;
        public bool canNotice;
        public bool canPin;
        public bool canCancel;
    }

    [Serializable]
    public class GuildResponse : FtueResponse
    {
        public GuildInfo guild;
        public string[] applications;
        public GuildSummary created;
        public bool applied;
        public bool joined;
        public bool left;
        public bool disbanded;
        public bool already;
        public bool sent;
        public bool reported;
        public bool hidden;
        public int helped;
        public int seconds;
        public bool InGuild => guild != null && guild.guild != null && !string.IsNullOrEmpty(guild.guild.id);
    }

    [Serializable] public class GuildListResponse : FtueResponse { public GuildSummary[] guilds; public string myGuildId; }

    // Milestone C package 13: Dark Citadel.
    [Serializable] public class CitadelDefInfo { public string id; public string label; public int level; public int power; public float x; public float y; public string rewardsText; public bool unlocked; public string lockReason; }
    [Serializable] public class RallyParticipantInfo { public string userId; public string name; public MarchTroops troops; public int power; public MarchTroops wounded; }
    [Serializable] public class RallyResult { public bool victory; public int power; public int citadelPower; public float ratio; public int woundPercent; public int wounded; }

    [Serializable]
    public class RallyInfo
    {
        public string id;
        public string citadelId;
        public string label;
        public int level;
        public int citadelPower;
        public string leaderId;
        public string leaderName;
        public long createdAt;
        public long departAt;
        public long arriveAt;
        public long returnAt;
        public string status; // gathering, marching, returned, cancelled
        public string cancelReason;
        public RallyParticipantInfo[] participants;
        public int power;
        public int minMembers;
        public int maxMembers;
        public bool joined;
        public RallyResult result;
        public string phase;
        public string rewardsText;
        public bool Present => !string.IsNullOrEmpty(id);
    }

    [Serializable]
    public class CitadelInfo
    {
        public CitadelDefInfo[] citadels;
        public RallyInfo rally;
        public RallyInfo[] history;
        public bool canStart;
        public bool canCancel;
        public int[] waitChoices;
        public int freeSlots;
        public MarchTroops home;
        public int rallyCapacity;   // package 24: 9 + Guild level + War Pavilion / 5
        public int guildLevel;
        public UnitedDynastyInfo unitedDynasty;
    }

    [Serializable] public class CitadelResponse : FtueResponse { public CitadelInfo citadel; public bool already; }

    [Serializable] public class MarchResponse : FtueResponse { public MapMarch march; public MyMarches mine; }

    // Milestone C package 14: PvP scouting and defense.
    [Serializable] public class PvpLoot { public int food; public int timber; public int gold; public int Total => food + timber + gold; }

    [Serializable]
    public class PvpMarchInfo
    {
        public string id;
        public string kind; // scout, attack, reinforce
        public string targetId;
        public string targetName;
        public MarchTroops troops;
        public int power;
        public long departAt;
        public long arriveAt;
        public long returnAt;
        public string status; // outbound, stationed, returning
        public string outcome;
        public MarchTroops wounded;
        public PvpLoot loot;
    }

    [Serializable] public class PvpIncoming { public string kind; public long arriveAt; public string fromName; public int troops; }
    [Serializable] public class EmbassyInfo { public string ownerId; public string ownerName; public MarchTroops troops; public int count; public long arrivedAt; }
    [Serializable] public class PvpReportInfo { public string id; public string kind; public long at; public string title; public string[] lines; public string outcome; public PvpFactorsLite factors; public string replayId; }
    [Serializable] public class PvpFactorsLite { public string targetId; public string targetName; public int power; public bool victory; } // package 17: present on attacks that can be explained

    [Serializable]
    public class PvpStatus
    {
        public PvpMarchInfo[] marches;
        public PvpIncoming[] incoming;
        public EmbassyInfo[] embassy;
        public int embassyUsed;
        public int embassyCapacity;
        public int watchtower;
        public ProtectionInfo protection;
        public long shieldUntil;
        public long antiScoutUntil;
        public bool guardiansSealArmed;
        public PvpReportInfo[] reports;
        public int slotsFree;
        public long now;
    }

    [Serializable]
    public class CastleInfo
    {
        public string userId;
        public string name;
        public string nation;
        public int might;
        public float x;
        public float y;
        public string guildTag;
        public bool guildmate;
        public bool self;
        public bool @protected;
        public string protection;
        public int distance;
        public int scoutSec;
        public int scoutFood;
        public int embassyUsed;
        public int embassyCapacity;
        public int attacksLeft;
        public int seaSec;     // package 42: 0 when no sea route reaches this castle
        public int landSec;
        public int bountyGold; // package 45
    }

    // Milestone C package 16: First Throne War in the Event Hub.
    [Serializable] public class ThroneGuildInfo { public string guildId; public string name; public string tag; public string nation; public int score; public bool mine; }
    [Serializable] public class ThroneHolder { public string guildId; public string name; public string tag; public bool Present => !string.IsNullOrEmpty(guildId); }
    [Serializable] public class ThroneGarrison { public string ownerName; public int count; public int power; public bool mine; }
    [Serializable] public class ThroneIncoming { public string ownerName; public int count; public long arriveAt; }
    [Serializable] public class ThroneWinner { public string guildId; public string name; public string tag; public string nation; public string reason; }
    [Serializable] public class ThroneWonder { public string nation; public string label; }
    [Serializable] public class ThroneReward { public string kind; public string title; public string cosmetic; public int gold; public bool claimed; public string warName; public bool Present => !string.IsNullOrEmpty(kind); }
    [Serializable] public class ThroneLast { public string name; public string winnerTag; public string winnerName; public string reason; public bool Present => !string.IsNullOrEmpty(name); }
    [Serializable] public class ThroneLog { public long at; public string text; }

    [Serializable]
    public class ThroneWarInfo
    {
        public string id;
        public string name;
        public string phase; // registration, battle, ended
        public long regOpenAt;
        public long battleStartAt;
        public long battleEndAt;
        public ThroneGuildInfo[] guilds;
        public int slotsLeft;
        public ThroneHolder holder;
        public int garrisonPower;
        public ThroneGarrison[] garrison;
        public ThroneIncoming[] incoming;
        public bool registered;
        public bool canRegister;
        public bool canMarch;
        public int travelSec;
        public ThroneWinner winner;
        public ThroneWonder wonder;
        public ThroneReward myReward;
        public ThroneLast lastWar;
        public long nextRegistrationAt; // after the close: when the next war opens (0 = none planned)
        public ThroneLog[] log;
        public SanctumInfo[] sanctums; // package 56
        public string sanctumRule;
        public long now;
    }
    [Serializable] public class SanctumInfo { public string id; public string name; public float x; public float y; public string holderTag; public string holderGuildId; public int garrison; public int garrisonPower; public int myTroops; public int travelSec; }

    [Serializable] public class EventHubResponse : FtueResponse { public ThroneWarInfo war; public PvpMarchInfo march; }

    [Serializable] public class PvpResponse : FtueResponse { public PvpStatus pvp; public CastleInfo castle; public PvpMarchInfo march; }

    [Serializable] public class BookmarksResponse { public MapBookmark[] bookmarks; }
}
