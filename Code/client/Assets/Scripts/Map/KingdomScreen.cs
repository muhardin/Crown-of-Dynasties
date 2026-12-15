using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using CrownOfDynasties.Core;
using CrownOfDynasties.Game;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // The Kingdom screen: the map plus the HUD (portrait, Might, resources, coordinates, menu),
    // tile and march panels, radar search, bookmarks, coordinate jump and the Kingdom overview.
    // Test-visible state is public so PlayMode tests can drive it like the buttons do.
    public partial class KingdomScreen : MonoBehaviour
    {
        public KingdomMapView Map { get; private set; }
        public MapTile SelectedTile { get; private set; }
        public MarchTroops PendingTroops { get; private set; } = new MarchTroops();
        public MarchPreviewResponse LastPreview { get; private set; }
        public MapSearchResponse LastSearch { get; private set; }
        public string OpenPanel { get; private set; } = "";
        public string LastToast { get; private set; } = "";
        public int Refreshes { get; private set; }
        public ArmoryInfo Armory { get; private set; }
        public InventoryInfo Inventory { get; private set; }
        public ItemUsed LastUsed { get; private set; }
        public TroopStatus Troops { get; private set; }
        public MailResponse Mail { get; private set; }
        public ReportInfo LastReport { get; private set; }
        public string MailTab { get; private set; } = "system";
        private Text mailButtonText;

        private GameFlow flow;
        private CrownOfDynastiesClient Net => flow.Net;
        private RectTransform hud, panelRoot, toastRoot;
        private Text mightText, nationText, coordText, objectiveText, marchHeader, ringText, troopSummary;
        private Image gearBadge, shieldBadge;
        private readonly Dictionary<string, Text> resourceTexts = new Dictionary<string, Text>();
        private RectTransform marchList, marchPanel;
        private readonly Dictionary<string, Text> marchTexts = new Dictionary<string, Text>();
        private float nextPoll;
        private bool fetching;
        private Vector2 lastFetchCenter = new Vector2(-1000, -1000);
        private float lastFetchRadius;
        private string lastReportSeen;
        private float toastUntil;
        private int previewVersion;
        private RectTransform minimapPosition;
        private RectTransform objectivePlate;
        private Button objectiveToggle;
        private bool objectivesExpanded = true;

        private const float PollSeconds = 5f;

        // The server exposes the first unfinished milestone as the client objective.
        private bool WorldLocked => Net.CurrentKingdom?.ftue != null
            && Net.CurrentObjective is { step: > 0 and <= 8 };


        public static KingdomScreen Build(Transform parent, GameFlow flow)
        {
            var root = UIKit.Rect(parent, "KingdomScreen");
            UIKit.Stretch(root);
            var screen = root.gameObject.AddComponent<KingdomScreen>();
            screen.flow = flow;
            screen.Map = KingdomMapView.Build(root);
            screen.Map.gameObject.AddComponent<NoAutoStyle>(); // the painted map draws its own art
            screen.Map.TileTapped += screen.ShowTilePanel;
            screen.Map.CastleTapped += screen.ShowCastlePanel;
            screen.Map.ClashTapped += screen.ShowClash; // package 58
            screen.Map.EmptyTapped += _ => screen.ClosePanel();
            screen.Map.ViewChanged += screen.OnViewChanged;
            screen.BuildHud();
            var k = flow.Net.CurrentKingdom;
            if (k != null && k.coords != null)
            {
                var home = new Vector2(k.coords.x, k.coords.y);
                screen.Map.PaintFrontier(home);
                screen.Map.FocusOn(home, 1f);
            }
            if (screen.WorldLocked) screen.ToggleCityView();
            return screen;
        }

        // ------------------------------------------------------------------ HUD

        private void BuildHud()
        {
            hud = UIKit.Rect(transform, "Hud");
            UIKit.Stretch(hud);

            BuildProfilePlate();
            BuildChatBar();
            BuildResourceChips(); // design: separate chips top-right, gems with a + (Assets/UI)

            var objective = UIKit.Box(hud, "Objective", Color.white);
            HudArt.Dress(objective, HudArt.KingdomHudPlate);
            objectivePlate = objective.rectTransform;
            PositionObjective();
            var follow = UIKit.Button(objective.transform, "", FollowObjective, Color.clear, UITheme.BodySize);
            follow.gameObject.name = "Button_Objective";
            UIKit.Stretch(follow.GetComponent<RectTransform>(), 4, 2, 104, 2);
            objectiveText = follow.GetComponentInChildren<Text>();
            objectiveText.alignment = TextAnchor.MiddleLeft;
            objectiveText.color = UIKit.Gold;
            objectiveToggle = UIKit.Button(objective.transform, "−", () =>
            {
                objectivesExpanded = !objectivesExpanded;
                follow.gameObject.SetActive(objectivesExpanded);
                UIKit.SetButtonLabel(objectiveToggle, objectivesExpanded ? "−" : "Objectives");
                PositionObjective();
                var buttonRect = objectiveToggle.GetComponent<RectTransform>();
                buttonRect.offsetMin = new Vector2(objectivesExpanded ? -100 : -236, 2);
            }, HudButton, UITheme.LabelSize);
            objectiveToggle.gameObject.name = "Button_Objectives";
            UIKit.Anchor(objectiveToggle.GetComponent<RectTransform>(), Vector2.right, Vector2.one,
                new Vector2(-100, 2), new Vector2(-4, -2));

            HudArt.Dress(objectiveToggle.image, HudArt.ButtonSecondary);
            BuildMinimap();
            BuildQuickPlay();
            BuildProgressionButton();

            BuildTools();
            BuildBlitzBanner(); // package 44: only while inside the Blitz Kingdom

            BuildHomePointer();

            BuildMarchesPanel();
            BuildCoordsPlate();

            BuildBottomNav(); // design: compact icon bar bottom-right with the round City button

            // Every plain HUD button gets the gold-rimmed navy face.
            foreach (var b in hud.GetComponentsInChildren<Button>(true))
            {
                var img = b.GetComponent<Image>();
                if (img != null && img.sprite == null && (img.color == HudButton || img.color == HudPrimary)) DressNationButton(b);
            }
            follow.GetComponent<Image>().color = Color.clear;
            objectiveText.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.85f);

            panelRoot = UIKit.Rect(transform, "Panels");
            UIKit.Stretch(panelRoot);
            toastRoot = UIKit.Rect(transform, "Toast");
            UIKit.Stretch(toastRoot);
            RefreshHud();
        }

        private static readonly Color HudInk = new Color(0.055f, 0.095f, 0.087f, 0.97f);
        private static readonly Color HudTrim = new Color(0.52f, 0.43f, 0.27f, 0.85f);
        private static readonly Color HudButton = new Color(0.105f, 0.17f, 0.145f);
        private static readonly Color HudPrimary = new Color(0.35f, 0.24f, 0.13f);

        // §22.8: one frame language for every nation; only crest, header motif and accent differ.
        private Sprite NationFrame => HudArt.Frame;
        private Sprite NationRound => HudArt.Round;

        private void DressNationButton(Button button, bool primary = false)
        {
            HudArt.Dress(button.GetComponent<Image>(), primary ? HudArt.ButtonPrimary : HudArt.ButtonSecondary);
        }

        private Image HudPlate(Transform parent, string name)
        {
            var plate = UIKit.Box(parent, name, HudInk);
            HudArt.Dress(plate, NationFrame);
            return plate;
        }

        private void BuildMinimap()
        {
            var shell = UIKit.Box(hud, "Minimap", Color.white);
            shell.sprite = HudArt.RoundFace(false);
            UIKit.Anchor(shell.rectTransform, Vector2.right, Vector2.right,
                new Vector2(-Safe - 220, 372), new Vector2(-Safe, 592));
            var map = UIKit.Button(shell.transform, "", ShowOverview, Color.clear);
            var area = (RectTransform)map.transform;
            UIKit.Stretch(area);
            var terrain = UIKit.Dot(area, "MinimapTerrain", Color.white, 178);
            terrain.sprite = KingdomMapView.TerrainSprite;
            terrain.raycastTarget = false;
            var wonder = UIKit.Dot(area, "Wonder", UIKit.Gold, 8);
            wonder.raycastTarget = false;
            var coords = Net.CurrentKingdom?.coords;
            if (coords != null)
            {
                var home = UIKit.Dot(area, "HomePosition", UIKit.Gold, 10);
                home.raycastTarget = false;
                home.rectTransform.anchoredPosition = MinimapOffset(new Vector2(coords.x, coords.y));
            }
            var position = UIKit.Dot(area, "ViewPosition", Color.white, 10);
            position.raycastTarget = false;
            minimapPosition = position.rectTransform;
        }

        private static Vector2 MinimapOffset(Vector2 point) =>
            Vector2.ClampMagnitude((point - KingdomMapMath.Center) * (178f / KingdomMapMath.MapSize), 84f);

        private void PositionObjective()
        {
            // §22.2: the quest tracker sits bottom-center, above the dock, in the City and the World.
            float halfWidth = objectivesExpanded ? 330f : 120f;
            var bottom = new Vector2(.5f, 0f);
            UIKit.Anchor(objectivePlate, bottom, bottom, new Vector2(-halfWidth, 254), new Vector2(halfWidth, 354));
        }

        private string PortraitArt()
        {
            var k = Net.CurrentKingdom;
            if (k != null && k.nation == "malaysia") return "Art/parameswara-character-sheet";
            if (k != null && k.nation != "indonesia" && !string.IsNullOrEmpty(k.nation)) return null; // no art yet: crest and initials
            return "Art/pattimura-character-sheet";
        }

        // The face of the "full gear" figure on the character sheets.
        private Rect PortraitCrop()
        {
            var k = Net.CurrentKingdom;
            return k != null && k.nation == "malaysia" ? new Rect(0.655f, 0.7f, 0.13f, 0.195f) : new Rect(0.65f, 0.75f, 0.13f, 0.195f);
        }

        private void RefreshHud()
        {
            var k = Net.CurrentKingdom;
            if (k == null) return;
            var hero = k.unlockedHeroes != null && k.unlockedHeroes.Count > 0 ? k.unlockedHeroes[0] : null;
            RefreshProfile(k);
            RefreshResourceRates(k);
            resourceTexts["food"].text = Short(k.resources.food);
            resourceTexts["timber"].text = Short(k.resources.timber);
            resourceTexts["stone"].text = Short(k.resources.stone);
            resourceTexts["ore"].text = Short(k.resources.ore);
            resourceTexts["gold"].text = Short(k.resources.gold);
            resourceTexts["gems"].text = Short(k.resources.gems);
            ApplyResourceCaps(k);
            if (OpenPanel == "bag")
            {
                var bagResources = panelRoot.Find("bag/BagResources");
                if (bagResources != null) foreach (Transform chip in bagResources)
                {
                    string key = chip.name.Substring("BagResource_".Length);
                    chip.Find("Amount").GetComponent<Text>().text = resourceTexts[key].text;
                }
            }
            var o = Net.CurrentObjective;
            objectiveText.text = o != null ? Loc.T($"Step {o.step}/{o.totalSteps}: {o.title}") : "";
            bool wearing = false;
            if (k.gearItems != null && hero != null) foreach (var g in k.gearItems) if (g.heroId == hero.heroId) wearing = true;
            gearBadge.gameObject.SetActive(wearing);
            // Any protection (Peace Shield, beginner or post-defeat) shows the blue ring.
            long nowS = (long)Map.ServerNow;
            bool prot = (k.activeBuffs != null && k.activeBuffs.shieldUntil > nowS)
                     || (k.protection != null && (k.protection.beginnerUntil > nowS || k.protection.postDefeatUntil > nowS));
            shieldBadge.gameObject.SetActive(prot);
            if (mailBadge != null)
            {
                int unread = Mail != null ? Mail.unread : 0;
                AlertBadge.Want(mailBadge, unread > 0);
                mailBadgeText.text = unread > 99 ? "99+" : unread.ToString();
            }
            RefreshMarchList();
            UpdateChatBar();
            AlertBadge.Enforce(hud);
        }

        public static string Short(long v)
        {
            if (v >= 1_000_000) return (v / 1_000_000f).ToString("0.0") + "M";
            if (v >= 10_000) return (v / 1000f).ToString("0.0") + "K";
            return v.ToString("N0");
        }

        private void RefreshMarchList()
        {
            if (marchList == null) return;
            UIKit.Clear(marchList);
            marchTexts.Clear();
            var mine = Map.Data != null ? Map.Data.mine : null;
            if (mine == null) { marchHeader.text = "Marches"; troopSummary.text = ""; return; }
            int used = mine.marches != null ? mine.marches.Length : 0;
            marchPanel.offsetMin = new Vector2(marchPanel.offsetMin.x, marchPanel.offsetMax.y - 96 - 104 * Mathf.Max(1, used));
            marchHeader.text = mine.used > used ? $"{Loc.T("Marches")}  {mine.used}/{mine.slots} ({mine.used - used} {Loc.T("in a rally or PvP")})" : $"{Loc.T("Marches")}  {used}/{mine.slots}";
            troopSummary.text = $"Home  {mine.troopsHome.infantry} Inf · {mine.troopsHome.ranged} Rng · {mine.troopsHome.cavalry} Cav";
            int hurt = mine.wounded != null ? mine.wounded.Total : 0;
            if (mine.healing != null && mine.healing.Active) troopSummary.text += $" · healing {mine.healing.troops.Total}";
            else if (hurt > 0) troopSummary.text += $" · {UITheme.ErrorTag}{hurt} wounded</color>";
            troopSummary.text = Loc.T(troopSummary.text);
            if (used == 0)
            {
                var hint = UIKit.Label(marchList, "Tap a tile to gather or a monster to hunt.", UITheme.BodySize, UIKit.Muted, TextAnchor.UpperLeft);
                UIKit.Anchor(hint.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(8, -96), new Vector2(-8, 0));
                return;
            }
            for (int i = 0; i < used; i++)
            {
                var m = mine.marches[i];
                var row = UIKit.Box(marchList, "March", HudButton);
                UIKit.Anchor(row.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(0, -104 * (i + 1) + 6), new Vector2(0, -104 * i));
                var btn = row.gameObject.AddComponent<Button>();
                var march = m;
                btn.onClick.AddListener(() => FocusMarch(march));
                var t = UIKit.Label(row.transform, "", UITheme.BodySize, UIKit.Parchment, TextAnchor.MiddleLeft);
                UIKit.Stretch(t.rectTransform, 10, 0, 108, 0);
                marchTexts[m.id] = t;
                var phaseNow = KingdomMapMath.PhaseAt((long)Map.ServerNow, m.arriveAt, m.gatherEndAt, m.returnAt, m.recalled);
                if (!m.recalled && phaseNow != KingdomMapMath.MarchPhase.Returning)
                {
                    var recall = UIKit.Button(row.transform, "Recall", () => _ = Recall(march.id), HudPrimary, UITheme.LabelSize);
                    UIKit.Anchor(recall.GetComponent<RectTransform>(), new Vector2(1, 0), new Vector2(1, 1), new Vector2(-104, 0), new Vector2(-4, 0));
                }
                // Package 54: a march still on its way can turn once to another free tile.
                if (!m.recalled && !m.redirected && phaseNow == KingdomMapMath.MarchPhase.Outbound)
                {
                    var turn = UIKit.Button(row.transform, "Turn", () => _ = ShowTurnPanel(march.id), HudButton, UITheme.LabelSize);
                    turn.gameObject.name = "TurnMarch_" + m.id;
                    UIKit.Anchor(turn.GetComponent<RectTransform>(), new Vector2(1, 0), new Vector2(1, 1), new Vector2(-208, 0), new Vector2(-108, 0));
                    UIKit.Stretch(t.rectTransform, 10, 0, 212, 0);
                }
                // Package 55: a Gather Order sends a gathering march out again when it gets home.
                bool turnShown = !m.recalled && !m.redirected && phaseNow == KingdomMapMath.MarchPhase.Outbound;
                if (!m.IsHunt && !m.recalled && (phaseNow == KingdomMapMath.MarchPhase.Outbound || phaseNow == KingdomMapMath.MarchPhase.Gathering))
                {
                    var order = m.ordered
                        ? UIKit.Button(row.transform, "Stop", () => _ = StopGatherOrder(march.id), HudButton, UITheme.LabelSize)
                        : UIKit.Button(row.transform, "Repeat", () => _ = RepeatMarch(march.id), HudButton, UITheme.LabelSize);
                    order.gameObject.name = (m.ordered ? "StopOrder_" : "RepeatMarch_") + m.id;
                    float right = turnShown ? -212 : -108;
                    UIKit.Anchor(order.GetComponent<RectTransform>(), new Vector2(1, 0), new Vector2(1, 1), new Vector2(right - 100, 0), new Vector2(right, 0));
                    UIKit.Stretch(t.rectTransform, 10, 0, -right + 108, 0);
                }
            }
            UpdateMarchTexts();
        }

        private void UpdateMarchTexts()
        {
            var mine = Map.Data != null ? Map.Data.mine : null;
            if (mine == null || mine.marches == null) return;
            long now = (long)Map.ServerNow;
            foreach (var m in mine.marches)
            {
                if (!marchTexts.TryGetValue(m.id, out var t) || t == null) continue;
                var phase = KingdomMapMath.PhaseAt(now, m.arriveAt, m.gatherEndAt, m.returnAt, m.recalled);
                string res = m.resource == "food" ? "Food" : "Timber";
                string line = phase == KingdomMapMath.MarchPhase.Outbound ? $"{(m.IsHunt ? "Hunting" : "To")} {m.tileLabel} · {KingdomMapMath.FormatDuration(m.arriveAt - now)}"
                            : phase == KingdomMapMath.MarchPhase.Gathering ? $"Gathering {m.tileLabel} · {KingdomMapMath.FormatDuration(m.gatherEndAt - now)}"
                            : phase == KingdomMapMath.MarchPhase.Returning ? $"Returning · {KingdomMapMath.FormatDuration(m.returnAt - now)}"
                            : "Home";
                string load = m.IsHunt ? (m.recalled ? "recalled, no fight" : "hunt") : m.recalled && m.amount == 0 ? "no load" : $"{m.amount:N0} {res}";
                t.text = Loc.T($"{line}\n{UITheme.MutedTag}{m.troopCount} troops · {load}{(m.ordered ? " · repeats" : "")}</color>");
            }
        }

        // ------------------------------------------------------------------ data refresh

        private void OnViewChanged()
        {
            float r = DesiredRadius();
            if (Vector2.Distance(Map.Cam.Focus, lastFetchCenter) > lastFetchRadius * 0.45f || r > lastFetchRadius * 1.2f) nextPoll = 0f;
        }

        private float DesiredRadius() => Mathf.Clamp(Map.VisibleRadius * 1.15f, 20f, 80f);

        public async Task Refresh()
        {
            if (WorldLocked) return;
            // A refresh already in flight may have started before the caller's change: wait, then fetch again.
            while (fetching && this != null) await Task.Yield();
            if (this == null) return;
            fetching = true;
            try
            {
                var focus = Map.Cam.Focus;
                float radius = DesiredRadius();
                var res = await Net.MapViewAsync(focus.x, focus.y, radius);
                if (this == null) return;
                lastFetchCenter = focus;
                lastFetchRadius = radius;
                Map.SetData(res);
                Refreshes++;
                if (Refreshes == 1) _ = LoadMailCount();
                RefreshHud();
                AnnounceReports(res.mine);
            }
            catch (Exception e)
            {
                if (this != null) Toast("Map refresh failed: " + CrownOfDynastiesClient.Describe(e));
            }
            finally
            {
                fetching = false;
                nextPoll = Time.unscaledTime + PollSeconds;
            }
        }

        private void AnnounceReports(MyMarches mine)
        {
            if (mine == null) return;
            // The first refresh only records what was already there (possibly nothing), so every
            // later report gets announced, including the first one after reopening the app.
            if (mine.reports == null || mine.reports.Length == 0)
            {
                if (lastReportSeen == null) lastReportSeen = "";
                return;
            }
            var latest = mine.reports[0];
            if (lastReportSeen == null) { lastReportSeen = latest.marchId; return; }
            if (latest.marchId == lastReportSeen) return;
            lastReportSeen = latest.marchId;
            string res = latest.resource == "food" ? "Food" : "Timber";
            if (latest.IsHunt && !latest.recalled)
            {
                var l = latest.loot;
                Toast(latest.victory
                    ? $"Victory over {latest.tileLabel}! +{l.gold} Gold, +{l.bronze_scrap} Bronze Scrap{(l.forge_token > 0 ? ", +1 Forge Token" : "")} · {latest.wounded} wounded."
                    : $"Defeated by {latest.tileLabel}. {latest.wounded} troops wounded; heal them in the Bag.");
                _ = RefreshArmory();
                return;
            }
            Toast(latest.amount > 0 ? $"Your troops returned from {latest.tileLabel} with +{latest.amount:N0} {res}." : $"Your recalled troops are home from {latest.tileLabel}.");
        }

        private void Update()
        {
            if (!WorldLocked && Time.unscaledTime >= nextPoll && !fetching) _ = Refresh();
            coordText.text = KingdomMapMath.FormatCoords(Map.Cam.Focus, MyRealm);
            if (minimapPosition != null)
                minimapPosition.anchoredPosition = MinimapOffset(Map.Cam.Focus);
            ringText.text = Loc.T(KingdomMapMath.RingName(Map.Cam.Focus));
            UpdateMarchTexts();
            UpdateCityStatus();
            UpdateHomePointer();
            PollDaily();
            TickHud();
            if (toastUntil > 0 && Time.unscaledTime > toastUntil) { UIKit.Clear(toastRoot); toastUntil = 0; }
        }

        public void Toast(string text)
        {
            LastToast = text;
            UIKit.Clear(toastRoot);
            var box = HudPlate(toastRoot, "Toast");
            UIKit.Anchor(box.rectTransform, new Vector2(0.5f, 0), new Vector2(0.5f, 0),
                new Vector2(-400, 370), new Vector2(400, 440));
            box.raycastTarget = false;
            var t = UIKit.Label(box.transform, text, UITheme.BodySize, UIKit.Parchment);
            UIKit.Stretch(t.rectTransform, 20, 0, 20, 0);
            toastUntil = Time.unscaledTime + 3.5f;
        }

        // ------------------------------------------------------------------ panels

        // Package 26: the shop (KingdomScreen.LiveOps.cs).
        private void ShowShop() => _ = ShowShopAsync();

        private RectTransform NewPanel(string name, string title, Vector2 size)
        {
            ClosePanel();
            OpenPanel = name;
            var styler = panelRoot.GetComponentInParent<MockupStyler>();
            if (styler != null) styler.StyleNow();
            var panel = HudPlate(panelRoot, name);
            HudArt.DressCourtPanel(panel);
            var rt = panel.rectTransform;
            rt.anchorMin = rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.anchoredPosition = new Vector2(250, -10);
            rt.sizeDelta = size;
            var head = UIKit.Display(UIKit.Label(panel.transform, title, 32, UIKit.Gold,
                TextAnchor.UpperLeft, FontStyle.Bold));
            head.resizeTextForBestFit = true;
            head.resizeTextMinSize = 22;
            head.resizeTextMaxSize = 32;
            UIKit.Anchor(head.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(28, -60), new Vector2(-90, -16));
            var close = UIKit.Button(panel.transform, "X", ClosePanel, Color.white, 26);
            DressNationButton(close);
            UIKit.Anchor(close.GetComponent<RectTransform>(), new Vector2(1, 1), new Vector2(1, 1), new Vector2(-76, -70), new Vector2(-12, -12));
            DressPanelHeader(rt, head, close);
            if (Array.IndexOf(PhonePages, name) >= 0) FitPhonePage(rt, name, true);
            return rt;
        }

        // Pages made of rows of text and buttons: PhonePage brings them to the sizes of §22.2. The
        // others (City cards, Heroes, Battle Pass...) have their own card layouts.
        private static readonly string[] PhonePages =
        {
            "arena", "arena_team", "arena_watch", "pvp_plan", "pvp_explain", "anticheat", "moderation", "rival", "defense", "monument",
            "shop", "liveEvents", "banner", "banner_reveal", "share_consent", "share", "invite", "royal", "front", "troops", "mail",
            "report", "timers", "planner", "explain", "bookmarks", "recall_pick", "charter_pick", "rebirth_pick", "retrain_pick", "flare_pick",
            "quests", "progression", "heroManage", "search", "goto", "tile", "monster", "castle", "city", "field", "adventure", "kingdoms"
        };

        private static readonly string[] CardPages = { "quests", "progression", "heroManage" };

        private static void FitPhonePage(RectTransform page, string key, bool canGrow)
        {
            var fit = page.gameObject.AddComponent<PhonePage>();
            fit.Key = key;
            fit.CanGrow = canGrow;
            fit.Cards = Array.IndexOf(CardPages, key) >= 0;
            fit.Skip = page.Cast<Transform>().ToArray(); // the frame, title and Close
        }

        public void ClosePanel()
        {
            UIKit.Clear(panelRoot);
            OpenPanel = "";
        }

        private Text PanelText(RectTransform panel, string text, float top, float height, int size = 24)
        {
            var t = UIKit.Label(panel, text, size, UIKit.Parchment, TextAnchor.UpperLeft);
            UIKit.Anchor(t.rectTransform, new Vector2(0, 1), new Vector2(1, 1), new Vector2(28, -top - height), new Vector2(-28, -top));
            return t;
        }

        private Button PanelButton(RectTransform panel, string label, Action onClick, float x, float bottom, float width, Color? color = null)
        {
            var b = UIKit.Button(panel, label, onClick, color, 24);
            var rt = b.GetComponent<RectTransform>();
            rt.anchorMin = rt.anchorMax = new Vector2(0, 0);
            rt.pivot = new Vector2(0, 0);
            rt.anchoredPosition = new Vector2(x, bottom);
            rt.sizeDelta = new Vector2(width, 76);
            return b;
        }

        public void ShowTilePanel(MapTile tile)
        {
            if (tile.IsMonster) { ShowMonsterPanel(tile); return; }
            SelectedTile = tile;
            Map.Select(tile.id);
            string res = tile.kind == "food" ? "Food" : "Timber";
            var panel = NewPanel("tile", $"{tile.label} Lv.{tile.level}", new Vector2(760, 430));
            var home = Net.CurrentKingdom != null ? new Vector2(Net.CurrentKingdom.coords.x, Net.CurrentKingdom.coords.y) : tile.V;
            long now = (long)Map.ServerNow;
            string status = tile.depleted ? $"Depleted. Regrows in {KingdomMapMath.FormatDuration(tile.respawnAt - now)}."
                          : tile.occupiedBy != null && tile.occupiedBy.Present ? $"Held by {tile.occupiedBy.name} for {KingdomMapMath.FormatDuration(tile.occupiedBy.until - now)}."
                          : "Free to gather.";
            PanelText(panel, $"{res}: {tile.remaining:N0} / {tile.capacity:N0}\n{KingdomMapMath.RingNames[Mathf.Clamp(tile.ring, 0, 3)]} · X:{Mathf.RoundToInt(tile.x)} Y:{Mathf.RoundToInt(tile.y)} · {Mathf.RoundToInt(Vector2.Distance(home, tile.V))} units from home\n{status}", 80, 200, 26);
            bool canGather = !tile.depleted && !(tile.occupiedBy != null && tile.occupiedBy.Present);
            var gather = PanelButton(panel, "Gather", () => ShowGatherPanel(tile), 28, 28, 300);
            gather.interactable = canGather;
            PanelButton(panel, "Bookmark", () => _ = SaveBookmark(tile.V, $"{tile.label} Lv.{tile.level}"), 348, 28, 230, UIKit.PanelLight);
        }

        private void ShowMonsterPanel(MapTile tile)
        {
            SelectedTile = tile;
            Map.Select(tile.id);
            var panel = NewPanel("monster", $"{tile.label} Lv.{tile.level}", new Vector2(880, 430));
            var home = Net.CurrentKingdom != null ? new Vector2(Net.CurrentKingdom.coords.x, Net.CurrentKingdom.coords.y) : tile.V;
            long now = (long)Map.ServerNow;
            bool hunted = tile.occupiedBy != null && tile.occupiedBy.Present;
            string status = hunted ? $"{tile.occupiedBy.name}'s troops arrive in {KingdomMapMath.FormatDuration(tile.occupiedBy.until - now)}."
                          : !tile.alive ? $"Slain. Another appears in {KingdomMapMath.FormatDuration(tile.respawnAt - now)}."
                          : "Free to hunt. Victory drops Gold and Bronze Scraps, sometimes a Forge Token.";
            PanelText(panel, $"Monster power <b>{tile.power:N0}</b>\n{KingdomMapMath.RingNames[Mathf.Clamp(tile.ring, 0, 3)]} · X:{Mathf.RoundToInt(tile.x)} Y:{Mathf.RoundToInt(tile.y)} · {Mathf.RoundToInt(Vector2.Distance(home, tile.V))} units from home\n{status}", 80, 200, 26);
            var hunt = PanelButton(panel, "Hunt", () => ShowGatherPanel(tile), 28, 28, 190, new Color(0.5f, 0.16f, 0.12f));
            hunt.interactable = tile.alive && !hunted;
            PanelButton(panel, "Plan", () => _ = ShowPlanner(tile.id), 230, 28, 150, UIKit.PanelLight).gameObject.name = "Plan";
            PanelButton(panel, "Bookmark", () => _ = SaveBookmark(tile.V, $"{tile.label} Lv.{tile.level}"), 392, 28, 190, UIKit.PanelLight);
            PanelButton(panel, "Scout (50 Food)", () => _ = Scout(tile), 594, 28, 258, UIKit.PanelLight).gameObject.name = "Scout";
        }

        public void ShowCastlePanel(MapCastle c)
        {
            if (!c.mine && !string.IsNullOrEmpty(c.ownerUserId)) { _ = ShowRivalCastle(c); return; }
            var panel = NewPanel("castle", c.mine ? $"{c.label} (your castle)" : c.label, new Vector2(760, 360));
            PanelText(panel, $"Castle Lv.{Mathf.Max(1, c.level)} · {CounterPractice.Title(c.nation)}\nMight {c.might:N0}\nX:{Mathf.RoundToInt(c.x)} Y:{Mathf.RoundToInt(c.y)} · {KingdomMapMath.RingName(c.V)}" +
                      (c.mine ? "" : "\n\nRival castle actions unlock with PvP."), 80, 200, 26);
            PanelButton(panel, "Bookmark", () => _ = SaveBookmark(c.V, c.label), 28, 28, 230, UIKit.PanelLight);
            if (c.mine) PanelButton(panel, "Enter City", ToggleCityView, 276, 28, 240, HudPrimary);
            if (c.mine) PanelButton(panel, "Defense", () => _ = ShowDefense(), 534, 28, 198, UIKit.PanelLight).gameObject.name = "Defense";
        }

        // Troop picker with a live server preview of travel, gather time and load.
        public void ShowGatherPanel(MapTile tile)
        {
            SelectedTile = tile;
            var home = Map.Data != null && Map.Data.mine != null ? Map.Data.mine.troopsHome : new MarchTroops();
            PendingTroops = new MarchTroops
            {
                infantry = Mathf.Min(home.infantry, 5),
                ranged = Mathf.Min(home.ranged, 5),
                cavalry = Mathf.Min(home.cavalry, 5)
            };
            BuildGatherPanel();
        }

        private void BuildGatherPanel()
        {
            var tile = SelectedTile;
            var panel = NewPanel("gather", tile.IsMonster ? $"Hunt {tile.label} Lv.{tile.level}" : $"Send troops to {tile.label} Lv.{tile.level}", new Vector2(980, 760));
            var home = Map.Data != null && Map.Data.mine != null ? Map.Data.mine.troopsHome : new MarchTroops();
            string[] types = { "infantry", "ranged", "cavalry" };
            string[] names = { "Infantry", "Ranged", "Cavalry" };
            int[] have = { home.infantry, home.ranged, home.cavalry };
            int[] pick = { PendingTroops.infantry, PendingTroops.ranged, PendingTroops.cavalry };
            for (int i = 0; i < 3; i++)
            {
                float top = 90 + i * 106;
                PanelText(panel, $"{names[i]}  <b>{pick[i]}</b> / {have[i]}", top + 30, 50, 28);
                string type = types[i];
                AddStep(panel, "-10", () => AdjustTroop(type, -10), 460, top);
                AddStep(panel, "-1", () => AdjustTroop(type, -1), 580, top);
                AddStep(panel, "+1", () => AdjustTroop(type, 1), 700, top);
                AddStep(panel, "+10", () => AdjustTroop(type, 10), 820, top);
            }
            var preview = PanelText(panel, "Calculating route...", 424, 180, 24);
            preview.gameObject.name = "Preview";
            PanelButton(panel, "Max", SetMaxTroops, 28, 28, 180, UIKit.PanelLight).GetComponent<RectTransform>().sizeDelta = new Vector2(180, 96);
            var send = PanelButton(panel, tile.IsMonster ? "Attack" : "March", () => _ = SendMarch(), 228, 28, 300, tile.IsMonster ? new Color(0.5f, 0.16f, 0.12f) : (Color?)null);
            send.GetComponent<RectTransform>().sizeDelta = new Vector2(300, 96);
            send.gameObject.name = "SendButton";
            send.interactable = false;
            // Package 42: march overland or ride to a harbour and sail round the coast.
            var sea = PanelButton(panel, MarchBySea ? "By sea" : "By land", () => { MarchBySea = !MarchBySea; BuildGatherPanel(); }, 548, 28, 300, MarchBySea ? UIKit.ButtonColor : UIKit.PanelLight);
            sea.GetComponent<RectTransform>().sizeDelta = new Vector2(300, 96);
            sea.gameObject.name = "SeaToggle";
            _ = RefreshPreview(preview, send);
        }

        private void AddStep(RectTransform panel, string label, Action onClick, float x, float top)
        {
            var b = UIKit.Button(panel, label, onClick, UIKit.PanelLight, 22);
            var rt = b.GetComponent<RectTransform>();
            rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
            rt.pivot = new Vector2(0, 1);
            rt.anchoredPosition = new Vector2(x, -top);
            rt.sizeDelta = new Vector2(112, 96);
        }

        public void AdjustTroop(string type, int delta)
        {
            var home = Map.Data != null && Map.Data.mine != null ? Map.Data.mine.troopsHome : new MarchTroops();
            switch (type)
            {
                case "infantry": PendingTroops.infantry = Mathf.Clamp(PendingTroops.infantry + delta, 0, home.infantry); break;
                case "ranged": PendingTroops.ranged = Mathf.Clamp(PendingTroops.ranged + delta, 0, home.ranged); break;
                case "cavalry": PendingTroops.cavalry = Mathf.Clamp(PendingTroops.cavalry + delta, 0, home.cavalry); break;
            }
            BuildGatherPanel();
        }

        public void SetMaxTroops()
        {
            var home = Map.Data != null && Map.Data.mine != null ? Map.Data.mine.troopsHome : new MarchTroops();
            PendingTroops = new MarchTroops { infantry = home.infantry, ranged = home.ranged, cavalry = home.cavalry };
            BuildGatherPanel();
        }

        private async Task RefreshPreview(Text text, Button send)
        {
            int version = ++previewVersion;
            LastPreview = null;
            if (PendingTroops.Total <= 0)
            {
                text.text = "Choose at least one troop.";
                return;
            }
            try
            {
                var p = await Net.MarchPreviewAsync(SelectedTile.id, PendingTroops, MarchBySea);
                if (this == null || version != previewVersion || text == null) return;
                LastPreview = p;
                string res = p.resource == "food" ? "Food" : "Timber";
                if (p.IsHunt)
                {
                    var h = p.hunt;
                    string outcome = h.victory ? $"{UITheme.SuccessTag}<b>Victory</b></color>" : $"{UITheme.ErrorTag}<b>Defeat</b></color>";
                    string loot = h.victory ? $"Loot: {h.loot.gold} Gold, {h.loot.bronze_scrap} Bronze Scraps" + (h.forgeTokenGuaranteed ? ", <b>Forge Token (guaranteed)</b>" : $", Forge Token {h.forgeTokenChance}% chance") : "No loot.";
                    text.text = $"Your power <b>{h.power:N0}</b> vs {h.monsterPower:N0} → {outcome} · {h.woundedTotal} wounded (none die)\n{loot}\n" +
                                $"March {KingdomMapMath.FormatDuration(p.travelSec)} each way · free march slots: {p.slotsFree}" + RouteLine(p) +
                                (h.terrain != null && !string.IsNullOrEmpty(h.terrain.name) ? $"\nTerrain: {h.terrain.Summary()}" : "");
                    if (send != null) send.interactable = p.slotsFree > 0;
                    return;
                }
                text.text = $"Route {p.distance} units · march {KingdomMapMath.FormatDuration(p.travelSec)} each way · gather {KingdomMapMath.FormatDuration(p.gatherSec)}\n" +
                            $"Load: <b>{p.amount:N0} {res}</b> (carry {p.capacity:N0}, tile has {p.remaining:N0})\n" +
                            $"Back home in {KingdomMapMath.FormatDuration(p.totalSec)} · free march slots: {p.slotsFree}" + RouteLine(p);
                if (send != null) send.interactable = p.slotsFree > 0;
            }
            catch (Exception e)
            {
                if (this != null && version == previewVersion && text != null) text.text = CrownOfDynastiesClient.Describe(e);
            }
        }

        public bool MarchBySea { get; set; }

        // "land 4m 10s · sea 2m 05s" with the route notes (a broken bridge, a Guild harbour, monsoon winds).
        private static string RouteLine(MarchPreviewResponse p)
        {
            var r = p.routes;
            if (r == null || r.landSec <= 0) return "";
            string notes = r.notes != null && r.notes.Length > 0 ? " · " + string.Join(", ", r.notes) : "";
            return $"\n{UITheme.MutedTag}By land {KingdomMapMath.FormatDuration(r.landSec)} · by sea {KingdomMapMath.FormatDuration(r.seaSec)}{notes}</color>";
        }

        public async Task<bool> SendMarch()
        {
            var tile = SelectedTile;
            var troops = new MarchTroops { infantry = PendingTroops.infantry, ranged = PendingTroops.ranged, cavalry = PendingTroops.cavalry };
            string requestId = CrownOfDynastiesClient.NewRequestId(); // reused by CallWithRetryAsync on retries
            MarchResponse res = null;
            bool ok = await flow.Run(async () => { res = await Net.MarchDispatchAsync(tile.id, troops, requestId, MarchBySea); });
            if (!ok || this == null) return false;
            ClosePanel();
            Toast(tile.IsMonster ? $"{troops.Total} troops set out to hunt the {tile.label}." : $"{troops.Total} troops are marching to {tile.label}.");
            await Refresh();
            return true;
        }

        public async Task<bool> Recall(string marchId)
        {
            string requestId = CrownOfDynastiesClient.NewRequestId();
            bool ok = await flow.Run(async () => { await Net.MarchRecallAsync(marchId, requestId); });
            if (!ok || this == null) return false;
            Toast("March recalled. Troops are heading home.");
            await Refresh();
            return true;
        }

        private void FocusMarch(MapMarch m)
        {
            var pts = m.PathPoints();
            Vector2 p = KingdomMapMath.MarchPosition(pts, Map.ServerNow, m.departAt, m.arriveAt, m.gatherEndAt, m.returnStartAt, m.returnFromProgress, m.returnAt, m.recalled);
            Map.FocusOn(p);
        }

        // Radar: nearest free tiles of a kind, from the current view centre.
        public void ShowSearchPanel(string kind = "food", int minLevel = 1)
        {
            var panel = NewPanel("search", "Radar search", new Vector2(980, 760));
            PanelText(panel, "Find the nearest free tiles from the centre of the view.", 70, 40);
            void Filter(string label, string k, int lv, int i, bool on) =>
                PlaceLeft(PanelButton(panel, label, () => _ = Search(k, lv), 0, 0, 144, on ? UIKit.ButtonColor : UIKit.PanelLight), 120, 28 + i * 154, 144);
            Filter("Food", "food", minLevel, 0, kind == "food");
            Filter("Timber", "timber", minLevel, 1, kind == "timber");
            Filter("Monster", "monster", minLevel, 2, kind == "monster");
            Filter(kind == "monster" ? "Lv.1" : "Lv.1+", kind, 1, 3, minLevel == 1);
            Filter("Lv.3+", kind, 3, 4, minLevel == 3);
            Filter("Lv.5+", kind, 5, 5, minLevel == 5);
            if (LastSearch != null && LastSearch.kind == kind && LastSearch.minLevel == minLevel)
            {
                var results = LastSearch.results ?? new MapTile[0];
                if (results.Length == 0) PanelText(panel, kind == "monster" ? "No free monsters found nearby." : "No free tiles found nearby.", 200, 40);
                for (int i = 0; i < results.Length; i++)
                {
                    var t = results[i];
                    string what = t.IsMonster ? $"power {t.power:N0}" : $"{t.remaining:N0}";
                    var b = PanelButton(panel, $"{t.label} Lv.{t.level} · {what} · {t.distance} units · X:{Mathf.RoundToInt(t.x)} Y:{Mathf.RoundToInt(t.y)}", () => JumpToTile(t), 0, 0, 924, UIKit.PanelLight);
                    PlaceLeft(b, 240 + i * 60, 28, 924);
                }
            }
        }

        public async Task Search(string kind, int minLevel)
        {
            var focus = Map.Cam.Focus;
            MapSearchResponse res = null;
            // Monster levels are searched as a band (Lv.1 exactly, then 3-4, 5-6) so the starter hunt is easy to find.
            int maxLevel = kind == "monster" ? (minLevel <= 1 ? 1 : minLevel + 1) : 99;
            bool ok = await flow.Run(async () => { res = await Net.MapSearchAsync(kind, minLevel, focus.x, focus.y, maxLevel); });
            if (!ok || this == null) return;
            LastSearch = res;
            ShowSearchPanel(kind, minLevel);
        }

        public void JumpToTile(MapTile t)
        {
            ClosePanel();
            Map.FocusOn(t.V, Mathf.Max(Map.Cam.Zoom, 0.9f));
            _ = RefreshThenSelect(t.id);
        }

        private async Task RefreshThenSelect(string tileId)
        {
            await Refresh();
            if (this == null || Map.Data == null || Map.Data.tiles == null) return;
            foreach (var t in Map.Data.tiles) if (t.id == tileId) { ShowTilePanel(t); return; }
        }

        public void ShowBookmarks()
        {
            var panel = NewPanel("bookmarks", "Bookmarks", new Vector2(860, 700));
            var list = Map.Data != null ? Map.Data.bookmarks : null;
            PanelButton(panel, "Bookmark this spot", () => _ = SaveBookmark(Map.Cam.Focus, KingdomMapMath.RingName(Map.Cam.Focus)), 28, 28, 400, UIKit.ButtonColor);
            if (list == null || list.Length == 0)
            {
                PanelText(panel, "No bookmarks yet. Bookmark a tile, a castle or the centre of the view (up to 20).", 80, 80);
                return;
            }
            for (int i = 0; i < list.Length && i < 6; i++)
            {
                var b = list[i];
                var go = PanelButton(panel, $"{b.label} · X:{Mathf.RoundToInt(b.x)} Y:{Mathf.RoundToInt(b.y)}", () => { ClosePanel(); Map.FocusOn(b.V); }, 28, 560 - i * 82, 640, UIKit.PanelLight);
                go.GetComponentInChildren<Text>().fontSize = 22;
                PanelButton(panel, "Delete", () => _ = DeleteBookmark(b.id), 684, 560 - i * 82, 148, new Color(0.35f, 0.15f, 0.12f));
            }
            if (list.Length > 6) PanelText(panel, $"+{list.Length - 6} more", 640, 30, 20);
        }

        public async Task SaveBookmark(Vector2 at, string label)
        {
            BookmarksResponse res = null;
            bool ok = await flow.Run(async () => { res = await Net.BookmarkSaveAsync(Mathf.Round(at.x), Mathf.Round(at.y), label); });
            if (!ok || this == null) return;
            if (Map.Data != null) Map.Data.bookmarks = res.bookmarks;
            Toast($"Bookmarked {label} (X:{Mathf.RoundToInt(at.x)} Y:{Mathf.RoundToInt(at.y)}).");
            if (OpenPanel == "bookmarks") ShowBookmarks();
        }

        public async Task DeleteBookmark(string id)
        {
            BookmarksResponse res = null;
            bool ok = await flow.Run(async () => { res = await Net.BookmarkDeleteAsync(id); });
            if (!ok || this == null) return;
            if (Map.Data != null) Map.Data.bookmarks = res.bookmarks;
            ShowBookmarks();
        }

        public void ShowGoTo()
        {
            var panel = NewPanel("goto", "Go to coordinates", new Vector2(760, 360));
            PanelText(panel, "Type or paste coordinates, e.g. X:300 Y:300 or 450,612.", 70, 40);
            var input = UIKit.InputBox(panel, KingdomMapMath.FormatCoords(Map.Cam.Focus, MyRealm).Substring(KingdomMapMath.FormatCoords(Map.Cam.Focus, MyRealm).IndexOf(' ') + 1), "X:300 Y:300");
            UIKit.Anchor(input.GetComponent<RectTransform>(), new Vector2(0, 1), new Vector2(1, 1), new Vector2(28, -210), new Vector2(-28, -130));
            PanelButton(panel, "Go", () =>
            {
                if (KingdomMapMath.TryParseCoords(input.text, out var p)) GoTo(p);
                else Toast("Coordinates must be two numbers between 0 and 600.");
            }, 28, 28, 220);
            PanelButton(panel, "Paste", () => input.text = GUIUtility.systemCopyBuffer, 268, 28, 200, UIKit.PanelLight);
        }

        public void GoTo(Vector2 p)
        {
            ClosePanel();
            Map.FocusOn(p);
            nextPoll = 0f;
        }

        // ------------------------------------------------------------------ home pointer

        private GameObject mailBadge;
        private Text mailBadgeText;
        private RectTransform homePointer, homeArrow;
        private Text homeDistance;

        // A round castle button that sits at the screen edge in the direction of your own castle
        // whenever it is off screen. Tap it to fly home.
        private void BuildHomePointer()
        {
            homePointer = UIKit.Rect(hud, "HomePointer");
            homePointer.anchorMin = homePointer.anchorMax = new Vector2(0.5f, 0.5f);
            homePointer.sizeDelta = new Vector2(96, 96);
            homeArrow = UIKit.Rect(homePointer, "Arrow");
            homeArrow.anchorMin = homeArrow.anchorMax = new Vector2(0.5f, 0.5f);
            homeArrow.sizeDelta = new Vector2(150, 40);
            var tip = HudArt.IconImage(homeArrow, "arrow", new Vector2(-6, 0), 40, new Vector2(1f, 0.5f));
            tip.rectTransform.localRotation = Quaternion.Euler(0, 0, 90f);
            var face = homePointer.gameObject.AddComponent<Image>();
            face.sprite = NationRound;
            var button = homePointer.gameObject.AddComponent<Button>();
            button.onClick.AddListener(GoHome);
            HudArt.IconImage(homePointer, "house", new Vector2(0, 4), 54, new Vector2(0.5f, 0.5f));
            var plate = UIKit.Box(homePointer, "Distance", new Color(0.05f, 0.04f, 0.03f, 0.85f));
            plate.raycastTarget = false;
            UIKit.Place(plate.rectTransform, new Vector2(0, -66), new Vector2(150, 34));
            homeDistance = UIKit.Label(plate.transform, "", UITheme.BodySize, UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(homeDistance.rectTransform);
            homePointer.gameObject.SetActive(false);
        }

        private void UpdateHomePointer()
        {
            if (homePointer == null) return;
            var k = Net.CurrentKingdom;
            if (k == null || k.coords == null || IsCityVisible || !string.IsNullOrEmpty(OpenPanel)) { homePointer.gameObject.SetActive(false); return; }
            var home = new Vector2(k.coords.x, k.coords.y);
            Vector2 v = Map.Cam.MapToView(home);
            Vector2 half = Map.ViewSizePixels * 0.5f;
            bool onScreen = Mathf.Abs(v.x) < half.x - 80f && Mathf.Abs(v.y) < half.y - 80f;
            homePointer.gameObject.SetActive(!onScreen);
            if (onScreen) return;
            // Keep the pointer inside the free middle of the screen, clear of the HUD panels.
            float left = -half.x + 640f, right = half.x - 400f, bottom = -half.y + 430f, top = half.y - 420f;
            Vector2 c = new Vector2((left + right) * 0.5f, (bottom + top) * 0.5f);
            Vector2 d = v - c;
            float tx = d.x > 0 ? (right - c.x) / Mathf.Max(d.x, 0.001f) : d.x < 0 ? (left - c.x) / Mathf.Min(d.x, -0.001f) : float.MaxValue;
            float ty = d.y > 0 ? (top - c.y) / Mathf.Max(d.y, 0.001f) : d.y < 0 ? (bottom - c.y) / Mathf.Min(d.y, -0.001f) : float.MaxValue;
            float t = Mathf.Min(1f, Mathf.Min(tx, ty));
            homePointer.anchoredPosition = c + d * t;
            float angle = Mathf.Atan2(d.y, d.x) * Mathf.Rad2Deg;
            homeArrow.localRotation = Quaternion.Euler(0, 0, angle);
            homeArrow.anchoredPosition = Vector2.zero;
            float pulse = 1f + Mathf.Sin(Time.unscaledTime * 4f) * 0.04f;
            homePointer.localScale = Vector3.one * pulse;
            int dist = Mathf.RoundToInt(Vector2.Distance(Map.Cam.Focus, home));
            homeDistance.text = $"{Loc.T("Home")} · {dist}";
        }

        private int MyRealm => Net.CurrentKingdom != null && Net.CurrentKingdom.realm > 0 ? Net.CurrentKingdom.realm : 1;

        public void GoHome()
        {
            var k = Net.CurrentKingdom;
            if (k != null && k.coords != null) GoTo(new Vector2(k.coords.x, k.coords.y));
        }

        private void CopyCoords()
        {
            GUIUtility.systemCopyBuffer = KingdomMapMath.FormatCoords(Map.Cam.Focus, MyRealm);
            Toast($"Copied {KingdomMapMath.FormatCoords(Map.Cam.Focus, MyRealm)}. Paste it in Go to, or share it.");
        }

        // EN / ID: saved on this device; every open label switches at once.
        public void SwitchLanguage(string language)
        {
            Loc.SetLanguage(language);
            LocText.RelabelAll();
            RefreshHud();
            UpdateCityStatus();
        }

        // Authoritative ring overview; tap to jump to a Kingdom coordinate.
        public void ShowOverview()
        {
            var realmNo = Net.CurrentKingdom != null && Net.CurrentKingdom.realm > 0 ? Net.CurrentKingdom.realm : 1;
            var panel = NewPanel("overview", $"Kingdom {realmNo} — tap to jump", new Vector2(1000, 980));
            var lang = UIKit.Button(panel, "Language: " + Loc.NameOf(Loc.Language), () =>
            {
                SwitchLanguage(Loc.NextLanguage(Loc.Language));
                ShowOverview();
            }, HudButton, 24);
            lang.gameObject.name = "LanguageToggle";
            UIKit.Anchor(lang.GetComponent<RectTransform>(), new Vector2(0, 1), new Vector2(0, 1), new Vector2(28, -148), new Vector2(390, -52));
            var settings = UIKit.Button(panel, "Settings", () => flow.ShowSettings(), HudButton, 24);
            settings.gameObject.name = "SettingsOpen";
            UIKit.Anchor(settings.GetComponent<RectTransform>(), new Vector2(1, 1), new Vector2(1, 1), new Vector2(-268, -148), new Vector2(-28, -52));
            if (IsModerator)
            {
                var mod = UIKit.Button(panel, "Moderation", () => _ = ShowModeration(), HudButton, 24);
                mod.gameObject.name = "ModerationOpen";
                UIKit.Anchor(mod.GetComponent<RectTransform>(), new Vector2(0, 1), new Vector2(0, 1), new Vector2(400, -148), new Vector2(620, -52));
            }
            var art = UIKit.Box(panel, "KingdomOverview", KingdomMapView.Sea);
            UIKit.Place(art.rectTransform, new Vector2(0, -28), new Vector2(720, 720));
            var outer = UIKit.Dot(art.transform, "StarterLands", KingdomMapView.Starter, 691.2f);
            UIKit.Dot(outer.transform, "GuildZones", KingdomMapView.GuildZone, 432f);
            UIKit.Dot(outer.transform, "ImperialRing", KingdomMapView.Imperial, 216f);
            UIKit.Dot(outer.transform, "CentralWonder", UIKit.Gold, 36f);
            var btn = art.gameObject.AddComponent<Button>();
            btn.transition = Selectable.Transition.None;
            var rt = art.rectTransform;
            btn.onClick.AddListener(() =>
            {
                RectTransformUtility.ScreenPointToLocalPointInRectangle(rt, Input.mousePosition, null, out var local);
                Vector2 n = new Vector2(local.x / rt.rect.width + 0.5f, local.y / rt.rect.height + 0.5f);
                GoTo(new Vector2(n.x * KingdomMapMath.MapSize, n.y * KingdomMapMath.MapSize));
            });
            // where you are
            var k = Net.CurrentKingdom;
            if (k != null && k.coords != null)
            {
                var me = UIKit.Dot(art.transform, "You", UIKit.Gold, 26);
                me.rectTransform.anchoredPosition = new Vector2((k.coords.x / KingdomMapMath.MapSize - 0.5f) * 720f, (k.coords.y / KingdomMapMath.MapSize - 0.5f) * 720f);
                var view = UIKit.Dot(art.transform, "View", new Color(1, 1, 1, 0.5f), 18);
                view.rectTransform.anchoredPosition = new Vector2((Map.Cam.Focus.x / KingdomMapMath.MapSize - 0.5f) * 720f, (Map.Cam.Focus.y / KingdomMapMath.MapSize - 0.5f) * 720f);
            }
            var note = UIKit.Label(panel, "Gold dot: your castle. White dot: current view.", 24, UIKit.Muted);
            UIKit.Place(note.rectTransform, new Vector2(0, -430), new Vector2(900, 36));
        }

        public void ShowHeroes() => _ = ShowHeroesAsync();

        // Package 23: the hero page shows the full-body art, gear and the hero's lore. Lore chapters
        // open with the campaign: the first at once, the second after Campaign Chapter 1, the third
        // after Chapter 2.
        public string HeroPageId { get; private set; }
        private HeroDefinition[] heroDefs;
        private CampaignStageView[] heroStages;

        private async Task ShowHeroesAsync()
        {
            await RefreshArmory();
            if (this == null) return;
            try
            {
                if (heroDefs == null) heroDefs = (await Net.ListHeroesAsync()).heroes.ToArray();
                heroStages = (await Net.CampaignListAsync()).stages;
            }
            catch (Exception e) { Debug.LogWarning("[Kingdom] hero lore: " + CrownOfDynastiesClient.Describe(e)); }
            if (this == null) return;
            BuildHeroCollection();
        }

        private void BuildHeroesPanel()
        {
            var k = Net.CurrentKingdom;
            var panel = NewPanel("heroes", "Heroes", new Vector2(1180, 860));
            panel.anchoredPosition = new Vector2(120, 40);
            if (k == null || k.unlockedHeroes == null || k.unlockedHeroes.Count == 0) { PanelText(panel, "No heroes yet.", 80, 40); return; }
            if (HeroPageId == null || !k.unlockedHeroes.Exists(x => x.heroId == HeroPageId)) HeroPageId = k.unlockedHeroes[0].heroId;
            // One tab per hero.
            for (int i = 0; i < k.unlockedHeroes.Count && i < 4; i++)
            {
                string id = k.unlockedHeroes[i].heroId;
                var tab = UIKit.Button(panel, GameFlow.HeroName(id), () => { HeroPageId = id; BuildHeroesPanel(); }, id == HeroPageId ? UIKit.ButtonColor : UIKit.PanelLight, 20);
                tab.gameObject.name = "HeroTab_" + id;
                var trt = tab.GetComponent<RectTransform>();
                trt.anchorMin = trt.anchorMax = new Vector2(0, 1);
                trt.pivot = new Vector2(0, 1);
                trt.anchoredPosition = new Vector2(430 + i * 196, -92);
                trt.sizeDelta = new Vector2(186, 54);
            }
            var h = k.unlockedHeroes.Find(x => x.heroId == HeroPageId);
            HeroDefinition def = null;
            if (heroDefs != null) foreach (var d in heroDefs) if (d.id == h.heroId) def = d;

            // Full-body art in a framed alcove.
            var alcove = UIKit.Box(panel, "HeroArt", new Color(0.07f, 0.08f, 0.1f));
            UIKit.Anchor(alcove.rectTransform, new Vector2(0, 0), new Vector2(0, 1), new Vector2(24, 24), new Vector2(404, -86));
            HudArt.Dress(alcove, NationFrame);
            string art = h.heroId == "id_pattimura" ? "Art/hero-pattimura-full" : h.heroId == "my_parameswara" ? "Art/hero-parameswara-full" : null;
            if (art != null)
            {
                var window = UIKit.Rect(alcove.transform, "Window");
                UIKit.Stretch(window, 12, 12, 12, 12);
                window.gameObject.AddComponent<RectMask2D>();
                var pic = UIKit.Picture(window, art);
                UIKit.Stretch(pic.rectTransform);
                if (pic.texture != null)
                {
                    var fit = pic.gameObject.AddComponent<AspectRatioFitter>();
                    fit.aspectMode = AspectRatioFitter.AspectMode.EnvelopeParent;
                    fit.aspectRatio = pic.texture.width / (float)pic.texture.height;
                }
            }
            else
            {
                var mono = UIKit.Label(alcove.transform, GameFlow.HeroName(h.heroId).Substring(0, 1), 160, UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Stretch(mono.rectTransform);
            }

            // Stats and gear.
            var info = ArmoryHero(h.heroId);
            string worn = info != null && info.gear != null && info.gear.Length > 0 ? string.Join(", ", Array.ConvertAll(info.gear, RecipeName)) : "no gear";
            string title = def != null ? def.title : "";
            var head = UIKit.Label(panel, $"<size=36><b>{GameFlow.HeroName(h.heroId)}</b></size>\n{UITheme.GoldTag}{title}</color>", 22, UIKit.Parchment, TextAnchor.UpperLeft);
            UIKit.Anchor(head.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(430, -236), new Vector2(-28, -156));
            var stats = UIKit.Label(panel, $"Level {h.level}  ·  {h.stars} stars  ·  EXP {h.exp}\nGear: {worn}  ·  march attack +{(info != null ? info.attackPercent : 0)}%" +
                (def != null && !string.IsNullOrEmpty(def.quote) ? $"\n<i>{UITheme.MutedTag}\"{def.quote}\"</color></i>" : ""), 21, UIKit.Parchment, TextAnchor.UpperLeft);
            UIKit.Anchor(stats.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(430, -336), new Vector2(-28, -238));

            // Lore.
            var loreHead = UIKit.Label(panel, "<b>Hero Lore</b>", 26, UIKit.Gold, TextAnchor.MiddleLeft);
            UIKit.Anchor(loreHead.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(430, -380), new Vector2(-28, -342));
            bool ch1 = false, ch2 = false;
            if (heroStages != null)
            {
                ch1 = heroStages.Length > 0 && heroStages[0].firstClear;
                ch2 = heroStages.Length > 1 && Array.TrueForAll(heroStages, st => st.chapter != 2 || st.firstClear);
            }
            string[] lore = def != null && def.lore != null ? new[] { def.lore.chapter1, def.lore.chapter2, def.lore.chapter3 } : new string[] { null, null, null };
            bool[] open = { true, ch1, ch2 };
            string[] unlockHint = { "", "Clear Campaign Chapter 1 to read on.", "Finish Campaign Chapter 2 to read on." };
            string[] romans = { "I", "II", "III" };
            float top = 388;
            for (int i = 0; i < 3; i++)
            {
                var row = UIKit.Box(panel, "Lore_" + (i + 1), new Color(1, 1, 1, open[i] ? 0.08f : 0.03f));
                UIKit.Anchor(row.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(430, -top - 104), new Vector2(-28, -top));
                var num = UIKit.Label(row.transform, romans[i], 34, open[i] ? UIKit.Gold : UIKit.Muted, TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Anchor(num.rectTransform, Vector2.zero, new Vector2(0, 1), new Vector2(8, 0), new Vector2(68, 0));
                if (!open[i]) HudArt.IconImage(row.rectTransform, "lock", new Vector2(38, -36), 30, new Vector2(0, 0.5f));
                var body = UIKit.Label(row.transform, open[i] ? (lore[i] ?? "") : $"{UITheme.MutedTag}{unlockHint[i]}</color>", 20, UIKit.Parchment, TextAnchor.MiddleLeft);
                UIKit.Anchor(body.rectTransform, Vector2.zero, Vector2.one, new Vector2(80, 6), new Vector2(-16, -6));
                top += 112;
            }
            PanelButton(panel, "Roster", BuildHeroCollection, 24, 28, 330, UIKit.PanelLight);
            PanelButton(panel, "Open Bag / Forge", () => _ = ShowForge(), 430, 28, 330, UIKit.PanelLight);
        }

        // ------------------------------------------------------------------ Bag, Forge, Hospital (package 10)

        private ArmoryHero ArmoryHero(string heroId)
        {
            if (Armory == null || Armory.heroes == null) return null;
            foreach (var h in Armory.heroes) if (h.heroId == heroId) return h;
            return null;
        }

        private string RecipeName(string recipeId)
        {
            if (Armory != null && Armory.recipes != null) foreach (var r in Armory.recipes) if (r.id == recipeId) return r.name;
            return recipeId;
        }

        public async Task RefreshArmory()
        {
            try
            {
                var res = await Net.ArmoryAsync();
                if (this == null) return;
                Armory = res.armory;
                RefreshHud();
            }
            catch (Exception e)
            {
                if (this != null) Toast("Could not load the Bag: " + CrownOfDynastiesClient.Describe(e));
            }
        }

        public async Task ShowForge()
        {
            await RefreshArmory();
            if (this == null || Armory == null) return;
            BuildForgePanel();
        }

        public async Task<bool> Forge(string recipeId)
        {
            string requestId = CrownOfDynastiesClient.NewRequestId();
            ArmoryResponse res = null;
            bool ok = await flow.Run(async () => { res = await Net.ForgeCraftAsync(recipeId, requestId); });
            if (!ok || this == null) return false;
            Armory = res.armory;
            RefreshHud();
            BuildForgePanel();
            Toast($"Forged a {res.forged.name}. Equip it on your hero.");
            return true;
        }

        public async Task<bool> Equip(string uid, bool fromBag = false)
        {
            ArmoryResponse res = null;
            bool ok = await flow.Run(async () => { res = await Net.GearEquipAsync(uid, null); });
            if (!ok || this == null) return false;
            Armory = res.armory;
            RefreshHud();
            if (fromBag)
            {
                if (OpenPanel == "bag") await ShowBag();
            }
            else BuildForgePanel();
            var g = Array.Find(Armory.gear, x => x.uid == uid);
            Toast(g != null ? $"{g.heroName} now wears the {g.name}." : "Equipped.");
            return true;
        }

        public async Task<bool> Unequip(string uid, bool fromBag = false)
        {
            ArmoryResponse res = null;
            bool ok = await flow.Run(async () => { res = await Net.GearUnequipAsync(uid); });
            if (!ok || this == null) return false;
            Armory = res.armory;
            RefreshHud();
            if (fromBag)
            {
                if (OpenPanel == "bag") await ShowBag();
            }
            else BuildForgePanel();
            return true;
        }

        public async Task<bool> Heal()
        {
            string requestId = CrownOfDynastiesClient.NewRequestId();
            HealResponse res = null;
            bool ok = await flow.Run(async () => { res = await Net.HospitalHealAsync(requestId); });
            if (!ok || this == null) return false;
            Toast($"Healing {res.healing.troops.Total} troops for {res.cost.food} Food.");
            await RefreshArmory();
            if (this != null && OpenPanel == "forge") BuildForgePanel();
            if (this != null && OpenPanel == "cityHospital") BuildCityHospital();
            await Refresh();
            return true;
        }

        // ------------------------------------------------------------------ Troops, Mail, Reports (package 15)

        private static string Troop3(MarchTroops t) => t == null ? "0" : $"{t.Total}  {UITheme.MutedTag}({t.infantry} Inf · {t.ranged} Rng · {t.cavalry} Cav)</color>";

        public async Task ShowTroops()
        {
            try
            {
                var res = await Net.TroopStatusAsync();
                if (this == null) return;
                Troops = res.status;
                RefreshHud();
                BuildTroopsPanel();
            }
            catch (Exception e)
            {
                if (this != null) Toast("Could not load troops: " + CrownOfDynastiesClient.Describe(e));
            }
        }

        private void BuildTroopsPanel()
        {
            var st = Troops;
            var panel = NewPanel("troops", $"Troops · {st.totalCount} in total", new Vector2(1040, 860));
            panel.anchoredPosition = new Vector2(130, 60);
            long now = (long)Map.ServerNow;
            var sb = new System.Text.StringBuilder();
            sb.Append($"<b>At home</b>  {Troop3(st.home)}\n");
            sb.Append($"<b>Marching</b>  {Troop3(st.marching)}\n");
            if (st.marches != null)
                foreach (var m in st.marches)
                    sb.Append($"   · {(m.kind == "hunt" ? "Hunt" : "Gather")} {m.label}: {m.troops.Total} troops, {m.phase}, home in {KingdomMapMath.FormatDuration(Math.Max(0, m.returnAt - now))}\n");
            if (st.training != null && st.training.Total > 0)
                sb.Append($"<b>Training</b>  {Troop3(st.training)}, ready in {KingdomMapMath.FormatDuration(Math.Max(0, st.trainingFinishAt - now))}\n");
            var h = st.hospital;
            sb.Append($"\n<b>Hospital</b>  {h.used}/{h.capacity} beds\n");
            sb.Append($"   · Wounded: {Troop3(st.wounded)}\n");
            if (st.healing != null && st.healing.Active && st.healing.finishAt > now)
                sb.Append($"   · Healing: {st.healing.troops.Total}, done in {KingdomMapMath.FormatDuration(st.healing.finishAt - now)}\n");
            var q = st.overflowQueue ?? new OverflowInfo[0];
            if (q.Length > 0)
            {
                sb.Append($"\n<b>Starter recovery queue</b>  {st.overflow.Total} troops with no Hospital bed, coming home free, in order:\n");
                for (int i = 0; i < q.Length && i < 4; i++)
                    sb.Append($"   {i + 1}. {q[i].count} troops ({q[i].source}): home in {KingdomMapMath.FormatDuration(Math.Max(0, q[i].readyAt - now))}\n");
            }
            var p = st.protection;
            sb.Append("\n<b>Protection</b>  ");
            if (p != null && p.@protected) sb.Append($"{p.name}, {KingdomMapMath.FormatDuration(p.until - now)} left");
            else sb.Append($"{UITheme.ErrorTag}None</color>");
            if (p != null && p.starter) sb.Append($"\n{UITheme.MutedTag}Beginner protection ends early at Castle level {p.beginnerEndsAtCastle}. While it lasts, wounded troops beyond Hospital space are never lost.</color>");
            else sb.Append($"\n{UITheme.MutedTag}Wounded troops beyond Hospital space are lost. Upgrade the Hospital for more beds.</color>");
            var body = PanelText(panel, sb.ToString(), 76, 660, 21);
            body.horizontalOverflow = HorizontalWrapMode.Wrap;
            bool canHeal = st.wounded != null && st.wounded.Total > 0 && !(st.healing != null && st.healing.finishAt > now);
            var heal = PanelButton(panel, canHeal ? $"Heal ({h.healCost.food} Food)" : "Heal", () => _ = HealFromTroops(), 28, 28, 330, canHeal ? UIKit.ButtonColor : UIKit.PanelLight);
            heal.interactable = canHeal;
            PanelButton(panel, "Reports", () => _ = ShowMail("report"), 378, 28, 220, UIKit.PanelLight);
        }

        private async Task HealFromTroops()
        {
            if (await Heal() && this != null) await ShowTroops();
        }

        private async Task LoadMailCount()
        {
            try
            {
                var res = await Net.MailListAsync();
                if (this == null) return;
                Mail = res;
                RefreshHud();
            }
            catch (Exception) { /* the count is a hint; the Mail button still opens the mailbox */ }
        }

        public async Task ShowMail(string tab)
        {
            try
            {
                var res = await Net.MailListAsync();
                if (this == null) return;
                Mail = res;
                MailTab = tab;
                RefreshHud();
                BuildMailPanel();
            }
            catch (Exception e)
            {
                if (this != null) Toast("Could not open Mail: " + CrownOfDynastiesClient.Describe(e));
            }
        }

        private void BuildMailPanel()
        {
            var panel = NewPanel("mail", "Mail", new Vector2(1040, 860));
            panel.anchoredPosition = new Vector2(130, 60);
            string[] tabs = { "system", "report", "guild" };
            string[] names = { "System", "Reports", "Guild" };
            for (int i = 0; i < tabs.Length; i++)
            {
                int unread = 0;
                if (Mail.mail != null) foreach (var m in Mail.mail) if (m.category == tabs[i] && !m.read) unread++;
                string t = tabs[i];
                var b = UIKit.Button(panel, unread > 0 ? $"{names[i]} ({unread})" : names[i], () => { MailTab = t; BuildMailPanel(); }, MailTab == t ? UIKit.ButtonColor : UIKit.PanelLight, 21);
                b.gameObject.name = "MailTab_" + t;
                var rt = b.GetComponent<RectTransform>();
                rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
                rt.pivot = new Vector2(0, 1);
                rt.anchoredPosition = new Vector2(250 + i * 186, -44);
                rt.sizeDelta = new Vector2(176, 40);
            }
            if (MailTab == "guild" && !Mail.guildMailEnabled)
            {
                PanelText(panel, Mail.guildMailNote, 100, 60, 22).color = UIKit.Muted;
                return;
            }
            var list = new List<MailItem>();
            if (Mail.mail != null) foreach (var m in Mail.mail) if (m.category == MailTab) list.Add(m);
            if (list.Count == 0) { PanelText(panel, "No mail here.", 100, 40, 22).color = UIKit.Muted; return; }
            if (MailTab == "guild" && Net.CurrentObjective?.id == "first_rally_report")
            {
                string reportId = Net.CurrentKingdom?.ftue?.firstRallyMailId;
                int firstReport = list.FindIndex(m => m.id == reportId);
                if (firstReport > 0)
                {
                    var report = list[firstReport];
                    list.RemoveAt(firstReport);
                    list.Insert(0, report);
                }
            }
            float top = 92;
            for (int i = 0; i < list.Count && i < 7; i++)
            {
                var m = list[i];
                string title = m.read ? m.title : $"{UITheme.GoldTag}● </color>{m.title}";
                string extra = m.hasRewards ? (m.claimed ? $"  {UITheme.MutedTag}Claimed: {m.rewardsText}</color>" : $"  {UITheme.GoldTag}Rewards: {m.rewardsText}</color>") : "";
                var row = PanelText(panel, $"<b>{title}</b>  {UITheme.MutedTag}{Ago(m.at)}</color>\n{UITheme.MutedTag}{Loc.Raw(m.body)}</color>{extra}", top, 84, 18);
                row.rectTransform.offsetMax = new Vector2(-210, row.rectTransform.offsetMax.y);
                row.horizontalOverflow = HorizontalWrapMode.Wrap;
                row.verticalOverflow = VerticalWrapMode.Truncate;
                var item = m;
                Button act;
                if (m.CanClaim) act = UIKit.Button(panel, "Claim", () => _ = ClaimMail(item.id, false), UIKit.ButtonColor, 20);
                else if (!string.IsNullOrEmpty(m.reportId)) act = UIKit.Button(panel, "View", () => _ = ShowReport(item.reportId, null), UIKit.PanelLight, 20);
                else act = UIKit.Button(panel, m.read ? "Delete" : "Mark read", () => _ = (item.read ? DeleteMail(item.id) : MarkRead(item.id)), UIKit.PanelLight, 20);
                act.gameObject.name = "MailAct_" + m.id;
                PlaceRight(act, top, 28, 170);
                top += 92;
            }
            if (list.Count > 7) PanelText(panel, $"+{list.Count - 7} older", top, 30, 19).color = UIKit.Muted;
            if (Mail.unclaimed > 1) PanelButton(panel, $"Claim all ({Mail.unclaimed})", () => _ = ClaimMail(null, true), 28, 28, 300);
            PanelButton(panel, "Mark all read", () => _ = MarkRead(null), Mail.unclaimed > 1 ? 348 : 28, 28, 260, UIKit.PanelLight);
        }

        private static string Ago(long at)
        {
            long d = Math.Max(0, DateTimeOffset.UtcNow.ToUnixTimeSeconds() - at);
            if (d < 60) return "just now";
            if (d < 3600) return $"{d / 60}m ago";
            if (d < 86400) return $"{d / 3600}h ago";
            return $"{d / 86400}d ago";
        }

        public async Task<bool> ClaimMail(string mailId, bool all)
        {
            string requestId = CrownOfDynastiesClient.NewRequestId(); // reused on automatic retries
            MailResponse res;
            try { res = await Net.MailClaimAsync(mailId, all, requestId); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Mail = res;
            RefreshHud();
            BuildMailPanel();
            Toast($"Claimed: {res.rewardsText}");
            return true;
        }

        private async Task MarkRead(string mailId)
        {
            try { Mail = await Net.MailReadAsync(mailId, mailId == null); }
            catch (Exception e) { if (this != null) Toast(CrownOfDynastiesClient.Describe(e)); return; }
            if (this == null) return;
            RefreshHud();
            BuildMailPanel();
        }

        private async Task DeleteMail(string mailId)
        {
            try { Mail = await Net.MailDeleteAsync(mailId); }
            catch (Exception e) { if (this != null) Toast(CrownOfDynastiesClient.Describe(e)); return; }
            if (this == null) return;
            RefreshHud();
            BuildMailPanel();
        }

        // ownerId null = my own report (full detail); another player's id = their shared, viewer-safe report.
        public async Task ShowReport(string reportId, string ownerId)
        {
            ReportInfo r;
            try { r = await Net.ReportViewAsync(reportId, ownerId); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return;
            }
            if (this == null) return;
            LastReport = r;
            BuildReportPanel(r);
            // Opening a report marks its mail read.
            if (r.viewer == "owner" && Mail != null && Mail.mail != null)
                foreach (var m in Mail.mail) if (m.reportId == r.id && !m.read) { _ = MarkReadQuiet(m.id); break; }
        }

        private async Task MarkReadQuiet(string mailId)
        {
            try { Mail = await Net.MailReadAsync(mailId, false); if (this != null) RefreshHud(); } catch (Exception) { }
        }

        private void BuildReportPanel(ReportInfo r)
        {
            var panel = NewPanel("report", r.title, new Vector2(960, 760));
            panel.anchoredPosition = new Vector2(130, 40);
            var sb = new System.Text.StringBuilder();
            sb.Append($"{UITheme.MutedTag}{r.ownerCastle} · {Ago(r.at)}{(r.redacted ? " · shared report (troop details hidden)" : "")}</color>\n\n");
            if (r.type == "scout")
            {
                sb.Append($"{r.tileLabel} Lv.{r.level}\n");
                if (r.monsterPower > 0) sb.Append($"Monster power {r.monsterPower:N0}\n");
                if (!r.redacted)
                {
                    if (r.monsterPower > 0) sb.Append($"Your power with troops at home: {r.yourPower:N0}\n");
                    else sb.Append($"{r.remaining:N0} left · {(r.occupied ? "being gathered" : "free")}\n");
                    sb.Append($"\n<b>{r.verdict}</b>");
                }
            }
            else if (r.type == "combat")
            {
                string foe = r.tileLabel.Contains("Lv.") ? r.tileLabel : $"{r.tileLabel} Lv.{r.level}";
                sb.Append($"<b>{(r.victory ? "Victory" : "Defeat")}</b> against {foe}\n");
                if (!r.redacted)
                {
                    sb.Append($"Your power {r.power:N0} vs monster {r.monsterPower:N0}" + (string.IsNullOrEmpty(r.heroId) ? "" : $" · led by {GameFlow.HeroName(r.heroId)}") + "\n");
                    sb.Append($"Troops sent: {Troop3(r.troops)}\n");
                    sb.Append($"Wounded: {Troop3(r.woundedTroops)}\n");
                    sb.Append($"   · to Hospital {r.toHospital}");
                    if (r.toOverflow > 0) sb.Append($" · to starter recovery queue {r.toOverflow}");
                    if (r.lost > 0) sb.Append($" · {UITheme.ErrorTag}lost {r.lost}</color>");
                    sb.Append("\n");
                    if (r.victory && r.loot != null) sb.Append($"Loot: {r.loot.gold} Gold, {r.loot.bronze_scrap} Bronze Scrap{(r.loot.forge_token > 0 ? ", 1 Forge Token" : "")}\n");
                    if (r.recalled) sb.Append("Recalled before the fight.\n");
                }
            }
            else
            {
                sb.Append($"{(r.recalled ? "Recalled from" : "Gathered at")} {r.tileLabel}\n");
                if (!r.redacted) sb.Append($"Brought home {r.amount:N0} {r.resource} with {Troop3(r.troops)}\n");
            }
            var t = PanelText(panel, sb.ToString(), 80, 520, 22);
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            if (r.viewer == "owner" && r.type != "gather")
            {
                var share = PanelButton(panel, r.shared ? "Shared" : "Share", () => _ = ShareReport(r.id), 28, 28, 220, r.shared ? UIKit.PanelLight : UIKit.ButtonColor);
                share.interactable = !r.shared;
                share.gameObject.name = "ShareReport";
            }
            PanelButton(panel, "Back to Mail", () => _ = ShowMail("report"), r.viewer == "owner" && r.type != "gather" ? 268 : 28, 28, 260, UIKit.PanelLight);
            if (r.viewer == "owner" && r.type == "combat" && !r.recalled)
                PanelButton(panel, "Explain & replay", () => _ = ShowExplain(r.id), 548, 28, 300, UIKit.ButtonColor).gameObject.name = "Explain";
        }

        public async Task<bool> ShareReport(string reportId)
        {
            try { await Net.ReportShareAsync(reportId); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            await ShowReport(reportId, null);
            if (this != null) Toast("Report shared. Others see the outcome without your troop details.");
            return true;
        }

        public async Task<bool> Scout(MapTile tile)
        {
            string requestId = CrownOfDynastiesClient.NewRequestId();
            ReportResponse res;
            try { res = await Net.ScoutTileAsync(tile.id, requestId); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            LastReport = res.report;
            RefreshHud();
            BuildReportPanel(res.report);
            Toast(res.report.verdict);
            _ = LoadMailCount();
            return true;
        }

        // ------------------------------------------------------------------ Timers (package 19)

        public TimerBreakdown Timers { get; private set; }

        public async Task ShowTimers()
        {
            try
            {
                var res = await Net.TimerBreakdownAsync();
                if (this == null) return;
                Timers = res.timers;
                RefreshHud();
                BuildTimersPanel();
            }
            catch (Exception e)
            {
                if (this != null) Toast("Could not load timers: " + CrownOfDynastiesClient.Describe(e));
            }
        }

        private static string Secs(long s) => KingdomMapMath.FormatDuration(Math.Max(0, s));

        // "Base 10s · Construction talent Lv.5 -15% · = 8s"
        private static string BreakdownLine(TimerPreview p)
        {
            var sb = new System.Text.StringBuilder();
            sb.Append($"Base {Secs(p.@base)}");
            if (p.reductions != null)
                foreach (var r in p.reductions) sb.Append($" · {UITheme.SuccessTag}{r.label} -{r.percent}%</color>");
            if (p.capped) sb.Append(" (capped)");
            if (p.reductions == null || p.reductions.Length == 0) sb.Append($" · {UITheme.MutedTag}no reductions yet</color>");
            sb.Append($" → <b>{Secs(p.reducedSeconds)}</b>");
            return sb.ToString();
        }

        private void BuildTimersPanel()
        {
            var t = Timers;
            var panel = NewPanel("timers", "Timers", new Vector2(1100, 880));
            panel.anchoredPosition = new Vector2(110, 60);
            var note = PanelText(panel, $"Speedups in the Bag: {t.speedups.count} (each {Secs(t.speedups.seconds)}). Reductions are fixed when a queue starts.", 66, 30, 19);
            note.color = UIKit.Muted;
            long now = (long)Map.ServerNow;
            float top = 104;
            foreach (var q in t.queues)
            {
                var head = PanelText(panel, $"<b>{q.name}</b>  {UITheme.MutedTag}{(q.status == "locked" ? "locked" : q.status == "running" ? "running" : "idle")} · shortcuts: {q.shortcuts}</color>", top, 30, 22);
                head.color = UIKit.Gold;
                top += 32;
                if (q.status == "locked")
                {
                    var l = PanelText(panel, $"{UITheme.ErrorTag}{q.lockedReason}</color>", top, 28, 19);
                    top += 34;
                    continue;
                }
                int shown = 0;
                if (q.running != null)
                    foreach (var r in q.running)
                    {
                        if (shown >= 2) break;
                        long left = Math.Max(0, r.finishAt - now);
                        var sb = new System.Text.StringBuilder();
                        sb.Append($"{r.label}: <b>{(left > 0 ? Secs(left) + " left" : "ready")}</b>");
                        if (r.snapshot && r.@base > 0) sb.Append($"\n   {BreakdownLine(r)}");
                        if (r.shortcuts != null && r.shortcuts.Length > 0)
                        {
                            sb.Append("\n   Shortcuts:");
                            foreach (var s in r.shortcuts) sb.Append($" {UITheme.GoldTag}{s.label} -{Secs(s.seconds)}</color>");
                        }
                        else if (!string.IsNullOrEmpty(r.note)) sb.Append($"\n   {UITheme.MutedTag}{r.note}</color>");
                        var row = PanelText(panel, sb.ToString(), top, 76, 18);
                        row.rectTransform.offsetMax = new Vector2(-220, row.rectTransform.offsetMax.y);
                        row.horizontalOverflow = HorizontalWrapMode.Wrap;
                        row.verticalOverflow = VerticalWrapMode.Truncate;
                        if (!string.IsNullOrEmpty(r.target) && left > 0)
                        {
                            var target = r.target;
                            bool can = t.speedups.count > 0;
                            var b = UIKit.Button(panel, "Speed up", () => _ = SpeedUp(target), can ? UIKit.ButtonColor : UIKit.PanelLight, 20);
                            b.gameObject.name = "SpeedUp_" + target;
                            b.interactable = can;
                            PlaceRight(b, top, 28, 170);
                        }
                        top += 78;
                        shown++;
                    }
                if (q.preview != null && q.preview.@base > 0)
                {
                    var pv = PanelText(panel, $"{UITheme.MutedTag}Next: {q.preview.label}</color>  {BreakdownLine(q.preview)}", top, 30, 18);
                    pv.horizontalOverflow = HorizontalWrapMode.Wrap;
                    top += 36;
                }
                top += 6;
            }
        }

        public async Task<bool> SpeedUp(string target)
        {
            string requestId = CrownOfDynastiesClient.NewRequestId(); // reused on automatic retries
            InventoryResponse res;
            try { res = await Net.ItemUseAsync("item_speedup_15m", 1, null, requestId, target); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Inventory = res.inventory;
            await ShowTimers();
            if (this != null) Toast(res.used.effect);
            return true;
        }

        // ------------------------------------------------------------------ Battle Planner (package 17)

        public BattlePlan Plan { get; private set; }
        public BattleExplain Explain { get; private set; }
        public BattleReplay Replay { get; private set; }
        private MarchTroops replayMix;
        private const int MixStep = 5;

        private static readonly string[] MixTypes = { "infantry", "ranged", "cavalry" };
        private static readonly string[] MixNames = { "Infantry", "Ranged", "Cavalry" };

        private static int MixGet(MarchTroops t, string type) => type == "infantry" ? t.infantry : type == "ranged" ? t.ranged : t.cavalry;

        private static MarchTroops MixWith(MarchTroops t, string type, int value)
        {
            var c = new MarchTroops { infantry = t.infantry, ranged = t.ranged, cavalry = t.cavalry };
            value = Mathf.Max(0, value);
            if (type == "infantry") c.infantry = value; else if (type == "ranged") c.ranged = value; else c.cavalry = value;
            return c;
        }

        // presetId set: apply that preset; troops set: that mix; neither: every troop at home.
        public async Task<bool> ShowPlanner(string tileId, MarchTroops troops = null, string presetId = null, string scoutReportId = null, string scoutOwnerId = null)
        {
            BattlePlanResponse res;
            try { res = await Net.BattlePlanAsync(tileId, troops, presetId, scoutReportId, scoutOwnerId); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Plan = res.plan;
            BuildPlannerPanel();
            return true;
        }

        private static string Lines(string[] lines, string bullet, string color)
        {
            if (lines == null || lines.Length == 0) return "";
            var sb = new System.Text.StringBuilder();
            foreach (var l in lines) sb.Append($"<color={color}>{bullet}</color>{l}\n");
            return sb.ToString();
        }

        private static string Unavailable(PlanUnavailable[] list)
        {
            if (list == null || list.Length == 0) return "";
            var sb = new System.Text.StringBuilder();
            foreach (var u in list) sb.Append($"{UITheme.ErrorTag}⚠ {u.name}: wanted {u.wanted}, {u.available} at home ({u.reason})</color>\n");
            return sb.ToString();
        }

        private void MixEditor(RectTransform panel, MarchTroops mix, MarchTroops home, float top, Action<MarchTroops> changed)
        {
            for (int i = 0; i < MixTypes.Length; i++)
            {
                string type = MixTypes[i];
                int v = MixGet(mix, type);
                string homeText = home != null ? $" / {MixGet(home, type)} home" : "";
                var label = PanelText(panel, $"{MixNames[i]} <b>{v}</b>{homeText}", top + i * 56, 50, 21);
                label.rectTransform.offsetMax = new Vector2(-760, label.rectTransform.offsetMax.y);
                var minus = UIKit.Button(panel, $"-{MixStep}", () => changed(MixWith(mix, type, v - MixStep)), UIKit.PanelLight, 20);
                minus.gameObject.name = $"Mix_{type}_minus";
                PlaceLeft(minus, top + i * 56, 300, 80);
                var plus = UIKit.Button(panel, $"+{MixStep}", () => changed(MixWith(mix, type, v + MixStep)), UIKit.PanelLight, 20);
                plus.gameObject.name = $"Mix_{type}_plus";
                PlaceLeft(plus, top + i * 56, 390, 80);
            }
        }

        private static void PlaceLeft(Button b, float top, float left, float width)
        {
            var rt = b.GetComponent<RectTransform>();
            rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
            rt.pivot = new Vector2(0, 1);
            rt.anchoredPosition = new Vector2(left, -top);
            rt.sizeDelta = new Vector2(width, 46);
        }

        private void BuildPlannerPanel()
        {
            var p = Plan;
            var panel = NewPanel("planner", $"Battle Planner · {p.target.label} Lv.{p.target.level}", new Vector2(1180, 900));
            panel.anchoredPosition = new Vector2(80, 50);
            // Presets.
            float x = 28;
            if (p.presets != null)
                foreach (var ps in p.presets)
                {
                    var id = ps.id;
                    bool active = p.preset != null && p.preset.id == id;
                    var b = UIKit.Button(panel, ps.name, () => _ = ShowPlanner(p.target.tileId, null, id), active ? UIKit.ButtonColor : UIKit.PanelLight, 19);
                    b.gameObject.name = "Preset_" + id;
                    PlaceLeft(b, 74, x, 200);
                    x += 210;
                }
            if (p.presets == null || p.presets.Length < 4)
            {
                var save = UIKit.Button(panel, "Save mix", () => _ = SavePreset($"Mix {(p.presets != null ? p.presets.Length : 0) + 1}", p.applied), UIKit.PanelLight, 19);
                save.gameObject.name = "SavePreset";
                PlaceLeft(save, 74, x, 160);
            }
            // Mix.
            MixEditor(panel, p.applied, p.home, 136, mix => _ = ShowPlanner(p.target.tileId, mix));
            // Prediction, flags, intel.
            var pr = p.prediction;
            string outcome = p.applied.Total == 0 ? "No troops chosen." :
                $"<b>{(pr.victory ? $"{UITheme.SuccessTag}Victory</color>" : $"{UITheme.ErrorTag}Defeat</color>")}</b>  power {pr.power:N0} vs {pr.monsterPower:N0} (ratio {pr.ratio:0.00}) · {pr.woundedTotal} wounded ({pr.woundPercent}%)";
            string intelColor = p.intel.status == "fresh" ? "#8fd18f" : p.intel.status == "none" ? "#a9b3a6" : "#f0c75e";
            string intel = $"<color={intelColor}>Scout intel: {p.intel.status}</color> · {p.intel.note}" + (string.IsNullOrEmpty(p.intel.verdict) ? "" : $" {UITheme.MutedTag}{p.intel.verdict}</color>");
            var right = PanelText(panel, $"{outcome}\n{Unavailable(p.unavailable)}{intel}", 136, 170, 20);
            right.rectTransform.offsetMin = new Vector2(500, right.rectTransform.offsetMin.y);
            right.horizontalOverflow = HorizontalWrapMode.Wrap;
            var body = PanelText(panel, "<b>Why</b>\n" + Lines(p.explanation, "· ", "#a9b3a6") + "\n<b>Tips</b>\n" + Lines(p.hints, "» ", "#f0c75e"), 320, 440, 19);
            body.horizontalOverflow = HorizontalWrapMode.Wrap;
            var send = PanelButton(panel, $"Send hunt ({p.applied.Total})", () => _ = SendPlanned(), 28, 28, 320, new Color(0.5f, 0.16f, 0.12f));
            send.interactable = p.applied.Total > 0 && p.target.alive;
            send.gameObject.name = "SendPlanned";
        }

        public async Task<bool> SavePreset(string name, MarchTroops troops)
        {
            try { await Net.PresetSaveAsync(null, name, troops); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Toast($"Preset \"{name}\" saved.");
            if (Plan != null) await ShowPlanner(Plan.target.tileId, Plan.applied);
            return true;
        }

        public async Task<bool> SendPlanned()
        {
            var tile = Map.Data != null && Map.Data.tiles != null ? Array.Find(Map.Data.tiles, t => t.id == Plan.target.tileId) : null;
            SelectedTile = tile ?? new MapTile { id = Plan.target.tileId, label = Plan.target.label, level = Plan.target.level, kind = "monster", x = Plan.target.x, y = Plan.target.y };
            PendingTroops = new MarchTroops { infantry = Plan.applied.infantry, ranged = Plan.applied.ranged, cavalry = Plan.applied.cavalry };
            return await SendMarch();
        }

        // Explain a past fight from its recorded factors, then replay it with other mixes.
        public async Task<bool> ShowExplain(string reportId)
        {
            BattleExplainResponse res;
            try { res = await Net.BattleExplainAsync(reportId); }
            catch (Exception e)
            {
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            Explain = res.explain;
            Replay = null;
            replayMix = Explain.factors.troops;
            BuildExplainPanel();
            return true;
        }

        public async Task<bool> ReplayWith(MarchTroops mix)
        {
            replayMix = mix;
            BattleReplayResponse res;
            try { res = await Net.BattleReplayAsync(Explain.reportId, mix); }
            catch (Exception e)
            {
                if (this != null) { Toast(CrownOfDynastiesClient.Describe(e)); BuildExplainPanel(); }
                return false;
            }
            if (this == null) return false;
            Replay = res.replay;
            BuildExplainPanel();
            return true;
        }

        private void BuildExplainPanel()
        {
            var ex = Explain;
            var panel = NewPanel("explain", $"Battle explained · {ex.title}", new Vector2(1180, 900));
            panel.anchoredPosition = new Vector2(80, 50);
            var why = PanelText(panel, Lines(ex.lines, "· ", "#a9b3a6") + Lines(ex.hints, "» ", "#f0c75e"), 72, 300, 19);
            why.horizontalOverflow = HorizontalWrapMode.Wrap;
            PanelText(panel, $"<b>Replay with a different mix</b> {UITheme.MutedTag}(same monster, hero and gear as the fight)</color>", 380, 30, 21).color = UIKit.Gold;
            MixEditor(panel, replayMix, null, 420, mix => _ = ReplayWith(mix));
            if (Replay != null)
            {
                var r = Replay;
                string text = $"<b>{r.outcome}</b>\nPower {r.original.power:N0} → {r.replay.power:N0} ({(r.powerChange >= 0 ? "+" : "")}{r.powerChange}) · wounded {r.original.woundedTotal} → {r.replay.woundedTotal}\n{Unavailable(r.unavailableNow)}";
                var res = PanelText(panel, text, 420, 170, 20);
                res.rectTransform.offsetMin = new Vector2(500, res.rectTransform.offsetMin.y);
                res.horizontalOverflow = HorizontalWrapMode.Wrap;
            }
            PanelButton(panel, "Back to report", () => _ = ShowReport(ex.reportId, null), 28, 28, 300, UIKit.PanelLight);
        }

        // ------------------------------------------------------------------ Bag (package 11)

        public async Task ShowBag()
        {
            try
            {
                var res = await Net.InventoryAsync();
                if (this == null) return;
                Inventory = res.inventory;
                RefreshHud();
                BuildBagPanel();
            }
            catch (Exception e)
            {
                if (this != null) Toast("Could not open the Bag: " + CrownOfDynastiesClient.Describe(e));
            }
        }

        private void BuildBagPanel() => BuildBagCollection();

        private static void PlaceRight(Button b, float top, float right, float width)
        {
            var rt = b.GetComponent<RectTransform>();
            rt.anchorMin = rt.anchorMax = new Vector2(1, 1);
            rt.pivot = new Vector2(1, 1);
            rt.anchoredPosition = new Vector2(-right, -top - 4);
            rt.sizeDelta = new Vector2(width, 52);
        }

        // Unusable items still answer the tap with their reason (failed-use feedback).
        private async Task OnUse(InventoryItem item)
        {
            if (!item.usable) { Toast(item.reason); return; }
            if (item.needsMarch) { ShowRecallPicker(); return; }
            if (item.id == "item_dynasty_charter") { ShowCharterPicker(); return; }
            if (item.id == "item_rebirth_scroll") { _ = ShowRebirthPicker(); return; }
            if (item.id == "item_signal_flare") { ShowFlarePicker(); return; }
            if (item.id == "item_tactical_retrain_scroll") { ShowRetrainPicker(); return; }
            if (item.id == "item_bounty_warrant") { _ = ShowBountyPicker(); return; }
            if (item.id == "item_chameleon_banner") { ShowChameleonPicker(); return; }
            if (item.id == "item_tailor_token" || item.id == "item_forge_voucher") { _ = ShowChoicePicker(item.id); return; }
            await UseItem(item.id, 1, null);
        }

        public void ShowRecallPicker()
        {
            var panel = NewPanel("recall_pick", "March Recall — which march?", new Vector2(860, 560));
            var list = Inventory != null ? Inventory.marches : null;
            if (list == null || list.Length == 0) { PanelText(panel, "You have no marches out.", 80, 40); return; }
            for (int i = 0; i < list.Length && i < 3; i++)
            {
                var m = list[i];
                string what = m.kind == "hunt" ? "Hunt" : "Gather";
                PanelButton(panel, $"{what} · {m.label} · {m.phase}", () => _ = UseItem("item_march_recall", 1, m.id), 28, 380 - i * 96, 804, UIKit.PanelLight);
            }
            PanelButton(panel, "Back to Bag", BuildBagPanel, 28, 28, 300, UIKit.PanelLight);
        }

        // Package 45: items that need a choice before use.
        public void ShowCharterPicker() => NationPicker("charter_pick", "Dynasty Charter — new Nation",
            "Your castle keeps all progress and flies the new Nation's banners. Bring every march home first.", "item_dynasty_charter");

        public async Task ShowRebirthPicker()
        {
            HeroRosterResponse r;
            try { r = await Net.HeroRosterAsync(); } catch (Exception e) { Toast(CrownOfDynastiesClient.Describe(e)); return; }
            if (this == null) return;
            var panel = NewPanel("rebirth_pick", "Rebirth Scroll — which hero?", new Vector2(860, 640));
            PanelText(panel, "The hero returns to Lv.1 and every Gold spent on their levels comes back.", 80, 50, 20).color = UIKit.Muted;
            var heroes = (r.roster.nations ?? new RosterNation[0]).SelectMany(n => n.heroes ?? new RosterHero[0]).Where(h => h.owned && h.level > 1).OrderByDescending(h => h.level).Take(4).ToArray();
            if (heroes.Length == 0) PanelText(panel, "No hero is above Lv.1.", 160, 40, 20);
            for (int i = 0; i < heroes.Length; i++)
            {
                string id = heroes[i].id;
                var b = PanelButton(panel, $"{heroes[i].name} · Lv.{heroes[i].level}", () => _ = UseItemWith("item_rebirth_scroll", "heroId", id), 28, 440 - i * 86, 804, UIKit.PanelLight);
                b.gameObject.name = "Rebirth_" + id;
            }
            PanelButton(panel, "Back to Bag", BuildBagPanel, 28, 28, 300, UIKit.PanelLight);
        }

        public void ShowRetrainPicker()
        {
            var panel = NewPanel("retrain_pick", "Tactical Retrain — 15% for 4 hours", new Vector2(860, 640));
            PanelText(panel, "15% of one troop type at home fights as another type for 4 hours, then changes back.", 80, 50, 20).color = UIKit.Muted;
            string[] kinds = { "infantry", "ranged", "cavalry" };
            int row = 0;
            foreach (var from in kinds)
                foreach (var to in kinds)
                {
                    if (from == to) continue;
                    string f = from, t = to;
                    var b = PanelButton(panel, $"{Cap(f)} → {Cap(t)}", () => _ = UseItemWith("item_tactical_retrain_scroll", "from", f, "to", t), 28 + (row % 2) * 412, 440 - (row / 2) * 86, 392, UIKit.PanelLight);
                    b.gameObject.name = $"Retrain_{f}_{t}";
                    row++;
                }
            PanelButton(panel, "Back to Bag", BuildBagPanel, 28, 28, 300, UIKit.PanelLight);
        }

        public void ShowFlarePicker()
        {
            var at = Map != null ? Map.Cam.Focus : Vector2.zero;
            int x = Mathf.Clamp(Mathf.RoundToInt(at.x), 0, 599), y = Mathf.Clamp(Mathf.RoundToInt(at.y), 0, 599);
            var panel = NewPanel("flare_pick", "Signal Flare", new Vector2(860, 420));
            PanelText(panel, $"Fire the flare over the centre of your map view ({x}, {y})? Your Guild sees it for 1 hour. Move the map first to choose another spot.", 80, 100, 20);
            var b = PanelButton(panel, $"Fire over ({x}, {y})", () => _ = UseItemWith("item_signal_flare", "x", x, "y", y), 28, 120, 804, UIKit.ButtonColor);
            b.gameObject.name = "Flare_Fire";
            PanelButton(panel, "Back to Bag", BuildBagPanel, 28, 28, 300, UIKit.PanelLight);
        }

        private async Task<bool> UseItemWith(string itemId, params object[] extra)
        {
            InventoryResponse res;
            try { res = await Net.ItemUseWithAsync(itemId, CrownOfDynastiesClient.NewRequestId(), extra); }
            catch (Exception e) { if (this != null) Toast(CrownOfDynastiesClient.Describe(e)); return false; }
            if (this == null) return false;
            LastUsed = res.used;
            Inventory = res.inventory;
            RefreshHud();
            BuildBagPanel();
            Toast($"Used {res.used.name}. {res.used.effect}");
            if (itemId == "item_signal_flare" || itemId == "item_dynasty_charter" || itemId == "item_tactical_retrain_scroll" ||
                itemId == "item_bounty_warrant" || itemId == "item_chameleon_banner") await Refresh();
            return true;
        }

        public async Task<bool> UseItem(string itemId, int quantity, string marchId)
        {
            string requestId = CrownOfDynastiesClient.NewRequestId(); // reused on automatic retries
            InventoryResponse res;
            try
            {
                res = await Net.ItemUseAsync(itemId, quantity, marchId, requestId);
            }
            catch (Exception e)
            {
                // A refused use is feedback, not a connection problem: say why, keep the Bag open.
                if (this != null) Toast(CrownOfDynastiesClient.Describe(e));
                return false;
            }
            if (this == null) return false;
            LastUsed = res.used;
            Inventory = res.inventory;
            RefreshHud();
            BuildBagPanel();
            Toast($"Used {res.used.name}{(res.used.quantity > 1 ? $" ×{res.used.quantity}" : "")}. {res.used.effect}");
            if (res.used.itemId == "item_march_recall" || res.used.itemId.StartsWith("item_speedup_")) await Refresh();
            return true;
        }

        // Tapping the objective opens what it asks for.
        public void FollowObjective()
        {
            var o = Net.CurrentObjective;
            if (o == null) return;
            if (IsCityVisible && (o.id == "gathering" || o.id == "hunt" || o.id == "explore"))
                ToggleCityView();
            switch (o.id)
            {
                case "gathering": _ = Search("food", 1); break;
                case "hunt": _ = Search("monster", 1); break;
                case "forge":
                case "equip": _ = ShowForge(); break;
                case "first_guild": _ = ShowGuild("info"); break;
                case "first_rally":
                case "first_rally_wait": _ = ShowGuild("citadel"); break;
                case "first_rally_report": _ = ShowMail("guild"); break;
                case "explore": ShowSearchPanel("monster", 1); break;
                default: _ = flow.Route(); break;
            }
        }

        private void ShowCityInfo()
        {
            var k = Net.CurrentKingdom;
            var panel = NewPanel("city", k != null ? k.castleName : "City", new Vector2(860, 520));
            if (k == null) return;
            var b = k.buildings;
            string text = $"Castle Lv.{b.castle.level} · Wall Lv.{b.wall.level} · Farm Lv.{b.farm.level}\nLumber Mill Lv.{b.lumberMill.level} · Barracks Lv.{b.barracks.level} · Hospital Lv.{b.hospital.level}\n\n" +
                          $"Garrison: {k.troops.infantry} Infantry · {k.troops.ranged} Ranged · {k.troops.cavalry} Cavalry\n\n";
            var dossiers = k.ftue != null ? k.ftue.heritageDossiers : null;
            text += dossiers != null && dossiers.Length > 0 ? "<b>Heritage Codex</b>\n" + GameFlow.CodexEntry(dossiers[0]) : "Heritage Codex: no entries yet.";
            PanelText(panel, text, 80, 330, 24);
            PanelButton(panel, "Replay Dynasty Siege", () => _ = flow.OpenSiege(), 28, 28, 400, UIKit.PanelLight);
        }
    }
}
