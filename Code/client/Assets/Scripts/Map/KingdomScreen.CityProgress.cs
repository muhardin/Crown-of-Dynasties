using System;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Package 21 — City progression on the client: the Construct list of every building and the
    // building panel (level jump, effect now and next, requirement, cost, time, builders), laid out
    // like the city-actions mockup. All numbers come from get_city.
    public partial class KingdomScreen
    {
        private static readonly Color CityShort = new Color(1f, 0.45f, 0.4f);

        private static string CityIcon(string key) => key switch
        {
            "castle" => "city", "wall" => "tower", "watchtower" => "search", "farm" => "wheat",
            "lumberMill" => "timber", "barracks" => "swords", "hospital" => "cross", "embassy" => "flag",
            "quarry" => "stone", "vault" => "chest", "academy" => "scroll", "oreMine" => "ore",
            "forge" => "hammer", "tavern" => "heroes", "market" => "coin", "siegeWorkshop" => "cannon",
            "warPavilion" => "shield", "monument" => "crown", _ => "city"
        };

        // Loads the city, then calls `build` if the same panel is still wanted.
        private async void WithCity(string panel, Action<CityInfo> build)
        {
            if (Net.LastCity != null) build(Net.LastCity);
            try
            {
                var res = await Net.GetCityAsync();
                if (this == null || OpenPanel != panel) return;
                if (res.completed != null && res.completed.Length > 0)
                    Toast("Construction finished: " + string.Join(", ", Array.ConvertAll(res.completed, k => res.city.Find(k)?.name ?? k)));
                RefreshHud();
                UpdateCityStatus();
                build(res.city);
            }
            catch (Exception e)
            {
                if (this != null) Toast("Could not load the city: " + Networking.CrownOfDynastiesClient.Describe(e));
            }
        }

        private void ShowCityConstruction()
        {
            var panel = NewPanel("cityConstruct", "Construct", new Vector2(1180, 860));
            panel.anchoredPosition = new Vector2(120, 30);
            if (Net.LastCity == null) PanelText(panel, "Loading the city…", 110, 40).alignment = TextAnchor.MiddleCenter;
            WithCity("cityConstruct", city => BuildConstructList(city));
        }

        private void BuildConstructList(CityInfo city)
        {
            var panel = NewPanel("cityConstruct", "Construct", new Vector2(1180, 860));
            panel.localScale = Vector3.one * 1.13f;
            panel.anchoredPosition = new Vector2(120, 30);
            var head = PanelText(panel, $"Builders {city.builders.busy}/{city.builders.total}   ·   Castle Lv.{city.castleLevel} of {city.maxLevel}" +
                (city.vaultProtected > 0 ? $"   ·   Vault protects {city.vaultProtected:N0} each" : ""), 50, 38, 22);
            head.alignment = TextAnchor.MiddleCenter;
            head.color = new Color(1f, 0.86f, 0.55f);

            var list = (CityBuildingInfo[])city.buildings.Clone();
            Array.Sort(list, (a, b) => a.unlockCastle != b.unlockCastle ? a.unlockCastle.CompareTo(b.unlockCastle) : 0);
            long now = CityNow;
            const float w = 366, h = 110, gap = 13, top = 98;
            for (int i = 0; i < list.Length; i++)
            {
                var b = list[i];
                int col = i % 3, row = i / 3;
                var card = UIKit.Button(panel, "", () => ShowBuilding(b.key), Color.white, 18);
                card.gameObject.name = "CityCard_" + b.key;
                HudArt.Dress(card.image, HudArt.RowCard);
                if (!b.unlocked) card.image.color = new Color(0.6f, 0.6f, 0.64f);
                var rt = (RectTransform)card.transform;
                rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
                rt.pivot = new Vector2(0, 1);
                rt.anchoredPosition = new Vector2(28 + col * (w + gap), -top - row * (h + 10));
                rt.sizeDelta = new Vector2(w, h);
                var blank = card.GetComponentInChildren<Text>();
                if (blank != null) Destroy(blank.gameObject);

                var slot = UIKit.Box(card.transform, "Slot", Color.white);
                HudArt.Dress(slot, HudArt.ItemSlot);
                slot.raycastTarget = false;
                UIKit.Anchor(slot.rectTransform, new Vector2(0, 0.5f), new Vector2(0, 0.5f), new Vector2(12, -40), new Vector2(92, 40));
                var icon = HudArt.IconImage(slot.transform, b.unlocked ? CityIcon(b.key) : "lock", Vector2.zero, 56, new Vector2(0.5f, 0.5f));
                icon.raycastTarget = false;

                var name = UIKit.Label(card.transform, b.level > 0 ? $"<b>{b.name}</b>  {UITheme.GoldTag}Lv.{b.level}</color>" : $"<b>{b.name}</b>",
                    22, UIKit.Parchment, TextAnchor.UpperLeft);
                UIKit.Anchor(name.rectTransform, Vector2.zero, Vector2.one, new Vector2(104, 50), new Vector2(-10, -10));
                name.resizeTextForBestFit = true;
                name.resizeTextMinSize = 22; // the page is scaled 1.13, so 22 is drawn at 24 px or more
                name.resizeTextMaxSize = 22;

                string status;
                Color tone = UIKit.Muted;
                if (b.upgrading)
                {
                    status = b.finishAt > now ? $"Building · {Secs(b.finishAt - now)}" : "Ready to complete";
                    tone = UIKit.Gold;
                }
                else if (!b.unlocked) status = $"Unlocks at Castle Lv.{b.unlockCastle}";
                else if (b.level >= b.maxLevel) status = "Maximum level";
                else if (b.canUpgrade) { status = b.level == 0 ? "Ready to build" : $"Upgrade to Lv.{b.level + 1}"; tone = UIKit.Good; }
                else status = b.level == 0 ? "Not built" : b.requirement.Length > 0 ? $"Needs {b.requirement}" : "Upgrade available";
                var line = UIKit.Label(card.transform, status, 22, tone, TextAnchor.LowerLeft);
                UIKit.Anchor(line.rectTransform, Vector2.zero, Vector2.one, new Vector2(104, 12), new Vector2(-10, -60));
                line.raycastTarget = false;
                name.raycastTarget = false;
            }
        }

        // Opens one building's upgrade panel (Quick Play's "build" action).
        public void OpenBuilding(string key) => ShowBuilding(key);

        private void ShowBuilding(string key)
        {
            const string id = "cityBuilding";
            var cached = Net.LastCity?.Find(key);
            var panel = NewPanel(id, cached != null ? cached.name : BuildingTitle(key), new Vector2(900, 660));
            if (cached == null) PanelText(panel, "Loading…", 110, 40).alignment = TextAnchor.MiddleCenter;
            WithCity(id, city =>
            {
                var b = city.Find(key);
                if (b != null) BuildBuildingPanel(city, b);
            });
        }

        private void BuildBuildingPanel(CityInfo city, CityBuildingInfo b)
        {
            var panel = NewPanel("cityBuilding", b.key == "castle" ? Loc.T("Castle Upgrade").ToUpperInvariant() : b.name.ToUpperInvariant(), new Vector2(900, 660));
            panel.localScale = Vector3.one * CityPanelScale;
            long now = CityNow;
            bool maxed = b.level >= b.maxLevel;

            // Level jump: "Lv 3  »  Lv 4", or "Build" for an empty plot.
            var jump = UIKit.Display(UIKit.Label(panel, maxed ? $"Lv {b.level}  ·  Maximum" : b.level == 0 ? $"Build  »  Lv 1" : $"Lv {b.level}   »   Lv {b.level + 1}",
                40, new Color(1f, 0.86f, 0.5f), TextAnchor.MiddleCenter, FontStyle.Bold));
            UIKit.Anchor(jump.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(28, -118), new Vector2(-28, -56));
            var summary = PanelText(panel, b.summary, 118, 34, 20);
            summary.alignment = TextAnchor.MiddleCenter;
            summary.color = UIKit.Muted;

            // Effect now / next.
            var effects = Card(panel, "Effects", 160, 118);
            EffectLine(effects, "Now", b.level > 0 ? b.effectNow : "Not built yet", 0);
            EffectLine(effects, "Next", maxed ? "—" : b.effectNext, 1);

            // Requirements.
            var req = Card(panel, "Requirements", 290, 76);
            string need; bool met;
            if (!b.unlocked) { need = $"Castle Lv.{b.unlockCastle}"; met = false; }
            else if (b.requirement.Length > 0) { need = b.requirement; met = b.reason.IndexOf("Raise the", StringComparison.Ordinal) < 0; }
            else { need = b.key == "castle" ? "None" : $"Castle Lv.{Math.Max(1, b.level + 1)}"; met = true; }
            var reqIcon = HudArt.IconImage(req, met ? "check" : "cross", new Vector2(36, -11), 34, new Vector2(0, 0.5f));
            reqIcon.raycastTarget = false;
            var reqText = UIKit.Label(req, need, 22, met ? UIKit.Parchment : CityShort, TextAnchor.MiddleLeft);
            UIKit.Anchor(reqText.rectTransform, Vector2.zero, Vector2.one, new Vector2(66, 0), new Vector2(-16, -22));

            // Cost and time.
            var cost = Card(panel, "Cost", 378, 92);
            if (!maxed)
            {
                var wallet = Net.CurrentKingdom?.resources;
                var parts = new (string icon, int amount, int have)[]
                {
                    ("food", b.cost.food, wallet?.food ?? 0), ("timber", b.cost.timber, wallet?.timber ?? 0),
                    ("stone", b.cost.stone, wallet?.stone ?? 0), ("gold", b.cost.gold, wallet?.gold ?? 0)
                };
                float x = 24;
                foreach (var part in parts)
                {
                    if (part.amount <= 0) continue;
                    HudArt.IconImage(cost, part.icon, new Vector2(x + 20, -8), 40, new Vector2(0, 0.5f)).raycastTarget = false;
                    var amount = UIKit.Label(cost, part.amount.ToString("N0"), 22, part.have >= part.amount ? UIKit.Parchment : CityShort, TextAnchor.MiddleLeft, FontStyle.Bold);
                    UIKit.Anchor(amount.rectTransform, new Vector2(0, 0), new Vector2(0, 1), new Vector2(x + 46, 0), new Vector2(x + 190, -16));
                    x += 196;
                }
                HudArt.IconImage(cost, "hourglass", new Vector2(-170, -8), 38, new Vector2(1, 0.5f)).raycastTarget = false;
                var time = UIKit.Label(cost, Secs(b.seconds), 22, UIKit.Parchment, TextAnchor.MiddleLeft, FontStyle.Bold);
                UIKit.Anchor(time.rectTransform, new Vector2(1, 0), Vector2.one, new Vector2(-146, 0), new Vector2(-12, -16));
            }
            else
            {
                var done = UIKit.Label(cost, "This building is at the v1.0 maximum.", 22, UIKit.Muted, TextAnchor.MiddleCenter);
                UIKit.Stretch(done.rectTransform, 16, 0, 16, 16);
            }

            var builders = PanelText(panel, $"Builders {city.builders.busy}/{city.builders.total}", 474, 28, 20);
            builders.alignment = TextAnchor.MiddleCenter;
            builders.color = UIKit.Muted;

            // Action.
            if (b.upgrading)
            {
                if (b.finishAt > now)
                    StartCityCountdown(PanelText(panel, "", 500, 36, 24), b.level == 0 ? "Building" : $"Upgrading to Lv.{b.level + 1}", b.finishAt, () => ShowBuilding(b.key));
                else
                    DesignAction(panel, "Complete upgrade", "check", () => _ = RunCityAction(() => Net.CompleteBuildingAsync(b.key), () => ShowBuilding(b.key)), "Button_Complete upgrade");
            }
            else if (!maxed)
            {
                var go = DesignAction(panel, b.level == 0 ? "Build" : "Upgrade", "arrow_up", () => _ = RunCityAction(() => Net.UpgradeBuildingAsync(b.key), () => ShowBuilding(b.key)), "Button_Start upgrade", 400);
                go.interactable = b.canUpgrade;
                if (!b.canUpgrade)
                {
                    var why = PanelText(panel, b.reason, 502, 34, 19);
                    why.alignment = TextAnchor.MiddleCenter;
                    why.color = CityShort;
                }
            }
            if (b.key == "castle")
            {
                var details = PanelButton(panel, "City details", ShowCityInfo, 690, 36, 180, HudButton);
                details.gameObject.AddComponent<NoAutoStyle>();
                HudArt.Dress(details.image, HudArt.ButtonBlue);
                HudArt.OutlineLabel(details);
            }
        }

        // A navy card with a small gold caption, `top` px from the panel's top.
        private RectTransform Card(RectTransform panel, string caption, float top, float height)
        {
            var card = UIKit.Box(panel, "Card_" + caption, Color.white);
            HudArt.Dress(card, HudArt.RowCard);
            card.raycastTarget = false;
            UIKit.Anchor(card.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(40, -top - height), new Vector2(-40, -top));
            var label = UIKit.Label(card.transform, caption.ToUpperInvariant(), 19, new Color(0.94f, 0.78f, 0.42f), TextAnchor.UpperLeft, FontStyle.Bold);
            UIKit.Anchor(label.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(18, -26), new Vector2(-18, -6));
            label.raycastTarget = false;
            return card.rectTransform;
        }

        private static void EffectLine(RectTransform card, string tag, string text, int row)
        {
            var t = UIKit.Label(card, $"{UITheme.GoldTag}<b>{tag}</b></color>   {text}", 21, UIKit.Parchment, TextAnchor.MiddleLeft);
            UIKit.Anchor(t.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(20, -64 - row * 40), new Vector2(-16, -30 - row * 40));
            t.resizeTextForBestFit = true;
            t.resizeTextMinSize = 17;
            t.resizeTextMaxSize = 21;
            t.raycastTarget = false;
        }
    }
}
