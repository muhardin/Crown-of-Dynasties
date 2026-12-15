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
    // Packages 24–28 on the Kingdom screen:
    //   24  the Progress tab of the Guild screen (level, ranks, emblem, Fest, gifts, Citadel progression, United Dynasty)
    //   25  the Kingdom Monument: Chronicle, Hall of Fame and leaderboards
    //   26  the Shop: cosmetics and Gem packs, store purchases, restore and equip
    //   28  live events from the server
    public partial class KingdomScreen
    {
        public GuildProgressInfo GuildProgress { get; private set; }
        public ShopInfo Shop { get; private set; }
        public string ShopTab { get; private set; } = "cosmetic";
        public ChronicleInfo Chronicle { get; private set; }
        public BoardInfoRow[] Boards { get; private set; }
        public string MonumentTab { get; private set; } = "chronicle";
        public string BoardTab { get; private set; } = "might";
        public LiveEventInfo[] LiveEvents { get; private set; }
        private GuildEmblem emblemDraft;

        private static readonly (string id, string hex)[] EmblemColors =
        {
            ("crimson", "#8e1f2a"), ("gold", "#c99a2e"), ("teal", "#1f8a86"), ("navy", "#1d2c55"),
            ("emerald", "#23784a"), ("violet", "#5b3a8c"), ("obsidian", "#1b1b20"), ("ivory", "#e9e1cc")
        };

        private static Color EmblemColor(string id)
        {
            var hex = EmblemColors.FirstOrDefault(c => c.id == id).hex ?? "#8e1f2a";
            return ColorUtility.TryParseHtmlString(hex, out var c) ? c : Color.red;
        }

        // ------------------------------------------------------------------ 24 Guild progression
        public async Task LoadGuildProgress()
        {
            try { GuildProgress = (await Net.LiveOpsAsync<GuildProgressResponse>("guild_progress")).progress; }
            catch (Exception e) { if (this != null) Toast(CrownOfDynastiesClient.Describe(e)); }
        }

        public async Task<bool> ProgressCall(string rpc, string success, params object[] fields)
        {
            GuildProgressResponse res;
            try { res = await Net.LiveOpsAsync<GuildProgressResponse>(rpc, fields); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            GuildProgress = res.progress;
            // A replayed request (a retry after a lost reply) carries no progress view: load it.
            if (GuildProgress == null || GuildProgress.maxLevel == 0) await LoadGuildProgress();
            Toast(string.IsNullOrEmpty(res.grantedText) ? success : $"{success} {res.grantedText}");
            RefreshHud();
            if (OpenPanel == "guild" && GuildTab == "progress") BuildGuildPanel();
            return true;
        }

        public Task<bool> SetRank(string userId, int rank) => ProgressCall("guild_set_rank", $"Rank set to R{rank}.", "requestId", CrownOfDynastiesClient.NewRequestId(), "userId", userId, "rank", rank);
        public Task<bool> SaveEmblem(GuildEmblem e) => ProgressCall("guild_emblem_set", "Emblem saved.", "requestId", CrownOfDynastiesClient.NewRequestId(), "shape", e.shape, "color", e.color, "symbol", e.symbol);
        public Task<bool> OpenGuildGifts() => ProgressCall("guild_gift_claim", "Gifts opened:", "requestId", CrownOfDynastiesClient.NewRequestId(), "giftId", "all");
        public Task<bool> ClaimFestTier(int tier) => ProgressCall("guild_fest_claim", "Fest reward claimed:", "requestId", CrownOfDynastiesClient.NewRequestId(), "tier", tier);

        private Image EmblemBadge(Transform parent, GuildEmblem e, Vector2 at, float size)
        {
            var plate = UIKit.Box(parent, "GuildEmblem", EmblemColor(e != null ? e.color : "crimson"));
            var rt = plate.rectTransform;
            rt.anchorMin = rt.anchorMax = new Vector2(1, 1);
            rt.pivot = new Vector2(1, 1);
            rt.anchoredPosition = at;
            rt.sizeDelta = e != null && e.shape == "banner" ? new Vector2(size * 0.78f, size) : new Vector2(size, size);
            var outline = plate.gameObject.AddComponent<Outline>();
            outline.effectColor = UIKit.Gold;
            outline.effectDistance = new Vector2(3, -3);
            string sym = e == null ? "crown" : e.symbol;
            string glyph = sym switch { "crown" => "♛", "keris" => "⚔", "sword" => "†", "lotus" => "❀", "dragon" => "龍", "wave" => "≈", "eagle" => "✦", _ => "♛" };
            var t = UIKit.Label(plate.transform, $"{glyph}\n<size=15>{sym.ToUpperInvariant()}</size>", (int)(size * 0.34f), UIKit.Parchment, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(t.rectTransform);
            t.raycastTarget = false;
            return plate;
        }

        private void BuildGuildProgress(RectTransform panel, GuildInfo g)
        {
            var p = GuildProgress;
            if (p == null) { PanelText(panel, "Loading…", 140, 40, 22); return; }
            float top = 132;
            string next = p.level >= p.maxLevel ? "max level" : $"{p.xp:N0} / {p.nextXp:N0} XP to level {p.level + 1}";
            PanelText(panel, $"<b>Guild level {p.level}</b> · {next}\nRallies take <b>{p.rallyCapacity}</b> members · your rank <b>{p.myRankName}</b>", top, 64, 22).gameObject.name = "GuildLevel";
            // XP bar
            var bar = UIKit.Box(panel, "GuildXpBar", new Color(0, 0, 0, .45f));
            UIKit.Anchor(bar.rectTransform, new Vector2(0, 1), new Vector2(0, 1), new Vector2(28, -top - 82), new Vector2(728, -top - 68));
            float frac = p.level >= p.maxLevel ? 1 : Mathf.Clamp01((p.xp - p.levelXp) / (float)Mathf.Max(1, p.nextXp - p.levelXp));
            var fill = UIKit.Box(bar.transform, "Fill", UIKit.Gold);
            UIKit.Anchor(fill.rectTransform, Vector2.zero, new Vector2(frac, 1), Vector2.zero, Vector2.zero);

            // Emblem: preview, and for the Leader a picker.
            emblemDraft ??= new GuildEmblem { shape = p.emblem.shape, color = p.emblem.color, symbol = p.emblem.symbol };
            EmblemBadge(panel, p.canEditEmblem ? emblemDraft : p.emblem, new Vector2(-40, -128), 120);
            if (p.canEditEmblem && p.emblemOptions != null)
            {
                float right = 0;
                var shapes = p.emblemOptions.shapes;
                var symbols = p.emblemOptions.symbols.Where(s => s.unlocked).Select(s => s.id).ToArray();
                RowButton(panel, "Save emblem", () => _ = SaveEmblem(emblemDraft), top + 140, ref right, 170, "EmblemSave", UIKit.ButtonColor);
                RowButton(panel, "Symbol", () => { emblemDraft.symbol = Next(symbols, emblemDraft.symbol); BuildGuildPanel(); }, top + 140, ref right, 110, "EmblemSymbol");
                RowButton(panel, "Colour", () => { emblemDraft.color = Next(EmblemColors.Select(c => c.id).ToArray(), emblemDraft.color); BuildGuildPanel(); }, top + 140, ref right, 110, "EmblemColor");
                RowButton(panel, "Shape", () => { emblemDraft.shape = Next(shapes, emblemDraft.shape); BuildGuildPanel(); }, top + 140, ref right, 110, "EmblemShape");
                var locked = p.emblemOptions.symbols.Where(s => !s.unlocked).Select(s => $"{s.name} (Lv.{s.level})").ToArray();
                if (locked.Length > 0) RowText(panel, $"{UITheme.MutedTag}Locked symbols: {string.Join(", ", locked)}</color>", top + 140, right + 20, 17);
            }
            top += 196;

            // Guild Fest
            var f = p.fest;
            PanelText(panel, $"<b>Guild Fest</b> · {f.points:N0} points this week · you {f.myPoints:N0} · ends in {KingdomMapMath.FormatDuration(f.endsAt - (long)Map.ServerNow)}\n<size=17>{UITheme.MutedTag}Help 5 · donate 10 · march in a Citadel rally 20 · win it 50</color></size>", top, 58, 20).gameObject.name = "FestSummary";
            top += 62;
            foreach (var t in f.tiers ?? new FestTier[0])
            {
                float right = 0;
                int tier = t.tier;
                if (!t.claimed)
                {
                    var b = RowButton(panel, t.canClaim ? "Claim" : t.reached ? "Earn a point" : $"{t.points:N0} pts", () => _ = ClaimFestTier(tier), top, ref right, 160, "FestClaim_" + t.tier, t.canClaim ? UIKit.ButtonColor : (Color?)null);
                    b.interactable = t.canClaim;
                }
                RowText(panel, $"{(t.reached ? $"{UITheme.SuccessTag}✔</color>" : "○")} Tier {t.tier + 1} · {t.points:N0} points · {t.rewardsText}{(t.claimed ? $" · {UITheme.SuccessTag}claimed</color>" : "")}", top, right + 20, 19);
                top += 48;
            }

            // Gifts
            {
                float right = 0;
                if (p.giftsWaiting > 0) RowButton(panel, $"Open {p.giftsWaiting}", () => _ = OpenGuildGifts(), top, ref right, 160, "GiftsOpen", UIKit.ButtonColor);
                string list = p.gifts != null && p.gifts.Length > 0 ? string.Join(" · ", p.gifts.Take(3).Select(x => x.label)) : "none waiting";
                RowText(panel, $"<b>Guild Gifts</b> · {list}", top, right + 20, 19).gameObject.name = "GiftsLine";
                top += 52;
            }

            // Citadel progression and United Dynasty
            string cits = string.Join(" · ", (p.citadel ?? new CitadelProgressRow[0]).GroupBy(c => c.level).Select(gr =>
            {
                var c = gr.First();
                int clears = gr.Sum(x => x.clears);
                return c.unlocked ? $"Lv.{c.level} {(clears > 0 ? $"{UITheme.SuccessTag}{clears}×</color>" : "open")}" : $"{UITheme.MutedTag}Lv.{c.level} locked</color>";
            }));
            PanelText(panel, $"<b>Dark Citadels</b> · {cits}", top, 32, 19).gameObject.name = "CitadelProgress";
            top += 36;
            var ud = p.unitedDynasty;
            if (ud != null)
            {
                string units = string.Join(", ", ud.units.Select(u => u.rallyEligible ? u.unit : $"{UITheme.MutedTag}{u.unit}</color>"));
                PanelText(panel, ud.enabled
                    ? $"<b>United Dynasty</b> {UITheme.SuccessTag}active</color>: rallies with {ud.needed}+ nations gain +{ud.bonusPercent}% power. Units: {units}"
                    : $"<b>United Dynasty</b> opens when {ud.needed} nations have rally-ready signature units ({ud.eligible.Length} now). Units: {units}", top, 56, 18).gameObject.name = "UnitedDynasty";
                top += 60;
            }

            // Ranks (Leader and Officers set R1–R3)
            PanelText(panel, "<b>Ranks</b> · R3 Veterans may open Citadel rallies and pin places; R2 may pin places", top, 30, 19); top += 32;
            foreach (var m in (p.ranks ?? new GuildRankRow[0]).OrderByDescending(r => r.rank).Take(5))
            {
                float right = 0;
                var mm = m;
                if (p.canSetRanks && m.rank <= 3)
                    for (int r = 3; r >= 1; r--)
                    {
                        int rr = r;
                        RowButton(panel, "R" + r, () => _ = SetRank(mm.userId, rr), top, ref right, 64, $"Rank_{r}_{m.userId}", m.rank == r ? UIKit.ButtonColor : (Color?)null);
                    }
                RowText(panel, $"{m.name} · {m.rankName}", top, right + 20, 19);
                top += 46;
                if (top > 830) break;
            }
        }

        private static string Next(string[] list, string cur)
        {
            if (list == null || list.Length == 0) return cur;
            int i = Array.IndexOf(list, cur);
            return list[(i + 1) % list.Length];
        }

        // ------------------------------------------------------------------ 25 Kingdom Monument
        public async Task ShowMonument(string tab = null)
        {
            if (tab != null) MonumentTab = tab;
            try
            {
                if (MonumentTab == "rankings") Boards = (await Net.LiveOpsAsync<LeaderboardsResponse>("leaderboards", "limit", 10)).boards;
                else Chronicle = (await Net.LiveOpsAsync<ChronicleResponse>("chronicle_view")).chronicle;
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return;
            }
            if (this == null) return;
            BuildMonument();
        }

        private void BuildMonument()
        {
            var panel = NewPanel("monument", "Kingdom Monument", new Vector2(1120, 880));
            panel.anchoredPosition = new Vector2(80, 40);
            string[] tabs = { "chronicle", "rankings" };
            string[] names = { "Chronicle", "Rankings" };
            for (int i = 0; i < tabs.Length; i++)
            {
                string t = tabs[i];
                var b = UIKit.Button(panel, names[i], () => _ = ShowMonument(t), t == MonumentTab ? UIKit.ButtonColor : UIKit.PanelLight, 21);
                b.gameObject.name = "MonumentTab_" + t;
                PlaceLeft(b, 74, 28 + i * 200, 190);
            }
            float top = 134;
            if (MonumentTab == "rankings")
            {
                var boards = Boards ?? new BoardInfoRow[0];
                for (int i = 0; i < boards.Length; i++)
                {
                    string id = boards[i].id;
                    var b = UIKit.Button(panel, boards[i].title, () => { BoardTab = id; BuildMonument(); }, id == BoardTab ? UIKit.ButtonColor : UIKit.PanelLight, 18);
                    b.gameObject.name = "Board_" + id;
                    PlaceLeft(b, top, 28 + i * 250, 240);
                }
                top += 60;
                var board = boards.FirstOrDefault(x => x.id == BoardTab) ?? boards.FirstOrDefault();
                if (board == null) return;
                var rows = board.top ?? new BoardRow[0];
                if (rows.Length == 0) PanelText(panel, "No one is ranked yet.", top, 32, 20).color = UIKit.Muted;
                foreach (var r in rows.Take(10))
                {
                    bool me = board.mine != null && board.mine.ownerId == r.ownerId;
                    string extra = board.id == "might" ? $" · Castle {r.subscore}" : board.id == "castle" ? $" · Might {r.subscore:N0}" : board.id == "guild" ? $" · {r.subscore:N0} XP" : "";
                    string nation = r.meta != null && !string.IsNullOrEmpty(r.meta.nation) ? $" · {CounterPractice.Title(r.meta.nation)}" : "";
                    var line = PanelText(panel, $"{(me ? $"{UITheme.WarningTag}" : "")}#{r.rank}  {r.name}  <b>{r.score:N0}</b>{extra}{nation}{(me ? " (you)</color>" : "")}", top, 40, 21);
                    line.gameObject.name = $"BoardRow_{board.id}_{r.rank}";
                    top += 44;
                }
                if (board.mine != null && board.mine.rank > 10)
                    PanelText(panel, $"{UITheme.WarningTag}You: #{board.mine.rank} · {board.mine.score:N0}</color>", top + 8, 40, 21).gameObject.name = "BoardMine";
                return;
            }
            var c = Chronicle;
            if (c == null) return;
            if (c.timelapse != null && c.timelapse.frames != null && c.timelapse.frames.Length > 0)
            {
                // Package 58: watch the Guild borders move across the stored days.
                var tl = UIKit.Button(panel, "Border timelapse", ShowBorderTimelapse, UIKit.PanelLight, 21);
                tl.gameObject.name = "BorderTimelapse";
                PlaceRight(tl, 74, 28, 260);
            }
            PanelText(panel, $"<b>Day {c.day} of the Kingdom</b> · {c.total} milestones recorded", top, 34, 22).gameObject.name = "ChronicleDay";
            top += 40;
            var entries = c.entries ?? new ChronicleEntryInfo[0];
            if (entries.Length == 0) { PanelText(panel, "Nothing recorded yet. The first Guild, the first Citadel clears and every Throne War are written here.", top, 60, 20).color = UIKit.Muted; top += 64; }
            int n = 0;
            foreach (var e in entries.Take(11))
            {
                var line = PanelText(panel, $"{UITheme.MutedTag}Day {e.day}</color>  {(e.mine ? $"{UITheme.WarningTag}" : "")}{e.text}{(e.mine ? "</color>" : "")}", top, 44, 19);
                line.horizontalOverflow = HorizontalWrapMode.Wrap;
                line.gameObject.name = "ChronicleEntry_" + n++;
                top += 46;
            }
            var wins = c.hallOfFame != null && c.hallOfFame.wins != null ? c.hallOfFame.wins : new HallWin[0];
            PanelText(panel, "<b>Throne War Hall of Fame</b> · " + (wins.Length == 0 ? "no war has been won yet" : string.Join(" · ", wins.Take(4).Select(w => $"[{w.tag}] {w.name} ({w.wins})"))), Mathf.Max(top + 8, 690), 40, 19).gameObject.name = "HallOfFame";
            PanelText(panel, $"{UITheme.MutedTag}{c.notYet}</color>", 740, 50, 17);
        }

        // ------------------------------------------------------------------ 26 Shop
        public async Task ShowShopAsync(string tab = null)
        {
            if (tab != null) ShopTab = tab;
            try { Shop = (await Net.LiveOpsAsync<ShopResponse>("shop_view")).shop; }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return;
            }
            if (this == null) return;
            BuildShop();
        }

        private async Task<bool> ShopCall(string rpc, string success, params object[] fields)
        {
            ShopResponse res;
            try { res = await Net.LiveOpsAsync<ShopResponse>(rpc, fields); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Shop = res.shop;
            if (rpc == "shop_restore") Toast(res.restored != null && res.restored.Length > 0 ? $"Restored {res.restored.Length} item{(res.restored.Length > 1 ? "s" : "")}." : "Nothing to restore.");
            else if (res.already) Toast("That purchase was already added.");
            else if (!string.IsNullOrEmpty(success)) Toast(success);
            RefreshHud();
            if (OpenPanel == "shop") BuildShop();
            return true;
        }

        public Task<bool> BuyWithGems(string offerId) => ShopCall("shop_buy", "Bought.", "requestId", CrownOfDynastiesClient.NewRequestId(), "offerId", offerId);
        public Task<bool> EquipCosmetic(string slot, string id) => ShopCall("cosmetic_equip", string.IsNullOrEmpty(id) ? "Removed." : "Equipped.", "slot", slot, "id", id ?? "");
        public Task<bool> RestorePurchases() => ShopCall("shop_restore", "");

        // Store purchases go through the platform store and are validated by the server. Local
        // development servers sign a test receipt instead (the same validation path).
        public async Task<bool> BuyInStore(ShopOfferInfo o)
        {
            if (Shop != null && Shop.testStore)
            {
                TestReceipt r;
                try { r = JsonUtility.FromJson<TestReceipt>(await Net.CallWithRetryAsync("dev_test_receipt", CrownOfDynastiesClient.Json("productId", o.sku))); }
                catch (Exception e) { Toast(CrownOfDynastiesClient.Describe(e)); return false; }
                return await ShopCall("shop_purchase", $"{o.name} added.", "offerId", o.id, "store", r.store, "receipt", r.receipt);
            }
            Toast("Store purchases open in the Google Play and App Store builds.");
            return false;
        }

        // Package 51: the Top-up ID for the web shop page, and paid web orders to add to this account.
        private float BuildWebTopup(RectTransform panel, WebShopInfo w, float top)
        {
            PanelText(panel, $"Web top-up ID: <b>{w.topupId}</b>\n<size=17>{UITheme.MutedTag}Type it on the Crown of Dynasties web shop to buy Gems for this account. It is not a password.</color></size>", top, 50, 20).gameObject.name = "WebTopupId";
            top += 58;
            foreach (var o in (w.pending ?? new WebOrderInfo[0]).Take(3))
            {
                float right = 0;
                var oo = o;
                RowButton(panel, "Add", () => _ = ShopCall("shop_purchase", $"{oo.name} added.", "offerId", oo.offerId, "store", "web", "receipt", oo.orderId), top, ref right, 150, "WebOrder_" + o.orderId, UIKit.ButtonColor);
                RowText(panel, $"<b>{o.name}</b> · {UITheme.SuccessTag}paid on the web</color>", top, right + 20, 20).gameObject.name = "WebOrderText_" + o.orderId;
                top += 56;
            }
            return top;
        }

        private void BuildShop()
        {
            var s = Shop;
            if (s == null) return;
            var panel = NewPanel("shop", "Shop", new Vector2(1120, 880));
            panel.anchoredPosition = new Vector2(80, 40);
            string[] tabs = { "cosmetic", "gems", "offers", "owned", "later" };
            string[] names = { "Cosmetics", "Gems", "Offers", "My cosmetics", "Coming later" };
            for (int i = 0; i < tabs.Length; i++)
            {
                string t = tabs[i];
                var b = UIKit.Button(panel, names[i], () => { ShopTab = t; BuildShop(); }, t == ShopTab ? UIKit.ButtonColor : UIKit.PanelLight, 21);
                b.gameObject.name = "ShopTab_" + t;
                PlaceLeft(b, 74, 28 + i * 212, 204);
            }
            float top = 134;
            PanelText(panel, $"<b>{s.gems:N0} Gems</b>{(s.gemDebt > 0 ? $" · {UITheme.ErrorTag}{s.gemDebt:N0} Gems owed after a refund</color>" : "")} · cosmetics change how things look, never combat power{(s.testStore ? $"\n<size=16>{UITheme.MutedTag}Local server: store buttons use signed test receipts.</color></size>" : "")}", top, 50, 20).gameObject.name = "ShopGems";
            top += 44;
            if (ShopTab == "offers") BuildShopOffers(panel, top); // package 34
            else if (ShopTab == "owned")
            {
                foreach (var c in s.cosmetics.Where(x => x.owned))
                {
                    float right = 0;
                    var cc = c;
                    RowButton(panel, c.equipped ? "Remove" : "Equip", () => _ = EquipCosmetic(cc.slot, cc.equipped ? "" : cc.id), top, ref right, 150, "Equip_" + c.id, c.equipped ? (Color?)null : UIKit.ButtonColor);
                    RowText(panel, $"<b>{c.name}</b> · {c.slot}{(c.equipped ? $" · {UITheme.SuccessTag}equipped</color>" : "")}\n<size=17>{UITheme.MutedTag}{c.preview}</color></size>", top, right + 20, 20);
                    top += 56;
                }
                if (!s.cosmetics.Any(x => x.owned)) PanelText(panel, "No cosmetics yet. Buy them in Cosmetics, or win them in the Throne War.", top, 40, 20).color = UIKit.Muted;
            }
            else
            {
                if (ShopTab == "gems" && s.web != null && s.web.open) top = BuildWebTopup(panel, s.web, top); // package 51
                var list = ShopTab == "later" ? s.offers.Where(o => !o.open) : s.offers.Where(o => o.open && o.category == ShopTab);
                foreach (var o in list.Take(9))
                {
                    float right = 0;
                    var oo = o;
                    if (!o.open) { }
                    else if (o.owned) RowButton(panel, "Owned", () => { }, top, ref right, 150, "Offer_" + o.id).interactable = false;
                    else
                    {
                        if (!string.IsNullOrEmpty(o.sku)) RowButton(panel, $"US${o.usd:0.00}", () => _ = BuyInStore(oo), top, ref right, 150, "Store_" + o.id, UIKit.ButtonColor);
                        if (o.gemPrice > 0)
                        {
                            var b = RowButton(panel, $"{o.gemPrice:N0} Gems", () => _ = BuyWithGems(oo.id), top, ref right, 170, "Gems_" + o.id, UIKit.ButtonColor);
                            b.interactable = s.gems >= o.gemPrice && s.gemDebt == 0 && (o.dailyLimit == 0 || o.boughtToday < o.dailyLimit);
                        }
                    }
                    string limit = o.dailyLimit > 0 ? $" · {o.boughtToday}/{o.dailyLimit} today" : "";
                    string note = o.open ? o.description : o.closedReason;
                    RowText(panel, $"<b>{o.name}</b>{limit}\n<size=17>{UITheme.MutedTag}{note}</color></size>", top, right + 20, 20).gameObject.name = "OfferText_" + o.id;
                    top += 60;
                }
            }
            var restore = PanelButton(panel, "Restore purchases", () => _ = RestorePurchases(), 28, 28, 300, UIKit.PanelLight);
            restore.gameObject.name = "ShopRestore";
        }

        // ------------------------------------------------------------------ 28 Live events
        public async Task ShowLiveEvents()
        {
            try { LiveEvents = (await Net.LiveOpsAsync<LiveEventsResponse>("live_events")).liveEvents; }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return;
            }
            if (this == null) return;
            BuildLiveEvents();
        }

        public async Task<bool> ClaimLiveEvent(string id)
        {
            LiveEventsResponse res;
            try { res = await Net.LiveOpsAsync<LiveEventsResponse>("live_event_claim", "requestId", CrownOfDynastiesClient.NewRequestId(), "eventId", id); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            LiveEvents = res.liveEvents;
            Toast($"Claimed: {res.grantedText}");
            RefreshHud();
            if (OpenPanel == "liveEvents") BuildLiveEvents();
            return true;
        }

        private void BuildLiveEvents()
        {
            var panel = NewPanel("liveEvents", "Events", new Vector2(1000, 700));
            panel.anchoredPosition = new Vector2(80, 40);
            float top = 86;
            long now = (long)Map.ServerNow;
            var list = LiveEvents ?? new LiveEventInfo[0];
            if (list.Length == 0) PanelText(panel, "No events are scheduled right now.", top, 40, 21).color = UIKit.Muted;
            foreach (var e in list.Take(8))
            {
                float right = 0;
                string id = e.id;
                if (e.canClaim) RowButton(panel, "Claim", () => _ = ClaimLiveEvent(id), top, ref right, 140, "EventClaim_" + e.id, UIKit.ButtonColor);
                string when = e.phase == "live" ? $"{UITheme.SuccessTag}Live</color> · ends in {KingdomMapMath.FormatDuration(e.endAt - now)}"
                    : e.phase == "upcoming" ? $"Starts {LocalDay(e.startAt)}" : $"{UITheme.MutedTag}Ended</color>";
                string reward = string.IsNullOrEmpty(e.rewardsText) ? "" : $" · {e.rewardsText}{(e.claimed ? $" · {UITheme.SuccessTag}claimed</color>" : "")}";
                RowText(panel, $"<b>{e.name}</b> · {when}{reward}\n<size=17>{UITheme.MutedTag}{e.description}</color></size>", top, right + 20, 20).gameObject.name = "Event_" + e.id;
                top += 64;
            }
        }
    }
}
