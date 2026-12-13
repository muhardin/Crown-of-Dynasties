using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Game
{
    // Package 28 on the client: the Support tab in Settings (tickets and replies) and crash/error
    // telemetry (exceptions and errors are grouped by the server; a frame-rate sample every 5 minutes).
    public partial class GameFlow
    {
        public SupportResponse LastSupport { get; private set; }
        private string supportCategory = "bug";

        private void BuildSupportTab(Transform p)
        {
            if (LastSupport == null) _ = LoadSupport();
            SettingsLine(p, "Contact support", 270, 28, UIKit.Gold);
            string[] cats = { "account", "purchase", "bug", "report_player", "other" };
            string[] names = { "Account", "Purchase", "Bug", "Report a player", "Other" };
            for (int i = 0; i < cats.Length; i++)
            {
                string c = cats[i];
                SettingsButton(p, names[i], () => { supportCategory = c; ShowSettings(); }, -480 + i * 240, 195, 225, supportCategory == c, "Support_" + c);
            }
            var field = UIKit.InputBox(p, "", "Describe what happened (at least 10 characters)", 24);
            field.gameObject.name = "SupportInput";
            field.lineType = InputField.LineType.MultiLineNewline;
            UIKit.Place((RectTransform)field.transform, new Vector2(-150, 82), new Vector2(860, 110));
            SettingsButton(p, "Send", () => _ = SendSupport(field.text), 440, 82, 220, true, "Support_send");
            var tickets = LastSupport != null && LastSupport.tickets != null ? LastSupport.tickets : new SupportTicket[0];
            float y = -8;
            if (tickets.Length == 0) SettingsLine(p, LastSupport == null ? "Loading your tickets…" : "No tickets yet.", y, 21, UIKit.Muted);
            foreach (var t in tickets.Take(3))
            {
                var last = t.replies != null && t.replies.Length > 0 ? $" · Support: {t.replies[t.replies.Length - 1].text}" : "";
                string status = t.status == "open" ? $"{UITheme.WarningTag}open</color>" : t.status == "answered" ? $"{UITheme.SuccessTag}answered</color>" : "closed";
                var line = SettingsLine(p, $"{DateTimeOffset.FromUnixTimeSeconds(t.at).ToLocalTime():d MMM HH:mm} · {t.category} · {status} · {Trim(t.text, 60)}{Trim(last, 90)}", y, 19, null, 56);
                line.horizontalOverflow = HorizontalWrapMode.Wrap;
                line.gameObject.name = "SupportTicket_" + t.id;
                y -= 64;
            }
            BuildStandingSection(p);
        }

        // Package 37: account standing. Anti-cheat alerts are reviewed by a GM; only a GM decision
        // warns or restricts. The player sees why and can appeal each decision once.
        public StandingInfo LastStanding { get; private set; }

        private void BuildStandingSection(Transform p)
        {
            if (LastStanding == null) { _ = LoadStanding(); SettingsLine(p, "Account standing: checking…", -210, 24, UIKit.Muted).gameObject.name = "StandingState"; return; }
            var s = LastStanding;
            string appealId = null;
            string text;
            if (s.restriction != null && !string.IsNullOrEmpty(s.restriction.alertId))
            {
                long left = s.restriction.until - DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                text = $"{UITheme.ErrorTag}Restricted</color> for {FormatLeft(left)}: map, PvP and the Arena are closed. {s.restriction.reason}";
                if (s.restriction.appeal != null && !string.IsNullOrEmpty(s.restriction.appeal.status)) text += $" · Appeal {s.restriction.appeal.status}";
                else appealId = s.restriction.alertId;
            }
            else if (s.warnings != null && s.warnings.Length > 0)
            {
                var w = s.warnings[0];
                text = $"{UITheme.WarningTag}Warning</color>: {w.text}";
                if (w.appeal != null && !string.IsNullOrEmpty(w.appeal.status)) text += $" · Appeal {w.appeal.status}";
                else appealId = w.alertId;
            }
            else text = $"Account standing: {UITheme.SuccessTag}good</color>. No warnings or restrictions.";
            var line = SettingsLine(p, text, -210, 24, null, 60);
            line.horizontalOverflow = HorizontalWrapMode.Wrap;
            line.gameObject.name = "StandingState";
            if (appealId == null) return;
            var field = UIKit.InputBox(p, "", "Why the decision is wrong (10 to 1,000 characters)", 24);
            field.gameObject.name = "AppealInput";
            UIKit.Place((RectTransform)field.transform, new Vector2(-150, -300), new Vector2(860, 96));
            string id = appealId;
            SettingsButton(p, "Appeal", () => _ = SendAppeal(id, field.text), 440, -300, 220, false, "Standing_appeal");
        }

        private static string FormatLeft(long sec) => sec >= 3600 ? $"{sec / 3600}h {sec % 3600 / 60}m" : $"{Math.Max(1, sec / 60)}m";

        private async Task LoadStanding()
        {
            try { LastStanding = (await Net.LiveOpsAsync<StandingResponse>("standing_view")).standing; }
            catch (Exception e) { Debug.LogWarning("Standing: " + CrownOfDynastiesClient.Describe(e)); return; }
            if (this != null && settingsPanel != null && SettingsTab == "support") ShowSettings();
        }

        public async Task<bool> SendAppeal(string alertId, string text)
        {
            bool ok = await Run(async () => { LastStanding = (await Net.LiveOpsAsync<StandingResponse>("standing_appeal", "alertId", alertId, "text", text ?? "")).standing; });
            if (ok && settingsPanel != null && SettingsTab == "support") ShowSettings();
            return ok;
        }

        private static string Trim(string s, int n) => string.IsNullOrEmpty(s) || s.Length <= n ? s : s.Substring(0, n - 1) + "…";

        private async Task LoadSupport()
        {
            try { LastSupport = await Net.LiveOpsAsync<SupportResponse>("support_tickets"); }
            catch (Exception e) { Debug.LogWarning("Support tickets: " + CrownOfDynastiesClient.Describe(e)); return; }
            if (this != null && settingsPanel != null && SettingsTab == "support") ShowSettings();
        }

        public async Task<bool> SendSupport(string text)
        {
            bool ok = await Run(async () =>
            {
                LastSupport = await Net.LiveOpsAsync<SupportResponse>("support_ticket_create", "category", supportCategory, "text", text ?? "",
                    "appVersion", Application.version, "device", SystemInfo.deviceModel);
            });
            if (ok && settingsPanel != null && SettingsTab == "support") ShowSettings();
            return ok;
        }
    }

    // Collects exceptions and errors and sends them in small batches; at most one copy of each
    // message per batch, and the server rate-limits per player.
    public class TelemetryReporter : MonoBehaviour
    {
        public CrownOfDynastiesClient Net;
        private readonly List<string> pending = new List<string>();
        private readonly HashSet<string> seen = new HashSet<string>();
        private float nextSend;
        private float nextPerf = 300f;
        private bool sending;

        private void OnEnable() => Application.logMessageReceived += OnLog;
        private void OnDisable() => Application.logMessageReceived -= OnLog;

        private void OnLog(string message, string stack, LogType type)
        {
            if (type != LogType.Exception && type != LogType.Error) return;
            if (string.IsNullOrEmpty(message) || message.StartsWith("Telemetry") || pending.Count >= 10) return;
            string m = message.Length > 300 ? message.Substring(0, 300) : message;
            if (!seen.Add(m)) return;
            pending.Add(Entry(type == LogType.Exception ? "crash" : "error", m, stack));
        }

        private static string Entry(string kind, string message, string stack, float fps = -1)
        {
            string scene = UnityEngine.SceneManagement.SceneManager.GetActiveScene().name;
            return CrownOfDynastiesClient.Json("kind", kind, "message", message, "stack", string.IsNullOrEmpty(stack) ? null : (stack.Length > 2000 ? stack.Substring(0, 2000) : stack),
                "device", SystemInfo.deviceModel, "appVersion", Application.version, "scene", scene, "fps", fps >= 0 ? (object)Mathf.RoundToInt(fps) : null);
        }

        private void Update()
        {
            float now = Time.unscaledTime;
            if (now >= nextPerf && FpsProbe.Instance != null && FpsProbe.Instance.Fps > 0)
            {
                nextPerf = now + 300f;
                pending.Add(Entry("perf", $"fps {PerformanceSettings.Preset}", null, FpsProbe.Instance.Fps));
            }
            if (sending || pending.Count == 0 || now < nextSend || Net == null || Net.Session == null) return;
            nextSend = now + 30f;
            var batch = "[" + string.Join(",", pending) + "]";
            pending.Clear();
            seen.Clear();
            _ = Send(batch);
        }

        private async Task Send(string batch)
        {
            sending = true;
            await Net.ReportTelemetryAsync(batch);
            sending = false;
        }
    }
}
