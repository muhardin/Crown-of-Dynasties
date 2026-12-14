using System;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Game
{
    // Packages 27 + 38 — Settings: Graphics (30 / 60 FPS preset, texture tier, measured FPS),
    // Notifications (types and quiet hours, saved to the account), Account (recovery code, recover on
    // a new phone) and Language / Audio.
    public partial class GameFlow
    {
        public string SettingsTab { get; private set; } = "graphics";
        public NotifyResponse LastNotify { get; private set; }
        public PhoneNotices Notices { get; private set; }
        public PushTokens Push { get; private set; }
        public RecoveryResponse LastRecovery { get; private set; }
        public string ShownRecoveryCode { get; private set; }
        private RectTransform settingsPanel;

        public void ShowSettings(string tab = null)
        {
            if (tab != null) SettingsTab = tab;
            UIKit.Clear(overlayRoot);
            var dim = UIKit.Box(overlayRoot, "SettingsDim", new Color(0, 0, 0, .7f));
            UIKit.Stretch(dim.rectTransform);
            var panel = UIKit.Box(dim.transform, "SettingsPanel", Color.white);
            HudArt.DressCourtPanel(panel);
            UIKit.Place(panel.rectTransform, Vector2.zero, new Vector2(1300, 1000));
            settingsPanel = panel.rectTransform;
            var title = Serif(panel.transform, "Settings", 38, SerifGold);
            UIKit.Place(title.rectTransform, new Vector2(0, 445), new Vector2(600, 58));

            string[] tabs = { "graphics", "notifications", "account", "language", "support" };
            string[] names = { "Graphics", "Notifications", "Account", "Language & Audio", "Support" };
            for (int i = 0; i < tabs.Length; i++)
            {
                string t = tabs[i];
                var b = UIKit.Button(panel.transform, names[i], () => ShowSettings(t), SettingsTab == t ? UIKit.ButtonColor : UIKit.PanelLight, 24);
                HudArt.DressButton(b, SettingsTab == t);
                b.gameObject.name = "SettingsTab_" + t;
                UIKit.Place((RectTransform)b.transform, new Vector2(-500 + i * 250, 350), new Vector2(240, 96));
            }
            if (SettingsTab == "notifications") BuildNotifyTab(panel.transform);
            else if (SettingsTab == "account") BuildAccountTab(panel.transform);
            else if (SettingsTab == "language") BuildLanguageTab(panel.transform);
            else if (SettingsTab == "support") BuildSupportTab(panel.transform);
            else BuildGraphicsTab(panel.transform);

            var done = UIKit.Button(panel.transform, "Done", () => UIKit.Clear(overlayRoot));
            done.gameObject.name = "SettingsDone";
            HudArt.DressButton(done, true);
            UIKit.Place((RectTransform)done.transform, new Vector2(0, -425), new Vector2(260, 96));
        }

        private Text SettingsLine(Transform panel, string text, float y, int size = 24, Color? color = null, float height = 44)
        {
            var t = UIKit.Label(panel, text, Mathf.Max(24, size), color ?? UIKit.Parchment);
            UIKit.Place(t.rectTransform, new Vector2(0, y), new Vector2(1160, height));
            return t;
        }

        private Button SettingsButton(Transform panel, string label, Action act, float x, float y, float w, bool on = false, string name = null)
        {
            var b = UIKit.Button(panel, label, act, on ? UIKit.ButtonColor : UIKit.PanelLight, 24);
            HudArt.DressButton(b, on);
            if (name != null) b.gameObject.name = name;
            UIKit.Place((RectTransform)b.transform, new Vector2(x, y), new Vector2(w, 96));
            return b;
        }

        private void BuildGraphicsTab(Transform p)
        {
            SettingsLine(p, "Frame rate and texture quality", 250, 28, UIKit.Gold);
            string[] presets = { PerformanceSettings.Auto, PerformanceSettings.Low, PerformanceSettings.High };
            string[] labels = { "Auto", "Battery saver · 30 FPS", "Smooth · 60 FPS" };
            for (int i = 0; i < presets.Length; i++)
            {
                string preset = presets[i];
                SettingsButton(p, labels[i], () => { PerformanceSettings.Set(preset); ShowSettings(); }, -400 + i * 400, 165, 370, PerformanceSettings.Preset == preset, "Perf_" + preset);
            }
            int ram = SystemInfo.systemMemorySize;
            SettingsLine(p, $"In use: {(PerformanceSettings.Effective == PerformanceSettings.Low ? "30 FPS" : "60 FPS")}  ·  textures {PerformanceSettings.TextureTier}  ·  this device has {ram:N0} MB RAM", 70, 24);
            SettingsLine(p, $"Auto uses 30 FPS and half-resolution textures on phones with {PerformanceSettings.LowRamMb / 1024} GB of RAM or less.", 0, 24, UIKit.Muted, 72);
            var fps = SettingsLine(p, "", -80, 24, UIKit.Muted);
            fps.gameObject.name = "MeasuredFps";
            fps.text = FpsProbe.Instance != null && FpsProbe.Instance.Fps > 0 ? $"Measured now: {FpsProbe.Instance.Fps:0.0} FPS" : "Measuring…";
        }

        private void BuildNotifyTab(Transform p)
        {
            if (LastNotify == null)
            {
                SettingsLine(p, "Loading…", 150);
                _ = LoadSettingsData(true);
                return;
            }
            var n = LastNotify.notify;
            SettingsButton(p, n.enabled ? "Notifications: On" : "Notifications: Off", () => _ = SaveNotify($"{{\"enabled\":{(!n.enabled).ToString().ToLower()}}}"), -400, 238, 370, n.enabled, "Notify_all");
            SettingsButton(p, n.attacksDuringQuiet ? "Attacks wake me: Yes" : "Attacks wake me: No", () => _ = SaveNotify($"{{\"attacksDuringQuiet\":{(!n.attacksDuringQuiet).ToString().ToLower()}}}"), 0, 238, 370, n.attacksDuringQuiet, "Notify_attacks_quiet");
            for (int i = 0; i < n.categories.Length; i++)
            {
                var c = n.categories[i];
                string id = c.id;
                bool on = c.on;
                SettingsButton(p, $"{char.ToUpper(id[0]) + id.Substring(1)}: {(on ? "On" : "Off")}", () => _ = SaveNotify($"{{\"categories\":{{\"{id}\":{(!on).ToString().ToLower()}}}}}"),
                    i < 6 ? -400 + (i % 3) * 400 : 400, i < 6 ? 134 - (i / 3) * 104 : 238, 370, on, "Notify_" + id);
            }
            SettingsLine(p, $"Quiet hours  {Clock(n.quietStart)} – {Clock(n.quietEnd)}  (your local time)", -50, 26, UIKit.Gold);
            SettingsButton(p, "Start −1h", () => _ = SaveNotify($"{{\"quietStart\":{(n.quietStart + 1380) % 1440}}}"), -450, -126, 200, false, "Quiet_start_minus");
            SettingsButton(p, "Start +1h", () => _ = SaveNotify($"{{\"quietStart\":{(n.quietStart + 60) % 1440}}}"), -240, -126, 200, false, "Quiet_start_plus");
            SettingsButton(p, "End −1h", () => _ = SaveNotify($"{{\"quietEnd\":{(n.quietEnd + 1380) % 1440}}}"), 240, -126, 200, false, "Quiet_end_minus");
            SettingsButton(p, "End +1h", () => _ = SaveNotify($"{{\"quietEnd\":{(n.quietEnd + 60) % 1440}}}"), 450, -126, 200, false, "Quiet_end_plus");
            string next = "Nothing is waiting.";
            if (LastNotify.due != null && LastNotify.due.items != null && LastNotify.due.items.Length > 0)
            {
                var d = LastNotify.due.items[0];
                var local = DateTimeOffset.FromUnixTimeSeconds(d.deliverAt).ToOffset(TimeSpan.FromMinutes(n.tzOffsetMin));
                next = !d.send ? $"Next: \"{d.title}\" — muted." : $"Next: \"{d.title}\" at {local:HH:mm}" + (d.heldForQuiet ? " (held for quiet hours)" : "");
            }
            SettingsLine(p, next, -225, 24, UIKit.Muted).gameObject.name = "NotifyNext";
            if (Notices.Blocked)
                SettingsButton(p, "This phone blocks notifications · Open phone settings", PhoneNotices.OpenPhoneSettings, 0, -315, 820, true, "Notify_blocked");
            else if (Push != null && Push.Registered) SettingsLine(p, "Saved to your account. Attacks, Guild calls and events also reach this phone while the game is closed.", -275, 24, UIKit.Muted);
            else SettingsLine(p, "Saved to your account. Your time zone is taken from this phone.", -275, 24, UIKit.Muted);
        }

        private static string Clock(int minutes) => $"{minutes / 60:00}:{minutes % 60:00}";

        private async Task SaveNotify(string json)
        {
            // Every change also sends this phone's time zone.
            int tz = (int)Math.Round(TimeZoneInfo.Local.GetUtcOffset(DateTime.UtcNow).TotalMinutes);
            json = json.Substring(0, json.Length - 1) + $",\"tzOffsetMin\":{tz}}}";
            if (await Run(async () => { LastNotify = await Net.NotifySetAsync(json); }) && SettingsTab == "notifications" && settingsPanel != null) ShowSettings();
        }

        private void BuildAccountTab(Transform p)
        {
            SettingsLine(p, "Recovery code", 270, 28, UIKit.Gold);
            SettingsLine(p, "Write it down and keep it private. It opens this kingdom on a new phone. Making a new code retires the old one.", 213, 24, UIKit.Muted, 64);
            if (!string.IsNullOrEmpty(ShownRecoveryCode))
            {
                var code = SettingsLine(p, ShownRecoveryCode, 143, 44, UIKit.Gold, 64);
                code.gameObject.name = "RecoveryCodeShown";
                SettingsLine(p, "Shown only now. It will not be shown again.", 92, 24, UIKit.Muted);
            }
            else SettingsLine(p, LastRecovery == null ? "Checking…" : LastRecovery.recovery.hasCode ? "This kingdom has a recovery code." : "No recovery code yet.", 130, 24).gameObject.name = "RecoveryState";
            if (LastRecovery == null) _ = LoadSettingsData(false);
            SettingsButton(p, LastRecovery != null && LastRecovery.recovery.hasCode ? "Make a new code" : "Make a recovery code", async () =>
            {
                if (await Run(async () => { var r = await Net.CreateRecoveryCodeAsync(); LastRecovery = r; ShownRecoveryCode = r.code; })) ShowSettings();
            }, -200, 15, 380, true, "Recovery_create");
            var revoke = SettingsButton(p, "Remove code", async () =>
            {
                if (await Run(async () => { LastRecovery = await Net.RevokeRecoveryCodeAsync(); ShownRecoveryCode = null; })) ShowSettings();
            }, 200, 15, 380, false, "Recovery_revoke");
            revoke.interactable = LastRecovery != null && LastRecovery.recovery.hasCode;

            SettingsLine(p, "Recover a kingdom on this phone", -88, 26, UIKit.Gold);
            var field = UIKit.InputBox(p, "", "XXXX-XXXX-XXXX-XXXX", 28);
            field.gameObject.name = "RecoveryInput";
            UIKit.Place((RectTransform)field.transform, new Vector2(-180, -168), new Vector2(560, 96));
            SettingsButton(p, "Recover", () => _ = RecoverAccount(field.text), 310, -168, 260, false, "Recovery_redeem");
            SettingsLine(p, "This phone then opens that kingdom instead of the one it has now.", -250, 24, UIKit.Muted);
        }

        public async Task<bool> RecoverAccount(string code)
        {
            bool ok = await Run(async () => await Net.RecoverWithCodeAsync(code));
            if (!ok) return false;
            ShownRecoveryCode = null;
            LastRecovery = null;
            LastNotify = null;
            Notices.Clear(); // the old kingdom's notices stop on this phone
            UIKit.Clear(overlayRoot);
            await Boot();
            return true;
        }

        private void BuildLanguageTab(Transform p)
        {
            SettingsLine(p, "Language", 250, 28, UIKit.Gold);
            // Package 36: six languages in two rows; the SEA tables are drafts awaiting native review.
            for (int i = 0; i < Loc.Locales.Length; i++)
            {
                var code = Loc.Locales[i].Code;
                SettingsButton(p, Loc.Locales[i].Name, () => { Loc.SetLanguage(code); LocText.RelabelAll(); Notices.Replan(); ShowSettings(); },
                    -260 + 260 * (i % 3), 165 - 106 * (i / 3), 240, Loc.Language == code, "Lang_" + code);
            }
            SettingsLine(p, "Drafts: Malay, Vietnamese, Thai and Filipino cover the main screens; other text shows in English.", -35, 24, UIKit.Muted, 72);
            SettingsButton(p, "Audio settings", ShowAudioSettings, 0, -135, 370, false, "Settings_audio");
        }

        private async Task LoadSettingsData(bool notify)
        {
            // A background read: it must not hold the busy lock, or a tap on the panel meanwhile is dropped.
            bool ok = true;
            try
            {
                if (notify) LastNotify = await Net.NotifyGetAsync();
                else LastRecovery = await Net.RecoveryStatusAsync();
            }
            catch (Exception e) { ok = false; Debug.LogWarning("Settings data: " + e.Message); }
            if (this == null) return;
            if (ok && settingsPanel != null && (notify ? SettingsTab == "notifications" : SettingsTab == "account")) ShowSettings();
        }
    }
}
