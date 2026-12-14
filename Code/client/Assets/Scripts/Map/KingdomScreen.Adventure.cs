using System;
using System.Text;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Packages 42–44: one Adventure panel with tabs for the Guardian Beast, the Trial of Ages, the
    // Hall of Relics, festivals, the world boss, and Kingdom news / comeback gifts. The server decides
    // every rule; this panel shows its answer and sends one action per button.
    public partial class KingdomScreen
    {
        public static readonly string[] AdventureTabs = { "Beast", "Trial", "Relics", "Throne", "Festivals", "Boss", "Blitz", "News" };
        public string AdventureTab { get; private set; } = "Beast";
        private bool adventureBusy;

        public async Task ShowAdventure(string tab)
        {
            AdventureTab = Array.IndexOf(AdventureTabs, tab) >= 0 ? tab : "Beast";
            var panel = AdventureFrame();
            PanelText(panel, Loc.T("Loading…"), 220, 40).alignment = TextAnchor.MiddleCenter;
            try
            {
                switch (AdventureTab)
                {
                    case "Beast": BuildBeast(await Net.BeastAsync()); break;
                    case "Trial": BuildTrial(await Net.TrialAsync(false)); break;
                    case "Relics": BuildRelics(await Net.RelicsAsync()); break;
                    case "Throne": await BuildThroneRoom(); break;                      // the Living Throne Room
                    case "Blitz": ShowBlitz((await Net.BlitzViewAsync()).blitz); break; // Blitz Kingdoms
                    case "Festivals": BuildFestivals(await Net.FestivalAsync()); break;
                    case "Boss": BuildBoss(await Net.WorldBossAsync()); break;
                    case "News": await BuildNews(); break;
                }
            }
            catch (Exception e) { if (this != null && OpenPanel == "adventure") AdventureMessage(Networking.CrownOfDynastiesClient.Describe(e)); }
        }

        // A fresh panel with the tab row; returns the panel.
        private RectTransform AdventureFrame()
        {
            var panel = NewPanel("adventure", "Adventure", new Vector2(1120, 900));
            float w = (1120 - 56 - (AdventureTabs.Length - 1) * 10) / (float)AdventureTabs.Length;
            for (int i = 0; i < AdventureTabs.Length; i++)
            {
                string t = AdventureTabs[i];
                var b = UIKit.Button(panel, t, () => _ = ShowAdventure(t), HudButton, UITheme.BodySize);
                b.gameObject.name = "AdvTab_" + t;
                HudArt.Dress(b.image, t == AdventureTab ? HudArt.ButtonPrimary : HudArt.ButtonSecondary);
                b.gameObject.AddComponent<NoAutoStyle>();
                float x = 28 + i * (w + 10);
                UIKit.Anchor(b.GetComponent<RectTransform>(), new Vector2(0, 1), new Vector2(0, 1), new Vector2(x, -150), new Vector2(x + w, -84));
            }
            return panel;
        }

        private void AdventureMessage(string text)
        {
            var panel = AdventureFrame();
            var t = PanelText(panel, text, 200, 160, UITheme.BodySize);
            t.color = UIKit.Muted;
        }

        private Button AdventureButton(RectTransform panel, string name, string label, Func<Task> act, float top, float left, float width, bool primary = true)
        {
            var b = UIKit.Button(panel, label, () => _ = RunAdventure(act), HudPrimary, UITheme.LabelSize);
            b.gameObject.name = "Adv_" + name;
            HudArt.Dress(b.image, primary ? HudArt.ButtonPrimary : HudArt.ButtonSecondary);
            b.gameObject.AddComponent<NoAutoStyle>();
            b.interactable = !adventureBusy;
            UIKit.Anchor(b.GetComponent<RectTransform>(), new Vector2(0, 1), new Vector2(0, 1), new Vector2(left, -top - 80), new Vector2(left + width, -top));
            return b;
        }

        private async Task RunAdventure(Func<Task> act)
        {
            if (adventureBusy) return;
            adventureBusy = true;
            try { await act(); RefreshHud(); }
            catch (Exception e) { if (this != null) Toast(Networking.CrownOfDynastiesClient.Describe(e)); }
            finally { adventureBusy = false; }
        }

        private void Body(RectTransform panel, string text, float top, float height, bool muted = false)
        {
            var t = PanelText(panel, text, top, height, UITheme.BodySize);
            if (muted) t.color = UIKit.Muted;
        }

        // ------------------------------------------------------------------ Guardian Beast

        private void BuildBeast(BeastResponse r)
        {
            if (this == null || OpenPanel != "adventure" || AdventureTab != "Beast") return;
            var panel = AdventureFrame();
            var b = r.beast;
            if (b.mine != null && !string.IsNullOrEmpty(b.mine.id))
            {
                var m = b.mine;
                PanelText(panel, $"{m.name} · Lv.{m.level}/{m.maxLevel}", 180, 50, UITheme.LabelSize).color = UIKit.Gold;
                Body(panel, $"{m.skill}\n{m.effect}" + (m.expToNext > 0 ? $"\nGrowth {m.exp}/{m.expToNext}" : "\nFully grown"), 236, 140);
                if (m.level < m.maxLevel)
                {
                    AdventureButton(panel, "BeastFeed", "Feed (5,000 Food)", async () => BuildBeast(await Net.BeastAsync("feed", 1)), 400, 28, 440);
                    AdventureButton(panel, "BeastFeed5", "Feed ×5", async () => BuildBeast(await Net.BeastAsync("feed", 5)), 400, 488, 300, false);
                }
                return;
            }
            var sb = new StringBuilder();
            foreach (var x in b.beasts ?? new BeastRow[0]) if (x.yours) sb.Append($"Your Nation's beast: {x.name} — {x.skill} ({x.effectText}).");
            Body(panel, sb.ToString(), 180, 90);
            if (!b.sanctuaryOpen) { Body(panel, $"The Beast Sanctuary opens at Castle Lv.{b.sanctuaryCastle}.", 280, 60, true); return; }
            Body(panel, $"Hatching costs {b.hatchCost.food:N0} Food and {b.hatchCost.gold:N0} Gold.", 280, 60, true);
            AdventureButton(panel, "BeastHatch", "Hatch", async () => BuildBeast(await Net.BeastAsync("hatch")), 360, 28, 440);
        }

        // ------------------------------------------------------------------ Trial of Ages

        private void BuildTrial(TrialResponse r)
        {
            if (this == null || OpenPanel != "adventure" || AdventureTab != "Trial") return;
            var panel = AdventureFrame();
            var t = r.trial;
            PanelText(panel, $"Floor {t.best}/{t.floors} conquered", 180, 50, UITheme.LabelSize).color = UIKit.Gold;
            if (r.result != null && r.result.floor > 0)
                Body(panel, r.result.victory
                    ? $"Floor {r.result.floor} cleared! +{r.result.reward.gold:N0} Gold" + (string.IsNullOrEmpty(r.result.reward.relic) ? "" : " and a relic for the Hall.")
                    : $"Floor {r.result.floor} held: your heroes {r.result.yourPower:N0} vs {r.result.enemyPower:N0}. Level up or awaken heroes and return.", 236, 80);
            if (t.next <= 0) { Body(panel, "You have conquered all 100 floors.", 330, 50, true); return; }
            Body(panel, $"Next: floor {t.next} · enemy {t.enemyPower:N0} · your three best heroes {t.team.power:N0}\nAttempts left today: {t.attemptsLeft}. Every 10th floor holds a relic.", 330, 100, true);
            var go = AdventureButton(panel, "TrialChallenge", $"Challenge floor {t.next}", async () => BuildTrial(await Net.TrialAsync(true)), 450, 28, 480);
            go.interactable = go.interactable && t.attemptsLeft > 0;
        }

        // ------------------------------------------------------------------ Hall of Relics

        private void BuildRelics(RelicsResponse r)
        {
            if (this == null || OpenPanel != "adventure" || AdventureTab != "Relics") return;
            var panel = AdventureFrame();
            var h = r.hall;
            PanelText(panel, $"Hall of Relics · {h.owned}/{h.total}", 180, 50, UITheme.LabelSize).color = UIKit.Gold;
            var sb = new StringBuilder();
            foreach (var x in h.relics ?? new RelicRow[0])
                sb.Append(x.owned ? $"<b>{x.name}</b> — {x.story}\n" : $"{UITheme.MutedTag}??? ({x.nation})</color>\n");
            var list = PanelText(panel, sb.ToString(), 236, 470, 20);
            list.supportRichText = true;
            if (h.ruin != null && h.ruin.until > 0)
                AdventureButton(panel, "RelicExplore", "Explore the Ancient Ruin", async () => BuildRelics(await Net.RelicsAsync("explore")), 720, 28, 480);
            else
                AdventureButton(panel, "RelicCompass", "Use a Relic Compass", async () => BuildRelics(await Net.RelicsAsync("compass")), 720, 28, 480, false);
        }

        // ------------------------------------------------------------------ festivals

        private void BuildFestivals(FestivalResponse r)
        {
            if (this == null || OpenPanel != "adventure" || AdventureTab != "Festivals") return;
            var panel = AdventureFrame();
            float top = 180;
            foreach (var f in r.festivals ?? new FestivalRow[0])
            {
                string when = DateTimeOffset.FromUnixTimeSeconds(f.start).UtcDateTime.ToString("d MMM") + " – " + DateTimeOffset.FromUnixTimeSeconds(f.end - 1).UtcDateTime.ToString("d MMM");
                Body(panel, $"<b>{f.name}</b>{(f.home ? " · your Nation (double gifts)" : "")}\n{when}{(f.active ? " · on now" : "")}", top, 90, !f.active);
                if (f.active)
                {
                    string id = f.id;
                    var b = AdventureButton(panel, "Festival_" + f.id, f.claimedToday ? "Claimed today" : "Claim gift", async () => BuildFestivals(await Net.FestivalAsync(id)), top + 4, 700, 260);
                    b.interactable = b.interactable && !f.claimedToday;
                }
                top += 104;
            }
        }

        // ------------------------------------------------------------------ world boss

        private void BuildBoss(BossResponse r)
        {
            if (this == null || OpenPanel != "adventure" || AdventureTab != "Boss") return;
            var panel = AdventureFrame();
            var b = r.boss;
            PanelText(panel, $"World boss Lv.{b.level}", 180, 50, UITheme.LabelSize).color = UIKit.Gold;
            Body(panel, b.killedAt > 0 ? "Slain! A stronger boss returns within the hour." : $"HP {b.hp:N0} / {b.maxHp:N0} · attacks left today: {b.attacksLeft}", 236, 50);
            if (r.result != null && r.result.damage > 0)
                Body(panel, $"Your strike: {r.result.damage:N0} damage, +{r.result.gold:N0} Gold, {r.result.wounded:N0} wounded to the Hospital." + (r.result.slain ? " Final blow!" : ""), 290, 70);
            var sb = new StringBuilder("Top damage\n");
            int n = 0;
            foreach (var x in b.ranking ?? new BossRank[0]) { if (++n > 5) break; sb.Append($"{n}. {x.name} — {x.damage:N0}\n"); }
            Body(panel, sb.ToString(), 370, 220, true);
            var k = Net.CurrentKingdom;
            int inf = k != null && k.troops != null ? Mathf.Min(k.troops.infantry, 5000) : 0;
            var hit = AdventureButton(panel, "BossAttack", $"Attack with {inf:N0} Infantry", async () => BuildBoss(await Net.WorldBossAsync(inf)), 610, 28, 520);
            hit.interactable = hit.interactable && inf > 0 && b.killedAt == 0 && b.attacksLeft > 0;
        }

        // ------------------------------------------------------------------ news and comeback

        private async Task BuildNews()
        {
            ComebackResponse cb = null;
            GazetteResponse gz = null;
            string gzError = null;
            cb = await Net.ComebackAsync();
            try { gz = await Net.GazetteAsync(); } catch (Exception e) { gzError = Networking.CrownOfDynastiesClient.Describe(e); }
            if (this == null || OpenPanel != "adventure" || AdventureTab != "News") return;
            var panel = AdventureFrame();
            float top = 180;
            var c = cb.comeback;
            if (c != null && c.startedAt > 0)
            {
                PanelText(panel, $"Welcome back! Day {c.today} of 7", top, 50, UITheme.LabelSize).color = UIKit.Gold;
                top += 56;
                float x = 28;
                foreach (var d in c.days ?? new ComebackDay[0])
                {
                    int day = d.day;
                    var b = AdventureButton(panel, "Comeback_" + day, d.claimed ? "✓" : $"Day {day}", async () => { await Net.ComebackAsync(day); await BuildNews(); }, top, x, 124, !d.claimed);
                    b.interactable = b.interactable && d.open && !d.claimed;
                    x += 132;
                }
                top += 100;
            }
            PanelText(panel, "Kingdom Gazette", top, 50, UITheme.LabelSize).color = UIKit.Gold;
            top += 56;
            if (gz == null) { Body(panel, gzError ?? "", top, 80, true); return; }
            var sb = new StringBuilder($"<b>{gz.gazette.headline}</b>\n");
            int n = 0;
            foreach (var e in gz.gazette.news ?? new GazetteNews[0]) { if (++n > 6) break; sb.Append("• ").Append(e.text).Append('\n'); }
            sb.Append($"{gz.gazette.newLords} new lords joined this week.");
            Body(panel, sb.ToString(), top, 400);
        }
    }
}
