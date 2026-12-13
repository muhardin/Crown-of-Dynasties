using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Packages 29 + 30 on the Kingdom HUD: a gold one-tap Quick Play button and the Sieges
    // (Daily / Endless) entry, under the map tools on the right.
    public partial class KingdomScreen
    {
        // Quick Play, Sieges and Research sit in one row above the round City button, clear of the
        // design's bottom navigation and the map tools.
        private Button quickPlayButton, siegesButton;

        private void PlaceActionRow(Button quick, Button sieges, Button research = null)
        {
            if (quick != null) quickPlayButton = quick;
            if (sieges != null) siegesButton = sieges;
            // Bottom-right, stacked under the minimap: 260×96 each, inside the safe margin.
            const float w = 260, h = 96, gap = 10, m = UITheme.SafeMargin;
            Place(quickPlayButton, -m - w, -m, m, m + h);
            Place(siegesButton, -m - w, -m, m + h + gap, m + 2 * h + gap);
            if (research != null) Place(research, -m - w, -m, m + 2 * (h + gap), m + 3 * h + 2 * gap);

            static void Place(Button b, float x0, float x1, float a, float c)
            {
                if (b == null) return;
                UIKit.Anchor((RectTransform)b.transform, Vector2.right, Vector2.right, new Vector2(x0, a), new Vector2(x1, c));
            }
        }

        private void BuildQuickPlay()
        {
            var quick = UIKit.Button(hud, "QUICK PLAY", () => _ = flow.QuickPlay(), Color.white, 28);
            quick.gameObject.name = "Button_Quick Play";
            HudArt.Dress(quick.image, HudArt.ButtonGold);
            HudArt.OutlineLabel(quick);
            UIKit.Anchor((RectTransform)quick.transform, Vector2.one, Vector2.one, new Vector2(-264, 0), new Vector2(-24, 0)); // placed by PlaceActionRow
            var hint = UIKit.Label(quick.transform, "about 1-3 min", UITheme.BodySize, UITheme.Text, TextAnchor.LowerCenter);
            hint.raycastTarget = false;
            UIKit.Stretch(hint.rectTransform, 4, 4, 4, 6);
            hint.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.8f);
            var label = quick.GetComponentInChildren<Text>();
            label.rectTransform.offsetMin = new Vector2(label.rectTransform.offsetMin.x, 30);

            var sieges = UIKit.Button(hud, "Sieges", () => _ = flow.OpenSiegeModes(), Color.white, UITheme.LabelSize);
            sieges.gameObject.name = "Button_Sieges";
            HudArt.Dress(sieges.image, HudArt.ButtonSecondary);
            HudArt.OutlineLabel(sieges);
            UIKit.Anchor((RectTransform)sieges.transform, Vector2.one, Vector2.one, new Vector2(-240, 0), new Vector2(-24, 0));
            PlaceActionRow(quick, sieges);
        }
    }
}
