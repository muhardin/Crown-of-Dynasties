using System.Collections;
using System.Linq;
using CrownOfDynasties.Core;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Package 58: the live battle HUD opened from crossed swords on the map, and the
    // border timelapse in the Kingdom Monument (ten seconds across the stored days).
    public partial class KingdomScreen
    {
        private Coroutine clashAnim;
        private Coroutine timelapseAnim;

        public void ShowClash(LiveClash c)
        {
            if (c == null) return;
            var panel = NewPanel("clash", "Battle on the map", new Vector2(1000, 620));
            panel.anchoredPosition = new Vector2(80, 40);
            string ago = LocalTime(c.at);
            PanelText(panel, $"<b>{c.attacker}</b> attacked <b>{c.defender}</b> at {ago}", 80, 40, 24).gameObject.name = "ClashTitle";
            var atkFill = ClashBar(panel, "Attacker", c.attacker, c.attackerHero, c.attackerNation, c.attackPower, 150);
            var defFill = ClashBar(panel, "Defender", c.defender, c.defenderHero, c.defenderNation, c.defensePower, 320);
            string outcome = c.winner == "attacker" ? $"{c.attacker} won the battle." : $"{c.defender} held the castle.";
            var result = PanelText(panel, "", 500, 40, 24);
            result.gameObject.name = "ClashResult";
            if (clashAnim != null) StopCoroutine(clashAnim);
            clashAnim = StartCoroutine(AnimateClash(atkFill, defFill, c.attackerLossPercent, c.defenderLossPercent, result, outcome));
        }

        private Image ClashBar(RectTransform panel, string side, string name, string hero, string nation, long power, float top)
        {
            string heroText = string.IsNullOrEmpty(hero) ? "" : $" · led by {hero}";
            string nationText = string.IsNullOrEmpty(nation) ? "" : $" · {CounterPractice.Title(nation)}";
            PanelText(panel, $"{side}: <b>{name}</b>{heroText}{nationText} · Power {power:N0}", top, 36, 21).gameObject.name = "Clash" + side;
            var back = UIKit.Box(panel, side + "Bar", new Color(0.12f, 0.08f, 0.06f, 0.9f));
            UIKit.Anchor(back.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(28, -top - 100), new Vector2(-28, -top - 50));
            var fill = UIKit.Box(back.transform, side + "Fill", KingdomMapView.NationColor(nation));
            var rt = fill.rectTransform;
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = Vector2.one;
            rt.offsetMin = rt.offsetMax = Vector2.zero;
            return fill;
        }

        // The bars drain over two seconds to the share of troops each side lost.
        private IEnumerator AnimateClash(Image atk, Image def, int atkLoss, int defLoss, Text result, string outcome)
        {
            const float duration = 2f;
            for (float t = 0; t <= duration; t += Time.deltaTime)
            {
                if (atk == null || def == null) yield break;
                float k = Mathf.SmoothStep(0, 1, t / duration);
                atk.rectTransform.anchorMax = new Vector2(1f - k * atkLoss / 100f, 1f);
                def.rectTransform.anchorMax = new Vector2(1f - k * defLoss / 100f, 1f);
                yield return null;
            }
            if (result != null) result.text = $"{outcome} Attacker lost {atkLoss}% of the troops, the defender {defLoss}%.";
        }

        public void ShowBorderTimelapse()
        {
            var tl = Chronicle != null ? Chronicle.timelapse : null;
            var frames = tl != null && tl.frames != null ? tl.frames : new TimelapseFrame[0];
            var panel = NewPanel("timelapse", "Border timelapse", new Vector2(1000, 900));
            panel.anchoredPosition = new Vector2(80, 30);
            if (frames.Length == 0)
            {
                PanelText(panel, $"{UITheme.MutedTag}No Guild holds territory yet. Borders appear once a Guild has two castles close together.</color>", 80, 60, 22);
                return;
            }
            var day = PanelText(panel, "", 80, 36, 24);
            day.gameObject.name = "TimelapseDay";
            var board = UIKit.Box(panel, "TimelapseMap", new Color(0.1f, 0.14f, 0.12f, 0.95f));
            UIKit.Anchor(board.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(28, -880), new Vector2(-28, -130));
            if (timelapseAnim != null) StopCoroutine(timelapseAnim);
            timelapseAnim = StartCoroutine(PlayTimelapse(board.rectTransform, day, frames, tl.size));
        }

        // Ten seconds across all frames, then it stays on today.
        private IEnumerator PlayTimelapse(RectTransform board, Text dayLabel, TimelapseFrame[] frames, float size)
        {
            var all = frames.SelectMany(f => f.cells ?? new TimelapseCell[0]).ToArray();
            float minX = all.Length > 0 ? all.Min(c => c.x) : 0, minY = all.Length > 0 ? all.Min(c => c.y) : 0;
            float maxX = all.Length > 0 ? all.Max(c => c.x) + size : size, maxY = all.Length > 0 ? all.Max(c => c.y) + size : size;
            float span = Mathf.Max(maxX - minX, maxY - minY, size);
            float step = 10f / frames.Length;
            for (int i = 0; i < frames.Length; i++)
            {
                if (board == null) yield break;
                UIKit.Clear(board);
                Vector2 area = board.rect.size;
                float px = Mathf.Min(area.x, area.y) / span;
                foreach (var c in frames[i].cells ?? new TimelapseCell[0])
                {
                    var col = KingdomMapView.NationColor(c.nation);
                    var sq = UIKit.Box(board, "Cell", new Color(col.r, col.g, col.b, 0.7f));
                    var rt = sq.rectTransform;
                    rt.anchorMin = rt.anchorMax = rt.pivot = Vector2.zero;
                    rt.anchoredPosition = new Vector2(c.x - minX, c.y - minY) * px;
                    rt.sizeDelta = new Vector2(size * px - 2, size * px - 2);
                    var tag = UIKit.Label(sq.transform, $"[{c.tag}]", 16, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
                    UIKit.Stretch(tag.rectTransform);
                }
                if (dayLabel != null) dayLabel.text = $"<b>{System.DateTimeOffset.FromUnixTimeSeconds(frames[i].at).ToLocalTime():d MMM}</b> · {(frames[i].cells ?? new TimelapseCell[0]).Length} territories ({i + 1} of {frames.Length})";
                yield return new WaitForSeconds(step);
            }
        }
    }
}
