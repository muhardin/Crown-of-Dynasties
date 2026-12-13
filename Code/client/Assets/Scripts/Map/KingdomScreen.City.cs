using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    public partial class KingdomScreen
    {
        private RectTransform cityView;
        private Button cityNav;
        private Image cityNavIcon;
        private bool cityBusy;
        private Text cityCountdown;
        private long cityDeadline;
        private string cityCountdownPanel, cityCountdownLabel;
        private Action cityCountdownFinished;
        private string selectedPlot;
        private readonly Dictionary<string, Button> cityPlots = new Dictionary<string, Button>();

        public bool IsCityVisible => cityView != null && cityView.gameObject.activeSelf;

        private long CityNow => Map.Data != null ? (long)Map.ServerNow : DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        public void ToggleCityView()
        {
            bool show = !IsCityVisible;
            if (!show && WorldLocked)
            {
                var panel = NewPanel("worldLocked", "Kingdom Map", new Vector2(780, 300));
                PanelText(panel, "Clear Campaign Chapter 1 to open the Kingdom map.", 88, 72);
                PanelButton(panel, "Open Campaign", () => _ = flow.OpenCampaign(), 28, 28, 290);
                return;
            }
            ClosePanel();
            if (show && cityView == null) BuildCityView();
            cityView.gameObject.SetActive(show);
            Map.gameObject.SetActive(!show);
            ApplyHudContext(); // §22.4: same HUD in both views; the round button and tools follow the context
            if (show) UpdateCityStatus();
        }

        private void BuildCityView()
        {
            cityView = UIKit.Rect(transform, "CityView");
            UIKit.Stretch(cityView);
            cityView.SetSiblingIndex(hud.GetSiblingIndex());

            bool melaka = Net.CurrentKingdom?.nation == "malaysia";
            // The painting and the building labels sit on a layer the player can drag and pinch-zoom.
            cityContent = UIKit.Rect(cityView, "CityContent");
            UIKit.Stretch(cityContent);
            var art = UIKit.Picture(cityContent, melaka ? "Art/melaka-reference-city" : "Art/melaka-city-interior");
            UIKit.Stretch(art.rectTransform);
            art.raycastTarget = true; // catches drags on open ground
            cityPanZoom = cityView.gameObject.AddComponent<CityPanZoom>();

            AddCityPlot("castle", melaka ? new Vector2(0.43f, 0.62f) : new Vector2(0.50f, 0.68f), () => ShowBuilding("castle"));
            AddCityPlot("barracks", melaka ? new Vector2(0.23f, 0.43f) : new Vector2(0.26f, 0.49f), ShowCityBarracks);
            AddCityPlot("forge", melaka ? new Vector2(0.47f, 0.31f) : new Vector2(0.49f, 0.34f), () => _ = ShowForge());
            AddCityPlot("hospital", melaka ? new Vector2(0.81f, 0.36f) : new Vector2(0.80f, 0.46f), () => _ = ShowCityHospital());
            AddCityPlot("farm", melaka ? new Vector2(0.86f, 0.68f) : new Vector2(0.77f, 0.71f), () => ShowBuilding("farm"));
            AddCityPlot("lumberMill", melaka ? new Vector2(0.36f, 0.17f) : new Vector2(0.17f, 0.24f), () => ShowBuilding("lumberMill"));
            AddCityPlot("monument", melaka ? new Vector2(0.59f, 0.40f) : new Vector2(0.57f, 0.56f), () => _ = ShowMonument("chronicle"));
            AddCityPlot("wall", melaka ? new Vector2(0.16f, 0.22f) : new Vector2(0.63f, 0.21f), () => ShowBuilding("wall"));
            // Package 21: every other building gets a spot too, shown once the Castle unlocks it.
            foreach (var (key, at) in ExtraPlots(melaka))
            {
                string k = key;
                AddCityPlot(k, at, () => ShowBuilding(k));
            }
            // Labels grow more slowly than the painting, so they stay readable at every zoom.
            cityPanZoom.ZoomChanged = zoom =>
            {
                foreach (var plot in cityPlots.Values) plot.transform.localScale = Vector3.one / Mathf.Sqrt(zoom);
            };
            cityPanZoom.StartZoom = 1f;
            cityPanZoom.Init(cityContent, cityView);
            // §22.5: no CITY title, back arrow, second tab bar or extra round buttons: the dock's round
            // button returns to the World Map, and the City's tools (Build, Overview, …) live in the tool grid.
        }

        private RectTransform cityContent;
        private CityPanZoom cityPanZoom;

        // One building's label in the mockup's style: a gold-rimmed tag, a round status icon on its left
        // (hammer while upgrading or training, green check when ready, red cross for wounded) and a
        // progress bar while something runs.
        private sealed class CityBadge
        {
            public Image Plate, Icon;
            public RectTransform Bar;
            public Image Fill;
        }

        private readonly Dictionary<string, CityBadge> cityBadges = new Dictionary<string, CityBadge>();

        private void AddCityPlot(string key, Vector2 at, Action action)
        {
            var plot = UIKit.Button(cityContent, BuildingTitle(key), () =>
            {
                selectedPlot = key;
                UpdateCityStatus();
                action();
            }, HudInk, UITheme.LabelSize);
            plot.gameObject.name = "CityPlot_" + key;
            var rect = plot.GetComponent<RectTransform>();
            float reach = key == "castle" ? 155f : key == "monument" ? 55f : 102f;
            UIKit.Anchor(rect, at, at, new Vector2(-139, -40), new Vector2(139, Mathf.Max(reach, 60f)));
            var hitArea = plot.GetComponent<Image>();
            hitArea.color = Color.clear;
            var plate = UIKit.Box(rect, "PlotLabel", Color.white);
            HudArt.Dress(plate, HudArt.LabelRibbon);
            plate.raycastTarget = false;
            UIKit.Anchor(plate.rectTransform, Vector2.zero, Vector2.right, new Vector2(18, 0), new Vector2(0, 76));
            var text = plot.GetComponentInChildren<Text>();
            text.transform.SetParent(plate.transform, false);
            UIKit.Stretch(text.rectTransform, 44, 3, 22, 3);
            text.fontStyle = FontStyle.Bold;
            text.color = Color.white;
            text.alignment = TextAnchor.MiddleCenter;
            text.supportRichText = true;
            // Long names (Watchtower, Siege Workshop) shrink to fit instead of breaking mid-word.
            text.resizeTextForBestFit = true;
            text.resizeTextMinSize = 18;
            text.resizeTextMaxSize = UITheme.LabelSize;

            // Design: a round badge with the building's own icon on the ribbon's left end.
            var badgeRoot = UIKit.Rect(rect, "BuildingIcon");
            badgeRoot.anchorMin = badgeRoot.anchorMax = new Vector2(0, 0);
            badgeRoot.pivot = new Vector2(0.5f, 0.5f);
            badgeRoot.anchoredPosition = new Vector2(26, 31);
            badgeRoot.sizeDelta = new Vector2(70, 70);
            var badgeFace = badgeRoot.gameObject.AddComponent<Image>();
            badgeFace.sprite = HudArt.BuildingBadge;
            badgeFace.raycastTarget = false;
            HudArt.IconImage(badgeRoot, BuildingIcon(key), Vector2.zero, 42, new Vector2(0.5f, 0.5f)).raycastTarget = false;
            text.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.8f);

            var bar = UIKit.Rect(plate.transform, "Progress");
            UIKit.Anchor(bar, Vector2.zero, Vector2.right, new Vector2(48, 9), new Vector2(-26, 16));
            var trough = UIKit.Box(bar, "Trough", new Color(0.02f, 0.02f, 0.02f, 0.9f));
            UIKit.Stretch(trough.rectTransform);
            trough.raycastTarget = false;
            var fill = UIKit.Box(bar, "Fill", new Color(0.95f, 0.74f, 0.3f));
            fill.raycastTarget = false;
            fill.rectTransform.anchorMin = Vector2.zero;
            fill.rectTransform.anchorMax = new Vector2(0, 1);
            fill.rectTransform.offsetMin = fill.rectTransform.offsetMax = Vector2.zero;
            bar.gameObject.SetActive(false);

            var ring = UIKit.Rect(rect, "StatusIcon");
            ring.anchorMin = ring.anchorMax = new Vector2(0, 0);
            ring.pivot = new Vector2(0.5f, 0.5f);
            ring.anchorMin = ring.anchorMax = new Vector2(1, 0);
            ring.anchoredPosition = new Vector2(-4, 66);
            ring.sizeDelta = new Vector2(48, 48);
            var round = ring.gameObject.AddComponent<Image>();
            round.sprite = NationRound;
            round.raycastTarget = false;
            var icon = HudArt.IconImage(ring, "hammer", Vector2.zero, 30, new Vector2(0.5f, 0.5f));
            ring.gameObject.SetActive(false);

            plot.targetGraphic = plate;
            cityPlots.Add(key, plot);
            cityBadges[key] = new CityBadge { Plate = round, Icon = icon, Bar = bar, Fill = fill };
        }

        private static void SetBadge(CityBadge badge, string icon, float progress, int lines = 2)
        {
            // Two 26 px lines (name, level) fit 76; a 24 px status line adds 28 and a running timer's bar 16 more.
            var plate = badge.Bar.parent as RectTransform;
            plate.offsetMax = new Vector2(0, 76 + Mathf.Max(0, lines - 2) * 28 + (progress >= 0f ? 16 : 0));
            var label = plate.GetComponentInChildren<Text>();
            if (label != null)
            {
                UIKit.Stretch(label.rectTransform, 44, progress >= 0f ? 20 : 3, 22, 3); // (left, bottom, right, top): clear the bar
                label.verticalOverflow = VerticalWrapMode.Overflow;
                label.lineSpacing = 0.9f;
            }
            badge.Plate.gameObject.SetActive(icon != null);
            if (icon != null) badge.Icon.sprite = HudArt.Icon(icon);
            badge.Bar.gameObject.SetActive(progress >= 0f);
            if (progress >= 0f) badge.Fill.rectTransform.anchorMax = new Vector2(Mathf.Clamp01(progress), 1);
        }

        private static float Progress(long startAt, long finishAt, long now) =>
            startAt > 0 && finishAt > startAt ? (float)(now - startAt) / (finishAt - startAt) : -1f;

        // Castle level that unlocks each building (mirrors city.ts); 1 = open from the start.
        public static int UnlockCastleOf(string key)
        {
            switch (key)
            {
                case "quarry": return 3;
                case "vault": return 4;
                case "academy": return 5;
                case "oreMine": case "forge": return 6;
                case "tavern": return 7;
                case "market": return 8;
                case "siegeWorkshop": return 9;
                case "warPavilion": return 10;
                case "monument": return 15;
                default: return 1;
            }
        }

        public static readonly string[] ExtraPlotKeys =
            { "watchtower", "embassy", "quarry", "vault", "academy", "oreMine", "tavern", "market", "siegeWorkshop", "warPavilion" };

        // Open ground on each painting, clear of the HUD at the default zoom.
        private static IEnumerable<(string, Vector2)> ExtraPlots(bool melaka)
        {
            var spots = melaka
                ? new[] { new Vector2(0.07f, 0.56f), new Vector2(0.70f, 0.55f), new Vector2(0.09f, 0.38f), new Vector2(0.33f, 0.60f), new Vector2(0.62f, 0.26f),
                          new Vector2(0.27f, 0.30f), new Vector2(0.74f, 0.42f), new Vector2(0.60f, 0.54f), new Vector2(0.10f, 0.12f), new Vector2(0.86f, 0.60f) }
                : new[] { new Vector2(0.10f, 0.58f), new Vector2(0.66f, 0.36f), new Vector2(0.09f, 0.40f), new Vector2(0.36f, 0.60f), new Vector2(0.41f, 0.46f),
                          new Vector2(0.30f, 0.36f), new Vector2(0.72f, 0.60f), new Vector2(0.64f, 0.46f), new Vector2(0.12f, 0.12f), new Vector2(0.86f, 0.60f) };
            for (int i = 0; i < ExtraPlotKeys.Length; i++) yield return (ExtraPlotKeys[i], spots[i]);
        }

        private static string BuildingIcon(string key)
        {
            switch (key)
            {
                case "castle": return "crown";
                case "barracks": return "swords";
                case "forge": return "hammer";
                case "hospital": return "cross";
                case "farm": return "wheat";
                case "lumberMill": return "timber";
                case "monument": return "lock";
                case "wall": return "shield";
                case "watchtower": return "search";
                case "embassy": return "guild";
                case "quarry": return "stone";
                case "vault": return "lock";
                case "academy": return "scroll";
                case "oreMine": return "ore";
                case "tavern": return "heroes";
                case "market": return "gold";
                case "siegeWorkshop": return "hammer";
                case "warPavilion": return "flag";
                default: return "house";
            }
        }

        private static string BuildingTitle(string key)
        {
            switch (key)
            {
                case "castle": return "Palace";
                case "wall": return "Wall & Gate";
                case "lumberMill": return "Lumber Mill";
                case "monument": return "Monument · Locked";
                case "oreMine": return "Ore Mine";
                case "siegeWorkshop": return "Siege Workshop";
                case "warPavilion": return "War Pavilion";
                default: return char.ToUpperInvariant(key[0]) + key.Substring(1);
            }
        }

        private BuildingState CityBuilding(string key)
        {
            var b = Net.CurrentKingdom?.buildings;
            if (b == null) return null;
            switch (key)
            {
                case "castle": return b.castle;
                case "wall": return b.wall;
                case "farm": return b.farm;
                case "lumberMill": return b.lumberMill;
                case "barracks": return b.barracks;
                case "hospital": return b.hospital;
                case "watchtower": return b.watchtower;
                case "embassy": return b.embassy;
                case "quarry": return b.quarry;
                case "vault": return b.vault;
                case "academy": return b.academy;
                case "oreMine": return b.oreMine;
                case "forge": return b.forge;
                case "tavern": return b.tavern;
                case "market": return b.market;
                case "siegeWorkshop": return b.siegeWorkshop;
                case "warPavilion": return b.warPavilion;
                case "monument": return b.monument;
                default: return null;
            }
        }

        private void UpdateCityStatus()
        {
            if (!IsCityVisible) return;
            var k = Net.CurrentKingdom;
            var recovery = Map.Data?.mine;
            UpdateCityCountdown();
            long now = CityNow;
            int castleLevel = k?.buildings?.castle?.level ?? 1;
            foreach (var entry in cityPlots)
            {
                // Package 21: a building's spot appears once the Castle unlocks it.
                bool open = castleLevel >= UnlockCastleOf(entry.Key) || entry.Key == "monument" || entry.Key == "forge";
                if (entry.Value.gameObject.activeSelf != open) entry.Value.gameObject.SetActive(open);
                if (!open) continue;
                var b = CityBuilding(entry.Key);
                string title = Loc.T(BuildingTitle(entry.Key)).ToUpperInvariant();
                if (b != null && b.level > 0) title += $"\n<size={UITheme.BodySize}>{UITheme.MutedTag}(LVL {b.level})</color></size>";
                string status = "", icon = null;
                float progress = -1f;
                if (b != null && b.upgradeFinishAt > 0)
                {
                    bool running = b.upgradeFinishAt > now;
                    status = running ? $"Upgrading {Secs(b.upgradeFinishAt - now)}" : "Upgrade ready";
                    icon = running ? "hammer" : "check";
                    if (running) progress = Progress(b.upgradeStartAt, b.upgradeFinishAt, now);
                }
                if (entry.Key == "barracks" && k?.trainingQueue != null)
                {
                    bool running = k.trainingQueue.finishAt > now;
                    string training = running ? $"Training {Secs(k.trainingQueue.finishAt - now)}" : "Troops ready";
                    status = status.Length == 0 ? training : status + " · " + training;
                    if (icon == null || !running) icon = running ? "campaign" : "check";
                    if (running && progress < 0f) progress = Progress(k.trainingQueue.startAt, k.trainingQueue.finishAt, now);
                }
                if (entry.Key == "hospital")
                {
                    bool healing = recovery?.healing != null && recovery.healing.Active && recovery.healing.finishAt > now;
                    string patients = healing ? $"Healing {Secs(recovery.healing.finishAt - now)}"
                        : recovery?.wounded != null && recovery.wounded.Total > 0 ? $"{recovery.wounded.Total} wounded" : "";
                    if (patients.Length > 0)
                    {
                        status = status.Length == 0 ? patients : status + "  |  " + patients;
                        icon = "cross";
                        if (healing) progress = Progress(recovery.healing.startAt, recovery.healing.finishAt, now);
                    }
                }
                int lines = title.Split('\n').Length + (status.Length > 0 ? 1 : 0);
                if (cityBadges.TryGetValue(entry.Key, out var badge)) SetBadge(badge, icon, progress, lines);
                var label = entry.Value.GetComponentInChildren<Text>();
                if (label != null) label.color = entry.Key == selectedPlot || status.Length > 0 ? UIKit.Gold : UIKit.Parchment;
                UIKit.SetButtonLabel(entry.Value, status.Length == 0 ? title : $"{title}\n<size={UITheme.BodySize}>{status}</size>");
            }
            UpdateChatBar();
        }

        private void StartCityCountdown(Text label, string caption, long finishAt, Action completed)
        {
            cityCountdown = label;
            cityCountdownPanel = OpenPanel;
            cityCountdownLabel = caption;
            cityDeadline = finishAt;
            cityCountdownFinished = completed;
            UpdateCityCountdown();
        }

        private void UpdateCityCountdown()
        {
            if (cityCountdown == null || OpenPanel != cityCountdownPanel) return;
            var left = cityDeadline - CityNow;
            if (left > 0)
            {
                cityCountdown.text = $"{cityCountdownLabel} · {Secs(left)} remaining";
                return;
            }

            cityCountdown = null;
            cityCountdownFinished();
        }

        private async Task RunCityAction(Func<Task> action, Action reopen)
        {
            if (cityBusy) return;
            cityBusy = true;
            string panel = OpenPanel;
            string plot = selectedPlot;
            try
            {
                await action();
                if (this == null) return;
                RefreshHud();
                UpdateCityStatus();
                if (IsCityVisible && OpenPanel == panel && selectedPlot == plot) reopen();
            }
            catch (Exception error)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(error));
            }
            finally { cityBusy = false; }
        }
    }
}
