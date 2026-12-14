using CrownOfDynasties.Game;
using System;
using System.Collections.Generic;
using CrownOfDynasties.Core;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace CrownOfDynasties.Battle
{
    // Renders a BattleSimulation inside a UI rect and turns touches into commands:
    //  - before the battle: tap a defense point to place the hero, then Start;
    //  - during the battle: tap the Ultimate button, then press on the field to aim (a preview
    //    follows your finger) and release to cast; tap a free defense point to move the hero.
    public class BattleView : MonoBehaviour, IPointerDownHandler, IDragHandler, IPointerUpHandler
    {
        public BattleSimulation Sim { get; private set; }
        public Action<BattleSimulation> OnFinished;
        public float SpeedMultiplier = 1f;
        public bool Paused; // while the Guild chat is open over the battle
        public GameAudio Audio { get; set; }

        private Text voiceCaption;
        private GameObject voiceCaptionPanel;
        private float voiceCaptionUntil;
        private int announcedWave;
        private bool ultimateWasReady;
        private bool playedUltimateVoice;

        private RectTransform field;
        private BattleConfig config;
        private int selectedHero;
        private bool aiming;
        private bool finishedRaised;
        private Vector2 aimPoint;
        private bool aimVisible;

        private Image gateImage;
        private UIKit.Bar gateBar;
        private Text waveText;
        private Text timeText;
        private Text hintText;
        private bool showFirstUltimateHint;
        private bool ultimateFeedback;
        private bool choseDefensePoint;
        private BattleActors actors;
        private readonly List<BattleActors.Actor> heroModels = new();
        private readonly List<BattleActors.Actor> allyModels = new();
        private readonly Dictionary<int, BattleActors.Actor> enemyModels = new();
        private Button startButton;
        private Button ultimateButton;
        private Button heroSwitchButton;
        private Image ultimateFill;
        private UltimateEffect aimCircle;
        private UltimateEffect aimLine;
        private readonly List<Vector2> aimTargets = new();

        private readonly Dictionary<string, Image> pointMarkers = new Dictionary<string, Image>();
        private readonly List<Image> heroDots = new List<Image>();
        private readonly List<RectTransform> heroLabels = new();
        private readonly List<RawImage> heroFaces = new List<RawImage>();
        private readonly List<Image> allyDots = new List<Image>();
        private readonly List<UIKit.Bar> allyBars = new List<UIKit.Bar>();
        private readonly Dictionary<int, Image> enemyDots = new Dictionary<int, Image>();
        private readonly Dictionary<int, UIKit.Bar> enemyBars = new Dictionary<int, UIKit.Bar>();
        private UIKit.Bar bossBar;
        private int castsShown;

        // Combat effects: projectiles, hit bursts, damage numbers and death puffs. Each runs its
        // own step function over its lifetime and is destroyed at the end.
        private sealed class Fx
        {
            public GameObject Go;
            public float Start, Duration;
            public Action<float> Step;
        }
        private readonly List<Fx> effects = new List<Fx>();
        private readonly Dictionary<int, float> nextSpark = new Dictionary<int, float>();
        private readonly List<float> lastAllyHp = new List<float>();
        private int hitsShown;
        private Text goldText;
        private Button speedButton;
        private bool fastForward;
        private readonly List<(Image token, Text level, int shownLevel)> towerViews = new List<(Image, Text, int)>();
        private RectTransform pointMenu;
        private string pointMenuId;
        private readonly List<(Button button, int cost)> menuCosts = new List<(Button, int)>();
        private float lastGateHp = -1f;
        private float gateShakeUntil;
        private Vector2 gateHome;

        private const float MinY = -3.6f;
        private const float MaxY = 3.6f;
        private const float MinX = -1.2f;

        public static BattleView Build(Transform parent, BattleConfig config, int seed, string siegeNation = null)
        {
            var root = UIKit.Rect(parent, "Battle");
            UIKit.Stretch(root);
            var view = root.gameObject.AddComponent<BattleView>();
            view.Init(config, seed, siegeNation);
            return view;
        }

        private void Init(BattleConfig cfg, int seed, string siegeNation)
        {
            config = cfg;
            showFirstUltimateHint = cfg.kind == "siege";
            Sim = new BattleSimulation(cfg, seed);
            var root = (RectTransform)transform;

            // Backdrop: the painted frontier at dusk, with a warm tint and a dark vignette.
            var ground = UIKit.Rect(root, "Ground");
            UIKit.Stretch(ground);
            ground.gameObject.AddComponent<RectMask2D>();
            var terrain = UIKit.Picture(ground, "Art/frontier-world-terrain");
            UIKit.Stretch(terrain.rectTransform);
            if (terrain.texture != null)
            {
                var fit = terrain.gameObject.AddComponent<AspectRatioFitter>();
                fit.aspectMode = AspectRatioFitter.AspectMode.EnvelopeParent;
                fit.aspectRatio = terrain.texture.width / (float)terrain.texture.height;
            }
            terrain.color = new Color(0.78f, 0.7f, 0.62f);
            terrain.raycastTarget = false;
            var dusk = UIKit.Box(root, "Dusk", new Color(0.28f, 0.1f, 0.04f, 0.22f));
            UIKit.Stretch(dusk.rectTransform);
            dusk.raycastTarget = false;
            var vig = UIKit.Rect(root, "Vignette");
            UIKit.Stretch(vig);
            var vigImg = vig.gameObject.AddComponent<RawImage>();
            vigImg.texture = VignetteTexture();
            vigImg.raycastTarget = false;

            // Header plate: title and objective on the left, wave banner and timer on the right.
            var header = UIKit.Box(root, "Header", Color.white);
            HudArt.Dress(header, HudArt.Frame);
            header.color = new Color(1, 1, 1, 0.94f);
            UIKit.Anchor(header.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(16, -124), new Vector2(-16, -10));
            HudArt.IconImage(header.transform, "swords", new Vector2(56, -57), 60, new Vector2(0, 1));
            var title = UIKit.Label(header.transform, cfg.title, 36, UIKit.Gold, TextAnchor.UpperLeft, FontStyle.Bold);
            UIKit.Anchor(title.rectTransform, Vector2.zero, Vector2.one, new Vector2(100, 0), new Vector2(-560, -14));
            title.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.8f);
            var goal = UIKit.Label(header.transform, $"{UITheme.SuccessTag}Win:</color> {cfg.winText}   {UITheme.ErrorTag}Lose:</color> {StripLose(cfg.loseText)}" + (string.IsNullOrEmpty(cfg.bonusText) ? "" : $"\n{UITheme.GoldTag}Bonus:</color> {cfg.bonusText}"), 21, UIKit.Parchment, TextAnchor.LowerLeft);
            UIKit.Anchor(goal.rectTransform, Vector2.zero, Vector2.one, new Vector2(100, 14), new Vector2(-560, 0));
            var waveTag = UIKit.Box(header.transform, "WaveBanner", Color.white);
            HudArt.Dress(waveTag, HudArt.ButtonCrimson);
            UIKit.Anchor(waveTag.rectTransform, new Vector2(1, 0.5f), new Vector2(1, 0.5f), new Vector2(-300, -8), new Vector2(-30, 44));
            waveText = UIKit.Label(waveTag.transform, "", 30, new Color(1f, 0.9f, 0.62f), TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(waveText.rectTransform);
            waveText.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.8f);
            speedButton = UIKit.Button(header.transform, "1x", ToggleSpeed, Color.white, 26);
            speedButton.gameObject.name = "SpeedToggle";
            HudArt.DressButton(speedButton);
            UIKit.Anchor(speedButton.GetComponent<RectTransform>(), new Vector2(1, 0.5f), new Vector2(1, 0.5f), new Vector2(-430, -36), new Vector2(-320, 36));
            timeText = UIKit.Label(header.transform, "", 21, UIKit.Muted, TextAnchor.MiddleCenter);
            UIKit.Anchor(timeText.rectTransform, new Vector2(1, 0.5f), new Vector2(1, 0.5f), new Vector2(-300, -48), new Vector2(-30, -10));

            // Field: an invisible rect that maps battle units to pixels and takes the taps.
            var fieldImg = UIKit.Box(root, "Field", Color.clear);
            field = fieldImg.rectTransform;
            UIKit.Anchor(field, new Vector2(0, 0), new Vector2(1, 1), new Vector2(190, 158), new Vector2(-30, -140));
            DrawRoads();

            // The rebel camp where the waves come from.
            var camp = UIKit.Picture(field, "Art/frontier-map-pieces");
            camp.uvRect = new Rect(0.36f, 0.03f, 0.28f, 0.44f);
            camp.raycastTarget = false;
            camp.color = new Color(1, 1, 1, 0.9f);
            var campRt = camp.rectTransform;
            campRt.anchorMin = campRt.anchorMax = new Vector2(1, 0.5f);
            campRt.sizeDelta = new Vector2(300, 315);
            campRt.anchoredPosition = new Vector2(-40, 0);
            var campTag = Plate(field, "REBEL CAMP", 18, new Color(0.95f, 0.55f, 0.45f));
            campTag.anchorMin = campTag.anchorMax = new Vector2(1, 0.5f);
            campTag.anchoredPosition = new Vector2(-40, -175);

            // The fortress wall and gate on the left edge.
            gateImage = UIKit.Box(root, "Gate", Color.white);
            gateImage.raycastTarget = false;
            HudArt.Dress(gateImage, HudArt.ButtonBronze);
            UIKit.Anchor(gateImage.rectTransform, new Vector2(0, 0), new Vector2(0, 1), new Vector2(16, 158), new Vector2(170, -140));
            if (cfg.gateMaxHp <= 0) gateImage.gameObject.SetActive(false);
            for (int k = 0; k < 14; k++)
            {
                var course = UIKit.Box(gateImage.transform, "Course", new Color(0, 0, 0, 0.16f));
                course.raycastTarget = false;
                UIKit.Anchor(course.rectTransform, new Vector2(0, k / 14f), new Vector2(1, k / 14f), new Vector2(12, 0), new Vector2(-12, 3));
            }
            if (cfg.gateMaxHp > 0)
            {
                var keep = UIKit.Picture(gateImage.transform, "Art/frontier-map-pieces");
                float keepU = siegeNation == "indonesia" ? 0.02f + 1f / 3f : 0.02f;
                keep.uvRect = new Rect(keepU, 0.52f, 0.3f, 0.46f);
                keep.raycastTarget = false;
                UIKit.Place(keep.rectTransform, new Vector2(30, 40), new Vector2(250, 255));
                var gateTag = Plate(gateImage.transform, "GATE", 22, UIKit.Gold);
                gateTag.anchoredPosition = new Vector2(0, -110);
                gateBar = UIKit.ProgressBar(root, UIKit.Good, "Gate", 20);
                UIKit.Anchor(gateBar.Root, new Vector2(0, 0), new Vector2(0, 0), new Vector2(100, 58), new Vector2(560, 96));
            }

            // Defense points: stone platforms.
            foreach (var p in cfg.defensePoints)
            {
                var marker = UIKit.Dot(field, "Point_" + p.id, Color.white, 128);
                marker.sprite = HudArt.StonePad;
                marker.rectTransform.anchoredPosition = ToField(new Vector2(p.x, p.y));
                var ring = UIKit.Dot(marker.transform, "DeploymentRing", UIKit.Gold, 124);
                ring.sprite = HudArt.TacticalRing;
                ring.raycastTarget = false;
                var tag = Plate(marker.transform, p.label, 18, UIKit.Parchment);
                tag.anchoredPosition = new Vector2(0, -80);
                var deploy = HudArt.IconImage(marker.transform, "flag", new Vector2(42, 20), 34, new Vector2(0.5f, 0.5f));
                deploy.name = "Deploy marker";
                pointMarkers[p.id] = marker;
            }

            Canvas.ForceUpdateCanvases();
            actors = BattleActors.Create(field);

            // Keep objective labels and health visible above the actor layer.
            for (int i = 0; i < Sim.Allies.Count; i++)
            {
                var a = Sim.Allies[i];
                var dot = UIKit.Dot(field, "Ally_" + a.Def.id, Color.white, 64);
                dot.sprite = HudArt.TokenAlly;
                if (a.Def.blockRadius > 0f)
                {
                    // The ground the guard holds.
                    var hold = UIKit.Dot(dot.transform, "HoldRing", new Color(0.45f, 0.7f, 1f, 0.16f), a.Def.blockRadius * 2f * UnitsToPixels);
                    hold.transform.SetAsFirstSibling();
                    hold.rectTransform.anchoredPosition = Vector2.zero;
                }
                if (actors != null)
                {
                    allyModels.Add(actors.Add(a.Def.required ? BattleActors.Role.Courier : BattleActors.Role.Guard));
                    dot.enabled = false;
                }
                if (a.Def.required)
                {
                    var protection = UIKit.Dot(dot.transform, "CourierTarget", UIKit.Gold, 96);
                    protection.sprite = HudArt.TacticalRing;
                    protection.raycastTarget = false;
                    protection.transform.SetAsFirstSibling();
                }
                if (a.Def.required || actors == null)
                    HudArt.IconImage(dot.transform, a.Def.required ? "flag" : "shield",
                        a.Def.required && actors != null ? new Vector2(-72, 80) : Vector2.zero, 34, new Vector2(0.5f, 0.5f));
                var name = Plate(dot.transform, a.Def.required ? $"Protect {a.Def.name}" : a.Def.name,
                    a.Def.required ? 20 : 16, a.Def.required ? UIKit.Gold : new Color(0.7f, 0.85f, 1f));
                name.anchoredPosition = new Vector2(0, actors != null ? 83 : 54);
                var bar = UIKit.ProgressBar(dot.transform, a.Def.required ? UIKit.Gold : UIKit.Good, "", 15);
                UIKit.Place(bar.Root, new Vector2(0, a.Def.required ? -49 : actors != null ? -20 : -42),
                    new Vector2(a.Def.required ? 162 : 80, a.Def.required ? 23 : 10));
                allyDots.Add(dot);
                allyBars.Add(bar);
            }

            // Heroes: a gold medallion with the hero's face.
            for (int i = 0; i < Sim.Heroes.Count; i++)
            {
                var h = Sim.Heroes[i];
                var dot = UIKit.Dot(field, "Hero_" + h.Def.heroId, new Color(0.08f, 0.05f, 0.02f), 104);
                if (actors != null)
                {
                    heroModels.Add(actors.Add(h.Def.name == "Pattimura" ? BattleActors.Role.Pattimura : BattleActors.Role.Parameswara));
                    dot.enabled = false;
                }
                var glow = UIKit.Dot(dot.transform, "Glow", new Color(1f, 0.8f, 0.35f, 0.28f), 136);
                glow.transform.SetAsFirstSibling();
                var rim = UIKit.Dot(dot.transform, "Rim", HudArt.GoldRim, 96);
                rim.rectTransform.anchoredPosition = Vector2.zero;
                var face = UIKit.Dot(dot.transform, "Face", UIKit.Gold, 86);
                face.rectTransform.anchoredPosition = Vector2.zero;
                face.gameObject.AddComponent<Mask>().showMaskGraphic = true;
                if (Portraits.TryGet(h.Def.name, out var tex, out var uv))
                {
                    var pic = UIKit.Rect(face.transform, "Portrait").gameObject.AddComponent<RawImage>();
                    pic.texture = tex;
                    pic.uvRect = uv;
                    pic.raycastTarget = false;
                    UIKit.Stretch(pic.rectTransform);
                    heroFaces.Add(pic);
                }
                else
                {
                    var initial = UIKit.Label(face.transform, h.Def.name.Substring(0, 1), 48, new Color(0.25f, 0.15f, 0.05f), TextAnchor.MiddleCenter, FontStyle.Bold);
                    UIKit.Stretch(initial.rectTransform);
                    heroFaces.Add(null);
                }
                var name = Plate(dot.transform, h.Def.name, 22, UIKit.Gold);
                name.anchoredPosition = new Vector2(0, actors != null ? 105 : 74);
                heroLabels.Add(name);
                if (actors != null)
                {
                    glow.gameObject.SetActive(false);
                    rim.gameObject.SetActive(false);
                    face.gameObject.SetActive(false);
                }
                heroDots.Add(dot);
            }

            // Aim previews
            aimCircle = UltimateEffect.Create(field, "AimCircle");
            aimLine = UltimateEffect.Create(field, "AimLine");
            aimCircle.gameObject.SetActive(false);
            aimLine.gameObject.SetActive(false);

            bossBar = UIKit.ProgressBar(root, UIKit.Bad, "", 22);
            UIKit.Anchor(bossBar.Root, new Vector2(0.5f, 1), new Vector2(0.5f, 1), new Vector2(-380, -184), new Vector2(380, -146));
            bossBar.Root.gameObject.SetActive(false);

            // Command bar along the bottom.
            var command = UIKit.Box(root, "CommandBar", Color.white);
            HudArt.Dress(command, HudArt.Frame);
            command.color = new Color(1, 1, 1, 0.94f);
            command.raycastTarget = false;
            UIKit.Anchor(command.rectTransform, Vector2.zero, new Vector2(1, 0), new Vector2(16, 12), new Vector2(-16, 142));
            command.transform.SetSiblingIndex(field.GetSiblingIndex());
            if (gateBar != null)
            {
                gateBar.Root.SetAsLastSibling();
                HudArt.IconImage(root, "shield", new Vector2(66, 77), 50, Vector2.zero);
            }
            if (Sim.HasTowers)
            {
                HudArt.IconImage(root, "gold", new Vector2(612, 77), 46, Vector2.zero);
                goldText = UIKit.Label(root, "", 30, UIKit.Gold, TextAnchor.MiddleLeft, FontStyle.Bold);
                UIKit.Anchor(goldText.rectTransform, Vector2.zero, Vector2.zero, new Vector2(642, 50), new Vector2(800, 104));
                goldText.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.8f);
            }
            hintText = UIKit.Label(root, "", 24, UIKit.Parchment, TextAnchor.MiddleCenter);
            hintText.gameObject.name = "Battle hint";
            UIKit.Anchor(hintText.rectTransform, new Vector2(0, 0), new Vector2(1, 0), new Vector2(Sim.HasTowers ? 800 : 600, 20), new Vector2(-440, 134));

            startButton = UIKit.Button(root, "Start battle", StartBattle, Color.white, 32);
            startButton.gameObject.name = "Start battle";
            HudArt.DressButton(startButton, true);
            UIKit.Anchor(startButton.GetComponent<RectTransform>(), new Vector2(1, 0), new Vector2(1, 0), new Vector2(-410, 26), new Vector2(-34, 128));
            HudArt.IconImage(startButton.transform, "swords", new Vector2(52, 0), 52, new Vector2(0, 0.5f));

            var heroDef = Sim.Heroes[0].Def;
            ultimateButton = UIKit.Button(root, heroDef.ultimate.name, ToggleAim, Color.white, 26);
            ultimateButton.gameObject.name = "Ultimate";
            HudArt.Dress(ultimateButton.GetComponent<Image>(), HudArt.ButtonNavy);
            UIKit.Anchor(ultimateButton.GetComponent<RectTransform>(), new Vector2(1, 0), new Vector2(1, 0), new Vector2(-410, 26), new Vector2(-34, 128));
            ultimateFill = UIKit.Box(ultimateButton.transform, "Charge", new Color(0.85f, 0.55f, 1f, 0.28f));
            ultimateFill.raycastTarget = false;
            UIKit.Anchor(ultimateFill.rectTransform, Vector2.zero, Vector2.one, new Vector2(10, 10), new Vector2(-10, -10));
            ultimateFill.transform.SetAsFirstSibling();
            ultimateButton.gameObject.SetActive(false);
            if (Sim.Heroes.Count > 1)
            {
                // Two heroes (the starter and the trial Legendary): this button picks whose position and Ultimate you control.
                heroSwitchButton = UIKit.Button(root, HeroSwitchLabel(), NextHero, Color.white, 22);
                heroSwitchButton.gameObject.name = "Switch hero";
                HudArt.Dress(heroSwitchButton.GetComponent<Image>(), HudArt.ButtonNavy);
                UIKit.Anchor(heroSwitchButton.GetComponent<RectTransform>(), new Vector2(1, 0), new Vector2(1, 0), new Vector2(-410, 138), new Vector2(-34, 196));
            }
            if (actors != null && Portraits.TryGet(heroDef.name, out var portraitTexture, out var portraitUv))
            {
                var portrait = UIKit.Rect(root, "Battle commander").gameObject.AddComponent<RawImage>();
                portrait.texture = portraitTexture;
                portrait.uvRect = portraitUv;
                portrait.raycastTarget = false;
                UIKit.Anchor(portrait.rectTransform, new Vector2(1, 0), new Vector2(1, 0),
                    new Vector2(-488, 44), new Vector2(-426, 112));
                hintText.rectTransform.offsetMax = new Vector2(-500, 134);
            }

            var recommended = System.Array.Find(cfg.defensePoints, p => p.id == Sim.Heroes[0].PointId);
            SetHint(recommended != null
                ? $"Tap {recommended.label} to confirm, or choose another marked position."
                : $"Tap a marked position for {heroDef.name}.");
            Refresh();
        }

        private void SetHint(string text)
        {
            hintText.text = text;
            ultimateFeedback = false;
        }

        private void SetUltimateHint(string text)
        {
            SetHint(text);
            ultimateFeedback = true;
        }

        private void ConfirmPosition(DefensePointDef point)
        {
            if (!Sim.PlaceHero(selectedHero, point.id) && Sim.Heroes[selectedHero].PointId != point.id) return;
            if (!Sim.Started && !choseDefensePoint) SpeakHero(selectedHero, "deploy");
            choseDefensePoint = true;
            var hero = Sim.Heroes[selectedHero].Def.name;
            SetHint(Sim.Started ? $"{hero} defends {point.label}." : $"{hero} will defend {point.label}. Tap Start battle.");
        }

        private string HeroSwitchLabel()
        {
            var def = Sim.Heroes[selectedHero].Def;
            return $"Hero: {def.name}{(def.trial ? " (Trial)" : "")} · switch";
        }

        // Cycles the hero you control. Public so automated tests can pick the trial Legendary.
        public void NextHero() => SelectHero((selectedHero + 1) % Sim.Heroes.Count);

        public void SelectHero(int index)
        {
            if (index < 0 || index >= Sim.Heroes.Count) return;
            selectedHero = index;
            aiming = false;
            aimVisible = false;
            ultimateWasReady = Sim.Heroes[selectedHero].UltimateReady;
            if (heroSwitchButton != null) UIKit.SetButtonLabel(heroSwitchButton, HeroSwitchLabel());
            var hero = Sim.Heroes[selectedHero];
            SetHint(Sim.Started ? hero.Def.ultimate.description : $"{hero.Def.name}: tap a position to move this hero, then Start battle.");
        }

        public void StartBattle()
        {
            if (Sim.Started) return;
            Sim.Start();
            Audio?.Track(config.kind == "siege" ? "battle-siege" : "battle-campaign");
            SpeakHero(selectedHero, config.kind == "siege" ? "start" : "escort");
            CloseMenu();
            foreach (var marker in pointMarkers.Values) marker.transform.Find("Deploy marker").gameObject.SetActive(false);
            startButton.gameObject.SetActive(false);
            ultimateButton.gameObject.SetActive(true);
            SetHint(showFirstUltimateHint ? "Watch the enemy approach. Your Ultimate is charging." : Sim.Heroes[0].Def.ultimate.description);
        }

        private void SpeakHero(int heroIndex, string moment)
        {
            if (Audio == null) return;
            var hero = Sim.Heroes[heroIndex].Def;
            string line = (hero.heroId, moment) switch
            {
                ("id_pattimura", "deploy") => "I will hold this ground.",
                ("id_pattimura", "start") => "Hold the line!",
                ("id_pattimura", "escort") => "Keep the courier safe!",
                ("id_pattimura", "ultimate") => "Drive them back!",
                ("my_parameswara", "deploy") => "I will stand here.",
                ("my_parameswara", "start") => "Melaka's gate must stand.",
                ("my_parameswara", "escort") => "The royal courier must survive.",
                ("my_parameswara", "ultimate") => "By my command!",
                _ => null
            };
            if (line == null) return;

            if (voiceCaption == null)
            {
                var panel = UIKit.Box(transform, "HeroVoiceCaption", new Color(.028f, .037f, .056f, .92f));
                UIKit.Anchor(panel.rectTransform, new Vector2(.25f, 0), new Vector2(.75f, 0),
                    new Vector2(0, 158), new Vector2(0, 214));
                panel.raycastTarget = false;
                voiceCaptionPanel = panel.gameObject;
                voiceCaption = UIKit.Label(panel.transform, "", 25, UIKit.Parchment);
                UIKit.Stretch(voiceCaption.rectTransform, 12, 0, 12, 0);
            }

            voiceCaptionPanel.SetActive(true);
            voiceCaptionPanel.transform.SetAsLastSibling();
            voiceCaption.text = hero.name + "  •  " + Loc.T(line);
            voiceCaptionUntil = Time.unscaledTime + Audio.Speak(hero.heroId + "-" + moment);
        }

        public void ToggleAim()
        {
            if (!Sim.Started || Sim.Outcome != BattleOutcome.InProgress) return;
            if (!Sim.Heroes[selectedHero].UltimateReady)
            {
                SetUltimateHint("The Ultimate is still charging.");
                return;
            }
            aiming = !aiming;
            aimVisible = false;
            SetHint(aiming ? "Press on the battlefield to aim, release to strike." : Sim.Heroes[selectedHero].Def.ultimate.description);
        }

        // Programmatic aim + cast (used by the touch handler and by automated tests).
        public bool CastAt(Vector2 battlePoint)
        {
            bool ok = Sim.CastUltimate(selectedHero, battlePoint);
            aiming = false;
            aimVisible = false;
            if (ok)
            {
                showFirstUltimateHint = false;
                SetUltimateHint("Strike! The Ultimate is recharging.");
            }
            return ok;
        }

        public void OnPointerDown(PointerEventData e)
        {
            if (!ScreenToBattle(e.position, e.pressEventCamera, out var p)) return;
            if (aiming)
            {
                aimPoint = Sim.ClampCastTarget(selectedHero, p);
                aimVisible = true;
                return;
            }
            // Tap a defense point: with towers, open its build menu; otherwise (re)position the hero.
            foreach (var dp in config.defensePoints)
            {
                if ((new Vector2(dp.x, dp.y) - p).magnitude < 1.0f)
                {
                    if (!Sim.Started && !choseDefensePoint)
                    {
                        ConfirmPosition(dp);
                        return;
                    }
                    if (Sim.HasTowers)
                    {
                        if (pointMenuId == dp.id) CloseMenu();
                        else OpenPointMenu(dp);
                        return;
                    }
                    ConfirmPosition(dp);
                    return;
                }
            }
            CloseMenu();
        }

        public void OnDrag(PointerEventData e)
        {
            if (!aiming || !aimVisible) return;
            if (ScreenToBattle(e.position, e.pressEventCamera, out var p)) aimPoint = Sim.ClampCastTarget(selectedHero, p);
        }

        public void OnPointerUp(PointerEventData e)
        {
            if (!aiming || !aimVisible) return;
            CastAt(aimPoint);
        }

        private void Update()
        {
            if (!Paused && Sim.Started && Sim.Outcome == BattleOutcome.InProgress)
            {
                Sim.Advance(Time.deltaTime * SpeedMultiplier * (fastForward ? 2f : 1f));
            }
            Refresh();
            if (voiceCaptionPanel != null && Time.unscaledTime >= voiceCaptionUntil)
                voiceCaptionPanel.SetActive(false);
            if (Sim.Started && Sim.Outcome == BattleOutcome.InProgress)
            {
                int wave = Mathf.Min(Sim.CurrentWaveNumber, Sim.TotalWaves);
                if (wave > announcedWave)
                {
                    announcedWave = wave;
                    Audio?.Effect("wave", .64f, .75f);
                }

                bool ready = Sim.Heroes[selectedHero].UltimateReady;
                if (ready && !ultimateWasReady) Audio?.Effect("ready", .75f);
                ultimateWasReady = ready;
            }
            if (Sim.Outcome != BattleOutcome.InProgress && !finishedRaised)
            {
                finishedRaised = true;
                Audio?.StopVoice();
                if (voiceCaptionPanel != null) voiceCaptionPanel.SetActive(false);
                Audio?.Track(null);
                Audio?.Effect(Sim.Outcome == BattleOutcome.Victory ? "victory" : "defeat", .76f);
                ultimateButton.interactable = false;
                aimCircle.gameObject.SetActive(false);
                aimLine.gameObject.SetActive(false);
                OnFinished?.Invoke(Sim);
            }
        }

        private void Refresh()
        {
            waveText.text = $"Wave {Mathf.Min(Sim.CurrentWaveNumber, Sim.TotalWaves)}/{Sim.TotalWaves}";
            if (goldText != null) goldText.text = Sim.Gold.ToString();
            foreach (var (button, cost) in menuCosts)
                if (button != null) button.interactable = Sim.Outcome == BattleOutcome.InProgress && Sim.Gold >= cost;
            if (!Sim.Started && choseDefensePoint)
                startButton.image.color = Color.Lerp(Color.white, new Color(1f, 0.82f, 0.55f),
                    Mathf.PingPong(Time.unscaledTime * 1.6f, 1f));
            timeText.text = Sim.Started ? $"{Mathf.FloorToInt(Sim.Time)}s / {Mathf.FloorToInt(config.timeLimitSec)}s" : "Choose your position";
            if (gateBar != null)
            {
                float r = Sim.GateHp / config.gateMaxHp;
                gateBar.Set(r, $"Gate {Mathf.CeilToInt(Sim.GateHp)}/{Mathf.CeilToInt(config.gateMaxHp)}");
                gateBar.Fill.color = r > 0.5f ? UIKit.Good : r > 0.25f ? UIKit.Gold : UIKit.Bad;
            }

            if (config.gateMaxHp > 0f)
            {
                if (lastGateHp < 0f) { lastGateHp = Sim.GateHp; gateHome = gateImage.rectTransform.anchoredPosition; }
                if (Sim.GateHp < lastGateHp - 0.01f)
                {
                    gateShakeUntil = Time.time + 0.2f;
                    Audio?.Effect("gate-hit", .78f, .32f);
                }
                lastGateHp = Sim.GateHp;
                bool shaking = Time.time < gateShakeUntil;
                gateImage.rectTransform.anchoredPosition = gateHome + (shaking ? new Vector2(UnityEngine.Random.Range(-4f, 4f), UnityEngine.Random.Range(-3f, 3f)) : Vector2.zero);
                gateImage.color = shaking ? new Color(1f, 0.7f, 0.65f) : Color.white;
            }

            foreach (var kv in pointMarkers)
            {
                bool occupied = Sim.IsPointOccupied(kv.Key);
                var ring = kv.Value.transform.Find("DeploymentRing").GetComponent<Image>();
                ring.enabled = !Sim.Started;
                ring.color = !choseDefensePoint && kv.Key == Sim.Heroes[selectedHero].PointId
                    ? Color.Lerp(UIKit.Gold, Color.white, Mathf.PingPong(Time.unscaledTime * 2f, .72f))
                    : UIKit.Gold;
                kv.Value.color = !Sim.Started && !choseDefensePoint && kv.Key == Sim.Heroes[selectedHero].PointId
                    ? Color.Lerp(UIKit.Gold, Color.white, Mathf.PingPong(Time.unscaledTime * 1.5f, 0.65f))
                    : occupied ? new Color(1f, 0.86f, 0.55f, 1f) : !Sim.Started ? UIKit.Gold : new Color(0.85f, 0.85f, 0.85f, 0.9f);
            }

            ProcessUltimateCasts();
            for (int i = 0; i < Sim.Heroes.Count; i++)
            {
                var h = Sim.Heroes[i];
                heroDots[i].rectTransform.anchoredPosition = ToField(h.Position);
                if (actors != null)
                {
                    Vector2 at = heroDots[i].rectTransform.anchoredPosition;
                    actors.Pose(heroModels[i], at, aimFacing: aiming && aimVisible && selectedHero == i
                        ? ToField(h.Position + UltimateDirection(h.Position, aimPoint)) : null);
                    heroLabels[i].anchoredPosition = field.rect.yMax - at.y < 120f
                        ? new Vector2(94, 55) : new Vector2(0, 105);
                }
                if (heroFaces[i] != null) heroFaces[i].color = h.RepositionLock > 0 ? new Color(0.6f, 0.6f, 0.6f) : Color.white;
            }

            for (int i = 0; i < Sim.Allies.Count; i++)
            {
                var a = Sim.Allies[i];
                allyDots[i].rectTransform.anchoredPosition = ToField(a.Position);
                allyBars[i].Set(a.Hp / a.Def.hp, a.Def.required ? $"{Mathf.CeilToInt(a.Hp)}/{Mathf.CeilToInt(a.Def.hp)}" : null);
                if (lastAllyHp.Count <= i) lastAllyHp.Add(a.Hp);
                if (actors != null)
                {
                    if (a.Hp < lastAllyHp[i] - 0.01f) allyModels[i].HitAt = Time.unscaledTime;
                    actors.Pose(allyModels[i], ToField(a.Position), a.Fighting, a.Alive);
                }
                if (a.Hp < lastAllyHp[i] - 0.01f)
                {
                    allyDots[i].color = Color.Lerp(Color.white, new Color(1f, 0.45f, 0.4f), Mathf.PingPong(Time.time * 6f, 1f));
                }
                else allyDots[i].color = Color.white;
                lastAllyHp[i] = a.Hp;
                if (!a.Alive && allyDots[i].sprite != HudArt.TokenFallen) allyDots[i].sprite = HudArt.TokenFallen;
            }

            EnemyUnit boss = null;
            foreach (var e in Sim.Enemies)
            {
                if (!enemyDots.TryGetValue(e.Id, out var dot))
                {
                    if (e.Def.isBoss) Audio?.Effect("warlord", .85f, .8f);
                    string kind = e.Def.isBoss ? "boss" : string.IsNullOrEmpty(e.Def.kind) ? "spear" : e.Def.kind;
                    float d = kind == "boss" ? 112 : kind == "shield" ? 68 : kind == "raider" ? 50 : 54;
                    dot = UIKit.Dot(field, "Enemy_" + e.Id, Color.white, d);
                    dot.sprite = kind == "boss" ? HudArt.TokenBoss : kind == "shield" ? HudArt.TokenShield : kind == "raider" ? HudArt.TokenRaider : HudArt.TokenRebel;
                    string icon = kind == "boss" ? "crown" : kind == "shield" ? "shield" : kind == "raider" ? "chevrons" : "sword";
                    if (actors == null)
                        HudArt.IconImage(dot.transform, icon, Vector2.zero, d * 0.55f, new Vector2(0.5f, 0.5f));
                    else
                    {
                        dot.enabled = false;
                        enemyModels.Add(e.Id, actors.Add(kind switch
                        {
                            "boss" => BattleActors.Role.Boss,
                            "shield" => BattleActors.Role.Shield,
                            "raider" => BattleActors.Role.Raider,
                            _ => BattleActors.Role.Rebel
                        }));
                        if (e.Def.isBoss) SetHint($"{e.Def.name} has entered the battlefield!");
                    }
                    var bar = UIKit.ProgressBar(dot.transform, UIKit.Bad, "", 10);
                    UIKit.Place(bar.Root, new Vector2(0, actors != null ? (e.Def.isBoss ? 120 : 74) : d / 2 + 10), new Vector2(d, 8));
                    enemyDots[e.Id] = dot;
                    enemyBars[e.Id] = bar;
                    if (e.Def.isBoss)
                    {
                        var label = Plate(dot.transform, e.Def.name, 20, new Color(1f, 0.6f, 0.5f));
                        label.anchoredPosition = new Vector2(0, -80);
                    }
                }
                Vector2 at = ToField(e.Position);
                if (actors != null) actors.Pose(enemyModels[e.Id], at, e.Attacking, e.Alive);
                if (!e.Alive)
                {
                    if (dot.gameObject.activeSelf)
                    {
                        dot.gameObject.SetActive(false);
                        DeathPuff(at, e.Def.isBoss);
                    }
                    continue;
                }
                if (e.Def.isBoss) boss = e;
                // Attacking enemies lunge toward the gate (or the ally they fight) and throw sparks.
                Vector2 lunge = Vector2.zero;
                if (e.Attacking)
                {
                    lunge = new Vector2(-Mathf.Abs(Mathf.Sin(Time.time * 9f + e.Id)) * 10f, 0);
                    if (!nextSpark.TryGetValue(e.Id, out var ns) || Time.time >= ns)
                    {
                        nextSpark[e.Id] = Time.time + 0.45f;
                        Burst(at + new Vector2(-30, UnityEngine.Random.Range(-12f, 12f)), 34, new Color(1f, 0.7f, 0.3f));
                    }
                }
                dot.rectTransform.anchoredPosition = at + lunge;
                var health = enemyBars[e.Id];
                if (actors != null)
                    health.Root.anchoredPosition = new Vector2(0,
                        Mathf.Min(e.Def.isBoss ? 120 : 74, field.rect.yMax - at.y - 8));
                health.Set(e.Hp / e.Def.hp);
                if (e.StunTimer > 0) dot.transform.localScale = new Vector3(0.85f, 0.85f, 1f);
                else if (dot.transform.localScale.x > 1.001f) dot.transform.localScale = Vector3.one * Mathf.MoveTowards(dot.transform.localScale.x, 1f, Time.deltaTime * 3f);
                else dot.transform.localScale = Vector3.one;
            }
            ProcessHits();
            RefreshTowers();
            bossBar.Root.gameObject.SetActive(boss != null);
            if (boss != null) bossBar.Set(boss.Hp / boss.Def.hp, $"{boss.Def.name}  {Mathf.CeilToInt(boss.Hp)}");

            // Ultimate charge
            if (Sim.Started)
            {
                var hero = Sim.Heroes[selectedHero];
                if ((showFirstUltimateHint || ultimateFeedback) && hero.UltimateReady && Sim.Outcome == BattleOutcome.InProgress)
                {
                    showFirstUltimateHint = false;
                    if (!aiming) SetHint("Ultimate ready! Tap the skill button, then press and release on enemies.");
                }
                float charge = hero.UltimateReady ? 1f : 1f - hero.UltimateCharge / Mathf.Max(0.01f, Sim.Time < hero.Def.ultimate.initialChargeSec ? hero.Def.ultimate.initialChargeSec : hero.Def.ultimate.cooldownSec);
                ultimateFill.rectTransform.anchorMax = new Vector2(Mathf.Clamp01(charge), 1f);
                ultimateFill.rectTransform.offsetMax = new Vector2(charge >= 1f ? -10 : 0, -10);
                UIKit.SetButtonLabel(ultimateButton, hero.UltimateReady ? (aiming ? "Aiming..." : $"{hero.Def.ultimate.name}  READY") : $"{hero.Def.ultimate.name}  {Mathf.CeilToInt(hero.UltimateCharge)}s");
                ultimateButton.GetComponent<Image>().color = hero.UltimateReady ? new Color(1f, 0.85f, 1f) : new Color(0.6f, 0.6f, 0.66f);
            }

            RefreshUltimatePreview();
            StepEffects();
        }

        private static Vector2 UltimateDirection(Vector2 from, Vector2 target)
        {
            Vector2 direction = target - from;
            return direction.sqrMagnitude < .0001f ? Vector2.right : direction.normalized;
        }

        private void RefreshUltimatePreview()
        {
            var hero = Sim.Heroes[selectedHero];
            var ultimate = hero.Def.ultimate;
            bool show = aiming && aimVisible && hero.UltimateReady && Sim.Outcome == BattleOutcome.InProgress;
            bool line = ultimate.shape == "line";
            aimLine.gameObject.SetActive(show && line);
            aimCircle.gameObject.SetActive(show && !line);
            if (!show) return;

            aimTargets.Clear();
            foreach (var enemy in Sim.Enemies)
                if (enemy.Alive && BattleSimulation.IsInUltimateArea(hero.Position, aimPoint, ultimate, enemy.Position))
                    aimTargets.Add(ToField(enemy.Position));

            UltimateEffect preview = line ? aimLine : aimCircle;
            preview.Configure(line, true, ToField(line ? hero.Position : aimPoint),
                UltimateDirection(hero.Position, aimPoint), new Vector2(ScaleX, ScaleY),
                ultimate.length, ultimate.radius, aimTargets);
        }

        private void ProcessUltimateCasts()
        {
            while (castsShown < Sim.Casts.Count)
            {
                var cast = Sim.Casts[castsShown++];
                bool line = cast.Shape == "line";
                Audio?.Effect(line ? "ultimate-line" : "ultimate-circle", .72f);
                if (!playedUltimateVoice)
                {
                    playedUltimateVoice = true;
                    SpeakHero(cast.HeroIndex, "ultimate");
                }

                Vector2 direction = UltimateDirection(cast.From, cast.Target);
                if (actors != null)
                {
                    var actor = heroModels[cast.HeroIndex];
                    actor.UltimateAt = Time.unscaledTime;
                    actor.UltimateFacing = ToField(cast.From + direction);
                }

                var effect = UltimateEffect.Create(field, line ? "Parang slash" : "Harbor decree");
                effect.Configure(line, false, ToField(line ? cast.From : cast.Target), direction,
                    new Vector2(ScaleX, ScaleY), cast.Length, cast.Radius);
                AddFx(effect.gameObject, line ? .33f : .47f, effect.Animate);
            }
        }

        // ------------------------------------------------------------------ combat effects

        // Animates every hit the simulation recorded since the last frame.
        private void ProcessHits()
        {
            while (hitsShown < Sim.Hits.Count)
            {
                var h = Sim.Hits[hitsShown++];
                if (h.TargetId < 0 || h.TargetId >= Sim.Enemies.Count) continue;
                Vector2 at = ToField(Sim.Enemies[h.TargetId].Position);
                if (actors != null)
                {
                    enemyModels[h.TargetId].HitAt = Time.unscaledTime;
                    if (h.Source == HitSource.Hero) heroModels[h.SourceIndex].AttackAt = Time.unscaledTime;
                    if (h.Source == HitSource.Ally) allyModels[h.SourceIndex].AttackAt = Time.unscaledTime;
                    if (h.Source != HitSource.Tower)
                    {
                        bool ultimate = h.Source == HitSource.Ultimate;
                        Impact(h.TargetId, at, h.Damage, ultimate,
                            ultimate && Sim.Heroes[h.SourceIndex].Def.ultimate.shape == "circle");
                        continue;
                    }
                }
                switch (h.Source)
                {
                    case HitSource.Hero:
                        Launch(ToField(Sim.Heroes[h.SourceIndex].Position), h.TargetId, at, "bolt", 70, 2200f, 24f, () => Impact(h.TargetId, LastSeen(h.TargetId, at), h.Damage, false));
                        break;
                    case HitSource.Tower:
                        var tower = Sim.Towers[h.SourceIndex];
                        if (!h.Splash && h.SourceIndex < towerViews.Count) towerViews[h.SourceIndex].token.transform.localScale = Vector3.one * 1.12f;
                        if (h.Splash)
                        {
                            float delay = (at - ToField(tower.Position)).magnitude / 900f;
                            Delay(delay, () => Impact(h.TargetId, LastSeen(h.TargetId, at), h.Damage, false));
                        }
                        else if (tower.Def.splash > 0f)
                        {
                            Launch(ToField(tower.Position) + new Vector2(0, 24), h.TargetId, at, "ball", 30, 900f, 90f, () =>
                            {
                                var hit = LastSeen(h.TargetId, at);
                                Burst(hit, tower.Def.splash * 2f * UnitsToPixels, new Color(1f, 0.55f, 0.2f));
                                Impact(h.TargetId, hit, h.Damage, false);
                            });
                        }
                        else Launch(ToField(tower.Position) + new Vector2(0, 24), h.TargetId, at, "bolt", 46, 2600f, 14f, () => Impact(h.TargetId, LastSeen(h.TargetId, at), h.Damage, false));
                        break;
                    case HitSource.Ally:
                        Burst(at + new Vector2(-14, 6), 46, new Color(0.75f, 0.9f, 1f));
                        Impact(h.TargetId, at, h.Damage, false);
                        break;
                    case HitSource.Ultimate:
                        Impact(h.TargetId, at, h.Damage, true, Sim.Heroes[h.SourceIndex].Def.ultimate.shape == "circle");
                        break;
                }
            }
        }

        private Vector2 LastSeen(int enemyId, Vector2 fallback) =>
            enemyDots.TryGetValue(enemyId, out var d) && d.gameObject.activeSelf ? d.rectTransform.anchoredPosition : fallback;

        // A projectile from 'from' that homes on the enemy and runs 'landed' on arrival.
        private void Launch(Vector2 from, int enemyId, Vector2 at, string icon, float size, float speed, float arc, Action landed)
        {
            var shot = HudArt.IconImage(field, icon, from, size, new Vector2(0.5f, 0.5f));
            float flight = Mathf.Clamp((at - from).magnitude / speed, 0.08f, 0.6f);
            bool done = false;
            Vector2 prev = from;
            AddFx(shot.gameObject, flight, t =>
            {
                Vector2 target = LastSeen(enemyId, at);
                Vector2 pos = Vector2.Lerp(from, target, t) + new Vector2(0, Mathf.Sin(t * Mathf.PI) * arc);
                Vector2 dir = pos - prev;
                if (dir.sqrMagnitude > 0.01f && icon != "ball") shot.rectTransform.localRotation = Quaternion.Euler(0, 0, Mathf.Atan2(dir.y, dir.x) * Mathf.Rad2Deg);
                shot.rectTransform.anchoredPosition = pos;
                prev = pos;
                if (t >= 1f && !done)
                {
                    done = true;
                    landed();
                }
            });
        }

        private void Delay(float seconds, Action then)
        {
            var holder = UIKit.Rect(field, "Delay").gameObject;
            bool done = false;
            AddFx(holder, Mathf.Max(0.01f, seconds), t =>
            {
                if (t >= 1f && !done) { done = true; then(); }
            });
        }

        // ------------------------------------------------------------------ towers

        private void RefreshTowers()
        {
            while (towerViews.Count < Sim.Towers.Count)
            {
                var t = Sim.Towers[towerViews.Count];
                var token = UIKit.Dot(field, "Tower_" + t.PointId, Color.white, 92);
                token.sprite = HudArt.TokenTower;
                token.rectTransform.anchoredPosition = ToField(t.Position);
                HudArt.IconImage(token.transform, t.Def.splash > 0f ? "cannon" : "bow", Vector2.zero, 56, new Vector2(0.5f, 0.5f));
                var plate = Plate(token.transform, "Lv 1", 18, UIKit.Gold);
                plate.anchoredPosition = new Vector2(0, -60);
                var level = plate.GetComponentInChildren<Text>();
                towerViews.Add((token, level, 1));
                Burst(ToField(t.Position), 150, new Color(1f, 0.85f, 0.45f));
                // Keep the hero and the effects above the new tower.
                foreach (var hero in heroDots) hero.transform.SetAsLastSibling();
            }
            for (int i = 0; i < towerViews.Count; i++)
            {
                var v = towerViews[i];
                var t = Sim.Towers[i];
                if (v.shownLevel != t.Level)
                {
                    v.level.text = "Lv " + t.Level;
                    Burst(v.token.rectTransform.anchoredPosition, 160, new Color(1f, 0.9f, 0.5f));
                    towerViews[i] = (v.token, v.level, t.Level);
                }
                // A small recoil when the tower fires.
                float s = Mathf.MoveTowards(v.token.transform.localScale.x, 1f, Time.deltaTime * 2f);
                v.token.transform.localScale = Vector3.one * s;
            }
        }

        private void OpenPointMenu(DefensePointDef dp)
        {
            CloseMenu();
            pointMenuId = dp.id;
            var hero = Sim.Heroes[selectedHero];
            var tower = Sim.TowerAt(dp.id);
            var rows = new List<(string label, string icon, int cost, Action act, bool primary)>();
            if (tower != null)
            {
                int next = tower.NextCost;
                if (next >= 0)
                    rows.Add(($"Upgrade to Lv {tower.Level + 1}", tower.Def.splash > 0f ? "cannon" : "bow", next, () =>
                    {
                        if (Sim.UpgradeTower(dp.id)) SetHint($"{tower.Def.name} upgraded to level {tower.Level}.");
                        CloseMenu();
                    }, true));
            }
            else
            {
                if (hero.PointId != dp.id)
                    rows.Add(($"Move {hero.Def.name} here", null, 0, () =>
                    {
                        ConfirmPosition(dp);
                        CloseMenu();
                    }, false));
                if (!Sim.IsPointOccupied(dp.id))
                    foreach (var def in config.towers)
                    {
                        var d = def;
                        rows.Add(($"{d.name}", d.splash > 0f ? "cannon" : "bow", d.cost[0], () =>
                        {
                            if (Sim.BuildTower(dp.id, d.id)) SetHint($"{d.name} built at {dp.label}. {d.description}");
                            CloseMenu();
                        }, true));
                    }
            }

            pointMenu = UIKit.Rect(field, "PointMenu");
            var bg = pointMenu.gameObject.AddComponent<Image>();
            HudArt.Dress(bg, HudArt.Frame);
            float h = 70 + rows.Count * 74 + (rows.Count == 0 ? 50 : 0);
            pointMenu.sizeDelta = new Vector2(400, h);
            Vector2 at = ToField(new Vector2(dp.x, dp.y));
            float half = field.rect.width / 2f, halfH = field.rect.height / 2f;
            float x = Mathf.Clamp(at.x + 280, -half + 210, half - 210);
            float y = Mathf.Clamp(at.y, -halfH + h / 2 + 10, halfH - h / 2 - 10);
            pointMenu.anchoredPosition = new Vector2(x, y);
            string sub = tower != null ? $"{tower.Def.name}  ·  Lv {tower.Level}" : hero.PointId == dp.id ? $"{hero.Def.name} stands here" : dp.label;
            var title = UIKit.Label(pointMenu, sub, 24, UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Anchor(title.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(16, -58), new Vector2(-16, -12));
            if (rows.Count == 0)
            {
                var none = UIKit.Label(pointMenu, tower != null ? "Fully upgraded." : "Move the hero away to build here.", 20, UIKit.Muted);
                UIKit.Anchor(none.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(16, -110), new Vector2(-16, -60));
            }
            for (int r = 0; r < rows.Count; r++)
            {
                var row = rows[r];
                string label = row.cost > 0 ? $"{row.label}   {row.cost}" : row.label;
                var b = UIKit.Button(pointMenu, label, () => row.act(), Color.white, 22);
                HudArt.DressButton(b, row.primary);
                UIKit.Anchor(b.GetComponent<RectTransform>(), new Vector2(0, 1), new Vector2(1, 1), new Vector2(16, -64 - (r + 1) * 74), new Vector2(-16, -70 - r * 74));
                if (row.icon != null) HudArt.IconImage(b.transform, row.icon, new Vector2(34, 0), 40, new Vector2(0, 0.5f));
                if (row.cost > 0)
                {
                    HudArt.IconImage(b.transform, "gold", new Vector2(-28, 0), 30, new Vector2(1, 0.5f));
                    menuCosts.Add((b, row.cost));
                }
            }
            Refresh();
        }

        private void CloseMenu()
        {
            if (pointMenu != null) Destroy(pointMenu.gameObject);
            pointMenu = null;
            pointMenuId = null;
            menuCosts.Clear();
        }

        // Tests and the tutorial use these directly.
        public bool BuildTower(string pointId, string towerId) => Sim.BuildTower(pointId, towerId);

        public void ToggleSpeed()
        {
            fastForward = !fastForward;
            UIKit.SetButtonLabel(speedButton, fastForward ? "2x" : "1x");
            HudArt.DressButton(speedButton, fastForward);
        }

        private void DrawRoads()
        {
            if (config.paths == null) return;
            var layer = UIKit.Rect(field, "Roads");
            UIKit.Stretch(layer);
            var edge = new Color(0.16f, 0.1f, 0.05f, 0.5f);
            var dirt = new Color(0.55f, 0.4f, 0.22f, 0.5f);
            foreach (var pass in new[] { (edge, 42f), (dirt, 32f) })
            {
                foreach (var path in config.paths)
                {
                    for (int i = 0; i < path.points.Length; i++)
                    {
                        Vector2 a = ToField(new Vector2(path.points[i].x, path.points[i].y));
                        var joint = UIKit.Dot(layer, "Joint", pass.Item1, pass.Item2);
                        joint.rectTransform.anchoredPosition = a;
                        if (i + 1 >= path.points.Length) continue;
                        Vector2 b = ToField(new Vector2(path.points[i + 1].x, path.points[i + 1].y));
                        var seg = UIKit.Box(layer, "Road", pass.Item1);
                        seg.raycastTarget = false;
                        var rt = seg.rectTransform;
                        rt.anchorMin = rt.anchorMax = new Vector2(0.5f, 0.5f);
                        rt.pivot = new Vector2(0f, 0.5f);
                        rt.anchoredPosition = a;
                        rt.sizeDelta = new Vector2((b - a).magnitude, pass.Item2);
                        rt.localRotation = Quaternion.Euler(0, 0, Mathf.Atan2(b.y - a.y, b.x - a.x) * Mathf.Rad2Deg);
                    }
                }
            }
            // Wheel ruts down the middle.
            foreach (var path in config.paths)
                for (int i = 0; i + 1 < path.points.Length; i++)
                {
                    Vector2 a = ToField(new Vector2(path.points[i].x, path.points[i].y));
                    Vector2 b = ToField(new Vector2(path.points[i + 1].x, path.points[i + 1].y));
                    var rut = UIKit.Box(layer, "Rut", new Color(0.3f, 0.2f, 0.1f, 0.35f));
                    rut.raycastTarget = false;
                    var rt = rut.rectTransform;
                    rt.anchorMin = rt.anchorMax = new Vector2(0.5f, 0.5f);
                    rt.pivot = new Vector2(0f, 0.5f);
                    rt.anchoredPosition = a;
                    rt.sizeDelta = new Vector2((b - a).magnitude, 4);
                    rt.localRotation = Quaternion.Euler(0, 0, Mathf.Atan2(b.y - a.y, b.x - a.x) * Mathf.Rad2Deg);
                }
        }

        private void Impact(int enemyId, Vector2 at, float damage, bool big, bool azure = false)
        {
            Audio?.Effect("impact", big ? .49f : .33f, .14f);
            Color impact = azure ? new Color(.43f, .83f, 1f) : new Color(1f, .75f, .34f);
            Burst(at, big ? 90 : 60, big ? impact : Color.white);
            if (enemyDots.TryGetValue(enemyId, out var dot) && dot.gameObject.activeSelf) dot.transform.localScale = Vector3.one * 1.25f;
            var num = UIKit.Label(field, "-" + Mathf.CeilToInt(damage), big ? 34 : 26, big ? new Color(1f, 0.85f, 0.35f) : new Color(1f, 0.95f, 0.9f), TextAnchor.MiddleCenter, FontStyle.Bold);
            num.raycastTarget = false;
            num.gameObject.AddComponent<Outline>().effectColor = new Color(0.4f, 0.05f, 0.03f, 0.95f);
            var rt = num.rectTransform;
            rt.anchorMin = rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.sizeDelta = new Vector2(140, 44);
            Vector2 start = at + new Vector2(UnityEngine.Random.Range(-14f, 14f), 34);
            AddFx(num.gameObject, 0.8f, t =>
            {
                rt.anchoredPosition = start + new Vector2(0, 46f * (1f - (1f - t) * (1f - t)));
                float pop = t < 0.15f ? Mathf.Lerp(0.6f, 1.25f, t / 0.15f) : Mathf.Lerp(1.25f, 1f, (t - 0.15f) / 0.85f);
                rt.localScale = Vector3.one * pop;
                var c = num.color; c.a = t < 0.6f ? 1f : 1f - (t - 0.6f) / 0.4f; num.color = c;
            });
        }

        private void Burst(Vector2 at, float size, Color color)
        {
            var b = HudArt.IconImage(field, "burst", at, size, new Vector2(0.5f, 0.5f));
            b.color = color;
            float spin = UnityEngine.Random.Range(0f, 360f);
            AddFx(b.gameObject, 0.25f, t =>
            {
                b.rectTransform.localScale = Vector3.one * Mathf.Lerp(0.4f, 1.2f, t);
                b.rectTransform.localRotation = Quaternion.Euler(0, 0, spin + t * 40f);
                var c = color; c.a = color.a * (1f - t); b.color = c;
            });
        }

        private void DeathPuff(Vector2 at, bool boss)
        {
            Burst(at, boss ? 180 : 90, new Color(1f, 0.5f, 0.25f));
            for (int k = 0; k < (boss ? 10 : 6); k++)
            {
                var smoke = UIKit.Dot(field, "Smoke", new Color(0.25f, 0.22f, 0.2f, 0.7f), boss ? 40 : 24);
                Vector2 v = UnityEngine.Random.insideUnitCircle.normalized * UnityEngine.Random.Range(40f, boss ? 140f : 80f);
                AddFx(smoke.gameObject, 0.6f, t =>
                {
                    smoke.rectTransform.anchoredPosition = at + v * (1f - (1f - t) * (1f - t)) + new Vector2(0, t * 20f);
                    smoke.rectTransform.localScale = Vector3.one * Mathf.Lerp(0.6f, 1.6f, t);
                    smoke.color = new Color(0.25f, 0.22f, 0.2f, 0.7f * (1f - t));
                });
            }
        }

        private void AddFx(GameObject go, float duration, Action<float> step)
        {
            var fx = new Fx { Go = go, Start = Time.time, Duration = Mathf.Max(0.01f, duration), Step = step };
            effects.Add(fx);
            step(0f);
        }

        private void StepEffects()
        {
            for (int i = effects.Count - 1; i >= 0; i--)
            {
                var fx = effects[i];
                if (fx.Go == null) { effects.RemoveAt(i); continue; }
                float t = Mathf.Clamp01((Time.time - fx.Start) / fx.Duration);
                fx.Step(t);
                if (t >= 1f)
                {
                    Destroy(fx.Go);
                    effects.RemoveAt(i);
                }
            }
        }

        // A small dark name plate with a thin gold edge, sized to its text.
        private static RectTransform Plate(Transform parent, string text, int size, Color color)
        {
            var plate = UIKit.Box(parent, "Plate", new Color(0.05f, 0.04f, 0.03f, 0.78f));
            plate.raycastTarget = false;
            var label = UIKit.Label(plate.transform, text, size, color, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(label.rectTransform, 10, 0, 10, 0);
            label.horizontalOverflow = HorizontalWrapMode.Overflow;
            var rt = plate.rectTransform;
            rt.anchorMin = rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.sizeDelta = new Vector2(label.preferredWidth + 24, size + 12);
            var edge = UIKit.Box(plate.transform, "Edge", new Color(HudArt.GoldRim.r, HudArt.GoldRim.g, HudArt.GoldRim.b, 0.6f));
            edge.raycastTarget = false;
            UIKit.Anchor(edge.rectTransform, Vector2.zero, new Vector2(1, 0), Vector2.zero, new Vector2(0, 2));
            return rt;
        }

        // "You lose if the gate falls." -> "the gate falls."
        private static string StripLose(string lose)
        {
            if (string.IsNullOrEmpty(lose)) return "";
            const string prefix = "You lose if ";
            return lose.StartsWith(prefix) ? lose.Substring(prefix.Length) : lose;
        }

        private static Texture2D vignetteTex;

        private static Texture2D VignetteTexture()
        {
            if (vignetteTex != null) return vignetteTex;
            const int n = 64;
            vignetteTex = new Texture2D(n, n, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
            for (int y = 0; y < n; y++)
                for (int x = 0; x < n; x++)
                {
                    float dx = (x + 0.5f) / n - 0.5f, dy = (y + 0.5f) / n - 0.5f;
                    float d = Mathf.Sqrt(dx * dx * 1.2f + dy * dy * 1.6f) * 2f;
                    float a = Mathf.SmoothStep(0f, 0.7f, Mathf.Clamp01((d - 0.55f) / 0.6f));
                    vignetteTex.SetPixel(x, y, new Color(0, 0, 0, a));
                }
            vignetteTex.Apply();
            return vignetteTex;
        }

        // --- coordinate mapping: battle units <-> field pixels -----------------------------------
        private float MaxX => config.laneLength + 0.8f;
        private float ScaleX => field.rect.width / (MaxX - MinX);
        private float ScaleY => field.rect.height / (MaxY - MinY);
        private float UnitsToPixels => Mathf.Min(ScaleX, ScaleY);

        private Vector2 ToField(Vector2 battle)
        {
            float x = (battle.x - MinX) * ScaleX - field.rect.width / 2f;
            float y = (battle.y - MinY) * ScaleY - field.rect.height / 2f;
            return new Vector2(x, y);
        }

        private bool ScreenToBattle(Vector2 screen, Camera cam, out Vector2 battle)
        {
            battle = Vector2.zero;
            if (!RectTransformUtility.ScreenPointToLocalPointInRectangle(field, screen, cam, out var local)) return false;
            float x = (local.x + field.rect.width / 2f) / ScaleX + MinX;
            float y = (local.y + field.rect.height / 2f) / ScaleY + MinY;
            battle = new Vector2(x, y);
            return true;
        }
    }
}
