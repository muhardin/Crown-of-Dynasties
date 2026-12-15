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
    // Milestone C package 14: rival castle actions (scout, attack, reinforce) and the Defense panel
    // (incoming marches, Embassy, PvP marches with recall, battle and scout reports).
    public partial class KingdomScreen
    {
        public PvpStatus Pvp { get; private set; }
        public CastleInfo RivalCastle { get; private set; }
        private MarchTroops pvpTroops = new MarchTroops();
        private bool confirmDropProtection;

        private async Task<PvpResponse> PvpCall(string rpc, params object[] fields)
        {
            try { return await Net.PvpAsync(rpc, fields); }
            catch (Exception e)
            {
                if (this == null) return null;
                string msg = CrownOfDynastiesClient.Describe(e);
                if (msg.Contains("dropProtection") && OpenPanel == "rival")
                {
                    confirmDropProtection = true;
                    BuildRivalPanel();
                    Toast(msg.Replace(" Send again with dropProtection to confirm.", " Confirm to attack anyway."));
                }
                else Toast(msg);
                return null;
            }
        }

        public async Task ShowRivalCastle(MapCastle c)
        {
            var res = await PvpCall("castle_view", "userId", c.ownerUserId);
            if (res == null || this == null) return;
            RivalCastle = res.castle;
            confirmDropProtection = false;
            var home = Map.Data != null && Map.Data.mine != null ? Map.Data.mine.troopsHome : new MarchTroops();
            pvpTroops = new MarchTroops { infantry = home.infantry, ranged = home.ranged, cavalry = home.cavalry };
            BuildRivalPanel();
        }

        private bool pvpBySea;

        private void BuildRivalPanel()
        {
            var c = RivalCastle;
            if (c == null) return;
            var panel = NewPanel("rival", (string.IsNullOrEmpty(c.guildTag) ? "" : $"[{c.guildTag}] ") + c.name, new Vector2(c.guildmate ? 900 : 1080, 700));
            string prot = c.@protected ? $"\n{UITheme.WarningTag}Under {c.protection}: no attacks or scouts.</color>" : "";
            string emb = c.guildmate ? $"\nGuildmate · Embassy {c.embassyUsed}/{c.embassyCapacity}" : "";
            PanelText(panel, $"{CounterPractice.Title(c.nation)} · Might {c.might:N0}\nX:{Mathf.RoundToInt(c.x)} Y:{Mathf.RoundToInt(c.y)} · {c.distance} units away · scout arrives in {KingdomMapMath.FormatDuration(c.scoutSec)}" +
                      (c.guildmate ? "" : $"\nAttacks left this hour: {Mathf.Max(0, c.attacksLeft)} of 2") + emb + prot, 80, 170, 23);

            var home = Map.Data != null && Map.Data.mine != null ? Map.Data.mine.troopsHome : new MarchTroops();
            string[] types = { "infantry", "ranged", "cavalry" };
            string[] names = { "Infantry", "Ranged", "Cavalry" };
            float top = 262;
            for (int i = 0; i < types.Length; i++)
            {
                string t = types[i];
                int have = Get(home, t);
                float right = 0;
                RowButton(panel, "All", () => { Set(pvpTroops, t, have); BuildRivalPanel(); }, top, ref right, 80, "PvpAll_" + t);
                RowButton(panel, "+10", () => { Set(pvpTroops, t, Mathf.Min(have, Get(pvpTroops, t) + 10)); BuildRivalPanel(); }, top, ref right, 80, "PvpPlus_" + t);
                RowButton(panel, "-10", () => { Set(pvpTroops, t, Mathf.Max(0, Get(pvpTroops, t) - 10)); BuildRivalPanel(); }, top, ref right, 80, "PvpMinus_" + t);
                RowButton(panel, "0", () => { Set(pvpTroops, t, 0); BuildRivalPanel(); }, top, ref right, 60, "PvpZero_" + t);
                RowText(panel, $"{names[i]}: <b>{Mathf.Min(Get(pvpTroops, t), have)}</b> {UITheme.MutedTag}of {have} at home</color>", top, right + 20, 21);
                top += 54;
            }
            var send = new MarchTroops { infantry = Mathf.Min(pvpTroops.infantry, home.infantry), ranged = Mathf.Min(pvpTroops.ranged, home.ranged), cavalry = Mathf.Min(pvpTroops.cavalry, home.cavalry) };
            PanelText(panel, c.guildmate
                ? "Reinforcements wait in their Embassy and defend if they are attacked. They stay yours: wounds go to your Hospital, and you can call them home at any time."
                : "Scouting costs " + c.scoutFood + " Food. A shield or protection raised before your march arrives turns it back with no losses. Winning wounds part of the garrison and takes up to 10% of their resources." +
                  (pvpDuel ? " Duel on: your lead hero fights theirs first; the winner's side gains 10%." : ""), top + 6, 90, 19).color = UIKit.Muted;
            // Package 42: march over land or sail round the coast; package 45: a bounty on this castle.
            if (c.seaSec > 0 && !c.self)
            {
                float right = 0;
                RowButton(panel, pvpBySea ? "Go by land" : "Go by sea", () => { pvpBySea = !pvpBySea; BuildRivalPanel(); }, top + 106, ref right, 200, "PvpSea");
                string way = $"{(pvpBySea ? "<b>By sea</b>" : "<b>By land</b>")} · land {KingdomMapMath.FormatDuration(c.landSec)}, sea {KingdomMapMath.FormatDuration(c.seaSec)} (infantry pace)";
                RowText(panel, way + (c.bountyGold > 0 ? $" · {UITheme.GoldTag}Bounty {c.bountyGold:N0} Gold</color>" : ""), top + 106, right + 20, 19).gameObject.name = "PvpRoute";
            }
            else if (c.bountyGold > 0)
                PanelText(panel, $"{UITheme.GoldTag}Bounty: {c.bountyGold:N0} Gold to whoever beats this castle.</color>", top + 106, 40, 19).gameObject.name = "PvpBounty";

            float x = 28;
            if (c.guildmate)
            {
                var rein = PanelButton(panel, $"Reinforce ({send.Total})", () => _ = Dispatch("reinforce", send), x, 28, 300, HudPrimary);
                rein.gameObject.name = "Reinforce";
                rein.interactable = send.Total > 0;
                x += 316;
            }
            else
            {
                var scout = PanelButton(panel, "Scout", () => _ = Dispatch("scout", new MarchTroops()), x, 28, 160, UIKit.PanelLight);
                scout.gameObject.name = "PvpScout";
                scout.interactable = !c.@protected;
                x += 176;
                var atk = PanelButton(panel, confirmDropProtection ? $"Attack anyway ({send.Total})" : $"Attack ({send.Total})", () => _ = Dispatch("attack", send), x, 28, confirmDropProtection ? 330 : 240, new Color(0.5f, 0.16f, 0.12f));
                atk.gameObject.name = "PvpAttack";
                atk.interactable = !c.@protected && send.Total > 0 && c.attacksLeft > 0;
                x += confirmDropProtection ? 346 : 256;
                // Package 17: plan the attack against the latest scout report before sending it.
                PanelButton(panel, "Plan", () => _ = ShowCastlePlan(), x, 28, 130, UIKit.ButtonColor).gameObject.name = "PvpPlan";
                x += 146;
                // Package 54: send your lead hero ahead to duel theirs; the winner's side gains 10%.
                var duel = PanelButton(panel, pvpDuel ? "Duel: on" : "Duel: off", () => { pvpDuel = !pvpDuel; BuildRivalPanel(); }, x, 28, 150, pvpDuel ? HudPrimary : UIKit.PanelLight);
                duel.gameObject.name = "PvpDuel";
                x += 166;
            }
            PanelButton(panel, "Bookmark", () => _ = SaveBookmark(new Vector2(c.x, c.y), c.name), x, 28, c.guildmate ? 200 : 170, UIKit.PanelLight);
        }

        private static int Get(MarchTroops t, string type) => type == "infantry" ? t.infantry : type == "ranged" ? t.ranged : t.cavalry;

        private static void Set(MarchTroops t, string type, int v)
        {
            if (type == "infantry") t.infantry = v;
            else if (type == "ranged") t.ranged = v;
            else t.cavalry = v;
        }

        public async Task<bool> Dispatch(string kind, MarchTroops troops)
        {
            var c = RivalCastle;
            if (c == null) return false;
            var res = await PvpCall("pvp_dispatch", "requestId", CrownOfDynastiesClient.NewRequestId(), "kind", kind, "targetUserId", c.userId,
                "troops", kind == "scout" ? null : CrownOfDynastiesClient.TroopsJson(troops), "dropProtection", confirmDropProtection ? (object)true : null, "sea", pvpBySea && kind != "scout" ? (object)true : null, "duel", pvpDuel && kind == "attack" ? (object)true : null);
            if (res == null || this == null) return false;
            var m = res.march;
            Toast(kind == "scout" ? $"Scout sent: arrives in {KingdomMapMath.FormatDuration(m.arriveAt - m.departAt)}. The report comes to Mail and Defense."
                : kind == "reinforce" ? $"{troops.Total} troops marching to {c.name}'s Embassy." : $"{troops.Total} troops marching on {c.name}: arrive in {KingdomMapMath.FormatDuration(m.arriveAt - m.departAt)}.");
            ClosePanel();
            _ = Refresh();
            return true;
        }

        // ------------------------------------------------------------------ Defense

        public async Task ShowDefense()
        {
            var res = await PvpCall("pvp_status");
            if (res == null || this == null) return;
            Pvp = res.pvp;
            BuildDefensePanel();
        }

        private void BuildDefensePanel()
        {
            var p = Pvp;
            if (p == null) return;
            long now = (long)Map.ServerNow;
            var panel = NewPanel("defense", "Defense", new Vector2(960, 900));
            string prot = p.protection != null && p.protection.@protected ? $"{p.protection.name} for {KingdomMapMath.FormatDuration(p.protection.until - now)}" : $"{UITheme.ErrorTag}Not protected</color>";
            string anti = p.antiScoutUntil > now ? $" · Anti-Scout {KingdomMapMath.FormatDuration(p.antiScoutUntil - now)}" : "";
            string seal = p.guardiansSealArmed ? " · Guardian's Seal armed" : "";
            PanelText(panel, $"{prot}{anti}{seal}\nWatchtower Lv.{p.watchtower} · Embassy {p.embassyUsed}/{p.embassyCapacity} · {p.slotsFree} march slot{(p.slotsFree == 1 ? "" : "s")} free", 80, 70, 22);
            float ur = 0;
            RowButton(panel, "Embassy", () => ShowBuilding("embassy"), 112, ref ur, 140, "UpgradeEmbassy");
            RowButton(panel, "Watchtower", () => ShowBuilding("watchtower"), 112, ref ur, 160, "UpgradeWatchtower");
            float top = 160;

            PanelText(panel, "<b>Incoming</b>", top, 34, 22); top += 36;
            if (p.incoming == null || p.incoming.Length == 0) { PanelText(panel, "Nothing is marching on your castle.", top, 34, 19).color = UIKit.Muted; top += 38; }
            else foreach (var i in p.incoming.Take(4))
            {
                string what = i.kind == "attack" ? $"{UITheme.ErrorTag}Attack</color>" : i.kind == "scout" ? "Scout" : $"{UITheme.SuccessTag}Reinforcement</color>";
                RowText(panel, $"{what} from {i.fromName}{(i.troops >= 0 ? $" · {i.troops} troops" : "")} · arrives in {KingdomMapMath.FormatDuration(i.arriveAt - now)}, at {LocalTime(i.arriveAt)}", top, 20, 19);
                top += 40;
            }

            PanelText(panel, "<b>Embassy</b>", top, 34, 22); top += 36;
            if (p.embassy == null || p.embassy.Length == 0) { PanelText(panel, "No Guild reinforcements stationed. Guildmates send them from your castle on the map.", top, 34, 19).color = UIKit.Muted; top += 38; }
            else foreach (var e in p.embassy.Take(4))
            {
                RowText(panel, $"{e.ownerName}: {e.troops.infantry} Inf · {e.troops.ranged} Rng · {e.troops.cavalry} Cav", top, 20, 19);
                top += 40;
            }

            PanelText(panel, "<b>Your marches</b>", top, 34, 22); top += 36;
            if (p.marches == null || p.marches.Length == 0) { PanelText(panel, "No scouts, attacks or reinforcements out.", top, 34, 19).color = UIKit.Muted; top += 38; }
            else foreach (var m in p.marches.Take(3))
            {
                float right = 0;
                var mm = m;
                if (m.status != "returning")
                    RowButton(panel, m.status == "stationed" ? "Call home" : "Recall", () => _ = PvpRecall(mm.id), top, ref right, 140, "PvpRecall_" + m.id);
                string when = m.status == "outbound" ? $"arrives in {KingdomMapMath.FormatDuration(m.arriveAt - now)}" : m.status == "stationed" ? "stationed" : $"home in {KingdomMapMath.FormatDuration(m.returnAt - now)}";
                string res = string.IsNullOrEmpty(m.outcome) || m.outcome == m.status ? "" : $" · {m.outcome}";
                RowText(panel, $"{Cap(m.kind)} → {m.targetName}{(m.troops.Total > 0 ? $" · {m.troops.Total} troops" : "")} · {when}{res}", top, right + 20, 19);
                top += 50;
            }

            PanelText(panel, "<b>Reports</b>", top, 34, 22);
            var explainable = p.reports?.FirstOrDefault(r => r.kind == "attack" && r.factors != null && !string.IsNullOrEmpty(r.factors.targetId));
            if (explainable != null)
            {
                float er = 0;
                RowButton(panel, "Explain last attack", () => _ = ShowPvpExplain(explainable.id), top - 4, ref er, 230, "PvpExplain", UIKit.ButtonColor);
                RowButton(panel, "Share", () => _ = ShowShare("pvp", explainable.id), top - 4, ref er, 140, "PvpShare"); // package 31
            }
            top += 40;
            if (p.reports == null || p.reports.Length == 0) PanelText(panel, "No PvP reports yet.", top, 34, 19).color = UIKit.Muted;
            else
            {
                var lines = p.reports.Take(3).Select(r => $"{UITheme.MutedTag}{LocalTime(r.at)}</color> <b>{r.title}</b>\n<size=17>{string.Join(" ", r.lines ?? new string[0])}</size>");
                PanelText(panel, string.Join("\n", lines), top, 900 - top - 20, 19).gameObject.name = "PvpReports";
            }
        }

        // What the next Watchtower or Embassy level gives (empty for other buildings).
        private static string PvpBuildingEffect(string key, int level)
        {
            if (key == "embassy") return $"\n<size=20>Holds {(level + 1) * 100} Guild reinforcement troops (now {level * 100}).</size>";
            if (key != "watchtower") return "";
            if (level == 1) return "\n<size=20>Lv.2: scouts see troops by type and the Wall; incoming marches show who sent them.</size>";
            if (level == 2) return "\n<size=20>Lv.3: scouts also see reinforcements, the hero and defense power; incoming marches show troop counts.</size>";
            return "\n<size=20>Lv.3 already shows everything scouts can learn.</size>";
        }

        private static string Cap(string s) => string.IsNullOrEmpty(s) ? s : char.ToUpper(s[0]) + s.Substring(1);

        public async Task PvpRecall(string marchId)
        {
            var res = await PvpCall("pvp_recall", "marchId", marchId);
            if (res == null || this == null) return;
            Pvp = res.pvp;
            Toast("Your troops are marching home.");
            if (OpenPanel == "defense") BuildDefensePanel();
            _ = Refresh();
        }
    }
}
