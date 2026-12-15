using System;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Package 61: KvK "Clash of Realms" in the war front: today's preparation theme and a 2-side preparation
    // bar, the War Buff, the Cross-Realm Teleport (and Go home), and the MVP titles when the battle ends.
    public partial class KingdomScreen
    {
        [Serializable] private class KvkTeleportResponse : FtueResponse { public bool already; }

        public async Task<bool> KvkTeleport(bool home)
        {
            try
            {
                if (home) await Net.LiveOpsAsync<KvkTeleportResponse>("kvk_teleport", "home", true);
                else await Net.LiveOpsAsync<KvkTeleportResponse>("kvk_teleport");
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Toast(home ? "Your castle is home." : "Your castle stands in the rival Kingdom. Marches to the forts take half the time.");
            await ShowFront("kvk");
            return true;
        }

        private float BuildKvkClash(RectTransform panel, FrontInfo f, bool joined, float top)
        {
            var c = f.clash;
            var sides = f.sides ?? new FrontSideInfo[0];
            if (f.phase == "preparation" && sides.Length == 2)
            {
                // The preparation tug of war: each side's share of the points.
                var bar = UIKit.Box(panel, "KvkPrepBar", new Color(0f, 0f, 0f, 0.35f));
                var rt = bar.rectTransform;
                rt.anchorMin = new Vector2(0, 1); rt.anchorMax = new Vector2(1, 1); rt.pivot = new Vector2(0.5f, 1);
                rt.offsetMin = new Vector2(28, -top - 22); rt.offsetMax = new Vector2(-28, -top);
                float total = Mathf.Max(1, sides[0].prep + sides[1].prep);
                float w = sides[0].prep + sides[1].prep > 0 ? sides[0].prep / total : 0.5f;
                for (int i = 0; i < 2; i++)
                {
                    var seg = UIKit.Box(bar.transform, "Prep_" + i, ScoreColors[i]);
                    var srt = seg.rectTransform;
                    srt.anchorMin = new Vector2(i == 0 ? 0 : w, 0); srt.anchorMax = new Vector2(i == 0 ? w : 1, 1); srt.offsetMin = srt.offsetMax = Vector2.zero;
                    var t = UIKit.Label(seg.transform, $"{(sides[i].mine ? "<b>" : "")}{sides[i].name} {sides[i].prep:N0}{(sides[i].mine ? "</b>" : "")}", 13, Color.white);
                    UIKit.Stretch(t.rectTransform, 4, 0, 4, 0);
                }
                top += 30;
            }
            string theme = c.theme != null && !string.IsNullOrEmpty(c.theme.name) ? $"Today's theme: <b>{c.theme.name}</b> (those timers score double)" : "";
            string buff = string.IsNullOrEmpty(c.warBuff) ? "" : $"{UITheme.GoldTag}{c.warBuff} carries the War Buff (+{c.warBuffPercent}%)</color>";
            string invaders = f.phase == "battle" && c.invaders > 0 ? $"{UITheme.ErrorTag}{c.invaders} castle{(c.invaders > 1 ? "s" : "")} teleported in</color>" : "";
            string line = string.Join(" · ", new[] { theme, buff, invaders }.Where(x => !string.IsNullOrEmpty(x)));
            float right = 0;
            if (joined && f.phase == "battle")
                RowButton(panel, c.teleported ? "Go home" : "Teleport", () => _ = KvkTeleport(c.teleported), top, ref right, 180, "KvkTeleport", c.teleported ? UIKit.PanelLight : UIKit.ButtonColor);
            if (!string.IsNullOrEmpty(line) || right > 0)
            {
                RowText(panel, string.IsNullOrEmpty(line) ? $"{UITheme.MutedTag}Teleport your castle to the rival Kingdom: half the march to the forts.</color>" : line, top, right + 20, 17).gameObject.name = "KvkClash";
                top += 46;
            }
            if (c.mvps != null && c.mvps.Length > 0)
            {
                PanelText(panel, "MVP (14 days): " + string.Join(" · ", c.mvps.Select(m => $"{UITheme.GoldTag}{m.title}</color> {m.name} ({m.value})")), top, 30, 17).gameObject.name = "KvkMvps";
                top += 36;
            }
            return top;
        }
    }
}
