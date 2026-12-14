using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Game
{
    // Landscape welcome screen: live starter preview, nation selection and policy consent.
    public partial class GameFlow
    {
        [SerializeField] private string termsUrl;
        [SerializeField] private string privacyUrl;
        private const string PrefTermsAccepted = "cod.welcome.acceptedPolicies";

        private bool PublishedPolicies => IsPolicyUrl(termsUrl) && IsPolicyUrl(privacyUrl);
        private string PolicyIdentity => termsUrl + "\n" + privacyUrl;
        private bool CanBegin => PublishedPolicies ? TermsAccepted : Debug.isDebugBuild;

        private static bool IsPolicyUrl(string value) =>
            Uri.TryCreate(value, UriKind.Absolute, out var url) && url.Scheme == Uri.UriSchemeHttps &&
            !url.Host.EndsWith(".example", StringComparison.OrdinalIgnoreCase) &&
            !url.Host.EndsWith(".invalid", StringComparison.OrdinalIgnoreCase) &&
            !url.IsLoopback;

        private string welcomeNation = "indonesia";
        private RectTransform welcomeCards;
        private Image welcomeHeaderCrest, welcomeHeaderMotif;
        private RectTransform welcomeLayout;
        private Button welcomeBegin;
        private Image welcomeCheckMark;
        private List<HeroDefinition> welcomeStarters = new List<HeroDefinition>();
        private static readonly Color SerifGold = new Color(1f, 0.84f, 0.46f);
        private static readonly Color DarkInk = new Color(0.26f, 0.13f, 0.03f);

        private bool TermsAccepted => PublishedPolicies && PlayerPrefs.GetString(PrefTermsAccepted) == PolicyIdentity;

        public async Task ShowNationSelect()
        {
            var root = NewScreen("nation_select", true);
            topBar.SetActive(false);
            BuildWelcome(root);

            try
            {
                var heroes = await Net.ListHeroesAsync();
                welcomeStarters = new List<HeroDefinition>();
                foreach (var h in heroes.heroes) if (h.acquisition == "free_starter") welcomeStarters.Add(h);
                // The server lists a free starter only for nations that are open (the four of the
                // last expansion open with their release flag), so a starter opens its card.
                OpenNationsWithStarters(welcomeStarters.ConvertAll(h => h.nation));
            }
            catch (Exception e)
            {
                Debug.LogWarning($"[GameFlow] Could not load heroes: {e.Message}");
            }
            if (CurrentScreen != "nation_select") return;
            if (welcomeContent != null)
            {
                UIKit.Clear(welcomeContent);
                BuildNationCards(welcomeContent);
            }
            SelectWelcomeNation(welcomeNation);
        }

        private RectTransform welcomeContent;

        private static Text Serif(Transform parent, string text, int size, Color color, TextAnchor align = TextAnchor.MiddleCenter, bool outline = true)
        {
            var t = UIKit.Display(UIKit.Label(parent, text, size, color, align, FontStyle.Bold));
            if (outline)
            {
                var o = t.gameObject.AddComponent<Outline>();
                o.effectColor = new Color(0.08f, 0.03f, 0.01f, 0.9f);
                o.effectDistance = new Vector2(2, -2);
            }
            return t;
        }

        private static Image GoldDiamond(Transform parent, Vector2 at, float size, Vector2 anchor)
        {
            var d = UIKit.Box(parent, "Diamond", HudArt.GoldRim);
            d.raycastTarget = false;
            d.rectTransform.anchorMin = d.rectTransform.anchorMax = anchor;
            d.rectTransform.anchoredPosition = at;
            d.rectTransform.sizeDelta = new Vector2(size, size);
            d.rectTransform.localRotation = Quaternion.Euler(0, 0, 45);
            return d;
        }

        private static Image GoldLine(Transform parent, Vector2 anchor, float x0, float x1, float y, float alpha = 0.7f, float thick = 2f)
        {
            var l = UIKit.Box(parent, "Line", new Color(HudArt.GoldRim.r, HudArt.GoldRim.g, HudArt.GoldRim.b, alpha));
            l.raycastTarget = false;
            UIKit.Anchor(l.rectTransform, anchor, anchor, new Vector2(x0, y - thick / 2), new Vector2(x1, y + thick / 2));
            return l;
        }

        private void BuildWelcome(Transform root)
        {
            // Backdrop: the kingdom map, lightly darkened.
            var back = UIKit.Rect(root, "WelcomeBackdrop");
            UIKit.Stretch(back);
            back.gameObject.AddComponent<RectMask2D>();
            var map = UIKit.Picture(back, "Art/three-ring-world-map");
            UIKit.Stretch(map.rectTransform);
            if (map.texture != null)
            {
                var fit = map.gameObject.AddComponent<AspectRatioFitter>();
                fit.aspectMode = AspectRatioFitter.AspectMode.EnvelopeParent;
                fit.aspectRatio = map.texture.width / (float)map.texture.height;
            }
            map.color = new Color(0.84f, 0.87f, 0.89f);
            var tint = UIKit.Box(root, "Tint", new Color(0.02f, 0.06f, 0.12f, 0.38f));
            UIKit.Stretch(tint.rectTransform);
            tint.raycastTarget = false;

            welcomeLayout = UIKit.Rect(root, "WelcomeLayout");
            UIKit.Place(welcomeLayout, Vector2.zero, new Vector2(1920, 1080));
            FitWelcomeLayout();
            BuildWelcomeHeader(welcomeLayout);

            var content = UIKit.Rect(welcomeLayout, "WelcomeContent");
            UIKit.Stretch(content, 48, 168, 48, 196);
            welcomeContent = content;
            BuildNationCards(content);
            BuildWelcomeFooter(welcomeLayout);
            SelectWelcomeNation(welcomeNation);
        }

        private void AnimateWelcome()
        {
            // The selection glow breathes gently under the chosen card.
            var glow = welcomeCards != null ? welcomeCards.Find("SelectedGlow") : null;
            if (glow != null) glow.localScale = Vector3.one * (1f + Mathf.Sin(Time.unscaledTime * 2f) * 0.015f);
        }

        private void FitWelcomeLayout()
        {
            if (welcomeLayout == null) return;
            var area = ((RectTransform)welcomeLayout.parent).rect.size;
            float scale = Mathf.Min(area.x / welcomeLayout.rect.width, area.y / welcomeLayout.rect.height);
            var size = Vector3.one * scale;
            if (scale > 0 && welcomeLayout.localScale != size) welcomeLayout.localScale = size;
        }

        private void BuildWelcomeHeader(Transform root)
        {
            // Corner buttons: back replays the intro, the menu holds Terms, Privacy and the intro.
            var backBtn = UIKit.Button(root, "", () => ShowIntro(), Color.white);
            backBtn.gameObject.name = "WelcomeBack";
            HudArt.Dress(backBtn.GetComponent<Image>(), HudArt.Frame);
            UIKit.Anchor(backBtn.GetComponent<RectTransform>(), new Vector2(0, 1), new Vector2(0, 1), new Vector2(48, -144), new Vector2(144, -48));
            HudArt.IconImage(backBtn.transform, "back", Vector2.zero, 56, new Vector2(0.5f, 0.5f));
            var menuBtn = UIKit.Button(root, "", ShowWelcomeMenu, Color.white);
            menuBtn.gameObject.name = "WelcomeMenu";
            HudArt.Dress(menuBtn.GetComponent<Image>(), HudArt.Frame);
            UIKit.Anchor(menuBtn.GetComponent<RectTransform>(), Vector2.one, Vector2.one, new Vector2(-144, -144), new Vector2(-48, -48));
            HudArt.IconImage(menuBtn.transform, "menu", Vector2.zero, 56, new Vector2(0.5f, 0.5f));

            var header = UIKit.Rect(root, "WelcomeTitle");
            TopCentre(header, new Vector2(0, -36), new Vector2(820, 123));

            var shade = UIKit.Box(header, "Title shade", new Color(.018f, .03f, .058f, .94f));
            shade.sprite = HudArt.Glow;
            shade.raycastTarget = false;
            UIKit.Place(shade.rectTransform, new Vector2(0, -8), new Vector2(1070, 208));

            // Header banner motif and crest: two of the three nation tokens (§22.8).
            welcomeHeaderMotif = UIKit.Box(header, "HeaderMotif", Color.white);
            welcomeHeaderMotif.sprite = UITheme.HeaderMotif;
            welcomeHeaderMotif.raycastTarget = false;
            TopCentre(welcomeHeaderMotif.rectTransform, new Vector2(0, -52), new Vector2(980, 60));
            welcomeHeaderCrest = UIKit.Box(header, "HeaderCrest", Color.white);
            welcomeHeaderCrest.sprite = UITheme.Crest;
            welcomeHeaderCrest.preserveAspect = true;
            welcomeHeaderCrest.raycastTarget = false;
            TopCentre(welcomeHeaderCrest.rectTransform, new Vector2(-540, -42), new Vector2(80, 80));
            var crest = UIKit.Box(header, "Welcome crown", Color.white);
            crest.sprite = HudArt.CourtCrest;
            crest.preserveAspect = true;
            crest.raycastTarget = false;
            TopCentre(crest.rectTransform, Vector2.zero, new Vector2(138, 51));

            var title = Serif(header, "CROWN OF DYNASTIES", 40, UIKit.Parchment, TextAnchor.MiddleCenter, false);
            title.horizontalOverflow = HorizontalWrapMode.Overflow;
            title.resizeTextForBestFit = true;
            title.resizeTextMinSize = 28;
            title.resizeTextMaxSize = 40;
            TopCentre(title.rectTransform, new Vector2(0, -57), new Vector2(770, 48));
            var shadow = title.gameObject.AddComponent<Shadow>();
            shadow.effectColor = new Color(.015f, .022f, .04f, .95f);
            shadow.effectDistance = new Vector2(1, -2);

            GoldLine(header, new Vector2(.5f, 0), -185, -12, 7, .6f);
            GoldLine(header, new Vector2(.5f, 0), 12, 185, 7, .6f);
            GoldDiamond(header, new Vector2(0, 7), 7, new Vector2(.5f, 0));
        }

        // §22.8: five cards with the same components; locked nations preview their identity too.
        private void BuildNationCards(RectTransform content)
        {
            var heading = Serif(content, "Choose your nation", UITheme.HeaderSize + 4, UIKit.Parchment, TextAnchor.MiddleCenter, false);
            heading.gameObject.name = "ChooseHeading";
            UIKit.Anchor(heading.rectTransform, Vector2.up, Vector2.one, new Vector2(0, -48), Vector2.zero);
            var cards = new List<NationSelectView.Card>();
            foreach (var n in Nations)
            {
                var hero = welcomeStarters.Find(h => h.nation == n.id);
                cards.Add(new NationSelectView.Card
                {
                    Id = n.id, Label = n.label, Open = n.open, Tagline = Loc.T(TaglineOf(n.id)),
                    HeroName = hero != null ? hero.name : StarterNameOf(n.id),
                    HeroRole = Loc.T(hero != null && !string.IsNullOrEmpty(hero.title) ? hero.title : StarterTitleOf(n.id))
                });
            }
            welcomeCards = NationSelectView.BuildGrid(content, cards, SelectWelcomeNation);
            welcomeCards.anchoredPosition = new Vector2(0, -36);
        }

        public static string TaglineOf(string id)
        {
            switch (id)
            {
                case "indonesia": return "Rally the islands under the Sun of Majapahit.";
                case "malaysia": return "Guard the straits and turn trade winds into a dynasty.";
                case "china": return "Raise the Great Wall and unite the warring states.";
                case "japan": return "Unify the clans, castle by castle.";
                case "thailand": return "Raise golden spires from the river kingdom of Sukhothai.";
                case "vietnam": return "Return the sword to the lake and drive out every invader.";
                case "turkey": return "Found a house that will rule three continents.";
                case "britain": return "Gather a fellowship of knights around the Round Table.";
                default: return "Hold the Rhine with steel and oath.";
            }
        }

        private static string StarterNameOf(string id) =>
            id == "indonesia" ? "Pattimura" : id == "malaysia" ? "Parameswara" : id == "china" ? "Qin Shi Huang" : id == "japan" ? "Toyotomi Hideyoshi" :
            id == "thailand" ? "King Ramkhamhaeng" : id == "vietnam" ? "Le Loi" : id == "turkey" ? "Osman I" : id == "britain" ? "King Arthur" : "Siegfried";

        private static string StarterTitleOf(string id) =>
            id == "indonesia" ? "Defender of Maluku" : id == "malaysia" ? "Founder of Melaka" : id == "china" ? "First Emperor" : id == "japan" ? "The Great Unifier" :
            id == "thailand" ? "King of Sukhothai" : id == "vietnam" ? "King of the Returned Sword" : id == "turkey" ? "Founder of a House" : id == "britain" ? "King of Camelot" : "The Dragon Slayer";

        // Footer: policy consent on the left, Begin on the right, inside the 48 px safe margin.
        private void BuildWelcomeFooter(RectTransform layout)
        {
            var termsRow = UIKit.Rect(layout, "Terms");
            UIKit.Anchor(termsRow, Vector2.zero, Vector2.zero, new Vector2(48, 48), new Vector2(1100, 148));
            if (PublishedPolicies)
            {
                var check = UIKit.Button(termsRow, "", ToggleTerms, Color.white);
                check.gameObject.name = "TermsCheck";
                var checkTarget = check.GetComponent<Image>();
                checkTarget.color = Color.clear;
                check.transition = Selectable.Transition.None;
                var checkRt = check.GetComponent<RectTransform>();
                checkRt.anchorMin = checkRt.anchorMax = new Vector2(0, 0.5f);
                checkRt.sizeDelta = new Vector2(110, 100);
                checkRt.anchoredPosition = new Vector2(55, 0);
                var checkFrame = UIKit.Box(check.transform, "Checkbox", Color.white);
                checkFrame.sprite = HudArt.CourtCheckbox;
                checkFrame.raycastTarget = false;
                UIKit.Place(checkFrame.rectTransform, Vector2.zero, new Vector2(44, 44));
                welcomeCheckMark = UIKit.Box(checkFrame.transform, "Checkmark", Color.white);
                welcomeCheckMark.sprite = HudArt.CourtTick;
                welcomeCheckMark.raycastTarget = false;
                UIKit.Stretch(welcomeCheckMark.rectTransform, 4, 4, 4, 4);
                welcomeCheckMark.enabled = TermsAccepted;
                var agree = UIKit.Label(termsRow, "I have read and agree to the", UITheme.BodySize, UIKit.Parchment, TextAnchor.MiddleLeft);
                UIKit.Anchor(agree.rectTransform, new Vector2(0, .5f), Vector2.one, new Vector2(114, 0), Vector2.zero);
                var links = UIKit.Rect(termsRow, "AgreementLinks");
                UIKit.Anchor(links, Vector2.zero, new Vector2(1, .5f), new Vector2(114, 0), Vector2.zero);
                float x = LinkButton(links, "Terms of Service", termsUrl, 0) + 8;
                var and = UIKit.Label(links, "and", UITheme.BodySize, UIKit.Parchment, TextAnchor.MiddleLeft);
                UIKit.Anchor(and.rectTransform, Vector2.zero, new Vector2(0, 1), new Vector2(x, 0), new Vector2(x + 52, 0));
                LinkButton(links, "Privacy Policy", privacyUrl, x + 52);
            }
            else
            {
                var status = UIKit.Label(termsRow, Debug.isDebugBuild ? "Development preview" : "Policies are unavailable.",
                    UITheme.BodySize, UIKit.Muted, TextAnchor.MiddleLeft);
                UIKit.Stretch(status.rectTransform, 18, 0, 0, 0);
            }
            welcomeBegin = UIKit.Button(layout, "Begin", () => { if (CanBeginWith(welcomeNation)) _ = ChooseNation(welcomeNation); }, Color.white, UITheme.LabelSize + 2);
            welcomeBegin.gameObject.name = "BeginNation";
            welcomeBegin.gameObject.AddComponent<NoAutoStyle>();
            HudArt.Dress(welcomeBegin.image, HudArt.ButtonPrimary);
            var blabel = welcomeBegin.GetComponentInChildren<Text>();
            UIKit.Display(blabel);
            blabel.color = UITheme.Text;
            blabel.fontStyle = FontStyle.Bold;
            blabel.gameObject.AddComponent<Shadow>().effectColor = new Color(0.21f, 0.10f, 0.02f, 0.95f);
            UIKit.Anchor(welcomeBegin.GetComponent<RectTransform>(), Vector2.right, Vector2.right, new Vector2(-48 - 440, 48), new Vector2(-48, 148));
        }

        private bool CanBeginWith(string id) => CanBegin && Array.Exists(Nations, n => n.id == id && n.open);

        private static void TopCentre(RectTransform rt, Vector2 at, Vector2 size)
        {
            rt.anchorMin = rt.anchorMax = new Vector2(0.5f, 1);
            rt.pivot = new Vector2(0.5f, 1);
            rt.anchoredPosition = at;
            rt.sizeDelta = size;
        }

        private void ShowWelcomeMenu()
        {
            UIKit.Clear(overlayRoot);
            var dim = UIKit.Box(overlayRoot, "MenuDim", new Color(0, 0, 0, 0.6f));
            UIKit.Stretch(dim.rectTransform);
            dim.gameObject.AddComponent<Button>().onClick.AddListener(() => UIKit.Clear(overlayRoot));
            var panel = UIKit.Box(dim.transform, "WelcomeMenuPanel", Color.white);
            HudArt.DressCourtPanel(panel);
            UIKit.Place(panel.rectTransform, Vector2.zero, new Vector2(520, 520));
            var t = Serif(panel.transform, "MENU", 32, SerifGold);
            UIKit.Place(t.rectTransform, new Vector2(0, 211), new Vector2(400, 50));
            var items = new List<(string label, Action act)>
            {
                ("Replay intro", () => { UIKit.Clear(overlayRoot); ShowIntro(); }),
                ("Settings", () => ShowSettings()),
                ("Audio settings", ShowAudioSettings)
            };
            if (PublishedPolicies)
            {
                items.Add(("Terms of Service", () => Application.OpenURL(termsUrl)));
                items.Add(("Privacy Policy", () => Application.OpenURL(privacyUrl)));
            }
            items.Add(("Close", () => UIKit.Clear(overlayRoot)));
            for (int i = 0; i < items.Count; i++)
            {
                var b = UIKit.Button(panel.transform, items[i].label, items[i].act, Color.white, 24);
                HudArt.DressButton(b, i == 0);
                UIKit.Place(b.GetComponent<RectTransform>(), new Vector2(0, 137 - i * 78), new Vector2(380, 68));
            }
        }

        private float LinkButton(Transform parent, string text, string url, float x)
        {
            var b = UIKit.Button(parent, text, () => Application.OpenURL(url), Color.clear, 22);
            b.gameObject.name = "Link_" + text.Replace(" ", "");
            var t = b.GetComponentInChildren<Text>();
            t.color = new Color(0.45f, 0.78f, 1f);
            t.alignment = TextAnchor.MiddleLeft;
            t.horizontalOverflow = HorizontalWrapMode.Overflow;
            float w = Mathf.Max(text == "Terms of Service" ? 178 : 156, t.preferredWidth + 10);
            var rt = b.GetComponent<RectTransform>();
            UIKit.Anchor(rt, Vector2.zero, new Vector2(0, 1), new Vector2(x, 4), new Vector2(x + w, -4));
            UIKit.Stretch(t.rectTransform);
            var underline = UIKit.Box(b.transform, "Underline", new Color(0.45f, 0.78f, 1f, 0.8f));
            underline.raycastTarget = false;
            UIKit.Anchor(underline.rectTransform, Vector2.zero, new Vector2(1, 0), new Vector2(0, 6), new Vector2(0, 8));
            return x + w;
        }

        private void ToggleTerms()
        {
            if (!PublishedPolicies) return;
            PlayerPrefs.SetString(PrefTermsAccepted, TermsAccepted ? "" : PolicyIdentity);
            PlayerPrefs.Save();
            if (welcomeCheckMark != null) welcomeCheckMark.enabled = TermsAccepted;
            RefreshBegin();
        }

        private void RefreshBegin()
        {
            if (welcomeBegin == null) return;
            var nation = Nations[Array.FindIndex(Nations, n => n.id == welcomeNation)];
            bool ready = CanBeginWith(welcomeNation);
            welcomeBegin.interactable = ready;
            welcomeBegin.image.sprite = ready ? HudArt.ButtonPrimary : HudArt.ButtonSecondary;
            UIKit.SetButtonLabel(welcomeBegin, !nation.open ? $"{nation.label}: {Loc.T("Coming soon")}" : CanBegin ? $"Begin as {nation.label}" : PublishedPolicies ? "Accept policies to continue" : "Unavailable");
        }

        private static string Words(string id)
        {
            if (string.IsNullOrEmpty(id)) return "";
            var parts = id.Split('_');
            for (int i = 0; i < parts.Length; i++)
                if (parts[i].Length > 0) parts[i] = char.ToUpperInvariant(parts[i][0]) + parts[i].Substring(1);
            return string.Join(" ", parts);
        }

        // Choosing a card swaps exactly three tokens (§22.8): the header crest, the header banner
        // motif and the accent hue (selection glow). Frames, fonts and layout never change.
        public void SelectWelcomeNation(string id)
        {
            if (!Array.Exists(Nations, nation => nation.id == id)) return;
            welcomeNation = id;
            UITheme.SetNation(id);
            if (welcomeHeaderCrest != null) welcomeHeaderCrest.sprite = UITheme.Crest;
            if (welcomeHeaderMotif != null) welcomeHeaderMotif.sprite = UITheme.HeaderMotif;
            NationSelectView.Select(welcomeCards, id);
            NationSelectView.Reveal(welcomeCards, id);
            RefreshBegin();
        }
    }
}
