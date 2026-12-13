#if UNITY_EDITOR
using UnityEditor;
using UnityEditor.Events;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.EventSystems;
using TMPro;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using CrownOfDynasties.WorldMap;

namespace CrownOfDynasties.EditorTools
{
    public static class CrownOfDynastiesSceneSetup
    {
        private static readonly Color TealPanel = new Color(0.06f, 0.14f, 0.16f, 0.92f);
        private static readonly Color GoldTrim = new Color(0.83f, 0.69f, 0.22f, 1f);
        private static readonly Color BtnTeal = new Color(0.09f, 0.24f, 0.27f, 1f);
        private static readonly Color BtnCrimson = new Color(0.55f, 0.15f, 0.16f, 1f);
        private static readonly Color BtnEmerald = new Color(0.11f, 0.42f, 0.30f, 1f);

        [MenuItem("Tools/Crown of Dynasties/Build Prototype Scene")]
        public static void BuildPrototypeScene()
        {
            // 1. Network & WorldMap Managers
            var netObj = new GameObject("NakamaNetworkManager");
            var client = netObj.AddComponent<CrownOfDynastiesClient>();
            var worldMap = netObj.AddComponent<WorldMapController>();
            WireField(worldMap, "nakamaClient", client);

            // 2. EventSystem & MainCanvas
            if (Object.FindFirstObjectByType<EventSystem>() == null)
            {
                var es = new GameObject("EventSystem");
                es.AddComponent<EventSystem>();
                es.AddComponent<StandaloneInputModule>();
            }

            var canvasObj = new GameObject("MainCanvas");
            var canvas = canvasObj.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = canvasObj.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920, 1080);
            scaler.matchWidthOrHeight = 0.5f;
            canvasObj.AddComponent<GraphicRaycaster>();

            // 3. Nation Select Panel
            var nationPanel = CreateFullPanel(canvasObj.transform, "NationSelectPanel", new Color(0.04f, 0.08f, 0.10f, 0.96f));
            var nationUI = canvasObj.AddComponent<NationSelectUI>();
            CreateText(nationPanel.transform, "Title", "CROWN OF DYNASTIES", new Vector2(0, 340), new Vector2(1200, 90), 54, GoldTrim, TextAlignmentOptions.Center);
            CreateText(nationPanel.transform, "Subtitle", "Choose Your Historical Nation", new Vector2(0, 265), new Vector2(1000, 60), 30, Color.white, TextAlignmentOptions.Center);
            var statusTxt = CreateText(nationPanel.transform, "StatusText", "Select a country to awaken your first Hero", new Vector2(0, -320), new Vector2(1000, 60), 26, new Color(0.8f, 0.95f, 1f), TextAlignmentOptions.Center);

            string[] nations = { "Indonesia", "Malaysia", "China", "Japan", "Germany" };
            Color[] nColors = { BtnCrimson, BtnTeal, BtnEmerald, new Color(0.50f, 0.14f, 0.28f), new Color(0.24f, 0.28f, 0.34f) };
            for (int i = 0; i < nations.Length; i++)
            {
                float x = (i - 2) * 320f;
                var btn = CreateAnchoredButton(nationPanel.transform, $"Btn_{nations[i]}", nations[i].ToUpper(), new Vector2(0.5f, 0.5f), new Vector2(x, 0), new Vector2(270, 105), nColors[i]);
                if (nations[i] == "Indonesia") UnityEventTools.AddPersistentListener(btn.onClick, nationUI.SelectIndonesia);
                if (nations[i] == "Malaysia") UnityEventTools.AddPersistentListener(btn.onClick, nationUI.SelectMalaysia);
                if (nations[i] == "China") UnityEventTools.AddPersistentListener(btn.onClick, nationUI.SelectChina);
                if (nations[i] == "Japan") UnityEventTools.AddPersistentListener(btn.onClick, nationUI.SelectJapan);
                if (nations[i] == "Germany") UnityEventTools.AddPersistentListener(btn.onClick, nationUI.SelectGermany);
            }

            WireField(nationUI, "nakamaClient", client);
            WireField(nationUI, "panelRoot", nationPanel);
            WireField(nationUI, "statusText", statusTxt);
            nationPanel.SetActive(false);

            // 4. Open-Viewport Perimeter HUD (Matches Picture 1 Layout — Zero Overlap)
            var hudRoot = new GameObject("KingdomHUD");
            hudRoot.transform.SetParent(canvasObj.transform, false);
            var hudRect = hudRoot.AddComponent<RectTransform>();
            hudRect.anchorMin = Vector2.zero;
            hudRect.anchorMax = Vector2.one;
            hudRect.offsetMin = Vector2.zero;
            hudRect.offsetMax = Vector2.zero;

            var dashUI = canvasObj.AddComponent<KingdomDashboardUI>();

            // Top-Left Profile Card (Gold-trimmed Teal)
            var topLeft = CreateGoldBox(hudRoot.transform, "TopLeft_Profile", new Vector2(0, 1), new Vector2(20, -20), new Vector2(540, 96), TealPanel);
            var profileTxt = CreateText(topLeft.transform, "ProfileText", "Castle | Might | Coords", Vector2.zero, new Vector2(500, 80), 22, Color.white, TextAlignmentOptions.Left);

            // Top-Right Resource Bar
            var topRight = CreateGoldBox(hudRoot.transform, "TopRight_Resources", new Vector2(1, 1), new Vector2(-20, -20), new Vector2(760, 64), TealPanel);
            var resTxt = CreateText(topRight.transform, "ResourcesText", "Food | Timber | Gold | Gems", Vector2.zero, new Vector2(720, 48), 21, Color.white, TextAlignmentOptions.Right);

            // Bottom-Left Guild Chat / Activity Log (Compact so it never overlaps Dock)
            var botLeft = CreateGoldBox(hudRoot.transform, "BottomLeft_Log", new Vector2(0, 0), new Vector2(20, 20), new Vector2(460, 80), TealPanel);
            var logTxt = CreateText(botLeft.transform, "LogText", "Guild Chat & Events Ready", Vector2.zero, new Vector2(420, 64), 20, new Color(0.9f, 0.95f, 1f), TextAlignmentOptions.Left);

            // Bottom-Right Action Dock (5 Compact Gold-Trimmed Buttons)
            var btnMap = CreateAnchoredButton(hudRoot.transform, "Dock_Map", "World Map", new Vector2(1, 0), new Vector2(-100, 60), new Vector2(160, 76), BtnEmerald);
            var btnWar = CreateAnchoredButton(hudRoot.transform, "Dock_War", "Siege & KvK", new Vector2(1, 0), new Vector2(-270, 60), new Vector2(160, 76), BtnCrimson);
            var btnGear = CreateAnchoredButton(hudRoot.transform, "Dock_Gear", "Bag & Gear", new Vector2(1, 0), new Vector2(-440, 60), new Vector2(160, 76), BtnTeal);
            var btnHero = CreateAnchoredButton(hudRoot.transform, "Dock_Hero", "Heroes", new Vector2(1, 0), new Vector2(-610, 60), new Vector2(160, 76), BtnTeal);
            var btnBuild = CreateAnchoredButton(hudRoot.transform, "Dock_Build", "City", new Vector2(1, 0), new Vector2(-780, 60), new Vector2(160, 76), BtnTeal);

            UnityEventTools.AddPersistentListener(btnMap.onClick, dashUI.OnToggleWorldMapClicked);
            UnityEventTools.AddPersistentListener(btnWar.onClick, dashUI.OpenWarModal);
            UnityEventTools.AddPersistentListener(btnGear.onClick, dashUI.OpenGearItemModal);
            UnityEventTools.AddPersistentListener(btnHero.onClick, dashUI.OpenHeroModal);
            UnityEventTools.AddPersistentListener(btnBuild.onClick, dashUI.OpenBuildModal);

            // 5. Center Modal Popup
            var modal = CreateGoldBox(hudRoot.transform, "ModalPopup", new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(880, 520), new Color(0.05f, 0.11f, 0.13f, 0.97f));
            var modalTitle = CreateText(modal.transform, "ModalTitle", "PANEL", new Vector2(0, 210), new Vector2(720, 55), 32, GoldTrim, TextAlignmentOptions.Center);
            var modalBody = CreateText(modal.transform, "ModalBody", "", new Vector2(0, 115), new Vector2(780, 100), 22, Color.white, TextAlignmentOptions.Center);
            var btnClose = CreateAnchoredButton(modal.transform, "Btn_Close", "X", new Vector2(1, 1), new Vector2(-40, -40), new Vector2(54, 54), BtnCrimson);
            UnityEventTools.AddPersistentListener(btnClose.onClick, dashUI.CloseModal);

            var buildGroup = CreateGroup(modal.transform, "Group_Build");
            var b1 = CreateAnchoredButton(buildGroup.transform, "Btn_UpgFarm", "Upgrade Farm", new Vector2(0.5f, 0.5f), new Vector2(-195, -20), new Vector2(330, 72), BtnTeal);
            var b2 = CreateAnchoredButton(buildGroup.transform, "Btn_CompFarm", "Complete Farm", new Vector2(0.5f, 0.5f), new Vector2(195, -20), new Vector2(330, 72), BtnEmerald);
            var b3 = CreateAnchoredButton(buildGroup.transform, "Btn_TrainInf", "Train 50 Infantry", new Vector2(0.5f, 0.5f), new Vector2(-195, -115), new Vector2(330, 72), BtnTeal);
            var b4 = CreateAnchoredButton(buildGroup.transform, "Btn_CompTrain", "Finish Training", new Vector2(0.5f, 0.5f), new Vector2(195, -115), new Vector2(330, 72), BtnEmerald);
            UnityEventTools.AddPersistentListener(b1.onClick, dashUI.OnUpgradeFarmClicked);
            UnityEventTools.AddPersistentListener(b2.onClick, dashUI.OnCompleteFarmClicked);
            UnityEventTools.AddPersistentListener(b3.onClick, dashUI.OnTrainInfantryClicked);
            UnityEventTools.AddPersistentListener(b4.onClick, dashUI.OnCompleteTrainingClicked);

            var heroGroup = CreateGroup(modal.transform, "Group_Hero");
            var h1 = CreateAnchoredButton(heroGroup.transform, "Btn_LvlHero", "Level Up Lead Hero (200 Gold)", new Vector2(0.5f, 0.5f), new Vector2(0, -60), new Vector2(420, 80), BtnEmerald);
            UnityEventTools.AddPersistentListener(h1.onClick, dashUI.OnLevelUpLeadHeroClicked);

            var gearGroup = CreateGroup(modal.transform, "Group_GearItem");
            var g1 = CreateAnchoredButton(gearGroup.transform, "Btn_ForgeKeris", "Forge & Equip Keris Majapahit", new Vector2(0.5f, 0.5f), new Vector2(-195, -60), new Vector2(360, 80), GoldTrim * 0.7f);
            var g2 = CreateAnchoredButton(gearGroup.transform, "Btn_Shield", "Activate Peace Shield (4h)", new Vector2(0.5f, 0.5f), new Vector2(195, -60), new Vector2(360, 80), BtnEmerald);
            UnityEventTools.AddPersistentListener(g1.onClick, dashUI.OnForgeKerisClicked);
            UnityEventTools.AddPersistentListener(g2.onClick, dashUI.OnUsePeaceShieldClicked);

            var warGroup = CreateGroup(modal.transform, "Group_War");
            var w1 = CreateAnchoredButton(warGroup.transform, "Btn_Siege", "Play Dynasty Siege (Stage 1)", new Vector2(0.5f, 0.5f), new Vector2(-195, -20), new Vector2(350, 72), BtnCrimson);
            var w2 = CreateAnchoredButton(warGroup.transform, "Btn_Wonder", "Attack Central Wonder", new Vector2(0.5f, 0.5f), new Vector2(195, -20), new Vector2(350, 72), BtnCrimson);
            var w3 = CreateAnchoredButton(warGroup.transform, "Btn_Daily", "Claim Daily Quest (+100 Gems)", new Vector2(0.5f, 0.5f), new Vector2(-195, -115), new Vector2(350, 72), BtnEmerald);
            var w4 = CreateAnchoredButton(warGroup.transform, "Btn_Colosseum", "Play Colosseum 5v5 (+50 Gems)", new Vector2(0.5f, 0.5f), new Vector2(195, -115), new Vector2(350, 72), BtnTeal);
            UnityEventTools.AddPersistentListener(w1.onClick, dashUI.OnPlaySiegeClicked);
            UnityEventTools.AddPersistentListener(w2.onClick, dashUI.OnAttackWonderClicked);
            UnityEventTools.AddPersistentListener(w3.onClick, dashUI.OnClaimDailyClicked);
            UnityEventTools.AddPersistentListener(w4.onClick, dashUI.OnPlayColosseumClicked);

            modal.SetActive(false);

            WireField(dashUI, "nakamaClient", client);
            WireField(dashUI, "worldMap", worldMap);
            WireField(dashUI, "hudRoot", hudRoot);
            WireField(dashUI, "profileText", profileTxt);
            WireField(dashUI, "resourcesText", resTxt);
            WireField(dashUI, "logText", logTxt);
            WireField(dashUI, "mapToggleLabel", btnMap.GetComponentInChildren<TextMeshProUGUI>());
            WireField(dashUI, "modalOverlay", modal);
            WireField(dashUI, "modalTitleText", modalTitle);
            WireField(dashUI, "modalBodyText", modalBody);
            WireField(dashUI, "buildGroup", buildGroup);
            WireField(dashUI, "heroGroup", heroGroup);
            WireField(dashUI, "gearItemGroup", gearGroup);
            WireField(dashUI, "warGroup", warGroup);

            hudRoot.SetActive(false);
            Debug.Log("[Crown of Dynasties] Gold-Teal HUD & 3D World Scene built! Save & Press Play.");
        }

        private static GameObject CreateFullPanel(Transform parent, string name, Color bg)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rect = go.AddComponent<RectTransform>();
            rect.anchorMin = Vector2.zero;
            rect.anchorMax = Vector2.one;
            rect.offsetMin = Vector2.zero;
            rect.offsetMax = Vector2.zero;
            go.AddComponent<Image>().color = bg;
            return go;
        }

        private static GameObject CreateGoldBox(Transform parent, string name, Vector2 anchor, Vector2 pos, Vector2 size, Color bg)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rect = go.AddComponent<RectTransform>();
            rect.anchorMin = anchor;
            rect.anchorMax = anchor;
            rect.pivot = anchor;
            rect.anchoredPosition = pos;
            rect.sizeDelta = size;
            go.AddComponent<Image>().color = bg;
            var outline = go.AddComponent<Outline>();
            outline.effectColor = GoldTrim;
            outline.effectDistance = new Vector2(2, -2);
            return go;
        }

        private static GameObject CreateGroup(Transform parent, string name)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rect = go.AddComponent<RectTransform>();
            rect.anchorMin = Vector2.zero;
            rect.anchorMax = Vector2.one;
            rect.offsetMin = Vector2.zero;
            rect.offsetMax = Vector2.zero;
            return go;
        }

        private static TextMeshProUGUI CreateText(Transform parent, string name, string text, Vector2 pos, Vector2 size, float fontSize, Color color, TextAlignmentOptions align)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rect = go.AddComponent<RectTransform>();
            rect.anchoredPosition = pos;
            rect.sizeDelta = size;
            var tmp = go.AddComponent<TextMeshProUGUI>();
            tmp.text = text;
            tmp.fontSize = fontSize;
            tmp.color = color;
            tmp.alignment = align;
            return tmp;
        }

        private static Button CreateAnchoredButton(Transform parent, string name, string label, Vector2 anchor, Vector2 pos, Vector2 size, Color bg)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rect = go.AddComponent<RectTransform>();
            rect.anchorMin = anchor;
            rect.anchorMax = anchor;
            rect.anchoredPosition = pos;
            rect.sizeDelta = size;
            go.AddComponent<Image>().color = bg;
            var outline = go.AddComponent<Outline>();
            outline.effectColor = GoldTrim;
            outline.effectDistance = new Vector2(2, -2);
            var btn = go.AddComponent<Button>();

            var txt = CreateText(go.transform, "Label", label, Vector2.zero, size - new Vector2(14, 8), 20, Color.white, TextAlignmentOptions.Center);
            txt.fontStyle = FontStyles.Bold;
            return btn;
        }

        private static void WireField(Object target, string fieldName, Object value)
        {
            var so = new SerializedObject(target);
            so.FindProperty(fieldName).objectReferenceValue = value;
            so.ApplyModifiedProperties();
        }
    }
}
#endif
