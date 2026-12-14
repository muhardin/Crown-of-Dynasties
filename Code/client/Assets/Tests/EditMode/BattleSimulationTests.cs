using System.Collections.Generic;
using System.IO;
using CrownOfDynasties.Core;
using NUnit.Framework;
using UnityEngine;

namespace CrownOfDynasties.Tests
{
    // Battle rules and balance, run against the exact configs the server sends
    // (fixtures exported by server/export_battle_fixtures.mjs).
    public class BattleSimulationTests
    {
        private static readonly string[] Fixtures = { "siege_indonesia", "siege_malaysia", "campaign_indonesia", "campaign_malaysia" };
        private const int SeedCount = 25;

        private static void NoHeroDamage(BattleConfig config)
        {
            foreach (var hero in config.heroes) hero.attack = 0f;
        }

        // The siege fixtures carry two heroes (starter plus trial Legendary); some tests need one.
        private static BattleConfig StarterOnly(BattleConfig config)
        {
            config.heroes = new[] { config.heroes[0] };
            return config;
        }

        private static BattleConfig Load(string name)
        {
            string path = Path.Combine(Application.dataPath, "Tests/EditMode/Fixtures", name + ".json");
            var config = JsonUtility.FromJson<BattleConfig>(File.ReadAllText(path));
            Assert.IsNotNull(config, name);
            return config;
        }

        private enum Bot { Idle, Lazy, Smart, SmartGuardian, Builder }

        // Plays a battle to the end. Idle never uses Ultimates; Lazy saves them for the boss;
        // Smart aims each Ultimate at the densest group (or the boss) as soon as it is ready;
        // SmartGuardian also stands at the point nearest the guard.
        private static BattleSimulation Play(BattleConfig config, int seed, Bot bot)
        {
            var sim = new BattleSimulation(config, seed);
            if (bot == Bot.SmartGuardian && config.allies != null)
            {
                foreach (var ally in config.allies)
                {
                    if (ally.required) continue;
                    DefensePointDef nearest = null;
                    float best = float.MaxValue;
                    foreach (var p in config.defensePoints)
                    {
                        float d = new Vector2(p.x - ally.x, p.y - ally.y).sqrMagnitude;
                        if (d < best) { best = d; nearest = p; }
                    }
                    if (nearest != null) sim.PlaceHero(0, nearest.id);
                }
            }
            sim.Start();
            int guard = 0;
            while (sim.Outcome == BattleOutcome.InProgress && guard++ < 20000)
            {
                sim.Advance(0.1f);
                if (bot == Bot.Builder) BuildAndUpgrade(sim);
                if (bot == Bot.Idle) continue;
                for (int h = 0; h < sim.Heroes.Count; h++)
                {
                    if (!sim.Heroes[h].UltimateReady) continue;
                    var target = sim.BestUltimateTarget(h, out int hits);
                    bool bossOnField = sim.Enemies.Exists(e => e.Alive && e.Def.isBoss);
                    if (bot == Bot.Lazy && !bossOnField) continue;
                    if (hits >= 2 || (bossOnField && hits >= 1)) sim.CastUltimate(h, target);
                }
            }
            return sim;
        }

        // Builds an archer, a cannon and another archer on the free points, then upgrades the lowest.
        private static void BuildAndUpgrade(BattleSimulation sim)
        {
            string[] kinds = { "archer", "cannon", "archer" };
            int built = 0;
            foreach (var p in sim.Config.defensePoints)
            {
                if (sim.IsPointOccupied(p.id)) continue;
                if (sim.TowerAt(p.id) != null) { built++; continue; }
                sim.BuildTower(p.id, kinds[Mathf.Min(built, kinds.Length - 1)]);
                return;
            }
            TowerUnit lowest = null;
            foreach (var t in sim.Towers) if (lowest == null || t.Level < lowest.Level) lowest = t;
            if (lowest != null) sim.UpgradeTower(lowest.PointId);
        }

        private struct Summary
        {
            public int Wins;
            public int GuardAlive;
            public float MinGateRatio;
            public float AvgTime;
            public int ThreeStars;
        }

        private static Summary Run(BattleConfig config, Bot bot)
        {
            var s = new Summary { MinGateRatio = 1f };
            for (int seed = 1; seed <= SeedCount; seed++)
            {
                var sim = Play(config, seed, bot);
                if (sim.Outcome == BattleOutcome.Victory)
                {
                    s.Wins++;
                    if (config.gateMaxHp > 0) s.MinGateRatio = Mathf.Min(s.MinGateRatio, sim.GateHp / config.gateMaxHp);
                    if (sim.GuardAlive) s.GuardAlive++;
                    if (sim.Stars == 3) s.ThreeStars++;
                }
                s.AvgTime += sim.Time / SeedCount;
            }
            return s;
        }

        [Test]
        public void ServerConfigsParse()
        {
            foreach (var name in Fixtures)
            {
                var c = Load(name);
                Assert.IsNotEmpty(c.battleId, name);
                Assert.GreaterOrEqual(c.waves.Length, 3, name);
                Assert.GreaterOrEqual(c.defensePoints.Length, 2, name + " needs selectable positions");
                if (c.kind == "siege")
                {
                    Assert.AreEqual(2, c.heroes.Length, name + " starter hero plus the nation's trial Legendary");
                    Assert.IsFalse(c.heroes[0].trial, name);
                    Assert.IsTrue(c.heroes[1].trial, name + " the second hero is the trial Legendary");
                    Assert.IsNotEmpty(c.heroes[1].ultimate.shape, name);
                }
                else Assert.AreEqual(1, c.heroes.Length, name + " campaign stages use the starter hero only");
                Assert.IsNotEmpty(c.heroes[0].ultimate.shape, name);
                Assert.IsTrue(System.Array.Exists(c.waves[c.waves.Length - 1].spawns, e => e.isBoss), name + " ends with a boss");
            }
        }

        [Test]
        public void StarterHeroesHaveDistinctAimedUltimates()
        {
            var id = Load("siege_indonesia").heroes[0];
            var my = Load("siege_malaysia").heroes[0];
            Assert.AreEqual("id_pattimura", id.heroId);
            Assert.AreEqual("my_parameswara", my.heroId);
            Assert.AreNotEqual(id.ultimate.name, my.ultimate.name);
            Assert.AreNotEqual(id.ultimate.shape, my.ultimate.shape, "Ultimates should aim differently (line vs area)");
            Assert.Greater(id.ultimate.castRange, 0f);
            Assert.Greater(my.ultimate.castRange, 0f);
        }

        [Test]
        public void SiegeIsWinnableWithUltimatesAndHardWithout([Values("siege_indonesia", "siege_malaysia")] string fixture)
        {
            var config = Load(fixture);
            var smart = Run(config, Bot.Smart);
            var idle = Run(config, Bot.Idle);
            Debug.Log($"[balance] {fixture}: smart wins {smart.Wins}/{SeedCount} minGate {smart.MinGateRatio:P0} avg {smart.AvgTime:F0}s | idle wins {idle.Wins}/{SeedCount}");
            Assert.AreEqual(SeedCount, smart.Wins, "aimed Ultimates should always win the tutorial siege");
            Assert.GreaterOrEqual(smart.MinGateRatio, 0.3f, "tutorial siege should leave a comfortable margin");
            Assert.Less(idle.Wins, SeedCount, "Ultimates should matter: ignoring them should risk defeat");
            Assert.Greater(smart.AvgTime, config.minDurationSec, "battles last longer than the server minimum");
            Assert.Less(smart.AvgTime, 120f, "the opening must fit the five-minute flow");
        }

        [Test]
        public void TowersAndGuardsDecideTheStars([Values("siege_indonesia", "siege_malaysia")] string fixture)
        {
            var config = Load(fixture);
            Assert.IsNotNull(config.paths, "the siege has roads");
            Assert.GreaterOrEqual(config.paths.Length, 2);
            Assert.GreaterOrEqual(config.towers.Length, 2, "archer and cannon");
            Assert.Greater(config.startGold, 0);
            var smart = Run(config, Bot.Smart);
            var builder = Run(config, Bot.Builder);
            Debug.Log($"[balance] {fixture}: smart 3-star {smart.ThreeStars} | builder wins {builder.Wins} 3-star {builder.ThreeStars} guard {builder.GuardAlive}");
            Assert.AreEqual(SeedCount, builder.Wins);
            Assert.GreaterOrEqual(builder.ThreeStars, SeedCount * 4 / 5, "towers plus Ultimates should earn 3 stars");
            Assert.Less(smart.ThreeStars, SeedCount / 2, "Ultimates alone should rarely earn 3 stars");
        }

        // Package 23: Chapter 2 stages ramp up. Towers plus Ultimates always win; doing nothing never
        // does; by the last stage Ultimates alone no longer protect the gate well.
        [Test]
        public void ChapterTwoStagesAreWinnableWithTowers([Values("c2_id_landing", "c2_id_groves", "c2_id_fort", "c2_my_godowns", "c2_my_hill", "c2_my_fleet")] string fixture)
        {
            var config = Load(fixture);
            Assert.AreEqual("campaign", config.kind);
            Assert.GreaterOrEqual(config.towers.Length, 2);
            var idle = Run(config, Bot.Idle);
            var builder = Run(config, Bot.Builder);
            var smart = Run(config, Bot.Smart);
            Debug.Log($"[balance] {fixture}: idle {idle.Wins} | smart {smart.Wins} | builder {builder.Wins} 3-star {builder.ThreeStars}");
            Assert.AreEqual(0, idle.Wins, "idle play loses");
            Assert.AreEqual(SeedCount, builder.Wins, "towers plus Ultimates win");
            Assert.GreaterOrEqual(builder.ThreeStars, SeedCount * 4 / 5);
            if (fixture.EndsWith("_fort") || fixture.EndsWith("_fleet"))
                Assert.Less(smart.ThreeStars, SeedCount / 5, "the chapter finale needs towers for 3 stars");
        }

        [Test]
        public void TowersCostGoldAndUpgrade()
        {
            var config = Load("siege_indonesia");
            var sim = new BattleSimulation(config, 5);
            string hero = sim.Heroes[0].PointId;
            Assert.IsFalse(sim.BuildTower(hero, "archer"), "the hero's point is taken");
            string free = System.Array.Find(config.defensePoints, p => !sim.Heroes.Exists(h => h.PointId == p.id)).id;
            int gold = sim.Gold;
            Assert.IsTrue(sim.BuildTower(free, "archer"));
            Assert.AreEqual(gold - config.towers[0].cost[0], sim.Gold);
            Assert.IsFalse(sim.BuildTower(free, "cannon"), "one tower per point");
            Assert.IsFalse(sim.PlaceHero(0, free), "the hero cannot stand on a tower");
            Assert.IsFalse(sim.UpgradeTower(free), "not enough gold yet");
            sim.Start();
            while (sim.Gold < sim.TowerAt(free).NextCost && sim.Outcome == BattleOutcome.InProgress) sim.Advance(0.5f);
            Assert.IsTrue(sim.UpgradeTower(free));
            Assert.AreEqual(2, sim.TowerAt(free).Level);
            Assert.Greater(sim.TowerAt(free).Damage, config.towers[0].damage[0]);
        }

        [Test]
        public void EnemiesFollowTheRoadsAndGuardsBlockThem()
        {
            var config = Load("siege_indonesia");
            NoHeroDamage(config);
            var sim = new BattleSimulation(config, 9);
            sim.Start();
            bool blocked = false;
            float maxOffRoad = 0f;
            for (int i = 0; i < 400 && sim.Outcome == BattleOutcome.InProgress; i++)
            {
                sim.Advance(0.1f);
                foreach (var e in sim.Enemies)
                {
                    if (!e.Alive || e.PathIndex < 0) continue;
                    maxOffRoad = Mathf.Max(maxOffRoad, DistanceToPath(config.paths[e.PathIndex], e.Position));
                    if (e.Attacking && e.Position.x > BattleSimulation.GateReachX + 0.3f) blocked = true;
                }
            }
            Assert.Less(maxOffRoad, 0.6f, "enemies stay on their road");
            Assert.IsTrue(blocked, "the Gate Guards stop enemies before the gate");
            Assert.IsTrue(sim.Hits.Exists(h => h.Source == HitSource.Ally), "guards strike back");
        }

        private static float DistanceToPath(PathDef path, Vector2 p)
        {
            float best = float.MaxValue;
            for (int i = 0; i + 1 < path.points.Length; i++)
            {
                var a = new Vector2(path.points[i].x, path.points[i].y);
                var b = new Vector2(path.points[i + 1].x, path.points[i + 1].y);
                var ab = b - a;
                float t = Mathf.Clamp01(Vector2.Dot(p - a, ab) / ab.sqrMagnitude);
                best = Mathf.Min(best, (a + ab * t - p).magnitude);
            }
            return best;
        }

        [Test]
        public void CampaignStagesAreWinnableAndDossierIsAchievable([Values("campaign_indonesia", "campaign_malaysia")] string fixture)
        {
            var config = Load(fixture);
            var smart = Run(config, Bot.Smart);
            var guardian = Run(config, Bot.SmartGuardian);
            var lazy = Run(config, Bot.Lazy);
            var idle = Run(config, Bot.Idle);
            Debug.Log($"[balance] {fixture}: smart wins {smart.Wins}/{SeedCount} guard {smart.GuardAlive} | guardian wins {guardian.Wins} guard {guardian.GuardAlive} | lazy wins {lazy.Wins} guard {lazy.GuardAlive} | idle wins {idle.Wins}/{SeedCount}");
            Assert.AreEqual(SeedCount, smart.Wins);
            Assert.GreaterOrEqual(guardian.GuardAlive, SeedCount / 2, "a careful player can keep the guard alive for the Heritage Dossier");
            Assert.Less(lazy.GuardAlive, SeedCount / 2, "the dossier needs active Ultimate use, so it is not automatic");
            Assert.Less(idle.Wins, SeedCount, "ignoring Ultimates should risk defeat");
            Assert.Greater(smart.AvgTime, config.minDurationSec);
        }

        [Test]
        public void SimulationIsDeterministic()
        {
            var config = Load("siege_indonesia");
            var a = Play(config, 42, Bot.Smart);
            var b = Play(config, 42, Bot.Smart);
            Assert.AreEqual(a.Outcome, b.Outcome);
            Assert.AreEqual(a.Time, b.Time);
            Assert.AreEqual(a.GateHp, b.GateHp);
            Assert.AreEqual(a.UltimatesUsed, b.UltimatesUsed);
        }

        [Test]
        public void GateFallingIsADefeat()
        {
            var config = Load("siege_indonesia");
            NoHeroDamage(config);
            var sim = Play(config, 1, Bot.Idle);
            Assert.AreEqual(BattleOutcome.Defeat, sim.Outcome);
            Assert.AreEqual(0f, sim.GateHp);
            StringAssert.Contains("gate", sim.DefeatReason);
            var report = sim.BuildReport("s", "r");
            Assert.AreEqual("defeat", report.outcome);
            Assert.IsFalse(report.bossDefeated);
        }

        [Test]
        public void LosingTheCourierIsADefeat()
        {
            var config = Load("campaign_indonesia");
            NoHeroDamage(config);
            var sim = Play(config, 1, Bot.Idle);
            Assert.AreEqual(BattleOutcome.Defeat, sim.Outcome);
            Assert.IsFalse(sim.RequiredAlliesAlive);
        }

        [Test]
        public void VictoryReportMatchesServerRules()
        {
            foreach (var name in Fixtures)
            {
                var config = Load(name);
                var sim = Play(config, 7, Bot.Smart);
                Assert.AreEqual(BattleOutcome.Victory, sim.Outcome, name);
                var r = sim.BuildReport("session", "request");
                Assert.AreEqual("victory", r.outcome);
                Assert.IsTrue(r.bossDefeated, name);
                Assert.IsTrue(r.requiredAllyAlive, name);
                Assert.GreaterOrEqual(r.ultimatesUsed, 1, name);
                if (config.gateMaxHp > 0) Assert.Greater(r.gateHp, 0, name);
                if (config.winCondition == "final_wave_gate_standing") Assert.AreEqual(config.waves.Length, r.wavesCleared, name);
            }
        }

        [Test]
        public void HeroPositionsAreSelectableAndExclusive()
        {
            // Two heroes (as with the trial Legendary): each point holds one hero.
            var config = Load("siege_indonesia");
            config.heroes = new[] { config.heroes[0], Load("siege_malaysia").heroes[0] };
            var sim = new BattleSimulation(config, 1);
            string a = config.defensePoints[0].id, b = config.defensePoints[1].id;
            Assert.AreEqual(a, sim.Heroes[0].PointId);
            Assert.AreEqual(b, sim.Heroes[1].PointId);
            Assert.IsFalse(sim.PlaceHero(1, a), "a point holds one hero");
            Assert.IsFalse(sim.PlaceHero(0, "nowhere"));

            // One starter hero: free choice before battle, a short settle lock when moving mid-battle.
            var solo = new BattleSimulation(StarterOnly(Load("siege_indonesia")), 1);
            Assert.IsTrue(solo.PlaceHero(0, b));
            Assert.AreEqual(0f, solo.Heroes[0].RepositionLock);
            solo.Start();
            Assert.IsTrue(solo.PlaceHero(0, a));
            Assert.Greater(solo.Heroes[0].RepositionLock, 0f);
        }

        [Test]
        public void UltimateIsAimedAndHasACooldown()
        {
            var config = Load("siege_indonesia");
            var sim = new BattleSimulation(config, 3);
            sim.Start();
            Assert.IsFalse(sim.CastUltimate(0, new Vector2(5, 0)), "starts charging");
            while (!sim.Heroes[0].UltimateReady) sim.Advance(0.1f);
            Assert.IsTrue(sim.CastUltimate(0, new Vector2(50, 0)));
            var cast = sim.Casts[sim.Casts.Count - 1];
            Assert.LessOrEqual((cast.Target - cast.From).magnitude, config.heroes[0].ultimate.castRange + 0.001f, "target clamped to cast range");
            Assert.IsFalse(sim.CastUltimate(0, new Vector2(5, 0)), "on cooldown");
        }

        [Test]
        public void LineAndCircleAreas()
        {
            var line = new UltimateDef { shape = "line", radius = 1f, length = 5f };
            Assert.IsTrue(BattleSimulation.IsInUltimateArea(Vector2.zero, new Vector2(10, 0), line, new Vector2(3, 0.9f)));
            Assert.IsFalse(BattleSimulation.IsInUltimateArea(Vector2.zero, new Vector2(10, 0), line, new Vector2(3, 1.2f)));
            Assert.IsFalse(BattleSimulation.IsInUltimateArea(Vector2.zero, new Vector2(10, 0), line, new Vector2(6, 0)));
            Assert.IsFalse(BattleSimulation.IsInUltimateArea(Vector2.zero, new Vector2(10, 0), line, new Vector2(-1, 0)));
            var circle = new UltimateDef { shape = "circle", radius = 2f };
            Assert.IsTrue(BattleSimulation.IsInUltimateArea(Vector2.zero, new Vector2(5, 5), circle, new Vector2(6, 6)));
            Assert.IsFalse(BattleSimulation.IsInUltimateArea(Vector2.zero, new Vector2(5, 5), circle, new Vector2(8, 5)));
        }
    }

    public class CounterPracticeTests
    {
        [Test]
        public void TriangleOfCounters()
        {
            Assert.AreEqual(1, CounterPractice.Resolve("infantry", "ranged"));
            Assert.AreEqual(1, CounterPractice.Resolve("ranged", "cavalry"));
            Assert.AreEqual(1, CounterPractice.Resolve("cavalry", "infantry"));
            Assert.AreEqual(-1, CounterPractice.Resolve("ranged", "infantry"));
            Assert.AreEqual(0, CounterPractice.Resolve("cavalry", "cavalry"));
        }

        [Test]
        public void EveryRoundHasACounter()
        {
            var seen = new HashSet<string>();
            foreach (var enemy in CounterPractice.Rounds)
            {
                var counter = CounterPractice.CounterOf(enemy);
                Assert.IsNotNull(counter);
                seen.Add(counter);
            }
            Assert.AreEqual(3, seen.Count, "practice teaches all three counters");
        }
    }
}
