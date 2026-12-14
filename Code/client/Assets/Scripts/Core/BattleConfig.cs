using System;

namespace CrownOfDynasties.Core
{
    // Mirrors the BattleConfig the server sends from siege_start / campaign_start (server/src/ftue.ts).
    // Field names must match the JSON keys exactly (JsonUtility).

    [Serializable]
    public class UltimateDef
    {
        public string name;
        public string description;
        public string shape; // "line" | "circle"
        public float damageMultiplier;
        public float radius;
        public float length;
        public float castRange;
        public float cooldownSec;
        public float initialChargeSec;
        public float stunSec;
        public float attackBuffPercent;
        public float buffSec;
    }

    [Serializable]
    public class BattleHeroDef
    {
        public string heroId;
        public string name;
        public string title;
        public bool trial;
        public float attack;
        public float attackSpeed;
        public float range;
        public UltimateDef ultimate;
    }

    [Serializable]
    public class EnemySpawnDef
    {
        public string enemyId;
        public string name;
        public int count;
        public float hp;
        public float speed;
        public float damage;
        public bool targetsAllies;
        public bool isBoss;
        public string kind;   // look on the field: spear | raider | shield | boss (empty = spear)
        public int gold;      // battle gold awarded when this enemy dies
    }

    [Serializable]
    public class WaveDef
    {
        public int index;
        public float startAtSec;
        public float spawnIntervalSec;
        public EnemySpawnDef[] spawns;
    }

    [Serializable]
    public class AllyDef
    {
        public string id;
        public string name;
        public float hp;
        public float x;
        public float y;
        public bool required;
        public float attack;       // damage per hit (one hit a second); 0 = the ally does not fight
        public float blockRadius;  // enemies passing this close stop to fight; 0 = does not block
    }

    [Serializable]
    public class DefensePointDef
    {
        public string id;
        public string label;
        public float x;
        public float y;
    }

    [Serializable]
    public class PathPoint
    {
        public float x;
        public float y;
    }

    // A road the enemies follow from the camp (first point) to the gate (last point).
    [Serializable]
    public class PathDef
    {
        public string id;
        public PathPoint[] points;
    }

    // A tower the player can build on a free defense point with battle gold. cost/damage are per
    // level: cost[0] builds level 1, cost[1] upgrades to level 2, and so on.
    [Serializable]
    public class TowerDef
    {
        public string id;
        public string name;
        public string description;
        public int[] cost;
        public float[] damage;
        public float attackSpeed;
        public float range;
        public float splash; // 0 = single target
    }

    [Serializable]
    public class DialogueLine
    {
        public string speaker;
        public string line;
    }

    [Serializable]
    public class BattleConfig
    {
        public string battleId;
        public string kind; // "siege" | "campaign"
        public string mode; // "" (story) | "daily" | "endless"
        public string variantId;
        public string terrain; // fortress art for Daily / Endless: indonesia | malaysia
        public string title;
        public string location;
        public string winCondition; // boss_defeated_gate_standing | commander_defeated_ally_alive | final_wave_gate_standing
        public string winText;
        public string loseText;
        public string bonusText;
        public float gateMaxHp;
        public float laneLength;
        public float timeLimitSec;
        public float minDurationSec;
        public DefensePointDef[] defensePoints;
        public BattleHeroDef[] heroes;
        public AllyDef[] allies;
        public WaveDef[] waves;
        public DialogueLine[] dialogue;
        public PathDef[] paths;     // optional: roads; without them enemies walk straight lanes
        public TowerDef[] towers;   // optional: buildable towers
        public int startGold;
        public float goldPerSec;
    }

    [Serializable]
    public class BattleSession
    {
        public string sessionId;
        public string battleId;
        public long startedAt;
        public float minDurationSec;
        public int seed;
    }

    // Sent to siege_finish / campaign_finish.
    [Serializable]
    public class BattleReport
    {
        public string requestId;
        public string sessionId;
        public string outcome; // "victory" | "defeat"
        public int gateHp;
        public int wavesCleared;
        public bool bossDefeated;
        public bool requiredAllyAlive;
        public bool guardAlive;
        public int ultimatesUsed;
        // Dynasty Siege battle record: the server replays it (server/src/battle_sim.ts) to decide the result.
        public BattleInput[] inputs;
        public int steps;
    }

    // One player action in a battle. s = simulation steps already run when it happened.
    // k: place (h, p) | start | build (p, t) | upgrade (p) | cast (h, x, y in hundredths of a unit).
    [Serializable]
    public class BattleInput
    {
        public int s;
        public string k;
        public int h;
        public string p;
        public string t;
        public int x;
        public int y;
    }
}
