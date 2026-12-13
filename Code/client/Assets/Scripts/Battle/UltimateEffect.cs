using System.Collections.Generic;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Battle
{
    // Field-space effects. The game-space lane and radius are projected independently on each axis.
    internal sealed class UltimateEffect : MonoBehaviour
    {
        private static readonly Color Amber = new(1f, .73f, .32f);
        private static readonly Color Gold = new(1f, .84f, .48f);
        private static readonly Color Azure = new(.33f, .76f, 1f);
        private static readonly Color White = new(1f, .96f, .82f);

        private readonly List<Vector2> targets = new();
        private readonly List<Image> parts = new();
        private int used;
        private Vector2 origin, axis, width, radii;
        private bool line, preview;
        private float progress;

        internal static UltimateEffect Create(Transform parent, string label)
        {
            var root = UIKit.Rect(parent, label);
            UIKit.Stretch(root);
            var graphic = root.gameObject.AddComponent<UltimateEffect>();
            return graphic;
        }

        internal void Configure(bool isLine, bool isPreview, Vector2 at, Vector2 direction,
            Vector2 scale, float length, float radius, List<Vector2> highlighted = null)
        {
            line = isLine;
            preview = isPreview;
            origin = at;
            axis = Vector2.Scale(direction * length, scale);
            width = Vector2.Scale(new Vector2(-direction.y, direction.x) * radius, scale);
            radii = radius * scale;
            targets.Clear();
            if (highlighted != null) targets.AddRange(highlighted);
            Draw();
        }

        internal void Animate(float elapsed)
        {
            progress = elapsed;
            Draw();
        }

        private void Draw()
        {
            used = 0;
            if (preview) DrawPreview();
            else if (line) DrawSlash();
            else DrawDecree();

            for (int i = used; i < parts.Count; i++)
                parts[i].enabled = false;
        }

        private void DrawPreview()
        {
            Color tint = line ? Amber : Azure;
            if (line)
            {
                Vector2 top = origin + width, bottom = origin - width;
                Stroke(top, top + axis, 2.5f, Fade(tint, .88f));
                Stroke(bottom, bottom + axis, 2.5f, Fade(tint, .88f));
                Stroke(top + axis, bottom + axis, 2f, Fade(tint, .67f));
                Vector2 arrow = origin + axis * .88f;
                Stroke(arrow - axis.normalized * 18 + width * .18f, arrow, 2.5f, tint);
                Stroke(arrow - axis.normalized * 18 - width * .18f, arrow, 2.5f, tint);
            }
            else
            {
                Ring(origin, radii, 3f, Fade(Azure, .9f), Fade(Azure, .075f));
                Ring(origin, radii + Vector2.one * 5, 1.5f, Fade(Gold, .64f));
                Diamond(origin, 12f, Fade(Gold, .88f));
            }

            foreach (Vector2 target in targets)
            {
                var at = target + new Vector2(0, 7);
                Ring(at, new Vector2(26, 15), 3f, Fade(tint, .92f));
                Diamond(at + new Vector2(0, 22), 7f, Gold);
            }
        }

        private void DrawSlash()
        {
            float head = Mathf.Clamp01(progress * 3.4f);
            float tail = Mathf.Clamp01((progress - .12f) * 1.1f);
            float fade = 1f - Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(.22f, 1f, progress));
            Vector2 tip = origin + axis * head;
            Vector2 end = origin + axis * tail;
            Vector2 slash = tip - end;
            float thickness = Mathf.Clamp(width.magnitude * 1.65f, 25f, 170f);
            float rotation = Mathf.Atan2(slash.y, slash.x) * Mathf.Rad2Deg;
            Part((end + tip) * .5f, new Vector2(slash.magnitude, thickness), rotation,
                Fade(White, fade), HudArt.ParangTrail);
            for (int i = 0; i < 7; i++)
            {
                float phase = i / 7f;
                Vector2 spark = Vector2.Lerp(end, tip, phase)
                    + width * (Mathf.Sin(i * 4.7f) * (.28f + progress * .55f));
                Stroke(spark, spark - axis.normalized * (9 + i * 2), 2f, Fade(Amber, fade * .8f));
            }
        }

        private void DrawDecree()
        {
            float fade = 1f - Mathf.SmoothStep(0f, 1f, progress);
            float spread = Mathf.Lerp(.22f, 1f, Mathf.Sin(progress * Mathf.PI * .5f));
            Ring(origin, radii * spread, 5f, Fade(Azure, fade * .86f), Fade(Azure, fade * .075f));
            Ring(origin, radii * Mathf.Max(.12f, spread - .16f), 2.5f, Fade(Azure, fade * .7f));
            Ring(origin, radii * .37f, 2.5f, Fade(Gold, fade));
            Diamond(origin, Mathf.Min(34, radii.y * .41f), Fade(Gold, fade));
            Diamond(origin, Mathf.Min(16, radii.y * .2f), Fade(Azure, fade));
            for (int i = 0; i < 8; i++)
            {
                Vector2 spoke = Ellipse(radii, i * 45f);
                Stroke(origin + spoke * .4f, origin + spoke * (.45f + .08f * progress), 3f,
                    Fade(Gold, fade * .86f));
            }
        }

        private static Color Fade(Color c, float alpha) => new(c.r, c.g, c.b, alpha);

        private static Vector2 Ellipse(Vector2 radius, float degrees)
        {
            float angle = degrees * Mathf.Deg2Rad;
            return Vector2.Scale(new Vector2(Mathf.Cos(angle), Mathf.Sin(angle)), radius);
        }

        private void Ring(Vector2 center, Vector2 radius, float thickness, Color rim, Color fill = default)
        {
            if (fill.a > 0)
                Part(center, radius * 2f, 0, fill, UIKit.CircleSprite);
            var sprite = thickness > 3f ? HudArt.UltimateHeavyRing : HudArt.UltimateRing;
            Part(center, radius * 2f, 0, rim, sprite);
        }

        private void Diamond(Vector2 center, float radius, Color tint) =>
            Part(center, Vector2.one * radius * 2f, 0, tint, HudArt.UltimateSeal);

        private void Stroke(Vector2 a, Vector2 b, float thickness, Color tint)
        {
            Vector2 delta = b - a;
            Part((a + b) * .5f, new Vector2(delta.magnitude, thickness),
                Mathf.Atan2(delta.y, delta.x) * Mathf.Rad2Deg, tint);
        }

        private void Part(Vector2 center, Vector2 size, float rotation, Color tint, Sprite sprite = null)
        {
            if (used == parts.Count)
            {
                var newPart = UIKit.Box(transform, "Effect element", tint);
                newPart.raycastTarget = false;
                parts.Add(newPart);
            }
            var part = parts[used++];
            part.enabled = true;
            part.color = tint;
            part.sprite = sprite;
            UIKit.Place(part.rectTransform, center, size);
            part.rectTransform.localRotation = Quaternion.Euler(0, 0, rotation);
        }
    }
}
