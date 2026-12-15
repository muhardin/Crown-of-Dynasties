using System;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;

namespace CrownOfDynasties.Map
{
    // Package 52 — Field > Events (map events, not the Event Hub): the Gold Rush meteor (strike it, hold it, collect the Gold when it
    // burns out), the Wandering Merchant's four offers, and the 24-hour weather forecast at your castle.
    // The server decides every rule; one button sends one action.
    public partial class KingdomScreen
    {
        private const int RushStrikeCap = 40000;

        private async Task BuildMapEventsTab()
        {
            var r = await Net.MapEventsAsync();
            if (!FieldOpen("Events")) return;
            DrawMapEvents(r.events);
        }

        private static string ClockAt(long unix) => DateTimeOffset.FromUnixTimeSeconds(unix).ToLocalTime().ToString("HH:mm");

        private static string WeatherWord(string kind) => kind == "fog" ? "Fog" : kind == "monsoon" ? "Monsoon rain" : "Clear";

        // "Clear until 14:00 · Monsoon rain (horn) until 16:00 · …" for the next 24 hours.
        public static string ForecastLine(ForecastSpan[] spans)
        {
            if (spans == null || spans.Length == 0) return "";
            return string.Join(" · ", spans.Select(s => $"{WeatherWord(s.kind)}{(s.horn ? " (horn)" : "")} until {ClockAt(s.until)}"));
        }

        private void DrawMapEvents(MapEventsView e)
        {
            if (!FieldOpen("Events") || e == null) return;
            var panel = FieldFrame();
            var k = Net.CurrentKingdom;
            int inf = StrikeInfantry(RushStrikeCap);
            Action<MapEventsResponse> redraw = res => DrawMapEvents(res.events);

            // Gold Rush
            var rush = e.rush ?? new RushView();
            PanelText(panel, $"Gold Rush · meteor at ({rush.x:0},{rush.y:0})", 176, 40, UITheme.BodySize).color = UIKit.Gold;
            string holder = rush.holder != null && rush.holder.Held
                ? (rush.holder.mine ? $"{UITheme.SuccessTag}You hold it</color>" : $"Held by {(string.IsNullOrEmpty(rush.holder.tag) ? "" : $"[{rush.holder.tag}] ")}{rush.holder.name}")
                : "Nobody holds it yet";
            string bonus = rush.finalBonus != null ? $" The last holder also gets {rush.finalBonus.gold:N0} Gold and {rush.finalBonus.speedups60m} Speedups (60m)." : "";
            string rushText = rush.active
                ? $"{holder} · guard {rush.guard:N0} power · burns out in {In(rush.until)} · your strikes left: {rush.strikesLeft}. " +
                  $"Holding it earns {rush.goldPerMinute:N0} Gold a minute (you: {rush.heldMinutes} min).{bonus}"
                : $"No meteor is burning. The next one falls in {In(rush.nextAt)}." + (string.IsNullOrEmpty(rush.lastHolder) ? "" : $" The last one ended with {rush.lastHolder}.");
            Body(panel, rushText, 214, 84, !rush.active);
            var strike = FieldButton(panel, "RushStrike", $"Strike ({inf:N0})", async () =>
            {
                var res = await Net.GoldRushStrikeAsync(inf);
                Toast(res.result.taken ? "You took the meteor. Hold it to earn Gold." : $"Your {res.result.power:N0} power did not beat the guard of {res.result.guard:N0}.");
                redraw(res);
            }, 304, 28, 300, true, 60);
            strike.interactable &= rush.active && inf > 0 && rush.strikesLeft > 0 && !(rush.holder != null && rush.holder.mine);
            var c = rush.toCollect ?? new RushCollect();
            var collect = FieldButton(panel, "RushCollect", c.Any ? $"Collect {c.gold:N0} Gold" : "Nothing to collect", async () =>
            {
                var res = await Net.GoldRushCollectAsync();
                Toast($"Collected {res.result.gold:N0} Gold for {res.result.minutes} minutes" + (res.result.final ? " and the last holder's Speedups." : "."));
                redraw(res);
            }, 304, 340, 300, false, 60);
            collect.interactable &= c.Any;

            // Wandering Merchant
            var m = e.merchant ?? new MerchantView();
            PanelText(panel, m.open ? $"Wandering Merchant · camped at ({m.x:0},{m.y:0})" : "Wandering Merchant", 390, 40, UITheme.BodySize).color = UIKit.Gold;
            Body(panel, m.open ? $"Leaves in {In(m.until)}. Each offer once per visit, paid in Gold." : $"The merchant is on the road. Next visit in {In(m.nextAt)}.", 428, 44, !m.open);
            float top = 478;
            foreach (var o in m.offers ?? new MerchantOfferView[0])
            {
                Body(panel, $"<b>{o.name}</b> · {o.gold:N0} Gold" + (o.bought ? $" · {UITheme.MutedTag}bought</color>" : ""), top + 10, 44);
                string id = o.id;
                var b = FieldButton(panel, "Merchant_" + o.id, o.bought ? "Bought" : "Buy", async () =>
                {
                    var res = await Net.MerchantBuyAsync(id);
                    Toast($"Bought {o.name}.");
                    redraw(res);
                }, top, 740, 220, !o.bought, 56);
                b.interactable &= !o.bought && k != null && k.resources != null && k.resources.gold >= o.gold;
                top += 64;
            }

            // Forecast
            var f = e.forecast;
            if (f != null && f.spans != null && f.spans.Length > 0)
            {
                PanelText(panel, "Weather for the next 24 hours at your castle", Mathf.Max(top + 16, 750), 40, UITheme.BodySize).color = UIKit.Gold;
                Body(panel, ForecastLine(f.spans), Mathf.Max(top + 56, 790), 80, true);
            }
        }
    }
}
