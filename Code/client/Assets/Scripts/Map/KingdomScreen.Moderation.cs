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
    // Moderation of Guild chat reports. Only moderators (the server's COD_MODERATORS list) see the
    // button, on the Kingdom overview. Each reported message can be hidden, restored or dismissed,
    // optionally muting its author in that Guild's chat for 1 or 24 hours.
    public partial class KingdomScreen
    {
        public ModReportsResponse Moderation { get; private set; }

        public bool IsModerator => Map.Data != null && Map.Data.moderator;

        public async Task<bool> ShowModeration()
        {
            try { Moderation = JsonUtility.FromJson<ModReportsResponse>(await Net.CallWithRetryAsync("mod_reports", "{}")); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            BuildModeration();
            return true;
        }

        public async Task<bool> ResolveReport(ModReportEntry r, string action, int muteHours)
        {
            try
            {
                await Net.CallWithRetryAsync("mod_resolve", CrownOfDynastiesClient.Json("guildId", r.guildId, "messageId", r.messageId, "action", action, "muteHours", muteHours));
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Toast(action == "hide" ? (muteHours > 0 ? $"Message hidden; author muted for {muteHours}h." : "Message hidden.")
                : action == "restore" ? "Message restored." : "Reports dismissed.");
            return await ShowModeration();
        }

        private void BuildModeration()
        {
            var m = Moderation;
            if (m == null) return;
            var panel = NewPanel("moderation", "Moderation · Guild chat reports", new Vector2(1180, 880));
            panel.anchoredPosition = new Vector2(60, 30);
            float acRight = 0;
            RowButton(panel, "Anti-cheat", () => _ = ShowAntiCheat("open"), 84, ref acRight, 180, "AcOpen", UIKit.ButtonColor);
            PanelText(panel, m.open == 0 ? "No open reports." : $"{m.open} open report{(m.open == 1 ? "" : "s")}. Three reports hide a message until you decide.", 80, 40, 21).gameObject.name = "ModSummary";
            float top = 130;
            var list = m.reports ?? new ModReportEntry[0];
            foreach (var r in list.Take(5))
            {
                string state = !r.inChat ? "no longer in chat" : r.hidden ? $"{UITheme.ErrorTag}hidden</color>" : "visible";
                string muted = r.authorMutedUntil > m.now ? $" · muted {KingdomMapMath.FormatDuration(r.authorMutedUntil - m.now)}" : "";
                RowText(panel, $"<b>{r.authorName}</b> in {r.guildName} · {r.reports} report{(r.reports == 1 ? "" : "s")} ({string.Join(", ", r.reasons ?? new string[0])}) · {state}{muted}\n<i>\"{r.text}\"</i>", top, 64, 19);
                float right = 0;
                var entry = r;
                RowButton(panel, "Restore", () => _ = ResolveReport(entry, "restore", 0), top + 70, ref right, 130, "ModRestore_" + r.messageId);
                RowButton(panel, "Dismiss", () => _ = ResolveReport(entry, "dismiss", 0), top + 70, ref right, 130, "ModDismiss_" + r.messageId);
                RowButton(panel, "Hide + mute 24h", () => _ = ResolveReport(entry, "hide", 24), top + 70, ref right, 200, "ModMute24_" + r.messageId);
                RowButton(panel, "Hide + mute 1h", () => _ = ResolveReport(entry, "hide", 1), top + 70, ref right, 190, "ModMute1_" + r.messageId);
                RowButton(panel, "Hide", () => _ = ResolveReport(entry, "hide", 0), top + 70, ref right, 110, "ModHide_" + r.messageId, HudPrimary);
                top += 136;
            }
            if (list.Length > 5) PanelText(panel, $"{list.Length - 5} more after these.", top, 30, 18).color = UIKit.Muted;
        }
    }
}
