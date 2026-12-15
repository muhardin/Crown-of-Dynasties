using System;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;

namespace CrownOfDynasties.Map
{
    // Package 53 — Field > Camp: hide troops in a forest near the castle to ambush attacks on their
    // way in (stronger at night), and raise a banner over the castle for everyone on the map.
    // The server decides every rule; one button sends one action.
    public partial class KingdomScreen
    {
        private static readonly (string id, string text)[] CastleBanners =
        {
            ("recruiting", "Recruiting!"), ("peace", "Peace, please"), ("war", "Ready for war"),
            ("trade", "Open to trade"), ("hunting", "Out hunting"), ("celebrate", "Celebrating!")
        };
        private string myBanner = "";

        private async Task BuildCampTab()
        {
            var r = await Net.AmbushViewAsync();
            if (!FieldOpen("Camp")) return;
            DrawCamp(r.ambush);
        }

        public static string BannerText(string id) => CastleBanners.FirstOrDefault(b => b.id == id).text ?? "";

        private MarchTroops CampShare(float share)
        {
            var k = Net.CurrentKingdom;
            if (k == null || k.troops == null) return new MarchTroops();
            return new MarchTroops { infantry = Mathf.FloorToInt(k.troops.infantry * share), ranged = Mathf.FloorToInt(k.troops.ranged * share), cavalry = Mathf.FloorToInt(k.troops.cavalry * share) };
        }

        private void DrawCamp(AmbushView a)
        {
            if (!FieldOpen("Camp") || a == null) return;
            var panel = FieldFrame();
            var day = a.daylight ?? new DaylightView();
            var rules = a.rules ?? new AmbushRules();
            PanelText(panel, $"Ambush Camp · {(day.night ? "Night" : "Day")} until {ClockAt(day.changesAt)}", 176, 40, UITheme.BodySize).color = UIKit.Gold;
            Body(panel, $"Hide troops in a forest within {rules.range} of your castle for {rules.hours} hours. An attack whose route passes within {rules.radius} of the camp is struck before your gate " +
                $"and loses up to {rules.capPercent}% of its power by day, {rules.nightCapPercent}% at night (night ambushes hit 50% harder). The attacker does not see it coming. After {rules.strikes} ambushes the camp goes home.", 214, 84, true);

            float top = 304;
            var camp = a.camp;
            if (camp != null && camp.Active)
            {
                var t = camp.troops ?? new MarchTroops();
                string hits = camp.struck != null && camp.struck.Length > 0 ? " · last: " + string.Join(", ", camp.struck.Select(s => $"{s.from} −{s.cut:N0}")) : "";
                Body(panel, $"<b>Your camp at ({camp.x:0},{camp.y:0})</b> · {t.infantry + t.ranged + t.cavalry:N0} troops, {camp.power:N0} power · {camp.strikesLeft} ambushes left · ends in {In(camp.until)}{hits}", top + 10, 70);
                FieldButton(panel, "AmbushHome", "Call home", async () =>
                {
                    var res = await Net.AmbushDismissAsync();
                    Toast("Your camp is back in the castle.");
                    DrawCamp(res.ambush);
                }, top, 740, 220, false, 56);
                top += 90;
            }
            else
            {
                var spots = a.forestSpots ?? new ForestSpot[0];
                var k = Net.CurrentKingdom;
                if (spots.Length == 0) Body(panel, "No forest near your castle to hide in.", top + 10, 44, true);
                foreach (var s in spots.Take(5))
                {
                    float d = k != null && k.coords != null ? Vector2.Distance(new Vector2(s.x, s.y), new Vector2(k.coords.x, k.coords.y)) : 0;
                    Body(panel, $"Forest at ({s.x:0},{s.y:0}) · {d:0} from your castle", top + 10, 44);
                    foreach (var (label, share, left) in new[] { ("Camp 25%", 0.25f, 560f), ("Camp 50%", 0.5f, 760f) })
                    {
                        var troops = CampShare(share);
                        float sx = s.x, sy = s.y;
                        var b = FieldButton(panel, $"Camp_{s.x:0}_{s.y:0}_{share * 100:0}", label, async () =>
                        {
                            var res = await Net.AmbushCampAsync(sx, sy, troops.infantry, troops.ranged, troops.cavalry);
                            Toast($"{troops.infantry + troops.ranged + troops.cavalry:N0} troops are hiding in the forest.");
                            DrawCamp(res.ambush);
                        }, top, left, 180, share < 0.5f, 52);
                        b.interactable &= troops.infantry + troops.ranged + troops.cavalry >= rules.minTroops;
                    }
                    top += 58;
                }
            }

            top = Mathf.Max(top + 16, 620);
            PanelText(panel, "Castle banner · shown over your castle for 12 hours", top, 40, UITheme.BodySize).color = UIKit.Gold;
            top += 42;
            bool inGuild = Net.CurrentKingdom != null && !string.IsNullOrEmpty(Net.CurrentKingdom.guildId);
            for (int i = 0; i <= CastleBanners.Length; i++)
            {
                bool lower = i == CastleBanners.Length;
                string id = lower ? "" : CastleBanners[i].id;
                string text = lower ? "Lower banner" : CastleBanners[i].text;
                float x = 28 + (i % 4) * 262;
                float y = top + (i / 4) * 62;
                var b = FieldButton(panel, "Banner_" + (lower ? "none" : id), text, async () =>
                {
                    var res = await Net.CastleBannerAsync(id);
                    myBanner = res.banner != null && !string.IsNullOrEmpty(res.banner.kind) ? res.banner.kind : "";
                    Toast(string.IsNullOrEmpty(myBanner) ? "Banner lowered." : $"\"{BannerText(myBanner)}\" flies over your castle for 12 hours.");
                    DrawCamp(a);
                }, y, x, 250, !lower && id == myBanner, 54);
                if (id == "recruiting") b.interactable &= inGuild;
            }
        }
    }
}
