using System;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Core;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;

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
            var panel = FieldFrame();
            var rules = f.rules ?? new WarFrontRules();
            PanelText(panel, $"War Heat-Map · {f.clashes24h} clashes in the last {rules.hours} hours", 176, 40, UITheme.BodySize).color = UIKit.Gold;
            Body(panel, "Every castle battle, ambush and Champion Duel marks the map for a day. Red squares on the map show where the fighting is.", 214, 60, true);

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
        private void FrontText(RectTransform panel, string text, float top, float height, bool muted = false)
        {
            var t = PanelText(panel, text, top, height, UITheme.BodySize);
            t.rectTransform.offsetMax = new Vector2(-200, t.rectTransform.offsetMax.y);
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            if (muted) t.color = UIKit.Muted;
        }

        private void GoTo(float x, float y)
        {
            ClosePanel();
            Map.FocusOn(new Vector2(x, y), Mathf.Max(Map.Cam.Zoom, 0.6f));
            _ = Refresh();
        }
    }
}
