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
    // Package 54 — the living front.
    // - Turn: a gathering or hunting march still on its way can change course once, to a free tile
    //   of the same kind near where it is now (the march list's "Turn" button).
    // - Field > Front: the War Heat-Map of the last 24 hours, the latest clashes with a Go button,
    //   and your Champion Duel record. The duel itself is chosen on the attack panel.
    // The server decides every rule; one button sends one action.
    public partial class KingdomScreen
    {
        public RedirectOptionsResponse LastTurnOptions { get; private set; }
        private bool pvpDuel;
        private string frontView = "heat"; // package 55: "heat" or "spoils" (Gem Mines and Nemeses)
        private WarFrontResponse lastFront;

        // ------------------------------------------------------------------ turn a march

        public async Task ShowTurnPanel(string marchId)
        {
            RedirectOptionsResponse res = null;
            bool ok = await flow.Run(async () => { res = await Net.MarchRedirectOptionsAsync(marchId); });
            if (!ok || this == null) return;
            LastTurnOptions = res;
            var panel = NewPanel("turn", "Turn the march", new Vector2(980, 700));
            bool hunt = res.family == "monster";
            PanelText(panel, $"Your march is at X:{Mathf.RoundToInt(res.from.x)} Y:{Mathf.RoundToInt(res.from.y)}. It can turn once, to a free {(hunt ? "monster" : "Food or Timber tile")} within {res.range} units, " +
                "and walks on from where it is. The old tile is freed.", 70, 90, 22).color = UIKit.Muted;
            var list = res.options ?? new RedirectOption[0];
            if (list.Length == 0) PanelText(panel, hunt ? "No free monster close enough to turn to." : "No free tile close enough to turn to.", 190, 40);
            for (int i = 0; i < list.Length; i++)
            {
                var t = list[i];
                string what = hunt ? (t.win ? $"power {t.power:N0} · you win" : $"power {t.power:N0} · {UITheme.ErrorTag}too strong</color>") : $"{t.remaining:N0} {(t.kind == "food" ? "Food" : "Timber")}";
                var b = PanelButton(panel, $"{t.label} Lv.{t.level} · {what} · {t.distance} units · arrives in {KingdomMapMath.FormatDuration(t.travelSec)}", () => _ = TurnMarch(marchId, t), 0, 0, 924, UIKit.PanelLight);
                b.gameObject.name = "Turn_" + t.id;
                b.GetComponentInChildren<UnityEngine.UI.Text>().supportRichText = true;
                PlaceLeft(b, 190 + i * 62, 28, 924);
            }
        }

        public async Task<bool> TurnMarch(string marchId, MapTile tile)
        {
            string requestId = CrownOfDynastiesClient.NewRequestId();
            RedirectResponse res = null;
            bool ok = await flow.Run(async () => { res = await Net.MarchRedirectAsync(marchId, tile.id, requestId); });
            if (!ok || this == null) return false;
            ClosePanel();
            Toast($"The march turned from {res.from} to {tile.label} Lv.{tile.level}: arrives in {KingdomMapMath.FormatDuration(res.march.arriveAt - (long)Map.ServerNow)}.");
            await Refresh();
            return true;
        }

        // ------------------------------------------------------------------ Field > Front

        private async Task BuildFrontTab()
        {
            var r = await Net.WarFrontAsync();
            if (!FieldOpen("Front")) return;
            DrawFront(r);
        }

        private void DrawFront(WarFrontResponse f)
        {
            if (!FieldOpen("Front") || f == null) return;
            lastFront = f;
            var panel = FieldFrame();
            var rules = f.rules ?? new WarFrontRules();
            FrontViewButtons(panel, f);
            if (frontView == "spoils") { DrawSpoils(panel, f); return; }
            FrontText(panel, $"<b>War Heat-Map</b> · {f.clashes24h} clashes in the last {rules.hours} hours", 176, 40, false, 500).color = UIKit.Gold;
            Body(panel, "Every castle battle, ambush and Champion Duel marks the map for a day. Red squares on the map show where the fighting is.", 226, 60, true);

            float top = 284;
            var hot = f.hottest;
            if (hot != null && hot.Any)
            {
                FrontText(panel, $"<b>Hottest front</b> · X:{hot.x:0} Y:{hot.y:0} · {hot.ring} · {hot.count} clashes · {hot.distance} units from your castle", top + 10, 50);
                float hx = hot.x, hy = hot.y;
                FieldButton(panel, "FrontHottest", "Go", () => { GoTo(hx, hy); return Task.CompletedTask; }, top, 900, 160, true, 56);
            }
            else Body(panel, "The map is quiet: no battles in the last day.", top + 10, 44, true);
            top += 76;

            var feed = f.feed ?? new WarClash[0];
            if (feed.Length > 0) { PanelText(panel, "Latest clashes", top, 36, UITheme.BodySize).color = UIKit.Gold; top += 40; }
            for (int i = 0; i < feed.Length && i < 5; i++)
            {
                var c = feed[i];
                string tag = c.mine ? $"{UITheme.GoldTag}you</color> · " : "";
                FrontText(panel, $"{tag}{c.text} · {Ago(c.at)}", top + 8, 44, !c.mine);
                float cx = c.x, cy = c.y;
                FieldButton(panel, $"FrontGo_{i}", "Go", () => { GoTo(cx, cy); return Task.CompletedTask; }, top, 920, 140, false, 52);
                top += 58;
            }

            top = Mathf.Max(top + 12, 700);
            var d = f.duels ?? new DuelRecord();
            PanelText(panel, $"Champion Duel · won {d.won}, lost {d.lost}", top, 36, UITheme.BodySize).color = UIKit.Gold;
            Body(panel, $"Tick Duel on the attack panel to send your lead hero ahead. The two heroes fight before the battle: the winner's side gains {rules.duelPercent}%. " +
                $"If you lose, the defense gains it. A march on its way can turn once, to a tile within {rules.redirectRange} units (Turn in the march list).", top + 40, 90, true);
        }

        // Text that leaves room for the Go button on the right.
        private Text FrontText(RectTransform panel, string text, float top, float height, bool muted = false, float right = 200)
        {
            var t = PanelText(panel, text, top, height, UITheme.BodySize);
            t.rectTransform.offsetMax = new Vector2(-right, t.rectTransform.offsetMax.y);
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.supportRichText = true;
            if (muted) t.color = UIKit.Muted;
            return t;
        }

        // ------------------------------------------------------------------ package 55: Gem Mines, Nemeses, Gather Orders

        private void FrontViewButtons(RectTransform panel, WarFrontResponse f)
        {
            int open = (f.mines ?? new GemMineView[0]).Count(m => m.open || m.canCollect);
            int foes = (f.nemeses ?? new NemesisView[0]).Length;
            var heat = FieldButton(panel, "FrontHeat", "Heat map", () => { frontView = "heat"; DrawFront(lastFront); return Task.CompletedTask; }, 168, 640, 200, frontView == "heat", 52);
            heat.interactable = true;
            var spoils = FieldButton(panel, "FrontSpoils", $"Mines {open} · Foes {foes}", () => { frontView = "spoils"; DrawFront(lastFront); return Task.CompletedTask; }, 168, 850, 242, frontView == "spoils", 52);
            spoils.interactable = true;
        }

        private void DrawSpoils(RectTransform panel, WarFrontResponse f)
        {
            var rules = f.rules ?? new WarFrontRules();
            var mr = rules.mine ?? new GemMineRules();
            FrontText(panel, "<b>Battlefield Gem Mines</b>", 176, 40, false, 500).color = UIKit.Gold;
            Body(panel, $"The {Ordinal(mr.clashes)} clash in one area within a day opens a Gem Mine there for {mr.hours} hours. Strike it from your castle ({mr.strikes} strikes, 10% of the troops sent are wounded). " +
                $"The holder earns 1 Gem every {mr.gemMinutes} minutes (up to {mr.gemCap}); whoever holds it at the end gets {mr.finalGems} more. Collect when it closes.", 230, 100, true);
            float top = 340;
            int inf = StrikeInfantry(RushStrikeCap);
            var mines = f.mines ?? new GemMineView[0];
            if (mines.Length == 0) { Body(panel, "No mine is open. Mines appear where the War Heat-Map is hottest.", top + 6, 44, true); top += 56; }
            for (int i = 0; i < mines.Length && i < 3; i++)
            {
                var g = mines[i];
                string id = g.id;
                float gx = g.x, gy = g.y;
                string holder = g.mineHeld ? $"{UITheme.SuccessTag}you hold it</color>" : string.IsNullOrEmpty(g.holderName) ? "unclaimed" : $"held by {(string.IsNullOrEmpty(g.holderTag) ? "" : $"[{g.holderTag}] ")}{g.holderName}";
                string line = g.open
                    ? $"X:{g.x:0} Y:{g.y:0} · {holder} · guard {g.guard:N0} · closes in {In(g.endsAt)} · strikes left {g.strikesLeft} · you: {g.myGems} Gems"
                    : $"X:{g.x:0} Y:{g.y:0} · closed{(string.IsNullOrEmpty(g.finalName) ? "" : $", last held by {g.finalName}")} · you earned {g.myGems} Gems";
                FrontText(panel, line, top + 4, 60, false, 420);
                if (g.open)
                {
                    var strike = FieldButton(panel, $"MineStrike_{i}", $"Strike ({inf:N0})", async () =>
                    {
                        var res = await Net.GemMineStrikeAsync(id, inf);
                        Toast(res.result.taken ? $"You took the Gem Mine{(string.IsNullOrEmpty(res.result.from) ? "" : $" from {res.result.from}")}. Hold it to earn Gems." : $"Your {res.result.power:N0} power did not beat the guard of {res.result.guard:N0}.");
                        await BuildFrontTab();
                    }, top, 700, 220, true, 60);
                    strike.interactable &= inf > 0 && g.strikesLeft > 0 && !g.mineHeld;
                }
                else
                {
                    var collect = FieldButton(panel, $"MineCollect_{i}", $"Collect {g.myGems}", async () =>
                    {
                        var res = await Net.GemMineCollectAsync(id);
                        Toast($"Collected {res.result.gems} Gems for {res.result.minutes} minutes{(res.result.final ? ", with the last holder's bonus" : "")}.");
                        await BuildFrontTab();
                    }, top, 700, 220, true, 60);
                    collect.interactable &= g.canCollect;
                }
                FieldButton(panel, $"MineGo_{i}", "Go", () => { GoTo(gx, gy); return Task.CompletedTask; }, top, 930, 140, false, 60);
                top += 74;
            }

            top = Mathf.Max(top + 10, 580);
            FrontText(panel, $"<b>Nemeses</b> · vengeance served {f.vengeanceServed}", top, 40, false, 500).color = UIKit.Gold;
            Body(panel, $"A lord who attacks your castle {rules.nemesisHits} times within {rules.nemesisHours} hours becomes your Nemesis. Your attack on a Nemesis gains {rules.vengeancePercent}%, and a win settles the score.", top + 40, 70, true);
            top += 116;
            var foes = f.nemeses ?? new NemesisView[0];
            if (foes.Length == 0) Body(panel, "No Nemesis. Nobody has attacked you twice lately.", top + 6, 44, true);
            for (int i = 0; i < foes.Length && i < 2; i++)
            {
                var n = foes[i];
                float nx = n.x, ny = n.y;
                FrontText(panel, $"<b>{n.name}</b> · attacked you {n.hits} times · castle X:{n.x:0} Y:{n.y:0} · Nemesis for {In(n.until)} more", top + 4, 52);
                FieldButton(panel, $"NemesisGo_{i}", "Go", () => { GoTo(nx, ny); return Task.CompletedTask; }, top, 920, 140, true, 56);
                top += 64;
            }
        }

        private static string Ordinal(int n) => n == 1 ? "first" : n == 2 ? "second" : n == 3 ? "third" : $"{n}th";

        // A gathering march goes out again (up to 5 times) when it gets home.
        public async Task<bool> RepeatMarch(string marchId)
        {
            GatherOrdersResponse res = null;
            bool ok = await flow.Run(async () => { res = await Net.GatherOrderAsync(marchId, 5); });
            if (!ok || this == null) return false;
            var r = res.rules ?? new GatherOrderRules();
            Toast($"Repeat order set: this march goes out again up to {res.order.runsLeft} times, to the same tile or the nearest free one within {r.searchRange}. It keeps going while you are away (up to {r.backdateHours} hours).");
            await Refresh();
            return true;
        }

        public async Task<bool> StopGatherOrder(string marchId)
        {
            GatherOrdersResponse res = null;
            bool ok = await flow.Run(async () =>
            {
                var list = await Net.GatherOrdersAsync();
                var o = (list.orders ?? new GatherOrderView[0]).FirstOrDefault(x => x.marchId == marchId);
                if (o != null) res = await Net.GatherOrderCancelAsync(o.id);
            });
            if (!ok || this == null) return false;
            Toast(res != null ? "Repeat order stopped. The march still comes home with its load." : "This march has no repeat order now.");
            await Refresh();
            return true;
        }

        private void GoTo(float x, float y)
        {
            ClosePanel();
            Map.FocusOn(new Vector2(x, y), Mathf.Max(Map.Cam.Zoom, 0.6f));
            _ = Refresh();
        }
    }
}
