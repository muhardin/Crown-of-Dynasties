using System;
using System.Collections;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using CrownOfDynasties.Battle;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Game
{
    // Guild chat outside the Kingdom: a button on the campaign map and in battles opens a side panel
    // with the latest messages. A battle pauses while the panel is open. Reporting, hiding, translation
    // and map links stay in the Guild screen.
    public partial class GameFlow
    {
        private const int QuickChatLines = 9;
        private const float QuickChatPollSec = 10f;
        private GameObject quickChat;
        private Text quickChatText;
        private InputField quickChatInput;
        private bool quickChatBusy;
        private Text quickChatBadge;

        public bool QuickChatOpen => quickChat != null;
        public GuildResponse QuickChatGuild { get; private set; }

        // Only Guild members get the button; nothing is added during the guided opening.
        private Button AddChatButton(Transform parent, BattleView battle)
        {
            if (string.IsNullOrEmpty(Net.CurrentKingdom?.guildId)) return null;
            var b = UIKit.Button(parent, "Chat", () => OpenQuickChat(battle), UIKit.PanelLight, 26);
            b.gameObject.name = "QuickChatButton";
            HudArt.Dress(b.image, HudArt.ButtonBlue);
            HudArt.OutlineLabel(b);
            var badge = UIKit.Dot(b.transform, "QuickChatBadge", UITheme.Alert, 44);
            badge.raycastTarget = false;
            badge.rectTransform.anchorMin = badge.rectTransform.anchorMax = Vector2.one;
            badge.rectTransform.anchoredPosition = new Vector2(-10, -8);
            quickChatBadge = UIKit.Label(badge.transform, "", 24, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(quickChatBadge.rectTransform);
            badge.gameObject.SetActive(false);
            StartCoroutine(PollQuickChatBadge(b));
            return b;
        }

        public void OpenQuickChat(BattleView battle = null)
        {
            if (quickChat != null) return;
            if (battle != null) battle.Paused = true;
            var shade = UIKit.Box(screenRoot, "QuickChat", new Color(0, 0, 0, 0.45f)); // also blocks taps on the field
            shade.gameObject.AddComponent<NoAutoStyle>();
            UIKit.Stretch(shade.rectTransform);
            quickChat = shade.gameObject;

            var panel = UIKit.Box(shade.transform, "QuickChatPanel", Color.white);
            HudArt.Dress(panel, HudArt.Frame);
            UIKit.Anchor(panel.rectTransform, new Vector2(1, 0), Vector2.one, new Vector2(-780, 24), new Vector2(-24, -24));
            var title = UIKit.Label(panel.transform, "Guild Chat", UITheme.HeaderSize, UIKit.Gold, TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Anchor(title.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(40, -116), new Vector2(-200, -28));
            var close = UIKit.Button(panel.transform, battle != null ? "Resume" : "Close", () => CloseQuickChat(battle), Color.white, 24);
            close.gameObject.name = "QuickChatClose";
            HudArt.DressButton(close);
            UIKit.Anchor((RectTransform)close.transform, Vector2.one, Vector2.one, new Vector2(-200, -124), new Vector2(-32, -28));

            quickChatText = UIKit.Label(panel.transform, "Loading…", UITheme.BodySize, UIKit.Parchment, TextAnchor.LowerLeft);
            quickChatText.gameObject.name = "QuickChatMessages";
            quickChatText.verticalOverflow = VerticalWrapMode.Truncate;
            UIKit.Anchor(quickChatText.rectTransform, Vector2.zero, Vector2.one, new Vector2(40, 152), new Vector2(-40, -136));

            quickChatInput = UIKit.InputBox(panel.transform, "", "Message your Guild", 24);
            quickChatInput.characterLimit = 200;
            UIKit.Anchor((RectTransform)quickChatInput.transform, Vector2.zero, new Vector2(1, 0), new Vector2(40, 36), new Vector2(-216, 132));
            var send = UIKit.Button(panel.transform, "Send", () => _ = SendQuickChat(quickChatInput.text), Color.white, 26);
            send.gameObject.name = "QuickChatSend";
            HudArt.DressButton(send, true);
            UIKit.Anchor((RectTransform)send.transform, new Vector2(1, 0), new Vector2(1, 0), new Vector2(-200, 36), new Vector2(-32, 132));
            StartCoroutine(PollQuickChat(quickChat));
        }

        public void CloseQuickChat(BattleView battle = null)
        {
            if (quickChat != null) Destroy(quickChat);
            quickChat = null;
            if (battle != null) battle.Paused = false;
        }

        // Unread count while the panel is closed. The open panel does its own polling.
        private IEnumerator PollQuickChatBadge(Button button)
        {
            while (button != null)
            {
                if (quickChat == null) _ = RefreshQuickChatBadge();
                yield return new WaitForSecondsRealtime(20f);
            }
        }

        public async Task RefreshQuickChatBadge()
        {
            try { QuickChatGuild = await Net.GuildAsync("guild_view"); }
            catch (Exception) { return; } // the next poll tries again
            if (this != null) ShowQuickChatBadge();
        }

        private void ShowQuickChatBadge()
        {
            if (quickChatBadge == null) return;
            int unread = ChatSeen.Unread(QuickChatGuild?.guild?.chat, Net.CurrentKingdom?.userId);
            quickChatBadge.text = unread > 99 ? "99+" : unread.ToString();
            quickChatBadge.transform.parent.gameObject.SetActive(unread > 0);
        }

        private IEnumerator PollQuickChat(GameObject panel)
        {
            while (panel != null) // destroyed on Resume, or with the screen
            {
                _ = QuickChatCall(panel, "guild_view");
                yield return new WaitForSecondsRealtime(QuickChatPollSec);
            }
        }

        public async Task<bool> SendQuickChat(string text)
        {
            if (quickChat == null || quickChatBusy || string.IsNullOrWhiteSpace(text)) return false;
            quickChatBusy = true;
            try
            {
                bool ok = await QuickChatCall(quickChat, "guild_chat_send", "requestId", CrownOfDynastiesClient.NewRequestId(), "text", text.Trim());
                if (ok && quickChatInput != null) quickChatInput.text = ""; // a refused message stays to be fixed
                return ok;
            }
            finally { quickChatBusy = false; }
        }

        private async Task<bool> QuickChatCall(GameObject panel, string rpc, params object[] fields)
        {
            string error = null;
            try { QuickChatGuild = await Net.GuildAsync(rpc, fields); }
            catch (Exception e) { error = CrownOfDynastiesClient.Describe(e); }
            if (this == null || panel == null || quickChatText == null) return error == null;
            if (error == null)
            {
                ChatSeen.Mark(QuickChatGuild?.guild?.chat, Net.CurrentKingdom?.userId);
                ShowQuickChatBadge();
            }
            quickChatText.text = QuickChatLog() + (error == null ? "" : $"\n{UITheme.ErrorTag}{Loc.T(error)}</color>");
            return error == null;
        }

        private string QuickChatLog()
        {
            var chat = QuickChatGuild != null && QuickChatGuild.InGuild ? QuickChatGuild.guild?.chat : null;
            var shown = (chat ?? new GuildChatInfo[0]).Where(c => !c.hidden).ToArray();
            if (shown.Length == 0) return Loc.T("No messages yet. Say hello to your Guild.");
            var sb = new StringBuilder();
            foreach (var c in shown.Skip(Math.Max(0, shown.Length - QuickChatLines)))
            {
                if (sb.Length > 0) sb.Append("\n\n");
                sb.Append(c.system ? $"{UITheme.MutedTag}{c.text}</color>" : $"{UITheme.GoldTag}{c.name}:</color> {c.text}");
            }
            return sb.ToString();
        }
    }
}
