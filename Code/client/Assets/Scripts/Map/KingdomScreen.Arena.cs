using System;
using System.Collections.Generic;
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
    // Packages 35, 17 and 37 on the Kingdom screen:
    //   35  the Hero Arena: 5v5 heroes only, fought on the server; team, find, fight, watch, rankings
    //   17  Battle Planner for castle attacks and Citadel rallies, and explain/replay of an attack
    //   37  GM anti-cheat review: alerts, decisions, appeals and false-positive rates
    public partial class KingdomScreen
    {
        // ------------------------------------------------------------------ 35 Hero Arena
        public ArenaInfo Arena { get; private set; }
        public ArenaResult ArenaWatching { get; private set; }
        private List<string> arenaPick;
        private int arenaRound = 1;

        public async Task<bool> ShowArena()
        {
            ArenaResponse res;
            try { res = await Net.LiveOpsAsync<ArenaResponse>("arena_view"); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Arena = res.arena;
            if (res.autoFought != null && !string.IsNullOrEmpty(res.autoFought.matchId))
                Toast($"Your waiting Arena match was fought with your saved team: {OutcomeWord(res.autoFought.outcome)}.");
            BuildArena();
            return true;
        }

        private async Task<ArenaResponse> ArenaCall(string rpc, params object[] fields)
        {
            try { return await Net.LiveOpsAsync<ArenaResponse>(rpc, fields); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return null;
            }
        }

        public async Task<bool> FindArenaMatch()
        {
            var res = await ArenaCall("arena_find", "requestId", CrownOfDynastiesClient.NewRequestId());
            if (res == null || this == null) return false;
            Arena = res.arena;
            BuildArena();
            return true;
        }

        public async Task<bool> FightArenaMatch()
        {
            if (Arena == null || Arena.pending == null || string.IsNullOrEmpty(Arena.pending.id)) return false;
            var res = await ArenaCall("arena_fight", "requestId", CrownOfDynastiesClient.NewRequestId(), "matchId", Arena.pending.id);
            if (res == null || this == null) return false;
            Arena = res.arena;
            var r = res.result != null && !string.IsNullOrEmpty(res.result.matchId) ? res.result : Arena.last;
            if (r != null && !string.IsNullOrEmpty(r.matchId)) WatchArena(r);
            else BuildArena();
            RefreshHud();
            return true;
        }

        public async Task<bool> SaveArenaTeam()
        {
            if (arenaPick == null || arenaPick.Count == 0) { Toast("Choose at least one hero."); return false; }
            var ids = new CrownOfDynastiesClient.RawJson("[" + string.Join(",", arenaPick.Select(h => "\"" + h + "\"")) + "]");
            var res = await ArenaCall("arena_team_set", "heroIds", ids);
            if (res == null || this == null) return false;
            Arena = res.arena;
            arenaPick = null;
            Toast("Arena team saved. It also defends when others challenge you.");
            BuildArena();
            return true;
        }

        private static string OutcomeWord(string o) => o == "win" ? "victory" : o == "loss" ? "defeat" : "draw";

        private static string UnitLine(ArenaUnit u) =>
            $"{u.name}{(u.loan ? $" {UITheme.MutedTag}(recruit)</color>" : $" Lv.{u.level} {new string('★', Mathf.Clamp(u.stars, 1, 6))}")}";

        private static string TeamLine(ArenaTeam t)
        {
            if (t == null || t.units == null || t.units.Length == 0) return "—";
            var front = t.units.Take(2).Select(UnitLine);
            var back = t.units.Skip(2).Select(UnitLine);
            return $"Front: {string.Join(", ", front)}\nBack: {string.Join(", ", back)}";
        }

        private void BuildArena()
        {
            var a = Arena;
            if (a == null) return;
            long now = (long)Map.ServerNow;
            var panel = NewPanel("arena", "Hero Arena · 5v5", new Vector2(1180, 900));
            panel.anchoredPosition = new Vector2(60, 30);
            PanelText(panel, $"Rating <b>{a.rating}</b>{(a.rank > 0 ? $" · rank #{a.rank}" : "")} · record {a.wins}-{a.losses}-{a.draws} · tickets <b>{a.tickets}</b> of {a.ticketsPerDay} · new tickets in {KingdomMapMath.FormatDuration(Math.Max(0, a.resetAt - now))}",
                80, 40, 21).gameObject.name = "ArenaSummary";
            float right = 0;
            RowButton(panel, "Edit team", () => { arenaPick = (a.team != null && a.team.units != null ? a.team.units.Where(u => !u.loan).Select(u => u.heroId) : new string[0]).ToList(); BuildArenaTeamPicker(); }, 124, ref right, 170, "ArenaTeamEdit");
            if (a.last != null && !string.IsNullOrEmpty(a.last.matchId)) RowButton(panel, "Watch last", () => WatchArena(a.last), 124, ref right, 170, "ArenaWatch");
            if (a.last != null && !string.IsNullOrEmpty(a.last.matchId)) RowButton(panel, "Share", () => _ = ShowShare("arena"), 124, ref right, 130, "ArenaShare"); // package 31
            RowText(panel, $"<b>Your team</b> · power {a.team?.power ?? 0:N0}", 124, right + 20, 21);
            PanelText(panel, TeamLine(a.team), 172, 56, 19).gameObject.name = "ArenaTeam";
            float top = 240;

            if (a.pending != null && !string.IsNullOrEmpty(a.pending.id))
            {
                var o = a.pending.opponent;
                PanelText(panel, $"<b>Opponent: {o.name}</b>{(o.bot ? $" {UITheme.MutedTag}(sparring team)</color>" : "")} · rating {o.rating} · power {o.power:N0} · fought automatically in {KingdomMapMath.FormatDuration(Math.Max(0, a.pending.expiresAt - now))}",
                    top, 34, 20).gameObject.name = "ArenaOpponent";
                PanelText(panel, TeamLine(o), top + 36, 56, 19);
                top += 100;
            }
            else if (a.last != null && !string.IsNullOrEmpty(a.last.matchId))
            {
                var l = a.last;
                string col = l.outcome == "win" ? "#8fd18f" : l.outcome == "loss" ? "#e8907a" : "#e8c070";
                PanelText(panel, $"<b>Last match</b>: <color={col}>{OutcomeWord(l.outcome)}</color> against {l.opponent?.name} · rating {l.ratingBefore} → {l.ratingAfter} · {l.rewardsText}\n<size=18>{l.reason} {l.troopsNote}</size>",
                    top, 70, 20).gameObject.name = "ArenaLast";
                top += 80;
            }

            PanelText(panel, "<b>Recent matches</b>", top, 30, 20); top += 32;
            var hist = a.history ?? new ArenaHistoryEntry[0];
            if (hist.Length == 0) { PanelText(panel, "No matches yet.", top, 28, 18).color = UIKit.Muted; top += 30; }
            foreach (var h in hist.Take(4))
            {
                PanelText(panel, $"{LocalTime(h.at)} · {OutcomeWord(h.outcome)} vs {h.opponentName}{(h.opponentBot ? " (sparring)" : "")} · {h.ratingBefore} → {h.ratingAfter}{(h.auto ? " · fought automatically" : "")}", top, 28, 18);
                top += 30;
            }
            top += 8;
            PanelText(panel, "<b>Top of the Arena</b>", top, 30, 20); top += 32;
            var topRows = a.top ?? new ArenaTopRow[0];
            PanelText(panel, string.Join("   ", topRows.Take(5).Select(t => $"{(t.mine ? $"{UITheme.WarningTag}" : "")}#{t.rank} {t.name} {t.rating}{(t.mine ? "</color>" : "")}")), top, 52, 18).gameObject.name = "ArenaTop";
            top += 58;
            var def = a.defense ?? new ArenaDefenseRow[0];
            if (def.Length > 0)
            {
                PanelText(panel, "Your defense: " + string.Join(" · ", def.Take(3).Select(d => $"{d.attackerName} {(d.outcome == "held" ? $"{UITheme.SuccessTag}held</color>" : d.outcome == "lost" ? $"{UITheme.ErrorTag}lost</color>" : "draw")}")), top, 30, 18).gameObject.name = "ArenaDefense";
                top += 34;
            }
            PanelText(panel, string.Join("\n", (a.rules ?? new string[0]).Select(r => "· " + r)), top, 120, 17).color = UIKit.Muted;

            if (a.pending != null && !string.IsNullOrEmpty(a.pending.id))
                PanelButton(panel, "Fight", () => _ = FightArenaMatch(), 28, 28, 260, HudPrimary).gameObject.name = "ArenaFight";
            else
            {
                var find = PanelButton(panel, a.tickets > 0 ? "Find match" : "No tickets", () => _ = FindArenaMatch(), 28, 28, 260, HudPrimary);
                find.gameObject.name = "ArenaFind";
                find.interactable = a.tickets > 0;
            }
        }

        private void BuildArenaTeamPicker()
        {
            var a = Arena;
            if (a == null || arenaPick == null) return;
            var panel = NewPanel("arena_team", "Arena team", new Vector2(1000, 820));
            PanelText(panel, "Tap heroes in the order they stand: the first two hold the front. Up to five; empty places get Arena Recruits.", 80, 60, 20).color = UIKit.Muted;
            var owned = a.owned ?? new string[0];
            for (int i = 0; i < owned.Length; i++)
            {
                string id = owned[i];
                int at = arenaPick.IndexOf(id);
                var label = (at >= 0 ? $"{at + 1}. " : "") + HeroName(id);
                var b = UIKit.Button(panel, label, () =>
                {
                    if (arenaPick.Contains(id)) arenaPick.Remove(id);
                    else if (arenaPick.Count < 5) arenaPick.Add(id);
                    BuildArenaTeamPicker();
                }, at >= 0 ? UIKit.ButtonColor : UIKit.PanelLight, 18);
                b.gameObject.name = "ArenaPick_" + id;
                var rt = b.GetComponent<RectTransform>();
                rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
                rt.pivot = new Vector2(0, 1);
                rt.anchoredPosition = new Vector2(28 + (i % 3) * 315, -160 - (i / 3) * 60);
                rt.sizeDelta = new Vector2(300, 50);
            }
            PanelButton(panel, "Save team", () => _ = SaveArenaTeam(), 28, 28, 260, HudPrimary).gameObject.name = "ArenaTeamSave";
            PanelButton(panel, "Back", BuildArena, 304, 28, 200, UIKit.PanelLight);
        }

        private static string HeroName(string heroId)
        {
            var parts = (heroId ?? "").Split('_').Skip(1).Select(p => p.Length > 0 ? char.ToUpperInvariant(p[0]) + p.Substring(1) : p);
            return string.Join(" ", parts);
        }

        // The fight is already decided on the server; this steps through its log round by round.
        public void WatchArena(ArenaResult r)
        {
            ArenaWatching = r;
            arenaRound = 1;
            BuildArenaWatch();
        }

        private void BuildArenaWatch()
        {
            var r = ArenaWatching;
            if (r == null) return;
            var panel = NewPanel("arena_watch", "Arena replay", new Vector2(1180, 900));
            panel.anchoredPosition = new Vector2(60, 30);
            int last = Math.Max(1, r.rounds);
            arenaRound = Mathf.Clamp(arenaRound, 1, last);
            string Name(int side, int idx)
            {
                var t = side == 0 ? r.mine : r.opponent;
                return t != null && t.units != null && idx >= 0 && idx < t.units.Length ? (side == 0 ? $"{UITheme.InfoTag}" : $"{UITheme.ErrorTag}") + t.units[idx].name + "</color>" : "?";
            }
            var lines = (r.log ?? new ArenaLogEntry[0]).Where(e => e.r == arenaRound).Select(e =>
            {
                if (e.a == null || e.a.Length < 2) return "";
                string act = Name(e.a[0], e.a[1]);
                if (e.heal > 0) return $"{act} heals {(e.t != null && e.t.Length >= 2 ? Name(e.t[0], e.t[1]) : "an ally")} for {e.heal}";
                string tgt = e.t != null && e.t.Length >= 2 ? Name(e.t[0], e.t[1]) : "?";
                return $"{act} {(e.ult ? "<b>unleashes an ultimate</b> on" : "strikes")} {tgt} for {e.dmg}{(e.crit ? " (critical)" : "")}{(e.ko ? " · <b>defeated</b>" : "")}";
            }).Where(s => s.Length > 0).ToList();
            PanelText(panel, $"{UITheme.InfoTag}{r.mine?.name}</color> vs {UITheme.ErrorTag}{r.opponent?.name}</color> · round {arenaRound} of {last}", 80, 34, 22).gameObject.name = "ArenaRound";
            PanelText(panel, string.Join("\n", lines.Take(14)), 120, 560, 18).gameObject.name = "ArenaLog";
            if (arenaRound >= last)
            {
                string col = r.outcome == "win" ? "#8fd18f" : r.outcome == "loss" ? "#e8907a" : "#e8c070";
                PanelText(panel, $"<color={col}><b>{OutcomeWord(r.outcome).ToUpperInvariant()}</b></color> · {r.reason}\nRating {r.ratingBefore} → {r.ratingAfter} · {r.rewardsText}\n{r.troopsNote}", 690, 100, 20).gameObject.name = "ArenaResult";
            }
            var prev = PanelButton(panel, "Previous", () => { arenaRound--; BuildArenaWatch(); }, 28, 28, 200, UIKit.PanelLight);
            prev.interactable = arenaRound > 1;
            var next = PanelButton(panel, "Next round", () => { arenaRound++; BuildArenaWatch(); }, 244, 28, 220, HudPrimary);
            next.gameObject.name = "ArenaNext";
            next.interactable = arenaRound < last;
            PanelButton(panel, "Skip to end", () => { arenaRound = last; BuildArenaWatch(); }, 480, 28, 220, UIKit.PanelLight).gameObject.name = "ArenaSkip";
            PanelButton(panel, "Back to Arena", () => _ = ShowArena(), 716, 28, 260, UIKit.PanelLight).gameObject.name = "ArenaBack";
        }

        // ------------------------------------------------------------------ 17 PvP Battle Planner
        public PvpPlan PvpPlanShown { get; private set; }
        public PvpExplainInfo PvpExplainShown { get; private set; }
        public PvpReplayInfo PvpReplayShown { get; private set; }

        public async Task<bool> ShowCastlePlan(string presetId = null)
        {
            var c = RivalCastle;
            if (c == null) return false;
            PvpPlanResponse res;
            try
            {
                res = await Net.LiveOpsAsync<PvpPlanResponse>("battle_plan_castle", "targetUserId", c.userId,
                    "troops", presetId == null ? CrownOfDynastiesClient.TroopsJson(pvpTroops) : null, "presetId", presetId);
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            PvpPlanShown = res.plan;
            BuildPvpPlan();
            return true;
        }

        public async Task<bool> ShowRallyPlan(string citadelId)
        {
            PvpPlanResponse res;
            try { res = await Net.LiveOpsAsync<PvpPlanResponse>("battle_plan_rally", "citadelId", citadelId, "troops", CrownOfDynastiesClient.TroopsJson(HomeTroops)); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            PvpPlanShown = res.plan;
            BuildPvpPlan();
            return true;
        }

        private void BuildPvpPlan()
        {
            var p = PvpPlanShown;
            if (p == null) return;
            bool rally = p.kind == "rally";
            var panel = NewPanel("pvp_plan", rally ? $"Rally plan · {p.target?.label}" : $"Attack plan · {p.target?.name}", new Vector2(1060, 880));
            float top = 80;
            if (!rally && p.intel != null)
            {
                string st = p.intel.status == "fresh" ? $"{UITheme.SuccessTag}fresh scout</color>" : p.intel.status == "stale" ? $"{UITheme.WarningTag}old scout</color>"
                    : p.intel.status == "hidden" ? $"{UITheme.ErrorTag}hidden by Anti-Scout</color>" : $"{UITheme.ErrorTag}no scout</color>";
                PanelText(panel, $"Intel: {st}{(string.IsNullOrEmpty(p.intel.confidence) ? "" : $" ({p.intel.confidence})")}. {p.intel.note}", top, 56, 19).gameObject.name = "PvpPlanIntel";
                top += 62;
            }
            var a = p.applied ?? new MarchTroops();
            PanelText(panel, $"Mix: {a.infantry} Infantry, {a.ranged} Ranged, {a.cavalry} Cavalry", top, 30, 20); top += 34;
            if (p.unavailable != null && p.unavailable.Length > 0)
            {
                PanelText(panel, $"{UITheme.ErrorTag}" + string.Join(" ", p.unavailable.Select(u => $"{u.name}: wanted {u.wanted}, {u.available} at home ({u.reason}).")) + "</color>", top, 50, 18).gameObject.name = "PvpPlanUnavailable";
                top += 54;
            }
            var pr = p.prediction;
            if (pr != null && pr.power > 0)
            {
                string col = pr.victory ? "#8fd18f" : "#e8907a";
                PanelText(panel, $"<color={col}><b>{(pr.victory ? "Likely victory" : "Likely defeat")}</b></color> · power {pr.power:N0} vs defense {pr.defense:N0} (ratio {pr.ratio:0.00}) · about {pr.woundedTotal} wounded ({pr.woundPercent}%){(pr.lootUpTo > 0 ? $" · loot up to {pr.lootUpTo:N0}" : "")}",
                    top, 56, 20).gameObject.name = "PvpPlanPrediction";
                top += 62;
            }
            if (p.explanation != null && p.explanation.Length > 0)
            {
                // About 110 characters fit on a line at this size; long lines wrap.
                float h = p.explanation.Sum(l => 22f * Mathf.Ceil((l.Length + 2) / 110f)) + 10;
                PanelText(panel, string.Join("\n", p.explanation.Select(l => "· " + l)), top, h, 18).gameObject.name = "PvpPlanExplain";
                top += h;
            }
            var notes = (p.hints ?? new string[0]).ToList();
            if (notes.Count > 0)
            {
                float h = notes.Sum(l => 22f * Mathf.Ceil((l.Length + 2) / 110f)) + 10;
                PanelText(panel, string.Join("\n", notes.Select(n => "→ " + n)), top, h, 18).color = new Color(0.91f, 0.75f, 0.44f);
                top += h + 6;
            }

            float right = 0;
            foreach (var preset in (p.presets ?? new PresetInfo[0]).Take(3))
            {
                var pp = preset;
                RowButton(panel, pp.name, () => _ = rally ? ShowRallyPlan(p.target.citadelId) : ShowCastlePlan(pp.id), top, ref right, 180, "PvpPlanPreset_" + pp.id);
            }
            if (!rally)
            {
                PanelButton(panel, "Use this mix", () =>
                {
                    pvpTroops = new MarchTroops { infantry = a.infantry, ranged = a.ranged, cavalry = a.cavalry };
                    BuildRivalPanel();
                }, 28, 28, 280, HudPrimary).gameObject.name = "PvpPlanUse";
                PanelButton(panel, "Back", BuildRivalPanel, 324, 28, 200, UIKit.PanelLight);
            }
            else PanelButton(panel, "Back", () => _ = ShowGuild("citadel"), 28, 28, 200, UIKit.PanelLight).gameObject.name = "PvpPlanBack";
        }

        public async Task<bool> ShowPvpExplain(string reportId)
        {
            try { PvpExplainShown = (await Net.LiveOpsAsync<PvpExplainResponse>("battle_explain", "pvpReportId", reportId)).explain; }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            PvpReplayShown = null;
            BuildPvpExplain();
            return true;
        }

        public async Task<bool> ReplayPvp(MarchTroops troops)
        {
            if (PvpExplainShown == null) return false;
            try { PvpReplayShown = (await Net.LiveOpsAsync<PvpReplayResponse>("battle_replay", "pvpReportId", PvpExplainShown.reportId, "troops", CrownOfDynastiesClient.TroopsJson(troops))).replay; }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            BuildPvpExplain();
            return true;
        }

        private void BuildPvpExplain()
        {
            var x = PvpExplainShown;
            if (x == null) return;
            var panel = NewPanel("pvp_explain", x.title, new Vector2(1060, 880));
            float top = 80;
            PanelText(panel, string.Join("\n", (x.lines ?? new string[0]).Select(l => "· " + l)), top, 260, 18).gameObject.name = "PvpExplainLines";
            top += 270;
            if (x.hints != null && x.hints.Length > 0) { PanelText(panel, string.Join("\n", x.hints.Select(h => "→ " + h)), top, 40, 18).color = new Color(0.91f, 0.75f, 0.44f); top += 46; }
            var rp = PvpReplayShown;
            if (rp != null && rp.replay != null)
            {
                var t = rp.replay.troops ?? new MarchTroops();
                PanelText(panel, $"<b>Replay</b> with {t.infantry} Infantry, {t.ranged} Ranged, {t.cavalry} Cavalry: <b>{rp.outcome}</b> · power {rp.replay.power:N0} ({(rp.powerChange >= 0 ? "+" : "")}{rp.powerChange:N0}) vs {rp.replay.monsterPower:N0} · wounded {rp.replay.woundedTotal} ({(rp.woundedChange >= 0 ? "+" : "")}{rp.woundedChange})",
                    top, 60, 19).gameObject.name = "PvpReplayResult";
                top += 66;
            }
            PanelText(panel, "Replay the same defense with another mix:", top, 30, 18).color = UIKit.Muted;
            var home = Map.Data != null && Map.Data.mine != null ? Map.Data.mine.troopsHome : new MarchTroops();
            var mixes = new (string label, MarchTroops t)[]
            {
                ("All at home", new MarchTroops { infantry = home.infantry, ranged = home.ranged, cavalry = home.cavalry }),
                ("Cavalry only", new MarchTroops { cavalry = Math.Max(1, home.cavalry) }),
                ("Infantry only", new MarchTroops { infantry = Math.Max(1, home.infantry) }),
                ("Ranged only", new MarchTroops { ranged = Math.Max(1, home.ranged) })
            };
            float right = 0;
            for (int i = 0; i < mixes.Length; i++)
            {
                var m = mixes[i];
                RowButton(panel, m.label, () => _ = ReplayPvp(m.t), top + 36, ref right, 200, "PvpReplay_" + i);
            }
            PanelButton(panel, "Back", () => _ = ShowDefense(), 28, 28, 200, UIKit.PanelLight);
        }

        // ------------------------------------------------------------------ 37 GM anti-cheat review
        public AcAlertsResponse AcAlerts { get; private set; }
        public AcStatsResponse AcStats { get; private set; }
        public string AcTab { get; private set; } = "open";
        private string acReason = "";

        public async Task<bool> ShowAntiCheat(string tab = null)
        {
            if (tab != null) AcTab = tab;
            try
            {
                if (AcTab == "stats") AcStats = JsonUtility.FromJson<AcStatsResponse>(await Net.CallWithRetryAsync("gm_ac_stats", "{}"));
                else AcAlerts = JsonUtility.FromJson<AcAlertsResponse>(await Net.CallWithRetryAsync("gm_ac_alerts",
                    AcTab == "appeals" ? CrownOfDynastiesClient.Json("appeals", true) : CrownOfDynastiesClient.Json("status", "open")));
            }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            BuildAntiCheat();
            return true;
        }

        public async Task<bool> AcDecide(string rpc, params object[] fields)
        {
            var all = fields.Concat(new object[] { "reason", acReason }).ToArray();
            try { await Net.CallWithRetryAsync(rpc, CrownOfDynastiesClient.Json(all)); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Toast("Decision saved and mailed to the player.");
            return await ShowAntiCheat();
        }

        private void BuildAntiCheat()
        {
            var panel = NewPanel("anticheat", "Moderation · Anti-cheat and fraud", new Vector2(1180, 880));
            panel.anchoredPosition = new Vector2(60, 30);
            string[] tabs = { "open", "appeals", "stats" };
            string[] names = { "Open alerts", "Appeals", "False positives" };
            for (int i = 0; i < tabs.Length; i++)
            {
                string t = tabs[i];
                var b = UIKit.Button(panel, names[i], () => _ = ShowAntiCheat(t), AcTab == t ? UIKit.ButtonColor : UIKit.PanelLight, 18);
                b.gameObject.name = "AcTab_" + t;
                PlaceLeft(b, 80, 28 + i * 230, 220);
            }
            float top = 140;
            if (AcTab == "stats")
            {
                var s = AcStats;
                if (s == null) return;
                PanelText(panel, $"Enforcement: <b>{s.enforcement}</b>. Detectors run in shadow mode; a detector is ready for automatic action only after 20 reviews under 5% false positives.", top, 56, 19).color = UIKit.Muted;
                top += 64;
                foreach (var d in s.detectors ?? new AcDetectorStats[0])
                {
                    PanelText(panel, $"<b>{d.label}</b> · {d.total} alerts, {d.open} open · confirmed {d.confirmed}, dismissed {d.dismissed}, overturned {d.overturned} · false positives <b>{d.falsePositivePercent:0}%</b> · {d.readiness}", top, 50, 18).gameObject.name = "AcStat_" + d.kind;
                    top += 54;
                }
                return;
            }
            var reason = UIKit.InputBox(panel, acReason, "Reason for the decision (mailed to the player, at least 5 characters)", 20);
            reason.gameObject.name = "AcReason";
            reason.onValueChanged.AddListener(v => acReason = v);
            var rt = (RectTransform)reason.transform;
            rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
            rt.pivot = new Vector2(0, 1);
            rt.anchoredPosition = new Vector2(28, -top);
            rt.sizeDelta = new Vector2(1120, 50);
            top += 64;
            var list = AcAlerts != null && AcAlerts.alerts != null ? AcAlerts.alerts : new AcAlertInfo[0];
            if (list.Length == 0) PanelText(panel, AcTab == "appeals" ? "No appeals waiting." : "No open alerts.", top, 34, 20).color = UIKit.Muted;
            foreach (var al in list.Take(4))
            {
                var x = al;
                string ev = string.Join(" ", (al.evidence ?? new string[0]).Take(2));
                string appeal = al.appeal != null && !string.IsNullOrEmpty(al.appeal.text) ? $"\n<i>Appeal: \"{al.appeal.text}\"</i>" : "";
                PanelText(panel, $"<b>{al.label}</b> · {al.name} · {al.severity} · {LocalTime(al.at)}{(al.linked != null && al.linked.Length > 0 ? $" · linked to {al.linked.Length} account(s)" : "")}{(AcTab == "appeals" ? $" · {al.action} ({al.status})" : "")}\n<size=17>{ev}</size>{appeal}",
                    top, 86, 18).gameObject.name = "AcAlert_" + al.id;
                float right = 0;
                float bt = top + (appeal.Length > 0 ? 88 : 52);
                if (AcTab == "appeals")
                {
                    RowButton(panel, "Lift", () => _ = AcDecide("gm_ac_appeal_resolve", "alertId", x.id, "decision", "lift"), bt, ref right, 130, "AcLift_" + al.id, HudPrimary);
                    RowButton(panel, "Uphold", () => _ = AcDecide("gm_ac_appeal_resolve", "alertId", x.id, "decision", "uphold"), bt, ref right, 130, "AcUphold_" + al.id);
                }
                else
                {
                    RowButton(panel, "Dismiss", () => _ = AcDecide("gm_ac_review", "alertId", x.id, "decision", "dismiss"), bt, ref right, 130, "AcDismiss_" + al.id);
                    RowButton(panel, "Restrict 24h", () => _ = AcDecide("gm_ac_review", "alertId", x.id, "decision", "confirm", "action", "restrict", "hours", 24), bt, ref right, 170, "AcRestrict_" + al.id, new Color(0.5f, 0.16f, 0.12f));
                    RowButton(panel, "Warn", () => _ = AcDecide("gm_ac_review", "alertId", x.id, "decision", "confirm", "action", "warn"), bt, ref right, 120, "AcWarn_" + al.id);
                    RowButton(panel, "Confirm only", () => _ = AcDecide("gm_ac_review", "alertId", x.id, "decision", "confirm", "action", "none"), bt, ref right, 170, "AcConfirm_" + al.id);
                }
                top = bt + 58;
            }
        }
    }
}

namespace CrownOfDynasties.Models
{
    [Serializable] public class PvpExplainInfo { public string reportId; public string title; public bool victory; public string[] lines; public string[] hints; }
    [Serializable] public class PvpExplainResponse : FtueResponse { public PvpExplainInfo explain; }
    [Serializable] public class PvpReplaySide { public MarchTroops troops; public bool victory; public int power; public int monsterPower; public float ratio; public int woundPercent; public int woundedTotal; }
    [Serializable] public class PvpReplayInfo { public string reportId; public PvpReplaySide original; public PvpReplaySide replay; public int powerChange; public int woundedChange; public string outcome; public string[] explanation; }
    [Serializable] public class PvpReplayResponse : FtueResponse { public PvpReplayInfo replay; }
}
