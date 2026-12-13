using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.UI
{
    // Keeps every page in the look of the UI mockups (Assets/UI). Screens are built from plain
    // coloured boxes and buttons; this dresses whatever is still plain:
    //   buttons: default/primary -> gold, green -> green, red -> red, disabled -> grey, other -> blue;
    //   selected tabs use the primary colour, so they turn gold and the others blue;
    //   plain dark or faint cards and rows -> navy cards with a gold hairline;
    //   large plain dark panels (popups) -> the gold-cornered court panel.
    // Anything that already has a sprite keeps it. It re-runs a few times a second, so content
    // added after a network call is styled too.
    public static class MockupStyle
    {
        public static void Apply(Transform root)
        {
            if (root == null || !root.gameObject.activeInHierarchy) return;
            Walk(root);
        }

        private static void Walk(Transform t)
        {
            if (t.GetComponent<NoAutoStyle>() != null) return;
            var image = t.GetComponent<Image>();
            if (image != null && image.sprite == null && t.GetComponent<Mask>() == null)
            {
                var button = t.GetComponent<Button>();
                if (button != null) StyleButton(button, image);
                else StyleBox(image);
            }
            for (int i = 0; i < t.childCount; i++)
            {
                var child = t.GetChild(i);
                if (child.gameObject.activeSelf) Walk(child);
            }
        }

        private static void StyleButton(Button button, Image image)
        {
            // Only plain text buttons: hit areas, cards and icon buttons keep their look.
            var c = image.color;
            if (c.a < 0.5f || image.transform.childCount != 1 || image.GetComponentInChildren<Text>() == null) return;
            if (((RectTransform)image.transform).rect.height > 140) return;

            Sprite face;
            bool disabled = Near(c, UIKit.ButtonDisabled);
            // §22.1: primary = gold fill, secondary = dark bezel + gold rim, danger = crimson trim.
            if (Near(c, UIKit.Bad) || Near(c, UIKit.Accent)) face = HudArt.ButtonDanger;
            else if (Near(c, UIKit.Good) || (c.g > c.r + 0.15f && c.g > c.b + 0.1f)) face = HudArt.ButtonPrimary;
            else if (Near(c, UIKit.ButtonColor) || Near(c, UIKit.Gold) || Near(c, new Color(0.35f, 0.24f, 0.13f))) face = HudArt.ButtonPrimary;
            else face = HudArt.ButtonSecondary;

            HudArt.Dress(image, face);
            if (disabled) image.color = new Color(0.55f, 0.55f, 0.6f);
            HudArt.OutlineLabel(button);
        }

        private static void StyleBox(Image image)
        {
            if (image.GetComponent<Text>() != null || image.GetComponent<RawImage>() != null) return;
            var rt = (RectTransform)image.transform;
            var size = rt.rect.size;
            if (size.x < 120 || size.y < 40) return; // bars, dividers, dots
            var c = image.color;

            // Faint white rows (open / locked list entries).
            if (c.r > 0.9f && c.g > 0.9f && c.b > 0.9f && c.a > 0.01f && c.a <= 0.16f)
            {
                HudArt.Dress(image, HudArt.RowCard);
                image.color = Color.Lerp(new Color(0.62f, 0.62f, 0.66f), Color.white, Mathf.InverseLerp(0.02f, 0.1f, c.a));
                return;
            }

            bool plainDark = c.a > 0.8f && (Near(c, UIKit.Panel) || Near(c, UIKit.PanelLight) || Near(c, UIKit.Ink));
            if (!plainDark || FillsParent(rt)) return;
            // A large plain dark box is a popup; smaller ones are cards.
            if (size.x >= 560 && size.y >= 260 && image.GetComponentInParent<Canvas>() != null && IsPopup(rt))
                HudArt.DressCourtPanel(image);
            else
                HudArt.Dress(image, HudArt.RowCard);
        }

        // A popup sits directly on a dimmer (a full-screen translucent black box).
        private static bool IsPopup(RectTransform rt)
        {
            var parent = rt.parent != null ? rt.parent.GetComponent<Image>() : null;
            return parent != null && parent.color.r < 0.05f && parent.color.a < 0.9f && FillsParent((RectTransform)parent.transform);
        }

        private static bool FillsParent(RectTransform rt) =>
            rt.anchorMin == Vector2.zero && rt.anchorMax == Vector2.one;

        private static bool Near(Color a, Color b) =>
            Mathf.Abs(a.r - b.r) + Mathf.Abs(a.g - b.g) + Mathf.Abs(a.b - b.b) < 0.12f;
    }
}
