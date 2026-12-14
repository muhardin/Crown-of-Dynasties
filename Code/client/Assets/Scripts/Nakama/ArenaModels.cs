using System;

namespace CrownOfDynasties.Models
{
    // Packages 35 (Hero Arena), 37 (account standing and GM anti-cheat alerts) and 17 (Battle
    // Planner for castle attacks and Citadel rallies). Field names match the server JSON.

    // ---------------------------------------------------------------- 35 Hero Arena
    [Serializable] public class ArenaUnit { public string heroId; public string name; public string role; public string nation; public int level; public int stars; public bool loan; public int hp; public int atk; public int def; public float spd; public float crit; public string ultimate; }
    [Serializable] public class ArenaTeam { public string userId; public string name; public string nation; public int rating; public int power; public ArenaUnit[] units; public bool bot; }
    [Serializable] public class ArenaPendingInfo { public string id; public long expiresAt; public ArenaTeam opponent; }
    [Serializable] public class ArenaHistoryEntry { public string matchId; public long at; public string opponentName; public bool opponentBot; public string outcome; public int ratingBefore; public int ratingAfter; public string rewardsText; public bool auto; public int rounds; }
    [Serializable] public class ArenaTopRow { public int rank; public string name; public int rating; public int wins; public bool mine; }
    [Serializable] public class ArenaDefenseRow { public long at; public string attackerName; public string outcome; }
    [Serializable] public class ArenaLogEntry { public int r; public int[] a; public int[] t; public int dmg; public bool crit; public bool ult; public bool ko; public int heal; }
    [Serializable] public class ArenaFinalUnit { public string heroId; public string name; public int hp; public int maxHp; }
    [Serializable] public class ArenaFinalSide { public ArenaFinalUnit[] units; }

    [Serializable]
    public class ArenaResult
    {
        public string matchId;
        public string outcome; // win, loss, draw
        public string reason;
        public int rounds;
        public bool auto;
        public float[] healthLeft;
        public int ratingBefore;
        public int ratingAfter;
        public string rewardsText;
        public ArenaTeam mine;
        public ArenaTeam opponent;
        public ArenaLogEntry[] log;
        public string troopsNote;
    }

    [Serializable]
    public class ArenaInfo
    {
        public int rating;
        public int rank;
        public int wins;
        public int losses;
        public int draws;
        public int tickets;
        public int ticketsPerDay;
        public long resetAt;
        public ArenaTeam team;
        public string[] chosen;
        public string[] owned;
        public ArenaPendingInfo pending;
        public ArenaHistoryEntry[] history;
        public ArenaResult last;
        public ArenaTopRow[] top;
        public ArenaDefenseRow[] defense;
        public string[] rules;
    }

    [Serializable] public class ArenaAutoFought { public string matchId; public string outcome; }
    [Serializable] public class ArenaResponse : FtueResponse { public ArenaInfo arena; public ArenaResult result; public string matchId; public bool replayed; public bool already; public ArenaAutoFought autoFought; }

    // ---------------------------------------------------------------- 37 Standing and GM alerts
    [Serializable] public class StandingAppeal { public string status; public long at; public string note; }
    [Serializable] public class StandingRestriction { public long until; public string reason; public string alertId; public StandingAppeal appeal; }
    [Serializable] public class StandingWarning { public string alertId; public long at; public string text; public StandingAppeal appeal; }
    [Serializable] public class StandingInfo { public bool good; public StandingRestriction restriction; public StandingWarning[] warnings; }
    [Serializable] public class StandingResponse : FtueResponse { public StandingInfo standing; }

    [Serializable] public class AcAppeal { public string text; public long at; public string status; public string note; }
    [Serializable]
    public class AcAlertInfo
    {
        public string id;
        public string kind;
        public string label;
        public string severity;
        public string area;
        public string userId;
        public string name;
        public string[] linked;
        public long at;
        public string[] evidence;
        public string status;
        public string action;
        public int restrictHours;
        public string reviewNote;
        public AcAppeal appeal;
    }
    [Serializable] public class AcAlertsResponse { public AcAlertInfo[] alerts; public int open; }
    [Serializable] public class AcDetectorStats { public string kind; public string label; public int total; public int open; public int confirmed; public int dismissed; public int overturned; public int reviewed; public float falsePositivePercent; public string readiness; }
    [Serializable] public class AcStatsResponse { public AcDetectorStats[] detectors; public string enforcement; }

    // ---------------------------------------------------------------- 17 PvP planners
    [Serializable] public class PvpPlanTarget { public string userId; public string name; public string nation; public float x; public float y; public string protection; public int attacksLeft; public string citadelId; public string label; public int level; public int power; public bool gathering; public long departAt; public int members; public int capacity; public TerrainInfo terrain; }
    [Serializable] public class PvpPlanPrediction { public bool victory; public int power; public int defense; public float ratio; public int woundPercent; public int woundedTotal; public int lootUpTo; public string confidence; }
    [Serializable] public class PvpPlanIntel { public string status; public bool fresh; public string[] flags; public string confidence; public string reportId; public long at; public long age; public string note; }

    [Serializable]
    public class PvpPlan
    {
        public string kind; // castle, rally
        public PvpPlanTarget target;
        public PresetInfo preset;
        public MarchTroops applied;
        public PlanUnavailable[] unavailable;
        public PvpPlanPrediction prediction;
        public string[] explanation;
        public string[] hints;
        public string[] flags;
        public PvpPlanIntel intel;
        public PresetInfo[] presets;
        public MarchTroops home;
    }
    [Serializable] public class PvpPlanResponse : FtueResponse { public PvpPlan plan; }
}
