using System;
using UnityEngine;
using TMPro;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.WorldMap;

namespace CrownOfDynasties.UI
{
    public class KingdomDashboardUI : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private CrownOfDynastiesClient nakamaClient;
        [SerializeField] private WorldMapController worldMap;
        [SerializeField] private GameObject hudRoot;

        [Header("HUD Texts")]
        [SerializeField] private TextMeshProUGUI profileText;
        [SerializeField] private TextMeshProUGUI resourcesText;
        [SerializeField] private TextMeshProUGUI logText;
        [SerializeField] private TextMeshProUGUI mapToggleLabel;

        [Header("Modal Panels")]
        [SerializeField] private GameObject modalOverlay;
        [SerializeField] private TextMeshProUGUI modalTitleText;
        [SerializeField] private TextMeshProUGUI modalBodyText;
        [SerializeField] private GameObject buildGroup;
        [SerializeField] private GameObject heroGroup;
        [SerializeField] private GameObject gearItemGroup;
        [SerializeField] private GameObject warGroup;

        private bool cityBuilt = false;

        private void OnEnable()
        {
            if (nakamaClient != null)
            {
                nakamaClient.OnKingdomUpdated += RefreshUI;
            }
        }

        private void RefreshUI(KingdomState k)
        {
            if (hudRoot != null) hudRoot.SetActive(true);

            if (!cityBuilt && worldMap != null)
            {
                worldMap.BuildCityScene(k.nation);
                worldMap.ResetCameraToCity();
                cityBuilt = true;
            }

            if (profileText != null)
                profileText.text = $"<b>{k.castleName}</b>  [{k.nation.ToUpper()}]\nMight: {UITheme.GoldTag}{k.might}</color>   Coords: ({k.coords.x}, {k.coords.y})";

            if (resourcesText != null)
                resourcesText.text = $"Food: <b>{k.resources.food}</b>   Timber: <b>{k.resources.timber}</b>   Gold: {UITheme.GoldTag}<b>{k.resources.gold}</b></color>   Gems: {UITheme.InfoTag}<b>{k.resources.gems}</b></color>";

            RefreshModalDetails(k);
        }

        private void RefreshModalDetails(KingdomState k)
        {
            if (modalBodyText == null || k == null) return;

            if (buildGroup != null && buildGroup.activeSelf)
            {
                modalBodyText.text =
                    $"Castle Lv.{k.buildings.castle.level}  |  Farm Lv.{k.buildings.farm.level}  |  Barracks Lv.{k.buildings.barracks.level}\n" +
                    $"Infantry: {k.troops.infantry}  |  Cavalry: {k.troops.cavalry}  |  Ranged: {k.troops.ranged}  |  Siege: {k.troops.siege}";
            }
            else if (heroGroup != null && heroGroup.activeSelf && k.unlockedHeroes.Count > 0)
            {
                var h = k.unlockedHeroes[0];
                modalBodyText.text = $"Lead Hero: <b>{h.heroId}</b>\nLevel: {h.level}   |   Stars: {h.stars}";
            }
            else if (gearItemGroup != null && gearItemGroup.activeSelf)
            {
                modalBodyText.text = $"Ready to forge cultural Gear & activate Peace Shield / Anti-Scout.";
            }
            else if (warGroup != null && warGroup.activeSelf)
            {
                modalBodyText.text = $"Challenge Dynasty Siege, Throne War (Central Wonder), Daily Quest & Colosseum!";
            }
        }

        private void LogStatus(string msg)
        {
            Debug.Log($"[HUD] {msg}");
            if (logText != null) logText.text = msg;
        }

        // Bottom Dock Navigation
        public void OnToggleWorldMapClicked()
        {
            if (worldMap == null) return;
            worldMap.ToggleMapMode();
            if (!worldMap.IsWorldMapMode) worldMap.ResetCameraToCity();
            if (mapToggleLabel != null) mapToggleLabel.text = worldMap.IsWorldMapMode ? "City View" : "World Map";
            LogStatus(worldMap.IsWorldMapMode ? "Viewing Kingdom #1 World Map" : "Viewing Your 3D Castle Turf");
        }

        public void OpenBuildModal() => ShowModal("CITY & BARRACKS", buildGroup);
        public void OpenHeroModal() => ShowModal("HEROES & LORE", heroGroup);
        public void OpenGearItemModal() => ShowModal("FORGE & ITEMS", gearItemGroup);
        public void OpenWarModal() => ShowModal("SIEGE, THRONE & KVK", warGroup);

        public void CloseModal()
        {
            if (modalOverlay != null) modalOverlay.SetActive(false);
        }

        private void ShowModal(string title, GameObject activeGroup)
        {
            if (modalOverlay != null) modalOverlay.SetActive(true);
            if (modalTitleText != null) modalTitleText.text = title;
            if (buildGroup != null) buildGroup.SetActive(activeGroup == buildGroup);
            if (heroGroup != null) heroGroup.SetActive(activeGroup == heroGroup);
            if (gearItemGroup != null) gearItemGroup.SetActive(activeGroup == gearItemGroup);
            if (warGroup != null) warGroup.SetActive(activeGroup == warGroup);
            RefreshModalDetails(nakamaClient.CurrentKingdom);
        }

        // Actions
        public async void OnUpgradeFarmClicked()
        {
            try { await nakamaClient.UpgradeBuildingAsync("farm"); LogStatus("Farm upgrade started (10s)!"); }
            catch (Exception e) { LogStatus(e.Message); }
        }

        public async void OnCompleteFarmClicked()
        {
            try { await nakamaClient.CompleteBuildingAsync("farm"); LogStatus("Farm upgrade completed!"); }
            catch (Exception e) { LogStatus(e.Message); }
        }

        public async void OnTrainInfantryClicked()
        {
            try { await nakamaClient.TrainTroopsAsync("infantry", 50); LogStatus("Training 50 Infantry (5s)!"); }
            catch (Exception e) { LogStatus(e.Message); }
        }

        public async void OnCompleteTrainingClicked()
        {
            try { await nakamaClient.CompleteTrainingAsync(); LogStatus("50 Infantry joined your army!"); }
            catch (Exception e) { LogStatus(e.Message); }
        }

        public async void OnLevelUpLeadHeroClicked()
        {
            try
            {
                string heroId = nakamaClient.CurrentKingdom.unlockedHeroes[0].heroId;
                var res = await nakamaClient.LevelUpHeroAsync(heroId);
                LogStatus($"{res.hero.heroId} leveled up to Lv.{res.hero.level}!");
            }
            catch (Exception e) { LogStatus(e.Message); }
        }

        public async void OnForgeKerisClicked()
        {
            try { await nakamaClient.ForgeGearAsync("gear_keris_majapahit"); await nakamaClient.EquipGearAsync("gear_keris_majapahit"); LogStatus("Forged & Equipped Keris Majapahit!"); }
            catch (Exception e) { LogStatus(e.Message); }
        }

        public async void OnUsePeaceShieldClicked()
        {
            try { await nakamaClient.UseItemAsync("item_peace_shield_4h"); LogStatus("Peace Shield (4h) Activated!"); }
            catch (Exception e) { LogStatus(e.Message); }
        }

        public async void OnPlaySiegeClicked()
        {
            try { string r = await nakamaClient.PlayDynastySiegeAsync(1); LogStatus("Dynasty Siege Stage 1 Complete!"); Debug.Log(r); }
            catch (Exception e) { LogStatus(e.Message); }
        }

        public async void OnAttackWonderClicked()
        {
            try { string r = await nakamaClient.AttackWonderAsync(); LogStatus("Wonder Attack Sent! Check Console."); Debug.Log(r); }
            catch (Exception e) { LogStatus(e.Message); }
        }

        public async void OnClaimDailyClicked()
        {
            try { await nakamaClient.ClaimDailyQuestAsync(); LogStatus("Daily Quest Claimed (+100 Gems)!"); }
            catch (Exception e) { LogStatus(e.Message); }
        }

        public async void OnPlayColosseumClicked()
        {
            try { await nakamaClient.PlayColosseumAsync(); LogStatus("Colosseum Victory! (+50 Gems)"); }
            catch (Exception e) { LogStatus(e.Message); }
        }
    }
}
