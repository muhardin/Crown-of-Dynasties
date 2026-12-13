using System;
using CrownOfDynasties.Core;

namespace CrownOfDynasties.Models
{
    // Milestone A response models (server/src/ftue.ts). JsonUtility ignores the server's map-shaped
    // fields (ftue.rebuild, ftue.campaign); the client reads progress from the objective instead.

    [Serializable]
    public class FtueState
    {
        public string firstRallyMailId;
        public bool introSeen;
        public int siegeAttempts;
        public bool siegeVictory;
        public bool siegeRewardClaimed;
        public bool firstBatchOrdered;
        public bool firstBatchDelivered;
        public bool practiceDone;
        public string[] heritageDossiers;
    }

    [Serializable]
    public class OptionalObjective
    {
        public string id;
        public string title;
        public bool done;
    }

    [Serializable]
    public class Objective
    {
        public string id;
        public string title;
        public string detail;
        public string screen; // siege | city | barracks | practice | campaign | kingdom
        public int step;
        public int totalSteps;
        public OptionalObjective[] optional;
    }

    [Serializable]
    public class FtueResponse
    {
        public bool replayed;
        public KingdomState kingdom;
        public Objective objective;
    }

    [Serializable]
    public class BattleStartResponse : FtueResponse
    {
        public BattleSession session;
        public BattleConfig config;
        public bool rewardAvailable;
        public CampaignProgress progress;
    }

    [Serializable]
    public class SiegeReward
    {
        public int timber;
        public int food;
    }

    [Serializable]
    public class SiegeFinishResponse : FtueResponse
    {
        public bool victory;
        public SiegeReward reward;
        public bool rewardAlreadyClaimed;
        public int attempts;
    }

    [Serializable]
    public class ResourceCharge
    {
        public int timber;
        public int food;
    }

    [Serializable]
    public class RebuildResponse : FtueResponse
    {
        public string step;
        public ResourceCharge charged;
    }

    [Serializable]
    public class TrainFirstBatchResponse : FtueResponse
    {
        public long finishAt;
        public ResourceCharge charged;
    }

    [Serializable]
    public class CampaignProgress
    {
        public bool firstClear;
        public bool dossier;
        public int attempts;
        public int victories;
    }

    [Serializable]
    public class CampaignRewards
    {
        public int heroExp;
        public int timber;
        public int food;
        public int gold;
        public bool heritageDossier;
    }

    [Serializable]
    public class HeroProgress
    {
        public string heroId;
        public int level;
        public int exp;
        public int expToNext;
    }

    [Serializable]
    public class CampaignFinishResponse : FtueResponse
    {
        public string stageId;
        public bool victory;
        public CampaignRewards rewards;
        public HeroProgress heroProgress;
        public CampaignProgress progress;
        public int stars;
        public CampaignStageView[] stages;
    }
}
