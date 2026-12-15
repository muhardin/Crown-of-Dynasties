using System;
using System.Collections.Generic;
using CrownOfDynasties.Core;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Draws the three-ring Kingdom (placeholder art: shapes and colours) and handles pan, pinch and
    // scroll zoom, and taps. Everything lives in one "world" RectTransform whose scale and offset
    // are the camera, so panning moves one transform. Map units are fixed; markers are
    // counter-scaled to stay readable at any zoom.
    public class KingdomMapView : MonoBehaviour, IBeginDragHandler, IDragHandler, IEndDragHandler, IPointerClickHandler, IScrollHandler
    {
        public readonly MapCamera Cam = new MapCamera();
        public MapViewResponse Data { get; private set; }
        public string SelectedId { get; private set; }

        public event Action<MapTile> TileTapped;
        public event Action<MapCastle> CastleTapped;
        public event Action<LiveClash> ClashTapped; // package 58: crossed swords on a battle in the last five minutes
        public event Action<Vector2> EmptyTapped;
        public event Action ViewChanged;

        private const float U = MapCamera.BasePixelsPerUnit; // pixels per map unit inside the world
        private const float DecoChunk = 15f;

        private RectTransform viewport, world, bgLayer, decoLayer, roadLayer, lineLayer, tileLayer, castleLayer, tokenLayer, labelLayer;
        private readonly List<RectTransform> markers = new List<RectTransform>();
        private readonly List<GameObject> distantCastleLabels = new();
        private readonly List<GameObject> zoomLabels = new List<GameObject>();
        private readonly Dictionary<Vector2Int, GameObject> decoChunks = new Dictionary<Vector2Int, GameObject>();
        private readonly List<(MapMarch march, Vector2[] path, RectTransform token, Text caption)> tokens = new List<(MapMarch, Vector2[], RectTransform, Text)>();
        private RectTransform selection;
        private Vector2 frontierCenter;
        private bool frontierPainted;
        private double serverOffset;
        private bool dragging;
        private float lastPinch;
        private Canvas canvas;

        public double ServerNow => Time.realtimeSinceStartupAsDouble + serverOffset;

        // ------------------------------------------------------------------ colours

        public static readonly Color Sea = new Color(0.07f, 0.26f, 0.31f);
        public static readonly Color Sand = new Color(0.86f, 0.8f, 0.6f);
        public static readonly Color Starter = new Color(0.45f, 0.51f, 0.29f);
        public static readonly Color GuildZone = new Color(0.34f, 0.44f, 0.27f);
        public static readonly Color Imperial = new Color(0.48f, 0.48f, 0.34f);
        public static readonly Color Plaza = new Color(0.86f, 0.76f, 0.46f);
        public static readonly Color Stone = new Color(0.62f, 0.6f, 0.56f);
        public static readonly Color Road = new Color(0.71f, 0.60f, 0.41f);
        public static readonly Color MyMarch = new Color(0.48f, 0.90f, 0.72f);
        public static readonly Color OtherMarch = new Color(0.98f, 0.5f, 0.38f);
        public static readonly Color GuildMarch = new Color(0.95f, 0.8f, 0.35f);
        public static readonly Color Food = new Color(0.93f, 0.8f, 0.3f);
        public static readonly Color Timber = new Color(0.45f, 0.33f, 0.2f);

        public static Color NationColor(string nation)
        {
            switch (nation)
            {
                case "indonesia": return new Color(0.88f, 0.66f, 0.2f);  // Majapahit gold
                case "malaysia": return new Color(0.2f, 0.33f, 0.75f);   // Melaka royal blue
                case "china": return new Color(0.78f, 0.2f, 0.16f);
                case "japan": return new Color(0.85f, 0.85f, 0.88f);
                case "germany": return new Color(0.45f, 0.47f, 0.52f);
                case "thailand": return new Color(0.92f, 0.78f, 0.35f);  // temple gold
                case "vietnam": return new Color(0.62f, 0.4f, 0.2f);     // bronze
                case "turkey": return new Color(0.7f, 0.12f, 0.2f);      // Ottoman red
                case "britain": return new Color(0.16f, 0.24f, 0.45f);   // navy
                default: return new Color(0.6f, 0.6f, 0.6f);
            }
        }

        // ------------------------------------------------------------------ build

        public static KingdomMapView Build(Transform parent)
        {
            var vp = UIKit.Box(parent, "KingdomMap", Sea);
            UIKit.Stretch(vp.rectTransform);
            vp.gameObject.AddComponent<RectMask2D>();
            var view = vp.gameObject.AddComponent<KingdomMapView>();
            view.viewport = vp.rectTransform;
            view.canvas = vp.canvas;

            view.world = UIKit.Rect(vp.transform, "World");
            view.world.anchorMin = view.world.anchorMax = new Vector2(0.5f, 0.5f);
            view.world.pivot = Vector2.zero;
            view.world.sizeDelta = Vector2.zero;

            view.bgLayer = view.Layer("Background");
            view.decoLayer = view.Layer("Terrain");
            view.roadLayer = view.Layer("Roads");
            view.lineLayer = view.Layer("MarchLines");
            view.tileLayer = view.Layer("Tiles");
            view.castleLayer = view.Layer("Castles");
            view.tokenLayer = view.Layer("Marches");
            view.labelLayer = view.Layer("Labels");
            view.BuildStaticMap();
            view.ApplyCamera();
            return view;
        }

        public void PaintFrontier(Vector2 center)
        {
            var texture = Resources.Load<Texture2D>("Art/frontier-world-terrain");
            if (texture == null || frontierPainted) return;
            frontierCenter = center;
            frontierPainted = true;
            foreach (var chunk in decoChunks.Values)
            {
                chunk.SetActive(false);
                Destroy(chunk);
            }
            decoChunks.Clear();
            var art = UIKit.Rect(bgLayer, "FrontierTerrain");
            art.anchorMin = art.anchorMax = Vector2.zero;
            art.sizeDelta = new Vector2(136f, 76.5f) * U;
            art.anchoredPosition = center * U;
            var surface = art.gameObject.AddComponent<FrontierTerrainImage>();
            surface.texture = texture;
            surface.MapCenter = center;
            surface.MapSize = art.sizeDelta / U;
            surface.raycastTarget = false;
        }

        private static Texture2D mapArtwork;
        private static bool MapArt(Transform parent, int cell, Vector2 offset, Vector2 size)
        {
            if (mapArtwork == null) mapArtwork = Resources.Load<Texture2D>("Art/frontier-map-pieces");
            if (mapArtwork == null) return false;
            var art = UIKit.Rect(parent, "IsometricArt");
            UIKit.Place(art, offset, size);
            var image = art.gameObject.AddComponent<RawImage>();
            image.texture = mapArtwork;
            image.uvRect = ArtCell(cell);
            image.raycastTarget = false;
            return true;
        }

        private static Rect ArtCell(int cell) => new Rect((cell % 3 + 0.004f) / 3f, (1 - cell / 3 + 0.004f) / 2f, 0.992f / 3f, 0.992f / 2f);

        private static Texture2D landmarks;
        private static Rect LandmarkCell(int cell) =>
            new((cell % 3 + .005f) / 3f, (2 - cell / 3 + .005f) / 3f, .99f / 3f, .99f / 3f);

        private static RawImage Landmark(Transform parent, int cell, Vector2 offset, Vector2 size)
        {
            landmarks ??= Resources.Load<Texture2D>("Art/kingdom-landmarks");
            if (landmarks == null) return null;
            var art = UIKit.Rect(parent, "PaintedLandmark");
            UIKit.Place(art, offset, size);
            var image = art.gameObject.AddComponent<RawImage>();
            image.texture = landmarks;
            image.uvRect = LandmarkCell(cell);
            image.raycastTarget = false;
            return image;
        }

        private RectTransform Layer(string name)
        {
            var rt = UIKit.Rect(world, name);
            rt.anchorMin = rt.anchorMax = Vector2.zero;
            rt.pivot = Vector2.zero;
            rt.sizeDelta = Vector2.zero;
            return rt;
        }

        private static Image Disc(Transform parent, string name, Vector2 mapCenter, float radius, Color color, Sprite sprite = null)
        {
            var img = UIKit.Box(parent, name, color);
            img.sprite = sprite ?? BigCircle;
            img.raycastTarget = false;
            UIKit.Place(img.rectTransform, Vector2.zero, new Vector2(radius * 2f * U, radius * 2f * U));
            img.rectTransform.anchorMin = img.rectTransform.anchorMax = Vector2.zero;
            img.rectTransform.anchoredPosition = mapCenter * U;
            return img;
        }

        private static Image Segment(Transform parent, Vector2 a, Vector2 b, float widthUnits, Color color)
        {
            var img = UIKit.Box(parent, "Seg", color);
            img.raycastTarget = false;
            var rt = img.rectTransform;
            rt.anchorMin = rt.anchorMax = Vector2.zero;
            rt.pivot = new Vector2(0.5f, 0.5f);
            Vector2 d = b - a;
            rt.sizeDelta = new Vector2(d.magnitude * U, widthUnits * U);
            rt.anchoredPosition = (a + b) * 0.5f * U;
            rt.localRotation = Quaternion.Euler(0, 0, Mathf.Atan2(d.y, d.x) * Mathf.Rad2Deg);
            return img;
        }

        private void BuildStaticMap()
        {
            var c = KingdomMapMath.Center;
            Disc(bgLayer, "Shallows", c, 300f, new Color(0.2f, 0.58f, 0.7f));
            Disc(bgLayer, "Coast", c, 293f, Sand);
            var meadow = Resources.Load<Texture2D>("Art/map-meadow-tile");
            if (meadow != null)
            {
                // Painted meadow over the whole kingdom; painted forests, hills and rice terraces on top.
                meadow.wrapMode = TextureWrapMode.Repeat;
                var ground = UIKit.Rect(bgLayer, "KingdomTerrain");
                ground.anchorMin = ground.anchorMax = Vector2.zero;
                ground.sizeDelta = new Vector2(576f, 576f) * U;
                ground.anchoredPosition = c * U;
                var paint = ground.gameObject.AddComponent<PaintedGround>();
                paint.texture = meadow;
                paint.raycastTarget = false;
                groundPainted = true;
            }
            else Disc(bgLayer, "KingdomTerrain", c, 288f, Color.white, TerrainSprite);
            Disc(bgLayer, "WonderPlaza", c, 25f, Plaza);
            Disc(bgLayer, "OuterWall", c, 181.5f, Stone, RingSprite(0.018f));
            Disc(bgLayer, "ImperialWall", c, 91.5f, Stone, RingSprite(0.03f));
            Disc(bgLayer, "WonderMoat", c, 26.5f, new Color(0.2f, 0.6f, 0.75f), RingSprite(0.09f));

            // Roads: Starter Lands -> outer passes -> imperial gates -> Wonder.
            for (int i = 0; i < 4; i++)
            {
                float aOuter = (45f + 90f * i) * Mathf.Deg2Rad;
                Vector2 outer = c + 180f * new Vector2(Mathf.Cos(aOuter), Mathf.Sin(aOuter));
                Vector2 coast = c + 272f * new Vector2(Mathf.Cos(aOuter), Mathf.Sin(aOuter));
                Segment(roadLayer, coast, outer, 2.4f, Road);
                for (int k = 0; k < 2; k++)
                {
                    float aInner = (90f * ((i + k) % 4)) * Mathf.Deg2Rad;
                    Segment(roadLayer, outer, c + 90f * new Vector2(Mathf.Cos(aInner), Mathf.Sin(aInner)), 2.2f, Road);
                }
                float aGate = (90f * i) * Mathf.Deg2Rad;
                Vector2 gate = c + 90f * new Vector2(Mathf.Cos(aGate), Mathf.Sin(aGate));
                Segment(roadLayer, gate, c + 25f * new Vector2(Mathf.Cos(aGate), Mathf.Sin(aGate)), 2.6f, Road);
            }

            // The Central Wonder: a stacked gold-and-jade palace.
            wonderBase = Disc(bgLayer, "WonderBase", c, 13f, new Color(0.78f, 0.7f, 0.5f));
            wonderHall = Disc(bgLayer, "WonderHall", c, 9f, new Color(0.95f, 0.82f, 0.35f));
            wonderDome = Disc(bgLayer, "WonderDome", c, 5f, new Color(0.25f, 0.85f, 0.5f));
            for (int i = 0; i < 4; i++)
            {
                float a = (45f + 90f * i) * Mathf.Deg2Rad;
                wonderSpires.Add(Disc(bgLayer, "WonderSpire", c + 15f * new Vector2(Mathf.Cos(a), Mathf.Sin(a)), 2.6f, new Color(0.25f, 0.85f, 0.5f)));
            }
            // Painted palace on top of the coloured base (the base keeps the holder's colour).
            var wonderArtRoot = UIKit.Rect(bgLayer, "WonderArt");
            wonderArtRoot.anchorMin = wonderArtRoot.anchorMax = Vector2.zero;
            wonderArtRoot.sizeDelta = Vector2.zero;
            wonderArtRoot.anchoredPosition = (c + new Vector2(0, 3f)) * U;
            wonderArt = Landmark(wonderArtRoot, 0, Vector2.zero, new Vector2(64f, 64f) * U);
            if (wonderArt != null || MapArt(wonderArtRoot, 1, Vector2.zero, new Vector2(56f, 51f) * U))
            {
                wonderArt ??= wonderArtRoot.GetComponentInChildren<RawImage>();
                wonderBase.color = new Color(1f, 0.85f, 0.45f, 0.55f);
                wonderHall.gameObject.SetActive(false);
                wonderDome.gameObject.SetActive(false);
                foreach (var sp in wonderSpires) sp.gameObject.SetActive(false);
            }
            for (int i = 0; i < 4; i++)
            {
                Vector2 heading = i == 0 ? Vector2.right : i == 1 ? Vector2.up : i == 2 ? Vector2.left : Vector2.down;
                var roadEnd = Marker(roadLayer, c + heading * 29f, "WonderBridge");
                var bridge = Landmark(roadEnd, 8, Vector2.zero, new Vector2(12f, 12f) * U);
                if (bridge != null && i % 2 == 1) bridge.rectTransform.localRotation = Quaternion.Euler(0f, 0f, 90f);
            }
            wonderLabel = AddMarkerLabel(c + new Vector2(0, -19f), "Central Wonder", 26, UIKit.Gold, true, alwaysShow: true);

            // Passes and gates.
            string[] outerNames = { "North-East Pass", "North-West Pass", "South-West Pass", "South-East Pass" };
            string[] innerNames = { "East Gate", "North Gate", "West Gate", "South Gate" };
            for (int i = 0; i < 4; i++)
            {
                float a1 = (45f + 90f * i) * Mathf.Deg2Rad;
                AddGate(c + 180f * new Vector2(Mathf.Cos(a1), Mathf.Sin(a1)), outerNames[i]);
                float a2 = (90f * i) * Mathf.Deg2Rad;
                AddGate(c + 90f * new Vector2(Mathf.Cos(a2), Mathf.Sin(a2)), innerNames[i]);
            }

            // Ring names, shown when zoomed out.
            AddMarkerLabel(c + new Vector2(0, 230f), "STARTER LANDS", 30, new Color(1, 1, 1, 0.75f), true, alwaysShow: true);
            AddMarkerLabel(c + new Vector2(0, 135f), "GUILD ZONES", 30, new Color(1, 1, 1, 0.75f), true, alwaysShow: true);
            AddMarkerLabel(c + new Vector2(0, 55f), "IMPERIAL RING", 28, new Color(1, 1, 1, 0.8f), true, alwaysShow: true);

            selection = UIKit.Dot(tokenLayer, "Selection", new Color(1f, 0.86f, 0.49f, 0.90f), 102f).rectTransform;
            selection.GetComponent<Image>().sprite = RingSprite(0.065f);
            selection.anchorMin = selection.anchorMax = Vector2.zero;
            selection.gameObject.SetActive(false);
        }

        private void AddGate(Vector2 p, string label)
        {
            var root = Marker(labelLayer, p, "Gate");
            var tower = UIKit.Box(root, "Tower", new Color(0.45f, 0.43f, 0.4f));
            UIKit.Place(tower.rectTransform, Vector2.zero, new Vector2(46, 46));
            tower.raycastTarget = false;
            var arch = UIKit.Box(tower.transform, "Arch", new Color(0.18f, 0.16f, 0.14f));
            UIKit.Place(arch.rectTransform, new Vector2(0, -8), new Vector2(18, 26));
            arch.raycastTarget = false;
            var t = UIKit.Label(root, label, 20, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Place(t.rectTransform, new Vector2(0, -40), new Vector2(260, 30));
            t.gameObject.AddComponent<Shadow>();
            zoomLabels.Add(t.gameObject);
        }

        private RectTransform Marker(Transform layer, Vector2 mapPos, string name)
        {
            var rt = UIKit.Rect(layer, name);
            rt.anchorMin = rt.anchorMax = Vector2.zero;
            rt.pivot = new Vector2(0.5f, 0.5f);
            rt.sizeDelta = Vector2.zero;
            rt.anchoredPosition = mapPos * U;
            markers.Add(rt);
            return rt;
        }

        private Text AddMarkerLabel(Vector2 mapPos, string text, int size, Color color, bool bold, bool alwaysShow)
        {
            var root = Marker(labelLayer, mapPos, "Label");
            var t = UIKit.Label(root, text, size, color, TextAnchor.MiddleCenter, bold ? FontStyle.Bold : FontStyle.Normal);
            UIKit.Place(t.rectTransform, Vector2.zero, new Vector2(520, 44));
            t.gameObject.AddComponent<Shadow>();
            if (!alwaysShow) zoomLabels.Add(t.gameObject);
            return t;
        }

        // Package 16: after a Throne War the Wonder takes the winning Guild's national form.
        private Text wonderLabel;
        private Image wonderBase, wonderHall, wonderDome;
        private RawImage wonderArt;
        private bool groundPainted;
        private readonly List<Image> wonderSpires = new List<Image>();
        public string WonderForm { get; private set; } = "";
        private string wonderBaseLabel = "Central Wonder";

        // While a Throne War battle is on, the holder and garrison show under the Wonder's name.
        private void ApplyWonderHolder(MapWonder w)
        {
            if (wonderLabel == null) return;
            string holder = w != null && !string.IsNullOrEmpty(w.holderTag) ? $"\n<size=20>[{w.holderTag}] holds it · {w.garrison} troops</size>"
                : w != null && w.phase == "battle" ? "\n<size=20>Throne War: unclaimed</size>" : "";
            wonderLabel.text = wonderBaseLabel + holder;
        }

        private void ApplyWonderForm(MapWonder w)
        {
            string nation = w != null && !string.IsNullOrEmpty(w.nation) ? w.nation : "";
            if (wonderLabel == null || nation == WonderForm) return;
            WonderForm = nation;
            wonderBaseLabel = w != null && !string.IsNullOrEmpty(w.label) ? w.label : "Central Wonder";
            wonderLabel.text = wonderBaseLabel;
            // UI Kit v1 (§22.8): one shared Wonder model for every nation. The winner shows only through
            // tokens: the castle skin (dome/spires) and an accent rim, banners and the crest. Never a
            // per-nation building.
            bool themed = nation != "";
            Color accent = themed ? UITheme.AccentOf(nation) : new Color(0.25f, 0.85f, 0.5f);
            wonderBase.color = themed ? new Color(accent.r, accent.g, accent.b, 0.55f) : wonderArt != null ? new Color(1f, 0.85f, 0.45f, 0.55f) : new Color(0.78f, 0.7f, 0.5f);
            if (wonderArt != null) wonderArt.uvRect = wonderArt.texture == landmarks ? LandmarkCell(0) : ArtCell(1);
            wonderHall.color = new Color(0.95f, 0.82f, 0.35f);
            wonderDome.color = accent;
            foreach (var sp in wonderSpires) sp.color = accent;
            if (wonderTokens == null)
            {
                wonderTokens = UIKit.Rect(wonderBase.transform.parent, "WonderTokens");
                wonderTokens.anchorMin = wonderBase.rectTransform.anchorMin;
                wonderTokens.anchorMax = wonderBase.rectTransform.anchorMax;
                wonderTokens.sizeDelta = Vector2.zero;
                wonderTokens.anchoredPosition = wonderBase.rectTransform.anchoredPosition;
                foreach (var (name, x) in new[] { ("WonderBannerLeft", -24f), ("WonderBannerRight", 24f) })
                {
                    var banner = UIKit.Box(wonderTokens, name, Color.white);
                    banner.sprite = HudArt.CastleBanner;
                    banner.raycastTarget = false;
                    UIKit.Place(banner.rectTransform, new Vector2(x, 20f) * U, new Vector2(14f, 14f) * U);
                }
                var crest = UIKit.Box(wonderTokens, "WonderCrest", Color.white);
                crest.raycastTarget = false;
                crest.preserveAspect = true;
                UIKit.Place(crest.rectTransform, new Vector2(0, -12f) * U, new Vector2(14f, 14f) * U);
            }
            wonderTokens.gameObject.SetActive(themed);
            if (themed)
            {
                wonderTokens.Find("WonderBannerLeft").GetComponent<Image>().color = accent;
                wonderTokens.Find("WonderBannerRight").GetComponent<Image>().color = accent;
                wonderTokens.Find("WonderCrest").GetComponent<Image>().sprite = HudArt.Icon(UITheme.CrestOf(nation));
            }
        }

        private RectTransform wonderTokens;
        public Transform WonderTokens => wonderTokens;

        // ------------------------------------------------------------------ data

        public void SetData(MapViewResponse data)
        {
            Data = data;
            serverOffset = data.now - Time.realtimeSinceStartupAsDouble;
            if (data.map != null) { ApplyWonderForm(data.map.wonder); ApplyWonderHolder(data.map.wonder); }
            RebuildDynamic();
        }

        private readonly List<RectTransform> dynamicMarkers = new List<RectTransform>();
        private readonly List<GameObject> territoryShapes = new List<GameObject>(); // package 58

        private void RebuildDynamic()
        {
            foreach (var m in dynamicMarkers) if (m != null) { markers.Remove(m); zoomLabels.RemoveAll(g => g == null || g.transform.IsChildOf(m)); distantCastleLabels.RemoveAll(g => g == null || g.transform.IsChildOf(m)); Destroy(m.gameObject); }
            dynamicMarkers.Clear();
            UIKit.Clear(lineLayer);
            tokens.Clear();
            foreach (var g in territoryShapes) if (g != null) Destroy(g);
            territoryShapes.Clear();
            if (Data == null) return;

            if (Data.tiles != null) foreach (var t in Data.tiles) BuildTile(t);
            if (Data.castles != null) foreach (var c in Data.castles) BuildCastle(c);
            if (Data.overlays != null)
            {
                if (Data.overlays.citadels != null) foreach (var c in Data.overlays.citadels) BuildCitadel(c);
                if (Data.overlays.pins != null) foreach (var p in Data.overlays.pins) BuildPin(p);
                if (Data.overlays.tactics != null) BuildTactics(Data.overlays.tactics);
            }
            BuildTerritory(Data.territory); // package 58
            BuildClashes(Data.clashes);     // package 58
            BuildLairs(Data.lairs);         // package 59
            BuildGlory(Data.glory);         // package 60
            var all = new List<MapMarch>();
            if (Data.mine != null && Data.mine.marches != null) all.AddRange(Data.mine.marches);
            if (Data.marches != null) all.AddRange(Data.marches);
            foreach (var m in all) BuildMarch(m);
            ApplyCamera();
            UpdateSelection();
        }

        private RectTransform DynamicMarker(Transform layer, Vector2 p, string name)
        {
            var rt = Marker(layer, p, name);
            dynamicMarkers.Add(rt);
            return rt;
        }

        private void Badge(Transform parent, Vector2 at, int level)
        {
            var ring = UIKit.Dot(parent, "BadgeRing", UIKit.Gold, 34);
            ring.rectTransform.anchoredPosition = at;
            var inner = UIKit.Dot(ring.transform, "Badge", new Color(0.1f, 0.1f, 0.14f), 28);
            var t = UIKit.Label(inner.transform, level.ToString(), 18, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(t.rectTransform);
        }

        private void BuildTile(MapTile t)
        {
            if (t.IsMonster) { BuildMonster(t); return; }
            var root = DynamicMarker(tileLayer, t.V, t.id);
            var group = root.gameObject.AddComponent<CanvasGroup>();
            group.alpha = t.depleted ? 0.45f : 1f;
            bool food = t.kind == "food";
            int plotCell = t.kind == "stone" || t.kind == "ore" || t.kind == "gold" ? 5 : food ? 3 : 4;
            if (Landmark(root, plotCell, new Vector2(0, 12), new Vector2(132, 132)) == null
                && !MapArt(root, food ? 2 : 3, new Vector2(0, 12), new Vector2(124, 112)))
            {
                var plot = UIKit.Box(root, "Plot", food ? Food : Timber);
                UIKit.Place(plot.rectTransform, Vector2.zero, new Vector2(52, 42));
                plot.raycastTarget = false;
            }
            Badge(root, new Vector2(-30, 22), t.level);
            if (t.occupiedBy != null && t.occupiedBy.Present)
            {
                var flag = UIKit.Box(root, "Flag", Data != null && t.occupiedBy.userId == Data.kingdom?.userId ? MyMarch : OtherMarch);
                flag.raycastTarget = false;
                UIKit.Place(flag.rectTransform, new Vector2(26, 30), new Vector2(18, 12));
            }
            string caption = t.depleted ? $"{t.label} (depleted)" : $"{t.label}\n{t.remaining:N0} {(food ? "Food" : "Timber")}";
            var label = UIKit.Label(root, caption, 17, Color.white, TextAnchor.UpperCenter, FontStyle.Bold);
            UIKit.Place(label.rectTransform, new Vector2(0, -44), new Vector2(220, 44));
            label.gameObject.AddComponent<Shadow>();
            zoomLabels.Add(label.gameObject);
        }

        // Hostile encounter site. The server supplies the encounter and its availability.
        private void BuildMonster(MapTile t)
        {
            var root = DynamicMarker(tileLayer, t.V, t.id);
            var group = root.gameObject.AddComponent<CanvasGroup>();
            group.alpha = t.alive ? 1f : 0.35f;
            var lair = UIKit.Dot(root, "Lair", new Color(0.35f, 0.12f, 0.1f, 0.55f), 70);
            lair.raycastTarget = false;
            var lairRing = UIKit.Dot(root, "LairRing", new Color(0.86f, 0.25f, 0.2f, 0.9f), 70);
            lairRing.sprite = RingSprite(0.06f);
            lairRing.raycastTarget = false;
            if (Landmark(root, 6, new Vector2(0, 14), new Vector2(128, 128)) == null && !MapArt(root, 4, new Vector2(0, 14), new Vector2(116, 110)))
            {
                var body = UIKit.Dot(root, "LairMarker", new Color(0.56f, 0.23f, 0.14f), 46);
                body.raycastTarget = false;
            }
            Badge(root, new Vector2(-30, 26), t.level);
            if (t.occupiedBy != null && t.occupiedBy.Present)
            {
                var flag = UIKit.Box(root, "Flag", Data != null && t.occupiedBy.userId == Data.kingdom?.userId ? MyMarch : OtherMarch);
                flag.raycastTarget = false;
                UIKit.Place(flag.rectTransform, new Vector2(28, 30), new Vector2(18, 12));
            }
            string caption = t.alive ? $"{t.label}\nPower {t.power:N0}" : $"{t.label} (slain)";
            var label = UIKit.Label(root, caption, 17, new Color(1f, 0.86f, 0.8f), TextAnchor.UpperCenter, FontStyle.Bold);
            UIKit.Place(label.rectTransform, new Vector2(0, -44), new Vector2(220, 44));
            label.gameObject.AddComponent<Shadow>();
            zoomLabels.Add(label.gameObject);
        }

        private void BuildCastle(MapCastle c)
        {
            var root = DynamicMarker(castleLayer, c.V, c.id);
            if (c.mine)
            {
                var homeRing = UIKit.Dot(root, "HomeRing", new Color(0.94f, 0.75f, 0.42f, 0.86f), 104);
                homeRing.sprite = RingSprite(0.038f);
                homeRing.rectTransform.anchoredPosition = Vector2.zero;
            }
            var artCell = c.nation == "malaysia" ? 0 : c.nation == "indonesia" ? 1 : -1;
            if (artCell < 0 || (Landmark(root, artCell == 0 ? 2 : 1, new Vector2(0, 17), new Vector2(152, 152)) == null
                && !MapArt(root, artCell, new Vector2(0, 15), new Vector2(154, 140))))
            {
                Color col = NationColor(c.nation);
                var foundation = UIKit.Dot(root, "Foundation", new Color(0.12f, 0.16f, 0.12f, 0.82f), 96);
                UIKit.Place(foundation.rectTransform, new Vector2(0, -12), new Vector2(96, 46));
                var keep = UIKit.Box(root, "Keep", Color.Lerp(col, new Color(0.68f, 0.58f, 0.42f), 0.48f));
                keep.raycastTarget = false;
                UIKit.Place(keep.rectTransform, Vector2.zero, new Vector2(56, 48));
                var roof = UIKit.Box(keep.transform, "Roof", Color.Lerp(col, Color.black, 0.35f));
                roof.raycastTarget = false;
                UIKit.Place(roof.rectTransform, new Vector2(0, 27), new Vector2(48, 17));
                var ridge = UIKit.Box(roof.transform, "Ridge", Color.Lerp(col, UIKit.Gold, 0.38f));
                ridge.raycastTarget = false;
                UIKit.Place(ridge.rectTransform, new Vector2(0, 7), new Vector2(39, 4));
                for (int i = -1; i <= 1; i += 2)
                {
                    var tower = UIKit.Box(keep.transform, "Tower", Color.Lerp(col, Color.white, 0.25f));
                    tower.raycastTarget = false;
                    UIKit.Place(tower.rectTransform, new Vector2(i * 30, 3), new Vector2(16, 48));
                    var cap = UIKit.Box(tower.transform, "TowerCap", Color.Lerp(col, Color.black, 0.35f));
                    cap.raycastTarget = false;
                    UIKit.Place(cap.rectTransform, new Vector2(0, 24), new Vector2(20, 10));
                }
                var door = UIKit.Box(keep.transform, "Door", new Color(0.15f, 0.12f, 0.1f));
                door.raycastTarget = false;
                UIKit.Place(door.rectTransform, new Vector2(0, -12), new Vector2(14, 22));
            }
            Badge(root, new Vector2(-40, 30), Mathf.Max(1, c.level));

            var tag = UIKit.Box(root, "Tag", new Color(0.06f, 0.11f, 0.095f, 0.91f));
            tag.raycastTarget = false;
            UIKit.Place(tag.rectTransform, new Vector2(0, -46), new Vector2(240, 30));
            var t = UIKit.Label(tag.transform, c.mine ? $"{c.label} (you)" : c.label, 18, c.mine ? UIKit.Gold : Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(t.rectTransform, 6, 0, 6, 0);
            if (!c.mine) distantCastleLabels.Add(tag.gameObject);
            if (!string.IsNullOrEmpty(c.banner))
            {
                // Package 53: the castle's banner, a speech bubble everyone on the map sees.
                var bubble = UIKit.Box(root, "Banner", new Color(0.98f, 0.95f, 0.86f, 0.96f));
                bubble.raycastTarget = false;
                UIKit.Place(bubble.rectTransform, new Vector2(0, 92), new Vector2(170, 30));
                Color ink = c.banner == "war" ? new Color(0.65f, 0.12f, 0.08f) : c.banner == "peace" ? new Color(0.12f, 0.45f, 0.25f) : new Color(0.2f, 0.16f, 0.1f);
                var bl = UIKit.Label(bubble.transform, KingdomScreen.BannerText(c.banner), 16, ink, TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Stretch(bl.rectTransform, 4, 0, 4, 0);
                if (!c.mine) distantCastleLabels.Add(bubble.gameObject);
            }
            if (c.bountyGold > 0)
            {
                // Package 45: a Bounty Warrant pays this much Gold to whoever beats the castle.
                var bounty = UIKit.Box(root, "Bounty", new Color(0.55f, 0.12f, 0.08f, 0.95f));
                bounty.raycastTarget = false;
                UIKit.Place(bounty.rectTransform, new Vector2(40, 36), new Vector2(120, 26));
                var bt = UIKit.Label(bounty.transform, $"Bounty {c.bountyGold:N0}", 15, UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Stretch(bt.rectTransform, 4, 0, 4, 0);
            }
            BuildCastleLife(root, c);
        }

        // Package 58: smoke over a castle that fell in the last hour, its shield timer, and the King's statue.
        private void BuildCastleLife(RectTransform root, MapCastle c)
        {
            long now = (long)ServerNow;
            if (c.burningUntil > now)
            {
                for (int i = 0; i < 3; i++)
                {
                    var puff = UIKit.Dot(root, "Smoke_" + i, new Color(0.22f, 0.2f, 0.2f, 0.55f - i * 0.12f), 34 + i * 12);
                    puff.raycastTarget = false;
                    puff.rectTransform.anchoredPosition = new Vector2(-14 + i * 14, 70 + i * 20);
                }
                var fire = UIKit.Dot(root, "Embers", new Color(1f, 0.45f, 0.1f, 0.8f), 22);
                fire.raycastTarget = false;
                fire.rectTransform.anchoredPosition = new Vector2(10, 46);
            }
            if (c.shieldUntil > now)
            {
                var shield = UIKit.Box(root, "ShieldTimer", new Color(0.12f, 0.28f, 0.55f, 0.92f));
                shield.raycastTarget = false;
                UIKit.Place(shield.rectTransform, new Vector2(0, -64), new Vector2(170, 24));
                string until = DateTimeOffset.FromUnixTimeSeconds(c.shieldUntil).ToLocalTime().ToString("HH:mm");
                var sl = UIKit.Label(shield.transform, $"Shield until {until}", 14, new Color(0.82f, 0.92f, 1f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Stretch(sl.rectTransform, 4, 0, 4, 0);
                zoomLabels.Add(shield.gameObject);
            }
            if (!string.IsNullOrEmpty(c.enemyTag))
            {
                // Package 61: a rival lord teleported in for the KvK battle, with a crimson [K#] nameplate.
                var plate = UIKit.Box(root, "InvaderPlate", new Color(0.55f, 0.05f, 0.08f, 0.95f));
                plate.raycastTarget = false;
                UIKit.Place(plate.rectTransform, new Vector2(0, 66), new Vector2(200, 24));
                var pl = UIKit.Label(plate.transform, $"[{c.enemyTag}] {c.label}", 14, new Color(1f, 0.86f, 0.86f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Stretch(pl.rectTransform, 4, 0, 4, 0);
                zoomLabels.Add(plate.gameObject);
            }
            if (c.skin == "supreme" || c.skin == "emperor")
            {
                bool grand = c.skin == "emperor";
                Color aura = grand ? new Color(0.55f, 0.25f, 0.85f, 0.35f) : new Color(1f, 0.82f, 0.2f, 0.35f);
                var ring = UIKit.Dot(root, "EmperorAura", aura, 150);
                ring.raycastTarget = false;
                ring.transform.SetAsFirstSibling();
                var tag = UIKit.Label(root, grand ? "Grand Emperor" : "Supreme Emperor", 15, grand ? new Color(0.85f, 0.7f, 1f) : UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(tag.rectTransform, new Vector2(0, 92), new Vector2(220, 22));
                tag.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(tag.gameObject);
            }
            if (c.statue == "king")
            {
                var plinth = UIKit.Box(root, "KingStatue", new Color(0.62f, 0.58f, 0.5f));
                plinth.raycastTarget = false;
                UIKit.Place(plinth.rectTransform, new Vector2(62, -6), new Vector2(22, 12));
                var figure = UIKit.Dot(root, "KingStatueFigure", UIKit.Gold, 18);
                figure.raycastTarget = false;
                figure.rectTransform.anchoredPosition = new Vector2(62, 10);
                var crown = UIKit.Label(root, "King", 13, UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(crown.rectTransform, new Vector2(62, 30), new Vector2(60, 18));
                crown.gameObject.AddComponent<Shadow>();
            }
        }

        // Package 58: each Guild's territory as squares in its nation colour, with the Guild tag.
        private void BuildTerritory(TerritoryOverlay t)
        {
            if (t == null || t.cells == null || t.size <= 0) return;
            foreach (var c in t.cells)
            {
                Color col = NationColor(c.nation);
                var img = UIKit.Box(roadLayer, "Territory_" + (int)c.x + "_" + (int)c.y, new Color(col.r, col.g, col.b, c.mine ? 0.2f : 0.13f));
                img.raycastTarget = false;
                var rt = img.rectTransform;
                rt.anchorMin = rt.anchorMax = Vector2.zero;
                rt.pivot = Vector2.zero;
                rt.anchoredPosition = new Vector2(c.x, c.y) * U;
                rt.sizeDelta = new Vector2(t.size, t.size) * U;
                rt.SetAsFirstSibling();
                territoryShapes.Add(img.gameObject);
                var lr = DynamicMarker(labelLayer, new Vector2(c.x + t.size / 2f, c.y + t.size - 3), "TerritoryLabel_" + (int)c.x + "_" + (int)c.y);
                var label = UIKit.Label(lr, $"[{c.tag}] territory", 17, Color.Lerp(col, Color.white, 0.55f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(label.rectTransform, Vector2.zero, new Vector2(260, 26));
                label.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(label.gameObject);
            }
        }

        // Package 59: the two Behemoth Lairs (the Leviathan's in blue, the Volcanic Garuda's in fire).
        private void BuildLairs(MapLair[] list)
        {
            if (list == null) return;
            foreach (var l in list)
            {
                if (string.IsNullOrEmpty(l.id)) continue;
                var root = DynamicMarker(castleLayer, new Vector2(l.x, l.y), "Lair_" + l.id);
                Color col = l.id == "leviathan" ? new Color(0.15f, 0.4f, 0.7f, 0.95f) : new Color(0.75f, 0.25f, 0.08f, 0.95f);
                var cave = UIKit.Dot(root, "Cave", new Color(0.1f, 0.08f, 0.07f, 0.92f), 96);
                cave.raycastTarget = false;
                var eye = UIKit.Dot(root, "Beast", col, 56);
                eye.raycastTarget = false;
                eye.rectTransform.anchoredPosition = new Vector2(0, 6);
                var label = UIKit.Label(root, $"{l.name}'s Lair", 17, Color.Lerp(col, Color.white, 0.6f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(label.rectTransform, new Vector2(0, -60), new Vector2(300, 26));
                label.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(label.gameObject);
            }
        }

        // Package 60: the Golden Tri-Realm Trophy in the winning Kingdom's capital, and the emperor's notice.
        private GameObject gloryBanner;
        private void BuildGlory(MapGlory g)
        {
            if (gloryBanner != null) Destroy(gloryBanner);
            gloryBanner = null;
            if (g == null) return;
            if (g.trophy != null && !string.IsNullOrEmpty(g.trophy.name))
            {
                var root = DynamicMarker(castleLayer, new Vector2(g.trophy.x, g.trophy.y), "GoldenTrophy");
                var plinth = UIKit.Box(root, "TrophyPlinth", new Color(0.35f, 0.28f, 0.2f, 0.95f));
                plinth.raycastTarget = false;
                UIKit.Place(plinth.rectTransform, new Vector2(0, -22), new Vector2(54, 16));
                var cup = UIKit.Dot(root, "TrophyCup", UIKit.Gold, 46);
                cup.raycastTarget = false;
                cup.rectTransform.anchoredPosition = new Vector2(0, 8);
                var shine = UIKit.Dot(root, "TrophyShine", new Color(1f, 0.95f, 0.7f, 0.9f), 14);
                shine.raycastTarget = false;
                shine.rectTransform.anchoredPosition = new Vector2(-9, 16);
                var label = UIKit.Label(root, g.trophy.name, 16, UIKit.Gold, TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(label.rectTransform, new Vector2(0, -48), new Vector2(320, 24));
                label.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(label.gameObject);
            }
            if (!string.IsNullOrEmpty(g.notice))
            {
                var box = UIKit.Box(transform, "GloryNotice", new Color(0.18f, 0.1f, 0.28f, 0.88f));
                box.raycastTarget = false;
                var rt = box.rectTransform;
                rt.anchorMin = rt.anchorMax = new Vector2(0.5f, 1f); rt.pivot = new Vector2(0.5f, 1f);
                rt.anchoredPosition = new Vector2(0, -128); rt.sizeDelta = new Vector2(980, 34);
                var t = UIKit.Label(box.transform, g.notice, 16, new Color(1f, 0.9f, 0.6f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Stretch(t.rectTransform, 8, 0, 8, 0);
                gloryBanner = box.gameObject;
            }
        }

        // Package 58: crossed swords on every attack in the last five minutes. A tap opens the battle.
        private void BuildClashes(LiveClash[] list)
        {
            if (list == null) return;
            for (int i = 0; i < list.Length; i++)
            {
                var c = list[i];
                var root = DynamicMarker(tokenLayer, c.V + new Vector2(0, 3), "Clash_" + i);
                var glow = UIKit.Dot(root, "ClashGlow", new Color(0.9f, 0.2f, 0.1f, 0.45f), 58);
                glow.raycastTarget = false;
                for (int k = 0; k < 2; k++)
                {
                    var blade = UIKit.Box(root, "Blade_" + k, new Color(0.92f, 0.9f, 0.85f));
                    blade.raycastTarget = false;
                    UIKit.Place(blade.rectTransform, Vector2.zero, new Vector2(6, 44));
                    blade.rectTransform.localRotation = Quaternion.Euler(0, 0, k == 0 ? 40 : -40);
                }
                var l = UIKit.Label(root, $"{c.attacker} vs {c.defender}", 15, new Color(1f, 0.78f, 0.7f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -38), new Vector2(300, 22));
                l.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(l.gameObject);
            }
        }

        // A Dark Citadel: a dark keep with its level and, when your Guild rallies on it, the rally status.
        private void BuildCitadel(MapCitadel c)
        {
            var root = DynamicMarker(castleLayer, c.V, "Citadel_" + c.id);
            var ring = UIKit.Dot(root, "Ground", new Color(0.18f, 0.1f, 0.22f, 0.85f), 92);
            ring.rectTransform.anchoredPosition = Vector2.zero;
            var keep = UIKit.Box(root, "Keep", new Color(0.32f, 0.18f, 0.38f));
            keep.raycastTarget = false;
            UIKit.Place(keep.rectTransform, new Vector2(0, 6), new Vector2(44, 52));
            var spire = UIKit.Box(keep.transform, "Spire", new Color(0.62f, 0.25f, 0.7f));
            spire.raycastTarget = false;
            UIKit.Place(spire.rectTransform, new Vector2(0, 32), new Vector2(16, 22));
            if (!string.IsNullOrEmpty(c.rally))
            {
                var rr = UIKit.Dot(root, "RallyRing", GuildMarch, 112);
                rr.sprite = RingSprite(0.05f);
                rr.rectTransform.anchoredPosition = Vector2.zero;
            }
            Badge(root, new Vector2(-34, 30), c.level);
            var tag = UIKit.Box(root, "Tag", new Color(0.1f, 0.05f, 0.12f, 0.9f));
            tag.raycastTarget = false;
            UIKit.Place(tag.rectTransform, new Vector2(0, -46), new Vector2(280, 30));
            string rally = c.rally == "gathering" ? " · rally gathering" : c.rally == "marching" ? " · rally marching" : "";
            var t = UIKit.Label(tag.transform, c.label + rally, 17, string.IsNullOrEmpty(rally) ? new Color(0.85f, 0.75f, 0.95f) : GuildMarch, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(t.rectTransform, 6, 0, 6, 0);
            zoomLabels.Add(tag.gameObject);
        }

        // A Guild pin: a small gold flag with its name.
        private void BuildPin(MapPin p)
        {
            var root = DynamicMarker(tokenLayer, p.V, "Pin_" + p.id);
            var pole = UIKit.Box(root, "Pole", new Color(0.2f, 0.16f, 0.1f));
            pole.raycastTarget = false;
            UIKit.Place(pole.rectTransform, new Vector2(0, 14), new Vector2(4, 36));
            var flag = UIKit.Box(root, "Flag", GuildMarch);
            flag.raycastTarget = false;
            UIKit.Place(flag.rectTransform, new Vector2(12, 24), new Vector2(22, 14));
            var t = UIKit.Label(root, p.label, 16, GuildMarch, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Place(t.rectTransform, new Vector2(0, -12), new Vector2(220, 24));
            t.gameObject.AddComponent<Shadow>();
        }

        // ------------------------------------------------------------------ package 42: map tactics

        private readonly List<GameObject> weatherShapes = new List<GameObject>();

        // Fog and monsoon regions are tinted squares under the roads (placeholder art); outposts,
        // lured monsters, the world boss and Guild flares are markers like pins and citadels.
        private void BuildTactics(MapTactics t)
        {
            foreach (var g in weatherShapes) if (g != null) Destroy(g);
            weatherShapes.Clear();
            foreach (var w in t.weather ?? new MapWeather[0])
            {
                var img = UIKit.Box(roadLayer, "Weather_" + w.kind + "_" + (int)w.x + "_" + (int)w.y,
                    w.kind == "fog" ? new Color(0.85f, 0.88f, 0.92f, 0.28f) : new Color(0.25f, 0.4f, 0.75f, 0.22f));
                img.raycastTarget = false;
                var rt = img.rectTransform;
                rt.anchorMin = rt.anchorMax = Vector2.zero;
                rt.pivot = new Vector2(0.5f, 0.5f);
                rt.anchoredPosition = new Vector2(w.x + w.size / 2f, w.y + w.size / 2f) * U;
                rt.sizeDelta = new Vector2(w.size, w.size) * U;
                rt.SetAsFirstSibling();
                weatherShapes.Add(img.gameObject);
                var lr = DynamicMarker(labelLayer, new Vector2(w.x + w.size / 2f, w.y + w.size - 6), "WeatherLabel_" + (int)w.x + "_" + (int)w.y);
                var label = UIKit.Label(lr, w.kind == "fog" ? "Fog" : "Monsoon rain", 18, new Color(0.9f, 0.94f, 1f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(label.rectTransform, Vector2.zero, new Vector2(300, 30));
                label.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(label.gameObject);
            }
            foreach (var o in t.outposts ?? new MapOutpost[0])
            {
                var root = DynamicMarker(tokenLayer, new Vector2(o.x, o.y), "Outpost_" + o.passId);
                var flag = UIKit.Box(root, "Banner", o.mine ? GuildMarch : new Color(0.75f, 0.3f, 0.25f));
                flag.raycastTarget = false;
                UIKit.Place(flag.rectTransform, new Vector2(0, 18), new Vector2(26, 30));
                var l = UIKit.Label(root, $"[{o.tag}] {o.label}", 16, o.mine ? GuildMarch : new Color(1f, 0.75f, 0.7f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -10), new Vector2(240, 24));
                l.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(l.gameObject);
            }
            foreach (var m in t.lures ?? new MapLure[0])
            {
                var root = DynamicMarker(tokenLayer, new Vector2(m.x, m.y), "Lure_" + m.id);
                var body = UIKit.Dot(root, "Monster", new Color(0.55f, 0.2f, 0.15f, 0.95f), 44);
                body.rectTransform.anchoredPosition = Vector2.zero;
                Badge(root, new Vector2(-22, 20), m.level);
                var l = UIKit.Label(root, $"Lured monster · {m.hp:N0} HP", 15, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -32), new Vector2(240, 22));
                l.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(l.gameObject);
            }
            if (t.boss != null && !string.IsNullOrEmpty(t.boss.id))
            {
                var root = DynamicMarker(castleLayer, new Vector2(t.boss.x, t.boss.y), "WorldBoss");
                var body = UIKit.Dot(root, "Boss", new Color(0.45f, 0.08f, 0.1f, 0.95f), 88);
                body.rectTransform.anchoredPosition = Vector2.zero;
                Badge(root, new Vector2(-38, 34), t.boss.level);
                var l = UIKit.Label(root, $"World boss · {t.boss.hp:N0}/{t.boss.maxHp:N0}", 17, new Color(1f, 0.8f, 0.75f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -56), new Vector2(320, 26));
                l.gameObject.AddComponent<Shadow>();
            }
            foreach (var sh in t.shrines ?? new MapShrine[0])
            {
                var root = DynamicMarker(castleLayer, new Vector2(sh.x, sh.y), "Shrine_" + sh.id);
                var stone = UIKit.Box(root, "Obelisk", sh.mine ? GuildMarch : new Color(0.55f, 0.6f, 0.75f));
                stone.raycastTarget = false;
                UIKit.Place(stone.rectTransform, new Vector2(0, 16), new Vector2(18, 48));
                var l = UIKit.Label(root, sh.until > 0 ? $"{sh.name} · [{sh.tag}]" : sh.name, 16, sh.mine ? GuildMarch : new Color(0.85f, 0.9f, 1f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -18), new Vector2(280, 24));
                l.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(l.gameObject);
            }
            foreach (var v in t.tribes ?? new MapTribe[0])
            {
                var root = DynamicMarker(castleLayer, new Vector2(v.x, v.y), "Tribe_" + v.id);
                var hut = UIKit.Box(root, "Village", new Color(0.55f, 0.42f, 0.25f));
                hut.raycastTarget = false;
                UIKit.Place(hut.rectTransform, new Vector2(0, 10), new Vector2(40, 26));
                var l = UIKit.Label(root, v.name, 16, new Color(0.95f, 0.88f, 0.7f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -14), new Vector2(240, 24));
                l.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(l.gameObject);
            }
            BuildWater(t.water);
            BuildMapEvents(t.events);
            BuildWarHeat(t.heat);
            BuildGemMines(t.spoils); // package 55
            BuildSanctums(Data != null && Data.map != null && Data.map.wonder != null ? Data.map.wonder.sanctums : null); // package 56
            if (t.ambush != null && t.ambush.until > 0)
            {
                // Package 53: your own Ambush Camp (only you see it).
                var camp = DynamicMarker(tokenLayer, new Vector2(t.ambush.x, t.ambush.y), "AmbushCamp");
                var leaf = UIKit.Dot(camp, "Leaves", new Color(0.16f, 0.42f, 0.2f, 0.9f), 34);
                leaf.raycastTarget = false;
                var spear = UIKit.Box(camp, "Spear", new Color(0.85f, 0.78f, 0.6f));
                spear.raycastTarget = false;
                UIKit.Place(spear.rectTransform, new Vector2(0, 6), new Vector2(4, 30));
                var cl = UIKit.Label(camp, "Your Ambush Camp", 15, new Color(0.7f, 1f, 0.7f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(cl.rectTransform, new Vector2(0, -24), new Vector2(240, 22));
                cl.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(cl.gameObject);
            }
            foreach (var l in t.lanterns ?? new MapLantern[0])
            {
                // Festival Lantern (package 45): a Guild's lantern over the castle that lit it.
                var root = DynamicMarker(tokenLayer, new Vector2(l.x, l.y + 8), "Lantern_" + (int)l.x + "_" + (int)l.y);
                var glow = UIKit.Dot(root, "Glow", new Color(1f, 0.62f, 0.2f, 0.45f), 56);
                glow.rectTransform.anchoredPosition = Vector2.zero;
                var body = UIKit.Box(root, "Lantern", new Color(0.86f, 0.22f, 0.12f));
                body.raycastTarget = false;
                UIKit.Place(body.rectTransform, Vector2.zero, new Vector2(20, 26));
                if (l.mine)
                {
                    var lbl = UIKit.Label(root, l.claimed ? $"Lantern · {l.by}" : $"Lantern · {l.by} · gift waiting", 15, new Color(1f, 0.8f, 0.55f), TextAnchor.MiddleCenter, FontStyle.Bold);
                    UIKit.Place(lbl.rectTransform, new Vector2(0, -26), new Vector2(260, 22));
                    lbl.gameObject.AddComponent<Shadow>();
                    zoomLabels.Add(lbl.gameObject);
                }
            }
            foreach (var f in t.fireworks ?? new MapFirework[0])
            {
                // Triumph Fireworks (package 45): a burst over the castle with small gifts left for others.
                var root = DynamicMarker(tokenLayer, new Vector2(f.x, f.y + 10), "Fireworks_" + f.id);
                for (int k = 0; k < 6; k++)
                {
                    float a = k * Mathf.PI / 3f;
                    var spark = UIKit.Dot(root, "Spark", k % 2 == 0 ? new Color(1f, 0.85f, 0.3f, 0.95f) : new Color(0.55f, 0.8f, 1f, 0.95f), 10);
                    spark.rectTransform.anchoredPosition = new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * 18f;
                }
                var lbl = UIKit.Label(root, f.mine ? "Your fireworks" : f.claimed ? $"Fireworks · {f.by}" : $"Fireworks · {f.by} · {f.left} gifts", 15, new Color(1f, 0.9f, 0.6f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(lbl.rectTransform, new Vector2(0, -30), new Vector2(260, 22));
                lbl.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(lbl.gameObject);
            }
            int n = 0;
            foreach (var f in t.flares ?? new MapFlare[0])
            {
                var root = DynamicMarker(tokenLayer, new Vector2(f.x, f.y), "Flare_" + n++);
                var glow = UIKit.Dot(root, "Glow", new Color(1f, 0.45f, 0.15f, 0.9f), 30);
                glow.rectTransform.anchoredPosition = new Vector2(0, 16);
                var l = UIKit.Label(root, string.IsNullOrEmpty(f.label) ? $"Flare · {f.by}" : $"{f.label} · {f.by}", 16, new Color(1f, 0.7f, 0.45f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -8), new Vector2(240, 24));
                l.gameObject.AddComponent<Shadow>();
            }
        }

        // Package 42: the six bridges (open, broken or a Guild's shortcut) and the coastal harbours.
        private void BuildWater(MapWater w)
        {
            if (w == null) return;
            foreach (var b in w.bridges ?? new MapBridge[0])
            {
                var root = DynamicMarker(castleLayer, new Vector2(b.x, b.y), "Bridge_" + b.id);
                Color plank = b.Broken ? new Color(0.45f, 0.3f, 0.2f, 0.85f) : b.mine ? GuildMarch : new Color(0.62f, 0.46f, 0.28f);
                var deck = UIKit.Box(root, "Deck", plank);
                deck.raycastTarget = false;
                if (b.Broken)
                {
                    UIKit.Place(deck.rectTransform, new Vector2(-16, 0), new Vector2(22, 12));
                    var other = UIKit.Box(root, "Deck2", plank);
                    other.raycastTarget = false;
                    UIKit.Place(other.rectTransform, new Vector2(16, 0), new Vector2(22, 12));
                }
                else UIKit.Place(deck.rectTransform, Vector2.zero, new Vector2(60, 12));
                string state = b.Broken ? $"broken by [{b.tag}]" : b.Shortcut ? $"[{b.tag}] shortcut" : "";
                var l = UIKit.Label(root, string.IsNullOrEmpty(state) ? b.name : $"{b.name} · {state}", 15, b.Broken ? new Color(1f, 0.65f, 0.55f) : b.mine ? GuildMarch : new Color(0.95f, 0.88f, 0.72f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -18), new Vector2(280, 22));
                l.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(l.gameObject);
            }
            foreach (var h in w.harbours ?? new MapHarbour[0])
            {
                var root = DynamicMarker(castleLayer, new Vector2(h.x, h.y), "Harbour_" + h.id);
                var pier = UIKit.Box(root, "Pier", h.mine ? GuildMarch : new Color(0.5f, 0.38f, 0.26f));
                pier.raycastTarget = false;
                UIKit.Place(pier.rectTransform, new Vector2(0, 4), new Vector2(14, 30));
                var sail = UIKit.Box(root, "Sail", new Color(0.95f, 0.93f, 0.86f));
                sail.raycastTarget = false;
                UIKit.Place(sail.rectTransform, new Vector2(16, 14), new Vector2(16, 20));
                var l = UIKit.Label(root, h.Held ? $"{h.name} · [{h.tag}]" : h.name, 15, h.mine ? GuildMarch : new Color(0.75f, 0.88f, 1f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -18), new Vector2(260, 22));
                l.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(l.gameObject);
            }
        }

        // Package 52: the Gold Rush meteor and the Wandering Merchant's camp (until is 0 when absent).
        // Package 54: the War Heat-Map. Each 50×50 area with battles in the last 24 hours is tinted red,
        // darker where more clashes happened; the label gives the count.
        private void BuildWarHeat(WarHeatOverlay h)
        {
            if (h == null || h.cells == null || h.cell <= 0) return;
            foreach (var c in h.cells)
            {
                if (c.count <= 0) continue;
                float alpha = 0.12f + 0.05f * Mathf.Min(c.count, 6);
                var img = UIKit.Box(roadLayer, "WarHeat_" + (int)c.x + "_" + (int)c.y, new Color(0.85f, 0.12f, 0.08f, alpha));
                img.raycastTarget = false;
                var rt = img.rectTransform;
                rt.anchorMin = rt.anchorMax = Vector2.zero;
                rt.pivot = new Vector2(0.5f, 0.5f);
                rt.anchoredPosition = new Vector2(c.x, c.y) * U;
                rt.sizeDelta = new Vector2(h.cell, h.cell) * U;
                rt.SetAsFirstSibling();
                weatherShapes.Add(img.gameObject);
                var lr = DynamicMarker(labelLayer, new Vector2(c.x, c.y + h.cell / 2f - 6), "WarHeatLabel_" + (int)c.x + "_" + (int)c.y);
                var label = UIKit.Label(lr, c.count == 1 ? "1 clash today" : $"{c.count} clashes today", 17, new Color(1f, 0.72f, 0.66f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(label.rectTransform, Vector2.zero, new Vector2(260, 28));
                label.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(label.gameObject);
            }
        }

        // Package 55: a Battlefield Gem Mine where the fighting was heaviest.
        // Package 56: the four Outer Sanctums around the Wonder, with the holder's Guild tag during a Throne War.
        private void BuildSanctums(MapSanctum[] list)
        {
            if (list == null) return;
            foreach (var s in list)
            {
                if (s == null || string.IsNullOrEmpty(s.id)) continue;
                var root = DynamicMarker(castleLayer, new Vector2(s.x, s.y), "Sanctum_" + s.id);
                var ring = UIKit.Dot(root, "Ring", new Color(0.95f, 0.82f, 0.35f, 0.45f), 52);
                ring.raycastTarget = false;
                var hall = UIKit.Box(root, "Hall", string.IsNullOrEmpty(s.holderTag) ? new Color(0.78f, 0.7f, 0.5f) : NationColor(s.holderNation));
                hall.raycastTarget = false;
                UIKit.Place(hall.rectTransform, new Vector2(0, 8), new Vector2(30, 30));
                var l = UIKit.Label(root, string.IsNullOrEmpty(s.holderTag) ? s.name : $"{s.name} · [{s.holderTag}]", 16, new Color(1f, 0.9f, 0.6f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -26), new Vector2(280, 24));
                l.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(l.gameObject);
            }
        }

        private void BuildGemMines(MapGemMine[] mines)
        {
            if (mines == null) return;
            foreach (var g in mines)
            {
                if (g == null || string.IsNullOrEmpty(g.id)) continue;
                var root = DynamicMarker(castleLayer, new Vector2(g.x, g.y), "GemMine_" + g.id);
                var glow = UIKit.Dot(root, "Glow", new Color(0.55f, 0.35f, 1f, 0.5f), 44);
                glow.raycastTarget = false;
                var gem = UIKit.Dot(root, "Gem", g.mine ? GuildMarch : new Color(0.72f, 0.5f, 1f), 24);
                gem.raycastTarget = false;
                gem.rectTransform.localRotation = Quaternion.Euler(0, 0, 45);
                string who = string.IsNullOrEmpty(g.holderName) ? "unclaimed" : g.holderName;
                var l = UIKit.Label(root, $"Gem Mine · {who}", 15, g.mine ? GuildMarch : new Color(0.85f, 0.75f, 1f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -30), new Vector2(280, 22));
                l.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(l.gameObject);
            }
        }

        private void BuildMapEvents(MapEventsOverlay e)
        {
            if (e == null) return;
            if (e.rush != null && e.rush.until > 0)
            {
                var root = DynamicMarker(castleLayer, new Vector2(e.rush.x, e.rush.y), "GoldRushMeteor");
                var glow = UIKit.Dot(root, "Glow", new Color(1f, 0.78f, 0.2f, 0.55f), 46);
                glow.raycastTarget = false;
                var rock = UIKit.Dot(root, "Rock", e.rush.mine ? GuildMarch : new Color(0.98f, 0.62f, 0.12f), 26);
                rock.raycastTarget = false;
                string who = string.IsNullOrEmpty(e.rush.holder) ? "unclaimed" : e.rush.holder;
                var l = UIKit.Label(root, $"Gold Rush · {who}", 15, e.rush.mine ? GuildMarch : new Color(1f, 0.85f, 0.4f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -30), new Vector2(280, 22));
                l.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(l.gameObject);
            }
            if (e.merchant != null && e.merchant.until > 0)
            {
                var root = DynamicMarker(castleLayer, new Vector2(e.merchant.x, e.merchant.y), "WanderingMerchant");
                var tent = UIKit.Box(root, "Tent", new Color(0.55f, 0.2f, 0.45f));
                tent.raycastTarget = false;
                UIKit.Place(tent.rectTransform, new Vector2(0, 6), new Vector2(30, 22));
                var flag = UIKit.Box(root, "Flag", new Color(1f, 0.82f, 0.3f));
                flag.raycastTarget = false;
                UIKit.Place(flag.rectTransform, new Vector2(0, 22), new Vector2(8, 12));
                var l = UIKit.Label(root, "Wandering Merchant", 15, new Color(0.95f, 0.8f, 1f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(l.rectTransform, new Vector2(0, -18), new Vector2(260, 22));
                l.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(l.gameObject);
            }
        }

        private void BuildMarch(MapMarch m)
        {
            var pts = m.PathPoints();
            if (pts.Length < 2) return;
            bool mine = Data != null && Data.kingdom != null && m.userId == Data.kingdom.userId;
            Color col = mine ? MyMarch : m.kind == "reinforce" ? GuildMarch : OtherMarch;
            // A dark underlay keeps the route visible through shaded terrain.
            for (int i = 1; i < pts.Length; i++)
            {
                Vector2 a = pts[i - 1], b = pts[i];
                float len = Vector2.Distance(a, b);
                if (len >= 5f)
                {
                    Vector2 heading = (b - a) / len;
                    Vector2 side = new(-heading.y, heading.x);
                    Vector2 tip = Vector2.Lerp(a, b, .72f);
                    Segment(lineLayer, tip, tip - heading * 2f + side, .44f, col);
                    Segment(lineLayer, tip, tip - heading * 2f - side, .44f, col);
                }
                for (float s = 0f; s < len; s += 3.2f)
                {
                    Vector2 p0 = Vector2.Lerp(a, b, s / len);
                    Vector2 p1 = Vector2.Lerp(a, b, Mathf.Min(len, s + 1.8f) / len);
                    Segment(lineLayer, p0, p1, 0.60f, new Color(0.07f, 0.13f, 0.11f, 0.85f));
                    Segment(lineLayer, p0, p1, 0.30f, col);
                }
            }
            var token = DynamicMarker(tokenLayer, pts[0], "March_" + m.id);
            if (Landmark(token, 7, new Vector2(0, 17), new Vector2(112, 112)) == null)
                MapArt(token, 5, new Vector2(0, 17), new Vector2(118, 106));
            var banner = HudArt.IconImage(token, m.nation == "malaysia" ? "guild" : "bookmark",
                new Vector2(-43, 28), 43, new Vector2(.5f, .5f));
            banner.color = Color.Lerp(col, Color.white, .65f);
            if (!string.IsNullOrEmpty(m.nation))
            {
                // Package 58: the nation's flag colour and the hero who leads the march.
                var flag = UIKit.Box(token, "NationFlag", NationColor(m.nation));
                flag.raycastTarget = false;
                UIKit.Place(flag.rectTransform, new Vector2(40, 40), new Vector2(22, 14));
            }
            if (!string.IsNullOrEmpty(m.heroId))
            {
                var hero = UIKit.Label(token, HeroLabel(m.heroId), 15, new Color(1f, 0.92f, 0.7f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Place(hero.rectTransform, new Vector2(0, 74), new Vector2(200, 22));
                hero.gameObject.AddComponent<Shadow>();
                zoomLabels.Add(hero.gameObject);
            }
            var ring = UIKit.Dot(token, "Ring", col, 42);
            ring.rectTransform.anchoredPosition = new Vector2(0, -21);
            var body = UIKit.Dot(ring.transform, "Body", new Color(0.08f, 0.16f, 0.14f), 36);
            var count = UIKit.Label(body.transform, m.troopCount.ToString(), 17, UIKit.Parchment, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(count.rectTransform);
            var cap = UIKit.Label(token, "", 17, Color.white, TextAnchor.UpperCenter, FontStyle.Bold);
            UIKit.Place(cap.rectTransform, new Vector2(0, 48), new Vector2(260, 30));
            cap.alignment = TextAnchor.LowerCenter;
            cap.gameObject.AddComponent<Shadow>();
            tokens.Add((m, pts, token, cap));
        }

        // ------------------------------------------------------------------ camera and frame update

        public void FocusOn(Vector2 mapPoint, float? zoom = null)
        {
            Cam.Focus = mapPoint;
            if (zoom.HasValue) Cam.Zoom = Mathf.Clamp(zoom.Value, MapCamera.MinZoom, MapCamera.MaxZoom);
            Cam.Clamp();
            ApplyCamera();
            ViewChanged?.Invoke();
        }

        public float MarkerScale => Mathf.Clamp(Cam.Zoom, 0.55f, 1.1f);

        private void ApplyCamera()
        {
            if (world == null) return;
            world.localScale = Vector3.one * Cam.Zoom;
            world.anchoredPosition = -Cam.Focus * U * Cam.Zoom;
            float s = MarkerScale / Cam.Zoom;
            foreach (var m in markers) if (m != null) m.localScale = Vector3.one * s;
            bool showCastleLabels = Cam.Zoom >= 1.2f;
            foreach (var tag in distantCastleLabels)
                if (tag != null && tag.activeSelf != showCastleLabels) tag.SetActive(showCastleLabels);
            bool showLabels = Cam.Zoom >= 0.7f;
            foreach (var g in zoomLabels) if (g != null && g.activeSelf != showLabels) g.SetActive(showLabels);
            EnsureTerrain();
            UpdateSelection();
        }

        public Vector2 ViewSizePixels => viewport != null ? viewport.rect.size : new Vector2(1920, 1080);

        public float VisibleRadius => Cam.VisibleRadius(ViewSizePixels);

        private void Update()
        {
            HandlePinch();
            double now = ServerNow;
            foreach (var (m, path, token, caption) in tokens)
            {
                if (token == null) continue;
                Vector2 p = KingdomMapMath.MarchPosition(path, now, m.departAt, m.arriveAt, m.gatherEndAt, m.returnStartAt, m.returnFromProgress, m.returnAt, m.recalled);
                token.anchoredPosition = p * U;
                var phase = KingdomMapMath.PhaseAt((long)now, m.arriveAt, m.gatherEndAt, m.returnAt, m.recalled);
                bool show = phase != KingdomMapMath.MarchPhase.Done;
                if (token.gameObject.activeSelf != show) token.gameObject.SetActive(show);
                long left = phase == KingdomMapMath.MarchPhase.Outbound ? m.arriveAt - (long)now
                          : phase == KingdomMapMath.MarchPhase.Gathering ? m.gatherEndAt - (long)now
                          : m.returnAt - (long)now;
                string who = Data != null && Data.kingdom != null && m.userId == Data.kingdom.userId ? "" : m.ownerName + " · ";
                string what = phase == KingdomMapMath.MarchPhase.Outbound
                        ? (m.IsHunt ? "Hunting" : m.kind == "scout" ? "Scouting" : m.kind == "attack" ? "Attacking" : m.kind == "reinforce" ? "Reinforcing" : m.kind == "wonder" ? "To the Wonder" : "Marching")
                    : phase == KingdomMapMath.MarchPhase.Gathering ? (m.kind == "reinforce" || m.kind == "wonder" ? "Stationed" : "Gathering") : "Returning";
                if (phase == KingdomMapMath.MarchPhase.Gathering && (m.kind == "reinforce" || m.kind == "wonder")) { caption.text = $"{who}Stationed"; continue; }
                caption.text = $"{who}{what} {KingdomMapMath.FormatDuration(left)}";
            }
        }

        private void HandlePinch()
        {
            if (Input.touchCount != 2) { lastPinch = 0f; return; }
            var a = Input.GetTouch(0);
            var b = Input.GetTouch(1);
            float dist = Vector2.Distance(a.position, b.position);
            if (lastPinch > 0f && dist > 0f)
            {
                Vector2 mid = (a.position + b.position) * 0.5f;
                RectTransformUtility.ScreenPointToLocalPointInRectangle(viewport, mid, null, out var local);
                Cam.ZoomAround(dist / lastPinch, local);
                ApplyCamera();
                ViewChanged?.Invoke();
            }
            lastPinch = dist;
        }

        public void OnBeginDrag(PointerEventData e)
        {
            dragging = true;
        }

        public void OnDrag(PointerEventData e)
        {
            if (Input.touchCount >= 2) return;
            float scale = canvas != null ? canvas.scaleFactor : 1f;
            Cam.PanByPixels(e.delta / scale);
            ApplyCamera();
        }

        public void OnEndDrag(PointerEventData e)
        {
            dragging = false;
            ViewChanged?.Invoke();
        }

        public void OnScroll(PointerEventData e)
        {
            RectTransformUtility.ScreenPointToLocalPointInRectangle(viewport, e.position, e.enterEventCamera, out var local);
            Cam.ZoomAround(Mathf.Pow(1.12f, e.scrollDelta.y), local);
            ApplyCamera();
            ViewChanged?.Invoke();
        }

        public void OnPointerClick(PointerEventData e)
        {
            if (dragging || e.dragging) return;
            RectTransformUtility.ScreenPointToLocalPointInRectangle(viewport, e.position, e.pressEventCamera, out var local);
            TapAt(Cam.ViewToMap(local));
        }

        // "id_gajah_mada" -> "Gajah Mada" (the nation prefix is dropped)
        public static string HeroLabel(string heroId)
        {
            int cut = heroId.IndexOf('_');
            string s = cut > 0 && cut <= 4 ? heroId.Substring(cut + 1) : heroId;
            var parts = s.Split('_');
            for (int i = 0; i < parts.Length; i++) if (parts[i].Length > 0) parts[i] = char.ToUpperInvariant(parts[i][0]) + parts[i].Substring(1);
            return string.Join(" ", parts);
        }

        // Hit test in map units: nearest castle or tile within a finger-sized radius.
        public void TapAt(Vector2 mapPoint)
        {
            float reach = Mathf.Max(2.5f, 34f * MarkerScale / Cam.PixelsPerUnit);
            if (Data != null && Data.clashes != null)
                foreach (var c in Data.clashes)
                    if (Vector2.Distance(c.V + new Vector2(0, 3), mapPoint) < reach * 0.8f) { ClashTapped?.Invoke(c); return; }
            MapCastle bestCastle = null;
            MapTile bestTile = null;
            float best = reach;
            if (Data != null && Data.castles != null)
                foreach (var c in Data.castles) { float d = Vector2.Distance(c.V, mapPoint); if (d < best) { best = d; bestCastle = c; } }
            if (Data != null && Data.tiles != null)
                foreach (var t in Data.tiles) { float d = Vector2.Distance(t.V, mapPoint); if (d < best) { best = d; bestTile = t; bestCastle = null; } }
            if (bestTile != null) { Select(bestTile.id); TileTapped?.Invoke(bestTile); }
            else if (bestCastle != null) { Select(bestCastle.id); CastleTapped?.Invoke(bestCastle); }
            else { Select(null); EmptyTapped?.Invoke(mapPoint); }
        }

        public void Select(string id)
        {
            SelectedId = id;
            UpdateSelection();
        }

        private void UpdateSelection()
        {
            if (selection == null) return;
            Vector2? at = null;
            if (SelectedId != null && Data != null)
            {
                if (Data.tiles != null) foreach (var t in Data.tiles) if (t.id == SelectedId) at = t.V;
                if (Data.castles != null) foreach (var c in Data.castles) if (c.id == SelectedId) at = c.V;
            }
            selection.gameObject.SetActive(at.HasValue);
            if (at.HasValue)
            {
                selection.anchoredPosition = at.Value * U;
                selection.SetAsFirstSibling();
                selection.localScale = Vector3.one * (MarkerScale / Cam.Zoom);
            }
        }

        // ------------------------------------------------------------------ terrain decoration

        private void EnsureTerrain()
        {
            float r = Mathf.Min(VisibleRadius + DecoChunk, 260f);
            int minX = Mathf.FloorToInt((Cam.Focus.x - r) / DecoChunk), maxX = Mathf.FloorToInt((Cam.Focus.x + r) / DecoChunk);
            int minY = Mathf.FloorToInt((Cam.Focus.y - r) / DecoChunk), maxY = Mathf.FloorToInt((Cam.Focus.y + r) / DecoChunk);
            for (int cx = minX; cx <= maxX; cx++)
                for (int cy = minY; cy <= maxY; cy++)
                {
                    var key = new Vector2Int(cx, cy);
                    if (!decoChunks.ContainsKey(key)) decoChunks[key] = BuildChunk(cx, cy);
                }
            // drop chunks far away to keep the object count bounded
            if (decoChunks.Count > 900)
            {
                var drop = new List<Vector2Int>();
                foreach (var kv in decoChunks)
                {
                    Vector2 center = new Vector2((kv.Key.x + 0.5f) * DecoChunk, (kv.Key.y + 0.5f) * DecoChunk);
                    if (Vector2.Distance(center, Cam.Focus) > r * 1.6f) drop.Add(kv.Key);
                }
                foreach (var k in drop) { if (decoChunks[k] != null) Destroy(decoChunks[k]); decoChunks.Remove(k); }
            }
        }

        private static uint Hash(int a, int b, int salt)
        {
            uint h = (uint)(a * 374761393 + b * 668265263 + salt * 1442695041);
            h = (h ^ (h >> 13)) * 1274126177u;
            return h ^ (h >> 16);
        }

        private GameObject BuildChunk(int cx, int cy)
        {
            var root = UIKit.Rect(decoLayer, $"Chunk_{cx}_{cy}");
            root.anchorMin = root.anchorMax = Vector2.zero;
            root.sizeDelta = Vector2.zero;
            for (int i = 0; i < 4; i++)
            {
                uint h = Hash(cx, cy, i);
                Vector2 p = new Vector2((cx + (h % 1000) / 1000f) * DecoChunk, (cy + ((h >> 10) % 1000) / 1000f) * DecoChunk);
                int ring = KingdomMapMath.RingOf(p);
                float rad = Vector2.Distance(p, KingdomMapMath.Center);
                if (ring <= 0 || rad > 284f || Mathf.Abs(rad - 90f) < 5f || Mathf.Abs(rad - 180f) < 5f) continue;
                if (NearRoad(p)) continue;
                if (frontierPainted && Mathf.Abs(p.x - frontierCenter.x) < 62f && Mathf.Abs(p.y - frontierCenter.y) < 33f) continue;
                uint kind = (h >> 20) % 10;
                if (groundPainted)
                {
                    if (i == 0 && (h >> 27) % 2 == 0) Stamp(root, p, h, ring);
                    continue;
                }
                if (ring == 1 && kind < 2) Rock(root, p, h);
                else if (kind < 6) Tree(root, p, h, ring);
                else if (kind < 8 && ring == 3) Field(root, p, h);
                else if (kind == 9 && ring != 1) Rock(root, p, h);
            }
            return root.gameObject;
        }

        // Soft-edged painted patches cut from the frontier painting (Art/map-decor-stamps).
        private static readonly (string name, Rect uv, Vector2 px)[] Stamps =
        {
            ("jungle_hill", new Rect(0.00000f, 0.54225f, 0.16602f, 0.45775f), new Vector2(340, 195)),
            ("terraces_a", new Rect(0.16797f, 0.56573f, 0.12695f, 0.43427f), new Vector2(260, 185)),
            ("rock_hill", new Rect(0.29688f, 0.49531f, 0.14893f, 0.50469f), new Vector2(305, 215)),
            ("terraces_b", new Rect(0.44775f, 0.41080f, 0.23047f, 0.58920f), new Vector2(472, 251)),
            ("palm_clump", new Rect(0.68018f, 0.78873f, 0.07324f, 0.21127f), new Vector2(150, 90)),
            ("rocks_palms", new Rect(0.75537f, 0.73005f, 0.08301f, 0.26995f), new Vector2(170, 115)),
            ("bush", new Rect(0.84033f, 0.83568f, 0.07812f, 0.16432f), new Vector2(160, 70)),
            ("forest_low", new Rect(0.00000f, 0.00000f, 0.16113f, 0.40141f), new Vector2(330, 171)),
            ("rocks_right", new Rect(0.16309f, 0.09624f, 0.08643f, 0.30516f), new Vector2(177, 130)),
            ("grove_top", new Rect(0.25146f, 0.16667f, 0.07324f, 0.23474f), new Vector2(150, 100)),
            ("flame_trees", new Rect(0.32666f, 0.11972f, 0.06836f, 0.28169f), new Vector2(140, 120)),
        };
        // Which patches suit each ring (1 Imperial, 2 Guild Zones, 3 Starter Lands): rice lands in the Starter Lands, wild hills in the Guild Zones,
        // tidy groves in the Imperial ring.
        private static readonly int[][] StampsByRing =
        {
            new[] { 4, 6 },
            new[] { 4, 6, 9, 10, 5, 1 },
            new[] { 0, 2, 7, 8, 5, 4, 6, 0, 2, 9 },
            new[] { 1, 3, 4, 5, 6, 9, 10, 0, 7, 2 },
        };
        private static Texture2D stampAtlas;

        private static void Stamp(Transform root, Vector2 p, uint h, int ring)
        {
            if (stampAtlas == null) stampAtlas = Resources.Load<Texture2D>("Art/map-decor-stamps");
            if (stampAtlas == null) return;
            var pool = StampsByRing[Mathf.Clamp(ring, 0, 3)];
            var st = Stamps[pool[(h >> 4) % (uint)pool.Length]];
            float scale = (0.06f + (h % 17) / 17f * 0.028f) * (ring == 1 ? 0.8f : 1f); // map units per source pixel
            var rt = UIKit.Rect(root, "Stamp_" + st.name);
            rt.anchorMin = rt.anchorMax = Vector2.zero;
            rt.sizeDelta = st.px * scale * U;
            rt.anchoredPosition = p * U;
            var img = rt.gameObject.AddComponent<RawImage>();
            img.texture = stampAtlas;
            bool flip = ((h >> 9) & 1) == 1;
            img.uvRect = flip ? new Rect(st.uv.xMax, st.uv.y, -st.uv.width, st.uv.height) : st.uv;
            img.raycastTarget = false;
        }

        private static bool NearRoad(Vector2 p)
        {
            Vector2 d = p - KingdomMapMath.Center;
            float ang = Mathf.Repeat(Mathf.Atan2(d.y, d.x) * Mathf.Rad2Deg, 90f);
            float rad = d.magnitude;
            // roads run along 45° spokes in the outer lands and along 0/90° spokes inside the Imperial ring
            float off = rad > 180f ? Mathf.Abs(ang - 45f) : rad < 90f ? Mathf.Min(ang, 90f - ang) : 99f;
            return off * Mathf.Deg2Rad * rad < 3.5f;
        }

        private static void Tree(Transform root, Vector2 p, uint h, int ring)
        {
            float size = 1.2f + (h % 7) * 0.13f;
            Color dark = ring == 2 ? new Color(0.20f, 0.36f, 0.23f) : new Color(0.25f, 0.40f, 0.23f);
            Disc(root, "Tree", p + new Vector2(0.25f, -0.3f), size * 0.55f, new Color(0, 0, 0, 0.18f));
            Disc(root, "Canopy", p, size * 0.51f, dark, ShadedGroundSprite);
        }

        private static void Rock(Transform root, Vector2 p, uint h)
        {
            float size = 1.4f + (h % 5) * 0.2f;
            Disc(root, "RockShadow", p + new Vector2(0.17f, -0.28f), size * 0.48f, new Color(0, 0, 0, 0.2f));
            Disc(root, "Rock", p, size * 0.45f, new Color(0.53f, 0.52f, 0.45f), ShadedGroundSprite);
        }

        private static void Field(Transform root, Vector2 p, uint h)
        {
            var img = UIKit.Box(root, "Field", (h & 1) == 0 ? new Color(0.68f, 0.62f, 0.32f, 0.40f) : new Color(0.54f, 0.58f, 0.30f, 0.40f));
            img.raycastTarget = false;
            var rt = img.rectTransform;
            rt.anchorMin = rt.anchorMax = Vector2.zero;
            rt.sizeDelta = new Vector2(3.2f * U, 2.1f * U);
            rt.anchoredPosition = p * U;
            rt.localRotation = Quaternion.Euler(0, 0, (h % 60) - 30f);
        }

        // ------------------------------------------------------------------ generated sprites

        private static Sprite terrainSprite;
        internal static Sprite TerrainSprite => terrainSprite != null
            ? terrainSprite : (terrainSprite = BuildGroundSprite(768, false));
        private static Sprite shadedGroundSprite;
        private static Sprite ShadedGroundSprite => shadedGroundSprite != null
            ? shadedGroundSprite : (shadedGroundSprite = BuildGroundSprite(64, true));

        private static Sprite BuildGroundSprite(int size, bool decoration)
        {
            var texture = new Texture2D(size, size, TextureFormat.RGBA32, false)
            {
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear
            };
            var pixels = new Color32[size * size];
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float u = (x + 0.5f) / size;
                    float v = (y + 0.5f) / size;
                    float radius = Vector2.Distance(new Vector2(u, v), new Vector2(0.5f, 0.5f)) * 2f;
                    float noise = Mathf.PerlinNoise(u * 47f + 12f, v * 47f);
                    float blend = Mathf.PerlinNoise(u * 12f, v * 12f + 8f);
                    Color color;
                    if (decoration)
                    {
                        float rim = 0.90f + 0.09f * noise;
                        float light = Mathf.Clamp01(0.68f + (v - u) * 0.53f + blend * 0.25f);
                        color = new Color(light, light, light, Mathf.Clamp01((rim - radius) * 21f));
                    }
                    else
                    {
                        var zone = radius < 90f / 288f ? Imperial : radius < 180f / 288f ? GuildZone : Starter;
                        float shade = Mathf.Clamp01(0.23f + 0.50f * blend + 0.17f * noise);
                        color = Color.Lerp(zone * 0.62f, zone * 1.30f, shade);
                        color.a = Mathf.Clamp01((1f - radius) * size * 0.5f);
                    }
                    pixels[y * size + x] = color;
                }
            }
            texture.SetPixels32(pixels);
            texture.Apply(false, true);
            return Sprite.Create(texture, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f));
        }

        private static Sprite bigCircle;
        private static Sprite BigCircle => bigCircle != null ? bigCircle : (bigCircle = MakeRing(512, 1f));

        private static readonly Dictionary<int, Sprite> ringSprites = new Dictionary<int, Sprite>();

        // thickness as a fraction of the radius
        internal static Sprite RingSprite(float thickness)
        {
            int key = Mathf.RoundToInt(thickness * 1000f);
            if (!ringSprites.TryGetValue(key, out var s)) ringSprites[key] = s = MakeRing(1024, thickness);
            return s;
        }

        private static Sprite MakeRing(int size, float thickness)
        {
            var tex = new Texture2D(size, size, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
            var px = new Color32[size * size];
            float r = size / 2f - 1f;
            float inner = r * (1f - thickness);
            for (int y = 0; y < size; y++)
                for (int x = 0; x < size; x++)
                {
                    float d = Vector2.Distance(new Vector2(x + 0.5f, y + 0.5f), new Vector2(size / 2f, size / 2f));
                    float a = Mathf.Clamp01(r - d + 0.5f) * (thickness >= 1f ? 1f : Mathf.Clamp01(d - inner + 0.5f));
                    px[y * size + x] = new Color32(255, 255, 255, (byte)(a * 255));
                }
            tex.SetPixels32(px);
            tex.Apply();
            return Sprite.Create(tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100f);
        }
    }
}
