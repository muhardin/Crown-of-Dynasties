using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Package 46: the Kingdom list and the Border Charter. Each Kingdom has its own map, Guilds,
    // wars and rankings; a Border Charter moves your castle to another one (server rules decide).
    public partial class KingdomScreen
    {
        public KingdomRealmsResponse LastRealms { get; private set; }
        private bool realmsBusy;

        public async Task ShowKingdoms()
        {
            kingdomsPage = 0;
            var panel = NewPanel("kingdoms", "Kingdoms", new Vector2(1000, 900));
            if (LastRealms == null) PanelText(panel, Loc.T("Loading…"), 120, 40).alignment = TextAnchor.MiddleCenter;
            else BuildKingdomsPanel(LastRealms);
            try
            {
                var res = await Net.KingdomInfoAsync();
                if (this == null) return;
                LastRealms = res;
                if (OpenPanel == "kingdoms") BuildKingdomsPanel(res);
            }
            catch (Exception e) { if (this != null) Toast(Networking.CrownOfDynastiesClient.Describe(e)); }
        }

        private const int KingdomsPerPage = 4;
        private int kingdomsPage;

        private void BuildKingdomsPanel(KingdomRealmsResponse r)
        {
            var panel = NewPanel("kingdoms", $"Kingdom {r.realm}", new Vector2(1000, 900));
            var head = PanelText(panel, $"You rule in Kingdom {r.realm}. New lords join Kingdom {r.open}.", 92, 40, UITheme.LabelSize);
            head.color = UITheme.Frame;
            string rules = r.rules != null
                ? $"A Border Charter moves your castle to another Kingdom: up to {r.rules.maxMight:N0} Might, after {r.rules.minDaysInKingdom} days in a Kingdom, once every {r.rules.cooldownDays} days. Leave your Guild and bring your marches home first."
                : "A Border Charter moves your castle to another Kingdom.";
            PanelText(panel, rules, 140, 90, UITheme.BodySize).color = UIKit.Muted;
            PanelText(panel, $"Border Charters: {r.charters}", 236, 40, UITheme.BodySize);

            float top = 290;
            // The player's own Kingdom first, then the one open to new lords, then by number.
            var rows = new List<KingdomRealmRow>(r.kingdoms ?? new KingdomRealmRow[0]);
            rows.Sort((a, b) => a.mine != b.mine ? (a.mine ? -1 : 1) : a.open != b.open ? (a.open ? -1 : 1) : a.realm.CompareTo(b.realm));
            int pages = Mathf.Max(1, Mathf.CeilToInt(rows.Count / (float)KingdomsPerPage));
            kingdomsPage = Mathf.Clamp(kingdomsPage, 0, pages - 1);
            for (int i = kingdomsPage * KingdomsPerPage; i < Mathf.Min(rows.Count, (kingdomsPage + 1) * KingdomsPerPage); i++)
            {
                var k = rows[i];
                var row = UIKit.Box(panel, $"Realm_{k.realm}", new Color(0, 0, 0, 0.25f));
                UIKit.Anchor(row.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(28, -top - 104), new Vector2(-28, -top));
                string tag = k.mine ? " · yours" : k.open ? " · open to new lords" : "";
                var name = UIKit.Label(row.transform, $"Kingdom {k.realm}{tag}", UITheme.LabelSize, k.mine ? UIKit.Gold : UITheme.Text, TextAnchor.UpperLeft, FontStyle.Bold);
                UIKit.Anchor(name.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(18, -44), new Vector2(-300, -6));
                string sub = $"{k.castles:N0} castles" + (k.mine || k.canMove || string.IsNullOrEmpty(k.reason) ? "" : $" · {k.reason}");
                var info = UIKit.Label(row.transform, sub, UITheme.BodySize, UIKit.Muted, TextAnchor.UpperLeft);
                info.horizontalOverflow = HorizontalWrapMode.Wrap;
                info.resizeTextForBestFit = true;
                info.resizeTextMinSize = 18;
                info.resizeTextMaxSize = UITheme.BodySize;
                UIKit.Anchor(info.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(18, -82), new Vector2(-300, -44));
                if (!k.mine)
                {
                    int target = k.realm;
                    var move = UIKit.Button(row.transform, "Move here", () => _ = MoveKingdom(target), HudPrimary, UITheme.LabelSize);
                    move.gameObject.name = $"Button_MoveRealm_{k.realm}";
                    HudArt.Dress(move.image, k.canMove ? HudArt.ButtonPrimary : HudArt.ButtonSecondary);
                    move.gameObject.AddComponent<NoAutoStyle>();
                    move.interactable = k.canMove && !realmsBusy;
                    UIKit.Anchor(move.GetComponent<RectTransform>(), new Vector2(1, 0.5f), new Vector2(1, 0.5f), new Vector2(-268, -44), new Vector2(-12, 44));
                }
                top += 114;
            }
            if (pages < 2) return;
            var back = PanelButton(panel, "Previous", () => { kingdomsPage--; BuildKingdomsPanel(r); }, 28, 28, 260, UIKit.PanelLight);
            back.gameObject.name = "Button_KingdomsPrevious";
            back.interactable = kingdomsPage > 0;
            var next = PanelButton(panel, "Next", () => { kingdomsPage++; BuildKingdomsPanel(r); }, 712, 28, 260, UIKit.PanelLight);
            next.gameObject.name = "Button_KingdomsNext";
            next.interactable = kingdomsPage < pages - 1;
            var at = UIKit.Label(panel, $"{kingdomsPage + 1} / {pages}", UITheme.LabelSize, UIKit.Muted, TextAnchor.MiddleCenter);
            UIKit.Anchor(at.rectTransform, new Vector2(0, 0), new Vector2(1, 0), new Vector2(300, 28), new Vector2(-300, 124));
        }

        private async Task MoveKingdom(int realm)
        {
            if (realmsBusy) return;
            realmsBusy = true;
            try
            {
                var res = await Net.KingdomMigrateAsync(realm);
                if (this == null) return;
                Toast($"Your castle crossed the border into Kingdom {res.moved.to}.");
                RefreshHud();
                kingdomsPage = 0;
                GoHome(); // closes the panel; show it again with the new Kingdom
                LastRealms = await Net.KingdomInfoAsync();
                if (this != null) BuildKingdomsPanel(LastRealms);
            }
            catch (Exception e) { if (this != null) Toast(Networking.CrownOfDynastiesClient.Describe(e)); }
            finally { realmsBusy = false; }
        }
    }
}
