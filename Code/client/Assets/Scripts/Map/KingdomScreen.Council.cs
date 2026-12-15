using System;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Core;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Package 57: the Kings' Council panel. Spirit of Resistance, Kingdom Relics and the Win-Streak
    // Hall of Fame for every lord; Council messages and Non-Aggression Pacts for the reigning Kings.
    public partial class KingdomScreen
    {
        public KingsCouncilResponse Council { get; private set; }
        private InputField councilInput;

        public Task<bool> ShowKingsCouncil() => CouncilCall("");

        public Task<bool> PostToCouncil(string text) => CouncilCall("Sent to the Council.", "text", text);
        public Task<bool> OfferPact(int realm) => CouncilCall($"Pact offered to Kingdom {realm}.", "propose", realm);
        public Task<bool> AcceptPact(string id) => CouncilCall("Pact signed for 4 hours.", "accept", id);
        public Task<bool> DeclinePact(string id) => CouncilCall("Pact declined.", "decline", id);
        public Task<bool> BreakPact(string id) => CouncilCall("The pact ends in 30 minutes.", "breakPact", id);

        private async Task<bool> CouncilCall(string success, params object[] fields)
        {
            KingsCouncilResponse res;
            try
            {
                res = fields.Length == 0
                    ? await Net.LiveOpsAsync<KingsCouncilResponse>("kings_council")
                    : await Net.LiveOpsAsync<KingsCouncilResponse>("kings_council", fields.Concat(new object[] { "requestId", CrownOfDynastiesClient.NewRequestId() }).ToArray());
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Council = res;
            if (!string.IsNullOrEmpty(success)) Toast(success);
            BuildKingsCouncil();
            return true;
        }

        private void BuildKingsCouncil()
        {
            var r = Council;
            if (r == null || r.council == null || r.rivalry == null) return;
            var c = r.council;
            var v = r.rivalry;
            var panel = NewPanel("council", "Kings' Council", new Vector2(1180, 940));
            panel.anchoredPosition = new Vector2(80, 30);
            if (!c.on)
            {
                PanelText(panel, $"{UITheme.MutedTag}The Kings' Council, Kingdom Relics and Spirit of Resistance open later in this Kingdom.</color>", 80, 60, 22);
                return;
            }
            float top = 80;

            // Spirit of Resistance and Kingdom Relics, for every lord.
            string res = v.resistance != null && v.resistance.active
                ? $"{UITheme.SuccessTag}<b>Spirit of Resistance</b>: home defense +{v.resistance.pct}% until {LocalTime(v.resistance.until)}.</color>"
                : $"<b>Spirit of Resistance</b> · {UITheme.MutedTag}{(v.resistance != null ? v.resistance.rule : "")}</color>";
            PanelText(panel, res, top, 34, 20).gameObject.name = "CouncilResistance";
            top += 40;
            var rel = v.relics;
            if (rel != null)
            {
                string home = rel.stolenBy > 0 ? $"{UITheme.WarningTag}Kingdom {rel.stolenBy} holds our {rel.own} until {LocalTime(rel.stolenUntil)}.</color>" : $"Our {rel.own} is at home.";
                string held = rel.held != null && rel.held.Length > 0 ? string.Join(", ", rel.held.Select(h => h.until > 0 ? $"{h.name} (from Kingdom {h.realm}, until {LocalTime(h.until)})" : h.name)) : "none";
                PanelText(panel, $"<b>Kingdom Relics</b> · {home}\nHeld: {held} · {UITheme.SuccessTag}+{rel.pct}% Gold and gathering</color>\n<size=16>{UITheme.MutedTag}{rel.rule}</color></size>", top, 92, 19).gameObject.name = "CouncilRelics";
                top += 98;
            }
            if (v.hallOfFame != null && v.hallOfFame.Length > 0)
            {
                PanelText(panel, "<b>KvK Hall of Fame</b> · best win streaks", top, 30, 20);
                top += 32;
                foreach (var h in v.hallOfFame.Take(5))
                {
                    RowText(panel, $"{(h.realm == c.realm ? UITheme.WarningTag : "")}Kingdom {h.realm}{(h.realm == c.realm ? " (yours)</color>" : "")} · best streak {h.best} · now {h.streak} · {h.wins} won, {h.losses} lost · {h.relics} Relic{(h.relics == 1 ? "" : "s")}", top, 20, 18);
                    top += 30;
                }
            }
            top += 8;

            // Pacts are public.
            PanelText(panel, $"<b>Non-Aggression Pacts</b> · <size=16>{UITheme.MutedTag}{c.rule}</color></size>", top, 58, 19);
            top += 62;
            var pacts = c.pacts ?? new CouncilPact[0];
            if (pacts.Length == 0) { PanelText(panel, $"{UITheme.MutedTag}No pacts right now.</color>", top, 30, 18); top += 32; }
            foreach (var p in pacts.Take(5))
            {
                string state = p.status == "proposed" ? $"offered, open until {LocalTime(p.offerEndsAt)}"
                    : p.status == "breaking" ? $"{UITheme.WarningTag}Kingdom {p.brokenBy} breaks it at {LocalTime(p.endAt)}</color>"
                    : $"{UITheme.SuccessTag}truce until {LocalTime(p.endAt)}</color>";
                RowText(panel, $"Kingdom {p.a} and Kingdom {p.b} · {state}", top, 400, 19);
                var id = p.id;
                if (p.canAccept)
                {
                    var ok = UIKit.Button(panel, "Sign", () => _ = AcceptPact(id), HudPrimary, 18);
                    ok.gameObject.name = "PactAccept_" + id;
                    PlaceRight(ok, top - 4, 210, 170);
                    var no = UIKit.Button(panel, "Decline", () => _ = DeclinePact(id), UIKit.PanelLight, 18);
                    no.gameObject.name = "PactDecline_" + id;
                    PlaceRight(no, top - 4, 28, 170);
                }
                else if (p.canBreak)
                {
                    var brk = UIKit.Button(panel, "Break (30 min)", () => _ = BreakPact(id), UIKit.PanelLight, 18);
                    brk.gameObject.name = "PactBreak_" + id;
                    PlaceRight(brk, top - 4, 28, 220);
                }
                top += 46;
            }

            // The Council itself, for the reigning Kings.
            bool amKing = c.king != null && c.king.Present && c.king.me;
            if (!amKing)
            {
                PanelText(panel, $"{UITheme.MutedTag}{c.readNote}</color>", top, 30, 18).gameObject.name = "CouncilReadNote";
                return;
            }
            var kings = (c.kings ?? new CouncilKing[0]).Where(k => !k.me).Take(4).ToArray();
            if (kings.Length > 0)
            {
                PanelText(panel, "<b>Kings in the Council</b>", top, 30, 20);
                top += 32;
                foreach (var k in kings)
                {
                    if (top > 800) break;
                    RowText(panel, $"King {k.name} [{k.guildTag}] · Kingdom {k.realm}", top, 260, 18);
                    int realm = k.realm;
                    bool open = pacts.Any(p => (p.a == realm || p.b == realm) && p.mine);
                    if (!open)
                    {
                        var offer = UIKit.Button(panel, "Offer pact", () => _ = OfferPact(realm), UIKit.PanelLight, 18);
                        offer.gameObject.name = "PactOffer_" + realm;
                        PlaceRight(offer, top - 4, 28, 210);
                    }
                    top += 44;
                }
            }
            var msgs = (c.messages ?? new CouncilMessage[0]).Take(5).Reverse();
            foreach (var m in msgs)
            {
                if (top > 820) break;
                RowText(panel, $"{UITheme.MutedTag}{LocalTime(m.at)} King {m.name} (Kingdom {m.realm}):</color> {Loc.Raw(m.text)}", top, 20, 17);
                top += 28;
            }
            councilInput = UIKit.InputBox(panel, "", "Write to the other Kings", 20);
            councilInput.characterLimit = 200;
            councilInput.gameObject.name = "CouncilInput";
            var irt = councilInput.GetComponent<RectTransform>();
            irt.anchorMin = irt.anchorMax = new Vector2(0, 0); irt.pivot = new Vector2(0, 0);
            irt.anchoredPosition = new Vector2(28, 28); irt.sizeDelta = new Vector2(860, 56);
            PanelButton(panel, "Send", () => { var t = councilInput != null ? councilInput.text : ""; if (!string.IsNullOrWhiteSpace(t)) _ = PostToCouncil(t); }, 900, 28, 252, HudPrimary).gameObject.name = "CouncilSend";
        }
    }
}
