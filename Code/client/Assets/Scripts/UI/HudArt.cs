using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.UI
{
    // Drawn-in-code HUD art in the city mockup's style: dark frames with a gold rim, navy and crimson
    // buttons, round gold-ringed buttons, and small icons for resources, the bottom bar and the
    // building badges. Everything is drawn once with anti-aliased distance shapes and cached.
    // Placeholder until painted icons arrive: swap a sprite here and every user picks it up.
    public static partial class HudArt
    {
        // Kit colours are UITheme tokens (§22.3).
        public static Color GoldRim => UITheme.Frame;
        public static Color GoldDeep => UITheme.FrameDeep;
        public static Color Night => UITheme.Surface;
        public static readonly Color Navy = new Color(0.12f, 0.16f, 0.25f);
        public static readonly Color Crimson = new Color(0.55f, 0.1f, 0.1f);

        private static readonly Dictionary<string, Sprite> cache = new Dictionary<string, Sprite>();

        // ------------------------------------------------------------------ frames and buttons

        public static Sprite BagGold => Sliced("bag-gold", new Color(.30f, .18f, .07f), new Color(.62f, .42f, .16f));
        public static Sprite BagGreen => Sliced("bag-green", new Color(.07f, .22f, .14f), new Color(.20f, .43f, .24f));
        public static Sprite BagBackdrop => Get("bag-backdrop", 128, c =>
        {
            c.FillGradient(_ => -1, new Color(.035f, .086f, .135f), new Color(.073f, .15f, .215f));
            c.Fill(p => Ellipse(p, .49f, .57f, .73f, .57f, 0), new Color(.24f, .40f, .50f, .12f));
        });

        public static Sprite BagItem(string icon) => icon switch
        {
            "food" or "timber" or "stone" => Get("bag-art-" + icon, 192, c =>
            {
                // Draw a bound supply sack around the resource emblem.
                Color leather = new(.22f, .12f, .063f);
                Color ochre = new(.61f, .39f, .20f);
                c.Fill(p => Ellipse(p, .51f, .13f, .37f, .075f, 0), new Color(.02f, .03f, .05f, .53f));
                c.Fill(p => Ellipse(p, .50f, .43f, .32f, .32f, 0), leather);
                c.FillGradient(p => Ellipse(p, .49f, .45f, .298f, .30f, 0), ochre, new Color(.89f, .71f, .43f));
                c.FillGradient(p => Poly(p, new[] { V(.32f, .68f), V(.27f, .88f), V(.69f, .91f), V(.65f, .68f) }),
                    ochre, new Color(.92f, .74f, .45f));
                c.Fill(p => Segment(p, .31f, .715f, .66f, .72f, .025f), leather);
                c.Fill(p => Segment(p, .32f, .73f, .65f, .735f, .011f), GoldRim);
                c.Fill(p => Diamond(p, .49f, .44f, .18f), leather);
                c.FillGradient(p => Diamond(p, .49f, .44f, .155f), GoldDeep, GoldLight);
                if (icon == "food")
                {
                    c.Fill(p => Segment(p, .455f, .365f, .53f, .51f, .012f), leather);
                    for (int j = 0; j < 3; j++)
                    {
                        float x = .46f + j * .022f, y = .408f + j * .031f;
                        c.Fill(p => Ellipse(p, x, y, .022f, .011f, -.6f), leather);
                        c.Fill(p => Ellipse(p, x + .035f, y, .021f, .011f, .64f), leather);
                    }
                }
                else if (icon == "stone")
                    c.Fill(p => Poly(p, new[] { V(.41f, .39f), V(.42f, .47f), V(.49f, .53f), V(.57f, .46f), V(.55f, .39f) }), leather);
                else
                {
                    c.Fill(p => Segment(p, .43f, .39f, .55f, .49f, .026f), leather);
                    c.Fill(p => Circle(p, .43f, .39f, .016f), GoldRim);
                }
            }),
            "hourglass" => Get("bag-art-hourglass", 192, c =>
            {
                c.Fill(p => Ellipse(p, .5f, .12f, .32f, .067f, 0), new Color(.035f, .05f, .07f, .62f));
                var glass = new[] { V(.28f, .80f), V(.72f, .80f), V(.65f, .61f), V(.54f, .5f),
                    V(.65f, .39f), V(.72f, .20f), V(.28f, .20f), V(.35f, .39f), V(.46f, .50f), V(.35f, .61f) };
                c.FillGradient(p => Poly(p, glass), new Color(.22f, .45f, .57f), new Color(.72f, .91f, .98f));
                c.FillGradient(p => Poly(p, new[] { V(.35f, .25f), V(.50f, .37f), V(.66f, .25f) }), GoldDeep, GoldLight);
                c.FillGradient(p => Poly(p, new[] { V(.36f, .67f), V(.64f, .67f), V(.50f, .52f) }), GoldDeep, GoldLight);
                c.Fill(p => Segment(p, .50f, .51f, .50f, .34f, .006f), GoldLight);
                foreach (float y in new[] { .19f, .81f })
                {
                    c.FillGradient(p => RoundBox(p, .50f, y, .28f, .048f, .033f), GoldDeep, GoldLight);
                    c.Fill(p => Segment(p, .29f, y + .011f, .71f, y + .011f, .006f), GoldLight);
                }
            }),
            _ => Icon(icon)
        };

        public static Sprite Frame => Sliced("frame", Night, new Color(0.11f, 0.12f, 0.15f));
        // One frame language for every nation (§22.1, §22.8): the old per-nation faces are the shared kit now.
        public static Sprite IndonesiaFrame => Frame;
        public static Sprite IndonesiaButton => ButtonSecondary;
        public static Sprite ButtonNavy => ButtonSecondary;
        public static Sprite ButtonCrimson => Sliced("crimson", new Color(0.4f, 0.06f, 0.06f), new Color(0.66f, 0.14f, 0.12f));
        public static Sprite ButtonBronze => Sliced("bronze", new Color(0.3f, 0.19f, 0.09f), new Color(0.47f, 0.31f, 0.15f));

        // Applies the gold-rimmed frame to a plate or button image.
        public static void Dress(Image image, Sprite sprite)
        {
            if (image == null) return;
            image.sprite = sprite;
            image.type = Image.Type.Sliced;
            image.color = Color.white;
        }

        public static void DressButton(Button b, bool primary = false)
        {
            if (b == null) return;
            Dress(b.GetComponent<Image>(), primary ? ButtonPrimary : ButtonSecondary);
        }

        // A round gold-ringed button face.
        public static Sprite Round => RoundFace(false);

        public static Sprite RoundFace(bool indonesia) => RoundShared; // one round face for every nation (§22.8)

        private static Sprite RoundShared => Get("round", 128, c =>
        {
            c.Fill(p => Circle(p, 0.5f, 0.5f, 0.48f), new Color(0.1f, 0.07f, 0.03f));
            c.Fill(p => Circle(p, 0.5f, 0.5f, 0.455f), GoldRim);
            c.Fill(p => Circle(p, 0.5f, 0.5f, 0.41f), GoldDeep);
            c.Fill(p => Circle(p, 0.5f, 0.5f, 0.39f), new Color(0.13f, 0.2f, 0.33f));
            c.Fill(p => Circle(p, 0.5f, 0.56f, 0.3f), new Color(0.18f, 0.27f, 0.42f, 0.55f));
        });

        // Battle tokens: a dark rim, a gold (or iron) ring and a coloured face with a soft top light.
        public static Sprite TokenRebel => Token("t_rebel", new Color(0.55f, 0.36f, 0.2f), new Color(0.42f, 0.07f, 0.07f), new Color(0.75f, 0.16f, 0.12f));
        public static Sprite TokenBoss => Token("t_boss", GoldRim, new Color(0.3f, 0.03f, 0.05f), new Color(0.6f, 0.08f, 0.1f));
        public static Sprite TokenAlly => Token("t_ally", GoldRim, new Color(0.08f, 0.2f, 0.38f), new Color(0.2f, 0.45f, 0.72f));
        public static Sprite TokenRaider => Token("t_raider", new Color(0.6f, 0.42f, 0.2f), new Color(0.55f, 0.25f, 0.04f), new Color(0.92f, 0.55f, 0.14f));
        public static Sprite TokenShield => Token("t_shield", new Color(0.5f, 0.5f, 0.52f), new Color(0.2f, 0.2f, 0.24f), new Color(0.45f, 0.42f, 0.44f));
        public static Sprite TokenTower => Token("t_tower", GoldRim, new Color(0.22f, 0.16f, 0.1f), new Color(0.45f, 0.34f, 0.2f));
        public static Sprite TokenFallen => Token("t_fallen", new Color(0.35f, 0.35f, 0.35f), new Color(0.15f, 0.15f, 0.15f), new Color(0.3f, 0.3f, 0.3f));

        private static Sprite Token(string key, Color ring, Color bottom, Color top) => Get(key, 96, c =>
        {
            c.Fill(p => Circle(p, 0.5f, 0.5f, 0.49f), new Color(0.05f, 0.03f, 0.02f, 0.95f));
            c.Fill(p => Circle(p, 0.5f, 0.5f, 0.45f), ring);
            c.FillGradient(p => Circle(p, 0.5f, 0.5f, 0.38f), bottom, top);
            c.Fill(p => Ellipse(p, 0.5f, 0.66f, 0.24f, 0.12f, 0f), new Color(1f, 1f, 1f, 0.16f));
        });

        public static Sprite TacticalRing => Get("tactical_ring", 96, c =>
        {
            c.Fill(p => Ring(p, .5f, .5f, .46f, .029f), new Color(.09f, .07f, .04f));
            c.Fill(p => Ring(p, .5f, .5f, .46f, .014f), Color.white);
        });

        public static Sprite UltimateRing => Get("ultimate_ring", 128, c =>
        {
            c.Fill(p => Ring(p, .5f, .5f, .476f, .012f), Color.white);
        });

        public static Sprite UltimateHeavyRing => Get("ultimate_heavy_ring", 128, c =>
        {
            c.Fill(p => Ring(p, .5f, .5f, .467f, .026f), Color.white);
        });

        public static Sprite UltimateSeal => Get("ultimate_seal", 96, c =>
        {
            c.Fill(p => Mathf.Abs(Diamond(p, .5f, .5f, .46f)) - .021f, Color.white);
        });

        public static Sprite ParangTrail => Get("parang_trail", 128, c =>
        {
            c.Fill(p => Poly(p, new[] { V(.01f, .50f), V(.67f, .07f), V(.99f, .51f), V(.70f, .74f) }),
                new Color(1f, .25f, .07f, .5f));
            c.Fill(p => Poly(p, new[] { V(.06f, .50f), V(.71f, .29f), V(.99f, .51f), V(.69f, .69f) }),
                new Color(1f, .63f, .18f, .91f));
            c.Fill(p => Poly(p, new[] { V(.16f, .49f), V(.73f, .42f), V(.99f, .51f), V(.74f, .58f) }),
                Color.white);
        });

        // A round stone platform for a defense point: worn stone ring, darker inner floor.
        public static Sprite StonePad => Get("stone_pad", 128, c =>
        {
            c.Fill(p => Circle(p, 0.5f, 0.5f, 0.49f), new Color(0, 0, 0, 0.55f));
            c.FillGradient(p => Circle(p, 0.5f, 0.5f, 0.46f), new Color(0.36f, 0.33f, 0.29f), new Color(0.62f, 0.58f, 0.5f));
            for (int i = 0; i < 12; i++)
            {
                float a = i * Mathf.PI * 2f / 12f;
                float x = 0.5f + Mathf.Cos(a) * 0.405f, y = 0.5f + Mathf.Sin(a) * 0.405f;
                c.Fill(p => Circle(p, x, y, 0.012f), new Color(0.2f, 0.18f, 0.16f, 0.6f));
            }
            c.Fill(p => Ring(p, 0.5f, 0.5f, 0.355f, 0.008f), new Color(0.22f, 0.2f, 0.17f, 0.9f));
            c.FillGradient(p => Circle(p, 0.5f, 0.5f, 0.345f), new Color(0.2f, 0.17f, 0.13f, 0.92f), new Color(0.3f, 0.26f, 0.2f, 0.92f));
        });

        // ------------------------------------------------------------------ welcome screen

        // Gold ribbon band (9-sliced) and its folded tail.
        public static Sprite Ribbon
        {
            get
            {
                if (cache.TryGetValue("ribbon", out var s)) return s;
                var c = new Canvas(64);
                c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.42f, 0.04f), new Color(0.35f, 0.2f, 0.05f));
                c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.37f, 0.03f), new Color(0.78f, 0.5f, 0.12f), new Color(1f, 0.82f, 0.38f));
                c.Fill(p => RoundBox(p, 0.5f, 0.8f, 0.5f, 0.025f, 0.01f), new Color(1f, 0.93f, 0.65f, 0.8f));
                c.Fill(p => RoundBox(p, 0.5f, 0.2f, 0.5f, 0.025f, 0.01f), new Color(0.55f, 0.32f, 0.07f, 0.8f));
                s = c.ToSprite(new Vector4(4, 16, 4, 16));
                cache["ribbon"] = s;
                return s;
            }
        }

        public static Sprite RibbonTail => Get("ribbon_tail", 96, c =>
        {
            c.Fill(p => Poly(p, new[] { V(0.02f, 0.86f), V(0.98f, 0.86f), V(0.98f, 0.14f), V(0.02f, 0.14f), V(0.3f, 0.5f) }), new Color(0.35f, 0.2f, 0.05f));
            c.FillGradient(p => Poly(p, new[] { V(0.1f, 0.8f), V(0.98f, 0.8f), V(0.98f, 0.2f), V(0.1f, 0.2f), V(0.36f, 0.5f) }), new Color(0.6f, 0.36f, 0.08f), new Color(0.88f, 0.62f, 0.2f));
        });

        // A hanging cloth banner with a gold rod and a notched bottom, in the given colours.
        public static Sprite Pennant(string key, Color bottom, Color top) => Get("pennant_" + key, 160, c =>
        {
            var outline = new[] { V(0.08f, 0.9f), V(0.92f, 0.9f), V(0.92f, 0.16f), V(0.5f, 0.03f), V(0.08f, 0.16f) };
            var cloth = new[] { V(0.13f, 0.88f), V(0.87f, 0.88f), V(0.87f, 0.19f), V(0.5f, 0.08f), V(0.13f, 0.19f) };
            c.Fill(p => Poly(p, outline), new Color(0.3f, 0.18f, 0.05f));
            c.Fill(p => Poly(p, cloth), GoldRim);
            c.FillGradient(p => Poly(p, new[] { V(0.17f, 0.86f), V(0.83f, 0.86f), V(0.83f, 0.21f), V(0.5f, 0.12f), V(0.17f, 0.21f) }), bottom, top);
            c.Fill(p => Poly(p, new[] { V(0.17f, 0.86f), V(0.83f, 0.86f), V(0.83f, 0.78f), V(0.17f, 0.7f) }), new Color(1f, 1f, 1f, 0.12f));
            c.Fill(p => RoundBox(p, 0.5f, 0.91f, 0.48f, 0.035f, 0.02f), new Color(0.3f, 0.18f, 0.05f));
            c.FillGradient(p => RoundBox(p, 0.5f, 0.91f, 0.46f, 0.022f, 0.015f), GoldDeep, new Color(1f, 0.88f, 0.5f));
        });

        // A square tick box; ticked adds a green check.
        public static Sprite CheckBox(bool ticked) => Get(ticked ? "check_on" : "check_off", 64, c =>
        {
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.42f, 0.42f, 0.08f), new Color(0.06f, 0.05f, 0.04f));
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.38f, 0.38f, 0.07f), GoldRim);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.33f, 0.33f, 0.06f), new Color(0.1f, 0.13f, 0.2f), new Color(0.18f, 0.24f, 0.36f));
            if (ticked)
            {
                c.Fill(p => Mathf.Min(Segment(p, 0.27f, 0.52f, 0.44f, 0.33f, 0.07f), Segment(p, 0.44f, 0.33f, 0.78f, 0.74f, 0.07f)), new Color(0.05f, 0.2f, 0.05f));
                c.Fill(p => Mathf.Min(Segment(p, 0.28f, 0.52f, 0.44f, 0.34f, 0.045f), Segment(p, 0.44f, 0.34f, 0.77f, 0.73f, 0.045f)), new Color(0.4f, 0.9f, 0.35f));
            }
        });

        private static Sprite Sliced(string key, Color bottom, Color top)
        {
            if (cache.TryGetValue(key, out var s)) return s;
            const int n = 48;
            var c = new Canvas(n);
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.5f, 0.5f, 0.16f), new Color(0.04f, 0.03f, 0.02f));
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.47f, 0.47f, 0.14f), GoldRim);
            c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.43f, 0.43f, 0.12f), GoldDeep);
            c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.41f, 0.41f, 0.11f), bottom, top);
            s = c.ToSprite(new Vector4(15, 15, 15, 15));
            cache[key] = s;
            return s;
        }

        // ------------------------------------------------------------------ icons

        public static Sprite Icon(string name)
        {
            if (name == "gear") return Gear;
            var painted = PaintedIcon(name);
            if (painted != null) return painted;
            switch (name)
            {
                case "gold": return Get("i_gold", 64, c =>
                {
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.42f), new Color(0.62f, 0.42f, 0.1f));
                    c.Fill(p => Circle(p, 0.5f, 0.52f, 0.37f), new Color(0.98f, 0.78f, 0.28f));
                    c.Fill(p => Ring(p, 0.5f, 0.52f, 0.25f, 0.03f), new Color(0.78f, 0.55f, 0.15f));
                    c.Fill(p => Circle(p, 0.4f, 0.65f, 0.07f), new Color(1f, 0.95f, 0.75f, 0.8f));
                });
                case "timber": return Get("i_timber", 64, c =>
                {
                    c.Fill(p => Segment(p, 0.2f, 0.3f, 0.7f, 0.62f, 0.17f), new Color(0.47f, 0.27f, 0.12f));
                    c.Fill(p => Segment(p, 0.22f, 0.36f, 0.66f, 0.64f, 0.06f), new Color(0.6f, 0.37f, 0.18f));
                    c.Fill(p => Circle(p, 0.72f, 0.63f, 0.17f), new Color(0.86f, 0.62f, 0.37f));
                    c.Fill(p => Ring(p, 0.72f, 0.63f, 0.09f, 0.02f), new Color(0.6f, 0.38f, 0.18f));
                });
                case "stone": return Get("i_stone", 64, c =>
                {
                    c.Fill(p => Poly(p, new[] { V(0.14f, 0.3f), V(0.3f, 0.72f), V(0.62f, 0.84f), V(0.88f, 0.55f), V(0.78f, 0.2f), V(0.4f, 0.14f) }), new Color(0.48f, 0.5f, 0.52f));
                    c.Fill(p => Poly(p, new[] { V(0.3f, 0.7f), V(0.62f, 0.82f), V(0.84f, 0.56f), V(0.52f, 0.5f) }), new Color(0.75f, 0.77f, 0.78f));
                });
                case "ore": return Get("i_ore", 64, c =>
                {
                    c.Fill(p => Poly(p, new[] { V(0.5f, 0.88f), V(0.88f, 0.68f), V(0.5f, 0.48f), V(0.12f, 0.68f) }), new Color(0.88f, 0.9f, 0.93f));
                    c.Fill(p => Poly(p, new[] { V(0.12f, 0.68f), V(0.5f, 0.48f), V(0.5f, 0.08f), V(0.12f, 0.28f) }), new Color(0.6f, 0.64f, 0.7f));
                    c.Fill(p => Poly(p, new[] { V(0.5f, 0.48f), V(0.88f, 0.68f), V(0.88f, 0.28f), V(0.5f, 0.08f) }), new Color(0.38f, 0.42f, 0.5f));
                });
                case "food": return Get("i_food", 64, c =>
                {
                    var stalk = new Color(0.7f, 0.52f, 0.18f);
                    var grain = new Color(0.97f, 0.78f, 0.3f);
                    c.Fill(p => Segment(p, 0.3f, 0.1f, 0.62f, 0.86f, 0.025f), stalk);
                    for (int i = 0; i < 4; i++)
                    {
                        float t = 0.38f + i * 0.13f;
                        float x = 0.3f + (0.62f - 0.3f) * (t - 0.1f) / 0.76f, y = t;
                        c.Fill(p => Ellipse(p, x - 0.07f, y + 0.01f, 0.06f, 0.1f, -0.6f), grain);
                        c.Fill(p => Ellipse(p, x + 0.07f, y - 0.03f, 0.06f, 0.1f, 0.4f), grain);
                    }
                    c.Fill(p => Ellipse(p, 0.63f, 0.9f, 0.05f, 0.09f, 0.4f), grain);
                });
                case "gems": return Get("i_gems", 64, c =>
                {
                    c.Fill(p => Poly(p, new[] { V(0.22f, 0.66f), V(0.36f, 0.84f), V(0.64f, 0.84f), V(0.78f, 0.66f), V(0.5f, 0.14f) }), new Color(0.78f, 0.18f, 0.5f));
                    c.Fill(p => Poly(p, new[] { V(0.36f, 0.84f), V(0.64f, 0.84f), V(0.7f, 0.66f), V(0.3f, 0.66f) }), new Color(0.98f, 0.55f, 0.8f));
                    c.Fill(p => Poly(p, new[] { V(0.3f, 0.66f), V(0.5f, 0.66f), V(0.5f, 0.14f) }), new Color(0.92f, 0.35f, 0.66f));
                });
                case "hammer": return Get("i_hammer", 64, c =>
                {
                    c.Fill(p => Segment(p, 0.24f, 0.18f, 0.62f, 0.62f, 0.05f), new Color(0.55f, 0.34f, 0.15f));
                    c.Fill(p => Poly(p, new[] { V(0.42f, 0.74f), V(0.62f, 0.94f), V(0.9f, 0.66f), V(0.7f, 0.46f) }), new Color(0.72f, 0.74f, 0.78f));
                    c.Fill(p => Poly(p, new[] { V(0.62f, 0.9f), V(0.86f, 0.66f), V(0.9f, 0.7f), V(0.66f, 0.94f) }), new Color(0.92f, 0.93f, 0.95f));
                });
                case "check": return Get("i_check", 64, c =>
                {
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.46f), new Color(0.08f, 0.3f, 0.12f));
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.41f), new Color(0.22f, 0.66f, 0.3f));
                    c.Fill(p => Math.Min(Segment(p, 0.28f, 0.52f, 0.44f, 0.34f, 0.06f), Segment(p, 0.44f, 0.34f, 0.74f, 0.68f, 0.06f)), Color.white);
                });
                case "cross": return Get("i_cross", 64, c =>
                {
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.46f), new Color(0.4f, 0.04f, 0.05f));
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.41f), new Color(0.86f, 0.16f, 0.17f));
                    c.Fill(p => Math.Min(RoundBox(p, 0.5f, 0.5f, 0.08f, 0.25f, 0.02f), RoundBox(p, 0.5f, 0.5f, 0.25f, 0.08f, 0.02f)), Color.white);
                });
                case "campaign": return Get("i_campaign", 64, c =>
                {
                    var blade = new Color(0.85f, 0.87f, 0.9f);
                    var hilt = new Color(0.86f, 0.66f, 0.3f);
                    c.Fill(p => Segment(p, 0.2f, 0.2f, 0.86f, 0.86f, 0.045f), blade);
                    c.Fill(p => Segment(p, 0.8f, 0.2f, 0.14f, 0.86f, 0.045f), blade);
                    c.Fill(p => Math.Min(Segment(p, 0.16f, 0.36f, 0.36f, 0.16f, 0.04f), Segment(p, 0.64f, 0.16f, 0.84f, 0.36f, 0.04f)), hilt);
                    c.Fill(p => Math.Min(Circle(p, 0.12f, 0.12f, 0.06f), Circle(p, 0.88f, 0.12f, 0.06f)), hilt);
                });
                case "heroes": return Get("i_heroes", 64, c =>
                {
                    var gold = new Color(0.86f, 0.66f, 0.3f);
                    c.Fill(p => Math.Max(Circle(p, 0.5f, 0.45f, 0.34f), 0.32f - p.y), gold);
                    c.Fill(p => RoundBox(p, 0.5f, 0.3f, 0.3f, 0.06f, 0.02f), new Color(0.6f, 0.42f, 0.16f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.52f, 0.04f, 0.2f, 0.02f), new Color(0.6f, 0.42f, 0.16f));
                    c.Fill(p => Ellipse(p, 0.5f, 0.86f, 0.06f, 0.1f, 0f), new Color(0.8f, 0.16f, 0.16f));
                });
                case "bag": return Get("i_bag", 64, c =>
                {
                    c.Fill(p => Ring(p, 0.5f, 0.68f, 0.14f, 0.035f), new Color(0.45f, 0.26f, 0.11f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.4f, 0.32f, 0.26f, 0.1f), new Color(0.66f, 0.39f, 0.16f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.55f, 0.32f, 0.1f, 0.06f), new Color(0.5f, 0.28f, 0.11f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.46f, 0.06f, 0.06f, 0.02f), new Color(0.9f, 0.72f, 0.32f));
                });
                case "guild": return Get("i_guild", 64, c =>
                {
                    c.Fill(p => Poly(p, new[] { V(0.16f, 0.82f), V(0.84f, 0.82f), V(0.8f, 0.42f), V(0.5f, 0.1f), V(0.2f, 0.42f) }), new Color(0.86f, 0.66f, 0.3f));
                    c.Fill(p => Poly(p, new[] { V(0.24f, 0.75f), V(0.76f, 0.75f), V(0.72f, 0.44f), V(0.5f, 0.2f), V(0.28f, 0.44f) }), new Color(0.2f, 0.32f, 0.58f));
                    c.Fill(p => Math.Min(Segment(p, 0.34f, 0.52f, 0.5f, 0.42f, 0.05f), Segment(p, 0.5f, 0.42f, 0.66f, 0.52f, 0.05f)), new Color(0.95f, 0.8f, 0.45f));
                });
                case "shop": return Get("i_shop", 64, c =>
                {
                    c.Fill(p => RoundBox(p, 0.5f, 0.3f, 0.32f, 0.16f, 0.03f), new Color(0.55f, 0.33f, 0.14f));
                    for (int i = 0; i < 4; i++)
                    {
                        float x = 0.26f + i * 0.16f;
                        var col = i % 2 == 0 ? new Color(0.86f, 0.2f, 0.18f) : new Color(0.97f, 0.93f, 0.85f);
                        c.Fill(p => Poly(p, new[] { V(x - 0.08f, 0.84f), V(x + 0.08f, 0.84f), V(x + 0.08f, 0.6f), V(x - 0.08f, 0.6f) }), col);
                    }
                    c.Fill(p => Math.Min(Circle(p, 0.36f, 0.5f, 0.07f), Circle(p, 0.62f, 0.5f, 0.07f)), new Color(0.98f, 0.78f, 0.28f));
                });
                case "map": return Get("i_map", 64, c =>
                {
                    c.Fill(p => Poly(p, new[] { V(0.12f, 0.2f), V(0.36f, 0.3f), V(0.62f, 0.2f), V(0.88f, 0.3f), V(0.88f, 0.62f), V(0.62f, 0.52f), V(0.36f, 0.62f), V(0.12f, 0.52f) }), new Color(0.9f, 0.8f, 0.58f));
                    c.Fill(p => Math.Min(Circle(p, 0.52f, 0.66f, 0.17f), Poly(p, new[] { V(0.38f, 0.6f), V(0.66f, 0.6f), V(0.52f, 0.32f) })), new Color(0.84f, 0.16f, 0.16f));
                    c.Fill(p => Circle(p, 0.52f, 0.67f, 0.07f), Color.white);
                });
                case "city": return Get("i_city", 64, c =>
                {
                    var wall = new Color(0.78f, 0.74f, 0.66f);
                    var roof = new Color(0.8f, 0.55f, 0.18f);
                    c.Fill(p => RoundBox(p, 0.5f, 0.32f, 0.36f, 0.16f, 0.02f), wall);
                    c.Fill(p => Math.Min(RoundBox(p, 0.2f, 0.42f, 0.08f, 0.26f, 0.02f), RoundBox(p, 0.8f, 0.42f, 0.08f, 0.26f, 0.02f)), wall);
                    c.Fill(p => Math.Min(Poly(p, new[] { V(0.08f, 0.66f), V(0.32f, 0.66f), V(0.2f, 0.86f) }), Poly(p, new[] { V(0.68f, 0.66f), V(0.92f, 0.66f), V(0.8f, 0.86f) })), roof);
                    c.Fill(p => Poly(p, new[] { V(0.3f, 0.48f), V(0.7f, 0.48f), V(0.5f, 0.74f) }), roof);
                    c.Fill(p => RoundBox(p, 0.5f, 0.26f, 0.07f, 0.1f, 0.05f), new Color(0.28f, 0.2f, 0.14f));
                });
                case "compass": return Get("i_compass", 96, c =>
                {
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.4f), new Color(0.16f, 0.24f, 0.4f));
                    c.Fill(p => Ring(p, 0.5f, 0.5f, 0.36f, 0.02f), new Color(0.86f, 0.66f, 0.3f));
                    c.Fill(p => Poly(p, new[] { V(0.5f, 0.92f), V(0.57f, 0.57f), V(0.92f, 0.5f), V(0.57f, 0.43f), V(0.5f, 0.08f), V(0.43f, 0.43f), V(0.08f, 0.5f), V(0.43f, 0.57f) }), new Color(0.96f, 0.82f, 0.45f));
                    c.Fill(p => Poly(p, new[] { V(0.5f, 0.92f), V(0.57f, 0.57f), V(0.5f, 0.5f), V(0.43f, 0.57f) }), new Color(0.72f, 0.5f, 0.18f));
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.05f), new Color(0.3f, 0.2f, 0.08f));
                });
                case "search": return Get("i_search", 96, c =>
                {
                    c.Fill(p => Segment(p, 0.62f, 0.38f, 0.86f, 0.14f, 0.07f), new Color(0.55f, 0.34f, 0.15f));
                    c.Fill(p => Circle(p, 0.42f, 0.58f, 0.27f), new Color(0.55f, 0.75f, 0.85f, 0.75f));
                    c.Fill(p => Ring(p, 0.42f, 0.58f, 0.27f, 0.05f), new Color(0.86f, 0.66f, 0.3f));
                    c.Fill(p => Ellipse(p, 0.34f, 0.66f, 0.06f, 0.09f, 0.7f), new Color(1f, 1f, 1f, 0.7f));
                });
                case "chat": return Get("i_chat", 64, c =>
                {
                    c.Fill(p => Math.Min(RoundBox(p, 0.44f, 0.58f, 0.32f, 0.22f, 0.12f), Poly(p, new[] { V(0.22f, 0.42f), V(0.4f, 0.4f), V(0.18f, 0.22f) })), new Color(0.85f, 0.8f, 0.68f));
                    c.Fill(p => Math.Min(Math.Min(Circle(p, 0.32f, 0.58f, 0.04f), Circle(p, 0.44f, 0.58f, 0.04f)), Circle(p, 0.56f, 0.58f, 0.04f)), new Color(0.3f, 0.26f, 0.2f));
                });
                case "sword": return Get("i_sword", 64, c =>
                {
                    c.Fill(p => Segment(p, 0.26f, 0.26f, 0.8f, 0.8f, 0.075f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Segment(p, 0.3f, 0.3f, 0.78f, 0.78f, 0.045f), new Color(0.9f, 0.9f, 0.92f));
                    c.Fill(p => Segment(p, 0.2f, 0.42f, 0.42f, 0.2f, 0.05f), GoldRim);
                    c.Fill(p => Segment(p, 0.15f, 0.15f, 0.27f, 0.27f, 0.05f), GoldDeep);
                });
                case "swords": return Get("i_swords", 64, c =>
                {
                    foreach (var flip in new[] { false, true })
                    {
                        float ax = flip ? 0.8f : 0.2f, bx = flip ? 0.24f : 0.76f, gx1 = flip ? 0.86f : 0.14f, gx2 = flip ? 0.66f : 0.34f;
                        c.Fill(p => Segment(p, ax, 0.2f, bx, 0.8f, 0.07f), new Color(0.12f, 0.08f, 0.05f));
                        c.Fill(p => Segment(p, ax, 0.2f, bx, 0.8f, 0.04f), new Color(0.92f, 0.92f, 0.95f));
                        c.Fill(p => Segment(p, gx1, 0.36f, gx2, 0.16f, 0.045f), GoldRim);
                    }
                });
                case "shield": return Get("i_shield", 64, c =>
                {
                    c.Fill(p => Poly(p, new[] { V(0.18f, 0.84f), V(0.82f, 0.84f), V(0.8f, 0.45f), V(0.5f, 0.1f), V(0.2f, 0.45f) }), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Poly(p, new[] { V(0.24f, 0.78f), V(0.76f, 0.78f), V(0.74f, 0.47f), V(0.5f, 0.18f), V(0.26f, 0.47f) }), GoldRim);
                    c.Fill(p => Segment(p, 0.5f, 0.72f, 0.5f, 0.26f, 0.04f), GoldDeep);
                });
                case "crown": return Get("i_crown", 64, c =>
                {
                    c.Fill(p => Poly(p, new[] { V(0.14f, 0.26f), V(0.86f, 0.26f), V(0.9f, 0.74f), V(0.68f, 0.5f), V(0.5f, 0.82f), V(0.32f, 0.5f), V(0.1f, 0.74f) }), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Poly(p, new[] { V(0.19f, 0.31f), V(0.81f, 0.31f), V(0.83f, 0.62f), V(0.67f, 0.44f), V(0.5f, 0.7f), V(0.33f, 0.44f), V(0.17f, 0.62f) }), GoldRim);
                });
                case "bolt": return Get("i_bolt", 96, c =>
                {
                    c.Fill(p => Ellipse(p, 0.5f, 0.5f, 0.46f, 0.1f, 0f), new Color(1f, 0.8f, 0.35f, 0.35f));
                    c.Fill(p => Segment(p, 0.08f, 0.5f, 0.72f, 0.5f, 0.022f), new Color(0.45f, 0.3f, 0.15f));
                    c.Fill(p => Poly(p, new[] { V(0.66f, 0.42f), V(0.96f, 0.5f), V(0.66f, 0.58f) }), new Color(0.95f, 0.93f, 0.85f));
                    c.Fill(p => Poly(p, new[] { V(0.06f, 0.5f), V(0.16f, 0.4f), V(0.2f, 0.5f), V(0.16f, 0.6f) }), new Color(0.75f, 0.15f, 0.1f));
                });
                case "burst": return Get("i_burst", 96, c =>
                {
                    var pts = new Vector2[16];
                    for (int k = 0; k < 16; k++)
                    {
                        float a = k * Mathf.PI / 8f, r = k % 2 == 0 ? 0.48f : 0.2f;
                        pts[k] = V(0.5f + Mathf.Cos(a) * r, 0.5f + Mathf.Sin(a) * r);
                    }
                    c.Fill(p => Poly(p, pts), new Color(1f, 0.6f, 0.2f, 0.9f));
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.17f), new Color(1f, 0.95f, 0.7f));
                });
                case "chevrons": return Get("i_chevrons", 64, c =>
                {
                    for (int k = 0; k < 2; k++)
                    {
                        float x = 0.3f + k * 0.26f;
                        c.Fill(p => Segment(p, x, 0.22f, x + 0.2f, 0.5f, 0.075f), new Color(0.15f, 0.08f, 0.03f));
                        c.Fill(p => Segment(p, x + 0.2f, 0.5f, x, 0.78f, 0.075f), new Color(0.15f, 0.08f, 0.03f));
                        c.Fill(p => Segment(p, x, 0.22f, x + 0.2f, 0.5f, 0.045f), new Color(1f, 0.92f, 0.75f));
                        c.Fill(p => Segment(p, x + 0.2f, 0.5f, x, 0.78f, 0.045f), new Color(1f, 0.92f, 0.75f));
                    }
                });
                case "bow": return Get("i_bow", 64, c =>
                {
                    c.Fill(p => Mathf.Max(Ring(p, 0.3f, 0.5f, 0.36f, 0.05f), 0.3f - p.x), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Mathf.Max(Ring(p, 0.3f, 0.5f, 0.36f, 0.028f), 0.3f - p.x), GoldRim);
                    c.Fill(p => Segment(p, 0.3f, 0.15f, 0.3f, 0.85f, 0.012f), new Color(0.95f, 0.92f, 0.85f));
                    c.Fill(p => Segment(p, 0.2f, 0.5f, 0.86f, 0.5f, 0.022f), new Color(0.95f, 0.92f, 0.85f));
                    c.Fill(p => Poly(p, new[] { V(0.78f, 0.42f), V(0.94f, 0.5f), V(0.78f, 0.58f) }), new Color(0.95f, 0.92f, 0.85f));
                });
                case "cannon": return Get("i_cannon", 64, c =>
                {
                    c.Fill(p => Segment(p, 0.25f, 0.42f, 0.82f, 0.66f, 0.13f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Segment(p, 0.25f, 0.42f, 0.82f, 0.66f, 0.095f), new Color(0.72f, 0.5f, 0.22f));
                    c.Fill(p => Circle(p, 0.35f, 0.3f, 0.17f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Circle(p, 0.35f, 0.3f, 0.12f), new Color(0.45f, 0.3f, 0.15f));
                    c.Fill(p => Circle(p, 0.35f, 0.3f, 0.04f), new Color(0.12f, 0.08f, 0.05f));
                });
                case "ball": return Get("i_ball", 64, c =>
                {
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.42f), new Color(0.08f, 0.07f, 0.07f));
                    c.Fill(p => Circle(p, 0.42f, 0.6f, 0.14f), new Color(0.5f, 0.5f, 0.52f, 0.7f));
                });
                case "star": return Get("i_star", 96, c =>
                {
                    Vector2[] Star(float ro, float ri)
                    {
                        var v = new Vector2[10];
                        for (int k = 0; k < 10; k++)
                        {
                            float a = Mathf.PI / 2f + k * Mathf.PI / 5f, r = k % 2 == 0 ? ro : ri;
                            v[k] = V(0.5f + Mathf.Cos(a) * r, 0.47f + Mathf.Sin(a) * r);
                        }
                        return v;
                    }
                    var outer = Star(0.48f, 0.21f);
                    var inner = Star(0.4f, 0.17f);
                    c.Fill(p => Poly(p, outer), new Color(0.15f, 0.09f, 0.03f));
                    c.FillGradient(p => Poly(p, inner), GoldDeep, new Color(1f, 0.88f, 0.5f));
                });
                case "bookmark": return Get("i_bookmark", 64, c =>
                {
                    c.Fill(p => Poly(p, new[] { V(0.24f, 0.9f), V(0.76f, 0.9f), V(0.76f, 0.1f), V(0.5f, 0.3f), V(0.24f, 0.1f) }), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => Poly(p, new[] { V(0.3f, 0.84f), V(0.7f, 0.84f), V(0.7f, 0.22f), V(0.5f, 0.38f), V(0.3f, 0.22f) }), new Color(0.6f, 0.1f, 0.1f), new Color(0.88f, 0.25f, 0.2f));
                    c.Fill(p => Segment(p, 0.36f, 0.76f, 0.64f, 0.76f, 0.02f), GoldRim);
                });
                case "crosshair": return Get("i_crosshair", 64, c =>
                {
                    c.Fill(p => Ring(p, 0.5f, 0.5f, 0.3f, 0.07f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Ring(p, 0.5f, 0.5f, 0.3f, 0.04f), GoldRim);
                    foreach (var d in new[] { V(0, 1), V(0, -1), V(1, 0), V(-1, 0) })
                    {
                        var dd = d;
                        c.Fill(p => Segment(p, 0.5f + dd.x * 0.14f, 0.5f + dd.y * 0.14f, 0.5f + dd.x * 0.44f, 0.5f + dd.y * 0.44f, 0.05f), new Color(0.12f, 0.08f, 0.05f));
                        c.Fill(p => Segment(p, 0.5f + dd.x * 0.15f, 0.5f + dd.y * 0.15f, 0.5f + dd.x * 0.43f, 0.5f + dd.y * 0.43f, 0.025f), new Color(0.97f, 0.92f, 0.8f));
                    }
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.06f), new Color(0.9f, 0.25f, 0.2f));
                });
                case "house": return Get("i_house", 64, c =>
                {
                    c.Fill(p => Poly(p, new[] { V(0.08f, 0.5f), V(0.5f, 0.9f), V(0.92f, 0.5f), V(0.82f, 0.5f), V(0.82f, 0.1f), V(0.18f, 0.1f), V(0.18f, 0.5f) }), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => Poly(p, new[] { V(0.24f, 0.5f), V(0.76f, 0.5f), V(0.76f, 0.16f), V(0.24f, 0.16f) }), new Color(0.75f, 0.62f, 0.42f), new Color(0.97f, 0.92f, 0.8f));
                    c.FillGradient(p => Poly(p, new[] { V(0.16f, 0.52f), V(0.5f, 0.83f), V(0.84f, 0.52f) }), new Color(0.6f, 0.12f, 0.1f), new Color(0.88f, 0.28f, 0.2f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.27f, 0.08f, 0.11f, 0.03f), new Color(0.35f, 0.22f, 0.1f));
                });
                case "hourglass": return Get("i_hourglass", 64, c =>
                {
                    c.Fill(p => RoundBox(p, 0.5f, 0.88f, 0.3f, 0.06f, 0.03f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.12f, 0.3f, 0.06f, 0.03f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Poly(p, new[] { V(0.26f, 0.84f), V(0.74f, 0.84f), V(0.56f, 0.5f), V(0.74f, 0.16f), V(0.26f, 0.16f), V(0.44f, 0.5f) }), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Poly(p, new[] { V(0.32f, 0.8f), V(0.68f, 0.8f), V(0.53f, 0.5f), V(0.68f, 0.2f), V(0.32f, 0.2f), V(0.47f, 0.5f) }), new Color(0.75f, 0.88f, 0.95f));
                    c.Fill(p => Poly(p, new[] { V(0.38f, 0.21f), V(0.62f, 0.21f), V(0.5f, 0.38f) }), new Color(0.95f, 0.75f, 0.35f));
                    c.Fill(p => Poly(p, new[] { V(0.4f, 0.72f), V(0.6f, 0.72f), V(0.51f, 0.55f) }), new Color(0.95f, 0.75f, 0.35f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.88f, 0.26f, 0.035f, 0.02f), GoldRim);
                    c.Fill(p => RoundBox(p, 0.5f, 0.12f, 0.26f, 0.035f, 0.02f), GoldRim);
                });
                case "flag": return Get("i_flag", 64, c =>
                {
                    c.Fill(p => Segment(p, 0.24f, 0.08f, 0.24f, 0.92f, 0.055f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Segment(p, 0.24f, 0.1f, 0.24f, 0.9f, 0.03f), GoldRim);
                    c.Fill(p => Poly(p, new[] { V(0.26f, 0.9f), V(0.86f, 0.78f), V(0.7f, 0.66f), V(0.86f, 0.52f), V(0.26f, 0.48f) }), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => Poly(p, new[] { V(0.29f, 0.86f), V(0.78f, 0.77f), V(0.64f, 0.66f), V(0.78f, 0.55f), V(0.29f, 0.52f) }), new Color(0.6f, 0.1f, 0.1f), new Color(0.9f, 0.3f, 0.2f));
                    c.Fill(p => Circle(p, 0.24f, 0.92f, 0.06f), GoldRim);
                });
                case "mail": return Get("i_mail", 64, c =>
                {
                    c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.42f, 0.3f, 0.06f), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.37f, 0.25f, 0.04f), new Color(0.78f, 0.7f, 0.55f), new Color(0.97f, 0.92f, 0.8f));
                    c.Fill(p => Segment(p, 0.15f, 0.73f, 0.5f, 0.46f, 0.03f), new Color(0.45f, 0.35f, 0.22f));
                    c.Fill(p => Segment(p, 0.85f, 0.73f, 0.5f, 0.46f, 0.03f), new Color(0.45f, 0.35f, 0.22f));
                    c.Fill(p => Circle(p, 0.5f, 0.46f, 0.07f), new Color(0.75f, 0.15f, 0.12f));
                });
                case "sun": return Get("i_sun", 128, c =>
                {
                    var rays = new Vector2[16];
                    for (int k = 0; k < 16; k++)
                    {
                        float a = k * Mathf.PI / 8f, r = k % 2 == 0 ? 0.47f : 0.26f;
                        rays[k] = V(0.5f + Mathf.Cos(a) * r, 0.5f + Mathf.Sin(a) * r);
                    }
                    c.Fill(p => Poly(p, rays), new Color(0.12f, 0.08f, 0.05f));
                    var inner = new Vector2[16];
                    for (int k = 0; k < 16; k++)
                    {
                        float a = k * Mathf.PI / 8f, r = k % 2 == 0 ? 0.42f : 0.24f;
                        inner[k] = V(0.5f + Mathf.Cos(a) * r, 0.5f + Mathf.Sin(a) * r);
                    }
                    c.FillGradient(p => Poly(p, inner), GoldDeep, new Color(1f, 0.88f, 0.48f));
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.17f), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => Circle(p, 0.5f, 0.5f, 0.14f), new Color(0.85f, 0.55f, 0.15f), new Color(1f, 0.9f, 0.55f));
                    c.Fill(p => Ring(p, 0.5f, 0.5f, 0.08f, 0.012f), new Color(0.55f, 0.32f, 0.07f));
                });
                case "keris": return Get("i_keris", 128, c =>
                {
                    // A wavy blade (luk) rising from a carved hilt.
                    for (int k = 0; k < 7; k++)
                    {
                        float y0 = 0.36f + k * 0.075f, y1 = y0 + 0.075f;
                        float x0 = 0.5f + (k % 2 == 0 ? -0.045f : 0.045f) * (1f - k / 9f), x1 = 0.5f + (k % 2 == 0 ? 0.045f : -0.045f) * (1f - (k + 1) / 9f);
                        float w = 0.06f * (1f - k / 8f) + 0.012f;
                        c.Fill(p => Segment(p, x0, y0, x1, y1, w + 0.025f), new Color(0.12f, 0.08f, 0.05f));
                    }
                    for (int k = 0; k < 7; k++)
                    {
                        float y0 = 0.36f + k * 0.075f, y1 = y0 + 0.075f;
                        float x0 = 0.5f + (k % 2 == 0 ? -0.045f : 0.045f) * (1f - k / 9f), x1 = 0.5f + (k % 2 == 0 ? 0.045f : -0.045f) * (1f - (k + 1) / 9f);
                        float w = 0.06f * (1f - k / 8f) + 0.012f;
                        c.Fill(p => Segment(p, x0, y0, x1, y1, w), new Color(0.85f, 0.87f, 0.92f));
                    }
                    c.Fill(p => Ellipse(p, 0.5f, 0.33f, 0.2f, 0.06f, 0f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Ellipse(p, 0.5f, 0.33f, 0.17f, 0.04f, 0f), GoldRim);
                    c.Fill(p => Segment(p, 0.5f, 0.3f, 0.44f, 0.1f, 0.07f), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => Segment(p, 0.5f, 0.29f, 0.44f, 0.11f, 0.045f), new Color(0.35f, 0.2f, 0.08f), new Color(0.6f, 0.38f, 0.16f));
                });
                case "lantern": return Get("i_lantern", 128, c =>
                {
                    c.Fill(p => Segment(p, 0.5f, 0.78f, 0.5f, 0.94f, 0.03f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Ellipse(p, 0.5f, 0.5f, 0.32f, 0.27f, 0f), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => Ellipse(p, 0.5f, 0.5f, 0.28f, 0.23f, 0f), new Color(0.75f, 0.12f, 0.08f), new Color(1f, 0.45f, 0.2f));
                    for (int k = -1; k <= 1; k++) { float x = 0.5f + k * 0.12f; c.Fill(p => Segment(p, x, 0.3f, x, 0.7f, 0.01f), new Color(0.5f, 0.06f, 0.04f, 0.8f)); }
                    c.Fill(p => RoundBox(p, 0.5f, 0.76f, 0.16f, 0.04f, 0.015f), GoldRim);
                    c.Fill(p => RoundBox(p, 0.5f, 0.24f, 0.16f, 0.04f, 0.015f), GoldRim);
                    c.Fill(p => Segment(p, 0.5f, 0.2f, 0.5f, 0.06f, 0.025f), GoldRim);
                });
                case "torii": return Get("i_torii", 128, c =>
                {
                    var red = new Color(0.82f, 0.2f, 0.12f);
                    c.Fill(p => Poly(p, new[] { V(0.06f, 0.82f), V(0.94f, 0.82f), V(0.88f, 0.72f), V(0.12f, 0.72f) }), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Poly(p, new[] { V(0.1f, 0.8f), V(0.9f, 0.8f), V(0.86f, 0.74f), V(0.14f, 0.74f) }), red);
                    c.Fill(p => RoundBox(p, 0.5f, 0.6f, 0.36f, 0.04f, 0.01f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.6f, 0.34f, 0.025f, 0.01f), red);
                    foreach (var x in new[] { 0.3f, 0.7f }) { var xx = x; c.Fill(p => RoundBox(p, xx, 0.42f, 0.05f, 0.32f, 0.01f), new Color(0.12f, 0.08f, 0.05f)); c.Fill(p => RoundBox(p, xx, 0.43f, 0.032f, 0.3f, 0.01f), red); }
                });
                case "tower": return Get("i_tower", 128, c =>
                {
                    var stone = new Color(0.72f, 0.7f, 0.66f);
                    c.Fill(p => RoundBox(p, 0.5f, 0.45f, 0.24f, 0.36f, 0.01f), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.45f, 0.2f, 0.33f, 0.01f), new Color(0.45f, 0.44f, 0.42f), stone);
                    for (int k = 0; k < 3; k++) { float x = 0.33f + k * 0.17f; c.Fill(p => RoundBox(p, x, 0.84f, 0.055f, 0.06f, 0.01f), new Color(0.12f, 0.08f, 0.05f)); c.Fill(p => RoundBox(p, x, 0.84f, 0.035f, 0.045f, 0.01f), stone); }
                    c.Fill(p => RoundBox(p, 0.5f, 0.22f, 0.07f, 0.11f, 0.06f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.55f, 0.03f, 0.06f, 0.02f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Segment(p, 0.5f, 0.9f, 0.5f, 0.99f, 0.015f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Poly(p, new[] { V(0.51f, 0.99f), V(0.68f, 0.95f), V(0.51f, 0.91f) }), GoldRim);
                });
                // The four nations of the last expansion.
                case "chedi": return Get("i_chedi", 128, c => // Thailand: a Sukhothai lotus-bud chedi
                {
                    var ink = new Color(0.12f, 0.08f, 0.05f);
                    var gold = new Color(0.93f, 0.74f, 0.3f);
                    c.Fill(p => RoundBox(p, 0.5f, 0.14f, 0.36f, 0.06f, 0.01f), ink);
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.14f, 0.33f, 0.04f, 0.01f), GoldDeep, gold);
                    c.Fill(p => RoundBox(p, 0.5f, 0.25f, 0.26f, 0.06f, 0.01f), ink);
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.25f, 0.23f, 0.04f, 0.01f), GoldDeep, gold);
                    c.Fill(p => Ellipse(p, 0.5f, 0.45f, 0.2f, 0.16f, 0f), ink);
                    c.FillGradient(p => Ellipse(p, 0.5f, 0.45f, 0.17f, 0.13f, 0f), GoldDeep, gold);
                    c.Fill(p => Poly(p, new[] { V(0.4f, 0.58f), V(0.6f, 0.58f), V(0.5f, 0.97f) }), ink);
                    c.FillGradient(p => Poly(p, new[] { V(0.43f, 0.6f), V(0.57f, 0.6f), V(0.5f, 0.93f) }), GoldDeep, gold);
                    c.Fill(p => Segment(p, 0.36f, 0.45f, 0.64f, 0.45f, 0.012f), GoldRim);
                });
                case "drum": return Get("i_drum", 128, c => // Vietnam: a Dong Son bronze drum
                {
                    var ink = new Color(0.12f, 0.08f, 0.05f);
                    var bronze = new Color(0.74f, 0.5f, 0.26f);
                    var dark = new Color(0.42f, 0.26f, 0.12f);
                    c.Fill(p => RoundBox(p, 0.5f, 0.42f, 0.36f, 0.24f, 0.06f), ink);
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.42f, 0.33f, 0.21f, 0.05f), dark, bronze);
                    for (int k = 0; k < 3; k++) { float y = 0.3f + k * 0.1f; c.Fill(p => Mathf.Max(Mathf.Abs(p.y - y) - 0.008f, Mathf.Abs(p.x - 0.5f) - 0.31f), dark); }
                    c.Fill(p => Ellipse(p, 0.5f, 0.66f, 0.38f, 0.13f, 0f), ink);
                    c.FillGradient(p => Ellipse(p, 0.5f, 0.66f, 0.35f, 0.11f, 0f), bronze, new Color(0.95f, 0.75f, 0.45f));
                    c.Fill(p => Mathf.Abs(Ellipse(p, 0.5f, 0.66f, 0.22f, 0.07f, 0f)) - 0.006f, dark);
                    for (int k = 0; k < 8; k++) { float a = k * Mathf.PI / 4; float x = 0.5f + Mathf.Cos(a) * 0.07f, y = 0.66f + Mathf.Sin(a) * 0.025f; c.Fill(p => Segment(p, 0.5f, 0.66f, x, y, 0.006f), GoldRim); }
                    c.Fill(p => Circle(p, 0.5f, 0.66f, 0.022f), GoldRim);
                });
                case "crescent": return Get("i_crescent", 128, c => // Turkey: crescent and star
                {
                    var ink = new Color(0.12f, 0.08f, 0.05f);
                    var white = new Color(0.97f, 0.95f, 0.9f);
                    c.Fill(p => Mathf.Max(Circle(p, 0.44f, 0.5f, 0.36f), -Circle(p, 0.54f, 0.5f, 0.27f)), ink);
                    c.Fill(p => Mathf.Max(Circle(p, 0.44f, 0.5f, 0.33f), -Circle(p, 0.54f, 0.5f, 0.3f)), white);
                    var star = new Vector2[10];
                    for (int k = 0; k < 10; k++) { float a = Mathf.PI / 2 + k * Mathf.PI / 5; float r = k % 2 == 0 ? 0.13f : 0.055f; star[k] = V(0.72f + Mathf.Cos(a) * r, 0.5f + Mathf.Sin(a) * r); }
                    c.Fill(p => Poly(p, star) - 0.02f, ink);
                    c.Fill(p => Poly(p, star), white);
                });
                case "excalibur": return Get("i_excalibur", 128, c => // Britain: the sword in the stone
                {
                    var ink = new Color(0.12f, 0.08f, 0.05f);
                    var steel = new Color(0.82f, 0.85f, 0.9f);
                    var stone = new Color(0.55f, 0.53f, 0.5f);
                    c.Fill(p => RoundBox(p, 0.5f, 0.17f, 0.36f, 0.13f, 0.06f), ink);
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.17f, 0.33f, 0.1f, 0.05f), new Color(0.35f, 0.34f, 0.32f), stone);
                    c.Fill(p => Poly(p, new[] { V(0.44f, 0.3f), V(0.56f, 0.3f), V(0.56f, 0.7f), V(0.44f, 0.7f) }) - 0.02f, ink);
                    c.FillGradient(p => Poly(p, new[] { V(0.46f, 0.3f), V(0.54f, 0.3f), V(0.54f, 0.7f), V(0.46f, 0.7f) }), new Color(0.55f, 0.58f, 0.64f), steel);
                    c.Fill(p => RoundBox(p, 0.5f, 0.73f, 0.2f, 0.035f, 0.015f), ink);
                    c.Fill(p => RoundBox(p, 0.5f, 0.73f, 0.18f, 0.02f, 0.01f), GoldRim);
                    c.Fill(p => RoundBox(p, 0.5f, 0.83f, 0.035f, 0.08f, 0.015f), ink);
                    c.Fill(p => RoundBox(p, 0.5f, 0.83f, 0.02f, 0.07f, 0.01f), GoldDeep);
                    c.Fill(p => Circle(p, 0.5f, 0.93f, 0.04f), GoldRim);
                });
                case "lock": return Get("i_lock", 64, c =>
                {
                    c.Fill(p => Mathf.Max(Ring(p, 0.5f, 0.6f, 0.17f, 0.06f), 0.58f - p.y), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Mathf.Max(Ring(p, 0.5f, 0.6f, 0.17f, 0.035f), 0.58f - p.y), new Color(0.75f, 0.75f, 0.78f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.38f, 0.28f, 0.22f, 0.05f), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.38f, 0.24f, 0.18f, 0.04f), GoldDeep, GoldRim);
                    c.Fill(p => Circle(p, 0.5f, 0.41f, 0.05f), new Color(0.12f, 0.08f, 0.05f));
                    c.Fill(p => Segment(p, 0.5f, 0.4f, 0.5f, 0.28f, 0.02f), new Color(0.12f, 0.08f, 0.05f));
                });
                case "scroll": return Get("i_scroll", 64, c =>
                {
                    c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.3f, 0.36f, 0.04f), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.5f, 0.26f, 0.33f, 0.03f), new Color(0.82f, 0.72f, 0.52f), new Color(0.97f, 0.92f, 0.8f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.86f, 0.36f, 0.07f, 0.06f), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.86f, 0.33f, 0.05f, 0.05f), GoldDeep, GoldRim);
                    c.Fill(p => RoundBox(p, 0.5f, 0.14f, 0.36f, 0.07f, 0.06f), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.14f, 0.33f, 0.05f, 0.05f), GoldDeep, GoldRim);
                    for (int k = 0; k < 4; k++) { float y = 0.66f - k * 0.1f; float w = k == 3 ? 0.1f : 0.17f; c.Fill(p => Segment(p, 0.33f, y, 0.33f + w * 2f, y, 0.018f), new Color(0.45f, 0.33f, 0.2f)); }
                    c.Fill(p => Circle(p, 0.66f, 0.3f, 0.07f), new Color(0.75f, 0.15f, 0.12f));
                });
                case "chest": return Get("i_chest", 64, c =>
                {
                    c.Fill(p => RoundBox(p, 0.5f, 0.38f, 0.4f, 0.22f, 0.04f), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => RoundBox(p, 0.5f, 0.38f, 0.36f, 0.19f, 0.03f), new Color(0.42f, 0.24f, 0.1f), new Color(0.68f, 0.42f, 0.18f));
                    c.Fill(p => Mathf.Max(Ellipse(p, 0.5f, 0.6f, 0.4f, 0.2f, 0f), 0.6f - p.y), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => Mathf.Max(Ellipse(p, 0.5f, 0.6f, 0.36f, 0.17f, 0f), 0.61f - p.y), new Color(0.55f, 0.32f, 0.12f), new Color(0.8f, 0.52f, 0.22f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.6f, 0.4f, 0.03f, 0.01f), GoldRim);
                    c.Fill(p => RoundBox(p, 0.3f, 0.48f, 0.035f, 0.3f, 0.01f), GoldRim);
                    c.Fill(p => RoundBox(p, 0.7f, 0.48f, 0.035f, 0.3f, 0.01f), GoldRim);
                    c.Fill(p => RoundBox(p, 0.5f, 0.52f, 0.07f, 0.08f, 0.02f), GoldRim);
                    c.Fill(p => Circle(p, 0.5f, 0.52f, 0.025f), new Color(0.12f, 0.08f, 0.05f));
                });
                case "wheat": return Get("i_wheat", 64, c =>
                {
                    foreach (var dx in new[] { -0.14f, 0f, 0.14f })
                    {
                        float x = 0.5f + dx, lean = dx * 0.5f;
                        c.Fill(p => Segment(p, 0.5f + dx * 0.3f, 0.1f, x + lean, 0.6f, 0.035f), new Color(0.12f, 0.08f, 0.05f));
                        c.Fill(p => Segment(p, 0.5f + dx * 0.3f, 0.11f, x + lean, 0.6f, 0.018f), new Color(0.75f, 0.6f, 0.25f));
                        for (int k = 0; k < 4; k++)
                        {
                            float y = 0.6f + k * 0.08f, xx = x + lean + lean * k * 0.15f;
                            c.Fill(p => Ellipse(p, xx - 0.035f, y, 0.045f, 0.03f, 0.6f), new Color(0.12f, 0.08f, 0.05f));
                            c.Fill(p => Ellipse(p, xx + 0.035f, y, 0.045f, 0.03f, -0.6f), new Color(0.12f, 0.08f, 0.05f));
                            c.Fill(p => Ellipse(p, xx - 0.035f, y, 0.035f, 0.02f, 0.6f), new Color(0.98f, 0.82f, 0.38f));
                            c.Fill(p => Ellipse(p, xx + 0.035f, y, 0.035f, 0.02f, -0.6f), new Color(0.98f, 0.82f, 0.38f));
                        }
                    }
                });
                case "coin": return Get("i_coin", 64, c =>
                {
                    c.Fill(p => Circle(p, 0.5f, 0.5f, 0.38f), new Color(0.12f, 0.08f, 0.05f));
                    c.FillGradient(p => Circle(p, 0.5f, 0.5f, 0.34f), GoldDeep, new Color(1f, 0.9f, 0.52f));
                    c.Fill(p => Ring(p, 0.5f, 0.5f, 0.25f, 0.025f), new Color(0.62f, 0.4f, 0.08f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.08f, 0.08f, 0.01f), new Color(0.62f, 0.4f, 0.08f));
                    c.Fill(p => RoundBox(p, 0.5f, 0.5f, 0.04f, 0.04f, 0.005f), new Color(1f, 0.9f, 0.55f));
                });
                case "arrow": return Get("i_arrow", 64, c =>
                {
                    c.Fill(p => Poly(p, new[] { V(0.14f, 0.7f), V(0.86f, 0.7f), V(0.5f, 0.2f) }), new Color(0.3f, 0.2f, 0.06f));
                    c.Fill(p => Poly(p, new[] { V(0.22f, 0.66f), V(0.78f, 0.66f), V(0.5f, 0.28f) }), GoldRim);
                });
                default: return ExtraIcon(name);
            }
        }

        // An icon image placed in a parent (left-anchored by default).
        public static Image IconImage(Transform parent, string icon, Vector2 at, float size, Vector2? anchor = null)
        {
            var rt = UIKit.Rect(parent, "Icon_" + icon);
            var a = anchor ?? new Vector2(0, 0.5f);
            rt.anchorMin = rt.anchorMax = a;
            rt.pivot = new Vector2(0.5f, 0.5f);
            rt.anchoredPosition = at;
            rt.sizeDelta = new Vector2(size, size);
            var img = rt.gameObject.AddComponent<Image>();
            img.sprite = Icon(icon);
            img.preserveAspect = true;
            img.raycastTarget = false;
            return img;
        }

        // ------------------------------------------------------------------ drawing

        private static Vector2 V(float x, float y) => new Vector2(x, y);

        private static Sprite Get(string key, int size, Action<Canvas> draw)
        {
            if (cache.TryGetValue(key, out var s)) return s;
            var c = new Canvas(size);
            draw(c);
            s = c.ToSprite(Vector4.zero);
            cache[key] = s;
            return s;
        }

        private sealed class Canvas
        {
            private readonly int n;
            private readonly Color[] px;

            public Canvas(int size)
            {
                n = size;
                px = new Color[size * size];
            }

            public void Fill(Func<Vector2, float> sdf, Color color) => Paint(sdf, _ => color);

            public void FillGradient(Func<Vector2, float> sdf, Color bottom, Color top) => Paint(sdf, p => Color.Lerp(bottom, top, p.y));

            private void Paint(Func<Vector2, float> sdf, Func<Vector2, Color> color)
            {
                float aa = 1.2f / n;
                for (int y = 0; y < n; y++)
                for (int x = 0; x < n; x++)
                {
                    var p = new Vector2((x + 0.5f) / n, (y + 0.5f) / n);
                    float d = sdf(p);
                    float a = Mathf.Clamp01(0.5f - d / aa);
                    if (a <= 0f) continue;
                    var c = color(p);
                    a *= c.a;
                    int i = y * n + x;
                    var under = px[i];
                    float outA = a + under.a * (1f - a);
                    if (outA <= 0f) continue;
                    px[i] = new Color(
                        (c.r * a + under.r * under.a * (1f - a)) / outA,
                        (c.g * a + under.g * under.a * (1f - a)) / outA,
                        (c.b * a + under.b * under.a * (1f - a)) / outA,
                        outA);
                }
            }

            public Sprite ToSprite(Vector4 border)
            {
                var tex = new Texture2D(n, n, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear };
                tex.SetPixels(px);
                tex.Apply();
                return Sprite.Create(tex, new Rect(0, 0, n, n), new Vector2(0.5f, 0.5f), 100f, 0, SpriteMeshType.FullRect, border);
            }
        }

        private static float Circle(Vector2 p, float cx, float cy, float r) => Vector2.Distance(p, new Vector2(cx, cy)) - r;

        private static float Ring(Vector2 p, float cx, float cy, float r, float w) => Mathf.Abs(Circle(p, cx, cy, r)) - w;

        private static float RoundBox(Vector2 p, float cx, float cy, float hx, float hy, float r)
        {
            float qx = Mathf.Abs(p.x - cx) - hx + r, qy = Mathf.Abs(p.y - cy) - hy + r;
            return new Vector2(Mathf.Max(qx, 0), Mathf.Max(qy, 0)).magnitude + Mathf.Min(Mathf.Max(qx, qy), 0) - r;
        }

        private static float Segment(Vector2 p, float ax, float ay, float bx, float by, float r)
        {
            var a = new Vector2(ax, ay);
            var ba = new Vector2(bx, by) - a;
            var pa = p - a;
            float len = Vector2.Dot(ba, ba);
            float h = len > 1e-8f ? Mathf.Clamp01(Vector2.Dot(pa, ba) / len) : 0f;
            return (pa - ba * h).magnitude - r;
        }

        private static float Ellipse(Vector2 p, float cx, float cy, float rx, float ry, float angle)
        {
            var d = p - new Vector2(cx, cy);
            float cs = Mathf.Cos(angle), sn = Mathf.Sin(angle);
            var q = new Vector2(d.x * cs + d.y * sn, -d.x * sn + d.y * cs);
            float k = new Vector2(q.x / rx, q.y / ry).magnitude;
            return (k - 1f) * Mathf.Min(rx, ry);
        }

        // Signed distance to a polygon (negative inside).
        private static float Poly(Vector2 p, Vector2[] v)
        {
            float d = Vector2.Dot(p - v[0], p - v[0]);
            float s = 1f;
            for (int i = 0, j = v.Length - 1; i < v.Length; j = i, i++)
            {
                var e = v[j] - v[i];
                var w = p - v[i];
                var b = w - e * Mathf.Clamp01(Vector2.Dot(w, e) / Vector2.Dot(e, e));
                d = Mathf.Min(d, Vector2.Dot(b, b));
                bool c1 = p.y >= v[i].y, c2 = p.y < v[j].y, c3 = e.x * w.y > e.y * w.x;
                if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
            }
            return s * Mathf.Sqrt(d);
        }
    }
}
