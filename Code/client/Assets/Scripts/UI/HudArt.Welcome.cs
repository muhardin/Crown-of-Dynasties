using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.UI
{
    // Ornate pieces for the welcome screen: crimson title plate with diamond caps, parchment
    // plaque, gold-filigree frames, a bright gold button, laurels and a soft glow.
    public static partial class HudArt
    {
        private static readonly Color Ink = new Color(0.05f, 0.03f, 0.02f);
        private static readonly Color GoldLight = new Color(1f, 0.88f, 0.52f);

        // Bounds are in the source artwork's bottom-left pixel coordinates.
        private static readonly Rect[] CourtRegions =
        {
            new Rect(20, 994, 384, 149), new Rect(431, 1009, 392, 90), new Rect(843, 1006, 403, 97),
            new Rect(49, 463, 322, 363), new Rect(465, 463, 323, 345), new Rect(884, 462, 323, 347),
            new Rect(48, 46, 322, 344), new Rect(465, 46, 323, 344), new Rect(938, 116, 214, 207)
        };
        private static readonly Sprite[] CourtSprites = new Sprite[CourtRegions.Length];
        private static Texture2D courtTexture;
        private static Sprite courtPanel;

        public static Sprite WelcomePortraitFade => Get("welcome_portrait_fade", 64, canvas =>
        {
            canvas.FillGradient(_ => -1, Color.white, new Color(1, 1, 1, 0));
        });

        public static Sprite IntroSpeaker(bool muted) => Get(muted ? "intro_muted" : "intro_speaker", 64, canvas =>
        {
            canvas.Fill(p => Poly(p, new[] { V(.12f, .39f), V(.29f, .39f), V(.49f, .22f),
                V(.49f, .78f), V(.29f, .61f), V(.12f, .61f) }), Color.white);
            if (muted)
            {
                canvas.Fill(p => Segment(p, .61f, .39f, .86f, .61f, .031f), Color.white);
                canvas.Fill(p => Segment(p, .61f, .61f, .86f, .39f, .031f), Color.white);
                return;
            }
            canvas.Fill(p => Mathf.Max(Mathf.Abs(Circle(p, .46f, .5f, .22f)) - .024f, .55f - p.x), Color.white);
            canvas.Fill(p => Mathf.Max(Mathf.Abs(Circle(p, .46f, .5f, .38f)) - .024f, .60f - p.x), Color.white);
        });

        public static Sprite CourtCrest => CourtSprite(0) ?? WelcomeCrown;
        public static Sprite CourtTitle => CourtSprite(1, new Vector4(27, 18, 27, 18)) ?? TitlePlate;
        public static Sprite CourtAction => CourtSprite(2, new Vector4(57, 29, 57, 29)) ?? GoldButton;
        public static Sprite CourtCheckbox => CourtSprite(8) ?? CheckBox(false);
        public static Sprite CourtBanner(int nationIndex) => CourtSprite(3 + nationIndex);

        public static void DressCourtPanel(Image image)
        {
            if (courtPanel == null)
            {
                var texture = Resources.Load<Texture2D>("Art/court-panel");
                if (texture != null)
                {
                    var scale = new Vector2(texture.width / 1261f, texture.height / 1247f);
                    courtPanel = Sprite.Create(texture, new Rect(30 * scale.x, 51 * scale.y, 1199 * scale.x, 1148 * scale.y),
                        new Vector2(.5f, .5f), 100, 0, SpriteMeshType.FullRect, new Vector4(162 * scale.x, 162 * scale.y, 162 * scale.x, 162 * scale.y));
                }
            }
            Dress(image, courtPanel ?? OrnateFrame);
            if (courtPanel != null) image.pixelsPerUnitMultiplier = 4.5f;
        }

        private static Sprite CourtSprite(int index, Vector4 border = default)
        {
            if (CourtSprites[index] != null) return CourtSprites[index];
            if (courtTexture == null) courtTexture = Resources.Load<Texture2D>("Art/court-controls");
            if (courtTexture == null) return null;
            var region = CourtRegions[index];
            float scale = courtTexture.width / 1254f;
            var rect = new Rect(region.x * scale, region.y * scale, region.width * scale, region.height * scale);
            var sprite = Sprite.Create(courtTexture, rect, new Vector2(.5f, .5f), 100, 0, SpriteMeshType.FullRect, border * scale);
            return CourtSprites[index] = sprite;
        }

        public static Sprite CourtTick => Get("court_tick", 48, c =>
        {
            c.Fill(p => Mathf.Min(Segment(p, .22f, .51f, .43f, .3f, .07f), Segment(p, .43f, .3f, .81f, .75f, .07f)), Ink);
            c.FillGradient(p => Mathf.Min(Segment(p, .22f, .51f, .43f, .3f, .043f), Segment(p, .43f, .3f, .81f, .75f, .043f)), GoldRim, GoldLight);
        });

        public static Sprite WelcomeCrown => Get("welcome_crown", 160, c =>
        {
            var silhouette = new[] { V(.08f,.69f), V(.27f,.53f), V(.33f,.71f), V(.43f,.59f),
                V(.5f,.93f), V(.57f,.59f), V(.67f,.71f), V(.73f,.53f), V(.92f,.69f),
                V(.8f,.23f), V(.2f,.23f) };
            c.Fill(p => Poly(p, silhouette) - .022f, Ink);
            c.FillGradient(p => Poly(p, silhouette), GoldDeep, GoldLight);
            c.Fill(p => Segment(p, .21f,.32f,.79f,.32f,.019f), GoldLight);
            c.Fill(p => Ellipse(p, .5f,.24f,.32f,.065f,0), GoldDeep);
            c.FillGradient(p => Ellipse(p, .5f,.25f,.29f,.035f,0), GoldDeep, GoldLight);
            c.Fill(p => Diamond(p,.5f,.66f,.068f), GoldLight);
            c.FillGradient(p => Diamond(p,.5f,.66f,.047f), new Color(.4f,.04f,.04f), new Color(1f,.37f,.2f));
            c.Fill(p => Diamond(p,.5f,.47f,.049f), GoldLight);
            c.FillGradient(p => Diamond(p,.5f,.47f,.032f), new Color(.45f,.05f,.03f), new Color(1f,.45f,.18f));
        });

        public static Sprite TitlePlate => SlicedOrnate("title_plate", 64, 20, new Color(0.22f, 0.03f, 0.04f), new Color(0.46f, 0.08f, 0.08f), false);
        public static Sprite OrnateFrame => SlicedOrnate("ornate_frame", 96, 30, new Color(0.06f, 0.08f, 0.12f), new Color(0.11f, 0.13f, 0.18f), true);
        public static Sprite BronzeFrame => SlicedOrnate("bronze_frame", 96, 30, new Color(0.12f, 0.08f, 0.05f), new Color(0.27f, 0.19f, 0.1f), true);
        public static Sprite HeroCardFrame => SlicedOrnate("hero_frame", 96, 30, new Color(0.09f, 0.06f, 0.05f), new Color(0.2f, 0.13f, 0.09f), true);

        // Gold rim, deep gold, a dark gap, a thin inner gold line and the body; ornate frames add
        // small gold diamonds in the corners.
        private static Sprite SlicedOrnate(string key, int n, int border, Color bottom, Color top, bool corners)
        {
            if (cache.TryGetValue(key, out var s)) return s;
            var c = new Canvas(n);
            float b = border / (float)n;
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.5f, 0.06f), Ink);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.485f, 0.485f, 0.05f), GoldDeep, GoldLight);
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.455f, 0.455f, 0.04f), GoldDeep);
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.44f, 0.44f, 0.035f), Ink);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.43f, 0.43f, 0.03f), bottom, top);
            float inset = 0.5f - b * 0.62f;
            c.Fill(p => Mathf.Abs(RoundBox(p, 0.5f, 0.5f, inset, inset, 0.02f)) - 0.004f, new Color(GoldRim.r, GoldRim.g, GoldRim.b, 0.55f));
            if (corners)
                foreach (var x in new[] { b * 0.38f, 1 - b * 0.38f })
                foreach (var y in new[] { b * 0.38f, 1 - b * 0.38f })
                {
                    float cx = x, cy = y;
                    c.Fill(p => Diamond(p, cx, cy, 0.06f), Ink);
                    c.Fill(p => Diamond(p, cx, cy, 0.045f), GoldLight);
                    c.Fill(p => Diamond(p, cx, cy, 0.018f), GoldDeep);
                }
            s = c.ToSprite(new Vector4(border, border, border, border));
            cache[key] = s;
            return s;
        }

        public static Sprite Parchment
        {
            get
            {
                if (cache.TryGetValue("parchment", out var s)) return s;
                var c = new Canvas(48);
                c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.5f, 0.12f), Ink);
                c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.46f, 0.46f, 0.1f), GoldDeep, GoldLight);
                c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.4f, 0.4f, 0.08f), new Color(0.74f, 0.62f, 0.42f), new Color(0.95f, 0.88f, 0.7f));
                s = c.ToSprite(new Vector4(14, 14, 14, 14));
                cache["parchment"] = s;
                return s;
            }
        }

        public static Sprite GoldButton
        {
            get
            {
                if (cache.TryGetValue("gold_button", out var s)) return s;
                var c = new Canvas(64);
                c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.5f, 0.1f), Ink);
                c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.47f, 0.47f, 0.09f), new Color(0.5f, 0.3f, 0.07f), GoldLight);
                c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.41f, 0.41f, 0.07f), new Color(0.74f, 0.45f, 0.1f), new Color(1f, 0.8f, 0.36f));
                c.Fill(p => RoundBox(p, 0.5f, 0.78f, 0.4f, 0.12f, 0.06f), new Color(1f, 0.95f, 0.75f, 0.28f));
                c.Fill(p => Mathf.Abs(RoundBox(p, 0.5f, 0.5f, 0.37f, 0.37f, 0.05f)) - 0.006f, new Color(0.45f, 0.26f, 0.05f, 0.7f));
                s = c.ToSprite(new Vector4(20, 20, 20, 20));
                cache["gold_button"] = s;
                return s;
            }
        }

        // Diamond end cap: crimson gem for the title plate, blue gem for the gold button.
        public static Sprite DiamondCap(bool blue) => Get(blue ? "cap_blue" : "cap_red", 64, c =>
        {
            c.Fill(p => Diamond(p, 0.5f, 0.5f, 0.48f), Ink);
            c.FillGradient(p => Diamond(p, 0.5f, 0.5f, 0.42f), GoldDeep, GoldLight);
            c.FillGradient(p => Diamond(p, 0.5f, 0.5f, 0.24f), blue ? new Color(0.05f, 0.3f, 0.5f) : new Color(0.35f, 0.03f, 0.04f), blue ? new Color(0.4f, 0.8f, 1f) : new Color(0.85f, 0.18f, 0.15f));
            c.Fill(p => Circle(p, 0.44f, 0.58f, 0.05f), new Color(1f, 1f, 1f, 0.6f));
        });

        // A laurel branch curving up to the right (flip the image for the left side).
        public static Sprite Laurel => Get("laurel", 96, c =>
        {
            c.Fill(p => Mathf.Max(Ring(p, 0.82f, 0.5f, 0.38f, 0.018f), p.x - 0.7f), Ink);
            for (int i = 0; i < 6; i++)
            {
                float a = Mathf.Lerp(-1.0f, 1.1f, i / 5f);
                float x = 0.82f - Mathf.Cos(a) * 0.38f, y = 0.5f + Mathf.Sin(a) * 0.38f;
                float lx = x - Mathf.Cos(a) * 0.08f, ly = y + Mathf.Sin(a) * 0.08f;
                float rx = x + Mathf.Cos(a) * 0.08f, ry = y - Mathf.Sin(a) * 0.08f + 0.02f;
                c.Fill(p => Ellipse(p, lx, ly, 0.09f, 0.035f, a + 0.9f), Ink);
                c.FillGradient(p => Ellipse(p, lx, ly, 0.075f, 0.024f, a + 0.9f), GoldDeep, GoldLight);
                c.Fill(p => Ellipse(p, rx, ry, 0.09f, 0.035f, a - 0.6f), Ink);
                c.FillGradient(p => Ellipse(p, rx, ry, 0.075f, 0.024f, a - 0.6f), GoldDeep, GoldLight);
            }
        });

        // Soft round glow (white; tint it).
        public static Sprite Glow => Get("glow", 128, c =>
        {
            for (int i = 0; i < 14; i++)
            {
                float r = 0.5f - i * 0.032f;
                c.Fill(p => Circle(p, 0.5f, 0.5f, r), new Color(1f, 1f, 1f, 0.075f));
            }
        });

        private static Sprite ExtraIcon(string name)
        {
            switch (name)
            {
                case "menu": return Get("i_menu", 64, c =>
                {
                    for (int k = 0; k < 3; k++)
                    {
                        float y = 0.32f + k * 0.18f;
                        c.Fill(p => Segment(p, 0.24f, y, 0.76f, y, 0.06f), Ink);
                        c.FillGradient(p => Segment(p, 0.24f, y, 0.76f, y, 0.04f), GoldDeep, GoldLight);
                    }
                });
                case "heart": return Get("i_heart", 64, c =>
                {
                    System.Func<Vector2, float> heart = p => Mathf.Min(Mathf.Min(Circle(p, 0.37f, 0.6f, 0.17f), Circle(p, 0.63f, 0.6f, 0.17f)),
                        Poly(p, new[] { V(0.22f, 0.55f), V(0.78f, 0.55f), V(0.5f, 0.18f) }));
                    c.Fill(p => heart(p) - 0.03f, Ink);
                    c.FillGradient(heart, new Color(0.6f, 0.08f, 0.08f), new Color(0.95f, 0.35f, 0.3f));
                    c.Fill(p => Circle(p, 0.36f, 0.66f, 0.05f), new Color(1f, 1f, 1f, 0.5f));
                });
                case "back": return Get("i_back", 64, c =>
                {
                    c.Fill(p => Mathf.Min(Segment(p, 0.26f, 0.5f, 0.48f, 0.72f, 0.07f), Mathf.Min(Segment(p, 0.26f, 0.5f, 0.48f, 0.28f, 0.07f), Segment(p, 0.28f, 0.5f, 0.76f, 0.5f, 0.07f))), Ink);
                    c.FillGradient(p => Mathf.Min(Segment(p, 0.26f, 0.5f, 0.48f, 0.72f, 0.045f), Mathf.Min(Segment(p, 0.26f, 0.5f, 0.48f, 0.28f, 0.045f), Segment(p, 0.28f, 0.5f, 0.76f, 0.5f, 0.045f))), GoldDeep, GoldLight);
                });
                default: return DesignIcon(name);
            }
        }

        private static float Diamond(Vector2 p, float cx, float cy, float r) => (Mathf.Abs(p.x - cx) + Mathf.Abs(p.y - cy) - r) * 0.7071f;
    }
}
