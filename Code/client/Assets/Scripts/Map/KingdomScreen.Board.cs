using System;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Core;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Milestone C package 18: the Board tab of the Guild screen — rules, notices and pinned
    // operations with RSVPs and Food supplies. Everything comes from the Guild document, so the
    // board reads the same for every member and after every reconnect.
    public partial class KingdomScreen
    {
        public string BoardMode { get; private set; } = "notice"; // what the bottom input writes: notice, rules or operation

        public void SetBoardMode(string mode) { BoardMode = mode; if (OpenPanel == "guild" && GuildTab == "board") BuildGuildPanel(); }

        public Task<bool> PostNotice(string text) => GuildCall("guild_notice_post", "Notice posted.", "requestId", CrownOfDynastiesClient.NewRequestId(), "text", text);
        public Task<bool> SetRules(string text) => GuildCall("guild_rules_set", "Rules saved.", "requestId", CrownOfDynastiesClient.NewRequestId(), "rules", text);
        public Task<bool> Rsvp(string opId, string answer) => GuildCall("guild_op_rsvp", answer == "yes" ? "You're going." : answer == "maybe" ? "Marked as maybe." : "Marked as not going.", "requestId", CrownOfDynastiesClient.NewRequestId(), "opId", opId, "answer", answer);
        public Task<bool> CancelOp(string opId, string reason) => GuildCall("guild_op_cancel", "Operation cancelled.", "requestId", CrownOfDynastiesClient.NewRequestId(), "opId", opId, "reason", string.IsNullOrEmpty(reason) ? null : reason);
        public Task<bool> SupplyOp(string opId, int food) => GuildCall("guild_op_contribute", $"Food sent to the operation.", "requestId", CrownOfDynastiesClient.NewRequestId(), "opId", opId, "food", food);
        public Task<bool> MusterOp(string opId) => GuildCall("guild_muster", "Muster Notice sent to members who have not answered.", "requestId", CrownOfDynastiesClient.NewRequestId(), "opId", opId);
        public Task<bool> PinRally(string rallyId) => GuildCall("guild_op_pin", "Rally pinned to the board.", "requestId", CrownOfDynastiesClient.NewRequestId(), "kind", "rally", "rallyId", rallyId);

        public Task<bool> PinOperation(string kind, string title, int inSeconds, int supplyGoal)
        {
            var home = Net.CurrentKingdom != null ? new Vector2(Net.CurrentKingdom.coords.x, Net.CurrentKingdom.coords.y) : new Vector2(300, 300);
            return GuildCall("guild_op_pin", "Operation pinned. Members are asked to RSVP.", "requestId", CrownOfDynastiesClient.NewRequestId(), "kind", kind, "title", title,
                "startAt", (long)Map.ServerNow + inSeconds, "x", Mathf.RoundToInt(home.x), "y", Mathf.RoundToInt(home.y), "supplyGoal", supplyGoal);
        }

        private void BuildBoard(RectTransform panel, GuildInfo g)
        {
            var b = g.board;
            if (b == null) { PanelText(panel, "Loading…", 140, 40, 22); return; }
            long now = (long)Map.ServerNow;
            float top = 136;
            string rules = string.IsNullOrEmpty(b.rules) ? $"{UITheme.MutedTag}No rules yet.</color>" : Loc.Raw(b.rules);
            PanelText(panel, $"<b>{Loc.T("Rules")}</b>{(string.IsNullOrEmpty(b.rulesBy) ? "" : $" {UITheme.MutedTag}· {Loc.T("by")} {b.rulesBy}</color>")}\n{rules}", top, 110, 20).gameObject.name = "BoardRules";
            top += 116;

            PanelText(panel, "<b>Notices</b>", top, 32, 21); top += 34;
            var notices = b.notices ?? new BoardNotice[0];
            if (notices.Length == 0) { PanelText(panel, "No notices.", top, 32, 19).color = UIKit.Muted; top += 36; }
            foreach (var n in notices.Take(3))
            {
                float right = 0;
                var nn = n;
                if (b.canNotice) RowButton(panel, "Remove", () => _ = GuildCall("guild_notice_remove", "", "noticeId", nn.id), top, ref right, 110, "NoticeRemove_" + n.id);
                RowText(panel, $"{UITheme.MutedTag}{LocalTime(n.at)} {n.by}:</color> {Loc.Raw(n.text)}", top, right + 20, 19);
                top += 46;
            }

            PanelText(panel, "<b>Operations</b>", top, 32, 21); top += 34;
            var ops = b.ops ?? new BoardOpInfo[0];
            var rally = Citadel != null && Citadel.rally != null && Citadel.rally.Present && Citadel.rally.status == "gathering" ? Citadel.rally : null;
            if (b.canPin && rally != null && !ops.Any(o => o.rallyId == rally.id))
            {
                var pin = UIKit.Button(panel, $"Pin the gathering rally: {rally.label}", () => _ = PinRally(rally.id), UIKit.ButtonColor, 18);
                pin.gameObject.name = "BoardPinRally";
                PlaceLeft(pin, top, 28, 520);
                top += 54;
            }
            if (ops.Length == 0) { PanelText(panel, b.canPin ? "Nothing scheduled. Pin a rally, or write a defense or gathering call below." : "Nothing scheduled.", top, 32, 19).color = UIKit.Muted; top += 36; }
            foreach (var op in ops.Take(4))
            {
                var o = op;
                string when = op.status == "scheduled" ? (op.startAt > now ? $"starts in {KingdomMapMath.FormatDuration(op.startAt - now)}, at {LocalTime(op.startAt)}" : op.rallyStatus == "marching" ? "under way" : "now")
                    : op.status == "cancelled" ? $"{UITheme.ErrorTag}Cancelled</color>. {op.cancelReason}" : $"{UITheme.SuccessTag}Done</color>. {op.cancelReason}";
                string supply = op.supplyGoal > 0 ? $" · Food {op.supplied:N0}/{op.supplyGoal:N0}" : "";
                string mine = string.IsNullOrEmpty(op.myRsvp) ? (op.status == "scheduled" ? $" · {UITheme.WarningTag}RSVP needed</color>" : "") : $" · you: {op.myRsvp}";
                float right = 0;
                if (op.status == "scheduled")
                {
                    if (b.canCancel) RowButton(panel, "Cancel", () => _ = CancelOp(o.id, guildInput != null ? guildInput.text : ""), top, ref right, 100, "OpCancel_" + op.id);
                    if (b.canPin) RowButton(panel, "Muster", () => _ = MusterOp(o.id), top, ref right, 110, "OpMuster_" + op.id); // Guild Muster Notice (package 45)
                    RowButton(panel, "Go to", () => { ClosePanel(); GoTo(new Vector2(o.x, o.y)); }, top, ref right, 90, "OpGo_" + op.id);
                    if (op.supplyGoal > op.supplied) RowButton(panel, "Send 100 Food", () => _ = SupplyOp(o.id, 100), top, ref right, 160, "OpSupply_" + op.id);
                    foreach (var a in new[] { "no", "maybe", "yes" })
                    {
                        string aa = a;
                        RowButton(panel, a == "yes" ? "Going" : a == "maybe" ? "Maybe" : "No", () => _ = Rsvp(o.id, aa), top, ref right, 112, $"Rsvp_{a}_{op.id}", op.myRsvp == a ? UIKit.ButtonColor : (Color?)null);
                    }
                }
                RowText(panel, $"<b>{Loc.Raw(op.title)}</b> {UITheme.MutedTag}by {op.createdBy}</color>\n<size=17>{when} · {op.yes} going · {op.maybe} maybe{supply}{mine}</size>", top, right + 20, 19);
                top += 56;
            }

            // Bottom row: one input; what it writes depends on the mode and your role.
            if (!b.canNotice && !b.canRules && !b.canPin) return;
            string mode = BoardMode;
            if (mode == "rules" && !b.canRules) mode = "notice";
            float x = 28;
            foreach (var m in new[] { "notice", "operation", "rules" })
            {
                if (m == "rules" && !b.canRules) continue;
                if (m == "operation" && !b.canPin) continue;
                if (m == "notice" && !b.canNotice) continue;
                string mm = m;
                var mb = UIKit.Button(panel, m == "notice" ? "Notice" : m == "operation" ? "Defense call" : "Rules", () => SetBoardMode(mm), mm == mode ? UIKit.ButtonColor : UIKit.PanelLight, 18);
                mb.gameObject.name = "BoardMode_" + m;
                var rt = mb.GetComponent<RectTransform>();
                rt.anchorMin = rt.anchorMax = new Vector2(0, 0); rt.pivot = new Vector2(0, 0);
                rt.anchoredPosition = new Vector2(x, 104); rt.sizeDelta = new Vector2(170, 44);
                x += 180;
            }
            guildInput = UIKit.InputBox(panel, mode == "rules" ? (b.rules ?? "") : "", mode == "rules" ? "Guild rules" : mode == "operation" ? "Defense call name (starts in 1 hour, asks 1,000 Food)" : "Notice for every member", 22);
            if (mode == "rules") guildInput.lineType = InputField.LineType.MultiLineNewline;
            var irt = guildInput.GetComponent<RectTransform>();
            irt.anchorMin = irt.anchorMax = new Vector2(0, 0); irt.pivot = new Vector2(0, 0);
            irt.anchoredPosition = new Vector2(28, 28); irt.sizeDelta = new Vector2(880, 64);
            var send = PanelButton(panel, mode == "rules" ? "Save rules" : mode == "operation" ? "Pin" : "Post", () =>
            {
                string text = guildInput.text;
                if (mode == "rules") _ = SetRules(text);
                else if (mode == "operation") _ = PinOperation("defense", text, 3600, 1000);
                else _ = PostNotice(text);
            }, 930, 28, 222, UIKit.ButtonColor);
            send.gameObject.name = "BoardSend";
        }
    }
}
