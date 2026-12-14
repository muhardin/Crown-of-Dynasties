using System;
using System.IO;
using CrownOfDynasties.Core;
using NUnit.Framework;
using UnityEngine;

namespace CrownOfDynasties.Tests
{
    // The server decides Dynasty Siege results by replaying the battle record in its own copy of
    // the simulation (server/src/battle_sim.ts). These golden replays were played by that copy
    // (server/export_replay_fixtures.mjs); BattleSimulation.cs must land on the same result, or
    // honest players' victories would be refused.
    public class BattleReplayCrossCheckTests
    {
        [Serializable]
        private class GoldenReplay
        {
            public string fixture;
            public string bot;
            public int seed;
            public BattleInput[] inputs;
            public string outcome;
            public int gateHp;
            public int wavesCleared;
            public int steps;
            public int ultimatesUsed;
            public bool guardAlive;
            public bool bossDefeated;
        }

        [Serializable]
        private class GoldenFile
        {
            public GoldenReplay[] replays;
        }

        private static string FixturePath(string name) => Path.Combine(Application.dataPath, "Tests/EditMode/Fixtures", name + ".json");

        private static BattleSimulation Replay(BattleConfig config, int seed, BattleInput[] inputs)
        {
            var sim = new BattleSimulation(config, seed);
            int cap = Mathf.CeilToInt(config.timeLimitSec / BattleSimulation.FixedStep) + 40;
            int i = 0;
            while (true)
            {
                while (i < inputs.Length && inputs[i].s <= sim.StepCount)
                {
                    var inp = inputs[i++];
                    switch (inp.k)
                    {
                        case "place": sim.PlaceHero(inp.h, inp.p); break;
                        case "start": sim.Start(); break;
                        case "build": sim.BuildTower(inp.p, inp.t); break;
                        case "upgrade": sim.UpgradeTower(inp.p); break;
                        case "cast": sim.CastUltimate(inp.h, new Vector2(inp.x / 100f, inp.y / 100f)); break;
                    }
                }
                if (!sim.Started || sim.Outcome != BattleOutcome.InProgress || sim.StepCount >= cap) break;
                sim.Advance(BattleSimulation.FixedStep);
            }
            return sim;
        }

        [Test]
        public void ClientReplaysMatchTheServer()
        {
            var golden = JsonUtility.FromJson<GoldenFile>(File.ReadAllText(FixturePath("siege_replays")));
            Assert.IsNotNull(golden);
            Assert.GreaterOrEqual(golden.replays.Length, 4);
            foreach (var g in golden.replays)
            {
                var config = JsonUtility.FromJson<BattleConfig>(File.ReadAllText(FixturePath(g.fixture)));
                var sim = Replay(config, g.seed, g.inputs ?? new BattleInput[0]);
                var report = sim.BuildReport("s", "r");
                string label = $"{g.fixture} {g.bot}#{g.seed}";
                Assert.AreEqual(g.outcome, report.outcome, label + " outcome");
                Assert.AreEqual(g.steps, report.steps, label + " steps");
                Assert.AreEqual(g.wavesCleared, report.wavesCleared, label + " waves cleared");
                Assert.AreEqual(g.ultimatesUsed, report.ultimatesUsed, label + " Ultimates used");
                Assert.AreEqual(g.bossDefeated, report.bossDefeated, label + " boss");
                Assert.AreEqual(g.guardAlive, report.guardAlive, label + " Gate Guards");
                Assert.LessOrEqual(Mathf.Abs(g.gateHp - report.gateHp), 1, label + " gate HP");
            }
        }

        [Test]
        public void RecordedInputsReplayToTheSameResult()
        {
            // A battle played in the client records its inputs; replaying them gives the same result.
            var config = JsonUtility.FromJson<BattleConfig>(File.ReadAllText(FixturePath("siege_indonesia")));
            var live = new BattleSimulation(config, 5);
            live.Start();
            int cap = Mathf.CeilToInt(config.timeLimitSec / BattleSimulation.FixedStep) + 40;
            while (live.Outcome == BattleOutcome.InProgress && live.StepCount < cap)
            {
                live.Advance(BattleSimulation.FixedStep);
                if (live.StepCount % 2 != 0) continue;
                for (int h = 0; h < live.Heroes.Count; h++)
                    if (live.Heroes[h].UltimateReady)
                    {
                        var target = live.BestUltimateTarget(h, out int hits);
                        if (hits > 0) live.CastUltimate(h, target);
                    }
            }
            var a = live.BuildReport("s", "r");
            var b = Replay(config, 5, a.inputs).BuildReport("s", "r");
            Assert.AreEqual(a.outcome, b.outcome);
            Assert.AreEqual(a.steps, b.steps);
            Assert.AreEqual(a.gateHp, b.gateHp);
            Assert.AreEqual(a.ultimatesUsed, b.ultimatesUsed);
        }
    }
}
