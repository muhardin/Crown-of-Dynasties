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
    // Packages 48, 39, 40 and 41 on the Kingdom screen:
    //   48  the Royal Court: who reigns, royal posts, applications and the King's decisions
    //   39  the War Front: Weekly Fortress War and KvK
    //   40  the larger war modes, on the same War Front screen
    //   41  the Guild's Social tab (Fortress, Alliance Tech, auto-join, hero lending, mentors, bonds)
    //       and Translate on Guild chat
    public partial class KingdomScreen
    {
        private static int TzOffsetMin => (int)Math.Round(TimeZoneInfo.Local.GetUtcOffset(DateTime.UtcNow).TotalMinutes);

        // ------------------------------------------------------------------ 48 Royal Court
        public RoyalCourtInfo Court { get; private set; }
        private string royalPost = "marshal";

        public async Task<bool> ShowRoyalCourt()
        {
            try { Court = (await Net.LiveOpsAsync<RoyalResponse>("royal_view", "tzOffsetMin", TzOffsetMin)).court; }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            BuildRoyalCourt();
            return true;
        }

        private async Task<bool> RoyalCall(string rpc, string success, params object[] fields)
        {
            RoyalResponse res;
            try { res = await Net.LiveOpsAsync<RoyalResponse>(rpc, fields.Concat(new object[] { "tzOffsetMin", TzOffsetMin }).ToArray()); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Court = res.court;
            if (!string.IsNullOrEmpty(success)) Toast(success);
            BuildRoyalCourt();
            return true;
        }

        public Task<bool> ApplyRoyal(string position, long start) => RoyalCall("royal_apply", "Application sent to the King.", "position", position, "start", start);
        public Task<bool> DecideRoyal(string bookingId, bool approve) => RoyalCall("royal_decide", approve ? "Appointed." : "Turned down.", "bookingId", bookingId, "approve", approve);

        private void BuildRoyalCourt()
        {
            var c = Court;
            if (c == null) return;
            var panel = NewPanel("royal", "Royal Court", new Vector2(1180, 900));
            panel.anchoredPosition = new Vector2(80, 40);
            string reign = c.king != null && !string.IsNullOrEmpty(c.king.userId)
                ? $"<b>{c.king.name}</b> [{c.king.guildTag}] reigns · you are {(c.role == "king" ? "the King" : c.role == "steward" ? "a Royal Steward" : "a subject")}"
                : "No one reigns yet. Royal posts open after a Throne War is won.";
            PanelText(panel, reign + $"\n<size=16>{UITheme.MutedTag}" + string.Join(" ", c.rules ?? new string[0]) + "</color></size>", 80, 84, 21).gameObject.name = "RoyalReign";
            float top = 172;
            if (c.active != null && c.active.Length > 0)
            {
                PanelText(panel, $"{UITheme.SuccessTag}You hold {c.active[0].name} until {LocalTime(c.active[0].endsAt)}.</color>", top, 30, 19).gameObject.name = "RoyalActive";
                top += 34;
            }
            // Post picker and the next six hours.
            float x = 28;
            foreach (var p in c.posts ?? new RoyalPostInfo[0])
            {
                var pid = p.id;
                var b = UIKit.Button(panel, p.name, () => { royalPost = pid; BuildRoyalCourt(); }, pid == royalPost ? UIKit.ButtonColor : UIKit.PanelLight, 18);
                b.gameObject.name = "RoyalPost_" + p.id;
                PlaceLeft(b, top, x, 250);
                x += 262;
            }
            top += 56;
            var post = (c.posts ?? new RoyalPostInfo[0]).FirstOrDefault(p => p.id == royalPost);
            PanelText(panel, post != null ? $"{post.name}: {post.effect} for one hour. Apply for:" : "", top, 30, 18);
            top += 34;
            long now = (long)Map.ServerNow;
            long first = (now / 3600 + 1) * 3600;
            x = 28;
            for (int i = 0; i < 6; i++)
            {
                long start = first + i * 3600;
                bool taken = (c.schedule ?? new RoyalSlotInfo[0]).Any(s => s.position == royalPost && s.start == start);
                var b = UIKit.Button(panel, DateTimeOffset.FromUnixTimeSeconds(start).ToLocalTime().ToString("HH:mm"), () => _ = ApplyRoyal(royalPost, start), taken ? UIKit.PanelLight : UIKit.ButtonColor, 18);
                b.gameObject.name = "RoyalSlot_" + i;
                b.interactable = !taken && c.king != null && !string.IsNullOrEmpty(c.king.userId);
                PlaceLeft(b, top, x, 160);
                x += 172;
            }
            top += 60;
            if (c.canDecide)
            {
                PanelText(panel, $"<b>Applications</b> ({(c.pending ?? new RoyalPendingInfo[0]).Length})", top, 30, 20); top += 32;
                foreach (var p in (c.pending ?? new RoyalPendingInfo[0]).Take(4))
                {
                    float right = 0;
                    var id = p.id;
                    RowButton(panel, "Reject", () => _ = DecideRoyal(id, false), top, ref right, 120, "RoyalReject_" + p.id);
                    RowButton(panel, "Appoint", () => _ = DecideRoyal(id, true), top, ref right, 140, "RoyalApprove_" + p.id, UIKit.ButtonColor);
                    RowText(panel, $"{p.name} · {PostName(p.position)} · {p.label}\n<size=16>{UITheme.MutedTag}their time: {p.applicantLabel}</color></size>", top, right + 20, 18);
                    top += 54;
                }
            }
            PanelText(panel, "<b>Schedule</b>  " + string.Join("  ·  ", (c.schedule ?? new RoyalSlotInfo[0]).Take(5).Select(s => $"{PostName(s.position)} {s.label} {s.name}{(s.running ? " (now)" : "")}")), top + 4, 60, 17).gameObject.name = "RoyalSchedule";
            PanelText(panel, "<b>Mine</b>  " + string.Join("  ·  ", (c.mine ?? new RoyalMineInfo[0]).Take(4).Select(m => $"{PostName(m.position)} {m.label} {m.status}")), top + 68, 60, 17).gameObject.name = "RoyalMine";
            BuildRoyalMarks(panel, c, top + 132); // package 45
        }

        private string PostName(string id) => (Court?.posts ?? new RoyalPostInfo[0]).FirstOrDefault(p => p.id == id)?.name ?? id;

        // ------------------------------------------------------------------ 39 and 40 War Front
        public FrontInfo Front { get; private set; }
        public string FrontKind { get; private set; } = "fortress";
        public int FrontTroops = 1000;
        private static readonly string[] FrontKinds = { "fortress", "kvk", "tri_realm", "grand_emperor", "guild_arena", "nations_cup", "naval_armada", "equalized", "blood_moon", "imperial_invasion" };
        private static readonly string[] FrontNames = { "Fortress War", "KvK", "Tri-Realm", "Grand Emperor", "Guild Arena", "Nations Cup", "Naval Armada", "Equalized", "Blood Moon", "Invasion" };

        public async Task<bool> ShowFront(string kind = null)
        {
            if (kind != null) FrontKind = kind;
            try { Front = (await Net.LiveOpsAsync<FrontResponse>("front_view", "kind", FrontKind)).front; }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            BuildFront();
            return true;
        }

        private async Task<bool> FrontCall(string rpc, string success, params object[] fields)
        {
            FrontResponse res;
            try { res = await Net.LiveOpsAsync<FrontResponse>(rpc, new object[] { "kind", FrontKind }.Concat(fields).ToArray()); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Front = res.front;
            if (!string.IsNullOrEmpty(success)) Toast(success);
            RefreshHud();
            BuildFront();
            return true;
        }

        public Task<bool> JoinFront() => FrontCall("front_register", "Joined.");
        public Task<bool> SendToFort(string fortId) => FrontCall("front_send", "Troops on the march.", "fortId", fortId, "troops", CrownOfDynastiesClient.TroopsJson(new MarchTroops { infantry = FrontTroops }));
        public Task<bool> ReviveFront() => FrontCall("front_revive", "Wounded troops revived.");
        public Task<bool> ClaimFront() => FrontCall("front_claim", "Reward claimed.");
        public Task<bool> BidForTribes(int gold) => FrontCall("front_tribe_bid", $"You bid {gold:N0} Gold for the tribes.", "gold", gold, "requestId", CrownOfDynastiesClient.NewRequestId()); // package 59

        private void BuildFront()
        {
            var panel = NewPanel("front", "War Front", new Vector2(1180, 900));
            panel.anchoredPosition = new Vector2(80, 40);
            for (int i = 0; i < FrontKinds.Length; i++)
            {
                string k = FrontKinds[i];
                var b = UIKit.Button(panel, FrontNames[i], () => _ = ShowFront(k), k == FrontKind ? UIKit.ButtonColor : UIKit.PanelLight, 16);
                b.gameObject.name = "FrontTab_" + k;
                PlaceLeft(b, 74 + (i / 5) * 46, 28 + (i % 5) * 224, 216);
            }
            var f = Front;
            float top = 176;
            // JsonUtility fills a null object with an empty one, so "not joined" is an empty side.
            bool joined = f != null && f.me != null && !string.IsNullOrEmpty(f.me.side);
            if (f == null || string.IsNullOrEmpty(f.id))
            {
                PanelText(panel, FrontKind == "kvk" ? "No KvK is scheduled for your Kingdom. The server matches Kingdoms of similar Might." : "This war mode is not running. The Crown announces each mode in the Event Hub.", top, 60, 20).color = UIKit.Muted;
                return;
            }
            long now = (long)Map.ServerNow;
            string when = f.phase == "battle" ? $"battle ends in {KingdomMapMath.FormatDuration(Math.Max(0, f.battleEndAt - now))}"
                : f.phase == "ended" ? (f.aborted ? $"{UITheme.ErrorTag}aborted</color>" : "over")
                : $"battle in {KingdomMapMath.FormatDuration(Math.Max(0, f.battleStartAt - now))}";
            string extra = f.equalized ? " · every troop counts the same" : "";
            if (f.nextWaveAt > 0) extra += $" · next imperial wave {KingdomMapMath.FormatDuration(Math.Max(0, f.nextWaveAt - now))} ({f.nextWavePower:N0} power)";
            PanelText(panel, $"<b>{f.name}</b> · {f.phase} · {when}{extra}\n" + string.Join("   ", (f.sides ?? new FrontSideInfo[0]).Select(s => $"{(s.mine ? $"{UITheme.SuccessTag}" : "")}{s.name} {s.score}{(f.kind == "kvk" ? $" (prep {s.prep})" : "")}{(s.mine ? "</color>" : "")}{TruceBadge(s, now)}")), top, 64, 19).gameObject.name = "FrontScore";
            top += 70;
            if ((f.sides ?? new FrontSideInfo[0]).Length >= 3) { BuildScoreBar(panel, f.sides, top); top += 30; } // package 60: the 3-way scoreboard
            if (f.kind == "kvk" && f.clash != null && f.clash.warBuffPercent > 0) top = BuildKvkClash(panel, f, joined, top); // package 61
            if (f.phase == "ended")
            {
                PanelText(panel, $"{f.reason}{(f.grandEmperor != null && !string.IsNullOrEmpty(f.grandEmperor.userId) ? $" {UITheme.GoldTag}{f.grandEmperor.name} is Grand Emperor.</color>" : "")}", top, 34, 19).gameObject.name = "FrontResult";
                top += 40;
            }
            foreach (var ft in f.forts ?? new FrontFortInfo[0])
            {
                float right = 0;
                var id = ft.id;
                if (joined && f.phase == "battle") RowButton(panel, ft.mine ? "Reinforce" : "Attack", () => _ = SendToFort(id), top, ref right, 160, "FrontSend_" + ft.id, ft.mine ? UIKit.PanelLight : UIKit.ButtonColor);
                string holder = string.IsNullOrEmpty(ft.holder) ? $"{UITheme.MutedTag}neutral</color>" : ft.mine ? $"{UITheme.SuccessTag}{ft.holder}</color>" : ft.holder;
                string sail = string.IsNullOrEmpty(ft.route) ? "" : $"\n{UITheme.MutedTag}{KingdomMapMath.FormatDuration(ft.travelSec)}: {ft.route}</color>";
                RowText(panel, $"<b>{ft.name}</b> · {holder} · {ft.power:N0} power · {ft.perMin}/min, capture {ft.capture}{sail}", top, right + 20, 18).gameObject.name = "FrontFort_" + ft.id;
                top += 46;
            }
            if (joined)
            {
                string marching = f.marching != null && f.marching.Length > 0 ? $" · {f.marching.Length} march{(f.marching.Length > 1 ? "es" : "")} on the way" : "";
                PanelText(panel, $"Your contribution {f.me.contrib} · captures {f.me.captures} · sent {f.me.sent:N0}{marching} · each march sends {FrontTroops:N0} infantry", top + 4, 30, 18).gameObject.name = "FrontMe";
                top += 38;
            }
            if (f.tribes != null && f.tribes.bids != null && f.tribes.bids.Length > 0)
            {
                // Package 59: the tribes fight for the highest bidder; Gold from the Kingdom in last place counts double.
                float right = 0;
                if (joined && f.phase != "ended") RowButton(panel, "Bid 10,000 Gold", () => _ = BidForTribes(10000), top, ref right, 240, "FrontTribeBid", UIKit.PanelLight);
                string holder = string.IsNullOrEmpty(f.tribes.holder) ? "nobody yet" : $"<b>{f.tribes.holder}</b> (+{f.tribes.percent}% on fort strikes)";
                string last = string.IsNullOrEmpty(f.tribes.last) ? "" : $" · {f.tribes.last} is last: its Gold counts double";
                RowText(panel, $"Tribes fight for {holder} · bids " + string.Join(", ", f.tribes.bids.Select(b => $"{b.side} {b.bid:N0}")) + last, top, right + 20, 17).gameObject.name = "FrontTribes";
                top += 46;
            }
            PanelText(panel, string.Join("\n", (f.log ?? new FrontLogInfo[0]).Take(4).Select(l => $"{UITheme.MutedTag}{LocalTime(l.at)}</color> {l.text}")), top, 110, 16).gameObject.name = "FrontLog";

            float x = 28;
            if (!joined && f.phase != "ended")
            {
                PanelButton(panel, "Join", () => _ = JoinFront(), x, 28, 220, HudPrimary).gameObject.name = "FrontJoin";
                x += 236;
            }
            if (f.phase == "ended" && f.wounded > 0 && !f.revived && f.revivePercent > 0)
            {
                PanelButton(panel, $"Revive {f.revivePercent}%", () => _ = ReviveFront(), x, 28, 240, UIKit.ButtonColor).gameObject.name = "FrontRevive";
                x += 256;
            }
            if (f.reward != null && f.reward.ready && !f.reward.claimed && !f.aborted)
            {
                PanelButton(panel, "Claim reward", () => _ = ClaimFront(), x, 28, 260, HudPrimary).gameObject.name = "FrontClaim";
                x += 276;
            }
            if (f.phase == "battle")
            {
                PanelButton(panel, "−", () => { FrontTroops = Math.Max(100, FrontTroops - 500); BuildFront(); }, x, 28, 70, UIKit.PanelLight);
                PanelButton(panel, "+", () => { FrontTroops = FrontTroops + 500; BuildFront(); }, x + 80, 28, 70, UIKit.PanelLight);
            }
        }

        // ------------------------------------------------------------------ 41 Guild social
        public GuildSocialInfo GuildSocial { get; private set; }

        private async Task<bool> SocialCall(string rpc, string success, params object[] fields)
        {
            GuildSocialResponse res;
            try { res = await Net.LiveOpsAsync<GuildSocialResponse>(rpc, fields); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            GuildSocial = res.social;
            LastTranslation = res.translation;
            if (!string.IsNullOrEmpty(success)) Toast(success);
            RefreshHud();
            if (OpenPanel == "guild" && (GuildTab == "social" || GuildTab == "chat")) BuildGuildPanel();
            return true;
        }

        public Task<bool> StartFortress() => SocialCall("guild_fortress", "Foundation laid.", "action", "start");
        public Task<bool> BuildFortress(int timber, int gold) => SocialCall("guild_fortress", "Added to the Guild Fortress.", "timber", timber, "gold", gold);
        public Task<bool> ResearchTech(string id) => SocialCall("guild_tech", "Research started.", "techId", id);
        public Task<bool> SetAutoJoin(bool on, int infantry) => SocialCall("guild_autojoin", on ? "Auto-join is on." : "Auto-join is off.", "on", on, "troops", CrownOfDynastiesClient.TroopsJson(new MarchTroops { infantry = infantry }), "perDay", 3);
        public Task<bool> LendHero(string action, string heroId = null, string lenderId = null) => SocialCall("hero_lend", "", "action", action, "heroId", heroId, "lenderId", lenderId);
        public Task<bool> Mentor(string action, string userId) => SocialCall("guild_mentor", "", "action", action, action == "offer" ? "menteeId" : action == "end" ? "userId" : "mentorId", userId);

        public ChatTranslationInfo LastTranslation { get; private set; }
        public string TranslatedMessageId { get; private set; }
        public async Task<bool> TranslateChat(string messageId)
        {
            TranslatedMessageId = messageId;
            bool ok = await SocialCall("guild_chat_translate", "", "messageId", messageId, "to", Loc.Language == Loc.Indonesian ? "id" : "en");
            if (ok && LastTranslation != null) Toast($"{LastTranslation.text}  ({LastTranslation.from}→{LastTranslation.to}, phrasebook)");
            return ok;
        }

        private void BuildGuildSocial(RectTransform panel)
        {
            var s = GuildSocial;
            if (s == null) { PanelText(panel, "Loading…", 134, 34, 20).color = UIKit.Muted; return; }
            float top = 130;
            // Fortress
            {
                float right = 0;
                if (!s.fortress.started) { var b = RowButton(panel, "Lay foundation", () => _ = StartFortress(), top, ref right, 220, "FortressStart", UIKit.ButtonColor); b.interactable = s.canManage; }
                else if (s.fortress.level < s.fortress.maxLevel) RowButton(panel, "Give 10k Timber", () => _ = BuildFortress(10000, 0), top, ref right, 220, "FortressGive", UIKit.ButtonColor);
                string prog = s.fortress.started ? (s.fortress.level >= s.fortress.maxLevel ? "complete" : $"{s.fortress.points:N0}/{s.fortress.nextAt:N0} points") : "not started";
                RowText(panel, $"<b>Guild Fortress Lv.{s.fortress.level}</b> · {prog} · {s.fortress.bonus} · you gave {s.fortress.myPoints:N0}", top, right + 20, 19).gameObject.name = "FortressText";
                top += 52;
            }
            // Alliance Tech
            PanelText(panel, $"<b>Alliance Tech</b> · treasury {s.treasuryGold:N0} Gold", top, 30, 19); top += 32;
            foreach (var t in s.tech ?? new GuildTechInfo[0])
            {
                float right = 0;
                var id = t.id;
                if (t.level < t.max && !t.researching) { var b = RowButton(panel, $"Research ({t.cost:N0} Gold)", () => _ = ResearchTech(id), top, ref right, 260, "Tech_" + t.id, UIKit.ButtonColor); b.interactable = s.canManage; }
                RowText(panel, $"{t.name} Lv.{t.level}/{t.max} · {t.bonus}{(t.researching ? $" · {UITheme.WarningTag}researching, done {LocalTime(t.finishAt)}</color>" : "")}", top, right + 20, 18);
                top += 46;
            }
            // Auto-join
            {
                float right = 0;
                var a = s.autoJoin;
                RowButton(panel, a.on ? "Turn off" : "Auto-join 200 infantry", () => _ = SetAutoJoin(!a.on, 200), top, ref right, 280, "AutoJoinToggle", a.on ? UIKit.PanelLight : UIKit.ButtonColor);
                RowText(panel, $"<b>Auto-join rallies</b> · {(a.on ? $"on, {a.troops.infantry + a.troops.ranged + a.troops.cavalry} troops, {a.usedToday}/{a.perDay} today" : "off")}", top, right + 20, 18).gameObject.name = "AutoJoinText";
                top += 52;
            }
            // Hero lending
            PanelText(panel, "<b>Hero lending</b>" + (s.borrowed != null && !string.IsNullOrEmpty(s.borrowed.heroId) ? $" · you are borrowing {s.borrowed.heroName} from {s.borrowed.lenderName} until {LocalTime(s.borrowed.until)}" : ""), top, 30, 19).gameObject.name = "LendText";
            top += 32;
            var mineOffer = (s.lends ?? new HeroLendInfo[0]).FirstOrDefault(l => l.mine);
            if (mineOffer == null && Net.CurrentKingdom.unlockedHeroes != null && Net.CurrentKingdom.unlockedHeroes.Count > 0)
            {
                var hid = Net.CurrentKingdom.unlockedHeroes[0].heroId;
                float right = 0;
                RowButton(panel, "Offer my first hero", () => _ = LendHero("offer", hid), top, ref right, 260, "LendOffer");
                RowText(panel, $"{UITheme.MutedTag}Lend a hero to Guildmates for 24 hours; one borrower at a time, for the Arena.</color>", top, right + 20, 17);
                top += 48;
            }
            foreach (var l in (s.lends ?? new HeroLendInfo[0]).Take(3))
            {
                float right = 0;
                var lender = l.lenderId;
                if (l.mine && !l.borrowed) RowButton(panel, "Take back", () => _ = LendHero("withdraw"), top, ref right, 160, "LendWithdraw");
                else if (l.byMe) RowButton(panel, "Return", () => _ = LendHero("return"), top, ref right, 140, "LendReturn");
                else if (!l.mine && !l.borrowed) RowButton(panel, "Borrow", () => _ = LendHero("borrow", null, lender), top, ref right, 140, "LendBorrow_" + l.lenderId, UIKit.ButtonColor);
                RowText(panel, $"{l.heroName} Lv.{l.level} ★{l.stars} from {l.lenderName}{(l.borrowed ? " · on loan" : "")}", top, right + 20, 18);
                top += 46;
            }
            // Mentors and bonds
            var ms = s.mentors ?? new MentorInfo[0];
            PanelText(panel, "<b>Mentorship</b> " + (ms.Length == 0 ? "· none (Castle 10 members can mentor players in their first 14 days)" : string.Join(" · ", ms.Select(m => m.iAmMentor ? $"mentoring {m.menteeName} ({m.paid.Length}/3 milestones)" : m.pendingAccept ? $"{m.mentorName} offers to mentor you" : $"mentored by {m.mentorName}"))), top, 30, 18).gameObject.name = "MentorText";
            var offer = ms.FirstOrDefault(m => !m.iAmMentor && m.pendingAccept);
            if (offer != null) { float right = 0; RowButton(panel, "Accept", () => _ = Mentor("accept", offer.mentorId), top, ref right, 140, "MentorAccept", UIKit.ButtonColor); }
            top += 36;
            PanelText(panel, "<b>Hero bonds</b> (in the Arena, +10% Attack and Defense) · " + string.Join(" · ", (s.bonds ?? new HeroBondInfo[0]).Select(b => $"{(b.owned ? $"{UITheme.SuccessTag}" : "")}{b.name}: {string.Join(" + ", b.heroes)}{(b.owned ? "</color>" : "")}")), top, 80, 16).gameObject.name = "BondsText";
        }
    }
}

namespace CrownOfDynasties.Models
{
    // 48
    [Serializable] public class RoyalKingInfo { public string userId; public string name; public string guildTag; }
    [Serializable] public class RoyalPostInfo { public string id; public string name; public string effect; }
    [Serializable] public class RoyalSlotInfo { public string id; public string position; public long start; public long end; public string name; public string label; public bool running; }
    [Serializable] public class RoyalPendingInfo { public string id; public string position; public long start; public string name; public string label; public string applicantLabel; }
    [Serializable] public class RoyalMineInfo { public string id; public string position; public long start; public long end; public string status; public string label; }
    [Serializable] public class RoyalActiveInfo { public string position; public string name; public long endsAt; }
    [Serializable]
    public class RoyalCourtInfo
    {
        public string reignId; public RoyalKingInfo king; public string role; public bool canDecide; public RoyalPostInfo[] posts;
        public RoyalSlotInfo[] schedule; public RoyalPendingInfo[] pending; public RoyalMineInfo[] mine; public RoyalActiveInfo[] active; public string[] rules;
        public RoyalMarkInfo[] marks; public RoyalMarkKind[] markKinds; // package 45
    }
    [Serializable] public class RoyalAppliedInfo { public string id; public string label; }
    [Serializable] public class RoyalResponse : FtueResponse { public RoyalCourtInfo court; public RoyalAppliedInfo applied; public string decided; public string marked, lifted; }
    // 39 and 40
    [Serializable] public class FrontSideInfo { public string id; public string name; public int score; public int prep; public bool mine; public string truce; public long truceEndsAt; } // truce: package 60
    [Serializable] public class FrontFortInfo { public string id; public string name; public int perMin; public int capture; public string holder; public bool mine; public int garrison; public int power; public int travelSec; public string route; }
    [Serializable] public class FrontMeInfo { public string side; public int contrib; public int captures; public int sent; public int prep; }
    [Serializable] public class FrontMarchInfo { public string fortId; public long arriveAt; public int troops; }
    [Serializable] public class FrontRewardInfo { public string text; public bool claimed; public bool ready; }
    [Serializable] public class FrontLogInfo { public long at; public string text; }
    [Serializable] public class FrontEmperorInfo { public string userId; public string name; }
    [Serializable]
    public class FrontInfo
    {
        public string id; public string kind; public string name; public string phase; public long prepStartAt; public long battleStartAt; public long battleEndAt; public int travelSec;
        public FrontSideInfo[] sides; public FrontFortInfo[] forts; public FrontMeInfo me; public FrontMarchInfo[] marching; public int wounded; public bool revived;
        public FrontRewardInfo reward; public string winner; public string reason; public FrontLogInfo[] log; public string[] rules;
        public string mode; public bool aborted; public bool equalized; public int revivePercent; public long nextWaveAt; public int nextWavePower; public FrontEmperorInfo grandEmperor;
        public FrontTribesInfo tribes; // package 59: tribe bidding in a war of 3 or more Kingdoms
        public FrontClashInfo clash;   // package 61: KvK Clash of Realms (null when the switch is off)
    }
    [Serializable] public class FrontTribeBid { public string side; public long bid; }
    [Serializable] public class FrontThemeInfo { public string id; public string name; }
    [Serializable] public class FrontMvpInfo { public string title; public string name; public int value; }
    [Serializable] public class FrontClashInfo { public FrontThemeInfo theme; public string warBuff; public int warBuffPercent; public bool teleported; public int invaders; public FrontMvpInfo[] mvps; public string[] rules; } // package 61
    [Serializable] public class FrontTribesInfo { public string holder; public string last; public FrontTribeBid[] bids; public int min; public int max; public int percent; }
    [Serializable] public class FrontResponse : FtueResponse { public FrontInfo front; public string joined; public string granted; public int revivedTroops; }
    // 41
    [Serializable] public class GuildFortressInfo { public bool started; public int level; public int points; public int nextAt; public int maxLevel; public int myPoints; public string bonus; }
    [Serializable] public class GuildTechInfo { public string id; public string name; public int level; public int max; public string bonus; public int cost; public bool researching; public long finishAt; }
    [Serializable] public class HeroLendInfo { public string lenderId; public string lenderName; public string heroId; public string heroName; public int level; public int stars; public bool borrowed; public bool mine; public bool byMe; public long until; }
    [Serializable] public class BorrowedHeroInfo { public string heroId; public string heroName; public string lenderName; public long until; }
    [Serializable] public class MentorInfo { public string mentorName; public string menteeName; public string mentorId; public string menteeId; public bool pendingAccept; public int[] paid; public bool iAmMentor; }
    [Serializable] public class AutoJoinInfo { public bool on; public MarchTroops troops; public int perDay; public int usedToday; }
    [Serializable] public class HeroBondInfo { public string id; public string name; public string[] heroes; public string note; public bool owned; }
    [Serializable]
    public class GuildSocialInfo
    {
        public bool canManage; public GuildFortressInfo fortress; public GuildTechInfo[] tech; public int treasuryGold; public HeroLendInfo[] lends;
        public BorrowedHeroInfo borrowed; public MentorInfo[] mentors; public AutoJoinInfo autoJoin; public HeroBondInfo[] bonds;
    }
    [Serializable] public class ChatTranslationInfo { public string text; public string from; public string to; public bool cached; public string method; }
    [Serializable] public class GuildSocialResponse : FtueResponse { public GuildSocialInfo social; public ChatTranslationInfo translation; }
}
