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
    // Milestone C package 13: the Citadel tab of the Guild screen (Dark Citadel rallies).
    public partial class KingdomScreen
    {
        public CitadelInfo Citadel { get; private set; }
        private int rallyWait = 300;

        public async Task<bool> RallyCall(string rpc, string success, params object[] fields)
        {
            CitadelResponse res;
            try { res = await Net.CitadelAsync(rpc, fields); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Citadel = res.citadel;
            RefreshHud();
            if (!string.IsNullOrEmpty(success)) Toast(success);
            if (OpenPanel == "guild" && GuildTab == "citadel") BuildGuildPanel();
            _ = Refresh(); // troops at home and march slots changed
            return true;
        }

        private MarchTroops HomeTroops => Citadel != null && Citadel.home != null ? Citadel.home : new MarchTroops();

        public Task<bool> StartRally(string citadelId, int waitSec, MarchTroops troops)
            => RallyCall("rally_start", "Rally opened. Your Guild has been told in chat.", "requestId", CrownOfDynastiesClient.NewRequestId(), "citadelId", citadelId, "waitSec", waitSec, "troops", CrownOfDynastiesClient.TroopsJson(troops));

        public Task<bool> JoinRally(string rallyId, MarchTroops troops)
            => RallyCall("rally_join", $"{troops.Total} troops reserved for the rally.", "requestId", CrownOfDynastiesClient.NewRequestId(), "rallyId", rallyId, "troops", CrownOfDynastiesClient.TroopsJson(troops));

        private void BuildCitadel(RectTransform panel)
        {
            var c = Citadel;
            if (c == null) { PanelText(panel, "Loading…", 140, 40, 22); return; }
            long now = (long)Map.ServerNow;
            float top = 136;
            var objective = Net.CurrentObjective;
            if (objective != null && (objective.id == "first_rally" || objective.id == "first_rally_wait"))
            {
                PanelText(panel, $"<b>{objective.title}</b>\n{objective.detail}", top, 76, 19).color = UIKit.Gold;
                top += 78;
            }
            var r = c.rally;
            if (r != null && r.Present)
            {
                string when = r.status == "gathering" ? $"departs in {KingdomMapMath.FormatDuration(r.departAt - now)} (at {LocalTime(r.departAt)})"
                    : r.phase == "marching" ? $"fighting in {KingdomMapMath.FormatDuration(r.arriveAt - now)}" : $"home in {KingdomMapMath.FormatDuration(r.returnAt - now)}";
                string outcome = r.result != null && r.status != "gathering" ? $"\n<b>{(r.result.victory ? $"{UITheme.SuccessTag}Victory</color>" : $"{UITheme.ErrorTag}Defeat</color>")}</b> power {r.result.power:N0} vs {r.result.citadelPower:N0} (ratio {r.result.ratio:0.00}) · {r.result.wounded} wounded" : "";
                string need = r.participants.Length < r.minMembers ? $" {UITheme.ErrorTag}needs {r.minMembers - r.participants.Length} more member{(r.minMembers - r.participants.Length > 1 ? "s" : "")} or it is cancelled at departure</color>" : "";
                PanelText(panel, $"<b>Rally: {r.label} Lv.{r.level}</b> · opened by {r.leaderName} · {when}\nPower {r.power:N0} / {r.citadelPower:N0} · {r.participants.Length}/{r.maxMembers} members{need}{outcome}\n{UITheme.MutedTag}Victory share each: {r.rewardsText}</color>", top, 120, 21);
                top += 128;
                foreach (var p in r.participants.Take(8))
                {
                    RowText(panel, $"{p.name}: {p.troops.infantry} Inf · {p.troops.ranged} Rng · {p.troops.cavalry} Cav · power {p.power:N0}{(p.wounded != null && p.wounded.Total > 0 ? $" · {p.wounded.Total} wounded" : "")}", top, 20, 19);
                    top += 44;
                }
                if (r.status == "gathering")
                {
                    float x = 28;
                    if (!r.joined)
                    {
                        var home = HomeTroops;
                        var join = UIKit.Button(panel, $"Join with all troops ({home.Total})", () => _ = JoinRally(r.id, home), UIKit.ButtonColor, 19);
                        join.gameObject.name = "RallyJoin";
                        join.interactable = home.Total > 0 && c.freeSlots > 0;
                        PlaceLeft(join, top + 10, x, 340); x += 350;
                    }
                    else
                    {
                        var leave = UIKit.Button(panel, r.leaderId == Net.CurrentKingdom.userId ? "Withdraw (cancels)" : "Withdraw", () => _ = RallyCall("rally_leave", "Your troops are back in the castle.", "requestId", CrownOfDynastiesClient.NewRequestId(), "rallyId", r.id), UIKit.PanelLight, 19);
                        leave.gameObject.name = "RallyLeave";
                        PlaceLeft(leave, top + 10, x, 260); x += 270;
                    }
                    if (c.canCancel || r.leaderId == Net.CurrentKingdom.userId)
                    {
                        var cancel = UIKit.Button(panel, "Cancel rally", () => _ = RallyCall("rally_cancel", "Rally cancelled; every member's troops are back.", "requestId", CrownOfDynastiesClient.NewRequestId(), "rallyId", r.id), UIKit.PanelLight, 19);
                        cancel.gameObject.name = "RallyCancel";
                        PlaceLeft(cancel, top + 10, x, 220); x += 230;
                    }
                    var def = c.citadels.FirstOrDefault(d => d.id == r.citadelId);
                    if (def != null) PlaceLeft(UIKit.Button(panel, "Go to", () => { ClosePanel(); GoTo(new Vector2(def.x, def.y)); }, UIKit.PanelLight, 19), top + 10, x, 130);
                }
                top += 70;
            }
            else
            {
                PanelText(panel, (c.canStart ? "Open a rally on a Dark Citadel. Members join with troops before departure; it needs 2 members or it is cancelled and everyone's troops return." : "No rally under way. The Leader, Officers and R3 Veterans open rallies.")
                    + (c.rallyCapacity > 0 ? $" Guild level {c.guildLevel}: up to {c.rallyCapacity} members." : ""), top, 60, 20).color = UIKit.Muted;
                top += 64;
                if (c.canStart)
                {
                    float wx = 28;
                    foreach (int w in c.waitChoices ?? new int[0])
                    {
                        int ww = w;
                        var b = UIKit.Button(panel, $"Departs in {w / 60}m", () => { rallyWait = ww; BuildGuildPanel(); }, w == rallyWait ? UIKit.ButtonColor : UIKit.PanelLight, 18);
                        b.gameObject.name = "RallyWait_" + w;
                        PlaceLeft(b, top, wx, 200); wx += 210;
                    }
                    top += 58;
                }
                foreach (var d in c.citadels ?? new CitadelDefInfo[0])
                {
                    float right = 0;
                    var dd = d;
                    // Older servers send no lock state: treat every Citadel as open.
                    bool locked = !d.unlocked && !string.IsNullOrEmpty(d.lockReason);
                    if (c.canStart && !locked)
                    {
                        var open = RowButton(panel, "Open rally", () => _ = StartRally(dd.id, rallyWait, HomeTroops), top, ref right, 150, "RallyStart_" + d.id, UIKit.ButtonColor);
                        open.interactable = HomeTroops.Total > 0 && c.freeSlots > 0;
                    }
                    RowButton(panel, "Go to", () => { ClosePanel(); GoTo(new Vector2(dd.x, dd.y)); }, top, ref right, 100, "CitadelGo_" + d.id);
                    RowButton(panel, "Plan", () => _ = ShowRallyPlan(dd.id), top, ref right, 90, "RallyPlan_" + d.id);
                    RowText(panel, locked
                        ? $"{UITheme.MutedTag}<b>{d.label}</b> Lv.{d.level} · locked: {d.lockReason}</color>"
                        : $"<b>{d.label}</b> Lv.{d.level} · power {d.power:N0} {UITheme.MutedTag}· X:{Mathf.RoundToInt(d.x)} Y:{Mathf.RoundToInt(d.y)} · share {d.rewardsText}</color>", top, right + 20, 19);
                    top += 48;
                }
            }
            if (c.history != null && c.history.Length > 0)
            {
                PanelText(panel, "<b>Recent rallies</b>\n" + string.Join("\n", c.history.Take(3).Select(h => h.status == "cancelled"
                    ? $"{UITheme.MutedTag}{LocalTime(h.createdAt)}</color> {h.label}: cancelled. {h.cancelReason}"
                    : $"{UITheme.MutedTag}{LocalTime(h.createdAt)}</color> {h.label}: {(h.result != null && h.result.victory ? "victory" : "defeat")}, {h.participants.Length} members, {(h.result != null ? h.result.wounded : 0)} wounded")), Mathf.Max(top, 690), 140, 19);
            }
        }
    }
}
