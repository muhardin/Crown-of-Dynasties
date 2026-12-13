using System;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace CrownOfDynasties.UI
{
    // Small runtime uGUI toolkit. Screens are built in code so the first-playable scene has no
    // hand-wired references. Positions are in reference pixels (1920x1080 landscape canvas),
    // measured from the parent's center unless anchors are given.
    public static class UIKit
    {
        // Colours come from UITheme (the one token source, §22.3); these names are kept for the screens.
        public static Color Ink => UITheme.SurfaceInk;
        public static Color Panel => UITheme.SurfaceRaised;
        public static Color PanelLight => UITheme.SurfaceHigh;
        public static Color Gold => UITheme.Frame;
        public static Color Parchment => UITheme.Text;
        public static Color Muted => UITheme.TextMuted;
        public static Color Good => UITheme.Success;
        public static Color Bad => UITheme.Alert;
        public static Color Accent => UITheme.ButtonDanger;
        public static Color ButtonColor => UITheme.ButtonPrimary;
        public static Color ButtonDisabled => UITheme.ButtonDisabled;

        private static Font font;
        public static Font Font
        {
            get
            {
                if (font == null) font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
                return font;
            }
        }

        // Serif display face for titles. Uses a font the device already has (Georgia in the
        // editor on macOS, Noto Serif on Android) so nothing is bundled; falls back to the UI font.
        private static Font displayFont;
        public static Font DisplayFont
        {
            get
            {
                if (displayFont == null)
                {
                    try { displayFont = Font.CreateDynamicFontFromOSFont(new[] { "Cinzel", "Trajan Pro", "Georgia", "Noto Serif", "NotoSerif", "Droid Serif", "serif", "Times New Roman" }, 64); }
                    catch { displayFont = null; }
                    if (displayFont == null) displayFont = Font;
                }
                return displayFont;
            }
        }

        public static Text Display(Text t)
        {
            if (t != null) t.font = DisplayFont;
            return t;
        }

        private static Sprite circle;
        public static Sprite CircleSprite
        {
            get
            {
                if (circle != null) return circle;
                const int size = 64;
                var tex = new Texture2D(size, size, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
                float r = size / 2f - 1f;
                for (int y = 0; y < size; y++)
                {
                    for (int x = 0; x < size; x++)
                    {
                        float d = Vector2.Distance(new Vector2(x + 0.5f, y + 0.5f), new Vector2(size / 2f, size / 2f));
                        float a = Mathf.Clamp01(r - d + 0.5f);
                        tex.SetPixel(x, y, new Color(1, 1, 1, a));
                    }
                }
                tex.Apply();
                circle = Sprite.Create(tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100f);
                return circle;
            }
        }

        public static Canvas CreateCanvas(string name)
        {
            var go = new GameObject(name, typeof(RectTransform));
            var canvas = go.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = go.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920, 1080);
            scaler.matchWidthOrHeight = 0.6f;
            go.AddComponent<GraphicRaycaster>();

            if (UnityEngine.Object.FindAnyObjectByType<EventSystem>() == null)
            {
                var es = new GameObject("EventSystem");
                es.AddComponent<EventSystem>();
                es.AddComponent<StandaloneInputModule>();
            }
            return canvas;
        }

        public static RectTransform Rect(Transform parent, string name)
        {
            var go = new GameObject(name, typeof(RectTransform));
            go.transform.SetParent(parent, false);
            return (RectTransform)go.transform;
        }

        public static RectTransform Stretch(RectTransform rt, float left = 0, float bottom = 0, float right = 0, float top = 0)
        {
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = Vector2.one;
            rt.offsetMin = new Vector2(left, bottom);
            rt.offsetMax = new Vector2(-right, -top);
            return rt;
        }

        public static RectTransform Place(RectTransform rt, Vector2 center, Vector2 size)
        {
            rt.anchorMin = rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.pivot = new Vector2(0.5f, 0.5f);
            rt.anchoredPosition = center;
            rt.sizeDelta = size;
            return rt;
        }

        public static RectTransform Anchor(RectTransform rt, Vector2 anchorMin, Vector2 anchorMax, Vector2 offsetMin, Vector2 offsetMax)
        {
            rt.anchorMin = anchorMin;
            rt.anchorMax = anchorMax;
            rt.offsetMin = offsetMin;
            rt.offsetMax = offsetMax;
            return rt;
        }

        public static Image Box(Transform parent, string name, Color color)
        {
            var rt = Rect(parent, name);
            var img = rt.gameObject.AddComponent<Image>();
            img.color = color;
            return img;
        }

        public static Image Dot(Transform parent, string name, Color color, float diameter)
        {
            var img = Box(parent, name, color);
            img.sprite = CircleSprite;
            img.raycastTarget = false;
            Place(img.rectTransform, Vector2.zero, new Vector2(diameter, diameter));
            return img;
        }

        public static Text Label(Transform parent, string text, int size, Color color, TextAnchor align = TextAnchor.MiddleCenter, FontStyle style = FontStyle.Normal)
        {
            var rt = Rect(parent, "Label");
            var t = rt.gameObject.AddComponent<Text>();
            t.font = Font;
            t.text = Loc.T(text);
            LocText.Remember(t, text);
            t.fontSize = size;
            t.color = color;
            t.alignment = align;
            t.fontStyle = style;
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.verticalOverflow = VerticalWrapMode.Overflow;
            t.raycastTarget = false;
            t.supportRichText = true;
            return t;
        }

        public static Button Button(Transform parent, string label, Action onClick, Color? color = null, int fontSize = 30)
        {
            var img = Box(parent, "Button_" + label, color ?? ButtonColor);
            var btn = img.gameObject.AddComponent<Button>();
            var colors = btn.colors;
            colors.highlightedColor = new Color(1.1f, 1.1f, 1.1f);
            colors.pressedColor = new Color(0.8f, 0.8f, 0.8f);
            colors.disabledColor = new Color(0.55f, 0.55f, 0.55f, 0.8f);
            btn.colors = colors;
            if (onClick != null) btn.onClick.AddListener(() => onClick());
            var text = Label(img.transform, label, fontSize, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            Stretch(text.rectTransform, 12, 6, 12, 6);
            return btn;
        }

        public static void SetButtonLabel(Button button, string label)
        {
            var t = button.GetComponentInChildren<Text>();
            if (t != null) { t.text = Loc.T(label); LocText.Remember(t, label); }
        }

        public static RawImage Picture(Transform parent, string resourcePath)
        {
            var rt = Rect(parent, "Picture");
            var raw = rt.gameObject.AddComponent<RawImage>();
            raw.texture = Resources.Load<Texture2D>(resourcePath);
            raw.raycastTarget = false;
            return raw;
        }

        // Keeps a RawImage at its texture's aspect ratio inside the given box.
        public static void FitPicture(RawImage raw, Vector2 center, Vector2 box)
        {
            var tex = raw.texture;
            Vector2 size = box;
            if (tex != null && tex.height > 0)
            {
                float aspect = (float)tex.width / tex.height;
                size = box.x / box.y > aspect ? new Vector2(box.y * aspect, box.y) : new Vector2(box.x, box.x / aspect);
            }
            Place(raw.rectTransform, center, size);
        }

        public class Bar
        {
            public RectTransform Root;
            public Image Fill;
            public Text Caption;

            public void Set(float ratio, string caption = null)
            {
                ratio = Mathf.Clamp01(ratio);
                Fill.rectTransform.anchorMax = new Vector2(ratio, 1f);
                if (caption != null && Caption != null) Caption.text = caption;
            }
        }

        public static Bar ProgressBar(Transform parent, Color fill, string caption = "", int fontSize = 22)
        {
            var bg = Box(parent, "Bar", new Color(0f, 0f, 0f, 0.55f));
            bg.raycastTarget = false;
            var f = Box(bg.transform, "Fill", fill);
            f.raycastTarget = false;
            Anchor(f.rectTransform, Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            var t = Label(bg.transform, caption, fontSize, Color.white, TextAnchor.MiddleCenter, FontStyle.Bold);
            Stretch(t.rectTransform);
            return new Bar { Root = bg.rectTransform, Fill = f, Caption = t };
        }

        public static InputField InputBox(Transform parent, string value, string placeholder, int fontSize = 30)
        {
            var bg = Box(parent, "Input", Color.white);
            var text = Label(bg.transform, "", fontSize, Color.black, TextAnchor.MiddleLeft);
            Stretch(text.rectTransform, 16, 4, 16, 4);
            text.supportRichText = false;
            var ph = Label(bg.transform, placeholder, fontSize, new Color(0, 0, 0, 0.4f), TextAnchor.MiddleLeft, FontStyle.Italic);
            Stretch(ph.rectTransform, 16, 4, 16, 4);
            var field = bg.gameObject.AddComponent<InputField>();
            field.textComponent = text;
            field.placeholder = ph;
            field.text = value;
            return field;
        }

        public static void Clear(Transform t)
        {
            for (int i = t.childCount - 1; i >= 0; i--) UnityEngine.Object.Destroy(t.GetChild(i).gameObject);
        }
    }
}
