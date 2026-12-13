using System;
using System.Threading.Tasks;
using CrownOfDynasties.Core;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Building panels drawn after Assets/UI/Design Boards/city-actions.png: an ornate navy panel on the
    // right of the city with a centred caps title, gold section captions, navy cards for costs and
    // lists, and one big gold action button with an icon (TRAIN, HEAL, UPGRADE, CRAFT).
    public partial class KingdomScreen
    {
        private static readonly Vector2 CityPanelSize = new Vector2(760, 740);
        // The cards are drawn to the mockup's sizes and shown larger, so text and buttons reach §22.2.
        private const float CityPanelScale = 1.28f;
        private static readonly Color CaptionGold = new Color(0.96f, 0.8f, 0.45f);

        private RectTransform CityPanel(string id, string title)
        {
            var panel = NewPanel(id, title.ToUpperInvariant(), CityPanelSize);
            panel.localScale = Vector3.one * CityPanelScale;
            panel.anchoredPosition = new Vector2(450, -20);
            return panel;
        }

        private Text Caption(RectTransform panel, string text, float top)
        {
            var t = UIKit.Label(panel, Loc.T(text).ToUpperInvariant(), 22, CaptionGold, TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Anchor(t.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(44, -top - 30), new Vector2(-44, -top));
            t.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.85f);
            t.raycastTarget = false;
            return t;
        }

        // The big gold button at the bottom of a building panel: icon on the left, caps label.
        private Button DesignAction(RectTransform panel, string label, string icon, Action onClick, string name = null, float width = 440)
        {
            var b = UIKit.Button(panel, label, onClick, Color.white, 36);
            b.gameObject.AddComponent<NoAutoStyle>();
            HudArt.Dress(b.image, HudArt.ButtonGold);
            if (name != null) b.gameObject.name = name;
            var rt = (RectTransform)b.transform;
            rt.anchorMin = rt.anchorMax = new Vector2(0.5f, 0);
            rt.pivot = new Vector2(0.5f, 0);
            rt.anchoredPosition = new Vector2(0, 30);
            rt.sizeDelta = new Vector2(width, 92);
            HudArt.IconImage(rt, icon, new Vector2(74, 2), 58).raycastTarget = false;
            var text = b.GetComponentInChildren<Text>();
            text.text = Loc.T(label).ToUpperInvariant();
            text.fontStyle = FontStyle.Bold;
            text.color = Color.white;
            text.alignment = TextAnchor.MiddleCenter;
            UIKit.Stretch(text.rectTransform, 110, 0, 40, 0);
            text.gameObject.AddComponent<Outline>().effectColor = new Color(0.25f, 0.13f, 0.02f, 0.95f);
            return b;
        }

        // Icon + amount pair inside a card; red when the player cannot pay it.
        private Text IconAmount(RectTransform card, string icon, string amount, bool enough, float x, float y = -8)
        {
            HudArt.IconImage(card, icon, new Vector2(x + 20, y), 40, new Vector2(0, 0.5f)).raycastTarget = false;
            var t = UIKit.Label(card, amount, 23, enough ? UIKit.Parchment : CityShort, TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Anchor(t.rectTransform, new Vector2(0, 0.5f), new Vector2(0, 0.5f), new Vector2(x + 46, y - 20), new Vector2(x + 200, y + 20));
            t.raycastTarget = false;
            return t;
        }

        private static string Compact(long n) => n >= 1_000_000 ? (n / 1_000_000f).ToString("0.#") + "M" : n >= 10_000 ? (n / 1000f).ToString("0.#") + "K" : n.ToString("N0");

        // ------------------------------------------------------------------ Barracks

        private string barracksType = "infantry";
        private int barracksCount = 10;

        private float TierCost(string type)
        {
            var tiers = Net.LastProgression?.tiers;
            if (tiers != null) foreach (var t in tiers) if (t.type == type && t.cost > 0) return t.cost;
            return 1f;
        }

        private int TierOf(string type)
        {
            var tiers = Net.LastProgression?.tiers;
            if (tiers != null) foreach (var t in tiers) if (t.type == type) return Mathf.Max(1, t.tier);
            return 1;
        }

        private void ShowCityBarracks()
        {
            var k = Net.CurrentKingdom;
            var b = k?.buildings?.barracks;
            if (b == null) return;
            var panel = CityPanel("cityBarracks", "Barracks");
            var sub = PanelText(panel, $"{Loc.T("Level")} {b.level}  ·  {Loc.T("Garrison")} {k.troops.infantry} / {k.troops.ranged} / {k.troops.cavalry}", 74, 30, 19);
            sub.alignment = TextAnchor.MiddleCenter;
            sub.color = UIKit.Muted;

            Caption(panel, "Train Troops", 110);
            string[] types = { "infantry", "ranged", "cavalry" };
            string[] icons = { "sword", "bow", "horseshoe" };
            const float cardW = 200, gap = 16;
            float x0 = (CityPanelSize.x - 3 * cardW - 2 * gap) / 2;
            for (int i = 0; i < types.Length; i++)
            {
                string type = types[i];
                bool picked = type == barracksType;
                var card = UIKit.Button(panel, "", () => { barracksType = type; ShowCityBarracks(); }, Color.white, 10);
                card.gameObject.name = "TroopCard_" + type;
                card.gameObject.AddComponent<NoAutoStyle>();
                HudArt.Dress(card.image, picked ? HudArt.ButtonGold : HudArt.RowCard);
                var rt = (RectTransform)card.transform;
                UIKit.Anchor(rt, new Vector2(0, 1), new Vector2(0, 1), new Vector2(x0 + i * (cardW + gap), -146 - 150), new Vector2(x0 + i * (cardW + gap) + cardW, -146));
                HudArt.IconImage(rt, icons[i], new Vector2(0, 18), 78, new Vector2(0.5f, 0.5f)).raycastTarget = false;
                var name = card.GetComponentInChildren<Text>();
                name.text = Loc.T(char.ToUpperInvariant(type[0]) + type.Substring(1)).ToUpperInvariant();
                name.fontSize = 21;
                name.fontStyle = FontStyle.Bold;
                name.color = Color.white;
                name.alignment = TextAnchor.LowerCenter;
                UIKit.Stretch(name.rectTransform, 4, 12, 4, 0);
                name.gameObject.AddComponent<Outline>().effectColor = new Color(0, 0, 0, 0.85f);
                var tier = UIKit.Label(rt, "T" + TierOf(type), 19, CaptionGold, TextAnchor.UpperRight, FontStyle.Bold);
                UIKit.Stretch(tier.rectTransform, 0, 0, 12, 8);
                tier.raycastTarget = false;
            }

            // JsonUtility turns a null queue into an empty object, so an idle Barracks has amount 0.
            var training = k.trainingQueue;
            if (training != null && training.amount > 0 && !string.IsNullOrEmpty(training.troopType))
            {
                var card = Card(panel, "Training", 326, 130);
                long left = training.finishAt - CityNow;
                var line = UIKit.Label(card, "", 22, UIKit.Parchment, TextAnchor.MiddleLeft, FontStyle.Bold);
                UIKit.Anchor(line.rectTransform, Vector2.zero, Vector2.one, new Vector2(84, 50), new Vector2(-18, -34));
                HudArt.IconImage(card, "campaign", new Vector2(44, -10), 52, new Vector2(0, 0.5f)).raycastTarget = false;
                var bar = UIKit.Box(card, "Progress", new Color(0.02f, 0.02f, 0.03f, 0.9f));
                bar.raycastTarget = false;
                UIKit.Anchor(bar.rectTransform, Vector2.zero, Vector2.right, new Vector2(84, 22), new Vector2(-18, 40));
                var fill = UIKit.Box(bar.transform, "Fill", new Color(0.98f, 0.76f, 0.28f));
                fill.raycastTarget = false;
                float p = Mathf.Clamp01(Progress(training.startAt, training.finishAt, CityNow));
                fill.rectTransform.anchorMin = Vector2.zero;
                fill.rectTransform.anchorMax = new Vector2(left > 0 ? p : 1f, 1);
                fill.rectTransform.offsetMin = fill.rectTransform.offsetMax = Vector2.zero;
                string what = $"{Loc.T("Training")} {training.amount} {Loc.T(char.ToUpperInvariant(training.troopType[0]) + training.troopType.Substring(1))}";
                if (left > 0) StartCityCountdown(line, what, training.finishAt, ShowCityBarracks);
                else
                {
                    line.text = Loc.T("Training complete. Troops are ready for the garrison.");
                    DesignAction(panel, "Collect troops", "check", () => _ = RunCityAction(Net.CompleteTrainingAsync, ShowCityBarracks));
                }
                UpgradeLink(panel, b.level);
                return;
            }

            float m = TierCost(barracksType);
            var wallet = k.resources;
            int max = Mathf.Min(500, Mathf.FloorToInt(Mathf.Min(wallet.food / (10f * m), wallet.timber / (5f * m))));
            barracksCount = max < 1 ? 0 : Mathf.Clamp(barracksCount, 1, max);

            Caption(panel, "Count", 316);
            Text value = null, foodText = null, timberText = null;
            Slider slider = null;
            void Show(int n)
            {
                barracksCount = n;
                if (value != null) value.text = n.ToString("N0");
                if (foodText != null) foodText.text = Compact(Mathf.RoundToInt(n * 10 * m));
                if (timberText != null) timberText.text = Compact(Mathf.RoundToInt(n * 5 * m));
            }
            var minus = SmallGold(panel, "−", () => { if (slider != null) slider.value = Mathf.Max(1, slider.value - 1); }, "Button_Count minus", 44, 346);
            var plus = SmallGold(panel, "+", () => { if (slider != null) slider.value = Mathf.Min(slider.maxValue, slider.value + 1); }, "Button_Count plus", CityPanelSize.x - 44 - 56, 346);
            slider = CountSlider(panel, 112, 346, CityPanelSize.x - 112 - 220, Mathf.Max(1, max), Mathf.Max(1, barracksCount));
            var box = UIKit.Box(panel, "CountValue", Color.white);
            HudArt.Dress(box, HudArt.RowCard);
            box.raycastTarget = false;
            UIKit.Anchor(box.rectTransform, new Vector2(1, 1), new Vector2(1, 1), new Vector2(-212, -346 - 56), new Vector2(-112, -346));
            value = UIKit.Label(box.transform, "", 24, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(value.rectTransform);
            slider.onValueChanged.AddListener(v => Show(Mathf.RoundToInt(v)));
            slider.interactable = minus.interactable = plus.interactable = max >= 1;

            var cost = Card(panel, "Cost", 424, 96);
            foodText = IconAmount(cost, "food", "", wallet.food >= 10 * m, 30);
            timberText = IconAmount(cost, "timber", "", wallet.timber >= 5 * m, 250);
            Show(barracksCount);
            if (max < 1)
            {
                var why = PanelText(panel, Loc.T("Not enough Food and Timber for one troop."), 522, 24, 19);
                why.alignment = TextAnchor.MiddleCenter;
                why.color = CityShort;
            }
            UpgradeLink(panel, b.level);

            var train = DesignAction(panel, "Train", "swords", () => _ = RunCityAction(
                () => Net.TrainTroopsAsync(barracksType, barracksCount), ShowCityBarracks), "Button_Train");
            train.interactable = b.level > 0 && max >= 1 && barracksCount >= 1;
        }

        private void UpgradeLink(RectTransform panel, int level)
        {
            var up = UIKit.Button(panel, "Upgrade options", () => ShowBuilding("barracks"), Color.white, 20);
            up.image.raycastPadding = new Vector4(0, -12, 0, -12); // a finger-sized tap area
            up.gameObject.AddComponent<NoAutoStyle>();
            HudArt.Dress(up.image, HudArt.ButtonBlue);
            UIKit.Anchor((RectTransform)up.transform, new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Vector2(-130, 140), new Vector2(130, 192));
            HudArt.OutlineLabel(up);
        }

        private Button SmallGold(RectTransform panel, string label, Action onClick, string name, float x, float top)
        {
            var b = UIKit.Button(panel, label, onClick, Color.white, 34);
            b.image.raycastPadding = new Vector4(-10, -10, -10, -10);
            b.gameObject.name = name;
            b.gameObject.AddComponent<NoAutoStyle>();
            HudArt.Dress(b.image, HudArt.ButtonGold);
            UIKit.Anchor((RectTransform)b.transform, new Vector2(0, 1), new Vector2(0, 1), new Vector2(x, -top - 56), new Vector2(x + 56, -top));
            HudArt.OutlineLabel(b);
            return b;
        }

        private static Slider CountSlider(RectTransform panel, float x, float top, float width, int max, int value)
        {
            var root = UIKit.Rect(panel, "CountSlider");
            UIKit.Anchor(root, new Vector2(0, 1), new Vector2(0, 1), new Vector2(x, -top - 56), new Vector2(x + width, -top));
            var track = UIKit.Box(root, "Track", new Color(0.02f, 0.03f, 0.06f, 0.95f));
            UIKit.Stretch(track.rectTransform, 0, 20, 0, 20);
            track.gameObject.AddComponent<Outline>().effectColor = new Color(HudArt.GoldDeep.r, HudArt.GoldDeep.g, HudArt.GoldDeep.b, 0.8f);
            var fillArea = UIKit.Rect(root, "FillArea");
            UIKit.Stretch(fillArea, 4, 22, 4, 22);
            var fill = UIKit.Box(fillArea, "Fill", new Color(0.98f, 0.76f, 0.28f));
            fill.rectTransform.sizeDelta = Vector2.zero;
            var handleArea = UIKit.Rect(root, "HandleArea");
            UIKit.Stretch(handleArea, 18, 0, 18, 0);
            var handle = UIKit.Dot(handleArea, "Handle", new Color(1f, 0.86f, 0.45f), 44);
            handle.rectTransform.sizeDelta = new Vector2(44, 0);
            handle.gameObject.AddComponent<Outline>().effectColor = new Color(0.3f, 0.18f, 0.03f);
            var s = root.gameObject.AddComponent<Slider>();
            s.fillRect = fill.rectTransform;
            s.handleRect = handle.rectTransform;
            s.targetGraphic = handle;
            s.direction = Slider.Direction.LeftToRight;
            s.wholeNumbers = true;
            s.minValue = 1;
            s.maxValue = Mathf.Max(1, max);
            s.value = Mathf.Clamp(value, 1, max);
            return s;
        }

        // ------------------------------------------------------------------ Hospital

        public async Task ShowCityHospital()
        {
            try
            {
                var res = await Net.TroopStatusAsync();
                if (this == null) return;
                Troops = res.status;
                RefreshHud();
                BuildCityHospital();
            }
            catch (Exception e)
            {
                if (this != null) Toast("Could not load the Hospital: " + CrownOfDynastiesClient.Describe(e));
            }
        }

        private void BuildCityHospital()
        {
            var st = Troops;
            var h = st.hospital;
            long now = (long)Map.ServerNow;
            var panel = CityPanel("cityHospital", "Hospital");
            var sub = PanelText(panel, $"{Loc.T("Beds")} {h.used}/{h.capacity}", 74, 30, 19);
            sub.alignment = TextAnchor.MiddleCenter;
            sub.color = UIKit.Muted;

            Caption(panel, "Wounded Troops", 110);
            var list = Card(panel, "", 144, 214);
            var w = st.wounded ?? new MarchTroops();
            var rows = new (string label, string icon, int n)[] { ("Infantry", "sword", w.infantry), ("Ranged", "bow", w.ranged), ("Cavalry", "horseshoe", w.cavalry) };
            for (int i = 0; i < rows.Length; i++)
            {
                float y = -24 - i * 46;
                HudArt.IconImage(list, rows[i].icon, new Vector2(42, y - 20), 38, new Vector2(0, 1)).raycastTarget = false;
                var name = UIKit.Label(list, Loc.T(rows[i].label), 22, UIKit.Parchment, TextAnchor.MiddleLeft);
                UIKit.Anchor(name.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(80, y - 40), new Vector2(-200, y));
                var n = UIKit.Label(list, rows[i].n.ToString("N0"), 22, Color.white, TextAnchor.MiddleRight, FontStyle.Bold);
                UIKit.Anchor(n.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(200, y - 40), new Vector2(-24, y));
            }
            var rule = UIKit.Box(list, "Rule", new Color(HudArt.GoldRim.r, HudArt.GoldRim.g, HudArt.GoldRim.b, 0.5f));
            UIKit.Anchor(rule.rectTransform, new Vector2(0, 0), new Vector2(1, 0), new Vector2(18, 60), new Vector2(-18, 62));
            var total = UIKit.Label(list, Loc.T("TOTAL"), 26, CaptionGold, TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Anchor(total.rectTransform, Vector2.zero, Vector2.right, new Vector2(24, 8), new Vector2(-200, 58));
            var sum = UIKit.Label(list, w.Total.ToString("N0"), 28, CaptionGold, TextAnchor.MiddleRight, FontStyle.Bold);
            UIKit.Anchor(sum.rectTransform, Vector2.zero, Vector2.right, new Vector2(200, 8), new Vector2(-24, 58));

            bool healing = st.healing != null && st.healing.Active && st.healing.finishAt > now;
            if (healing)
            {
                var card = Card(panel, "Healing", 374, 96);
                var line = UIKit.Label(card, "", 22, UIKit.Parchment, TextAnchor.MiddleLeft, FontStyle.Bold);
                UIKit.Anchor(line.rectTransform, Vector2.zero, Vector2.one, new Vector2(70, 6), new Vector2(-18, -28));
                HudArt.IconImage(card, "cross", new Vector2(40, -10), 40, new Vector2(0, 0.5f)).raycastTarget = false;
                StartCityCountdown(line, $"{Loc.T("Healing")} {st.healing.troops.Total}", st.healing.finishAt, () => _ = ShowCityHospital());
            }
            else
            {
                var cost = Card(panel, "Healing Cost", 374, 96);
                int food = h.healCost != null ? h.healCost.food : 0;
                IconAmount(cost, "food", Compact(food), (Net.CurrentKingdom?.resources?.food ?? 0) >= food, 30);
                IconAmount(cost, "hourglass", Secs(h.healCost != null ? h.healCost.seconds : 0), true, 330);
            }
            var p = st.protection;
            var note = PanelText(panel, p != null && p.starter
                ? Loc.T("While beginner protection lasts, wounded troops beyond Hospital beds are never lost.")
                : Loc.T("Wounded troops beyond Hospital beds are lost. Upgrade the Hospital for more beds."), 486, 54, 18);
            note.alignment = TextAnchor.MiddleCenter;
            note.color = UIKit.Muted;
            note.rectTransform.offsetMin = new Vector2(44, note.rectTransform.offsetMin.y);
            note.rectTransform.offsetMax = new Vector2(-44, note.rectTransform.offsetMax.y);

            var reports = UIKit.Button(panel, "Troops & reports", () => _ = ShowTroops(), Color.white, 20);
            reports.image.raycastPadding = new Vector4(0, -12, 0, -12);
            reports.gameObject.AddComponent<NoAutoStyle>();
            HudArt.Dress(reports.image, HudArt.ButtonBlue);
            UIKit.Anchor((RectTransform)reports.transform, new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Vector2(-130, 140), new Vector2(130, 192));
            HudArt.OutlineLabel(reports);

            var heal = DesignAction(panel, "Heal", "cross", () => _ = HealFromCity(), "Button_Heal");
            heal.interactable = w.Total > 0 && !healing;
        }

        private async Task HealFromCity()
        {
            if (await Heal() && this != null && IsCityVisible) await ShowCityHospital();
        }

        // ------------------------------------------------------------------ Forge

        private int forgeRecipe;

        private static string SlotIcon(string slot, string id)
        {
            if (!string.IsNullOrEmpty(id) && (id.Contains("seal") || id.Contains("signet") || id.Contains("ring"))) return "crown";
            switch (slot)
            {
                case "weapon": return "sword";
                case "armor": case "armour": case "bracer": return "shield";
                default: return "shield";
            }
        }

        private static string MaterialIcon(string id)
        {
            if (string.IsNullOrEmpty(id)) return "chest";
            if (id.Contains("scrap") || id.Contains("ore") || id.Contains("ingot")) return "ore";
            if (id.Contains("token")) return "star";
            if (id.Contains("hide") || id.Contains("leather")) return "bag";
            if (id.Contains("gem") || id.Contains("crystal")) return "gems";
            if (id.Contains("wood") || id.Contains("timber")) return "timber";
            return "chest";
        }

        private void BuildForgePanel()
        {
            var a = Armory;
            var panel = CityPanel("forge", "Forge");
            var recipes = a.recipes ?? new ForgeRecipeInfo[0];
            if (recipes.Length == 0)
            {
                PanelText(panel, Loc.T("No recipes yet. Hunt monsters for materials."), 120, 40, 22).alignment = TextAnchor.MiddleCenter;
                return;
            }
            forgeRecipe = Mathf.Clamp(forgeRecipe, 0, recipes.Length - 1);
            var r = recipes[forgeRecipe];

            // Recipe picker: one small tab per recipe.
            if (recipes.Length > 1)
            {
                float tabW = Mathf.Min(220, (CityPanelSize.x - 88) / recipes.Length);
                for (int i = 0; i < recipes.Length; i++)
                {
                    int index = i;
                    var tab = UIKit.Button(panel, recipes[i].name, () => { forgeRecipe = index; BuildForgePanel(); }, Color.white, 19);
                    tab.gameObject.name = "Recipe_" + recipes[i].id;
                    tab.gameObject.AddComponent<NoAutoStyle>();
                    HudArt.Dress(tab.image, i == forgeRecipe ? HudArt.ButtonGold : HudArt.RowCard);
                    UIKit.Anchor((RectTransform)tab.transform, new Vector2(0, 1), new Vector2(0, 1), new Vector2(44 + i * tabW, -124), new Vector2(44 + (i + 1) * tabW - 6, -76));
                    var t = tab.GetComponentInChildren<Text>();
                    t.resizeTextForBestFit = true;
                    t.resizeTextMinSize = 12;
                    t.resizeTextMaxSize = 17;
                    HudArt.OutlineLabel(tab);
                }
            }

            // Featured item: big slot with the item's icon, name and stats.
            var slot = UIKit.Box(panel, "ItemSlot", Color.white);
            HudArt.Dress(slot, HudArt.ItemSlot);
            slot.raycastTarget = false;
            UIKit.Anchor(slot.rectTransform, new Vector2(0, 1), new Vector2(0, 1), new Vector2(44, -300), new Vector2(212, -132));
            HudArt.IconImage(slot.rectTransform, SlotIcon(r.slot, r.id), Vector2.zero, 110, new Vector2(0.5f, 0.5f)).raycastTarget = false;
            var name = UIKit.Label(panel, r.name.ToUpperInvariant(), 26, CaptionGold, TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Anchor(name.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(232, -176), new Vector2(-44, -136));
            name.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.85f);
            var stats = Card(panel, "", 180, 120);
            stats.offsetMin = new Vector2(232, stats.offsetMin.y);
            stats.offsetMax = new Vector2(-44, stats.offsetMax.y);
            HudArt.IconImage(stats, "swords", new Vector2(32, -26), 30, new Vector2(0, 1)).raycastTarget = false;
            var s1 = UIKit.Label(stats, $"{Loc.T("March attack")}   {UITheme.SuccessTag}+{r.attackPercent}%</color>", 20, UIKit.Parchment, TextAnchor.MiddleLeft);
            UIKit.Anchor(s1.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(60, -44), new Vector2(-12, -8));
            var s2 = UIKit.Label(stats, r.description, 19, UIKit.Muted, TextAnchor.UpperLeft);
            UIKit.Anchor(s2.rectTransform, Vector2.zero, Vector2.one, new Vector2(18, 8), new Vector2(-12, -50));

            // Materials: one slot per ingredient with have/need.
            Caption(panel, "Materials", 312);
            var costs = r.costs ?? new RecipeCost[0];
            for (int i = 0; i < costs.Length && i < 4; i++)
            {
                var c = costs[i];
                var m = UIKit.Box(panel, "Material_" + c.id, Color.white);
                HudArt.Dress(m, HudArt.ItemSlot);
                m.raycastTarget = false;
                float x = 44 + i * 142;
                UIKit.Anchor(m.rectTransform, new Vector2(0, 1), new Vector2(0, 1), new Vector2(x, -464), new Vector2(x + 120, -344));
                HudArt.IconImage(m.rectTransform, MaterialIcon(c.id), new Vector2(0, 14), 62, new Vector2(0.5f, 0.5f)).raycastTarget = false;
                var count = UIKit.Label(m.transform, $"{c.have}/{c.count}", 21, c.have >= c.count ? new Color(0.5f, 0.9f, 0.45f) : CityShort, TextAnchor.LowerCenter, FontStyle.Bold);
                UIKit.Stretch(count.rectTransform, 2, 10, 2, 0);
                count.gameObject.AddComponent<Outline>().effectColor = new Color(0, 0, 0, 0.9f);
                var label = UIKit.Label(panel, c.name, 18, UIKit.Muted, TextAnchor.UpperCenter);
                UIKit.Anchor(label.rectTransform, new Vector2(0, 1), new Vector2(0, 1), new Vector2(x - 8, -488), new Vector2(x + 128, -466));
            }

            // Cost and time.
            var cost = Card(panel, "", 496, 58);
            cost.offsetMax = new Vector2(-CityPanelSize.x / 2 - 6, cost.offsetMax.y);
            var costCap = UIKit.Label(cost, Loc.T("COST"), 19, CaptionGold, TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Stretch(costCap.rectTransform, 16, 0, 0, 0);
            IconAmount(cost, "gold", Compact(r.gold), (Net.CurrentKingdom?.resources?.gold ?? 0) >= r.gold, 80, 0);
            var time = Card(panel, "", 496, 58);
            time.offsetMin = new Vector2(CityPanelSize.x / 2 + 6, time.offsetMin.y);
            var timeCap = UIKit.Label(time, Loc.T("TIME"), 19, CaptionGold, TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Stretch(timeCap.rectTransform, 16, 0, 0, 0);
            IconAmount(time, "hourglass", Loc.T("Instant"), true, 80, 0);

            if (!r.canForge && r.missing != null && r.missing.Length > 0)
            {
                var why = PanelText(panel, $"{Loc.T("Missing")}: {string.Join(", ", r.missing)}", 562, 28, 19);
                why.alignment = TextAnchor.MiddleCenter;
                why.color = CityShort;
            }

            var craft = DesignAction(panel, "Craft", "hammer", () => _ = Forge(r.id), "Forge_" + r.id);
            craft.interactable = r.canForge;
        }
    }
}
