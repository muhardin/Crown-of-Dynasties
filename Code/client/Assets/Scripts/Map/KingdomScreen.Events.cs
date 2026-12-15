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
    // Milestone C package 16: the Event Hub with the First Throne War — local schedule,
    // registration, live scores, marching on the Central Wonder, result and rewards.
    public partial class KingdomScreen
    {
        public ThroneWarInfo War { get; private set; }

        public async Task<bool> EventCall(string rpc, string success, params object[] fields)
        {
            EventHubResponse res;
            try { res = await Net.EventAsync(rpc, fields); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            War = res.war;
            if (!string.IsNullOrEmpty(success)) Toast(success);
            BuildEventHub();
            if (rpc != "event_hub") _ = Refresh();
            return true;
        }

        public Task<bool> ShowEventHub() => EventCall("event_hub", "");
        public Task<bool> RegisterThrone() => EventCall("throne_register", "Your Guild is registered for the Throne War.", "requestId", CrownOfDynastiesClient.NewRequestId());
        public Task<bool> MarchOnWonder(MarchTroops troops) => EventCall("throne_march", $"{troops.Total} troops marching on the Central Wonder.", "requestId", CrownOfDynastiesClient.NewRequestId(), "troops", CrownOfDynastiesClient.TroopsJson(troops));
        public Task<bool> WithdrawFromWonder() => EventCall("throne_withdraw", "Your troops are leaving the Wonder.", "requestId", CrownOfDynastiesClient.NewRequestId());
        public Task<bool> ClaimThrone() => EventCall("throne_claim", "Throne War rewards claimed.", "requestId", CrownOfDynastiesClient.NewRequestId());

        private static string LocalDay(long unix) => DateTimeOffset.FromUnixTimeSeconds(unix).ToLocalTime().ToString("ddd d MMM HH:mm");

        private void BuildEventHub()
        {
            var w = War;
            if (w == null) return;
            long now = (long)Map.ServerNow;
            var panel = NewPanel("events", "Event Hub", new Vector2(1240, 980));
            panel.anchoredPosition = new Vector2(40, 4);
            string phase = w.phase == "registration" ? $"{UITheme.WarningTag}Registration open</color> · battle starts in {KingdomMapMath.FormatDuration(w.battleStartAt - now)}"
                : w.phase == "battle" ? $"{UITheme.ErrorTag}Battle under way</color> · closes in {KingdomMapMath.FormatDuration(w.battleEndAt - now)}"
                : $"{UITheme.MutedTag}Finished</color>" + (w.nextRegistrationAt > now ? $" · next war opens in {KingdomMapMath.FormatDuration(w.nextRegistrationAt - now)}" : "");
            var schedule = PanelText(panel, $"<b>{w.name}</b> · {phase}\nBattle {LocalDay(w.battleStartAt)}–{DateTimeOffset.FromUnixTimeSeconds(w.battleEndAt).ToLocalTime():HH:mm} (your time) · two Guilds · hold the Central Wonder: 1 point a second",
                290, 70, 24); // below the two button rows
            schedule.gameObject.name = "WarSchedule";
            // Every event place, as full-size buttons (§22.2), four to a row.
            var places = new (string label, string name, Action open, bool main)[]
            {
                ("Events", "HubLiveEvents", () => _ = ShowLiveEvents(), true),
                ("Hero Arena", "HubArena", () => _ = ShowArena(), true),
                ("War Front", "HubFront", () => _ = ShowFront(), true),
                ("Hero Banner", "HubBanner", () => _ = ShowBanner(), true),
                ("Rankings", "HubRankings", () => _ = ShowMonument("rankings"), false),
                ("Royal Court", "HubRoyal", () => _ = ShowRoyalCourt(), false),
                ("Invite friends", "HubInvite", () => _ = ShowInvite(), false),
                ("King's Realm", "HubRealm", () => _ = ShowRoyalRealm(), false), // package 56
                ("Kings' Council", "HubCouncil", () => _ = ShowKingsCouncil(), false), // package 57
                ("Behemoth Lairs", "HubBehemoth", () => _ = ShowBehemoth(), false), // package 59
                ("Tribe Warbands", "HubTribes", () => _ = ShowTribeAlliance(), false), // package 59
                ("War Report Cards", "HubWarCards", () => _ = ShowWarReportCards(), false), // package 60
                ("Grand Emperor", "HubEmperor", () => _ = ShowGrandEmperor(), false) // package 60
            };
            for (int i = 0; i < places.Length; i++)
            {
                var place = places[i];
                float w0 = 287;
                var b = UIKit.Button(panel, place.label, () => place.open(), place.main ? UIKit.ButtonColor : UIKit.PanelLight, 26);
                b.gameObject.name = place.name;
                PlaceLeft(b, 76 + (i / 4) * 104, 28 + (i % 4) * (w0 + 12), w0);
                ((RectTransform)b.transform).sizeDelta = new Vector2(w0, 96);
            }
            float top = 366 + Mathf.Max(0, (places.Length - 1) / 4 - 1) * 104;

            PanelText(panel, "<b>Guilds</b>", top, 32, 24); top += 34;
            if (w.guilds == null || w.guilds.Length == 0) { PanelText(panel, "No Guild has registered yet.", top, 32, 24).color = UIKit.Muted; top += 36; }
            else foreach (var g in w.guilds)
            {
                bool holds = w.holder != null && w.holder.Present && w.holder.guildId == g.guildId;
                RowText(panel, $"{(g.mine ? $"{UITheme.WarningTag}" : "")}[{g.tag}] {g.name}{(g.mine ? " (yours)</color>" : "")} · {CounterPractice.Title(g.nation)} · <b>{g.score:N0} points</b>{(holds ? (w.phase == "ended" ? " · held the Wonder at the close" : $" · {UITheme.SuccessTag}holds the Wonder</color> (garrison power {w.garrisonPower:N0})") : "")}", top, 20, 24);
                top += 44;
            }
            if (w.phase == "registration" && w.slotsLeft > 0) { PanelText(panel, $"{w.slotsLeft} place{(w.slotsLeft > 1 ? "s" : "")} left. Guild Leaders and Officers register.", top, 32, 24).color = UIKit.Muted; top += 34; }

            // Package 56: the four Outer Sanctums, half a point a second each while held.
            if (w.sanctums != null && w.sanctums.Length > 0 && w.phase != "ended")
            {
                PanelText(panel, $"<b>Outer Sanctums</b> {UITheme.MutedTag}· {w.sanctumRule}</color>", top, 30, 20).gameObject.name = "SanctumRule";
                top += 34;
                var home0 = Map.Data != null && Map.Data.mine != null ? Map.Data.mine.troopsHome : new MarchTroops();
                for (int i = 0; i < w.sanctums.Length && i < 4; i++)
                {
                    var s = w.sanctums[i];
                    var sid = s.id;
                    var sname = s.name;
                    string held = string.IsNullOrEmpty(s.holderTag) ? "empty" : $"[{s.holderTag}] {s.garrisonPower:N0}";
                    string mineTxt = s.myTroops > 0 ? $" · yours {s.myTroops}" : "";
                    var sb = UIKit.Button(panel, $"{sname.Replace(" Sanctum", "")} · {held}{mineTxt}", () =>
                    {
                        if (w.canMarch) _ = MarchOnSanctum(sid, sname, new MarchTroops { infantry = home0.infantry, ranged = home0.ranged, cavalry = home0.cavalry });
                        else { ClosePanel(); GoTo(new Vector2(s.x, s.y)); }
                    }, w.canMarch ? new Color(0.42f, 0.2f, 0.14f) : UIKit.PanelLight, 18);
                    sb.gameObject.name = "Sanctum_" + sid;
                    PlaceLeft(sb, top, 28 + i * 299, 287);
                }
                top += 54;
                if (w.canMarch) { PanelText(panel, $"{UITheme.MutedTag}Tap a Sanctum to march all troops at home there.</color>", top, 26, 17); top += 28; }
            }

            if (w.garrison != null && w.garrison.Any(t => t.mine) || w.incoming != null && w.incoming.Length > 0)
            {
                string mine = w.garrison != null && w.garrison.Any(t => t.mine) ? $"Your troops at the Wonder: {w.garrison.Where(t => t.mine).Sum(t => t.count)}. " : "";
                string inc = w.incoming != null && w.incoming.Length > 0 ? "Guild marches on the way: " + string.Join(", ", w.incoming.Take(4).Select(i => $"{i.ownerName} {i.count} in {KingdomMapMath.FormatDuration(i.arriveAt - now)}")) : "";
                PanelText(panel, mine + inc, top, 40, 24); top += 44;
            }

            if (w.winner != null && w.phase == "ended")
            {
                string res = string.IsNullOrEmpty(w.winner.guildId) ? $"<b>No winner.</b> {w.winner.reason}" : $"<b>[{w.winner.tag}] {w.winner.name} won.</b> {w.winner.reason}";
                PanelText(panel, $"{res}\nThe Wonder is now {UITheme.WarningTag}{w.wonder.label}</color>.", top, 64, 24).gameObject.name = "WarResult";
                top += 70;
            }
            if (w.lastWar != null && w.lastWar.Present && w.phase == "registration")
            {
                PanelText(panel, string.IsNullOrEmpty(w.lastWar.winnerTag) ? $"{w.lastWar.name}: no winner." : $"{w.lastWar.name}: won by <b>[{w.lastWar.winnerTag}] {w.lastWar.winnerName}</b>.", top, 34, 24).gameObject.name = "LastWar";
                top += 38;
            }
            if (w.myReward != null && w.myReward.Present)
            {
                PanelText(panel, $"Your reward{(string.IsNullOrEmpty(w.myReward.warName) ? "" : $" from {w.myReward.warName}")}: <b>{w.myReward.title}</b> title, {(w.myReward.kind == "victor" ? "victor's" : "contender's")} banner and {w.myReward.gold:N0} Gold{(w.myReward.claimed ? $" · {UITheme.SuccessTag}claimed</color>" : "")}", top, 64, 24);
                top += 68;
            }
            int logLines = Mathf.Min(5, Mathf.FloorToInt((850 - top) / 30) - 1); // what fits above the buttons
            if (w.log != null && w.log.Length > 0 && logLines > 0)
                PanelText(panel, "<b>War log</b>\n" + string.Join("\n", w.log.Take(logLines).Select(l => $"{UITheme.MutedTag}{LocalTime(l.at)}</color> {l.text}")), top + 4, 30 * (logLines + 1), 24);

            float x = 28;
            if (w.canRegister) { var reg = PanelButton(panel, "Register my Guild", () => _ = RegisterThrone(), x, 28, 300, HudPrimary); reg.gameObject.name = "WarRegister"; x += 316; }
            if (w.canMarch)
            {
                var home = Map.Data != null && Map.Data.mine != null ? Map.Data.mine.troopsHome : new MarchTroops();
                var all = new MarchTroops { infantry = home.infantry, ranged = home.ranged, cavalry = home.cavalry };
                var go = PanelButton(panel, $"March all ({all.Total}) · {KingdomMapMath.FormatDuration(w.travelSec)}", () => _ = MarchOnWonder(all), x, 28, 380, new Color(0.5f, 0.16f, 0.12f));
                go.gameObject.name = "WarMarch";
                go.interactable = all.Total > 0;
                x += 396;
            }
            if (w.garrison != null && w.garrison.Any(t => t.mine) || w.sanctums != null && w.sanctums.Any(s => s.myTroops > 0)) { PanelButton(panel, "Withdraw", () => _ = WithdrawFromWonder(), x, 28, 180, UIKit.PanelLight).gameObject.name = "WarWithdraw"; x += 196; }
            if (w.myReward != null && w.myReward.Present && !w.myReward.claimed) { PanelButton(panel, "Claim rewards", () => _ = ClaimThrone(), x, 28, 240, HudPrimary).gameObject.name = "WarClaim"; x += 256; }
            PanelButton(panel, "Go to Wonder", () => { ClosePanel(); GoTo(new Vector2(300, 300)); }, x, 28, 220, UIKit.PanelLight).gameObject.name = "WarGoTo";
        }
    }
}
