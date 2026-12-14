using System;
using System.Collections.Generic;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
#if UNITY_ANDROID && !UNITY_EDITOR
using System.Collections;
using Unity.Notifications.Android;
#endif

namespace CrownOfDynasties.Game
{
    // Package 27: notices shown by the phone itself while the game is closed ("Castle Lv.5 is finished.").
    // The server decides what and when (types, quiet hours) and sends the plan with every kingdom
    // answer; this class only hands it to Android. What other players do while the game is closed (an
    // attack, a Guild call) comes as a push from the server instead (package 50, PushTokens.cs).
    public class PhoneNotices : MonoBehaviour
    {
        public struct Planned { public string Text; public DateTime FireAt; }

        public GameFlow Flow;
        public IReadOnlyList<Planned> Plan => plan;
        public bool Blocked { get; private set; } // the player refused notifications in Android

        private readonly List<Planned> plan = new List<Planned>();
        private PhonePlan source;
        private string planKey = "";
        private int sentTimeZone = int.MinValue;

        private void Start()
        {
            Flow.Net.OnKingdomUpdated += Take;
#if UNITY_ANDROID && !UNITY_EDITOR
            AndroidNotificationCenter.RegisterNotificationChannel(new AndroidNotificationChannel(Channel, "Crown of Dynasties", "Finished buildings, research, troops and marches", Importance.Default));
            // Package 50: pushes from the server name this channel (push.ts, channel_id cod_alerts).
            AndroidNotificationCenter.RegisterNotificationChannel(new AndroidNotificationChannel("cod_alerts", "Attacks, Guild and events", "What other players and the calendar do while the game is closed", Importance.High));
            AndroidNotificationCenter.CancelAllDisplayedNotifications();
            ReadPermission();
#endif
        }

        private void OnDestroy()
        {
            if (Flow != null && Flow.Net != null) Flow.Net.OnKingdomUpdated -= Take;
        }

        private void Take(KingdomState kingdom)
        {
            if (kingdom.phone == null || kingdom.phone.now <= 0) return;
            source = kingdom.phone;
            Replan();
            if (Flow.CurrentScreen != "kingdom") return; // no question or extra call during the first steps
            SendTimeZone(source.tzOffsetMin);
            Flow.Push?.Resend(); // package 50: the token waits for the kingdom to load
            if (plan.Count > 0) AskOnce();
        }

        // Also called when the language changes: the texts are fixed when they are handed to Android.
        public void Replan()
        {
            if (source == null) return;
            var items = source.items ?? new PhoneNotice[0];
            string key = Loc.Language;
            foreach (var n in items) key += $"|{n.at}:{n.title}";
            if (key == planKey) return;
            planKey = key;
            Flow?.Push?.Resend(); // a new language: the server writes pushes in it
            plan.Clear();
            foreach (var n in items)
            {
                // Counted from the server's clock, so a wrong phone clock does not move the notice.
                long wait = n.at - source.now;
                if (wait > 0) plan.Add(new Planned { Text = Loc.T(n.title), FireAt = DateTime.Now.AddSeconds(wait) });
            }
            HandToPhone();
        }

        public void Clear()
        {
            source = null;
            planKey = "";
            plan.Clear();
            HandToPhone();
        }

        // Quiet hours follow the phone's time zone even when the player never opens the settings.
        private async void SendTimeZone(int saved)
        {
            int tz = (int)Math.Round(TimeZoneInfo.Local.GetUtcOffset(DateTime.UtcNow).TotalMinutes);
            if (tz == saved || tz == sentTimeZone) return;
            sentTimeZone = tz;
            try { await Flow.Net.NotifySetAsync($"{{\"tzOffsetMin\":{tz}}}"); }
            catch (Exception e) { sentTimeZone = int.MinValue; Debug.LogWarning("Time zone: " + e.Message); }
        }

        public void SetBlockedForTests(bool blocked) => Blocked = blocked;

#if UNITY_ANDROID && !UNITY_EDITOR
        private const string Channel = "kingdom";
        private bool asking;

        private void HandToPhone()
        {
            AndroidNotificationCenter.CancelAllScheduledNotifications();
            foreach (var n in plan)
                AndroidNotificationCenter.SendNotification(new AndroidNotification
                {
                    Title = "Crown of Dynasties", Text = n.Text, FireTime = n.FireAt, SmallIcon = "notice_small",
                    ShouldAutoCancel = true, ShowInForeground = false
                }, Channel);
        }

        private void ReadPermission()
        {
            var s = AndroidNotificationCenter.UserPermissionToPost;
            Blocked = s != PermissionStatus.Allowed && s != PermissionStatus.NotRequested && s != PermissionStatus.RequestPending;
        }

        // Android 13 and newer ask the player. The game asks when there is something to announce.
        private void AskOnce()
        {
            if (!asking && AndroidNotificationCenter.UserPermissionToPost == PermissionStatus.NotRequested) StartCoroutine(Ask());
        }

        private IEnumerator Ask()
        {
            asking = true;
            var request = new PermissionRequest();
            while (request.Status == PermissionStatus.RequestPending) yield return null;
            ReadPermission();
        }

        private void OnApplicationPause(bool paused)
        {
            if (paused) return;
            AndroidNotificationCenter.CancelAllDisplayedNotifications();
            ReadPermission();
        }

        public static void OpenPhoneSettings() => AndroidNotificationCenter.OpenNotificationSettings();
#else
        private void HandToPhone() { }
        private void AskOnce() { }
        public static void OpenPhoneSettings() { }
#endif
    }
}
