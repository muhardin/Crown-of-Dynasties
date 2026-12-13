using System;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Package 23: the Quests panel (Daily, Achievements, Events), the Royal Treasury and the
    // red badge on the Quests tool showing how many rewards are waiting.
    public partial class KingdomScreen
    {
        public string QuestsTab { get; private set; } = "daily";
        public DailyView Daily => Net.LastDaily;
        private GameObject questsBadge;
        private Text questsBadgeText;
        private float nextDailyPoll;
        private bool welcomeBackShown;

        public int QuestsClaimable
        {
            get
            {
                var d = Daily;
                if (d == null) return 0;
                int n = d.claimable;
                if (d.chests != null) foreach (var c in d.chests) if (c.canClaim) n++;
                if (d.treasury != null && d.treasury.full) n++;
                return n;
            }
        }

        private void AttachQuestsBadge(RectTransform tile)
        {
            var badge = UIKit.Dot(tile, "QuestsBadge", UITheme.Alert, 40);
            badge.rectTransform.anchorMin = badge.rectTransform.anchorMax = Vector2.one;
            badge.rectTransform.anchoredPosition = new Vector2(-14, -14);
            badge.raycastTarget = false;
            badge.gameObject.AddComponent<Outline>().effectColor = UITheme.Frame;
            AlertBadge.On(badge.gameObject, 2);
            questsBadgeText = UIKit.Label(badge.transform, "", UITheme.BodySize, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(questsBadgeText.rectTransform);
            questsBadge = badge.gameObject;
            questsBadge.SetActive(false);
        }

        private void RefreshQuestsBadge()
        {
            if (questsBadge == null) return;
            int n = QuestsClaimable;
            AlertBadge.Want(questsBadge, n > 0);
            AlertBadge.Enforce(hud);
            questsBadgeText.text = n > 9 ? "9+" : n.ToString();
        }

        // Called from Update: refresh the daily state every minute (the check-in counts on the first call).
        private void PollDaily()
        {
            if (Time.unscaledTime < nextDailyPoll) return;
            nextDailyPoll = Time.unscaledTime + 60f;
            _ = LoadDaily();
        }

        private async Task LoadDaily()
        {
            try
            {
                await Net.DailyAsync("daily_view");
                if (this == null) return;
                RefreshQuestsBadge();
                if (OpenPanel == "quests") BuildQuestsPanel();
                // Back after an hour or more: show what the Royal Treasury collected.
                var t = Daily?.treasury;
                if (!welcomeBackShown && t != null && t.elapsedSec >= 3600 && string.IsNullOrEmpty(OpenPanel) && !IsCityVisible)
                {
                    welcomeBackShown = true;
                    ShowTreasuryPopup();
                }
            }
            catch (Exception e)
            {
                Debug.LogWarning("[Kingdom] daily_view: " + CrownOfDynastiesClient.Describe(e));
            }
        }

        public async Task ShowQuests(string tab = null)
        {
            if (tab != null) QuestsTab = tab;
            if (Daily == null) await LoadDaily();
            if (this == null || Daily == null) { if (this != null) Toast("Could not load quests."); return; }
            BuildQuestsPanel();
        }

        private async Task DailyAction(string rpc, params object[] fields)
        {
            try
            {
                var res = await Net.DailyAsync(rpc, fields);
                if (this == null) return;
                if (!string.IsNullOrEmpty(res.grantedText)) Toast("Claimed: " + res.grantedText);
                RefreshHud();
                RefreshQuestsBadge();
                if (OpenPanel == "quests") BuildQuestsPanel();
                else if (OpenPanel == "treasury") ClosePanel();
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
            }
        }

        public Task ClaimQuest(string questId) => DailyAction("daily_claim", "questId", questId);
        public Task OpenChest(int tier) => DailyAction("daily_chest", "tier", tier);
        public Task ClaimAchievement(string id) => DailyAction("achievement_claim", "achievementId", id);
        public Task ClaimTreasury() => DailyAction("treasury_claim");

        private void GoDo(string screen)
        {
            ClosePanel();
            switch (screen)
            {
                case "city": if (!IsCityVisible) ToggleCityView(); break;
                case "barracks": flow.ShowBarracks(); break;
                case "campaign": _ = flow.OpenCampaign(); break;
                case "guild": _ = ShowGuild(); break;
                default: if (IsCityVisible) ToggleCityView(); break;
            }
        }

        private void BuildQuestsPanel()
        {
            var d = Daily;
            var panel = NewPanel("quests", "Quests", new Vector2(1100, 880));
            panel.anchoredPosition = new Vector2(120, 40);
            string[] tabs = { "daily", "achievements", "events" };
            string[] names = { "Daily", "Achievements", "Events" };
            for (int i = 0; i < tabs.Length; i++)
            {
                string t = tabs[i];
                int waiting = 0;
                if (t == "daily" && d.quests != null) foreach (var q in d.quests) if (q.done && !q.claimed) waiting++;
                if (t == "achievements" && d.achievements != null) foreach (var a in d.achievements) if (a.canClaim) waiting++;
                if (t == "events" && d.@event != null && d.@event.bonus.done && !d.@event.bonus.claimed) waiting++;
                var b = UIKit.Button(panel, waiting > 0 ? $"{names[i]} ({waiting})" : names[i], () => { QuestsTab = t; BuildQuestsPanel(); },
                    QuestsTab == t ? UIKit.ButtonColor : UIKit.PanelLight, 21);
                b.gameObject.name = "QuestsTab_" + t;
                var rt = b.GetComponent<RectTransform>();
                rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
                rt.pivot = new Vector2(0, 1);
                rt.anchoredPosition = new Vector2(130 + i * 285, -52);
                rt.sizeDelta = new Vector2(270, 40);
            }
            if (QuestsTab == "achievements") BuildAchievementsTab(panel, d);
            else if (QuestsTab == "events") BuildEventsTab(panel, d);
            else BuildDailyTab(panel, d);
        }

        private static string Until(double at)
        {
            double s = Math.Max(0, at - DateTimeOffset.UtcNow.ToUnixTimeSeconds());
            int h = (int)(s / 3600), m = (int)(s % 3600 / 60);
            return h > 0 ? $"{h}h {m}m" : $"{m}m";
        }

        private void BuildDailyTab(RectTransform panel, DailyView d)
        {
            // Royal Treasury strip.
            var t = d.treasury;
            var strip = UIKit.Box(panel, "Treasury", new Color(0.18f, 0.13f, 0.07f, 0.85f));
            UIKit.Anchor(strip.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(24, -186), new Vector2(-24, -86));
            HudArt.IconImage(strip.rectTransform, "chest", new Vector2(56, 0), 70, new Vector2(0, 0.5f));
            string fill = t == null ? "" : t.full ? $"{UITheme.GoldTag}Full</color>" : $"{t.elapsedSec / 3600}h {t.elapsedSec % 3600 / 60}m of 8h";
            var info = UIKit.Label(strip.transform, t == null ? "" :
                $"<b>Royal Treasury</b>  {fill}{(t.boosted ? $"  {UITheme.SuccessTag}Grand Market: +50%</color>" : "")}\n{UITheme.MutedTag}{(string.IsNullOrEmpty(t.pendingText) ? "Collects Food, Timber and Gold while you are away." : t.pendingText)}</color>",
                20, UIKit.Parchment, TextAnchor.MiddleLeft);
            UIKit.Anchor(info.rectTransform, Vector2.zero, Vector2.one, new Vector2(104, 0), new Vector2(-200, 0));
            var collect = UIKit.Button(strip.transform, "Collect", () => _ = ClaimTreasury(), UIKit.ButtonColor, 22);
            collect.gameObject.name = "TreasuryCollect";
            collect.interactable = t != null && t.canClaim;
            UIKit.Anchor(collect.GetComponent<RectTransform>(), new Vector2(1, 0.5f), new Vector2(1, 0.5f), new Vector2(-184, -30), new Vector2(-16, 30));

            // Activity bar with three chests.
            var barLabel = UIKit.Label(panel, $"<b>Activity</b>  {d.points} / 100      {UITheme.MutedTag}New quests in {Until(d.resetAt)}</color>", 21, UIKit.Parchment, TextAnchor.MiddleLeft);
            UIKit.Anchor(barLabel.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(28, -232), new Vector2(-28, -196));
            // The bar and its chests keep their places inside one box.
            var track = UIKit.Box(panel, "ActivityTrack", Color.clear).rectTransform;
            UIKit.Anchor(track, new Vector2(0, 1), Vector2.one, new Vector2(28, -360), new Vector2(-28, -236));
            var bar = UIKit.ProgressBar(track, UIKit.Gold, "", 18);
            UIKit.Anchor(bar.Root, new Vector2(0, 1), Vector2.one, new Vector2(0, -61), new Vector2(-130, -35));
            bar.Set(d.points / 100f);
            if (d.chests != null)
                for (int i = 0; i < d.chests.Length; i++)
                {
                    var c = d.chests[i];
                    int tier = c.tier;
                    var cb = UIKit.Button(track, "", () => _ = OpenChest(tier), Color.clear);
                    cb.gameObject.name = "Chest_" + tier;
                    cb.interactable = c.canClaim;
                    var crt = cb.GetComponent<RectTransform>();
                    crt.anchorMin = crt.anchorMax = new Vector2(0, 1);
                    float x = (1100 - 56 - 130) * (c.points / 100f);
                    crt.anchoredPosition = new Vector2(x, -48);
                    crt.sizeDelta = new Vector2(96, 96);
                    var icon = HudArt.IconImage(crt, "chest", Vector2.zero, 64, new Vector2(0.5f, 0.5f));
                    icon.color = c.claimed ? new Color(0.5f, 0.5f, 0.5f, 0.8f) : Color.white;
                    if (c.canClaim) icon.rectTransform.localScale = Vector3.one * 1.15f;
                    var pts = UIKit.Label(crt, c.claimed ? "Opened" : c.points.ToString(), 24, c.canClaim ? UIKit.Gold : UIKit.Muted, TextAnchor.MiddleCenter, FontStyle.Bold);
                    UIKit.Place(pts.rectTransform, new Vector2(0, -58), new Vector2(130, 32));
                }
            var chestHint = UIKit.Label(panel, "" + (d.chests != null && d.chests.Length > 0 ? string.Join("\n", Array.ConvertAll(d.chests, c => $"Chest {c.points}:  {c.rewardText}")) : ""), 15, UIKit.Muted, TextAnchor.MiddleLeft);
            UIKit.Anchor(chestHint.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(28, -394), new Vector2(-28, -368));

            // Quest rows.
            float top = 404;
            if (d.quests != null)
                foreach (var q in d.quests)
                {
                    var row = UIKit.Box(panel, "Quest_" + q.id, q.claimed ? new Color(1, 1, 1, 0.04f) : new Color(1, 1, 1, 0.08f));
                    UIKit.Anchor(row.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(24, -top - 92), new Vector2(-24, -top));
                    string boost = q.boosted ? $"  {UITheme.SuccessTag}Event x2</color>" : "";
                    var label = UIKit.Label(row.transform, $"<b>{q.title}</b>{boost}\n{UITheme.MutedTag}{q.rewardText}  ·  +{q.points} activity</color>", 20, q.claimed ? UIKit.Muted : UIKit.Parchment, TextAnchor.MiddleLeft);
                    UIKit.Anchor(label.rectTransform, Vector2.zero, Vector2.one, new Vector2(18, 26), new Vector2(-420, 0));
                    var pb = UIKit.ProgressBar(row.transform, q.done ? new Color(0.45f, 0.8f, 0.4f) : UIKit.Gold, $"{q.progress:N0} / {q.target:N0}", 15);
                    UIKit.Anchor(pb.Root, Vector2.zero, new Vector2(1, 0), new Vector2(18, 8), new Vector2(-420, 30));
                    pb.Set(q.target > 0 ? (float)q.progress / q.target : 1f);
                    var item = q;
                    Button act;
                    if (q.claimed) { act = UIKit.Button(row.transform, "Done", () => { }, UIKit.PanelLight, 20); act.interactable = false; }
                    else if (q.done) act = UIKit.Button(row.transform, "Claim", () => _ = ClaimQuest(item.id), UIKit.ButtonColor, 22);
                    else act = UIKit.Button(row.transform, "Go", () => GoDo(item.screen), UIKit.PanelLight, 22);
                    act.gameObject.name = "QuestAct_" + q.id;
                    UIKit.Anchor(act.GetComponent<RectTransform>(), new Vector2(1, 0.5f), new Vector2(1, 0.5f), new Vector2(-200, -30), new Vector2(-16, 30));
                    top += 100;
                }
        }

        private void BuildAchievementsTab(RectTransform panel, DailyView d)
        {
            float top = 90;
            if (d.achievements == null) return;
            foreach (var a in d.achievements)
            {
                bool maxed = a.tier >= a.tiers;
                var row = UIKit.Box(panel, "Achievement_" + a.id, new Color(1, 1, 1, maxed ? 0.04f : 0.08f));
                UIKit.Anchor(row.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(24, -top - 80), new Vector2(-24, -top));
                for (int k = 0; k < a.tiers; k++)
                {
                    var star = HudArt.IconImage(row.rectTransform, "star", new Vector2(30 + k * 30, 12), 30, new Vector2(0, 0.5f));
                    star.color = k < a.tier ? Color.white : new Color(0.25f, 0.25f, 0.27f, 0.9f);
                }
                string goal = maxed ? $"{UITheme.SuccessTag}All tiers earned</color>" : $"{a.detail}: {Mathf.Min(a.value, a.target):N0} / {a.target:N0}  ·  {UITheme.MutedTag}{a.rewardText}</color>";
                var label = UIKit.Label(row.transform, $"<b>{a.title}</b>\n{goal}", 19, maxed ? UIKit.Muted : UIKit.Parchment, TextAnchor.MiddleLeft);
                UIKit.Anchor(label.rectTransform, Vector2.zero, Vector2.one, new Vector2(126, 0), new Vector2(-220, 0));
                if (!maxed)
                {
                    var id = a.id;
                    var act = UIKit.Button(row.transform, "Claim", () => _ = ClaimAchievement(id), a.canClaim ? UIKit.ButtonColor : UIKit.PanelLight, 21);
                    act.gameObject.name = "AchAct_" + a.id;
                    act.interactable = a.canClaim;
                    UIKit.Anchor(act.GetComponent<RectTransform>(), new Vector2(1, 0.5f), new Vector2(1, 0.5f), new Vector2(-196, -28), new Vector2(-16, 28));
                }
                top += 86;
            }
        }

        private void BuildEventsTab(RectTransform panel, DailyView d)
        {
            var e = d.@event;
            if (e == null) return;
            var card = UIKit.Box(panel, "TodayEvent", new Color(0.3f, 0.12f, 0.08f, 0.85f));
            UIKit.Anchor(card.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(24, -300), new Vector2(-24, -86));
            HudArt.IconImage(card.rectTransform, e.icon, new Vector2(80, 30), 110, new Vector2(0, 0.5f));
            var head = UIKit.Label(card.transform, $"<size=16>{UITheme.GoldTag}TODAY · ends in {Until(d.resetAt)}</color></size>\n<b>{e.name}</b>\n{UITheme.MutedTag}{e.description}</color>", 26, UIKit.Parchment, TextAnchor.UpperLeft);
            UIKit.Anchor(head.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(160, -130), new Vector2(-20, -14));
            var b = e.bonus;
            var task = UIKit.Label(card.transform, $"{b.title}  ·  {UITheme.GoldTag}{b.rewardText}</color>", 19, UIKit.Parchment, TextAnchor.MiddleLeft);
            UIKit.Anchor(task.rectTransform, Vector2.zero, new Vector2(1, 0), new Vector2(160, 46), new Vector2(-220, 78));
            var pb = UIKit.ProgressBar(card.transform, b.done ? new Color(0.45f, 0.8f, 0.4f) : UIKit.Gold, $"{b.progress:N0} / {b.target:N0}", 15);
            UIKit.Anchor(pb.Root, Vector2.zero, new Vector2(1, 0), new Vector2(160, 16), new Vector2(-220, 42));
            pb.Set(b.target > 0 ? (float)b.progress / b.target : 1f);
            Button act;
            string bid = b.id, screen = b.screen;
            if (b.claimed) { act = UIKit.Button(card.transform, "Done", () => { }, UIKit.PanelLight, 20); act.interactable = false; }
            else if (b.done) act = UIKit.Button(card.transform, "Claim", () => _ = ClaimQuest(bid), UIKit.ButtonColor, 22);
            else act = UIKit.Button(card.transform, "Go", () => GoDo(screen), UIKit.PanelLight, 22);
            act.gameObject.name = "EventBonusAct";
            UIKit.Anchor(act.GetComponent<RectTransform>(), new Vector2(1, 0), new Vector2(1, 0), new Vector2(-196, 18), new Vector2(-16, 78));

            var weekHead = UIKit.Label(panel, "<b>This week</b>", 24, UIKit.Gold, TextAnchor.MiddleLeft);
            UIKit.Anchor(weekHead.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(28, -350), new Vector2(-28, -312));
            if (d.calendar == null) return;
            for (int i = 0; i < d.calendar.Length; i++)
            {
                var c = d.calendar[i];
                float top = 362 + i * 80;
                var cell = UIKit.Box(panel, "Calendar_" + i, c.today ? new Color(0.5f, 0.3f, 0.1f, 0.9f) : new Color(1, 1, 1, 0.07f));
                UIKit.Anchor(cell.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(24, -top - 70), new Vector2(-24, -top));
                HudArt.IconImage(cell.rectTransform, c.icon, new Vector2(48, 0), 60, new Vector2(0, 0.5f));
                var day = DateTimeOffset.FromUnixTimeSeconds((long)c.startsAt + 7 * 3600).UtcDateTime;
                var nl = UIKit.Label(cell.transform, $"{UITheme.GoldTag}{(c.today ? "Today" : day.ToString("ddd d"))}</color>  <b>{c.name}</b>\n{UITheme.MutedTag}{c.description}</color>", 24, UIKit.Parchment, TextAnchor.MiddleLeft);
                UIKit.Anchor(nl.rectTransform, Vector2.zero, Vector2.one, new Vector2(100, 0), new Vector2(-18, 0));
            }
        }

        private void ShowTreasuryPopup()
        {
            var t = Daily?.treasury;
            if (t == null) return;
            var panel = NewPanel("treasury", "Welcome back", new Vector2(760, 440));
            panel.anchoredPosition = new Vector2(0, 20);
            HudArt.IconImage(panel, "chest", new Vector2(120, -10), 150, new Vector2(0, 0.5f));
            int h = t.elapsedSec / 3600, m = t.elapsedSec % 3600 / 60;
            var text = UIKit.Label(panel, $"While you were away ({h}h {m}m{(t.full ? ", the treasury is full" : "")}), the <b>Royal Treasury</b> collected:\n\n{UITheme.GoldTag}<size=26>{t.pendingText}</size></color>", 22, UIKit.Parchment, TextAnchor.MiddleLeft);
            UIKit.Anchor(text.rectTransform, Vector2.zero, Vector2.one, new Vector2(230, 110), new Vector2(-30, -70));
            var collect = UIKit.Button(panel, "Collect", () => _ = ClaimTreasury(), UIKit.ButtonColor, 26);
            collect.gameObject.name = "TreasuryCollect";
            HudArt.DressButton(collect, true);
            UIKit.Anchor(collect.GetComponent<RectTransform>(), new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Vector2(-170, 24), new Vector2(170, 104));
        }
    }
}
