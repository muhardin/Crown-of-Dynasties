using System;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Package 26: the VIP panel (free daily streak points, convenience perks only).
    // Package 32: the Battle Pass panel (free and premium tracks, this week's chapter, season finale).
    public partial class KingdomScreen
    {
        public PassInfo LastPass { get; private set; }
        public VipInfo LastVip { get; private set; }
        private int passPage = -1;
        private bool liveopsBusy;

        // ------------------------------------------------------------------ VIP

        public async Task ShowVip()
        {
            var panel = NewPanel("vip", "VIP", new Vector2(1100, 800));
            if (LastVip == null) PanelText(panel, Loc.T("Loading…"), 120, 40).alignment = TextAnchor.MiddleCenter;
            else BuildVipPanel(LastVip);
            try
            {
                var res = await Net.VipAsync("vip_view");
                if (this == null) return;
                LastVip = res.vip;
                if (OpenPanel == "vip") BuildVipPanel(res.vip);
            }
            catch (Exception e) { if (this != null) Toast(Networking.CrownOfDynastiesClient.Describe(e)); }
        }

        private void BuildVipPanel(VipInfo v)
        {
            var panel = NewPanel("vip", $"VIP {v.level}", new Vector2(1100, 860));
            string next = v.nextAt > 0 ? $"{v.points:N0} / {v.nextAt:N0} points to VIP {v.level + 1}" : $"{v.points:N0} points · highest level";
            var head = PanelText(panel, next, 92, 40, UITheme.LabelSize);
            head.color = UITheme.Frame;
            Bar(panel, "VipProgress", 140, v.nextAt > 0 ? Mathf.Clamp01((float)v.points / v.nextAt) : 1f);

            string streak = v.streak > 0 ? $"Login streak: {v.streak} day{(v.streak == 1 ? "" : "s")}. " : "";
            PanelText(panel, streak + (v.canClaim ? $"Today: +{v.todayPoints} VIP points and your VIP chest." : "Today's VIP reward is claimed. Come back tomorrow."), 180, 40, UITheme.BodySize);

            var perksHead = PanelText(panel, $"VIP {v.level} perks", 240, 40, UITheme.LabelSize);
            perksHead.color = UITheme.Frame;
            PanelText(panel, "• " + string.Join("\n• ", v.perkText ?? new string[0]), 280, 160, UITheme.BodySize);

            if (v.levels != null && v.level < v.levels.Length)
            {
                var n = v.levels[v.level];
                var nextHead = PanelText(panel, $"VIP {n.level} at {n.points:N0} points", 450, 40, UITheme.LabelSize);
                nextHead.color = UIKit.Muted;
                PanelText(panel, "• " + string.Join("\n• ", n.perks ?? new string[0]), 492, 160, UITheme.BodySize).color = UIKit.Muted;
            }
            var note = PanelText(panel, v.note ?? "", 668, 60, UITheme.BodySize);
            note.color = UIKit.Muted;

            var claim = PanelButton(panel, v.canClaim ? $"Claim +{v.todayPoints} points" : "Claimed today", () => _ = ClaimVip(), 28, 28, 400, HudPrimary);
            claim.gameObject.name = "Button_VipClaim";
            claim.interactable = v.canClaim;
            ((RectTransform)claim.transform).sizeDelta = new Vector2(400, UITheme.MinTap);
        }

        private async Task ClaimVip()
        {
            if (liveopsBusy) return;
            liveopsBusy = true;
            try
            {
                var res = await Net.VipAsync("vip_claim", "requestId", Guid.NewGuid().ToString());
                if (this == null) return;
                LastVip = res.vip;
                Toast(res.levelUp ? $"VIP {res.vip.level}! +{res.granted.vipPoints} points and the VIP chest." : $"+{res.granted.vipPoints} VIP points and the VIP chest.");
                RefreshHud();
                if (OpenPanel == "vip") BuildVipPanel(res.vip);
            }
            catch (Exception e) { if (this != null) Toast(Networking.CrownOfDynastiesClient.Describe(e)); }
            finally { liveopsBusy = false; }
        }

        // ------------------------------------------------------------------ Battle Pass

        public async Task ShowPass()
        {
            var panel = NewPanel("pass", "Battle Pass", new Vector2(1240, 880));
            if (LastPass == null) PanelText(panel, Loc.T("Loading…"), 120, 40).alignment = TextAnchor.MiddleCenter;
            else BuildPassPanel(LastPass);
            await RunPass(() => Net.PassAsync("pass_view"), null);
        }

        private async Task RunPass(Func<Task<PassResponse>> call, string done)
        {
            if (liveopsBusy) return;
            liveopsBusy = true;
            try
            {
                var res = await call();
                if (this == null) return;
                if (res.pass != null) LastPass = res.pass;
                string msg = !string.IsNullOrEmpty(res.grantedText) ? $"{done} {res.grantedText}." : done;
                if (res.chapterCleared) msg = $"Chapter cleared! {msg}";
                if (!string.IsNullOrEmpty(msg)) Toast(msg);
                RefreshHud();
                if (OpenPanel == "pass" && LastPass != null) BuildPassPanel(LastPass);
            }
            catch (Exception e) { if (this != null) Toast(Networking.CrownOfDynastiesClient.Describe(e)); }
            finally { liveopsBusy = false; }
        }

        private void BuildPassPanel(PassInfo p)
        {
            var panel = NewPanel("pass", $"Battle Pass — {p.season.name}", new Vector2(1240, 980));
            var sub = PanelText(panel, $"Season {p.season.id.TrimStart('s')} · week {p.season.week}/{p.season.weeks} · {p.season.daysLeft} days left · Tier {p.tier}/{p.maxTier} · {p.xp:N0} XP", 88, 36, UITheme.BodySize);
            sub.color = UIKit.Muted;
            int intoTier = p.tier >= p.maxTier ? p.xpPerTier : p.xp - p.tier * p.xpPerTier;
            Bar(panel, "PassProgress", 128, (float)intoTier / Mathf.Max(1, p.xpPerTier));

            // This week's chapter with its three challenges.
            var ch = p.chapter;
            var chHead = PanelText(panel, $"Chapter {p.season.week}: {ch.title}" + (ch.cleared ? "  ✓" : ""), 160, 40, UITheme.LabelSize);
            chHead.color = UITheme.Frame;
            chHead.rectTransform.offsetMax = new Vector2(-520, chHead.rectTransform.offsetMax.y);
            var story = PanelText(panel, ch.story, 200, 34, UITheme.BodySize);
            story.color = UIKit.Muted;
            story.rectTransform.offsetMax = new Vector2(-520, story.rectTransform.offsetMax.y);
            // The season finale sits beside the chapter (it needs every weekly chapter cleared).
            var finale = UIKit.Button(panel, p.finale.claimed ? "Finale claimed" : $"Finale: {p.finale.reward}",
                () => _ = RunPass(() => Net.PassAsync("season_finale_claim"), "Season finale:"), HudPrimary, UITheme.BodySize);
            finale.gameObject.name = "Button_SeasonFinale";
            finale.interactable = p.finale.canClaim;
            UIKit.Anchor((RectTransform)finale.transform, Vector2.one, Vector2.one, new Vector2(-508, -150 - UITheme.MinTap), new Vector2(-28, -150));
            float top = 252;
            foreach (var c in ch.challenges)
            {
                var row = ProgressionRow(panel, "PassChallenge_" + c.id, top, 96);
                RowText(row, $"{c.title}   <b>{c.progress:N0}/{c.target:N0}</b>   +{c.xp} XP", UITheme.BodySize, UIKit.Parchment, new Vector2(18, 10), new Vector2(-250, -10), TextAnchor.MiddleLeft);
                string id = c.id;
                var b = RowButton(row, c.claimed ? "Claimed" : "Claim", () => _ = RunPass(() => Net.PassAsync("pass_challenge_claim", "challengeId", id), "Challenge done."),
                    !c.claimed && c.progress >= c.target, "Button_PassChallenge_" + c.id, 210);
                ((RectTransform)b.transform).offsetMin = new Vector2(-226, -48);
                ((RectTransform)b.transform).offsetMax = new Vector2(-16, 48);
                top += 104;
            }

            // Three tiers at a time, both tracks; the pager sits beside the heading.
            const int perPage = 3;
            int lastPage = (p.maxTier - 1) / perPage;
            if (passPage < 0) passPage = Mathf.Clamp((p.tier - 1) / perPage, 0, lastPage);
            int first = passPage * perPage;
            var tiersHead = PanelText(panel, p.premium ? "Free and premium tracks" : "Free track · premium needs this season's Battle Pass (Shop)", top + 30, 40, UITheme.LabelSize);
            tiersHead.color = UITheme.Frame;
            tiersHead.rectTransform.offsetMax = new Vector2(-480, tiersHead.rectTransform.offsetMax.y);
            var prev = UIKit.Button(panel, "◀ Tiers", () => { passPage = Mathf.Max(0, passPage - 1); BuildPassPanel(LastPass); }, HudButton, UITheme.BodySize);
            prev.gameObject.name = "Button_PassPrev";
            prev.interactable = passPage > 0;
            UIKit.Anchor((RectTransform)prev.transform, Vector2.one, Vector2.one, new Vector2(-468, -top - UITheme.MinTap), new Vector2(-252, -top));
            var next = UIKit.Button(panel, "Tiers ▶", () => { passPage = Mathf.Min(lastPage, passPage + 1); BuildPassPanel(LastPass); }, HudButton, UITheme.BodySize);
            next.gameObject.name = "Button_PassNext";
            next.interactable = passPage < lastPage;
            UIKit.Anchor((RectTransform)next.transform, Vector2.one, Vector2.one, new Vector2(-244, -top - UITheme.MinTap), new Vector2(-28, -top));
            top += UITheme.MinTap + 8;
            for (int i = first; i < Mathf.Min(first + perPage, p.tiers.Length); i++)
            {
                var t = p.tiers[i];
                var row = ProgressionRow(panel, "PassTier_" + t.tier, top, 98);
                RowText(row, $"<b>Tier {t.tier}</b>" + (t.reached ? "" : $"\n<size={UITheme.BodySize}>{UITheme.MutedTag}{t.xp:N0} XP</color></size>"), UITheme.LabelSize,
                    t.reached ? UITheme.Frame : UIKit.Muted, new Vector2(18, 8), new Vector2(-900, -8), TextAnchor.MiddleLeft);
                RowText(row, $"Free: {t.free}\nPremium: {t.premium}", UITheme.BodySize, UIKit.Parchment, new Vector2(190, 4), new Vector2(-470, -4), TextAnchor.MiddleLeft);
                int tier = t.tier;
                var free = RowButton(row, t.freeClaimed ? "Claimed" : "Free", () => _ = RunPass(() => Net.PassAsync("pass_claim", "tier", tier, "track", "free"), $"Tier {tier}:"),
                    t.reached && !t.freeClaimed, "Button_PassFree_" + t.tier, 210);
                ((RectTransform)free.transform).offsetMin = new Vector2(-452, -48);
                ((RectTransform)free.transform).offsetMax = new Vector2(-242, 48);
                var prem = RowButton(row, t.premiumClaimed ? "Claimed" : "Premium", () => _ = RunPass(() => Net.PassAsync("pass_claim", "tier", tier, "track", "premium"), $"Tier {tier}:"),
                    p.premium && t.reached && !t.premiumClaimed, "Button_PassPremium_" + t.tier, 210);
                ((RectTransform)prem.transform).offsetMin = new Vector2(-226, -48);
                ((RectTransform)prem.transform).offsetMax = new Vector2(-16, 48);
                top += 104;
            }

        }

        // A thin gold progress bar across the panel at `top`.
        private void Bar(RectTransform panel, string name, float top, float value)
        {
            var trough = UIKit.Box(panel, name, new Color(0.02f, 0.02f, 0.02f, 0.85f));
            trough.raycastTarget = false;
            UIKit.Anchor(trough.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(28, -top - 18), new Vector2(-28, -top));
            var fill = UIKit.Box(trough.transform, "Fill", UITheme.Frame);
            fill.raycastTarget = false;
            fill.rectTransform.anchorMin = Vector2.zero;
            fill.rectTransform.anchorMax = new Vector2(Mathf.Clamp01(value), 1);
            fill.rectTransform.offsetMin = fill.rectTransform.offsetMax = Vector2.zero;
        }
    }
}
