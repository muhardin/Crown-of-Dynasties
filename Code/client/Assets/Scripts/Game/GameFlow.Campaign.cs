using System;
using CrownOfDynasties.Models;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Game
{
    // Package 23: the campaign map. Stages sit on a road across a painted map; cleared stages show
    // their best stars, the next stage glows, later ones are locked. Tap a stage to read its story
    // and rewards, then start the battle.
    public partial class GameFlow
    {
        public CampaignStageView[] CampaignStages { get; private set; }
        public string SelectedStageId { get; private set; }
        private Transform campaignDetail;
        private readonly System.Collections.Generic.List<(string id, RectTransform node)> campaignNodes = new System.Collections.Generic.List<(string, RectTransform)>();

        private CampaignStageView StageView(string id)
        {
            if (CampaignStages == null || string.IsNullOrEmpty(id)) return null;
            foreach (var s in CampaignStages) if (s.id == id) return s;
            return null;
        }

        private CampaignStageView NextStage(string id)
        {
            if (CampaignStages == null) return null;
            for (int i = 0; i < CampaignStages.Length - 1; i++)
                if (CampaignStages[i].id == id) return CampaignStages[i + 1].unlocked ? CampaignStages[i + 1] : null;
            return null;
        }

        private static string RewardLine(CampaignStageReward r)
        {
            if (r == null) return "";
            var parts = new System.Collections.Generic.List<string>();
            if (r.heroExp > 0) parts.Add($"+{r.heroExp} Hero EXP");
            if (r.timber > 0) parts.Add($"+{r.timber:N0} Timber");
            if (r.food > 0) parts.Add($"+{r.food:N0} Food");
            if (r.gold > 0) parts.Add($"+{r.gold:N0} Gold");
            return string.Join(", ", parts);
        }

        public void ShowCampaignSelect()
        {
            var root = NewScreen("campaign_select", fullScreen: true);
            topBar.SetActive(false);
            campaignNodes.Clear();

            // Painted map backdrop, dimmed at the edges.
            var back = UIKit.Rect(root, "CampaignMap");
            UIKit.Stretch(back);
            back.gameObject.AddComponent<RectMask2D>();
            var map = UIKit.Picture(back, "Art/frontier-world-terrain");
            UIKit.Stretch(map.rectTransform);
            if (map.texture != null)
            {
                var fit = map.gameObject.AddComponent<AspectRatioFitter>();
                fit.aspectMode = AspectRatioFitter.AspectMode.EnvelopeParent;
                fit.aspectRatio = map.texture.width / (float)map.texture.height;
            }
            map.color = new Color(0.82f, 0.8f, 0.72f);
            var vignette = UIKit.Box(root, "Vignette", new Color(0.03f, 0.03f, 0.05f, 0.35f));
            UIKit.Stretch(vignette.rectTransform);
            vignette.raycastTarget = false;

            // Title ribbon and Back.
            var ribbon = UIKit.Box(root, "Ribbon", Color.white);
            ribbon.sprite = HudArt.Ribbon;
            ribbon.type = Image.Type.Sliced;
            UIKit.Place(ribbon.rectTransform, new Vector2(-250, 462), new Vector2(760, 92));
            var title = UIKit.Label(ribbon.transform, "CAMPAIGN", 44, new Color(0.3f, 0.16f, 0.03f), TextAnchor.MiddleCenter, FontStyle.Bold);
            UIKit.Stretch(title.rectTransform);
            var back2 = UIKit.Button(root, "Kingdom", ShowKingdom, Color.white, 26);
            back2.gameObject.name = "CampaignBack";
            HudArt.DressButton(back2, false);
            UIKit.Place(back2.GetComponent<RectTransform>(), new Vector2(-820, 462), new Vector2(220, 74));

            if (AddChatButton(root, null) is Button chat)
                UIKit.Place((RectTransform)chat.transform, new Vector2(-802, -444), new Vector2(220, 96)); // bottom-left on every screen (§22.2)

            var stages = CampaignStages ?? new CampaignStageView[0];
            int n = stages.Length;

            // Stars earned so far, across every stage.
            int earned = 0;
            foreach (var s in stages) earned += Mathf.Clamp(s.stars, 0, 3);
            var progress = UIKit.Box(root, "CampaignProgress", Color.white);
            HudArt.Dress(progress, HudArt.Frame);
            UIKit.Place(progress.rectTransform, new Vector2(530, 462), new Vector2(780, 92));
            HudArt.IconImage(progress.transform, "star", new Vector2(56, 0), 52, new Vector2(0, 0.5f)).raycastTarget = false;
            var bar = UIKit.ProgressBar(progress.transform, UITheme.FrameDeep, $"{earned} / {n * 3}", 26);
            bar.Fill.rectTransform.anchorMax = new Vector2(n > 0 ? earned / (n * 3f) : 0f, 1f);
            UIKit.Anchor(bar.Root, Vector2.zero, Vector2.one, new Vector2(100, 24), new Vector2(-32, -24));

            // Node positions along a winding road from the lower left to the upper right of the map area.
            var points = new Vector2[n];
            for (int i = 0; i < n; i++)
            {
                float t = n > 1 ? i / (float)(n - 1) : 0.5f;
                points[i] = new Vector2(Mathf.Lerp(-780f, 180f, t), Mathf.Lerp(-250f, 220f, t) + Mathf.Sin(t * Mathf.PI * 2.2f) * 120f);
            }
            for (int i = 0; i < n - 1; i++) DrawCampaignRoad(root, points[i], points[i + 1], stages[i + 1].unlocked);

            string firstOpen = null;
            for (int i = 0; i < n; i++)
            {
                var s = stages[i];
                if (s.unlocked && !s.firstClear && firstOpen == null) firstOpen = s.id;
                campaignNodes.Add((s.id, BuildStageNode(root, s, i, points[i], s.id == firstOpen)));
                var name = UIKit.Label(root, ShortStageTitle(s), 24, s.unlocked ? UIKit.Parchment : UIKit.Muted, TextAnchor.UpperCenter, FontStyle.Bold);
                name.gameObject.name = "StageName_" + s.id;
                name.raycastTarget = false;
                UIKit.Place(name.rectTransform, points[i] + new Vector2(0, s.firstClear ? -148 : -124), new Vector2(290, 62));
                name.gameObject.AddComponent<Outline>().effectColor = new Color(0, 0, 0, 0.9f);
                if (i == 0 || stages[i - 1].chapter != s.chapter)
                {
                    var chapter = UIKit.Label(root, $"Chapter {s.chapter}", 26, new Color(1f, 0.85f, 0.5f), TextAnchor.MiddleCenter, FontStyle.Bold);
                    UIKit.Place(chapter.rectTransform, points[i] + new Vector2(0, 112), new Vector2(260, 36));
                    chapter.gameObject.AddComponent<Outline>().effectColor = new Color(0, 0, 0, 0.9f);
                }
            }

            // Detail panel.
            var panel = UIKit.Box(root, "StageDetail", Color.white);
            HudArt.Dress(panel, HudArt.Frame);
            UIKit.Place(panel.rectTransform, new Vector2(640, -20), new Vector2(560, 840));
            campaignDetail = panel.transform;

            string pick = firstOpen;
            if (pick == null)
                for (int i = n - 1; i >= 0; i--) if (stages[i].unlocked) { pick = stages[i].id; break; }
            if (pick != null) SelectCampaignStage(pick);
        }

        private static string ShortStageTitle(CampaignStageView s)
        {
            int dash = s.title.IndexOf("—", StringComparison.Ordinal);
            return dash >= 0 ? s.title.Substring(dash + 1).Trim() : s.title;
        }

        private void DrawCampaignRoad(Transform root, Vector2 a, Vector2 b, bool open)
        {
            int dots = Mathf.Max(3, Mathf.RoundToInt(Vector2.Distance(a, b) / 34f));
            for (int k = 1; k < dots; k++)
            {
                var p = Vector2.Lerp(a, b, k / (float)dots);
                var d = UIKit.Dot(root, "RoadDot", open ? new Color(1f, 0.86f, 0.5f, 0.95f) : new Color(0.15f, 0.12f, 0.1f, 0.75f), 13);
                d.raycastTarget = false;
                d.rectTransform.anchoredPosition = p;
            }
        }

        private RectTransform BuildStageNode(Transform root, CampaignStageView s, int index, Vector2 at, bool next)
        {
            var node = UIKit.Rect(root, "Stage_" + s.id);
            UIKit.Place(node, at, new Vector2(150, 150));
            if (next)
            {
                var glow = UIKit.Dot(node, "Glow", new Color(1f, 0.8f, 0.35f, 0.45f), 178);
                glow.raycastTarget = false;
                StartCoroutine(Pulse(glow.rectTransform));
            }
            var face = node.gameObject.AddComponent<Image>();
            face.sprite = HudArt.Round;
            if (!s.unlocked) face.color = new Color(0.45f, 0.45f, 0.48f);
            var button = node.gameObject.AddComponent<Button>();
            string id = s.id;
            button.onClick.AddListener(() => SelectCampaignStage(id));
            if (s.unlocked)
            {
                var num = UIKit.Label(node, s.chapter == 1 ? "1" : $"{s.chapter}-{index}", 40, new Color(1f, 0.9f, 0.6f), TextAnchor.MiddleCenter, FontStyle.Bold);
                UIKit.Stretch(num.rectTransform);
                num.gameObject.AddComponent<Outline>().effectColor = new Color(0, 0, 0, 0.85f);
            }
            else HudArt.IconImage(node, "lock", Vector2.zero, 64, new Vector2(0.5f, 0.5f));
            if (s.firstClear)
                for (int k = 0; k < 3; k++)
                {
                    var star = HudArt.IconImage(node, "star", new Vector2((k - 1) * 40, -84 + (k == 1 ? -6 : 0)), 40, new Vector2(0.5f, 0.5f));
                    star.color = k < s.stars ? Color.white : new Color(0.2f, 0.2f, 0.22f, 0.9f);
                }
            return node;
        }

        private static System.Collections.IEnumerator Pulse(RectTransform rt)
        {
            while (rt != null)
            {
                rt.localScale = Vector3.one * (1f + Mathf.Sin(Time.unscaledTime * 3f) * 0.08f);
                yield return null;
            }
        }

        public void SelectCampaignStage(string id)
        {
            var s = StageView(id);
            if (s == null || campaignDetail == null) return;
            SelectedStageId = id;
            foreach (var (nid, node) in campaignNodes)
                if (node != null) node.localScale = Vector3.one * (nid == id ? 1.12f : 1f);
            // The outgoing action must stop receiving input before deferred destruction.
            foreach (Transform child in campaignDetail) child.gameObject.SetActive(false);
            UIKit.Clear(campaignDetail);
            var p = campaignDetail;
            var chapter = UIKit.Label(p, $"CHAPTER {s.chapter}", 22, UIKit.Muted, TextAnchor.MiddleLeft, FontStyle.Bold);
            UIKit.Anchor(chapter.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(40, -78), new Vector2(-40, -40));
            var title = UIKit.Label(p, ShortStageTitle(s), 34, UIKit.Gold, TextAnchor.UpperLeft, FontStyle.Bold);
            UIKit.Anchor(title.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(40, -176), new Vector2(-40, -82));
            var loc = UIKit.Label(p, s.location, 22, UIKit.Muted, TextAnchor.UpperLeft, FontStyle.Italic);
            UIKit.Anchor(loc.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(40, -214), new Vector2(-40, -180));
            var story = UIKit.Label(p, s.story, 24, UIKit.Parchment, TextAnchor.UpperLeft);
            UIKit.Anchor(story.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(40, -380), new Vector2(-40, -230));

            string rewards = s.firstClear
                ? $"<b>First clear</b>  earned\n<b>Replay</b>  {RewardLine(s.replayReward)}\n<b>Best</b>  {s.stars} of 3 stars"
                : $"<b>First clear</b>\n{RewardLine(s.reward)}";
            var rw = UIKit.Label(p, rewards, 24, UIKit.Parchment, TextAnchor.UpperLeft);
            UIKit.Anchor(rw.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(40, -520), new Vector2(-40, -396));
            var goal = UIKit.Label(p, "<b>Star goal</b>\n" + Loc.T(s.chapter > 1 ? "Keep the gate above 70% and both guards alive for 3 stars." : "Keep the allied guard alive to earn a Heritage Dossier."),
                24, UIKit.Parchment, TextAnchor.UpperLeft);
            goal.gameObject.name = "StageGoal";
            UIKit.Anchor(goal.rectTransform, new Vector2(0, 1), Vector2.one, new Vector2(40, -650), new Vector2(-40, -536));
            var hero = UIKit.Label(p, $"Hero level {s.heroLevel}" + (s.chapter > 1 ? "  ·  Build towers with battle gold" : ""), 24, UIKit.Muted, TextAnchor.MiddleLeft);
            UIKit.Anchor(hero.rectTransform, Vector2.zero, new Vector2(1, 0), new Vector2(40, 150), new Vector2(-40, 186));

            var go = UIKit.Button(p, s.unlocked ? (s.firstClear ? "Replay" : "Battle") : "Locked",
                () => { if (s.unlocked) _ = OpenCampaign(id); }, Color.white, 32);
            go.gameObject.name = "StageBattle";
            go.interactable = s.unlocked;
            HudArt.DressButton(go, true);
            UIKit.Anchor(go.GetComponent<RectTransform>(), Vector2.zero, new Vector2(1, 0), new Vector2(60, 36), new Vector2(-60, 132));
            if (!s.unlocked)
            {
                var hint = UIKit.Label(p, "Clear the stage before this one to unlock it.", 24, UIKit.Muted, TextAnchor.MiddleCenter);
                UIKit.Anchor(hint.rectTransform, Vector2.zero, new Vector2(1, 0), new Vector2(40, 190), new Vector2(-40, 224));
            }
        }
    }
}
