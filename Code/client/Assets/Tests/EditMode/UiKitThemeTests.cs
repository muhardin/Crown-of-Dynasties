using CrownOfDynasties.UI;
using NUnit.Framework;
using UnityEngine;

namespace CrownOfDynasties.Tests
{
    // UI Kit Standard v1: one token source (§22.3), aliases in UIKit/HudArt, nation tokens (§22.8)
    // and EN/ID strings for the nation taglines.
    public class UiKitThemeTests
    {
        private static void Same(int rgb, Color c, string what) =>
            Assert.AreEqual(ColorUtility.ToHtmlStringRGB(UITheme.Hex(rgb)), ColorUtility.ToHtmlStringRGB(c), what);

        [Test]
        public void CoreTokensMatchTheSpec()
        {
            Same(0x0E1116, UITheme.Surface, "Surface");
            Same(0xD4AF37, UITheme.Frame, "Frame");
            Same(0xF0E6D2, UITheme.Text, "Text");
            Same(0xD64545, UITheme.Alert, "Alert");
            Assert.AreEqual(0.70f, UITheme.TextMuted.a, 0.001f, "TextMuted is cream at 70%");
            Assert.AreEqual(0.40f, UITheme.TextDisabled.a, 0.001f, "TextDisabled is cream at 40%");
            Assert.AreEqual(48f, UITheme.SafeMargin);
            Assert.AreEqual(96f, UITheme.MinTap);
            Assert.AreEqual(2, UITheme.MaxAlertBadges);
            Assert.GreaterOrEqual(UITheme.HeaderSize, 34);
            Assert.GreaterOrEqual(UITheme.BodySize, 24);
            Assert.GreaterOrEqual(UITheme.LabelSize, 26);
            Assert.GreaterOrEqual(UITheme.NumberSize, 28);
        }

        [Test]
        public void KitColoursAreThemeAliases()
        {
            Assert.AreEqual(UITheme.Frame, UIKit.Gold);
            Assert.AreEqual(UITheme.Text, UIKit.Parchment);
            Assert.AreEqual(UITheme.TextMuted, UIKit.Muted);
            Assert.AreEqual(UITheme.Alert, UIKit.Bad);
            Assert.AreEqual(UITheme.Frame, HudArt.GoldRim);
            Assert.AreEqual(UITheme.Surface, HudArt.Night);
        }

        [Test]
        public void NationTokens()
        {
            Same(0xC0392B, UITheme.AccentOf("indonesia"), "indonesia");
            Same(0x2B5D9B, UITheme.AccentOf("malaysia"), "malaysia");
            Same(0x2E7D5B, UITheme.AccentOf("china"), "china");
            Same(0x3F4E8C, UITheme.AccentOf("japan"), "japan");
            Same(0x8FA0B3, UITheme.AccentOf("germany"), "germany");
            var seen = new System.Collections.Generic.HashSet<string>();
            foreach (var id in UITheme.NationIds)
            {
                Assert.IsTrue(seen.Add(UITheme.CrestOf(id)), "a distinct crest for " + id);
                UITheme.SetNation(id);
                Assert.AreEqual(UITheme.AccentOf(id), UITheme.Accent);
                Assert.AreEqual(HudArt.HeaderMotif(id), UITheme.HeaderMotif);
                Assert.AreEqual(HudArt.Icon(UITheme.CrestOf(id)), UITheme.Crest);
                Assert.IsTrue(Loc.Has(Game.GameFlow.TaglineOf(id)), "Indonesian tagline for " + id);
            }
            UITheme.SetNation("");
        }

        [Test]
        public void RarityFollowsTheSection5Order()
        {
            string[] order = { "common", "uncommon", "rare", "epic", "legendary", "mythic" };
            for (int i = 1; i < order.Length; i++)
                Assert.AreNotEqual(UITheme.Rarity(order[i - 1]), UITheme.Rarity(order[i]), order[i]);
            StringAssert.StartsWith("#", UITheme.RarityHex("epic"));
        }

        // Packages 27/38: WCAG AA (4.5:1 for body text) for every text token on every surface step,
        // with alpha blended over the panel it sits on, and button labels on both button faces.
        private static float Lin(float c) => c <= 0.03928f ? c / 12.92f : Mathf.Pow((c + 0.055f) / 1.055f, 2.4f);
        private static float Lum(Color c) => 0.2126f * Lin(c.r) + 0.7152f * Lin(c.g) + 0.0722f * Lin(c.b);
        private static Color Over(Color fg, Color bg) => new Color(Mathf.Lerp(bg.r, fg.r, fg.a), Mathf.Lerp(bg.g, fg.g, fg.a), Mathf.Lerp(bg.b, fg.b, fg.a), 1f);
        private static float Ratio(Color a, Color b) { float x = Lum(a), y = Lum(b); return (Mathf.Max(x, y) + 0.05f) / (Mathf.Min(x, y) + 0.05f); }

        [Test]
        public void TextTokens_MeetAaContrast()
        {
            var surfaces = new[] { ("Surface", UITheme.Surface), ("SurfaceRaised", Over(UITheme.SurfaceRaised, UITheme.Surface)), ("SurfaceHigh", Over(UITheme.SurfaceHigh, UITheme.Surface)) };
            var texts = new[] { ("Text", UITheme.Text), ("TextMuted", UITheme.TextMuted), ("Frame", UITheme.Frame), ("Success", UITheme.Success),
                ("Warning", UITheme.Warning), ("Info", UITheme.Info), ("ErrorText", UITheme.ErrorText) };
            foreach (var (sn, bg) in surfaces)
                foreach (var (tn, fg) in texts)
                    Assert.GreaterOrEqual(Ratio(Over(fg, bg), bg), 4.5f, $"{tn} on {sn}");
            Assert.GreaterOrEqual(Ratio(UITheme.Text, UITheme.ButtonPrimary), 4.5f, "label on primary button");
            Assert.GreaterOrEqual(Ratio(UITheme.Text, UITheme.ButtonSecondary), 4.5f, "label on secondary button");
            Assert.Less(UITheme.TextDisabled.a, UITheme.TextMuted.a, "disabled text stays visibly dimmer than muted");
        }

        // Package 36: each SEA draft covers the core keys, falls back to English, and is selectable.
        [Test]
        public void Indonesian_TranslatesPagesBoldLabelsAndCounts()
        {
            try
            {
                Loc.OverrideForTests(Loc.Indonesian);
                Assert.AreEqual("Harian (3)", Loc.T("Daily (3)"));
                Assert.AreEqual("<b>Laporan</b>", Loc.T("<b>Reports</b>"));
                Assert.AreEqual("Kode pemulihan", Loc.T("Recovery code"));
                Assert.AreEqual("Unknown (x)", Loc.T("Unknown (x)"));
                Loc.OverrideForTests(Loc.English);
                Assert.AreEqual("Daily (3)", Loc.T("Daily (3)"));
            }
            finally { Loc.OverrideForTests(null); }
        }

        [Test]
        public void Indonesian_TranslatesSentencesWithNumbersAndServerMessages()
        {
            try
            {
                Loc.OverrideForTests(Loc.Indonesian);
                Assert.AreEqual("Sudah diklaim.", Loc.T("Already claimed."));
                Assert.AreEqual("Makanan tidak cukup. Perlu 100.", Loc.T("Not enough Food. Need 100."));
                Assert.AreEqual("Perlu Kastil Lv.2", Loc.T("Needs Castle Lv.2"));
                Assert.AreEqual("Gelombang 2/5", Loc.T("Wave 2/5"));
                Assert.AreEqual("<b>Barak</b>  <color=#FFF>Lv.3</color>", Loc.T("<b>Barracks</b>  <color=#FFF>Lv.3</color>"));
                Assert.AreEqual("Tukang 0/2   ·   Kastil Lv.1 dari 25", Loc.T("Builders 0/2   ·   Castle Lv.1 of 25"));
                Assert.AreEqual("Kamu perlu 2 Gulungan Panji; kamu punya 1.", Loc.T("You need 2 Banner Scrolls; you have 1."));
                Assert.AreEqual("Nobody wrote this sentence yet", Loc.T("Nobody wrote this sentence yet"));
                Assert.AreEqual("<b>Rama</b>: Attack", Loc.T("<b>Rama</b>: " + Loc.Raw("Attack")), "a player's words are never changed");
                Assert.AreEqual("from me · Attack", Loc.T(Loc.Raw("from me · Attack")));
                Loc.OverrideForTests(Loc.English);
                Assert.AreEqual("Attack", Loc.T(Loc.Raw("Attack")), "no marks left in English");
                Loc.OverrideForTests(Loc.Malay);
                Assert.AreEqual("hello", Loc.T(Loc.Raw("hello")), "no marks left in other languages");
            }
            finally { Loc.OverrideForTests(null); }
        }

        [Test]
        public void SeaLocales_CoverCoreKeysAndFallBack()
        {
            var langs = new[] { Loc.Malay, Loc.Vietnamese, Loc.Thai, Loc.Filipino };
            try
            {
                foreach (var lang in langs)
                {
                    foreach (var key in Loc.CoreKeys)
                    {
                        Assert.IsTrue(Loc.Has(lang, key), $"{lang} is missing \"{key}\"");
                        Assert.IsTrue(Loc.Has(Loc.Indonesian, key), $"id is missing \"{key}\"");
                    }
                    Loc.OverrideForTests(lang);
                    Assert.AreNotEqual("Build", Loc.T("Build"), lang);
                    Assert.AreEqual("A label nobody translated", Loc.T("A label nobody translated"), lang + " falls back to English");
                    Assert.AreEqual(Loc.T("Build") + "\n" + Loc.T("Troops"), Loc.T("Build\nTroops"), lang + " translates line by line");
                }
                Assert.AreEqual(Loc.English, Loc.Known("xx"));
                Assert.AreEqual(Loc.Filipino, Loc.Known("fil"));
                Assert.AreEqual(Loc.English, Loc.NextLanguage(Loc.Filipino), "the map's language button cycles back to English");
                Assert.AreEqual("ภาษาไทย", Loc.NameOf(Loc.Thai));
            }
            finally { Loc.OverrideForTests(Loc.English); }
        }
    }
}
