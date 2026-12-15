using System;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Core;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;

namespace CrownOfDynasties.Map
{
    // Package 56: the King's Realm panel (the King's Heritage Blessing and Royal Reward Chests),
    // and marching on an Outer Sanctum from the Event Hub.
    public partial class KingdomScreen
    {
        public RoyalRealmResponse Realm { get; private set; }

        public async Task<bool> ShowRoyalRealm() => await RealmCall("", "");

        public Task<bool> GiveRoyalChest(string userId, string name) => RealmCall($"Royal Reward Chest sent to {name}.", userId);

        private async Task<bool> RealmCall(string success, string chestTo)
        {
            RoyalRealmResponse res;
            try
            {
                res = string.IsNullOrEmpty(chestTo)
                    ? await Net.LiveOpsAsync<RoyalRealmResponse>("royal_realm")
                    : await Net.LiveOpsAsync<RoyalRealmResponse>("royal_realm", "chestTo", chestTo, "requestId", CrownOfDynastiesClient.NewRequestId());
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Realm = res;
            if (!string.IsNullOrEmpty(success)) Toast(success);
            BuildRoyalRealm();
            if (!string.IsNullOrEmpty(chestTo)) _ = Refresh();
            return true;
        }

        public Task<bool> MarchOnSanctum(string sanctumId, string name, MarchTroops troops)
            => EventCall("throne_march", $"{troops.Total} troops marching on the {name}.", "requestId", CrownOfDynastiesClient.NewRequestId(), "troops", CrownOfDynastiesClient.TroopsJson(troops), "target", sanctumId);

        private void BuildRoyalRealm()
        {
            var r = Realm;
            if (r == null) return;
            var panel = NewPanel("realm", "King's Realm", new Vector2(1180, 900));
            panel.anchoredPosition = new Vector2(80, 40);
            bool reigns = r.king != null && r.king.Present;
            PanelText(panel, reigns ? $"<b>King {r.king.name}</b> [{r.king.guildTag}] reigns{(r.king.me ? " · that is you" : "")}." : "No one reigns yet. A King is crowned when a Guild wins the Throne War.", 80, 36, 22).gameObject.name = "RealmKing";
            float top = 124;

            // The King's Heritage Blessing.
            var b = r.blessing;
            string bless = b == null || !b.on ? $"{UITheme.MutedTag}The King's Heritage Blessing is not open in this Kingdom yet.</color>"
                : b.active != null && b.active.Present ? $"<b>King's Heritage Blessing: {b.active.name}</b> ({CounterPractice.Title(b.active.nation)}, won by [{b.active.guildTag}])\n{UITheme.SuccessTag}{b.active.effect}</color> for every castle in the Kingdom until another Guild wins the Throne War."
                : "No blessing yet: the Nation of the next Throne War winner sets it for the whole Kingdom.";
            PanelText(panel, bless, top, 70, 21).gameObject.name = "RealmBlessing";
            top += 76;
            if (b != null && b.all != null && b.all.Length > 0)
            {
                PanelText(panel, $"<size=16>{UITheme.MutedTag}" + string.Join(" · ", b.all.Select(x => $"{CounterPractice.Title(x.nation)}: {x.name} ({x.effect})")) + "</color></size>", top, 96, 16).gameObject.name = "RealmBlessingList";
                top += 102;
            }

            // Royal Reward Chests.
            var c = r.chests;
            if (c != null)
            {
                string contents = c.contents != null ? $"{c.contents.gold:N0} Gold, {c.contents.food:N0} Food, {c.contents.timber:N0} Timber and {c.contents.gems} Gems" : "";
                PanelText(panel, $"<b>Royal Reward Chests</b> · {c.left} of {c.max} left this reign\nEach holds {contents}. The King gives them to players who fought in the Throne War, one each.", top, 64, 20).gameObject.name = "RealmChests";
                top += 70;
                if (c.given != null && c.given.Length > 0)
                {
                    PanelText(panel, $"{UITheme.MutedTag}Given to: " + string.Join(", ", c.given.Select(g => g.name)) + "</color>", top, 30, 18);
                    top += 34;
                }
                if (reigns && r.king.me)
                {
                    int shown = 0;
                    foreach (var cand in c.candidates ?? new ChestCandidate[0])
                    {
                        if (shown >= 8 || top > 820) break;
                        var id = cand.userId;
                        var nm = cand.name;
                        RowText(panel, cand.given ? $"{nm} · {UITheme.SuccessTag}chest given</color>" : nm, top, 220, 20);
                        if (!cand.given && c.left > 0)
                        {
                            var give = UIKit.Button(panel, "Give chest", () => _ = GiveRoyalChest(id, nm), HudPrimary, 18);
                            give.gameObject.name = "GiveChest_" + id;
                            PlaceRight(give, top - 4, 28, 180);
                        }
                        top += 50;
                        shown++;
                    }
                }
            }
            PanelButton(panel, "Royal Court", () => _ = ShowRoyalCourt(), 28, 28, 240, UIKit.PanelLight).gameObject.name = "RealmCourt";
        }
    }
}
