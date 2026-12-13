using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.UI
{
    // Pieces matching the UI mockups in Assets/UI: glossy green / gold / blue / red buttons with a
    // gold rim, the round red close button, the navy title banner that sits on a panel's top edge,
    // and the navy inset cards with a gold hairline used for rows and info blocks.
    public static partial class HudArt
    {
        public static Sprite ButtonGreen => Glossy("btn_green", new Color(0.08f, 0.32f, 0.12f), new Color(0.38f, 0.74f, 0.32f));
        public static Sprite ButtonBlue => ButtonSecondary; // §22.1: no blue faces; secondary is the dark bezel + gold rim
        public static Sprite ButtonRed => Glossy("btn_red", new Color(0.32f, 0.04f, 0.05f), new Color(0.78f, 0.2f, 0.16f));
        public static Sprite ButtonGold => Glossy("btn_gold", new Color(0.62f, 0.36f, 0.06f), new Color(1f, 0.8f, 0.34f));

        // A rounded button face: dark outline, gold rim, a vertical gradient body and a soft top shine.
        private static Sprite Glossy(string key, Color bottom, Color top)
        {
            if (cache.TryGetValue(key, out var s)) return s;
            var c = new Canvas(64);
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.5f, 0.14f), Ink);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.47f, 0.47f, 0.12f), GoldDeep, GoldLight);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.42f, 0.42f, 0.1f), bottom, top);
            c.Fill(p => RoundBox(p, 0.5f, 0.74f, 0.38f, 0.13f, 0.07f), new Color(1f, 1f, 1f, 0.2f));
            c.Fill(p => Mathf.Abs(RoundBox(p, 0.5f, 0.5f, 0.39f, 0.39f, 0.08f)) - 0.005f, new Color(1f, 1f, 1f, 0.12f));
            s = c.ToSprite(new Vector4(22, 22, 22, 22));
            cache[key] = s;
            return s;
        }

        // Round red close button with a gold ring and a white X.
        public static Sprite CloseRound => Get("close_round", 96, c =>
        {
            c.Fill(p => Circle(p, 0.5f, 0.5f, 0.49f), Ink);
            c.FillGradient(p => Circle(p, 0.5f, 0.5f, 0.45f), GoldDeep, GoldLight);
            c.FillGradient(p => Circle(p, 0.5f, 0.5f, 0.38f), new Color(0.45f, 0.04f, 0.04f), new Color(0.88f, 0.22f, 0.16f));
            c.Fill(p => Ellipse(p, 0.5f, 0.66f, 0.24f, 0.11f, 0), new Color(1f, 1f, 1f, 0.18f));
            c.Fill(p => Mathf.Min(Segment(p, 0.36f, 0.36f, 0.64f, 0.64f, 0.05f), Segment(p, 0.36f, 0.64f, 0.64f, 0.36f, 0.05f)), Ink);
            c.Fill(p => Mathf.Min(Segment(p, 0.36f, 0.36f, 0.64f, 0.64f, 0.034f), Segment(p, 0.36f, 0.64f, 0.64f, 0.36f, 0.034f)), Color.white);
        });

        // Navy banner with a gold double edge and pointed ends, for panel titles.
        public static Sprite TitleBanner
        {
            get
            {
                const string key = "title_banner";
                if (cache.TryGetValue(key, out var s)) return s;
                var c = new Canvas(96);
                var outer = new[] { V(0.02f, 0.5f), V(0.16f, 0.94f), V(0.84f, 0.94f), V(0.98f, 0.5f), V(0.84f, 0.06f), V(0.16f, 0.06f) };
                var mid = new[] { V(0.06f, 0.5f), V(0.18f, 0.86f), V(0.82f, 0.86f), V(0.94f, 0.5f), V(0.82f, 0.14f), V(0.18f, 0.14f) };
                var inner = new[] { V(0.1f, 0.5f), V(0.2f, 0.79f), V(0.8f, 0.79f), V(0.9f, 0.5f), V(0.8f, 0.21f), V(0.2f, 0.21f) };
                c.Fill(p => Poly(p, outer) - 0.012f, Ink);
                c.FillGradient(p => Poly(p, outer), GoldDeep, GoldLight);
                c.Fill(p => Poly(p, mid), Ink);
                c.FillGradient(p => Poly(p, inner), new Color(0.05f, 0.08f, 0.16f), new Color(0.14f, 0.21f, 0.36f));
                c.Fill(p => Mathf.Abs(Poly(p, inner)) - 0.004f, new Color(GoldRim.r, GoldRim.g, GoldRim.b, 0.7f));
                s = c.ToSprite(new Vector4(30, 20, 30, 20));
                cache[key] = s;
                return s;
            }
        }

        // Navy inset card with a thin gold hairline (rows, info blocks, list entries).
        public static Sprite RowCard
        {
            get
            {
                const string key = "row_card";
                if (cache.TryGetValue(key, out var s)) return s;
                var c = new Canvas(48);
                c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.5f, 0.12f), new Color(0.02f, 0.03f, 0.05f, 0.9f));
                c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.47f, 0.47f, 0.1f), new Color(0.06f, 0.09f, 0.16f), new Color(0.11f, 0.16f, 0.27f));
                c.Fill(p => Mathf.Abs(RoundBox(p, 0.5f, 0.5f, 0.44f, 0.44f, 0.09f)) - 0.008f, new Color(GoldRim.r, GoldRim.g, GoldRim.b, 0.55f));
                s = c.ToSprite(new Vector4(14, 14, 14, 14));
                cache[key] = s;
                return s;
            }
        }

        // Gold-edged square slot for item and reward icons.
        public static Sprite ItemSlot => Get("item_slot", 96, c =>
        {
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.49f, 0.49f, 0.12f), Ink);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.46f, 0.46f, 0.11f), GoldDeep, GoldLight);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.41f, 0.41f, 0.09f), new Color(0.05f, 0.08f, 0.15f), new Color(0.16f, 0.24f, 0.4f));
        });

        // Splash loading bar: a dark trough in a gold frame and a bright gold fill (use as Filled).
        public static Sprite LoadingTrough => SlicedOrnate("load_trough", 64, 20, new Color(0.02f, 0.02f, 0.03f), new Color(0.07f, 0.06f, 0.05f), false);

        public static Sprite LoadingFill => Get("load_fill", 64, c =>
        {
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.5f, 0.0f), new Color(0.62f, 0.38f, 0.07f), new Color(1f, 0.86f, 0.45f));
            c.Fill(p => RoundBox(p, 0.5f, 0.66f, 0.5f, 0.08f, 0.0f), new Color(1f, 0.97f, 0.8f, 0.55f));
        });

        // Gives a button's label the bold white-with-dark-outline look of the mockups.
        public static void OutlineLabel(Button b)
        {
            if (b == null) return;
            var t = b.GetComponentInChildren<Text>();
            if (t == null || t.GetComponent<Outline>() != null) return;
            t.color = Color.white;
            t.fontStyle = FontStyle.Bold;
            var o = t.gameObject.AddComponent<Outline>();
            o.effectColor = new Color(0.04f, 0.03f, 0.02f, 0.85f);
            o.effectDistance = new Vector2(1.5f, -1.5f);
        }
    }
}
