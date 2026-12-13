using System;
using System.Collections.Generic;
using System.Linq;
using CrownOfDynasties.Game;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    public partial class KingdomScreen
    {
        private sealed class CollectionEntry
        {
            public string Id, Name, Category, Caption, Art, Icon;
            public int Rank;
            public Color Accent;
        }

        private string bagSelection;
        private static readonly Color CollectionInk = new(.035f, .076f, .125f);

        private void BuildHeroCollection()
        {
            var owned = Net.CurrentKingdom?.unlockedHeroes;
            var definitions = heroDefs ?? Array.Empty<HeroDefinition>();
            var entries = new List<CollectionEntry>();
            var ids = definitions.Select(d => d.id).Concat(owned?.Select(h => h.heroId) ?? Enumerable.Empty<string>()).Distinct();
            foreach (string id in ids)
            {
                var hero = owned?.Find(h => h.heroId == id);
                var def = Array.Find(definitions, d => d.id == id);
                entries.Add(new CollectionEntry
                {
                    Id = id, Name = def?.name ?? GameFlow.HeroName(id),
                    Category = def == null || string.IsNullOrEmpty(def.role) ? "Other" : HeroRoleLabel(def.role),
                    Caption = hero == null ? "Locked" : $"Lv. {hero.level}  ·  {hero.stars} stars",
                    Rank = hero?.level ?? -1, Icon = hero == null ? "lock" : "heroes", Art = HeroCollectionArt(id),
                    Accent = hero == null ? new Color(.19f, .21f, .24f) : new Color(.24f, .17f, .09f)
                });
            }
            OpenCollection("heroes", "Heroes", $"Collection  {owned?.Count ?? 0}/{entries.Count}", entries, HeroPageId,
                (panel, id) =>
                {
                    var hero = owned?.Find(h => h.heroId == id);
                    var def = Array.Find(definitions, d => d.id == id);
                    var art = UIKit.Box(panel, "SelectedHeroArt", CollectionInk);
                    UIKit.Anchor(art.rectTransform, new Vector2(.06f, .49f), new Vector2(.94f, .97f), Vector2.zero, Vector2.zero);
                    DrawCollectionArt(art.rectTransform, HeroCollectionArt(id), hero == null ? "lock" : "heroes");
                    var title = CollectionText(panel, def?.name ?? GameFlow.HeroName(id), 32, UIKit.Gold,
                        new Vector2(.04f, .40f), new Vector2(.96f, .48f));
                    UIKit.Display(title);
                    FitLabel(title, 19, 32);
                    string stats = def?.stats == null ? "" : $"ATK {def.stats.attack:N0}   DEF {def.stats.defense:N0}   HP {def.stats.hp:N0}";
                    string level = hero == null ? "Locked" : $"Level {hero.level}  ·  {hero.stars} stars  ·  {hero.exp} EXP";
                    string summary = level + (string.IsNullOrEmpty(stats) ? "" : "\n" + stats);
                    if (def?.skills != null && !string.IsNullOrEmpty(def.skills.ultimateName))
                        summary += "\n" + def.skills.ultimateName;
                    var info = CollectionText(panel, summary, 24, UIKit.Parchment, new Vector2(.06f, 0),
                        new Vector2(.94f, .40f), new Vector2(0, 119), Vector2.zero);
                    FitLabel(info, 20, 24);
                    // Package 20: levels, stars, slots and the Tavern live on the hero's own page.
                    if (hero != null)
                    {
                        CollectionAction(panel, "Hero lore", BuildHeroesPanel, .04f, .44f);
                        CollectionAction(panel, "Manage", () => ShowHeroManage(id), .45f, .96f);
                    }
                    else CollectionAction(panel, "How to get", () => ShowHeroManage(id), .08f, .92f);
                });
        }

        private static string HeroRoleLabel(string role) => role == "ranged" ? "Archers" :
            char.ToUpperInvariant(role[0]) + role.Substring(1);

        private static string HeroCollectionArt(string id) => id switch
        {
            "id_pattimura" => "Art/hero-pattimura-full",
            "my_parameswara" => "Art/hero-parameswara-full",
            _ => null
        };

        private void BuildBagCollection()
        {
            var items = Inventory.items ?? Array.Empty<InventoryItem>();
            var gear = Inventory.gear ?? Array.Empty<GearInfo>();
            var entries = items.Select(item => new CollectionEntry
            {
                Id = item.id, Name = item.name, Category = item.category switch { "resource" => "Resources", "material" => "Materials", _ => "Consumables" }, Caption = $"×{item.count:N0}",
                Rank = item.count, Icon = item.category switch
                {
                    "resource" => item.id.Contains("_food_") ? "food" : item.id.Contains("_stone_") ? "stone" : "timber",
                    "material" => "ore", "protection" => "shield",
                    "speedup" => "hourglass", "march" => "flag", "pvp" => item.id.Contains("anti_scout") ? "search" : "shield", _ => "bag"
                }, Accent = item.category switch
                {
                    "resource" => new Color(.38f, .69f, .53f),
                    "pvp" => new Color(.68f, .49f, .86f),
                    "protection" => new Color(.84f, .67f, .32f),
                    _ => new Color(.39f, .63f, .88f)
                }
            }).Concat(gear.Select(g => new CollectionEntry
            {
                Id = g.uid, Name = g.name, Category = "Equipment", Caption = g.Equipped ? "Equipped" : "×1",
                Rank = 1, Icon = "shield", Accent = new Color(.24f, .17f, .09f)
            })).ToList();
            OpenCollection("bag", "Bag", $"{items.Length + gear.Length} entries", entries, bagSelection,
                (panel, id) =>
                {
                    var entry = entries.Find(e => e.Id == id);
                    var item = Array.Find(items, i => i.id == id);
                    var equipment = Array.Find(gear, g => g.uid == id);
                    var art = UIKit.Box(panel, "SelectedItemArt", entry.Accent);
                    UIKit.Anchor(art.rectTransform, new Vector2(.13f, .48f), new Vector2(.87f, .96f), Vector2.zero, Vector2.zero);
                    DrawBagArt(art.rectTransform, entry.Icon, entry.Accent);
                    var title = CollectionText(panel, entry.Name, 32, UIKit.Gold, new Vector2(.04f, .39f), new Vector2(.96f, .47f));
                    UIKit.Display(title);
                    FitLabel(title, 17, 32);
                    string description = item == null
                        ? $"+{equipment.attackPercent}% march attack\n{(equipment.Equipped ? equipment.heroName : "Unequipped")}"
                        : $"×{item.count:N0}  ·  {item.categoryName}\n{item.effect}" + (item.usable ? "" : $"\n{item.reason}");
                    var info = CollectionText(panel, description, 24, UIKit.Parchment, new Vector2(.06f, 0),
                        new Vector2(.94f, .39f), new Vector2(0, 119), Vector2.zero);
                    FitLabel(info, 20, 24);
                    if (item == null)
                    {
                        CollectionAction(panel, equipment.Equipped ? "Unequip" : "Equip",
                            () => _ = (equipment.Equipped ? Unequip(id, fromBag: true) : Equip(id, fromBag: true)),
                            .06f, .49f);
                        CollectionAction(panel, "Forge", () => _ = ShowForge(), .51f, .94f);
                        return;
                    }
                    bool bulk = item.multiUse && item.count > 1 && item.usable;
                    var use = CollectionAction(panel, item.needsMarch ? "Choose march" : "Use", () => _ = OnUse(item),
                        .06f, bulk ? .49f : .94f);
                    use.name = "Use_" + item.id;
                    if (bulk)
                    {
                        int amount = Mathf.Min(item.count, 50);
                        CollectionAction(panel, $"Use ×{amount}", () => _ = UseItem(item.id, amount, null), .51f, .94f)
                            .name = "UseAll_" + item.id;
                    }
                });
        }

        private void OpenCollection(string id, string title, string subtitle, List<CollectionEntry> entries,
            string selected, Action<RectTransform, string> details)
        {
            ClosePanel();
            OpenPanel = id;
            var shell = UIKit.Box(panelRoot, id, Color.white);
            bool bag = id == "bag";
            if (bag)
            {
                shell.sprite = HudArt.BagBackdrop;
                UIKit.Stretch(shell.rectTransform);
                BuildBagChrome(shell.transform);
                var titlePlate = UIKit.Box(shell.transform, "Bag title plate", Color.white);
                HudArt.Dress(titlePlate, HudArt.ButtonNavy);
                titlePlate.raycastTarget = false;
                UIKit.Anchor(titlePlate.rectTransform, Vector2.up, Vector2.up,
                    new Vector2(-10, -76), new Vector2(480, 8));
            }
            else
            {
                HudArt.DressCourtPanel(shell);
                UIKit.Anchor(shell.rectTransform, Vector2.zero, Vector2.one, new Vector2(22, 120), new Vector2(-22, -132));
            }
            var head = UIKit.Display(UIKit.Label(shell.transform, bag ? "BAG" : title, bag ? 46 : 40, UIKit.Gold, TextAnchor.MiddleLeft, FontStyle.Bold));
            UIKit.Anchor(head.rectTransform, Vector2.up, Vector2.one, new Vector2(bag ? 128 : 76, -67), new Vector2(-32, -9));
            var close = UIKit.Button(shell.transform, "‹", ClosePanel, Color.white, 38);
            close.image.raycastPadding = new Vector4(-12, -14, -32, -12); // a finger-sized tap area
            DressNationButton(close);
            UIKit.Anchor((RectTransform)close.transform, Vector2.up, Vector2.up, new Vector2(12, -63), new Vector2(64, -11));
            var sub = UIKit.Label(shell.transform, subtitle, 24, UIKit.Muted, TextAnchor.MiddleRight);
            if (bag)
            {
                sub.alignment = TextAnchor.MiddleLeft;
                UIKit.Anchor(sub.rectTransform, Vector2.up, Vector2.up, new Vector2(128, -115), new Vector2(475, -81));
            }
            else UIKit.Anchor(sub.rectTransform, new Vector2(.58f, 1), Vector2.one, new Vector2(4, -62), new Vector2(-28, -12));

            var detail = UIKit.Box(shell.transform, "CollectionDetail", Color.white);
            if (bag) HudArt.DressCourtPanel(detail);
            else HudArt.Dress(detail, HudArt.Frame);
            UIKit.Anchor(detail.rectTransform, new Vector2(.64f, 0), Vector2.one, new Vector2(6, bag ? 142 : 18), new Vector2(-28, bag ? -124 : -78));
            var viewport = UIKit.Rect(shell.transform, "CollectionViewport");
            UIKit.Anchor(viewport, Vector2.zero, new Vector2(.64f, 1), new Vector2(28, bag ? 142 : 18), new Vector2(-12, bag ? -351 : -291));
            viewport.gameObject.AddComponent<RectMask2D>();
            var hit = viewport.gameObject.AddComponent<Image>();
            hit.color = Color.clear;
            var content = UIKit.Rect(viewport, "Cards");
            content.anchorMin = new Vector2(0, 1);
            content.anchorMax = Vector2.one;
            content.pivot = new Vector2(.5f, 1);
            content.anchoredPosition = Vector2.zero;
            var grid = content.gameObject.AddComponent<GridLayoutGroup>();
            grid.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            grid.spacing = new Vector2(10, 10);
            var scroll = viewport.gameObject.AddComponent<ScrollRect>();
            scroll.viewport = viewport;
            scroll.content = content;
            scroll.horizontal = false;
            scroll.movementType = ScrollRect.MovementType.Clamped;
            scroll.scrollSensitivity = 50;

            var filters = entries.Select(e => e.Category).Distinct().OrderBy(x => x).Prepend("All").ToArray();
            if (bag) filters = new[] { "All", "Equipment", "Consumables", "Resources", "Materials" };
            float toolbarOffset = bag ? 60f : 0f;
            void StyleChoice(Button button, bool active)
            {
                if (bag) HudArt.Dress(button.GetComponent<Image>(), active ? HudArt.BagGold : HudArt.ButtonNavy);
                else DressNationButton(button, active);
            }
            string category = "All", query = "";
            bool byRank = true;
            var cards = new List<RectTransform>();
            var tabs = new List<Button>();
            Button sort = null;
            sort = UIKit.Button(shell.transform, "Sort: Progress", () =>
            {
                byRank = !byRank;
                UIKit.SetButtonLabel(sort, byRank ? (id == "heroes" ? "Sort: Level" : "Sort: Quantity") : "Sort: Name");
                Rebuild();
            }, Color.white, 24);
            UIKit.SetButtonLabel(sort, id == "heroes" ? "Sort: Level" : "Sort: Quantity");
            StyleChoice(sort, false);
            UIKit.Anchor((RectTransform)sort.transform, new Vector2(.64f, 1), new Vector2(.64f, 1),
                new Vector2(-264, -281 - toolbarOffset), new Vector2(-12, -185 - toolbarOffset));

            var input = UIKit.Box(shell.transform, "CollectionSearch", CollectionInk);
            UIKit.Anchor(input.rectTransform, Vector2.up, new Vector2(.64f, 1), new Vector2(28, -281 - toolbarOffset), new Vector2(-274, -185 - toolbarOffset));
            var placeholder = UIKit.Label(input.transform, "Search", 24, UIKit.Muted, TextAnchor.MiddleLeft);
            var value = UIKit.Label(input.transform, "", 24, UIKit.Parchment, TextAnchor.MiddleLeft);
            UIKit.Stretch(placeholder.rectTransform, 12, 0, 12, 0);
            UIKit.Stretch(value.rectTransform, 12, 0, 12, 0);
            value.supportRichText = false;
            var search = input.gameObject.AddComponent<InputField>();
            search.placeholder = placeholder;
            search.textComponent = value;
            search.onValueChanged.AddListener(text => { query = text.Trim(); Rebuild(); });

            for (int i = 0; i < filters.Length; i++)
            {
                string filter = filters[i];
                var tab = UIKit.Button(shell.transform, filter, () => { category = filter; Rebuild(); }, Color.white, 24);
                tabs.Add(tab);
                float left = .64f * i / filters.Length, right = .64f * (i + 1) / filters.Length;
                UIKit.Anchor((RectTransform)tab.transform, new Vector2(left, 1), new Vector2(right, 1),
                    new Vector2(i == 0 ? 28 : 3, -177 - toolbarOffset), new Vector2(i == filters.Length - 1 ? -12 : -3, -81 - toolbarOffset));
                FitLabel(tab.GetComponentInChildren<Text>(), 18, 24);
            }

            void Select(CollectionEntry entry)
            {
                selected = entry?.Id;
                if (entry != null)
                {
                    if (id == "heroes") HeroPageId = selected;
                    else bagSelection = selected;
                }
                UIKit.Clear(detail.transform);
                if (entry != null) details(detail.rectTransform, entry.Id);
                else CollectionText(detail.transform, "No matching entries", 25, UIKit.Muted, Vector2.zero, Vector2.one);
                foreach (var card in cards)
                    StyleChoice(card.GetComponent<Button>(), card.name == "CollectionCard_" + selected);
            }

            void Rebuild()
            {
                for (int i = 0; i < tabs.Count; i++) StyleChoice(tabs[i], filters[i] == category);
                foreach (var card in cards) { card.gameObject.SetActive(false); Destroy(card.gameObject); }
                cards.Clear();
                var matches = entries.Where(e => (category == "All" || e.Category == category)
                    && e.Name.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0);
                var shown = (byRank ? matches.OrderByDescending(e => e.Rank).ThenBy(e => e.Name)
                    : matches.OrderBy(e => e.Name)).ToArray();
                foreach (var entry in shown) cards.Add(AddCollectionCard(content, entry, () => Select(entry), bag));
                Canvas.ForceUpdateCanvases();
                ResizeCollectionGrid(viewport, content, grid, cards.Count);
                scroll.verticalNormalizedPosition = 1;
                Select(Array.Find(shown, e => e.Id == selected) ?? shown.FirstOrDefault());
            }

            var layout = viewport.gameObject.AddComponent<CollectionGridLayout>();
            layout.Resize = () => ResizeCollectionGrid(viewport, content, grid, cards.Count);
            Rebuild();
        }

        private void BuildBagChrome(Transform shell)
        {
            var resources = UIKit.Rect(shell, "BagResources");
            UIKit.Anchor(resources, new Vector2(.50f, 1), Vector2.one, new Vector2(0, -68), new Vector2(-22, -15));
            string[] keys = { "food", "timber", "stone", "gold", "gems" };
            for (int i = 0; i < keys.Length; i++)
            {
                string key = keys[i];
                var chip = UIKit.Box(resources, "BagResource_" + key, Color.white);
                HudArt.Dress(chip, HudArt.ButtonNavy);
                UIKit.Anchor(chip.rectTransform, new Vector2(i / 5f, 0), new Vector2((i + 1) / 5f, 1),
                    new Vector2(5, 0), new Vector2(-5, 0));
                HudArt.IconImage(chip.transform, key, new Vector2(27, 0), 42, new Vector2(0, .5f));
                var count = UIKit.Label(chip.transform, resourceTexts[key].text, 24, UIKit.Parchment, TextAnchor.MiddleRight, FontStyle.Bold);
                count.name = "Amount";
                UIKit.Stretch(count.rectTransform, 56, 0, 12, 0);
                FitLabel(count, 15, 24);
            }
            var dock = UIKit.Box(shell, "BagNavigation", Color.white);
            HudArt.Dress(dock, HudArt.ButtonNavy);
            UIKit.Anchor(dock.rectTransform, new Vector2(.57f, 0), Vector2.right, new Vector2(0, 0), new Vector2(0, 112));
            var links = new (string label, string icon, Action action)[]
            {
                ("Campaign", "campaign", () => _ = flow.OpenCampaign()),
                ("Heroes", "heroes", ShowHeroes), ("Bag", "bag", () => {}),
                ("Guild", "guild", () => _ = ShowGuild()), ("Shop", "shop", ShowShop),
                ("City", "city", () => { if (IsCityVisible) ClosePanel(); else ToggleCityView(); })
            };
            for (int i = 0; i < links.Length; i++)
            {
                var link = links[i];
                var button = UIKit.Button(dock.transform, link.label, link.action, Color.white, 24);
                button.name = "BagNav_" + link.label;
                HudArt.Dress(button.GetComponent<Image>(), i == 2 ? HudArt.BagGold : HudArt.ButtonNavy);
                UIKit.Anchor((RectTransform)button.transform, new Vector2(i / 6f, 0), new Vector2((i + 1) / 6f, 1),
                    new Vector2(3, 8), new Vector2(-3, -8));
                HudArt.IconImage(button.transform, link.icon, new Vector2(0, 16), 48, new Vector2(.5f, .5f));
                var text = button.GetComponentInChildren<Text>();
                UIKit.Display(text);
                UIKit.Stretch(text.rectTransform, 3, 4, 3, 57);
                FitLabel(text, 16, 24);
            }
        }

        private static void DrawBagArt(RectTransform parent, string icon, Color accent)
        {
            parent.GetComponent<Image>().color = new Color(.055f, .11f, .17f);
            var glow = UIKit.Box(parent, "Item light", new Color(accent.r, accent.g, accent.b, .68f));
            glow.sprite = HudArt.Glow;
            glow.raycastTarget = false;
            UIKit.Stretch(glow.rectTransform);
            var image = UIKit.Box(parent, "Item illustration", Color.white);
            image.sprite = HudArt.BagItem(icon);
            image.preserveAspect = true;
            image.raycastTarget = false;
            UIKit.Anchor(image.rectTransform, new Vector2(.10f, .10f), new Vector2(.90f, .90f), Vector2.zero, Vector2.zero);
        }

        private static void ResizeCollectionGrid(RectTransform viewport, RectTransform content, GridLayoutGroup grid, int count)
        {
            int columns = Mathf.Clamp(Mathf.FloorToInt(viewport.rect.width / 178f), 2, 5);
            float width = Mathf.Max(1, (viewport.rect.width - (columns - 1) * 10) / columns);
            grid.constraintCount = columns;
            grid.cellSize = new Vector2(width, width * 1.17f);
            int rows = Mathf.CeilToInt(count / (float)columns);
            content.sizeDelta = new Vector2(0, Mathf.Max(viewport.rect.height, rows * grid.cellSize.y + Mathf.Max(0, rows - 1) * 10));
        }

        private RectTransform AddCollectionCard(Transform parent, CollectionEntry entry, Action select, bool bag)
        {
            var button = UIKit.Button(parent, "", select, Color.white);
            button.name = "CollectionCard_" + entry.Id;
            var root = (RectTransform)button.transform;
            var art = UIKit.Box(root, "Artwork", entry.Accent);
            UIKit.Anchor(art.rectTransform, Vector2.zero, Vector2.one, new Vector2(7, 66), new Vector2(-7, -7));
            art.raycastTarget = false;
            if (bag) DrawBagArt(art.rectTransform, entry.Icon, entry.Accent);
            else DrawCollectionArt(art.rectTransform, entry.Art, entry.Icon);
            var name = CollectionText(root, entry.Name, 24, UIKit.Parchment, Vector2.zero, Vector2.right, new Vector2(8, 34), new Vector2(-8, 66));
            FitLabel(name, 17, 24);
            CollectionText(root, entry.Caption, 22, UIKit.Gold, Vector2.zero, Vector2.right, new Vector2(5, 6), new Vector2(-5, 34));
            return root;
        }

        private static void DrawCollectionArt(RectTransform parent, string art, string icon)
        {
            if (!string.IsNullOrEmpty(art))
            {
                parent.gameObject.AddComponent<RectMask2D>();
                var portrait = UIKit.Picture(parent, art);
                UIKit.Stretch(portrait.rectTransform);
                if (portrait.texture != null)
                {
                    var fit = portrait.gameObject.AddComponent<AspectRatioFitter>();
                    var rect = portrait.rectTransform;
                    rect.anchorMin = new Vector2(0, 1);
                    rect.anchorMax = Vector2.one;
                    rect.pivot = new Vector2(.5f, 1);
                    rect.anchoredPosition = Vector2.zero;
                    rect.sizeDelta = Vector2.zero;
                    fit.aspectMode = AspectRatioFitter.AspectMode.WidthControlsHeight;
                    fit.aspectRatio = portrait.texture.width / (float)portrait.texture.height;
                    return;
                }
            }
            var image = UIKit.Box(parent, "Icon", Color.white);
            image.sprite = HudArt.Icon(icon);
            image.preserveAspect = true;
            image.raycastTarget = false;
            UIKit.Anchor(image.rectTransform, new Vector2(.18f, .18f), new Vector2(.82f, .82f), Vector2.zero, Vector2.zero);
        }

        private static Text CollectionText(Transform parent, string text, int size, Color color,
            Vector2 min, Vector2 max, Vector2 insetMin = default, Vector2 insetMax = default)
        {
            var label = UIKit.Label(parent, text, size, color);
            UIKit.Anchor(label.rectTransform, min, max, insetMin, insetMax);
            return label;
        }

        private static void FitLabel(Text label, int minimum, int maximum)
        {
            label.resizeTextForBestFit = true;
            label.resizeTextMinSize = minimum;
            label.resizeTextMaxSize = maximum;
            label.verticalOverflow = VerticalWrapMode.Truncate;
        }

        private Button CollectionAction(Transform parent, string label, Action action, float min = .08f, float max = .92f)
        {
            var button = UIKit.Button(parent, label, action, Color.white, 26);
            if (OpenPanel == "bag") HudArt.Dress(button.GetComponent<Image>(), HudArt.BagGreen);
            else DressNationButton(button, true);
            UIKit.Anchor((RectTransform)button.transform, new Vector2(min, 0), new Vector2(max, 0),
                new Vector2(4, 18), new Vector2(-4, 114));
            FitLabel(button.GetComponentInChildren<Text>(), 18, 26);
            return button;
        }
    }

    internal sealed class CollectionGridLayout : MonoBehaviour
    {
        internal Action Resize;
        private void OnRectTransformDimensionsChange() => Resize?.Invoke();
    }
}
