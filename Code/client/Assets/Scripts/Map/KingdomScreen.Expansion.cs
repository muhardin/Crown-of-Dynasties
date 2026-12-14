using System;
using System.Collections.Generic;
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
    // The last expansion on the Kingdom screen. The server decides every rule; each button sends one action.
    //   Field > Sea      (42) bridges to break or repair, harbours to take; sea routes are picked when sending
    //   Field > Bounty   (45) bounties on the map, the Guild's Festival Lantern gift and Triumph Fireworks gifts
    //   Adventure > Throne (43) the Living Throne Room: your heroes and relics, Guildmates' rooms and respects
    //   Adventure > Blitz  (44) the Blitz Kingdom season: enter, standings and rewards
    //   Bag pickers      (45) Bounty Warrant, Chameleon Banner, Dynasty Tailor Token, Forge Pattern Voucher
    //   Royal Court      (45) the King's Royal Marks
    public partial class KingdomScreen
    {
        private int StrikeInfantry(int cap)
        {
            var k = Net.CurrentKingdom;
            return k != null && k.troops != null ? Mathf.Min(k.troops.infantry, cap) : 0;
        }

        private static long NowSec => DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        // ------------------------------------------------------------------ 42 Field > Sea

        private async Task BuildSea()
        {
            var w = (await Net.WaterViewAsync()).water;
            if (!FieldOpen("Sea")) return;
            DrawSea(w);
        }

        private void DrawSea(WaterInfo w)
        {
            if (!FieldOpen("Sea") || w == null) return;
            var panel = FieldFrame();
            int inf = StrikeInfantry(20000);
            var k = Net.CurrentKingdom;
            bool inGuild = k != null && !string.IsNullOrEmpty(k.guildId);
            var cost = w.repairCost ?? new WaterCost();
            long ready = w.sabotageReadyAt - NowSec;
            PanelText(panel, "Bridges · one before each Imperial gate", 176, 40, UITheme.BodySize).color = UIKit.Gold;
            Body(panel, $"Breaking a bridge (a strike over {w.bridgeGuard:N0} power) slows every march over it by 40% for 6 hours. " +
                $"Repairing costs {cost.timber:N0} Timber and {cost.stone:N0} Stone and gives your Guild a 15% shortcut for 12 hours." +
                (ready > 0 ? $" Your saboteurs are ready in {In(w.sabotageReadyAt)}." : ""), 214, 84, true);
            float top = 304;
            foreach (var b in w.bridges ?? new MapBridge[0])
            {
                string state = b.Broken ? $"{UITheme.ErrorTag}broken by [{b.tag}]</color> · {In(b.until)} left"
                    : b.Shortcut ? $"{(b.mine ? UITheme.SuccessTag : "")}[{b.tag}] shortcut{(b.mine ? "</color>" : "")} · {In(b.until)} left" : "open";
                Body(panel, $"<b>{b.name}</b> · {state}", top + 10, 44);
                string id = b.id;
                if (b.Broken)
                {
                    var r = FieldButton(panel, "Repair_" + b.id, "Repair", async () => { var res = await Net.BridgeAsync(id, "repair"); Toast("Repaired: your Guild's shortcut for 12 hours."); DrawSea(res.water); }, top, 740, 220, true, 56);
                    r.interactable &= inGuild && k.resources != null && k.resources.timber >= cost.timber && k.resources.stone >= cost.stone;
                }
                else
                {
                    var s = FieldButton(panel, "Sabotage_" + b.id, $"Break ({inf:N0})", async () =>
                    {
                        var res = await Net.BridgeAsync(id, "sabotage", inf);
                        Toast(res.result.done ? "The bridge is broken for 6 hours." : $"Your {res.result.power:N0} power did not beat the guard of {res.result.guard:N0}.");
                        DrawSea(res.water);
                    }, top, 740, 220, false, 56);
                    s.interactable &= inGuild && !b.mine && inf > 0 && ready <= 0;
                }
                top += 64;
            }
            top += 12;
            PanelText(panel, "Harbours · held 8 hours by the Guild that takes them", top, 40, UITheme.BodySize).color = UIKit.Gold;
            top += 44;
            foreach (var h in w.harbours ?? new MapHarbour[0])
            {
                string holder = h.Held ? $"{(h.mine ? UITheme.SuccessTag : "")}[{h.tag}]{(h.mine ? "</color>" : "")} · {In(h.until)} left" : "unclaimed";
                Body(panel, $"<b>{h.name}</b> · {holder} · guard {h.guard:N0} power", top + 10, 44);
                string id = h.id;
                var b = FieldButton(panel, "Harbour_" + h.id, h.mine ? "Yours" : $"Take ({inf:N0})", async () =>
                {
                    var res = await Net.HarbourAsync(id, inf);
                    Toast(res.result.taken ? "Your Guild holds the harbour for 8 hours." : $"Your {res.result.power:N0} power did not beat the guard of {res.result.guard:N0}.");
                    DrawSea(res.water);
                }, top, 740, 220, !h.mine, 56);
                b.interactable &= inGuild && !h.mine && inf > 0;
                top += 64;
            }
            Body(panel, inGuild
                ? "To sail, choose \"By sea\" when you send a march or attack a castle. Ships are 3x faster than marching; your Guild's harbours add 20%."
                : "Join a Guild to fight over bridges and harbours. Anyone can choose \"By sea\" when sending a march.", top + 8, 70, true);
            DimDisabled(panel);
        }

        // ------------------------------------------------------------------ 45 Field > Bounty

        private async Task BuildBounty()
        {
            var r = await Net.BountiesAsync();
            if (!FieldOpen("Bounty")) return;
            var panel = FieldFrame();
            PanelText(panel, "Bounties · Gold paid to whoever beats the castle", 176, 40, UITheme.BodySize).color = UIKit.Gold;
            float top = 220;
            var list = r.bounties ?? new BountyRow[0];
            if (list.Length == 0) { Body(panel, "No bounties in this Kingdom. Use a Bounty Warrant from the Bag on a lord who raided you.", top, 50, true); top += 56; }
            foreach (var b in list.Take(5))
            {
                float x = b.x, y = b.y;
                Body(panel, $"<b>{b.name}</b> ({(int)b.x},{(int)b.y}) · {UITheme.GoldTag}{b.gold:N0} Gold</color> · {In(b.until)} left{(b.mine ? " · your warrant" : "")}", top + 8, 44);
                FieldButton(panel, "BountyGo_" + b.userId, "Show on map", () => { ClosePanel(); GoTo(new Vector2(x, y)); return Task.CompletedTask; }, top, 740, 220, false, 52);
                top += 60;
            }
            if (r.placed != null && r.placed.Present)
                Body(panel, $"Your warrant: {r.placed.gold:N0} Gold on {r.placed.targetName}, {In(r.placed.until)} left. It returns if nobody claims it.", top + 4, 50, true);
            top += 70;

            // Gifts from map events: the Guild's Festival Lantern and other lords' Triumph Fireworks.
            var t = Map != null && Map.Data != null && Map.Data.overlays != null ? Map.Data.overlays.tactics : null;
            PanelText(panel, "Gifts on the map", top, 40, UITheme.BodySize).color = UIKit.Gold;
            top += 46;
            var lantern = (t?.lanterns ?? new MapLantern[0]).FirstOrDefault(l => l.mine);
            if (lantern != null)
            {
                Body(panel, $"Your Guild's Festival Lantern, lit by {lantern.by}, burns for {In(lantern.until)}.", top + 8, 44);
                FieldButton(panel, "LanternGift", lantern.claimed ? "Taken" : "Take gift", async () =>
                {
                    var g = await Net.LanternGiftAsync();
                    Toast($"Lantern gift: {g.gift}.");
                    await Refresh();
                    if (FieldOpen("Bounty")) await BuildBounty();
                }, top, 740, 220, !lantern.claimed, 52).interactable &= !lantern.claimed;
                top += 60;
            }
            var shows = (t?.fireworks ?? new MapFirework[0]).Where(f => !f.mine).Take(4).ToArray();
            foreach (var f in shows)
            {
                string id = f.id;
                Body(panel, $"Triumph Fireworks over {f.by}'s castle · {f.left} gifts left · {In(f.until)}", top + 8, 44);
                FieldButton(panel, "Fireworks_" + f.id, f.claimed ? "Taken" : "Take gift", async () =>
                {
                    var g = await Net.FireworksGiftAsync(id);
                    Toast($"Fireworks gift: {g.gift}. You can take {g.leftToday} more today.");
                    await Refresh();
                    if (FieldOpen("Bounty")) await BuildBounty();
                }, top, 740, 220, !f.claimed, 52).interactable &= !f.claimed && f.left > 0;
                top += 60;
            }
            if (lantern == null && shows.Length == 0) Body(panel, "No lantern or fireworks right now. A Guildmate's Festival Lantern or another lord's Triumph Fireworks leave small gifts here.", top, 60, true);
            DimDisabled(panel);
        }

        // ------------------------------------------------------------------ 43 Adventure > Throne

        private LivingRoomInfo throneRoom;
        private bool throneArranging;
        private readonly List<string> throneHeroes = new List<string>(), throneRelics = new List<string>();

        private async Task BuildThroneRoom(string userId = null)
        {
            var r = await Net.ThroneRoomAsync(userId);
            throneArranging = false;
            ShowRoom(r.room);
        }

        private void ShowRoom(LivingRoomInfo room)
        {
            if (this == null || OpenPanel != "adventure" || AdventureTab != "Throne" || room == null) return;
            throneRoom = room;
            var panel = AdventureFrame();
            PanelText(panel, room.mine ? "Your Throne Room" : $"{room.owner}'s Throne Room", 176, 44, UITheme.LabelSize).color = UIKit.Gold;
            Body(panel, $"{GameFlowNation(room.nation)} · Castle Lv.{room.castle} · Might {room.might:N0} · {room.respectsToday} respects today, {room.respectsTotal:N0} in all", 222, 40, true);
            if (throneArranging && room.mine) { DrawArrange(panel, room); return; }

            float top = 270;
            var heroes = room.heroes ?? new RoomHero[0];
            if (heroes.Length == 0) Body(panel, "No heroes yet.", top, 40, true);
            float cw = (1120 - 56 - 4 * 10) / 5f;
            for (int i = 0; i < heroes.Length && i < 5; i++)
            {
                var h = heroes[i];
                var card = UIKit.Box(panel, "RoomHero_" + h.id, Color.white);
                HudArt.Dress(card, HudArt.Frame);
                card.raycastTarget = false;
                float x = 28 + i * (cw + 10);
                UIKit.Anchor(card.rectTransform, new Vector2(0, 1), new Vector2(0, 1), new Vector2(x, -top - 250), new Vector2(x + cw, -top));
                var crest = HudArt.IconImage(card.transform, UITheme.CrestOf(h.nation), new Vector2(0, -50), 56, new Vector2(0.5f, 1));
                crest.raycastTarget = false;
                string stars = new string('★', Mathf.Clamp(h.stars, 1, 5));
                var t = UIKit.Label(card.transform, $"<b>{h.name}</b>\n{UITheme.GoldTag}{h.title}</color>\nLv.{h.level} {stars}{(h.awakened ? " · Awakened" : "")}\n<size=15><i>{h.quote}</i></size>", 17, UIKit.Parchment, TextAnchor.UpperCenter);
                t.supportRichText = true;
                UIKit.Stretch(t.rectTransform, 10, 84, 10, 8);
            }
            top += 266;
            PanelText(panel, "Relics on display", top, 36, UITheme.BodySize).color = UIKit.Gold;
            top += 38;
            var relics = room.relics ?? new RoomRelic[0];
            var sb = new StringBuilder();
            foreach (var rl in relics.Take(3)) sb.Append($"<b>{rl.name}</b> — {rl.story}\n");
            Body(panel, relics.Length == 0 ? "No relics yet. The Hall of Relics finds them." : sb.ToString(), top, 120, relics.Length == 0);
            top += 126;

            if (room.mine)
            {
                AdventureButton(panel, "ThroneArrange", "Arrange", () =>
                {
                    throneHeroes.Clear();
                    throneHeroes.AddRange((room.heroes ?? new RoomHero[0]).Select(h => h.id));
                    throneRelics.Clear();
                    throneRelics.AddRange((room.relics ?? new RoomRelic[0]).Select(r => r.id));
                    throneArranging = true;
                    ShowRoom(room);
                    return Task.CompletedTask;
                }, top, 28, 300, false);
                _ = ShowGuildmateRooms(panel, top);
            }
            else
            {
                var pay = AdventureButton(panel, "ThroneRespect", room.canRespect ? $"Pay respects (+{room.respectGold} Gold each)" : "Respects paid today", async () =>
                {
                    var r = await Net.ThroneRespectAsync(room.userId);
                    Toast(r.gold > 0 ? $"Respects paid. You and {room.owner} each get {r.gold} Gold." : "Respects paid.");
                    ShowRoom(r.room);
                }, top, 28, 480);
                pay.interactable &= room.canRespect;
                AdventureButton(panel, "ThroneHome", "My room", () => BuildThroneRoom(), top, 524, 260, false);
            }
        }

        // Guildmates come from the Field view (the server already lists them there).
        private async Task ShowGuildmateRooms(RectTransform panel, float top)
        {
            FieldMate[] mates;
            try { mates = (await Net.FieldViewAsync()).field.guildmates ?? new FieldMate[0]; }
            catch (Exception) { return; }
            if (this == null || OpenPanel != "adventure" || AdventureTab != "Throne" || panel == null) return;
            if (mates.Length == 0) { Body(panel, "Join a Guild to visit your Guildmates' throne rooms.", top + 96, 40, true); return; }
            PanelText(panel, "Visit a Guildmate", top + 92, 36, UITheme.BodySize).color = UIKit.Gold;
            for (int i = 0; i < mates.Length && i < 3; i++)
            {
                string uid = mates[i].userId;
                AdventureButton(panel, "ThroneVisit_" + uid, mates[i].name, () => BuildThroneRoom(uid), top + 132, 28 + i * 352, 340, false);
            }
        }

        private void DrawArrange(RectTransform panel, LivingRoomInfo room)
        {
            Body(panel, $"Tap to choose up to {room.heroSeats} heroes and {room.relicStands} relics, then save. Visitors see them in this order.", 270, 50, true);
            float top = 326;
            var all = room.allHeroes ?? new RoomChoice[0];
            for (int i = 0; i < all.Length && i < 15; i++)
            {
                var h = all[i];
                bool on = throneHeroes.Contains(h.id);
                string id = h.id;
                var b = UIKit.Button(panel, (on ? "✓ " : "") + h.name, () =>
                {
                    if (!throneHeroes.Remove(id) && throneHeroes.Count < room.heroSeats) throneHeroes.Add(id);
                    ShowRoom(room);
                }, on ? HudPrimary : HudButton, 18);
                b.gameObject.name = "ArrangeHero_" + id;
                DressNationButton(b, on);
                float x = 28 + (i % 5) * 212, y = top + (i / 5) * 62;
                UIKit.Anchor(b.GetComponent<RectTransform>(), new Vector2(0, 1), new Vector2(0, 1), new Vector2(x, -y - 54), new Vector2(x + 204, -y));
            }
            top += Mathf.CeilToInt(Mathf.Min(all.Length, 15) / 5f) * 62 + 14;
            var relics = room.allRelics ?? new RoomChoice[0];
            for (int i = 0; i < relics.Length && i < 10; i++)
            {
                var r = relics[i];
                bool on = throneRelics.Contains(r.id);
                string id = r.id;
                var b = UIKit.Button(panel, (on ? "✓ " : "") + r.name, () =>
                {
                    if (!throneRelics.Remove(id) && throneRelics.Count < room.relicStands) throneRelics.Add(id);
                    ShowRoom(room);
                }, on ? HudPrimary : HudButton, 18);
                b.gameObject.name = "ArrangeRelic_" + id;
                DressNationButton(b, on);
                float x = 28 + (i % 5) * 212, y = top + (i / 5) * 62;
                UIKit.Anchor(b.GetComponent<RectTransform>(), new Vector2(0, 1), new Vector2(0, 1), new Vector2(x, -y - 54), new Vector2(x + 204, -y));
            }
            if (relics.Length == 0) Body(panel, "No relics yet.", top, 40, true);
            AdventureButton(panel, "ArrangeSave", "Save", async () =>
            {
                var r = await Net.ThroneArrangeAsync(throneHeroes.ToArray(), throneRelics.ToArray());
                throneArranging = false;
                Toast("Your throne room is arranged.");
                ShowRoom(r.room);
            }, 720, 28, 300);
            AdventureButton(panel, "ArrangeCancel", "Cancel", () => { throneArranging = false; ShowRoom(room); return Task.CompletedTask; }, 720, 344, 240, false);
        }

        private static string GameFlowNation(string id) => NationName(id);

        // ------------------------------------------------------------------ 44 Adventure > Blitz

        private void ShowBlitz(BlitzInfo b)
        {
            if (this == null || OpenPanel != "adventure" || AdventureTab != "Blitz" || b == null) return;
            var panel = AdventureFrame();
            PanelText(panel, "Blitz Kingdom", 176, 44, UITheme.LabelSize).color = UIKit.Gold;
            long now = NowSec;
            string when = b.season == 0 ? "No season is scheduled yet."
                : b.live ? $"Season {b.season} is live · ends in {In(b.endAt)} · everything runs {b.speed}x faster"
                : now < b.startAt ? $"Season {b.season} starts in {In(b.startAt)}" : $"Season {b.season} has ended.";
            Body(panel, when + $"\nEveryone starts from the same small castle. Castle Lv.{b.minCastle} and up can join. Your main castle is not touched.", 222, 84);
            float top = 312;
            if (b.live)
            {
                var go = AdventureButton(panel, "BlitzEnter", b.joined ? "Enter the Blitz Kingdom" : "Join and enter", () => flow.EnterBlitz(), top, 28, 420);
                go.interactable &= b.canJoin || b.joined;
                if (!b.canJoin && !b.joined) Body(panel, $"Raise your Castle to Lv.{b.minCastle} to join.", top + 24, 40, true);
                else if (b.joined) Body(panel, b.myRank > 0 ? $"You are #{b.myRank} with {b.myMight:N0} Might." : "You have joined this season.", top + 24, 40);
                top += 96;
            }
            PanelText(panel, "Standings", top, 36, UITheme.BodySize).color = UIKit.Gold;
            top += 38;
            var rows = b.top ?? new BlitzRow[0];
            var sb = new StringBuilder();
            foreach (var r in rows.Take(5)) sb.Append($"{(r.mine ? UITheme.SuccessTag : "")}#{r.rank} {r.name} · {NationName(r.nation)} · {r.might:N0} Might{(r.mine ? "</color>" : "")}\n");
            Body(panel, rows.Length == 0 ? "Nobody has joined yet." : sb.ToString(), top, 150, rows.Length == 0);
            top += 156;
            var rewards = b.rewards ?? new BlitzReward[0];
            Body(panel, $"Rewards need {b.rewardMight:N0} Might in the Blitz castle: " + string.Join(" · ", rewards.Select(r => $"{r.name} {r.gems} Gems")), top, 60, true);
            top += 66;
            foreach (var d in (b.due ?? new BlitzDue[0]).Take(3))
            {
                bool ok = d.reward != null && d.reward.Present;
                int season = d.season;
                Body(panel, ok ? $"Season {d.season}: #{d.rank} with {d.might:N0} Might · {d.reward.name}, {d.reward.gems} Gems" : $"Season {d.season}: {d.might:N0} Might, below the reward line.", top + 20, 44, !ok);
                if (ok)
                    AdventureButton(panel, "BlitzClaim_" + d.season, "Claim", async () =>
                    {
                        var r = await Net.BlitzClaimAsync(season);
                        Toast($"Blitz reward: {r.claimed.name}, {r.claimed.gems} Gems and items.");
                        ShowBlitz(r.blitz);
                    }, top, 820, 240);
                top += 90;
            }
        }

        // Shown on the map HUD while the player is inside the Blitz Kingdom.
        private void BuildBlitzBanner()
        {
            if (!Net.InBlitz) return;
            var b = UIKit.Button(hud, $"Blitz Kingdom · ends in {In(Net.BlitzEndAt)} · back to main castle", () => flow.LeaveBlitz(), HudPrimary, UITheme.BodySize);
            b.gameObject.name = "BlitzBanner";
            DressNationButton(b, true);
            UIKit.Anchor(b.GetComponent<RectTransform>(), new Vector2(0.5f, 1), new Vector2(0.5f, 1), new Vector2(-330, -Safe - 160), new Vector2(330, -Safe - 96));
        }

        // ------------------------------------------------------------------ 45 Bag pickers

        private int bountyGold = 5000;

        public async Task ShowBountyPicker()
        {
            SignatureResponse s;
            try { s = await Net.SignatureItemsAsync(); } catch (Exception e) { Toast(CrownOfDynastiesClient.Describe(e)); return; }
            if (this == null) return;
            var c = s.choices ?? new SignatureChoices();
            int min = c.bountyMin > 0 ? c.bountyMin : 2000, max = c.bountyMax > 0 ? c.bountyMax : 50000;
            bountyGold = Mathf.Clamp(bountyGold, min, max);
            var panel = NewPanel("bounty_pick", "Bounty Warrant — on whom?", new Vector2(860, 680));
            PanelText(panel, $"Put Gold on a lord who raided you in the last 3 days. Whoever beats their castle first takes it. Choose {min:N0} to {max:N0} Gold.", 80, 70, 20).color = UIKit.Muted;
            PanelButton(panel, "−5,000", () => { bountyGold = Mathf.Max(min, bountyGold - 5000); _ = ShowBountyPicker(); }, 28, 500, 180, UIKit.PanelLight).gameObject.name = "BountyLess";
            PanelText(panel, $"<b>{bountyGold:N0} Gold</b>", 112, 40, 24).alignment = TextAnchor.UpperCenter;
            PanelButton(panel, "+5,000", () => { bountyGold = Mathf.Min(max, bountyGold + 5000); _ = ShowBountyPicker(); }, 652, 500, 180, UIKit.PanelLight).gameObject.name = "BountyMore";
            var raiders = c.raiders ?? new RecentRaider[0];
            if (raiders.Length == 0) PanelText(panel, "Nobody raided you in the last 3 days, or you already have a warrant out.", 240, 60, 20);
            for (int i = 0; i < raiders.Length && i < 4; i++)
            {
                string uid = raiders[i].userId;
                var b = PanelButton(panel, $"{raiders[i].name} · raided {LocalTime(raiders[i].at)}", () => _ = UseItemWith("item_bounty_warrant", "targetUserId", uid, "gold", bountyGold), 28, 400 - i * 86, 804, UIKit.PanelLight);
                b.gameObject.name = "Bounty_" + uid;
            }
            PanelButton(panel, "Back to Bag", BuildBagPanel, 28, 28, 300, UIKit.PanelLight);
        }

        // Two columns: nine nations do not fit one column.
        private void NationPicker(string panelName, string title, string note, string itemId)
        {
            var panel = NewPanel(panelName, title, new Vector2(860, 640));
            PanelText(panel, note, 80, 70, 20).color = UIKit.Muted;
            var nations = UITheme.NationIds.Where(n => Net.CurrentKingdom == null || n != Net.CurrentKingdom.nation).ToArray();
            for (int i = 0; i < nations.Length; i++)
            {
                string n = nations[i];
                var b = PanelButton(panel, NationName(n), () => _ = UseItemWith(itemId, "nation", n), 28 + (i % 2) * 412, 440 - (i / 2) * 86, 392, UIKit.PanelLight);
                b.gameObject.name = (itemId == "item_chameleon_banner" ? "Chameleon_" : "Charter_") + n;
            }
            PanelButton(panel, "Back to Bag", BuildBagPanel, 28, 28, 300, UIKit.PanelLight);
        }

        public void ShowChameleonPicker() => NationPicker("chameleon_pick", "Chameleon Banner — which flag?",
            "For 24 hours the map shows your castle under another Nation's banner. Guildmates still see the truth.", "item_chameleon_banner");

        public async Task ShowChoicePicker(string itemId)
        {
            SignatureResponse s;
            try { s = await Net.SignatureItemsAsync(); } catch (Exception e) { Toast(CrownOfDynastiesClient.Describe(e)); return; }
            if (this == null) return;
            var c = s.choices ?? new SignatureChoices();
            bool tailor = itemId == "item_tailor_token";
            var list = (tailor ? c.outfits : c.patterns) ?? new ItemChoice[0];
            var panel = NewPanel(tailor ? "tailor_pick" : "pattern_pick", tailor ? "Dynasty Tailor Token — which outfit?" : "Forge Pattern Voucher — which pattern?", new Vector2(860, 640));
            PanelText(panel, tailor ? "The outfit is yours to keep for every hero of the matching Nation." : "The pattern opens in your Forge for good.", 80, 50, 20).color = UIKit.Muted;
            if (list.Length == 0) PanelText(panel, tailor ? "You already own every outfit." : "Every pattern is already open.", 160, 40, 20);
            for (int i = 0; i < list.Length && i < 8; i++)
            {
                string id = list[i].id;
                var b = PanelButton(panel, list[i].name, () => _ = UseItemWith(itemId, tailor ? "cosmeticId" : "recipeId", id), 28 + (i % 2) * 412, 440 - (i / 2) * 86, 392, UIKit.PanelLight);
                b.gameObject.name = (tailor ? "Tailor_" : "Pattern_") + id;
            }
            PanelButton(panel, "Back to Bag", BuildBagPanel, 28, 28, 300, UIKit.PanelLight);
        }

        // ------------------------------------------------------------------ 45 Royal Marks (Royal Court)

        private float BuildRoyalMarks(RectTransform panel, RoyalCourtInfo c, float top)
        {
            var marks = c.marks ?? new RoyalMarkInfo[0];
            bool king = c.role == "king";
            PanelText(panel, "<b>Royal Marks</b> " + (marks.Length == 0 ? $"{UITheme.MutedTag}· none</color>" : ""), top, 30, 18).gameObject.name = "RoyalMarks";
            top += 32;
            foreach (var m in marks.Take(3))
            {
                float right = 0;
                string uid = m.userId;
                if (king) RowButton(panel, "Lift", () => _ = RoyalCall("royal_mark", "Mark lifted.", "userId", uid, "lift", true), top, ref right, 120, "RoyalLift_" + uid);
                RowText(panel, $"{m.name} · {m.markName} · {m.effect} · {In(m.until)} left", top, right + 20, 17);
                top += 46;
            }
            if (king)
            {
                float right = 0;
                RowButton(panel, "Mark a lord", ShowMarkPicker, top, ref right, 220, "RoyalMarkPick", UIKit.ButtonColor);
                RowText(panel, $"{UITheme.MutedTag}" + string.Join(" · ", (c.markKinds ?? new RoyalMarkKind[0]).Select(k => $"{k.name}: {k.effect}")) + "</color>", top, right + 20, 16);
                top += 52;
            }
            return top;
        }

        // The King picks from lords whose castles are on this Kingdom's map, strongest first.
        private void ShowMarkPicker()
        {
            var c = Court;
            if (c == null) return;
            var panel = NewPanel("mark_pick", "Royal Mark — which lord?", new Vector2(980, 760));
            var kinds = c.markKinds ?? new RoyalMarkKind[0];
            PanelText(panel, "A mark lasts 24 hours. A Pardon Decree lifts it at once. " + string.Join(" ", kinds.Select(k => $"{k.name}: {k.effect}.")), 80, 80, 19).color = UIKit.Muted;
            var lords = (Map != null && Map.Data != null ? Map.Data.castles ?? new MapCastle[0] : new MapCastle[0])
                .Where(x => !x.mine && !string.IsNullOrEmpty(x.ownerUserId)).OrderByDescending(x => x.might).Take(5).ToArray();
            if (lords.Length == 0) PanelText(panel, "No other castles are on your map view. Move the map and try again.", 180, 40, 20);
            float top = 176;
            foreach (var l in lords)
            {
                float right = 0;
                string uid = l.ownerUserId;
                foreach (var k in kinds.Reverse())
                {
                    string kind = k.id;
                    RowButton(panel, k.name, () => _ = RoyalCall("royal_mark", $"{k.name} set.", "userId", uid, "mark", kind), top, ref right, 200, $"Mark_{kind}_{uid}");
                }
                RowText(panel, $"{l.label} · Castle Lv.{l.level} · {l.might:N0} Might", top, right + 20, 18);
                top += 66;
            }
            PanelButton(panel, "Back", () => BuildRoyalCourt(), 28, 28, 260, UIKit.PanelLight);
        }
    }
}
