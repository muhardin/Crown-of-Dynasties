using System;
using System.Collections;
using System.Linq;
using CrownOfDynasties.Core;
using CrownOfDynasties.Game;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.TestTools;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace CrownOfDynasties.Tests
{
    // Milestone A end-to-end in the Unity client: sign-in -> intro skip -> nation -> Dynasty Siege
    // (aimed Ultimates) -> rebuild -> first troops (app closed mid-training) -> counter practice ->
    // Campaign Chapter 1 -> Kingdom. Drives the same GameFlow methods the buttons call.
    //
    // Requires the local Nakama from Code/server (docker compose up -d) on 127.0.0.1:7350.
    public class FirstPlayableFlowTests
    {
        private GameObject host;

        private GameFlow Flow => GameFlow.Instance;

        [SetUp]
        public void SetUp()
        {
            PlayerPrefs.DeleteAll();
            PlayerPrefs.SetString("cod.deviceId", "playmode-" + Guid.NewGuid());
            PlayerPrefs.SetString("cod.host", "127.0.0.1");
            PlayerPrefs.SetInt("cod.port", 7350);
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
            var flow = host.AddComponent<GameFlow>();
            flow.BattleSpeed = 2f; // server still enforces its minimum battle duration
        }

        private IEnumerator WaitFor(Func<bool> condition, float timeoutSec, string what)
        {
            float start = Time.realtimeSinceStartup;
            while (!condition())
            {
                if (Time.realtimeSinceStartup - start > timeoutSec)
                {
                    Assert.Fail($"Timed out waiting for {what}. Screen={Flow?.CurrentScreen} Busy={Flow?.IsBusy} Error={Flow?.LastError}");
                }
                if (Flow != null && !string.IsNullOrEmpty(Flow.LastError))
                {
                    Assert.Fail($"Error while waiting for {what}: {Flow.LastError}");
                }
                yield return null;
            }
        }

        // Set COD_SCREENSHOTS=/some/dir to save a PNG of each key screen (run without -nographics).
        private IEnumerator Shot(string name)
        {
            string dir = Environment.GetEnvironmentVariable("COD_SCREENSHOTS");
            if (string.IsNullOrEmpty(dir)) yield break;
            yield return null; // let layout settle
            // Render the overlay canvas through a temporary camera (works in batchmode, where
            // WaitForEndOfFrame never fires).
            var canvas = host.GetComponentInChildren<Canvas>();
            Canvas.ForceUpdateCanvases();
            var viewport = canvas.pixelRect;
            var rt = new RenderTexture(Mathf.RoundToInt(viewport.width), Mathf.RoundToInt(viewport.height), 24);
            var camGo = new GameObject("ShotCamera");
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = Color.black;
            cam.targetTexture = rt;
            var oldMode = canvas.renderMode;
            var oldCamera = canvas.worldCamera;
            float oldDistance = canvas.planeDistance;
            canvas.renderMode = RenderMode.ScreenSpaceCamera;
            canvas.worldCamera = cam;
            canvas.planeDistance = 10f;
            Canvas.ForceUpdateCanvases();
            cam.Render();
            var prev = RenderTexture.active;
            RenderTexture.active = rt;
            var tex = new Texture2D(rt.width, rt.height, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, rt.width, rt.height), 0, 0);
            tex.Apply();
            RenderTexture.active = prev;
            canvas.renderMode = oldMode;
            canvas.worldCamera = oldCamera;
            canvas.planeDistance = oldDistance;
            System.IO.Directory.CreateDirectory(dir);
            System.IO.File.WriteAllBytes(System.IO.Path.Combine(dir, $"{currentNation}_{name}.png"), tex.EncodeToPNG());
            UnityEngine.Object.Destroy(tex);
            UnityEngine.Object.Destroy(camGo);
            rt.Release();
        }

        private string currentNation;

        private IEnumerator Await(System.Threading.Tasks.Task task, string what)
        {
            yield return WaitFor(() => task.IsCompleted, 30f, what);
            if (task.IsFaulted) Assert.Fail($"{what} failed: {task.Exception}");
        }

        private IEnumerator SkipDialogue()
        {
            yield return WaitFor(() => Flow.DialogueOpen, 10f, "dialogue");
            while (Flow.DialogueOpen)
            {
                Flow.AdvanceDialogue();
                yield return null;
            }
        }

        // Plays like an attentive player: aims each Ultimate at the biggest group, or at the boss.
        private IEnumerator PlayBattle(string victoryScreen, string defeatScreen)
        {
            yield return WaitFor(() => Flow.ActiveBattle != null, 15f, "battle view");
            var view = Flow.ActiveBattle;
            string heroId = view.Sim.Heroes[0].Def.heroId;
            Assert.IsNotNull(Resources.Load<AudioClip>("Audio/Gameplay/" + heroId + "-ultimate"));
            if (victoryScreen == "siege_victory")
            {
                view.transform.Find("Button_Audio").GetComponent<Button>().onClick.Invoke();
                var panel = GameObject.Find("AudioSettingsPanel").transform;
                var music = panel.Find("MusicVolume").GetComponent<Slider>();
                var effects = panel.Find("EffectsVolume").GetComponent<Slider>();
                Assert.IsNotNull(panel.Find("VoicesVolume").GetComponent<Slider>());
                float originalMusic = music.value;
                float originalEffects = effects.value;
                music.value = .31f;
                Assert.That(view.Audio.Volume(GameAudio.Channel.Music), Is.EqualTo(.31f).Within(.001f));
                Assert.That(view.Audio.Volume(GameAudio.Channel.Effects), Is.EqualTo(originalEffects).Within(.001f));
                Assert.That(PlayerPrefs.GetFloat("cod.audio.Music"), Is.EqualTo(.31f).Within(.001f));
                music.value = originalMusic;
                yield return Shot("audio_settings");
                panel.Find("Button_Done").GetComponent<Button>().onClick.Invoke();
                yield return null;
            }
            var field = (RectTransform)view.transform.Find("Field");
            var point = view.Sim.Config.defensePoints[0];
            var position = field.Find("Point_" + point.id).position;
            view.OnPointerDown(new PointerEventData(EventSystem.current)
            {
                position = RectTransformUtility.WorldToScreenPoint(null, position)
            });
            Assert.AreEqual(point.id, view.Sim.Heroes[0].PointId);
            var hint = view.transform.Find("Battle hint").GetComponent<Text>();
            StringAssert.Contains("Tap Start battle", hint.text);
            if (victoryScreen == "siege_victory")
            {
                yield return null;
                var deploy = (RectTransform)field.Find("Point_" + point.id);
                AssertActorAt(field, deploy.anchoredPosition);
            }
            yield return Shot(victoryScreen + "_0_position");
            if (view.Sim.HasTowers)
            {
                var free = System.Array.Find(view.Sim.Config.defensePoints, p => !view.Sim.IsPointOccupied(p.id));
                Assert.IsTrue(view.BuildTower(free.id, view.Sim.Config.towers[0].id), "a tower can be built before the battle");
                yield return null;
                yield return Shot(victoryScreen + "_0b_tower");
            }
            StringAssert.Contains(heroId == "id_pattimura" ? "hold this ground" : "stand here",
                view.transform.Find("HeroVoiceCaption").GetComponentInChildren<Text>().text);
            view.StartBattle();
            string voice = heroId + (victoryScreen == "siege_victory" ? "-start" : "-escort");
            var startingVoice = Flow.GetComponents<AudioSource>().Single(source =>
                source.clip != null && source.clip.name == voice);
            Assert.IsTrue(startingVoice.isPlaying);
            string track = victoryScreen == "siege_victory" ? "battle-siege" : "battle-campaign";
            yield return WaitFor(() => Flow.GetComponents<AudioSource>().Any(source =>
                source.isPlaying && source.clip != null && source.clip.name == track), 3f, "battle music");
            bool shotMid = false;
            bool aimedWithPointer = false;
            while (view != null && view.Sim.Outcome == BattleOutcome.InProgress)
            {
                var sim = view.Sim;
                if (!shotMid && sim.Enemies.Exists(e => e.Alive && e.Def.isBoss))
                {
                    shotMid = true;
                    yield return Shot(victoryScreen + "_1_boss");
                }
                if (sim.HasTowers) BuildOrUpgrade(view);
                if (sim.Heroes[0].UltimateReady)
                {
                    var target = sim.BestUltimateTarget(0, out int hits);
                    bool boss = sim.Enemies.Exists(e => e.Alive && e.Def.isBoss);
                    if (hits >= 2 || (boss && hits >= 1))
                    {
                        if (!aimedWithPointer)
                        {
                            var button = view.transform.Find("Ultimate").GetComponentInChildren<Text>();
                            StringAssert.Contains("READY", button.text);
                            StringAssert.DoesNotContain("recharging", hint.text);
                            view.ToggleAim();
                            var local = new Vector2(
                                (target.x + 1.2f) / (sim.Config.laneLength + 2f) - 0.5f,
                                (target.y + 3.6f) / 7.2f - 0.5f);
                            var pointer = new PointerEventData(EventSystem.current)
                            {
                                position = RectTransformUtility.WorldToScreenPoint(null,
                                    field.TransformPoint(Vector2.Scale(local, field.rect.size)))
                            };
                            int casts = sim.Casts.Count;
                            view.OnPointerDown(pointer);
                            yield return null;
                            bool line = sim.Heroes[0].Def.ultimate.shape == "line";
                            Assert.IsTrue(field.Find(line ? "AimLine" : "AimCircle").gameObject.activeSelf);
                            Assert.IsFalse(field.Find(line ? "AimCircle" : "AimLine").gameObject.activeSelf);
                            yield return Shot(victoryScreen + "_aim");
                            view.OnPointerUp(pointer);
                            Assert.AreEqual(casts + 1, sim.Casts.Count);
                            StringAssert.Contains("recharging", hint.text);
                            yield return WaitFor(() => Flow.GetComponents<AudioSource>().Any(source =>
                                source.clip != null && source.clip.name == heroId + "-ultimate"), 2f, "Ultimate voice");
                            Assert.IsNotNull(field.Find(line ? "Parang slash" : "Harbor decree"));
                            yield return Shot(victoryScreen + "_ultimate");
                            aimedWithPointer = true;
                        }
                        else view.CastAt(target);
                    }
                }
                yield return null;
            }
            yield return WaitFor(() => Flow.CurrentScreen == victoryScreen || Flow.CurrentScreen == defeatScreen, 30f, "battle result");
            Assert.AreEqual(victoryScreen, Flow.CurrentScreen, "the battle should be won with aimed Ultimates");
            Assert.IsTrue(aimedWithPointer, "the first successful cast used the battlefield aim input");
            yield return new WaitForSecondsRealtime(1.5f);
            if (victoryScreen == "siege_victory")
                Assert.IsNotNull(GameObject.Find("StarEarned"), "the siege result shows stars");
            yield return Shot(victoryScreen + "_2_result");
        }

        private static void AssertActorAt(RectTransform field, Vector2 point)
        {
            if (SystemInfo.graphicsDeviceType == UnityEngine.Rendering.GraphicsDeviceType.Null) return;
            var layer = field.Find("Animated units");
            Assert.IsNotNull(layer, "the 3D actor layer is present");
            var surface = (RenderTexture)layer.GetComponent<RawImage>().texture;
            var camera = Array.Find(UnityEngine.Object.FindObjectsByType<Camera>(FindObjectsSortMode.None),
                candidate => candidate.targetTexture == surface);
            Assert.IsNotNull(camera);
            camera.Render();

            // The ground contact should project to the same screen position as the selected pad.
            int x = Mathf.RoundToInt((point.x / field.rect.width + 0.5f) * surface.width);
            int y = Mathf.RoundToInt((point.y / field.rect.height + 0.5f) * surface.height);
            var previous = RenderTexture.active;
            var probe = new Texture2D(32, 36, TextureFormat.RGBA32, false);
            RenderTexture.active = surface;
            probe.ReadPixels(new Rect(x - 16, y - 6, probe.width, probe.height), 0, 0);
            RenderTexture.active = previous;
            bool rendered = Array.Exists(probe.GetPixels32(), pixel => pixel.a >= 240);
            UnityEngine.Object.Destroy(probe);
            Assert.IsTrue(rendered, "the animated starter renders over the selected defense point");
        }

        private IEnumerator LoseBattle(string screen)
        {
            var view = Flow.ActiveBattle;
            // With no player damage, the configured defense must fall.
            foreach (var hero in view.Sim.Heroes) hero.Def.attack = 0;
            view.StartBattle();
            view.Sim.Advance(view.Sim.Config.timeLimitSec + 1);
            Assert.AreEqual(BattleOutcome.Defeat, view.Sim.Outcome);
            yield return WaitFor(() => Flow.CurrentScreen == screen, 15f, screen);
        }

        // Builds on free platforms (archer, cannon, archer), then upgrades the lowest tower.
        private static void BuildOrUpgrade(CrownOfDynasties.Battle.BattleView view)
        {
            var sim = view.Sim;
            string[] kinds = { "archer", "cannon", "archer" };
            int built = 0;
            foreach (var p in sim.Config.defensePoints)
            {
                if (sim.IsPointOccupied(p.id)) continue;
                if (sim.TowerAt(p.id) != null) { built++; continue; }
                view.BuildTower(p.id, kinds[Mathf.Min(built, kinds.Length - 1)]);
                return;
            }
            TowerUnit lowest = null;
            foreach (var t in sim.Towers) if (lowest == null || t.Level < lowest.Level) lowest = t;
            if (lowest != null) sim.UpgradeTower(lowest.PointId);
        }

        [UnityTest]
        public IEnumerator Startup_UsesBrandedLoadingAndStartsWithStory()
        {
            currentNation = "startup";
#if UNITY_EDITOR
            var logos = UnityEditor.PlayerSettings.SplashScreen.logos;
            Assert.IsTrue(UnityEditor.PlayerSettings.SplashScreen.show);
            Assert.IsFalse(UnityEditor.PlayerSettings.SplashScreen.showUnityLogo);
            Assert.AreEqual(1, logos.Length);
            Assert.AreEqual("crown-of-dynasties-logo-v2", logos[0].logo.name);
            Assert.That(logos[0].duration, Is.EqualTo(2f));
            Assert.AreEqual(new Color32(1, 1, 1, 255),
                (Color32)UnityEditor.PlayerSettings.SplashScreen.backgroundColor);
#endif
            LaunchApp();
            var flow = Flow;
            flow.enabled = false;
            var showLoading = typeof(GameFlow).GetMethod("ShowLoading",
                System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic);
            Assert.IsNotNull(showLoading);
            showLoading.Invoke(flow, new object[] { "Connecting to the Kingdom..." });

            var splash = GameObject.Find("SplashArt").GetComponent<RawImage>();
            Assert.AreEqual("splash-loading", splash.texture.name);
            var bar = GameObject.Find("LoadingBar").GetComponent<CrownOfDynasties.UI.LoadingBar>();
            Assert.IsNotNull(bar, "the splash has a loading bar");
            StringAssert.Contains("CONNECTING", GameObject.Find("LoadingStatus").GetComponent<Text>().text);
            yield return new WaitForSeconds(0.5f);
            Assert.Greater(bar.Shown, 0f, "the bar moves");
            yield return Shot("branded_loading");

            flow.enabled = true;
            yield return WaitFor(() => flow.CurrentScreen == "intro", 20f, "first-launch story");
            var slide = GameObject.Find("Slides").GetComponentInChildren<RawImage>();
            Assert.AreEqual("intro-crown-shatters", slide.texture.name);
            var sound = GameObject.Find("IntroControls").GetComponentsInChildren<Button>()
                .Single(button => button.name.StartsWith("Button_Sound"));
            var audio = GameObject.Find("IntroSound").GetComponent<AudioSource>();
            bool wasMuted = audio.mute;
            sound.onClick.Invoke();
            Assert.AreEqual(!wasMuted, audio.mute);
            sound.onClick.Invoke();
            Assert.AreEqual(wasMuted, audio.mute);
            yield return WaitFor(() => GameObject.Find("IntroCaption").GetComponent<CanvasGroup>().alpha > .95f,
                3f, "first story caption");
            yield return Shot("cinematic_crown");
            yield return WaitFor(() => GameObject.Find("IntroCaption").GetComponentInChildren<Text>().text.StartsWith("Five realms")
                && GameObject.Find("IntroCaption").GetComponent<CanvasGroup>().alpha > .95f,
                9f, "second story caption");
            yield return Shot("cinematic_realms");
            GameObject.Find("Button_Skip").GetComponent<Button>().onClick.Invoke();
            yield return WaitFor(() => flow.CurrentScreen == "nation_select", 10f, "nation selection");
        }

        [UnityTest]
        public IEnumerator Welcome_NationPreviewAndConsentControls()
        {
            currentNation = "welcome";
            PlayerPrefs.SetInt("cod.introSeen", 1);
            LaunchApp();
            const System.Reflection.BindingFlags fields = System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic;
            typeof(GameFlow).GetField("termsUrl", fields).SetValue(Flow, "https://example.org/terms");
            typeof(GameFlow).GetField("privacyUrl", fields).SetValue(Flow, "https://example.org/privacy");
            yield return WaitFor(() => Flow.CurrentScreen == "nation_select", 20f, "welcome screen");
            GameObject.Find("WelcomeMenu").GetComponent<Button>().onClick.Invoke();
            GameObject.Find("Button_Audio settings").GetComponent<Button>().onClick.Invoke();
            var audioPanel = GameObject.Find("AudioSettingsPanel").transform;
            var handle = audioPanel.Find("MusicVolume").GetComponent<Slider>().handleRect;
            Canvas.ForceUpdateCanvases();
            Assert.That(handle.rect.width, Is.EqualTo(handle.rect.height).Within(.01f));
            yield return Shot("welcome_audio_settings");
            audioPanel.Find("Button_Done").GetComponent<Button>().onClick.Invoke();
            yield return null;
            var layout = (RectTransform)GameObject.Find("WelcomeLayout").transform;
            var title = layout.Find("WelcomeTitle").GetComponentInChildren<Text>();
            Assert.AreEqual(HorizontalWrapMode.Overflow, title.horizontalOverflow);
            Assert.LessOrEqual(title.preferredWidth, title.rectTransform.rect.width);
            var cards = layout.Find("WelcomeContent/NationCards");
            Assert.IsNotNull(cards.Find("NationCard_indonesia/HeroPortrait/Mask/Face"), "Pattimura's portrait");
            GameObject.Find("NationCard_malaysia").GetComponent<Button>().onClick.Invoke();
            Assert.AreEqual("Selected", cards.Find("NationCard_malaysia/State").GetComponent<Text>().text);
            Assert.AreEqual("", cards.Find("NationCard_indonesia/State").GetComponent<Text>().text);
            foreach (var open in new[] { "china", "japan", "germany" }) // package 20: all five nations are open
                Assert.AreEqual("", cards.Find($"NationCard_{open}/State").GetComponent<Text>().text);
            var begin = GameObject.Find("BeginNation").GetComponent<Button>();
            Assert.IsFalse(begin.interactable);
            var terms = GameObject.Find("TermsCheck").GetComponent<Button>();
            terms.onClick.Invoke();
            Assert.IsTrue(begin.interactable);
            StringAssert.Contains("Malaysia", begin.GetComponentInChildren<Text>().text);
            var canvas = host.GetComponentInChildren<Canvas>();
            var preview = new GameObject("Phone viewport", typeof(Camera)).GetComponent<Camera>();
            preview.enabled = false;
            canvas.renderMode = RenderMode.ScreenSpaceCamera;
            canvas.worldCamera = preview;
            foreach (int height in new[] { 540, 432 })
            {
                var viewport = new RenderTexture(960, height, 24);
                preview.targetTexture = viewport;
                yield return null;
                Canvas.ForceUpdateCanvases();
                yield return null;
                Assert.AreEqual(height, Mathf.RoundToInt(canvas.pixelRect.height));
                var margins = ((RectTransform)layout.parent).rect.size;
                var fitted = layout.rect.size * layout.localScale.x;
                Assert.LessOrEqual(fitted.x, margins.x + 1);
                Assert.LessOrEqual(fitted.y, margins.y + 1);
                float touchWidth = ((RectTransform)terms.transform).rect.width * layout.localScale.x * canvas.scaleFactor;
                Assert.GreaterOrEqual(touchWidth, 40f);
                yield return Shot($"malaysia_960x{height}");
                preview.targetTexture = null;
                UnityEngine.Object.Destroy(viewport);
            }
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.worldCamera = null;
            UnityEngine.Object.Destroy(preview.gameObject);
            terms.onClick.Invoke();
            Assert.IsFalse(begin.interactable);
        }

        [UnityTest, Timeout(600000)]
        public IEnumerator Indonesia_FirstPlayable() => RunFlow("indonesia", "id_pattimura");

        [UnityTest, Timeout(600000)]
        public IEnumerator Malaysia_FirstPlayable() => RunFlow("malaysia", "my_parameswara");

        private IEnumerator RunFlow(string nation, string heroId)
        {
            float started = Time.realtimeSinceStartup;
            currentNation = nation;
            LaunchApp();

            // Intro (skippable) and nation choice
            yield return WaitFor(() => Flow.CurrentScreen == "intro", 20f, "intro");
            yield return new WaitForSeconds(0.5f);
            yield return Shot("01_intro");
            Flow.SkipIntro();
            yield return WaitFor(() => Flow.CurrentScreen == "nation_select", 10f, "nation select");
            yield return new WaitForSeconds(1f); // hero list loads
            yield return Shot("02_nation_select");
            float nationChosenAt = Time.realtimeSinceStartup;
            yield return Await(Flow.ChooseNation(nation), "choose nation");

            // Dynasty Siege
            yield return WaitFor(() => Flow.CurrentScreen == "siege" && Flow.ActiveBattle != null, 20f, "siege");
            Assert.AreEqual(heroId, Flow.ActiveBattle.Sim.Heroes[0].Def.heroId);
            yield return WaitFor(() => Flow.DialogueOpen, 10f, "siege dialogue");
            yield return Shot("03_siege_dialogue");
            Flow.SkipDialogue();
            Assert.IsFalse(Flow.DialogueOpen);
            Assert.Less(Time.realtimeSinceStartup - nationChosenAt, 30f);
            var firstSiege = Flow.ActiveBattle;
            yield return LoseBattle("siege_defeat");
            Assert.IsFalse(Flow.LastSiegeResult.victory);
            Assert.AreEqual(0, Flow.Net.CurrentKingdom.resources.timber);
            Assert.AreEqual(0, Flow.Net.CurrentKingdom.resources.food);
            GameObject.Find("Button_Retry the Siege").GetComponent<Button>().onClick.Invoke();
            yield return WaitFor(() => Flow.ActiveBattle != null && Flow.ActiveBattle != firstSiege, 15f, "siege retry");
            Assert.IsFalse(Flow.DialogueOpen);
            yield return PlayBattle("siege_victory", "siege_defeat");
            Assert.IsNotNull(Flow.LastSiegeResult.reward, "first victory pays the reward");
            Assert.AreEqual(150, Flow.LastSiegeResult.reward.timber);
            Assert.AreEqual(100, Flow.LastSiegeResult.reward.food);
            Debug.Log($"[flow:{nation}] siege won at {Time.realtimeSinceStartup - started:F0}s");

            // Rebuild with exactly the siege reward
            yield return Await(Flow.Route(), "route to city");
            Assert.AreEqual("city", Flow.CurrentScreen);
            yield return WaitFor(() => Flow.GetComponents<AudioSource>().Any(source =>
                source.isPlaying && source.clip != null && source.clip.name == "castle-" + nation), 3f, "nation castle music");
            Assert.IsNotNull(GameObject.Find("CastleActionDock"));
            Assert.IsTrue(GameObject.Find("CastlePlot_city").GetComponent<Button>().interactable);
            Assert.IsFalse(GameObject.Find("CastlePlot_swords").GetComponent<Button>().interactable);
            yield return Shot("04_city");
            string[] plotIcons = { "city", "wheat", "timber", "swords" };
            for (int i = 0; i < plotIcons.Length; i++)
            {
                string step = Flow.CurrentRebuildStep;
                Assert.IsNotNull(step, $"rebuild step {i + 1}");
                var repair = GameObject.Find("CastlePlot_" + plotIcons[i]).GetComponent<Button>();
                Assert.IsTrue(repair.interactable, $"repair marker for {step}");
                repair.onClick.Invoke();
                yield return WaitFor(() => Flow.CurrentRebuildStep != step && !Flow.IsBusy, 12f, "repair " + step);
                yield return null;
            }
            Assert.AreEqual("barracks", Flow.CurrentScreen);
            Assert.AreEqual(0, Flow.Net.CurrentKingdom.resources.timber, "rebuild spends exactly 150 Timber");

            Assert.IsTrue(GameObject.Find("CastlePlot_swords").GetComponent<Button>().interactable);
            // First troops; close the app while they train and reopen after the timer
            GameObject.Find("CastlePlot_swords").GetComponent<Button>().onClick.Invoke();
            yield return WaitFor(() => Flow.Net.CurrentKingdom.trainingQueue?.firstBatch == true && !Flow.IsBusy,
                12f, "first training order");
            Assert.AreEqual(0, Flow.Net.CurrentKingdom.resources.food, "first order spends exactly 100 Food");
            yield return Shot("05_barracks_training");
            UnityEngine.Object.Destroy(host);
            host = null;
            yield return new WaitForSeconds(6.5f);
            LaunchApp();
            yield return WaitFor(() => Flow.CurrentScreen == "practice", 20f, "resume at practice after reopening");
            var troops = Flow.Net.CurrentKingdom.troops;
            Assert.AreEqual(new[] { 10, 10, 10 }, new[] { troops.infantry, troops.ranged, troops.cavalry });
            Debug.Log($"[flow:{nation}] troops delivered after reopen at {Time.realtimeSinceStartup - started:F0}s");

            // Counter practice: one wrong answer, then the three counters
            Assert.IsFalse(Flow.PracticeChoose("cavalry"), "cavalry does not beat ranged");
            yield return Shot("06_practice");
            foreach (var enemy in CounterPractice.Rounds)
            {
                yield return WaitFor(() => Flow.CurrentScreen == "practice" && Flow.PracticeRound < CounterPractice.Rounds.Length, 5f, "practice round");
                Assert.IsTrue(Flow.PracticeChoose(CounterPractice.CounterOf(enemy)));
                yield return new WaitForSeconds(1f);
            }
            yield return WaitFor(() => Flow.CurrentScreen == "practice_done", 15f, "practice complete");
            Assert.AreEqual(troops.infantry, Flow.Net.CurrentKingdom.troops.infantry, "practice leaves the garrison unchanged");

            // Campaign Chapter 1
            yield return Await(Flow.Route(), "route to campaign");
            yield return SkipDialogue();
            yield return WaitFor(() => Flow.CurrentScreen == "campaign_objectives", 10f, "campaign objectives");
            yield return Shot("07_campaign_objectives");
            Flow.ContinueCampaignBriefing();
            yield return LoseBattle("campaign_defeat");
            GameObject.Find("Button_Retry").GetComponent<Button>().onClick.Invoke();
            yield return SkipDialogue();
            yield return WaitFor(() => Flow.CurrentScreen == "campaign_objectives", 10f, "retry objectives");
            Flow.ContinueCampaignBriefing();
            yield return PlayBattle("campaign_victory", "campaign_defeat");
            var result = Flow.LastCampaignResult;
            Assert.AreEqual(100, result.rewards.heroExp);
            Assert.AreEqual(50, result.rewards.timber);
            Assert.AreEqual(100, result.heroProgress.exp);
            Assert.AreEqual(150, result.heroProgress.expToNext);

            Flow.ShowKingdom();
            Assert.AreEqual("kingdom", Flow.CurrentScreen);
            yield return Shot("08_kingdom");
            Assert.AreEqual("gathering", Flow.Net.CurrentObjective.id);
            Debug.Log($"[flow:{nation}] first playable complete in {Time.realtimeSinceStartup - started:F0}s (battles at 2x speed)");
        }
    }
}
