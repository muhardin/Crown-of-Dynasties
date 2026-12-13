using System;
using CrownOfDynasties.Core;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Game
{
    // Shared look for the first-time screens (rebuild, barracks, practice): gold ribbon titles,
    // an advisor card with a medallion, framed cards with icons and status pills, gold-rimmed
    // primary buttons. Matches the welcome screen and the Kingdom HUD.
    public partial class GameFlow
    {
        private static readonly Color PillGood = new Color(0.2f, 0.52f, 0.28f);
        private static readonly Color PillNext = new Color(0.72f, 0.5f, 0.12f);
        private static readonly Color PillBad = new Color(0.58f, 0.14f, 0.12f);
        private static readonly Color PillIdle = new Color(0.25f, 0.27f, 0.32f);

        // Painted backdrop, darkened, with a soft fade at the top and bottom.
        private void StyledBackdrop(Transform root, string art, float brightness)
        {
            var pic = UIKit.Picture(root, art);
            UIKit.Stretch(pic.rectTransform);
            if (pic.texture != null)
            {
                var fit = pic.gameObject.AddComponent<AspectRatioFitter>();
                fit.aspectMode = AspectRatioFitter.AspectMode.EnvelopeParent;
                fit.aspectRatio = pic.texture.width / (float)pic.texture.height;
            }
            pic.color = new Color(brightness, brightness, brightness);
            pic.raycastTarget = false;
            var top = UIKit.Box(root, "FadeTop", new Color(0.02f, 0.03f, 0.06f, 0.55f));
            UIKit.Anchor(top.rectTransform, new Vector2(0, 0.72f), Vector2.one, Vector2.zero, Vector2.zero);
            top.raycastTarget = false;
            var bottom = UIKit.Box(root, "FadeBottom", new Color(0.02f, 0.03f, 0.06f, 0.5f));
            UIKit.Anchor(bottom.rectTransform, Vector2.zero, new Vector2(1, 0.26f), Vector2.zero, Vector2.zero);
            bottom.raycastTarget = false;
        }

        // Gold ribbon with the screen title, pinned near the top of the screen area.
        private void StyledTitle(Transform root, string text)
        {
            var ribbon = UIKit.Box(root, "Ribbon", Color.white);
            ribbon.sprite = HudArt.Ribbon;
            ribbon.type = Image.Type.Sliced;
            var title = UIKit.Label(ribbon.transform, text.ToUpperInvariant(), 34, new Color(0.3f, 0.16f, 0.03f), TextAnchor.MiddleCenter, FontStyle.Bold);
            title.gameObject.AddComponent<Shadow>().effectColor = new Color(1f, 0.92f, 0.65f, 0.7f);
            float w = Mathf.Max(640, title.preferredWidth + 180);
            TopCentre(ribbon.rectTransform, new Vector2(0, -22), new Vector2(w, 80));
            UIKit.Stretch(title.rectTransform, 30, 4, 30, 4);
            for (int side = -1; side <= 1; side += 2)
            {
                var tail = UIKit.Box(root, "RibbonTail", Color.white);
                tail.sprite = HudArt.RibbonTail;
                tail.raycastTarget = false;
                TopCentre(tail.rectTransform, new Vector2(side * (w / 2 + 34), -36), new Vector2(96, 76));
                tail.rectTransform.localScale = new Vector3(side < 0 ? 1 : -1, 1, 1);
                tail.transform.SetSiblingIndex(ribbon.transform.GetSiblingIndex());
            }
        }

        // Advisor speech card: round medallion with a monogram, name in gold, the line in quotes.
        private void AdvisorCard(Transform root, string speaker, string line, float top = 124)
        {
            var card = UIKit.Box(root, "AdvisorCard", Color.white);
            HudArt.Dress(card, HudArt.Frame);
            card.color = new Color(0.85f, 0.95f, 1f, 0.95f);
            TopCentre(card.rectTransform, new Vector2(40, -top), new Vector2(1240, 104));
            var medal = UIKit.Dot(card.transform, "Medallion", HudArt.GoldRim, 118);
            medal.rectTransform.anchorMin = medal.rectTransform.anchorMax = new Vector2(0, 0.5f);
            medal.rectTransform.anchoredPosition = new Vector2(-20, 0);
            var inner = UIKit.Dot(medal.transform, "Inner", new Color(0.12f, 0.16f, 0.26f), 104);
            inner.rectTransform.anchoredPosition = Vector2.zero;
            bool hasArt = Portraits.TryGet(speaker, out var tex, out var crop);
            if (hasArt)
            {
                inner.gameObject.AddComponent<Mask>().showMaskGraphic = true;
                var pic = UIKit.Picture(inner.transform, "Art/pattimura-character-sheet");
                pic.texture = tex;
                pic.uvRect = crop;
                UIKit.Stretch(pic.rectTransform);
            }
            else
            {
                var mono = UIKit.Label(inner.transform, string.IsNullOrEmpty(speaker) ? "" : speaker.Substring(0, 1), 56, HudArt.GoldRim, TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Stretch(mono.rectTransform);
            }
            var text = UIKit.Label(card.transform, $"<size=18>{UITheme.GoldTag}<b>{speaker.ToUpperInvariant()}</b></color></size>\n<i>\"{line}\"</i>", 24, UIKit.Parchment, TextAnchor.MiddleLeft);
            UIKit.Stretch(text.rectTransform, 64, 8, 30, 8);
        }

        // A framed card centred at a position on the screen.
        private Image StyledCard(Transform parent, string name, Vector2 at, Vector2 size)
        {
            var card = UIKit.Box(parent, name, Color.white);
            HudArt.Dress(card, HudArt.Frame);
            UIKit.Place(card.rectTransform, at, size);
            return card;
        }

        private static Image Pill(Transform parent, string text, Color color, Vector2 at, float width = 150)
        {
            var pill = UIKit.Box(parent, "Pill", color);
            pill.raycastTarget = false;
            var edge = pill.gameObject.AddComponent<Outline>();
            edge.effectColor = new Color(0, 0, 0, 0.6f);
            edge.effectDistance = new Vector2(2, -2);
            UIKit.Place(pill.rectTransform, at, new Vector2(width, 34));
            var t = UIKit.Label(pill.transform, text.ToUpperInvariant(), 16, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(t.rectTransform);
            return pill;
        }

        // Icon plus value, e.g. a Timber icon and "50".
        private static void CostRow(Transform parent, string icon, string text, Vector2 at, int size = 22, Color? color = null)
        {
            var row = UIKit.Rect(parent, "Cost");
            UIKit.Place(row, at, new Vector2(260, 34));
            var label = UIKit.Label(row, text, size, color ?? UIKit.Parchment, TextAnchor.MiddleLeft, FontStyle.Bold);
            float w = label.preferredWidth;
            float total = 34 + 6 + w;
            HudArt.IconImage(row, icon, new Vector2(-total / 2 + 17, 0), 32, new Vector2(0.5f, 0.5f));
            UIKit.Place(label.rectTransform, new Vector2(-total / 2 + 40 + w / 2, 0), new Vector2(w + 4, 34));
        }

        private Button StyledButton(Transform parent, string label, Action onClick, Vector2 at, Vector2 size, bool primary = true, int fontSize = 28)
        {
            var b = UIKit.Button(parent, label, onClick, Color.white, fontSize);
            HudArt.DressButton(b, primary);
            UIKit.Place(b.GetComponent<RectTransform>(), at, size);
            return b;
        }

        private static string TroopIcon(string type) => type == "infantry" ? "shield" : type == "ranged" ? "bow" : "chevrons";

        // ------------------------------------------------------------------ top bar

        private Text[] chromeValues;
        private Image chromeProgress;

        private void BuildStyledTopBar(Image bar)
        {
            bar.color = new Color(0.035f, 0.045f, 0.075f, 0.96f);
            var rim = UIKit.Box(bar.transform, "Rim", new Color(HudArt.GoldDeep.r, HudArt.GoldDeep.g, HudArt.GoldDeep.b, 0.55f));
            UIKit.Anchor(rim.rectTransform, Vector2.zero, new Vector2(1, 0), new Vector2(0, -3), Vector2.zero);
            chromeProgress = UIKit.Box(rim.transform, "Progress", HudArt.GoldRim);
            UIKit.Anchor(chromeProgress.rectTransform, Vector2.zero, new Vector2(0, 1), Vector2.zero, Vector2.zero);

            HudArt.IconImage(bar.transform, "crown", new Vector2(50, 0), 54, new Vector2(0, 0.5f));
            resourcesText = UIKit.Label(bar.transform, "", 24, new Color(1f, 0.85f, 0.45f), TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Anchor(resourcesText.rectTransform, Vector2.zero, new Vector2(.215f, 1), new Vector2(86, 0), new Vector2(-8, 0));
            resourcesText.resizeTextForBestFit = true;
            resourcesText.resizeTextMinSize = 16;
            resourcesText.resizeTextMaxSize = 24;
            string[] icons = { "food", "timber", "gold" };
            chromeValues = new Text[icons.Length];
            for (int i = 0; i < icons.Length; i++)
            {
                var chip = UIKit.Box(bar.transform, "Chip_" + icons[i], Color.white);
                HudArt.Dress(chip, HudArt.ButtonNavy);
                var rt = chip.rectTransform;
                float left = .215f + i * .108f;
                UIKit.Anchor(rt, new Vector2(left, .5f), new Vector2(left + .108f, .5f),
                    new Vector2(3, -26), new Vector2(-3, 26));
                HudArt.IconImage(chip.transform, icons[i], new Vector2(22, 0), 36, new Vector2(0, .5f));
                chromeValues[i] = UIKit.Label(chip.transform, "0", 24, UIKit.Parchment, TextAnchor.MiddleRight, FontStyle.Bold);
                UIKit.Stretch(chromeValues[i].rectTransform, 45, 0, 10, 0);
                chromeValues[i].resizeTextForBestFit = true;
                chromeValues[i].resizeTextMinSize = 15;
                chromeValues[i].resizeTextMaxSize = 24;
            }

            objectiveText = UIKit.Label(bar.transform, "", 24, UIKit.Parchment, TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Anchor(objectiveText.rectTransform, new Vector2(.539f, 0), Vector2.one, new Vector2(14, 30), new Vector2(-132, -8));
            optionalText = UIKit.Label(bar.transform, "", 16, UIKit.Muted, TextAnchor.MiddleLeft);
            UIKit.Anchor(optionalText.rectTransform, new Vector2(.539f, 0), new Vector2(1, 0), new Vector2(14, 8), new Vector2(-132, 34));
        }

        private void RefreshStyledTopBar(Models.KingdomState k, Models.Objective o)
        {
            resourcesText.text = k.castleName;
            if (chromeValues != null)
            {
                chromeValues[0].text = k.resources.food.ToString("N0");
                chromeValues[1].text = k.resources.timber.ToString("N0");
                chromeValues[2].text = k.resources.gold.ToString("N0");
            }
            if (o == null) { objectiveText.text = optionalText.text = ""; return; }
            objectiveText.text = $"<size=15>{UITheme.GoldTag}STEP {o.step} OF {o.totalSteps}</color></size>\n{o.title}";
            string opt = "";
            if (o.optional != null)
                foreach (var x in o.optional) opt += (x.done ? $"{UITheme.SuccessTag}Done:</color> " : "Optional: ") + x.title + "   ";
            optionalText.text = opt;
            if (chromeProgress != null && o.totalSteps > 0)
                chromeProgress.rectTransform.anchorMax = new Vector2(Mathf.Clamp01((o.step - 1f) / o.totalSteps), 1);
        }
    }
}
