using System;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Core;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;

namespace CrownOfDynasties.Map
{
    // Package 59: tribe warbands (hire the warband of a tribe your scouts found) and the Behemoth Lairs
    // (a Guild hunt for the Leviathan and the Volcanic Garuda, summoned once in a Throne War).
    public partial class KingdomScreen
    {
        public TribeAllianceInfo TribeAlliance { get; private set; }
        public BehemothInfo Behemoth { get; private set; }
        public int LairTroops = 2000;

        // ------------------------------------------------------------------ tribe warbands
        public Task<bool> ShowTribeAlliance() => TribeCall("");
        public Task<bool> HireWarband(string tribeId) => TribeCall("The warband waits at your castle for 2 hours.", "hire", tribeId);

        private async Task<bool> TribeCall(string success, params object[] fields)
        {
            TribeAllianceResponse res;
            try
            {
                res = fields.Length == 0
                    ? await Net.LiveOpsAsync<TribeAllianceResponse>("tribe_alliance")
                    : await Net.LiveOpsAsync<TribeAllianceResponse>("tribe_alliance", fields.Concat(new object[] { "requestId", CrownOfDynastiesClient.NewRequestId() }).ToArray());
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            TribeAlliance = res.alliance;
            if (!string.IsNullOrEmpty(success)) Toast(success);
            RefreshHud();
            BuildTribeAlliance();
            return true;
        }

        private void BuildTribeAlliance()
        {
            var a = TribeAlliance;
            if (a == null) return;
            var panel = NewPanel("tribes", "Tribe Warbands", new Vector2(1100, 820));
            panel.anchoredPosition = new Vector2(80, 40);
            if (!a.on)
            {
                PanelText(panel, $"{UITheme.MutedTag}The tribes do not send warbands in this Kingdom yet.</color>", 80, 60, 22);
                return;
            }
            float top = 80;
            string squad = a.squad != null && !string.IsNullOrEmpty(a.squad.name)
                ? $"{UITheme.SuccessTag}{a.squad.name} waits at your castle: +{a.squad.power:N0} power on your next attack (until {LocalTime(a.squad.until)}).</color>"
                : a.hiredToday ? $"{UITheme.MutedTag}You hired a warband today. The tribes answer again tomorrow.</color>" : $"A warband costs {a.hireGold:N0} Gold and adds {a.squadPower:N0} power.";
            PanelText(panel, squad, top, 60, 21).gameObject.name = "WarbandStatus";
            top += 70;
            var tribes = a.tribes ?? new TribeInfo[0];
            if (tribes.Length == 0) { PanelText(panel, "Your scouts have not found a tribe yet. Search the map in Field > Tribes.", top, 40, 20).color = UIKit.Muted; top += 50; }
            foreach (var t in tribes)
            {
                float right = 0;
                string id = t.id;
                bool can = !a.hiredToday && (a.squad == null || string.IsNullOrEmpty(a.squad.name));
                var b = RowButton(panel, "Hire", () => _ = HireWarband(id), top, ref right, 160, "Hire_" + t.id, UIKit.ButtonColor);
                b.interactable = can;
                RowText(panel, $"<b>{t.name}</b> · {t.kind}", top, right + 20, 20).gameObject.name = "Tribe_" + t.id;
                top += 52;
            }
            PanelText(panel, string.Join("\n", (a.rules ?? new string[0]).Select(r => $"{UITheme.MutedTag}{r}</color>")), Mathf.Max(top + 10, 520), 200, 17);
        }

        // ------------------------------------------------------------------ Behemoth Lairs
        public Task<bool> ShowBehemoth() => LairCall("");
        public Task<bool> CallHunt(string lairId) => LairCall("The hunt is on for 30 minutes. Call your Guildmates!", "call", lairId);
        public Task<bool> StrikeLair(string lairId) => LairCall("", "attack", lairId, "troops", CrownOfDynastiesClient.TroopsJson(new MarchTroops { infantry = LairTroops }));
        public Task<bool> ClaimLair(string lairId) => LairCall("Reward claimed.", "claim", lairId);

        private async Task<bool> LairCall(string success, params object[] fields)
        {
            BehemothResponse res;
            try
            {
                res = fields.Length == 0
                    ? await Net.LiveOpsAsync<BehemothResponse>("behemoth")
                    : await Net.LiveOpsAsync<BehemothResponse>("behemoth", fields.Concat(new object[] { "requestId", CrownOfDynastiesClient.NewRequestId() }).ToArray());
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Behemoth = res.behemoth;
            if (!string.IsNullOrEmpty(res.note)) Toast(res.note);
            else if (res.damage > 0) Toast($"{res.damage:N0} damage · +{res.gold:N0} Gold · {res.wounded:N0} wounded");
            else if (!string.IsNullOrEmpty(success)) Toast(success);
            RefreshHud();
            BuildBehemoth();
            return true;
        }

        public async Task<bool> SummonBehemoth(string lairId)
        {
            BehemothSummonResponse res;
            try { res = await Net.LiveOpsAsync<BehemothSummonResponse>("behemoth_summon", "lairId", lairId, "requestId", CrownOfDynastiesClient.NewRequestId()); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Toast(res.text);
            await ShowBehemoth();
            return true;
        }

        private void BuildBehemoth()
        {
            var v = Behemoth;
            if (v == null) return;
            var panel = NewPanel("behemoth", "Behemoth Lairs", new Vector2(1180, 920));
            panel.anchoredPosition = new Vector2(80, 30);
            if (!v.on)
            {
                PanelText(panel, $"{UITheme.MutedTag}The Behemoth Lairs open later in this Kingdom.</color>", 80, 60, 22);
                return;
            }
            if (v.guild == null || string.IsNullOrEmpty(v.guild.tag))
            {
                PanelText(panel, "Join a Guild to hunt a Behemoth: it takes 10 Guildmates in one hunt.", 80, 60, 22).color = UIKit.Muted;
                return;
            }
            float top = 80;
            long now = (long)Map.ServerNow;
            foreach (var l in v.lairs ?? new LairInfo[0])
            {
                string id = l.id;
                string state = l.tamed ? $"{UITheme.SuccessTag}Tamed by [{v.guild.tag}]</color> · {l.summon}"
                    : l.huntUntil > now ? $"Hunt on: {KingdomMapMath.FormatDuration(l.huntUntil - now)} left · {l.hunters} of {v.minHunters} hunters · HP {l.hp:N0} / {l.maxHp:N0}"
                    : $"{UITheme.MutedTag}Sleeping in its lair at ({l.x:0}, {l.y:0}) · HP {l.maxHp:N0}</color>";
                PanelText(panel, $"<b>{l.name}</b>\n{state}", top, 64, 21).gameObject.name = "Lair_" + l.id;
                top += 68;
                // Health bar.
                var back = UIKit.Box(panel, "LairBar_" + l.id, new Color(0.12f, 0.08f, 0.06f, 0.9f));
                UIKit.Anchor(back.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(28, -top - 22), new Vector2(-28, -top));
                var fill = UIKit.Box(back.transform, "Fill", l.id == "leviathan" ? new Color(0.2f, 0.5f, 0.8f) : new Color(0.85f, 0.35f, 0.1f));
                var rt = fill.rectTransform;
                rt.anchorMin = Vector2.zero;
                rt.anchorMax = new Vector2(l.maxHp > 0 ? Mathf.Clamp01((float)l.hp / l.maxHp) : 0, 1);
                rt.offsetMin = rt.offsetMax = Vector2.zero;
                top += 32;
                float x = 28;
                if (l.tamed) { PanelButtonAt(panel, "Summon in Throne War", () => _ = SummonBehemoth(id), x, top, 320, "Summon_" + id); x += 336; }
                else if (l.huntUntil > now) { PanelButtonAt(panel, $"Strike ({LairTroops:N0}) · {l.strikesLeft} left", () => _ = StrikeLair(id), x, top, 360, "Strike_" + id).interactable = l.strikesLeft > 0; x += 376; }
                else { PanelButtonAt(panel, "Call the hunt", () => _ = CallHunt(id), x, top, 260, "CallHunt_" + id); x += 276; }
                if (!string.IsNullOrEmpty(l.reward)) PanelButtonAt(panel, $"Claim {l.reward}", () => _ = ClaimLair(id), x, top, 420, "ClaimLair_" + id);
                top += 90;
                var rank = l.ranking ?? new LairHunter[0];
                if (rank.Length > 0) { PanelText(panel, $"{UITheme.MutedTag}" + string.Join(" · ", rank.Take(5).Select(h => $"{h.name} {h.damage:N0}")) + "</color>", top, 30, 16); top += 36; }
            }
            PanelButton(panel, "−", () => { LairTroops = Math.Max(500, LairTroops - 500); BuildBehemoth(); }, 28, 28, 70, UIKit.PanelLight);
            PanelButton(panel, "+", () => { LairTroops += 500; BuildBehemoth(); }, 108, 28, 70, UIKit.PanelLight);
            PanelText(panel, string.Join("\n", (v.rules ?? new string[0]).Select(r => $"{UITheme.MutedTag}{r}</color>")), Mathf.Max(top, 620), 180, 16);
        }

        // A full-size button placed from the top of the panel.
        private UnityEngine.UI.Button PanelButtonAt(RectTransform panel, string label, Action onClick, float x, float top, float width, string name)
        {
            var b = UIKit.Button(panel, label, onClick, UIKit.ButtonColor, 22);
            b.gameObject.name = name;
            PlaceLeft(b, top, x, width);
            ((RectTransform)b.transform).sizeDelta = new Vector2(width, 76);
            return b;
        }
    }
}
