using System;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.UI
{
    // Story dialogue in a cinematic style: the painting drifts slowly (a gentle push-in), black
    // letterbox bars and a dark fade at the bottom frame it, and the line sits in a gold-rimmed panel
    // with the speaker's portrait medallion, a crimson name tag, typed-out text, page pips, a bobbing
    // continue arrow and a Skip button.
    //
    // A tap while the text is typing shows the whole line; the next tap moves on.
    public class DialogueView : MonoBehaviour
    {
        private const float CharsPerSecond = 52f;
        private const float DriftSeconds = 28f;

        private RectTransform drift, panel, arrow, pips;
        private CanvasGroup panelGroup;
        private Text nameText, lineText, hint;
        private Image nameTag;
        private RawImage portrait;
        private Text monogram;
        private string fullLine = "";
        private float typed, shownAt, startedAt;
        private Action onAdvance;

        public bool Typing => lineText != null && typed < fullLine.Length;

        public static DialogueView Build(Transform parent, string storyArt, Action onAdvance, Action onSkip)
        {
            var root = UIKit.Rect(parent, "Dialogue");
            UIKit.Stretch(root);
            var view = root.gameObject.AddComponent<DialogueView>();
            view.onAdvance = onAdvance;
            view.startedAt = Time.unscaledTime;

            // Backdrop with a slow push-in.
            if (!string.IsNullOrEmpty(storyArt))
            {
                var story = UIKit.Rect(root, "StoryBackdrop");
                UIKit.Stretch(story);
                story.gameObject.AddComponent<RectMask2D>();
                view.drift = UIKit.Rect(story, "Drift");
                UIKit.Stretch(view.drift);
                var pic = UIKit.Picture(view.drift, storyArt);
                UIKit.Stretch(pic.rectTransform);
                if (pic.texture != null)
                {
                    var fit = pic.gameObject.AddComponent<AspectRatioFitter>();
                    fit.aspectMode = AspectRatioFitter.AspectMode.EnvelopeParent;
                    fit.aspectRatio = pic.texture.width / (float)pic.texture.height;
                }
            }

            // Shading: a light veil, a strong fade at the bottom behind the panel, letterbox bars.
            var veil = UIKit.Box(root, "Veil", new Color(0, 0, 0, 0.12f));
            UIKit.Stretch(veil.rectTransform);
            veil.raycastTarget = false;
            var fade = UIKit.Rect(root, "BottomFade");
            UIKit.Anchor(fade, Vector2.zero, new Vector2(1, 0.62f), Vector2.zero, Vector2.zero);
            var fadeImg = fade.gameObject.AddComponent<RawImage>();
            fadeImg.texture = VerticalFade();
            fadeImg.raycastTarget = false;
            for (int i = 0; i < 2; i++)
            {
                var bar = UIKit.Box(root, i == 0 ? "LetterboxTop" : "LetterboxBottom", Color.black);
                bar.raycastTarget = false;
                UIKit.Anchor(bar.rectTransform, new Vector2(0, i), new Vector2(1, i), new Vector2(0, i == 0 ? 0 : -54), new Vector2(0, i == 0 ? 54 : 0));
            }

            // The whole screen is the tap target.
            var tapArea = UIKit.Box(root, "TapArea", Color.clear);
            UIKit.Stretch(tapArea.rectTransform);
            var tap = tapArea.gameObject.AddComponent<Button>();
            tap.transition = Selectable.Transition.None;
            tap.onClick.AddListener(view.Tap);

            // Panel.
            view.panel = UIKit.Rect(root, "DialoguePanel");
            UIKit.Anchor(view.panel, Vector2.zero, new Vector2(1, 0), new Vector2(330, 84), new Vector2(-150, 342));
            view.panelGroup = view.panel.gameObject.AddComponent<CanvasGroup>();
            view.panelGroup.blocksRaycasts = false;
            var frame = view.panel.gameObject.AddComponent<Image>();
            HudArt.Dress(frame, HudArt.Frame);
            frame.color = new Color(1, 1, 1, 0.95f);

            view.nameTag = UIKit.Box(view.panel, "NameTag", Color.white);
            HudArt.Dress(view.nameTag, HudArt.ButtonCrimson);
            var tagRect = view.nameTag.rectTransform;
            tagRect.anchorMin = tagRect.anchorMax = new Vector2(0, 1);
            tagRect.pivot = new Vector2(0, 0.5f);
            tagRect.anchoredPosition = new Vector2(70, 2);
            tagRect.sizeDelta = new Vector2(320, 60);
            view.nameText = UIKit.Label(view.nameTag.transform, "", 30, new Color(1f, 0.9f, 0.62f), TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(view.nameText.rectTransform, 22, 0, 22, 0);
            view.nameText.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.8f);

            view.lineText = UIKit.Label(view.panel, "", 35, UIKit.Parchment, TextAnchor.UpperLeft);
            UIKit.Stretch(view.lineText.rectTransform, 74, 58, 60, 52);
            view.lineText.lineSpacing = 1.12f;
            view.lineText.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.7f);

            view.hint = UIKit.Label(view.panel, "Tap to continue", 19, new Color(0.85f, 0.78f, 0.62f, 0.8f), TextAnchor.MiddleRight);
            UIKit.Anchor(view.hint.rectTransform, new Vector2(1, 0), new Vector2(1, 0), new Vector2(-360, 14), new Vector2(-74, 46));
            view.arrow = UIKit.Rect(view.panel, "ContinueArrow");
            view.arrow.anchorMin = view.arrow.anchorMax = new Vector2(1, 0);
            view.arrow.sizeDelta = new Vector2(34, 34);
            view.arrow.anchoredPosition = new Vector2(-46, 32);
            var arrowImg = view.arrow.gameObject.AddComponent<Image>();
            arrowImg.sprite = HudArt.Icon("arrow");
            arrowImg.raycastTarget = false;

            view.pips = UIKit.Rect(view.panel, "Pips");
            UIKit.Anchor(view.pips, Vector2.zero, Vector2.zero, new Vector2(74, 18), new Vector2(400, 40));

            // Portrait medallion on the left, overlapping the panel edge.
            var medal = UIKit.Rect(root, "Medallion");
            medal.anchorMin = medal.anchorMax = Vector2.zero;
            medal.pivot = new Vector2(0.5f, 0.5f);
            medal.anchoredPosition = new Vector2(250, 213);
            medal.sizeDelta = new Vector2(280, 280);
            var rim = UIKit.Dot(medal, "Rim", new Color(0.08f, 0.05f, 0.02f), 280);
            rim.rectTransform.anchoredPosition = Vector2.zero;
            var gold = UIKit.Dot(medal, "Gold", HudArt.GoldRim, 266);
            gold.rectTransform.anchoredPosition = Vector2.zero;
            var deep = UIKit.Dot(medal, "Deep", HudArt.GoldDeep, 248);
            deep.rectTransform.anchoredPosition = Vector2.zero;
            var mask = UIKit.Dot(medal, "Mask", new Color(0.12f, 0.16f, 0.26f), 238);
            mask.rectTransform.anchoredPosition = Vector2.zero;
            mask.gameObject.AddComponent<Mask>().showMaskGraphic = true;
            view.portrait = UIKit.Picture(mask.transform, "Art/pattimura-character-sheet");
            UIKit.Stretch(view.portrait.rectTransform);
            view.monogram = UIKit.Label(mask.transform, "", 130, HudArt.GoldRim, TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(view.monogram.rectTransform);
            view.monogram.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.8f);
            foreach (var g in medal.GetComponentsInChildren<Graphic>()) g.raycastTarget = false;

            // Skip.
            var skip = UIKit.Button(root, "Skip  »", () => onSkip?.Invoke(), Color.white, 22);
            skip.gameObject.name = "DialogueSkip";
            HudArt.DressButton(skip);
            UIKit.Anchor(skip.GetComponent<RectTransform>(), Vector2.one, Vector2.one, new Vector2(-200, -128), new Vector2(-40, -72));
            return view;
        }

        public void SetLine(string speaker, string line, int index, int total)
        {
            fullLine = line ?? "";
            typed = 0f;
            shownAt = Time.unscaledTime;
            nameText.text = speaker;
            float w = Mathf.Clamp(nameText.preferredWidth + 70, 220, 620);
            nameTag.rectTransform.sizeDelta = new Vector2(w, 60);
            lineText.text = "";
            SetPortrait(speaker);
            BuildPips(index, total);
            panelGroup.alpha = 0f;
        }

        // Shows the whole line at once.
        public void Complete() => typed = fullLine.Length;

        private void Tap()
        {
            if (Typing) { Complete(); return; }
            onAdvance?.Invoke();
        }

        private void Update()
        {
            float now = Time.unscaledTime;
            if (drift != null)
            {
                float t = Mathf.Clamp01((now - startedAt) / DriftSeconds);
                float e = t * t * (3f - 2f * t);
                drift.localScale = Vector3.one * Mathf.Lerp(1.0f, 1.08f, e);
                drift.anchoredPosition = new Vector2(Mathf.Lerp(0, -40, e), Mathf.Lerp(0, 12, e));
            }
            float since = now - shownAt;
            panelGroup.alpha = Mathf.Clamp01(since / 0.25f);
            panel.anchoredPosition = new Vector2(0, Mathf.Lerp(-18, 0, Mathf.Clamp01(since / 0.25f)));
            if (typed < fullLine.Length && since > 0.12f)
            {
                typed = Mathf.Min(fullLine.Length, typed + CharsPerSecond * Time.unscaledDeltaTime);
                lineText.text = fullLine.Substring(0, Mathf.FloorToInt(typed));
            }
            else if (lineText.text.Length != fullLine.Length && typed >= fullLine.Length) lineText.text = fullLine;
            bool ready = !Typing;
            arrow.gameObject.SetActive(ready);
            hint.gameObject.SetActive(ready);
            if (ready) arrow.anchoredPosition = new Vector2(-46, 32 + Mathf.Sin(now * 5f) * 5f);
        }

        private void SetPortrait(string speaker)
        {
            Portraits.TryGet(speaker, out var tex, out var crop);
            portrait.gameObject.SetActive(tex != null);
            monogram.gameObject.SetActive(tex == null);
            if (tex != null)
            {
                portrait.texture = tex;
                portrait.uvRect = crop;
            }
            else monogram.text = string.IsNullOrEmpty(speaker) ? "" : speaker.Substring(0, 1).ToUpperInvariant();
        }

        private void BuildPips(int index, int total)
        {
            for (int i = pips.childCount - 1; i >= 0; i--) Destroy(pips.GetChild(i).gameObject);
            if (total <= 1) return;
            for (int i = 0; i < total; i++)
            {
                var pip = UIKit.Dot(pips, "Pip", i == index ? HudArt.GoldRim : new Color(1, 1, 1, 0.22f), i == index ? 14 : 10);
                pip.rectTransform.anchorMin = pip.rectTransform.anchorMax = new Vector2(0, 0.5f);
                pip.rectTransform.anchoredPosition = new Vector2(8 + i * 22, 0);
                pip.raycastTarget = false;
            }
        }

        private static Texture2D fadeTex;

        private static Texture2D VerticalFade()
        {
            if (fadeTex != null) return fadeTex;
            fadeTex = new Texture2D(1, 128, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
            for (int y = 0; y < 128; y++)
            {
                float t = 1f - y / 127f; // 1 at the bottom
                fadeTex.SetPixel(0, y, new Color(0, 0, 0, 0.88f * t * t * (3f - 2f * t)));
            }
            fadeTex.Apply();
            return fadeTex;
        }
    }
}
