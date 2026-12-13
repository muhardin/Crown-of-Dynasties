using UnityEngine;

namespace CrownOfDynasties.UI
{
    // Pieces of the city and world HUD as drawn in Assets/UI (build_CITY_page, world map mockup):
    // dark resource chips with a gold hairline, navy building ribbons with a pointed end, the navy
    // tab bar, the ornate bottom navigation plate, and the icons those screens use.
    public static partial class HudArt
    {
        private static readonly string[] PaintedIconCells =
        {
            "food", "timber", "stone", "ore", "gold",
            "gems", "campaign", "heroes", "bag", "guild",
            "shop", "city", "scroll", "calendar", "search",
            "bookmark", "crosshair", "house", "crown", "hourglass",
            "mail", "compass", "map", "chat", "gear"
        };
        private static readonly Sprite[] PaintedIcons = new Sprite[PaintedIconCells.Length];
        private static Texture2D paintedIconAtlas;

        private static Sprite PaintedIcon(string name)
        {
            int index = System.Array.IndexOf(PaintedIconCells, name == "swords" ? "campaign" : name);
            if (index < 0) return null;
            if (PaintedIcons[index] != null) return PaintedIcons[index];

            paintedIconAtlas ??= Resources.Load<Texture2D>("Art/kingdom-painted-icons");
            if (paintedIconAtlas == null) return null;
            float width = paintedIconAtlas.width / 5f;
            float height = paintedIconAtlas.height / 5f;
            var cell = new Rect(index % 5 * width, (4 - index / 5) * height, width, height);
            var icon = Sprite.Create(paintedIconAtlas, cell, new Vector2(.5f, .5f), 100f, 0, SpriteMeshType.FullRect);
            icon.name = "Painted_" + PaintedIconCells[index];
            return PaintedIcons[index] = icon;
        }

        private static Sprite Cached(string key, int size, Vector4 border, System.Action<Canvas> draw)
        {
            if (cache.TryGetValue(key, out var s)) return s;
            var c = new Canvas(size);
            draw(c);
            s = c.ToSprite(border);
            cache[key] = s;
            return s;
        }

        public static Sprite KingdomHudPlate => Cached("kingdom_hud_plate", 96, new Vector4(26, 24, 26, 24), c =>
        {
            var contour = new[] { V(.01f,.27f), V(.18f,.04f), V(.82f,.04f), V(.99f,.27f),
                V(.99f,.73f), V(.82f,.96f), V(.18f,.96f), V(.01f,.73f) };
            c.Fill(p => Poly(p, contour), Ink);
            c.FillGradient(p => Poly(p, contour) + .018f, GoldDeep, GoldLight);
            c.FillGradient(p => Poly(p, contour) + .043f, new Color(.025f,.056f,.10f), new Color(.14f,.23f,.35f));
            c.Fill(p => Mathf.Abs(Poly(p, contour) + .065f) - .005f, new Color(.67f,.53f,.31f,.65f));
        });

        public static Sprite KingdomMedallion => Get("kingdom_medallion", 160, c =>
        {
            c.Fill(p => Circle(p, .5f, .5f, .493f), Ink);
            c.FillGradient(p => Circle(p, .5f, .5f, .467f), GoldDeep, GoldLight);
            c.Fill(p => Circle(p, .5f, .5f, .423f), new Color(.055f,.095f,.16f));
            c.Fill(p => Ring(p, .5f, .5f, .407f, .008f), GoldRim);
            c.Fill(p => Ring(p, .5f, .5f, .387f, .008f), new Color(.46f,.64f,.77f));
        });

        // Resource pill: near-black navy, rounded, thin gold hairline.
        public static Sprite ResourceChip => Cached("res_chip", 64, new Vector4(24, 24, 24, 24), c =>
        {
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.42f, 0.2f), new Color(0.01f, 0.02f, 0.04f, 0.85f));
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.47f, 0.39f, 0.18f), new Color(0.03f, 0.06f, 0.11f, 0.92f), new Color(0.08f, 0.13f, 0.22f, 0.92f));
            c.Fill(p => Mathf.Abs(RoundBox(p, 0.5f, 0.5f, 0.46f, 0.38f, 0.17f)) - 0.008f, new Color(GoldRim.r, GoldRim.g, GoldRim.b, 0.76f));
        });

        // Building name ribbon: navy body, gold double edge, pointed right end.
        public static Sprite LabelRibbon => Cached("label_ribbon", 96, new Vector4(20, 22, 30, 22), c =>
        {
            var outer = new[] { V(0.02f, 0.06f), V(0.02f, 0.94f), V(0.84f, 0.94f), V(0.98f, 0.5f), V(0.84f, 0.06f) };
            var inner = new[] { V(0.07f, 0.14f), V(0.07f, 0.86f), V(0.81f, 0.86f), V(0.92f, 0.5f), V(0.81f, 0.14f) };
            c.Fill(p => Poly(p, outer) - 0.012f, Ink);
            c.FillGradient(p => Poly(p, outer), GoldDeep, GoldLight);
            c.FillGradient(p => Poly(p, inner), new Color(0.04f, 0.07f, 0.14f, 0.97f), new Color(0.12f, 0.19f, 0.33f, 0.97f));
            c.Fill(p => Mathf.Abs(Poly(p, inner)) - 0.004f, new Color(GoldRim.r, GoldRim.g, GoldRim.b, 0.6f));
        });

        // Round badge on a building ribbon: gold ring, deep red-brown face (as in build_CITY_page).
        public static Sprite BuildingBadge => Get("building_badge", 96, c =>
        {
            c.Fill(p => Circle(p, 0.5f, 0.5f, 0.49f), Ink);
            c.FillGradient(p => Circle(p, 0.5f, 0.5f, 0.45f), GoldDeep, GoldLight);
            c.FillGradient(p => Circle(p, 0.5f, 0.5f, 0.38f), new Color(0.06f, 0.09f, 0.18f), new Color(0.2f, 0.28f, 0.45f));
            c.Fill(p => Ellipse(p, 0.5f, 0.68f, 0.22f, 0.09f, 0), new Color(1f, 1f, 1f, 0.12f));
        });

        // Small status ribbon under a label ("READY", "FREE RECRUIT").
        public static Sprite StatusTab => Cached("status_tab", 48, new Vector4(14, 12, 14, 12), c =>
        {
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.46f, 0.1f), Ink);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.46f, 0.42f, 0.08f), new Color(0.05f, 0.18f, 0.2f), new Color(0.1f, 0.32f, 0.34f));
            c.Fill(p => Mathf.Abs(RoundBox(p, 0.5f, 0.5f, 0.44f, 0.4f, 0.07f)) - 0.01f, new Color(GoldRim.r, GoldRim.g, GoldRim.b, 0.55f));
        });

        // The city tab bar: navy strip with a gold rim; the active tab uses ButtonGold.
        public static Sprite TabBar => Cached("tab_bar", 64, new Vector4(18, 18, 18, 18), c =>
        {
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.5f, 0.12f), Ink);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.47f, 0.47f, 0.1f), GoldDeep, GoldLight);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.43f, 0.43f, 0.08f), new Color(0.04f, 0.07f, 0.13f), new Color(0.1f, 0.16f, 0.28f));
        });

        // Bottom navigation plate: dark navy, gold top edge, angled left end.
        public static Sprite NavPlate => Cached("nav_plate", 96, new Vector4(34, 20, 20, 26), c =>
        {
            var outer = new[] { V(0.0f, 0.0f), V(0.2f, 0.98f), V(1.0f, 0.98f), V(1.0f, 0.0f) };
            var inner = new[] { V(0.06f, 0.0f), V(0.23f, 0.9f), V(1.0f, 0.9f), V(1.0f, 0.0f) };
            c.Fill(p => Poly(p, outer) - 0.01f, Ink);
            c.FillGradient(p => Poly(p, outer), GoldDeep, GoldLight);
            c.FillGradient(p => Poly(p, inner), new Color(0.02f, 0.04f, 0.08f, 0.97f), new Color(0.08f, 0.13f, 0.23f, 0.97f));
        });

        // Divider between bottom navigation items.
        public static Sprite NavDivider => Cached("nav_divider", 16, Vector4.zero, c =>
            c.FillGradient(p => Mathf.Abs(p.x - 0.5f) - 0.12f, new Color(GoldDeep.r, GoldDeep.g, GoldDeep.b, 0f), new Color(GoldRim.r, GoldRim.g, GoldRim.b, 0.7f)));

        private static Sprite DesignIcon(string name)
        {
            switch (name)
            {
                case "gear": return Get("i_gear", 64, c =>
                {
                    System.Func<Vector2, float> gear = p =>
                    {
                        Vector2 d = p - new Vector2(0.5f, 0.5f);
                        float a = Mathf.Atan2(d.y, d.x);
                        float r = 0.3f + 0.07f * Mathf.Clamp(Mathf.Cos(a * 8f) * 3f, -1f, 1f);
                        return d.magnitude - r;
                    };
                    c.Fill(p => gear(p) - 0.03f, Ink);
                    c.FillGradient(gear, GoldDeep, GoldLight);
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.11f), Ink);
                });
                case "calendar": return Get("i_calendar", 64, c =>
                {
                    c.Fill(p => RoundBox(p, 0.5f, 0.46f, 0.34f, 0.32f, 0.06f), Ink);
                    c.Fill(p => RoundBox(p, 0.5f, 0.44f, 0.3f, 0.26f, 0.04f), new Color(0.93f, 0.88f, 0.76f));
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.66f, 0.3f, 0.08f, 0.03f), new Color(0.6f, 0.1f, 0.08f), new Color(0.88f, 0.25f, 0.18f));
                    c.Fill(p => Mathf.Min(Segment(p, 0.36f, 0.7f, 0.36f, 0.86f, 0.035f), Segment(p, 0.64f, 0.7f, 0.64f, 0.86f, 0.035f)), GoldRim);
                    for (int r = 0; r < 2; r++) for (int k = 0; k < 3; k++)
                    {
                        float x = 0.34f + k * 0.16f, y = 0.47f - r * 0.15f;
                        c.Fill(p => RoundBox(p, x, y, 0.045f, 0.045f, 0.01f), new Color(0.35f, 0.3f, 0.25f));
                    }
                });
                case "plus": return Get("i_plus", 64, c =>
                {
                    c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.46f, 0.46f, 0.1f), Ink);
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.42f, 0.42f, 0.08f), new Color(0.75f, 0.48f, 0.08f), new Color(1f, 0.82f, 0.34f));
                    c.Fill(p => Mathf.Min(Segment(p, 0.5f, 0.27f, 0.5f, 0.73f, 0.07f), Segment(p, 0.27f, 0.5f, 0.73f, 0.5f, 0.07f)), new Color(0.3f, 0.17f, 0.03f));
                });
                case "queues": return Get("i_queues", 64, c =>
                {
                    c.Fill(p => RoundBox(p, 0.44f, 0.47f, 0.26f, 0.34f, 0.05f), Ink);
                    c.Fill(p => RoundBox(p, 0.44f, 0.46f, 0.22f, 0.3f, 0.03f), new Color(0.9f, 0.86f, 0.76f));
                    c.FillGradient(p => RoundBox(p, 0.44f, 0.78f, 0.1f, 0.05f, 0.02f), GoldDeep, GoldLight);
                    for (int k = 0; k < 3; k++)
                    {
                        float y = 0.6f - k * 0.14f;
                        c.Fill(p => Circle(p, 0.32f, y, 0.03f), new Color(0.2f, 0.45f, 0.25f));
                        c.Fill(p => Segment(p, 0.39f, y, 0.56f, y, 0.02f), new Color(0.3f, 0.28f, 0.25f));
                    }
                    System.Func<Vector2, float> cog = p =>
                    {
                        Vector2 d = p - new Vector2(0.72f, 0.28f);
                        float a = Mathf.Atan2(d.y, d.x);
                        return d.magnitude - (0.15f + 0.035f * Mathf.Clamp(Mathf.Cos(a * 7f) * 3f, -1f, 1f));
                    };
                    c.Fill(p => cog(p) - 0.025f, Ink);
                    c.FillGradient(cog, GoldDeep, GoldLight);
                    c.Fill(p => Circle(p, 0.72f, 0.28f, 0.05f), Ink);
                });
                case "academy": return Icon("scroll");
                case "horseshoe": return Get("i_horseshoe", 64, c =>
                {
                    System.Func<Vector2, float> shoe = p => Mathf.Max(Ring(p, 0.5f, 0.5f, 0.27f, 0.085f), 0.36f - p.y);
                    c.Fill(p => shoe(p) - 0.03f, Ink);
                    c.FillGradient(shoe, new Color(0.45f, 0.47f, 0.5f), new Color(0.88f, 0.9f, 0.93f));
                    for (int k = 0; k < 5; k++)
                    {
                        float a = Mathf.PI * (0.05f + 0.225f * k) - Mathf.PI * 0.1f;
                        float x = 0.5f + Mathf.Cos(a) * 0.27f, y = 0.5f + Mathf.Sin(a) * 0.27f;
                        c.Fill(p => Circle(p, x, y, 0.025f), Ink);
                    }
                });
                case "arrow_up": return Get("i_arrow_up", 64, c =>
                {
                    var arrow = new[] { V(0.5f, 0.88f), V(0.86f, 0.5f), V(0.64f, 0.5f), V(0.64f, 0.14f), V(0.36f, 0.14f), V(0.36f, 0.5f), V(0.14f, 0.5f) };
                    c.Fill(p => Poly(p, arrow) - 0.03f, Ink);
                    c.FillGradient(p => Poly(p, arrow), new Color(0.85f, 0.55f, 0.1f), new Color(1f, 0.95f, 0.7f));
                });
                default: return null;
            }
        }
    }
}
