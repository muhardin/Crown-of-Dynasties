using System.Collections.Generic;
using System.Text.RegularExpressions;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.UI
{
    // Brings a page built from rows of text and buttons up to the phone sizes of design §22.2:
    // text at least 24 px, buttons at least 96 px tall. Rows are then spaced out again in the same
    // order, side-by-side parts stay side by side, and a page that no longer fits scrolls.
    // Runs once, in the frame the page was built. Parts anchored to the bottom stay as a footer.
    public sealed class PhonePage : MonoBehaviour
    {
        public const int MinText = 24;
        public const float MinButton = 96;
        private const float MaxPanelHeight = 980;
        private const float Side = 28;

        public string Key = "";      // pages with the same key keep their scroll position when rebuilt
        public bool CanGrow = true;  // the panel itself may grow taller before it has to scroll
        public Transform[] Skip = new Transform[0];
        public bool Cards = false;   // boxes holding text and buttons of their own grow with them

        private static readonly Regex SmallSize = new Regex(@"<size=(\d+)>");
        private static string lastKey;
        private static float lastScroll;
        private ScrollRect scroll;
        private bool done;

        private sealed class Part
        {
            public RectTransform rt;
            public Text text;
            public Button button;
            public bool field;
            public float oldTop, oldBottom, oldLeft, oldRight; // measured from the anchored edge and the left
            public float left, right, top, height;
            public Part holder;                                  // a box this part sits on; they move together
            public bool Sized => button != null || text != null || field;
            public float OldCentre => (oldTop + oldBottom) / 2;
        }

        private void LateUpdate()
        {
            if (!done) { done = true; Fit(); }
            if (scroll != null) lastScroll = scroll.content.anchoredPosition.y;
        }

        private void Fit()
        {
            var panel = (RectTransform)transform;
            float width = panel.rect.width;
            var head = new List<Part>();
            var foot = new List<Part>();
            for (int i = 0; i < panel.childCount; i++)
            {
                var rt = panel.GetChild(i) as RectTransform;
                if (rt == null || !rt.gameObject.activeSelf || System.Array.IndexOf(Skip, rt) >= 0) continue;
                bool top = rt.anchorMin.y == 1 && rt.anchorMax.y == 1;
                bool bottom = rt.anchorMin.y == 0 && rt.anchorMax.y == 0;
                if (top || bottom) (top ? head : foot).Add(Measure(rt, panel, top));
            }
            if (Cards)
                foreach (var p in head)
                    if (!p.Sized && HasText(p.rt)) p.height = FitCard(p.rt);
            float footHeight = foot.Count > 0 ? Arrange(foot, width, false) : 0;
            if (head.Count == 0) return;
            float start = Arrange(head, width, true, out float end);

            float bottomEdge = foot.Count > 0 ? footHeight + 24 : 28;
            float height = panel.rect.height;
            if (CanGrow && end + bottomEdge > height)
            {
                height = Mathf.Min(MaxPanelHeight, end + bottomEdge);
                panel.sizeDelta = new Vector2(panel.sizeDelta.x, height);
                // Keep the taller panel on the 1080 px screen.
                float room = Mathf.Max(0, (1080 - height) / 2 - 30);
                panel.anchoredPosition = new Vector2(panel.anchoredPosition.x, Mathf.Clamp(panel.anchoredPosition.y, -room, room));
            }
            if (end + bottomEdge > height + 1) MakeScroll(panel, head, Mathf.Max(0, start - 8), bottomEdge, end);
        }

        private static Part Measure(RectTransform rt, RectTransform panel, bool fromTop)
        {
            var pr = panel.rect;
            var r = rt.rect;
            Vector2 min = (Vector2)rt.localPosition + r.min, max = (Vector2)rt.localPosition + r.max;
            var p = new Part
            {
                rt = rt,
                text = rt.GetComponent<Text>(),
                button = rt.GetComponent<Button>(),
                field = rt.GetComponent<InputField>() != null,
                oldLeft = min.x - pr.xMin,
                oldRight = max.x - pr.xMin,
                oldTop = fromTop ? pr.yMax - max.y : min.y - pr.yMin,
                oldBottom = fromTop ? pr.yMax - min.y : max.y - pr.yMin
            };
            if (p.button != null && p.button.GetComponentInChildren<Text>() == null) p.button = null; // icon buttons keep their size
            if (p.text != null && p.text.alignment == TextAnchor.UpperLeft && fromTop)
                p.oldBottom = Mathf.Min(p.oldBottom, p.oldTop + Mathf.Max(10, TextHeight(p.text, p.oldRight - p.oldLeft))); // many boxes are taller than their text
            p.left = p.oldLeft;
            p.right = p.oldRight;
            p.height = p.oldBottom - p.oldTop;
            return p;
        }

        // Inline sizes raised to the minimum, for text set again after the page was built.
        public static string Readable(string text) => text.Contains("<size=") ? SmallSize.Replace(text, m => $"<size={Mathf.Max(MinText, int.Parse(m.Groups[1].Value))}>") : text;

        private static bool HasText(RectTransform rt)
        {
            foreach (Transform c in rt) if (c.gameObject.activeSelf && c.GetComponent<Text>() != null) return true;
            return false;
        }

        private static void Enlarge(Text t)
        {
            t.fontSize = Mathf.Max(MinText, t.fontSize);
            t.verticalOverflow = VerticalWrapMode.Overflow;
            if (t.text.Contains("<size=")) t.text = SmallSize.Replace(t.text, m => $"<size={Mathf.Max(MinText, int.Parse(m.Groups[1].Value))}>");
        }

        // A card: lines of text (and progress bars) stacked on the left, buttons on the right, icons
        // where they were. Returns the height it needs.
        private static float FitCard(RectTransform card)
        {
            float width = card.rect.width;
            var stack = new List<Part>();
            var right = new List<Part>();
            foreach (Transform c in card)
            {
                var rt = c as RectTransform;
                if (rt == null || !rt.gameObject.activeSelf) continue;
                var p = Measure(rt, card, true);
                if (p.button != null || p.text != null && p.oldLeft > width * 0.6f) right.Add(p);
                else if (p.text != null || p.oldRight - p.oldLeft > width * 0.35f) stack.Add(p);
            }
            float limit = width - 18, tall = 0;
            right.Sort((a, b) => b.oldLeft.CompareTo(a.oldLeft));
            foreach (var p in right)
            {
                float w = p.oldRight - p.oldLeft;
                if (p.button != null)
                {
                    var label = p.button.GetComponentInChildren<Text>();
                    label.fontSize = Mathf.Max(MinText, label.fontSize);
                    w = Mathf.Max(w, label.preferredWidth + 40);
                }
                else Enlarge(p.text);
                p.rt.anchorMin = p.rt.anchorMax = p.rt.pivot = new Vector2(1, 0.5f);
                p.rt.sizeDelta = new Vector2(w, MinButton);
                p.rt.anchoredPosition = new Vector2(limit - width, 0);
                limit -= w + 10;
                tall = MinButton + 16;
            }
            stack.Sort((a, b) => a.oldTop.CompareTo(b.oldTop));
            float y = 12;
            foreach (var p in stack)
            {
                float w = Mathf.Min(p.oldRight, limit - (right.Count > 0 ? 6 : 0)) - p.oldLeft;
                float h;
                if (p.text != null)
                {
                    if (string.IsNullOrEmpty(p.text.text)) continue;
                    Enlarge(p.text);
                    h = TextHeight(p.text, w) * 1.03f + 4;
                }
                else
                {
                    h = Mathf.Max(34, p.oldBottom - p.oldTop);
                    foreach (var t in p.rt.GetComponentsInChildren<Text>()) t.fontSize = Mathf.Max(MinText, t.fontSize);
                }
                p.rt.anchorMin = p.rt.anchorMax = p.rt.pivot = new Vector2(0, 1);
                p.rt.sizeDelta = new Vector2(w, h);
                p.rt.anchoredPosition = new Vector2(p.oldLeft, -y);
                y += h + 4;
            }
            float height = Mathf.Max(y + 8, tall);
            // Short text beside a tall button sits in the middle.
            float spare = (height - (y + 8)) / 2;
            if (spare > 1) foreach (var p in stack) p.rt.anchoredPosition -= new Vector2(0, spare);
            return height;
        }

        private static float TextHeight(Text t, float width)
        {
            var settings = t.GetGenerationSettings(new Vector2(Mathf.Max(40, width), 0));
            return t.cachedTextGeneratorForLayout.GetPreferredHeight(t.text, settings) / t.pixelsPerUnit;
        }

        private static float Arrange(List<Part> parts, float width, bool fromTop) { Arrange(parts, width, fromTop, out float end); return end; }

        // Returns the first top; `end` is where the last part stops.
        private static float Arrange(List<Part> parts, float width, bool fromTop, out float end)
        {
            parts.Sort((a, b) => a.oldTop != b.oldTop ? a.oldTop.CompareTo(b.oldTop) : a.oldLeft.CompareTo(b.oldLeft));
            foreach (var p in parts)
                foreach (var box in parts)
                    if (box != p && !box.Sized && box.holder == null && p.oldLeft >= box.oldLeft - 1 && p.oldRight <= box.oldRight + 1 &&
                        p.oldTop >= box.oldTop - 1 && p.oldBottom <= box.oldBottom + 1 && (p.Sized || parts.IndexOf(box) < parts.IndexOf(p))) { p.holder = box; break; }

            // Sizes: text and labels to 24 px, buttons and fields to 96 px.
            foreach (var p in parts)
            {
                if (p.holder != null) continue;
                if (p.text != null)
                {
                    p.text.fontSize = Mathf.Max(MinText, p.text.fontSize);
                    p.text.verticalOverflow = VerticalWrapMode.Overflow; // the row now gets the height its text needs
                    if (p.text.text.Contains("<size=")) p.text.text = SmallSize.Replace(p.text.text, m => $"<size={Mathf.Max(MinText, int.Parse(m.Groups[1].Value))}>");
                }
                if (p.button != null)
                {
                    var label = p.button.GetComponentInChildren<Text>();
                    if (!label.resizeTextForBestFit) label.fontSize = Mathf.Max(MinText, label.fontSize);
                    float need = Mathf.Min(width - 2 * Side, label.preferredWidth + 40);
                    p.right = p.left + Mathf.Max(p.oldRight - p.oldLeft, need);
                }
                if (p.button != null || p.field) p.height = Mathf.Max(MinButton, p.height);
            }

            // Buttons of one row share a line; a row too wide for one line wraps.
            var below = new Dictionary<Part, Part>(); // a button that moved under another part of its row
            var seen = new HashSet<Part>();
            foreach (var first in parts)
            {
                if (first.holder != null || first.button == null && !first.field || seen.Contains(first)) continue;
                var row = parts.FindAll(p => p.holder == null && (p.button != null || p.field) && !seen.Contains(p) && Mathf.Abs(p.OldCentre - first.OldCentre) < 16);
                row.Sort((a, b) => a.oldLeft.CompareTo(b.oldLeft));
                foreach (var p in row) seen.Add(p);
                var text = parts.Find(p => p.holder == null && p.text != null && p.oldTop < first.oldBottom - 4 && p.oldBottom > first.oldTop + 4 && p.oldRight <= row[0].oldLeft + 4);
                bool rightSide = row[0].rt.anchorMin.x == 1 && row[0].rt.anchorMax.x == 1;
                if (rightSide)
                {
                    float total = (row.Count - 1) * 10;
                    foreach (var p in row) total += p.right - p.left;
                    bool under = text != null && total > width * 0.5f;
                    if (!under)
                    {
                        float x = Mathf.Min(width - Side, row[row.Count - 1].oldRight);
                        for (int i = row.Count - 1; i >= 0; i--) { float w = row[i].right - row[i].left; row[i].right = x; row[i].left = x - w; x -= w + 10; }
                        foreach (var t in parts)
                            if (t.text != null && t.holder == null && t.oldTop < first.oldBottom - 4 && t.oldBottom > first.oldTop + 4 && t.left < row[0].left) t.right = Mathf.Min(t.right, row[0].left - 16);
                        if (row[0].left >= Side) continue;
                    }
                    else
                    {
                        text.right = width - Side;
                        foreach (var p in row) below[p] = text;
                    }
                    float at = Side;
                    foreach (var p in row) { float w = p.right - p.left; p.left = at; p.right = at + w; at += w + 10; }
                }
                // Left to right: keep each place unless the one before now needs the room.
                float edge = float.MinValue;
                Part lineStart = row[0];
                bool wrapped = false;
                foreach (var p in row)
                {
                    float w = p.right - p.left;
                    float x = wrapped ? edge + 10 : Mathf.Max(p.left, edge + 10);
                    if (x + w > width - Side + 1 && p != row[0]) { x = row[0].left; below[p] = lineStart; lineStart = p; wrapped = true; }
                    else if (wrapped && p != lineStart && below.ContainsKey(lineStart)) below[p] = below[lineStart];
                    p.left = x;
                    p.right = x + w;
                    edge = p.right;
                }
            }

            foreach (var p in parts)
            {
                if (p.holder != null || p.text == null) continue;
                p.height = TextHeight(p.text, p.right - p.left) * 1.03f + 4;
                // One-line rows stay level with the buttons beside them.
                bool beside = p.text.alignment == TextAnchor.MiddleLeft && parts.Exists(b => b.button != null && b.holder == null && !below.ContainsKey(b) && Mathf.Abs(b.OldCentre - p.OldCentre) < 16);
                // The same for a one-line label that only starts level with its buttons.
                if (!beside && p.text.alignment == TextAnchor.UpperLeft && p.height < 44 &&
                    parts.Exists(b => b.button != null && b.holder == null && !below.ContainsKey(b) && Mathf.Abs(b.oldTop - p.oldTop) <= 12 && b.left >= p.right - 4))
                {
                    beside = true;
                    p.text.alignment = TextAnchor.MiddleLeft;
                }
                if (beside) p.height = Mathf.Max(MinButton, p.height);
            }

            // Tops: each part starts after everything that was above it.
            float start = parts[0].oldTop;
            end = start;
            foreach (var p in parts)
            {
                if (p.holder != null) continue;
                float top = start;
                foreach (var a in parts)
                {
                    if (a == p) break;
                    if (a.holder != null) continue;
                    if (below.TryGetValue(p, out var over) && over == a) { top = Mathf.Max(top, a.top + a.height + 10); continue; }
                    bool above = a.oldBottom <= p.oldTop + 10 && a.oldTop < p.oldTop - 4 || a.text != null && p.text != null && a.oldTop < p.oldTop - 12 && a.oldLeft < p.oldRight && p.oldLeft < a.oldRight;
                    if (above) top = Mathf.Max(top, a.top + a.height + Mathf.Clamp(p.oldTop - a.oldBottom, 10, 32));
                }
                // Same line as an earlier part: share its top.
                if (!below.ContainsKey(p))
                    foreach (var a in parts)
                    {
                        if (a == p) break;
                        if (a.holder == null && !below.ContainsKey(a) && Mathf.Abs(a.oldTop - p.oldTop) <= 8) top = Mathf.Max(top, a.top);
                    }
                p.top = top;
                end = Mathf.Max(end, top + p.height);
            }

            foreach (var p in parts)
            {
                if (p.holder != null) { p.left = p.oldLeft; p.right = p.oldRight; p.top = p.oldTop + p.holder.top - p.holder.oldTop; p.height = p.oldBottom - p.oldTop; }
                Place(p, fromTop);
            }
            return start;
        }

        private static void Place(Part p, bool fromTop)
        {
            float y = fromTop ? 1 : 0;
            p.rt.anchorMin = p.rt.anchorMax = new Vector2(0, y);
            p.rt.pivot = new Vector2(0, y);
            p.rt.sizeDelta = new Vector2(p.right - p.left, p.height);
            p.rt.anchoredPosition = new Vector2(p.left, fromTop ? -p.top : p.top);
        }

        private void MakeScroll(RectTransform panel, List<Part> parts, float top, float bottom, float end)
        {
            // Tabs at the top of the page stay in view while the rest scrolls.
            float tabs = 0;
            foreach (var p in parts) if (p.button != null && p.top < 80 && p.rt.name.Contains("Tab_")) tabs = Mathf.Max(tabs, p.top + p.height);
            if (tabs > 0) { top = tabs + 10; parts = parts.FindAll(p => p.top >= tabs - 4); }
            var view = UIKit.Rect(panel, "PageScroll");
            UIKit.Anchor(view, Vector2.zero, Vector2.one, new Vector2(0, bottom), new Vector2(0, -top));
            view.SetAsFirstSibling();
            var hit = view.gameObject.AddComponent<Image>();
            hit.color = Color.clear; // catches drags between the rows
            view.gameObject.AddComponent<RectMask2D>();
            var content = UIKit.Rect(view, "PageContent");
            content.anchorMin = new Vector2(0, 1);
            content.anchorMax = new Vector2(1, 1);
            content.pivot = new Vector2(0.5f, 1);
            content.sizeDelta = new Vector2(0, end - top + 12);
            foreach (var p in parts)
            {
                p.rt.SetParent(content, false);
                p.rt.anchoredPosition = new Vector2(p.left, -(p.top - top));
            }
            scroll = view.gameObject.AddComponent<ScrollRect>();
            scroll.horizontal = false;
            scroll.movementType = ScrollRect.MovementType.Clamped;
            scroll.scrollSensitivity = 40;
            scroll.viewport = view;
            scroll.content = content;
            float max = Mathf.Max(0, content.sizeDelta.y - (panel.rect.height - top - bottom));
            content.anchoredPosition = new Vector2(0, lastKey == Key ? Mathf.Clamp(lastScroll, 0, max) : 0);
            lastKey = Key;
        }
    }
}
