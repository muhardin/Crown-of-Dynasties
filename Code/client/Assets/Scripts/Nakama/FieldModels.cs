using System;

namespace CrownOfDynasties.Models
{
    // Field panel (packages 42–45): Royal Decrees, Hero Awakening and ransom, signature items and
    // creator codes, map tactics, and battle replays. Field names match the server JSON.

    [Serializable] public class DecreeDefRow { public string id, name, effect; }
    [Serializable] public class DecreeNow { public string id, by; public long until, issuedAt; }
    [Serializable] public class DecreeResponse : FtueResponse { public DecreeNow decree; public DecreeDefRow[] decrees; public bool isKing; public long cooldownUntil; }

    [Serializable] public class RansomCaptive { public string heroId, heroName, byName; public long until, ransomGold; }
    [Serializable] public class RansomCredit { public long gold, at; public string from, heroName; }
    [Serializable] public class RansomResponse : FtueResponse { public RansomCaptive captive; public RansomCredit[] credits; public string ransomed; public long paid, claimed; }

    [Serializable] public class SharedReplayRound { public int round; public long attacker, defender; }
    [Serializable] public class SharedReplaySide { public string name, nation, hero; public long power, reinforcement; public float wallPercent; }
    [Serializable] public class SharedReplayDoc { public string id; public long at; public bool victory; public SharedReplaySide attacker, defender; public float ratio; public SharedReplayRound[] rounds; }
    [Serializable] public class SharedReplayResponse { public SharedReplayDoc replay; }

    [Serializable] public class SignatureRow { public int n, owned; public string name, itemId, needs; public bool enabled; }
    [Serializable] public class SignatureEffect { public string key; public long until; }
    [Serializable] public class PausedBoosts { public long at; }
    [Serializable] public class ChronicleLine { public long at; public string text; }
    [Serializable] public class SignatureResponse { public SignatureRow[] items; public int enabled, total; public SignatureEffect[] effects; public bool warDrumArmed; public PausedBoosts pausedBoosts; public ChronicleLine[] chronicle; public SignatureChoices choices; public int wallHp; }

    [Serializable] public class CreatorInfo { public string code, name; public bool active, open, already; }
    [Serializable] public class CreatorResponse : FtueResponse { public CreatorInfo creator; }

    [Serializable] public class FieldPass { public string id, label, tag; public bool mine; public long until; }
    [Serializable] public class FieldLure { public string id; public int x, y, level; public long hp, maxHp, until; }
    [Serializable] public class FieldCaravan { public string id, from; public long arriveAt, load; }
    [Serializable] public class FieldMate { public string userId, name; }
    [Serializable] public class FieldFlare { public int x, y; public string by, label; public long until; }
    [Serializable] public class FieldItems { public int horn, banner, lure, permit; }
    [Serializable] public class FieldView { public string weather; public long weatherChangesAt, maxLoad; public bool highGround; public FieldPass[] passes; public FieldLure[] lures; public FieldFlare[] flares; public FieldCaravan[] incoming; public FieldMate[] guildmates; public FieldItems items; public TerrainInfo terrain; public ForecastSpan[] forecast; public BiomeInfo biome; }
    [Serializable] public class BiomeInfo { public string id, name; public string[] rules; } // package 59
    [Serializable] public class FieldResponse : FtueResponse { public FieldView field; }

    [Serializable] public class CeasefireRow { public string guildId, tag, status; public long until; public bool theyProposed; }
    [Serializable] public class CeasefireResponse : FtueResponse { public CeasefireRow[] ceasefires; }
    [Serializable] public class SupplyDropRow { public string id, by; public long until; public int left; public bool claimed; }
    [Serializable] public class SupplyDropResponse : FtueResponse { public SupplyDropRow[] drops; }

    [Serializable] public class ShrineResult { public bool taken; public long power, guard, until; }
    [Serializable] public class ShrineResponse : FtueResponse { public MapShrine[] shrines; public ShrineResult result; }
    [Serializable] public class TribeFound { public string id, name, kind, lore; public int x, y; }
    [Serializable] public class TribesView { public TribeFound[] found; public string[] rumors; public int total; }
    [Serializable] public class TribeResult { public TribeFound found; public string gift; }
    [Serializable] public class TribeResponse : FtueResponse { public TribesView tribes; public TribeResult result; public int scoutsLeft, scoutFood; }
}
