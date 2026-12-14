using System;
using System.Threading.Tasks;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Package 20 — one hero's page: how to get them, shards, recruiting, stars and level cap, the
    // passive and which slot it works in (lead or Governor), the Tavern exchanges, and lore chapters.
    public partial class KingdomScreen
    {
        public string RosterHeroId { get; private set; }
        private bool rosterBusy;

        private static string NationName(string n) => n switch
        {
            "indonesia" => "Indonesia", "malaysia" => "Malaysia", "china" => "China", "japan" => "Japan", "germany" => "Germany",
            "thailand" => "Thailand", "vietnam" => "Vietnam", "turkey" => "Turkey", "britain" => "Britain", _ => n
        };

        public async void ShowHeroManage(string heroId)
        {
            RosterHeroId = heroId;
            if (Net.LastRoster != null) BuildHeroManage(Net.LastRoster);
            else PanelText(NewPanel("heroManage", "Hero", new Vector2(1200, 880)), "Loading…", 110, 40).alignment = TextAnchor.MiddleCenter;
            try
            {
                var res = await Net.HeroRosterAsync();
                if (this == null || OpenPanel != "heroManage") return;
                BuildHeroManage(res.roster);
            }
            catch (Exception e)
            {
                if (this != null) Toast("Could not load heroes: " + Networking.CrownOfDynastiesClient.Describe(e));
            }
        }

        private async Task RunRoster(Func<Task<HeroRosterResponse>> action, string done)
        {
            if (rosterBusy) return;
            rosterBusy = true;
            try
            {
                var res = await action();
                if (this == null) return;
                if (!string.IsNullOrEmpty(done)) Toast(done);
                await Net.GetKingdomAsync();
                if (this == null) return;
                RefreshHud();
                if (OpenPanel == "heroManage") BuildHeroManage(res.roster);
            }
            catch (Exception e)
            {
                if (this != null) Toast(Networking.CrownOfDynastiesClient.Describe(e));
            }
            finally { rosterBusy = false; }
        }

        private void BuildHeroManage(HeroRosterInfo r)
        {
            var h = r.Find(RosterHeroId);
            var panel = NewPanel("heroManage", h != null ? $"{h.name} — {h.title}" : "Hero", new Vector2(1200, 880));
            panel.anchoredPosition = new Vector2(120, 30);
            if (h == null) { PanelText(panel, "Unknown hero.", 110, 40); return; }

            string stars = h.owned ? $"{h.stars}/5 stars" : "Not recruited";
            var head = PanelText(panel, $"{NationName(h.nation)}  ·  {char.ToUpper(h.rarity[0]) + h.rarity.Substring(1)}  ·  {HeroRoleLabel(h.role)}   {UITheme.GoldTag}{stars}</color>" +
                (h.owned ? $"   Lv.{h.level}/{h.levelCap}   Might {h.might:N0}" : ""), 96, 36, 22);
            head.color = new Color(1f, 0.86f, 0.55f);

            var skills = ProgressionRow(panel, "HeroSkills", 140, 150);
            RowText(skills, $"<b>{h.skills.ultimateName}</b> (ultimate)  {UITheme.MutedTag}{h.skills.ultimateDesc}</color>", 19, UIKit.Parchment, new Vector2(18, 70), new Vector2(-18, -10));
            string slot = h.skills.passiveSlot == "lead" ? "works while this hero leads your marches" : "works while this hero is your Governor";
            RowText(skills, $"<b>Passive</b>  {UITheme.SuccessTag}{h.skills.passiveText}</color>  — {slot}", 19, UIKit.Parchment, new Vector2(18, 10), new Vector2(-18, -80));

            var get = ProgressionRow(panel, "HeroAcquire", 300, 128);
            string shardLine = h.premium ? "" : !h.owned ? $"Shards {h.shards}/{h.shardsToRecruit} to recruit" : h.stars < 5 ? $"Shards {h.shards}/{h.shardsToStar} for the next star" : "Five stars";
            RowText(get, $"<b>How to get</b>  {h.howToGet}", 19, h.premium ? UIKit.Muted : UIKit.Parchment, new Vector2(18, 50), new Vector2(-250, -10));
            RowText(get, shardLine, 19, UIKit.Gold, new Vector2(18, 10), new Vector2(-250, -84));
            string id = h.id;
            if (!h.owned && h.earnable)
                RowButton(get, "Recruit", () => _ = RunRoster(() => Net.RecruitHeroAsync(id), $"{h.name} joins your court."), h.canRecruit, "Button_Recruit", 220);
            else if (h.owned && h.stars < 5)
                RowButton(get, "Add a star", () => _ = RunRoster(() => Net.StarUpHeroAsync(id), $"{h.name} gains a star."), h.canStar, "Button_Star up", 220);

            // Tavern and campaign shard sources for this hero.
            float x = 28;
            if (h.earnable)
            {
                var t = r.tavern;
                var free = PanelButton(panel, t.dailyPickDone ? "Free pick taken" : $"Free pick +{t.dailyShards}", () => _ = RunRoster(() => Net.TavernExchangeAsync(id, "daily"), $"+{t.dailyShards} {h.name} shards."), x, 300, 270, HudButton);
                free.gameObject.name = "Button_Tavern daily";
                free.interactable = t.level > 0 && !t.dailyPickDone;
                x += 286;
                if (h.acquisition == "free_starter" && !(h.owned && h.stars >= 5))
                {
                    var gold = PanelButton(panel, $"1 shard · {t.goldPerShard:N0} Gold", () => _ = RunRoster(() => Net.TavernExchangeAsync(id, "gold"), $"+1 {h.name} shard."), x, 300, 300, HudButton);
                    gold.gameObject.name = "Button_Tavern gold";
                    gold.interactable = t.level > 0 && t.goldShardsLeft > 0;
                    x += 316;
                }
                if (h.acquisition == "free_guild")
                {
                    var merit = PanelButton(panel, $"1 shard · {t.meritPerShard} Merit ({t.merit})", () => _ = RunRoster(() => Net.TavernExchangeAsync(id, "merit"), $"+1 {h.name} shard."), x, 300, 320, HudButton);
                    merit.gameObject.name = "Button_Tavern merit";
                    merit.interactable = t.level > 0 && t.merit >= t.meritPerShard;
                    x += 336;
                }
                if (h.acquisition == "free_campaign")
                {
                    bool target = r.campaignTarget == h.id;
                    var aim = PanelButton(panel, target ? "Campaign target (now)" : "Make campaign target", () => _ = RunRoster(() => Net.SetCampaignTargetAsync(id), "Campaign shards now go to " + h.name + "."), x, 300, 320, HudButton);
                    aim.gameObject.name = "Button_Campaign target";
                    aim.interactable = !target;
                }
                if (t.level < 1)
                {
                    var note = PanelText(panel, "Build the Tavern (Castle Lv.7) for the free daily pick and shard exchanges.", 548, 30, 18);
                    note.color = CityShort;
                }
            }

            // Lore.
            float top = 590;
            foreach (var l in h.lore)
            {
                var t = PanelText(panel, l.open ? $"<b>Chapter {l.chapter}.</b> {l.text}" : $"<b>Chapter {l.chapter}</b> — opens at {l.needs}.", top, 54, 18);
                t.color = l.open ? UIKit.Parchment : UIKit.Muted;
                top += 56;
            }

            if (h.owned)
            {
                var lvl = PanelButton(panel, h.level >= h.levelCap ? $"Lv.{h.levelCap} cap" : $"Level up · {h.levelCost:N0} Gold", () => _ = RunRoster(() => Net.RosterLevelUpAsync(id), ""), 28, 24, 320, HudPrimary);
                lvl.gameObject.name = "Button_Roster level up";
                lvl.interactable = h.level < h.levelCap;
                var lead = PanelButton(panel, h.isLead ? "Leading marches" : "Lead marches", () => _ = RunRoster(() => Net.AssignHeroAsync(id, "lead"), $"{h.name} now leads your marches."), 364, 24, 270, HudButton);
                lead.gameObject.name = "Button_Assign lead";
                lead.interactable = !h.isLead;
                var gov = PanelButton(panel, h.isGovernor ? "Governor" : "Make Governor", () => _ = RunRoster(() => Net.AssignHeroAsync(id, "governor"), $"{h.name} governs your city."), 650, 24, 260, HudButton);
                gov.gameObject.name = "Button_Assign governor";
                gov.interactable = !h.isGovernor;
            }
            var back = PanelButton(panel, "All heroes", ShowHeroes, h.owned ? 926 : 28, 24, 246, HudButton);
            back.gameObject.name = "Button_All heroes";
        }
    }
}
