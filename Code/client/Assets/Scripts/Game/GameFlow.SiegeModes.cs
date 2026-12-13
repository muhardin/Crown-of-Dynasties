using System;
using System.Threading.Tasks;
using CrownOfDynasties.Core;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Game
{
    // Packages 29 + 30: the Dynasty Siege as a permanent mode. Daily Siege (one data-driven variant
    // a day, first clear pays once), Endless Siege (growing waves, personal best and leaderboard)
    // and Quick Play (one tap to the best thing to do right now, no timers).
    public partial class GameFlow
    {
        public DailySiegeFinishResponse LastDailySiegeResult { get; private set; }
        public EndlessSiegeFinishResponse LastEndlessResult { get; private set; }

        // ------------------------------------------------------------------ mode select

        public async Task OpenSiegeModes()
        {
            var root = NewScreen("siege_modes", fullScreen: true);
            topBar.SetActive(false);
            SiegeModesResponse res = null;
            if (!await Run(async () => { res = await Net.SiegeModesAsync(); })) return;
            if (CurrentScreen != "siege_modes") return;
            var m = res.modes;

            var art = UIKit.Picture(root, FrontierGateArt);
            UIKit.Stretch(art.rectTransform);
            if (art.texture != null)
            {
                var fit = art.gameObject.AddComponent<AspectRatioFitter>();
                fit.aspectMode = AspectRatioFitter.AspectMode.EnvelopeParent;
                fit.aspectRatio = art.texture.width / (float)art.texture.height;
            }
            art.color = new Color(0.5f, 0.5f, 0.5f);

            var banner = UIKit.Box(root, "SiegeTitle", Color.white);
            HudArt.Dress(banner, HudArt.TitleBanner);
            banner.raycastTarget = false;
            UIKit.Place(banner.rectTransform, new Vector2(0, 430), new Vector2(620, 100));
            var title = UIKit.Display(UIKit.Label(banner.transform, "DYNASTY SIEGE", 46, UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold));
            UIKit.Stretch(title.rectTransform);
            title.gameObject.AddComponent<Outline>().effectColor = new Color(0.08f, 0.04f, 0.01f, 0.9f);

            var back = UIKit.Button(root, "Kingdom", ShowKingdom, Color.white, 24);
            back.gameObject.name = "Button_Kingdom";
            HudArt.Dress(back.image, HudArt.ButtonBlue);
            HudArt.OutlineLabel(back);
            UIKit.Anchor((RectTransform)back.transform, Vector2.up, Vector2.up, new Vector2(28, -104), new Vector2(228, -32));

            // Daily card (left).
            var daily = ModeCard(root, "DailyCard", new Vector2(-400, -30), "DAILY SIEGE");
            var d = m.daily;
            ModeText(daily, d.name, 40, UIKit.Gold, 190, 60, true);
            ModeText(daily, d.tagline, 24, UIKit.Parchment, 120, 70);
            ModeText(daily, d.rules, 21, UIKit.Muted, 52, 40);
            ModeText(daily, d.cleared
                ? "Cleared today. Replays are free practice."
                : "First clear today: " + d.rewardText, 24, d.cleared ? UIKit.Good : UIKit.Gold, -10, 60);
            ModeText(daily, $"Tomorrow: {d.tomorrow}   ·   New Daily in {ResetIn(m.resetAt)}", 20, UIKit.Muted, -76, 36);
            var playDaily = UIKit.Button(daily, "Play Daily", () => _ = OpenDailySiege(), Color.white, 30);
            HudArt.Dress(playDaily.image, d.cleared ? HudArt.ButtonBlue : HudArt.ButtonGreen);
            HudArt.OutlineLabel(playDaily);
            UIKit.Place((RectTransform)playDaily.transform, new Vector2(0, -186), new Vector2(380, 96));
            bool mentor = d.mentorTokens > 0 && !string.IsNullOrEmpty(d.mentorHero);
            if (mentor)
            {
                // Mentor Summon Token (package 45): the borrowed Guildmate's hero joins one run.
                var withMentor = UIKit.Button(daily, $"Mentor: {d.mentorHero}", () => _ = OpenDailySiege(true), Color.white, 17);
                withMentor.gameObject.name = "Button_SiegeMentor";
                HudArt.Dress(withMentor.image, HudArt.ButtonGold);
                HudArt.OutlineLabel(withMentor);
                UIKit.Place((RectTransform)withMentor.transform, new Vector2(d.practiceWrits > 0 ? 165 : 0, -116), new Vector2(320, 40));
            }
            if (d.practiceWrits > 0)
            {
                // Siege Practice Writ (package 45): tomorrow's siege with a trial lineup, no rewards.
                var practice = UIKit.Button(daily, $"Practice tomorrow ({d.practiceWrits})", () => _ = OpenSiegePractice(), Color.white, 22);
                practice.gameObject.name = "Button_SiegePractice";
                HudArt.Dress(practice.image, HudArt.ButtonBlue);
                HudArt.OutlineLabel(practice);
                UIKit.Place((RectTransform)practice.transform, new Vector2(mentor ? -165 : 0, -116), new Vector2(mentor ? 300 : 300, 40));
            }

            // Endless card (right).
            var endless = ModeCard(root, "EndlessCard", new Vector2(400, -30), "ENDLESS SIEGE");
            var e = m.endless;
            ModeText(endless, e.best > 0 ? $"Best: {e.best} of {e.waves} waves" : $"Hold all {e.waves} waves", 36, UIKit.Gold, 190, 56, true);
            ModeText(endless, e.yourRank > 0 ? $"Your rank: #{e.yourRank}" : "Waves grow stronger until the gate falls.", 24, UIKit.Parchment, 136, 40);
            var board = new System.Text.StringBuilder();
            if (e.top != null)
            {
                for (int i = 0; i < e.top.Length && i < 5; i++)
                {
                    var r = e.top[i];
                    string line = $"#{r.rank}  {r.name}  —  {r.waves} waves";
                    board.AppendLine(r.you ? $"{UITheme.GoldTag}<b>{line}</b></color>" : line);
                }
            }
            if (board.Length == 0) board.Append("No runs on the leaderboard yet. Be the first.");
            var list = ModeText(endless, board.ToString().TrimEnd(), 22, UIKit.Parchment, 10, 200);
            list.alignment = TextAnchor.UpperCenter;
            var playEndless = UIKit.Button(endless, "Play Endless", () => _ = OpenEndlessSiege(), Color.white, 30);
            HudArt.Dress(playEndless.image, HudArt.ButtonGold);
            HudArt.OutlineLabel(playEndless);
            UIKit.Place((RectTransform)playEndless.transform, new Vector2(0, -186), new Vector2(380, 96));

            if (!m.unlocked)
            {
                playDaily.interactable = playEndless.interactable = false;
                ModeText(root, "Win the opening Dynasty Siege to unlock these modes.", 26, UIKit.Bad, -390, 40);
            }
        }

        private static Transform ModeCard(Transform root, string name, Vector2 at, string heading)
        {
            var card = UIKit.Box(root, name, Color.white);
            HudArt.DressCourtPanel(card);
            UIKit.Place(card.rectTransform, at, new Vector2(720, 640));
            var head = UIKit.Box(card.transform, "Heading", Color.white);
            HudArt.Dress(head, HudArt.TitleBanner);
            head.raycastTarget = false;
            head.rectTransform.anchorMin = head.rectTransform.anchorMax = new Vector2(0.5f, 1f);
            head.rectTransform.sizeDelta = new Vector2(420, 72);
            head.rectTransform.anchoredPosition = new Vector2(0, -6);
            var t = UIKit.Label(head.transform, heading, 30, UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(t.rectTransform);
            t.gameObject.AddComponent<Outline>().effectColor = new Color(0, 0, 0, 0.85f);
            return card.transform;
        }

        private static Text ModeText(Transform parent, string text, int size, Color color, float y, float height, bool display = false)
        {
            var t = UIKit.Label(parent, text, size, color, TextAnchor.MiddleCenter, display ? FontStyle.Bold : FontStyle.Normal);
            if (display) UIKit.Display(t);
            t.supportRichText = true;
            UIKit.Place(t.rectTransform, new Vector2(0, y), new Vector2(620, height));
            return t;
        }

        private static string ResetIn(long resetAt)
        {
            long left = resetAt - DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            if (left <= 0) return "a moment";
            return left >= 3600 ? $"{left / 3600}h {left % 3600 / 60}m" : $"{Math.Max(1, left / 60)}m";
        }

        // ------------------------------------------------------------------ Daily Siege

        public async Task OpenDailySiege(bool mentor = false)
        {
            NewScreen("daily_siege", fullScreen: true);
            BattleStartResponse start = null;
            if (!await Run(async () => { start = await Net.StartDailySiegeAsync(mentor); })) return;
            OpenBattle(start, sim => _ = FinishDailySiege(sim), start.config.terrain ?? Net.CurrentKingdom?.nation);
        }

        private async Task FinishDailySiege(BattleSimulation sim)
        {
            var report = sim.BuildReport(ActiveSession.sessionId, CrownOfDynastiesClient.NewRequestId());
            DailySiegeFinishResponse res = null;
            if (!await Run(async () => { res = await Net.FinishDailySiegeAsync(report); })) return;
            LastDailySiegeResult = res;
            CurrentScreen = res.victory ? "daily_siege_victory" : "daily_siege_defeat";
            if (!res.victory)
            {
                ShowResults("Defeat", $"{sim.DefeatReason}\n\nNothing was lost. Try another tower layout or save the Ultimate for the Warlord.",
                    "Retry", () => _ = OpenDailySiege(), "Sieges", () => _ = OpenSiegeModes());
                return;
            }
            string body = res.reward != null
                ? $"{res.name} cleared!\n\nDaily reward: {res.rewardText}"
                : $"{res.name} cleared!\n\nToday's reward is already earned. Replays are free practice.";
            body += $"\n\nTomorrow: {res.tomorrow}";
            int stars = res.stars;
            ShowResults("Victory", body, "Play again", () => _ = OpenDailySiege(), "Sieges", () => _ = OpenSiegeModes(),
                panel => ShowStars(panel, stars));
        }

        // ------------------------------------------------------------------ Siege Practice (package 45)

        public async Task OpenSiegePractice()
        {
            NewScreen("siege_practice", fullScreen: true);
            BattleStartResponse start = null;
            if (!await Run(async () => { start = await Net.StartSiegePracticeAsync(); })) return;
            OpenBattle(start, sim => _ = FinishSiegePractice(sim), start.config.terrain ?? Net.CurrentKingdom?.nation);
        }

        private async Task FinishSiegePractice(BattleSimulation sim)
        {
            var report = sim.BuildReport(ActiveSession.sessionId, CrownOfDynastiesClient.NewRequestId());
            DailySiegeFinishResponse res = null;
            if (!await Run(async () => { res = await Net.FinishSiegePracticeAsync(report); })) return;
            CurrentScreen = res.victory ? "siege_practice_victory" : "siege_practice_defeat";
            ShowResults(res.victory ? "Practice won" : "Practice lost",
                (res.victory ? $"{res.name}: you held the gate." : sim.DefeatReason) + "\n\nPractice runs give no rewards. This siege is tomorrow's Daily.",
                "Sieges", () => _ = OpenSiegeModes(), "Kingdom", ShowKingdom);
        }

        // ------------------------------------------------------------------ Endless Siege

        public async Task OpenEndlessSiege()
        {
            NewScreen("endless_siege", fullScreen: true);
            BattleStartResponse start = null;
            if (!await Run(async () => { start = await Net.StartEndlessSiegeAsync(); })) return;
            OpenBattle(start, sim => _ = FinishEndlessSiege(sim), start.config.terrain ?? Net.CurrentKingdom?.nation);
        }

        private async Task FinishEndlessSiege(BattleSimulation sim)
        {
            var report = sim.BuildReport(ActiveSession.sessionId, CrownOfDynastiesClient.NewRequestId());
            EndlessSiegeFinishResponse res = null;
            if (!await Run(async () => { res = await Net.FinishEndlessSiegeAsync(report); })) return;
            LastEndlessResult = res;
            CurrentScreen = "endless_siege_result";
            string body = $"You held {res.waves} wave{(res.waves == 1 ? "" : "s")}." +
                          (res.newBest ? "\n\nNew personal best!" : $"\n\nYour best: {res.best} waves.") +
                          (res.yourRank > 0 ? $"\nLeaderboard rank: #{res.yourRank}" : "");
            ShowResults(res.victory ? "Victory" : "Run complete", body, "Try again", () => _ = OpenEndlessSiege(),
                "Sieges", () => _ = OpenSiegeModes());
        }

        // ------------------------------------------------------------------ Quick Play (package 30)

        // One tap: the server picks the best thing to do now that needs no timer.
        public async Task QuickPlay()
        {
            QuickPlayResponse res = null;
            if (!await Run(async () => { res = await Net.QuickPlayAsync(); })) return;
            var q = res.quick;
            LastQuickPlay = q;
            switch (q.action)
            {
                case "daily_siege": await OpenDailySiege(); break;
                case "endless": await OpenEndlessSiege(); break;
                case "claim":
                    if (Kingdom == null) ShowKingdom();
                    if (Kingdom != null) _ = Kingdom.ShowQuests();
                    break;
                case "build":
                    if (Kingdom == null) ShowKingdom();
                    Kingdom?.OpenBuilding(q.building);
                    break;
                default: await Route(); break;
            }
        }

        public QuickPlayInfo LastQuickPlay { get; private set; }
    }
}
