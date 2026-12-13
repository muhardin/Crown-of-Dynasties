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
    // Packages 47, 33, 34 and 31 on the Kingdom screen:
    //   47  the Guild Shop tab: Guild Credits, weekly stock, redemption history
    //   33  the Hero Banner: odds, pity counter, draws with a reveal, history
    //   34  the Shop's Offers tab: first-purchase pack, monthly card and its daily claim
    //   31  share cards (WhatsApp, TikTok, Discord) and Invite friends (referral code)
    public partial class KingdomScreen
    {
        // ------------------------------------------------------------------ 47 Guild Shop
        public GuildShopInfo GuildShop { get; private set; }

        public async Task<bool> BuyGuildShop(string itemId)
        {
            GuildShopResponse res;
            try { res = await Net.LiveOpsAsync<GuildShopResponse>("guild_shop_buy", "requestId", CrownOfDynastiesClient.NewRequestId(), "itemId", itemId); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            GuildShop = res.guildShop;
            Toast("Bought with Guild Credits.");
            if (OpenPanel == "guild" && GuildTab == "shop") BuildGuildPanel();
            return true;
        }

        private void BuildGuildShop(RectTransform panel)
        {
            var s = GuildShop;
            if (s == null) { PanelText(panel, "Loading the Guild Shop…", 134, 34, 20).color = UIKit.Muted; return; }
            PanelText(panel, $"<b>{s.balance:N0} Guild Credits</b> · today {s.today}/{s.dailyCap}{(s.cappedToday > 0 ? $" ({s.cappedToday} past the cap)" : "")} · stock resets in {KingdomMapMath.FormatDuration(Math.Max(0, s.resetsAt - (long)Map.ServerNow))}\n<size=17>{UITheme.MutedTag}{string.Join(" ", s.rules ?? new string[0])}</color></size>",
                130, 76, 20).gameObject.name = "GuildCredits";
            float top = 214;
            foreach (var it in s.items ?? new GuildShopItemInfo[0])
            {
                float right = 0;
                var id = it.id;
                var b = RowButton(panel, $"{it.price} credits", () => _ = BuyGuildShop(id), top, ref right, 160, "GuildShopBuy_" + it.id, UIKit.ButtonColor);
                b.interactable = it.available && s.balance >= it.price && it.boughtThisWeek < it.weekly;
                RowText(panel, $"<b>{it.name}</b> · {it.boughtThisWeek}/{it.weekly} this week\n<size=16>{UITheme.MutedTag}{(it.available ? it.note : it.reason)}</color></size>", top, right + 20, 19);
                top += 52;
            }
            var hist = (s.history ?? new GuildCreditEntry[0]).Take(3).Select(h => $"{LocalTime(h.at)} {h.text} {(h.delta >= 0 ? "+" : "")}{h.delta}");
            PanelText(panel, "History: " + string.Join(" · ", hist), top + 6, 50, 17).gameObject.name = "GuildShopHistory";
        }

        // ------------------------------------------------------------------ 33 Hero Banner
        public BannerInfo Banner { get; private set; }
        public BannerDrawInfo[] LastDraws { get; private set; }

        public async Task<bool> ShowBanner()
        {
            try { Banner = (await Net.LiveOpsAsync<BannerResponse>("banner_view")).banner; }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            LastDraws = null;
            BuildBanner();
            return true;
        }

        public async Task<bool> DrawBanner(int count, string pay)
        {
            BannerResponse res;
            try { res = await Net.LiveOpsAsync<BannerResponse>("banner_draw", "requestId", CrownOfDynastiesClient.NewRequestId(), "count", count, "pay", pay, "bannerId", Banner?.id); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Banner = res.banner;
            LastDraws = res.draws;
            RefreshHud();
            BuildBannerReveal();
            return true;
        }

        private static string TierColor(string tier) => UITheme.RarityHex(tier);

        private void BuildBanner()
        {
            var b = Banner;
            if (b == null) return;
            long now = (long)Map.ServerNow;
            var panel = NewPanel("banner", $"Hero Banner · {b.featuredName}", new Vector2(1120, 880));
            panel.anchoredPosition = new Vector2(80, 40);
            PanelText(panel, $"<b>{b.featuredName}</b>, {b.featuredTitle} · ends in {KingdomMapMath.FormatDuration(Math.Max(0, b.endsAt - now))} · next: {b.nextName}", 80, 34, 21);
            PanelText(panel, b.open
                ? $"Pity: <b>{b.pity}/{b.pityCap}</b> · a Legendary is guaranteed within {b.untilGuaranteed} draw{(b.untilGuaranteed == 1 ? "" : "s")} · {b.total} draws, {b.legendaries} Legendary · {b.scrolls} Banner Scroll{(b.scrolls == 1 ? "" : "s")}"
                : $"{UITheme.WarningTag}{b.closedReason}</color>", 120, 34, 21).gameObject.name = "BannerPity";
            float top = 166;
            PanelText(panel, "<b>Odds per draw</b>", top, 30, 20); top += 32;
            foreach (var o in b.odds ?? new BannerOdds[0])
            {
                PanelText(panel, $"<color={TierColor(o.tier)}>{o.tier.ToUpperInvariant()} {o.percent:0.##}%</color> · {o.gives}", top, 50, 17).gameObject.name = "BannerOdds_" + o.tier;
                top += 50;
            }
            PanelText(panel, string.Join("\n", (b.rules ?? new string[0]).Select(r => "· " + r)), top + 4, 120, 17).color = UIKit.Muted;
            top += 126;
            var hist = (b.history ?? new BannerDrawInfo[0]).Take(6).Select(d => $"<color={TierColor(d.tier)}>#{d.n} {HeroName(d.heroId)} ×{d.shards}</color>");
            PanelText(panel, "Recent: " + (hist.Any() ? string.Join("  ", hist) : "no draws yet"), top, 30, 17).gameObject.name = "BannerHistory";

            float x = 28;
            var one = PanelButton(panel, "Draw 1 (scroll)", () => _ = DrawBanner(1, "scroll"), x, 28, 240, HudPrimary);
            one.gameObject.name = "BannerDraw1";
            one.interactable = b.open && b.scrolls >= 1;
            x += 256;
            var ten = PanelButton(panel, "Draw 10 (scrolls)", () => _ = DrawBanner(10, "scroll"), x, 28, 250, HudPrimary);
            ten.gameObject.name = "BannerDraw10";
            ten.interactable = b.open && b.scrolls >= 10;
            x += 266;
            var gems = PanelButton(panel, $"Draw 1 ({b.gemPrice} Gems)", () => _ = DrawBanner(1, "gems"), x, 28, 270, UIKit.ButtonColor);
            gems.gameObject.name = "BannerDrawGems";
            gems.interactable = b.open && b.gems >= b.gemPrice;
        }

        // The reveal: one line per draw, best first, with a share button for the best.
        private void BuildBannerReveal()
        {
            var draws = LastDraws ?? new BannerDrawInfo[0];
            float listH = Math.Max(1, draws.Length) * 30 + 10;
            var panel = NewPanel("banner_reveal", draws.Any(d => d.tier == "legendary") ? "Legendary!" : "Banner results", new Vector2(900, 300 + listH));
            int rank(string t) => t == "legendary" ? 0 : t == "epic" ? 1 : 2;
            var sorted = draws.OrderBy(d => rank(d.tier)).ToArray();
            PanelText(panel, string.Join("\n", sorted.Select(d => $"<color={TierColor(d.tier)}><b>{d.tier.ToUpperInvariant()}</b></color>  {d.heroName} · {d.shards} shards{(d.pity ? " · pity guarantee" : "")}")), 90, listH, 22).gameObject.name = "BannerReveal";
            if (Banner != null) PanelText(panel, $"Pity now {Banner.pity}/{Banner.pityCap}. Shards are in your Bag; recruit and star up heroes in Heroes.", 100 + listH, 60, 18).color = UIKit.Muted;
            var best = sorted.FirstOrDefault();
            if (best != null) PanelButton(panel, "Share", () => _ = ShowShare("banner", best.n.ToString()), 28, 28, 200, UIKit.ButtonColor).gameObject.name = "BannerShare";
            PanelButton(panel, "Back to banner", BuildBanner, 244, 28, 280, UIKit.PanelLight).gameObject.name = "BannerBack";
        }

        // ------------------------------------------------------------------ 34 Offers
        public Task<bool> ClaimMonthlyCard() => ShopCall("monthly_card_claim", "Monthly card Gems claimed.", "requestId", CrownOfDynastiesClient.NewRequestId());

        private void BuildShopOffers(RectTransform panel, float top)
        {
            var s = Shop;
            var m = s.monthly;
            if (m != null && m.active)
            {
                float right = 0;
                var claim = RowButton(panel, m.claimedToday ? "Claimed today" : $"Claim {m.dailyGems} Gems", () => _ = ClaimMonthlyCard(), top, ref right, 220, "MonthlyClaim", UIKit.ButtonColor);
                claim.interactable = m.canClaim;
                RowText(panel, $"<b>Monthly card</b> · {m.daysLeft} days left · {m.dailyGems} Gems a day", top, right + 20, 20).gameObject.name = "MonthlyStatus";
                top += 60;
            }
            foreach (var step in s.ladder ?? new LadderStep[0])
            {
                float right = 0;
                var offer = s.offers.FirstOrDefault(o => o.id == step.id);
                if (step.eligible && offer != null && !string.IsNullOrEmpty(step.sku))
                    RowButton(panel, $"US${step.usd:0.00}", () => _ = BuyInStore(offer), top, ref right, 150, "Ladder_" + step.id, UIKit.ButtonColor);
                string status = step.bought && !step.eligible ? $"{UITheme.SuccessTag}bought</color>" : step.eligible ? $"{UITheme.SuccessTag}available</color>" : $"{UITheme.MutedTag}{step.reason}</color>";
                RowText(panel, $"<b>{step.step}. {step.name}</b> · {status}\n<size=16>{UITheme.MutedTag}{step.description} {step.priceText}</color></size>", top, right + 20, 19).gameObject.name = "LadderText_" + step.id;
                top += 66;
            }
            PanelText(panel, "Every offer opens only after its economy and fair-play review. Nothing here gives combat power that cannot be earned in play.", top + 8, 50, 17).color = UIKit.Muted;
        }

        // ------------------------------------------------------------------ 31 Share and invite
        public ShareCardInfo ShareCard { get; private set; }
        public string LastShareHandoff { get; private set; }
        private (string kind, string reference) pendingShare;

        public async Task<bool> ShowShare(string kind, string reference = null)
        {
            pendingShare = (kind, reference);
            ShareCardResponse res;
            try { res = await Net.LiveOpsAsync<ShareCardResponse>("share_card", "kind", kind, "ref", reference); }
            catch (Exception e)
            {
                if (this == null) return false;
                string msg = CrownOfDynastiesClient.Describe(e);
                if (msg.Contains("Agree to sharing")) { BuildShareConsent(); return false; }
                Toast(msg);
                return false;
            }
            if (this == null) return false;
            ShareCard = res.card;
            BuildShareCard();
            return true;
        }

        public async Task<bool> SetShareConsent(bool agree)
        {
            try { await Net.LiveOpsAsync<FtueResponse>("share_consent", "agree", agree); }
            catch (Exception e) { Toast(CrownOfDynastiesClient.Describe(e)); return false; }
            if (!agree) { ClosePanel(); return true; }
            return await ShowShare(pendingShare.kind, pendingShare.reference);
        }

        private void BuildShareConsent()
        {
            var panel = NewPanel("share_consent", "Share your results?", new Vector2(820, 520));
            PanelText(panel, "A share card shows your castle name and your result, with a link and your invite code. Other players are never named. You choose where it goes; nothing is posted for you.", 90, 200, 22);
            PanelButton(panel, "Agree and share", () => _ = SetShareConsent(true), 28, 28, 300, HudPrimary).gameObject.name = "ShareAgree";
            PanelButton(panel, "Not now", () => _ = SetShareConsent(false), 344, 28, 200, UIKit.PanelLight);
        }

        private void BuildShareCard()
        {
            var c = ShareCard;
            if (c == null) return;
            var panel = NewPanel("share", "Share", new Vector2(900, 560));
            var card = UIKit.Box(panel, "ShareCardArt", new Color(0.12f, 0.1f, 0.18f));
            UIKit.Anchor(card.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(28, -380), new Vector2(-28, -84));
            HudArt.DressCourtPanel(card);
            var t = UIKit.Label(card.transform, $"<size=34><b>{c.title}</b></size>\n\n{string.Join("\n", (c.lines ?? new string[0]).Where(l => !string.IsNullOrEmpty(l)))}\n\n{UITheme.WarningTag}Code {c.code}</color>", 22, UIKit.Parchment, TextAnchor.MiddleCenter);
            UIKit.Stretch(t.rectTransform, 30, 20, 30, 20);
            t.gameObject.name = "ShareCardText";
            PanelText(panel, c.clip != null && !c.clip.available ? c.clip.note : "", 392, 30, 17).color = UIKit.Muted;
            float x = 28;
            foreach (var p in c.platforms ?? new SharePlatform[0])
            {
                var pp = p;
                PanelButton(panel, p.label, () => Handoff(pp), x, 28, 200, UIKit.ButtonColor).gameObject.name = "Share_" + p.id;
                x += 216;
            }
        }

        // Hands the card to the platform: a link for WhatsApp, the phone's share sheet aimed at TikTok,
        // and the clipboard for Discord (it has no share link). The editor copies instead of opening apps.
        public void Handoff(SharePlatform p)
        {
            LastShareHandoff = p.id + ":" + p.mode;
            if (p.mode == "url")
            {
                if (!Application.isEditor) Application.OpenURL(p.url);
                else GUIUtility.systemCopyBuffer = p.url;
                Toast("Opening WhatsApp…");
                return;
            }
            if (p.mode == "share_sheet")
            {
#if UNITY_ANDROID && !UNITY_EDITOR
                try
                {
                    using (var intentClass = new AndroidJavaClass("android.content.Intent"))
                    using (var intent = new AndroidJavaObject("android.content.Intent"))
                    using (var player = new AndroidJavaClass("com.unity3d.player.UnityPlayer"))
                    using (var activity = player.GetStatic<AndroidJavaObject>("currentActivity"))
                    {
                        intent.Call<AndroidJavaObject>("setAction", intentClass.GetStatic<string>("ACTION_SEND"));
                        intent.Call<AndroidJavaObject>("setType", "text/plain");
                        intent.Call<AndroidJavaObject>("putExtra", intentClass.GetStatic<string>("EXTRA_TEXT"), p.text);
                        intent.Call<AndroidJavaObject>("setPackage", p.androidPackage);
                        activity.Call("startActivity", intent);
                    }
                    Toast("Opening TikTok…");
                }
                catch (Exception)
                {
                    GUIUtility.systemCopyBuffer = p.text;
                    Toast("TikTok is not installed. The text was copied instead.");
                }
#else
                GUIUtility.systemCopyBuffer = p.text;
                Toast("Copied. On a phone this opens TikTok.");
#endif
                return;
            }
            GUIUtility.systemCopyBuffer = p.text;
            Toast($"Copied for {p.label}. Paste it into a channel.");
        }

        public ReferralInfo Referral { get; private set; }

        public async Task<bool> ShowInvite()
        {
            try { Referral = (await Net.LiveOpsAsync<ReferralResponse>("referral_view")).referral; }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            BuildInvite();
            return true;
        }

        public async Task<bool> RedeemReferral(string code)
        {
            ReferralResponse res;
            try { res = await Net.LiveOpsAsync<ReferralResponse>("referral_redeem", "code", code ?? ""); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Referral = res.referral;
            Toast("Code accepted. A welcome gift is in your Mail.");
            BuildInvite();
            return true;
        }

        private void BuildInvite()
        {
            var r = Referral;
            if (r == null) return;
            var panel = NewPanel("invite", "Invite friends", new Vector2(1000, 760));
            panel.anchoredPosition = new Vector2(80, 40);
            PanelText(panel, $"Your code: <size=36><b>{UITheme.WarningTag}{r.code}</color></b></size>", 80, 56, 24).gameObject.name = "InviteCode";
            PanelText(panel, $"A friend who enters it in their first week gets {r.rewards?.welcome}. When their Castle reaches level {r.qualifyLevel}, they get {r.rewards?.invitee} and you get {r.rewards?.referrer} (up to {r.cap} friends; {r.paid} so far).", 142, 90, 19);
            float top = 236;
            var invitees = r.invitees ?? new ReferralInvitee[0];
            PanelText(panel, invitees.Length == 0 ? "No friends have joined with your code yet."
                : string.Join("\n", invitees.Take(6).Select(i => $"{i.name} · {(i.rewarded ? $"{UITheme.SuccessTag}rewarded</color>" : i.overCap ? "past the limit" : i.qualified ? "qualified" : $"Castle below {r.qualifyLevel}")}")), top, 30 + Math.Min(6, invitees.Length) * 26, 19).gameObject.name = "InviteList";
            top += 50 + Math.Min(6, invitees.Length) * 26;
            if (r.canRedeem)
            {
                PanelText(panel, "Joined with a friend's code?", top, 30, 20);
                var field = UIKit.InputBox(panel, "", "7-letter code", 24);
                field.gameObject.name = "ReferralInput";
                var rt = (RectTransform)field.transform;
                rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
                rt.pivot = new Vector2(0, 1);
                rt.anchoredPosition = new Vector2(28, -top - 36);
                rt.sizeDelta = new Vector2(420, 56);
                var enter = UIKit.Button(panel, "Enter code", () => _ = RedeemReferral(field.text), UIKit.ButtonColor, 20);
                enter.gameObject.name = "ReferralRedeem";
                PlaceLeft(enter, top + 36, 464, 200);
            }
            else PanelText(panel, r.redeemNote, top, 30, 18).color = UIKit.Muted;
            var share = new SharePlatform { id = "whatsapp", label = "WhatsApp", mode = "url", url = "https://wa.me/?text=" + Uri.EscapeDataString($"Join me in Crown of Dynasties with code {r.code}: {r.url}") };
            PanelButton(panel, "Invite on WhatsApp", () => Handoff(share), 28, 28, 300, HudPrimary).gameObject.name = "InviteWhatsApp";
            var copy = new SharePlatform { id = "copy", label = "your chat", mode = "copy", text = $"Join me in Crown of Dynasties with code {r.code}: {r.url}" };
            PanelButton(panel, "Copy invite", () => Handoff(copy), 344, 28, 240, UIKit.PanelLight).gameObject.name = "InviteCopy";
        }
    }
}

namespace CrownOfDynasties.Models
{
    // 47
    [Serializable] public class GuildShopItemInfo { public string id; public string name; public int price; public int weekly; public int boughtThisWeek; public string note; public bool available; public string reason; public string heroId; }
    [Serializable] public class GuildCreditEntry { public long at; public string kind; public int delta; public string text; public int balance; }
    [Serializable] public class GuildShopInfo { public int balance; public int earned; public int today; public int dailyCap; public int cappedToday; public long resetsAt; public GuildShopItemInfo[] items; public GuildCreditEntry[] history; public string[] rules; }
    [Serializable] public class GuildShopResponse : FtueResponse { public GuildShopInfo guildShop; public string bought; public bool replayed; }
    // 33
    [Serializable] public class BannerOdds { public string tier; public float percent; public string gives; }
    [Serializable] public class BannerDrawInfo { public int n; public long at; public string bannerId; public string tier; public string heroId; public string heroName; public int shards; public bool pity; }
    [Serializable]
    public class BannerInfo
    {
        public bool open; public string closedReason; public string id; public string featured; public string featuredName; public string featuredTitle;
        public long startsAt; public long endsAt; public string next; public string nextName; public int scrolls; public int gems; public int gemPrice; public int tenGemPrice;
        public int pity; public int pityCap; public int untilGuaranteed; public int total; public int legendaries; public BannerOdds[] odds; public string[] rules; public BannerDrawInfo[] history;
    }
    [Serializable] public class BannerResponse : FtueResponse { public BannerInfo banner; public BannerDrawInfo[] draws; public bool replayed; }
    // 34
    [Serializable] public class LadderStep { public int step; public string id; public string name; public string description; public string category; public string priceText; public float usd; public string sku; public bool open; public bool eligible; public string reason; public bool bought; }
    [Serializable] public class MonthlyCardInfo { public bool active; public long until; public int daysLeft; public int dailyGems; public bool claimedToday; public bool canClaim; }
    // 31
    [Serializable] public class SharePlatform { public string id; public string label; public string mode; public string url; public string androidPackage; public string text; }
    [Serializable] public class ShareClip { public bool available; public string note; }
    [Serializable] public class ShareCardInfo { public string kind; public string title; public string[] lines; public string art; public string tier; public string code; public string url; public string text; public SharePlatform[] platforms; public ShareClip clip; }
    [Serializable] public class ShareCardResponse : FtueResponse { public ShareCardInfo card; }
    [Serializable] public class ReferralInvitee { public string name; public long at; public bool qualified; public bool rewarded; public bool overCap; }
    [Serializable] public class ReferralRewards { public string welcome; public string invitee; public string referrer; }
    [Serializable]
    public class ReferralInfo
    {
        public string code; public string url; public bool canRedeem; public string redeemNote; public string joinedWith; public bool myRewardPaid;
        public ReferralInvitee[] invitees; public int paid; public int cap; public int qualifyLevel; public ReferralRewards rewards; public bool shareConsent;
    }
    [Serializable] public class ReferralResponse : FtueResponse { public ReferralInfo referral; public string joined; }
}
