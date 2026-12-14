using System;
using System.Collections.Generic;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // UI Kit Standard v1 (§22.2–22.5): one HUD for the City and the World, inside the 48 px safe margin
    // of the 1920×1080 reference layout. Profile plate top-left, chat top-center, resources top-right,
    // tools under the resources, quest tracker bottom-center above the one dock, actions and the
    // minimap bottom-right. Sizes come from UITheme (labels ≥26, body ≥24, numbers ≥28, taps ≥96).
    public partial class KingdomScreen
    {
        private const float Safe = UITheme.SafeMargin;
        private const float PlateW = 520f, PlateH = 128f;
        private Text hudInfoText, chatPreview, chatBadgeText;
        private GameObject chatBadge;
        private Image hudCrest;
        private float nextChatPoll, nextAlertCheck;
        private readonly List<(GameObject tile, char ctx, bool primary)> hudTools = new List<(GameObject, char, bool)>();
        private Button moreTool;
        private bool toolsOpen;

        // ------------------------------------------------------------------ profile plate

        private Image BuildProfilePlate()
        {
            var plate = UIKit.Box(hud, "PlayerPlate", Color.white);
            HudArt.Dress(plate, HudArt.KingdomHudPlate);
            UIKit.Anchor(plate.rectTransform, Vector2.up, Vector2.up, new Vector2(Safe, -Safe - PlateH), new Vector2(Safe + PlateW, -Safe));
            var rim = UIKit.Dot(plate.transform, "PortraitRim", Color.white, 112);
            UIKit.Anchor(rim.rectTransform, new Vector2(0, 0.5f), new Vector2(0, 0.5f), new Vector2(8, -56), new Vector2(120, 56));
            rim.sprite = HudArt.KingdomMedallion;
            rim.raycastTarget = false;
            var frame = UIKit.Dot(plate.transform, "PortraitFrame", Color.clear, 100);
            UIKit.Anchor(frame.rectTransform, new Vector2(0, 0.5f), new Vector2(0, 0.5f), new Vector2(14, -50), new Vector2(114, 50));
            var mask = UIKit.Dot(frame.transform, "PortraitMask", Color.white, 80);
            mask.gameObject.AddComponent<Mask>().showMaskGraphic = false;
            if (PortraitArt() is string art)
            {
                var portrait = UIKit.Picture(mask.transform, art);
                UIKit.Stretch(portrait.rectTransform);
                portrait.uvRect = PortraitCrop();
            }
            else
            {
                // Package 20: starter heroes without final art show the nation's crest and initials.
                var nation = Net.CurrentKingdom?.nation;
                var bg = UIKit.Box(mask.transform, "PortraitPlaceholder", UITheme.SurfaceRaised);
                UIKit.Stretch(bg.rectTransform);
                bg.raycastTarget = false;
                var icon = HudArt.IconImage(bg.transform, UITheme.CrestOf(nation), new Vector2(0, 10), 44, new Vector2(0.5f, 0.5f));
                icon.color = new Color(1, 1, 1, 0.55f);
                icon.raycastTarget = false;
                string initials = nation == "china" ? "QS" : nation == "japan" ? "TH" : nation == "germany" ? "S" :
                    nation == "thailand" ? "RK" : nation == "vietnam" ? "LL" : nation == "turkey" ? "O" : nation == "britain" ? "A" : "?";
                var label = UIKit.Label(bg.transform, initials, UITheme.NumberSize, UITheme.Text, TextAnchor.LowerCenter, FontStyle.Bold);
                UIKit.Stretch(label.rectTransform, 0, 4, 0, 0);
            }
            // Visible equipment: a bronze bracer badge on the portrait while the hero wears one.
            gearBadge = UIKit.Dot(frame.transform, "GearBadge", new Color(0.72f, 0.45f, 0.2f), 34);
            gearBadge.rectTransform.anchoredPosition = new Vector2(34, -34);
            var band = UIKit.Box(gearBadge.transform, "Band", new Color(0.93f, 0.72f, 0.42f));
            UIKit.Place(band.rectTransform, Vector2.zero, new Vector2(22, 9));
            band.raycastTarget = false;
            gearBadge.gameObject.SetActive(false);
            // Peace Shield: a ring around the portrait while it is up.
            shieldBadge = UIKit.Dot(frame.transform, "ShieldBadge", new Color(0.45f, 0.75f, 1f, 0.95f), 116);
            shieldBadge.sprite = KingdomMapView.RingSprite(0.07f);
            shieldBadge.raycastTarget = false;
            shieldBadge.gameObject.SetActive(false);
            // The nation's crest token on the portrait (one of the three nation tokens, §22.8).
            hudCrest = UIKit.Dot(frame.transform, "NationCrest", Color.white, 40);
            hudCrest.sprite = UITheme.CrestOf(Net.CurrentKingdom?.nation) is var crest ? HudArt.Icon(crest) : null;
            hudCrest.rectTransform.anchoredPosition = new Vector2(-36, -34);
            hudCrest.raycastTarget = false;

            nationText = UIKit.Label(plate.transform, "", UITheme.LabelSize, UIKit.Parchment, TextAnchor.MiddleLeft, FontStyle.Bold);
            nationText.gameObject.name = "PlayerName";
            UIKit.Anchor(nationText.rectTransform, Vector2.up, Vector2.one, new Vector2(128, -42), new Vector2(-104, -6));
            nationText.horizontalOverflow = HorizontalWrapMode.Wrap;
            nationText.verticalOverflow = VerticalWrapMode.Truncate; // a Guild tag and a long name: one line, never over Might
            mightText = UIKit.Label(plate.transform, "", UITheme.NumberSize, UIKit.Gold, TextAnchor.MiddleLeft, FontStyle.Bold);
            mightText.gameObject.name = "PlayerMight";
            UIKit.Anchor(mightText.rectTransform, Vector2.up, Vector2.one, new Vector2(128, -80), new Vector2(-104, -42));
            hudInfoText = UIKit.Label(plate.transform, "", UITheme.BodySize, UIKit.Muted, TextAnchor.MiddleLeft);
            hudInfoText.gameObject.name = "PlayerInfo";
            UIKit.Anchor(hudInfoText.rectTransform, Vector2.up, Vector2.one, new Vector2(128, -120), new Vector2(-104, -82));

            var settings = UIKit.Button(plate.transform, "", () => flow.ShowSettings(), Color.white, UITheme.LabelSize);
            settings.gameObject.name = "Button_Settings";
            HudArt.Dress(settings.image, HudArt.ButtonSecondary);
            settings.gameObject.AddComponent<NoAutoStyle>();
            UIKit.Anchor((RectTransform)settings.transform, new Vector2(1, 0.5f), new Vector2(1, 0.5f), new Vector2(-100, -48), new Vector2(-4, 48));
            HudArt.IconImage(settings.transform, "gear", Vector2.zero, 64, new Vector2(0.5f, 0.5f)).raycastTarget = false;
            return plate;
        }

        private void RefreshProfile(KingdomState k)
        {
            if (k == null) return;
            mightText.text = $"{Loc.T("Might")} {k.might:N0}";
            if (hudCrest != null) hudCrest.sprite = HudArt.Icon(UITheme.CrestOf(k.nation));
            UITheme.SetNation(k.nation);
            UpdateHudClock();
        }

        // "VIP 3 · Kingdom #1 · 14:05": refreshed every frame for the clock.
        private void UpdateHudClock()
        {
            var k = Net.CurrentKingdom;
            if (hudInfoText == null || k == null) return;
            // Name and alliance tag follow the kingdom as soon as it reloads (joining a Guild, renaming).
            string name = (string.IsNullOrEmpty(k.guildTag) ? "" : $"[{k.guildTag}] ") + k.castleName;
            if (nationText.text != name) nationText.text = name;
            string realm = Loc.Language == Loc.English ? "Kingdom " : ""; // the longer words do not fit beside the clock
            string text = $"VIP {Mathf.Max(1, k.vipLevel)} · {realm}#{Mathf.Max(1, k.realm)} · {DateTime.Now:HH:mm}";
            if (hudInfoText.text != text) hudInfoText.text = text;
        }

        // ------------------------------------------------------------------ chat (top-center)

        private void BuildChatBar()
        {
            var chat = UIKit.Button(hud, "", () => _ = ShowGuild("chat"), Color.white, UITheme.BodySize);
            chat.gameObject.name = "HudChat";
            chat.gameObject.AddComponent<NoAutoStyle>();
            HudArt.Dress(chat.image, HudArt.KingdomHudPlate);
            var top = new Vector2(0.5f, 1f);
            UIKit.Anchor((RectTransform)chat.transform, top, top, new Vector2(-372, -Safe - PlateH), new Vector2(280, -Safe));
            HudArt.IconImage(chat.transform, "chat", new Vector2(50, 0), 60, new Vector2(0, 0.5f)).raycastTarget = false;
            var header = UIKit.Label(chat.transform, "Guild Chat", UITheme.LabelSize, UIKit.Gold, TextAnchor.MiddleLeft, FontStyle.Bold);
            header.gameObject.name = "ChatHeader";
            UIKit.Anchor(header.rectTransform, Vector2.up, Vector2.one, new Vector2(100, -52), new Vector2(-70, -10));
            chatPreview = chat.GetComponentInChildren<Text>();
            chatPreview.gameObject.name = "ChatPreview";
            chatPreview.alignment = TextAnchor.UpperLeft;
            chatPreview.color = UIKit.Parchment;
            chatPreview.horizontalOverflow = HorizontalWrapMode.Wrap;
            chatPreview.verticalOverflow = VerticalWrapMode.Truncate;
            UIKit.Anchor(chatPreview.rectTransform, Vector2.zero, Vector2.one, new Vector2(100, 10), new Vector2(-18, -54));
            // Unread count: a status badge, not an alert (§22.2), so it is outside the two-badge budget.
            var badge = UIKit.Dot(chat.transform, "ChatUnreadBadge", UITheme.Alert, 48);
            badge.rectTransform.anchorMin = badge.rectTransform.anchorMax = Vector2.one;
            badge.rectTransform.anchoredPosition = new Vector2(-34, -32);
            badge.raycastTarget = false;
            badge.gameObject.AddComponent<Outline>().effectColor = UITheme.Frame;
            chatBadgeText = UIKit.Label(badge.transform, "", UITheme.BodySize, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(chatBadgeText.rectTransform);
            chatBadge = badge.gameObject;
            chatBadge.SetActive(false);
            UpdateChatBar();
        }

        // Guild messages from other players newer than the last time the chat was open.
        public int ChatUnread => Guild != null && Guild.InGuild ? ChatSeen.Unread(Guild.guild?.chat, Net.CurrentKingdom?.userId) : 0;

        private void MarkChatSeen()
        {
            ChatSeen.Mark(Guild?.guild?.chat, Net.CurrentKingdom?.userId);
            UpdateChatBar();
        }

        private void UpdateChatBar()
        {
            if (chatPreview == null) return;
            var k = Net.CurrentKingdom;
            if (k == null || string.IsNullOrEmpty(k.guildId)) chatPreview.text = Loc.T("Join a Guild to chat with allies.");
            else
            {
                GuildChatInfo last = null;
                var chat = Guild?.guild?.chat;
                if (chat != null) for (int i = chat.Length - 1; i >= 0 && last == null; i--) if (!chat[i].hidden) last = chat[i];
                chatPreview.text = last != null ? $"{UITheme.WarningTag}{(last.system ? Loc.T("Guild") : last.name)}:</color> {last.text}" : Loc.T("Tap to open Guild Chat.");
            }
            int unread = ChatUnread;
            chatBadge.SetActive(unread > 0);
            chatBadgeText.text = unread > 99 ? "99+" : unread.ToString();
        }

        // Every 20 s while no panel is open, fetch the Guild so the preview and unread count stay current.
        private void PollChat()
        {
            if (Time.unscaledTime < nextChatPoll) return;
            nextChatPoll = Time.unscaledTime + 20f;
            var k = Net.CurrentKingdom;
            if (k == null || string.IsNullOrEmpty(k.guildId) || !string.IsNullOrEmpty(OpenPanel)) return;
            _ = RefreshChat();
        }

        public async System.Threading.Tasks.Task RefreshChat()
        {
            try { Guild = await Net.GuildAsync("guild_view"); }
            catch (Exception) { return; }
            if (OpenPanel == "guild" && GuildTab == "chat") MarkChatSeen();
            UpdateChatBar();
        }

        // ------------------------------------------------------------------ resources (top-right)

        private const float ChipW = 196f, ChipH = 96f, ChipGap = 8f;
        private readonly Dictionary<string, Text> resourceRates = new Dictionary<string, Text>();

        private void BuildResourceChips()
        {
            var bar = UIKit.Rect(hud, "Resources");
            string[] keys = { "food", "timber", "stone", "ore", "gold", "gems" };
            float width = 3 * ChipW + 2 * ChipGap, height = 2 * ChipH + ChipGap;
            UIKit.Anchor(bar, Vector2.one, Vector2.one, new Vector2(-Safe - width, -Safe - height), new Vector2(-Safe, -Safe));
            for (int i = 0; i < keys.Length; i++)
            {
                int row = i / 3, col = i % 3;
                var chip = UIKit.Box(bar, keys[i], Color.white);
                chip.raycastTarget = false;
                HudArt.Dress(chip, HudArt.ResourceChip);
                if (keys[i] == "gems")
                {
                    // The whole Gems chip opens the shop (a ≥96 px tap target), marked with a +.
                    var buy = UIKit.Button(chip.transform, "", ShowShop, new Color(1, 1, 1, 0.001f), UITheme.LabelSize);
                    buy.gameObject.name = "Button_Buy gems";
                    buy.gameObject.AddComponent<NoAutoStyle>();
                    Destroy(buy.GetComponentInChildren<Text>().gameObject);
                    UIKit.Stretch((RectTransform)buy.transform);
                    HudArt.IconImage(buy.transform, "plus", new Vector2(-28, 0), 40, new Vector2(1, 0.5f)).raycastTarget = false;
                }
                UIKit.Anchor(chip.rectTransform, Vector2.up, Vector2.up,
                    new Vector2(col * (ChipW + ChipGap), -(row + 1) * ChipH - row * ChipGap), new Vector2(col * (ChipW + ChipGap) + ChipW, -row * (ChipH + ChipGap)));
                var icon = HudArt.IconImage(chip.rectTransform, keys[i], new Vector2(34, 0), 50, new Vector2(0, 0.5f));
                icon.gameObject.name = "ResourceMarker";
                icon.raycastTarget = false;
                var value = UIKit.Label(chip.transform, "", UITheme.NumberSize, Color.white, TextAnchor.MiddleLeft, FontStyle.Bold);
                value.gameObject.name = "Amount";
                UIKit.Anchor(value.rectTransform, Vector2.zero, Vector2.one, new Vector2(66, 44), new Vector2(keys[i] == "gems" ? -50 : -8, -8));
                value.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.85f);
                value.raycastTarget = false;
                resourceTexts[keys[i]] = value;
                var rate = UIKit.Label(chip.transform, "", UITheme.BodySize, UIKit.Muted, TextAnchor.MiddleLeft);
                rate.gameObject.name = "Rate";
                UIKit.Anchor(rate.rectTransform, Vector2.zero, Vector2.one, new Vector2(66, 8), new Vector2(keys[i] == "gems" ? -50 : -8, -50));
                rate.raycastTarget = false;
                resourceRates[keys[i]] = rate;
            }
        }

        private void RefreshResourceRates(KingdomState k)
        {
            var p = k.production;
            foreach (var kv in resourceRates)
            {
                long perHour = p == null ? 0 : kv.Key switch
                {
                    "food" => p.food, "timber" => p.timber, "stone" => p.stone, "ore" => p.ore, "gold" => p.gold, _ => 0
                };
                // Package 26: production stops at the storage cap, so a full store says so instead of a rate.
                long cap = CapOf(k, kv.Key);
                bool full = cap > 0 && ResourceOf(k, kv.Key) >= cap;
                kv.Value.text = kv.Key == "gems" ? Loc.T("Shop") : full ? Loc.T("Full") : perHour > 0 ? $"+{Short(perHour)}/h" : "—";
                kv.Value.color = full ? UITheme.Warning : UIKit.Muted;
            }
        }

        public static long CapOf(KingdomState k, string key) => k?.caps == null ? 0 : key switch
        {
            "food" => k.caps.food, "timber" => k.caps.timber, "stone" => k.caps.stone, "ore" => k.caps.ore, "gold" => k.caps.gold, _ => 0
        };

        private static long ResourceOf(KingdomState k, string key) => key switch
        {
            "food" => k.resources.food, "timber" => k.resources.timber, "stone" => k.resources.stone, "ore" => k.resources.ore,
            "gold" => k.resources.gold, "gems" => k.resources.gems, _ => 0
        };

        // Package 26: "amount / cap" on every capped chip (the cap in the smaller body size).
        // "1.2K", "220K", "1.5M": short enough for "amount / cap" on one line of a resource chip.
        public static string CapShort(long v)
        {
            if (v >= 1_000_000) return (v / 1_000_000f).ToString(v >= 10_000_000 ? "0" : "0.#") + "M";
            if (v >= 1000) return (v / 1000f).ToString(v >= 10_000 ? "0" : "0.#") + "K";
            return v.ToString();
        }

        private void ApplyResourceCaps(KingdomState k)
        {
            foreach (var key in new[] { "food", "timber", "stone", "ore", "gold" })
            {
                long cap = CapOf(k, key);
                if (cap <= 0 || !resourceTexts.TryGetValue(key, out var t)) continue;
                t.supportRichText = true;
                t.text = $"{CapShort(ResourceOf(k, key))}<size={UITheme.BodySize}>{UITheme.MutedTag}/{CapShort(cap)}</color></size>";
            }
        }

        // ------------------------------------------------------------------ tools (under the resources)

        private const float ToolW = 150f, ToolH = 104f, ToolGap = 6f;

        private void BuildTools()
        {
            var tools = new (string name, string icon, Action act, char ctx, bool primary)[]
            {
                ("Quests", "scroll", () => _ = ShowQuests(), 'b', true),
                ("Events", "flag", () => _ = ShowEventHub(), 'b', true),
                ("Search", "search", () => ShowSearchPanel(), 'w', true),
                ("Build", "hammer", ShowCityConstruction, 'c', true),
                ("Mail", "mail", () => _ = ShowMail(MailTab), 'b', true),
                ("Bookmarks", "bookmark", ShowBookmarks, 'w', false),
                ("Go to", "crosshair", ShowGoTo, 'w', false),
                ("Home", "house", GoHome, 'w', false),
                ("Kingdom", "crown", ShowOverview, 'w', false),
                ("Overview", "star", ShowCityInfo, 'c', false),
                ("Production", "wheat", () => ShowBuilding("farm"), 'c', false),
                ("Academy", "academy", () => ShowProgression("research"), 'c', false),
                ("Military", "swords", ShowCityBarracks, 'c', false),
                ("Troops", "swords", () => _ = ShowTroops(), 'b', false),
                ("Timers", "hourglass", () => _ = ShowTimers(), 'b', false),
                ("Pass", "flag", () => _ = ShowPass(), 'b', false),
                ("VIP", "crown", () => _ = ShowVip(), 'b', false),
                ("Kingdoms", "tower", () => _ = ShowKingdoms(), 'w', false), // package 46
                ("Adventure", "star", () => _ = ShowAdventure(AdventureTab), 'b', false), // packages 42-44
                ("Field", "flag", () => _ = ShowField(FieldTab), 'b', false), // packages 42-45: decrees, awakening, items, tactics, replays
            };
            var plate = UIKit.Box(hud, "MapTools", Color.clear);
            plate.raycastTarget = false;
            float width = 5 * ToolW + 4 * ToolGap;
            float top = -Safe - (2 * ChipH + ChipGap) - 16;
            UIKit.Anchor(plate.rectTransform, Vector2.one, Vector2.one, new Vector2(-Safe - width, top - 3 * ToolH - 2 * ToolGap), new Vector2(-Safe, top));
            hudTools.Clear();
            foreach (var t in tools)
            {
                var b = ToolTile(plate.transform, t.name, t.icon, t.act);
                if (t.name == "Quests") AttachQuestsBadge((RectTransform)b.transform);
                if (t.name == "Mail") AttachMailBadge((RectTransform)b.transform);
                hudTools.Add((b.gameObject, t.ctx, t.primary));
            }
            moreTool = ToolTile(plate.transform, "More", "plus", () => { toolsOpen = !toolsOpen; LayoutTools(); });
            LayoutTools();
        }

        private Button ToolTile(Transform parent, string name, string icon, Action act)
        {
            var b = UIKit.Button(parent, name, act, Color.white, UITheme.LabelSize);
            b.gameObject.name = "Tool_" + name;
            HudArt.Dress(b.image, HudArt.ButtonSecondary);
            b.gameObject.AddComponent<NoAutoStyle>();
            var rt = (RectTransform)b.transform;
            rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
            rt.pivot = new Vector2(0, 1);
            rt.sizeDelta = new Vector2(ToolW, ToolH);
            HudArt.IconImage(rt, icon, new Vector2(0, 16), 50, new Vector2(0.5f, 0.5f)).raycastTarget = false;
            var label = b.GetComponentInChildren<Text>();
            label.alignment = TextAnchor.LowerCenter;
            label.fontStyle = FontStyle.Bold;
            label.color = UITheme.Text;
            label.horizontalOverflow = HorizontalWrapMode.Overflow;
            UIKit.Stretch(label.rectTransform, 2, 6, 2, 0);
            label.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.85f);
            if (name == "Mail") mailButtonText = label;
            return b;
        }

        // The first row is four tools (Quests, Events, Search or Build, Mail) and More; More opens the rest underneath.
        private void LayoutTools()
        {
            bool city = IsCityVisible;
            int primary = 0, secondary = 0;
            foreach (var (tile, ctx, isPrimary) in hudTools)
            {
                bool here = ctx == 'b' || (ctx == 'c') == city;
                bool show = here && (isPrimary || toolsOpen);
                tile.SetActive(show);
                if (!show) continue;
                Place(tile, isPrimary ? primary++ : 5 + secondary++);
            }
            Place(moreTool.gameObject, 4);
            UIKit.SetButtonLabel(moreTool, toolsOpen ? "Less" : "More");
            AlertBadge.Enforce(hud);

            static void Place(GameObject tile, int slot)
            {
                var rt = (RectTransform)tile.transform;
                rt.anchoredPosition = new Vector2((slot % 5) * (ToolW + ToolGap), -(slot / 5) * (ToolH + ToolGap));
            }
        }

        private void AttachMailBadge(RectTransform tile)
        {
            var badge = UIKit.Dot(tile, "UnreadBadge", UITheme.Alert, 40);
            badge.rectTransform.anchorMin = badge.rectTransform.anchorMax = Vector2.one;
            badge.rectTransform.anchoredPosition = new Vector2(-14, -14);
            badge.raycastTarget = false;
            badge.gameObject.AddComponent<Outline>().effectColor = UITheme.Frame;
            mailBadgeText = UIKit.Label(badge.transform, "", UITheme.BodySize, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(mailBadgeText.rectTransform);
            mailBadge = badge.gameObject;
            AlertBadge.On(mailBadge, 1);
            mailBadge.SetActive(false);
        }

        // ------------------------------------------------------------------ marches, coordinates

        private void BuildMarchesPanel()
        {
            var marches = UIKit.Box(hud, "Marches", Color.white);
            HudArt.Dress(marches, HudArt.KingdomHudPlate);
            float top = -Safe - PlateH - 16;
            UIKit.Anchor(marches.rectTransform, Vector2.up, Vector2.up, new Vector2(Safe, top - 188), new Vector2(Safe + PlateW, top));
            marchPanel = marches.rectTransform;
            marches.gameObject.AddComponent<Button>().onClick.AddListener(() => _ = ShowTroops());
            marchHeader = UIKit.Label(marches.transform, "Marches", UITheme.LabelSize, UIKit.Gold, TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Anchor(marchHeader.rectTransform, Vector2.up, Vector2.one, new Vector2(16, -46), new Vector2(-16, -8));
            troopSummary = UIKit.Label(marches.transform, "", UITheme.BodySize, UIKit.Muted, TextAnchor.MiddleLeft);
            UIKit.Anchor(troopSummary.rectTransform, Vector2.up, Vector2.one, new Vector2(16, -80), new Vector2(-16, -46));
            troopSummary.horizontalOverflow = HorizontalWrapMode.Wrap;
            troopSummary.resizeTextForBestFit = false;
            marchList = UIKit.Rect(marches.transform, "List");
            UIKit.Stretch(marchList, 8, 8, 8, 86);
        }

        private void BuildCoordsPlate()
        {
            var coords = UIKit.Box(hud, "Coords", Color.white);
            HudArt.Dress(coords, HudArt.KingdomHudPlate);
            UIKit.Anchor(coords.rectTransform, Vector2.zero, Vector2.zero, new Vector2(Safe, Safe), new Vector2(440, Safe + 112));
            ringText = UIKit.Label(coords.transform, "", UITheme.BodySize, UIKit.Gold, TextAnchor.MiddleLeft);
            UIKit.Anchor(ringText.rectTransform, Vector2.zero, Vector2.one, new Vector2(16, 58), new Vector2(-110, -8));
            coordText = UIKit.Label(coords.transform, "", UITheme.NumberSize, UIKit.Parchment, TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Anchor(coordText.rectTransform, Vector2.zero, Vector2.one, new Vector2(16, 10), new Vector2(-110, -54));
            var copy = UIKit.Button(coords.transform, "Copy", CopyCoords, HudButton, UITheme.LabelSize);
            UIKit.Anchor(copy.GetComponent<RectTransform>(), Vector2.right, Vector2.one, new Vector2(-104, 8), new Vector2(-8, -8));
        }

        // ------------------------------------------------------------------ context (City ⇄ World)

        // §22.4/22.5: the round dock button names where it goes: WORLD MAP in the City, CITY in the World.
        private void ApplyHudContext()
        {
            bool city = IsCityVisible;
            hud.Find("Coords")?.gameObject.SetActive(!city);
            if (cityNav != null)
            {
                UIKit.SetButtonLabel(cityNav, city ? "World Map" : "City");
                var navText = cityNav.GetComponentInChildren<Text>();
                if (navText != null) navText.text = navText.text.ToUpperInvariant();
                cityNav.gameObject.name = "Button_City";
            }
            if (cityNavIcon != null) cityNavIcon.sprite = HudArt.Icon(city ? "map" : "city");
            LayoutTools();
            PositionObjective();
        }

        public string RoundButtonLabel => cityNav != null ? cityNav.GetComponentInChildren<Text>().text : "";

        private void TickHud()
        {
            UpdateHudClock();
            PollChat();
            if (Time.unscaledTime >= nextAlertCheck)
            {
                nextAlertCheck = Time.unscaledTime + 0.25f;
                AlertBadge.Enforce(hud);
            }
        }
    }
}
