using System;
using CrownOfDynasties.Models;
using UnityEngine;

namespace CrownOfDynasties.UI
{
    // The last Guild message this player has read, kept on the device. The Kingdom chat bar and the
    // chat button on the campaign map and in battles share it, so reading in one place clears both.
    public static class ChatSeen
    {
        private static string Key(string userId) => "cod_chat_seen_" + (userId ?? "");

        // Messages from other players after the last one seen (by id: several can share a second); if
        // that one has scrolled out of the history, fall back to the time.
        public static int Unread(GuildChatInfo[] chat, string userId)
        {
            if (chat == null) return 0;
            string seenId = PlayerPrefs.GetString(Key(userId) + "_id", "");
            long seenAt = SeenAt(userId);
            int from = Array.FindLastIndex(chat, c => c.id == seenId) + 1;
            int n = 0;
            for (int i = from; i < chat.Length; i++)
            {
                var c = chat[i];
                if (!c.hidden && !c.system && c.userId != userId && (from > 0 || c.at > seenAt)) n++;
            }
            return n;
        }

        public static void Mark(GuildChatInfo[] chat, string userId)
        {
            if (chat == null || chat.Length == 0) return;
            long last = SeenAt(userId);
            foreach (var c in chat) last = Math.Max(last, c.at);
            PlayerPrefs.SetString(Key(userId), last.ToString());
            PlayerPrefs.SetString(Key(userId) + "_id", chat[chat.Length - 1].id ?? "");
        }

        private static long SeenAt(string userId) => long.TryParse(PlayerPrefs.GetString(Key(userId), "0"), out var v) ? v : 0;
    }
}
