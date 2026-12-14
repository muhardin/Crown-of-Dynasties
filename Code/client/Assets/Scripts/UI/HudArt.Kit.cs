using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.UI
{
    // UI Kit Standard v1 (§22.1): the shared button faces, the nation token art (crest is HudArt.Icon,
    // header banner motif below) and the castle identity preview. Placeholder art drawn in code.
    public static partial class HudArt
    {
        // §22.1 buttons. Primary = gold fill; secondary = dark bezel + gold rim; danger = crimson trim.
        public static Sprite ButtonPrimary => ButtonGold;
        public static Sprite ButtonSecondary => Sliced("secondary", new Color(0.075f, 0.09f, 0.13f), new Color(0.13f, 0.16f, 0.23f));
        public static Sprite ButtonDanger => Cached("danger", 48, new Vector4(15, 15, 15, 15), c =>
        {
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.5f, 0.16f), new Color(0.04f, 0.03f, 0.02f));
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.47f, 0.47f, 0.14f), UITheme.Alert);
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.43f, 0.43f, 0.12f), new Color(0.35f, 0.08f, 0.07f));
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.41f, 0.41f, 0.11f), new Color(0.075f, 0.09f, 0.13f), new Color(0.13f, 0.16f, 0.23f));
        });

        // Header banner motif (one of the three nation tokens): a gold-free pattern strip in the
        // nation's accent, laid behind panel titles and the top-bar header.
        public static Sprite HeaderMotif(string nation)
        {
            string key = "motif_" + (string.IsNullOrEmpty(nation) ? "none" : nation);
            if (cache.TryGetValue(key, out var s)) return s;
            var accent = UITheme.AccentOf(nation);
            var deep = new Color(accent.r * 0.45f, accent.g * 0.45f, accent.b * 0.45f, 0.95f);
            var line = new Color(Mathf.Min(1, accent.r * 1.35f + 0.1f), Mathf.Min(1, accent.g * 1.35f + 0.1f), Mathf.Min(1, accent.b * 1.35f + 0.1f), 0.9f);
            var c = new Canvas(128);
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.32f, 0.04f), deep);
            switch (nation)
            {
                case "indonesia": // batik parang: diagonal bands
                    for (int i = -2; i < 6; i++) { float o = i * 0.22f; c.Fill(p => Mathf.Max(Segment(p, o, 0.2f, o + 0.3f, 0.8f, 0.035f), Mathf.Abs(p.y - 0.5f) - 0.3f), line); }
                    break;
                case "malaysia": // songket: diamonds
                    for (int i = 0; i < 4; i++) { float x = 0.125f + i * 0.25f; c.Fill(p => Mathf.Abs(Mathf.Abs(p.x - x) + Mathf.Abs(p.y - 0.5f) - 0.16f) - 0.02f, line); }
                    break;
                case "china": // cloud scrolls: rings
                    for (int i = 0; i < 4; i++) { float x = 0.125f + i * 0.25f; c.Fill(p => Ring(p, x, 0.5f, 0.13f, 0.025f), line); c.Fill(p => Circle(p, x, 0.5f, 0.04f), line); }
                    break;
                case "japan": // seigaiha waves: arcs
                    for (int i = 0; i < 5; i++) { float x = i * 0.25f; c.Fill(p => Mathf.Max(Ring(p, x, 0.2f, 0.22f, 0.022f), 0.2f - p.y), line); c.Fill(p => Mathf.Max(Ring(p, x, 0.2f, 0.12f, 0.02f), 0.2f - p.y), line); }
                    break;
                case "germany": // heraldic chevrons
                    for (int i = 0; i < 4; i++) { float x = 0.125f + i * 0.25f; c.Fill(p => Mathf.Min(Segment(p, x - 0.1f, 0.34f, x, 0.62f, 0.03f), Segment(p, x, 0.62f, x + 0.1f, 0.34f, 0.03f)), line); }
                    break;
                case "thailand": // kranok flames: pointed arches
                    for (int i = 0; i < 4; i++) { float x = 0.125f + i * 0.25f; c.Fill(p => Mathf.Abs(Poly(p, new[] { V(x - 0.1f, 0.3f), V(x + 0.1f, 0.3f), V(x, 0.7f) })) - 0.018f, line); }
                    break;
                case "vietnam": // drum-face sun rays
                    for (int i = 0; i < 4; i++) { float x = 0.125f + i * 0.25f; c.Fill(p => Circle(p, x, 0.5f, 0.05f), line); for (int k = 0; k < 6; k++) { float a = k * Mathf.PI / 3; float ex = x + Mathf.Cos(a) * 0.1f, ey = 0.5f + Mathf.Sin(a) * 0.14f; c.Fill(p => Segment(p, x, 0.5f, ex, ey, 0.012f), line); } }
                    break;
                case "turkey": // tulips: crescents in a row
                    for (int i = 0; i < 4; i++) { float x = 0.125f + i * 0.25f; c.Fill(p => Mathf.Max(Circle(p, x, 0.5f, 0.13f), -Circle(p, x + 0.05f, 0.53f, 0.11f)), line); }
                    break;
                case "britain": // Round Table rings with a cross
                    for (int i = 0; i < 4; i++) { float x = 0.125f + i * 0.25f; c.Fill(p => Ring(p, x, 0.5f, 0.12f, 0.02f), line); c.Fill(p => Mathf.Min(Segment(p, x - 0.06f, 0.5f, x + 0.06f, 0.5f, 0.015f), Segment(p, x, 0.42f, x, 0.58f, 0.015f)), line); }
                    break;
                default:
                    c.Fill(p => Mathf.Abs(p.y - 0.5f) - 0.012f, line);
                    break;
            }
            s = c.ToSprite(new Vector4(0, 0, 0, 0));
            cache[key] = s;
            return s;
        }

        // Castle identity (§22.8): one shared castle model; the nation changes only its roof skin,
        // its banners (accent) and the crest over the gate. The stone is the same for everyone.
        public static Sprite CastleStone => Get("castle_stone", 192, c =>
        {
            var dark = new Color(0.16f, 0.15f, 0.14f);
            var stone = new Color(0.62f, 0.6f, 0.56f);
            var light = new Color(0.78f, 0.76f, 0.72f);
            c.Fill(p => RoundBox(p, 0.5f, 0.27f, 0.44f, 0.17f, 0.01f), dark);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.27f, 0.42f, 0.155f, 0.01f), stone, light);
            for (int i = 0; i < 9; i++) { float x = 0.1f + i * 0.1f; c.Fill(p => RoundBox(p, x, 0.45f, 0.03f, 0.03f, 0.004f), stone); }
            foreach (float x in new[] { 0.15f, 0.85f })
            {
                c.Fill(p => RoundBox(p, x, 0.4f, 0.1f, 0.3f, 0.01f), dark);
                c.FillGradient(p => RoundBox(p, x, 0.4f, 0.085f, 0.29f, 0.01f), stone, light);
            }
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.16f, 0.36f, 0.01f), dark);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.145f, 0.35f, 0.01f), stone, light);
            c.Fill(p => Mathf.Max(RoundBox(p, 0.5f, 0.2f, 0.07f, 0.1f, 0.0f), -Circle(p, 0.5f, 0.3f, 0.07f) * 0f), dark);
            c.Fill(p => Circle(p, 0.5f, 0.3f, 0.07f), dark);
        });

        public static Sprite CastleRoofs => Get("castle_roofs", 192, c =>
        {
            var white = Color.white;
            foreach (float x in new[] { 0.15f, 0.85f })
                c.Fill(p => Poly(p, new[] { V(x - 0.12f, 0.69f), V(x + 0.12f, 0.69f), V(x, 0.9f) }), white);
            c.Fill(p => Poly(p, new[] { V(0.32f, 0.86f), V(0.68f, 0.86f), V(0.5f, 0.99f) }), white);
        });

        public static Sprite CastleBanner => Get("castle_banner", 64, c =>
        {
            c.Fill(p => Segment(p, 0.2f, 0.05f, 0.2f, 0.95f, 0.03f), new Color(0.2f, 0.15f, 0.1f));
            c.Fill(p => Poly(p, new[] { V(0.24f, 0.92f), V(0.86f, 0.92f), V(0.86f, 0.4f), V(0.55f, 0.5f), V(0.24f, 0.4f) }), Color.white);
        });

        // The gear for the Settings entry on the profile plate.
        public static Sprite Gear => Get("i_gear", 96, c =>
        {
            var ink = new Color(0.12f, 0.08f, 0.05f);
            // Eight square teeth around a gold wheel with a hub hole.
            System.Func<Vector2, float> teeth = p =>
            {
                float d = float.MaxValue;
                for (int k = 0; k < 8; k++)
                {
                    float a = k * Mathf.PI / 4f;
                    d = Mathf.Min(d, Segment(p, 0.5f, 0.5f, 0.5f + Mathf.Cos(a) * 0.4f, 0.5f + Mathf.Sin(a) * 0.4f, 0.075f));
                }
                return d;
            };
            c.Fill(p => teeth(p) - 0.02f, ink);
            c.Fill(p => Circle(p, 0.5f, 0.5f, 0.33f), ink);
            c.FillGradient(teeth, GoldDeep, GoldRim);
            c.FillGradient(p => Circle(p, 0.5f, 0.5f, 0.3f), GoldDeep, GoldRim);
            c.Fill(p => Circle(p, 0.5f, 0.5f, 0.12f), ink);
        });

        // Applies a kit button face to a button (screens never pick their own sprite).
        public static void DressKit(Button b, string style)
        {
            if (b == null) return;
            Dress(b.GetComponent<Image>(), style == "primary" ? ButtonPrimary : style == "danger" ? ButtonDanger : ButtonSecondary);
        }
    }
}
