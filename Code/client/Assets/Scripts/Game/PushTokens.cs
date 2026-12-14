using System;
using CrownOfDynasties.UI;
using UnityEngine;
#if COD_FIREBASE_MESSAGING
using Firebase.Messaging;
#endif

namespace CrownOfDynasties.Game
{
    // Package 50: push notifications for what other players and the calendar do while the game is closed
    // (an attack on the castle, a Guild rally or Guild mail, the day's event). The server decides and
    // sends them through Firebase Cloud Messaging (push.ts); this class only hands the phone's Firebase
    // token to the server, with the language the texts should be written in.
    //
    // It needs the Firebase Cloud Messaging package and the project's google-services.json (Android) and
    // GoogleService-Info.plist (iPhone). Until they are in the project, add nothing: the code below is
    // compiled only with the scripting define COD_FIREBASE_MESSAGING, and the game keeps its local
    // timer notices (PhoneNotices.cs). Setup steps: Code/README.md, "Turn on real pushes".
    public class PushTokens : MonoBehaviour
    {
        public GameFlow Flow;
        public string Token { get; private set; } = "";
        public bool Registered { get; private set; }

        private string sentKey = "";

        public static string Platform => Application.platform == RuntimePlatform.IPhonePlayer ? "ios" : "android";

#if COD_FIREBASE_MESSAGING
        private void Start()
        {
            FirebaseMessaging.TokenReceived += OnToken;
            FirebaseMessaging.MessageReceived += OnMessage;
            // iPhones ask the player here; Android 13+ asks through PhoneNotices.
            if (Application.platform == RuntimePlatform.IPhonePlayer) FirebaseMessaging.RequestPermissionAsync();
        }

        private void OnDestroy()
        {
            FirebaseMessaging.TokenReceived -= OnToken;
            FirebaseMessaging.MessageReceived -= OnMessage;
        }

        private void OnToken(object sender, TokenReceivedEventArgs e) => TakeToken(e.Token);

        // A push that arrives while the game is open is already on screen in the game, so it is not shown twice.
        private void OnMessage(object sender, MessageReceivedEventArgs e) { }
#endif

        // Called with the token from Firebase, and again when the language changes or after signing in.
        public async void TakeToken(string token)
        {
            if (string.IsNullOrEmpty(token)) return;
            Token = token;
            if (Flow == null || Flow.Net == null || Flow.Net.CurrentKingdom == null) return; // sent once the kingdom loads
            string key = token + "|" + Loc.Language;
            if (key == sentKey) return;
            sentKey = key;
            try
            {
                var res = await Flow.Net.PushRegisterAsync(token, Platform, Loc.Language);
                Registered = res != null && res.push != null && res.push.devices > 0;
            }
            catch (Exception e)
            {
                sentKey = "";
                Debug.LogWarning("Push token: " + e.Message);
            }
        }

        public void Resend() { if (!string.IsNullOrEmpty(Token)) TakeToken(Token); }

        // Signing out: this phone stops getting the player's notices.
        public async void Forget()
        {
            if (string.IsNullOrEmpty(Token) || Flow == null || Flow.Net == null) return;
            try { await Flow.Net.PushUnregisterAsync(Token); } catch (Exception e) { Debug.LogWarning("Push token: " + e.Message); }
            sentKey = "";
            Registered = false;
        }
    }
}
