using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.UI
{
    // UI Kit Standard v1 (§22.8): the nation select card grid. Every nation gets the same card, the
    // same frame, font and layout; only the tokens differ (crest, accent trim, castle skin/banners).
    // GameFlow.ShowNationSelect builds it; NationSelectUI (legacy inspector component) still calls
    // ChooseNationAsync directly.
    public static class NationSelectView
    {
        public const float CardW = 340f, CardH = 640f, CardGap = 16f;

        public sealed class Card
        {
            public string Id, Label, Tagline, HeroName, HeroRole;
            public bool Open;
        }

        // The pieces every card carries, in order. Tests compare them across all five cards.
        public static readonly string[] Components =
            { "AccentTrim", "Crest", "NationName", "Tagline", "CastlePreview", "HeroPortrait", "HeroName", "HeroRole", "State" };

        public static RectTransform BuildGrid(Transform parent, IList<Card> cards, Action<string> onSelect)
        {
            var grid = UIKit.Rect(parent, "NationCards");
            float width = cards.Count * CardW + (cards.Count - 1) * CardGap;
            grid.anchorMin = grid.anchorMax = new Vector2(0.5f, 0.5f);
            grid.sizeDelta = new Vector2(width, CardH);
            var glow = UIKit.Box(grid, "SelectedGlow", UITheme.Accent);
            glow.sprite = HudArt.Glow;
            glow.raycastTarget = false;
            glow.rectTransform.anchorMin = glow.rectTransform.anchorMax = new Vector2(0, 0.5f);
            glow.rectTransform.sizeDelta = new Vector2(CardW + 120, CardH + 120);
            for (int i = 0; i < cards.Count; i++) BuildCard(grid, cards[i], i, onSelect);
            if (width > MaxRowWidth) Scroller(parent, grid);
            return grid;
        }

        // The welcome layout is 1920 wide with 48 px margins. Five cards fit; with the four nations of
        // the last expansion the row is wider, so it scrolls sideways inside the same space.
        public const float MaxRowWidth = 1824f;

        private static void Scroller(Transform parent, RectTransform grid)
        {
            var view = UIKit.Rect(parent, "NationScroll");
            view.anchorMin = view.anchorMax = new Vector2(0.5f, 0.5f);
            view.sizeDelta = new Vector2(MaxRowWidth, CardH + 150);
            view.gameObject.AddComponent<RectMask2D>();
            var hit = view.gameObject.AddComponent<Image>();
            hit.color = Color.clear;
            grid.SetParent(view, false);
            grid.anchorMin = grid.anchorMax = new Vector2(0, 0.5f);
            grid.pivot = new Vector2(0, 0.5f);
            grid.anchoredPosition = new Vector2(CardGap, 0);
            var scroll = view.gameObject.AddComponent<ScrollRect>();
            scroll.viewport = view;
            scroll.content = grid;
            scroll.vertical = false;
            scroll.horizontal = true;
            scroll.movementType = ScrollRect.MovementType.Clamped;
            scroll.scrollSensitivity = 50;
        }

        // Scrolls a wide row so the chosen card is in view (no-op when the row fits).
        public static void Reveal(RectTransform grid, string id)
        {
            var scroll = grid != null && grid.parent != null ? grid.parent.GetComponent<ScrollRect>() : null;
            var card = grid != null ? grid.Find("NationCard_" + id) as RectTransform : null;
            if (scroll == null || card == null) return;
            float span = grid.sizeDelta.x - MaxRowWidth;
            if (span <= 0) return;
            float centre = card.anchoredPosition.x + CardW / 2 - MaxRowWidth / 2;
            scroll.horizontalNormalizedPosition = Mathf.Clamp01(centre / span);
        }

        private static void BuildCard(RectTransform grid, Card c, int index, Action<string> onSelect)
        {
            var accent = UITheme.AccentOf(c.Id);
            var card = UIKit.Button(grid, "", () => onSelect(c.Id), Color.white, UITheme.BodySize);
            card.gameObject.name = "NationCard_" + c.Id;
            card.gameObject.AddComponent<NoAutoStyle>();
            UnityEngine.Object.Destroy(card.GetComponentInChildren<Text>().gameObject);
            HudArt.Dress(card.image, HudArt.Frame);
            var rt = (RectTransform)card.transform;
            rt.anchorMin = rt.anchorMax = new Vector2(0, 0.5f);
            rt.pivot = new Vector2(0, 0.5f);
            rt.anchoredPosition = new Vector2(index * (CardW + CardGap), 0);
            rt.sizeDelta = new Vector2(CardW, CardH);

            // Accent applies to trim only; the gold frame is never tinted (§22.8).
            var trim = UIKit.Box(rt, "AccentTrim", accent);
            trim.raycastTarget = false;
            UIKit.Anchor(trim.rectTransform, Vector2.up, Vector2.one, new Vector2(14, -24), new Vector2(-14, -12));

            var crest = HudArt.IconImage(rt, UITheme.CrestOf(c.Id), new Vector2(60, -74), 80, new Vector2(0, 1));
            crest.gameObject.name = "Crest";
            crest.raycastTarget = false;
            var name = UIKit.Display(UIKit.Label(rt, c.Label.ToUpperInvariant(), UITheme.HeaderSize, UITheme.Text, TextAnchor.MiddleLeft, FontStyle.Bold));
            name.gameObject.name = "NationName";
            name.horizontalOverflow = HorizontalWrapMode.Overflow;
            UIKit.Anchor(name.rectTransform, Vector2.up, Vector2.one, new Vector2(108, -110), new Vector2(-12, -38));
            var tagline = UIKit.Label(rt, c.Tagline, UITheme.BodySize, UITheme.TextMuted, TextAnchor.UpperLeft);
            tagline.gameObject.name = "Tagline";
            tagline.horizontalOverflow = HorizontalWrapMode.Wrap;
            UIKit.Anchor(tagline.rectTransform, Vector2.up, Vector2.one, new Vector2(20, -196), new Vector2(-20, -116));

            var castle = BuildCastle(rt, c.Id);
            castle.anchorMin = castle.anchorMax = new Vector2(0.5f, 1);
            castle.pivot = new Vector2(0.5f, 1);
            castle.anchoredPosition = new Vector2(0, -198);
            castle.sizeDelta = new Vector2(260, 176);

            var portrait = BuildPortrait(rt, c);
            portrait.anchorMin = portrait.anchorMax = new Vector2(0.5f, 1);
            portrait.anchoredPosition = new Vector2(0, -452);
            var hero = UIKit.Label(rt, c.HeroName, UITheme.NumberSize, UITheme.Frame, TextAnchor.MiddleCenter, FontStyle.Bold);
            hero.gameObject.name = "HeroName";
            UIKit.Anchor(hero.rectTransform, Vector2.up, Vector2.one, new Vector2(10, -560), new Vector2(-10, -524));
            var role = UIKit.Label(rt, c.HeroRole, UITheme.BodySize, UITheme.TextMuted, TextAnchor.MiddleCenter);
            role.gameObject.name = "HeroRole";
            UIKit.Anchor(role.rectTransform, Vector2.up, Vector2.one, new Vector2(10, -592), new Vector2(-10, -560));

            // Selection edge in the accent hue (§22.8: accent marks trim and selection), shown when chosen.
            var edge = UIKit.Rect(rt, "SelectionEdge");
            UIKit.Stretch(edge);
            foreach (var (n, min, max, o0, o1) in new[] {
                ("Top", Vector2.up, Vector2.one, new Vector2(4, -10), new Vector2(-4, -4)),
                ("Bottom", Vector2.zero, Vector2.right, new Vector2(4, 4), new Vector2(-4, 10)),
                ("Left", Vector2.zero, Vector2.up, new Vector2(4, 4), new Vector2(10, -4)),
                ("Right", Vector2.right, Vector2.one, new Vector2(-10, 4), new Vector2(-4, -4)) })
            {
                var bar = UIKit.Box(edge, n, accent);
                bar.raycastTarget = false;
                UIKit.Anchor(bar.rectTransform, min, max, o0, o1);
            }
            edge.gameObject.SetActive(false);

            var state = UIKit.Label(rt, "", UITheme.LabelSize, UITheme.Frame, TextAnchor.MiddleCenter, FontStyle.Bold);
            state.gameObject.name = "State";
            UIKit.Anchor(state.rectTransform, Vector2.zero, Vector2.right, new Vector2(10, 8), new Vector2(-10, 46));
            if (!c.Open)
            {
                state.text = Loc.T("Coming soon");
                state.color = UITheme.TextMuted;
                HudArt.IconImage(state.transform, "lock", new Vector2(-24, 0), 30, new Vector2(0.5f, 0.5f)).rectTransform.anchoredPosition =
                    new Vector2(-state.preferredWidth / 2 - 24, 0);
            }
        }

        // The shared castle with the nation's identity on it: roof skin and banners in the accent and
        // the crest over the gate. Used on the cards and for the Wonder (one model, tokens only).
        public static RectTransform BuildCastle(Transform parent, string nation)
        {
            var root = UIKit.Rect(parent, "CastlePreview");
            var accent = UITheme.AccentOf(nation);
            Layer(root, "Stone", HudArt.CastleStone, Color.white);
            Layer(root, "RoofSkin", HudArt.CastleRoofs, accent);
            foreach (var (n, x) in new[] { ("BannerLeft", 0.15f), ("BannerRight", 0.85f) })
            {
                var b = UIKit.Box(root, n, accent);
                b.sprite = HudArt.CastleBanner;
                b.raycastTarget = false;
                b.rectTransform.anchorMin = b.rectTransform.anchorMax = new Vector2(x, 0.78f);
                b.rectTransform.sizeDelta = new Vector2(44, 44);
            }
            var crest = HudArt.IconImage(root, UITheme.CrestOf(nation), Vector2.zero, 48, new Vector2(0.5f, 0.62f));
            crest.gameObject.name = "GateCrest";
            crest.raycastTarget = false;
            return root;

            static void Layer(RectTransform r, string name, Sprite sprite, Color tint)
            {
                var img = UIKit.Box(r, name, tint);
                img.sprite = sprite;
                img.preserveAspect = true;
                img.raycastTarget = false;
                UIKit.Stretch(img.rectTransform);
            }
        }

        // Starter hero portrait: the character-sheet face when we have art, else the crest with initials.
        private static RectTransform BuildPortrait(RectTransform card, Card c)
        {
            var ring = UIKit.Dot(card, "HeroPortrait", Color.white, 140);
            ring.sprite = HudArt.KingdomMedallion;
            ring.raycastTarget = false;
            var mask = UIKit.Dot(ring.transform, "Mask", Color.white, 112);
            mask.gameObject.AddComponent<Mask>().showMaskGraphic = false;
            if (Portraits.TryGet(c.HeroName, out var tex, out var uv))
            {
                var face = UIKit.Rect(mask.transform, "Face").gameObject.AddComponent<RawImage>();
                UIKit.Stretch(face.rectTransform);
                face.texture = tex;
                face.uvRect = uv;
                face.raycastTarget = false;
            }
            else
            {
                var bg = UIKit.Box(mask.transform, "Placeholder", UITheme.SurfaceRaised);
                UIKit.Stretch(bg.rectTransform);
                bg.raycastTarget = false;
                var icon = HudArt.IconImage(bg.transform, UITheme.CrestOf(c.Id), new Vector2(0, 14), 56, new Vector2(0.5f, 0.5f));
                icon.color = new Color(1, 1, 1, 0.55f);
                icon.raycastTarget = false;
                var initials = UIKit.Label(bg.transform, Initials(c.HeroName), UITheme.NumberSize, UITheme.Text, TextAnchor.LowerCenter, FontStyle.Bold);
                UIKit.Stretch(initials.rectTransform, 0, 8, 0, 0);
            }
            return ring.rectTransform;
        }

        private static string Initials(string name)
        {
            if (string.IsNullOrEmpty(name)) return "?";
            var parts = name.Split(' ');
            return parts.Length == 1 ? name.Substring(0, 1) : $"{parts[0][0]}{parts[parts.Length - 1][0]}";
        }

        // Marks the chosen card and moves the selection glow; the glow takes the accent hue (§22.8: accent
        // for trim and selection only).
        public static void Select(RectTransform grid, string id)
        {
            if (grid == null) return;
            var glow = grid.Find("SelectedGlow") as RectTransform;
            foreach (Transform card in grid)
            {
                if (!card.name.StartsWith("NationCard_")) continue;
                bool on = card.name == "NationCard_" + id;
                var state = card.Find("State").GetComponent<Text>();
                bool open = state.text != Loc.T("Coming soon");
                if (open) state.text = on ? Loc.T("Selected") : "";
                card.GetComponent<Image>().color = on ? Color.white : new Color(0.78f, 0.78f, 0.8f);
                card.Find("SelectionEdge").gameObject.SetActive(on);
                card.localScale = Vector3.one * (on ? 1.03f : 1f);
                if (on && glow != null)
                {
                    glow.anchoredPosition = ((RectTransform)card).anchoredPosition + new Vector2(CardW / 2, 0);
                    glow.GetComponent<Image>().color = new Color(UITheme.Accent.r, UITheme.Accent.g, UITheme.Accent.b, 0.75f);
                }
            }
        }
    }
}
