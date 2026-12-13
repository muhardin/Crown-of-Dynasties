using System;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Core;
using CrownOfDynasties.Game;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Milestone C package 12: the Guild screen (directory and founding when not in a Guild; chat,
    // members, Help and info tabs when in one). Every button maps to one server call; the server
    // enforces the role permissions, the screen only hides buttons the role cannot use.
    public partial class KingdomScreen
    {
        public GuildResponse Guild { get; private set; }
        public GuildListResponse GuildDirectory { get; private set; }
        public string GuildTab { get; private set; } = "chat";
        public TimerBreakdown GuildTimers { get; private set; }
        private InputField guildInput;
        private InputField guildInput2;
        public bool guildAttachSpot;
        private string guildPolicy = "open";
        private string guildQuery = "";

        private static string LocalTime(long unix) => DateTimeOffset.FromUnixTimeSeconds(unix).ToLocalTime().ToString("HH:mm");

        public async Task ShowGuild(string tab = null)
        {
            if (tab != null) GuildTab = tab;
            try
            {
                Guild = await Net.GuildAsync("guild_view");
                if (Guild.InGuild && GuildTab == "chat") MarkChatSeen();
                if (!Guild.InGuild) GuildDirectory = await Net.GuildListAsync(guildQuery);
                if (Guild.InGuild && GuildTab == "help") GuildTimers = (await Net.TimerBreakdownAsync()).timers;
                if (Guild.InGuild && (GuildTab == "citadel" || GuildTab == "board")) Citadel = (await Net.CitadelAsync("citadel_view")).citadel;
                if (Guild.InGuild && GuildTab == "progress") { GuildProgress = (await Net.LiveOpsAsync<GuildProgressResponse>("guild_progress")).progress; emblemDraft = null; }
                if (Guild.InGuild && GuildTab == "social") GuildSocial = (await Net.LiveOpsAsync<GuildSocialResponse>("guild_social_view")).social;
                if (Guild.InGuild && GuildTab == "shop") GuildShop = (await Net.LiveOpsAsync<GuildShopResponse>("guild_shop_view")).guildShop;
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return;
            }
            if (this == null) return;
            BuildGuildPanel();
        }

        // One server call; on success the screen redraws from the returned Guild.
        public async Task<bool> GuildCall(string rpc, string success, params object[] fields)
        {
            GuildResponse res;
            try { res = await Net.GuildAsync(rpc, fields); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Guild = res;
            RefreshHud();
            if (res.InGuild && Net.CurrentObjective?.id == "first_rally" && OpenPanel == "guild" &&
                (rpc == "guild_join" || rpc == "guild_create"))
            {
                await ShowGuild("citadel");
                return true;
            }
            if (!string.IsNullOrEmpty(success)) Toast(success);
            if (!res.InGuild) GuildDirectory = await Net.GuildListAsync(guildQuery);
            if (OpenPanel == "guild") BuildGuildPanel();
            return true;
        }

        private const float GuildTabColumn = 230;

        private void BuildGuildPanel()
        {
            if (Guild == null || !Guild.InGuild) { BuildGuildDirectory(); return; }
            var g = Guild.guild;
            // Tabs run down the left side at full tap size (§22.2); each tab's page fills the rest.
            var frame = NewPanel("guild", $"[{g.guild.tag}] {g.guild.name} · {g.guild.members}/{g.guild.maxMembers}", new Vector2(1180 + GuildTabColumn, 980));
            frame.anchoredPosition = new Vector2(-30, 4);
            var panel = UIKit.Rect(frame, "GuildPage");
            UIKit.Anchor(panel, Vector2.zero, Vector2.one, new Vector2(GuildTabColumn, 0), new Vector2(0, 62)); // pages start below where the tab row was
            panel.SetAsFirstSibling(); // never over the title or Close
            FitPhonePage(panel, "guild_" + GuildTab, false);
            string[] tabs = { "chat", "board", "members", "help", "citadel", "progress", "shop", "social", "info" };
            int unanswered = g.board != null ? g.board.unanswered : 0;
            int gifts = GuildProgress != null ? GuildProgress.giftsWaiting : 0;
            string[] names = { "Chat", unanswered > 0 ? $"Board ({unanswered})" : "Board", "Members", $"Help ({(g.helps ?? new GuildHelpInfo[0]).Count(h => !h.mine && !h.helpedByMe)})", "Citadel", gifts > 0 ? $"Progress ({gifts})" : "Progress", "Shop", "Social", "Info" };
            for (int i = 0; i < tabs.Length; i++)
            {
                string t = tabs[i];
                var b = UIKit.Button(frame, names[i], () => _ = ShowGuild(t), t == GuildTab ? UIKit.ButtonColor : UIKit.PanelLight, 26);
                b.gameObject.name = "GuildTab_" + t;
                PlaceLeft(b, 76 + i * 97, 28, GuildTabColumn - 36);
                ((RectTransform)b.transform).sizeDelta = new Vector2(GuildTabColumn - 36, 96);
            }
            if (GuildTab == "members") BuildGuildMembers(panel, g);
            else if (GuildTab == "help") BuildGuildHelp(panel, g);
            else if (GuildTab == "info") BuildGuildInfo(panel, g);
            else if (GuildTab == "citadel") BuildCitadel(panel);
            else if (GuildTab == "board") BuildBoard(panel, g);
            else if (GuildTab == "progress") BuildGuildProgress(panel, g);
            else if (GuildTab == "shop") BuildGuildShop(panel); // package 47
            else if (GuildTab == "social") BuildGuildSocial(panel); // package 41
            else BuildGuildChat(panel, g);
        }

        private Text RowText(RectTransform panel, string text, float top, float rightInset, int size = 20)
        {
            var t = PanelText(panel, text, top, 46, size);
            t.rectTransform.offsetMax = new Vector2(-rightInset, t.rectTransform.offsetMax.y);
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.alignment = TextAnchor.MiddleLeft;
            return t;
        }

        private Button RowButton(RectTransform panel, string label, Action onClick, float top, ref float right, float width, string name, Color? color = null)
        {
            right += width + 8;
            var b = UIKit.Button(panel, label, onClick, color ?? UIKit.PanelLight, 18);
            b.gameObject.name = name;
            var rt = b.GetComponent<RectTransform>();
            rt.anchorMin = rt.anchorMax = new Vector2(1, 1);
            rt.pivot = new Vector2(1, 1);
            rt.anchoredPosition = new Vector2(-(right - width - 8) - 28, -top);
            rt.sizeDelta = new Vector2(width, 44);
            return b;
        }

        // ------------------------------------------------------------------ Chat
        private void BuildGuildChat(RectTransform panel, GuildInfo g)
        {
            var chat = (g.chat ?? new GuildChatInfo[0]).Skip(Math.Max(0, (g.chat ?? new GuildChatInfo[0]).Length - 11)).ToArray();
            float top = 136;
            foreach (var c in chat)
            {
                float right = 0;
                var msg = c;
                if (!c.system)
                {
                    if (!c.hidden) RowButton(panel, "Translate", () => _ = TranslateChat(msg.id), top, ref right, 130, "ChatTranslate_" + c.id); // package 41
                    if (c.HasLink) RowButton(panel, "Go to", () => { ClosePanel(); GoTo(new Vector2(msg.link.x, msg.link.y)); }, top, ref right, 100, "ChatGo_" + c.id);
                    if (c.userId != Net.CurrentKingdom.userId && !c.reportedByMe && !c.hidden)
                        RowButton(panel, "Report", () => _ = GuildCall("guild_chat_report", "Reported. Moderators review reports; 3 reports hide a message.", "messageId", msg.id, "reason", "abuse"), top, ref right, 110, "ChatReport_" + c.id);
                    var author = g.members.FirstOrDefault(m => m.userId == c.userId);
                    if (g.Can("hide") && (author == null || author.userId == Net.CurrentKingdom.userId || g.Rank > GuildInfo.RankOf(author.role)))
                        RowButton(panel, c.hidden ? "Unhide" : "Hide", () => _ = GuildCall("guild_chat_hide", "", "messageId", msg.id, "hidden", !msg.hidden), top, ref right, 100, "ChatHide_" + c.id);
                }
                string who = c.system ? $"{UITheme.MutedTag}" : $"<b>{Loc.Raw(c.name)}</b>: ";
                string body = c.system ? $"{c.text}</color>" : c.hidden ? $"{UITheme.MutedTag}{Loc.Raw(c.text)} (hidden{(string.IsNullOrEmpty(c.hiddenBy) ? "" : " by " + c.hiddenBy)})</color>" : Loc.Raw(c.text);
                string link = c.HasLink ? $" {UITheme.GoldTag}[{(string.IsNullOrEmpty(c.link.label) ? "map" : c.link.label)} X:{Mathf.RoundToInt(c.link.x)} Y:{Mathf.RoundToInt(c.link.y)}]</color>" : "";
                RowText(panel, $"{UITheme.MutedTag}{LocalTime(c.at)}</color> {who}{body}{link}", top, right + 20);
                top += 52;
            }
            if (chat.Length == 0) PanelText(panel, "No messages yet. Say hello to your Guild.", 136, 40, 22).color = UIKit.Muted;
            long now = (long)Map.ServerNow;
            if (g.mutedUntil > now)
            {
                PanelText(panel, $"{UITheme.ErrorTag}You are muted for {KingdomMapMath.FormatDuration(g.mutedUntil - now)}.</color>", 760, 40, 22);
                return;
            }
            guildInput = UIKit.InputBox(panel, "", "Message your Guild", 24);
            var irt = guildInput.GetComponent<RectTransform>();
            irt.anchorMin = irt.anchorMax = new Vector2(0, 0);
            irt.pivot = new Vector2(0, 0);
            irt.anchoredPosition = new Vector2(28, 28);
            irt.sizeDelta = new Vector2(640, 64);
            var spot = PanelButton(panel, guildAttachSpot ? "Spot: on" : "Attach map spot", () => { guildAttachSpot = !guildAttachSpot; BuildGuildPanel(); }, 684, 28, 230, guildAttachSpot ? UIKit.ButtonColor : UIKit.PanelLight);
            spot.gameObject.name = "ChatAttach";
            PanelButton(panel, "Send", () => _ = SendGuildChat(guildInput.text), 930, 28, 222, UIKit.ButtonColor).gameObject.name = "ChatSend";
        }

        public async Task<bool> SendGuildChat(string text)
        {
            object link = null;
            if (guildAttachSpot)
            {
                var f = Map.Cam.Focus;
                link = new CrownOfDynastiesClient.RawJson(CrownOfDynastiesClient.Json("x", Mathf.Round(f.x), "y", Mathf.Round(f.y), "label", KingdomMapMath.RingName(f)));
            }
            bool ok = await GuildCall("guild_chat_send", "", "requestId", CrownOfDynastiesClient.NewRequestId(), "text", text ?? "", "link", link);
            if (ok) guildAttachSpot = false;
            if (ok && OpenPanel == "guild") BuildGuildPanel();
            return ok;
        }

        // ------------------------------------------------------------------ Members
        private void BuildGuildMembers(RectTransform panel, GuildInfo g)
        {
            float top = 136;
            string me = Net.CurrentKingdom.userId;
            foreach (var m in g.members.Take(11))
            {
                float right = 0;
                var mm = m;
                bool outranks = m.userId != me && g.Rank > GuildInfo.RankOf(m.role);
                if (m.userId != me)
                {
                    if (outranks && g.Can("kick")) RowButton(panel, "Remove", () => _ = GuildCall("guild_kick", $"{mm.name} was removed.", "userId", mm.userId), top, ref right, 110, "Kick_" + m.userId, UIKit.ButtonColor);
                    if (outranks && g.Can("mute")) RowButton(panel, m.muted ? "Unmute" : "Mute 10m", () => _ = GuildCall("guild_mute", "", "userId", mm.userId, "minutes", mm.muted ? 0 : 10), top, ref right, 120, "Mute_" + m.userId);
                    if (g.Can("transfer")) RowButton(panel, "Make Leader", () => _ = GuildCall("guild_set_role", $"{mm.name} now leads the Guild.", "userId", mm.userId, "role", "leader"), top, ref right, 150, "Leader_" + m.userId);
                    if (g.Can("promote")) RowButton(panel, m.role == "officer" ? "Make Member" : "Make Officer", () => _ = GuildCall("guild_set_role", "", "userId", mm.userId, "role", mm.role == "officer" ? "member" : "officer"), top, ref right, 160, "Role_" + m.userId);
                }
                string color = m.role == "leader" ? "#f0c75e" : m.role == "officer" ? "#8fd18f" : "#e9e3d3";
                RowText(panel, $"<b>{m.name}</b>{(m.userId == me ? " (you)" : "")} <color={color}>{m.roleName}</color>{(m.muted ? $" {UITheme.ErrorTag}muted</color>" : "")}  {UITheme.MutedTag}Helps {m.helps} · Donated {m.donated:N0} · {m.points} pts</color>", top, right + 20);
                top += 52;
            }
            if (g.applications != null && g.applications.Length > 0)
            {
                PanelText(panel, "<b>Applications</b>", top + 6, 36, 22).color = UIKit.Gold;
                top += 46;
                foreach (var a in g.applications.Take(3))
                {
                    float right = 0;
                    var aa = a;
                    RowButton(panel, "Reject", () => _ = GuildCall("guild_decide", "", "userId", aa.userId, "accept", false), top, ref right, 110, "Reject_" + a.userId);
                    RowButton(panel, "Accept", () => _ = GuildCall("guild_decide", $"{aa.name} joined.", "userId", aa.userId, "accept", true), top, ref right, 110, "Accept_" + a.userId, UIKit.ButtonColor);
                    RowText(panel, $"{a.name} {UITheme.MutedTag}applied at {LocalTime(a.at)}</color>", top, right + 20);
                    top += 52;
                }
            }
            PanelButton(panel, "Leave Guild", () => _ = GuildCall("guild_leave", "You left the Guild."), 28, 28, 260, UIKit.PanelLight).gameObject.name = "GuildLeave";
        }

        // ------------------------------------------------------------------ Help
        private void BuildGuildHelp(RectTransform panel, GuildInfo g)
        {
            var open = (g.helps ?? new GuildHelpInfo[0]);
            long now = (long)Map.ServerNow;
            float top = 136;
            foreach (var h in open.Take(8))
            {
                string state = h.mine ? $"{UITheme.MutedTag}your request</color>" : h.helpedByMe ? $"{UITheme.SuccessTag}helped</color>" : $"{UITheme.GoldTag}needs your Help</color>";
                RowText(panel, $"<b>{h.name}</b>: {h.label} · {KingdomMapMath.FormatDuration(h.finishAt - now)} left · Helps {h.helps}/{h.max} · {state}", top, 20);
                top += 48;
            }
            if (open.Length == 0) { PanelText(panel, "No open Help requests.", top, 40, 22).color = UIKit.Muted; top += 48; }
            int canHelp = open.Count(h => !h.mine && !h.helpedByMe);
            var all = PanelButton(panel, $"Help all ({canHelp})", () => _ = HelpAll(), 28, 28, 320, UIKit.ButtonColor);
            all.gameObject.name = "HelpAll";
            all.interactable = canHelp > 0;
            PanelText(panel, $"<b>Ask your Guild for Help</b> {UITheme.MutedTag}(each member can Help each request once)</color>", Mathf.Max(top + 10, 520), 36, 22).color = UIKit.Gold;
            float x = 28;
            float row = Mathf.Max(top + 56, 566);
            var running = GuildTimers == null ? new TimerRunning[0] : GuildTimers.queues.SelectMany(q => q.running ?? new TimerRunning[0]).Where(r => !r.ready && !string.IsNullOrEmpty(r.target)).ToArray();
            foreach (var r in running.Take(4))
            {
                var rr = r;
                bool asked = open.Any(h => h.mine && h.target == rr.target);
                var b = UIKit.Button(panel, asked ? $"{r.label}: asked" : $"Ask: {r.label}", () => _ = GuildCall("guild_help_request", $"Asked your Guild to Help with {rr.label}.", "target", rr.target), UIKit.PanelLight, 18);
                b.gameObject.name = "AskHelp_" + r.target;
                b.interactable = !asked;
                PlaceLeft(b, row, x, 270);
                x += 280;
            }
            if (running.Length == 0) PanelText(panel, "Nothing of yours is building, training, researching or healing.", row, 40, 20).color = UIKit.Muted;
        }

        public async Task<bool> HelpAll()
        {
            bool ok = await GuildCall("guild_help_all", "");
            if (ok) Toast(Guild.helped > 0 ? $"Helped {Guild.helped} time{(Guild.helped > 1 ? "s" : "")}: {KingdomMapMath.FormatDuration(Guild.seconds)} off your Guildmates' timers." : "Nothing left to Help.");
            return ok;
        }

        // ------------------------------------------------------------------ Info
        private void BuildGuildInfo(RectTransform panel, GuildInfo g)
        {
            var t = g.treasury ?? new GuildTreasury();
            PanelText(panel, $"{(string.IsNullOrEmpty(g.guild.description) ? $"{UITheme.MutedTag}No description.</color>" : Loc.Raw(g.guild.description))}\nLeader {g.guild.leaderName} · {(g.guild.joinPolicy == "open" ? "Anyone can join" : "Joins need approval")} · Treasury {t.food:N0} Food, {t.timber:N0} Timber, {t.gold:N0} Gold", 136, 70, 21);
            float x = 28;
            foreach (var res in new[] { "food", "timber", "gold" })
            {
                string r = res;
                var b = UIKit.Button(panel, $"Donate 1,000 {char.ToUpper(r[0]) + r.Substring(1)}", () => _ = GuildCall("guild_donate", $"Donated 1,000 {r}.", "requestId", CrownOfDynastiesClient.NewRequestId(), "resource", r, "amount", 1000), UIKit.PanelLight, 18);
                b.gameObject.name = "Donate_" + r;
                PlaceLeft(b, 214, x, 250);
                x += 260;
            }
            if (g.Can("edit"))
            {
                var p = UIKit.Button(panel, g.guild.joinPolicy == "open" ? "Require approval" : "Open to all", () => _ = GuildCall("guild_edit", "", "joinPolicy", g.guild.joinPolicy == "open" ? "approval" : "open"), UIKit.PanelLight, 18);
                PlaceLeft(p, 214, x, 230);
            }
            // Pins: shared map places with Go to.
            PanelText(panel, "<b>Map pins</b>", 280, 36, 22).color = UIKit.Gold;
            float top = 320;
            foreach (var pin in (g.pins ?? new GuildPinInfo[0]))
            {
                float right = 0;
                var pp = pin;
                if (g.Can("pin")) RowButton(panel, "Remove", () => _ = GuildCall("guild_pin_remove", "", "pinId", pp.id), top, ref right, 110, "PinRemove_" + pin.id);
                RowButton(panel, "Go to", () => { ClosePanel(); GoTo(new Vector2(pp.x, pp.y)); }, top, ref right, 100, "PinGo_" + pin.id);
                RowText(panel, $"{pin.label} {UITheme.MutedTag}X:{Mathf.RoundToInt(pin.x)} Y:{Mathf.RoundToInt(pin.y)} · by {pin.by}</color>", top, right + 20);
                top += 48;
            }
            if (g.Can("pin") && (g.pins == null || g.pins.Length < 5))
            {
                var pinHere = UIKit.Button(panel, "Pin the map centre", () => { var f = Map.Cam.Focus; _ = GuildCall("guild_pin_add", "Pinned for your Guild.", "x", Mathf.Round(f.x), "y", Mathf.Round(f.y), "label", $"{KingdomMapMath.RingName(f)} rally point"); }, UIKit.PanelLight, 18);
                pinHere.gameObject.name = "PinHere";
                PlaceLeft(pinHere, top, 28, 260);
                top += 52;
            }
            // Recent contributions.
            PanelText(panel, "<b>Recent</b>\n" + string.Join("\n", (g.log ?? new GuildLogInfo[0]).Take(5).Select(l => $"{UITheme.MutedTag}{LocalTime(l.at)}</color> {l.text}{(l.points > 0 ? $" {UITheme.SuccessTag}+{l.points} pts</color>" : "")}")), top + 8, 200, 19);
            if (g.Can("mail"))
            {
                guildInput2 = UIKit.InputBox(panel, "", "Guild mail to every member", 22);
                var irt = guildInput2.GetComponent<RectTransform>();
                irt.anchorMin = irt.anchorMax = new Vector2(0, 0);
                irt.pivot = new Vector2(0, 0);
                irt.anchoredPosition = new Vector2(28, 28);
                irt.sizeDelta = new Vector2(820, 64);
                PanelButton(panel, "Send mail", () => _ = GuildCall("guild_mail_send", "Guild mail sent.", "requestId", CrownOfDynastiesClient.NewRequestId(), "title", "Guild notice", "body", guildInput2.text ?? ""), 864, 28, 288, UIKit.ButtonColor).gameObject.name = "GuildMailSend";
            }
        }

        // ------------------------------------------------------------------ Directory and founding
        private void BuildGuildDirectory()
        {
            var panel = NewPanel("guild", "Guilds", new Vector2(1180, 900));
            panel.anchoredPosition = new Vector2(80, 50);
            FitPhonePage(panel, "guilds", true);
            guildInput = UIKit.InputBox(panel, guildQuery, "Search by name or tag", 22);
            var srt = guildInput.GetComponent<RectTransform>();
            srt.anchorMin = srt.anchorMax = new Vector2(0, 1);
            srt.pivot = new Vector2(0, 1);
            srt.anchoredPosition = new Vector2(28, -74);
            srt.sizeDelta = new Vector2(600, 56);
            var search = UIKit.Button(panel, "Search", () => { guildQuery = guildInput.text ?? ""; _ = ShowGuild(); }, UIKit.PanelLight, 20);
            PlaceLeft(search, 74, 640, 160);
            float top = 144;
            var list = GuildDirectory != null && GuildDirectory.guilds != null ? GuildDirectory.guilds : new GuildSummary[0];
            foreach (var s in list.Take(8))
            {
                float right = 0;
                var ss = s;
                var join = RowButton(panel, s.applied ? "Applied" : s.joinPolicy == "open" ? "Join" : "Apply", () => _ = GuildCall("guild_join", ss.joinPolicy == "open" ? $"Welcome to [{ss.tag}] {ss.name}!" : "Application sent. An Officer will answer.", "guildId", ss.id), top, ref right, 120, "Join_" + s.tag, UIKit.ButtonColor);
                join.interactable = !s.applied && !s.full;
                RowText(panel, $"<b>[{s.tag}] {s.name}</b> {UITheme.MutedTag}{s.members}/{s.maxMembers} · {(s.joinPolicy == "open" ? "open" : "approval")} · Leader {s.leaderName}</color>", top, right + 20);
                top += 52;
            }
            if (list.Length == 0) PanelText(panel, "No Guilds found. Found the first one below.", top, 40, 22).color = UIKit.Muted;
            // Founding.
            var found = PanelText(panel, $"<b>Found a Guild</b> {UITheme.MutedTag}(500 Gold)</color>", 0, 36, 24);
            found.color = UIKit.Gold;
            UIKit.Anchor(found.rectTransform, new Vector2(0, 0), new Vector2(1, 0), new Vector2(28, 190), new Vector2(-28, 226)); // founding stays at the bottom, always in view
            var nameBox = UIKit.InputBox(panel, "", "Guild name (3-24)", 22);
            var tagBox = UIKit.InputBox(panel, "", "Tag (2-4)", 22);
            guildInput2 = nameBox;
            var nrt = nameBox.GetComponent<RectTransform>();
            nrt.anchorMin = nrt.anchorMax = new Vector2(0, 0);
            nrt.pivot = new Vector2(0, 0);
            nrt.anchoredPosition = new Vector2(28, 120);
            nrt.sizeDelta = new Vector2(480, 56);
            var trt = tagBox.GetComponent<RectTransform>();
            trt.anchorMin = trt.anchorMax = new Vector2(0, 0);
            trt.pivot = new Vector2(0, 0);
            trt.anchoredPosition = new Vector2(520, 120);
            trt.sizeDelta = new Vector2(180, 56);
            var policy = UIKit.Button(panel, guildPolicy == "open" ? "Open to all" : "Approval", () => { guildPolicy = guildPolicy == "open" ? "approval" : "open"; BuildGuildDirectory(); }, UIKit.PanelLight, 18);
            PlaceLeft(policy, 0, 712, 180);
            var prt = (RectTransform)policy.transform;
            prt.anchorMin = prt.anchorMax = prt.pivot = Vector2.zero;
            prt.anchoredPosition = new Vector2(712, 120);
            prt.sizeDelta = new Vector2(180, 56);
            PanelButton(panel, "Found Guild", () => _ = CreateGuild(nameBox.text, tagBox.text, guildPolicy), 28, 28, 320, UIKit.ButtonColor).gameObject.name = "GuildCreate";
        }

        public Task<bool> CreateGuild(string name, string tag, string policy)
            => GuildCall("guild_create", $"Guild founded. Invite your friends!", "requestId", CrownOfDynastiesClient.NewRequestId(), "name", name ?? "", "tag", (tag ?? "").ToUpperInvariant(), "joinPolicy", policy);
    }
}
