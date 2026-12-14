using System;
using UnityEngine;

namespace CrownOfDynasties.UI
{
    // UI Kit Standard v1 (_CrownofDynasties.md §22.3): the only source of UI colour, type and layout
    // tokens. UIKit, HudArt and every screen read from here; no screen keeps its own copy.
    //
    // Switching nation swaps exactly three tokens (§22.3, §22.8): the crest sprite, the header banner
    // motif and the accent hue. Frames, panels, buttons, fonts and layouts never change by nation,
    // and the frame gold is never tinted.
    public static class UITheme
    {
        // ------------------------------------------------------------------ §22.3 colour tokens
        public static readonly Color Surface = Hex(0x0E1116);
        public static readonly Color Frame = Hex(0xD4AF37);
        public static readonly Color Text = Hex(0xF0E6D2);
        public static readonly Color TextMuted = new Color(Text.r, Text.g, Text.b, 0.70f);
        public static readonly Color TextDisabled = new Color(Text.r, Text.g, Text.b, 0.40f);
        public static readonly Color Alert = Hex(0xD64545);

        // Surface steps for raised cards and bezels (the same obsidian, lifted), and the deep gold
        // used for frame shading. Derived here so no screen invents its own.
        public static readonly Color SurfaceRaised = new Color(0.11f, 0.12f, 0.17f, 0.95f);
        public static readonly Color SurfaceHigh = new Color(0.18f, 0.2f, 0.27f, 0.95f);
        public static readonly Color SurfaceInk = new Color(Surface.r, Surface.g, Surface.b, 0.96f);
        public static readonly Color FrameDeep = new Color(0.55f, 0.40f, 0.17f);

        // State colours (§5: "reserve state colours and use them consistently"). Toasts are error,
        // success or info only (§22.1). These are never reused as rarity colours.
        public static readonly Color Success = Hex(0x5CC774);
        public static readonly Color Warning = Hex(0xE8C070);
        public static readonly Color Info = Hex(0x9FC4E8);
        public static readonly Color ErrorText = Hex(0xE8907A); // readable error text on Surface (Alert is for badges and trim)

        // Button faces (§22.1): primary = gold fill, secondary = dark bezel + gold rim, danger = crimson trim.
        // Screens pass these as markers to UIKit.Button; MockupStyle dresses them with the kit sprites.
        public static readonly Color ButtonPrimary = new Color(0.62f, 0.2f, 0.14f);
        public static readonly Color ButtonSecondary = new Color(0.105f, 0.17f, 0.145f);
        public static readonly Color ButtonDanger = new Color(0.82f, 0.32f, 0.2f);
        public static readonly Color ButtonDisabled = new Color(0.3f, 0.3f, 0.33f);

        // Rarity (§5: White → Green → Blue → Purple → Gold → Red).
        public static readonly Color RarityCommon = Hex(0xD8D2C4);
        public static readonly Color RarityUncommon = Hex(0x7FD36B);
        public static readonly Color RarityRare = Hex(0x5AA8FF);
        public static readonly Color RarityEpic = Hex(0xC07BFF);
        public static readonly Color RarityLegendary = Hex(0xFFB040);
        public static readonly Color RarityMythic = Hex(0xFF5A5A);

        public static Color Rarity(string tier)
        {
            switch ((tier ?? "").ToLowerInvariant())
            {
                case "uncommon": return RarityUncommon;
                case "rare": return RarityRare;
                case "epic": return RarityEpic;
                case "legendary": return RarityLegendary;
                case "mythic": return RarityMythic;
                default: return RarityCommon;
            }
        }

        public static string RarityHex(string tier) => "#" + ColorUtility.ToHtmlStringRGB(Rarity(tier));

        // Rich-text tags for the same tokens (screens never write their own hex).
        public static readonly string MutedTag = Tag(TextMuted);
        public static readonly string DisabledTag = Tag(TextDisabled);
        public static readonly string GoldTag = Tag(Frame);
        public static readonly string SuccessTag = Tag(Success);
        public static readonly string WarningTag = Tag(Warning);
        public static readonly string InfoTag = Tag(Info);
        public static readonly string ErrorTag = Tag(ErrorText);
        public const string EndTag = "</color>";

        public static string Tag(Color c) => "<color=#" + ColorUtility.ToHtmlStringRGBA(c) + ">";

        // ------------------------------------------------------------------ §22.2 grid and type
        public const float ReferenceWidth = 1920f, ReferenceHeight = 1080f;
        public const float SafeMargin = 48f;
        public const float MinTap = 96f;
        public const int HeaderSize = 34;
        public const int BodySize = 24;
        public const int LabelSize = 26;
        public const int NumberSize = 28;
        public const int MaxAlertBadges = 2;

        // ------------------------------------------------------------------ nation tokens (§22.8)
        public static readonly string[] NationIds = { "indonesia", "malaysia", "china", "japan", "germany", "thailand", "vietnam", "turkey", "britain" };

        public static Color AccentOf(string nation)
        {
            switch (nation)
            {
                case "indonesia": return Hex(0xC0392B); // Crimson
                case "malaysia": return Hex(0x2B5D9B);  // Royal Blue
                case "china": return Hex(0x2E7D5B);     // Jade
                case "japan": return Hex(0x3F4E8C);     // Indigo
                case "germany": return Hex(0x8FA0B3);   // Steel
                case "thailand": return Hex(0xC9962B);  // Temple Gold
                case "vietnam": return Hex(0x8E5A2E);   // Bronze
                case "turkey": return Hex(0xA31F34);    // Ottoman Red
                case "britain": return Hex(0x23395B);   // Navy
                default: return Frame;
            }
        }

        // Crest icon key (drawn by HudArt.Icon) for each nation.
        public static string CrestOf(string nation)
        {
            switch (nation)
            {
                case "indonesia": return "sun";
                case "malaysia": return "keris";
                case "china": return "lantern";
                case "japan": return "torii";
                case "germany": return "tower";
                case "thailand": return "chedi";
                case "vietnam": return "drum";
                case "turkey": return "crescent";
                case "britain": return "excalibur";
                default: return "crown";
            }
        }

        // The three swappable tokens of the current nation.
        public static string Nation { get; private set; } = "";
        public static Color Accent => AccentOf(Nation);
        public static Sprite Crest => HudArt.Icon(CrestOf(Nation));
        public static Sprite HeaderMotif => HudArt.HeaderMotif(Nation);

        public static event Action<string> NationChanged;

        public static void SetNation(string nation)
        {
            nation = nation ?? "";
            if (nation == Nation) return;
            Nation = nation;
            NationChanged?.Invoke(nation);
        }

        public static Color Hex(int rgb) =>
            new Color(((rgb >> 16) & 0xFF) / 255f, ((rgb >> 8) & 0xFF) / 255f, (rgb & 0xFF) / 255f, 1f);
    }
}
