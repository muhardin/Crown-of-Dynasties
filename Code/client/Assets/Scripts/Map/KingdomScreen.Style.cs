using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Kingdom panel headers in the mockup style. Buttons, cards and popups on every page are
    // dressed by MockupStyler (on the game canvas).
    public partial class KingdomScreen
    {
        // Title banner across the top edge and the round red close button, as in the mockups.
        private void DressPanelHeader(RectTransform panel, Text head, Button close)
        {
            var banner = UIKit.Box(panel, "TitleBanner", Color.white);
            HudArt.Dress(banner, HudArt.TitleBanner);
            banner.raycastTarget = false;
            var brt = banner.rectTransform;
            brt.anchorMin = brt.anchorMax = new Vector2(0.5f, 1f);
            float width = Mathf.Clamp(head.preferredWidth + 150, 360, panel.sizeDelta.x - 200);
            brt.sizeDelta = new Vector2(width, 74);
            brt.anchoredPosition = new Vector2(0, -6);
            banner.transform.SetAsLastSibling();

            head.transform.SetParent(banner.transform, false);
            head.alignment = TextAnchor.MiddleCenter;
            head.color = new Color(1f, 0.86f, 0.5f);
            UIKit.Stretch(head.rectTransform, 46, 8, 46, 8);
            var outline = head.gameObject.AddComponent<Outline>();
            outline.effectColor = new Color(0, 0, 0, 0.8f);
            outline.effectDistance = new Vector2(1.5f, -1.5f);

            HudArt.Dress(close.image, HudArt.CloseRound);
            var label = close.GetComponentInChildren<Text>();
            if (label != null) label.text = "";
            var crt = close.GetComponent<RectTransform>();
            crt.anchorMin = crt.anchorMax = new Vector2(1, 1);
            crt.sizeDelta = new Vector2(70, 70);
            crt.anchoredPosition = new Vector2(-20, -20);
            close.transform.SetAsLastSibling();
        }
    }
}
