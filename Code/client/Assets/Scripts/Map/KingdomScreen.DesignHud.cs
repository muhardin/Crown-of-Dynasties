using System;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // The HUD frame shared by the Kingdom map and the city, laid out as in Assets/UI
    // (build_CITY_page, the world map mockup): resource chips top-right with a + on Gems, and the
    // compact navigation bottom-right — Campaign, Heroes, Bag, Guild, Shop as icon-over-label items
    // on a navy plate, ending in the big round City / World button.
    public partial class KingdomScreen
    {
        private const float NavItemW = 150f, NavH = 120f, NavRound = 190f;

        private void BuildBottomNav()
        {
            string[] items = { "Campaign", "Heroes", "Bag", "Guild", "Shop" };
            string[] icons = { "campaign", "heroes", "bag", "guild", "shop" };
            Action[] onItem = { () => _ = flow.OpenCampaign(), ShowHeroes, () => _ = ShowBag(), () => _ = ShowGuild(), ShowShop };
            var menu = UIKit.Box(hud, "Menu", Color.white);
            HudArt.Dress(menu, HudArt.NavPlate);
            menu.gameObject.AddComponent<NoAutoStyle>();
            // §22.2: one dock, bottom-center, inside the safe margin.
            float width = 40 + items.Length * NavItemW + NavRound;
            var bottom = new Vector2(0.5f, 0f);
            UIKit.Anchor(menu.rectTransform, bottom, bottom, new Vector2(-width / 2, Safe), new Vector2(width / 2, Safe + NavH));
            for (int i = 0; i < items.Length; i++)
            {
                var b = UIKit.Button(menu.transform, items[i], onItem[i], Color.clear, UITheme.LabelSize);
                b.gameObject.name = "Button_" + items[i];
                b.image.color = new Color(1, 1, 1, 0.001f); // keeps the whole cell tappable
                var rt = (RectTransform)b.transform;
                UIKit.Anchor(rt, Vector2.zero, Vector2.up, new Vector2(40 + i * NavItemW, 4), new Vector2(40 + (i + 1) * NavItemW, -8));
                HudArt.IconImage(rt, icons[i], new Vector2(0, 16), 60, new Vector2(0.5f, 0.5f)).raycastTarget = false;
                var label = b.GetComponentInChildren<Text>();
                label.text = Loc.T(items[i]).ToUpperInvariant();
                label.alignment = TextAnchor.LowerCenter;
                label.fontStyle = FontStyle.Bold;
                label.color = UITheme.Text;
                label.horizontalOverflow = HorizontalWrapMode.Overflow;
                UIKit.Stretch(label.rectTransform, 0, 4, 0, 0);
                label.gameObject.AddComponent<Outline>().effectColor = new Color(0, 0, 0, 0.85f);
                if (i > 0)
                {
                    var div = UIKit.Box(menu.transform, "Divider", Color.white);
                    div.sprite = HudArt.NavDivider;
                    div.raycastTarget = false;
                    UIKit.Anchor(div.rectTransform, Vector2.zero, Vector2.up, new Vector2(40 + i * NavItemW - 2, 16), new Vector2(40 + i * NavItemW + 2, -18));
                }
            }

            // The big round button at the dock's right end: CITY in the World, WORLD MAP in the City (§22.4).
            var round = UIKit.Button(hud, "City", ToggleCityView, Color.white, UITheme.LabelSize);
            round.gameObject.name = "Button_City";
            round.image.sprite = HudArt.KingdomMedallion;
            round.gameObject.AddComponent<NoAutoStyle>();
            var rr = (RectTransform)round.transform;
            rr.anchorMin = rr.anchorMax = bottom;
            rr.pivot = new Vector2(1, 0);
            rr.anchoredPosition = new Vector2(width / 2, Safe);
            rr.sizeDelta = new Vector2(NavRound, NavRound);
            var glow = UIKit.Dot(rr, "ActiveGlow", new Color(1f, 0.85f, 0.45f, 0.16f), NavRound + 18);
            glow.raycastTarget = false;
            glow.transform.SetAsFirstSibling();
            cityNavIcon = HudArt.IconImage(rr, "city", new Vector2(0, 14), 104, new Vector2(0.5f, 0.5f));
            cityNavIcon.raycastTarget = false;
            var text = round.GetComponentInChildren<Text>();
            text.text = Loc.T("City").ToUpperInvariant();
            text.horizontalOverflow = HorizontalWrapMode.Overflow;
            text.fontStyle = FontStyle.Bold;
            text.color = UITheme.Text;
            text.alignment = TextAnchor.LowerCenter;
            UIKit.Stretch(text.rectTransform, 0, 14, 0, 0);
            text.transform.SetAsLastSibling();
            text.gameObject.AddComponent<Outline>().effectColor = new Color(0, 0, 0, 0.9f);
            cityNav = round;
        }
    }
}
