using System;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Package 60: War Report Cards after each war-front event, the 3-way scoreboard and Truce badges in the
    // war front, and the Grand Emperor's court (Royal Titles, Gift Chests, the Global Festival, the Hall of
    // Emperors).
    public partial class KingdomScreen
    {
        public WarCardInfo[] WarCards { get; private set; }
        public bool WarCardsOn { get; private set; }
        public ReignInfo Reign { get; private set; }
        private InputField emperorTarget;
        private static string LocalDate(long unix) => DateTimeOffset.FromUnixTimeSeconds(unix).ToLocalTime().ToString("d MMM HH:mm");

        // ------------------------------------------------------------------ war front: badges and scoreboard
        private static string TruceBadge(FrontSideInfo s, long now)
        {
            if (s == null || string.IsNullOrEmpty(s.truce)) return "";
            if (s.truce == "breaking") return $" {UITheme.ErrorTag}[Truce breaks in {KingdomMapMath.FormatDuration(Math.Max(0, s.truceEndsAt - now))}]</color>";
            return $" {UITheme.InfoTag}[Truce]</color>";
        }

        private static readonly Color[] ScoreColors = { new Color(0.85f, 0.25f, 0.2f), new Color(0.2f, 0.45f, 0.85f), new Color(0.25f, 0.65f, 0.3f), new Color(0.8f, 0.6f, 0.15f) };

        private void BuildScoreBar(RectTransform panel, FrontSideInfo[] sides, float top)
        {
            var bar = UIKit.Box(panel, "CrownPointsBar", new Color(0f, 0f, 0f, 0.35f));
            var rt = bar.rectTransform;
            rt.anchorMin = new Vector2(0, 1); rt.anchorMax = new Vector2(1, 1); rt.pivot = new Vector2(0.5f, 1);
            rt.offsetMin = new Vector2(28, -top - 22); rt.offsetMax = new Vector2(-28, -top);
            float total = Mathf.Max(1, sides.Sum(s => Mathf.Max(0, s.score)));
            float x = 0;
            for (int i = 0; i < sides.Length; i++)
            {
                float w = Mathf.Max(0, sides[i].score) / total;
                if (w <= 0) continue;
                var seg = UIKit.Box(bar.transform, "Score_" + i, ScoreColors[i % ScoreColors.Length]);
                var srt = seg.rectTransform;
                srt.anchorMin = new Vector2(x, 0); srt.anchorMax = new Vector2(x + w, 1); srt.offsetMin = srt.offsetMax = Vector2.zero;
                var t = UIKit.Label(seg.transform, sides[i].mine ? $"<b>{sides[i].name}</b>" : sides[i].name, 13, Color.white);
                UIKit.Stretch(t.rectTransform, 2, 0, 2, 0);
                x += w;
            }
        }

        // ------------------------------------------------------------------ War Report Cards
        public async Task<bool> ShowWarReportCards()
        {
            WarReportCardResponse res;
            try { res = await Net.LiveOpsAsync<WarReportCardResponse>("war_report_card"); }
            catch (Exception e) { if (this != null) Toast(CrownOfDynastiesClient.Describe(e)); return false; }
            if (this == null) return false;
            WarCards = res.cards ?? new WarCardInfo[0];
            WarCardsOn = res.on;
            BuildWarCards();
            return true;
        }

        private void BuildWarCards()
        {
            var panel = NewPanel("warcards", "War Report Cards", new Vector2(1100, 860));
            panel.anchoredPosition = new Vector2(80, 40);
            if (!WarCardsOn)
            {
                PanelText(panel, $"{UITheme.MutedTag}War Report Cards open later in this Kingdom.</color>", 80, 60, 22);
                return;
            }
            var cards = (WarCards ?? new WarCardInfo[0]).Where(c => !string.IsNullOrEmpty(c.eventId)).ToArray();
            if (cards.Length == 0)
            {
                PanelText(panel, "Fight in a war-front event (a Fortress War, a KvK or a war mode) and your card waits here when the battle ends.", 80, 80, 21).color = UIKit.Muted;
                return;
            }
            float top = 80;
            foreach (var c in cards)
            {
                var card = UIKit.Box(panel, "WarCard_" + c.eventId, c.won ? new Color(0.32f, 0.26f, 0.1f, 0.9f) : new Color(0.16f, 0.18f, 0.22f, 0.9f));
                var rt = card.rectTransform;
                rt.anchorMin = new Vector2(0, 1); rt.anchorMax = new Vector2(1, 1); rt.pivot = new Vector2(0.5f, 1);
                rt.offsetMin = new Vector2(28, -top - 132); rt.offsetMax = new Vector2(-28, -top);
                string result = c.draw ? "a draw" : c.won ? $"{UITheme.GoldTag}won</color>" : $"finished {c.place} of {c.sides}";
                var head = UIKit.Label(card.transform, $"<b>{c.name}</b> · {LocalDate(c.at)} · {c.side} {result}", 20, Color.white, TextAnchor.UpperLeft);
                UIKit.Stretch(head.rectTransform, 16, 10, 16, 96);
                var body = UIKit.Label(card.transform, $"{UITheme.GoldTag}{c.title}</color> · #{c.rank} of {c.members}\n{c.contrib:N0} points · {c.captures} forts taken · {c.sent:N0} troops sent · {c.wounded:N0} wounded · side score {c.sideScore:N0}", 18, new Color(0.9f, 0.9f, 0.9f), TextAnchor.UpperLeft);
                UIKit.Stretch(body.rectTransform, 16, 44, 200, 8);
                string share = c.share;
                var copy = UIKit.Button(card.transform, "Copy to share", () => { GUIUtility.systemCopyBuffer = share; Toast("Copied. Paste it anywhere to share your card."); }, UIKit.ButtonColor, 18);
                var crt = copy.GetComponent<RectTransform>();
                crt.anchorMin = crt.anchorMax = new Vector2(1, 0); crt.pivot = new Vector2(1, 0);
                crt.anchoredPosition = new Vector2(-14, 12); crt.sizeDelta = new Vector2(180, 52);
                copy.gameObject.name = "ShareCard_" + c.eventId;
                top += 146;
            }
        }

        // ------------------------------------------------------------------ the Grand Emperor's court
        public Task<bool> ShowGrandEmperor() => EmperorCall("");
        public Task<bool> GrantTitle(string titleId, string name) => EmperorCall("The Royal Title is given for 24 hours.", "title", titleId, "name", name ?? "");
        public Task<bool> SendGiftChest(string name) => EmperorCall("The Gift Chest is on its way.", "gift", true, "name", name ?? "");
        public Task<bool> CallFestival() => EmperorCall("The Global Festival has begun in every Kingdom.", "festival", true);

        private async Task<bool> EmperorCall(string success, params object[] fields)
        {
            GrandEmperorResponse res;
            try
            {
                res = fields.Length == 0
                    ? await Net.LiveOpsAsync<GrandEmperorResponse>("grand_emperor")
                    : await Net.LiveOpsAsync<GrandEmperorResponse>("grand_emperor", fields.Concat(new object[] { "requestId", CrownOfDynastiesClient.NewRequestId() }).ToArray());
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Reign = res.reign;
            if (!string.IsNullOrEmpty(success)) Toast(success);
            RefreshHud();
            BuildGrandEmperor();
            return true;
        }

        private void BuildGrandEmperor()
        {
            var r = Reign;
            if (r == null) return;
            var panel = NewPanel("emperor", "Grand Emperor", new Vector2(1200, 900));
            panel.anchoredPosition = new Vector2(60, 30);
            if (!r.on)
            {
                PanelText(panel, $"{UITheme.MutedTag}The Grand Emperor's court opens later.</color>", 80, 60, 22);
                return;
            }
            long now = (long)Map.ServerNow;
            float top = 80;
            bool hasEmperor = r.emperor != null && !string.IsNullOrEmpty(r.emperor.userId);
            string head = hasEmperor
                ? $"{UITheme.GoldTag}<b>Grand Emperor {r.emperor.name}</b></color> of Kingdom {r.emperor.realm} reigns until {LocalDate(r.emperor.until)}."
                  + (r.emperor.festivalUntil > now ? $"\n{UITheme.SuccessTag}Global Festival: +15% gathering and training until {LocalDate(r.emperor.festivalUntil)}.</color>" : "")
                : "No Grand Emperor reigns. The next Grand Emperor War decides who.";
            if (r.supreme != null && !string.IsNullOrEmpty(r.supreme.userId))
                head += $"\nSupreme Emperor {r.supreme.name} of Kingdom {r.supreme.realm} blesses Kingdoms {string.Join(", ", r.supreme.realms ?? new int[0])} until {LocalDate(r.supreme.until)}.";
            if (r.myTitle != null && !string.IsNullOrEmpty(r.myTitle.id))
                head += $"\nYour Royal Title: <b>{r.myTitle.name}</b> ({r.myTitle.effect}), from {r.myTitle.by}, until {LocalDate(r.myTitle.until)}.";
            PanelText(panel, head, top, 110, 20).gameObject.name = "ReignStatus";
            top += 120;
            if (r.mine && r.left != null)
            {
                PanelText(panel, $"Today: {r.left.titles} titles ({r.left.debuffs} debuffs) and {r.left.gifts} Gift Chests left. Type a lord's name:", top, 30, 19);
                top += 36;
                emperorTarget = UIKit.InputBox(panel, "", "Lord's name", 20);
                emperorTarget.gameObject.name = "EmperorTarget";
                var irt = emperorTarget.GetComponent<RectTransform>();
                irt.anchorMin = irt.anchorMax = new Vector2(0, 1); irt.pivot = new Vector2(0, 1);
                irt.anchoredPosition = new Vector2(28, -top); irt.sizeDelta = new Vector2(560, 52);
                PanelButtonAt(panel, "Gift Chest", () => _ = SendGiftChest(emperorTarget != null ? emperorTarget.text : ""), 610, top, 240, "EmperorGift");
                var fest = PanelButtonAt(panel, "Global Festival", () => _ = CallFestival(), 870, top, 280, "EmperorFestival");
                fest.interactable = !hasEmperor || !r.emperor.festivalUsed;
                top += 64;
                foreach (var t in r.titles ?? new ImperialTitleInfo[0])
                {
                    float right = 0;
                    string id = t.id;
                    var b = RowButton(panel, "Give", () => _ = GrantTitle(id, emperorTarget != null ? emperorTarget.text : ""), top, ref right, 140, "Title_" + t.id, t.kind == "debuff" ? UIKit.PanelLight : UIKit.ButtonColor);
                    b.interactable = r.left.titles > 0 && (t.kind != "debuff" || r.left.debuffs > 0);
                    RowText(panel, $"<b>{t.name}</b> · {t.effect}", top, right + 20, 19).gameObject.name = "TitleRow_" + t.id;
                    top += 48;
                }
            }
            var hall = (r.hall ?? new HallEntry[0]).Where(h => !string.IsNullOrEmpty(h.userId)).Take(6).ToArray();
            if (hall.Length > 0)
            {
                PanelText(panel, "<b>Hall of Emperors</b>\n" + string.Join("\n", hall.Select(h => $"{(h.kind == "grand" ? "Grand Emperor" : "Supreme Emperor")} {h.name} · Kingdom {h.realm} · {LocalDate(h.at)}")), top + 8, 170, 18).gameObject.name = "HallOfEmperors";
                top += 180;
            }
            PanelText(panel, string.Join("\n", (r.rules ?? new string[0]).Select(x => $"{UITheme.MutedTag}{x}</color>")), Mathf.Max(top + 6, 640), 220, 16);
        }
    }
}
