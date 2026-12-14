using System;
using System.Collections;
using System.Collections.Generic;
using System.Threading.Tasks;
using CrownOfDynasties.Battle;
using CrownOfDynasties.Core;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Game
{
    // First-playable flow (Milestone A). The server's objective decides which screen opens, so
    // reopening the app or reconnecting resumes at the right step without granting anything twice.
    //
    // Path: intro (skippable) -> nation -> Dynasty Siege -> rebuild (4 steps) -> first troops ->
    // counter practice -> Campaign Chapter 1 -> Kingdom.
    public partial class GameFlow : MonoBehaviour
    {
        public static GameFlow Instance { get; private set; }

        // ---- State visible to tests ----
        public string CurrentScreen { get; private set; } = "boot";
        public bool IsBusy { get; private set; }
        public string LastError { get; private set; }
        public BattleView ActiveBattle { get; private set; }
        public BattleSession ActiveSession { get; private set; }
        public SiegeFinishResponse LastSiegeResult { get; private set; }
        public CampaignFinishResponse LastCampaignResult { get; private set; }
        public CrownOfDynastiesClient Net { get; private set; }
        public int PracticeRound { get; private set; }
        public float BattleSpeed = 1f; // tests may speed battles up; the server still enforces minimum durations

        private Transform screenRoot;
        private Transform overlayRoot;
        private Text resourcesText;
        private Text objectiveText;
        private Text optionalText;
        private GameObject topBar;
        private Func<Task> lastAction;
        private Coroutine introRoutine;
        private AudioSource introAudio;
        private AudioListener introListener;
        private float pollTimer;
        private bool dialogueOpen;
        private Action dialogueDone;
        private DialogueLine[] dialogueLines;
        private int dialogueIndex;
        private DialogueView dialogueView;

        private static readonly (string id, string label, int timber)[] RebuildSteps =
        {
            ("castle_wall", "Repair the Castle and Wall", 50),
            ("farm", "Activate the Farm", 25),
            ("lumber_mill", "Activate the Lumber Mill", 25),
            ("barracks", "Open the Barracks", 50),
        };

        private const string PrefIntroSeen = "cod.introSeen";

        private void Awake()
        {
            Instance = this;
            PerformanceSettings.Apply(); // packages 27 + 38: 30 or 60 FPS preset and texture tier
            gameObject.AddComponent<FpsProbe>();
            Screen.sleepTimeout = SleepTimeout.NeverSleep;
            Net = gameObject.AddComponent<CrownOfDynastiesClient>();
            gameObject.AddComponent<TelemetryReporter>().Net = Net; // package 28: crash and error reports
            Notices = gameObject.AddComponent<PhoneNotices>(); // package 27: notices while the game is closed
            Notices.Flow = this;
            Push = gameObject.AddComponent<PushTokens>(); // package 50: attacks, Guild and events while the game is closed
            Push.Flow = this;
            Net.AutoConnect = false;
            Net.LoadSavedServer();
            HookBlitz(); // package 44
            Audio = gameObject.AddComponent<GameAudio>();
            BuildChrome();
        }

        private void OnDestroy()
        {
            if (Instance == this) Instance = null;
        }

        private async void Start()
        {
            await Boot();
        }

        // ------------------------------------------------------------------ chrome

        private void BuildChrome()
        {
            var canvas = UIKit.CreateCanvas("GameCanvas");
            canvas.transform.SetParent(transform, false);
            canvas.gameObject.AddComponent<MockupStyler>(); // every page keeps the mockup look
            var bg = UIKit.Box(canvas.transform, "Background", new Color(0.07f, 0.08f, 0.11f));
            UIKit.Stretch(bg.rectTransform);

            var bar = UIKit.Box(canvas.transform, "TopBar", UIKit.Ink);
            topBar = bar.gameObject;
            UIKit.Anchor(bar.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(0, -96), Vector2.zero);
            BuildStyledTopBar(bar);
            var audioButton = AddAudioButton(bar.transform);
            UIKit.Anchor((RectTransform)audioButton.transform, Vector2.one, Vector2.one,
                new Vector2(-124, -76), new Vector2(-16, -20));
            topBar.SetActive(false);

            var screen = UIKit.Rect(canvas.transform, "Screen");
            UIKit.Stretch(screen, 0, 0, 0, 96);
            screenRoot = screen;

            var overlay = UIKit.Rect(canvas.transform, "Overlay");
            UIKit.Stretch(overlay);
            overlayRoot = overlay;
        }

        private void RefreshChrome()
        {
            var k = Net.CurrentKingdom;
            var o = Net.CurrentObjective;
            topBar.SetActive(k != null && !hudMode);
            if (k == null) return;
            RefreshStyledTopBar(k, o);
        }

        private bool hudMode;

        // The Kingdom map screen (null on other screens).
        public Map.KingdomScreen Kingdom { get; private set; }

        private Transform NewScreen(string name, bool fullScreen = false)
        {
            hudMode = fullScreen;
            Kingdom = null;
            ((RectTransform)screenRoot).offsetMax = new Vector2(0, fullScreen ? 0 : -96);
            if (introRoutine != null)
            {
                StopCoroutine(introRoutine);
                introRoutine = null;
            }
            StopIntroAudio();
            Audio.StopVoice();
            if (name == "intro") Audio.Silence();
            else Audio.Track(name switch
            {
                "city" or "barracks" or "practice" or "kingdom" or "campaign_loading" or "campaign_briefing"
                    => Net.CurrentKingdom?.nation == "malaysia" ? "castle-malaysia" : "castle-indonesia",
                "siege" or "campaign" => "battle-deploy",
                _ => null
            });
            UIKit.Clear(screenRoot);
            UIKit.Clear(overlayRoot);
            dialogueOpen = false;
            ActiveBattle = null;
            CurrentScreen = name;
            RefreshChrome();
            return screenRoot;
        }

        // ------------------------------------------------------------------ networking helpers

        // Runs a server action with a busy guard (prevents double taps) and a retry overlay on failure.
        internal async Task<bool> Run(Func<Task> action)
        {
            if (IsBusy) return false;
            IsBusy = true;
            LastError = null;
            lastAction = action;
            try
            {
                await action();
                return true;
            }
            catch (Exception e)
            {
                LastError = CrownOfDynastiesClient.Describe(e);
                Debug.LogWarning($"[GameFlow] {LastError}\n{e}");
                ShowError(LastError);
                return false;
            }
            finally
            {
                IsBusy = false;
                RefreshChrome();
            }
        }

        public async Task RetryLastAction()
        {
            UIKit.Clear(overlayRoot);
            if (lastAction != null) await Run(lastAction);
        }

        private void ShowError(string message)
        {
            UIKit.Clear(overlayRoot);
            var dim = UIKit.Box(overlayRoot, "ErrorDim", new Color(0, 0, 0, 0.6f));
            UIKit.Stretch(dim.rectTransform);
            var panel = UIKit.Box(dim.transform, "ErrorPanel", UIKit.Panel);
            UIKit.Place(panel.rectTransform, Vector2.zero, new Vector2(900, 380));
            var t = UIKit.Label(panel.transform, message, 30, UIKit.Parchment);
            UIKit.Place(t.rectTransform, new Vector2(0, 60), new Vector2(820, 200));
            var retry = UIKit.Button(panel.transform, "Try again", () => _ = RetryLastAction());
            UIKit.Place(retry.GetComponent<RectTransform>(), new Vector2(-180, -120), new Vector2(320, 90));
            var close = UIKit.Button(panel.transform, "Close", () => UIKit.Clear(overlayRoot), UIKit.PanelLight);
            UIKit.Place(close.GetComponent<RectTransform>(), new Vector2(180, -120), new Vector2(320, 90));
        }

        // ------------------------------------------------------------------ boot and routing

        public async Task Boot()
        {
            ShowLoading("Connecting to server...");
            GetKingdomResponse res = null;
            bool ok = await Run(async () =>
            {
                await Net.SignInAsync();
                LoadingStep(0.45f, 0.8f, "Loading your Kingdom...");
                res = await Net.GetKingdomAsync();
                LoadingStep(0.85f, 0.95f, "Preparing the realm...");
            });
            if (!ok)
            {
                ShowConnect();
                return;
            }
            await FinishLoading();
            if (!res.initialized)
            {
                if (PlayerPrefs.GetInt(PrefIntroSeen, 0) == 1) await ShowNationSelect();
                else ShowIntro();
            }
            else
            {
                await Route();
            }
        }

        public async Task Route()
        {
            var o = Net.CurrentObjective;
            if (o == null)
            {
                await Net.GetKingdomAsync();
                o = Net.CurrentObjective;
            }
            switch (o != null ? o.screen : "kingdom")
            {
                case "siege": await OpenSiege(); break;
                case "city": ShowCity(); break;
                case "barracks": ShowBarracks(); break;
                case "practice": ShowPractice(); break;
                case "campaign": await OpenCampaign(); break;
                default: ShowKingdom(); break;
            }
        }


        private const string SplashArt = "Art/splash-loading";
        private LoadingBar loadingBar;

        // Splash: the painted Crown of Dynasties scene with a live loading bar along the bottom.
        private void ShowLoading(string text)
        {
            var root = NewScreen("loading", fullScreen: true);
            var background = UIKit.Box(root, "SplashBackground", new Color(0.05f, 0.04f, 0.03f));
            UIKit.Stretch(background.rectTransform);
            background.raycastTarget = false;

            var art = UIKit.Picture(root, SplashArt);
            art.gameObject.name = "SplashArt";
            UIKit.Stretch(art.rectTransform);
            if (art.texture != null)
            {
                var fit = art.gameObject.AddComponent<AspectRatioFitter>();
                fit.aspectMode = AspectRatioFitter.AspectMode.EnvelopeParent;
                fit.aspectRatio = art.texture.width / (float)art.texture.height;
                art.rectTransform.pivot = new Vector2(0.5f, 0.62f); // keep the logo in view on tall screens
            }

            // A soft dark band so the bar reads over the painting.
            var shade = UIKit.Box(root, "SplashShade", Color.white);
            shade.sprite = HudArt.WelcomePortraitFade;
            shade.color = new Color(0.03f, 0.02f, 0.01f, 0.85f);
            shade.raycastTarget = false;
            UIKit.Anchor(shade.rectTransform, Vector2.zero, new Vector2(1, 0), Vector2.zero, new Vector2(0, 300));

            var title = UIKit.Display(UIKit.Label(root, "LOADING...", 50, new Color(1f, 0.88f, 0.6f), TextAnchor.MiddleCenter, FontStyle.Bold));
            title.gameObject.name = "LoadingTitle";
            UIKit.Anchor(title.rectTransform, new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Vector2(-400, 158), new Vector2(400, 226));
            var titleOutline = title.gameObject.AddComponent<Outline>();
            titleOutline.effectColor = new Color(0.12f, 0.06f, 0.01f, 0.9f);
            titleOutline.effectDistance = new Vector2(2, -2);

            // Bar: gold-framed trough, gold fill, a glowing tip, and teal diamond caps.
            var bar = UIKit.Box(root, "LoadingBar", Color.white);
            HudArt.Dress(bar, HudArt.LoadingTrough);
            bar.raycastTarget = false;
            UIKit.Anchor(bar.rectTransform, new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Vector2(-470, 84), new Vector2(470, 138));
            var lane = UIKit.Rect(bar.transform, "Lane");
            UIKit.Stretch(lane, 14, 13, 14, 13);
            var fill = UIKit.Box(lane, "Fill", Color.white);
            fill.sprite = HudArt.LoadingFill;
            fill.type = Image.Type.Filled;
            fill.fillMethod = Image.FillMethod.Horizontal;
            fill.fillOrigin = 0;
            fill.fillAmount = 0;
            fill.raycastTarget = false;
            UIKit.Stretch(fill.rectTransform);
            var tip = UIKit.Box(lane, "Tip", new Color(1f, 0.92f, 0.6f, 0.9f));
            tip.sprite = HudArt.Glow;
            tip.raycastTarget = false;
            tip.rectTransform.sizeDelta = new Vector2(70, 70);
            for (int side = -1; side <= 1; side += 2)
            {
                var cap = UIKit.Box(bar.transform, side < 0 ? "CapLeft" : "CapRight", Color.white);
                cap.sprite = HudArt.DiamondCap(true);
                cap.raycastTarget = false;
                cap.rectTransform.anchorMin = cap.rectTransform.anchorMax = new Vector2(side < 0 ? 0 : 1, 0.5f);
                cap.rectTransform.sizeDelta = new Vector2(58, 58);
                cap.rectTransform.anchoredPosition = new Vector2(side * 6, 0);
            }
            var bottomCap = UIKit.Box(bar.transform, "CapBottom", Color.white);
            bottomCap.sprite = HudArt.DiamondCap(true);
            bottomCap.raycastTarget = false;
            bottomCap.rectTransform.anchorMin = bottomCap.rectTransform.anchorMax = new Vector2(0.5f, 0);
            bottomCap.rectTransform.sizeDelta = new Vector2(34, 34);
            bottomCap.rectTransform.anchoredPosition = new Vector2(0, -6);

            var percent = UIKit.Label(bar.transform, "0%", 20, new Color(1f, 0.95f, 0.85f), TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(percent.rectTransform);
            percent.gameObject.AddComponent<Outline>().effectColor = new Color(0, 0, 0, 0.85f);

            var version = UIKit.Label(root, "v" + Application.version, 20, new Color(0.95f, 0.88f, 0.72f), TextAnchor.MiddleLeft);
            UIKit.Anchor(version.rectTransform, new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Vector2(-460, 34), new Vector2(-160, 70));
            var status = UIKit.Label(root, text.ToUpperInvariant(), 20, new Color(0.95f, 0.88f, 0.72f), TextAnchor.MiddleRight);
            status.gameObject.name = "LoadingStatus";
            UIKit.Anchor(status.rectTransform, new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Vector2(-140, 34), new Vector2(460, 70));
            foreach (var t in new[] { version, status }) t.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.8f);

            loadingBar = bar.gameObject.AddComponent<LoadingBar>();
            loadingBar.Fill = fill;
            loadingBar.Tip = tip.rectTransform;
            loadingBar.Percent = percent;
            loadingBar.Status = status;
            loadingBar.Title = title;
            loadingBar.SetStep(0.08f, 0.35f, text);
        }

        // Moves the splash bar to a startup step (no-op once the splash is gone).
        private void LoadingStep(float target, float ceiling, string status)
        {
            if (loadingBar != null && CurrentScreen == "loading") loadingBar.SetStep(target, ceiling, status);
        }

        // Fills the bar and lets it reach 100% before the next screen replaces the splash.
        private async Task FinishLoading()
        {
            if (loadingBar == null || CurrentScreen != "loading") return;
            loadingBar.SetStep(1f, 1f, "Entering the Kingdom...");
            float until = Time.unscaledTime + 1.2f;
            while (loadingBar != null && !loadingBar.Done && Time.unscaledTime < until) await Task.Yield();
        }

        private void ShowConnect()
        {
            var root = NewScreen("connect");
            // Same painting as the splash, dimmed, under a framed panel.
            var art = UIKit.Picture(root, SplashArt);
            UIKit.Stretch(art.rectTransform);
            if (art.texture != null)
            {
                var fit = art.gameObject.AddComponent<AspectRatioFitter>();
                fit.aspectMode = AspectRatioFitter.AspectMode.EnvelopeParent;
                fit.aspectRatio = art.texture.width / (float)art.texture.height;
            }
            art.color = new Color(0.45f, 0.45f, 0.45f);
            var frame = UIKit.Box(root, "ConnectPanel", Color.white);
            HudArt.DressCourtPanel(frame);
            frame.raycastTarget = false;
            UIKit.Place(frame.rectTransform, new Vector2(0, 40), new Vector2(1500, 640));
            var title = UIKit.Display(UIKit.Label(root, "Cannot reach the server", 44, UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold));
            UIKit.Place(title.rectTransform, new Vector2(0, 260), new Vector2(1400, 70));
            var info = UIKit.Label(root, (LastError ?? "") + "\n\n" + (Net.IsOnlineBuild ? "Check your internet connection and try again." : "On a phone, enter the IP address of the computer running Nakama (same Wi-Fi)."), 26, UIKit.Parchment);
            UIKit.Place(info.rectTransform, new Vector2(0, 130), new Vector2(1300, 160));
            if (Net.IsOnlineBuild)
            {
                // Players cannot change the address of the online server.
                var again = UIKit.Button(root, "Try again", () => _ = Boot());
                UIKit.Place(again.GetComponent<RectTransform>(), new Vector2(0, -100), new Vector2(360, 96));
                return;
            }
            var input = CreateInput(root, Net.Host, new Vector2(-120, -20), new Vector2(560, 80));
            var portInput = CreateInput(root, Net.Port.ToString(), new Vector2(260, -20), new Vector2(180, 80));
            var go = UIKit.Button(root, "Connect", () =>
            {
                int.TryParse(portInput.text, out int port);
                Net.SetServer(input.text, port > 0 ? port : 7350);
                _ = Boot();
            });
            UIKit.Place(go.GetComponent<RectTransform>(), new Vector2(0, -170), new Vector2(360, 96));
        }

        private InputField CreateInput(Transform parent, string value, Vector2 center, Vector2 size)
        {
            var bg = UIKit.Box(parent, "Input", Color.white);
            UIKit.Place(bg.rectTransform, center, size);
            var text = UIKit.Label(bg.transform, "", 32, Color.black, TextAnchor.MiddleLeft);
            UIKit.Stretch(text.rectTransform, 16, 4, 16, 4);
            text.supportRichText = false;
            var field = bg.gameObject.AddComponent<InputField>();
            field.textComponent = text;
            field.text = value;
            return field;
        }

        // ------------------------------------------------------------------ intro

        private string NationFortressArt => Net.CurrentKingdom?.nation == "malaysia"
            ? "Art/melaka-reference-city" : "Art/melaka-city-interior";

        private const string FrontierGateArt = "Art/intro-frontier-gate";
        private const string IntroSoundPreference = "cod.introSound";

        private static readonly (string art, string subtitle, float seconds)[] IntroSlides =
        {
            ("Art/intro-crown-shatters", "The Crown of Ages held the realms together. Then it shattered.", 6f),
            ("Art/intro-realms-converge", "Five realms from different ages woke on the shores of one world.", 6.5f),
            (FrontierGateArt, "The townspeople are sheltering behind the gate. Successor, hold it.", 7f)
        };

        public void ShowIntro()
        {
            var root = NewScreen("intro", fullScreen: true);
            topBar.SetActive(false);
            StartIntroAudio(root);
            introRoutine = StartCoroutine(IntroSlidesRoutine(root));
            var controls = UIKit.Rect(root, "IntroControls");
            var safe = Screen.safeArea;
            UIKit.Anchor(controls, new Vector2(safe.xMin / Screen.width, safe.yMin / Screen.height),
                new Vector2(safe.xMax / Screen.width, safe.yMax / Screen.height), Vector2.zero, Vector2.zero);
            var skip = IntroButton(controls, "Skip", SkipIntro);
            UIKit.Anchor((RectTransform)skip.transform, Vector2.one, Vector2.one,
                new Vector2(-184, -90), new Vector2(-24, -22));
            var arrow = UIKit.Label(skip.transform, "›", 32, UIKit.Gold);
            UIKit.Anchor(arrow.rectTransform, new Vector2(.5f, 0), Vector2.one,
                new Vector2(12, 0), new Vector2(-8, 0));
            UIKit.Stretch(skip.GetComponentInChildren<Text>().rectTransform, 8, 0, 32, 0);

            if (introAudio != null)
            {
                Button sound = null;
                Image speaker = null;
                sound = IntroButton(controls, IntroAudioLabel(), () =>
                {
                    introAudio.mute = !introAudio.mute;
                    if (introEffects != null) introEffects.mute = introAudio.mute;
                    PlayerPrefs.SetInt(IntroSoundPreference, introAudio.mute ? 0 : 1);
                    PlayerPrefs.Save();
                    UIKit.SetButtonLabel(sound, IntroAudioLabel());
                    speaker.sprite = HudArt.IntroSpeaker(introAudio.mute);
                });
                UIKit.Anchor((RectTransform)sound.transform, Vector2.up, Vector2.up,
                    new Vector2(24, -90), new Vector2(222, -22));
                UIKit.Stretch(sound.GetComponentInChildren<Text>().rectTransform, 48, 0, 10, 0);
                speaker = UIKit.Box(sound.transform, "Speaker", UIKit.Gold);
                speaker.sprite = HudArt.IntroSpeaker(introAudio.mute);
                speaker.raycastTarget = false;
                var left = new Vector2(0, .5f);
                UIKit.Anchor(speaker.rectTransform, left, left, new Vector2(19, -14), new Vector2(47, 14));
            }
        }

        private static Button IntroButton(Transform parent, string label, Action action)
        {
            var button = UIKit.Button(parent, label, action, new Color(.055f, .08f, .13f, .91f), 26);
            button.GetComponentInChildren<Text>().color = UIKit.Parchment;
            var rim = button.gameObject.AddComponent<Outline>();
            rim.effectColor = new Color(.76f, .58f, .30f, .86f);
            rim.effectDistance = new Vector2(2, 2);
            rim.useGraphicAlpha = false;
            return button;
        }

        private string IntroAudioLabel() => introAudio.mute ? "Sound off" : "Sound on";

        private void StartIntroAudio(Transform parent)
        {
            var clip = Resources.Load<AudioClip>("Audio/shattered-crown-intro");
            if (clip == null) return;
            var sound = new GameObject("IntroSound");
            sound.transform.SetParent(parent, false);
            if (FindAnyObjectByType<AudioListener>() == null)
                introListener = sound.AddComponent<AudioListener>();
            introAudio = sound.AddComponent<AudioSource>();
            introAudio.playOnAwake = false;
            introAudio.spatialBlend = 0;
            introAudio.volume = Audio.Volume(GameAudio.Channel.Music);
            introAudio.mute = PlayerPrefs.GetInt(IntroSoundPreference, 1) == 0;
            introAudio.clip = clip;
            introAudio.Play();
        }

        private void StopIntroAudio()
        {
            if (introAudio != null) introAudio.Stop();
            if (introEffects != null) introEffects.Stop();
            introEffects = null;
            if (introListener != null) introListener.enabled = false;
            introAudio = null;
            introListener = null;
        }

        private IEnumerator IntroSlidesRoutine(Transform root)
        {
            var frame = UIKit.Rect(root, "Slides");
            UIKit.Stretch(frame);
            frame.gameObject.AddComponent<RectMask2D>();
            frame.SetAsFirstSibling();
            var artwork = UIKit.Rect(frame, "IntroArtwork");
            UIKit.Stretch(artwork);
            var glint = UIKit.Box(frame, "Fracture glow", Color.clear);
            glint.sprite = HudArt.Glow;
            glint.raycastTarget = false;
            UIKit.Anchor(glint.rectTransform, new Vector2(.15f, .36f), new Vector2(.87f, 1.08f),
                Vector2.zero, Vector2.zero);
            var shade = UIKit.Box(frame, "Subtitle fade", new Color(.018f, .028f, .045f, .96f));
            shade.sprite = HudArt.WelcomePortraitFade;
            shade.raycastTarget = false;
            var safe = Screen.safeArea;
            var safeBottom = safe.yMin / Screen.height;
            UIKit.Anchor(shade.rectTransform, Vector2.zero, new Vector2(1f, safeBottom),
                Vector2.zero, new Vector2(0, 240));

            var caption = UIKit.Rect(frame, "IntroCaption");
            UIKit.Anchor(caption, new Vector2(.13f, safeBottom), new Vector2(.87f, safeBottom),
                new Vector2(0, 26), new Vector2(0, 144));
            var captionFade = caption.gameObject.AddComponent<CanvasGroup>();
            var center = new Vector2(.5f, 1f);
            GoldLine(caption, center, -76, -10, 0);
            GoldLine(caption, center, 10, 76, 0);
            GoldDiamond(caption, Vector2.zero, 7, center);
            var text = UIKit.Label(caption, "", 36, UIKit.Parchment);
            text.resizeTextForBestFit = true;
            text.resizeTextMinSize = 28;
            text.resizeTextMaxSize = 36;
            text.verticalOverflow = VerticalWrapMode.Truncate;
            UIKit.Stretch(text.rectTransform, 0, 10, 0, 0);

            var fractureCue = Resources.Load<AudioClip>("Audio/crown-fracture");
            RawImage previous = null;
            for (int index = 0; index < IntroSlides.Length; index++)
            {
                var slide = IntroSlides[index];
                var picture = UIKit.Picture(artwork, slide.art);
                picture.rectTransform.pivot = new Vector2(.5f, 1f);
                FitStoryBackdrop(picture);
                var reveal = picture.gameObject.AddComponent<CanvasGroup>();
                reveal.alpha = 0;
                captionFade.alpha = 0;
                text.text = Loc.T(slide.subtitle);
                LocText.Remember(text, slide.subtitle);

                float transition = index == 1 ? .75f : .4f;
                bool fracturePlayed = false;
                for (float elapsed = 0; elapsed < slide.seconds; elapsed += Time.unscaledDeltaTime)
                {
                    if (index == 0 && !fracturePlayed && elapsed >= slide.seconds - .35f)
                    {
                        fracturePlayed = true;
                        if (introAudio != null && fractureCue != null)
                            PlayIntroFracture(fractureCue);
                    }

                    // Carry the crown's light through the dissolve into the wide shot.
                    float glowTime = index == 0 ? elapsed - slide.seconds : index == 1 ? elapsed : 1f;
                    float glow = Mathf.SmoothStep(0, .20f, 1f - Mathf.Abs(glowTime) / .58f);
                    glint.color = new Color(1f, .76f, .31f, glow);
                    reveal.alpha = Mathf.SmoothStep(0, 1, elapsed / transition);
                    if (previous != null && elapsed >= transition)
                    {
                        Destroy(previous.gameObject);
                        previous = null;
                    }

                    float captionIn = Mathf.Clamp01((elapsed - transition) / .24f);
                    float captionOut = Mathf.Clamp01((slide.seconds - elapsed) / .22f);
                    captionFade.alpha = captionIn * captionOut;
                    picture.rectTransform.localScale = Vector3.one * Mathf.Lerp(1f, 1.025f, elapsed / slide.seconds);
                    yield return null;
                }

                if (previous != null) Destroy(previous.gameObject);
                previous = picture;
            }
            introRoutine = null;
            SkipIntro();
        }

        private static void FitStoryBackdrop(RawImage picture)
        {
            UIKit.Stretch(picture.rectTransform);
            if (picture.texture == null) return;
            var fitter = picture.gameObject.AddComponent<AspectRatioFitter>();
            fitter.aspectMode = AspectRatioFitter.AspectMode.EnvelopeParent;
            fitter.aspectRatio = picture.texture.width / (float)picture.texture.height;
        }

        public void SkipIntro()
        {
            StopIntroAudio();
            PlayerPrefs.SetInt(PrefIntroSeen, 1);
            PlayerPrefs.Save();
            _ = ShowNationSelect();
        }

        // ------------------------------------------------------------------ nation select

        private static readonly (string id, string label, bool open)[] Nations =
        {
            ("indonesia", "Indonesia", true),
            ("malaysia", "Malaysia", true),
            // Package 20: every launch nation is open; China, Japan and Germany use the shared castle art for now.
            ("china", "China", true),
            ("japan", "Japan", true),
            ("germany", "Germany", true),
            // The last expansion: four more nations. They open when the server lists their free
            // starter hero (its release flag), and show "Coming soon" until then.
            ("thailand", "Thailand", false),
            ("vietnam", "Vietnam", false),
            ("turkey", "Turkey", false),
            ("britain", "Britain", false),
        };

        // Opens the cards of nations whose free starter the server listed.
        private static void OpenNationsWithStarters(IEnumerable<string> starterNations)
        {
            var open = new HashSet<string>(starterNations ?? new string[0]);
            for (int i = 0; i < Nations.Length; i++)
                if (open.Contains(Nations[i].id)) Nations[i].open = true;
        }

        public async Task ChooseNation(string nation)
        {
            bool chosen = await Run(async () =>
            {
                string castle = nation switch
                {
                    "indonesia" => "Majapahit Frontier",
                    "china" => "Great Wall Frontier",
                    "japan" => "Osaka Frontier",
                    "germany" => "Rhine Frontier",
                    "thailand" => "Sukhothai Frontier",
                    "vietnam" => "Thang Long Frontier",
                    "turkey" => "Bursa Frontier",
                    "britain" => "Camelot Frontier",
                    _ => "Melaka Frontier",
                };
                await Net.ChooseNationAsync(nation, castle);
                await Net.MarkIntroSeenAsync();
                await Net.GetKingdomAsync();
            });
            if (chosen && Net.CurrentKingdom != null) await Route();
        }

        private string Advisor => (Net.CurrentKingdom?.nation) switch
        {
            "malaysia" => "Tun Perak",
            "china" => "Li Si",
            "japan" => "Kuroda Kanbei",
            "germany" => "Hermann von Salza",
            "thailand" => "Pha Mueang",
            "vietnam" => "Nguyen Trai",
            "turkey" => "Sheikh Edebali",
            "britain" => "Merlin",
            _ => "Raden Wijaya",
        };

        // ------------------------------------------------------------------ dialogue

        private void ShowDialogue(DialogueLine[] lines, Action done, string storyArt = null)
        {
            dialogueLines = lines ?? new DialogueLine[0];
            dialogueIndex = 0;
            dialogueDone = done;
            dialogueOpen = true;
            UIKit.Clear(overlayRoot);
            dialogueView = DialogueView.Build(overlayRoot, storyArt, AdvanceDialogue, SkipDialogue);
            ShowDialogueLine();
        }

        private void ShowDialogueLine()
        {
            if (dialogueIndex >= dialogueLines.Length)
            {
                dialogueOpen = false;
                UIKit.Clear(overlayRoot);
                var done = dialogueDone;
                dialogueDone = null;
                done?.Invoke();
                return;
            }
            var line = dialogueLines[dialogueIndex];
            dialogueView.SetLine(line.speaker == "Advisor" ? Advisor : line.speaker, line.line, dialogueIndex, dialogueLines.Length);
        }

        public bool DialogueOpen => dialogueOpen;

        public void AdvanceDialogue()
        {
            if (!dialogueOpen) return;
            dialogueIndex++;
            ShowDialogueLine();
        }

        // Skip button: ends the conversation and carries on as if every line was read.
        public void SkipDialogue()
        {
            if (!dialogueOpen) return;
            dialogueIndex = dialogueLines.Length;
            ShowDialogueLine();
        }

        // ------------------------------------------------------------------ battles (Siege + Campaign)

        private BattleView OpenBattle(BattleStartResponse start, Action<BattleSimulation> finished, string siegeNation = null)
        {
            ActiveSession = start.session;
            var view = BattleView.Build(screenRoot, start.config, start.session.seed, siegeNation);
            view.gameObject.AddComponent<NoAutoStyle>(); // the battlefield draws its own art
            view.Audio = Audio;
            var audioButton = AddAudioButton(view.transform);
            UIKit.Anchor((RectTransform)audioButton.transform, Vector2.one, Vector2.one,
                new Vector2(-150, -184), new Vector2(-28, -132));
            bool modeBattle = start.config.mode == "daily" || start.config.mode == "endless";
            if (start.config.battleId != "ftue_siege")
            {
                // Campaign and Daily/Endless battles can be left; nothing is lost.
                var leave = modeBattle
                    ? UIKit.Button(view.transform, "Sieges", () => _ = OpenSiegeModes(), UIKit.PanelLight, 21)
                    : UIKit.Button(view.transform, "Kingdom", ShowKingdom, UIKit.PanelLight, 21);
                leave.gameObject.name = "LeaveBattle";
                HudArt.Dress(leave.image, HudArt.ButtonBlue);
                HudArt.OutlineLabel(leave);
                UIKit.Anchor((RectTransform)leave.transform, Vector2.one, Vector2.one,
                    new Vector2(-150, -244), new Vector2(-28, -192));
            }
            if (AddChatButton(view.transform, view) is Button chat)
                UIKit.Anchor((RectTransform)chat.transform, Vector2.zero, Vector2.zero,
                    new Vector2(24, 166), new Vector2(162, 262)); // bottom-left, above the command bar (§22.2)
            view.SpeedMultiplier = BattleSpeed;
            view.OnFinished = finished;
            ActiveBattle = view;
            return view;
        }

        public async Task OpenSiege(bool showBriefing = true)
        {
            NewScreen("siege", fullScreen: true);
            BattleStartResponse start = null;
            if (!await Run(async () => { start = await Net.StartSiegeAsync(); })) return;
            OpenBattle(start, sim => _ = FinishSiege(sim), Net.CurrentKingdom?.nation);
            if (!showBriefing) return;
            bool melaka = Net.CurrentKingdom?.nation == "malaysia";
            ShowDialogue(new[]
            {
                new DialogueLine
                {
                    speaker = melaka ? "Parameswara" : "Pattimura",
                    line = melaka ? "The people of Melaka are sheltering here. We must hold the gate."
                                  : "Our families are behind this gate. Hold it until they reach safety."
                }
            }, null, NationFortressArt);
            StartCoroutine(EndSiegeIntro(dialogueView));
        }

        private IEnumerator EndSiegeIntro(DialogueView opening)
        {
            yield return new WaitForSecondsRealtime(8f);
            if (CurrentScreen == "siege" && DialogueOpen && dialogueView == opening) SkipDialogue();
        }

        private async Task FinishSiege(BattleSimulation sim)
        {
            string requestId = CrownOfDynastiesClient.NewRequestId();
            var report = sim.BuildReport(ActiveSession.sessionId, requestId);
            SiegeFinishResponse res = null;
            bool ok = await Run(async () => { res = await Net.FinishSiegeAsync(report); });
            if (!ok) return; // error overlay offers "Try again" with the same requestId
            LastSiegeResult = res;
            CurrentScreen = res.victory ? "siege_victory" : "siege_defeat";

            string body;
            if (res.victory)
            {
                body = res.reward != null
                    ? $"The Warlord falls and the gate holds!\n\nReward: +{res.reward.timber} Timber, +{res.reward.food} Food\nSpend it to rebuild your Castle."
                    : "Victory! (The opening reward was already claimed.)";
            }
            else
            {
                body = $"{sim.DefeatReason}\n\nPosition your hero, build towers with battle gold and aim the Ultimate at groups of enemies.";
            }
            int stars = res.victory ? Mathf.Max(1, sim.Stars) : 0;
            if (res.victory)
            {
                string need = stars == 3 ? "A flawless defence!"
                    : stars == 2 ? "For 3 stars: keep the gate above 70% and both Gate Guards alive."
                    : "For more stars: keep the gate above 35%. Towers help.";
                body += $"\n\n{need}";
            }
            ShowResults(res.victory ? "Victory" : "Defeat", body, res.victory ? "Rebuild the Castle" : "Retry the Siege",
                res.victory ? (Action)(() => _ = Route()) : () => _ = OpenSiege(showBriefing: false), null, null,
                res.victory ? panel => ShowStars(panel, stars) : (Action<Transform>)null);
        }

        // Three stars under the result title; earned ones pop in one after another.
        private void ShowStars(Transform panel, int stars)
        {
            for (int i = 0; i < 3; i++)
            {
                var star = HudArt.IconImage(panel, "star", new Vector2((i - 1) * 120, 190 + (i == 1 ? 14 : 0)), i == 1 ? 112 : 92, new Vector2(0.5f, 0.5f));
                star.gameObject.name = i < stars ? "StarEarned" : "StarEmpty";
                star.color = i < stars ? Color.white : new Color(0.2f, 0.2f, 0.22f, 0.9f);
                if (i < stars) StartCoroutine(PopStar(star.rectTransform, 0.25f + i * 0.3f));
            }
        }

        private static IEnumerator PopStar(RectTransform star, float delay)
        {
            star.localScale = Vector3.zero;
            yield return new WaitForSecondsRealtime(delay);
            for (float t = 0; t < 1f; t += Time.unscaledDeltaTime / 0.3f)
            {
                if (star == null) yield break;
                float s = t < 0.6f ? Mathf.Lerp(0f, 1.3f, t / 0.6f) : Mathf.Lerp(1.3f, 1f, (t - 0.6f) / 0.4f);
                star.localScale = Vector3.one * s;
                yield return null;
            }
            if (star != null) star.localScale = Vector3.one;
        }

        private void ShowResults(string title, string body, string primary, Action primaryAction, string secondary = null, Action secondaryAction = null, Action<Transform> extra = null)
        {
            UIKit.Clear(overlayRoot);
            var dim = UIKit.Box(overlayRoot, "ResultDim", new Color(0, 0, 0, 0.65f));
            UIKit.Stretch(dim.rectTransform);
            var panel = UIKit.Box(dim.transform, "ResultPanel", Color.white);
            HudArt.DressCourtPanel(panel);
            UIKit.Place(panel.rectTransform, Vector2.zero, new Vector2(1100, 720));
            bool defeat = title == "Defeat";
            // Title on a banner straddling the panel's top edge: navy with laurels for a win,
            // a crimson plate for a defeat (as in the battle-and-results mockup).
            var banner = UIKit.Box(panel.transform, "ResultBanner", Color.white);
            HudArt.Dress(banner, defeat ? HudArt.TitlePlate : HudArt.TitleBanner);
            banner.raycastTarget = false;
            UIKit.Place(banner.rectTransform, new Vector2(0, 340), new Vector2(defeat ? 560 : 620, 112));
            if (title == "Victory")
                for (int side = -1; side <= 1; side += 2)
                {
                    var laurel = UIKit.Box(panel.transform, "Laurel", HudArt.GoldRim);
                    laurel.sprite = HudArt.Laurel;
                    laurel.raycastTarget = false;
                    UIKit.Place(laurel.rectTransform, new Vector2(side * 380, 340), new Vector2(130, 130));
                    laurel.rectTransform.localScale = new Vector3(side < 0 ? 1 : -1, 1, 1);
                }
            var t = UIKit.Display(UIKit.Label(banner.transform, title, 60, defeat ? new Color(1f, .86f, .8f) : new Color(1f, .86f, .5f), TextAnchor.MiddleCenter, FontStyle.Bold));
            t.resizeTextForBestFit = true;
            t.resizeTextMinSize = 30;
            t.resizeTextMaxSize = 60;
            UIKit.Stretch(t.rectTransform, 60, 10, 60, 10);
            var titleOutline = t.gameObject.AddComponent<Outline>();
            titleOutline.effectColor = new Color(0, 0, 0, .85f);
            titleOutline.effectDistance = new Vector2(2, -2);

            var card = UIKit.Box(panel.transform, "ResultBody", Color.white);
            HudArt.Dress(card, HudArt.RowCard);
            card.raycastTarget = false;
            UIKit.Place(card.rectTransform, new Vector2(0, extra != null ? 10 : 50), new Vector2(920, extra != null ? 250 : 330));
            var b = UIKit.Label(card.transform, body, 30, UIKit.Parchment);
            b.resizeTextForBestFit = true;
            b.resizeTextMinSize = 18;
            b.resizeTextMaxSize = 30;
            UIKit.Stretch(b.rectTransform, 30, 18, 30, 18);
            extra?.Invoke(panel.transform);
            var p = UIKit.Button(panel.transform, primary, primaryAction);
            HudArt.Dress(p.image, HudArt.ButtonGreen);
            HudArt.OutlineLabel(p);
            UIKit.Place(p.GetComponent<RectTransform>(), new Vector2(secondary != null ? 230 : 0, -270), new Vector2(420, 96));
            if (secondary != null)
            {
                var s = UIKit.Button(panel.transform, secondary, secondaryAction, UIKit.PanelLight);
                HudArt.Dress(s.image, HudArt.ButtonBlue);
                HudArt.OutlineLabel(s);
                UIKit.Place(s.GetComponent<RectTransform>(), new Vector2(-230, -270), new Vector2(420, 96));
            }
        }

        // ------------------------------------------------------------------ city rebuild

        public string CurrentRebuildStep
        {
            get
            {
                var o = Net.CurrentObjective;
                if (o == null || !o.id.StartsWith("rebuild_")) return null;
                return o.id.Substring("rebuild_".Length);
            }
        }

        public void ShowCity()
        {
            var root = NewScreen("city");
            BuildOnboardingCastle(root, false);
        }

        private void BuildOnboardingCastle(Transform root, bool training)
        {
            bool malaysia = Net.CurrentKingdom?.nation == "malaysia";
            var art = UIKit.Picture(root, NationFortressArt);
            UIKit.Stretch(art.rectTransform);
            art.color = new Color(.86f, .86f, .86f);
            var frame = HudArt.Frame;
            int current = training ? RebuildSteps.Length : Array.FindIndex(RebuildSteps, step => step.id == CurrentRebuildStep);
            if (current < 0) current = RebuildSteps.Length;

            var plots = new (string label, string icon, Vector2 indonesia, Vector2 melaka, int step)[]
            {
                ("Castle", "city", new(.50f, .68f), new(.43f, .62f), 0),
                ("Wall", "tower", new(.63f, .30f), new(.16f, .33f), 0),
                ("Farm", "wheat", new(.77f, .71f), new(.86f, .68f), 1),
                ("Lumber Mill", "timber", new(.17f, .34f), new(.36f, .32f), 2),
                ("Barracks", "swords", new(.26f, .49f), new(.23f, .46f), 3)
            };
            foreach (var plot in plots)
            {
                bool active = training ? plot.step == 3 : plot.step == current;
                bool repaired = plot.step < current;
                var at = malaysia ? plot.melaka : plot.indonesia;
                string caption = plot.label + (active ? training ? " · Train" : " · Repair" : repaired ? "  ✓" : "");
                var marker = UIKit.Button(root, caption, () =>
                {
                    if (training) StartFirstTrainingIfAvailable();
                    else _ = DoRebuildStep();
                }, Color.white, 23);
                marker.name = "CastlePlot_" + plot.icon;
                UIKit.Anchor((RectTransform)marker.transform, at, at, new Vector2(-126, -30), new Vector2(126, 30));
                HudArt.Dress(marker.GetComponent<Image>(), active ? HudArt.ButtonCrimson : frame);
                marker.interactable = active && (training ? CanTrainFirstBatch :
                    Net.CurrentKingdom?.resources.timber >= RebuildSteps[current].timber);
                if (!active)
                    marker.GetComponent<Image>().raycastTarget = false;
                HudArt.IconImage(marker.transform, plot.icon, new Vector2(27, 0), 35);
                var label = marker.GetComponentInChildren<Text>();
                UIKit.Stretch(label.rectTransform, 48, 0, 8, 0);
            }

            var dock = UIKit.Box(root, "CastleActionDock", Color.white);
            HudArt.Dress(dock, frame);
            UIKit.Anchor(dock.rectTransform, Vector2.zero, Vector2.right,
                new Vector2(30, 21), new Vector2(-30, 159));
            var title = UIKit.Display(UIKit.Label(dock.transform, training ? "Barracks" : "Restore the fortress",
                31, UIKit.Gold, TextAnchor.MiddleLeft, FontStyle.Bold));
            UIKit.Anchor(title.rectTransform, Vector2.zero, Vector2.up, new Vector2(30, 68), new Vector2(540, -12));
            var detail = UIKit.Label(dock.transform, "", 23, UIKit.Parchment, TextAnchor.MiddleLeft);
            UIKit.Anchor(detail.rectTransform, Vector2.zero, Vector2.right, new Vector2(30, 16), new Vector2(-545, 68));

            if (training)
            {
                detail.name = "TrainingStatus";
                detail.text = "Train 10 Infantry, 10 Ranged, and 10 Cavalry.";
                if (CanTrainFirstBatch)
                    AddCastleAction(dock.transform, "Train first troops · 100 Food", StartFirstTrainingIfAvailable);
            }
            else if (current < RebuildSteps.Length)
            {
                var step = RebuildSteps[current];
                detail.text = $"Repair {current + 1} of {RebuildSteps.Length}   ·   {(Net.CurrentKingdom?.resources.timber ?? 0):N0} Timber available";
                var action = AddCastleAction(dock.transform, $"{step.label} · {step.timber} Timber", () => _ = DoRebuildStep());
                action.interactable = Net.CurrentKingdom?.resources.timber >= step.timber;
            }
        }

        private Button AddCastleAction(Transform dock, string label, Action action)
        {
            var button = UIKit.Button(dock, label, action, Color.white, 26);
            HudArt.DressButton(button, true);
            UIKit.Anchor((RectTransform)button.transform, Vector2.right, Vector2.one,
                new Vector2(-513, 29), new Vector2(-25, -29));
            return button;
        }

        private bool CanTrainFirstBatch => Net.CurrentObjective?.id == "first_training"
            && Net.CurrentKingdom != null && Net.CurrentKingdom.trainingQueue?.firstBatch != true
            && Net.CurrentKingdom.resources.food >= 100;

        private void StartFirstTrainingIfAvailable()
        {
            if (CanTrainFirstBatch) _ = TrainFirstBatch();
        }

        public async Task DoRebuildStep()
        {
            string step = CurrentRebuildStep;
            if (step == null) return;
            string requestId = CrownOfDynastiesClient.NewRequestId();
            if (await Run(async () => { await Net.RebuildStepAsync(step, requestId); }))
            {
                await Route();
            }
        }

        // ------------------------------------------------------------------ barracks / first troops

        public void ShowBarracks()
        {
            var root = NewScreen("barracks");
            BuildOnboardingCastle(root, true);
        }

        public async Task TrainFirstBatch()
        {
            string requestId = CrownOfDynastiesClient.NewRequestId();
            if (await Run(async () => { await Net.TrainFirstBatchAsync(requestId); }))
            {
                ShowBarracks();
            }
        }

        private void Update()
        {
            if (CurrentScreen == "nation_select" && welcomeLayout != null)
            {
                FitWelcomeLayout();
                AnimateWelcome();
            }
            if (CurrentScreen == "barracks" && Net.CurrentKingdom != null && Net.CurrentKingdom.trainingQueue != null && Net.CurrentKingdom.trainingQueue.firstBatch)
            {
                long remaining = Net.CurrentKingdom.trainingQueue.finishAt - DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                var status = screenRoot.Find("CastleActionDock/TrainingStatus")?.GetComponent<Text>();
                if (status != null) status.text = remaining > 0 ? $"Training... {remaining}s" : "Troops arriving...";
                pollTimer -= Time.unscaledDeltaTime;
                if (remaining <= 0 && pollTimer <= 0f && !IsBusy)
                {
                    pollTimer = 1f;
                    _ = PollTraining();
                }
            }
        }

        private async Task PollTraining()
        {
            if (await Run(async () => { await Net.GetKingdomAsync(); }))
            {
                if (Net.CurrentKingdom.trainingQueue?.firstBatch != true) await Route();
            }
        }

        // Timers keep running while the app is closed; refresh when it comes back.
        private void OnApplicationPause(bool paused)
        {
            if (!paused && Net != null && Net.CurrentKingdom != null && (CurrentScreen == "barracks" || CurrentScreen == "city" || CurrentScreen == "kingdom"))
            {
                _ = ResumeAfterPause();
            }
        }

        private async Task ResumeAfterPause()
        {
            if (await Run(async () => { await Net.GetKingdomAsync(); })) await Route();
        }

        // ------------------------------------------------------------------ counter practice

        public void ShowPractice()
        {
            var root = NewScreen("practice");
            PracticeRound = 0;
            StyledBackdrop(root, NationFortressArt, 0.3f);
            StyledTitle(root, "Practice: troop counters");
            var info = UIKit.Label(root, "Loaned squads only. No city troops or resources are used.", 22, new Color(0.8f, 0.84f, 0.8f));
            var irt = info.rectTransform;
            TopCentre(irt, new Vector2(0, -112), new Vector2(1200, 34));
            BuildPracticeRound(root);
        }

        private readonly System.Collections.Generic.Dictionary<string, Image> practiceCards = new System.Collections.Generic.Dictionary<string, Image>();

        private void BuildPracticeRound(Transform root)
        {
            var area = root.Find("PracticeArea");
            if (area != null) Destroy(area.gameObject);
            practiceCards.Clear();
            var rt = UIKit.Rect(root, "PracticeArea");
            UIKit.Stretch(rt);
            string enemy = CounterPractice.Rounds[PracticeRound];
            int rounds = CounterPractice.Rounds.Length;

            // Enemy card: red frame, round pips, the attacking squad.
            var foe = StyledCard(rt, "EnemyCard", new Vector2(0, 210), new Vector2(560, 170));
            foe.color = new Color(1f, 0.7f, 0.68f);
            HudArt.IconImage(foe.transform, TroopIcon(enemy), new Vector2(90, 0), 104, new Vector2(0, 0.5f));
            var foeText = UIKit.Label(foe.transform, $"<size=17>{UITheme.ErrorTag}ROUND {PracticeRound + 1} OF {rounds}  ·  ENEMY SQUAD</color></size>\n<size=40><b>{CounterPractice.Title(enemy)}</b></size>", 24, Color.white, TextAnchor.MiddleLeft);
            UIKit.Stretch(foeText.rectTransform, 170, 10, 20, 10);
            for (int i = 0; i < rounds; i++)
            {
                var pip = UIKit.Dot(foe.transform, "Pip", i < PracticeRound ? UIKit.Good : i == PracticeRound ? HudArt.GoldRim : new Color(1, 1, 1, 0.25f), 14);
                pip.rectTransform.anchorMin = pip.rectTransform.anchorMax = new Vector2(1, 1);
                pip.rectTransform.anchoredPosition = new Vector2(-30 - (rounds - 1 - i) * 22, -26);
            }

            var prompt = UIKit.Label(rt, "Which squad do you send?", 28, UIKit.Parchment, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Place(prompt.rectTransform, new Vector2(0, 88), new Vector2(1200, 44));
            var result = UIKit.Label(rt, "", 30, UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold);
            result.name = "PracticeResult";
            UIKit.Place(result.rectTransform, new Vector2(0, -300), new Vector2(1500, 56));
            result.gameObject.AddComponent<Outline>().effectColor = new Color(0, 0, 0, 0.8f);
            for (int i = 0; i < CounterPractice.Types.Length; i++)
            {
                string type = CounterPractice.Types[i];
                string beats = Array.Find(CounterPractice.Types, e => CounterPractice.CounterOf(e) == type);
                var card = StyledCard(rt, "Choice_" + type, new Vector2(-380 + i * 380, -100), new Vector2(320, 250));
                var btn = card.gameObject.AddComponent<Button>();
                btn.targetGraphic = card;
                btn.onClick.AddListener(() => PracticeChoose(type));
                var plate = UIKit.Dot(card.transform, "IconPlate", new Color(0.06f, 0.07f, 0.1f, 0.9f), 112);
                plate.rectTransform.anchoredPosition = new Vector2(0, 48);
                plate.raycastTarget = false;
                HudArt.IconImage(card.transform, TroopIcon(type), new Vector2(0, 48), 92, new Vector2(0.5f, 0.5f)).raycastTarget = false;
                var n = UIKit.Label(card.transform, CounterPractice.Title(type), 32, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(n.rectTransform, new Vector2(0, -40), new Vector2(300, 44));
                n.raycastTarget = false;
                if (beats != null)
                {
                    var hint = UIKit.Label(card.transform, $"Strong against {CounterPractice.Title(beats)}", 19, UIKit.Muted);
                    UIKit.Place(hint.rectTransform, new Vector2(0, -88), new Vector2(300, 30));
                    hint.raycastTarget = false;
                }
                practiceCards[type] = card;
            }
        }

        public bool PracticeChoose(string type)
        {
            if (CurrentScreen != "practice" || PracticeRound >= CounterPractice.Rounds.Length) return false;
            string enemy = CounterPractice.Rounds[PracticeRound];
            int outcome = CounterPractice.Resolve(type, enemy);
            var result = screenRoot.Find("PracticeArea/PracticeResult")?.GetComponent<Text>();
            if (result != null)
            {
                result.text = CounterPractice.Explain(type, enemy);
                result.color = outcome > 0 ? UIKit.Good : UIKit.Bad;
            }
            if (practiceCards.TryGetValue(type, out var chosen) && chosen != null)
            {
                var o = chosen.GetComponent<Outline>() ?? chosen.gameObject.AddComponent<Outline>();
                o.effectColor = outcome > 0 ? new Color(0.45f, 0.9f, 0.45f) : new Color(1f, 0.35f, 0.3f);
                o.effectDistance = new Vector2(4, -4);
            }
            if (outcome <= 0) return false;
            PracticeRound++;
            if (PracticeRound >= CounterPractice.Rounds.Length)
            {
                _ = FinishPractice();
            }
            else
            {
                StartCoroutine(NextPracticeRoundSoon());
            }
            return true;
        }

        private IEnumerator NextPracticeRoundSoon()
        {
            yield return new WaitForSeconds(0.8f);
            if (CurrentScreen == "practice") BuildPracticeRound(screenRoot);
        }

        private async Task FinishPractice()
        {
            if (await Run(async () => { await Net.CompletePracticeAsync(); }))
            {
                ShowResults("Practice complete", "Infantry beats Ranged.\nRanged beats Cavalry.\nCavalry beats Infantry.\n\nYour garrison is unchanged. Campaign Chapter 1 is open.",
                    "Open Chapter 1", () => _ = Route());
                CurrentScreen = "practice_done";
            }
        }

        // ------------------------------------------------------------------ campaign chapter 1

        // With no stage given: Chapter 1 opens straight into its briefing until it is cleared;
        // after that the Campaign menu shows the chapter's stage list.
        public async Task OpenCampaign(string stageId = null)
        {
            if (string.IsNullOrEmpty(stageId))
            {
                NewScreen("campaign_loading", fullScreen: true);
                CampaignListResponse list = null;
                try { list = await Net.CampaignListAsync(); }
                catch (Exception e) { Debug.LogWarning($"[GameFlow] campaign_list: {e.Message}"); }
                if (CurrentScreen != "campaign_loading") return;
                CampaignStages = list != null ? list.stages : null;
                if (CampaignStages != null && CampaignStages.Length > 1 && CampaignStages[0].firstClear)
                {
                    ShowCampaignSelect();
                    return;
                }
            }
            NewScreen("campaign_briefing", fullScreen: true);
            BattleStartResponse start = null;
            if (!await Run(async () => { start = await Net.StartCampaignAsync(stageId); })) return;
            if (CurrentScreen != "campaign_briefing") return;

            ShowDialogue(start.config.dialogue, () => ShowCampaignObjectives(start));
        }

        private void ShowCampaignObjectives(BattleStartResponse start)
        {
            var root = screenRoot;
            UIKit.Clear(root);
            CurrentScreen = "campaign_objectives";
            var brief = UIKit.Box(root, "CampaignBriefingFrame", Color.white);
            HudArt.DressCourtPanel(brief);
            UIKit.Place(brief.rectTransform, Vector2.zero, new Vector2(1600, 884));
            brief.raycastTarget = false;
            var c = start.config;
            var title = UIKit.Label(root, c.title, 48, UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Place(title.rectTransform, new Vector2(0, 380), new Vector2(1500, 70));
            var loc = UIKit.Label(root, c.location, 28, UIKit.Muted);
            UIKit.Place(loc.rectTransform, new Vector2(0, 320), new Vector2(1500, 40));
            bool dossier = start.progress != null && start.progress.dossier;
            bool cleared = start.progress != null && start.progress.firstClear;
            var stage = StageView(c.battleId);
            bool chapter1 = stage == null || stage.chapter == 1;
            string rewardLine = cleared
                ? (chapter1 ? "First-clear rewards already earned. Replays can still earn the Heritage Dossier." : $"First-clear rewards already earned. Replays give {RewardLine(stage.replayReward)} and a chance at more stars.")
                : $"First clear: {(stage != null ? RewardLine(stage.reward) : "+100 Hero EXP and +50 Timber")}.";
            string text = $"<b>Win:</b> {c.winText}\n<b>Lose:</b> {c.loseText}\n<b>Bonus:</b> {c.bonusText}{(dossier ? "  (earned)" : "")}\n\n" + rewardLine +
                          (c.towers != null && c.towers.Length > 0
                              ? "\n\nTap a stone pad to build Archer or Cannon towers with battle gold. Aim the Ultimate when it is ready."
                              : "\n\nBasic attacks are automatic. You control the hero's position and when and where to aim the Ultimate.");
            var obj = UIKit.Label(root, text, 30, UIKit.Parchment, TextAnchor.UpperLeft);
            UIKit.Place(obj.rectTransform, new Vector2(0, 40), new Vector2(1300, 460));
            var go = UIKit.Button(root, "Choose formation", () => StartCampaignBattle(start), Color.white);
            HudArt.Dress(go.image, HudArt.CourtAction);
            UIKit.Place(go.GetComponent<RectTransform>(), new Vector2(0, -330), new Vector2(520, 110));
        }

        public void StartCampaignBattle(BattleStartResponse start)
        {
            NewScreen("campaign", fullScreen: true);
            OpenBattle(start, sim => _ = FinishCampaign(sim));
        }

        public void ContinueCampaignBriefing()
        {
            if (CurrentScreen != "campaign_objectives") return;
            var btn = screenRoot.GetComponentInChildren<Button>();
            btn?.onClick.Invoke();
        }

        private async Task FinishCampaign(BattleSimulation sim)
        {
            string requestId = CrownOfDynastiesClient.NewRequestId();
            var report = sim.BuildReport(ActiveSession.sessionId, requestId);
            CampaignFinishResponse res = null;
            if (!await Run(async () => { res = await Net.FinishCampaignAsync(report); })) return;
            LastCampaignResult = res;
            CurrentScreen = res.victory ? "campaign_victory" : "campaign_defeat";

            if (!res.victory)
            {
                string stageId = res.stageId;
                ShowResults("Defeat", $"{sim.DefeatReason}\n\nNo city troops were lost. " +
                    (sim.HasTowers ? "Build towers early on the busiest road and upgrade them before the boss wave." : "Try a different position or aim the Ultimate at enemies near your allies."),
                    "Retry", () => _ = OpenCampaign(stageId), "Kingdom", ShowKingdom);
                return;
            }
            if (res.stages != null) CampaignStages = res.stages;

            var r = res.rewards;
            var lines = new List<string>();
            var played = StageView(res.stageId);
            bool chapterStage = played != null && played.chapter > 1;
            if (r.heroExp > 0) lines.Add($"+{r.heroExp} Hero EXP");
            if (r.timber > 0) lines.Add($"+{r.timber:N0} Timber");
            if (r.food > 0) lines.Add($"+{r.food:N0} Food");
            if (r.gold > 0) lines.Add($"+{r.gold:N0} Gold");
            if (r.heritageDossier) lines.Add("Heritage Dossier earned! A new codex entry is open in your Kingdom.");
            if (lines.Count == 0) lines.Add(res.progress != null && res.progress.dossier ? "Stage replayed. All rewards for this stage are earned." : "Stage replayed. Keep the allied guard alive to earn the Heritage Dossier.");
            string body = string.Join("\n", lines);
            string replayId = res.stageId;
            var next = NextStage(res.stageId);
            string primary = next != null ? "Next stage" : "Continue";
            Action primaryAction = next != null ? (Action)(() => _ = OpenCampaign(next.id)) : ShowKingdom;
            int stars = res.stars;

            // The way back to the castle is always offered; replays are on the Campaign map.
            ShowResults("Victory", body, primary, primaryAction, next != null ? "Kingdom" : "Replay stage", next != null ? (Action)ShowKingdom : () => _ = OpenCampaign(replayId), panel =>
            {
                if (chapterStage && stars > 0) ShowStars(panel, stars);
                if (res.heroProgress == null) return;
                var hp = res.heroProgress;
                var bar = UIKit.ProgressBar(panel, UIKit.Gold, $"Lv.{hp.level}  EXP {hp.exp}/{hp.expToNext}", 24);
                UIKit.Place(bar.Root, new Vector2(0, -120), new Vector2(760, 44));
                bar.Set(hp.expToNext > 0 ? (float)hp.exp / hp.expToNext : 1f);
            });
        }

        // ------------------------------------------------------------------ kingdom (end of Milestone A)

        internal static string HeroName(string heroId)
        {
            switch (heroId)
            {
                case "id_pattimura": return "Pattimura";
                case "my_parameswara": return "Parameswara";
                default: return heroId;
            }
        }

        internal static string CodexEntry(string stageId)
        {
            switch (stageId)
            {
                case "c1_id_palapa_oath":
                    return "<b>The Palapa Oath</b> — Gajah Mada, chief minister of Majapahit, is remembered for the Sumpah Palapa: a vow, recorded in the Pararaton chronicle, to forgo palapa until the archipelago was united (c. 1336).";
                case "c1_my_defense_of_melaka":
                    return "<b>The Harbor of Melaka</b> — Parameswara founded Melaka around 1400. Its sheltered harbor on the Strait of Malacca grew into one of the great trading ports of Southeast Asia.";
                default:
                    return stageId;
            }
        }

        public void ShowKingdom()
        {
            var root = NewScreen("kingdom", fullScreen: true);
            if (Net.CurrentKingdom == null) return;
            Kingdom = Map.KingdomScreen.Build(root, this);
        }
    }
}
