using System;
using System.Collections.Generic;
using UnityEngine;

namespace CrownOfDynasties.Core
{
    public enum BattleOutcome { InProgress, Victory, Defeat }

    public class HeroUnit
    {
        public BattleHeroDef Def;
        public string PointId;
        public Vector2 Position;
        public float AttackCooldown;
        public float UltimateCharge; // seconds until ready
        public float RepositionLock; // seconds before the hero can attack after moving
        public int TargetEnemyId = -1;
        public bool UltimateReady => UltimateCharge <= 0f;
    }

    public class EnemyUnit
    {
        public int Id;
        public EnemySpawnDef Def;
        public int WaveIndex;
        public Vector2 Position;
        public float Hp;
        public float StunTimer;
        public bool Attacking;
        public int PathIndex = -1;   // road being followed (-1 = straight lane)
        public int Waypoint;         // next road point
        public Vector2 Offset;       // small sideways spread so a column does not stack
        public bool Rewarded;        // gold for the kill already paid
        public bool Alive => Hp > 0f;
    }

    public class TowerUnit
    {
        public TowerDef Def;
        public string PointId;
        public Vector2 Position;
        public int Level = 1;
        public float Cooldown;
        public int TargetEnemyId = -1;
        public float Damage => Def.damage[Mathf.Clamp(Level - 1, 0, Def.damage.Length - 1)];
        public int NextCost => Level < Def.cost.Length && Level < Def.damage.Length ? Def.cost[Level] : -1;
    }

    // Who dealt a hit, so the view can animate the right projectile.
    public enum HitSource { Hero, Tower, Ally, Ultimate }

    public struct HitEvent
    {
        public HitSource Source;
        public int SourceIndex;
        public int TargetId;
        public float Damage;
        public bool Splash;   // secondary target of a splash hit
        public bool Killed;
        public float Time;
    }

    public class AllyUnit
    {
        public AllyDef Def;
        public Vector2 Position;
        public float Hp;
        public float AttackCooldown;
        public bool Fighting;
        public bool Alive => Hp > 0f;
    }

    public struct UltimateCast
    {
        public int HeroIndex;
        public Vector2 From;
        public Vector2 Target;
        public string Shape;
        public float Radius;
        public float Length;
        public int Hits;
        public float Time;
    }

    // Deterministic, frame-rate independent battle simulation shared by Dynasty Siege and Campaign.
    // Coordinates: the gate is at x = 0, enemies spawn at x = laneLength and walk toward it.
    // The server keeps a copy (server/src/battle_sim.ts) and replays the recorded Inputs to decide
    // Dynasty Siege results: change both files together.
    public class BattleSimulation
    {
        public const float FixedStep = 0.05f;
        public const float GateReachX = 0.6f;
        public const float AllyReach = 0.8f;
        public const float RepositionLockSec = 1.0f;

        public readonly BattleConfig Config;
        public readonly List<HeroUnit> Heroes = new List<HeroUnit>();
        public readonly List<EnemyUnit> Enemies = new List<EnemyUnit>();
        public readonly List<AllyUnit> Allies = new List<AllyUnit>();
        public readonly List<UltimateCast> Casts = new List<UltimateCast>();
        public readonly List<TowerUnit> Towers = new List<TowerUnit>();
        public readonly List<HitEvent> Hits = new List<HitEvent>();

        public int Gold { get; private set; }
        public int GoldEarned { get; private set; }
        private float goldCarry;

        public float Time { get; private set; }
        public float GateHp { get; private set; }
        public bool Started { get; private set; }
        public BattleOutcome Outcome { get; private set; } = BattleOutcome.InProgress;
        public string DefeatReason { get; private set; } = "";
        public int UltimatesUsed { get; private set; }
        public float AttackBuffTimer { get; private set; }
        public float AttackBuffPercent { get; private set; }
        public int StepCount { get; private set; }

        // Every successful player action and the step it happened on, sent with the battle report.
        public readonly List<BattleInput> Inputs = new List<BattleInput>();

        private readonly System.Random rng;
        private readonly List<SpawnSlot> spawnQueue = new List<SpawnSlot>();
        private int nextEnemyId;
        private float accumulator;

        private struct SpawnSlot
        {
            public float At;
            public int Wave;
            public EnemySpawnDef Def;
            public int Seq;
        }

        public BattleSimulation(BattleConfig config, int seed)
        {
            Config = config ?? throw new ArgumentNullException(nameof(config));
            rng = new System.Random(seed);
            GateHp = config.gateMaxHp;
            Gold = Mathf.Max(0, config.startGold);

            for (int i = 0; i < config.heroes.Length; i++)
            {
                var def = config.heroes[i];
                var point = config.defensePoints[Mathf.Min(i, config.defensePoints.Length - 1)];
                Heroes.Add(new HeroUnit
                {
                    Def = def,
                    PointId = point.id,
                    Position = new Vector2(point.x, point.y),
                    UltimateCharge = def.ultimate.initialChargeSec,
                });
            }

            if (config.allies != null)
            {
                foreach (var a in config.allies)
                    Allies.Add(new AllyUnit { Def = a, Position = new Vector2(a.x, a.y), Hp = a.hp, AttackCooldown = 0.5f });
            }

            for (int w = 0; w < config.waves.Length; w++)
            {
                var wave = config.waves[w];
                float t = wave.startAtSec;
                foreach (var spawn in wave.spawns)
                {
                    for (int n = 0; n < spawn.count; n++)
                    {
                        spawnQueue.Add(new SpawnSlot { At = t, Wave = w, Def = spawn, Seq = spawnQueue.Count });
                        t += wave.spawnIntervalSec;
                    }
                }
            }
            // Stable on ties (List.Sort is not), so the server's replay spawns in the same order.
            spawnQueue.Sort((a, b) => a.At != b.At ? a.At.CompareTo(b.At) : a.Seq.CompareTo(b.Seq));
        }

        public int TotalWaves => Config.waves.Length;

        public int WavesCleared
        {
            get
            {
                int cleared = 0;
                for (int w = 0; w < Config.waves.Length; w++)
                {
                    if (IsWaveCleared(w)) cleared++;
                    else break;
                }
                return cleared;
            }
        }

        public int CurrentWaveNumber
        {
            get
            {
                int current = 0;
                for (int w = 0; w < Config.waves.Length; w++)
                {
                    if (Time >= Config.waves[w].startAtSec) current = w + 1;
                }
                return Mathf.Max(1, current);
            }
        }

        public bool BossDefeated
        {
            get
            {
                bool anyBoss = false;
                foreach (var s in spawnQueue) if (s.Def.isBoss) return false; // boss not spawned yet
                foreach (var e in Enemies)
                {
                    if (!e.Def.isBoss) continue;
                    anyBoss = true;
                    if (e.Alive) return false;
                }
                return anyBoss;
            }
        }

        public bool RequiredAlliesAlive
        {
            get
            {
                foreach (var a in Allies) if (a.Def.required && !a.Alive) return false;
                return true;
            }
        }

        // The bonus "allied guard" objective: every non-required ally survives.
        public bool GuardAlive
        {
            get
            {
                bool anyGuard = false;
                foreach (var a in Allies)
                {
                    if (a.Def.required) continue;
                    anyGuard = true;
                    if (!a.Alive) return false;
                }
                return anyGuard;
            }
        }

        public bool IsPointOccupied(string pointId, int exceptHero = -1)
        {
            for (int i = 0; i < Heroes.Count; i++)
                if (i != exceptHero && Heroes[i].PointId == pointId) return true;
            return false;
        }

        // Moves a hero to a free defense point. Before the battle starts this is free; during
        // the battle the hero needs a moment to settle before attacking again.
        public bool PlaceHero(int heroIndex, string pointId)
        {
            if (Outcome != BattleOutcome.InProgress) return false;
            if (heroIndex < 0 || heroIndex >= Heroes.Count) return false;
            DefensePointDef point = null;
            foreach (var p in Config.defensePoints) if (p.id == pointId) point = p;
            if (point == null || IsPointOccupied(pointId, heroIndex) || TowerAt(pointId) != null) return false;
            var hero = Heroes[heroIndex];
            Inputs.Add(new BattleInput { s = StepCount, k = "place", h = heroIndex, p = pointId });
            if (hero.PointId == pointId) return true;
            hero.PointId = pointId;
            hero.Position = new Vector2(point.x, point.y);
            if (Started) hero.RepositionLock = RepositionLockSec;
            return true;
        }

        public void Start()
        {
            if (!Started) Inputs.Add(new BattleInput { s = StepCount, k = "start" });
            Started = true;
        }

        // ------------------------------------------------------------------ towers and gold

        public bool HasTowers => Config.towers != null && Config.towers.Length > 0;

        public TowerUnit TowerAt(string pointId)
        {
            foreach (var t in Towers) if (t.PointId == pointId) return t;
            return null;
        }

        public TowerDef TowerDefById(string towerId)
        {
            if (Config.towers == null) return null;
            foreach (var d in Config.towers) if (d.id == towerId) return d;
            return null;
        }

        // Builds a tower on a free defense point (no hero, no tower) if there is gold for it.
        public bool BuildTower(string pointId, string towerId)
        {
            if (Outcome != BattleOutcome.InProgress) return false;
            var def = TowerDefById(towerId);
            if (def == null || def.cost == null || def.cost.Length == 0) return false;
            DefensePointDef point = null;
            foreach (var p in Config.defensePoints) if (p.id == pointId) point = p;
            if (point == null || IsPointOccupied(pointId) || TowerAt(pointId) != null) return false;
            if (Gold < def.cost[0]) return false;
            Gold -= def.cost[0];
            Towers.Add(new TowerUnit { Def = def, PointId = pointId, Position = new Vector2(point.x, point.y), Cooldown = 0.3f });
            Inputs.Add(new BattleInput { s = StepCount, k = "build", p = pointId, t = towerId });
            return true;
        }

        public bool UpgradeTower(string pointId)
        {
            if (Outcome != BattleOutcome.InProgress) return false;
            var t = TowerAt(pointId);
            if (t == null) return false;
            int cost = t.NextCost;
            if (cost < 0 || Gold < cost) return false;
            Gold -= cost;
            t.Level++;
            Inputs.Add(new BattleInput { s = StepCount, k = "upgrade", p = pointId });
            return true;
        }

        // Applies damage, records the hit and pays the kill reward once.
        private void Damage(EnemyUnit e, float amount, HitSource source, int sourceIndex, bool splash)
        {
            if (!e.Alive || amount <= 0f) return;
            e.Hp -= amount;
            bool killed = !e.Alive;
            if (killed && !e.Rewarded)
            {
                e.Rewarded = true;
                Gold += e.Def.gold;
                GoldEarned += e.Def.gold;
            }
            Hits.Add(new HitEvent { Source = source, SourceIndex = sourceIndex, TargetId = e.Id, Damage = amount, Splash = splash, Killed = killed, Time = Time });
        }

        // 1-3 stars for a victory: 3 = gate above 70% and every guard alive; 2 = gate above 35%.
        public int Stars
        {
            get
            {
                if (Outcome != BattleOutcome.Victory) return 0;
                float gate = Config.gateMaxHp > 0f ? GateHp / Config.gateMaxHp : 1f;
                bool guardsOk = GuardAlive || !HasGuards;
                if (gate >= 0.7f && guardsOk) return 3;
                if (gate >= 0.35f) return 2;
                return 1;
            }
        }

        private bool HasGuards
        {
            get
            {
                foreach (var a in Allies) if (!a.Def.required) return true;
                return false;
            }
        }

        public Vector2 ClampCastTarget(int heroIndex, Vector2 target)
        {
            var hero = Heroes[heroIndex];
            var offset = target - hero.Position;
            float max = hero.Def.ultimate.castRange;
            if (offset.magnitude > max) offset = offset.normalized * max;
            return hero.Position + offset;
        }

        public bool CastUltimate(int heroIndex, Vector2 target)
        {
            if (!Started || Outcome != BattleOutcome.InProgress) return false;
            if (heroIndex < 0 || heroIndex >= Heroes.Count) return false;
            var hero = Heroes[heroIndex];
            if (!hero.UltimateReady) return false;

            // The aim point is kept in hundredths of a unit, so the recorded value replays exactly.
            int qx = Mathf.RoundToInt(target.x * 100f), qy = Mathf.RoundToInt(target.y * 100f);
            Inputs.Add(new BattleInput { s = StepCount, k = "cast", h = heroIndex, x = qx, y = qy });
            var ult = hero.Def.ultimate;
            target = ClampCastTarget(heroIndex, new Vector2(qx / 100f, qy / 100f));
            float damage = hero.Def.attack * ult.damageMultiplier * AttackMultiplier;
            int hits = 0;
            foreach (var e in Enemies)
            {
                if (!e.Alive) continue;
                if (!IsInUltimateArea(hero.Position, target, ult, e.Position)) continue;
                Damage(e, damage, HitSource.Ultimate, heroIndex, false);
                if (ult.stunSec > 0f) e.StunTimer = Mathf.Max(e.StunTimer, ult.stunSec);
                hits++;
            }
            if (ult.attackBuffPercent > 0f)
            {
                AttackBuffPercent = ult.attackBuffPercent;
                AttackBuffTimer = ult.buffSec;
            }

            hero.UltimateCharge = ult.cooldownSec;
            UltimatesUsed++;
            Casts.Add(new UltimateCast
            {
                HeroIndex = heroIndex,
                From = hero.Position,
                Target = target,
                Shape = ult.shape,
                Radius = ult.radius,
                Length = ult.length,
                Hits = hits,
                Time = Time,
            });
            CheckOutcome();
            return true;
        }

        public static bool IsInUltimateArea(Vector2 from, Vector2 target, UltimateDef ult, Vector2 point)
        {
            if (ult.shape == "line")
            {
                Vector2 dir = target - from;
                if (dir.sqrMagnitude < 0.0001f) dir = Vector2.right;
                dir.Normalize();
                Vector2 rel = point - from;
                float along = Vector2.Dot(rel, dir);
                if (along < 0f || along > ult.length) return false;
                float perp = Mathf.Abs(rel.x * dir.y - rel.y * dir.x);
                return perp <= ult.radius;
            }
            return (point - target).sqrMagnitude <= ult.radius * ult.radius;
        }

        public float AttackMultiplier => AttackBuffTimer > 0f ? 1f + AttackBuffPercent / 100f : 1f;

        public void Advance(float deltaTime)
        {
            if (!Started || Outcome != BattleOutcome.InProgress) return;
            accumulator += deltaTime;
            while (accumulator >= FixedStep && Outcome == BattleOutcome.InProgress)
            {
                accumulator -= FixedStep;
                Step(FixedStep);
            }
        }

        private void Step(float dt)
        {
            StepCount++;
            Time += dt;
            if (AttackBuffTimer > 0f) AttackBuffTimer -= dt;
            if (Config.goldPerSec > 0f)
            {
                goldCarry += Config.goldPerSec * dt;
                int whole = Mathf.FloorToInt(goldCarry);
                if (whole > 0) { Gold += whole; GoldEarned += whole; goldCarry -= whole; }
            }

            // Spawns
            while (spawnQueue.Count > 0 && spawnQueue[0].At <= Time)
            {
                var slot = spawnQueue[0];
                spawnQueue.RemoveAt(0);
                if (HasPaths)
                {
                    int path = slot.Def.isBoss ? Config.paths.Length / 2 : rng.Next(Config.paths.Length);
                    var first = Config.paths[path].points[0];
                    var offset = new Vector2(0f, (float)(rng.NextDouble() * 0.5 - 0.25));
                    Enemies.Add(new EnemyUnit
                    {
                        Id = nextEnemyId++,
                        Def = slot.Def,
                        WaveIndex = slot.Wave,
                        Position = new Vector2(first.x, first.y) + offset,
                        Hp = slot.Def.hp,
                        PathIndex = path,
                        Waypoint = 1,
                        Offset = offset,
                    });
                    continue;
                }
                float laneY = slot.Def.isBoss ? 0f : (float)(rng.NextDouble() * 5.0 - 2.5);
                Enemies.Add(new EnemyUnit
                {
                    Id = nextEnemyId++,
                    Def = slot.Def,
                    WaveIndex = slot.Wave,
                    Position = new Vector2(Config.laneLength, laneY),
                    Hp = slot.Def.hp,
                });
            }

            // Enemies
            foreach (var e in Enemies)
            {
                if (!e.Alive) continue;
                e.Attacking = false;
                if (e.StunTimer > 0f)
                {
                    e.StunTimer -= dt;
                    continue;
                }

                AllyUnit allyTarget = e.Def.targetsAllies ? NearestAlly(e.Position) : null;
                if (allyTarget != null)
                {
                    Vector2 to = allyTarget.Position - e.Position;
                    if (to.magnitude <= AllyReach)
                    {
                        allyTarget.Hp -= e.Def.damage * dt;
                        e.Attacking = true;
                    }
                    else
                    {
                        e.Position += to.normalized * Mathf.Min(e.Def.speed * dt, to.magnitude);
                    }
                    continue;
                }

                // Guards standing in the road stop the enemy and fight it.
                var blocker = BlockingAlly(e.Position);
                if (blocker != null)
                {
                    blocker.Hp -= e.Def.damage * dt;
                    e.Attacking = true;
                    continue;
                }

                if (e.PathIndex >= 0)
                {
                    var pts = Config.paths[e.PathIndex].points;
                    if (e.Waypoint < pts.Length)
                    {
                        bool last = e.Waypoint == pts.Length - 1;
                        Vector2 goal = new Vector2(pts[e.Waypoint].x, pts[e.Waypoint].y) + (last ? Vector2.zero : e.Offset);
                        Vector2 to = goal - e.Position;
                        float stepLen = e.Def.speed * dt;
                        if (to.magnitude <= stepLen)
                        {
                            e.Position = goal;
                            e.Waypoint++;
                        }
                        else e.Position += to.normalized * stepLen;
                    }
                    else if (Config.gateMaxHp > 0f)
                    {
                        GateHp = Mathf.Max(0f, GateHp - e.Def.damage * dt);
                        e.Attacking = true;
                    }
                    continue;
                }

                if (e.Position.x > GateReachX)
                {
                    e.Position.x = Mathf.Max(GateReachX, e.Position.x - e.Def.speed * dt);
                }
                else if (Config.gateMaxHp > 0f)
                {
                    GateHp = Mathf.Max(0f, GateHp - e.Def.damage * dt);
                    e.Attacking = true;
                }
            }

            // Guards strike back at the enemy in front of them.
            for (int i = 0; i < Allies.Count; i++)
            {
                var a = Allies[i];
                a.Fighting = false;
                if (!a.Alive || a.Def.attack <= 0f) continue;
                if (a.AttackCooldown > 0f) a.AttackCooldown -= dt;
                EnemyUnit foe = null;
                float best = (a.Def.blockRadius + 0.3f) * (a.Def.blockRadius + 0.3f);
                foreach (var e in Enemies)
                {
                    if (!e.Alive) continue;
                    float d = (e.Position - a.Position).sqrMagnitude;
                    if (d <= best) { best = d; foe = e; }
                }
                if (foe == null) continue;
                a.Fighting = true;
                if (a.AttackCooldown > 0f) continue;
                Damage(foe, a.Def.attack, HitSource.Ally, i, false);
                a.AttackCooldown = 1f;
            }

            // Towers
            for (int i = 0; i < Towers.Count; i++)
            {
                var t = Towers[i];
                if (t.Cooldown > 0f) t.Cooldown -= dt;
                if (t.Cooldown > 0f) continue;
                EnemyUnit target = null;
                float bestX = float.MaxValue;
                float rangeSq = t.Def.range * t.Def.range;
                foreach (var e in Enemies)
                {
                    if (!e.Alive || (e.Position - t.Position).sqrMagnitude > rangeSq) continue;
                    if (e.Position.x < bestX) { bestX = e.Position.x; target = e; }
                }
                t.TargetEnemyId = target != null ? target.Id : -1;
                if (target == null) continue;
                float dmg = t.Damage * AttackMultiplier;
                Vector2 at = target.Position;
                Damage(target, dmg, HitSource.Tower, i, false);
                if (t.Def.splash > 0f)
                {
                    float r2 = t.Def.splash * t.Def.splash;
                    foreach (var e in Enemies)
                        if (e != target && e.Alive && (e.Position - at).sqrMagnitude <= r2) Damage(e, dmg * 0.6f, HitSource.Tower, i, true);
                }
                t.Cooldown = 1f / Mathf.Max(0.1f, t.Def.attackSpeed);
            }

            // Heroes
            float attackMult = AttackMultiplier;
            for (int i = 0; i < Heroes.Count; i++)
            {
                var h = Heroes[i];
                if (h.UltimateCharge > 0f) h.UltimateCharge = Mathf.Max(0f, h.UltimateCharge - dt);
                if (h.RepositionLock > 0f)
                {
                    h.RepositionLock -= dt;
                    continue;
                }
                h.AttackCooldown -= dt;
                if (h.AttackCooldown > 0f) continue;

                EnemyUnit target = PickHeroTarget(h);
                h.TargetEnemyId = target != null ? target.Id : -1;
                if (target == null) continue;
                Damage(target, h.Def.attack * attackMult, HitSource.Hero, i, false);
                h.AttackCooldown = 1f / Mathf.Max(0.1f, h.Def.attackSpeed);
            }

            CheckOutcome();
        }

        public bool HasPaths => Config.paths != null && Config.paths.Length > 0;

        private AllyUnit BlockingAlly(Vector2 at)
        {
            foreach (var a in Allies)
            {
                if (!a.Alive || a.Def.blockRadius <= 0f) continue;
                if ((a.Position - at).sqrMagnitude <= a.Def.blockRadius * a.Def.blockRadius) return a;
            }
            return null;
        }

        private AllyUnit NearestAlly(Vector2 from)
        {
            AllyUnit best = null;
            float bestDist = float.MaxValue;
            foreach (var a in Allies)
            {
                if (!a.Alive) continue;
                float d = (a.Position - from).sqrMagnitude;
                if (d < bestDist)
                {
                    bestDist = d;
                    best = a;
                }
            }
            return best;
        }

        // Heroes focus the enemy closest to breaking through (lowest x) within range.
        private EnemyUnit PickHeroTarget(HeroUnit h)
        {
            EnemyUnit best = null;
            float bestX = float.MaxValue;
            float rangeSq = h.Def.range * h.Def.range;
            foreach (var e in Enemies)
            {
                if (!e.Alive) continue;
                if ((e.Position - h.Position).sqrMagnitude > rangeSq) continue;
                if (e.Position.x < bestX)
                {
                    bestX = e.Position.x;
                    best = e;
                }
            }
            return best;
        }

        private bool IsWaveCleared(int w)
        {
            foreach (var s in spawnQueue) if (s.Wave == w) return false;
            bool any = false;
            foreach (var e in Enemies)
            {
                if (e.WaveIndex != w) continue;
                any = true;
                if (e.Alive) return false;
            }
            return any;
        }

        private bool AllEnemiesDefeated()
        {
            if (spawnQueue.Count > 0) return false;
            foreach (var e in Enemies) if (e.Alive) return false;
            return true;
        }

        private void CheckOutcome()
        {
            if (Outcome != BattleOutcome.InProgress) return;

            if (Config.gateMaxHp > 0f && GateHp <= 0f)
            {
                Lose("The gate has fallen.");
                return;
            }
            foreach (var a in Allies)
            {
                if (a.Def.required && !a.Alive)
                {
                    Lose($"{a.Def.name} has fallen.");
                    return;
                }
            }

            bool won = false;
            switch (Config.winCondition)
            {
                case "boss_defeated_gate_standing":
                    won = BossDefeated && (Config.gateMaxHp <= 0f || GateHp > 0f);
                    break;
                case "commander_defeated_ally_alive":
                    won = BossDefeated && RequiredAlliesAlive;
                    break;
                case "final_wave_gate_standing":
                    won = AllEnemiesDefeated() && (Config.gateMaxHp <= 0f || GateHp > 0f);
                    break;
            }
            if (won)
            {
                Outcome = BattleOutcome.Victory;
                return;
            }

            if (Time >= Config.timeLimitSec)
            {
                Lose("Time ran out.");
            }
        }

        private void Lose(string reason)
        {
            Outcome = BattleOutcome.Defeat;
            DefeatReason = reason;
        }

        public BattleReport BuildReport(string sessionId, string requestId)
        {
            return new BattleReport
            {
                requestId = requestId,
                sessionId = sessionId,
                outcome = Outcome == BattleOutcome.Victory ? "victory" : "defeat",
                gateHp = Mathf.FloorToInt(GateHp),
                wavesCleared = WavesCleared,
                bossDefeated = BossDefeated,
                requiredAllyAlive = RequiredAlliesAlive,
                guardAlive = GuardAlive,
                ultimatesUsed = UltimatesUsed,
                inputs = Inputs.ToArray(),
                steps = StepCount,
            };
        }

        // Where an Ultimate would hit the most enemies right now (used by tests and the tutorial hint).
        public Vector2 BestUltimateTarget(int heroIndex, out int expectedHits)
        {
            var hero = Heroes[heroIndex];
            Vector2 best = hero.Position + Vector2.right * 4f;
            expectedHits = 0;
            float bestScore = -1f;
            foreach (var candidate in Enemies)
            {
                if (!candidate.Alive) continue;
                Vector2 target = ClampCastTarget(heroIndex, candidate.Position);
                int hits = 0;
                float score = 0f;
                foreach (var e in Enemies)
                {
                    if (!e.Alive) continue;
                    if (!IsInUltimateArea(hero.Position, target, hero.Def.ultimate, e.Position)) continue;
                    hits++;
                    score += 1f + (e.Def.isBoss ? 3f : 0f) + Mathf.Max(0f, 10f - e.Position.x) * 0.1f;
                }
                if (score > bestScore)
                {
                    bestScore = score;
                    best = target;
                    expectedHits = hits;
                }
            }
            return best;
        }
    }
}
