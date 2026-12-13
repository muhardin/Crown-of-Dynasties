using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Package 22 — the Progression panel: Research (four branches), Lord Talents, Troops (tiers and
    // specialists) and Gear (rarity, combining, presets). Every number comes from progression_view.
    public partial class KingdomScreen
    {
        public string ProgressionTab { get; private set; } = "research";
        public string ResearchBranch { get; private set; } = "economy";
        private bool progressionBusy;

        private void BuildProgressionButton()
        {
            var b = UIKit.Button(hud, "Research", () => ShowProgression(), Color.white, UITheme.LabelSize);
            b.gameObject.name = "Button_Research";
            HudArt.Dress(b.image, HudArt.ButtonBlue);
            HudArt.OutlineLabel(b);
            PlaceActionRow(null, null, b);
        }

        public async void ShowProgression(string tab = null, string branch = null)
        {
            if (tab != null) ProgressionTab = tab;
            if (branch != null) ResearchBranch = branch;
            if (Net.LastProgression != null) BuildProgressionPanel(Net.LastProgression);
            else PanelText(NewPanel("progression", "Progression", new Vector2(1300, 880)), "Loading…", 110, 40).alignment = TextAnchor.MiddleCenter;
            try
            {
                var res = await Net.ProgressionAsync();
                if (this == null || OpenPanel != "progression") return;
                if (!string.IsNullOrEmpty(res.completedResearch)) Toast("Research finished.");
                RefreshHud();
                BuildProgressionPanel(res.progression);
            }
            catch (Exception e)
            {
                if (this != null) Toast("Could not load progression: " + Networking.CrownOfDynastiesClient.Describe(e));
            }
        }

        private async Task RunProgression(Func<Task> action, string done)
        {
            if (progressionBusy) return;
            progressionBusy = true;
            try
            {
                await action();
                if (this == null) return;
                if (!string.IsNullOrEmpty(done)) Toast(done);
                RefreshHud();
                if (OpenPanel == "progression") ShowProgression();
            }
            catch (Exception e)
            {
                if (this != null) Toast(Networking.CrownOfDynastiesClient.Describe(e));
            }
            finally { progressionBusy = false; }
        }

        private Button ProgressionTabButton(RectTransform panel, string label, bool on, Action click, float x, float y, float w, string name)
        {
            var b = UIKit.Button(panel, label, click, on ? UIKit.ButtonColor : UIKit.PanelLight, 21);
            b.gameObject.name = name;
            var rt = b.GetComponent<RectTransform>();
            rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
            rt.pivot = new Vector2(0, 1);
            rt.anchoredPosition = new Vector2(x, y);
            rt.sizeDelta = new Vector2(w, 40);
            return b;
        }

        private RectTransform ProgressionRow(RectTransform panel, string name, float top, float height)
        {
            var row = UIKit.Box(panel, name, Color.white);
            HudArt.Dress(row, HudArt.RowCard);
            var rt = row.rectTransform;
            UIKit.Anchor(rt, new Vector2(0, 1), new Vector2(1, 1), new Vector2(28, -top - height), new Vector2(-28, -top));
            return rt;
        }

        private static Text RowText(RectTransform row, string text, int size, Color color, Vector2 min, Vector2 max, TextAnchor anchor = TextAnchor.UpperLeft)
        {
            var t = UIKit.Label(row, text, size, color, anchor);
            UIKit.Anchor(t.rectTransform, Vector2.zero, Vector2.one, min, max);
            t.raycastTarget = false;
            return t;
        }

        private Button RowButton(RectTransform row, string label, Action click, bool enabled, string name, float width = 200)
        {
            var b = UIKit.Button(row, label, click, HudPrimary, 21);
            b.gameObject.name = name;
            b.interactable = enabled;
            UIKit.Anchor((RectTransform)b.transform, new Vector2(1, 0.5f), new Vector2(1, 0.5f), new Vector2(-16 - width, -30), new Vector2(-16, 30));
            return b;
        }

        private void BuildProgressionPanel(ProgressionInfo p)
        {
            var panel = NewPanel("progression", "Progression", new Vector2(1300, 880));
            panel.anchoredPosition = new Vector2(120, 30);
            string[] tabs = { "research", "talents", "troops", "gear" };
            string[] names = { "Research", "Lord Talents", "Troops", "Gear" };
            for (int i = 0; i < tabs.Length; i++)
            {
                string t = tabs[i];
                ProgressionTabButton(panel, names[i], ProgressionTab == t, () => { ProgressionTab = t; BuildProgressionPanel(Net.LastProgression ?? p); }, 160 + i * 245, -52, 235, "ProgressionTab_" + t);
            }
            if (ProgressionTab == "talents") BuildTalentsTab(panel, p.talents);
            else if (ProgressionTab == "troops") BuildTroopsTab(panel, p);
            else if (ProgressionTab == "gear") BuildGearTab(panel, p.gear);
            else BuildResearchTab(panel, p.research);
        }

        private void BuildResearchTab(RectTransform panel, ResearchInfo r)
        {
            var head = PanelText(panel, r.active != null && r.active.Running ? $"Academy Lv.{r.academy}   ·   Researching {r.active.name} · {Secs(Math.Max(0, r.active.finishAt - CityNow))}"
                : $"Academy Lv.{r.academy}   ·   The Academy is free", 100, 34, 22);
            head.alignment = TextAnchor.MiddleCenter;
            head.color = new Color(1f, 0.86f, 0.55f);
            ResearchBranchInfo branch = r.branches[0];
            for (int i = 0; i < r.branches.Length; i++)
            {
                var b = r.branches[i];
                if (b.id == ResearchBranch) branch = b;
                string id = b.id;
                ProgressionTabButton(panel, b.name, ResearchBranch == b.id, () => { ResearchBranch = id; BuildProgressionPanel(Net.LastProgression); }, 40 + i * 305, -144, 295, "ResearchBranch_" + b.id);
            }
            float top = 200;
            foreach (var n in branch.nodes)
            {
                var row = ProgressionRow(panel, "Research_" + n.id, top, 118);
                RowText(row, $"<b>{n.name}</b>  {UITheme.GoldTag}Lv.{n.level}/{n.maxLevel}</color>   {UITheme.MutedTag}{n.summary}</color>", 21, UIKit.Parchment, new Vector2(18, 64), new Vector2(-240, -10));
                RowText(row, n.level < n.maxLevel ? $"{n.effectNow}  →  {UITheme.SuccessTag}{n.effectNext}</color>" : $"{n.effectNow} (maximum)", 19, UIKit.Parchment, new Vector2(18, 36), new Vector2(-240, -50));
                string foot = n.level >= n.maxLevel ? "" : $"Cost {n.cost.gold:N0} Gold" + (n.cost.food > 0 ? $", {n.cost.food:N0} Food" : "") + $" · {Secs(n.seconds)}" + (n.requirement.Length > 0 ? $" · Needs {n.requirement}" : "");
                RowText(row, foot, 17, n.canResearch ? UIKit.Muted : CityShort, new Vector2(18, 8), new Vector2(-240, -82));
                if (n.researching) RowText(row, "Researching…", 20, UIKit.Gold, new Vector2(-230, 0), new Vector2(-16, 0), TextAnchor.MiddleCenter);
                else if (n.level < n.maxLevel)
                {
                    string id = n.id;
                    RowButton(row, n.locked ? "Locked" : "Research", () => _ = RunProgression(() => Net.StartResearchNodeAsync(id), $"{n.name} research started."), n.canResearch, "Button_Research_" + n.id);
                }
                top += 126;
            }
        }

        private void BuildTalentsTab(RectTransform panel, TalentsInfo t)
        {
            var head = PanelText(panel, $"Talent points: {t.points} free of {t.earned}   ·   1 point per Castle level, 1 per 5 research levels", 100, 34, 22);
            head.alignment = TextAnchor.MiddleCenter;
            head.color = new Color(1f, 0.86f, 0.55f);
            float top = 146;
            foreach (var x in t.talents)
            {
                var row = ProgressionRow(panel, "Talent_" + x.key, top, 82);
                string tree = x.tree == "war" ? "War" : x.tree == "hunt" ? "Hunt" : "Economy";
                RowText(row, $"<b>{x.name}</b>  {UITheme.GoldTag}Lv.{x.level}/{x.maxLevel}</color>  {UITheme.MutedTag}{tree}</color>", 21, UIKit.Parchment, new Vector2(18, 40), new Vector2(-240, -8));
                RowText(row, x.canUpgrade || x.level >= x.maxLevel ? (x.level < x.maxLevel ? $"{x.effectNow} → {UITheme.SuccessTag}{x.effectNext}</color>" : x.effectNow) : $"{x.effectNow} · {UITheme.ErrorTag}{x.reason}</color>",
                    18, UIKit.Parchment, new Vector2(18, 8), new Vector2(-240, -44));
                string key = x.key;
                if (x.level < x.maxLevel) RowButton(row, "+1", () => _ = RunProgression(() => Net.UpgradeLordTalentAsync(key), ""), x.canUpgrade, "Button_Talent_" + x.key, 120);
                top += 88;
            }
            var reset = PanelButton(panel, $"Reset all ({t.resetGold:N0} Gold)", () => _ = RunProgression(() => Net.ResetLordTalentsAsync(), "Talent points returned."), 28, 24, 360, HudButton);
            reset.gameObject.name = "Button_Talent reset";
            reset.interactable = t.points < t.earned;
        }

        private void BuildTroopsTab(RectTransform panel, ProgressionInfo p)
        {
            var head = PanelText(panel, "Military research opens Tier 2-4. A type fights at its highest open tier; higher tiers cost more to train.", 100, 34, 20);
            head.alignment = TextAnchor.MiddleCenter;
            float top = 146;
            foreach (var t in p.tiers)
            {
                var row = ProgressionRow(panel, "Tier_" + t.type, top, 70);
                string name = char.ToUpper(t.type[0]) + t.type.Substring(1);
                RowText(row, $"<b>{name}</b>   {UITheme.GoldTag}Tier {t.tier}</color>   power x{t.power:0.0}   ·   training cost x{t.cost:0.0}", 21, UIKit.Parchment, new Vector2(18, 8), new Vector2(-18, -8), TextAnchor.MiddleLeft);
                top += 78;
            }
            top += 16;
            foreach (var s in p.specialists)
            {
                var row = ProgressionRow(panel, "Specialist_" + s.kind, top, 150);
                RowText(row, $"<b>{s.name}</b>  {UITheme.GoldTag}{s.count}/{s.capacity}</color>   {UITheme.MutedTag}{s.building} Lv.{s.buildingLevel}</color>", 21, UIKit.Parchment, new Vector2(18, 100), new Vector2(-250, -10));
                RowText(row, s.effect, 19, UIKit.Parchment, new Vector2(18, 56), new Vector2(-250, -50));
                string state = s.buildingLevel < 1 ? $"Build the {s.building} to train them."
                    : s.training != null ? $"Training {s.training.amount} · {Secs(Math.Max(0, s.training.finishAt - CityNow))}"
                    : $"Each: {s.cost.food} Food, {s.cost.timber} Timber, {s.cost.gold} Gold";
                RowText(row, state, 17, s.buildingLevel < 1 ? CityShort : UIKit.Muted, new Vector2(18, 10), new Vector2(-250, -100));
                int room = s.capacity - s.count;
                int amount = Math.Min(10, room);
                string kind = s.kind;
                RowButton(row, amount > 0 ? $"Train {amount}" : "Full", () => _ = RunProgression(() => Net.TrainSpecialistsAsync(kind, amount), $"Training {amount} {s.name}."),
                    s.buildingLevel > 0 && s.training == null && amount > 0, "Button_Train_" + s.kind, 220);
                top += 158;
            }
        }

        private void BuildGearTab(RectTransform panel, GearSetInfo g)
        {
            var head = PanelText(panel, $"Forge Lv.{g.forge}   ·   Combine 4 identical unequipped items into the next grade   ·   Equip puts one on your lead hero", 100, 34, 20);
            head.alignment = TextAnchor.MiddleCenter;
            head.color = new Color(1f, 0.86f, 0.55f);

            // Groups of the same gear and grade.
            var groups = new List<KeyValuePair<string, List<GearItemInfo>>>();
            var index = new Dictionary<string, List<GearItemInfo>>();
            foreach (var item in g.items)
            {
                string key = item.recipeId + "|" + item.rarity;
                if (!index.TryGetValue(key, out var list)) { list = new List<GearItemInfo>(); index[key] = list; groups.Add(new KeyValuePair<string, List<GearItemInfo>>(key, list)); }
                list.Add(item);
            }
            float top = 146;
            int shown = 0;
            foreach (var kv in groups)
            {
                if (shown++ >= 6) break;
                var items = kv.Value;
                var first = items[0];
                var free = items.FindAll(x => string.IsNullOrEmpty(x.heroId));
                int worn = items.Count - free.Count;
                int grade = Array.FindIndex(g.rarities, r => r.id == first.rarity);
                var next = grade >= 0 && grade + 1 < g.rarities.Length ? g.rarities[grade + 1] : null;
                var row = ProgressionRow(panel, "Gear_" + kv.Key, top, 82);
                string stat = first.stat == "attack" ? "attack" : first.stat == "construction" ? "faster construction" : "faster research";
                RowText(row, $"<b>{first.name}</b>  <color={RarityColor(first.rarity)}>{first.rarityName}</color>  x{items.Count}" + (worn > 0 ? $" ({worn} worn)" : "") + $"   +{first.percent}% {stat}",
                    21, UIKit.Parchment, new Vector2(18, 40), new Vector2(-390, -8));
                RowText(row, next == null ? "Highest grade" : $"Next: {next.name} · {next.scrap} Bronze Scrap, {next.gold:N0} Gold" + (g.forge < next.forge ? $" · needs Forge Lv.{next.forge}" : ""),
                    17, next != null && g.forge < next.forge ? CityShort : UIKit.Muted, new Vector2(18, 8), new Vector2(-390, -44));
                if (next != null)
                {
                    string[] uids = free.Count >= 4 ? new[] { free[0].uid, free[1].uid, free[2].uid, free[3].uid } : null;
                    RowButton(row, $"Combine ({free.Count}/4)", () => _ = RunProgression(() => Net.CombineGearAsync(uids), $"Made a {next.name} {first.name}."),
                        uids != null && g.forge >= next.forge, "Button_Combine_" + kv.Key, 220);
                }
                // Package 22: equip from here (the lead hero) or take one off, without going to the Bag.
                var wornItem = items.Find(x => !string.IsNullOrEmpty(x.heroId));
                if (free.Count > 0)
                {
                    string uid = free[0].uid;
                    var eq = RowButton(row, "Equip", () => _ = RunProgression(() => Net.GearEquipAsync(uid, ""), $"{first.name} equipped."), true, "Button_Equip_" + kv.Key, 130);
                    ((RectTransform)eq.transform).anchoredPosition += new Vector2(-232, 0);
                }
                else if (wornItem != null)
                {
                    string uid = wornItem.uid;
                    var off = RowButton(row, "Take off", () => _ = RunProgression(() => Net.GearUnequipAsync(uid), $"{first.name} taken off."), true, "Button_Unequip_" + kv.Key, 130);
                    ((RectTransform)off.transform).anchoredPosition += new Vector2(-232, 0);
                }
                top += 88;
            }
            if (groups.Count == 0) PanelText(panel, "No gear yet. Hunt monsters for Bronze Scrap and craft at the Forge in the Bag.", 160, 40, 21).alignment = TextAnchor.MiddleCenter;

            var presetHead = PanelText(panel, "Presets: save what your lead hero wears now, then swap the whole set in one tap.", 690, 30, 19);
            presetHead.color = UIKit.Muted;
            for (int i = 0; i < g.presets.Length; i++)
            {
                var pr = g.presets[i];
                string name = pr.name;
                string title = char.ToUpper(name[0]) + name.Substring(1);
                var save = PanelButton(panel, $"Save {title}", () => _ = RunProgression(() => Net.SaveGearPresetAsync(name), $"{title} preset saved."), 28 + i * 404, 104, 195, HudButton);
                save.gameObject.name = "Button_Preset save " + name;
                var apply = PanelButton(panel, pr.saved ? $"Wear {title}" : "Not saved", () => _ = RunProgression(() => Net.ApplyGearPresetAsync(name), $"{title} gear on."), 233 + i * 404, 104, 170, HudPrimary);
                apply.gameObject.name = "Button_Preset apply " + name;
                apply.interactable = pr.saved;
            }
        }

        private static string RarityColor(string rarity) => UITheme.RarityHex(rarity);
    }
}
