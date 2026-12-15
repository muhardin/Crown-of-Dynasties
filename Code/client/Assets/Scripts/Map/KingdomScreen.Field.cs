using System;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Packages 42–45: the Field panel. Tabs for the King's Royal Decrees, Hero Awakening and ransom,
    // the signature item catalog and creator codes, map tactics (Weather Horn, outposts, lures,
    // caravans), and battle replays. The server decides every rule; one button sends one action.
    public partial class KingdomScreen
    {
        public static readonly string[] FieldTabs = { "Court", "Guild", "Heroes", "Items", "Tactics", "World", "Sea", "Bounty", "Events", "Camp", "Front", "Replays" };
        public string FieldTab { get; private set; } = "Court";
        private string creatorDraft = "";
        private string replayOpen = "";

        public async Task ShowField(string tab)
        {
            FieldTab = Array.IndexOf(FieldTabs, tab) >= 0 ? tab : "Court";
            var panel = FieldFrame();
            PanelText(panel, Loc.T("Loading…"), 220, 40).alignment = TextAnchor.MiddleCenter;
            try
            {
                switch (FieldTab)
                {
                    case "Court": BuildCourt(await Net.DecreeAsync()); break;
                    case "Guild": await BuildFieldGuild(); break;
                    case "Heroes": await BuildFieldHeroes(); break;
                    case "Items": BuildItems(await Net.SignatureItemsAsync(), await Net.CreatorCodeAsync()); break;
                    case "Tactics": BuildTactics(await Net.FieldViewAsync()); break;
                    case "World": await BuildWorld(); break;
                    case "Sea": await BuildSea(); break;        // the last expansion: bridges and harbours
                    case "Bounty": await BuildBounty(); break;  // bounties, lantern and fireworks gifts
                    case "Events": await BuildMapEventsTab(); break;  // Gold Rush, Wandering Merchant, forecast
                    case "Camp": await BuildCampTab(); break;   // Ambush Camp and castle banner
                    case "Front": await BuildFrontTab(); break; // War Heat-Map, clashes, Champion Duel record
                    case "Replays": await BuildReplays(); break;
                }
            }
            catch (Exception e) { if (this != null && OpenPanel == "field") FieldMessage(CrownOfDynastiesClient.Describe(e)); }
        }

        private RectTransform FieldFrame()
        {
            var panel = NewPanel("field", "Field", new Vector2(1120, 900));
            float w = (1120 - 56 - (FieldTabs.Length - 1) * 6) / (float)FieldTabs.Length; // 12 tabs: 6 px gaps, 83 px each
            for (int i = 0; i < FieldTabs.Length; i++)
            {
                string t = FieldTabs[i];
                var b = UIKit.Button(panel, t, () => _ = ShowField(t), HudButton, UITheme.BodySize);
                b.gameObject.name = "FieldTab_" + t;
                HudArt.Dress(b.image, t == FieldTab ? HudArt.ButtonPrimary : HudArt.ButtonSecondary);
                b.gameObject.AddComponent<NoAutoStyle>();
                var tl = b.GetComponentInChildren<Text>();
                if (tl != null) tl.fontSize = 21; // twelve tabs: "Replays" still fits in 83 px
                float x = 28 + i * (w + 6);
                UIKit.Anchor(b.GetComponent<RectTransform>(), new Vector2(0, 1), new Vector2(0, 1), new Vector2(x, -150), new Vector2(x + w, -84));
            }
            return panel;
        }

        private bool FieldOpen(string tab) => this != null && OpenPanel == "field" && FieldTab == tab;

        private void FieldMessage(string text)
        {
            var panel = FieldFrame();
            PanelText(panel, text, 200, 160, UITheme.BodySize).color = UIKit.Muted;
        }

        private Button FieldButton(RectTransform panel, string name, string label, Func<Task> act, float top, float left, float width, bool primary = true, float height = 70)
        {
            var b = UIKit.Button(panel, label, () => _ = RunAdventure(act), HudPrimary, UITheme.LabelSize);
            b.gameObject.name = "Field_" + name;
            HudArt.Dress(b.image, primary ? HudArt.ButtonPrimary : HudArt.ButtonSecondary);
            b.gameObject.AddComponent<NoAutoStyle>();
            b.interactable = !adventureBusy;
            UIKit.Anchor(b.GetComponent<RectTransform>(), new Vector2(0, 1), new Vector2(0, 1), new Vector2(left, -top - height), new Vector2(left + width, -top));
            return b;
        }

        // A button that cannot be used now is drawn faded, so it does not read as an open action.
        private static void DimDisabled(RectTransform panel)
        {
            foreach (var b in panel.GetComponentsInChildren<Button>(true))
            {
                if (!b.gameObject.name.StartsWith("Field_") || b.interactable) continue;
                var g = b.GetComponent<CanvasGroup>();
                if (g == null) g = b.gameObject.AddComponent<CanvasGroup>(); // Unity's fake null defeats ??
                g.alpha = 0.45f;
            }
        }

        private static string In(long until)
        {
            long s = until - DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            if (s <= 0) return "now";
            return s >= 3600 ? $"{s / 3600}h {(s % 3600) / 60}m" : $"{Math.Max(1, s / 60)}m";
        }

        // ------------------------------------------------------------------ Court: Royal Decrees

        private void BuildCourt(DecreeResponse r)
        {
            if (!FieldOpen("Court")) return;
            var panel = FieldFrame();
            PanelText(panel, "Royal Decrees", 180, 50, UITheme.LabelSize).color = UIKit.Gold;
            var d = r.decree;
            string now = d != null && !string.IsNullOrEmpty(d.id)
                ? $"In force: <b>{(r.decrees ?? new DecreeDefRow[0]).Where(x => x.id == d.id).Select(x => x.name).FirstOrDefault() ?? d.id}</b> by King {d.by}, {In(d.until)} left."
                : "No decree is in force.";
            Body(panel, now, 236, 60);
            float top = 310;
            long cool = r.cooldownUntil - DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            foreach (var x in r.decrees ?? new DecreeDefRow[0])
            {
                Body(panel, $"<b>{x.name}</b>\n{x.effect}", top, 90, !r.isKing);
                if (r.isKing)
                {
                    string id = x.id;
                    var b = FieldButton(panel, "Decree_" + x.id, "Proclaim", async () => BuildCourt(await Net.DecreeAsync(id)), top + 6, 740, 220);
                    b.interactable = b.interactable && cool <= 0;
                }
                top += 110;
            }
            Body(panel, r.isKing
                ? (cool > 0 ? $"Your next decree can be proclaimed in {In(r.cooldownUntil)}. A decree lasts 24 hours." : "A decree lasts 24 hours and helps everyone in the Kingdom. One every 72 hours.")
                : "Only the King proclaims decrees. Every lord in the Kingdom gets the effect.", top + 10, 90, true);
            DimDisabled(panel);
        }

        // ------------------------------------------------------------------ Guild: ceasefire pacts and supply crates

        private async Task BuildFieldGuild()
        {
            CeasefireResponse pacts;
            SupplyDropResponse drops;
            GuildListResponse others = null;
            try { pacts = await Net.CeasefireAsync(); drops = await Net.SupplyDropAsync(); }
            catch (Exception e) { if (FieldOpen("Guild")) FieldMessage(CrownOfDynastiesClient.Describe(e)); return; }
            try { others = await Net.GuildListAsync(""); } catch (Exception) { }
            if (!FieldOpen("Guild")) return;
            var panel = FieldFrame();
            PanelText(panel, "Royal Ceasefire Pacts", 180, 50, UITheme.LabelSize).color = UIKit.Gold;
            Body(panel, "Guild Leaders: a pact gives 24 hours without attacks or scouts between two Guilds. It needs a Royal Ceasefire Pact item and the other Leader's answer.", 230, 70, true);
            float top = 306;
            var rows = pacts.ceasefires ?? new CeasefireRow[0];
            foreach (var c in rows.Take(3))
            {
                string id = c.guildId;
                if (c.status == "active") Body(panel, $"Ceasefire with [{c.tag}] · {In(c.until)} left", top, 50);
                else if (c.theyProposed)
                {
                    Body(panel, $"[{c.tag}] offers a ceasefire", top, 50);
                    FieldButton(panel, "PactAccept_" + c.tag, "Accept", async () => { await Net.CeasefireAsync("accept", id); await BuildFieldGuild(); }, top, 560, 190, true, 52);
                    FieldButton(panel, "PactDecline_" + c.tag, "Decline", async () => { await Net.CeasefireAsync("decline", id); await BuildFieldGuild(); }, top, 770, 190, false, 52);
                }
                else Body(panel, $"Offer sent to [{c.tag}] · waiting for their Leader", top, 50, true);
                top += 60;
            }
            var mine = others != null ? others.myGuildId : "";
            var candidates = (others != null && others.guilds != null ? others.guilds : new GuildSummary[0])
                .Where(g => g.id != mine && !rows.Any(r => r.guildId == g.id)).Take(3).ToArray();
            float x = 28;
            foreach (var g in candidates)
            {
                string gid = g.id;
                FieldButton(panel, "PactOffer_" + g.tag, $"Offer pact: [{g.tag}]", async () => { await Net.CeasefireAsync("propose", gid); Toast("Pact offered."); await BuildFieldGuild(); }, top, x, 300, false, 52);
                x += 310;
            }
            top += 90;
            PanelText(panel, "Guild supply crates", top, 50, UITheme.LabelSize).color = UIKit.Gold;
            top += 56;
            var list = drops.drops ?? new SupplyDropRow[0];
            if (list.Length == 0) Body(panel, "No crates. A Supply Drop Beacon (from the Bag) drops one for 5 members: 5,000 Food, 5,000 Timber and 1,000 Stone each.", top, 70, true);
            foreach (var d in list.Take(4))
            {
                string id = d.id;
                Body(panel, $"Crate from {d.by} · {d.left} shares left · {In(d.until)}", top, 50);
                var b = FieldButton(panel, "SupplyClaim_" + d.id, d.claimed ? "Taken" : "Claim share", async () => { await Net.SupplyDropAsync(id); Toast("Supplies added to your castle."); await BuildFieldGuild(); }, top, 740, 220, !d.claimed, 52);
                b.interactable = b.interactable && !d.claimed && d.left > 0;
                top += 60;
            }
            DimDisabled(panel);
        }

        // ------------------------------------------------------------------ Heroes: Awakening and ransom

        private async Task BuildFieldHeroes()
        {
            var roster = await Net.HeroRosterAsync();
            RansomResponse ransom = null;
            try { ransom = await Net.RansomAsync(); } catch (Exception) { }
            if (!FieldOpen("Heroes")) return;
            var panel = FieldFrame();
            PanelText(panel, "Hero Awakening", 180, 50, UITheme.LabelSize).color = UIKit.Gold;
            Body(panel, "A 5-star hero at its level cap becomes Mythic: +10 level cap and +20% passive. Costs 100 of the hero's shards and 50,000 Gold.", 230, 80, true);
            var heroes = roster.roster.nations == null ? new RosterHero[0]
                : roster.roster.nations.SelectMany(n => n.heroes ?? new RosterHero[0]).Where(h => h.owned).OrderByDescending(h => h.stars).ThenByDescending(h => h.level).Take(4).ToArray();
            float top = 320;
            if (heroes.Length == 0) Body(panel, "Recruit heroes first.", top, 40, true);
            foreach (var h in heroes)
            {
                string state = h.awakened ? "Mythic" : h.stars < 5 ? $"{h.stars}/5 stars" : h.level < h.levelCap ? $"Lv.{h.level}/{h.levelCap}" : $"ready · shards {h.shards}/100";
                Body(panel, $"<b>{h.name}</b> · {h.stars}★ Lv.{h.level}/{h.levelCap} · {state}", top, 60);
                string id = h.id;
                var b = FieldButton(panel, "Awaken_" + h.id, h.awakened ? "Mythic" : "Awaken", async () => { await Net.AwakenHeroAsync(id); await BuildFieldHeroes(); }, top, 740, 220, !h.awakened, 56);
                b.interactable = b.interactable && !h.awakened && h.stars >= 5 && h.level >= h.levelCap && h.shards >= 100;
                top += 70;
            }
            top += 16;
            PanelText(panel, "Captured heroes", top, 50, UITheme.LabelSize).color = UIKit.Gold;
            top += 56;
            var c = ransom != null ? ransom.captive : null;
            if (c != null && !string.IsNullOrEmpty(c.heroId))
            {
                Body(panel, $"{c.heroName} is held by {c.byName}. Pay {c.ransomGold:N0} Gold, or wait {In(c.until)} for release.", top, 70);
                FieldButton(panel, "RansomPay", $"Pay {c.ransomGold:N0} Gold", async () => { await Net.RansomAsync(true); await BuildFieldHeroes(); }, top + 76, 28, 440);
                top += 160;
            }
            else { Body(panel, "None of your heroes is held.", top, 40, true); top += 50; }
            DimDisabled(panel);
            long owed = (ransom != null && ransom.credits != null) ? ransom.credits.Sum(x => x.gold) : 0;
            if (owed > 0)
            {
                Body(panel, $"Ransoms paid to you: {owed:N0} Gold.", top, 40);
                FieldButton(panel, "RansomClaim", "Collect", async () => { var r = await Net.RansomClaimAsync(); Toast($"+{r.claimed:N0} Gold"); await BuildFieldHeroes(); }, top, 740, 220, true, 56);
            }
        }

        // ------------------------------------------------------------------ Items: signature catalog and creator code

        private void BuildItems(SignatureResponse s, CreatorResponse cr)
        {
            if (!FieldOpen("Items")) return;
            var panel = FieldFrame();
            PanelText(panel, $"Signature items · {s.enabled}/{s.total} in the game", 180, 50, UITheme.LabelSize).color = UIKit.Gold;
            var sb = new StringBuilder();
            foreach (var x in (s.items ?? new SignatureRow[0]).Where(i => i.enabled))
                sb.Append(x.owned > 0 ? $"<b>{x.name}</b> ×{x.owned}   " : $"{UITheme.MutedTag}{x.name}</color>   ");
            var list = PanelText(panel, sb.ToString(), 236, 300, 20);
            list.supportRichText = true;
            var fx = (s.effects ?? new SignatureEffect[0]).Select(e => $"{e.key.Replace('_', ' ')} ({In(e.until)})").ToList();
            if (s.warDrumArmed) fx.Add("War Drum armed for your next attack");
            Body(panel, fx.Count > 0 ? "Active: " + string.Join(" · ", fx) : "Use items from the Bag. Items still in design appear in the Bag once they are released.", 546, 50, fx.Count == 0);
            if (s.pausedBoosts != null && s.pausedBoosts.at > 0)
                FieldButton(panel, "BoostsResume", "Resume paused boosts", async () =>
                {
                    await Net.FieldActionAsync("boosts_resume");
                    Toast("Boosts running again.");
                    BuildItems(await Net.SignatureItemsAsync(), await Net.CreatorCodeAsync());
                }, 540, 690, 270, true, 56);
            var chron = s.chronicle ?? new ChronicleLine[0];
            if (chron.Length > 0) Body(panel, "Your Chronicle: " + chron[0].text, 600, 40, true);

            PanelText(panel, "Support a creator", 640, 50, UITheme.LabelSize).color = UIKit.Gold;
            var c = cr.creator;
            if (c == null || !c.open) { Body(panel, "Creator codes are not open yet.", 696, 40, true); return; }
            Body(panel, string.IsNullOrEmpty(c.code) ? "You support no creator. Purchases credit the code you enter (change once every 7 days)." : $"You support {c.name} ({c.code}).", 696, 60, true);
            if (string.IsNullOrEmpty(creatorDraft)) creatorDraft = c.code ?? "";
            var input = UIKit.InputBox(panel, creatorDraft, "Creator code", 24);
            input.gameObject.name = "Field_CreatorInput";
            input.onValueChanged.AddListener(v => creatorDraft = v);
            var rt = (RectTransform)input.transform;
            rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
            rt.pivot = new Vector2(0, 1);
            rt.anchoredPosition = new Vector2(28, -770);
            rt.sizeDelta = new Vector2(640, 64);
            FieldButton(panel, "CreatorSave", "Save", async () =>
            {
                var r = await Net.CreatorCodeAsync(creatorDraft.Trim());
                Toast(string.IsNullOrEmpty(r.creator.code) ? "Creator code cleared." : $"Now supporting {r.creator.name}.");
                BuildItems(await Net.SignatureItemsAsync(), await Net.CreatorCodeAsync());
            }, 770, 690, 270, true, 64);
        }

        // ------------------------------------------------------------------ Tactics: weather, outposts, lures, caravans

        private void BuildTactics(FieldResponse r)
        {
            if (!FieldOpen("Tactics")) return;
            var panel = FieldFrame();
            var f = r.field;
            var it = f.items ?? new FieldItems();
            string weather = f.weather == "fog" ? "Fog (hides far marches)" : f.weather == "monsoon" ? "Monsoon rain (marches 25% slower)" : "Clear";
            var flares = (f.flares ?? new FieldFlare[0]).Select(x => $"({x.x},{x.y}){(string.IsNullOrEmpty(x.label) ? "" : " " + x.label)} by {x.by}").ToArray();
            Body(panel, $"Weather at your castle: <b>{weather}</b> · changes in {In(f.weatherChangesAt)}" + (f.forecast != null && f.forecast.Length > 1 ? $", then {WeatherWord(f.forecast[1].kind)} (24h forecast: Field > Events)" : "") + (f.highGround ? " · high ground: +10% garrison defense" : "") + (f.terrain != null && !string.IsNullOrEmpty(f.terrain.name) ? $"\nTerrain at your castle: {f.terrain.Summary()}" : "") + (flares.Length > 0 ? "\nGuild flares: " + string.Join(" · ", flares) : "") + (f.biome != null && !string.IsNullOrEmpty(f.biome.id) ? $"\nKingdom biome: <b>{f.biome.name}</b> · {string.Join(" ", f.biome.rules ?? new string[0])}" : ""), 176, 70);
            Func<Task> reload = async () => BuildTactics(await Net.FieldViewAsync());
            FieldButton(panel, "HornFog", $"Horn: Fog ({it.horn})", async () => { await Net.FieldActionAsync("weather_horn", "kind", "fog"); await reload(); }, 252, 28, 300, false, 60).interactable &= it.horn > 0;
            FieldButton(panel, "HornMonsoon", $"Horn: Monsoon ({it.horn})", async () => { await Net.FieldActionAsync("weather_horn", "kind", "monsoon"); await reload(); }, 252, 340, 300, false, 60).interactable &= it.horn > 0;

            PanelText(panel, $"Mountain passes · Outpost Banners: {it.banner}", 326, 40, UITheme.BodySize).color = UIKit.Gold;
            float top = 368;
            var passes = f.passes ?? new FieldPass[0];
            for (int i = 0; i < passes.Length; i++)
            {
                var p = passes[i];
                float x = 28 + (i % 4) * 236;
                float y = top + (i / 4) * 70;
                string label = p.until > 0 ? $"{p.label}\n[{p.tag}] {In(p.until)}" : p.label;
                string id = p.id;
                var b = FieldButton(panel, "Outpost_" + p.id, label, async () => { await Net.FieldActionAsync("outpost_claim", "passId", id); await reload(); }, y, x, 228, p.mine, 62);
                b.interactable = b.interactable && it.banner > 0;
            }
            top += 150;

            var k = Net.CurrentKingdom;
            int inf = k != null && k.troops != null ? Mathf.Min(k.troops.infantry, 5000) : 0;
            PanelText(panel, $"Monster Lures: {it.lure}", top, 40, UITheme.BodySize).color = UIKit.Gold;
            FieldButton(panel, "LureUse", "Lure a monster", async () => { await Net.FieldActionAsync("monster_lure", "requestId", Guid.NewGuid().ToString()); await reload(); }, top, 740, 220, false, 52).interactable &= it.lure > 0;
            top += 58;
            foreach (var l in (f.lures ?? new FieldLure[0]).Take(2))
            {
                Body(panel, $"Lv.{l.level} monster at ({l.x},{l.y}) · HP {l.hp:N0}/{l.maxHp:N0} · {In(l.until)}", top, 50);
                string id = l.id;
                var troops = new CrownOfDynastiesClient.RawJson("{\"infantry\":" + inf + ",\"ranged\":0,\"cavalry\":0}");
                FieldButton(panel, "LureHit_" + l.id, $"Attack ({inf:N0})", async () => { await Net.FieldActionAsync("monster_lure", "lureId", id, "troops", troops, "requestId", Guid.NewGuid().ToString()); await reload(); }, top, 740, 220, true, 50).interactable &= inf > 0;
                top += 58;
            }

            PanelText(panel, $"Trade caravans · permits: {it.permit} · up to {f.maxLoad:N0} a load", top, 40, UITheme.BodySize).color = UIKit.Gold;
            top += 46;
            var incoming = f.incoming ?? new FieldCaravan[0];
            int ready = incoming.Count(c => c.arriveAt <= DateTimeOffset.UtcNow.ToUnixTimeSeconds());
            string line = incoming.Length == 0 ? "No caravans on the way to you." : string.Join(" · ", incoming.Take(3).Select(c => $"{c.from}: {c.load:N0} ({(c.arriveAt <= DateTimeOffset.UtcNow.ToUnixTimeSeconds() ? "arrived" : In(c.arriveAt))})"));
            Body(panel, line, top, 50, incoming.Length == 0);
            FieldButton(panel, "CaravanClaim", "Unload", async () => { await Net.FieldActionAsync("caravan", "claim", true); Toast("Caravans unloaded."); await reload(); }, top, 740, 220, true, 50).interactable &= ready > 0;
            top += 58;
            float cx = 28;
            foreach (var m in (f.guildmates ?? new FieldMate[0]).Take(3))
            {
                string uid = m.userId;
                var load = new CrownOfDynastiesClient.RawJson("{\"food\":10000}");
                FieldButton(panel, "CaravanTo_" + m.userId, $"10,000 Food → {m.name}", async () => { await Net.FieldActionAsync("caravan", "toUserId", uid, "resources", load, "requestId", Guid.NewGuid().ToString()); Toast("Caravan on its way."); await reload(); }, top, cx, 300, false, 52).interactable &= it.permit > 0;
                cx += 310;
            }
            if ((f.guildmates ?? new FieldMate[0]).Length == 0) Body(panel, "Caravans travel between Guildmates.", top, 40, true);
            DimDisabled(panel);
        }

        // ------------------------------------------------------------------ World: shrines and neutral tribes

        private async Task BuildWorld()
        {
            var sh = await Net.ShrineAsync();
            var tr = await Net.TribeScoutAsync();
            if (!FieldOpen("World")) return;
            var panel = FieldFrame();
            var k = Net.CurrentKingdom;
            int inf = k != null && k.troops != null ? Mathf.Min(k.troops.infantry, 20000) : 0;
            PanelText(panel, "Buff Shrines · held 8 hours by the Guild that takes them", 176, 44, UITheme.BodySize).color = UIKit.Gold;
            float top = 224;
            foreach (var s in sh.shrines ?? new MapShrine[0])
            {
                string holder = s.until > 0 ? $"[{s.tag}] {In(s.until)}" : "unclaimed";
                Body(panel, $"<b>{s.name}</b> · {s.effect}\n{holder} · guard {s.guard:N0} power", top, 70, false);
                string id = s.id;
                var b = FieldButton(panel, "Shrine_" + s.id, s.mine ? "Yours" : $"Strike ({inf:N0})", async () =>
                {
                    var r = await Net.ShrineAsync(id, inf);
                    Toast(r.result.taken ? "Your Guild holds the shrine for 8 hours." : $"Your {r.result.power:N0} power did not beat the guard of {r.result.guard:N0}.");
                    await BuildWorld();
                }, top + 4, 740, 220, !s.mine, 56);
                b.interactable = b.interactable && !s.mine && inf > 0;
                top += 84;
            }
            top += 10;
            var t = tr.tribes ?? new TribesView();
            int found = t.found != null ? t.found.Length : 0;
            PanelText(panel, $"Neutral Tribes · found {found}/{t.total}", top, 44, UITheme.BodySize).color = UIKit.Gold;
            top += 48;
            var sb = new StringBuilder();
            foreach (var f in t.found ?? new TribeFound[0]) sb.Append($"<b>{f.name}</b> ({f.x},{f.y}) — {f.lore}\n");
            foreach (var r in (t.rumors ?? new string[0]).Take(3)) sb.Append($"{UITheme.MutedTag}{r}</color>\n");
            var list = PanelText(panel, sb.ToString(), top, 180, 19);
            list.supportRichText = true;
            top += 186;
            var at = Map != null ? Map.Cam.Focus : Vector2.zero;
            int x = Mathf.Clamp(Mathf.RoundToInt(at.x), 0, 599), y = Mathf.Clamp(Mathf.RoundToInt(at.y), 0, 599);
            Body(panel, $"Scouts search 20 around the centre of your map view ({x}, {y}) for {tr.scoutFood:N0} Food. Searches left today: {tr.scoutsLeft}.", top, 60, true);
            var go = FieldButton(panel, "TribeScout", "Search here", async () =>
            {
                var r = await Net.TribeScoutAsync(x, y);
                Toast(r.result.found != null && !string.IsNullOrEmpty(r.result.found.id) ? $"You found the {r.result.found.name}: {r.result.gift}." : "Your scouts found no village there.");
                await BuildWorld();
            }, top + 66, 28, 300, true, 56);
            go.interactable = go.interactable && tr.scoutsLeft > 0;
            DimDisabled(panel);
        }

        // ------------------------------------------------------------------ Replays

        private async Task BuildReplays()
        {
            var pvp = await Net.PvpAsync("pvp_status");
            SharedReplayDoc open = null;
            if (!string.IsNullOrEmpty(replayOpen))
            {
                try { open = (await Net.ReplayAsync(replayOpen)).replay; } catch (Exception e) { Toast(CrownOfDynastiesClient.Describe(e)); replayOpen = ""; }
            }
            if (!FieldOpen("Replays")) return;
            var panel = FieldFrame();
            var reports = (pvp.pvp != null && pvp.pvp.reports != null ? pvp.pvp.reports : new PvpReportInfo[0]).Where(x => !string.IsNullOrEmpty(x.replayId)).Take(5).ToArray();
            PanelText(panel, "Battle replays", 180, 50, UITheme.LabelSize).color = UIKit.Gold;
            float top = 236;
            if (reports.Length == 0) Body(panel, "Castle battles you fight are saved here once replays are open.", top, 60, true);
            foreach (var x in reports)
            {
                Body(panel, $"{x.title} · {x.outcome}", top, 56);
                string id = x.replayId;
                FieldButton(panel, "Replay_" + id, id == replayOpen ? "Showing" : "Watch", async () => { replayOpen = id; await BuildReplays(); }, top, 740, 220, id != replayOpen, 52);
                top += 62;
            }
            if (open == null || open.attacker == null) return;
            top += 10;
            var sb = new StringBuilder($"<b>{open.attacker.name}</b> ({open.attacker.power:N0}{(string.IsNullOrEmpty(open.attacker.hero) ? "" : ", led by " + open.attacker.hero)}) vs <b>{open.defender.name}</b> ({open.defender.power:N0}, walls +{open.defender.wallPercent:0}%)\n");
            foreach (var rd in open.rounds ?? new SharedReplayRound[0]) sb.Append($"Round {rd.round}: attacker {rd.attacker:N0} · defender {rd.defender:N0}\n");
            sb.Append(open.victory ? "The attackers won." : "The defenders held.");
            Body(panel, sb.ToString(), top, 900 - top - 30);
        }
    }
}
