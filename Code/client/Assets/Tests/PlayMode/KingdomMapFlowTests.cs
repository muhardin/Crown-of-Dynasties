using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Core;
using CrownOfDynasties.Game;
using CrownOfDynasties.Map;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.TestTools;

namespace CrownOfDynasties.Tests
{
    // Milestone B (packages 08 + 09) in the Unity client against the local Nakama: the opening is
    // finished through the client's own RPC calls (the battles themselves are covered by
    // FirstPlayableFlowTests), then the Kingdom map is driven the way its buttons do.
    // Set COD_SCREENSHOTS=/dir (and run without -nographics) to save PNGs of the map screens.
    public class KingdomMapFlowTests
    {
        private GameObject host;
        private GameFlow Flow => GameFlow.Instance;
        private KingdomScreen K => Flow.Kingdom;

        [SetUp]
        public void SetUp()
        {
            PlayerPrefs.DeleteAll();
            PlayerPrefs.SetString("cod.deviceId", "playmode-map-" + Guid.NewGuid());
            PlayerPrefs.SetString("cod.host", "127.0.0.1");
            PlayerPrefs.SetInt("cod.port", 7350);
            PlayerPrefs.SetInt("cod.introSeen", 1);
            PlayerPrefs.Save();
        }

        [TearDown]
        public void TearDown()
        {
            if (host != null) UnityEngine.Object.Destroy(host);
            var es = UnityEngine.Object.FindAnyObjectByType<UnityEngine.EventSystems.EventSystem>();
            if (es != null) UnityEngine.Object.Destroy(es.gameObject);
            PlayerPrefs.DeleteAll();
        }

        private void LaunchApp()
        {
            host = new GameObject("CrownOfDynasties");
            host.AddComponent<GameFlow>();
        }

        private IEnumerator WaitFor(Func<bool> condition, float timeoutSec, string what)
        {
            float start = Time.realtimeSinceStartup;
            while (!condition())
            {
                if (Time.realtimeSinceStartup - start > timeoutSec)
                    Assert.Fail($"Timed out waiting for {what}. Screen={Flow?.CurrentScreen} Error={Flow?.LastError} Toast={K?.LastToast}");
                yield return null;
            }
        }

        private IEnumerator Await(Task task, string what, float timeout = 60f)
        {
            yield return WaitFor(() => task.IsCompleted, timeout, what);
            if (task.IsFaulted) Assert.Fail($"{what} failed: {task.Exception}");
        }

        private IEnumerator Await<T>(Task<T> task, string what, Action<T> result, float timeout = 60f)
        {
            yield return WaitFor(() => task.IsCompleted, timeout, what);
            if (task.IsFaulted) Assert.Fail($"{what} failed: {task.Exception}");
            result(task.Result);
        }

        private IEnumerator Shot(string name, int width = 1920, int height = 1080)
        {
            string dir = Environment.GetEnvironmentVariable("COD_SCREENSHOTS");
            if (string.IsNullOrEmpty(dir)) yield break;
            yield return null;
            yield return null;
            var canvas = host.GetComponentInChildren<Canvas>();
            var rt = new RenderTexture(width, height, 24);
            var camGo = new GameObject("ShotCamera");
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = Color.black;
            cam.targetTexture = rt;
            var oldMode = canvas.renderMode;
            canvas.renderMode = RenderMode.ScreenSpaceCamera;
            canvas.worldCamera = cam;
            canvas.planeDistance = 10f;
            yield return null;
            Canvas.ForceUpdateCanvases();
            cam.Render();
            var prev = RenderTexture.active;
            RenderTexture.active = rt;
            var tex = new Texture2D(rt.width, rt.height, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, rt.width, rt.height), 0, 0);
            tex.Apply();
            RenderTexture.active = prev;
            canvas.renderMode = oldMode;
            canvas.worldCamera = null;
            System.IO.Directory.CreateDirectory(dir);
            System.IO.File.WriteAllBytes(System.IO.Path.Combine(dir, $"kingdom_{name}.png"), tex.EncodeToPNG());
            UnityEngine.Object.Destroy(tex);
            UnityEngine.Object.Destroy(camGo);
            rt.Release();
        }

        private IEnumerator FinishBattle(bool campaign)
        {
            BattleStartResponse start = null;
            yield return Await(campaign ? Flow.Net.StartCampaignAsync() : Flow.Net.StartSiegeAsync(), "start battle", r => start = r);
            // A Dynasty Siege needs a real battle record (the server replays it): the dev-tools bot plays it.
            DevAutoplayResponse auto = null;
            if (!campaign) yield return Await(Flow.Net.LiveOpsAsync<DevAutoplayResponse>("dev_battle_autoplay"), "autoplay siege", r => auto = r);
            yield return new WaitForSecondsRealtime(start.config.minDurationSec + 1.5f);
            var report = campaign ? new BattleReport
            {
                requestId = Guid.NewGuid().ToString(),
                sessionId = start.session.sessionId,
                outcome = "victory",
                gateHp = start.config.gateMaxHp > 0 ? Mathf.FloorToInt(start.config.gateMaxHp * 0.6f) : 0,
                wavesCleared = start.config.waves.Length,
                bossDefeated = true,
                requiredAllyAlive = true,
                guardAlive = true,
                ultimatesUsed = 4
            } : auto.report;
            report.requestId = Guid.NewGuid().ToString();
            report.sessionId = start.session.sessionId;
            if (campaign) yield return Await(Flow.Net.FinishCampaignAsync(report), "finish campaign");
            else yield return Await(Flow.Net.FinishSiegeAsync(report), "finish siege");
        }

        private IEnumerator ReachKingdom(string nation, bool checkLockedWorld = false)
        {
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "nation_select", 20f, "nation select");
            yield return new WaitForSecondsRealtime(0.5f);
            yield return Await(Flow.ChooseNation(nation), "choose nation");
            yield return WaitFor(() => Flow.CurrentScreen == "siege" && !Flow.IsBusy, 20f, "siege screen");
            yield return FinishBattle(false);
            foreach (var step in new[] { "castle_wall", "farm", "lumber_mill", "barracks" })
                yield return Await(Flow.Net.RebuildStepAsync(step, Guid.NewGuid().ToString()), "rebuild " + step);
            yield return Await(Flow.Net.TrainFirstBatchAsync(Guid.NewGuid().ToString()), "train");
            yield return new WaitForSecondsRealtime(6f);
            yield return Await(Flow.Net.GetKingdomAsync(), "reload");
            yield return Await(Flow.Net.CompletePracticeAsync(), "practice");
            if (checkLockedWorld)
            {
                Flow.ShowKingdom();
                yield return null;
                Assert.IsTrue(K.IsCityVisible, "Before Chapter 1 the City opens directly");
                K.ToggleCityView();
                Assert.AreEqual("worldLocked", K.OpenPanel);
                Assert.AreEqual(0, K.Refreshes);
                yield return Shot("world_locked_city");
            }
            yield return FinishBattle(true);
            Assert.AreEqual("gathering", Flow.Net.CurrentObjective.id);
            yield return Await(Flow.Route(), "route to the Kingdom");
            yield return WaitFor(() => Flow.CurrentScreen == "kingdom" && K != null && K.Refreshes > 0, 20f, "Kingdom map loaded");
        }

        // Package 23: daily quests and the activity chest, achievements, the weekly events,
        // hero lore unlocked by the campaign, and the campaign map opening Chapter 2.
        [UnityTest, Timeout(600000)]
        public IEnumerator DailyPlay_QuestsCampaignLore()
        {
            yield return ReachKingdom("indonesia");
            yield return WaitFor(() => K.Daily != null, 20f, "daily state loaded");
            Assert.AreEqual(5, K.Daily.quests.Length);
            Assert.IsTrue(K.Daily.quests[0].done, "check-in done on arrival");
            Assert.IsNotNull(GameObject.Find("QuestsBadge"), "badge shows a waiting reward");

            yield return Await(K.ShowQuests("daily"), "open quests");
            Assert.AreEqual("quests", K.OpenPanel);
            Assert.IsNotNull(GameObject.Find("Quest_checkin"));
            yield return Shot("30_quests_daily");
            yield return Await(K.ClaimQuest("checkin"), "claim check-in");
            Assert.AreEqual(20, K.Daily.points);
            Assert.IsTrue(K.Daily.chests[0].canClaim, "first chest opens at 20 points");
            yield return Await(K.OpenChest(0), "open chest");
            Assert.IsTrue(K.Daily.chests[0].claimed);
            yield return Await(K.ShowQuests("achievements"), "achievements tab");
            Assert.IsNotNull(GameObject.Find("Achievement_castle"));
            yield return Shot("31_quests_achievements");
            yield return Await(K.ShowQuests("events"), "events tab");
            Assert.AreEqual(7, K.Daily.calendar.Length);
            Assert.IsNotNull(GameObject.Find("TodayEvent"));
            yield return Shot("32_quests_events");
            K.ClosePanel();

            // Hero lore: chapter II opens after Campaign Chapter 1, chapter III stays locked.
            K.ShowHeroes();
            yield return WaitFor(() => K.OpenPanel == "heroes" && GameObject.Find("Button_Hero lore") != null, 15f, "hero roster");
            yield return Shot("hero_collection");
            yield return Shot("hero_collection_wide", 1920, 864);
            GameObject.Find("Button_Hero lore").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => GameObject.Find("Lore_3") != null, 15f, "hero page");
            Assert.IsFalse(GameObject.Find("Lore_2").GetComponentsInChildren<UnityEngine.UI.Text>().Any(t => t.text.Contains("to read on")), "chapter II readable");
            Assert.IsTrue(GameObject.Find("Lore_3").GetComponentsInChildren<UnityEngine.UI.Text>().Any(t => t.text.Contains("Chapter 2")), "chapter III locked");
            yield return Shot("33_hero_lore");
            K.ClosePanel();

            // Campaign map: Chapter 1 cleared, the first Chapter 2 stage is next.
            _ = Flow.OpenCampaign();
            yield return WaitFor(() => Flow.CurrentScreen == "campaign_select", 15f, "campaign map");
            Assert.IsNotNull(GameObject.Find("Stage_c2_id_landing"));
            Assert.AreEqual("c2_id_landing", Flow.SelectedStageId);
            Assert.IsTrue(GameObject.Find("StageBattle").GetComponent<UnityEngine.UI.Button>().interactable);
            yield return Shot("34_campaign_map");
            Flow.SelectCampaignStage("c2_id_groves");
            Assert.IsFalse(GameObject.Find("StageBattle").GetComponent<UnityEngine.UI.Button>().interactable, "next stage locked");
            yield return Shot("35_campaign_locked");
        }

        [UnityTest, Timeout(600000)]
        public IEnumerator KingdomMap_GatherRecallSearchBookmarks()
        {
            yield return ReachKingdom("malaysia");
            var data = K.Map.Data;

            // 08: castle in the Starter Lands, centred, with tiles around it
            var home = new Vector2(data.home.x, data.home.y);
            Assert.AreEqual(3, KingdomMapMath.RingOf(home), "castle in the Starter Lands");
            Assert.Less(Vector2.Distance(K.Map.Cam.Focus, home), 1f, "map opens centred on the castle");
            Assert.IsTrue(data.castles.Any(c => c.mine), "own castle drawn");
            Assert.Greater(data.tiles.Length, 3, "resource tiles drawn");
            Assert.AreEqual(8, data.map.passes.Length);
            yield return Shot("01_home");

            // Pan and zoom, then refresh follows the view
            K.Map.FocusOn(new Vector2(360, 300), 0.6f);
            int before = K.Refreshes;
            yield return WaitFor(() => K.Refreshes > before, 15f, "refresh after moving the view");
            Assert.AreEqual("Imperial Ring", K.Map.Data.view.ringName);
            yield return Shot("02_imperial_ring");
            K.Map.FocusOn(KingdomMapMath.Center, 0.6f);
            yield return Shot("wonder_landmark");
            yield return Shot("wonder_landmark_wide", 1920, 864);
            K.Map.FocusOn(new Vector2(300, 300), 0.3f);
            yield return Shot("03_zoomed_out");

            // Radar search from home, jump to the nearest timber tile, open it
            K.GoHome();
            K.Map.FocusOn(home, 1f);
            yield return Await(K.Search("timber", 1), "radar search");
            Assert.AreEqual("search", K.OpenPanel);
            Assert.Greater(K.LastSearch.results.Length, 0);
            yield return Shot("04_search");
            var target = K.LastSearch.results[0];
            K.JumpToTile(target);
            yield return WaitFor(() => K.OpenPanel == "tile" && K.SelectedTile != null && K.SelectedTile.id == target.id, 15f, "tile panel");
            yield return Shot("05_tile_panel");

            // 09: pick troops, preview, march
            K.ShowGatherPanel(K.SelectedTile);
            K.SetMaxTroops();
            yield return WaitFor(() => K.LastPreview != null, 15f, "march preview");
            Assert.AreEqual(30, K.PendingTroops.Total);
            Assert.AreEqual(10 * 6 + 10 * 5 + 10 * 8, K.LastPreview.capacity);
            yield return Shot("06_gather_panel");
            bool sent = false;
            yield return Await(K.SendMarch(), "send march", r => sent = r);
            Assert.IsTrue(sent, "march sent: " + Flow.LastError);
            var mine = K.Map.Data.mine;
            Assert.AreEqual(1, mine.marches.Length);
            Assert.AreEqual(0, mine.troopsHome.Total, "all troops left the castle");
            var march = mine.marches[0];
            yield return new WaitForSecondsRealtime(2f);
            yield return Shot("07_marching");

            // The token moves along the route between refreshes
            var pts = march.PathPoints();
            Vector2 p1 = KingdomMapMath.MarchPosition(pts, K.Map.ServerNow, march.departAt, march.arriveAt, march.gatherEndAt, march.returnStartAt, march.returnFromProgress, march.returnAt, march.recalled);
            Assert.Greater(Vector2.Distance(p1, pts[0]), 0.1f, "token has left the castle");

            // Reopen the app: the march is still there
            UnityEngine.Object.Destroy(host);
            host = null;
            yield return null;
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "kingdom" && K != null && K.Refreshes > 0, 30f, "Kingdom after reopening");
            Assert.AreEqual(march.id, K.Map.Data.mine.marches[0].id, "march survives closing the app");

            // Fast-forward (dev server only) to the return: load credited, report toast
            int timberBefore = Flow.Net.CurrentKingdom.resources.timber;
            yield return Await(Flow.Net.DevAdvanceMarchesAsync(3600), "advance time");
            yield return Await(K.Refresh(), "refresh after return");
            Assert.AreEqual(0, K.Map.Data.mine.marches.Length);
            Assert.AreEqual(30, K.Map.Data.mine.troopsHome.Total, "troops are home");
            // (Lumber Mill production keeps adding a few Timber per second, so compare with >=.)
            Assert.GreaterOrEqual(Flow.Net.CurrentKingdom.resources.timber, timberBefore + march.amount, "load credited");
            var report = K.Map.Data.mine.reports.Single(r => r.marchId == march.id);
            Assert.AreEqual(march.amount, report.amount, "one report with the full load");
            Assert.AreEqual("hunt", Flow.Net.CurrentObjective.id, "first gather completes step 9; Monster Hunt is next");
            StringAssert.Contains("returned", K.LastToast);
            yield return Shot("08_returned");

            // Recall while outbound
            yield return Await(K.Search("food", 1), "search food");
            K.JumpToTile(K.LastSearch.results[0]);
            yield return WaitFor(() => K.OpenPanel == "tile", 15f, "food tile panel");
            K.ShowGatherPanel(K.SelectedTile);
            K.AdjustTroop("cavalry", 5);
            yield return WaitFor(() => K.LastPreview != null, 15f, "preview");
            yield return Await(K.SendMarch(), "send second march");
            var second = K.Map.Data.mine.marches[0];
            yield return Await(K.Recall(second.id), "recall");
            // Recalled 1 s after leaving, it is home within about a second: either still returning
            // with no load, or already settled with a recalled report and no load.
            if (K.Map.Data.mine.marches.Length > 0)
            {
                var recalled = K.Map.Data.mine.marches[0];
                Assert.IsTrue(recalled.recalled);
                Assert.AreEqual("returning", recalled.phase);
                Assert.AreEqual(0, recalled.amount);
            }
            else
            {
                var rep = System.Array.Find(K.Map.Data.mine.reports, r => r.marchId == second.id);
                Assert.IsNotNull(rep);
                Assert.IsTrue(rep.recalled);
                Assert.AreEqual(0, rep.amount);
            }

            // Bookmarks and coordinate jump
            yield return Await(K.SaveBookmark(new Vector2(300, 300), "The Wonder"), "bookmark");
            Assert.IsTrue(K.Map.Data.bookmarks.Any(b => b.label == "The Wonder"));
            K.ShowBookmarks();
            yield return Shot("09_bookmarks");
            Assert.IsTrue(KingdomMapMath.TryParseCoords("X:180 Y:300", out var go));
            K.GoTo(go);
            Assert.AreEqual(new Vector2(180, 300), K.Map.Cam.Focus);
            K.ShowOverview();
            yield return Shot("10_overview");
            Assert.AreEqual("overview", K.OpenPanel);
        }
    
        // Package 10: hunt the starter monster, forge the Bronze Bracer, equip it, heal the wounded.
        [UnityTest, Timeout(600000)]
        public IEnumerator MonsterHunt_ForgeEquipHeal()
        {
            yield return ReachKingdom("indonesia");

            // Step 9 (first gather) through the client API, fast-forwarded.
            MapSearchResponse food = null;
            yield return Await(Flow.Net.MapSearchAsync("food", 1, K.Map.Cam.Focus.x, K.Map.Cam.Focus.y), "food search", r => food = r);
            yield return Await(Flow.Net.MarchDispatchAsync(food.results[0].id, new MarchTroops { infantry = 1 }, Guid.NewGuid().ToString()), "gather");
            yield return Await(Flow.Net.DevAdvanceMarchesAsync(4 * 3600), "advance");
            yield return Await(K.Refresh(), "refresh");
            Assert.AreEqual("hunt", Flow.Net.CurrentObjective.id);

            // Tapping the objective opens the monster radar.
            K.FollowObjective();
            yield return WaitFor(() => K.OpenPanel == "search" && K.LastSearch != null && K.LastSearch.kind == "monster", 15f, "monster radar");
            var boar = K.LastSearch.results[0];
            Assert.AreEqual(1, boar.level);
            Assert.IsTrue(boar.IsMonster);
            K.JumpToTile(boar);
            yield return WaitFor(() => K.OpenPanel == "monster" && K.SelectedTile != null && K.SelectedTile.id == boar.id, 15f, "monster panel");
            yield return Shot("11_monster");

            K.ShowGatherPanel(K.SelectedTile);
            K.SetMaxTroops();
            yield return WaitFor(() => K.LastPreview != null, 15f, "hunt preview");
            Assert.IsTrue(K.LastPreview.IsHunt);
            Assert.IsTrue(K.LastPreview.hunt.victory, "30 troops beat the starter monster");
            Assert.IsTrue(K.LastPreview.hunt.forgeTokenGuaranteed);
            yield return Shot("12_hunt_preview");
            bool sent = false;
            yield return Await(K.SendMarch(), "attack", r => sent = r);
            Assert.IsTrue(sent, "hunt sent: " + Flow.LastError);
            var hunt = K.Map.Data.mine.marches[0];
            Assert.IsTrue(hunt.IsHunt);
            yield return new WaitForSecondsRealtime(1.5f);
            yield return Shot("13_hunting");

            // Return: loot, wounds, report toast.
            yield return Await(Flow.Net.DevAdvanceMarchesAsync(3600), "advance to return");
            yield return Await(K.Refresh(), "refresh after hunt");
            StringAssert.Contains("Victory", K.LastToast);
            Assert.AreEqual("forge", Flow.Net.CurrentObjective.id);
            int wounded = K.Map.Data.mine.wounded.Total;
            Assert.Greater(wounded, 0, "hunt wounds go to the Hospital");
            Assert.AreEqual(30 - wounded, K.Map.Data.mine.troopsHome.Total);
            yield return Shot("14_hunt_returned");

            // Forge from the Bag.
            K.FollowObjective();
            yield return WaitFor(() => K.OpenPanel == "forge" && K.Armory != null, 15f, "Bag and Forge");
            Assert.AreEqual(1, K.Armory.Count("forge_token"));
            Assert.AreEqual(5, K.Armory.Count("bronze_scrap"));
            Assert.IsTrue(K.Armory.recipes[0].canForge);
            yield return Shot("15_forge_ready");
            bool forged = false;
            yield return Await(K.Forge("bronze_bracer"), "forge", r => forged = r);
            Assert.IsTrue(forged, "forged: " + Flow.LastError);
            Assert.AreEqual(1, K.Armory.gear.Length);
            Assert.AreEqual(0, K.Armory.Count("forge_token"));
            Assert.AreEqual("equip", Flow.Net.CurrentObjective.id);

            // Equip: the hero wears it and the portrait shows the bracer.
            bool equipped = false;
            yield return Await(K.Equip(K.Armory.gear[0].uid), "equip", r => equipped = r);
            Assert.IsTrue(equipped, "equipped: " + Flow.LastError);
            Assert.IsTrue(K.Armory.gear[0].Equipped);
            Assert.AreEqual("first_guild", Flow.Net.CurrentObjective.id);
            var badge = K.transform.Find("Hud/PlayerPlate/PortraitFrame/GearBadge");
            Assert.IsNotNull(badge);
            Assert.IsTrue(badge.gameObject.activeSelf, "bracer badge on the portrait");
            yield return Shot("16_equipped");
            K.FollowObjective();
            yield return WaitFor(() => K.OpenPanel == "guild" && K.Guild != null, 15f, "first Guild objective opens the directory");
            Assert.IsFalse(K.Guild.InGuild);
            K.ShowHeroes();
            yield return WaitFor(() => K.OpenPanel == "heroes", 15f, "heroes panel");
            yield return Shot("17_heroes");

            // Heal the wounded.
            yield return Await(K.Heal(), "heal");
            Assert.IsTrue(K.Map.Data.mine.healing.Active);
            yield return Await(Flow.Net.DevAdvanceMarchesAsync(600), "advance healing");
            yield return Await(K.Refresh(), "refresh after healing");
            Assert.AreEqual(30, K.Map.Data.mine.troopsHome.Total, "healed troops are back");

            // Reopen the app: the Bracer is still worn.
            UnityEngine.Object.Destroy(host);
            host = null;
            yield return null;
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "kingdom" && K != null && K.Refreshes > 0, 30f, "Kingdom after reopening");
            yield return WaitFor(() => K.transform.Find("Hud/PlayerPlate/PortraitFrame/GearBadge").gameObject.activeSelf, 10f, "badge after reopening");
            yield return Await(K.RefreshArmory(), "armory after reopening");
            Assert.IsTrue(K.Armory.gear[0].Equipped, "gear survives closing the app");
        }

        // Package 11: open the Bag, use packs and a shield, see a refused use, March Recall a gather.
        [UnityTest, Timeout(600000)]
        public IEnumerator Inventory_UsePacksShieldRecall()
        {
            yield return ReachKingdom("malaysia");

            yield return Await(K.ShowBag(), "open Bag");
            Assert.IsNotNull(GameObject.Find("CollectionSearch"));
            yield return Shot("bag_collection");
            yield return Shot("bag_collection_wide", 1920, 864);
            var search = GameObject.Find("CollectionSearch").GetComponent<UnityEngine.UI.InputField>();
            search.text = "Food Pack";
            yield return null;
            var action = GameObject.Find("UseAll_item_food_pack_1k");
            Assert.IsNotNull(action, "search selects the matching pack and exposes bulk use");
            Assert.AreEqual("bag", K.OpenPanel);
            var inv = K.Inventory;
            Assert.AreEqual(2, inv.Count("item_food_pack_1k"), "starter kit");
            Assert.AreEqual(1, inv.Count("item_march_recall"));
            Assert.IsTrue(inv.Find("item_anti_scout_8h").usable, "Anti-Scout works since PvP (package 14)");
            yield return Shot("18_bag");

            // Resource packs, all at once.
            int foodBefore = Flow.Net.CurrentKingdom.resources.food;
            bool used = false;
            action.GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => K.Inventory.Count("item_food_pack_1k") == 0, 15f, "use food packs");
            Assert.GreaterOrEqual(Flow.Net.CurrentKingdom.resources.food, foodBefore + 2000);
            Assert.AreEqual(0, K.Inventory.Count("item_food_pack_1k"));
            StringAssert.Contains("+2000 Food", K.LastToast);

            // A refused use explains itself and keeps the item.
            int speedups = K.Inventory.Count("item_speedup_15m");
            yield return Await(K.UseItem("item_speedup_15m", 1, null), "refused use", r => used = r);
            Assert.IsFalse(used);
            StringAssert.Contains("Nothing is training", K.LastToast);
            yield return Await(K.ShowBag(), "reopen Bag");
            Assert.AreEqual(speedups, K.Inventory.Count("item_speedup_15m"), "stock intact");

            // Peace Shield: blue ring on the portrait.
            yield return Await(K.UseItem("item_peace_shield_4h", 1, null), "use shield", r => used = r);
            Assert.IsTrue(used, Flow.LastError);
            Assert.IsTrue(K.transform.Find("Hud/PlayerPlate/PortraitFrame/ShieldBadge").gameObject.activeSelf, "shield ring shown");
            yield return Shot("19_shield");

            // March Recall on a gathering march.
            yield return Await(K.Search("food", 1), "search food");
            K.JumpToTile(K.LastSearch.results[0]);
            yield return WaitFor(() => K.OpenPanel == "tile", 15f, "tile panel");
            K.ShowGatherPanel(K.SelectedTile);
            yield return WaitFor(() => K.LastPreview != null, 15f, "preview");
            yield return Await(K.SendMarch(), "send march");
            var march = K.Map.Data.mine.marches[0];
            yield return Await(K.ShowBag(), "Bag with a march out");
            Assert.IsTrue(K.Inventory.Find("item_march_recall").usable);
            K.ShowRecallPicker();
            Assert.AreEqual("recall_pick", K.OpenPanel);
            yield return Shot("20_recall_pick");
            yield return Await(K.UseItem("item_march_recall", 1, march.id), "March Recall", r => used = r);
            Assert.IsTrue(used, Flow.LastError);
            yield return Await(K.Refresh(), "refresh");
            Assert.AreEqual(0, K.Map.Data.mine.marches.Length, "march is home");
            Assert.AreEqual(30, K.Map.Data.mine.troopsHome.Total);
            yield return Shot("21_after_recall");

            // Reopen the app: the shield and the used stock persist.
            UnityEngine.Object.Destroy(host);
            host = null;
            yield return null;
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "kingdom" && K != null && K.Refreshes > 0, 30f, "Kingdom after reopening");
            Assert.IsTrue(K.transform.Find("Hud/PlayerPlate/PortraitFrame/ShieldBadge").gameObject.activeSelf, "shield after reopening");
            yield return Await(K.ShowBag(), "Bag after reopening");
            Assert.AreEqual(0, K.Inventory.Count("item_march_recall"));
            Assert.AreEqual(0, K.Inventory.Count("item_food_pack_1k"));
        }

        // Package 15: troop status, welcome mail claimed once, a lost hunt fills the Hospital and the
        // starter recovery queue, the combat report (shared), a scout report.
        [UnityTest, Timeout(600000)]
        public IEnumerator Recovery_TroopsMailReports()
        {
            yield return ReachKingdom("indonesia");

            yield return Await(K.ShowTroops(), "troops");
            Assert.AreEqual("troops", K.OpenPanel);
            Assert.AreEqual(30, K.Troops.totalCount);
            Assert.AreEqual(10, K.Troops.hospital.capacity);
            Assert.IsTrue(K.Troops.protection.starter);
            Assert.IsTrue(K.transform.Find("Hud/PlayerPlate/PortraitFrame/ShieldBadge").gameObject.activeSelf, "beginner protection ring");
            yield return Shot("22_troops");

            // Welcome mail: claim once.
            yield return Await(K.ShowMail("system"), "mail");
            Assert.AreEqual("mail", K.OpenPanel);
            MailItem welcome = null;
            foreach (var m in K.Mail.mail) if (m.title == "Welcome to the Kingdom") welcome = m;
            Assert.IsNotNull(welcome);
            Assert.IsTrue(welcome.CanClaim);
            yield return Shot("23_mail");
            int food0 = Flow.Net.CurrentKingdom.resources.food;
            bool ok = false;
            yield return Await(K.ClaimMail(welcome.id, false), "claim", r => ok = r);
            Assert.IsTrue(ok);
            Assert.GreaterOrEqual(Flow.Net.CurrentKingdom.resources.food, food0 + 500);
            Assert.IsFalse(K.Mail.Find(welcome.id).CanClaim);
            yield return Await(K.ClaimMail(welcome.id, false), "claim again", r => ok = r);
            Assert.IsFalse(ok);
            StringAssert.Contains("Already claimed", K.LastToast);

            // A hunt the troops lose: 18 wounded, 10 Hospital beds, 8 in the starter recovery queue.
            var focus = K.Map.Cam.Focus;
            MapSearchResponse strong = null;
            yield return Await(Flow.Net.MapSearchAsync("monster", 3, focus.x, focus.y, 3), "strong monster", r => strong = r);
            MarchResponse sent = null;
            yield return Await(Flow.Net.MarchDispatchAsync(strong.results[0].id, new MarchTroops { infantry = 10, ranged = 10, cavalry = 10 }, Guid.NewGuid().ToString()), "lost hunt", r => sent = r);
            yield return Await(Flow.Net.DevAdvanceMarchesAsync(3600), "advance");
            yield return Await(K.Refresh(), "refresh");
            yield return Await(K.ShowTroops(), "troops after defeat");
            Assert.AreEqual(10, K.Troops.hospital.used);
            Assert.AreEqual(1, K.Troops.overflowQueue.Length);
            Assert.AreEqual(8, K.Troops.overflowQueue[0].count);
            Assert.AreEqual(30, K.Troops.totalCount, "no troop lost while a starter");
            yield return Shot("24_troops_overflow");

            // Its report, from the Reports tab.
            yield return Await(K.ShowMail("report"), "reports tab");
            MailItem defeat = null;
            foreach (var m in K.Mail.mail) if (m.category == "report" && m.title.StartsWith("Defeat")) defeat = m;
            Assert.IsNotNull(defeat);
            yield return Shot("25_report_mail");
            yield return Await(K.ShowReport(defeat.reportId, null), "report");
            Assert.AreEqual("report", K.OpenPanel);
            Assert.AreEqual("combat", K.LastReport.type);
            Assert.AreEqual(8, K.LastReport.toOverflow);
            Assert.AreEqual(10, K.LastReport.toHospital);
            yield return Await(K.ShareReport(defeat.reportId), "share");
            Assert.IsTrue(K.LastReport.shared);
            yield return Shot("26_report");

            // Scout a starter monster.
            MapSearchResponse weak = null;
            yield return Await(Flow.Net.MapSearchAsync("monster", 1, focus.x, focus.y, 1), "weak monster", r => weak = r);
            yield return Await(K.Scout(weak.results[0]), "scout", r => ok = r);
            Assert.IsTrue(ok);
            Assert.AreEqual("scout", K.LastReport.type);
            yield return Shot("27_scout");

            // Reopen: the claimed mail stays claimed, the queue is still there.
            UnityEngine.Object.Destroy(host);
            host = null;
            yield return null;
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "kingdom" && K != null && K.Refreshes > 0, 30f, "Kingdom after reopening");
            yield return Await(K.ShowMail("system"), "mail after reopening");
            Assert.IsFalse(K.Mail.Find(welcome.id).CanClaim);
            yield return Await(K.ShowTroops(), "troops after reopening");
            Assert.AreEqual(30, K.Troops.totalCount);
        }

        // Package 19: base and reduced times across construction, research, training and recovery,
        // a speedup recorded as a shortcut, the same values after reopening.
        [UnityTest, Timeout(600000)]
        public IEnumerator Timers_BreakdownAndShortcuts()
        {
            yield return ReachKingdom("malaysia");
            yield return Await(K.ShowTimers(), "timers");
            Assert.AreEqual("timers", K.OpenPanel);
            foreach (var id in new[] { "construction", "training", "research", "recovery" })
                Assert.AreEqual("idle", K.Timers.Queue(id).status, id);
            int castleLevel = Flow.Net.CurrentKingdom.buildings.castle.level;
            Assert.AreEqual(10 * castleLevel, K.Timers.Queue("construction").preview.@base);
            yield return Shot("28_timers_idle");

            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"food\":50000,\"timber\":50000,\"gold\":5000,\"items\":{\"item_speedup_15m\":3}}"), "grant");
            yield return Await(Flow.Net.CallWithRetryAsync("upgrade_talent", "{\"talent\":\"econ_construction\"}"), "talent");
            yield return Await(Flow.Net.UpgradeBuildingAsync("castle"), "upgrade castle");
            yield return Await(Flow.Net.StartResearchAsync("res_harvest"), "research");
            yield return Await(Flow.Net.TrainTroopsAsync("infantry", 500), "train");
            yield return Await(K.ShowTimers(), "timers running");
            var castle = K.Timers.Queue("construction").running[0];
            Assert.IsTrue(castle.snapshot);
            Assert.AreEqual(3, castle.percent, "Construction talent Lv.1");
            Assert.AreEqual(castle.startAt + castle.reducedSeconds, castle.finishAt);
            Assert.AreEqual(1500, K.Timers.Queue("training").running[0].@base);
            Assert.AreEqual("running", K.Timers.Queue("research").status);

            bool ok = false;
            // A speedup larger than what is left finishes the castle; the breakdown keeps it as a shortcut.
            yield return Await(K.SpeedUp("construction:castle"), "speed up castle", r => ok = r);
            Assert.IsTrue(ok);
            var sped = K.Timers.Queue("construction").running[0];
            Assert.AreEqual(1, sped.shortcuts.Length);
            Assert.IsTrue(sped.ready);
            Assert.AreEqual(sped.startAt + sped.reducedSeconds - sped.shortcutSeconds, sped.finishAt);
            castle = sped;
            yield return Shot("29_timers_running");

            var researchBefore = K.Timers.Queue("research").running[0];
            UnityEngine.Object.Destroy(host);
            host = null;
            yield return null;
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "kingdom" && K != null && K.Refreshes > 0, 30f, "Kingdom after reopening");
            yield return Await(K.ShowTimers(), "timers after reopening");
            var c2 = K.Timers.Queue("construction").running;
            Assert.AreEqual(castle.finishAt, c2.Length > 0 ? c2[0].finishAt : castle.finishAt);
            var r2 = K.Timers.Queue("research").running[0];
            Assert.AreEqual(researchBefore.startAt, r2.startAt);
            Assert.AreEqual(researchBefore.reducedSeconds, r2.reducedSeconds);
            Assert.AreEqual(researchBefore.finishAt, r2.finishAt);
        }

        // Package 12: Guilds — found, a second member (dev bot), roles, chat with a map link, report,
        // Help once per member, pins and donations, kept after reopening.
        [UnityTest, Timeout(600000)]
        public IEnumerator Guild_FoundChatHelp()
        {
            yield return ReachKingdom("indonesia");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"gold\":3000,\"food\":20000,\"timber\":20000}"), "grant");
            yield return Await(K.ShowGuild(), "guild directory");
            Assert.AreEqual("guild", K.OpenPanel);
            Assert.IsFalse(K.Guild.InGuild);
            yield return Shot("33_guild_directory");
            string tag = RandTag();
            bool ok = false;
            yield return Await(K.CreateGuild("Garuda " + tag, tag, "open"), "found", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.IsTrue(K.Guild.InGuild);
            Assert.AreEqual("leader", K.Guild.guild.myRole);

            string botJson = null;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"join\",\"name\":\"Hang Tuah Keep\"}"), "bot joins", r => botJson = r);
            string botId = JsonUtility.FromJson<BotReply>(botJson).botId;
            yield return Await(K.GuildCall("guild_set_role", "", "userId", botId, "role", "officer"), "promote bot");
            Assert.AreEqual("officer", K.Guild.guild.members.First(m => m.userId == botId).role);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"chat\",\"botId\":\"" + botId + "\",\"text\":\"Selamat datang! Meet at the pin.\"}"), "bot chats");
            K.guildAttachSpot = true;
            yield return Await(K.SendGuildChat("On my way, here is my spot"), "send chat", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(K.ShowGuild("chat"), "chat");
            var chat = K.Guild.guild.chat.Where(c => !c.system).ToArray();
            Assert.AreEqual(2, chat.Length);
            Assert.IsTrue(chat[1].HasLink);
            yield return Await(K.GuildCall("guild_chat_report", "", "messageId", chat[0].id, "reason", "test"), "report");
            Assert.IsTrue(K.Guild.guild.chat.First(c => c.id == chat[0].id).reportedByMe);
            yield return Shot("34_guild_chat");

            // Help: ask on a running queue; the other member helps once.
            yield return Await(Flow.Net.TrainTroopsAsync("infantry", 500), "train");
            yield return Await(K.ShowGuild("help"), "help tab");
            Assert.IsTrue(K.GuildTimers.queues.SelectMany(q => q.running).Any(r => r.target == "training"));
            yield return Await(K.GuildCall("guild_help_request", "", "target", "training"), "ask help", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual(1, K.Guild.guild.helps.Length);
            yield return Shot("35_guild_help_asked");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"help_all\",\"botId\":\"" + botId + "\"}"), "bot helps");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"help_all\",\"botId\":\"" + botId + "\"}"), "bot helps again");
            yield return Await(K.ShowGuild("help"), "help tab after");
            Assert.AreEqual(0, K.Guild.guild.helps.Length, "closed after the only other member helped");
            var training = K.GuildTimers.queues.First(q => q.id == "training").running[0];
            Assert.AreEqual(1, training.shortcuts.Count(x => x.source == "guild_help"), "one Help per member");

            // Info: pin the map centre and donate.
            yield return Await(K.ShowGuild("info"), "info tab");
            var f = K.Map.Cam.Focus;
            yield return Await(K.GuildCall("guild_pin_add", "", "x", Mathf.Round(f.x), "y", Mathf.Round(f.y), "label", "Muster point"), "pin");
            yield return Await(K.GuildCall("guild_donate", "", "requestId", Guid.NewGuid().ToString(), "resource", "food", "amount", 1000), "donate");
            Assert.AreEqual(1, K.Guild.guild.pins.Length);
            Assert.AreEqual(1000, K.Guild.guild.treasury.food);
            yield return Shot("36_guild_info");
            yield return Await(K.ShowGuild("members"), "members tab");
            yield return Shot("37_guild_members");

            UnityEngine.Object.Destroy(host);
            host = null;
            yield return null;
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "kingdom" && K != null && K.Refreshes > 0, 30f, "Kingdom after reopening");
            yield return Await(K.ShowGuild("chat"), "guild after reopening");
            Assert.IsTrue(K.Guild.InGuild);
            Assert.AreEqual(2, K.Guild.guild.members.Length);
            Assert.AreEqual(2, K.Guild.guild.chat.Count(c => !c.system));
        }

        // Package 13: Dark Citadel — open a rally, a second member joins, it departs, fights and
        // returns; the return is settled after reopening the app.
        [UnityTest, Timeout(600000)]
        public IEnumerator Citadel_RallyLaunchAndReturn()
        {
            yield return ReachKingdom("malaysia");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"gold\":3000,\"troops\":40}"), "grant");
            string tag = RandTag();
            yield return Await(K.CreateGuild("Rally " + tag, tag, "open"), "found");
            string botJson = null;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"join\",\"name\":\"Tun Perak Keep\"}"), "bot joins", r => botJson = r);
            string botId = JsonUtility.FromJson<BotReply>(botJson).botId;
            yield return Await(K.ShowGuild("citadel"), "citadel tab");
            Assert.AreEqual("citadel", K.GuildTab);
            Assert.IsFalse(K.Citadel.rally.Present);
            Assert.AreEqual(6, K.Citadel.citadels.Length, "levels 1–5 (package 24)");
            Assert.IsTrue(K.Citadel.canStart);
            yield return Shot("38_citadel_list");

            var home = K.Citadel.home;
            int startTotal = home.Total;
            bool ok = false;
            yield return Await(K.StartRally("citadel_n", 60, home), "open rally", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            string rallyId = K.Citadel.rally.id;
            Assert.AreEqual("gathering", K.Citadel.rally.status);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"rally_join\",\"botId\":\"" + botId + "\",\"rallyId\":\"" + rallyId + "\"}"), "bot joins rally");
            yield return Await(K.ShowGuild("citadel"), "citadel after join");
            Assert.AreEqual(2, K.Citadel.rally.participants.Length);
            yield return Await(K.Refresh(), "refresh");
            Assert.AreEqual(0, K.Map.Data.mine.troopsHome.Total, "reserved troops left the castle");
            yield return Shot("39_rally_gathering");

            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_advance", "{\"seconds\":61}"), "to departure");
            yield return Await(K.ShowGuild("citadel"), "citadel departed");
            Assert.AreEqual("marching", K.Citadel.rally.status);
            Assert.IsTrue(K.Citadel.rally.result.victory);
            int myWounded = K.Citadel.rally.participants.First(p => p.userId == Flow.Net.CurrentKingdom.userId).wounded.Total;
            yield return Shot("40_rally_marching");

            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_advance", "{\"seconds\":61}"), "to return");
            UnityEngine.Object.Destroy(host);
            host = null;
            yield return null;
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "kingdom" && K != null && K.Refreshes > 0, 30f, "Kingdom after reopening");
            yield return Await(K.ShowGuild("citadel"), "citadel after reopening");
            Assert.IsFalse(K.Citadel.rally.Present);
            Assert.AreEqual("returned", K.Citadel.history[0].status);
            yield return Await(K.Refresh(), "refresh after return");
            Assert.AreEqual(startTotal - myWounded, K.Map.Data.mine.troopsHome.Total, "unwounded troops home once");
            yield return Shot("41_rally_returned");
            yield return Await(K.ShowMail("guild"), "guild mail");
            Assert.IsTrue(K.Mail.mail.Any(m => m.title.StartsWith("Victory: Dark Citadel") && m.hasRewards));
            yield return Shot("42_rally_mail");
        }

        [Serializable] private class BotReply { public string botId; public float x; public float y; }

        // Package 16: First Throne War — register, hold the Wonder, repel a rival, win, claim, national Wonder.
        [UnityTest]
        public IEnumerator ThroneWar_RegisterHoldWinClaim()
        {
            yield return ReachKingdom("indonesia");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_throne_schedule", "{\"startIn\":120,\"duration\":600,\"travelSec\":10}"), "schedule");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"gold\":3000,\"troops\":60}"), "grant");
            string tag = RandTag();
            yield return Await(K.CreateGuild("Throne " + tag, tag, "open"), "found");
            bool ok = false;
            yield return Await(K.ShowEventHub(), "event hub", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("events", K.OpenPanel);
            Assert.AreEqual("registration", K.War.phase);
            Assert.IsTrue(K.War.canRegister);
            yield return Await(K.RegisterThrone(), "register", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.IsTrue(K.War.registered);
            string rivalJson = null;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"throne_rival\",\"name\":\"Kedah Fort\",\"guildName\":\"Kedah Host\"}"), "rival registers", r => rivalJson = r);
            string rivalId = JsonUtility.FromJson<BotReply>(rivalJson).botId;
            yield return Await(K.ShowEventHub(), "hub with two guilds");
            Assert.AreEqual(2, K.War.guilds.Length);
            Assert.IsFalse(K.War.canRegister);
            yield return Shot("52_event_hub_registration");

            yield return Await(Flow.Net.CallWithRetryAsync("dev_throne_advance", "{\"seconds\":120}"), "battle starts");
            yield return Await(K.Refresh(), "refresh");
            yield return Await(K.ShowEventHub(), "hub in battle");
            Assert.AreEqual("battle", K.War.phase);
            Assert.IsTrue(K.War.canMarch);
            yield return Await(K.MarchOnWonder(K.Map.Data.mine.troopsHome), "march", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_throne_advance", "{\"seconds\":10}"), "arrive");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"throne_march\",\"botId\":\"" + rivalId + "\",\"troops\":10}"), "rival marches");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_throne_advance", "{\"seconds\":60}"), "rival arrives");
            yield return Await(K.ShowEventHub(), "hub holding");
            Assert.IsTrue(K.War.holder.Present);
            Assert.IsTrue(K.War.guilds.First(g => g.guildId == K.War.holder.guildId).mine, "we hold the Wonder");
            Assert.IsTrue(K.War.garrison.Any(t => t.mine));
            Assert.IsTrue(K.War.log.Any(l => l.text.Contains("held the Wonder against")), "rival repelled");
            yield return Shot("53_event_hub_holding");

            yield return Await(Flow.Net.CallWithRetryAsync("dev_throne_advance", "{\"seconds\":600}"), "war closes");
            yield return Await(K.ShowEventHub(), "hub after the close");
            Assert.AreEqual("ended", K.War.phase);
            Assert.IsTrue(K.War.guilds.First(g => g.guildId == K.War.winner.guildId).mine, "we won");
            StringAssert.Contains("Candi Agung", K.War.wonder.label);
            Assert.IsTrue(K.War.myReward.Present && !K.War.myReward.claimed);
            yield return Await(K.ClaimThrone(), "claim", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.IsTrue(K.War.myReward.claimed);
            yield return Shot("54_event_hub_won");
            yield return Await(K.ClaimThrone(), "claim again", r => ok = r);
            Assert.IsFalse(ok, "rewards settle once");

            // A day after the close the next weekly war opens; the Wonder keeps our form.
            Assert.Greater(K.War.nextRegistrationAt, K.War.battleEndAt);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_throne_advance", "{\"seconds\":86400}"), "result day passes");
            yield return Await(K.ShowEventHub(), "hub with the next war");
            Assert.AreEqual("registration", K.War.phase);
            Assert.IsTrue(K.War.canRegister);
            Assert.AreEqual("Throne War 2", K.War.name);
            Assert.AreEqual(tag, K.War.lastWar.winnerTag);
            Assert.IsNotNull(GameObject.Find("LastWar"));
            yield return Shot("54b_event_hub_next_war");

            K.ClosePanel();
            yield return Await(K.Refresh(), "map refresh");
            Assert.AreEqual("indonesia", K.Map.WonderForm);
            // UI Kit v1: one shared Wonder, themed only by the winner's tokens (banners, crest, accent).
            Assert.IsTrue(K.Map.WonderTokens.gameObject.activeSelf, "winner tokens on the Wonder");
            Assert.AreEqual(UITheme.AccentOf("indonesia"), K.Map.WonderTokens.Find("WonderBannerLeft").GetComponent<UnityEngine.UI.Image>().color);
            Assert.AreEqual(HudArt.Icon("sun"), K.Map.WonderTokens.Find("WonderCrest").GetComponent<UnityEngine.UI.Image>().sprite);
            K.GoTo(new Vector2(300, 300));
            yield return null;
            yield return Shot("55_national_wonder");
        }

        // Guild chat on the campaign map and in a battle: sends, and the battle waits while it is open.
        [UnityTest, Timeout(600000)]
        public IEnumerator QuickChat_CampaignMapAndBattle()
        {
            yield return ReachKingdom("indonesia");
            _ = Flow.OpenCampaign();
            yield return WaitFor(() => Flow.CurrentScreen == "campaign_select", 15f, "campaign map");
            Assert.IsNull(GameObject.Find("QuickChatButton"), "no chat button without a Guild");
            Flow.ShowKingdom();
            yield return WaitFor(() => K != null && K.Refreshes > 0, 20f, "kingdom");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"gold\":3000}"), "grant");
            string tag = RandTag();
            yield return Await(K.CreateGuild("Chat " + tag, tag, "open"), "found");
            foreach (var tab in new[] { "chat", "board", "members", "help", "citadel", "progress", "shop", "social", "info" })
            {
                yield return Await(K.ShowGuild(tab), "guild " + tab);
                Assert.GreaterOrEqual(((RectTransform)GameObject.Find("GuildTab_" + tab).transform).rect.height, 96f, "full tap size");
                yield return new WaitForSecondsRealtime(0.5f); // let the kit style the new page
                yield return Shot("guild_layout_" + tab);
            }

            _ = Flow.OpenCampaign();
            yield return WaitFor(() => Flow.CurrentScreen == "campaign_select", 15f, "campaign map with a Guild");
            GameObject.Find("QuickChatButton").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            Assert.IsTrue(Flow.QuickChatOpen);
            Assert.GreaterOrEqual(((RectTransform)GameObject.Find("QuickChatButton").transform).rect.height, 96f, "full tap size");
            Assert.IsNotNull(GameObject.Find("CampaignProgress"));
            bool ok = false;
            yield return Await(Flow.SendQuickChat("On my way to the isles"), "send", r => ok = r);
            Assert.IsTrue(ok);
            StringAssert.Contains("On my way to the isles", GameObject.Find("QuickChatMessages").GetComponent<UnityEngine.UI.Text>().text);
            yield return Shot("quick_chat_campaign");
            Flow.CloseQuickChat();
            yield return null;

            yield return Await(Flow.OpenCampaign("c2_id_landing"), "open stage");
            yield return WaitFor(() =>
            {
                if (Flow.DialogueOpen) Flow.AdvanceDialogue();
                return Flow.CurrentScreen == "campaign_objectives";
            }, 20f, "stage objectives");
            yield return null;
            Flow.ContinueCampaignBriefing();
            yield return WaitFor(() => Flow.ActiveBattle != null, 20f, "battle");
            var battle = Flow.ActiveBattle;
            battle.StartBattle();
            yield return new WaitForSecondsRealtime(1f);
            Assert.Greater(battle.Sim.Time, 0f);
            battle.transform.Find("QuickChatButton").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            Assert.IsTrue(battle.Paused);
            float held = battle.Sim.Time;
            yield return new WaitForSecondsRealtime(1.5f);
            Assert.AreEqual(held, battle.Sim.Time, "the battle waits while the chat is open");
            yield return Shot("quick_chat_battle");
            GameObject.Find("QuickChatClose").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return new WaitForSecondsRealtime(0.5f);
            Assert.IsFalse(Flow.QuickChatOpen);
            Assert.Greater(battle.Sim.Time, held, "and goes on after Resume");
        }

        // Package 18: Operations Board — rules, notice, pinned rally with RSVP, reconnect, cancel.
        // Guilds stay on the dev server between runs, so a short tag must come from a large range (1.7 million).
        private static string RandTag()
        {
            const string set = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
            var c = new char[4];
            for (int i = 0; i < c.Length; i++) c[i] = set[UnityEngine.Random.Range(0, set.Length)];
            return new string(c);
        }

        [UnityTest]
        public IEnumerator Board_PinRsvpReconnectCancel()
        {
            yield return ReachKingdom("malaysia");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"gold\":3000,\"troops\":40}"), "grant");
            string tag = RandTag();
            yield return Await(K.CreateGuild("Board " + tag, tag, "open"), "found");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"join\",\"name\":\"Johor Gate\"}"), "bot joins");
            yield return Await(K.ShowGuild("board"), "board tab");
            Assert.AreEqual("board", K.GuildTab);
            Assert.IsTrue(K.Guild.guild.board.canRules);
            bool ok = false;
            yield return Await(K.SetRules("1. Help every timer.\n2. RSVP to every operation."), "rules", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(K.PostNotice("Citadel rally at 20:00, keep troops home."), "notice", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(K.StartRally("citadel_n", 900, K.Map.Data.mine.troopsHome), "open rally", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(K.ShowGuild("board"), "board with rally");
            yield return Shot("49_board_pin_offer");
            yield return Await(K.PinRally(K.Citadel.rally.id), "pin", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            var op = K.Guild.guild.board.ops.First(o => o.rallyId == K.Citadel.rally.id);
            Assert.AreEqual("yes", op.myRsvp, "the one who pins is going");
            yield return Await(K.Rsvp(op.id, "maybe"), "rsvp maybe", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(K.PinOperation("defense", "Hold the north gate", 3600, 1000), "defense call", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual(2, K.Guild.guild.board.ops.Length);
            yield return Shot("50_board_operations");

            // Reconnect: the board reads the same.
            UnityEngine.Object.Destroy(host);
            host = null;
            yield return null;
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "kingdom" && K != null && K.Refreshes > 0, 30f, "Kingdom after reopening");
            yield return Await(K.ShowGuild("board"), "board after reopening");
            var b = K.Guild.guild.board;
            Assert.AreEqual("maybe", b.ops.First(o => o.id == op.id).myRsvp);
            Assert.AreEqual("Citadel rally at 20:00, keep troops home.", b.notices[0].text);
            StringAssert.Contains("RSVP to every operation", b.rules);

            // Cancel the pinned rally from the board: the rally goes too.
            yield return Await(K.CancelOp(op.id, ""), "cancel", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("cancelled", K.Guild.guild.board.ops.First(o => o.id == op.id).status);
            yield return Await(K.ShowGuild("board"), "board after cancel");
            Assert.IsFalse(K.Citadel.rally.Present, "the rally was cancelled with it");
            yield return Shot("51_board_cancelled");

            // EN / ID: the open Guild screen switches language at once, and back.
            try
            {
                Assert.AreEqual("Notice", Loc.T("Notice"), "English is the default");
                K.SwitchLanguage(Loc.Indonesian);
                yield return null;
                var texts = K.GetComponentsInChildren<UnityEngine.UI.Text>(true).Select(t => t.text).ToList();
                Assert.IsTrue(texts.Contains("Papan"), "the Board tab reads Papan");
                Assert.IsTrue(texts.Contains("Anggota"), "the Members tab reads Anggota");
                Assert.AreEqual("Kirim 100 Makanan", Loc.T("Send 100 Food"));
                Assert.AreEqual("Pasukanmu sedang pulang.\nunknown line", Loc.T("Your troops are marching home.\nunknown line"), "multi-line labels translate line by line");
                yield return Shot("51b_board_indonesian");
                K.ShowProgression("research");
                yield return WaitFor(() => GameObject.Find("Research_res_harvest") != null, 15f, "research in Indonesian");
                yield return null;
                yield return null;
                yield return Shot("51c_research_indonesian");
                Flow.ShowSettings("account");
                yield return new WaitForSeconds(1f);
                yield return Shot("51d_settings_indonesian");
                Flow.ShowSettings("graphics");
                GameObject.Find("SettingsDone").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
                K.ClosePanel();
                yield return Await(K.ShowGuild("board"), "board again");
                K.SwitchLanguage(Loc.English);
                yield return null;
                Assert.IsTrue(K.GetComponentsInChildren<UnityEngine.UI.Text>(true).Any(t => t.text == "Board"), "back to English");
            }
            finally { Loc.SetLanguage(Loc.English); }
        }

        // City HUD in the mockup's style: icon resource bar, icon bottom bar, badges with progress,
        // round World and Search buttons, Guild Chat line.
        [UnityTest]
        public IEnumerator City_HudBadges()
        {
            yield return ReachKingdom("malaysia", checkLockedWorld: true);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"food\":20000,\"timber\":20000}"), "grant");
            // Package 21: buildings stay at or below the Castle, so lift the Castle first.
            yield return Await(Flow.Net.CallWithRetryAsync("dev_set_building", "{\"building\":\"castle\",\"level\":2}"), "castle 2");
            yield return Await(Flow.Net.UpgradeBuildingAsync("farm"), "upgrade farm");
            yield return Await(Flow.Net.UpgradeBuildingAsync("wall"), "upgrade wall");
            yield return Await(K.Refresh(), "refresh");
            yield return Shot("58_map_hud");
            yield return Shot("world_hud_wide", 1920, 864);
            K.ToggleCityView();
            yield return new WaitForSeconds(1.5f);
            Assert.IsTrue(K.IsCityVisible);
            var farm = GameObject.Find("CityPlot_farm").transform;
            Assert.IsTrue(farm.Find("StatusIcon").gameObject.activeSelf, "an upgrading building shows the hammer badge");
            Assert.IsTrue(farm.GetComponentInChildren<UnityEngine.UI.Text>().text.Contains("Upgrading"));
            Assert.IsTrue(farm.Find("PlotLabel/Progress").gameObject.activeSelf, "and a progress bar");
            Assert.IsFalse(GameObject.Find("CityPlot_forge").transform.Find("StatusIcon").gameObject.activeSelf, "an idle building has no badge");
            Assert.IsNull(GameObject.Find("Round_World"), "§22.5: no second World button in the City");
            AssertCityMatchesDesign();
            GameObject.Find("Tool_Build").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            Assert.AreEqual("cityConstruct", K.OpenPanel);
            K.ClosePanel();
            yield return null;
            StringAssert.Contains("Guild Chat", GameObject.Find("ChatHeader").GetComponent<UnityEngine.UI.Text>().text);
            GameObject.Find("Button_Shop").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => K.OpenPanel == "shop" && GameObject.Find("ShopTab_cosmetic") != null, 15f, "shop opens");
            yield return Shot("shop_availability");
            K.ClosePanel();
            yield return Shot("59_city_hud");
            yield return Shot("city_hud_wide", 1920, 864);
            K.ToggleCityView();
            yield return null;
            Assert.IsFalse(K.IsCityVisible, "World returns to the map");
        }

        // The City HUD per UI Kit v1 (§22.4): profile plate, icon resource chips with a + on Gems, the
        // City tools (Build, Overview, Production, Academy, Military) in the tool grid, ribbon labels with
        // a round building icon and an "(LVL n)" line, and the one dock ending in the round button.
        private void AssertCityMatchesDesign()
        {
            Assert.IsNull(GameObject.Find("CityTitle"), "no CITY title banner in the City (§22.5)");
            Assert.IsNull(GameObject.Find("Button_CityBack"), "no back arrow: the round button goes to the World Map");
            Assert.IsNull(GameObject.Find("CityNavigation"), "one nav group only");
            Assert.IsTrue(K.transform.Find("Hud/PlayerPlate").gameObject.activeSelf, "the profile plate shows in the City");
            var res = K.transform.Find("Hud/Resources");
            foreach (var key in new[] { "food", "timber", "stone", "ore", "gold", "gems" })
            {
                var chip = res.Find(key);
                Assert.IsNotNull(chip, "resource chip " + key);
                Assert.IsNotNull(chip.Find("ResourceMarker").GetComponent<UnityEngine.UI.Image>().sprite, "icon on " + key);
            }
            Assert.IsNotNull(res.Find("gems/Button_Buy gems"), "the + on Gems");
            var tools = K.transform.Find("Hud/MapTools");
            GameObject.Find("Tool_More").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            foreach (var tab in new[] { "Build", "Overview", "Production", "Academy", "Military", "Events" })
            {
                var t = tools.Find("Tool_" + tab);
                Assert.IsNotNull(t, "tool " + tab);
                Assert.IsTrue(t.gameObject.activeSelf, "tool shows in the City: " + tab);
                Assert.IsTrue(t.GetComponentsInChildren<UnityEngine.UI.Image>().Any(i => i.transform != t && i.sprite != null), "icon on tool " + tab);
            }
            Assert.IsFalse(tools.Find("Tool_Search").gameObject.activeSelf, "World-only tools hide in the City");
            GameObject.Find("Tool_More").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            foreach (var plot in new[] { "castle", "barracks", "forge", "hospital", "farm", "lumberMill", "wall" })
            {
                var p = GameObject.Find("CityPlot_" + plot).transform;
                Assert.IsNotNull(p.Find("BuildingIcon"), "round icon on " + plot);
                Assert.IsTrue(p.Find("BuildingIcon").gameObject.activeSelf);
                if (plot != "forge" && plot != "monument")
                    StringAssert.Contains("(LVL ", p.GetComponentInChildren<UnityEngine.UI.Text>().text, "level line on " + plot);
            }
            var menu = K.transform.Find("Hud/Menu");
            foreach (var item in new[] { "Campaign", "Heroes", "Bag", "Guild", "Shop" })
            {
                var b = menu.Find("Button_" + item);
                Assert.IsNotNull(b, "nav " + item);
                Assert.IsTrue(b.GetComponentsInChildren<UnityEngine.UI.Image>().Any(i => i.transform != b && i.sprite != null), "icon on nav " + item);
            }
            Assert.IsNotNull(K.transform.Find("Hud/Button_City"), "round City button");
        }

        // Building panels follow Assets/UI/Design Boards/city-actions.png: troop cards, count slider,
        // cost card and a gold TRAIN button; the Hospital's wounded table and HEAL; the Castle's
        // gold UPGRADE; the Forge's featured item, material slots, cost/time and CRAFT.
        [UnityTest, Timeout(600000)]
        public IEnumerator City_BuildingPanelsMatchDesign()
        {
            yield return ReachKingdom("malaysia");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"food\":50000,\"timber\":50000,\"stone\":20000,\"gold\":5000}"), "grant");
            yield return Await(K.Refresh(), "refresh");
            K.ToggleCityView();
            yield return new WaitForSeconds(1f);

            // Barracks
            GameObject.Find("CityPlot_barracks").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            Assert.AreEqual("cityBarracks", K.OpenPanel);
            var collect = GameObject.Find("Button_Collect troops");
            if (collect != null)
            {
                collect.GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
                yield return WaitFor(() => GameObject.Find("Button_Train") != null, 15f, "troops collected");
            }
            foreach (var t in new[] { "infantry", "ranged", "cavalry" })
                Assert.IsNotNull(GameObject.Find("TroopCard_" + t), "troop card " + t);
            GameObject.Find("TroopCard_ranged").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return null;
            Assert.AreEqual(HudArt.ButtonGold, GameObject.Find("TroopCard_ranged").GetComponent<UnityEngine.UI.Image>().sprite, "the picked card turns gold");
            var slider = GameObject.Find("CountSlider").GetComponent<UnityEngine.UI.Slider>();
            Assert.Greater(slider.maxValue, 30f);
            slider.value = 30;
            Assert.IsNotNull(GameObject.Find("Card_Cost"), "cost card");
            Assert.AreEqual("30", GameObject.Find("CountValue").GetComponentInChildren<UnityEngine.UI.Text>().text);
            var train = GameObject.Find("Button_Train");
            Assert.AreEqual(HudArt.ButtonGold, train.GetComponent<UnityEngine.UI.Image>().sprite, "gold TRAIN");
            Assert.AreEqual("TRAIN", train.GetComponentInChildren<UnityEngine.UI.Text>().text);
            yield return Shot("city_panel_barracks");
            train.GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => Flow.Net.CurrentKingdom.trainingQueue != null && Flow.Net.CurrentKingdom.trainingQueue.amount > 0, 15f, "training starts");
            Assert.AreEqual("ranged", Flow.Net.CurrentKingdom.trainingQueue.troopType);
            Assert.AreEqual(30, Flow.Net.CurrentKingdom.trainingQueue.amount);
            yield return WaitFor(() => GameObject.Find("Card_Training") != null, 15f, "training card");
            yield return Shot("city_panel_barracks_training");

            // Hospital
            GameObject.Find("CityPlot_hospital").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => K.OpenPanel == "cityHospital", 15f, "hospital panel");
            Assert.IsNotNull(GameObject.Find("Button_Heal"), "HEAL");
            Assert.IsTrue(GameObject.Find("Card_Healing Cost") != null || GameObject.Find("Card_Healing") != null, "healing cost card");
            StringAssert.Contains("TOTAL", string.Join("|", K.transform.Find("Panels").GetComponentsInChildren<UnityEngine.UI.Text>().Select(x => x.text)));
            yield return Shot("city_panel_hospital");

            // Castle upgrade
            GameObject.Find("CityPlot_castle").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => GameObject.Find("Button_Start upgrade") != null, 15f, "castle panel");
            var up = GameObject.Find("Button_Start upgrade");
            Assert.AreEqual(HudArt.ButtonGold, up.GetComponent<UnityEngine.UI.Image>().sprite, "gold UPGRADE");
            Assert.IsNotNull(GameObject.Find("Card_Requirements"));
            Assert.IsNotNull(GameObject.Find("Card_Cost"));
            yield return Shot("city_panel_castle");

            // Forge
            GameObject.Find("CityPlot_forge").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => K.OpenPanel == "forge" && K.Armory != null, 15f, "forge panel");
            yield return null;
            Assert.IsNotNull(GameObject.Find("ItemSlot"), "featured item");
            var recipe = K.Armory.recipes[0];
            Assert.IsNotNull(GameObject.Find("Forge_" + recipe.id), "CRAFT");
            Assert.AreEqual("CRAFT", GameObject.Find("Forge_" + recipe.id).GetComponentInChildren<UnityEngine.UI.Text>().text);
            foreach (var c in recipe.costs) Assert.IsNotNull(GameObject.Find("Material_" + c.id), "material slot " + c.id);
            yield return Shot("city_panel_forge");
            K.ClosePanel();

            // Construct: every building on one page
            GameObject.Find("Tool_Build").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => K.OpenPanel == "cityConstruct" && GameObject.Find("CityCard_castle") != null, 15f, "construct page");
            yield return new WaitForSeconds(0.5f);
            Assert.AreEqual(Flow.Net.LastCity.buildings.Length, K.transform.Find("Panels").GetComponentsInChildren<UnityEngine.UI.Button>().Count(b => b.name.StartsWith("CityCard_")));
            yield return Shot("city_panel_construct");
            K.ClosePanel();
        }

        // Indonesian: numbers, names and server messages are translated too, and the pages still fit.
        [UnityTest, Timeout(600000)]
        public IEnumerator Indonesian_PagesAndServerMessages()
        {
            yield return ReachKingdom("indonesia");
            try
            {
                K.SwitchLanguage(Loc.Indonesian);
                yield return new WaitForSeconds(1f);
                Assert.IsTrue(K.GetComponentsInChildren<UnityEngine.UI.Text>().Any(t => t.text.StartsWith("Langkah 9/")), "the goal line changes with the language");
                yield return Shot("id_map");
                yield return Await(K.ShowQuests("daily"), "quests");
                yield return Shot("id_quests");
                K.ClosePanel();
                yield return Await(K.ShowMail("reports"), "mail");
                yield return Shot("id_mail");
                yield return Await(K.ShowGuild("members"), "guild directory");
                yield return Shot("id_guild");
                yield return Await(K.ShowTroops(), "troops");
                yield return Shot("id_troops");
                yield return Await(K.ShowAdventure("beast"), "adventure");
                yield return Shot("id_adventure");
                K.ClosePanel();
                K.ToggleCityView();
                yield return new WaitForSeconds(0.5f);
                GameObject.Find("Tool_Build").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
                yield return WaitFor(() => GameObject.Find("CityCard_castle") != null, 15f, "construct page");
                var card = string.Join("|", GameObject.Find("CityCard_quarry").GetComponentsInChildren<UnityEngine.UI.Text>().Select(t => t.text));
                StringAssert.Contains("Terbuka di Kastil Lv.", card);
                yield return Shot("id_construct");
                K.ClosePanel();
                var call = Flow.Net.CallWithRetryAsync("referral_redeem", "{\"code\":\"X\"}");
                yield return WaitFor(() => call.IsCompleted, 20f, "refusal");
                K.Toast(Networking.CrownOfDynastiesClient.Describe(call.Exception));
                yield return Shot("id_toast");
                Assert.AreEqual("Kode undangan terdiri dari 7 huruf dan angka.", Loc.T(K.LastToast));
            }
            finally { Loc.SetLanguage(Loc.English); }
        }

        // The server's "no" must reach the player at once: one request, not five with pauses.
        [UnityTest, Timeout(120000)]
        public IEnumerator Network_ServerRefusalIsNotRepeated()
        {
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "nation_select", 20f, "nation select");
            var clock = System.Diagnostics.Stopwatch.StartNew();
            var call = Flow.Net.CallWithRetryAsync("referral_redeem", "{\"code\":\"NOSUCHCODE\"}");
            yield return WaitFor(() => call.IsCompleted, 20f, "refusal");
            Assert.IsTrue(call.IsFaulted, "the server refuses an unknown code");
            Assert.IsNotNull(Networking.CrownOfDynastiesClient.ApiError(call.Exception), "the server's own answer is kept");
            Assert.Less(clock.ElapsedMilliseconds, 1500, "answered without repeats");
            Assert.IsTrue(Networking.CrownOfDynastiesClient.IsRetryable(new Nakama.ApiResponseException(-1, "no connection", 0)), "a lost connection is tried again");
            foreach (var clash in new[]
            {
                "Kingdom was changed by another request. Refresh and retry with the same requestId.",
                "Another request changed the Guild first. Try again.",
                "That Guild name or tag was just taken, or your kingdom changed. Retry with the same requestId.",
                "Another member claimed at the same moment. Try again.", "Your Guild is busy. Try again.",
                "The pact changed while you were answering. Try again."
            })
                Assert.IsTrue(Networking.CrownOfDynastiesClient.IsRetryable(new Nakama.ApiResponseException(500, clash, 13)), clash);
            foreach (var no in new[] { "That Guild name is taken.", "All your march slots are busy. A rally needs one.", "Missing requestId." })
                Assert.IsFalse(Networking.CrownOfDynastiesClient.IsRetryable(new Nakama.ApiResponseException(500, no, 13)), no);
            Assert.IsFalse(Networking.CrownOfDynastiesClient.IsRetryable(new Nakama.ApiResponseException(500, "Already claimed.", 13)), "a refusal is not");
        }

        // An answer to an older request that arrives last does not put back old resources or an old goal.
        [UnityTest]
        public IEnumerator Network_LateOldAnswerIsDropped()
        {
            yield return ReachKingdom("indonesia");
            yield return Await(Flow.Net.GetKingdomAsync(), "first read");
            var old = Flow.Net.CurrentKingdom;
            Assert.Greater(old.rev, 0, "the server numbers each save");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"gold\":3000}"), "grant");
            yield return Await(Flow.Net.GetKingdomAsync(), "second read");
            var now = Flow.Net.CurrentKingdom;
            Assert.Greater(now.rev, old.rev, "a save raises the number");
            string goal = Flow.Net.CurrentObjective.id;
            Assert.IsFalse(Flow.Net.TakeState(old, new Objective { id = "old_goal" }), "the older answer is dropped");
            Assert.AreSame(now, Flow.Net.CurrentKingdom);
            Assert.AreEqual(goal, Flow.Net.CurrentObjective.id);
            Assert.IsTrue(Flow.Net.TakeState(now, Flow.Net.CurrentObjective), "the same save is accepted");
        }

        // Moderation: a moderator reviews a reported Guild chat message, hides it and mutes its author.
        [UnityTest]
        public IEnumerator Moderation_ReviewHideMute()
        {
            yield return ReachKingdom("indonesia");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"gold\":3000}"), "grant");
            string tag = RandTag();
            bool ok = false;
            yield return Await(K.CreateGuild("Wali " + tag, tag, "open"), "found", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            string botJson = null;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"join\",\"name\":\"Spam Keep\"}"), "bot joins", r => botJson = r);
            string botId = JsonUtility.FromJson<BotReply>(botJson).botId;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"chat\",\"botId\":\"" + botId + "\",\"text\":\"Cheap gems at a shady site, DM me\"}"), "bot chats");
            yield return Await(K.ShowGuild("chat"), "chat");
            var msg = K.Guild.guild.chat.First(c => c.text.StartsWith("Cheap gems"));
            yield return Await(K.GuildCall("guild_chat_report", "", "messageId", msg.id, "reason", "spam"), "report", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);

            Assert.IsFalse(K.IsModerator, "players are not moderators");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_make_moderator", "{}"), "make moderator");
            yield return Await(K.Refresh(), "refresh");
            Assert.IsTrue(K.IsModerator);
            K.ShowOverview();
            yield return null;
            Assert.IsNotNull(GameObject.Find("ModerationOpen"), "moderators get the Moderation button");
            yield return Await(K.ShowModeration(), "moderation", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            var entry = K.Moderation.reports.First(r => r.messageId == msg.id && r.guildId == K.Guild.guild.guild.id);
            Assert.AreEqual(1, entry.reports);
            Assert.AreEqual("Spam Keep", entry.authorName);
            yield return Shot("56_moderation_queue");

            yield return Await(K.ResolveReport(entry, "hide", 24), "hide and mute", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            StringAssert.Contains("muted for 24h", K.LastToast);
            Assert.IsFalse(K.Moderation.reports.Any(r => r.messageId == msg.id && r.guildId == K.Guild.guild.guild.id), "resolved reports leave the queue");
            yield return Shot("57_moderation_resolved");
            yield return Await(K.ShowGuild("members"), "members");
            Assert.IsTrue(K.Guild.guild.chat.First(c => c.id == msg.id).hidden, "the message is hidden");
            Assert.IsTrue(K.Guild.guild.members.First(m => m.userId == botId).muted, "the author is muted");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_make_moderator", "{\"off\":true}"), "unflag");
        }

        // Package 14: rival castle scout and attack, Guild reinforcement, Defense panel and recall.
        [UnityTest]
        public IEnumerator Pvp_ScoutAttackReinforceDefend()
        {
            yield return ReachKingdom("indonesia");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"gold\":3000,\"troops\":60,\"food\":5000}"), "grant");
            string rivalJson = null;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"rival\",\"name\":\"Melaka Watch\",\"nation\":\"malaysia\",\"troops\":10}"), "rival", r => rivalJson = r);
            var rival = JsonUtility.FromJson<BotReply>(rivalJson);
            yield return Await(K.Refresh(), "refresh");
            var castle = new MapCastle { id = "castle_" + rival.botId, ownerUserId = rival.botId, label = "Melaka Watch", x = rival.x, y = rival.y, nation = "malaysia" };
            K.ShowCastlePanel(castle);
            yield return WaitFor(() => K.OpenPanel == "rival", 10f, "rival panel");
            Assert.AreEqual("Melaka Watch", K.RivalCastle.name);
            Assert.IsFalse(K.RivalCastle.guildmate);
            Assert.AreEqual(2, K.RivalCastle.attacksLeft);
            yield return Shot("43_rival_castle");

            // Scout, then read the report on the Defense panel.
            bool ok = false;
            yield return Await(K.Dispatch("scout", new MarchTroops()), "scout", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(K.Refresh(), "map with the scout");
            Assert.IsTrue(K.Map.Data.marches.Any(m => m.kind == "scout"), "the scout is drawn on the map");
            Assert.AreEqual(6, K.Map.Data.overlays.citadels.Length, "Dark Citadels on the map");
            K.GoTo(new Vector2(rival.x, rival.y));
            yield return null;
            yield return Shot("43b_scout_on_map");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_pvp_arrive", "{\"targetUserId\":\"" + rival.botId + "\"}"), "scout arrives");
            yield return Await(K.ShowDefense(), "defense");
            Assert.IsTrue(K.Pvp.reports.Any(r => r.title.StartsWith("Scout report: Melaka Watch")), "scout report");

            // Attacking asks to confirm ending beginner protection, then wins.
            K.ShowCastlePanel(castle);
            yield return WaitFor(() => K.OpenPanel == "rival", 10f, "rival panel again");
            var army = new MarchTroops { infantry = 60, ranged = 60, cavalry = 60 };
            yield return Await(K.Dispatch("attack", army), "attack needs confirm", r => ok = r);
            Assert.IsFalse(ok);
            StringAssert.Contains("Confirm to attack anyway", K.LastToast);
            yield return Shot("44_attack_confirm");
            yield return Await(K.Dispatch("attack", army), "attack confirmed", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_pvp_arrive", "{\"targetUserId\":\"" + rival.botId + "\"}"), "attack arrives");
            yield return Await(K.ShowDefense(), "defense after attack");
            var atk = K.Pvp.marches.First(m => m.kind == "attack");
            Assert.AreEqual("victory", atk.outcome);
            Assert.AreEqual("returning", atk.status);
            yield return Shot("45_attack_victory");

            // A guildmate's castle: reinforce it, then call the troops home.
            string tag = RandTag();
            yield return Await(K.CreateGuild("Wardens " + tag, tag, "open"), "found");
            string mateJson = null;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"join\",\"name\":\"Gowa Bastion\"}"), "mate joins", r => mateJson = r);
            string mateId = JsonUtility.FromJson<BotReply>(mateJson).botId;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_advance_marches", "{\"seconds\":3600}"), "attack home");
            yield return Await(K.Refresh(), "refresh after return");
            K.ShowCastlePanel(new MapCastle { id = "castle_" + mateId, ownerUserId = mateId, label = "Gowa Bastion", nation = "indonesia" });
            yield return WaitFor(() => K.OpenPanel == "rival", 10f, "guildmate panel");
            Assert.IsTrue(K.RivalCastle.guildmate);
            yield return Shot("46_guildmate_castle");
            yield return Await(K.Dispatch("reinforce", new MarchTroops { infantry = 20 }), "reinforce", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_pvp_arrive", "{\"targetUserId\":\"" + mateId + "\"}"), "reinforcement arrives");

            // A rival attack on us shows on the Defense panel before it lands.
            yield return Await(Flow.Net.CallWithRetryAsync("dev_castle_defeat", "{\"endBeginner\":true,\"onlyEndBeginner\":true}"), "end my protection");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"attack\",\"botId\":\"" + rival.botId + "\",\"troops\":15}"), "rival attacks");
            yield return Await(K.ShowDefense(), "defense with incoming");
            Assert.AreEqual("defense", K.OpenPanel);
            Assert.IsTrue(K.Pvp.incoming.Any(i => i.kind == "attack"), "incoming attack listed");
            var rein = K.Pvp.marches.First(m => m.kind == "reinforce");
            Assert.AreEqual("stationed", rein.status);
            yield return Shot("47_defense_incoming");
            yield return Await(K.PvpRecall(rein.id), "call home");
            Assert.AreEqual("returning", K.Pvp.marches.First(m => m.id == rein.id).status);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_pvp_arrive", "{}"), "rival attack lands");
            yield return Await(K.ShowDefense(), "defense after battle");
            Assert.IsTrue(K.Pvp.reports.Any(r => r.kind == "defense"), "defense report");
            yield return Shot("48_defense_report");
        }

        // Package 17: Battle Planner — presets, prediction, unavailable troops, explain and replay.
        [UnityTest]
        public IEnumerator Planner_PresetsExplainReplay()
        {
            yield return ReachKingdom("indonesia");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"troops\":40,\"gold\":5000,\"food\":20000}"), "grant");
            MapSearchResponse bears = null;
            yield return Await(Flow.Net.MapSearchAsync("monster", 3, K.Map.Cam.Focus.x, K.Map.Cam.Focus.y, 3), "bear search", r => bears = r);
            var bear = bears.results[0];
            bool ok = false;
            yield return Await(K.ShowPlanner(bear.id), "plan", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("planner", K.OpenPanel);
            Assert.AreEqual(bear.id, K.Plan.target.tileId);
            Assert.Greater(K.Plan.applied.Total, 0, "every troop at home");
            Assert.AreEqual(0, K.Plan.unavailable.Length);
            Assert.Greater(K.Plan.explanation.Length, 3);
            Assert.Greater(K.Plan.hints.Length, 0);
            Assert.AreEqual("none", K.Plan.intel.status);

            // Change the mix, save it as a preset, apply the preset.
            var cav = K.Plan.applied.cavalry;
            yield return Await(K.ShowPlanner(bear.id, new MarchTroops { infantry = K.Plan.applied.infantry, ranged = K.Plan.applied.ranged, cavalry = Mathf.Max(0, cav - 5) }), "plan -5 cavalry");
            Assert.AreEqual(Mathf.Max(0, cav - 5), K.Plan.applied.cavalry);
            yield return Await(K.SavePreset("Raid", K.Plan.applied), "save preset", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual(1, K.Plan.presets.Length);
            string presetId = K.Plan.presets[0].id;
            yield return Await(K.ShowPlanner(bear.id, null, presetId), "apply preset");
            Assert.AreEqual(presetId, K.Plan.preset.id);
            yield return Shot("30_planner");

            // Send the planned hunt; while it marches the preset's troops are flagged unavailable.
            var predicted = K.Plan.prediction;
            yield return Await(K.SendPlanned(), "send planned", r => ok = r);
            Assert.IsTrue(ok, "planned hunt sent: " + Flow.LastError);
            string marchId = K.Map.Data.mine.marches[0].id;
            yield return Await(K.ShowPlanner(bear.id, null, presetId), "plan while marching");
            Assert.Greater(K.Plan.unavailable.Length, 0);
            StringAssert.Contains("marching", K.Plan.unavailable[0].reason);
            yield return Shot("31_planner_unavailable");

            // The fight happens as predicted; explain it and replay it with more cavalry.
            yield return Await(Flow.Net.DevAdvanceMarchesAsync(3600), "advance to return");
            yield return Await(K.Refresh(), "refresh after hunt");
            yield return Await(K.ShowExplain(marchId), "explain", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("explain", K.OpenPanel);
            Assert.AreEqual(predicted.victory, K.Explain.victory, "the fight went as planned");
            Assert.AreEqual(predicted.power, K.Explain.factors.power);
            Assert.Greater(K.Explain.lines.Length, 3);
            yield return Await(K.ReplayWith(new MarchTroops { cavalry = 200 }), "replay", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.IsTrue(K.Replay.replay.victory, "200 cavalry beat the Lv.3 monster");
            Assert.AreEqual(K.Replay.replay.power - K.Replay.original.power, K.Replay.powerChange);
            yield return Shot("32_battle_replay");
        }
        // Packages 29 + 30: Quick Play opens today's Daily Siege; a win pays once; the Sieges screen
        // shows the Daily as cleared and the Endless leaderboard; Quick Play then moves on.
        [UnityTest]
        public IEnumerator SiegeModes_QuickPlayDailyEndless()
        {
            yield return ReachKingdom("indonesia");
            var quick = GameObject.Find("Button_Quick Play");
            Assert.IsNotNull(quick, "Quick Play is on the Kingdom HUD");
            yield return Shot("70_quick_play_hud");
            quick.GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => Flow.ActiveBattle != null && Flow.CurrentScreen == "daily_siege", 20f, "Daily Siege from Quick Play");
            Assert.AreEqual("daily_siege", Flow.LastQuickPlay.action);
            Assert.IsNotNull(GameObject.Find("LeaveBattle"), "a Daily battle can be left");
            yield return Shot("71_daily_siege_battle");

            var start = Flow.ActiveBattle;
            DevAutoplayResponse auto = null;
            yield return Await(Flow.Net.LiveOpsAsync<DevAutoplayResponse>("dev_battle_autoplay"), "autoplay daily", r => auto = r);
            yield return new WaitForSecondsRealtime(11.5f);
            var report = auto.report; // a real battle record from the dev-tools bot (the server replays it)
            report.requestId = Guid.NewGuid().ToString();
            report.sessionId = Flow.ActiveSession.sessionId;
            DailySiegeFinishResponse fin = null;
            yield return Await(Flow.Net.FinishDailySiegeAsync(report), "finish daily", r => fin = r);
            Assert.IsTrue(fin.victory);
            Assert.IsNotNull(fin.reward, "the first Daily clear pays");

            yield return Await(Flow.OpenSiegeModes(), "sieges screen");
            Assert.AreEqual("siege_modes", Flow.CurrentScreen);
            Assert.IsTrue(Flow.Net.LastSiegeModes.daily.cleared);
            Assert.IsNotNull(GameObject.Find("DailyCard"));
            Assert.IsNotNull(GameObject.Find("EndlessCard"));
            yield return Shot("72_siege_modes");

            QuickPlayResponse next = null;
            yield return Await(Flow.Net.QuickPlayAsync(), "quick play again", r => next = r);
            Assert.AreNotEqual("daily_siege", next.quick.action, "after the Daily, Quick Play offers something else");
        }

        [UnityTest]
        public IEnumerator Settings_PerformanceNotificationsRecovery()
        {
            yield return ReachKingdom("malaysia");
            string before = CrownOfDynasties.UI.PerformanceSettings.Preset;
            try
            {
                Flow.ShowSettings("graphics");
                yield return null;
                GameObject.Find("Perf_low").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
                yield return null;
                Assert.AreEqual(30, Application.targetFrameRate, "Battery saver runs at 30 FPS");
                Assert.AreEqual(1, QualitySettings.globalTextureMipmapLimit, "half-resolution textures");
                yield return new WaitForSecondsRealtime(4.5f);
                Assert.Greater(CrownOfDynasties.UI.FpsProbe.Instance.Fps, 0f);
                Flow.ShowSettings();
                yield return Shot("95_settings_graphics");

                Flow.ShowSettings("notifications");
                yield return WaitFor(() => Flow.LastNotify != null && GameObject.Find("Notify_training") != null, 15f, "notification settings");
                GameObject.Find("Notify_training").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
                yield return WaitFor(() => Array.Exists(Flow.LastNotify.notify.categories, c => c.id == "training" && !c.on), 15f, "training muted");
                yield return Shot("96_settings_notifications");

                Flow.ShowSettings("account");
                yield return WaitFor(() => GameObject.Find("Recovery_create") != null, 15f, "account tab");
                GameObject.Find("Recovery_create").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
                yield return WaitFor(() => GameObject.Find("RecoveryCodeShown") != null, 15f, "recovery code shown");
                StringAssert.IsMatch("^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$", Flow.ShownRecoveryCode);
                yield return Shot("97_settings_account");
            }
            finally
            {
                CrownOfDynasties.UI.PerformanceSettings.Set(before);
            }
        }

        // Package 27: the plan handed to the phone follows the timers, the settings and the language.
        [UnityTest]
        public IEnumerator PhoneNotices_FollowTheKingdom()
        {
            yield return ReachKingdom("indonesia");
            var notices = Flow.Notices;
            bool Has(string part) => notices.Plan.Any(n => n.Text.Contains(part));
            string language = Loc.Language;
            try
            {
                // Quiet hours off, so the result does not depend on the time of day.
                yield return Await(Flow.Net.NotifySetAsync("{\"quietStart\":0,\"quietEnd\":0}"), "no quiet hours");
                yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"food\":50000,\"timber\":50000,\"gold\":50000}"), "grant");
                yield return Await(Flow.Net.CallWithRetryAsync("train_troops", "{\"troopType\":\"infantry\",\"amount\":50}"), "train");
                yield return Await(Flow.Net.UpgradeBuildingAsync("castle"), "upgrade");
                yield return Await(Flow.Net.GetKingdomAsync(), "refresh");
                Assert.IsTrue(Has("50 Infantry are trained."), "troops are planned");
                Assert.IsTrue(Has("Castle Lv."), "the Castle is planned");
                var castle = notices.Plan.First(n => n.Text.Contains("Castle Lv."));
                double wait = (castle.FireAt - DateTime.Now).TotalSeconds;
                double left = Flow.Net.CurrentKingdom.buildings.castle.upgradeFinishAt - DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                Assert.AreEqual(left, wait, 5, "it comes when the Castle is finished");

                Loc.OverrideForTests("id");
                notices.Replan();
                Assert.IsTrue(Has("50 Infanteri selesai dilatih."), "Indonesian text: " + string.Join(" / ", notices.Plan.Select(n => n.Text)));
                Loc.OverrideForTests(language);

                yield return Await(Flow.Net.NotifySetAsync("{\"categories\":{\"training\":false}}"), "mute training");
                Assert.IsFalse(Has("are trained"), "muted training leaves the plan");
                Assert.IsTrue(Has("Castle Lv."));

                notices.SetBlockedForTests(true);
                Flow.ShowSettings("notifications");
                yield return WaitFor(() => GameObject.Find("Notify_marches") != null && GameObject.Find("Notify_blocked") != null, 15f, "notification settings");
                yield return Shot("96b_settings_notifications_blocked");

                yield return Await(Flow.Net.NotifySetAsync("{\"enabled\":false}"), "all off");
                Assert.AreEqual(0, notices.Plan.Count, "nothing is planned when notifications are off");
            }
            finally
            {
                Loc.OverrideForTests(language);
                notices.SetBlockedForTests(false);
            }
        }

        [UnityTest]
        public IEnumerator Heroes_RosterPageAndTavern()
        {
            yield return ReachKingdom("indonesia");
            HeroRosterResponse roster = null;
            yield return Await(Flow.Net.HeroRosterAsync(), "roster", r => roster = r);
            Assert.AreEqual(25, roster.roster.total);
            Assert.AreEqual(18, roster.roster.earnableTotal);
            Assert.AreEqual(0, roster.roster.offers.Length, "no premium offer is active");

            K.ShowHeroManage("id_pattimura");
            yield return WaitFor(() => K.OpenPanel == "heroManage" && GameObject.Find("Button_Assign governor") != null, 15f, "Pattimura's page");
            yield return Shot("90_hero_page_owned");

            K.ShowHeroManage("id_gajah_mada");
            yield return WaitFor(() => GameObject.Find("HeroAcquire") != null && GameObject.Find("Button_Recruit") == null, 15f, "premium hero page");
            yield return Shot("91_hero_page_premium");

            yield return Await(Flow.Net.CallWithRetryAsync("dev_set_building", "{\"building\":\"tavern\",\"level\":1}"), "tavern");
            K.ShowHeroManage("cn_qin_shi_huang");
            yield return WaitFor(() => GameObject.Find("Button_Tavern daily") != null, 15f, "Qin Shi Huang's page");
            GameObject.Find("Button_Tavern daily").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => Flow.Net.LastRoster.Find("cn_qin_shi_huang").shards == 2, 15f, "free daily pick");
            yield return Shot("92_hero_page_tavern");
        }

        [UnityTest]
        public IEnumerator Progression_ResearchTalentsTroopsGear()
        {
            yield return ReachKingdom("indonesia");
            var open = GameObject.Find("Button_Research");
            Assert.IsNotNull(open, "Research is on the Kingdom HUD");
            open.GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => Flow.Net.LastProgression != null && GameObject.Find("Research_res_harvest") != null, 15f, "research tab");
            Assert.AreEqual(4, Flow.Net.LastProgression.research.branches.Length, "four research branches");
            yield return Shot("80_research_economy");

            GameObject.Find("Button_Research_res_harvest").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => Flow.Net.LastProgression.research.active != null && Flow.Net.LastProgression.research.active.Running, 15f, "research started");
            Assert.AreEqual("res_harvest", Flow.Net.LastProgression.research.active.researchId);

            GameObject.Find("ResearchBranch_military").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return null;
            Assert.IsNotNull(GameObject.Find("Research_mil_tier_infantry"), "troop tier research in Military");
            yield return Shot("81_research_military");

            foreach (var tab in new[] { "talents", "troops", "gear" })
            {
                GameObject.Find("ProgressionTab_" + tab).GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
                yield return null;
                yield return Shot("82_progression_" + tab);
            }
            Assert.IsNotNull(GameObject.Find("Button_Preset apply builder"));
            GameObject.Find("ProgressionTab_talents").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return null;
            int before = Flow.Net.LastProgression.talents.points;
            GameObject.Find("Button_Talent_war_attack").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => Flow.Net.LastProgression.talents.points == before - 1, 15f, "talent spent");
        }
    
        // Packages 24–28: the Shop (Gems, test-store purchase, equip, closed categories), the Guild
        // Progress tab (emblem, ranks, gifts), the Kingdom Monument (Chronicle and Rankings), live
        // events and a support ticket.
        [UnityTest, Timeout(600000)]
        public IEnumerator LiveOps_ShopGuildMonumentSupport()
        {
            yield return ReachKingdom("indonesia");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"gems\":1000,\"gold\":3000}"), "grant");

            // Shop
            yield return Await(K.ShowShopAsync("cosmetic"), "shop");
            Assert.AreEqual("shop", K.OpenPanel);
            Assert.IsTrue(K.Shop.testStore, "the local server signs test receipts");
            Assert.IsNotNull(GameObject.Find("Gems_trail_golden_sparks"), "a Gem price on a cosmetic");
            yield return Shot("98_shop_cosmetics");
            int gems = K.Shop.gems;
            bool ok = false;
            yield return Await(K.BuyWithGems("trail_golden_sparks"), "buy with Gems", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual(gems - 400, K.Shop.gems);
            var jade = K.Shop.offers.First(o => o.id == "skin_castle_jade_palace");
            yield return Await(K.BuyInStore(jade), "store purchase", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.IsTrue(K.Shop.cosmetics.First(c => c.id == "skin_castle_jade_palace").owned);
            GameObject.Find("ShopTab_owned").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return null;
            yield return Await(K.EquipCosmetic("castle", "skin_castle_jade_palace"), "equip", r => ok = r);
            Assert.IsTrue(K.Shop.cosmetics.First(c => c.id == "skin_castle_jade_palace").equipped);
            yield return Shot("99_shop_owned");
            GameObject.Find("ShopTab_later").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return null;
            Assert.IsTrue(K.Shop.offers.Where(o => !o.open).Any(o => o.category == "pass"), "paid power waits for the review");
            yield return Await(K.RestorePurchases(), "restore", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            K.ClosePanel();

            // Guild Progress
            string tag = RandTag();
            yield return Await(K.ShowGuild(), "guild directory");
            yield return Await(K.CreateGuild("Wijaya " + tag, tag, "open"), "found", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(K.ShowGuild("progress"), "progress tab");
            Assert.IsNotNull(K.GuildProgress);
            Assert.AreEqual(1, K.GuildProgress.level);
            Assert.AreEqual(5, K.GuildProgress.myRank);
            Assert.IsNotNull(GameObject.Find("GuildLevel"));
            Assert.IsNotNull(GameObject.Find("FestSummary"));
            GameObject.Find("EmblemColor").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return null;
            GameObject.Find("EmblemSave").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => K.GuildProgress.emblem.color != "crimson", 15f, "emblem saved");
            yield return Shot("100_guild_progress");

            // Kingdom Monument: the Chronicle (the Kingdom's first Guild is always recorded) and Rankings.
            yield return Await(K.ShowMonument("chronicle"), "chronicle");
            Assert.AreEqual("monument", K.OpenPanel);
            Assert.IsTrue(K.Chronicle.entries.Any(e => e.key == "guild_first"), "the Chronicle records the first Guild");
            Assert.IsNotNull(GameObject.Find("ChronicleDay"));
            yield return Shot("101_monument_chronicle");
            yield return Await(K.ShowMonument("rankings"), "rankings");
            Assert.IsTrue(K.Boards.Any(b => b.id == "might" && b.mine != null && b.mine.rank > 0), "ranked on Might");
            yield return Shot("102_monument_rankings");

            // Live events
            yield return Await(K.ShowLiveEvents(), "live events");
            Assert.AreEqual("liveEvents", K.OpenPanel);
            K.ClosePanel();

            // Support ticket
            Flow.ShowSettings("support");
            yield return WaitFor(() => Flow.LastSupport != null, 15f, "support tickets");
            yield return Await(Flow.SendSupport("PlayMode check: the Shop opened and the purchase was added."), "ticket", r => ok = r);
            Assert.IsTrue(ok, Flow.LastError);
            Assert.AreEqual("open", Flow.LastSupport.tickets[0].status);
            yield return WaitFor(() => GameObject.Find("SupportTicket_" + Flow.LastSupport.tickets[0].id) != null, 15f, "ticket listed");
            yield return Shot("103_settings_support");
        }

        // Packages 35, 17 and 37: Hero Arena match and replay, castle and rally plans with explain and
        // replay of an attack, and the GM anti-cheat review with the player's appeal.
        [UnityTest]
        public IEnumerator Arena_PvpPlanner_AntiCheat()
        {
            yield return ReachKingdom("indonesia");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"troops\":100,\"food\":20000,\"gold\":5000}"), "grant");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_hero", "{\"heroId\":\"id_cut_nyak_dien\",\"shards\":10}"), "shards");
            yield return Await(Flow.Net.CallWithRetryAsync("hero_recruit", "{\"heroId\":\"id_cut_nyak_dien\"}"), "recruit");
            bool ok = false;

            // --- 35 Hero Arena: find, fight, watch; troops untouched.
            yield return Await(K.ShowArena(), "arena", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("arena", K.OpenPanel);
            Assert.AreEqual(5, K.Arena.tickets);
            Assert.AreEqual(5, K.Arena.team.units.Length, "empty places filled with recruits");
            yield return Shot("104_arena");
            int troopsBefore = Flow.Net.CurrentKingdom.troops.infantry + Flow.Net.CurrentKingdom.troops.ranged + Flow.Net.CurrentKingdom.troops.cavalry;
            yield return Await(K.FindArenaMatch(), "find", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.IsNotNull(GameObject.Find("ArenaOpponent"));
            Assert.AreEqual(4, K.Arena.tickets);
            yield return Shot("105_arena_opponent");
            yield return Await(K.FightArenaMatch(), "fight", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("arena_watch", K.OpenPanel);
            CollectionAssert.Contains(new[] { "win", "loss", "draw" }, K.ArenaWatching.outcome);
            Assert.IsNotNull(GameObject.Find("ArenaLog"));
            yield return Shot("106_arena_round1");
            GameObject.Find("ArenaSkip").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return null;
            Assert.IsNotNull(GameObject.Find("ArenaResult"));
            yield return Shot("107_arena_result");
            int troopsAfter = Flow.Net.CurrentKingdom.troops.infantry + Flow.Net.CurrentKingdom.troops.ranged + Flow.Net.CurrentKingdom.troops.cavalry;
            Assert.AreEqual(troopsBefore, troopsAfter, "the Arena never uses troops");
            yield return Await(K.ShowArena(), "arena again");
            Assert.AreEqual(1, K.Arena.history.Length);
            GameObject.Find("ArenaTeamEdit").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return null;
            Assert.AreEqual("arena_team", K.OpenPanel);
            yield return Shot("108_arena_team");
            yield return Await(K.SaveArenaTeam(), "save team", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);

            // --- 17 Castle plan: no intel, then scout, then a planned attack explained and replayed.
            string rivalJson = null;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"rival\",\"name\":\"Johor Gate\",\"nation\":\"malaysia\",\"troops\":10}"), "rival", r => rivalJson = r);
            var rival = JsonUtility.FromJson<BotReply>(rivalJson);
            yield return Await(K.Refresh(), "refresh");
            var castle = new MapCastle { id = "castle_" + rival.botId, ownerUserId = rival.botId, label = "Johor Gate", x = rival.x, y = rival.y, nation = "malaysia" };
            K.ShowCastlePanel(castle);
            yield return WaitFor(() => K.OpenPanel == "rival", 10f, "rival panel");
            Assert.IsNotNull(GameObject.Find("PvpPlan"));
            yield return Await(K.ShowCastlePlan(), "plan without intel", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("none", K.PvpPlanShown.intel.status);
            K.ShowCastlePanel(castle);
            yield return WaitFor(() => K.OpenPanel == "rival", 10f, "rival panel again");
            yield return Await(K.Dispatch("scout", new MarchTroops()), "scout", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_pvp_arrive", "{\"targetUserId\":\"" + rival.botId + "\"}"), "scout arrives");
            K.ShowCastlePanel(castle);
            yield return WaitFor(() => K.OpenPanel == "rival", 10f, "rival panel after scout");
            yield return Await(K.ShowCastlePlan(), "plan with intel", r => ok = r);
            Assert.AreEqual("fresh", K.PvpPlanShown.intel.status);
            Assert.Greater(K.PvpPlanShown.prediction.defense, 0);
            Assert.IsNotNull(GameObject.Find("PvpPlanPrediction"));
            yield return Shot("109_pvp_plan");
            GameObject.Find("PvpPlanUse").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return null;
            Assert.AreEqual("rival", K.OpenPanel);
            var army = new MarchTroops { infantry = 60, ranged = 60, cavalry = 60 };
            yield return Await(K.Dispatch("attack", army), "attack needs confirm", r => ok = r);
            yield return Await(K.Dispatch("attack", army), "attack", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_pvp_arrive", "{\"targetUserId\":\"" + rival.botId + "\"}"), "attack arrives");
            yield return Await(K.ShowDefense(), "defense");
            Assert.IsNotNull(GameObject.Find("PvpExplain"), "the attack can be explained");
            var rep = K.Pvp.reports.First(r => r.kind == "attack" && r.factors != null && !string.IsNullOrEmpty(r.factors.targetId));
            yield return Await(K.ShowPvpExplain(rep.id), "explain", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.Greater(K.PvpExplainShown.lines.Length, 1);
            yield return Await(K.ReplayPvp(new MarchTroops { cavalry = 5 }), "replay", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.Less(K.PvpReplayShown.powerChange, 0);
            yield return Shot("110_pvp_explain_replay");

            // --- 17 Rally plan from the Citadel tab.
            string tag = RandTag();
            yield return Await(K.ShowGuild(), "guild directory");
            yield return Await(K.CreateGuild("Arena " + tag, tag, "open"), "found", r => ok = r);
            yield return Await(K.ShowGuild("citadel"), "citadel tab");
            Assert.IsNotNull(GameObject.Find("RallyPlan_citadel_n"));
            yield return Await(K.ShowRallyPlan("citadel_n"), "rally plan", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("rally", K.PvpPlanShown.kind);
            Assert.IsTrue(K.PvpPlanShown.hints.Any(h => h.Contains("needs 2 members")));
            yield return Shot("111_rally_plan");

            // --- 37 Anti-cheat: an alert on this account, restricted by a GM, appealed, lifted.
            string me = Flow.Net.UserId;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_make_moderator", "{}"), "make moderator");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_ac", "{\"action\":\"hours\",\"count\":22}"), "round-the-clock play");
            yield return Await(K.ShowModeration(), "moderation");
            Assert.IsNotNull(GameObject.Find("AcOpen"));
            yield return Await(K.ShowAntiCheat("open"), "alerts", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            var alert = K.AcAlerts.alerts.First(a => a.kind == "bot_uptime" && a.userId == me);
            Assert.IsNotNull(GameObject.Find("AcAlert_" + alert.id));
            yield return Shot("112_anticheat_alerts");
            GameObject.Find("AcReason").GetComponent<UnityEngine.UI.InputField>().text = "Played 22 hours in a day";
            GameObject.Find("AcRestrict_" + alert.id).GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => K.AcAlerts.alerts.All(a => a.id != alert.id), 15f, "alert reviewed");
            yield return Await(K.ShowArena(), "arena while restricted");
            yield return Await(K.FindArenaMatch(), "find while restricted", r => ok = r);
            Assert.IsFalse(ok);
            StringAssert.Contains("cannot use the map", K.LastToast);
            Flow.ShowSettings("support");
            yield return WaitFor(() => Flow.LastStanding != null && Flow.LastStanding.restriction != null && !string.IsNullOrEmpty(Flow.LastStanding.restriction.alertId), 15f, "standing");
            yield return WaitFor(() => GameObject.Find("Standing_appeal") != null, 10f, "appeal button");
            yield return Shot("113_standing_restricted");
            yield return Await(Flow.SendAppeal(alert.id, "I leave the game open on a tablet while I work."), "appeal", r => ok = r);
            Assert.IsTrue(ok, Flow.LastError);
            GameObject.Find("SettingsDone").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return Await(K.ShowAntiCheat("appeals"), "appeals");
            Assert.IsTrue(K.AcAlerts.alerts.Any(a => a.id == alert.id));
            GameObject.Find("AcReason").GetComponent<UnityEngine.UI.InputField>().text = "Explained: idle tablet";
            GameObject.Find("AcLift_" + alert.id).GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => K.AcAlerts.alerts.All(a => a.id != alert.id), 15f, "appeal resolved");
            yield return Await(K.ShowAntiCheat("stats"), "stats");
            Assert.IsTrue(K.AcStats.detectors.Any(d => d.kind == "bot_uptime" && d.overturned >= 1));
            yield return Shot("114_anticheat_stats");
            Flow.ShowSettings("support");
            yield return WaitFor(() => GameObject.Find("StandingState") != null, 10f, "standing line");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_ac", "{\"action\":\"clear\"}"), "clear");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_make_moderator", "{\"off\":true}"), "unflag");
        }

        // Packages 47, 33, 34 and 31: Guild Shop, Hero Banner, offer ladder, share cards and invites.
        [UnityTest]
        public IEnumerator GuildShop_Banner_Offers_Share()
        {
            yield return ReachKingdom("indonesia");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_make_moderator", "{}"), "make moderator");
            foreach (var c in new[] { "banner", "starter", "monthly" })
                yield return Await(Flow.Net.CallWithRetryAsync("gm_economy_review", "{\"category\":\"" + c + "\",\"approve\":true,\"reason\":\"PlayMode suite\"}"), "open " + c);
            bool ok = false;

            // --- 47 Guild Shop
            string tag = RandTag();
            yield return Await(Flow.Net.CallWithRetryAsync("guild_create", "{\"name\":\"Shop " + Guid.NewGuid().ToString("N").Substring(0, 6) + "\",\"tag\":\"" + tag + "\",\"joinPolicy\":\"open\"}"), "guild");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_credits", "{\"add\":300}"), "credits");
            yield return Await(K.ShowGuild("shop"), "guild shop");
            Assert.AreEqual("guild", K.OpenPanel);
            Assert.IsNotNull(GameObject.Find("GuildCredits"));
            Assert.AreEqual(300, K.GuildShop.balance);
            yield return Shot("115_guild_shop");
            yield return Await(K.BuyGuildShop("gs_speedup"), "buy", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual(280, K.GuildShop.balance);
            Assert.AreEqual("buy", K.GuildShop.history[0].kind);

            // --- 33 Hero Banner
            yield return Await(Flow.Net.CallWithRetryAsync("dev_banner", "{\"reset\":true,\"scrolls\":12}"), "scrolls");
            yield return Await(K.ShowBanner(), "banner", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("banner", K.OpenPanel);
            Assert.IsTrue(K.Banner.open);
            Assert.AreEqual(3, K.Banner.odds.Length);
            Assert.IsNotNull(GameObject.Find("BannerPity"));
            yield return Shot("116_banner");
            yield return Await(K.DrawBanner(10, "scroll"), "ten draws", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("banner_reveal", K.OpenPanel);
            Assert.AreEqual(10, K.LastDraws.Length);
            yield return Shot("117_banner_reveal");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_banner", "{\"pity\":79}"), "pity 79");
            yield return Await(K.ShowBanner(), "banner again");
            Assert.AreEqual(1, K.Banner.untilGuaranteed);
            yield return Await(K.DrawBanner(1, "scroll"), "pity draw", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("legendary", K.LastDraws[0].tier);
            Assert.IsTrue(K.LastDraws[0].pity);
            Assert.AreEqual(0, K.Banner.pity);
            yield return Shot("118_banner_legendary");

            // --- 31 Share: consent first, then the card and its hand-offs.
            yield return Await(K.ShowShare("banner"), "share without consent", r => ok = r);
            Assert.IsFalse(ok);
            Assert.AreEqual("share_consent", K.OpenPanel);
            yield return Shot("119_share_consent");
            yield return Await(K.SetShareConsent(true), "consent", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("share", K.OpenPanel);
            Assert.AreEqual(3, K.ShareCard.platforms.Length);
            StringAssert.StartsWith("https://wa.me/?text=", K.ShareCard.platforms[0].url);
            yield return Shot("120_share_card");
            GameObject.Find("Share_whatsapp").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            Assert.AreEqual("whatsapp:url", K.LastShareHandoff);
            GameObject.Find("Share_discord").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            Assert.AreEqual("discord:copy", K.LastShareHandoff);
            StringAssert.Contains(K.ShareCard.code, GUIUtility.systemCopyBuffer);

            // --- 34 Offers: first-purchase pack, monthly card, daily claim.
            yield return Await(K.ShowShopAsync("offers"), "offers");
            Assert.AreEqual("shop", K.OpenPanel);
            Assert.IsNotNull(GameObject.Find("Ladder_starter_pack"));
            yield return Shot("121_offers");
            yield return Await(K.BuyInStore(K.Shop.offers.First(o => o.id == "starter_pack")), "starter", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.IsFalse(K.Shop.ladder[0].eligible);
            yield return Await(K.BuyInStore(K.Shop.offers.First(o => o.id == "monthly_card")), "monthly", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.IsTrue(K.Shop.monthly.active);
            yield return Await(K.ClaimMonthlyCard(), "claim", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.IsTrue(K.Shop.monthly.claimedToday);
            Assert.IsNotNull(GameObject.Find("MonthlyStatus"));
            yield return Shot("122_monthly_card");

            // --- 31 Invite friends
            yield return Await(K.ShowInvite(), "invite", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual(7, K.Referral.code.Length);
            Assert.IsTrue(K.Referral.canRedeem, "a new account may enter a code");
            Assert.IsNotNull(GameObject.Find("ReferralInput"));
            yield return Shot("123_invite");
            yield return Await(K.RedeemReferral(K.Referral.code), "own code", r => ok = r);
            Assert.IsFalse(ok);
            StringAssert.Contains("your own code", K.LastToast);

            foreach (var c in new[] { "banner", "starter", "monthly" })
                yield return Await(Flow.Net.CallWithRetryAsync("gm_economy_review", "{\"category\":\"" + c + "\",\"approve\":false,\"reason\":\"PlayMode suite\"}"), "close " + c);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_make_moderator", "{\"off\":true}"), "unflag");
        }

        // Packages 48 (Royal Court), 39/40 (War Front and war modes) and 41 (Guild social).
        [UnityTest]
        public IEnumerator RoyalCourt_WarFront_GuildSocial()
        {
            yield return ReachKingdom("malaysia");
            bool ok = false;
            string me = Flow.Net.CurrentKingdom.userId;

            // --- 48 Royal Court: this player reigns (dev), applies, and appoints.
            yield return Await(Flow.Net.CallWithRetryAsync("dev_royal", "{\"kingId\":\"" + me + "\",\"reignId\":\"pm_" + Guid.NewGuid().ToString("N").Substring(0, 8) + "\"}"), "reign");
            yield return Await(K.ShowRoyalCourt(), "court", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("royal", K.OpenPanel);
            Assert.AreEqual("king", K.Court.role);
            Assert.AreEqual(4, K.Court.posts.Length);
            Assert.IsNotNull(GameObject.Find("RoyalSlot_0"));
            long slot = (DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 3600 + 2) * 3600;
            yield return Await(K.ApplyRoyal("marshal", slot), "apply", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual(1, K.Court.pending.Length);
            yield return Shot("124_royal_court");
            yield return Await(K.DecideRoyal(K.Court.pending[0].id, true), "appoint", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.IsTrue(K.Court.schedule.Any(b => b.position == "marshal" && b.start == slot));
            yield return Shot("125_royal_schedule");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_royal", "{\"clear\":true}"), "end reign");

            // --- 39/40 War Front: a Blood Moon for this player's Kingdom.
            yield return Await(Flow.Net.CallWithRetryAsync("dev_make_moderator", "{}"), "make moderator");
            int realm = UnityEngine.Random.Range(5000, 9000);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_front", "{\"realm\":" + realm + "}"), "realm");
            Func<Task> reset = async () => { try { await Flow.Net.CallWithRetryAsync("gm_war_mode_abort", "{\"mode\":\"blood_moon\",\"reason\":\"PlayMode suite reset\"}"); } catch (Exception) { } };
            yield return Await(reset(), "reset blood moon");
            yield return Await(Flow.Net.CallWithRetryAsync("gm_war_mode_start", "{\"mode\":\"blood_moon\",\"realms\":[" + realm + "],\"registerSec\":60,\"battleSec\":1800,\"travelSec\":0}"), "start blood moon");
            yield return Await(K.ShowFront("blood_moon"), "front", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual("front", K.OpenPanel);
            Assert.AreEqual("Blood Moon", K.Front.name);
            Assert.AreEqual(0, K.Front.revivePercent);
            Assert.IsNotNull(GameObject.Find("FrontJoin"));
            yield return Await(K.JoinFront(), "join", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(Flow.Net.CallWithRetryAsync("dev_front", "{\"kind\":\"blood_moon\",\"shift\":61}"), "battle opens");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"troops\":30000}"), "troops");
            yield return Await(K.ShowFront(), "battle", r => ok = r);
            Assert.AreEqual("battle", K.Front.phase);
            Assert.IsNotNull(GameObject.Find("FrontSend_fort_north"));
            K.FrontTroops = 3000;
            yield return Await(K.SendToFort("fort_north"), "attack", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(K.ShowFront(), "after attack");
            Assert.IsTrue(K.Front.forts.First(f => f.id == "fort_north").mine, K.Front.log[0].text);
            yield return Shot("126_war_front");
            yield return Await(Flow.Net.CallWithRetryAsync("gm_war_mode_abort", "{\"mode\":\"blood_moon\",\"reason\":\"PlayMode suite\"}"), "abort");
            yield return Await(K.ShowFront(), "aborted");
            Assert.IsTrue(K.Front.aborted);
            Assert.IsNull(GameObject.Find("FrontClaim"), "no rewards for an aborted event");
            yield return Shot("127_war_front_aborted");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_make_moderator", "{\"off\":true}"), "unflag");

            // --- 41 Guild social: Fortress, tech list, bonds, and chat translation.
            string tag = RandTag();
            yield return Await(Flow.Net.CallWithRetryAsync("guild_create", "{\"name\":\"Social " + Guid.NewGuid().ToString("N").Substring(0, 6) + "\",\"tag\":\"" + tag + "\",\"joinPolicy\":\"open\"}"), "guild");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"timber\":50000}"), "timber");
            yield return Await(K.ShowGuild("social"), "social tab");
            Assert.AreEqual("guild", K.OpenPanel);
            Assert.IsNotNull(K.GuildSocial);
            Assert.IsTrue(K.GuildSocial.canManage);
            Assert.AreEqual(3, K.GuildSocial.tech.Length);
            Assert.IsNotNull(GameObject.Find("FortressStart"));
            yield return Await(K.StartFortress(), "foundation", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            yield return Await(K.BuildFortress(10000, 0), "give", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual(100, K.GuildSocial.fortress.points);
            Assert.IsNotNull(GameObject.Find("BondsText"));
            yield return Shot("128_guild_social");
            bool indonesian = CrownOfDynasties.UI.Loc.Language == CrownOfDynasties.UI.Loc.Indonesian;
            string text = indonesian ? "Attack the citadel now please" : "Tolong bantu di sini";
            yield return Await(Flow.Net.CallWithRetryAsync("guild_chat_send", "{\"requestId\":\"" + Guid.NewGuid().ToString("N") + "\",\"text\":\"" + text + "\"}"), "chat");
            yield return Await(K.ShowGuild("chat"), "chat tab");
            var msg = K.Guild.guild.chat.Last(c => c.text == text);
            Assert.IsNotNull(GameObject.Find("ChatTranslate_" + msg.id));
            yield return Await(K.TranslateChat(msg.id), "translate", r => ok = r);
            Assert.IsTrue(ok, K.LastToast);
            Assert.AreEqual(indonesian ? "serang benteng sekarang tolong" : "please help here", K.LastTranslation.text);
            yield return Shot("129_chat_translate");
        }
        // ------------------------------------------------------------------ UI Kit Standard v1 (§22)

        // Canvas-space rectangle of a HUD element (origin bottom-left of the HUD).
        private static Rect HudSpace(RectTransform hud, RectTransform rt)
        {
            var c = new Vector3[4];
            rt.GetWorldCorners(c);
            Vector2 a = hud.InverseTransformPoint(c[0]), b = hud.InverseTransformPoint(c[2]);
            var r = hud.rect;
            return Rect.MinMaxRect(a.x - r.xMin, a.y - r.yMin, b.x - r.xMin, b.y - r.yMin);
        }

        // §22.4: inside the 48 px safe margin, taps ≥96×96, labels ≥26, body ≥24, numbers ≥28.
        private void AssertHudConforms(string where)
        {
            var hud = (RectTransform)K.transform.Find("Hud");
            float w = hud.rect.width, h = hud.rect.height;
            var bodyButtons = new[] { "HudChat", "Button_Objective" };
            foreach (var b in hud.GetComponentsInChildren<UnityEngine.UI.Button>(false))
            {
                if (!b.gameObject.activeInHierarchy || b.name == "HomePointer") continue;
                var r = HudSpace(hud, (RectTransform)b.transform);
                Assert.GreaterOrEqual(r.width, 95.5f, $"{where}: tap width of {b.name}");
                Assert.GreaterOrEqual(r.height, 95.5f, $"{where}: tap height of {b.name}");
                Assert.IsTrue(r.xMin >= 47.5f && r.yMin >= 47.5f && r.xMax <= w - 47.5f && r.yMax <= h - 47.5f, $"{where}: {b.name} {r} inside the safe margin of {w}x{h}");
                var label = b.GetComponentInChildren<UnityEngine.UI.Text>();
                if (label != null && !string.IsNullOrEmpty(label.text) && !bodyButtons.Contains(b.name))
                    Assert.GreaterOrEqual(label.fontSize, UITheme.LabelSize, $"{where}: label size on {b.name} '{label.text}'");
            }
            foreach (var t in hud.GetComponentsInChildren<UnityEngine.UI.Text>(false))
            {
                if (!t.gameObject.activeInHierarchy || string.IsNullOrEmpty(t.text)) continue;
                Assert.GreaterOrEqual(t.fontSize, UITheme.BodySize, $"{where}: text size of {t.name} '{t.text}'");
                if (t.resizeTextForBestFit) Assert.GreaterOrEqual(t.resizeTextMinSize, UITheme.BodySize, $"{where}: best-fit floor of {t.name}");
                foreach (System.Text.RegularExpressions.Match m in System.Text.RegularExpressions.Regex.Matches(t.text, "<size=(\\d+)>"))
                    Assert.GreaterOrEqual(int.Parse(m.Groups[1].Value), UITheme.BodySize, $"{where}: rich-text size in '{t.text}'");
            }
            foreach (var key in new[] { "food", "timber", "stone", "ore", "gold", "gems" })
                Assert.GreaterOrEqual(K.transform.Find($"Hud/Resources/{key}/Amount").GetComponent<UnityEngine.UI.Text>().fontSize, UITheme.NumberSize, "number size on " + key);
            Assert.GreaterOrEqual(K.transform.Find("Hud/PlayerPlate/PlayerMight").GetComponent<UnityEngine.UI.Text>().fontSize, UITheme.NumberSize, "Might is a number");
            Assert.LessOrEqual(AlertBadge.Visible(hud), UITheme.MaxAlertBadges, where + ": at most two alert badges");
            // No duplicate labels among the HUD's buttons.
            var labels = hud.GetComponentsInChildren<UnityEngine.UI.Button>(false).Where(b => b.gameObject.activeInHierarchy)
                .Select(b => b.GetComponentInChildren<UnityEngine.UI.Text>()?.text).Where(s => !string.IsNullOrEmpty(s)).ToList();
            Assert.AreEqual(labels.Count, labels.Distinct().Count(), $"{where}: duplicate labels: {string.Join(", ", labels)}");
        }

        // UI Kit Standard v1: the round dock button follows the context (WORLD MAP in the City, CITY in
        // the World), the profile plate carries name/tag, Might, VIP, Kingdom # and the time with a
        // Settings entry, chat sits top-center with an unread badge, and at most two alert badges show.
        [UnityTest, Timeout(600000)]
        public IEnumerator UiKit_HudConformance()
        {
            yield return ReachKingdom("indonesia");
            yield return Await(K.Refresh(), "refresh");
            yield return null;
            Assert.IsFalse(K.IsCityVisible);
            Assert.AreEqual("CITY", K.RoundButtonLabel, "in the World the round button reads CITY");
            var plate = K.transform.Find("Hud/PlayerPlate");
            StringAssert.Contains(Flow.Net.CurrentKingdom.castleName, plate.Find("PlayerName").GetComponent<UnityEngine.UI.Text>().text);
            StringAssert.Contains("Might", plate.Find("PlayerMight").GetComponent<UnityEngine.UI.Text>().text);
            var info = plate.Find("PlayerInfo").GetComponent<UnityEngine.UI.Text>().text;
            StringAssert.IsMatch(@"^VIP \d+ · Kingdom #\d+ · \d\d:\d\d$", info, "VIP, Kingdom # and time");
            Assert.IsNotNull(plate.Find("Button_Settings"), "Settings entry on the profile plate");
            Assert.AreEqual(HudArt.Icon("sun"), plate.Find("PortraitFrame/NationCrest").GetComponent<UnityEngine.UI.Image>().sprite, "the nation crest token");
            var chips = K.transform.Find("Hud/Resources");
            StringAssert.IsMatch(@"^\+[\d.,KM]+/h$", chips.Find("food/Rate").GetComponent<UnityEngine.UI.Text>().text, "food production rate");
            AssertHudConforms("World");
            yield return Shot("130_uikit_world");

            // City: the round button reads WORLD MAP and opens the World; nothing reads CITY.
            K.ToggleCityView();
            yield return new WaitForSeconds(1f);
            Assert.IsTrue(K.IsCityVisible);
            Assert.AreEqual("WORLD MAP", K.RoundButtonLabel, "in the City the round button reads WORLD MAP");
            Assert.IsFalse(K.GetComponentsInChildren<UnityEngine.UI.Text>(false).Any(t => t.gameObject.activeInHierarchy && t.text.Trim().ToUpperInvariant() == "CITY"), "§22.5: no CITY label inside the City");
            foreach (var part in new[] { "PlayerPlate", "HudChat", "Resources", "MapTools", "Marches", "Minimap", "Objective", "Menu", "Button_City" })
                Assert.IsTrue(K.transform.Find("Hud/" + part).gameObject.activeInHierarchy, "City HUD shows " + part);
            foreach (var plot in new[] { "castle", "farm", "barracks" })
            {
                var label = GameObject.Find("CityPlot_" + plot).GetComponentInChildren<UnityEngine.UI.Text>();
                Assert.GreaterOrEqual(label.fontSize, UITheme.LabelSize, "building level plate size on " + plot);
                StringAssert.Contains("(LVL ", label.text);
            }
            GameObject.Find("Tool_More").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return null;
            AssertHudConforms("City, tools open");
            GameObject.Find("Tool_More").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return Shot("131_uikit_city");

            // Alert budget: four wanted alerts, two show (the highest priorities).
            var hud = K.transform.Find("Hud");
            var extra = new List<GameObject>();
            foreach (var (tile, prio) in new[] { ("Tool_Events", 5), ("Tool_Build", 4) })
            {
                var dot = UIKit.Dot(hud.Find("MapTools/" + tile), "TestAlert", UITheme.Alert, 40);
                AlertBadge.On(dot.gameObject, prio);
                AlertBadge.Want(dot.gameObject, true);
                extra.Add(dot.gameObject);
            }
            AlertBadge.Want(hud.Find("MapTools/Tool_Quests/QuestsBadge").gameObject, true);
            AlertBadge.Want(hud.Find("MapTools/Tool_Mail/UnreadBadge").gameObject, true);
            Assert.AreEqual(2, AlertBadge.Enforce(hud), "the budget keeps two");
            Assert.AreEqual(2, AlertBadge.Visible(hud));
            Assert.IsTrue(extra.All(e => e.activeSelf), "the two highest-priority alerts show");
            Assert.IsFalse(hud.Find("MapTools/Tool_Mail/UnreadBadge").gameObject.activeSelf, "a lower-priority alert waits");
            yield return Shot("132_uikit_alert_budget");
            foreach (var e in extra) UnityEngine.Object.Destroy(e);
            yield return null;
            Assert.LessOrEqual(AlertBadge.Enforce(hud), 2);

            // Chat unread badge: a Guild mate's message shows a count; opening the chat clears it.
            string tag = RandTag();
            yield return Await(Flow.Net.CallWithRetryAsync("guild_create", "{\"name\":\"Kit " + Guid.NewGuid().ToString("N").Substring(0, 6) + "\",\"tag\":\"" + tag + "\",\"joinPolicy\":\"open\"}"), "guild");
            yield return Await(Flow.Net.GetKingdomAsync(), "reload");
            string botJson = null;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"join\",\"name\":\"Kit Mate\"}"), "bot joins", r => botJson = r);
            string botId = JsonUtility.FromJson<BotIdResponse>(botJson).botId;
            yield return Await(K.RefreshChat(), "chat poll");
            yield return Await(K.ShowGuild("chat"), "guild chat opens");
            K.ClosePanel();
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"chat\",\"botId\":\"" + botId + "\",\"text\":\"Rally at dawn!\"}"), "bot chats 1");
            yield return new WaitForSecondsRealtime(1.3f); // chat allows one message a second
            yield return Await(Flow.Net.CallWithRetryAsync("dev_guild_bot", "{\"action\":\"chat\",\"botId\":\"" + botId + "\",\"text\":\"Bring cavalry.\"}"), "bot chats 2");
            yield return Await(K.RefreshChat(), "chat poll");
            var badge = hud.Find("HudChat/ChatUnreadBadge").gameObject;
            Assert.AreEqual(2, K.ChatUnread, "two unread messages");
            Assert.IsTrue(badge.activeSelf, "unread badge shows");
            Assert.AreEqual("2", badge.GetComponentInChildren<UnityEngine.UI.Text>().text);
            StringAssert.Contains("Bring cavalry.", hud.Find("HudChat/ChatPreview").GetComponent<UnityEngine.UI.Text>().text);
            Assert.IsNull(badge.GetComponent<AlertBadge>(), "chat unread is a status badge, outside the alert budget");
            StringAssert.Contains($"[{tag}]", K.transform.Find("Hud/PlayerPlate/PlayerName").GetComponent<UnityEngine.UI.Text>().text, "alliance tag on the profile plate");
            yield return Shot("133_uikit_chat_unread");
            yield return Await(K.ShowGuild("chat"), "open chat");
            Assert.AreEqual(0, K.ChatUnread, "opening the chat clears the count");
            Assert.IsFalse(badge.activeSelf);
            K.ClosePanel();

            // Back to the World: the round button reads CITY again.
            K.ToggleCityView();
            yield return null;
            Assert.IsFalse(K.IsCityVisible);
            Assert.AreEqual("CITY", K.RoundButtonLabel);
        }

        // UI Kit v1 nation select (§22.8): five cards with the same components; choosing a card swaps
        // exactly three tokens (header crest, header banner motif, accent hue); frames and fonts never change.
        [UnityTest]
        public IEnumerator UiKit_NationSelectTokens()
        {
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "nation_select", 20f, "nation select");
            yield return new WaitForSecondsRealtime(0.5f);
            var layout = GameObject.Find("WelcomeLayout").transform;
            var cards = layout.Find("WelcomeContent/NationCards");
            string[] ids = { "indonesia", "malaysia", "china", "japan", "germany" };
            Font font = null;
            foreach (var id in ids)
            {
                var card = cards.Find("NationCard_" + id);
                Assert.IsNotNull(card, "card " + id);
                var parts = card.Cast<Transform>().Select(t => t.name).Where(n => NationSelectView.Components.Contains(n)).ToArray();
                CollectionAssert.AreEqual(NationSelectView.Components, parts, "same components on " + id);
                Assert.AreEqual(HudArt.Frame, card.GetComponent<UnityEngine.UI.Image>().sprite, "shared frame on " + id);
                Assert.AreEqual(UITheme.AccentOf(id), card.Find("AccentTrim").GetComponent<UnityEngine.UI.Image>().color, "accent trim on " + id);
                Assert.AreEqual(HudArt.Icon(UITheme.CrestOf(id)), card.Find("Crest").GetComponent<UnityEngine.UI.Image>().sprite, "crest on " + id);
                Assert.AreEqual(UITheme.AccentOf(id), card.Find("CastlePreview/RoofSkin").GetComponent<UnityEngine.UI.Image>().color, "castle skin on " + id);
                Assert.AreEqual(HudArt.CastleStone, card.Find("CastlePreview/Stone").GetComponent<UnityEngine.UI.Image>().sprite, "one shared castle model");
                var tagline = card.Find("Tagline").GetComponent<UnityEngine.UI.Text>().text;
                Assert.AreEqual(Loc.T(GameFlow.TaglineOf(id)), tagline);
                Assert.IsTrue(Loc.Has(GameFlow.TaglineOf(id)), "Indonesian tagline for " + id);
                var nameText = card.Find("NationName").GetComponent<UnityEngine.UI.Text>();
                font = font ?? nameText.font;
                Assert.AreEqual(font, nameText.font, "one font for every card");
                Assert.GreaterOrEqual(nameText.fontSize, UITheme.HeaderSize);
                Assert.IsFalse(string.IsNullOrEmpty(card.Find("HeroName").GetComponent<UnityEngine.UI.Text>().text), "starter hero on " + id);
            }
            var crest = layout.Find("WelcomeTitle/HeaderCrest").GetComponent<UnityEngine.UI.Image>();
            var motif = layout.Find("WelcomeTitle/HeaderMotif").GetComponent<UnityEngine.UI.Image>();
            var glow = cards.Find("SelectedGlow").GetComponent<UnityEngine.UI.Image>();
            var frameBefore = cards.Find("NationCard_indonesia").GetComponent<UnityEngine.UI.Image>().sprite;
            Assert.AreEqual("indonesia", UITheme.Nation);
            yield return Shot("134_uikit_nation_select");
            foreach (var id in new[] { "japan", "malaysia", "germany", "china", "indonesia" })
            {
                Flow.SelectWelcomeNation(id);
                yield return null;
                Assert.AreEqual(id, UITheme.Nation);
                Assert.AreEqual(HudArt.Icon(UITheme.CrestOf(id)), crest.sprite, "token 1: crest for " + id);
                Assert.AreEqual(HudArt.HeaderMotif(id), motif.sprite, "token 2: header motif for " + id);
                var a = UITheme.AccentOf(id);
                Assert.AreEqual(new Color(a.r, a.g, a.b, glow.color.a), glow.color, "token 3: accent hue for " + id);
                Assert.AreEqual(frameBefore, cards.Find("NationCard_indonesia").GetComponent<UnityEngine.UI.Image>().sprite, "frames never change");
                if (id == "japan") yield return Shot("135_uikit_nation_japan");
            }
            Flow.SelectWelcomeNation("japan");
            StringAssert.DoesNotContain("Coming soon", GameObject.Find("BeginNation").GetComponentInChildren<UnityEngine.UI.Text>().text, "package 20: Japan is open");
            Flow.SelectWelcomeNation("indonesia");
        }

        // Packages 20, 21, 26 and 32: a China kingdom, the storage-cap chips, the Castle 10 city plots,
        // VIP (login streak, convenience perks) and the Battle Pass with its weekly chapter.
        [UnityTest, Timeout(600000)]
        public IEnumerator Progression_ChinaCapsVipPass()
        {
            yield return ReachKingdom("china");
            Assert.AreEqual("china", Flow.Net.CurrentKingdom.nation);
            Assert.IsNotNull(GameObject.Find("PortraitPlaceholder"), "heroes without art show crest and initials");
            Assert.Greater(Flow.Net.CurrentKingdom.caps.food, 0, "the server sends storage caps");
            var food = GameObject.Find("Resources/food/Amount").GetComponent<UnityEngine.UI.Text>();
            StringAssert.Contains("/", food.text, "amount / cap chip");
            yield return Shot("140_china_world_caps");

            yield return Await(Flow.Net.CallWithRetryAsync("dev_set_building", "{\"building\":\"castle\",\"level\":10}"), "castle 10");
            yield return Await(K.Refresh(), "refresh");
            if (!K.IsCityVisible) K.ToggleCityView();
            yield return new WaitForSeconds(1.5f);
            foreach (var key in new[] { "quarry", "vault", "academy", "oreMine", "tavern", "market", "siegeWorkshop", "warPavilion" })
                Assert.IsNotNull(GameObject.Find("CityPlot_" + key), "Castle 10 shows " + key);
            yield return Shot("141_city_castle10_plots");

            yield return Await(Flow.Net.CallWithRetryAsync("dev_vip", "{\"points\":7000}"), "vip points");
            yield return Await(K.ShowVip(), "open VIP");
            Assert.AreEqual("vip", K.OpenPanel);
            Assert.IsNotNull(K.LastVip);
            Assert.GreaterOrEqual(K.LastVip.level, 6);
            Assert.IsNotNull(GameObject.Find("Button_VipClaim"));
            yield return Shot("142_vip_panel");
            K.ClosePanel();

            yield return Await(Flow.Net.CallWithRetryAsync("dev_pass", "{\"xp\":900}"), "pass xp");
            yield return Await(K.ShowPass(), "open pass");
            yield return WaitFor(() => K.OpenPanel == "pass" && K.LastPass != null && GameObject.Find("PassTier_" + K.LastPass.tier) != null, 15f, "pass tiers");
            Assert.GreaterOrEqual(K.LastPass.tier, 4);
            Assert.IsNotNull(K.LastPass.chapter);
            Assert.AreEqual(3, K.LastPass.chapter.challenges.Length);
            StringAssert.Contains("Gems", GameObject.Find("Button_SeasonFinale").GetComponentInChildren<UnityEngine.UI.Text>().text, "finale reward is named");
            yield return Shot("143_battle_pass");
            K.ClosePanel();
        }

        // Package 46: the Kingdom list and a Border Charter move.
        [UnityTest]
        public IEnumerator Kingdoms_ListAndBorderCharter()
        {
            yield return ReachKingdom("germany");
            int home = Flow.Net.CurrentKingdom.realm > 0 ? Flow.Net.CurrentKingdom.realm : 1;
            // A second Kingdom must exist: a fresh database has only Kingdom 1, so open one and point
            // new players back at the old one (GM tools, local dev only).
            yield return Await(Flow.Net.CallWithRetryAsync("dev_make_moderator", "{}"), "moderator");
            var regTask = Flow.Net.CallWithRetryAsync("gm_kingdoms", "{}");
            yield return Await(regTask, "registry");
            var reg = JsonUtility.FromJson<RegistryView>(regTask.Result);
            int target = home == 1 ? 2 : 1;
            if (reg.kingdoms.Length < 2)
            {
                yield return Await(Flow.Net.CallWithRetryAsync("gm_kingdoms", "{\"open\":2,\"reason\":\"PlayMode test\"}"), "open 2");
                yield return Await(Flow.Net.CallWithRetryAsync("gm_kingdoms", "{\"open\":" + reg.open + ",\"reason\":\"PlayMode test\"}"), "open back");
            }
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"items\":{\"item_border_charter\":1}}"), "charter");
            yield return Await(K.ShowKingdoms(), "open Kingdoms");
            yield return WaitFor(() => K.OpenPanel == "kingdoms" && K.LastRealms != null && GameObject.Find("Realm_" + target) != null, 15f, "Kingdom rows");
            Assert.AreEqual(home, K.LastRealms.realm);
            Assert.GreaterOrEqual(K.LastRealms.charters, 1);
            var move = GameObject.Find("Button_MoveRealm_" + target).GetComponent<UnityEngine.UI.Button>();
            Assert.IsTrue(move.interactable, "a fresh castle with a charter may move");
            yield return Shot("150_kingdoms_panel");
            if (K.LastRealms.kingdoms.Length > 4)
            {
                // Every Kingdom can be reached, not only the first four.
                var seen = new HashSet<string>();
                for (int page = 0; page < 200; page++)
                {
                    foreach (var k in K.LastRealms.kingdoms) if (GameObject.Find("Realm_" + k.realm) != null) seen.Add("Realm_" + k.realm);
                    var next = GameObject.Find("Button_KingdomsNext").GetComponent<UnityEngine.UI.Button>();
                    if (!next.interactable) break;
                    next.onClick.Invoke();
                    yield return null;
                }
                Assert.AreEqual(K.LastRealms.kingdoms.Length, seen.Count, "all Kingdoms are listed");
                yield return Await(K.ShowKingdoms(), "back to the first page");
                yield return null;
                move = GameObject.Find("Button_MoveRealm_" + target).GetComponent<UnityEngine.UI.Button>();
            }
            move.onClick.Invoke();
            yield return WaitFor(() => Flow.Net.CurrentKingdom.realm == target, 20f, "moved Kingdom");
            yield return WaitFor(() => K.OpenPanel == "kingdoms" && K.LastRealms != null && K.LastRealms.realm == target, 20f, "panel refreshed");
            Assert.IsFalse(GameObject.Find("Button_MoveRealm_" + home).GetComponent<UnityEngine.UI.Button>().interactable, "no second move during the cooldown");
            yield return Shot("151_kingdoms_after_move");
            K.ClosePanel();
            K.ShowOverview();
            bool named = false;
            foreach (var t in GameObject.Find("overview").GetComponentsInChildren<UnityEngine.UI.Text>()) named |= t.text.Contains("Kingdom " + target);
            Assert.IsTrue(named, "the overview names the Kingdom");
            K.ClosePanel();
        }

        // Packages 42–44: the Adventure panel's six tabs talk to the server and act.
        [UnityTest]
        public IEnumerator Adventure_TabsBeastTrialBoss()
        {
            yield return ReachKingdom("china");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_set_building", "{\"building\":\"castle\",\"level\":15}"), "castle 15");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"food\":200000,\"gold\":50000,\"troops\":2000}"), "grant");
            yield return Await(K.ShowAdventure("Beast"), "beast tab");
            yield return WaitFor(() => GameObject.Find("Adv_BeastHatch") != null, 15f, "hatch button");
            GameObject.Find("Adv_BeastHatch").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => GameObject.Find("Adv_BeastFeed") != null, 15f, "beast hatched");
            Assert.IsTrue(PanelHas("adventure", "Azure Dragon"), "China raises the Azure Dragon");
            yield return Shot("152_adventure_beast");

            yield return Await(K.ShowAdventure("Trial"), "trial tab");
            yield return WaitFor(() => GameObject.Find("Adv_TrialChallenge") != null, 15f, "challenge button");
            GameObject.Find("Adv_TrialChallenge").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => PanelHas("adventure", "Floor 1 cleared") || PanelHas("adventure", "Floor 1 held"), 15f, "trial result");
            yield return Shot("153_adventure_trial");

            yield return Await(K.ShowAdventure("Relics"), "relics tab");
            yield return WaitFor(() => GameObject.Find("Adv_RelicCompass") != null, 15f, "relic hall");
            yield return Await(K.ShowAdventure("Festivals"), "festival tab");
            yield return WaitFor(() => PanelHas("adventure", "Mid-Autumn Festival"), 15f, "festival list");
            yield return Await(K.ShowAdventure("Boss"), "boss tab");
            yield return WaitFor(() => GameObject.Find("Adv_BossAttack") != null, 15f, "boss");
            yield return Shot("154_adventure_boss");
            yield return Await(K.ShowAdventure("News"), "news tab");
            yield return WaitFor(() => PanelHas("adventure", "Kingdom Gazette"), 15f, "news");
            K.ClosePanel();
        }

        // Packages 42–45: the Field panel — a decree from the King, a Weather Horn, items, heroes, replays.
        [UnityTest]
        public IEnumerator Field_CourtTacticsItems()
        {
            yield return ReachKingdom("indonesia");
            string me = Flow.Net.CurrentKingdom.userId;
            yield return Await(Flow.Net.CallWithRetryAsync("dev_pve", "{\"clearDecree\":true}"), "no decree");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_royal", "{\"kingId\":\"" + me + "\",\"reignId\":\"pmf_" + Guid.NewGuid().ToString("N").Substring(0, 8) + "\"}"), "reign");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"items\":{\"item_weather_horn\":1}}"), "horn");
            try
            {
                yield return Await(K.ShowField("Court"), "court tab");
                yield return WaitFor(() => GameObject.Find("Field_Decree_harvest_festival") != null, 15f, "decree buttons");
                GameObject.Find("Field_Decree_harvest_festival").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
                yield return WaitFor(() => PanelHas("field", "In force"), 15f, "decree in force");
                yield return WaitFor(() => GameObject.Find("Field_Decree_martial_law") != null && !GameObject.Find("Field_Decree_martial_law").GetComponent<UnityEngine.UI.Button>().interactable, 15f, "cooldown locks the next decree");
                yield return Shot("155_field_court");

                yield return Await(K.ShowField("Tactics"), "tactics tab");
                yield return WaitFor(() => GameObject.Find("Field_HornFog") != null, 15f, "horn buttons");
                GameObject.Find("Field_HornFog").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
                yield return WaitFor(() => PanelHas("field", "Fog (hides"), 15f, "fog over the castle");
                yield return Shot("156_field_tactics");
                K.ClosePanel();
                yield return Await(K.Refresh(), "map refresh");
                yield return WaitFor(() => GameObject.FindObjectsByType<RectTransform>(FindObjectsSortMode.None).Any(r => r.name.StartsWith("Weather_fog_")), 15f, "fog drawn on the map");
                yield return Shot("158_map_fog_overlay");
                yield return Await(K.ShowField("World"), "world tab");
                yield return WaitFor(() => GameObject.Find("Field_Shrine_shrine_wisdom") != null && PanelHas("field", "Neutral Tribes"), 15f, "shrines and tribes");
                yield return Shot("160_field_world");
                yield return Await(K.ShowField("Guild"), "guild tab");
                yield return WaitFor(() => PanelHas("field", "Join a Guild"), 15f, "guild tab asks to join a Guild");

                yield return Await(K.ShowField("Items"), "items tab");
                yield return WaitFor(() => PanelHas("field", "Signature items"), 15f, "catalog");
                yield return Shot("157_field_items");
                yield return Await(K.ShowField("Heroes"), "heroes tab");
                yield return WaitFor(() => PanelHas("field", "Hero Awakening"), 15f, "awakening");
                yield return Await(K.ShowField("Replays"), "replays tab");
                yield return WaitFor(() => PanelHas("field", "Battle replays"), 15f, "replays");
                K.ClosePanel();
            }
            finally
            {
                _ = Flow.Net.CallWithRetryAsync("dev_pve", "{\"clearDecree\":true}");
                _ = Flow.Net.CallWithRetryAsync("dev_tactics", "{\"reset\":true}");
                _ = Flow.Net.CallWithRetryAsync("dev_royal", "{\"clear\":true}");
            }
        }

        // Package 45: items that need a choice — the Signal Flare picker fires over the map view and the flare is drawn.
        [UnityTest]
        public IEnumerator Bag_SignalFlarePicker()
        {
            yield return ReachKingdom("malaysia");
            string tag = RandTag();
            yield return Await(Flow.Net.CallWithRetryAsync("guild_create", "{\"name\":\"Flare Test " + tag + "\",\"tag\":\"" + tag + "\",\"joinPolicy\":\"open\"}"), "guild");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"items\":{\"item_signal_flare\":1}}"), "flare");
            try
            {
                K.ShowFlarePicker();
                yield return WaitFor(() => GameObject.Find("Flare_Fire") != null, 10f, "flare picker");
                GameObject.Find("Flare_Fire").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
                yield return WaitFor(() => GameObject.Find("Flare_0") != null, 20f, "flare drawn on the map");
                yield return Shot("159_map_signal_flare");
            }
            finally
            {
                _ = Flow.Net.CallWithRetryAsync("dev_tactics", "{\"reset\":true}");
            }
        }

        [UnityTest]
        public IEnumerator Bag_RetrainPickerAndSiegePractice()
        {
            yield return ReachKingdom("germany");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"troops\":1000,\"items\":{\"item_tactical_retrain_scroll\":1,\"item_siege_practice_writ\":1}}"), "grant");
            yield return Await(K.Refresh(), "refresh");
            int cav0 = Flow.Net.CurrentKingdom.troops.cavalry;
            K.ShowRetrainPicker();
            yield return WaitFor(() => GameObject.Find("Retrain_infantry_cavalry") != null, 10f, "retrain picker");
            yield return Shot("161_bag_retrain_picker");
            GameObject.Find("Retrain_infantry_cavalry").GetComponent<UnityEngine.UI.Button>().onClick.Invoke();
            yield return WaitFor(() => Flow.Net.CurrentKingdom.troops.cavalry > cav0, 20f, "infantry retrained as cavalry");
            yield return Await(Flow.OpenSiegeModes(), "siege modes");
            yield return WaitFor(() => GameObject.Find("Button_SiegePractice") != null, 15f, "practice button");
            yield return Shot("162_siege_practice_button");
            // Mentor Summon Token: a hero borrowed from a Guildmate joins one Daily Siege run.
            yield return Await(Flow.Net.CallWithRetryAsync("dev_grant", "{\"items\":{\"item_mentor_summon_token\":1}}"), "token");
            yield return Await(Flow.Net.CallWithRetryAsync("dev_tactics", "{\"borrowHero\":{\"heroId\":\"jp_hideyoshi\",\"level\":10}}"), "borrow");
            yield return Await(Flow.OpenSiegeModes(), "siege modes again");
            yield return WaitFor(() => GameObject.Find("Button_SiegeMentor") != null, 15f, "mentor button");
            yield return Shot("163_siege_mentor_button");
        }

        private static bool PanelHas(string panel, string text)
        {
            var root = GameObject.Find(panel);
            if (root == null) return false;
            foreach (var t in root.GetComponentsInChildren<UnityEngine.UI.Text>()) if (t.text.Contains(text)) return true;
            return false;
        }

        [Serializable] private class RegistryView { public int open; public RegistryRow[] kingdoms; }
        [Serializable] private class RegistryRow { public int realm; }

        [Serializable] private class BotIdResponse { public string botId; }
    }

    // dev_battle_autoplay (server dev tools): the report a client would send, with its battle record.
    [Serializable] public class DevAutoplayResponse : FtueResponse { public BattleReport report; public int stars; }
}
